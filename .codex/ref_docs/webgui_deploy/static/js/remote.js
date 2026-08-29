// Remote tab -- SSH (via jump host) connection management, so TDB load,
// thermo calculations, and batch case generation can target a remote HPC
// host that's only reachable through a whitelisted gateway machine. See
// remote_session.py (paramiko) and remote_worker.py (what actually runs on
// the far side) for the backend half of this.
import { state } from './state.js';
import { el, section, collapsibleSection, row, textInput, checkbox, field, button, clear, setInputValue } from './dom.js';
import { setStatus } from './status.js';
import { notifyChange } from './bus.js';
import { openModal, closeModal } from './modal.js';
import { apiPost } from './api.js';
import { listFavorites, isFavorite, addFavorite, removeFavorite } from './favorites.js';

let logEl = null;
let statusBox = null;
let connectBtn = null;
let disconnectBtn = null;
let lastContainer = null;

function appendLog(text) {
  state.remoteLog += text + '\n';
  if (logEl) { logEl.textContent += text + '\n'; logEl.scrollTop = logEl.scrollHeight; }
}

function renderStatus() {
  if (!statusBox) return;
  clear(statusBox);
  if (state.remoteConnected && state.remoteInfo) {
    statusBox.appendChild(el('div', { class: 'hint accent-blue', text: `Connected: ${state.remoteInfo.target_user}@${state.remoteInfo.target_host} (via ${state.remoteInfo.jump_host})` }));
    statusBox.appendChild(el('div', { class: 'hint', text: `Remote dir: ${state.remoteInfo.remote_dir}` }));
    if (state.remoteInfo.python_version) {
      statusBox.appendChild(el('div', { class: 'hint', text: `Remote Python: ${state.remoteInfo.python_version.split(' ')[0]}` }));
    }
  } else {
    statusBox.appendChild(el('div', { class: 'hint', text: 'Not connected.' }));
  }
  if (connectBtn) connectBtn.disabled = state.remoteConnected;
  if (disconnectBtn) disconnectBtn.disabled = !state.remoteConnected;
}

async function connect() {
  try {
    setStatus('Connecting to remote host...');
    const via = state.remoteUseJumpHost ? ` via ${state.remoteJumpUser}@${state.remoteJumpHost}` : '';
    appendLog(`Connecting: ${state.remoteTargetUser}@${state.remoteTargetHost}${via} ...`);
    const data = await apiPost('/api/remote/connect', {
      use_jump_host: state.remoteUseJumpHost,
      jump_host: state.remoteJumpHost, jump_port: state.remoteJumpPort, jump_user: state.remoteJumpUser,
      jump_auth: {
        key_path: (state.remoteJumpUseKey && state.remoteJumpKeyPath) || undefined,
        password: state.remoteJumpPassword || undefined,
      },
      target_host: state.remoteTargetHost, target_port: state.remoteTargetPort, target_user: state.remoteTargetUser,
      target_auth: {
        key_path: (state.remoteTargetUseKey && state.remoteTargetKeyPath) || undefined,
        password: state.remoteTargetPassword || undefined,
      },
      remote_dir: state.remoteWorkDir, remote_python: state.remotePython,
      project_root: state.remoteProjectRoot || undefined,
    });
    state.remoteConnected = true;
    state.remoteInfo = data;
    state.remoteEnvExpanded = true;
    appendLog(`Connected. Remote dir: ${data.remote_dir}, Python: ${data.python_version}`);
    setStatus('Connected to remote host');
    // Re-render the whole tab (not just renderStatus()) so connect-only
    // controls -- like the Project Root "Browse Remote..." button -- appear
    // immediately instead of only after leaving and re-entering the tab.
    if (lastContainer) populateRemoteTab(lastContainer);
    notifyChange();
  } catch (e) {
    appendLog(`Connection failed: ${e.message}`);
    setStatus(`Connection failed: ${e.message}`);
  }
}

async function disconnect() {
  try {
    await apiPost('/api/remote/disconnect', {});
  } catch (e) { /* ignore */ }
  state.remoteConnected = false;
  state.remoteInfo = null;
  appendLog('Disconnected.');
  setStatus('Disconnected from remote host');
  if (lastContainer) populateRemoteTab(lastContainer);
  notifyChange();
}

