import { state } from './state.js';
import { generateInputFileContent } from './generator.js';
import { parseInputFile } from './parser.js';
import { TEMPLATES, USER_TEMPLATES, isUserTemplate, addUserTemplate, deleteUserTemplate, loadBuiltinTemplates, templateStaging } from './templates.js';
import { populateElementsTab, populatePhasesTab, populateProcessTab, populateDomainTab } from './tabs_basic.js';
import { populatePhaseFieldTab, populateNucleationTab, populateDiffusionTab, populateAnisotropyTab, populateOutputTab } from './tabs_advanced.js';
import { populateThermoDataTab, wireTdbUpload } from './thermo.js';
import { populateBatchTab } from './batch.js';
import { populateRemoteTab, browseRemotePath, isRemoteConnected } from './remote.js';
import { validateParameters } from './validate.js';
import { onChange as onStateChange } from './bus.js';
import { el, clear } from './dom.js';
import { openModal, closeModal } from './modal.js';
import { initStatusBar, setStatus } from './status.js';
import { apiPost } from './api.js';

const TAB_NAMES = ['Thermo Data', 'Elements', 'Phases', 'Process', 'Domain', 'Phase-Field',
  'Nucleation', 'Diffusion', 'Anisotropy', 'Output', 'Batch', 'Remote'];

const tabButtonsEl = document.getElementById('tab-buttons');
const tabContentEl = document.getElementById('tab-content');
const previewTextEl = document.getElementById('preview-text');
initStatusBar(document.getElementById('status-bar'));

let currentTab = 'Elements';
let lastTemplateName = null;

const callbacks = { switchToTab };

function switchToTab(name) {
  currentTab = name;
  tabButtonsEl.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  clear(tabContentEl);
  switch (name) {
    case 'Thermo Data': populateThermoDataTab(tabContentEl, callbacks); break;
    case 'Elements': populateElementsTab(tabContentEl); break;
    case 'Phases': populatePhasesTab(tabContentEl); break;
    case 'Process': populateProcessTab(tabContentEl); break;
    case 'Domain': populateDomainTab(tabContentEl); break;
    case 'Phase-Field': populatePhaseFieldTab(tabContentEl); break;
    case 'Nucleation': populateNucleationTab(tabContentEl); break;
    case 'Diffusion': populateDiffusionTab(tabContentEl); break;
    case 'Anisotropy': populateAnisotropyTab(tabContentEl); break;
    case 'Output': populateOutputTab(tabContentEl); break;
    case 'Batch': populateBatchTab(tabContentEl); break;
    case 'Remote': populateRemoteTab(tabContentEl); break;
  }
}

// Nucleation: scattered nuclei/grains of varying size forming within the
// matrix. Diffusion: a radial gradient icon, literally hot at the center
// cooling toward the rim -- the emoji set has no good match for either, so
// these two are custom inline SVG (currentColor keeps Nucleation in sync
// with the button's normal/active/hover text color automatically).
const NUCLEATION_ICON_SVG = `
  <svg viewBox="0 0 20 20" width="17" height="17" fill="currentColor">
    <circle cx="6" cy="7" r="2.3"/>
    <circle cx="13.5" cy="5.2" r="1.5"/>
    <circle cx="15" cy="12.5" r="2.1"/>
    <circle cx="6.5" cy="14.5" r="1.4"/>
    <circle cx="11" cy="10.5" r="1"/>
  </svg>`;
const DIFFUSION_ICON_SVG = `
  <svg viewBox="0 0 20 20" width="17" height="17">
    <defs>
      <radialGradient id="diffusion-tab-icon-gradient" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ff5533"/>
        <stop offset="55%" stop-color="#ffb129"/>
        <stop offset="100%" stop-color="#fff0d9"/>
      </radialGradient>
    </defs>
    <circle cx="10" cy="10" r="9" fill="url(#diffusion-tab-icon-gradient)"/>
  </svg>`;

const TAB_ICONS = {
  'Thermo Data': '🧪', 'Elements': '⚛️', 'Phases': '🔷', 'Process': '🌡️',
  'Domain': '🔲', 'Phase-Field': 'φ', 'Nucleation': NUCLEATION_ICON_SVG, 'Diffusion': DIFFUSION_ICON_SVG,
  'Anisotropy': '❄️', 'Output': '📤', 'Batch': '📦', 'Remote': '🌐',
};

