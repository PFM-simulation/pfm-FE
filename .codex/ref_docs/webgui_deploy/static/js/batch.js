// Batch tab -- ported from _populate_batch_tab and the variation/combinatorics/
// on-disk generation logic (spec_thermo_batch.md sections 4-6). Combinatorics
// and all filesystem writes happen server-side (Flask) so there is exactly one
// authoritative implementation; this module builds the UI and calls the API.
import { state, parseElements } from './state.js';
import { el, section, row, textInput, checkbox, select, field, button, clear, setInputValue } from './dom.js';
import { openModal, closeModal } from './modal.js';
import { setStatus } from './status.js';
import { generateInputFileContent } from './generator.js';
import { browseRemotePath, isRemoteConnected } from './remote.js';
import { apiPost, apiGet } from './api.js';
import { loadInputFileFromText } from './main.js';

const PARAM_OPTIONS = [
  'Composition (specify element)',
  'Cooling Rate (COOLRATE)',
  'Initial Undercooling (TUNDER)',
  'Temperature Gradient X (TEMGRADX)',
  'Temperature Gradient Y (TEMGRADY)',
  'Temperature Gradient Z (TEMGRADZ)',
  'Grid Size (DXL)',
  'Interface Width (WIDTHINT)',
  'Nucleation Period (NPERIOD)',
  'Critical Driving Force (CRITDF)',
];

let variationsListEl = null;
let referenceBox = null;
let previewLabelEl = null;
let machineFileFrame = null;
let dataFilesListEl = null;
let exeFolderInput = null;
let mpiStatusEl = null;
let runListEl = null;
let mpiAvailable = false;
const caseRunInfo = {};   // case_dir -> { state, log, logOpen, armState, armRemaining, armTimer }
let runPollTimer = null;
const cleanupAllArmEntry = {};   // arm-then-confirm state for the page-level "Cleanup All" button

function rangeValues(start, end, step) {
  const values = [];
  if (!step) return values;
  const stop = end + step / 2;
  const n = Math.ceil((stop - start) / step);
  for (let i = 0; i < Math.max(n, 0); i++) values.push(start + i * step);
  return values;
}

function variationValues(v) {
  return v.type === 'range' ? rangeValues(v.start, v.end, v.step) : v.values.slice();
}

function renderVariationsList() {
  clear(variationsListEl);
  state.batchVariations.forEach((v, i) => {
    const text = v.type === 'range'
      ? `${v.display_name}: ${v.start} to ${v.end} step ${v.step}`
      : `${v.display_name}: [${v.values.join(', ')}]`;
    const item = el('div', { class: 'listbox-item', text });
    item.dataset.index = i;
    item.addEventListener('click', () => {
      variationsListEl.querySelectorAll('.listbox-item').forEach(n => n.classList.remove('selected'));
      item.classList.add('selected');
    });
    variationsListEl.appendChild(item);
  });
  renderReferenceSelectors();
  updatePreview();
}

function renderReferenceSelectors() {
  clear(referenceBox);
  if (state.batchCombinationMode !== 'axis') return;
  state.batchVariations.forEach(v => {
    const values = variationValues(v);
    if (!values.length) return;
    if (state.batchReferenceValues[v.parameter] === undefined) {
      state.batchReferenceValues[v.parameter] = String(values[0]);
    }
    const sel = select(state.batchReferenceValues, v.parameter, values.map(String), { onChange: updatePreview });
    referenceBox.appendChild(row([field(`${v.display_name} reference:`, sel)]));
  });
}

async function updatePreview() {
  if (!previewLabelEl) return;
  try {
    const data = await apiPost('/api/batch/preview', {
      variations: state.batchVariations,
      combination_mode: state.batchCombinationMode,
      reference_values: state.batchReferenceValues,
    });
    if (!state.batchVariations.length) {
      // No variations -- compute_batch_combinations([]) still yields exactly
      // one case (the base config, unmodified), so this is a legitimate
      // single-case batch, not an error state.
      previewLabelEl.textContent = 'No variations defined -- will generate 1 case (base configuration, unmodified).';
      previewLabelEl.className = 'hint accent-blue';
      return;
    }
    const modeText = state.batchCombinationMode === 'full' ? 'Full Space' : 'Axis-wise';
    previewLabelEl.textContent = `Will generate ${data.count} cases (${modeText} mode)`;
    previewLabelEl.className = data.count <= 100 ? 'hint accent-blue' : 'hint accent-orange';
  } catch (e) {
    previewLabelEl.textContent = `Error computing cases: ${e.message}`;
    previewLabelEl.className = 'hint accent-red';
  }
}

