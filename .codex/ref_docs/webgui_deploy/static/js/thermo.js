// Thermo Data tab -- ported from _populate_thermodata_tab and the PyCalphad
// invocation methods (spec_thermo_batch.md sections 1-3). All actual
// thermodynamic computation happens server-side (Flask + pycalphad); this
// module only builds the UI and calls the API.
import { state } from './state.js';
import { el, section, row, textInput, dictTextInput, field, button, clear } from './dom.js';
import { renderLineChart } from './chart.js';
import { setStatus } from './status.js';
import { notifyChange } from './bus.js';
import { browseRemotePath, isRemoteConnected } from './remote.js';
import { apiPost } from './api.js';

let resultsEl = null;
let chartContainer = null;
let phaseSelectionBox = null;
let tdbStatusLabel = null;
let busyIndicatorEls = [];
let busyButtons = [];
let cancelButtons = [];
let activeAbortController = null;

function setBusyState(isBusy, label) {
  busyButtons.forEach(btn => { btn.disabled = isBusy; });
  cancelButtons.forEach(btn => { btn.disabled = !isBusy; });
  busyIndicatorEls.forEach(indicatorEl => {
    if (isBusy) {
      indicatorEl.innerHTML = '';
      indicatorEl.appendChild(el('span', { class: 'spinner' }));
      indicatorEl.appendChild(document.createTextNode(` ${label}...`));
      indicatorEl.classList.add('busy');
    } else {
      indicatorEl.textContent = '';
      indicatorEl.classList.remove('busy');
    }
  });
}

// Cancel button handler: aborts the client's own wait immediately (so the UI
// unblocks right away) AND tells the server to stop looping between
// equilibrium() calls (so it doesn't keep burning CPU on a calculation the
// user already gave up on). A single in-flight calculation at a time is
// assumed (all calc buttons are disabled while busy), so one shared abort
// controller is enough.
function cancelCurrentCalculation() {
  if (activeAbortController) activeAbortController.abort();
  fetch('/api/thermo/cancel', { method: 'POST' }).catch(() => {});
}

async function runBusy(label, fn) {
  // state.thermoBusy (not just the local button/indicator refs) is what makes
  // the busy indicator survive switching away and back to this tab -- the
  // fetch itself is never cancelled by an internal tab switch (no navigation,
  // no AbortController), it just used to *look* idle again after a rebuild
  // because busyButtons/busyIndicatorEls get recreated from scratch.
  const controller = new AbortController();
  activeAbortController = controller;
  state.thermoBusy = label;
  setBusyState(true, label);
  setStatus(`${label}...`);
  try {
    await fn(controller.signal);
    setStatus(`${label}: done`);
  } catch (e) {
    if (e.name === 'AbortError') {
      setStatus(`${label}: cancelled`);
      appendResult(`\n${label} cancelled by user.`);
      return;
    }
    setStatus(`${label}: failed (${e.message})`);
    throw e;
  } finally {
    state.thermoBusy = null;
    activeAbortController = null;
    setBusyState(false);
  }
}

function appendResult(text) {
  state.thermoLog += text + '\n';
  if (!resultsEl) return;
  resultsEl.textContent += text + '\n';
  resultsEl.scrollTop = resultsEl.scrollHeight;
}

function thermoElementsList() {
  return state.thermoElements.split(',').map(s => s.trim()).filter(s => s.length);
}

function renderThermoComposition(box) {
  clear(box);
  const elements = thermoElementsList();
  if (elements.length <= 1) {
    box.appendChild(el('div', { class: 'hint', text: 'Need at least 2 elements for composition' }));
    return;
  }
  box.appendChild(el('div', { class: 'hint solvent-label', text: `${elements[0]}: (balance)` }));
  elements.slice(1).forEach((elem, i) => {
    const key = elem.toUpperCase();
    if (state.thermoComposition[key] === undefined) {
      state.thermoComposition[key] = i === 0 ? '50.0' : '0.0';
    }
    box.appendChild(row([field(`${elem} (wt %):`, dictTextInput(state.thermoComposition, key, { size: 10 }))]));
  });
}

