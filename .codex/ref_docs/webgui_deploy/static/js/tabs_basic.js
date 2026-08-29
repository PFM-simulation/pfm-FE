// Elements / Phases / Process / Domain tabs.
// Ported field-for-field from _populate_elements_tab, _populate_phases_tab,
// _populate_process_tab, _populate_domain_tab (spec_core.md section 2).
import { state, parseElements } from './state.js';
import { el, section, row, textInput, dictTextInput, checkbox, select, field, clear } from './dom.js';
import { notifyChange } from './bus.js';
import { templateStaging } from './templates.js';

function onAny() { notifyChange(); }

export function populateElementsTab(container) {
  clear(container);

  container.appendChild(section('Elements', [
    row([field('Total elements (nABT):', el('input', { type: 'text', value: state.nABT, readonly: true, disabled: true, size: 6 }))]),
    row([field('Elements (comma-separated):', (() => {
      const input = textInput(state, 'elements', { size: 30 });
      input.addEventListener('input', () => {
        state.nABT = String(parseElements().length);
        renderComposition(compBox);
        onAny();
      });
      return input;
    })(), 'e.g. AL, SI, MG')]),
  ]));

  const compBox = el('div', { class: 'dynamic-group' });
  container.appendChild(section('Initial Composition', [compBox]));
  renderComposition(compBox);

  container.appendChild(section('Matrix Molar Volume', [
    (() => {
      const vmAlInput = textInput(state, 'vmAl', { size: 12, onChange: onAny });
      vmAlInput.disabled = state.vmAlAdvanced;
      const vmAlLock = checkbox(state, 'vmAlAdvanced', { onChange: (checked) => { vmAlInput.disabled = checked; onAny(); } });
      return row([
        field('VM_Al (m^3/mol):', vmAlInput),
        field('Advanced (uncheck to unlock):', vmAlLock),
      ]);
    })(),
  ]));
}

function renderComposition(box) {
  clear(box);
  const elements = parseElements();
  if (!elements.length) return;
  const solvent = elements[0];
  box.appendChild(el('div', { class: 'hint solvent-label', text: `Solvent: ${solvent} (balance)` }));
  elements.slice(1).forEach((elem, i0) => {
    const i = i0 + 2;
    const elemUpper = elem.toUpperCase();
    if (state.composition[elemUpper] === undefined) state.composition[elemUpper] = '0.0';
    // One line per element (label, input, and the WF# hint all inline)
    // instead of field()'s label-above-input-above-hint stack, which took 3
    // vertical lines per element for no real benefit here.
    box.appendChild(row([
      el('span', { class: 'inline-field-label', text: `${elem} (wt %):` }),
      dictTextInput(state.composition, elemUpper, { size: 10, onChange: onAny }),
      el('span', { class: 'hint', text: `(WF${i})` }),
    ]));
  });
}

export function populatePhasesTab(container) {
  clear(container);

  container.appendChild(section('Phases', [
    row([field('Total phases (nPHAT):', el('input', { type: 'text', value: state.nPHAT, readonly: true, disabled: true, size: 6 }))]),
    row([field('Phases (comma-separated, e.g. LIQUID:L):', (() => {
      const ta = el('textarea', { rows: 3, class: 'phases-textarea' });
      ta.value = state.phases;
      ta.addEventListener('input', () => {
        state.phases = ta.value;
        state.nPHAT = String(state.phases.split(',').map(s => s.trim()).filter(s => s.length).length);
        renderGrains(grainsBox);
        onAny();
      });
      return ta;
    })())]),
    row([field('Matrix phase:', textInput(state, 'matrixPhase', { size: 20, onChange: onAny }))]),
  ]));

  const grainsBox = el('div', { class: 'dynamic-group' });
  container.appendChild(section('Grains and Nucleation Cycles per Phase', [grainsBox]));
  renderGrains(grainsBox);
}

