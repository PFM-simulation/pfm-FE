// Shared fetch helper used by every tab module that talks to the Flask
// backend. Centralized so the "non-JSON response" hardening (dev-server
// auto-reload mid-request, a proxy in between, etc.) only needs to live in
// one place instead of four near-identical copies.
export async function apiPost(path, body, signal) {
  const resp = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
    signal,
  });
  const text = await resp.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`Server returned an unexpected (non-JSON) response, HTTP ${resp.status}. `
      + `This can happen if the backend restarted mid-request -- try again. `
      + `Response started with: ${text.slice(0, 120)}`);
  }
  if (!resp.ok || data.error) throw new Error(data.error || `Request failed: ${path}`);
  return data;
}

export async function apiGet(path) {
  const resp = await fetch(path);
  const text = await resp.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`Server returned an unexpected (non-JSON) response, HTTP ${resp.status}. `
      + `Response started with: ${text.slice(0, 120)}`);
  }
  if (!resp.ok || data.error) throw new Error(data.error || `Request failed: ${path}`);
  return data;
}