function openAddVariationDialog() {
  const paramSelect = el('select');
  PARAM_OPTIONS.forEach(opt => paramSelect.appendChild(el('option', { value: opt, text: opt })));

  const elemRow = row([field('Element:', el('select', { id: 'var-elem-select' }))]);
  const elemSelect = elemRow.querySelector('select');
  parseElements().slice(1).forEach(e => elemSelect.appendChild(el('option', { value: e, text: e })));
  elemRow.style.display = 'none';

  paramSelect.addEventListener('change', () => {
    elemRow.style.display = paramSelect.value === 'Composition (specify element)' ? '' : 'none';
  });
  elemRow.style.display = paramSelect.value === 'Composition (specify element)' ? '' : 'none';

  const typeRange = el('input', { type: 'radio', name: 'var-type', value: 'range', checked: 'checked' });
  const typeList = el('input', { type: 'radio', name: 'var-type', value: 'list' });

  const startInput = el('input', { type: 'text', value: '0.0', size: 8 });
  const endInput = el('input', { type: 'text', value: '10.0', size: 8 });
  const stepInput = el('input', { type: 'text', value: '2.0', size: 8 });
  const rangeBox = row([
    field('Start:', startInput), field('End:', endInput), field('Step:', stepInput),
  ]);

  const valuesInput = el('input', { type: 'text', value: '1.0, 2.0, 5.0, 10.0', size: 30 });
  const listBox = row([field('Values (comma-separated):', valuesInput)]);
  listBox.style.display = 'none';

  function updateTypeVisibility() {
    rangeBox.style.display = typeRange.checked ? '' : 'none';
    listBox.style.display = typeList.checked ? '' : 'none';
  }
  typeRange.addEventListener('change', updateTypeVisibility);
  typeList.addEventListener('change', updateTypeVisibility);

  const errorLabel = el('div', { class: 'hint accent-red' });

  const { body } = openModal('Add Parameter Variation', [
    row([field('Parameter:', paramSelect)]),
    elemRow,
    row([
      el('label', {}, [typeRange, ' Range']),
      el('label', {}, [typeList, ' List']),
    ]),
    rangeBox,
    listBox,
    errorLabel,
    row([
      button('Add', () => {
        let paramName, displayName;
        if (paramSelect.value === 'Composition (specify element)') {
          const elem = elemSelect.value;
          if (!elem) { errorLabel.textContent = 'Select an element'; return; }
          paramName = `WP_${elem}`;
          displayName = `Composition (${elem})`;
        } else {
          paramName = paramSelect.value.split('(')[1].split(')')[0];
          displayName = paramSelect.value.split('(')[0].trim();
        }
        const variation = { parameter: paramName, display_name: displayName, type: typeRange.checked ? 'range' : 'list' };
        if (typeRange.checked) {
          const start = parseFloat(startInput.value), end = parseFloat(endInput.value), step = parseFloat(stepInput.value);
          if (![start, end, step].every(Number.isFinite)) { errorLabel.textContent = 'Invalid start/end/step'; return; }
          Object.assign(variation, { start, end, step });
        } else {
          const values = valuesInput.value.split(',').map(s => parseFloat(s.trim()));
          if (!values.length || values.some(v => !Number.isFinite(v))) { errorLabel.textContent = 'Invalid values list'; return; }
          variation.values = values;
        }
        state.batchVariations.push(variation);
        renderVariationsList();
        closeModal();
      }, { class: 'accent' }),
      button('Cancel', closeModal),
    ]),
  ]);
}

function openPreviewCasesDialog() {
  apiPost('/api/batch/preview', {
    variations: state.batchVariations,
    combination_mode: state.batchCombinationMode,
    reference_values: state.batchReferenceValues,
  }).then(data => {
    const list = el('div', { class: 'case-preview-list' });
    data.cases.forEach((c, i) => {
      const desc = Object.entries(c).map(([k, v]) => `${k}=${v}`).join(', ') || '(base configuration, no overrides)';
      list.appendChild(el('div', { class: 'listbox-item', text: `Case ${String(i + 1).padStart(3, '0')}: ${desc}` }));
    });
    openModal(`Preview Cases (${data.count} total)`, [list], { wide: true });
  }).catch(e => alert(`Error: ${e.message}`));
}