function buildTabButtons() {
  clear(tabButtonsEl);
  TAB_NAMES.forEach(name => {
    const btn = el('button', { class: name === currentTab ? 'active' : '' });
    btn.appendChild(el('span', { class: 'tab-icon', html: TAB_ICONS[name] || '' }));
    btn.appendChild(el('span', { class: 'tab-label', text: name }));
    btn.dataset.tab = name;
    btn.addEventListener('click', () => switchToTab(name));
    tabButtonsEl.appendChild(btn);
  });
}

// ---- Preview ----
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderPreview(content) {
  const lines = content.split('\n').map(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith('!')) {
      const cls = /^!\s*[=-]+\s*$/.test(trimmed) ? 'pv-section' : 'pv-comment';
      return `<span class="${cls}">${escapeHtml(line)}</span>`;
    }
    const eqIdx = line.indexOf('=');
    if (eqIdx >= 0) {
      const key = line.slice(0, eqIdx);
      const rest = line.slice(eqIdx + 1);
      const bangIdx = rest.indexOf('!');
      const value = bangIdx >= 0 ? rest.slice(0, bangIdx) : rest;
      const comment = bangIdx >= 0 ? rest.slice(bangIdx) : '';
      return `<span class="pv-param">${escapeHtml(key)}</span>=<span class="pv-value">${escapeHtml(value)}</span>${comment ? `<span class="pv-comment">${escapeHtml(comment)}</span>` : ''}`;
    }
    return escapeHtml(line);
  });
  previewTextEl.innerHTML = lines.join('\n');
}

let lastGenerated = '';
function updatePreview() {
  lastGenerated = generateInputFileContent();
  renderPreview(lastGenerated);
  setStatus('Preview updated');
}

const tdbHeaderLabelEl = document.getElementById('tdb-status-label');
const remoteHeaderLabelEl = document.getElementById('remote-status-label');
const openRemotePreviewBtn = document.getElementById('btn-open-remote-preview');
function syncTdbHeaderLabel() {
  tdbHeaderLabelEl.textContent = state.tdbFile || 'No file selected';
  document.getElementById('tdb-status').classList.toggle('active', !!state.tdbFile);
  const remoteOn = state.remoteConnected && state.remoteInfo;
  remoteHeaderLabelEl.textContent = remoteOn
    ? `${state.remoteInfo.target_user}@${state.remoteInfo.target_host}`
    : 'Not connected';
  document.getElementById('remote-status').classList.toggle('active', !!remoteOn);
  openRemotePreviewBtn.style.display = remoteOn ? '' : 'none';
}

onStateChange(() => { updatePreview(); syncTdbHeaderLabel(); });

// ---- Templates ----
function resetDynamicDicts() {
  state.composition = {};
  state.grains = {};
  state.cycles = {};
  state.banRadiusPhase = {};
  state.nperiodPhase = {};
  state.critdfPhase = {};
  state.nuclStepsFnamePhase = {};
  state.sigmaslPhase = {};
  state.antitrappingPhase = {};
  state.nfoldPhase = {};
  templateStaging.grains = null;
  templateStaging.cycles = null;

  // Several scalar fields are only ever *written* to the file when non-default
  // (see generator.js's "only emit if ..." guards), so parseInputFile() only
  // sets them when their key is actually present in the file being loaded --
  // it has no way to tell "this file doesn't use latent heat" apart from
  // "this key just wasn't reached yet". Without resetting them first, loading
  // a file that omits e.g. LATENT_HEAT_SWITCH left whatever the *previous*
  // file (or template) had set, which is how a fresh file with no latent-heat
  // block at all could still show up with it turned ON.
  state.tstart = '';
  state.tstartAdvanced = true;
  state.aaa2Advanced = true;
  state.vmAlAdvanced = true;
  state.vmZn = '';
  state.tempProfileFile = '';
  state.latentHeatSwitch = 'OFF';
  state.diffusionSlowdownSwitch = 'OFF';
  state.diffusivityFname = '';
  state.outputGa = '';
}

