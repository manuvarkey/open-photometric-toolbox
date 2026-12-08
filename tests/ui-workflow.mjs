import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
const output=process.env.PHOTOMETRIC_ARTIFACTS ?? '/tmp/photometric-ui-checks';await fs.mkdir(output,{recursive:true});
const testPort=process.env.PHOTOMETRIC_TEST_PORT ?? "1420";
const testUrl="http://127.0.0.1:"+testPort;
let server;
try{await fetch(testUrl);}catch{server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',testPort],{stdio:['ignore','pipe','inherit']});await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{if(d.toString().includes('Local:'))resolve()});server.on('exit',c=>reject(new Error('Vite exited '+c)));});}
const browser=await chromium.launch({executablePath:process.env.PHOTOMETRIC_CHROMIUM||undefined,headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[],matrix=[],checks=[];
async function printPdf(page,name){
 await page.emulateMedia({media:'print'});
 try{await page.pdf({path:output+'/'+name+'.pdf',format:'A4',printBackground:true});}
 finally{await page.emulateMedia({media:'screen'});}
}
async function choose(p,label,option){await p.getByRole('combobox',{name:label,exact:true}).click();const list=p.getByRole('combobox',{name:label,exact:true});const id=await list.getAttribute('aria-controls');await p.locator('[id="'+id+'"]').getByRole('option',{name:option,exact:typeof option==='string'}).click();await p.locator('[id="'+id+'"]').waitFor({state:'detached'});}
async function command(p,name){const button=p.getByRole('button',{name,exact:true});if(!await button.first().isVisible())await p.locator('.compact-commands summary').filter({hasText:'More'}).click();await button.filter({visible:true}).click();}
async function layout(p,name){
 const bad=await p.evaluate(()=>{
  const controls=[...document.querySelectorAll('.ribbon button,.ribbon [role=combobox],.ribbon summary,.ribbon-tabs > button,.ribbon-tabs > details > summary,.modal-backdrop [role=dialog] > :is(.modal-footer,.editor-footer,.catalog-footer) button')];
  return controls.filter(el=>el.checkVisibility()).filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.height&&(r.x< -1||r.right>innerWidth+1||r.y< -1||r.bottom>innerHeight+1)}).map(el=>el.textContent);
 });assert.deepEqual(bad,[],name+' controls overflow');
 const unnamed=await p.locator('button:visible').evaluateAll(nodes=>nodes.filter(el=>!el.textContent.trim()&&!el.getAttribute('aria-label')&&!el.title).map(el=>el.outerHTML));assert.deepEqual(unnamed,[],name+' unnamed buttons');
}
try{
 for(const [width,height] of [[1400,900],[900,600]])for(const theme of ['dark','light'])for(const scale of ['100%','130%']){
  const p=await browser.newPage({viewport:{width,height}});p.on('pageerror',error=>errors.push(error.message));await p.goto(testUrl);await p.locator('.three-canvas canvas').waitFor();
  const currentTheme=await p.locator('html').getAttribute('data-theme');
  if(theme!==currentTheme){await p.getByText('Display',{exact:true}).click();await p.getByRole('button',{name:`Theme: ${currentTheme==='dark'?'Dark':'Light'}`,exact:true}).click();}
  await p.getByText('Display',{exact:true}).click();await choose(p,'UI Scale',scale);await p.keyboard.press('Escape');
  const id=width+'x'+height+'-'+theme+'-'+scale.replace('%','');
  await layout(p,id+'-3d');
  await choose(p,'View','2D Candela Plot');await p.locator('.polar-svg').waitFor();assert.equal(await p.locator('.polar-svg .spoke-text').count(),24);
  await choose(p,'Plot','Cartesian');await choose(p,'Plane','90° Longitudinal');await p.locator('.cartesian-svg').getByText('360°',{exact:true}).waitFor();await layout(p,id+'-cartesian');
  await choose(p,'View','Iso-illuminance');await p.locator('.template-svg').waitFor();assert.equal(await p.locator('.canvas-container canvas').count(),0);assert.equal(await p.locator('.template-svg path').count(),10);await layout(p,id+'-iso');
  await p.getByRole('tab',{name:'Compare',exact:true}).click();await p.locator('.compare-container').waitFor();assert.equal(await p.locator('.ribbon [role=combobox]').count(),2);await choose(p,'Luminaire A',/Architectural_Floodlight/);await choose(p,'Luminaire B',/Commercial_Downlight_40W.ies ·/);await layout(p,id+'-compare');
  await p.getByRole('tab',{name:'Reports',exact:true}).click();await p.getByRole('group',{name:'Report Type',exact:true}).getByRole('button',{name:'Roadway',exact:true}).click();await layout(p,id+'-report');
  if(width===900&&scale==='130%')await p.screenshot({path:output+'/'+id+'-reports.png'});
  await p.getByRole('tab',{name:'Analyze',exact:true}).click();await choose(p,'View','CIE Classification');await p.getByRole('heading',{name:'CIE Luminaire Classification & Flux Code'}).waitFor();assert.equal(await p.getByRole('dialog').count(),0);await layout(p,id+'-cie');
  for(const button of ['New Luminaire','Edit Luminaire','Library']){
   await p.getByRole('tab',{name:'File',exact:true}).click();await command(p,button);const dialog=p.getByRole('dialog');await dialog.waitFor();await p.waitForFunction(()=>Boolean(document.querySelector('[role=dialog]')?.contains(document.activeElement)));
   await p.keyboard.press('Shift+Tab');assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));await p.keyboard.press('Tab');assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));await layout(p,id+'-'+button);
   if(button==='New Luminaire'){await choose(p,'Units','Metres');assert.ok(await dialog.isVisible(),'select Escape must not dismiss its dialog');}
   await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  }
  matrix.push(id);await p.close();console.log('Layout',id);
 }
 const p=await browser.newPage({viewport:{width:900,height:600}});p.on('pageerror',error=>errors.push(error.message));await p.goto(testUrl);await p.locator('.three-canvas canvas').waitFor();
 await p.getByText('Display',{exact:true}).click();await choose(p,'UI Scale','90%');await p.getByText('Scale: 90%',{exact:true}).waitFor();
 if(!await p.getByRole('combobox',{name:'UI Scale',exact:true}).isVisible())await p.getByText('Display',{exact:true}).click();
 await choose(p,'UI Scale','100%');await p.keyboard.press('Escape');
 await p.getByRole('tab',{name:'File',exact:true}).click();await command(p,'Export LDT');
 const ldtDialog=p.getByRole('dialog',{name:'Export LDT with estimated direct ratios'});await ldtDialog.waitFor();
 await p.keyboard.press('Escape');await ldtDialog.waitFor({state:'detached'});
 await command(p,'Export LDT');await ldtDialog.waitFor();await layout(p,'LDT export options');await choose(p,'Nominal spacing-to-height ratio','1.25');
 const iesDownload=p.waitForEvent('download');await ldtDialog.getByRole('button',{name:'Export with estimates'}).click();
 const iesDerivedLdt=await fs.readFile(await(await iesDownload).path(),'utf8');
 const estimated=iesDerivedLdt.split(/\r?\n/).slice(32,42).map(Number);
 assert.equal(estimated.length,10);assert.ok(estimated.every(r=>r>0&&r<1));
 assert.match(await p.locator('.status-bar').innerText(),/Direct ratios estimated at nominal spacing-to-height ratio 1.25/);
 checks.push('IES-to-LDT export offers spacing selection and confirms estimated ratios');
 await p.getByRole('tab',{name:'Visualize',exact:true}).click();
 await p.locator('.app-container > input[type=file]').first().setInputFiles('tests/fixtures/ldt/symmetry-0.ldt');
 await p.waitForFunction(()=>document.querySelector('.file-name')?.textContent.includes('symmetry-0.ldt'));
 await choose(p,'View','2D Candela Plot');await choose(p,'Plot','Cartesian');await choose(p,'Plane','0° Transverse');
 const cartesian=p.locator('.cartesian-svg');await cartesian.waitFor();
 for(const [angle,candela] of [[90,10],[270,30]]){
  const point=await cartesian.evaluate((el,angle)=>new DOMPoint(70+angle/360*540,120).matrixTransform(el.getScreenCTM()).toJSON(),angle);
  await p.mouse.move(point.x,point.y);assert.match(await cartesian.locator('.tooltip-text-primary').textContent(),new RegExp(`${angle}°: ${candela} cd`));
 }
 checks.push('Cartesian plot samples the opposite C-plane of an asymmetric luminaire');
 const fixtureRecords=(await fs.readFile('tests/fixtures/ldt/symmetry-3.ldt','utf8')).trimEnd().split(/\r?\n/);
 const alternateLamp=['2','Alternate lamp','1600','tw/6500','1B/86','32'];
 fixtureRecords[25]='2';fixtureRecords.splice(32,0,...alternateLamp);
 const setLdtInput=(name,text)=>p.locator('.app-container > input[type=file]').first().setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)});
 await setLdtInput('symmetry-3.ldt',fixtureRecords.join('\n'));await p.waitForFunction(()=>document.querySelector('.file-name')?.textContent.includes('symmetry-3.ldt'));
 assert.match(await p.locator('.status-bar').innerText(),/symmetry-3.ldt/);
 await p.getByRole('tab',{name:'File',exact:true}).click();let download=p.waitForEvent('download');await command(p,'Export LDT');let text=await fs.readFile(await(await download).path(),'utf8');assert.match(text,/SYM-3/);checks.push('Native format dispatch and LDT re-export metadata');
 const beforeGeometry=text.trimEnd().split(/\r?\n/);
 await command(p,'Edit Luminaire');const ldtEditor=p.getByRole('dialog',{name:'Photometric File Editor'});await ldtEditor.waitFor();
 const openingHeight=ldtEditor.getByLabel('Opening height C90',{exact:true});
 assert.equal(await openingHeight.inputValue(),'20');
 await openingHeight.fill('-1');await ldtEditor.getByRole('button',{name:'Apply',exact:true}).click();
 assert.match(await ldtEditor.getByRole('alert').innerText(),/nonnegative/);
 await openingHeight.fill('42.75');
 await ldtEditor.getByLabel('Body length / diameter',{exact:true}).fill('420.5');
 await ldtEditor.getByLabel('Lamp set 1 colour appearance / temperature',{exact:true}).fill('tw/6500');
 await ldtEditor.getByLabel('Lamp set 1 colour rendering',{exact:true}).fill('1B/86');
 await ldtEditor.getByRole('button',{name:'Apply',exact:true}).click();await ldtEditor.waitFor({state:'detached'});
 download=p.waitForEvent('download');await command(p,'Export LDT');const geometryExport=await fs.readFile(await(await download).path(),'utf8');
 const geometryRecords=geometryExport.trimEnd().split(/\r?\n/);
 // The edit/save/reopen test pattern comes from QLumEdit's tst_ldtroundtrip.cpp.
 const changedRecords=beforeGeometry.flatMap((record,index)=>record===geometryRecords[index]?[]:[index]);
 assert.deepEqual(changedRecords,[12,18,29,30]);
 assert.deepEqual(geometryRecords.slice(12,21),['420.5','250','80','200','100','10','42.75','30','40']);
 assert.deepEqual(geometryRecords.slice(29,31),['tw/6500','1B/86']);
 assert.deepEqual(geometryRecords.slice(32,38),alternateLamp);
 await setLdtInput('geometry-edited.ldt',geometryExport);await p.waitForFunction(()=>document.querySelector('.file-name')?.textContent.includes('geometry-edited.ldt'));
 await command(p,'Edit Luminaire');await ldtEditor.waitFor();assert.equal(await openingHeight.inputValue(),'42.75');
 await ldtEditor.getByRole('button',{name:'Cancel',exact:true}).click();await ldtEditor.waitFor({state:'detached'});
 checks.push('LDT geometry and lamp edits round trip with other records intact');
 download=p.waitForEvent('download');await command(p,'Save IES');let d=await download;assert.match(d.suggestedFilename(),/\.ies$/);text=await fs.readFile(await d.path(),'utf8');assert.match(text,/TILT=NONE/);
 await command(p,'Edit Luminaire');await p.getByRole('dialog').waitFor();await p.getByLabel('Candela Array Scale Factor',{exact:true}).fill('0.5');await p.getByRole('button',{name:'Apply',exact:true}).click();await p.getByRole('dialog').waitFor({state:'detached'});
 download=p.waitForEvent('download');await command(p,'Export LDT');text=await fs.readFile(await(await download).path(),'utf8');const editedRecords=text.split(/\r?\n/);assert.ok(Math.abs(Number(editedRecords[22])-(100*Math.PI-120)/10)<1e-7);assert.ok(Number(editedRecords[21])>79&&Number(editedRecords[21])<80);checks.push('Editor scaling refreshes LDT output ratio without stale normalization');
 await p.getByRole('tab',{name:'Compare',exact:true}).click();for(const side of ['A','B']){const chooser=p.waitForEvent('filechooser');await p.getByRole('button',{name:'Open luminaire '+side,exact:true}).click();await(await chooser).setFiles('tests/fixtures/ldt/symmetry-4.ldt');await p.waitForFunction(side=>document.querySelector('[aria-label="Luminaire '+side+'"]')?.textContent.includes('symmetry-4.ldt'),side);}
 assert.ok((await p.locator('.legend-row').innerText()).includes('symmetry-4.ldt'));checks.push('Independent A/B LDT inputs and curves');
 await p.getByRole('button',{name:'Library for A',exact:true}).click();await p.getByLabel('Search luminaires').fill('Commercial');await p.getByRole('dialog').getByRole('button',{name:'Open',exact:true}).click();await p.getByRole('dialog').waitFor({state:'detached'});assert.match(await p.getByRole('combobox',{name:'Luminaire A',exact:true}).innerText(),/Commercial/);checks.push('Library targets A without changing editing document');
 await p.getByRole('tab',{name:'Visualize',exact:true}).click();await choose(p,'View','Iso-illuminance');await p.locator('.template-svg').waitFor();const paths=await p.locator('.template-svg path').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('d')));await p.getByLabel('Mounting Height (MH):').fill('10');await choose(p,'Illuminance Units','Lux');assert.ok(Math.abs(Number(await p.getByLabel('Mounting Height (MH):').inputValue())-3.048)<1e-8);assert.deepEqual(await p.locator('.template-svg path').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('d'))),paths);checks.push('Height and unit changes reuse vector geometry');
 // Test browser font enumeration with a controlled permission-success response; native enumeration is verified separately.
 await p.evaluate(()=>{window.queryLocalFonts=async()=>[{family:'DejaVu Serif'},{family:'DejaVu Sans'}]});
 await p.getByRole('tab',{name:'Reports',exact:true}).click();await p.getByRole('button',{name:'Load system fonts',exact:true}).click();await choose(p,'Report Font','DejaVu Serif');assert.match(await p.locator('.report-paper').evaluate(el=>getComputedStyle(el).fontFamily),/DejaVu Serif/);
 await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.report-paper')).zoom)<1);
 const fitZoom=Number(await p.locator('.report-paper').evaluate(el=>getComputedStyle(el).zoom));
 await p.getByRole('separator',{name:'Resize Luminaire Inspector'}).press('End');
 await p.waitForFunction(fitZoom=>Number(getComputedStyle(document.querySelector('.report-paper')).zoom)<fitZoom,fitZoom);
 await p.getByRole('separator',{name:'Resize Luminaire Inspector'}).press('Home');
 assert.match(await p.getByRole('combobox',{name:'Report Zoom',exact:true}).innerText(),/Fit/);
 assert.ok(await p.locator('.paper-container').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Fit must show the entire report width');
 await p.emulateMedia({media:'print'});
 assert.equal(await p.locator('.report-paper').evaluate(el=>getComputedStyle(el).zoom),'1');
 assert.equal(await p.locator('.canvas-container').evaluate(el=>getComputedStyle(el).display),'block');
 assert.equal(await p.locator('.cu-report-table').evaluate(el=>getComputedStyle(el).breakInside),'avoid');
 await printPdf(p,'indoor-default-fit');
 checks.push('Default Fit preview stays within the viewport and prints complete tables');
 await choose(p,'Report Zoom','150%');assert.equal(await p.locator('.report-paper').evaluate(el=>getComputedStyle(el).zoom),'1.5');
 await choose(p,'Report Font Scale','120%');
 const paper=p.locator('.report-paper');assert.equal(await paper.evaluate(el=>getComputedStyle(el).fontSize),'13.2px');assert.equal(await paper.evaluate(el=>getComputedStyle(el).zoom),'1.5');
 await p.emulateMedia({media:'print'});assert.equal(await paper.evaluate(el=>getComputedStyle(el).zoom),'1');assert.equal(await paper.evaluate(el=>getComputedStyle(el).fontSize),'13.2px');
 assert.equal(await paper.evaluate(el=>getComputedStyle(el).display),'block');
 assert.equal(await paper.locator('.doc-section').first().evaluate(el=>getComputedStyle(el).breakInside),'avoid');
 await p.emulateMedia({media:'screen'});
 for(const type of ['Indoor','Roadway','Floodlight']){
  await p.getByRole('group',{name:'Report Type',exact:true}).getByRole('button',{name:type,exact:true}).click();
  download=p.waitForEvent('download');await p.getByRole('button',{name:'Export HTML Report',exact:true}).click();
  text=await fs.readFile(await(await download).path(),'utf8');assert.match(text,/DejaVu Serif/);assert.match(text,/--report-font-scale: 1\.2;/);assert.match(text,/<svg/);assert.doesNotMatch(text,/<script|<link[^>]+href=|report-preview-zoom/i);
  assert.match(text,/SYNTHETIC-NOT-FOR-DESIGN/);assert.match(text,/420\.5 × 250 × 80 mm/);
  assert.match(text,/10 \/ 42\.75 \/ 30 \/ 40 mm/);assert.match(text,/tw\/6500/);assert.match(text,/1B\/86/);
  assert.doesNotMatch(text,/Optical Testing Lab|2024-05-15/);
  if(type==='Indoor'){
   assert.match(text,/Zonal Lumen Summary/);assert.match(text,/Spacing Criterion \(Diagonal\)/);
   assert.match(text,/C0° \/ C180° \(solid\)/);assert.doesNotMatch(text,/Candela Tabulation/);
   const expected=await p.evaluate(async()=>{
    const {parseEULUMDAT}=await import('/src/core/eulumdatConverter.ts');
    const room=parseEULUMDAT(await (await fetch('/tests/fixtures/ldt/symmetry-3.ldt')).text()).calculated.ugrTable.rows.find(row=>row.roomX===4&&row.roomY===8);
    return room.crosswise.ugr70_50_20;
   });
   assert.equal(Number(await p.getByRole('row').filter({hasText:'Estimated UGR (Crosswise 4H×8H)'}).locator('td').last().innerText()),expected);
   await p.getByRole('checkbox',{name:'Candela appendix',exact:true}).check();
   const appendix=p.locator('.candela-appendix');await appendix.waitFor();
   assert.equal(await appendix.locator('tbody td').first().innerText(),'50');
   const appendixDownload=p.waitForEvent('download');await p.getByRole('button',{name:'Export HTML Report',exact:true}).click();
   const appendixHtml=await fs.readFile(await(await appendixDownload).path(),'utf8');assert.match(appendixHtml,/Candela Tabulation/);
   const standalone=await browser.newPage();
   try {
    await standalone.setContent(appendixHtml);
    await standalone.emulateMedia({media:'print'});
    const table=standalone.locator('.candela-appendix');
    assert.equal(await table.evaluate(el=>getComputedStyle(el).breakBefore),'page');
    assert.equal(await table.locator('thead').first().evaluate(el=>getComputedStyle(el).display),'table-header-group');
    assert.equal(await table.locator('tbody tr').first().evaluate(el=>getComputedStyle(el).breakInside),'avoid');
    await printPdf(standalone,'standalone-indoor-appendix');
   } finally {await standalone.close();}
   await p.getByRole('checkbox',{name:'Candela appendix',exact:true}).uncheck();
  }
  await printPdf(p,type.toLowerCase());
 }
 checks.push('LDT report exports include edited geometry, lamp data and measurement report');
 const iesContent=(await p.evaluate(async()=>{
  const {COMMERCIAL_DOWNLIGHT_IES}=await import('/src/core/samples.ts');return COMMERCIAL_DOWNLIGHT_IES;
 })).replace('[TEST] LAB-SAMPLE-01','[TEST] IES-SOURCE-CHECK\n[ISSUEDATE] 2026-01-01');
 await p.locator('input[type=file]').first().setInputFiles({name:'report-ies.ies',mimeType:'text/plain',buffer:Buffer.from(iesContent)});
 await p.getByRole('group',{name:'Report Type',exact:true}).getByRole('button',{name:'Indoor',exact:true}).click();
 const iesPaper=p.locator('.report-paper');await iesPaper.getByText('IES-SOURCE-CHECK',{exact:true}).waitFor();
 assert.match(await iesPaper.innerText(),/Issue date 2026-01-01/);
 assert.match(await iesPaper.innerText(),/Relative · 1 lamp · 4200 lm per lamp/);
 assert.match(await iesPaper.innerText(),/Rectangular · 0\.2 × 0\.2 × 0 m/);
 checks.push('Indoor reports show IES source details and offer an optional candela appendix');
 await printPdf(p,'indoor-ies');
 // Manufacturer identifiers may contain long strings without spaces.
 const longMetadata=(await fs.readFile('tests/fixtures/ldt/symmetry-3.ldt','utf8')).replace('Test LED','Luminaire_Manufacturer_Model_'.repeat(8));
 await p.locator('input[type=file]').first().setInputFiles({name:'long-metadata.ldt',mimeType:'text/plain',buffer:Buffer.from(longMetadata)});await p.waitForFunction(()=>document.querySelector('.file-name')?.textContent.includes('long-metadata.ldt'));
 const columns=await p.locator('.report-paper .meta-col').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));assert.ok(Math.max(...columns)-Math.min(...columns)<2,'Long identifiers must not collapse metadata columns');checks.push('Long report metadata wraps within equal columns');
 const divider=await p.getByRole('separator',{name:'Resize Luminaire Inspector'}).boundingBox();const x=divider.x+divider.width/2;const y=divider.y+30;
 const splitter=p.getByRole('separator',{name:'Resize Luminaire Inspector'});const initialWidth=Number(await splitter.getAttribute('aria-valuenow'));
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+50,y,{steps:5});await p.mouse.up();assert.equal(Number(await splitter.getAttribute('aria-valuenow')),initialWidth+50);
 await splitter.press('Home');assert.equal(await splitter.getAttribute('aria-valuenow'),await splitter.getAttribute('aria-valuemin'));
 await p.getByText('Identity & Source',{exact:true}).click();const longValue=p.locator('.side-inspector .data-kv .v').filter({hasText:'Luminaire_Manufacturer_Model_'});assert.ok(await longValue.evaluate(el=>el.scrollWidth<=el.clientWidth));
 const uiFont=await p.locator('.ribbon-tabs > button').first().evaluate(el=>getComputedStyle(el).fontFamily);assert.equal(uiFont,await p.locator('html').evaluate(el=>getComputedStyle(el).fontFamily));checks.push('Report font reaches all three HTML/PDF outputs without changing UI fonts');
 await p.getByRole('tab',{name:'Visualize',exact:true}).click();await p.getByRole('tab',{name:'Reports',exact:true}).click();assert.match(await p.getByRole('combobox',{name:'Report Font',exact:true}).innerText(),/DejaVu Serif/);assert.match(await p.getByRole('combobox',{name:'Report Zoom',exact:true}).innerText(),/150%/);assert.match(await p.getByRole('combobox',{name:'Report Font Scale',exact:true}).innerText(),/120%/);checks.push('Report settings persist across view changes');
 // Exercise preset generation through its real UI, including signed Type B output.
 await p.getByRole('tab',{name:'File',exact:true}).click();
 for(const preset of ['LED Downlight','Office Batwing','UFO High Bay','NEMA Floodlight','Direct / Indirect','Asymmetric Wall Wash']){
  await command(p,'New Luminaire');await p.getByRole('dialog').waitFor();await p.getByRole('button').filter({has:p.getByText(preset,{exact:true})}).click();await p.getByRole('button',{name:'Create & Load Luminaire',exact:true}).click();await p.getByRole('dialog').waitFor({state:'detached'});assert.doesNotMatch(await p.locator('.status-bar').innerText(),/error|failed/i);
 }
 checks.push('Preset creation including genuine Type B floodlight');
 const denied=await browser.newPage();await denied.goto(testUrl);await denied.evaluate(()=>{window.queryLocalFonts=async()=>{throw new Error('Font permission denied')}});await denied.getByRole('tab',{name:'Reports',exact:true}).click();await denied.getByRole('button',{name:'Load system fonts',exact:true}).click();await denied.getByText('Font permission denied',{exact:true}).waitFor();assert.match(await denied.getByRole('combobox',{name:'Report Font',exact:true}).innerText(),/System default/);await denied.close();checks.push('Browser font permission denial preserves default');
 assert.deepEqual(errors,[]);await fs.writeFile(output+'/ui-results.json',JSON.stringify({matrix,checks,errors},null,2));console.log('UI workflow checks passed.');
}finally{await browser.close();server?.kill();}
