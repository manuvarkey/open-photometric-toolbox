<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { reportFontCSS } from "../services/systemFonts";
import { polarPath } from "../utils/plotPaths";
import { luminousOpeningShape } from "../core/indoorPhotometry";
import { anglesFromDirection, directionFromAngles } from "../core/photometricSampling";
import type { PhotometricData } from "../core/types";
import "./reportPagination.css";
import reportPaginationCSS from "./reportPagination.css?raw";

const props = defineProps<{
  data: PhotometricData;
  reportType: "indoor" | "roadway" | "floodlight";
  fontFamily: string;
  fontScale: number;
  zoom: number | "fit";
  fontMessage: string;
  includeCandelaAppendix: boolean;
}>();

const fontStyle = computed(() => reportFontCSS(props.fontFamily));
const paperContainer = ref<HTMLElement>();
const paper = ref<HTMLElement>();
const fitZoom = ref(1);
const previewZoom = computed(() => props.zoom === "fit" ? fitZoom.value : props.zoom / 100);
let resizeObserver: ResizeObserver | undefined;
onMounted(() => {
  if (!paperContainer.value || !paper.value) return;
  resizeObserver = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width > 0 && paper.value?.offsetWidth) {
      fitZoom.value = Math.min(1, entry.contentRect.width / paper.value.offsetWidth);
    }
  });
  resizeObserver.observe(paperContainer.value);
});
onBeforeUnmount(() => resizeObserver?.disconnect());

// Report Title
const reportTitle = computed(() => {
  if (props.reportType === "indoor") return "Indoor Photometric Luminaire Report";
  if (props.reportType === "roadway") return "Roadway Luminaire Classification Report (IES RP-8 / TM-15)";
  return "Outdoor Architectural Floodlight Report (NEMA Beam Classification)";
});

// Print report
async function printReport() {
  await document.fonts.ready;
  window.print();
}

