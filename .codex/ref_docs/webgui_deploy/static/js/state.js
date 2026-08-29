// Central application state -- mirrors the tkinter app's self.xxx_var fields
// (scripts/input_file_gui.py). Every field here is a plain JS value (string,
// bool, or dict-of-strings), matching the *content* of the original
// tk.StringVar/BooleanVar, not the widget itself.

export function defaultState() {
  return {
    // -- Elements tab --
    nABT: "2",
    elements: "AL, SI",
    composition: {},           // { SI: "0.0" } wt% strings, keyed uppercase element
    vmAl: "1e-5",
    vmAlAdvanced: true,
    vmZn: "",

    // -- Phases tab --
    nPHAT: "3",
    phases: "LIQUID:L, FCC_A1, DIAMOND_A4",
    matrixPhase: "LIQUID:L",
    grains: {},                // { NG1: "1", NG2: "1", ... }
    cycles: {},                // { CYCLE1: "1", ... }

    // -- Nucleation tab --
    irad: "1",
    banRadius: "10",
    banRadiusPhase: {},        // { PH2: "", ... } i=2..N
    nperiod: "40000",
    critdf: "6.5e6",
    nperiodPhase: {},          // { PH2: "", ... } i=2..N
    critdfPhase: {},           // { PH2: "", ... } i=2..N
    nuclStepsFnamePhase: {},   // { PH1: "", ... } i=1..N
    iwall: "-1",
    jwall: "-1",
    kwall: "-1",
    terminationMatrixFraction: "0.001",
    heteroNuclSpotSwitch: "OFF",
    heteroNuclPlane: "XN",
    heteroNuclSpacing: "40.0e-6",
    heteroNuclPositionShift: "0",
    heteroNuclRadius: "5.0e-6",
    heteroNuclCritdfFactor: "0.99",

    // -- Process tab --
    tunder: "1.0",
    coolrate: "-1.0",
    temgradx: "0.0",
    temgrady: "0.0",
    temgradz: "0.0",
    tempProfileFile: "",
    tempProfileFormat: "TIME_TEMP_TEMPGRAD",
    tempProfileUnit: "DEFAULT",
    tempProfile3RRadius: "50.0e-6",
    temgrad: "0.0",
    tstart: "",
    tstartAdvanced: true,
    itmin: "400",
    itmax: "1500",
    nspa: "50",
    lstar: "50",
    latentHeatSwitch: "OFF",
    latentHeatMode: "_ZERO",
    latentHeatFactor: "1.0",

    // -- Domain tab --
    imori: "200",
    jmori: "1",
    kmori: "200",
    dxl: "1.0e-7",
    npx: "1",
    npy: "1",
    npz: "10",
    bctype: "PERIODIC",

    // -- Phase-Field tab --
    widthint: "3.0",
    aaa2: "0.343612",
    aaa2Advanced: true,
    cnoise: "0.001",
    tifactor: "0.9",
    sigmasl: "0.17",
    sigmass: "0.30",
    sigmaslPhase: {},          // { PH1: "", ... } i=1..N (includes PH1)
    rotNotation: "XYZ",
    antitrappingPhase: {},     // { PH1: "", ... } i=1..N (includes PH1)

    // -- Anisotropy tab --
    nfoldPhase: {},            // keyed by PHASE NAME string -> display value e.g. "4 (cubic)"
    eps2: "0.48",
    eps4: "0.015",
    eps6: "0.02",
    ppg: "-6.0",
    qqg: "8.0",
    eps111: "0.5",
    cusp111: "0.5",
    eps100: "0.5",
    cusp100: "0.5",
    anisotropyFname: "ANISO_PARAMETER.CSV",
    bmmmu2: "1.0e20",
    bmmmu4: "1.0e20",
    bmmmu6: "1.0e20",
    bmmmu111: "1.0e20",
    bmmmu100: "1.0e20",
    mobAnisoFname: "MOB_ANISO_PARAM.CSV",
    aniso999MobOrder: "2",
    gbmob: "1.0e-10",

    // -- Diffusion tab --
    idiag: "0",
    diffusionSlowdownSwitch: "OFF",
    diffusionSlowdownTriggerPhase: "LIQUID:L",
    diffusionSlowdownTriggerMode: "BELOW",
    diffusionSlowdownTriggerPfraction: "0.1",
    diffusionSlowdownFactor: "0.1",
    diffusivityFname: "",

    // -- Output tab --
    mBasic: "100",
    mGraphic: "40000",
    mMemory: "40000",
    mPerf: "500",
    outputGa: "",
    outputVtk: true,
    vtkData: "ALL",
    vtkLengthUnit: "m",
    vtkTimeUnit: "s",
    vtkFloatFormat: "(E24.15E3)",
    outputVtkDbg: false,
    outputRaw: false,
    rawData: "ALL",
    outputPpm: true,
    ebsdView: "X",
    ppmImageData: "PHASEFIELD",
    gbThreshold: "5.0",
    perfMonitor: "0",
    perfDisplayMode: "ALL",

    // -- Thermo Data tab (backend-assisted) --
    tdbFile: null,             // basename/display path of loaded TDB
    tdbFullPath: null,         // server-side absolute path (from upload response)
    thermoElements: "AL, SI",
    thermoComposition: {},     // { SI: "50.0" } wt%
    thermoPressure: "101325",
    thermoTempMin: "400",
    thermoTempMax: "1500",
    thermoTempPoint: "900",
    stablePhasesList: [],
    availablePhasesList: [],
    selectedPhasesForPlot: {}, // { PHASE_NAME: true/false }
    thermoLog: '',             // accumulated calculation log text (survives tab rebuilds)
    thermoLastPlot: null,      // { series, composition_label } from the last successful plot
    thermoBusy: null,          // label string of the currently in-flight calculation, or null

    // -- Batch tab --
    batchVariations: [],       // [{parameter, display_name, type, start,end,step | values}]
    batchCombinationMode: "full",
    batchReferenceValues: {},  // { parameter: "value" }
    batchBaseDir: "./simulations",
    batchName: `batch_${timestampSuffix()}`,
    batchExecMode: "Local",
    batchNp: "6",
    batchMachinesText: defaultMachineText(),
    batchExeFolder: "",
    batchDataFiles: [],        // [{name, path}] -- path only meaningful server-side after upload
    batchGeneratedCases: [],   // [{case_name, case_dir}] -- populated after a successful Generate Batch
    batchDir: null,

    // -- Remote tab (SSH via jump host) --
    remoteUseJumpHost: false,  // optional -- collapsed unless the user opts in
    remoteJumpHost: "",
    remoteJumpPort: "22",
    remoteJumpUser: "",
    remoteJumpUseKey: false,   // optional -- collapsed unless the user opts in
    remoteJumpKeyPath: "",
    remoteJumpPassword: "",
    remoteTargetHost: "",
    remoteTargetPort: "22",
    remoteTargetUser: "",
    remoteTargetUseKey: false, // optional -- collapsed unless the user opts in
    remoteTargetKeyPath: "",
    remoteTargetPassword: "",
    remoteWorkDir: "~/.pfm_webgui",
    remotePython: "python3",
    remoteProjectRoot: "",
    remoteConnected: false,
    remoteInfo: null,
    remoteLog: '',
    remoteEnvExpanded: false,  // "Remote Environment" section auto-expands after a successful connect

    // -- internal bookkeeping --
    _initializing: false,
  };
}

export function timestampSuffix() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function defaultMachineText() {
  const lines = [];
  for (let i = 1; i <= 27; i++) lines.push(`i${String(i).padStart(3, '0')}:52`);
  return lines.join('\n');
}

export const state = defaultState();

export function parseElements() {
  return state.elements.split(',').map(s => s.trim()).filter(s => s.length);
}

export function parsePhases(filterEmpty = true) {
  const arr = state.phases.split(',').map(s => s.trim());
  return filterEmpty ? arr.filter(s => s.length) : arr;
}
