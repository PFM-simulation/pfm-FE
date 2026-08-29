// Phase-Field / Nucleation / Diffusion / Anisotropy / Output tabs.
// Ported field-for-field from _populate_phasefield_tab, _populate_nucleation_tab,
// _populate_diffusion_tab, _populate_anisotropy_tab, _populate_output_tab
// (spec_core.md section 2).
import { state } from './state.js';
import { el, section, row, textInput, dictTextInput, checkbox, select, field, clear } from './dom.js';
import { notifyChange } from './bus.js';

function onAny() { notifyChange(); }

function currentPhases() {
  return state.phases.split(',').map(s => s.trim()).filter(s => s.length);
}

// Per-phase override dicts (NPERIOD/CRITDF/nucleation-steps-file per phase)
// are optional -- blank entries are simply omitted from the generated file.
// A checkbox gates the whole section (auto-checked if a loaded file already
// set any of these), instead of always showing every phase's input.
function buildOptionalPhaseOverrideSection(title, phases, dict, opts) {
  const entries = phases
    .map((phase, i0) => ({ phase, i: i0 + 1 }))
    .filter(({ i }) => !opts.skipFirst || i !== 1)
    .map(({ phase, i }) => ({ phase, key: `PH${i}` }));

  const toggle = el('input', { type: 'checkbox' });
  toggle.checked = entries.some(({ key }) => String(dict[key] || '').trim() !== '');
  const box = el('div', { class: 'dynamic-group' });

  function render() {
    clear(box);
    if (!toggle.checked) return;
    entries.forEach(({ phase, key }) => {
      box.appendChild(row([field(opts.labelFor(key, phase), dictTextInput(dict, key, { size: opts.size, onChange: onAny }))]));
    });
  }
  toggle.addEventListener('change', () => { render(); onAny(); });
  render();

  return section(title, [row([field('Enable per-phase override:', toggle)]), box]);
}

// ---------------------------------------------------------------------------
export function populatePhaseFieldTab(container) {
  clear(container);
  const phases = currentPhases();

  container.appendChild(section('Interface Parameters', [
    row([field('Interface Width (WIDTHINT, grid units):', textInput(state, 'widthint', { size: 8, onChange: onAny }))]),
    row([field('CNOISE1 (noise amplitude):', textInput(state, 'cnoise', { size: 8, onChange: onAny }))]),
    row([field('TIFACTOR (0-1):', textInput(state, 'tifactor', { size: 8, onChange: onAny }))]),
    (() => {
      const aaa2Input = textInput(state, 'aaa2', { size: 10, onChange: onAny });
      aaa2Input.disabled = state.aaa2Advanced;
      const aaa2Lock = checkbox(state, 'aaa2Advanced', { onChange: (checked) => { aaa2Input.disabled = checked; onAny(); } });
      return row([
        field('AAA2 (anti-trapping parameter):', aaa2Input),
        field('Advanced (uncheck to unlock):', aaa2Lock),
      ]);
    })(),
  ]));

  const sigmaslBox = el('div', { class: 'dynamic-group' });
  container.appendChild(section('Interface Energy', [
    row([
      field('SIGMASL (S/L, J/m^2):', textInput(state, 'sigmasl', { size: 10, onChange: onAny })),
      field('SIGMASS (S/S, J/m^2):', textInput(state, 'sigmass', { size: 10, onChange: onAny })),
    ]),
    sigmaslBox,
  ]));
  phases.forEach((phase, i0) => {
    const key = `PH${i0 + 1}`;
    sigmaslBox.appendChild(row([
      field(`SIGMASL_${key} (${phase}, blank = default):`, dictTextInput(state.sigmaslPhase, key, { size: 10, onChange: onAny })),
    ]));
  });

  container.appendChild(section('Orientations', [
    row([field('Rotation Notation:', select(state, 'rotNotation', ['BUNGE', 'XYZ'], { onChange: onAny }))]),
  ]));

  const antitrapBox = el('div', { class: 'dynamic-group' });
  container.appendChild(section('Anti-trapping Current Control (Per Phase)', [antitrapBox]));
  phases.forEach((phase, i0) => {
    const key = `PH${i0 + 1}`;
    antitrapBox.appendChild(row([
      field(`${key} (${phase}):`, select(state.antitrappingPhase, key, ['', 'ON', 'OFF'], { onChange: onAny })),
    ]));
  });
}