function renderGrains(box) {
  clear(box);
  const phases = state.phases.split(',').map(s => s.trim()).filter(s => s.length);
  if (templateStaging.grains) {
    for (const [k, v] of Object.entries(templateStaging.grains)) state.grains[`NG${k}`] = String(v);
    templateStaging.grains = null;
  }
  if (templateStaging.cycles) {
    for (const [k, v] of Object.entries(templateStaging.cycles)) state.cycles[`CYCLE${k}`] = String(v);
    templateStaging.cycles = null;
  }
  phases.forEach((phase, i0) => {
    const i = i0 + 1;
    const ngKey = `NG${i}`, cycleKey = `CYCLE${i}`;
    if (state.grains[ngKey] === undefined) state.grains[ngKey] = '1';
    if (state.cycles[cycleKey] === undefined) state.cycles[cycleKey] = '1';
    // Wrapped in field('Phase:', ...) (not a bare span) so it has the same
    // label-above-value structure as the Grains/Cycles fields beside it --
    // otherwise .field-row's align-items: flex-end sinks this single-line
    // span down to the *input's* baseline instead of the label's, making the
    // phase name drift up/down relative to "Grains:"/"Cycles:" from row to
    // row depending on text length.
    box.appendChild(row([
      field('Phase:', el('span', { class: 'phase-label', text: `PH${i}: ${phase}` })),
      field('Grains:', dictTextInput(state.grains, ngKey, { size: 6, onChange: onAny })),
      field('Cycles:', dictTextInput(state.cycles, cycleKey, { size: 6, onChange: onAny })),
    ]));
  });
}

export function populateProcessTab(container) {
  clear(container);

  // Temperature profile from file is optional -- the generated file only
  // emits the whole TEMP_PROFILE_* block when tempProfileFile is non-blank
  // (see generator.js), but the UI used to always show the file/format/unit
  // fields regardless, which read as always-on settings rather than an
  // opt-in feature. A checkbox now gates them, remembering the last-typed
  // filename locally so unchecking and re-checking doesn't lose it.
  let rememberedProfileFile = state.tempProfileFile;
  const profileToggle = el('input', { type: 'checkbox' });
  profileToggle.checked = !!state.tempProfileFile.trim();
  const profileBox = el('div', { class: 'dynamic-group' });

  function renderProfileBox() {
    clear(profileBox);
    if (!profileToggle.checked) return;
    profileBox.appendChild(row([field('Temperature Profile File (basename):', textInput(state, 'tempProfileFile', {
      size: 24, onChange: (v) => { rememberedProfileFile = v; onAny(); },
    }))]));
    profileBox.appendChild(row([
      field('Profile Format:', select(state, 'tempProfileFormat',
        ['TIME_TEMP_TEMPGRAD', 'TIME_TEMP', 'TIME_TEMP_3', 'TIME_TEMP_3_R'],
        { onChange: () => { renderFormatExtras(); onAny(); } })),
      field('Profile Unit:', select(state, 'tempProfileUnit', ['DEFAULT', 'HYUNDAI'], { onChange: onAny })),
    ]));
    const extrasBox = el('div', { class: 'dynamic-group' });
    profileBox.appendChild(extrasBox);
    function renderFormatExtras() {
      clear(extrasBox);
      if (state.tempProfileFormat === 'TIME_TEMP_3_R') {
        extrasBox.appendChild(row([field('3_R Radius (m):', textInput(state, 'tempProfile3RRadius', { size: 10, onChange: onAny }))]));
      } else if (state.tempProfileFormat === 'TIME_TEMP') {
        extrasBox.appendChild(row([field('TEMGRAD (K/m):', textInput(state, 'temgrad', { size: 10, onChange: onAny }))]));
      }
    }
    renderFormatExtras();
  }

  profileToggle.addEventListener('change', () => {
    if (profileToggle.checked) {
      state.tempProfileFile = rememberedProfileFile || '';
    } else {
      rememberedProfileFile = state.tempProfileFile;
      state.tempProfileFile = '';
    }
    renderProfileBox();
    onAny();
  });

  container.appendChild(section('Temperature Conditions', [
    row([field('Nucleation Undercooling (TUNDER, K):', textInput(state, 'tunder', { size: 10, onChange: onAny }))]),
    row([field('Cooling Rate (COOLRATE, K/s):', textInput(state, 'coolrate', { size: 10, onChange: onAny }))]),
    row([
      field('TEMGRADX (K/m):', textInput(state, 'temgradx', { size: 10, onChange: onAny })),
      field('TEMGRADY (K/m):', textInput(state, 'temgrady', { size: 10, onChange: onAny })),
      field('TEMGRADZ (K/m):', textInput(state, 'temgradz', { size: 10, onChange: onAny })),
    ]),
    row([field('Enable temperature profile from file:', profileToggle)]),
    profileBox,
  ]));
  renderProfileBox();

  container.appendChild(section('Simulation Start Temperature', [
    (() => {
      const tstartInput = textInput(state, 'tstart', { size: 10, onChange: onAny });
      tstartInput.disabled = state.tstartAdvanced;
      const tstartLock = checkbox(state, 'tstartAdvanced', { onChange: (checked) => { tstartInput.disabled = checked; onAny(); } });
      return row([
        field('TSTART (K, blank = default):', tstartInput),
        field('Advanced (uncheck to unlock):', tstartLock),
      ]);
    })(),
  ]));

  container.appendChild(section('Thermodynamics', [
    row([
      field('Min Temperature (ITMIN, K):', textInput(state, 'itmin', { size: 10, onChange: onAny })),
      field('Max Temperature (ITMAX, K):', textInput(state, 'itmax', { size: 10, onChange: onAny })),
    ]),
    row([
      field('DB Calc Period (NSPA):', textInput(state, 'nspa', { size: 10, onChange: onAny })),
      field('Extrapolation Start Step (LSTAR):', textInput(state, 'lstar', { size: 10, onChange: onAny })),
    ]),
  ]));

  container.appendChild(section('Latent Heat Effects', [
    // The Mode field's hint used to live inside just that one field() call --
    // since .field-row bottom-aligns its children, a hint on only one field
    // made it taller than Switch/Factor beside it, sinking their labels out
    // of line. Moved below the whole row instead, so all three fields share
    // the same (label + input) height and stay aligned.
    row([
      field('Switch:', select(state, 'latentHeatSwitch', ['OFF', 'ON'], { onChange: onAny })),
      field('Mode:', textInput(state, 'latentHeatMode', { size: 12, onChange: onAny })),
      field('Factor:', textInput(state, 'latentHeatFactor', { size: 8, onChange: onAny })),
    ]),
    el('div', { class: 'hint', text: 'Mode: _ZERO / _ALLSOLID / phase name' }),
  ]));
}