// Download HTML
async function downloadHtmlReport() {
  const element = paper.value;
  if (!element) return;
  const title = `${reportTitle.value} — ${props.data.fileName}`
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

  const style = getComputedStyle(element);
  const typography = ["--report-size-body", "--report-size-caption", "--report-size-title", "--report-font-scale"]
    .map(token => token + ": " + style.getPropertyValue(token).trim() + ";").join(" ");
  const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    :root { ${typography} }
    body { font-family: ${fontStyle.value}; margin: 30px; color: #18181b; background: #fff; line-height: 1.4; font-size: calc(var(--report-size-body) * var(--report-font-scale, 1)); }
    h1 { font-size: calc(var(--report-size-title) * var(--report-font-scale, 1)); margin: 0 0 4px; color: #0f172a; }
    h2 { font-size: calc(var(--report-size-body) * var(--report-font-scale, 1)); margin: 12px 0 6px; color: #334155; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: calc(var(--report-size-body) * var(--report-font-scale, 1)); }
    th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
    th { background: #f1f5f9; color: #475569; }
    .text-right { text-align: right; }
    .header-box { border: 1px solid #94a3b8; padding: 12px; margin-bottom: 16px; border-radius: 4px; background: #f8fafc; }
    .header-title-row { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; }
    .report-type-badge { background: #d97706; color: white; padding: 3px 8px; border-radius: 3px; font-weight: bold; font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1)); text-transform: uppercase; }
    .meta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; font-size: calc(var(--report-size-body) * var(--report-font-scale, 1)); }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .badge { display: inline-block; padding: 2px 6px; background: #e2e8f0; border-radius: 3px; font-weight: bold; }
    .doc-section { margin-bottom: 16px; }
    .section-title { font-weight: bold; font-size: calc(var(--report-size-body) * var(--report-font-scale, 1)); color: #334155; margin-bottom: 6px; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 2px; }
    .polar-svg { width: 100%; max-width: 260px; height: auto; display: block; margin: 0 auto; }
    .doc-header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 14px; }
    .doc-title-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 10px; }
    .doc-title-row > :first-child { min-width: 0; flex: 1; overflow-wrap: anywhere; }
    .doc-badge-col { flex: none; }
    .doc-subtitle, .polar-caption { color: #64748b; }
    .report-stamp { white-space: nowrap; background: #0f172a; color: #fff; padding: 3px 8px; font-weight: bold; font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1)); }
    .luminaire-meta-box { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 14px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 8px 12px; }
    .meta-col { min-width: 0; overflow-wrap: anywhere; display: flex; flex-direction: column; gap: 2px; }
    .polar-summary-section { display: grid; grid-template-columns: 240px 1fr; gap: 16px; margin-bottom: 14px; }
    .polar-box { display: flex; flex-direction: column; align-items: center; }
    .report-polar-svg { width: 180px; height: 180px; }
    .candela-appendix th, .candela-appendix td { text-align: right; }
    .cu-report-table th, .cu-report-table td { font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1)); padding: 2px 3px; text-align: center; }
    .doc-footer { margin-top: 24px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1)); color: #94a3b8; text-align: center; }
    @media print { body { margin: 0; } }
    ${reportPaginationCSS}
  </style>
</head>
<body>
  <main id="printable-report-content">${element.innerHTML}</main>
</body>
</html>`;

  const defaultFileName = `${props.data.fileName.replace(/\.(ies|ldt|txt)$/i, "")}_${props.reportType}_report.html`;

  if (isTauri()) {
    try {
      const filePath = await save({
        defaultPath: defaultFileName,
        filters: [{ name: "HTML Report", extensions: ["html", "htm"] }],
      });
      if (filePath) {
        await writeTextFile(filePath, htmlContent);
        alert(`HTML Report successfully saved to:\n${filePath}`);
        return;
      }
      return;
    } catch (err) {
      console.warn("Tauri file dialog failed, falling back to browser download:", err);
    }
  }

  // Browser download fallback
  const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

defineExpose({ printReport, downloadHtmlReport });

// Polar SVG path
const cx = 150;
const cy = 150;
const rMax = 120;
const peak = computed(() => props.data.calculated.maxCandela);
const peakPlane = computed(() => {
  const { photometricType } = props.data;
  const { verticalAngle, horizontalAngle } = peak.value;
  return photometricType === 1 ? horizontalAngle % 180
    : anglesFromDirection(1, directionFromAngles(photometricType, verticalAngle, horizontalAngle)).horizontal % 180;
});
const polarTicks = [0.25, 0.5, 0.75, 1];
const polarMaximum = computed(() => Math.max(1, peak.value.intensity));
const polarSvgPath = computed(() => polarPath(props.data, cx, cy, rMax, polarMaximum.value));
const peakSvgPath = computed(() => peakPlane.value > 0.0001
  ? polarPath(props.data, cx, cy, rMax, polarMaximum.value, peakPlane.value) : "");
const ldt = computed(() => props.data.eulumdat);
const ldtLamp = computed(() => ldt.value?.lampSets[0]);
const relative = computed(() => props.data.lumensPerLamp > 0);
const opening = computed(() => {
  const { luminousLength, luminousWidth, luminousHeight, unitsType } = props.data;
  const shape = luminousOpeningShape(luminousLength, luminousWidth, luminousHeight);
  const unit = unitsType === 1 ? "ft" : "m";
  const circular = shape === "Circular" || shape === "Vertical cylinder";
  const dimensions = [circular ? luminousWidth : luminousLength, luminousWidth, luminousHeight].map(Math.abs).join(" × ");
  return { shape, dimensions, unit };
});
const ugrRoom = computed(() => props.data.calculated.ugrTable.rows.find(row => row.roomX === 4 && row.roomY === 8));
const showCandelaAppendix = computed(() => props.reportType === "indoor" && props.includeCandelaAppendix);
const candelaColumns = computed(() => showCandelaAppendix.value
  ? Array.from({ length: Math.ceil(props.data.horizontalAngles.length / 8) }, (_, index) => ({
    start: index * 8,
    angles: props.data.horizontalAngles.slice(index * 8, (index + 1) * 8),
  })) : []);
// A bounded table fits on a page at the report's supported font scales.
// Separate headers also work in WebKit, which drops automatic repeated headers.
const candelaRows = computed(() => showCandelaAppendix.value
  ? Array.from({ length: Math.ceil(props.data.verticalAngles.length / 24) }, (_, index) => ({
    start: index * 24,
    angles: props.data.verticalAngles.slice(index * 24, (index + 1) * 24),
  })) : []);
const angleText = (value: number) => String(Number(value.toFixed(2)));
const candelaText = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3, useGrouping: false });
</script>

<template>
  <div class="reports-root">
    <p v-if="fontMessage" class="font-status no-print" role="status">{{ fontMessage }}</p>
    <div ref="paperContainer" class="paper-container">
      <div ref="paper" id="printable-report-content" class="report-paper" :style="{
        fontFamily: fontStyle,
        '--report-preview-zoom': previewZoom,
        '--report-font-scale': fontScale,
      }">
        <!-- Report Header -->
        <header class="doc-header">
          <div class="doc-title-row">
            <div>
              <h1 class="doc-main-title">{{ reportTitle }}</h1>
              <div class="doc-subtitle">File: {{ data.fileName }} • Standard: {{ data.headerVersion }}</div>
            </div>
            <div class="doc-badge-col">
              <span class="report-stamp">PHOTOMETRIC TOOLBOX</span>
            </div>
          </div>

          <div class="luminaire-meta-box">
            <div class="meta-col">
              <div><strong>Catalog:</strong> {{ data.keywords["LUMCAT"] || "—" }}</div>
              <div><strong>Luminaire:</strong> {{ data.keywords["LUMINAIRE"] || "—" }}</div>
              <div><strong>Manufacturer:</strong> {{ data.keywords["MANUFAC"] || "—" }}</div>
            </div>
            <div class="meta-col">
              <div><strong>Lamp:</strong> {{ data.keywords["LAMP"] || "—" }}</div>
              <div><strong>Input Watts:</strong> {{ data.inputWatts.toFixed(1) }} W</div>
              <div><strong>{{ ldt ? "Measurement report" : "Test lab" }}:</strong> {{ data.keywords[ldt ? "TEST" : "TESTLAB"] || "—" }}</div>
            </div>
            <div class="meta-col">
              <div><strong>Total Lumens:</strong> {{ data.calculated.totalLuminaireLumens.toLocaleString() }} lm</div>
              <div><strong>Luminous Efficacy:</strong> {{ data.calculated.efficacyLER }} lm/W</div>
              <div v-if="ldt"><strong>Date / user</strong> {{ data.keywords.DATE || "—" }}</div>
              <div v-else-if="data.keywords.ISSUEDATE"><strong>Issue date</strong> {{ data.keywords.ISSUEDATE }}</div>
              <div v-else><strong>Test date</strong> {{ data.keywords.DATE || "—" }}</div>
            </div>
          </div>
        </header>

        <!-- Polar Curve & High-Level Summary -->
        <section class="polar-summary-section">
          <div class="polar-box">
            <div class="section-title">Candela Distribution Curve</div>
            <svg viewBox="0 0 300 300" class="report-polar-svg">
              <circle v-for="tick in polarTicks" :key="tick" :cx="cx" :cy="cy" :r="rMax * tick" fill="none" stroke="#cbd5e1" :stroke-dasharray="tick === 1 ? undefined : '3,3'" />
              <line :x1="cx" y1="10" :x2="cx" y2="290" stroke="#cbd5e1" />
              <line x1="10" :y1="cy" x2="290" :y2="cy" stroke="#cbd5e1" />
              <path :d="polarSvgPath" fill="rgba(6, 182, 212, 0.25)" stroke="#0284c7" stroke-width="2" />
              <path v-if="peakSvgPath" :d="peakSvgPath" fill="none" stroke="#9a3412" stroke-width="2" stroke-dasharray="5 3" />
              <g fill="#334155" font-size="13">
                <text v-for="tick in polarTicks" :key="tick" :x="cx + 6" :y="cy - rMax * tick - 3">{{ Math.round(polarMaximum * tick) }}</text>
                <text :x="cx" y="292" text-anchor="middle">0°</text>
                <text x="284" :y="cy - 6" text-anchor="end">90°</text>
                <text :x="cx" y="17" text-anchor="middle">180°</text>
              </g>
            </svg>
            <div class="polar-caption">C0° / C180° (solid) · Scale in cd</div>
            <div v-if="peakSvgPath" class="polar-caption">Peak plane C{{ angleText(peakPlane) }}° / C{{ angleText(peakPlane + 180) }}° (dashed)</div>
            <div class="polar-caption">Peak {{ peak.intensity }} cd · {{ data.photometricType === 2 ? 'Type B ' : '' }}V {{ peak.verticalAngle }}° · H {{ peak.horizontalAngle }}°</div>
          </div>

          <div class="summary-box">
            <div class="section-title">Photometric Summary Characteristics</div>
            <table class="report-table">
              <tbody>
                <tr v-if="relative"><td>Total Lamp Lumens:</td><td class="text-right">{{ data.calculated.totalLampLumens.toLocaleString() }} lm</td></tr>
                <tr><td>Total Luminaire Lumens:</td><td class="text-right"><strong>{{ data.calculated.totalLuminaireLumens.toLocaleString() }} lm</strong></td></tr>
                <tr v-if="relative"><td>Luminaire Efficiency:</td><td class="text-right">{{ data.calculated.efficiency }}%</td></tr>
                <tr><td>Downward Lumens:</td><td class="text-right">{{ data.calculated.downwardLumens.toLocaleString() }} lm ({{ Math.round((data.calculated.downwardLumens / (data.calculated.totalLuminaireLumens || 1)) * 100) }}%)</td></tr>
                <tr><td>Upward Lumens:</td><td class="text-right">{{ data.calculated.upwardLumens.toLocaleString() }} lm ({{ Math.round((data.calculated.upwardLumens / (data.calculated.totalLuminaireLumens || 1)) * 100) }}%)</td></tr>
                <tr><td>CIE Luminaire Classification:</td><td class="text-right"><strong>{{ data.calculated.cieClassification }}</strong></td></tr>
                <tr><td>IES TM-15 BUG Rating:</td><td class="text-right"><span class="badge">{{ data.calculated.bugRating.fullRating }}</span></td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section v-if="ldt" class="doc-section">
          <div class="section-title">EULUMDAT Record Details</div>
          <table class="report-table ldt-record-table">
            <tbody>
              <tr>
                <th scope="row">Body dimensions (L × W × H)</th>
                <td>{{ ldt.bodyDimensionsMm.join(" × ") }} mm</td>
              </tr>
              <tr>
                <th scope="row">Luminous opening</th>
                <td v-if="ldt.luminousArea.widthMm === 0 && ldt.luminousArea.lengthMm > 0">Ø {{ ldt.luminousArea.lengthMm }} mm</td>
                <td v-else>{{ ldt.luminousArea.lengthMm }} × {{ ldt.luminousArea.widthMm }} mm</td>
              </tr>
              <tr>
                <th scope="row">Opening heights (C0 / C90 / C180 / C270)</th>
                <td>{{ ldt.luminousArea.heightsMm.join(" / ") }} mm</td>
              </tr>
              <tr v-if="ldtLamp?.colorTemperature || ldtLamp?.colorRendering">
                <th scope="row">Lamp set 1</th>
                <td>
                  <div v-if="ldtLamp?.colorTemperature">Colour appearance / temperature {{ ldtLamp.colorTemperature }}</div>
                  <div v-if="ldtLamp?.colorRendering">Colour rendering {{ ldtLamp.colorRendering }}</div>
                </td>
              </tr>
              <tr>
                <th scope="row">Recorded photometry</th>
                <td>Downward flux fraction {{ ldt.downwardFluxFraction.toFixed(2) }}% · Light output ratio {{ ldt.lightOutputRatio.toFixed(2) }}%</td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- REPORT-SPECIFIC BODY SECTIONS -->

        <!-- 1. INDOOR REPORT DETAILS -->
        <template v-if="reportType === 'indoor'">
          <div :class="{ 'grid-2': data.fileFormat === 'IES' }">
            <section class="doc-section" v-if="data.fileFormat === 'IES'">
              <div class="section-title">IES Source Details</div>
              <table class="report-table">
                <tbody>
                  <tr v-if="data.keywords.TEST"><th scope="row">Test identifier</th><td>{{ data.keywords.TEST }}</td></tr>
                  <tr>
                    <th scope="row">Photometry</th>
                    <td>{{ relative ? 'Relative' : 'Absolute' }} · {{ data.lampCount }} {{ data.lampCount === 1 ? 'lamp' : 'lamps' }}<template v-if="relative"> · {{ data.lumensPerLamp }} lm per lamp</template></td>
                  </tr>
                  <tr><th scope="row">Ballast factor</th><td>{{ data.ballastFactor }}</td></tr>
                  <tr>
                    <th scope="row">Luminous opening (L × W × H)</th>
                    <td><template v-if="opening.shape">{{ opening.shape }} · </template>{{ opening.dimensions }} {{ opening.unit }}</td>
                  </tr>
                </tbody>
              </table>
            </section>

            <section class="doc-section">
              <div class="section-title">Zonal Lumen Summary</div>
              <table class="report-table">
                <thead><tr><th>Vertical zone</th><th class="text-right">Lumens</th><th v-if="relative" class="text-right">% Lamp</th><th class="text-right">% Luminaire</th></tr></thead>
                <tbody>
                  <tr v-for="zone in data.calculated.zonalSummary" :key="zone.range">
                    <td>{{ zone.range }}</td><td class="text-right">{{ zone.lumens.toLocaleString() }}</td>
                    <td v-if="relative" class="text-right">{{ zone.percentTotal.toFixed(1) }}</td>
                    <td class="text-right">{{ zone.percentLuminaire.toFixed(1) }}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          </div>

          <!-- Coefficients of Utilization Summary -->
          <section class="doc-section">
            <div class="section-title">Coefficients of Utilization (Zonal Cavity Method) — Effective Floor Cavity 20%</div>
            <table class="report-table cu-report-table">
              <thead>
                <tr>
                  <th rowspan="2">RCR</th>
                  <th colspan="4">RC 80%</th>
                  <th colspan="4">RC 70%</th>
                  <th colspan="3">RC 50%</th>
                  <th colspan="3">RC 30%</th>
                  <th colspan="3">RC 10%</th>
                  <th rowspan="2">0%</th>
                </tr>
                <tr>
                  <th>70</th><th>50</th><th>30</th><th>10</th>
                  <th>70</th><th>50</th><th>30</th><th>10</th>
                  <th>50</th><th>30</th><th>10</th>
                  <th>50</th><th>30</th><th>10</th>
                  <th>50</th><th>30</th><th>10</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in data.calculated.cuTable.rows.slice(0, 11)" :key="r.rcr">
                  <td><strong>{{ r.rcr }}</strong></td>
                  <td>{{ r.cuValues['80_70']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['80_50']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['80_30']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['80_10']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['70_70']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['70_50']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['70_30']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['70_10']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['50_50']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['50_30']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['50_10']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['30_50']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['30_30']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['30_10']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['10_50']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['10_30']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['10_10']?.toFixed(2) }}</td>
                  <td>{{ r.cuValues['0_0']?.toFixed(2) }}</td>
                </tr>
              </tbody>
            </table>
          </section>

          <!-- Luminance Table & Spacing Criteria -->
          <div class="grid-2">
            <section class="doc-section">
              <div class="section-title">Average Luminance Data (cd/m²)</div>
              <p v-if="data.calculated.luminanceTable.every(row => row.cd0 === null)">Luminous opening area unavailable for calculation.</p>
              <table class="report-table">
                <thead>
                  <tr>
                    <th>Vertical Angle</th>
                    <th class="text-right">0° (Along)</th>
                    <th class="text-right">45°</th>
                    <th class="text-right">90° (Across)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="lum in data.calculated.luminanceTable" :key="lum.angle">
                    <td>{{ lum.angle }}°</td>
                    <td class="text-right">{{ lum.cd0?.toLocaleString() ?? "—" }}</td>
                    <td class="text-right">{{ lum.cd45?.toLocaleString() ?? "—" }}</td>
                    <td class="text-right">{{ lum.cd90?.toLocaleString() ?? "—" }}</td>
                  </tr>
                </tbody>
              </table>
            </section>

            <section class="doc-section">
              <div class="section-title">Spacing Criteria & Glare</div>
              <table class="report-table">
                <tbody>
                  <tr><td>Spacing Criterion (0°–180°)</td><td class="text-right"><strong>{{ data.calculated.cuTable.spacingCriteria.along0?.toFixed(2) ?? "—" }}</strong></td></tr>
                  <tr><td>Spacing Criterion (90°–270°)</td><td class="text-right"><strong>{{ data.calculated.cuTable.spacingCriteria.across90?.toFixed(2) ?? "—" }}</strong></td></tr>
                  <tr><td>Spacing Criterion (Diagonal)</td><td class="text-right"><strong>{{ data.calculated.cuTable.spacingCriteria.diagonal?.toFixed(2) ?? "—" }}</strong></td></tr>
                  <tr><td>Estimated UGR (Crosswise 4H×8H)</td><td class="text-right">{{ ugrRoom?.crosswise.ugr70_50_20 ?? "—" }}</td></tr>
                  <tr><td>Estimated UGR (Endwise 4H×8H)</td><td class="text-right">{{ ugrRoom?.endwise.ugr70_50_20 ?? "—" }}</td></tr>
                </tbody>
              </table>
            </section>
          </div>
          <section v-if="showCandelaAppendix" class="doc-section candela-appendix">
            <div class="section-title">Candela Tabulation</div>
            <p>Document angles ({{ data.photometricType === 1 ? 'Type C' : 'Type B' }}). Rows are vertical angles and columns are horizontal angles. Values are in cd.</p>
            <template v-for="planes in candelaColumns" :key="planes.start">
              <table v-for="rows in candelaRows" :key="rows.start" class="report-table">
                <thead><tr><th scope="col">V / H</th><th scope="col" v-for="angle in planes.angles" :key="angle">{{ angle }}°</th></tr></thead>
                <tbody>
                  <tr v-for="(angle, row) in rows.angles" :key="angle">
                    <th scope="row">{{ angle }}°</th>
                    <td v-for="(plane, column) in planes.angles" :key="plane">{{ candelaText.format(data.candela[planes.start + column][rows.start + row] * data.multiplier) }}</td>
                  </tr>
                </tbody>
              </table>
            </template>
          </section>
        </template>

        <!-- 2. ROADWAY REPORT DETAILS -->
        <template v-else-if="reportType === 'roadway'">
          <section class="doc-section">
            <div class="section-title">IES RP-8 Roadway Classification Summary</div>
            <table class="report-table">
              <tbody>
                <tr>
                  <td><strong>IES Roadway Lateral Type:</strong></td>
                  <td><span class="badge">{{ data.calculated.roadwayClassification.iesType }}</span></td>
                  <td><strong>Longitudinal Classification:</strong></td>
                  <td><span class="badge">{{ data.calculated.roadwayClassification.longitudinalClassification }}</span></td>
                </tr>
                <tr>
                  <td><strong>Cutoff Classification (RP-8):</strong></td>
                  <td><span class="badge">{{ data.calculated.roadwayClassification.cutoffClassification }}</span></td>
                  <td><strong>IES TM-15 BUG Rating:</strong></td>
                  <td><span class="badge">{{ data.calculated.bugRating.fullRating }}</span></td>
                </tr>
                <tr>
                  <td>Max Candela (cd/1000 lm):</td>
                  <td>{{ data.calculated.roadwayClassification.maxIntensityRatio }} cd/klm</td>
                  <td>Max Candela Transverse Distance:</td>
                  <td>{{ data.calculated.roadwayClassification.halfMaxTransverseRatio }} MH</td>
                </tr>
              </tbody>
            </table>
          </section>

          <!-- LCS Table -->
          <section class="doc-section">
            <div class="section-title">Luminaire Classification System (LCS) Secondary Zones</div>
            <table class="report-table">
              <thead>
                <tr>
                  <th>Zone Group</th>
                  <th>Zone Range</th>
                  <th class="text-right">Lumens</th>
                  <th class="text-right">% Luminaire</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>Backlight Low (BL)</td><td>0° - 30°</td><td class="text-right">{{ data.calculated.bugRating.zones.bl }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.bl / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
                <tr><td>Backlight Medium (BM)</td><td>30° - 60°</td><td class="text-right">{{ data.calculated.bugRating.zones.bm }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.bm / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
                <tr><td>Backlight High (BH)</td><td>60° - 80°</td><td class="text-right">{{ data.calculated.bugRating.zones.bh }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.bh / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
                <tr><td>Backlight Very High (BVH)</td><td>80° - 90°</td><td class="text-right">{{ data.calculated.bugRating.zones.bvh }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.bvh / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
                <tr><td>Forward Low (FL)</td><td>0° - 30°</td><td class="text-right">{{ data.calculated.bugRating.zones.fl }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.fl / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
                <tr><td>Forward Medium (FM)</td><td>30° - 60°</td><td class="text-right">{{ data.calculated.bugRating.zones.fm }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.fm / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
                <tr><td>Forward High (FH)</td><td>60° - 80°</td><td class="text-right">{{ data.calculated.bugRating.zones.fh }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.fh / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
                <tr><td>Uplight Low (UL)</td><td>90° - 100°</td><td class="text-right">{{ data.calculated.bugRating.zones.ul }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.ul / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
                <tr><td>Uplight High (UH)</td><td>100° - 180°</td><td class="text-right">{{ data.calculated.bugRating.zones.uh }} lm</td><td class="text-right">{{ (data.calculated.bugRating.zones.uh / (data.calculated.totalLuminaireLumens || 1) * 100).toFixed(1) }}%</td></tr>
              </tbody>
            </table>
          </section>
        </template>

        <!-- 3. FLOODLIGHT REPORT DETAILS -->
        <template v-else-if="reportType === 'floodlight'">
          <section class="doc-section">
            <div class="section-title">NEMA Beam & Field Spread Classification</div>
            <table class="report-table">
              <tbody>
                <tr>
                  <td><strong>NEMA Classification:</strong></td>
                  <td><span class="badge">{{ data.calculated.floodlightClassification.nemaFullClassification }}</span></td>
                  <td><strong>Total Luminaire Lumens:</strong></td>
                  <td>{{ data.calculated.totalLuminaireLumens.toLocaleString() }} lm</td>
                </tr>
                <tr>
                  <td><strong>Horizontal NEMA Type:</strong></td>
                  <td>Type {{ data.calculated.floodlightClassification.nemaTypeH }}</td>
                  <td><strong>Vertical NEMA Type:</strong></td>
                  <td>Type {{ data.calculated.floodlightClassification.nemaTypeV }}</td>
                </tr>
                <tr>
                  <td>Beam Angle (50% max cd):</td>
                  <td>{{ data.calculated.floodlightClassification.beamAngleH }}° H × {{ data.calculated.floodlightClassification.beamAngleV }}° V</td>
                  <td>Field Angle (10% max cd):</td>
                  <td>{{ data.calculated.floodlightClassification.fieldAngleH }}° H × {{ data.calculated.floodlightClassification.fieldAngleV }}° V</td>
                </tr>
                <tr>
                  <td>Beam Lumens:</td>
                  <td>{{ data.calculated.floodlightClassification.beamLumens.toLocaleString() }} lm</td>
                  <td>Beam Efficiency:</td>
                  <td>{{ data.calculated.floodlightClassification.beamEfficiency }}%</td>
                </tr>
                <tr>
                  <td>Field Lumens:</td>
                  <td>{{ data.calculated.floodlightClassification.fieldLumens.toLocaleString() }} lm</td>
                  <td>Field Efficiency:</td>
                  <td>{{ data.calculated.floodlightClassification.fieldEfficiency }}%</td>
                </tr>
              </tbody>
            </table>
          </section>
        </template>

        <!-- Footer / Certification -->
        <footer class="doc-footer">
          <div>Report generated via Open Photometric Toolbox • Photometric analysis report</div>
        </footer>
      </div>
    </div>
  </div>
</template>

<style scoped>
.reports-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--workspace);
  overflow: hidden;
}

.paper-container {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 20px;
  display: flex;
  justify-content: safe center;
}

.report-paper {
  background: #ffffff;
  color: #18181b;
  width: 820px;
  flex: none;
  zoom: var(--report-preview-zoom);
  min-height: 1050px;
  padding: 32px 36px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
  font-size: calc(var(--report-size-body) * var(--report-font-scale, 1));
  line-height: 1.4;
  display: flex;
  flex-direction: column;
}

.doc-header {
  border-bottom: 2px solid #0f172a;
  padding-bottom: 12px;
  margin-bottom: 14px;
}

.doc-title-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 10px;
}

.doc-title-row > :first-child { min-width: 0; flex: 1; overflow-wrap: anywhere; }
.doc-badge-col { flex: none; }

.doc-main-title {
  font-size: calc(var(--report-size-title) * var(--report-font-scale, 1));
  font-weight: 700;
  color: #0f172a;
  margin: 0;
}

.doc-subtitle {
  font-size: calc(var(--report-size-body) * var(--report-font-scale, 1));
  color: #64748b;
  margin-top: 2px;
}

.report-stamp {
  white-space: nowrap;
  font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1));
  font-weight: 700;
  letter-spacing: 0.05em;
  background: #0f172a;
  color: #fff;
  padding: 3px 8px;
  border-radius: 3px;
}

.luminaire-meta-box {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 14px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  padding: 8px 12px;
  border-radius: 4px;
  font-size: calc(var(--report-size-body) * var(--report-font-scale, 1));
}

.meta-col {
  min-width: 0;
  overflow-wrap: anywhere;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.meta-col strong {
  color: #475569;
}

.polar-summary-section {
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 16px;
  margin-bottom: 14px;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 14px;
}

.polar-box {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.report-polar-svg {
  width: 180px;
  height: 180px;
}

.polar-caption {
  font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1));
  color: #64748b;
  margin-top: 4px;
  text-align: center;
}

.section-title {
  font-size: calc(var(--report-size-body) * var(--report-font-scale, 1));
  font-weight: 700;
  color: #0f172a;
  border-bottom: 1px solid #cbd5e1;
  padding-bottom: 3px;
  margin-bottom: 6px;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}

.report-table {
  width: 100%;
  border-collapse: collapse;
  font-size: calc(var(--report-size-body) * var(--report-font-scale, 1));
}

.report-table th,
.report-table td {
  border: 1px solid #cbd5e1;
  padding: 3px 6px;
}

.report-table th {
  background: #f1f5f9;
  color: #475569;
  font-weight: 600;
}

.ldt-record-table th { text-align: left; width: 42%; }
.ldt-record-table td { overflow-wrap: anywhere; }

.cu-report-table th,
.cu-report-table td {
  font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1));
  padding: 2px 3px;
  text-align: center;
}

.badge {
  display: inline-block;
  padding: 1px 6px;
  background: #e2e8f0;
  border-radius: 3px;
  font-weight: 600;
  font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1));
}

.text-right {
  text-align: right;
}

.doc-section {
  margin-bottom: 12px;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.doc-footer {
  margin-top: auto;
  border-top: 1px solid #cbd5e1;
  padding-top: 8px;
  font-size: calc(var(--report-size-caption) * var(--report-font-scale, 1));
  color: #94a3b8;
  text-align: center;
}

/* Print styling rules */
@media print {
  .no-print {
    display: none !important;
  }
  .reports-root {
    background: #fff !important;
  }
  .paper-container {
    padding: 0 !important;
    overflow: visible !important;
  }
  .report-paper {
    width: 100% !important;
    box-shadow: none !important;
    padding: 0 !important;
  }
}
.font-status { padding: 4px 12px; font-size: var(--text-size-caption); color: var(--muted); background: var(--panel); }
</style>
