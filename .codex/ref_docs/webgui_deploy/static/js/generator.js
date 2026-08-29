// Ported line-for-line from _generate_input_file_content (scripts/input_file_gui.py).
// Produces the exact same free-format KEY=VALUE text that the Fortran reader
// expects. See /tmp/.../spec_core.md section 4 for the annotated transcription
// this was built from.
import { state, parseElements, parsePhases } from './state.js';

function fmtFixed(value, digits) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : String(value);
}

export function generateInputFileContent() {
  const lines = [];
  const push = (s = '') => lines.push(s);

  // ---- Header ----
  push('! ' + '-'.repeat(87));
  push('!   Phase-Field Model Input File');
  push(`!   Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`);
  if (state.tdbFile) push(`!   TDB File: ${state.tdbFile}`);
  push('! ' + '-'.repeat(87));
  push('');
  if (state.tdbFile) {
    const base = state.tdbFile.split('/').pop().split('\\').pop();
    push('! Thermodynamic Database File');
    push(`! TDB_FILE=${state.tdbFile}`);
    push('! Note: Use --tdb command line option to specify TDB file at runtime');
    push(`!       Example: ./tdb-reader.exe --i=AA_PFM_input.TXT --tdb=./db/${base}`);
    push('');
  }

  // ---- SECTION 1: ELEMENTS AND COMPOSITION ----
  push('! ' + '='.repeat(86));
  push('! SECTION 1: ELEMENTS AND COMPOSITION');
  push('! ' + '='.repeat(86));
  push('');

  const nABT = state.nABT;
  const elements = parseElements();
  push(`     nABT=${nABT}  ! Total number of elements`);
  elements.forEach((elem, i0) => {
    push(`     AB${i0 + 1}=${elem}`);
  });
  push('');

  if (elements.length > 1) {
    push('! Initial composition (weight fraction)');
    push('! First element is solvent (balance)');
    push('');
    elements.slice(1).forEach((elem, k) => {
      const i = k + 2; // AB-index of the solute, starting at 2
      const elemUpper = elem.toUpperCase();
      if (Object.prototype.hasOwnProperty.call(state.composition, elemUpper)) {
        const pct = parseFloat(state.composition[elemUpper]);
        const frac = Number.isFinite(pct) ? pct / 100.0 : 0.0;
        push(`     WF${i}=${fmtFixed(frac, 6)}  ! ${elem} concentration`);
      } else {
        push(`    WF${i}=0.0  ! ${elem} concentration`);
      }
    });
    push('');
  }

  // ---- SECTION 2: PHASES AND GRAINS ----
  push('! ' + '='.repeat(86));
  push('! SECTION 2: PHASES AND GRAINS');
  push('! ' + '='.repeat(86));
  push('');

  const nPHAT = state.nPHAT;
  const phases = state.phases.split(',').map(s => s.trim()); // no empty-filter, matches generator
  push(`     nPHAT=${nPHAT}  ! Total number of phases`);
  phases.forEach((phase, k) => {
    const i = k + 1;
    const comment = i === 1 ? '  ! Initial matrix phase' : '';
    push(`     PH${i}=${phase}${comment}`);
  });
  push('');

  const matrixName = (state.matrixPhase || '').trim().toUpperCase();
  let matrixId = 'PH1';
  if (matrixName) {
    const idx = phases.findIndex(p => p.trim().toUpperCase() === matrixName);
    if (idx >= 0) matrixId = `PH${idx + 1}`;
  }
  push(`   Matrix=${matrixId}  ! Matrix phase in initial state (${matrixName})`);
  push('');

  for (let i = 1; i <= phases.length; i++) {
    const ngVal = state.grains[`NG${i}`] !== undefined ? state.grains[`NG${i}`] : '1';
    const cycleVal = state.cycles[`CYCLE${i}`] !== undefined ? state.cycles[`CYCLE${i}`] : '1';
    push(`       NG${i}=${ngVal}`);
    push(`   CYCLE${i}=${cycleVal}`);
  }
  push('');

  push(`   IRAD=${state.irad}`);
  push(`   IWALL=${state.iwall}`);
  push(`   JWALL=${state.jwall}`);
  push(`   KWALL=${state.kwall}`);
  push(`   NUCL_BAN_RADIUS=${state.banRadius}  ! Default for all phases`);
  for (let i = 2; i <= phases.length; i++) {
    const val = state.banRadiusPhase[`PH${i}`];
    if (val !== undefined && String(val).trim() !== '') {
      push(`   NUCL_BAN_RADIUS_PH${i}=${val}`);
    }
  }
  push('');

  // ---- SECTION 3: PROCESS CONDITIONS ----
  push('! ' + '='.repeat(86));
  push('! SECTION 3: PROCESS CONDITIONS');
  push('! ' + '='.repeat(86));
  push('');

  const antitrappingKeys = Object.keys(state.antitrappingPhase).sort();
  const anyAntitrapping = antitrappingKeys.some(k => String(state.antitrappingPhase[k]).trim() !== '');
  if (anyAntitrapping) {
    push('! Anti-trapping current control (per phase)');
    for (const key of antitrappingKeys) {
      const val = state.antitrappingPhase[key];
      if (String(val).trim() !== '') push(`   ANTITRAPPING_${key}=${val}`);
    }
    push('');
  }

  if (!state.tstartAdvanced && String(state.tstart).trim() !== '') {
    push(`   TSTART=${state.tstart}`);
  }
  push(`   TUNDER=${state.tunder}`);
  push(`   COOLRATE=${state.coolrate}`);
  push(`   TEMGRADX=${state.temgradx}`);
  push(`   TEMGRADY=${state.temgrady}`);
  push(`   TEMGRADZ=${state.temgradz}`);
  push('');

  if (String(state.tempProfileFile).trim() !== '') {
    push('! Temperature profile from file');
    push(`   TEMP_PROFILE_FILE='${state.tempProfileFile}'`);
    push(`   TEMP_PROFILE_FORMAT=${state.tempProfileFormat}`);
    if (state.tempProfileFormat === 'TIME_TEMP_3_R') {
      push(`   TEMP_PROFILE_3_R_RADIUS=${state.tempProfile3RRadius}`);
    } else if (state.tempProfileFormat === 'TIME_TEMP') {
      push(`   TEMGRAD=${state.temgrad}`);
    }
    push(`   TEMP_PROFILE_UNIT=${state.tempProfileUnit}`);
    push('');
  }

  if (state.latentHeatSwitch !== 'OFF') {
    push('! Latent heat effects');
    push(`   LATENT_HEAT_SWITCH=${state.latentHeatSwitch}`);
    push(`   LATENT_HEAT_MODE=${state.latentHeatMode}`);
    push(`   LATENT_HEAT_FACTOR=${state.latentHeatFactor}`);
    push('');
  }

  // ---- SECTION 4: GRID SYSTEM ----
  push('! ' + '='.repeat(86));
  push('! SECTION 4: GRID SYSTEM');
  push('! ' + '='.repeat(86));
  push('');
  push(`   IMORI=${state.imori}`);
  push(`   JMORI=${state.jmori}`);
  push(`   KMORI=${state.kmori}`);
  push('');
  push('! MPI partitioning');
  push(`   NPX=${state.npx}  ! Must divide IMORI`);
  push(`   NPY=${state.npy}  ! Must divide JMORI`);
  push(`   NPZ=${state.npz}  ! Must divide KMORI`);
  push('');
  push(`   DXL=${state.dxl}`);
  push(`   BCTYPE=${state.bctype}`);
  push('');

  // ---- SECTION 5: PHASE-FIELD PARAMETERS ----
  push('! ' + '='.repeat(86));
  push('! SECTION 5: PHASE-FIELD PARAMETERS');
  push('! ' + '='.repeat(86));
  push('');
  push(`     WIDTHINT=${state.widthint}`);
  if (!state.aaa2Advanced) {
    push(`     AAA2=${state.aaa2}`);
  }
  push(`     CNOISE1=${state.cnoise}`);
  push(`     TIFACTOR=${state.tifactor}`);
  push('');
  push(`     SIGMASL=${state.sigmasl}`);
  push(`     SIGMASS=${state.sigmass}`);
  for (const key of Object.keys(state.sigmaslPhase).sort()) {
    const val = state.sigmaslPhase[key];
    if (String(val).trim() !== '') push(`     SIGMASL_${key}=${val}`);
  }
  push('');

  // ---- SECTION 6: NUCLEATION CONTROL ----
  push('! ' + '='.repeat(86));
  push('! SECTION 6: NUCLEATION CONTROL');
  push('! ' + '='.repeat(86));
  push('');
  push(`     NPERIOD=${state.nperiod}  ! Default for all phases`);
  for (let i = 2; i <= phases.length; i++) {
    const val = state.nperiodPhase[`PH${i}`];
    if (val !== undefined && String(val).trim() !== '') push(`     NPERIOD_PH${i}=${val}`);
  }
  push('');
  push(`     CRITDF=${state.critdf}  ! Default for all phases`);
  for (let i = 2; i <= phases.length; i++) {
    const val = state.critdfPhase[`PH${i}`];
    if (val !== undefined && String(val).trim() !== '') push(`      CRITDF_PH${i}=${val}`);
  }
  for (let i = 1; i <= phases.length; i++) {
    const val = state.nuclStepsFnamePhase[`PH${i}`];
    if (val !== undefined && String(val).trim() !== '') push(`      NUCL_STEPS_FNAME_PH${i}='${val}'`);
  }
  push(`   TERMINATION_MATRIX_FRACTION=${state.terminationMatrixFraction}`);
  push(`   HETERO_NUCL_SPOT_SWITCH=${state.heteroNuclSpotSwitch}`);
  if (state.heteroNuclSpotSwitch === 'ON') {
    push(`   HETERO_NUCL_PLANE=${state.heteroNuclPlane}`);
    push(`   HETERO_NUCL_SPACING=${state.heteroNuclSpacing}`);
    push(`   HETERO_NUCL_POSITION_SHIFT=${state.heteroNuclPositionShift}`);
    push(`   HETERO_NUCL_RADIUS=${state.heteroNuclRadius}`);
    push(`   HETERO_NUCL_CRITDF_FACTOR=${state.heteroNuclCritdfFactor}`);
  }
  push('');

  // ---- SECTION 7: THERMODYNAMICS ----
  push('! ' + '='.repeat(86));
  push('! SECTION 7: THERMODYNAMICS');
  push('! ' + '='.repeat(86));
  push('');
  push(`     ITMIN=${state.itmin}`);
  push(`     ITMAX=${state.itmax}`);
  push(`     NSPA=${state.nspa}  ! Calculation period of thermodynamic database`);
  push(`     LSTAR=${state.lstar}  ! Starting time step of thermodynamic extrapolation`);
  push('');

  // ---- SECTION 8: DIFFUSION ----
  push('! ' + '='.repeat(86));
  push('! SECTION 8: DIFFUSION');
  push('! ' + '='.repeat(86));
  push('');
  push(`      IDIAG=${state.idiag}  ! 0: ignore diagonal diffusivities, 1: include`);
  if (String(state.diffusivityFname).trim() !== '') {
    push(`      DIFFUSIVITY_FNAME='${state.diffusivityFname}'`);
  }
  if (state.diffusionSlowdownSwitch === 'ON') {
    push('');
    push(`      DIFFUSION_SLOWDOWN_SWITCH=${state.diffusionSlowdownSwitch}`);
    push(`      DIFFUSION_SLOWDOWN_TRIGGER_PHASE=${state.diffusionSlowdownTriggerPhase}`);
    push(`      DIFFUSION_SLOWDOWN_TRIGGER_MODE=${state.diffusionSlowdownTriggerMode}`);
    push(`      DIFFUSION_SLOWDOWN_TRIGGER_PFRACTION=${state.diffusionSlowdownTriggerPfraction}`);
    push(`      DIFFUSION_SLOWDOWN_FACTOR=${state.diffusionSlowdownFactor}`);
  }
  push('');

  // ---- SECTION 9: ANISOTROPY ----
  push('! ' + '='.repeat(86));
  push('! SECTION 9: ANISOTROPY');
  push('! ' + '='.repeat(86));
  push('');

  const phasesStr = state.phases.trim();
  const anisoPhases = phasesStr ? phasesStr.split(',').map(s => s.trim()).filter(s => s.length) : [];
  anisoPhases.forEach((phase, k) => {
    const i = k + 1;
    const val = state.nfoldPhase[phase];
    if (val !== undefined && String(val).trim() !== '') {
      const numeric = String(val).trim().split(/\s+/)[0];
      push(`      NFOLD_PH${i}=${numeric}  ! ${phase}`);
    }
  });
  push('');

  const usedNfolds = new Set();
  anisoPhases.forEach(phase => {
    const val = state.nfoldPhase[phase];
    if (val !== undefined && String(val).trim() !== '') {
      usedNfolds.add(String(val).trim().split(/\s+/)[0]);
    }
  });

  if (usedNfolds.has('2')) push(`      EPS2=${state.eps2}`);
  if (usedNfolds.has('4')) push(`      EPS4=${state.eps4}`);
  if (usedNfolds.has('6')) push(`      EPS6=${state.eps6}`);
  push(`      PPG=${state.ppg}  ! Parameter related with <0001> and <10-10> directions`);
  push(`      QQG=${state.qqg}  ! Parameter related with <0001> and <10-10> directions`);
  if (usedNfolds.has('111')) {
    push(`      EPS111=${state.eps111}`);
    push(`      CUSP111=${state.cusp111}`);
  }
  if (usedNfolds.has('100')) {
    push(`      EPS100=${state.eps100}`);
    push(`      CUSP100=${state.cusp100}`);
  }
  push('');

  if (usedNfolds.has('2')) push(`      BMMMU2=${state.bmmmu2}`);
  if (usedNfolds.has('4')) push(`      BMMMU4=${state.bmmmu4}`);
  if (usedNfolds.has('6')) push(`      BMMMU6=${state.bmmmu6}`);
  if (usedNfolds.has('111')) push(`      BMMMU111=${state.bmmmu111}`);
  if (usedNfolds.has('100')) push(`      BMMMU100=${state.bmmmu100}`);
  push(`      GBMOB=${state.gbmob}`);
  push('');

  const vmZnOut = String(state.vmZn).trim();
  const vmAlOut = !state.vmAlAdvanced && String(state.vmAl).trim();
  if (vmZnOut) push(`       VM_Zn=${state.vmZn}`);
  if (vmAlOut) push(`       VM_Al=${state.vmAl}`);
  if (vmZnOut || vmAlOut) push('');

  if (usedNfolds.has('999')) {
    push('! Custom Anisotropy (NFOLD=999)');
    push(`      ANISOTROPY_FNAME='${state.anisotropyFname}'`);
    push(`      MOB_ANISO_FNAME='${state.mobAnisoFname}'`);
    push(`      ANISO_999_MOB_ORDER=${state.aniso999MobOrder}`);
    push('');
  }

  // ---- SECTION 10: OUTPUT PARAMETERS ----
  push('! ' + '='.repeat(86));
  push('! SECTION 10: OUTPUT PARAMETERS');
  push('! ' + '='.repeat(86));
  push('');
  push(`      M_BASIC=${state.mBasic}`);
  push(`      M_GRAPHIC=${state.mGraphic}`);
  push(`      M_MEMORY=${state.mMemory}`);
  push(`      M_PERF=${state.mPerf}`);
  push('');
  if (String(state.outputGa).trim() !== '') push(`      OUTPUT_GA=${state.outputGa}`);
  push(`      OUTPUT_VTK=${state.outputVtk ? 1 : 0}`);
  push(`      OUTPUT_RAW=${state.outputRaw ? 1 : 0}`);
  push(`      OUTPUT_PPM_IMAGE=${state.outputPpm ? 1 : 0}`);
  push('');
  if (state.outputVtk) {
    push(`      VTK_DATA_LIST=${state.vtkData}`);
    push(`      VTK_LENGTH_UNIT='${state.vtkLengthUnit}'`);
    push(`      VTK_TIME_UNIT='${state.vtkTimeUnit}'`);
    push(`      VTK_FLOAT_FORMAT='${state.vtkFloatFormat}'`);
    push(`      OUTPUT_VTK_DBG=${state.outputVtkDbg ? 1 : 0}`);
  }
  if (state.outputRaw) {
    push(`      RAW_DATA_LIST=${state.rawData}`);
  }
  push(`      EBSD_VIEW_DIRECTION=${state.ebsdView}`);
  push(`      ROT_NOTATION=${state.rotNotation}`);
  push(`      PERF_MONITOR=${state.perfMonitor}`);
  push(`      PERF_DISPLAY_MODE=${state.perfDisplayMode}`);
  if (state.outputPpm) {
    push(`      PPM_IMAGE_DATA_LIST=${state.ppmImageData}`);
    push(`      GB_MISORI_THRESHOLD=${state.gbThreshold}`);
  }
  push('');

  // ---- Footer ----
  push('! ' + '-'.repeat(87));
  push('! END OF INPUT FILE');
  push('! ' + '-'.repeat(87));

  return lines.join('\n');
}