function renderPhaseSelection() {
  clear(phaseSelectionBox);
  if (!state.availablePhasesList.length) {
    phaseSelectionBox.appendChild(el('div', { class: 'hint', text: "No phases available. Click 'List Stable Phases' first." }));
    return;
  }
  const stableSet = new Set(state.stablePhasesList);
  const stable = state.availablePhasesList.filter(p => stableSet.has(p));
  const other = state.availablePhasesList.filter(p => !stableSet.has(p));

  const buildGroup = (title, list, defaultChecked) => {
    phaseSelectionBox.appendChild(el('div', { class: 'phase-group-label', text: title }));
    const grid = el('div', { class: 'phase-checkbox-grid' });
    list.forEach(phase => {
      if (state.selectedPhasesForPlot[phase] === undefined) state.selectedPhasesForPlot[phase] = defaultChecked;
      const cb = el('input', { type: 'checkbox' });
      cb.checked = !!state.selectedPhasesForPlot[phase];
      cb.addEventListener('change', () => { state.selectedPhasesForPlot[phase] = cb.checked; });
      const lbl = el('label', { class: 'phase-checkbox' }, [cb, document.createTextNode(' ' + phase)]);
      grid.appendChild(lbl);
    });
    phaseSelectionBox.appendChild(grid);
  };
  if (stable.length) buildGroup('Stable Phases (auto-checked):', stable, true);
  if (other.length) buildGroup('Other Available Phases:', other, false);
}