// ---------------------------------------------------------------------------
export function populateNucleationTab(container) {
  clear(container);
  const phases = currentPhases();

  container.appendChild(section('Nucleus Parameters', [
    row([field('Nucleus Radius (IRAD, grid units):', textInput(state, 'irad', { size: 8, onChange: onAny }))]),
    row([field('Default Ban Radius (grid units):', textInput(state, 'banRadius', { size: 8, onChange: onAny }))]),
  ]));
  container.appendChild(buildOptionalPhaseOverrideSection('Ban Radius per Phase (skip matrix PH1)', phases, state.banRadiusPhase, {
    skipFirst: true, size: 8, labelFor: (key, phase) => `${key} (${phase}, blank = default):`,
  }));

  container.appendChild(section('Nucleation Control (Defaults)', [
    row([
      field('Default Check Period (NPERIOD, steps):', textInput(state, 'nperiod', { size: 10, onChange: onAny })),
      field('Default Critical Driving Force (CRITDF, J/m^3):', textInput(state, 'critdf', { size: 10, onChange: onAny })),
    ]),
  ]));
  container.appendChild(buildOptionalPhaseOverrideSection('NPERIOD per Phase (skip PH1)', phases, state.nperiodPhase, {
    skipFirst: true, size: 10, labelFor: (key, phase) => `${key} (${phase}):`,
  }));
  container.appendChild(buildOptionalPhaseOverrideSection('CRITDF per Phase (skip PH1)', phases, state.critdfPhase, {
    skipFirst: true, size: 10, labelFor: (key, phase) => `${key} (${phase}):`,
  }));
  container.appendChild(buildOptionalPhaseOverrideSection('Nucleation Steps from File (Advanced, all phases)', phases, state.nuclStepsFnamePhase, {
    skipFirst: false, size: 20, labelFor: (key, phase) => `${key} (${phase}) filename:`,
  }));

  container.appendChild(section('Nucleation Positions', [
    row([
      field('IWALL:', textInput(state, 'iwall', { size: 6, onChange: onAny })),
      field('JWALL:', textInput(state, 'jwall', { size: 6, onChange: onAny })),
      field('KWALL:', textInput(state, 'kwall', { size: 6, onChange: onAny })),
    ]),
  ]));

  container.appendChild(section('Termination Control', [
    row([field('Termination Matrix Fraction:', textInput(state, 'terminationMatrixFraction', { size: 10, onChange: onAny }))]),
  ]));

  container.appendChild(section('Heterogeneous Nucleation', [
    row([field('Switch:', select(state, 'heteroNuclSpotSwitch', ['OFF', 'ON'], { onChange: onAny }))]),
    row([
      field('Plane:', select(state, 'heteroNuclPlane', ['XN', 'XP', 'YN', 'YP', 'ZN', 'ZP'], { onChange: onAny })),
      field('Spacing (m):', textInput(state, 'heteroNuclSpacing', { size: 10, onChange: onAny })),
      field('Position Shift:', textInput(state, 'heteroNuclPositionShift', { size: 8, onChange: onAny })),
    ]),
    row([
      field('Radius (m):', textInput(state, 'heteroNuclRadius', { size: 10, onChange: onAny })),
      field('CritDF Factor (0-1):', textInput(state, 'heteroNuclCritdfFactor', { size: 8, onChange: onAny })),
    ]),
    el('div', { class: 'hint', text: 'These 5 fields are only written to the file when Switch = ON.' }),
  ]));
}

// ---------------------------------------------------------------------------
export function populateDiffusionTab(container) {
  clear(container);

  container.appendChild(section('Diffusion', [
    row([field('IDIAG (0=ignore diagonal, 1=include):', select(state, 'idiag', ['0', '1'], { onChange: onAny }))]),
    row([field('Diffusivity from File (basename):', textInput(state, 'diffusivityFname', { size: 24, onChange: onAny }))]),
  ]));

  container.appendChild(section('Diffusion Slowdown (Advanced)', [
    row([field('Switch:', select(state, 'diffusionSlowdownSwitch', ['OFF', 'ON'], { onChange: onAny }))]),
    row([field('Trigger Phase:', textInput(state, 'diffusionSlowdownTriggerPhase', { size: 16, onChange: onAny }))]),
    row([
      field('Trigger Mode:', select(state, 'diffusionSlowdownTriggerMode', ['BELOW', 'ABOVE'], { onChange: onAny })),
      field('Trigger P-Fraction:', textInput(state, 'diffusionSlowdownTriggerPfraction', { size: 8, onChange: onAny })),
    ]),
    row([field('Slowdown Factor:', textInput(state, 'diffusionSlowdownFactor', { size: 8, onChange: onAny }))]),
  ]));
}

// ---------------------------------------------------------------------------
const NFOLD_OPTIONS = [
  '0 (isotropic)', '2 (2-fold)', '4 (cubic)', '6 (hexagonal)',
  '100 (plate)', '111 (octahedral)', '999 (Custom)',
];

function usedNfoldCodes() {
  const codes = new Set();
  for (const val of Object.values(state.nfoldPhase)) {
    if (val && String(val).trim()) codes.add(String(val).trim().split(/\s+/)[0]);
  }
  return codes;
}

