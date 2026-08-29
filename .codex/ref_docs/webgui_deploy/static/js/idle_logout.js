// Client-side companion to the server's idle-timeout enforcement in
// app.py's before_request hook. The server already refuses any request from
// an expired session; this just makes that visible immediately (redirect to
// /login) instead of leaving a stale, seemingly-logged-in tab open on an
// unattended screen until someone happens to click something.
(function () {
  const CHECK_INTERVAL_MS = 15000;
  let timeoutMinutes = null;
  let lastActivity = Date.now();
  let loggingOut = false;

  function markActivity() {
    lastActivity = Date.now();
  }
  ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'].forEach((evt) =>
    document.addEventListener(evt, markActivity, { passive: true }));

  async function idleLogout() {
    if (loggingOut) return;
    loggingOut = true;
    try {
      await fetch('/logout', { method: 'POST' });
    } catch (e) {
      // ignore -- redirecting to /login either way
    }
    window.location.href = '/login';
  }

  async function init() {
    let data;
    try {
      const resp = await fetch('/api/whoami');
      if (!resp.ok) return; // not logged in (or already expired) -- nothing to arm
      data = await resp.json();
    } catch (e) {
      return;
    }
    timeoutMinutes = data.session_timeout_minutes;
    if (!timeoutMinutes) return;
    setInterval(() => {
      if (Date.now() - lastActivity > timeoutMinutes * 60 * 1000) idleLogout();
    }, CHECK_INTERVAL_MS);
  }

  init();
})();