export function populateDomainTab(container) {
  clear(container);

  container.appendChild(section('Grid Dimensions', [
    row([
      field('IMORI:', textInput(state, 'imori', { size: 8, onChange: onAny })),
      field('JMORI:', textInput(state, 'jmori', { size: 8, onChange: onAny })),
      field('KMORI:', textInput(state, 'kmori', { size: 8, onChange: onAny })),
      field('DXL (m):', textInput(state, 'dxl', { size: 10, onChange: onAny })),
    ]),
  ]));

  const mpiLabel = el('div', { class: 'hint' });
  function updateMpiTotal() {
    const total = (parseInt(state.npx, 10) || 0) * (parseInt(state.npy, 10) || 0) * (parseInt(state.npz, 10) || 0);
    mpiLabel.textContent = `Total MPI processes: ${total}`;
    state.batchNp = String(total || 6);
  }
  container.appendChild(section('MPI Partitioning', [
    row([
      field('NPX (divides IMORI):', textInput(state, 'npx', { size: 8, onChange: () => { updateMpiTotal(); onAny(); } })),
      field('NPY (divides JMORI):', textInput(state, 'npy', { size: 8, onChange: () => { updateMpiTotal(); onAny(); } })),
      field('NPZ (divides KMORI):', textInput(state, 'npz', { size: 8, onChange: () => { updateMpiTotal(); onAny(); } })),
    ]),
    mpiLabel,
  ]));
  updateMpiTotal();

  container.appendChild(section('Boundary Conditions', [
    row([field('BCTYPE:', select(state, 'bctype', [
      'PERIODIC', 'ADIABATIC', 'ADIABATIC_X', 'ADIABATIC_Y', 'ADIABATIC_Z',
      'ADIABATIC_XY', 'ADIABATIC_YZ', 'ADIABATIC_ZX',
    ], { onChange: onAny }))]),
  ]));
}