async function loadTemplate(name) {
  const tmpl = TEMPLATES[name];
  if (!tmpl) { alert(`Unknown template: ${name}`); return; }
  resetDynamicDicts();
  parseInputFile(tmpl.content);
  lastTemplateName = name;
  state.batchDataFiles = [];

  let statusExtra = '';
  const remote = isRemoteConnected();
  if (tmpl.tdb_path) {
    if (remote) {
      // Built-in templates only exist inside this container's read-only
      // inputs/ tree, which the remote host never has -- upload them there
      // first (server-side, see /api/tdb/load_template) rather than just
      // loading locally against a path the remote can't see.
      try {
        const loadData = await apiPost('/api/tdb/load_template', { key: name });
        if (loadData.filename) {
          state.tdbFile = loadData.filename;
          state.tdbFullPath = loadData.tdb_path;
        }
        (loadData.external_files || []).forEach(f => {
          state.batchDataFiles.push({ name: f.filename, path: f.path, location: 'remote' });
        });
        statusExtra = ' (TDB/external files uploaded to the connected remote host)';
      } catch (e) {
        statusExtra = ` (remote TDB/external file upload failed: ${e.message})`;
      }
    } else {
      try {
        const loadData = await apiPost('/api/tdb/load', { path: tmpl.tdb_path });
        state.tdbFile = loadData.filename;
        state.tdbFullPath = tmpl.tdb_path;
      } catch (e) {
        statusExtra = ` (TDB auto-load failed: ${e.message})`;
      }
      if (tmpl.external_files) {
        tmpl.external_files.forEach(f => state.batchDataFiles.push({ name: f.filename, path: f.path, location: 'local' }));
      }
    }
  }

  switchToTab(currentTab);
  updatePreview();
  syncTdbHeaderLabel();
  setStatus(`Loaded template: ${name}${statusExtra}`);
}

function rebuildTemplateMenu() {
  const listEl = document.getElementById('template-list-items');
  clear(listEl);
  Object.entries(TEMPLATES).forEach(([name, tmpl]) => {
    const label = (isUserTemplate(name) ? '[*] ' : '') + `${name} - ${tmpl.description || ''}`;
    const btn = el('button', { text: label });
    btn.addEventListener('click', () => loadTemplate(name));
    listEl.appendChild(btn);
  });
}