// Reloads a previously generated batch -- generate_batch_cases() writes
// batch_config.json specifically to make this possible later (its own
// on-disk comment says so): the Batch tab's own settings (variations,
// combination mode, exec mode/np/machines/exe folder), the exact original
// input-file template (base_content, restored into every other tab via
// loadInputFileFromText -- the same path "Open Input File..." uses), and
// the case list so Run/Cleanup can pick up cases from an earlier session.
async function loadExistingBatch() {
  let batchDir;
  if (isRemoteConnected()) {
    batchDir = await browseRemotePath(
      state.remoteProjectRoot || state.remoteWorkDir, { mode: 'dir', title: 'Select existing batch folder' });
  } else {
    batchDir = prompt(
      'Path to the existing batch folder (contains batch_config.json):',
      state.batchBaseDir ? `${state.batchBaseDir}/${state.batchName}` : '');
  }
  if (!batchDir) return;

  let data;
  try {
    data = await apiPost('/api/batch/load', { batch_dir: batchDir });
  } catch (e) {
    alert(`Error loading batch: ${e.message}`);
    return;
  }
  const cfg = data.config || {};
  const exec = cfg.execution || {};
  const baseConfig = cfg.base_config || {};

  state.batchBaseDir = cfg.base_dir || state.batchBaseDir;
  state.batchName = cfg.batch_name || state.batchName;
  state.batchVariations = cfg.variations || [];
  state.batchCombinationMode = cfg.combination_mode || 'full';
  state.batchReferenceValues = cfg.reference_values || {};
  state.batchExecMode = exec.mode || 'Local';
  state.batchNp = exec.np || state.batchNp;
  state.batchMachinesText = (exec.machine_names || []).filter(Boolean).join('\n');
  state.batchExeFolder = exec.exe_folder || '';
  state.tdbFullPath = baseConfig.tdb_file || null;

  state.batchGeneratedCases = (cfg.cases || []).map(c => ({ case_name: c.case_name, case_dir: c.case_dir }));
  state.batchGeneratedCases.forEach(c => {
    caseRunInfo[c.case_dir] = { state: 'not_started', log: '', logOpen: false };
  });

  // Restores every other tab (Elements, Domain, Phase-Field, ...) from the
  // exact template this batch was generated from. We're already on the
  // Batch tab, so its own switchToTab(currentTab) redraws this tab too,
  // picking up all the batch-specific state assigned just above.
  loadInputFileFromText(cfg.base_content || '', `batch "${state.batchName}"`);

  // Cases from an earlier session may already be running/finished -- fetch
  // real status now rather than leaving the freshly-rendered list showing
  // the "not_started" placeholder set above.
  state.batchGeneratedCases.forEach(c => refreshCaseRun(c.case_dir, { silent: true }));
}

async function generateBatch() {
  // No variations is valid -- compute_batch_combinations([]) still yields
  // exactly one case (the base configuration, unmodified), so this
  // generates a single case rather than being blocked as an error.
  if (!state.tdbFullPath) { alert('Load a TDB file on the Thermo Data tab first.'); return; }
  try {
    setStatus('Generating batch cases...');
    const nuclStepsFnames = Object.values(state.nuclStepsFnamePhase).filter(v => v && v.trim());
    const data = await apiPost('/api/batch/generate', {
      base_dir: state.batchBaseDir,
      batch_name: state.batchName,
      base_content: generateInputFileContent(),
      elements: state.elements,
      phases: state.phases,
      tdb_file: state.tdbFullPath,
      exec_mode: state.batchExecMode,
      np_value: state.batchNp,
      machines_text: state.batchMachinesText,
      exe_folder: state.batchExeFolder,
      anisotropy_fname: state.anisotropyFname,
      mob_aniso_fname: state.mobAnisoFname,
      nucl_steps_fnames: nuclStepsFnames,
      diffusivity_fname: state.diffusivityFname,
      batch_data_files: state.batchDataFiles.map(f => f.path),
      variations: state.batchVariations,
      combination_mode: state.batchCombinationMode,
      reference_values: state.batchReferenceValues,
      composition_vars: state.composition,
    });
    setStatus(`Generated ${data.generated_cases.length} cases in: ${data.batch_dir}`);
    let msg = `Generated ${data.generated_cases.length} cases in:\n${data.batch_dir}`;
    if (data.warnings && data.warnings.length) {
      msg += `\n\nWarnings (${data.warnings.length}):\n` + data.warnings.map(w => `- ${w}`).join('\n');
    }
    alert(msg);
    state.batchDir = data.batch_dir;
    state.batchGeneratedCases = data.generated_cases.map(name => ({
      case_name: name, case_dir: `${data.batch_dir}/${name}`,
    }));
    state.batchGeneratedCases.forEach(c => { caseRunInfo[c.case_dir] = { state: 'not_started', log: '', logOpen: false }; });
    renderRunList();
  } catch (e) {
    setStatus(`Batch generation failed: ${e.message}`);
    alert(`Error: ${e.message}`);
  }
}

async function viewResourceAllocation() {
  try {
    const data = await apiPost('/api/batch/resource_allocation', {
      machines_text: state.batchMachinesText,
      np_per_case: state.batchNp,
      variations: state.batchVariations,
      combination_mode: state.batchCombinationMode,
      reference_values: state.batchReferenceValues,
    });
    const lines = data.results.map(r => `Case ${String(r.case).padStart(3, '0')}: ${r.allocation === 'INSUFFICIENT RESOURCES' ? r.allocation : r.allocation}`);
    const box = el('div', { class: 'case-preview-list' }, lines.map(l => el('div', { class: 'listbox-item', text: l })));
    const summary = el('div', { class: 'hint' }, `Machines: ${data.total_machines}  Total cores: ${data.total_cores}  Used: ${data.used_cores}  Cases: ${data.num_cases}  Cores/case: ${data.np_per_case}`);
    openModal('Resource Allocation Preview', [summary, box], { wide: true });
  } catch (e) {
    alert(`Error: ${e.message}`);
  }
}

