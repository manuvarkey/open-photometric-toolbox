<script setup lang="ts">
import { ref } from "vue";
import AppIcon from "./AppIcon.vue";
import ThemedSelect from "./ThemedSelect.vue";
import { eulumdatAfterUniformEdit, eulumdatLuminousDimensions } from "../core/eulumdatConverter";
import { computePhotometrics } from "../core/calculations";
import type { EulumdatMetadata, PhotometricData } from "../core/types";

const props = defineProps<{
  data: PhotometricData;
}>();

const emit = defineEmits<{
  (e: "save", updated: PhotometricData): void;
  (e: "close"): void;
}>();

// Form state
const lumcat = ref(props.data.keywords["LUMCAT"] || "");
const luminaire = ref(props.data.keywords["LUMINAIRE"] || "");
const manufac = ref(props.data.keywords["MANUFAC"] || "");
const lamp = ref(props.data.keywords["LAMP"] || "");
const testlab = ref(props.data.keywords["TESTLAB"] || "");
const date = ref(props.data.keywords["DATE"] || "");

const multiplier = ref(props.data.multiplier);
const ballastFactor = ref(props.data.ballastFactor);
const inputWatts = ref(props.data.inputWatts);
const lumensPerLamp = ref(props.data.lumensPerLamp);
const lampCount = ref(props.data.lampCount);

const luminousLength = ref(props.data.luminousLength);
const luminousWidth = ref(props.data.luminousWidth);
const luminousHeight = ref(props.data.luminousHeight);
const unitsType = ref<1 | 2>(props.data.unitsType);

const candelaScale = ref(1.0);
const error = ref("");
const ldt = props.data.eulumdat;
const bodyDimensionsMm = ref<EulumdatMetadata["bodyDimensionsMm"]>(ldt ? [...ldt.bodyDimensionsMm] : [0, 0, 0]);
const luminousArea = ref<EulumdatMetadata["luminousArea"]>(ldt
  ? { ...ldt.luminousArea, heightsMm: [...ldt.luminousArea.heightsMm] }
  : { lengthMm: 0, widthMm: 0, heightsMm: [0, 0, 0, 0] });
const colorTemperature = ref(ldt?.lampSets[0]?.colorTemperature ?? "");
const colorRendering = ref(ldt?.lampSets[0]?.colorRendering ?? "");
const bodyAxes = ["Length / diameter", "Width", "Height"];
const cPlanes = ["C0", "C90", "C180", "C270"];