export function populateAnisotropyTab(container) {
  clear(container);
  const phases = currentPhases();

  const nfoldBox = el('div', { class: 'dynamic-group' });
  container.appendChild(section('Crystal Symmetry per Phase (required)', [nfoldBox]));
  const strengthBox = el('div', { class: 'dynamic-group' });
  const mobilityBox = el('div', { class: 'dynamic-group' });

  function renderNfold() {
    clear(nfoldBox);
    phases.forEach((phase, i0) => {
      const i = i0 + 1;
      if (state.nfoldPhase[phase] === undefined) state.nfoldPhase[phase] = NFOLD_OPTIONS[0];
      nfoldBox.appendChild(row([
        field(`NFOLD_PH${i} (${phase}):`, select(state.nfoldPhase, phase, NFOLD_OPTIONS, {
          onChange: () => { renderStrength(); renderMobility(); onAny(); },
        })),
      ]));
    });
  }

  function renderStrength() {
    clear(strengthBox);
    const codes = usedNfoldCodes();
    if (codes.has('2')) strengthBox.appendChild(row([field('EPS2:', textInput(state, 'eps2', { size: 8, onChange: onAny }))]));
    if (codes.has('4')) strengthBox.appendChild(row([field('EPS4:', textInput(state, 'eps4', { size: 8, onChange: onAny }))]));
    if (codes.has('6')) strengthBox.appendChild(row([
      field('EPS6:', textInput(state, 'eps6', { size: 8, onChange: onAny })),
      field('PPG:', textInput(state, 'ppg', { size: 8, onChange: onAny })),
      field('QQG:', textInput(state, 'qqg', { size: 8, onChange: onAny })),
    ]));
    if (codes.has('111')) strengthBox.appendChild(row([
      field('EPS111:', textInput(state, 'eps111', { size: 8, onChange: onAny })),
      field('CUSP111:', textInput(state, 'cusp111', { size: 8, onChange: onAny })),
    ]));
    if (codes.has('100')) strengthBox.appendChild(row([
      field('EPS100:', textInput(state, 'eps100', { size: 8, onChange: onAny })),
      field('CUSP100:', textInput(state, 'cusp100', { size: 8, onChange: onAny })),
    ]));
    if (codes.has('999')) strengthBox.appendChild(row([
      field('ANISOTROPY_FNAME:', textInput(state, 'anisotropyFname', { size: 24, onChange: onAny })),
    ]));
    if (!codes.size) strengthBox.appendChild(el('div', { class: 'hint', text: 'Select a non-isotropic NFOLD above to reveal strength parameters.' }));
  }

  function renderMobility() {
    clear(mobilityBox);
    const codes = usedNfoldCodes();
    if (codes.has('2')) mobilityBox.appendChild(row([field('BMMMU2:', textInput(state, 'bmmmu2', { size: 10, onChange: onAny }))]));
    if (codes.has('4')) mobilityBox.appendChild(row([field('BMMMU4:', textInput(state, 'bmmmu4', { size: 10, onChange: onAny }))]));
    if (codes.has('6')) mobilityBox.appendChild(row([field('BMMMU6:', textInput(state, 'bmmmu6', { size: 10, onChange: onAny }))]));
    if (codes.has('111')) mobilityBox.appendChild(row([field('BMMMU111:', textInput(state, 'bmmmu111', { size: 10, onChange: onAny }))]));
    if (codes.has('100')) mobilityBox.appendChild(row([field('BMMMU100:', textInput(state, 'bmmmu100', { size: 10, onChange: onAny }))]));
    if (codes.has('999')) {
      mobilityBox.appendChild(row([field('MOB_ANISO_FNAME:', textInput(state, 'mobAnisoFname', { size: 24, onChange: onAny }))]));
      mobilityBox.appendChild(row([field('ANISO_999_MOB_ORDER:', textInput(state, 'aniso999MobOrder', { size: 6, onChange: onAny }))]));
    }
    mobilityBox.appendChild(row([field('GBMOB (Grain Boundary Mobility):', textInput(state, 'gbmob', { size: 10, onChange: onAny }))]));
  }

  renderNfold();
  container.appendChild(section('Anisotropy Strength Parameters', [strengthBox]));
  container.appendChild(section('Interface Mobility', [mobilityBox]));
  renderStrength();
  renderMobility();

  container.appendChild(section('Basic Materials Properties', [
    row([field('VM_Zn:', textInput(state, 'vmZn', { size: 10, onChange: onAny }))]),
    el('div', { class: 'hint', text: 'VM_Al is set on the Elements tab.' }),
  ]));
}