// Live cluster load (via `psh <nodes> uptime` on the connected remote login
// node) -- unlike viewResourceAllocation() above (a hypothetical dry-run
// that assumes the whole typed machine list is free), this actually asks
// the cluster whether it's busy right now. Remote/HPC-only.
async function checkClusterLoad() {
  if (!isRemoteConnected()) { alert('Connect to a remote host first (Remote tab).'); return; }
  try {
    const data = await apiPost('/api/batch/cluster_load', { machines_text: state.batchMachinesText });
    const rows = data.nodes.map(n => {
      const load = n.load1 !== null ? `${n.load1.toFixed(2)}, ${n.load5.toFixed(2)}, ${n.load15.toFixed(2)}` : '(unparsed)';
      return el('div', { class: 'listbox-item', text: `${n.host || '?'}  --  load avg (1/5/15m): ${load}` });
    });
    const box = el('div', { class: 'case-preview-list' }, rows);
    const hint = el('div', { class: 'hint', text: 'Load average via `psh <nodes> uptime` on the connected login node -- higher numbers mean that machine is already busy.' });
    openModal('Cluster Load (live)', [hint, box], { wide: true });
  } catch (e) {
    alert(`Error: ${e.message}`);
  }
}

async function refreshMpiStatus() {
  if (!mpiStatusEl) return;
  mpiStatusEl.textContent = 'Checking whether MPI is available...';
  mpiStatusEl.className = 'hint';
  try {
    const data = await apiGet(`/api/batch/mpi_status?mode=${encodeURIComponent(state.batchExecMode)}`);
    mpiAvailable = !!data.available;
    if (mpiAvailable) {
      mpiStatusEl.textContent = `MPI available (${data.path}${data.version ? ', ' + data.version : ''}) -- Run is enabled.`;
      mpiStatusEl.className = 'hint accent-blue';
    } else {
      mpiStatusEl.textContent = `MPI not available${data.detail ? ' (' + data.detail + ')' : ''} -- Run is disabled. `
        + 'This app never installs/bundles MPI itself; Run only works once mpiexec/mpirun is already set up '
        + 'on whichever host would launch the job (this server for Local, the connected host for HPC).';
      mpiStatusEl.className = 'hint accent-red';
    }
  } catch (e) {
    mpiAvailable = false;
    mpiStatusEl.textContent = `Could not check MPI availability: ${e.message}`;
    mpiStatusEl.className = 'hint accent-red';
  }
  renderRunList();
}

function stopRunPolling() {
  if (runPollTimer) { clearInterval(runPollTimer); runPollTimer = null; }
}

function ensureRunPolling() {
  if (runPollTimer) return;
  runPollTimer = setInterval(() => {
    const anyRunning = state.batchGeneratedCases.some(c => (caseRunInfo[c.case_dir]?.state) === 'running');
    if (!anyRunning) { stopRunPolling(); return; }
    state.batchGeneratedCases.forEach(c => {
      if (caseRunInfo[c.case_dir]?.state === 'running') refreshCaseRun(c.case_dir, { silent: true });
    });
  }, 4000);
}

async function refreshCaseRun(caseDir, { silent } = {}) {
  const info = caseRunInfo[caseDir] || (caseRunInfo[caseDir] = { state: 'not_started', log: '', logOpen: false });
  try {
    const status = await apiGet(`/api/batch/run_status?case_dir=${encodeURIComponent(caseDir)}`);
    info.state = status.state;
    info.pid = status.pid;
    if (info.logOpen) {
      const logData = await apiGet(`/api/batch/run_log?case_dir=${encodeURIComponent(caseDir)}`);
      info.log = logData.log;
    }
  } catch (e) {
    if (!silent) alert(`Error checking status: ${e.message}`);
  }
  renderRunList();
  if (info.state === 'running') ensureRunPolling();
}

async function runCase(caseDir) {
  const info = caseRunInfo[caseDir] || (caseRunInfo[caseDir] = { state: 'not_started', log: '', logOpen: false });
  info.state = 'starting';
  renderRunList();
  try {
    await apiPost('/api/batch/run', { case_dir: caseDir });
  } catch (e) {
    alert(`Error starting run: ${e.message}`);
  }
  await refreshCaseRun(caseDir);
}

async function cancelCase(caseDir) {
  if (!confirm('Cancel this case\'s running simulation?')) return;
  try {
    await apiPost('/api/batch/run_cancel', { case_dir: caseDir });
  } catch (e) {
    alert(`Error cancelling: ${e.message}`);
  }
  await refreshCaseRun(caseDir);
}