function handleApply() {
  const { lengthMm, widthMm, heightsMm } = luminousArea.value;
  if (ldt && [...bodyDimensionsMm.value, lengthMm, widthMm, ...heightsMm]
    .some(value => !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER)) {
    error.value = "Enter a finite, nonnegative value in millimetres for each LDT dimension.";
    return;
  }
  error.value = "";
  const updatedKeywords = { ...props.data.keywords };
  for (const [key, value] of Object.entries({ LUMCAT: lumcat.value, LUMINAIRE: luminaire.value, MANUFAC: manufac.value, LAMP: lamp.value, TESTLAB: testlab.value, DATE: date.value })) {
    if (value) updatedKeywords[key] = value;
    else delete updatedKeywords[key];
  }

  // Clone and scale candela matrix if candelaScale != 1.0
  const scale = candelaScale.value > 0 ? candelaScale.value : 1.0;
  const newCandela = props.data.candela.map((plane) => plane.map((v) => v * scale));

  const newMult = multiplier.value;
  const newWatts = inputWatts.value;
  const dimensions = ldt ? eulumdatLuminousDimensions(luminousArea.value) : {
    luminousLength: luminousLength.value,
    luminousWidth: luminousWidth.value,
    luminousHeight: luminousHeight.value,
  };
  const units = ldt ? 2 : unitsType.value;

  // Re-run computation engine
  const calculated = computePhotometrics(
    props.data.verticalAngles,
    props.data.horizontalAngles,
    newCandela,
    lampCount.value,
    lumensPerLamp.value,
    newMult,
    newWatts,
    dimensions.luminousLength,
    dimensions.luminousWidth,
    dimensions.luminousHeight,
    units,
    props.data.photometricType
  );

  const updatedData: PhotometricData = {
    ...props.data,
    keywords: updatedKeywords,
    multiplier: newMult,
    ballastFactor: ballastFactor.value,
    inputWatts: newWatts,
    lumensPerLamp: lumensPerLamp.value,
    lampCount: lampCount.value,
    ...dimensions,
    unitsType: units,
    candela: newCandela,
    calculated,
  };

  const metadata = eulumdatAfterUniformEdit(props.data, updatedData, scale);
  if (metadata) {
    const [firstLamp, ...remainingLamps] = metadata.lampSets;
    updatedData.eulumdat = {
      ...metadata,
      bodyDimensionsMm: [...bodyDimensionsMm.value],
      luminousArea: { ...luminousArea.value, heightsMm: [...heightsMm] },
      lampSets: [{
        ...firstLamp,
        lampCount: (lumensPerLamp.value <= 0 ? -1 : 1) * lampCount.value,
        lampType: lamp.value,
        watts: newWatts,
        colorTemperature: colorTemperature.value.trim(),
        colorRendering: colorRendering.value.trim(),
      }, ...remainingLamps],
    };
  }
  emit("save", updatedData);
  emit("close");
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="editor-modal" role="dialog" aria-modal="true" aria-label="Photometric File Editor">
      <div class="editor-header">
        <div class="title-wrap">
          <AppIcon name="edit" :size="18" />
          <span>Photometric File Editor</span>
        </div>
        <button class="icon-button" aria-label="Close" @click="emit('close')">
          <AppIcon name="close" :size="14" />
        </button>
      </div>

      <div class="editor-body">
        <!-- Luminaire Identity -->
        <fieldset class="editor-section">
          <legend>Luminaire Identity Keywords</legend>
          <div class="form-grid">
            <div class="field">
              <label for="editor-field-1">[LUMCAT] Catalog Number</label>
              <input id="editor-field-1" v-model="lumcat" type="text" />
            </div>
            <div class="field">
              <label for="editor-field-2">[MANUFAC] Manufacturer</label>
              <input id="editor-field-2" v-model="manufac" type="text" />
            </div>
            <div class="field span-2">
              <label for="editor-field-3">[LUMINAIRE] Description</label>
              <input id="editor-field-3" v-model="luminaire" type="text" />
            </div>
            <div class="field span-2">
              <label for="editor-field-4">[LAMP] Lamp Description</label>
              <input id="editor-field-4" v-model="lamp" type="text" />
            </div>
            <template v-if="ldt">
              <div class="field">
                <label for="ldt-lamp-colour">Lamp set 1 colour appearance / temperature</label>
                <input id="ldt-lamp-colour" v-model="colorTemperature" type="text" />
              </div>
              <div class="field">
                <label for="ldt-lamp-rendering">Lamp set 1 colour rendering</label>
                <input id="ldt-lamp-rendering" v-model="colorRendering" type="text" />
              </div>
            </template>
            <div class="field">
              <label for="editor-field-5">[TESTLAB] Test Laboratory</label>
              <input id="editor-field-5" v-model="testlab" type="text" />
            </div>
            <div class="field">
              <label for="editor-field-6">[DATE] Test Date</label>
              <input id="editor-field-6" v-model="date" type="text" />
            </div>
          </div>
        </fieldset>

        <!-- Electrical & Photometric Parameters -->
        <fieldset class="editor-section">
          <legend>Electrical & Photometric Parameters</legend>
          <div class="form-grid four-col">
            <div class="field">
              <label for="editor-field-7">Input Watts (W)</label>
              <input id="editor-field-7" v-model.number="inputWatts" type="number" step="0.5" />
            </div>
            <div class="field">
              <label for="editor-field-8">Multiplier</label>
              <input id="editor-field-8" v-model.number="multiplier" type="number" step="0.01" />
            </div>
            <div class="field">
              <label for="editor-field-9">Lumens / Lamp</label>
              <input id="editor-field-9" v-model.number="lumensPerLamp" type="number" step="10" />
            </div>
            <div class="field">
              <label for="editor-field-10">Lamp Count</label>
              <input id="editor-field-10" v-model.number="lampCount" type="number" step="1" />
            </div>
          </div>
        </fieldset>

        <template v-if="ldt">
          <fieldset class="editor-section">
            <legend>Luminaire Body (mm)</legend>
            <div class="form-grid">
              <div v-for="(axis, index) in bodyAxes" :key="axis" class="field">
                <label :for="`ldt-body-${index}`">Body {{ axis.toLowerCase() }}</label>
                <input :id="`ldt-body-${index}`" v-model.number="bodyDimensionsMm[index]" type="number" min="0" step="any" />
              </div>
            </div>
          </fieldset>
          <fieldset class="editor-section">
            <legend>Luminous Opening (mm)</legend>
            <div class="form-grid">
              <div class="field">
                <label for="ldt-opening-length">Opening length / diameter</label>
                <input id="ldt-opening-length" v-model.number="luminousArea.lengthMm" type="number" min="0" step="any" />
              </div>
              <div class="field">
                <label for="ldt-opening-width">Opening width</label>
                <input id="ldt-opening-width" v-model.number="luminousArea.widthMm" type="number" min="0" step="any" aria-describedby="ldt-opening-width-hint" />
                <small id="ldt-opening-width-hint" class="field-hint">Use 0 for a circular opening.</small>
              </div>
              <div v-for="(plane, index) in cPlanes" :key="plane" class="field">
                <label :for="`ldt-opening-height-${index}`">Opening height {{ plane }}</label>
                <input :id="`ldt-opening-height-${index}`" v-model.number="luminousArea.heightsMm[index]" type="number" min="0" step="any" />
              </div>
            </div>
          </fieldset>
        </template>

        <!-- Luminous Dimensions -->
        <fieldset class="editor-section">
          <legend>{{ ldt ? "Intensity Scaling" : "Luminous Dimensions & Scaling" }}</legend>
          <div class="form-grid four-col">
            <template v-if="!ldt"><div class="field">
              <label for="editor-field-11">Length</label>
              <input id="editor-field-11" v-model.number="luminousLength" type="number" step="0.05" />
            </div>
            <div class="field">
              <label for="editor-field-12">Width</label>
              <input id="editor-field-12" v-model.number="luminousWidth" type="number" step="0.05" />
            </div>
            <div class="field">
              <label for="editor-field-13">Height</label>
              <input id="editor-field-13" v-model.number="luminousHeight" type="number" step="0.05" />
            </div>
            <div class="field">
              <label for="editor-field-14">Units</label>
              <ThemedSelect label="Units" v-model="unitsType" :options="[{label:'Feet',value:1},{label:'Metres',value:2}]" />
            </div></template>
            <div class="field span-2">
              <label for="editor-field-15">Candela Array Scale Factor</label>
              <input id="editor-field-15" v-model.number="candelaScale" type="number" step="0.05" />
              <small class="field-hint">1.0 = unchanged, 1.1 = +10% intensity</small>
            </div>
          </div>
        </fieldset>
      </div>

      <div class="editor-footer">
        <p v-if="error" class="editor-error" role="alert">{{ error }}</p>
        <button class="btn-cancel" @click="emit('close')">Cancel</button>
        <button class="btn-save" @click="handleApply">Apply</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.editor-modal {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  width: 680px;
  max-width: 95vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.5);
}