// ---- File open/save (download/upload, per user's chosen constraint) ----
function downloadText(filename, content) {
  const blob = new Blob([content], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function saveToFile() {
  updatePreview();
  downloadText('AA_PFM_input.TXT', lastGenerated);
  setStatus('Saved AA_PFM_input.TXT');
}

function openFile() {
  document.getElementById('hidden-file-input').click();
}

async function openFileRemote() {
  if (!isRemoteConnected()) { alert('Connect to a remote host first (Remote tab).'); return; }
  const path = await browseRemotePath(state.remoteProjectRoot || state.remoteWorkDir);
  if (!path) return;
  try {
    const data = await apiPost('/api/remote/read_file', { path });
    resetDynamicDicts();
    parseInputFile(data.content);
    switchToTab(currentTab);
    updatePreview();
    setStatus(`Opened remote file: ${path}`);
  } catch (e) {
    alert(`Error reading remote file: ${e.message}`);
  }
}

async function saveFileRemote() {
  if (!isRemoteConnected()) { alert('Connect to a remote host first (Remote tab).'); return; }
  const dir = await browseRemotePath(
    state.remoteProjectRoot || state.remoteWorkDir, { mode: 'dir', title: 'Select remote folder to save into' });
  if (!dir) return;
  const filename = prompt('Filename:', 'AA_PFM_input.TXT');
  if (!filename) return;
  updatePreview();
  const path = `${dir.replace(/\/$/, '')}/${filename}`;
  try {
    await apiPost('/api/remote/write_file', { path, content: lastGenerated });
    setStatus(`Saved to remote: ${path}`);
  } catch (e) {
    alert(`Error saving to remote: ${e.message}`);
  }
}

export function loadInputFileFromText(text, name) {
  resetDynamicDicts();
  parseInputFile(text);
  switchToTab(currentTab);
  updatePreview();
  setStatus(`Opened ${name}`);
}

document.getElementById('hidden-file-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  loadInputFileFromText(text, file.name);
  e.target.value = '';
});

// Drag & drop an input file onto the preview panel to load it (same effect
// as File > Open Input File...).
const previewPanelEl = document.getElementById('preview-panel');
['dragenter', 'dragover'].forEach(evt => {
  previewPanelEl.addEventListener(evt, (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    previewPanelEl.classList.add('drag-over');
  });
});
['dragleave', 'dragend'].forEach(evt => {
  previewPanelEl.addEventListener(evt, () => previewPanelEl.classList.remove('drag-over'));
});
previewPanelEl.addEventListener('drop', async (e) => {
  e.preventDefault();
  previewPanelEl.classList.remove('drag-over');
  const file = e.dataTransfer.files && e.dataTransfer.files[0];
  if (!file) return;
  const text = await file.text();
  loadInputFileFromText(text, file.name);
});

// ---- Menu wiring ----
function wireMenus() {
  document.querySelectorAll('.menu').forEach(menu => {
    const btn = menu.querySelector('.menu-btn');
    const dropdown = menu.querySelector('.menu-dropdown');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasOpen = dropdown.classList.contains('open');
      document.querySelectorAll('.menu-dropdown').forEach(d => d.classList.remove('open'));
      if (!wasOpen) dropdown.classList.add('open');
    });
  });
  document.addEventListener('click', () => document.querySelectorAll('.menu-dropdown').forEach(d => d.classList.remove('open')));

  document.querySelector('[data-action="new-from-template"]').addEventListener('click', () => {
    const list = el('div', { class: 'case-preview-list' });
    Object.entries(TEMPLATES).forEach(([name, tmpl]) => {
      const item = el('div', { class: 'listbox-item', text: `${name} - ${tmpl.description || ''}` });
      item.addEventListener('click', () => { loadTemplate(name); closeModal(); });
      list.appendChild(item);
    });
    openModal('New from Template', [list]);
  });
  document.querySelector('[data-action="open-file"]').addEventListener('click', openFile);
  document.querySelector('[data-action="save-file"]').addEventListener('click', saveToFile);
  document.querySelector('[data-action="open-file-remote"]').addEventListener('click', openFileRemote);
  document.querySelector('[data-action="save-file-remote"]').addEventListener('click', saveFileRemote);

  document.querySelector('[data-action="save-as-template"]').addEventListener('click', openSaveAsTemplateDialog);

  document.querySelector('[data-action="manage-templates"]').addEventListener('click', () => {
    const list = el('div', { class: 'case-preview-list' });
    function refresh() {
      clear(list);
      Object.entries(USER_TEMPLATES).forEach(([name, tmpl]) => {
        const item = el('div', { class: 'listbox-item' });
        item.appendChild(el('span', { text: `${name} - ${tmpl.description || ''} (${tmpl.created || ''})` }));
        const loadBtn = el('button', { text: 'Load', onclick: () => { loadTemplate(name); closeModal(); } });
        const delBtn = el('button', {
          text: 'Delete', onclick: () => {
            if (confirm(`Delete template "${name}"?`)) { deleteUserTemplate(name); rebuildTemplateMenu(); refresh(); }
          },
        });
        item.appendChild(loadBtn);
        item.appendChild(delBtn);
        list.appendChild(item);
      });
      if (!Object.keys(USER_TEMPLATES).length) list.appendChild(el('div', { class: 'hint', text: 'No user templates saved yet.' }));
    }
    refresh();
    openModal('Manage User Templates', [list], { wide: true });
  });

  document.querySelector('[data-action="validate"]').addEventListener('click', runValidate);
  document.querySelector('[data-action="estimate-cost"]').addEventListener('click', estimateCost);
  document.querySelector('[data-action="about"]').addEventListener('click', () => {
    openModal('About', [el('div', {
      html: 'Phase-Field Model Input File Generator (web version)<br>' +
        'Ported from scripts/input_file_gui.py.<br>' +
        'Backend: Flask + pycalphad for thermodynamic calculations and batch case generation.',
    })]);
  });
}