async function cleanupCase(caseDir) {
  try {
    const data = await apiPost('/api/batch/run_cleanup', { case_dir: caseDir });
    setStatus(`Cleared ${data.cleared} item(s) from outputs/ -- ready to run again.`);
  } catch (e) {
    alert(`Error cleaning up: ${e.message}`);
  }
  await refreshCaseRun(caseDir);
}

// Remote-only (Local-mode cases live on the shared server itself, which
// this app's whitelisted users don't otherwise get a filesystem view into --
// see the earlier decision to drop the Base Directory/Executable Folder
// local browse buttons). Reuses the same browseRemotePath modal as
// everywhere else; there's nothing to do with the returned path here, this
// is just used as a read-only directory explorer -- Cancel/pick either way
// just closes it.
function browseCaseDir(caseDir, caseName) {
  browseRemotePath(caseDir, { mode: 'dir', title: `Browse ${caseName}` });
}

async function runAllCases() {
  if (!confirm(`Start all ${state.batchGeneratedCases.length} case(s) now?`)) return;
  for (const c of state.batchGeneratedCases) {
    runCase(c.case_dir);  // fire-and-forget per case -- each returns quickly once mpiexec is backgrounded
  }
}

async function cleanupAllCases() {
  for (const c of state.batchGeneratedCases) {
    if (caseRunInfo[c.case_dir]?.state === 'running') continue;  // matches the per-case guard server-side
    try {
      await apiPost('/api/batch/run_cleanup', { case_dir: c.case_dir });
    } catch (e) { /* keep going -- report per-case failures via that case's own Cleanup button */ }
  }
  state.batchGeneratedCases.forEach(c => refreshCaseRun(c.case_dir, { silent: true }));
}

// Cleanup deletes result files, so instead of a browser confirm() dialog
// (which gets reflexively clicked through) a Cleanup button must be clicked,
// wait out a 3s countdown doing nothing, then be clicked again -- a deliberate
// second, separated action rather than one instant popup dismissal. `entry`
// is a plain object that outlives this click (a case's run-info entry, or a
// dedicated one for a page-wide button) so the countdown survives whatever
// re-renders happen to fire while it's ticking (e.g. the status poll).
const ARM_COUNTDOWN_SECONDS = 3;
const ARM_WINDOW_MS = 8000; // must click to confirm within this long once armed, or it reverts

function armButtonLabel(entry, baseLabel, armedLabel) {
  if (entry.armState === 'counting') return `Wait ${entry.armRemaining}s...`;
  if (entry.armState === 'armed') return armedLabel;
  return baseLabel;
}

function applyArmVisual(btn, entry, baseLabel, armedLabel) {
  btn.textContent = armButtonLabel(entry, baseLabel, armedLabel);
  btn.disabled = entry.armState === 'counting';
  btn.classList.toggle('cancel-btn', entry.armState === 'armed');
}

function armButtonClick(entry, onConfirm, onTick) {
  if (entry.armState === 'armed') {
    clearTimeout(entry.armTimer);
    entry.armState = 'idle';
    onTick();
    onConfirm();
    return;
  }
  if (entry.armState === 'counting') return;  // ignore clicks mid-countdown
  entry.armState = 'counting';
  entry.armRemaining = ARM_COUNTDOWN_SECONDS;
  onTick();
  const tick = setInterval(() => {
    entry.armRemaining -= 1;
    if (entry.armRemaining > 0) { onTick(); return; }
    clearInterval(tick);
    entry.armState = 'armed';
    onTick();
    entry.armTimer = setTimeout(() => { entry.armState = 'idle'; onTick(); }, ARM_WINDOW_MS);
  }, 1000);
}

const STATE_LABELS = {
  not_started: ['Not started', ''],
  starting: ['Starting...', 'accent-blue'],
  running: ['Running', 'accent-blue'],
  finished: ['Finished', 'accent-green'],
  unknown: ['Unknown', 'accent-orange'],
};