.editor-header {
  padding: 12px 18px;
  background: var(--well);
  border-bottom: 1px solid var(--line-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: var(--text-size-ui);
  color: var(--text);
}

.editor-body {
  padding: 16px 18px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.editor-section {
  min-width: 0;
  border: 1px solid var(--line-soft);
  border-radius: var(--control-radius);
  padding: 12px 14px;
}

.editor-section legend {
  font-size: var(--text-size-caption);
  font-weight: 600;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 6px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
}

.form-grid.four-col {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.field {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 4px;
}

.field.span-2 {
  grid-column: span 2;
}

.field label {
  font-size: var(--text-size-caption);
  color: var(--muted);
}

.field input,
.select-input {
  width: 100%;
  min-width: 0;
  padding: 6px 10px;
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: var(--control-radius);
  color: var(--text);
  font-size: var(--text-size-caption);
  outline: none;
}

.field-hint {
  font-size: var(--text-size-caption);
  color: var(--hint);
}

.editor-footer {
  padding: 12px 18px;
  border-top: 1px solid var(--line-soft);
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
  background: var(--well);
}

.editor-error {
  flex-basis: 100%;
  color: var(--danger, var(--text));
  font-size: .8rem;
  margin: 0;
}

.btn-cancel {
  padding: 6px 14px;
  background: none;
  border: 1px solid var(--line);
  border-radius: var(--control-radius);
  color: var(--muted);
  cursor: pointer;
  font-size: var(--text-size-caption);
}

.btn-save {
  padding: 6px 18px;
  background: var(--accent);
  border: 0;
  border-radius: var(--control-radius);
  color: #fff;
  cursor: pointer;
  font-size: var(--text-size-caption);
  font-weight: 500;
}
</style>
