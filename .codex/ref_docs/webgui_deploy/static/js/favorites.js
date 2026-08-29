// localStorage-backed "favorite project roots" list, keyed by target host
// (a project root path is only meaningful for the specific remote host it
// lives on, so favorites don't mix across hosts).
const STORAGE_KEY = 'pfm_gui_project_root_favorites';

function loadAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveAll(all) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

export function listFavorites(targetHost) {
  const all = loadAll();
  return all[targetHost] || [];
}

export function isFavorite(targetHost, path) {
  return listFavorites(targetHost).some(f => f.path === path);
}

export function addFavorite(targetHost, path) {
  const all = loadAll();
  if (!all[targetHost]) all[targetHost] = [];
  if (!all[targetHost].some(f => f.path === path)) {
    all[targetHost].push({ path, addedAt: new Date().toISOString() });
    saveAll(all);
  }
}

export function removeFavorite(targetHost, path) {
  const all = loadAll();
  if (!all[targetHost]) return;
  all[targetHost] = all[targetHost].filter(f => f.path !== path);
  saveAll(all);
}