// Builds a [Password] row + "Use key file" checkbox, with the Key file input
// only shown once that checkbox is ticked -- for both Jump and Target host,
// password comes first since it's the more common case (key file is opt-in).
function buildAuthFields(passwordKey, useKeyKey, keyPathKey) {
  const keyBox = el('div', { class: 'dynamic-group' });
  function renderKeyField() {
    clear(keyBox);
    if (!state[useKeyKey]) return;
    keyBox.appendChild(row([field('Key file:', textInput(state, keyPathKey, { size: 30 }), 'e.g. ~/.ssh/id_ed25519')]));
  }
  const passwordInput = textInput(state, passwordKey, { size: 20 });
  passwordInput.type = 'password';
  const topRow = row([
    field('Password (optional):', passwordInput),
    field('Use key file instead:', checkbox(state, useKeyKey, { onChange: renderKeyField })),
  ]);
  renderKeyField();
  return [topRow, keyBox];
}

export function populateRemoteTab(container) {
  lastContainer = container;
  clear(container);

  container.appendChild(el('h2', { text: 'Remote Connection' }));
  container.appendChild(el('div', { class: 'hint', text: 'Connect directly to an HPC host, or through a jump host (bastion) if the target is firewalled. Leave key file / password blank to use your default SSH agent / keys, same as a bare "ssh" command.' }));

  const jumpFieldsBox = el('div', { class: 'dynamic-group' });
  function renderJumpFields() {
    clear(jumpFieldsBox);
    if (!state.remoteUseJumpHost) return;
    jumpFieldsBox.appendChild(row([
      field('Host:', textInput(state, 'remoteJumpHost', { size: 24 })),
      field('Port:', textInput(state, 'remoteJumpPort', { size: 6 })),
      field('User:', textInput(state, 'remoteJumpUser', { size: 14 })),
    ]));
    buildAuthFields('remoteJumpPassword', 'remoteJumpUseKey', 'remoteJumpKeyPath').forEach(node => jumpFieldsBox.appendChild(node));
  }
  container.appendChild(section('Jump Host (gateway) -- optional', [
    row([field('Use a jump host:', checkbox(state, 'remoteUseJumpHost', { onChange: renderJumpFields }))]),
    jumpFieldsBox,
  ]));
  renderJumpFields();

  container.appendChild(section('Target Host (HPC, behind the gateway)', [
    row([
      field('Host:', textInput(state, 'remoteTargetHost', { size: 24 })),
      field('Port:', textInput(state, 'remoteTargetPort', { size: 6 })),
      field('User:', textInput(state, 'remoteTargetUser', { size: 14 })),
    ]),
    ...buildAuthFields('remoteTargetPassword', 'remoteTargetUseKey', 'remoteTargetKeyPath'),
  ]));

  const projectRootInput = textInput(state, 'remoteProjectRoot', { size: 30 });
  const validationBox = el('div', { class: 'dynamic-group' });
  const favoritesBox = el('div', { class: 'dynamic-group' });

  async function validateCurrentPath(path) {
    clear(validationBox);
    if (!path) return;
    validationBox.appendChild(el('div', { class: 'hint', text: 'Validating...' }));
    try {
      const data = await apiPost('/api/remote/set_project_root', { path });
      renderValidation(data.validation, path);
    } catch (e) {
      clear(validationBox);
      validationBox.appendChild(el('div', { class: 'hint accent-red', text: `Validation failed: ${e.message}` }));
    }
  }

  function renderValidation(validation, path) {
    clear(validationBox);
    if (!validation) return;
    if (!validation.exists) {
      validationBox.appendChild(el('div', { class: 'hint accent-red', text: '✗ Path does not exist on the remote host' }));
      return;
    }
    if (!validation.is_dir) {
      validationBox.appendChild(el('div', { class: 'hint accent-red', text: '✗ Path exists but is not a directory' }));
      return;
    }
    validationBox.appendChild(el('div', { class: 'hint accent-blue', text: '✓ Valid directory' }));
    validationBox.appendChild(el('div', {
      class: 'hint',
      text: 'scripts/setup_fabric.sh: ' + (validation.has_setup_fabric ? 'found (will be copied into batch cases)' : 'not found (optional -- copy step is just skipped)'),
    }));
    const already = isFavorite(state.remoteTargetHost, path);
    const favBtn = button(already ? '★ In Favorites' : '☆ Add to Favorites', () => {
      addFavorite(state.remoteTargetHost, path);
      renderFavorites();
      renderValidation(validation, path);
    }, { class: already ? '' : 'accent' });
    favBtn.disabled = already;
    validationBox.appendChild(row([favBtn]));
  }

  function renderFavorites() {
    clear(favoritesBox);
    const favs = listFavorites(state.remoteTargetHost);
    favoritesBox.appendChild(el('div', { class: 'hint', text: favs.length ? `Favorites for ${state.remoteTargetHost}:` : `No favorites saved for ${state.remoteTargetHost || 'this host'} yet.` }));
    favs.forEach(f => {
      const applyBtn = button(f.path, () => {
        state.remoteProjectRoot = f.path;
        setInputValue(projectRootInput, f.path);
        validateCurrentPath(f.path);
      });
      const removeBtn = button('Remove', () => { removeFavorite(state.remoteTargetHost, f.path); renderFavorites(); });
      favoritesBox.appendChild(row([applyBtn, removeBtn]));
    });
  }

  projectRootInput.addEventListener('change', () => validateCurrentPath(state.remoteProjectRoot));

  const projectRootRow = [field('Project root (optional):', projectRootInput)];
  if (state.remoteConnected) {
    projectRootRow.push(button('Browse Remote...', async () => {
      const path = await browseRemotePath(state.remoteProjectRoot || state.remoteWorkDir, { mode: 'dir', title: 'Select remote project root' });
      if (!path) return;
      state.remoteProjectRoot = path;
      setInputValue(projectRootInput, path);
      appendLog(`Project root set to: ${path}`);
      await validateCurrentPath(path);
    }));
  }

  const pythonInput = textInput(state, 'remotePython', { size: 30 });
  const pythonRow = [field('Python interpreter:', pythonInput)];
  const pythonDetectBox = el('div', { class: 'dynamic-group' });
  if (state.remoteConnected) {
    pythonRow.push(button('Auto-detect', async () => {
      clear(pythonDetectBox);
      pythonDetectBox.appendChild(el('div', { class: 'hint', text: 'Detecting (simulates an interactive login shell, so conda activate / module load in ~/.bashrc take effect)...' }));
      try {
        const data = await apiPost('/api/remote/detect_python', {});
        clear(pythonDetectBox);
        if (!data.python_path) {
          pythonDetectBox.appendChild(el('div', { class: 'hint accent-red', text: '✗ Could not find python3 on the remote PATH' }));
          return;
        }
        setInputValue(pythonInput, data.python_path);
        state.remotePython = data.python_path;
        pythonDetectBox.appendChild(el('div', { class: 'hint accent-blue', text: `✓ Found: ${data.python_path}` }));
        pythonDetectBox.appendChild(el('div', {
          class: data.pycalphad_ok ? 'hint accent-blue' : 'hint accent-red',
          text: data.pycalphad_ok ? '✓ pycalphad importable there' : '✗ pycalphad is NOT importable in that interpreter',
        }));
      } catch (e) {
        clear(pythonDetectBox);
        pythonDetectBox.appendChild(el('div', { class: 'hint accent-red', text: `Detection failed: ${e.message}` }));
      }
    }));
  }

  // Hints used to live inside field()'s third argument, alongside a bare
  // button() (Auto-detect / Browse Remote...) in the same row. Since that
  // makes the field 3 lines tall (label+input+hint) instead of 2, and
  // .field-row bottom-aligns its children, the button got pushed down to the
  // bottom of that taller field -- crowding into/overlapping the gray hint
  // text instead of sitting level with the input. Moved below each row instead.
  container.appendChild(collapsibleSection('Remote Environment', [
    row(pythonRow),
    el('div', { class: 'hint', text: 'Must already have pycalphad installed, e.g. /home/user/miniconda3/envs/icapepfm/bin/python3' }),
    pythonDetectBox,
    row(projectRootRow),
    el('div', { class: 'hint', text: 'Enables copying scripts/setup_fabric.sh and git commit info into batch cases' }),
    validationBox,
    favoritesBox,
    row([field('Working directory:', textInput(state, 'remoteWorkDir', { size: 24 }))]),
    el('div', { class: 'hint', text: 'pfm_core.py / remote_worker.py are deployed here' }),
  ], state.remoteEnvExpanded, () => {
    state.remoteEnvExpanded = !state.remoteEnvExpanded;
    populateRemoteTab(lastContainer);
  }));
  if (state.remoteConnected) {
    renderFavorites();
    if (state.remoteProjectRoot) validateCurrentPath(state.remoteProjectRoot);
  }

  statusBox = el('div', { class: 'dynamic-group' });
  connectBtn = button('Connect', connect, { class: 'accent' });
  disconnectBtn = button('Disconnect', disconnect, { class: 'cancel-btn' });
  container.appendChild(section('Status', [
    statusBox,
    row([connectBtn, disconnectBtn]),
  ]));
  renderStatus();

  logEl = el('textarea', { class: 'results-text', readonly: true, rows: 8, text: state.remoteLog });
  container.appendChild(section('Connection Log', [logEl]));
}

