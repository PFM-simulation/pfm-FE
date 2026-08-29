// Built-in templates are discovered server-side from the real case folders
// under inputs/template*/<case>/ (see app.py: discover_builtin_templates) --
// each is a genuine previously-run simulation setup, complete with its own
// TDB file and any external data files it depends on, rather than a
// hand-maintained synthetic parameter set that can drift out of sync with
// what the solver actually accepts.

// Populated by loadBuiltinTemplates(); merged into TEMPLATES alongside any
// user-saved templates.
export let BUILTIN_TEMPLATES = {};

export const TEMPLATES = {};

const USER_TEMPLATE_KEY = 'pfm_gui_user_templates';

export function loadUserTemplates() {
  try {
    const raw = localStorage.getItem(USER_TEMPLATE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

export function saveUserTemplates(userTemplates) {
  localStorage.setItem(USER_TEMPLATE_KEY, JSON.stringify(userTemplates));
}

export let USER_TEMPLATES = loadUserTemplates();
Object.assign(TEMPLATES, USER_TEMPLATES);

export function isUserTemplate(name) {
  return Object.prototype.hasOwnProperty.call(USER_TEMPLATES, name);
}

export function addUserTemplate(name, entry) {
  USER_TEMPLATES[name] = entry;
  TEMPLATES[name] = entry;
  saveUserTemplates(USER_TEMPLATES);
}

export function deleteUserTemplate(name) {
  delete USER_TEMPLATES[name];
  delete TEMPLATES[name];
  saveUserTemplates(USER_TEMPLATES);
}

// Staging areas consumed by grains/cycles field builders, mirroring
// self._template_grains / self._template_cycles in the desktop app.
export const templateStaging = {
  grains: null,
  cycles: null,
};

// Fetches the server-discovered built-in templates (GET /api/templates) and
// merges them into TEMPLATES alongside any user-saved ones. Must resolve
// before the app picks/loads its initial template.
export async function loadBuiltinTemplates() {
  try {
    const resp = await fetch('/api/templates');
    const data = await resp.json();
    BUILTIN_TEMPLATES = data.templates || {};
  } catch (e) {
    BUILTIN_TEMPLATES = {};
  }
  Object.keys(TEMPLATES).forEach((k) => { if (!isUserTemplate(k)) delete TEMPLATES[k]; });
  Object.assign(TEMPLATES, BUILTIN_TEMPLATES, USER_TEMPLATES);
  return TEMPLATES;
}