function openSaveAsTemplateDialog() {
  updatePreview();
  const nameInput = el('input', { type: 'text', size: 24 });
  const descInput = el('input', { type: 'text', size: 30 });
  const errorLabel = el('div', { class: 'hint accent-red' });
  openModal('Save Preview as Template', [
    el('div', { class: 'field' }, [el('label', { text: 'Name:' }), nameInput]),
    el('div', { class: 'field' }, [el('label', { text: 'Description:' }), descInput]),
    errorLabel,
    el('div', {}, [
      el('button', {
        text: 'Save', class: 'accent', onclick: () => {
          const tName = nameInput.value.trim();
          if (!tName) { errorLabel.textContent = 'Name is required'; return; }
          const builtins = new Set(Object.keys(TEMPLATES).filter(n => !isUserTemplate(n)));
          if (builtins.has(tName)) { errorLabel.textContent = 'Cannot overwrite a built-in template name'; return; }
          if (isUserTemplate(tName) && !confirm(`Template "${tName}" already exists. Overwrite?`)) return;
          addUserTemplate(tName, {
            description: descInput.value.trim() || tName,
            content: lastGenerated,
            created: new Date().toISOString().slice(0, 19).replace('T', ' '),
          });
          rebuildTemplateMenu();
          closeModal();
          setStatus(`Saved template: ${tName}`);
        },
      }),
      el('button', { text: 'Cancel', onclick: closeModal }),
    ]),
  ]);
}

function runValidate() {
  const { errors, warnings } = validateParameters();
  let msg = '';
  if (errors.length) msg += 'Errors:\n' + errors.map(e => `- ${e}`).join('\n');
  if (warnings.length) msg += (msg ? '\n\n' : '') + 'Warnings:\n' + warnings.map(w => `- ${w}`).join('\n');
  if (!errors.length && !warnings.length) msg = 'All parameters are valid!';
  alert(msg);
}

function estimateCost() {
  // Simplified estimate (the desktop app's exact _estimate_cost algorithm was
  // outside the ported spec's scope) -- rough grid-point / memory sizing only,
  // intended as a ballpark sanity check, not a precise runtime predictor.
  const imori = parseInt(state.imori, 10) || 0;
  const jmori = parseInt(state.jmori, 10) || 0;
  const kmori = parseInt(state.kmori, 10) || 0;
  const nphat = parseInt(state.nPHAT, 10) || 1;
  const gridPoints = imori * jmori * kmori;
  const bytesPerPoint = 8 * (nphat + 4); // phase fractions + composition/temperature fields, rough
  const totalMB = (gridPoints * bytesPerPoint) / (1024 * 1024);
  alert(`Grid points: ${gridPoints.toLocaleString()}\nEstimated memory: ~${totalMB.toFixed(1)} MB\n(rough estimate, not a precise predictor)`);
}

// ---- Action buttons ----
document.getElementById('btn-update-preview').addEventListener('click', updatePreview);
document.getElementById('btn-validate').addEventListener('click', runValidate);
document.getElementById('btn-reset-template').addEventListener('click', () => loadTemplate(lastTemplateName));
document.getElementById('btn-save-file').addEventListener('click', saveToFile);
document.getElementById('btn-copy-preview').addEventListener('click', () => {
  navigator.clipboard.writeText(lastGenerated).then(() => setStatus('Preview copied to clipboard'));
});
document.getElementById('btn-open-input-preview').addEventListener('click', openFile);
document.getElementById('btn-open-remote-preview').addEventListener('click', openFileRemote);
document.getElementById('btn-save-as-template-preview').addEventListener('click', openSaveAsTemplateDialog);

// Ctrl/Cmd+S save, Ctrl/Cmd+O open
document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveToFile(); }
  if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); openFile(); }
});

// ---- Init ----
async function initApp() {
  buildTabButtons();
  wireMenus();
  wireTdbUpload();
  await loadBuiltinTemplates();
  rebuildTemplateMenu();
  const defaultName = Object.keys(TEMPLATES)[0];
  if (defaultName) {
    await loadTemplate(defaultName);
  } else {
    switchToTab('Elements');
  }
  syncTdbHeaderLabel();
}
initApp();