// ---------------------------------------------------------------------------
export function populateOutputTab(container) {
  clear(container);

  container.appendChild(section('Output Intervals (time steps)', [
    row([
      field('M_BASIC:', textInput(state, 'mBasic', { size: 8, onChange: onAny })),
      field('M_GRAPHIC:', textInput(state, 'mGraphic', { size: 8, onChange: onAny })),
      field('M_MEMORY:', textInput(state, 'mMemory', { size: 8, onChange: onAny })),
      field('M_PERF:', textInput(state, 'mPerf', { size: 8, onChange: onAny })),
    ]),
  ]));

  const vtkBox = el('div', { class: 'dynamic-group' });
  const rawBox = el('div', { class: 'dynamic-group' });
  const ebsdBox = el('div', { class: 'dynamic-group' });

  function renderVtk() {
    clear(vtkBox);
    if (!state.outputVtk) return;
    vtkBox.appendChild(row([
      field('VTK Data List:', select(state, 'vtkData', [
        'ALL', 'ALL_I', 'PHASEFIELD', 'INTERFACE', 'COMPOSITION', 'TEMPERATURE',
        'PFI_U', 'PF_U', 'PFI_T', 'PF_T', 'U_T',
      ], { onChange: onAny })),
    ]));
    vtkBox.appendChild(row([
      field('Length Unit:', select(state, 'vtkLengthUnit', ['m', 'mm', 'um', 'nm'], { onChange: onAny })),
      field('Time Unit:', select(state, 'vtkTimeUnit', ['s', 'ms', 'us', 'ns', 'min', 'h', 'd'], { onChange: onAny })),
    ]));
    vtkBox.appendChild(row([field('Float Format:', textInput(state, 'vtkFloatFormat', { size: 16, onChange: onAny }))]));
    vtkBox.appendChild(row([field('Debug VTK Output:', checkbox(state, 'outputVtkDbg', { onChange: onAny }))]));
  }
  function renderRaw() {
    clear(rawBox);
    if (!state.outputRaw) return;
    rawBox.appendChild(row([
      field('RAW Data List:', select(state, 'rawData', [
        'ALL', 'ALL_I', 'PHASEFIELD', 'INTERFACE', 'COMPOSITION', 'TEMPERATURE',
        'PFI_U', 'PF_U', 'PFI_T', 'PF_T', 'U_T',
      ], { onChange: onAny })),
    ]));
  }
  function renderEbsd() {
    clear(ebsdBox);
    if (!state.outputPpm) return;
    ebsdBox.appendChild(row([field('EBSD View Direction:', select(state, 'ebsdView', ['X', 'Y', 'Z'], { onChange: onAny }))]));
    ebsdBox.appendChild(row([field('PPM Image Data:', select(state, 'ppmImageData', ['PHASEFIELD', 'COMPOSITION', 'TEMPERATURE', 'ALL'], { onChange: onAny }))]));
    ebsdBox.appendChild(row([field('GB Misorientation Threshold (deg):', textInput(state, 'gbThreshold', { size: 8, onChange: onAny }))]));
  }

  const ppmHint = el('div', { class: 'hint' });
  function updatePpmState(ppmCheckboxInput) {
    const bungeOk = state.rotNotation === 'BUNGE';
    ppmCheckboxInput.disabled = !bungeOk;
    if (!bungeOk) {
      state.outputPpm = false;
      ppmCheckboxInput.checked = false;
      ppmHint.textContent = 'PPM output requires Rotation Notation = BUNGE (Phase-Field tab).';
      ppmHint.classList.add('warn');
    } else {
      ppmHint.textContent = '';
      ppmHint.classList.remove('warn');
    }
    renderEbsd();
  }

  container.appendChild(section('Output Formats', [
    row([
      field('VTK Output:', checkbox(state, 'outputVtk', { onChange: () => { renderVtk(); onAny(); } })),
      field('RAW Output:', checkbox(state, 'outputRaw', { onChange: () => { renderRaw(); onAny(); } })),
    ]),
    vtkBox,
    rawBox,
    (() => {
      const ppmCheckbox = checkbox(state, 'outputPpm', { onChange: () => { renderEbsd(); onAny(); } });
      const r = row([field('PPM EBSD Images:', ppmCheckbox)]);
      r.appendChild(ppmHint);
      updatePpmState(ppmCheckbox);
      return r;
    })(),
    ebsdBox,
  ]));
  renderVtk();
  renderRaw();
  renderEbsd();

  container.appendChild(section('Performance Monitoring', [
    row([
      field('Perf Monitor:', select(state, 'perfMonitor', ['0', '1'], { onChange: onAny })),
      field('Display Mode:', select(state, 'perfDisplayMode', ['ALL', 'CONSOLE', 'FILE'], { onChange: onAny })),
    ]),
  ]));
}