export function populateThermoDataTab(container, callbacks) {
  clear(container);
  busyButtons = [];
  busyIndicatorEls = [];
  cancelButtons = [];

  const loadTdbBtn = button('Load TDB File...', () => document.getElementById('hidden-tdb-input').click());
  const clearTdbBtn = button('Clear', () => runBusy('Clearing TDB', async (signal) => {
    await apiPost('/api/tdb/clear', {}, signal);
    state.tdbFile = null;
    state.tdbFullPath = null;
    tdbStatusLabel.textContent = 'No file selected';
    notifyChange();
  }));
  const cleanTdbBtn = button('Clean TDB File', () => runBusy('Cleaning TDB file', async (signal) => {
    if (!state.tdbFullPath) { appendResult('No TDB file selected'); return; }
    try {
      const data = await apiPost('/api/tdb/clean', { path: state.tdbFullPath }, signal);
      appendResult(`Created cleaned file: ${data.filename}`);
      state.tdbFullPath = data.cleaned_path;
    } catch (e) { appendResult(`Error: ${e.message}`); }
  }));

  tdbStatusLabel = el('span', { class: 'tdb-name', text: state.tdbFile || 'No file selected' });
  const dbBusyIndicator = el('span', { class: 'busy-indicator' });
  busyIndicatorEls.push(dbBusyIndicator);
  busyButtons.push(loadTdbBtn, clearTdbBtn, cleanTdbBtn);
  const tdbButtonRow = [loadTdbBtn, clearTdbBtn, cleanTdbBtn];
  if (isRemoteConnected()) {
    const browseRemoteBtn = button('Browse Remote TDB...', () => runBusy('Loading remote TDB', async (signal) => {
      const path = await browseRemotePath(state.remoteProjectRoot || state.remoteWorkDir);
      if (!path) return;
      const data = await apiPost('/api/tdb/load', { path }, signal);
      state.tdbFile = data.filename;
      state.tdbFullPath = path;
      tdbStatusLabel.textContent = data.filename;
      appendResult(`Database loaded from remote: ${path}`);
      appendResult(`Elements (${data.elements.length}): ${data.elements.join(', ')}`);
      appendResult(`Phases (${data.phases.length}): ${data.phases.join(', ')}`);
      notifyChange();
    }));
    busyButtons.push(browseRemoteBtn);
    tdbButtonRow.push(browseRemoteBtn);
  }
  container.appendChild(section('Database Status', [
    row([el('span', {}, ['Selected TDB: ']), tdbStatusLabel, dbBusyIndicator]),
    row(tdbButtonRow),
  ]));

  resultsEl = el('textarea', { class: 'results-text', readonly: true, rows: 6, text: state.thermoLog });
  resultsEl.scrollTop = resultsEl.scrollHeight;
  container.appendChild(section('Database / Calculation Log', [resultsEl]));

  const compBox = el('div', { class: 'dynamic-group' });
  container.appendChild(section('Equilibrium Calculation - System Definition', [
    row([button('Apply to Elements Tab ->', () => {
      const filtered = thermoElementsList().map(e => e.toUpperCase()).filter(e => e !== 'VA');
      state.elements = filtered.join(', ');
      state.nABT = String(filtered.length);
      filtered.slice(1).forEach(elem => {
        if (state.thermoComposition[elem] !== undefined) state.composition[elem] = state.thermoComposition[elem];
      });
      callbacks.switchToTab('Elements');
      setStatus('Data exported to Elements tab');
    })]),
    row([field('Elements (comma-separated):', (() => {
      const input = textInput(state, 'thermoElements', { size: 25 });
      input.addEventListener('input', () => renderThermoComposition(compBox));
      return input;
    })())]),
    compBox,
    row([field('Pressure (Pa):', textInput(state, 'thermoPressure', { size: 12 }), 'default: 101325 Pa = 1 atm')]),
  ]));
  renderThermoComposition(compBox);

  container.appendChild(section('Temperature Settings', [
    // thermoTempMax used to be a bare textInput() dropped straight into the
    // row -- with no field() wrapper it got none of .field input's styling
    // (padding/border/box-sizing), rendering at a visibly different size
    // than thermoTempMin right beside it, and with no label above it either.
    // Wrapping both in field() keeps them identically sized and labeled.
    row([
      field('Range for plotting, min (K):', textInput(state, 'thermoTempMin', { size: 8 })),
      field('max (K):', textInput(state, 'thermoTempMax', { size: 8 })),
      button('-> Copy to Process Tab', () => {
        state.itmin = state.thermoTempMin;
        state.itmax = state.thermoTempMax;
        setStatus('Copied temperature range to Process tab');
      }),
    ]),
    row([field('Point calculation (K):', textInput(state, 'thermoTempPoint', { size: 8 }))]),
  ]));

  const calcPointBtn = button('Calculate Point Equilibrium', calculatePointEquilibrium);
  const plotBtn = button('Plot Phase Fractions vs T', plotPhaseFractions);
  const listStableBtn = button('List Stable Phases', listStablePhases);
  busyButtons.push(calcPointBtn, plotBtn, listStableBtn);
  const calcBusyIndicator = el('span', { class: 'busy-indicator' });
  busyIndicatorEls.push(calcBusyIndicator);
  const calcCancelBtn = button('Cancel', cancelCurrentCalculation, { class: 'cancel-btn' });
  calcCancelBtn.disabled = true;
  cancelButtons.push(calcCancelBtn);

  container.appendChild(section('Calculation Actions', [
    row([calcBusyIndicator, calcCancelBtn]),
    row([calcPointBtn, plotBtn]),
    row([
      listStableBtn,
      button('Apply to Phases Tab ->', () => {
        if (!state.stablePhasesList.length) { appendResult('No stable phases to export. Run "List Stable Phases" first.'); return; }
        state.phases = state.stablePhasesList.join(', ');
        state.nPHAT = String(state.stablePhasesList.length);
        callbacks.switchToTab('Phases');
        setStatus(`Exported ${state.stablePhasesList.length} phase(s) to Phases tab`);
      }),
    ]),
  ]));

  phaseSelectionBox = el('div', { class: 'dynamic-group' });
  container.appendChild(section('Phase Selection for Plotting', [
    el('div', { class: 'hint', text: "Select phases to include in phase fraction plot. Auto-updated after 'List Stable Phases'." }),
    phaseSelectionBox,
    row([
      button('Select All', () => { Object.keys(state.selectedPhasesForPlot).forEach(k => state.selectedPhasesForPlot[k] = true); renderPhaseSelection(); }),
      button('Deselect All', () => { Object.keys(state.selectedPhasesForPlot).forEach(k => state.selectedPhasesForPlot[k] = false); renderPhaseSelection(); }),
    ]),
  ]));
  renderPhaseSelection();

  chartContainer = el('div', { class: 'chart-container' });
  container.appendChild(section('Phase Fraction Graph', [chartContainer]));
  if (state.thermoLastPlot) {
    renderLineChart(chartContainer, state.thermoLastPlot.series, {
      title: `Phase Fractions vs Temperature\n${state.thermoLastPlot.composition_label}`,
    });
  }

  // A calculation started before this (re)render may still be in flight --
  // restore the busy UI immediately instead of showing a misleading idle state.
  if (state.thermoBusy) setBusyState(true, state.thermoBusy);
}

function currentCompositionPayload() {
  const comp = {};
  for (const [k, v] of Object.entries(state.thermoComposition)) comp[k] = parseFloat(v) || 0;
  return comp;
}

