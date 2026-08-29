// Ported from _parse_input_file (scripts/input_file_gui.py). Parses an
// AA_PFM_input.TXT's text back into `state`. See spec_core.md section 6.
import { state } from './state.js';
import { templateStaging } from './templates.js';

const NFOLD_DISPLAY = {
  '0': '0 (isotropic)', '2': '2 (2-fold)', '4': '4 (cubic)', '6': '6 (hexagonal)',
  '100': '100 (plate)', '111': '111 (octahedral)', '999': '999 (Custom)',
};

function parseFortranFloat(raw) {
  const cleaned = raw.toUpperCase().replace(/D/g, 'E');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

// Flat var_map: PARAM -> state key (direct 1:1 string sets)
const VAR_MAP = {
  NABT: 'nABT', NPHAT: 'nPHAT',
  IMORI: 'imori', JMORI: 'jmori', KMORI: 'kmori',
  NPX: 'npx', NPY: 'npy', NPZ: 'npz',
  DXL: 'dxl',
  TUNDER: 'tunder', COOLRATE: 'coolrate',
  TEMGRAD: 'temgrad', TEMGRADX: 'temgradx',
  TEMGRADY: 'temgrady', TEMGRADZ: 'temgradz',
  IWALL: 'iwall', JWALL: 'jwall', KWALL: 'kwall',
  WIDTHINT: 'widthint', CNOISE1: 'cnoise',
  TIFACTOR: 'tifactor',
  SIGMASL: 'sigmasl', SIGMASS: 'sigmass',
  NPERIOD: 'nperiod', CRITDF: 'critdf',
  ITMIN: 'itmin', ITMAX: 'itmax',
  NSPA: 'nspa', LSTAR: 'lstar',
  IDIAG: 'idiag', IRAD: 'irad',
  NUCL_BAN_RADIUS: 'banRadius',
  EPS4: 'eps4', EPS6: 'eps6',
  GBMOB: 'gbmob',
  M_BASIC: 'mBasic', M_GRAPHIC: 'mGraphic',
  M_MEMORY: 'mMemory', M_PERF: 'mPerf',
  PERF_MONITOR: 'perfMonitor', PERF_DISPLAY_MODE: 'perfDisplayMode',
  LATENT_HEAT_SWITCH: 'latentHeatSwitch',
  LATENT_HEAT_MODE: 'latentHeatMode',
  LATENT_HEAT_FACTOR: 'latentHeatFactor',
  DIFFUSIVITY_FNAME: 'diffusivityFname',
  TEMP_PROFILE_FILE: 'tempProfileFile',
  TEMP_PROFILE_FORMAT: 'tempProfileFormat',
  TEMP_PROFILE_3_R_RADIUS: 'tempProfile3RRadius',
  TEMP_PROFILE_UNIT: 'tempProfileUnit',
  TERMINATION_MATRIX_FRACTION: 'terminationMatrixFraction',
  HETERO_NUCL_SPOT_SWITCH: 'heteroNuclSpotSwitch',
  HETERO_NUCL_PLANE: 'heteroNuclPlane',
  HETERO_NUCL_SPACING: 'heteroNuclSpacing',
  HETERO_NUCL_POSITION_SHIFT: 'heteroNuclPositionShift',
  HETERO_NUCL_RADIUS: 'heteroNuclRadius',
  HETERO_NUCL_CRITDF_FACTOR: 'heteroNuclCritdfFactor',
  PPM_IMAGE_DATA_LIST: 'ppmImageData',
  EBSD_VIEW_DIRECTION: 'ebsdView',
  GB_MISORI_THRESHOLD: 'gbThreshold',
  ROT_NOTATION: 'rotNotation',
  BCTYPE: 'bctype',
  EPS2: 'eps2', PPG: 'ppg', QQG: 'qqg',
  EPS111: 'eps111', CUSP111: 'cusp111',
  EPS100: 'eps100', CUSP100: 'cusp100',
  BMMMU2: 'bmmmu2', BMMMU4: 'bmmmu4', BMMMU6: 'bmmmu6',
  BMMMU100: 'bmmmu100', BMMMU111: 'bmmmu111',
  VTK_DATA_LIST: 'vtkData', VTK_LENGTH_UNIT: 'vtkLengthUnit',
  VTK_TIME_UNIT: 'vtkTimeUnit', VTK_FLOAT_FORMAT: 'vtkFloatFormat',
  RAW_DATA_LIST: 'rawData',
  ANISOTROPY_FNAME: 'anisotropyFname', MOB_ANISO_FNAME: 'mobAnisoFname',
  ANISO_999_MOB_ORDER: 'aniso999MobOrder',
  DIFFUSION_SLOWDOWN_SWITCH: 'diffusionSlowdownSwitch',
  DIFFUSION_SLOWDOWN_TRIGGER_PHASE: 'diffusionSlowdownTriggerPhase',
  DIFFUSION_SLOWDOWN_TRIGGER_MODE: 'diffusionSlowdownTriggerMode',
  DIFFUSION_SLOWDOWN_TRIGGER_PFRACTION: 'diffusionSlowdownTriggerPfraction',
  DIFFUSION_SLOWDOWN_FACTOR: 'diffusionSlowdownFactor',
  VM_ZN: 'vmZn', OUTPUT_GA: 'outputGa',
};

export function parseInputFile(content) {
  const abDict = {}, wfDict = {}, phDict = {}, ngDict = {}, cycleDict = {}, nfoldPhDict = {};
  let matrixRaw = null;

  for (let rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line.includes('=') || line.startsWith('!')) continue;
    const parts = line.split('=');
    if (parts.length < 2) continue;
    const param = parts[0].trim().toUpperCase();
    let value = parts[1].split('!')[0].trim();
    if (value.length >= 2 && value[0] === value[value.length - 1] && (value[0] === "'" || value[0] === '"')) {
      value = value.slice(1, -1);
    }

    let m;
    if ((m = /^AB(\d+)$/.exec(param))) { abDict[parseInt(m[1], 10)] = value; continue; }
    if ((m = /^WF(\d+)$/.exec(param))) { wfDict[parseInt(m[1], 10)] = value; continue; }
    if ((m = /^PH(\d+)$/.exec(param))) { phDict[parseInt(m[1], 10)] = value; continue; }
    if ((m = /^NG(\d+)$/.exec(param))) { ngDict[parseInt(m[1], 10)] = value; continue; }
    if ((m = /^CYCLE(\d+)$/.exec(param))) { cycleDict[parseInt(m[1], 10)] = value; continue; }
    if (param === 'MATRIX') { matrixRaw = value; continue; }
    if ((m = /^NFOLD_PH(\d+)$/.exec(param))) { nfoldPhDict[parseInt(m[1], 10)] = value; continue; }

    if ((m = /^NUCL_STEPS_FNAME_PH(\d+)$/.exec(param))) {
      state.nuclStepsFnamePhase[`PH${m[1]}`] = value; continue;
    }
    if (param.startsWith('SIGMASL_PH')) {
      state.sigmaslPhase[param.replace('SIGMASL_', '')] = value; continue;
    }
    if (param.startsWith('ANTITRAPPING_PH')) {
      state.antitrappingPhase[param.replace('ANTITRAPPING_', '')] = value; continue;
    }
    if (param.startsWith('NUCL_BAN_RADIUS_PH')) {
      state.banRadiusPhase[param.replace('NUCL_BAN_RADIUS_', '')] = value; continue;
    }
    if (param.startsWith('NPERIOD_PH')) {
      state.nperiodPhase[param.replace('NPERIOD_', '')] = value; continue;
    }
    if (param.startsWith('CRITDF_PH')) {
      state.critdfPhase[param.replace('CRITDF_', '')] = value; continue;
    }

    if (param === 'OUTPUT_VTK') { state.outputVtk = value.trim() !== '0'; continue; }
    if (param === 'OUTPUT_RAW') { state.outputRaw = value.trim() !== '0'; continue; }
    if (param === 'OUTPUT_PPM_IMAGE') { state.outputPpm = value.trim() !== '0'; continue; }
    if (param === 'OUTPUT_VTK_DBG') { state.outputVtkDbg = value.trim() !== '0'; continue; }

    if (param === 'AAA2') {
      state.aaa2 = value;
      const f = parseFortranFloat(value);
      state.aaa2Advanced = Number.isFinite(f) && Math.abs(f - 0.343612) < 1e-9;
      continue;
    }
    if (param === 'TSTART') {
      state.tstart = value;
      state.tstartAdvanced = false;
      continue;
    }
    if (param === 'VM_AL') {
      state.vmAl = value;
      const f = parseFortranFloat(value);
      state.vmAlAdvanced = Number.isFinite(f) && Math.abs(f - 1e-5) < 1e-15;
      continue;
    }

    if (VAR_MAP[param]) {
      state[VAR_MAP[param]] = value;
    }
    // else: silently ignored, matches desktop app (e.g. TDB_FILE comment-only key)
  }

  // ---- Post-loop resolution pass ----
  let orderedElements = null;
  if (Object.keys(abDict).length) {
    const idxs = Object.keys(abDict).map(Number).sort((a, b) => a - b);
    orderedElements = idxs.map(i => abDict[i].trim().toUpperCase());
    state.elements = orderedElements.join(', ');

    const wtPercent = {};
    for (const [idxStr, rawVal] of Object.entries(wfDict)) {
      const idx = parseInt(idxStr, 10);
      if (idx >= 1 && idx <= orderedElements.length) {
        const elemUpper = orderedElements[idx - 1];
        const f = parseFortranFloat(rawVal);
        if (Number.isFinite(f)) wtPercent[elemUpper] = f * 100.0;
      }
    }
    for (const [elemUpper, pct] of Object.entries(wtPercent)) {
      state.composition[elemUpper] = pct.toFixed(6);
    }
    state.thermoElements = orderedElements.join(', ');
    state._templateThermoComposition = { ...wtPercent };
    for (const [elemUpper, pct] of Object.entries(wtPercent)) {
      state.thermoComposition[elemUpper] = pct.toFixed(6);
    }
  }

  let orderedPhases = null;
  if (Object.keys(phDict).length) {
    const idxs = Object.keys(phDict).map(Number).sort((a, b) => a - b);
    orderedPhases = idxs.map(i => phDict[i].trim().toUpperCase());

    templateStaging.grains = Object.fromEntries(Object.entries(ngDict).map(([k, v]) => [String(k), v]));
    templateStaging.cycles = Object.fromEntries(Object.entries(cycleDict).map(([k, v]) => [String(k), v]));

    state.phases = orderedPhases.join(', ');

    // Write unconditionally (not just when the key already exists in
    // state.grains/state.cycles): after loading a file, resetDynamicDicts()
    // clears both to {} first, so a guarded write here would silently no-op
    // and leave the preview showing default '1' values for every phase until
    // the Phases tab happened to be visited (its renderGrains() is the only
    // other place that consumes templateStaging.grains/cycles). Writing
    // directly makes the preview correct immediately, regardless of which
    // tab is active when the file is loaded.
    for (const [idxStr, val] of Object.entries(ngDict)) {
      state.grains[`NG${idxStr}`] = val;
    }
    for (const [idxStr, val] of Object.entries(cycleDict)) {
      state.cycles[`CYCLE${idxStr}`] = val;
    }

    if (matrixRaw !== null) {
      const m = /^PH(\d+)$/i.exec(matrixRaw.trim());
      if (m) {
        const idx = parseInt(m[1], 10);
        if (idx >= 1 && idx <= orderedPhases.length) {
          state.matrixPhase = orderedPhases[idx - 1];
        } else {
          state.matrixPhase = matrixRaw.trim();
        }
      } else {
        state.matrixPhase = matrixRaw.trim();
      }
    }

    for (const [idxStr, nfoldVal] of Object.entries(nfoldPhDict)) {
      const idx = parseInt(idxStr, 10);
      if (idx >= 1 && idx <= orderedPhases.length) {
        const phaseName = orderedPhases[idx - 1];
        const display = NFOLD_DISPLAY[nfoldVal.trim()] || nfoldVal;
        state.nfoldPhase[phaseName] = display;
      }
    }
  }

  if (String(state.itmin).trim() !== '') state.thermoTempMin = state.itmin;
  if (String(state.itmax).trim() !== '') state.thermoTempMax = state.itmax;

  // Batch tab's "MPI Processes" mirrors NPX*NPY*NPZ (see updateMpiTotal() in
  // tabs_basic.js), but that function only runs when the Domain tab itself
  // is rendered or edited -- after loading a file while on any other tab,
  // state.batchNp was left stale until the user happened to click Domain.
  // Recomputing it here, right after NPX/NPY/NPZ are parsed, keeps it in
  // sync regardless of which tab is open.
  const npTotal = (parseInt(state.npx, 10) || 0) * (parseInt(state.npy, 10) || 0) * (parseInt(state.npz, 10) || 0);
  state.batchNp = String(npTotal || 6);

  return { orderedElements, orderedPhases };
}