// ---------------------------------------------------------------------------
// Remote file browser -- used by Thermo Data (TDB path) and Batch (base dir,
// exe folder) tabs to pick an existing path on the remote host instead of
// uploading a local file. Returns a Promise<string|null>.
// ---------------------------------------------------------------------------
function joinRemotePath(base, name) {
  if (!base || base === '/') return `/${name}`;
  return `${base.replace(/\/$/, '')}/${name}`;
}

function parentRemotePath(path) {
  const trimmed = path.replace(/\/$/, '');
  const idx = trimmed.lastIndexOf('/');
  if (idx <= 0) return '/';
  return trimmed.slice(0, idx);
}

// `opts.multiple: true` switches from single-click-to-select-and-close to a
// checkbox-style picker: clicking a file toggles it (re-rendering from a
// locally-cached entry list, no extra server round-trip per click), folders
// still navigate on click, and an "Add Selected" button resolves the full
// array of chosen paths. Selections persist across navigating between
// folders. Resolves `[]` on cancel (instead of `null`, as in single-select
// mode) so callers can treat the result uniformly as an array.
export function browseRemotePath(startPath, opts = {}) {
  return new Promise((resolve) => {
    let currentPath = startPath || state.remoteWorkDir || '~';
    const multiple = !!opts.multiple;
    const selectedPaths = new Set();
    let currentEntries = [];
    const pathLabel = el('div', { class: 'hint' });
    const selectionLabel = el('div', { class: 'hint accent-blue' });
    const listEl = el('div', { class: 'case-preview-list' });
    let confirmBtn = null;

    function updateSelectionUI() {
      if (!multiple) return;
      selectionLabel.textContent = selectedPaths.size
        ? `${selectedPaths.size} file(s) selected`
        : 'Click files to select (multiple allowed); click again to deselect.';
      if (confirmBtn) confirmBtn.disabled = selectedPaths.size === 0;
    }

    function renderEntries() {
      clear(listEl);
      currentEntries.forEach(entry => {
        const fullPath = joinRemotePath(currentPath, entry.name);
        const isSelected = multiple && !entry.is_dir && selectedPaths.has(fullPath);
        const label = (entry.is_dir ? '📁 ' : (isSelected ? '☑ ' : '📄 ')) + entry.name;
        const item = el('div', { class: 'listbox-item' + (isSelected ? ' selected' : ''), text: label });
        item.addEventListener('click', async () => {
          if (entry.is_dir) {
            currentPath = fullPath;
            await load();
          } else if (multiple) {
            if (selectedPaths.has(fullPath)) selectedPaths.delete(fullPath); else selectedPaths.add(fullPath);
            renderEntries();
            updateSelectionUI();
          } else if (opts.mode !== 'dir') {
            closeModal();
            resolve(fullPath);
          }
        });
        listEl.appendChild(item);
      });
    }

    async function load() {
      pathLabel.textContent = currentPath;
      clear(listEl);
      try {
        const data = await apiPost('/api/remote/browse', { path: currentPath });
        currentPath = data.path;
        pathLabel.textContent = currentPath;
        currentEntries = data.entries;
        renderEntries();
      } catch (e) {
        pathLabel.textContent = `Error: ${e.message}`;
      }
    }

    const upBtn = button('.. (up)', async () => { currentPath = parentRemotePath(currentPath); await load(); });
    const buttons = [upBtn];
    if (state.remoteProjectRoot) {
      buttons.push(button('Project Root', async () => { currentPath = state.remoteProjectRoot; await load(); }));
    }
    if (opts.mode === 'dir') {
      buttons.push(button('Select this folder', () => { closeModal(); resolve(currentPath); }, { class: 'accent' }));
    } else if (multiple) {
      confirmBtn = button('Add Selected', () => { closeModal(); resolve(Array.from(selectedPaths)); }, { class: 'accent' });
      confirmBtn.disabled = true;
      buttons.push(confirmBtn);
    }
    buttons.push(button('Cancel', () => { closeModal(); resolve(multiple ? [] : null); }));

    const children = [pathLabel];
    if (multiple) children.push(selectionLabel);
    children.push(row(buttons), listEl);

    openModal(opts.title || 'Browse Remote Filesystem', children, { wide: true });
    updateSelectionUI();
    load();
  });
}

export function isRemoteConnected() {
  return !!state.remoteConnected;
}