async function calculatePointEquilibrium() {
  try {
    await runBusy('Calculating point equilibrium', async (signal) => {
      const data = await apiPost('/api/thermo/point', {
        temperature: state.thermoTempPoint,
        pressure: state.thermoPressure,
        elements: state.thermoElements,
        composition: currentCompositionPayload(),
      }, signal);
      appendResult(`\n=== Point Equilibrium at T=${state.thermoTempPoint} K ===`);
      appendResult(`Stable phases: ${data.stable_phases.join(', ')}`);
      data.fractions.forEach(f => appendResult(`  ${f.phase}: ${f.fraction.toFixed(6)}`));
      appendResult(`Gibbs Energy: ${data.gibbs_energy.toFixed(2)} J/mol`);
    });
  } catch (e) {
    appendResult(`\nError: ${e.message}`);
  }
}

async function listStablePhases() {
  try {
    await runBusy('Listing stable phases', async (signal) => {
      const data = await apiPost('/api/thermo/stable_phases', {
        temp_min: state.thermoTempMin,
        temp_max: state.thermoTempMax,
        pressure: state.thermoPressure,
        elements: state.thermoElements,
        composition: currentCompositionPayload(),
      }, signal);
      state.stablePhasesList = data.stable_phases;
      state.availablePhasesList = data.available_phases;
      renderPhaseSelection();
      appendResult('\n' + '='.repeat(60));
      appendResult('STABLE PHASES (found in temperature range)');
      appendResult('='.repeat(60));
      data.stable_phases.forEach(p => appendResult(`  - ${p}`));
      appendResult(`Total stable phases: ${data.stable_phases.length}`);
      appendResult('='.repeat(60));
      appendResult('AVAILABLE PHASES (from TDB with selected elements)');
      appendResult('='.repeat(60));
      const stableSet = new Set(data.stable_phases);
      data.available_phases.forEach(p => appendResult(`  ${p.padEnd(20)} ${stableSet.has(p) ? 'STABLE' : '(other)'}`));
      appendResult(`Total available phases: ${data.available_phases.length}`);
      if (data.va_hint) {
        appendResult('\nTip: Consider adding VA (vacancy) for solid-solution phases, e.g. "AL, SI, FE, MN, VA"');
      }
    });
  } catch (e) {
    appendResult(`\nError: ${e.message}`);
  }
}

async function plotPhaseFractions() {
  try {
    await runBusy('Plotting phase fractions (this can take a while)', async (signal) => {
      const selected = Object.entries(state.selectedPhasesForPlot).filter(([, v]) => v).map(([k]) => k);
      const data = await apiPost('/api/thermo/plot', {
        temp_min: state.thermoTempMin,
        temp_max: state.thermoTempMax,
        pressure: state.thermoPressure,
        elements: state.thermoElements,
        composition: currentCompositionPayload(),
        selected_phases: selected.length ? selected : null,
        stable_phases: state.stablePhasesList,
      }, signal);
      state.thermoLastPlot = { series: data.series, composition_label: data.composition_label };
      renderLineChart(chartContainer, data.series, { title: `Phase Fractions vs Temperature\n${data.composition_label}` });
      appendResult(`\nPlotted ${Object.keys(data.series).length} phase(s) over [${state.thermoTempMin}, ${state.thermoTempMax}] K`);
    });
  } catch (e) {
    appendResult(`\nError: ${e.message}`);
  }
}

export function wireTdbUpload() {
  const input = document.getElementById('hidden-tdb-input');
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      await runBusy('Loading TDB file', async (signal) => {
        const uploadResp = await fetch('/api/tdb/upload', { method: 'POST', body: formData, signal });
        const uploadData = await uploadResp.json();
        if (!uploadResp.ok || uploadData.error) throw new Error(uploadData.error || 'Upload failed');
        state.tdbFullPath = uploadData.path;
        const loadData = await apiPost('/api/tdb/load', { path: uploadData.path }, signal);
        state.tdbFile = uploadData.filename;
        if (tdbStatusLabel) tdbStatusLabel.textContent = uploadData.filename;
        appendResult(`Database loaded successfully: ${uploadData.filename}`);
        appendResult(`Elements (${loadData.elements.length}): ${loadData.elements.join(', ')}`);
        appendResult(`Phases (${loadData.phases.length}): ${loadData.phases.join(', ')}`);
        notifyChange();
      });
    } catch (e) {
      appendResult(`Error loading TDB: ${e.message}`);
    } finally {
      input.value = '';
    }
  });
}