function renderRunList() {
  if (!runListEl) return;
  clear(runListEl);
  if (!state.batchGeneratedCases.length) {
    runListEl.appendChild(el('div', { class: 'hint', text: 'Generate a batch first -- Run controls appear here per case.' }));
    return;
  }
  state.batchGeneratedCases.forEach(c => {
    const info = caseRunInfo[c.case_dir] || (caseRunInfo[c.case_dir] = { state: 'not_started', log: '', logOpen: false });
    const [label, cls] = STATE_LABELS[info.state] || STATE_LABELS.unknown;
    const isRunning = info.state === 'running' || info.state === 'starting';

    const runBtn = button('Run', () => runCase(c.case_dir), { class: 'accent' });
    runBtn.disabled = !mpiAvailable || isRunning;
    const cancelBtn = button('Cancel', () => cancelCase(c.case_dir));
    cancelBtn.disabled = info.state !== 'running';
    const cleanupBtn = button(
      armButtonLabel(info, 'Cleanup', 'Confirm Cleanup?'),
      () => armButtonClick(info, () => cleanupCase(c.case_dir), renderRunList),
    );
    cleanupBtn.disabled = isRunning || info.armState === 'counting';
    if (info.armState === 'armed') cleanupBtn.classList.add('cancel-btn');
    const logBtn = button(info.logOpen ? 'Hide Log' : 'View Log', () => {
      info.logOpen = !info.logOpen;
      if (info.logOpen) refreshCaseRun(c.case_dir);
      else renderRunList();
    });
    const refreshBtn = button('Refresh', () => refreshCaseRun(c.case_dir));
    const browseBtn = isRemoteConnected()
      ? button('Browse', () => browseCaseDir(c.case_dir, c.case_name))
      : null;

    const rowEl = el('div', { class: 'run-case-row' }, [
      el('span', { class: 'run-case-name', text: c.case_name }),
      el('span', { class: `hint ${cls}`, text: label + (info.pid ? ` (pid ${info.pid})` : '') }),
      runBtn, cancelBtn, cleanupBtn, logBtn, refreshBtn, browseBtn,
    ]);
    runListEl.appendChild(rowEl);
    if (info.logOpen) {
      runListEl.appendChild(el('pre', { class: 'run-case-log', text: info.log || '(no output yet)' }));
    }
  });
}

function renderDataFilesList() {
  clear(dataFilesListEl);
  state.batchDataFiles.forEach((f, i) => {
    const isRemote = f.location === 'remote';
    const badge = el('span', {
      class: 'file-loc-badge ' + (isRemote ? 'remote' : 'local'),
      text: isRemote ? 'REMOTE' : 'LOCAL',
    });
    const item = el('div', { class: 'listbox-item listbox-item-file' }, [
      el('div', { class: 'file-row-top' }, [el('span', { class: 'file-name', text: f.name }), badge]),
      el('div', { class: 'file-path', text: f.path }),
    ]);
    item.dataset.index = i;
    item.addEventListener('click', () => {
      dataFilesListEl.querySelectorAll('.listbox-item').forEach(n => n.classList.remove('selected'));
      item.classList.add('selected');
    });
    dataFilesListEl.appendChild(item);
  });
}

export function populateBatchTab(container) {
  clear(container);

  container.appendChild(el('h2', { text: 'Batch Case Generation' }));
  container.appendChild(el('div', { class: 'hint', text: 'Generate multiple simulation cases with parameter variations.' }));

  container.appendChild(section('Base Configuration', [
    el('div', { class: 'hint accent-blue', text: 'Current settings will be used as base configuration.' }),
    row([el('span', { text: `Elements: ${state.elements}` })]),
    row([el('span', { text: `Phases: ${state.phases.split(',').filter(s => s.trim()).length}` })]),
  ]));

  variationsListEl = el('div', { class: 'listbox' });
  referenceBox = el('div', { class: 'dynamic-group' });
  const combinationRow = row([
    (() => {
      const r1 = el('input', { type: 'radio', name: 'combo-mode', value: 'full' });
      r1.checked = state.batchCombinationMode === 'full';
      r1.addEventListener('change', () => { state.batchCombinationMode = 'full'; renderReferenceSelectors(); updatePreview(); });
      return el('label', {}, [r1, ' Full Space']);
    })(),
    (() => {
      const r2 = el('input', { type: 'radio', name: 'combo-mode', value: 'axis' });
      r2.checked = state.batchCombinationMode === 'axis';
      r2.addEventListener('change', () => { state.batchCombinationMode = 'axis'; renderReferenceSelectors(); updatePreview(); });
      return el('label', {}, [r2, ' Axis-wise']);
    })(),
  ]);

  container.appendChild(section('Parameter Variations', [
    variationsListEl,
    row([
      button('Add Variation', openAddVariationDialog),
      button('Remove Selected', () => {
        const sel = variationsListEl.querySelector('.listbox-item.selected');
        if (sel) { state.batchVariations.splice(Number(sel.dataset.index), 1); renderVariationsList(); }
      }),
      button('Clear All', () => { if (confirm('Remove all parameter variations?')) { state.batchVariations = []; renderVariationsList(); } }),
    ]),
    combinationRow,
    el('div', { class: 'hint', text: '- Full Space: All combinations (3 params x 5 values = 125 cases)' }),
    el('div', { class: 'hint', text: '- Axis-wise: Vary one parameter at a time, others at base (3 params x 5 values = 15 cases)' }),
    referenceBox,
  ]));
  renderVariationsList();

  machineFileFrame = el('div', { class: 'dynamic-group' });
  function updateMachineFileVisibility() {
    machineFileFrame.style.display = state.batchExecMode === 'HPC' ? '' : 'none';
  }

  const machineTextarea = el('textarea', { rows: 6, class: 'machine-textarea' });
  machineTextarea.value = state.batchMachinesText;
  machineTextarea.addEventListener('input', () => { state.batchMachinesText = machineTextarea.value; });
  machineFileFrame.appendChild(el('div', { class: 'hint', text: "Specify compute nodes with format 'machine:cores' (one per line)." }));
  machineFileFrame.appendChild(machineTextarea);
  machineFileFrame.appendChild(row([
    button('Save Preset', () => {
      const preset = {
        preset_version: '1.0', created_date: new Date().toISOString(),
        machines: machineTextarea.value.split('\n').map(s => s.trim()).filter(Boolean),
        description: 'HPC machine configuration preset',
      };
      const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'machine_preset.json';
      a.click();
    }),
    (() => {
      const input = el('input', { type: 'file', accept: '.json', style: 'display:none' });
      input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) return;
        const text = await file.text();
        try {
          const preset = JSON.parse(text);
          if (!preset.machines) throw new Error('Invalid preset: missing "machines" key');
          machineTextarea.value = preset.machines.join('\n');
          state.batchMachinesText = machineTextarea.value;
        } catch (e) { alert(`Error: ${e.message}`); }
        input.value = '';
      });
      const btn = button('Load Preset', () => input.click());
      return el('span', {}, [btn, input]);
    })(),
    button('View Resource Allocation', viewResourceAllocation),
    button('Check Cluster Load', checkClusterLoad),
  ]));

  const baseDirInput = textInput(state, 'batchBaseDir', { size: 40 });
  const baseDirRow = [field('Base Directory:', baseDirInput)];
  if (isRemoteConnected()) {
    baseDirRow.push(button('Browse Remote...', async () => {
      const path = await browseRemotePath(
        state.batchBaseDir || state.remoteProjectRoot || state.remoteWorkDir, { mode: 'dir' });
      if (path) { state.batchBaseDir = path; setInputValue(baseDirInput, path); }
    }));
  }

  const exeCheckBox = el('div', { class: 'dynamic-group' });
  async function checkExeFolder(path) {
    clear(exeCheckBox);
    if (!path) return;
    exeCheckBox.appendChild(el('div', { class: 'hint', text: 'Checking for executables...' }));
    try {
      const data = await apiPost('/api/check_files', { path, filenames: ['main.exe', 'tdb-reader.exe'] });
      clear(exeCheckBox);
      for (const name of ['main.exe', 'tdb-reader.exe']) {
        const found = data.exists[name];
        exeCheckBox.appendChild(el('div', {
          class: found ? 'hint accent-blue' : 'hint accent-red',
          text: (found ? '✓ ' : '✗ ') + name + (found ? ' found' : ' NOT FOUND -- cases will be missing it'),
        }));
      }
    } catch (e) {
      clear(exeCheckBox);
      exeCheckBox.appendChild(el('div', { class: 'hint accent-red', text: `Could not check: ${e.message}` }));
    }
  }

  container.appendChild(section('Output Settings', [
    row(baseDirRow),
    row([field('Batch Name:', textInput(state, 'batchName', { size: 30 }))]),
    row([
      (() => {
        const r1 = el('input', { type: 'radio', name: 'exec-mode', value: 'Local' });
        r1.checked = state.batchExecMode === 'Local';
        r1.addEventListener('change', () => { state.batchExecMode = 'Local'; updateMachineFileVisibility(); refreshMpiStatus(); });
        const r2 = el('input', { type: 'radio', name: 'exec-mode', value: 'HPC' });
        r2.checked = state.batchExecMode === 'HPC';
        r2.addEventListener('change', () => { state.batchExecMode = 'HPC'; updateMachineFileVisibility(); refreshMpiStatus(); });
        return row([el('label', {}, [r1, ' Local']), el('label', {}, [r2, ' HPC'])]);
      })(),
    ]),
    row([field('MPI Processes:', el('input', { type: 'text', value: state.batchNp, readonly: true, size: 8 }), '(Auto-synced from Domain tab)')]),
    machineFileFrame,
    (() => {
      exeFolderInput = textInput(state, 'batchExeFolder', {
        size: 40,
        // Manual edits mark the field as user-owned so a later Remote
        // connect/disconnect doesn't clobber it with a fresh auto-default.
        onChange: () => { state._exeFolderAutoSource = null; },
      });
      const exeRow = [field('Executable Folder:', exeFolderInput, 'Folder containing tdb-reader.exe and main.exe, copied into each case')];
      if (isRemoteConnected()) {
        exeRow.push(button('Browse Remote...', async () => {
          const path = await browseRemotePath(
            state.batchExeFolder || state.remoteProjectRoot || state.remoteWorkDir, { mode: 'dir' });
          if (path) {
            state.batchExeFolder = path;
            setInputValue(exeFolderInput, path);
            state._exeFolderAutoSource = null;
            checkExeFolder(path);
          }
        }));
      }
      exeFolderInput.addEventListener('change', () => checkExeFolder(state.batchExeFolder));
      return row(exeRow);
    })(),
    exeCheckBox,
  ]));
  updateMachineFileVisibility();
  // Auto-fill (or refresh) the default exe folder when the field is empty, or
  // when it was last auto-filled for a different context -- local vs remote,
  // or (since the remote search now starts from the project root) a
  // different project root than last time. Never overwrites a value the user
  // typed or browsed to themselves.
  const wantedExeSource = isRemoteConnected() ? `remote:${state.remoteProjectRoot || ''}` : 'local';
  if (!state.batchExeFolder || (state._exeFolderAutoSource && state._exeFolderAutoSource !== wantedExeSource)) {
    fetch('/api/batch/default_exe_folder').then(r => r.json()).then(d => {
      state.batchExeFolder = d.folder;
      state._exeFolderAutoSource = wantedExeSource;
      if (exeFolderInput) setInputValue(exeFolderInput, d.folder);
      checkExeFolder(d.folder);
    }).catch(() => {});
  } else if (state.batchExeFolder) {
    checkExeFolder(state.batchExeFolder);
  }

  dataFilesListEl = el('div', { class: 'listbox' });
  const dataFileInput = el('input', { type: 'file', multiple: true, style: 'display:none' });
  dataFileInput.addEventListener('change', async () => {
    for (const file of dataFileInput.files) {
      const fd = new FormData();
      fd.append('file', file);
      try {
        const resp = await fetch('/api/upload/data_file', { method: 'POST', body: fd });
        const data = await resp.json();
        if (data.ok) {
          // /api/upload/data_file itself uploads to the remote host via SFTP
          // when a remote session is active (see app.py), so the file's
          // actual location tracks isRemoteConnected() at upload time, not
          // which button was clicked.
          state.batchDataFiles.push({
            name: data.filename, path: data.path, location: isRemoteConnected() ? 'remote' : 'local',
          });
        }
      } catch (e) { /* ignore individual failures */ }
    }
    renderDataFilesList();
    dataFileInput.value = '';
  });
  const dataFileButtons = [
    button('Add Files...', () => dataFileInput.click()),
    button('Remove Selected', () => {
      const sel = dataFilesListEl.querySelector('.listbox-item.selected');
      if (sel) { state.batchDataFiles.splice(Number(sel.dataset.index), 1); renderDataFilesList(); }
    }),
  ];
  if (isRemoteConnected()) {
    dataFileButtons.push(button('Browse Remote...', async () => {
      const paths = await browseRemotePath(state.remoteProjectRoot || state.remoteWorkDir, {
        title: 'Select remote external data file(s)', multiple: true,
      });
      let added = 0;
      for (const path of paths) {
        if (state.batchDataFiles.some(f => f.path === path)) continue;
        state.batchDataFiles.push({ name: path.split('/').pop(), path, location: 'remote' });
        added++;
      }
      if (added) renderDataFilesList();
    }));
  }
  container.appendChild(section('External Data Files', [
    el('div', { class: 'hint', text: 'Files the input file depends on (diffusivity data, anisotropy CSVs, temperature profiles). Each is copied into every case. "Browse Remote..." picks a file already on the remote host (no upload needed).' }),
    dataFilesListEl,
    row(dataFileButtons),
  ]));
  container.appendChild(dataFileInput);
  renderDataFilesList();

  previewLabelEl = el('div', { class: 'hint' });
  container.appendChild(section('Preview', [previewLabelEl]));
  updatePreview();

  container.appendChild(row([
    button('Preview Cases', openPreviewCasesDialog, { class: 'accent' }),
    button('Generate Batch', generateBatch, { class: 'accent' }),
    button('Load Existing Batch...', loadExistingBatch),
  ]));

  mpiStatusEl = el('div', { class: 'hint' });
  runListEl = el('div', { class: 'listbox' });
  container.appendChild(section('Run', [
    mpiStatusEl,
    el('div', {
      class: 'hint',
      text: 'This app never installs MPI itself -- Run is only enabled once mpiexec/mpirun is confirmed '
        + 'available on whichever host would launch the job.',
    }),
    row([
      button('Run All', runAllCases, { class: 'accent' }),
      (() => {
        const btn = el('button', { type: 'button', text: 'Cleanup All' });
        btn.addEventListener('click', () => armButtonClick(
          cleanupAllArmEntry, cleanupAllCases,
          () => applyArmVisual(btn, cleanupAllArmEntry, 'Cleanup All', 'Confirm Cleanup All?'),
        ));
        return btn;
      })(),
    ]),
    runListEl,
  ]));
  refreshMpiStatus();
  renderRunList();
}
