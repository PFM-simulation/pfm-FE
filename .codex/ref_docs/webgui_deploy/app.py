#!/usr/bin/env python3
"""Flask backend for the Phase-Field Input File Generator (web-deployed,
multi-user version).

This is a copy of ../webgui/app.py adapted for public deployment behind a
login: every user gets their own server-side session (TDB load, remote SSH
connection, upload dir) instead of one process-global STATE, and every route
requires an authenticated, whitelisted account (see auth.py / manage_users.py).
See webgui_deploy/README.md for how to provision users and run this in
production (gunicorn + nginx). The original ../webgui/ is untouched and keeps
working exactly as before as a local single-user tool.

Owns everything that cannot run in a browser:
  - PyCalphad thermodynamic calculations (TDB load/clean, equilibrium, phase
    fraction curves) -- ported line-for-line from scripts/input_file_gui.py.
  - Batch case generation on disk (input files, run scripts, machine files) --
    also ported from input_file_gui.py. This process NEVER executes mpirun /
    mpiexec itself; it only writes scripts that a human runs later.

The parameter-editing GUI itself (tabs, input-file generate/parse) lives
entirely in the browser (static/js) since it needs no server state.
"""
import base64
import json
import os
import shlex
import time
import traceback
from functools import wraps
from io import BytesIO
from pathlib import Path
from threading import Lock

import pyotp
import qrcode
from flask import (
    Flask, jsonify, redirect, render_template, request, send_from_directory,
    session, url_for,
)
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_login import current_user, login_required, login_user, logout_user

import users_store
from auth import User, get_user_record, is_admin, login_manager, verify_password, verify_totp
from pfm_core import (
    PYCALPHAD_AVAILABLE, clean_tdb_file, load_database,
    calc_point_equilibrium, calc_stable_phases, calc_plot_phase_fractions,
    compute_batch_combinations, find_default_exe_folder, generate_batch_cases,
    find_mpi_executable, start_case_run, case_run_status, case_run_log_tail, case_run_cancel,
    case_run_cleanup, parse_psh_uptime,
)
from remote_session import RemoteSession, RemoteSessionError

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
UPLOAD_DIR = BASE_DIR / "_uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

app = Flask(__name__, static_folder="static", template_folder="templates")

_secret_key = os.environ.get("PFM_WEBGUI_SECRET_KEY")
if not _secret_key:
    raise RuntimeError(
        "PFM_WEBGUI_SECRET_KEY must be set (used to sign session cookies) -- "
        "e.g. export PFM_WEBGUI_SECRET_KEY=$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
    )
app.config["SECRET_KEY"] = _secret_key
# Set PFM_WEBGUI_INSECURE_COOKIES=1 only for local http:// testing -- real
# deployments must sit behind TLS (see deploy/nginx.conf.example) so the
# session cookie can stay Secure.
app.config["SESSION_COOKIE_SECURE"] = os.environ.get("PFM_WEBGUI_INSECURE_COOKIES") != "1"
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
# Deliberately never session.permanent = True (see login()/_enforce_idle_timeout
# below): that would make Flask stamp the cookie with an explicit Max-Age/
# Expires, so the browser persists it to disk and restores it across a full
# quit-and-reopen. Leaving it non-permanent makes this a true browser-session
# cookie -- most browsers drop it as soon as the browser itself (not just a
# tab) closes, rather than staying logged in for up to PERMANENT_SESSION_LIFETIME
# regardless of whether anyone's still using the machine.

login_manager.init_app(app)
limiter = Limiter(get_remote_address, app=app, default_limits=[])

# Idle-timeout: the "log me out if I walk away from an unlocked machine
# without closing the browser" control -- enforced server-side below rather
# than left to the cookie's own expiry, and configurable per user (admins set
# it from /admin) so a shared/public workstation account can get a much
# shorter leash than someone's personal laptop.
DEFAULT_SESSION_TIMEOUT_MINUTES = 30


def user_timeout_minutes(username):
    record = get_user_record(username)
    return (record or {}).get("session_timeout_minutes") or DEFAULT_SESSION_TIMEOUT_MINUTES


@app.before_request
def _enforce_idle_timeout():
    if not current_user.is_authenticated:
        return
    now = time.time()
    last_activity = session.get("_last_activity")
    if last_activity is not None and (now - last_activity) > user_timeout_minutes(current_user.get_id()) * 60:
        logout_user()
        session.clear()
        return  # login_required on the actual view (or login_manager's unauthorized handler) takes it from here
    session["_last_activity"] = now


# Per-user server-side state, keyed by the logged-in username. Unlike
# ../webgui/app.py (a deliberately single-user local tool with one
# module-level STATE dict), this deployment serves a whitelist of
# concurrently-logged-in people, so every mutable piece of state -- the
# loaded TDB, the remote SSH session, the cancel flag -- has to live per user.
SESSIONS = {}
SESSIONS_LOCK = Lock()  # guards SESSIONS dict membership, not the per-user state itself


def _default_state():
    return {
        "tdb_path": None,       # path to the currently loaded TDB file (local or remote)
        "database": None,       # pycalphad.Database instance (local mode only)
        "cancel_requested": False,  # cooperative-cancellation flag for long-running loops
        "remote_active": False,
    }


def get_session():
    """This request's per-user session dict, created on first use. Keyed by
    username (not a separate opaque token) so all of one person's browser
    tabs share the same backend session -- mirrors the single-process
    self.* state the desktop app has per person, just one per whitelisted
    user instead of one for the whole machine."""
    uid = current_user.get_id()
    with SESSIONS_LOCK:
        sess = SESSIONS.get(uid)
        if sess is None:
            sess = {
                "state": _default_state(),
                "remote": RemoteSession(),
                "remote_cancel_flag": None,
                "lock": Lock(),  # serializes this user's SSH-touching calls (paramiko SSHClient isn't thread-safe)
            }
            SESSIONS[uid] = sess
    return sess


def user_upload_dir(uid):
    """Per-user upload directory so two people uploading same-named TDB/data
    files can't collide or see each other's files."""
    safe = "".join(c for c in uid if c.isalnum() or c in "-_.") or "user"
    d = UPLOAD_DIR / safe
    d.mkdir(parents=True, exist_ok=True)
    return d


def _get_db(sess):
    db = sess["state"].get("database")
    if db is None:
        raise RuntimeError("No TDB database loaded")
    return db


def _local_path_allowed(path):
    """Restricts *local* (non-remote) filesystem access to the built-in
    read-only template TDBs or this user's own upload directory. Unlike
    ../webgui/ (one trusted local user, any path is fine), this deployment
    shares one server filesystem across a whitelist of people -- without this,
    any authenticated user could pass an arbitrary path and read another
    user's uploaded TDB or any file the server process can see. Remote mode
    doesn't need this: each user's remote session runs under their own SSH
    login on the remote host, already isolated by that host's permissions."""
    try:
        resolved = Path(path).resolve()
    except OSError:
        return False
    allowed_roots = (INPUTS_DIR.resolve(), user_upload_dir(current_user.get_id()).resolve())
    return any(resolved == root or root in resolved.parents for root in allowed_roots)


def _path_exists(sess, path):
    if sess["state"]["remote_active"]:
        return sess["remote"].exists(path)
    return _local_path_allowed(path) and os.path.exists(path)


def require_pycalphad_or_remote(sess):
    if sess["state"]["remote_active"]:
        return  # already verified pycalphad is importable on the remote at connect time
    if not PYCALPHAD_AVAILABLE:
        raise RuntimeError("pycalphad is not installed in the backend's Python environment")


def _reset_remote_cancel_flag(sess):
    """Clear any stale cancel flag from a previous run before starting a new
    iterative remote calculation (mirrors state['cancel_requested'] = False
    for the local path)."""
    sess["state"]["cancel_requested"] = False
    flag = sess["remote_cancel_flag"]
    if flag:
        try:
            sess["remote"].clear_cancel_flag(flag)
        except RemoteSessionError:
            pass


@app.route('/api/thermo/cancel', methods=['POST'])
@login_required
def api_thermo_cancel():
    """Ask any in-progress iterative calculation (stable-phase sweep, phase
    fraction plot) to stop at its next loop check. The frontend also aborts
    its own fetch() immediately via AbortController -- this endpoint only
    stops the server (local or remote) from continuing to burn CPU on a
    calculation the client has already given up on."""
    sess = get_session()
    sess["state"]["cancel_requested"] = True
    if sess["state"]["remote_active"] and sess["remote_cancel_flag"]:
        try:
            sess["remote"].write_cancel_flag(sess["remote_cancel_flag"])
        except RemoteSessionError:
            pass
    return jsonify(ok=True)


# ---------------------------------------------------------------------------
# Routes: authentication
# ---------------------------------------------------------------------------
@app.route('/login', methods=['GET', 'POST'])
@limiter.limit("5 per minute")
def login():
    if current_user.is_authenticated:
        return redirect(url_for('index'))
    error = None
    if request.method == 'POST':
        username = (request.form.get('username') or '').strip()
        password = request.form.get('password') or ''
        code = (request.form.get('totp_code') or '').strip()
        if verify_password(username, password) and verify_totp(username, code):
            session["_last_activity"] = time.time()
            login_user(User(username))
            return redirect(url_for('index'))
        error = "Invalid username, password, or authentication code."
    return render_template('login.html', error=error)


@app.route('/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    session.clear()
    return redirect(url_for('login'))


# ---------------------------------------------------------------------------
# Routes: static frontend
# ---------------------------------------------------------------------------
@app.route('/')
@login_required
def index():
    return send_from_directory(app.template_folder, 'index.html')


@app.route('/favicon.ico')
def favicon():
    # Silences the browser's automatic favicon request (harmless 404 noise
    # in the console otherwise, unrelated to any real app functionality).
    return '', 204


@app.route('/api/whoami', methods=['GET'])
@login_required
def api_whoami():
    uid = current_user.get_id()
    return jsonify(username=uid, is_admin=is_admin(uid), session_timeout_minutes=user_timeout_minutes(uid))


# ---------------------------------------------------------------------------
# Routes: admin (whitelist management, browser equivalent of manage_users.py)
# ---------------------------------------------------------------------------
def admin_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not current_user.is_authenticated:
            return login_manager.unauthorized()
        if not is_admin(current_user.get_id()):
            if request.path.startswith('/api/'):
                return jsonify(error="Admin privileges required"), 403
            return "Forbidden: admin access required", 403
        return view(*args, **kwargs)
    return wrapped


def _qr_data_uri(uri):
    img = qrcode.make(uri)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def _totp_payload(username, secret):
    uri = pyotp.TOTP(secret).provisioning_uri(name=username, issuer_name="PFM Web GUI")
    return dict(totp_secret=secret, provisioning_uri=uri, qr_data_uri=_qr_data_uri(uri))


@app.route('/admin')
@admin_required
def admin_page():
    return render_template('admin.html')


@app.route('/api/admin/users', methods=['GET'])
@admin_required
def api_admin_users_list():
    users = users_store.load_users()
    return jsonify(users=[
        {
            "username": name,
            "is_admin": bool(rec.get("is_admin")),
            "session_timeout_minutes": rec.get("session_timeout_minutes"),
            "default_session_timeout_minutes": DEFAULT_SESSION_TIMEOUT_MINUTES,
        }
        for name, rec in sorted(users.items())
    ], you=current_user.get_id())


@app.route('/api/admin/users', methods=['POST'])
@admin_required
def api_admin_users_add():
    data = request.get_json(force=True) or {}
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''
    try:
        secret = users_store.add_user(username, password, is_admin=bool(data.get('is_admin')))
    except ValueError as e:
        return jsonify(error=str(e)), 400
    return jsonify(ok=True, username=username, **_totp_payload(username, secret))


@app.route('/api/admin/users/<username>/remove', methods=['POST'])
@admin_required
def api_admin_users_remove(username):
    try:
        users_store.remove_user(username)
    except KeyError:
        return jsonify(error=f"No such user: {username}"), 404
    except ValueError as e:
        return jsonify(error=str(e)), 400
    return jsonify(ok=True)


@app.route('/api/admin/users/<username>/set_admin', methods=['POST'])
@admin_required
def api_admin_users_set_admin(username):
    data = request.get_json(force=True) or {}
    try:
        users_store.set_admin(username, bool(data.get('is_admin')))
    except KeyError:
        return jsonify(error=f"No such user: {username}"), 404
    except ValueError as e:
        return jsonify(error=str(e)), 400
    return jsonify(ok=True)


@app.route('/api/admin/users/<username>/reset_totp', methods=['POST'])
@admin_required
def api_admin_users_reset_totp(username):
    try:
        secret = users_store.reset_totp(username)
    except KeyError:
        return jsonify(error=f"No such user: {username}"), 404
    return jsonify(ok=True, **_totp_payload(username, secret))


@app.route('/api/admin/users/<username>/reset_password', methods=['POST'])
@admin_required
def api_admin_users_reset_password(username):
    data = request.get_json(force=True) or {}
    password = data.get('password') or ''
    try:
        users_store.reset_password(username, password)
    except KeyError:
        return jsonify(error=f"No such user: {username}"), 404
    except ValueError as e:
        return jsonify(error=str(e)), 400
    return jsonify(ok=True)


@app.route('/api/admin/users/<username>/set_timeout', methods=['POST'])
@admin_required
def api_admin_users_set_timeout(username):
    data = request.get_json(force=True) or {}
    minutes = data.get('minutes')  # null/None -> revert to server default
    try:
        users_store.set_session_timeout(username, minutes)
    except KeyError:
        return jsonify(error=f"No such user: {username}"), 404
    except (ValueError, TypeError) as e:
        return jsonify(error=str(e)), 400
    return jsonify(ok=True)


# ---------------------------------------------------------------------------
# Built-in templates: discovered live from inputs/template*/<case>/ folders
# (each a real, previously-run simulation setup) rather than hand-maintained
# synthetic parameter sets, so they never drift out of sync with what the
# solver actually accepts.
# ---------------------------------------------------------------------------
INPUTS_DIR = PROJECT_ROOT / "inputs"
TEMPLATE_GROUP_PREFIXES = ("template",)
TEMPLATE_SKIP_FILENAMES = {
    "AA_PFM_input.TXT", "tdb_runscript.sh", "runscript.sh", "killapp.sh",
}
TDB_SUFFIXES = {".TDB", ".TXT"}


def _find_case_tdb(case_dir: Path, group_db_dir: Path):
    """A case's own db/ folder wins; falls back to the group-level shared
    db/ folder for cases (e.g. spot_nucleation) that don't ship their own."""
    for candidate_dir in (case_dir / "db", group_db_dir):
        if not candidate_dir.is_dir():
            continue
        candidates = sorted(
            p for p in candidate_dir.iterdir()
            if p.is_file() and p.suffix.upper() in TDB_SUFFIXES
        )
        if not candidates:
            continue
        cleaned = [p for p in candidates if "pycalphad" in p.stem.lower()]
        return str((cleaned or candidates)[0])
    return None


def discover_builtin_templates():
    templates = {}
    if not INPUTS_DIR.is_dir():
        return templates
    for group_dir in sorted(INPUTS_DIR.iterdir()):
        if not group_dir.is_dir() or not group_dir.name.startswith(TEMPLATE_GROUP_PREFIXES):
            continue
        group_db_dir = group_dir / "db"
        for case_dir in sorted(group_dir.iterdir()):
            if not case_dir.is_dir() or case_dir.name == "db":
                continue
            input_path = case_dir / "AA_PFM_input.TXT"
            if not input_path.is_file():
                continue
            try:
                content = input_path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue

            external_files = [
                {"filename": f.name, "path": str(f)}
                for f in sorted(case_dir.iterdir())
                if f.is_file() and f.name not in TEMPLATE_SKIP_FILENAMES
            ]

            key = f"{group_dir.name}/{case_dir.name}"
            group_label = group_dir.name.replace("_", " ")
            case_label = case_dir.name.replace("_", " ")
            templates[key] = {
                "description": f"{case_label} ({group_label})",
                "content": content,
                "tdb_path": _find_case_tdb(case_dir, group_db_dir),
                "external_files": external_files,
            }
    return templates


@app.route('/api/templates', methods=['GET'])
@login_required
def api_templates():
    return jsonify(templates=discover_builtin_templates())


# ---------------------------------------------------------------------------
# Routes: TDB management
# ---------------------------------------------------------------------------
@app.route('/api/tdb/upload', methods=['POST'])
@login_required
def api_tdb_upload():
    sess = get_session()
    if 'file' not in request.files:
        return jsonify(error="No file uploaded"), 400
    f = request.files['file']
    if sess["state"]["remote_active"]:
        try:
            remote = sess["remote"]
            remote_uploads = str(Path(remote.remote_dir) / 'uploads')
            remote.run_command(f"mkdir -p '{remote_uploads}'")
            local_tmp = user_upload_dir(current_user.get_id()) / f.filename
            f.save(local_tmp)
            remote_path = f"{remote_uploads}/{f.filename}"
            remote.upload_file(str(local_tmp), remote_path)
            local_tmp.unlink(missing_ok=True)
            sess["state"]["tdb_path"] = remote_path
            sess["state"]["database"] = None
            return jsonify(ok=True, filename=f.filename, path=remote_path)
        except RemoteSessionError as e:
            return jsonify(error=str(e)), 500
    dest = user_upload_dir(current_user.get_id()) / f.filename
    f.save(dest)
    sess["state"]["tdb_path"] = str(dest)
    sess["state"]["database"] = None
    return jsonify(ok=True, filename=f.filename, path=str(dest))


@app.route('/api/tdb/clean', methods=['POST'])
@login_required
def api_tdb_clean():
    sess = get_session()
    data = request.get_json(force=True) or {}
    tdb_path = data.get('path') or sess["state"].get('tdb_path')
    if not tdb_path or not _path_exists(sess, tdb_path):
        return jsonify(error="No TDB file selected"), 400
    try:
        if sess["state"]["remote_active"]:
            result = sess["remote"].run_worker('clean_tdb', {'tdb_path': tdb_path})
            if result.get('error'):
                return jsonify(error=result['error']), 500
            sess["state"]["tdb_path"] = result['cleaned_path']
            sess["state"]["database"] = None
            return jsonify(ok=True, cleaned_path=result['cleaned_path'], filename=result['filename'])
        cleaned = clean_tdb_file(tdb_path)
        sess["state"]["tdb_path"] = cleaned
        sess["state"]["database"] = None
        return jsonify(ok=True, cleaned_path=cleaned, filename=os.path.basename(cleaned))
    except Exception as e:
        return jsonify(error=str(e)), 500


@app.route('/api/tdb/load', methods=['POST'])
@login_required
def api_tdb_load():
    sess = get_session()
    data = request.get_json(force=True) or {}
    tdb_path = data.get('path') or sess["state"].get('tdb_path')
    if not tdb_path or not _path_exists(sess, tdb_path):
        return jsonify(error="No TDB file selected"), 400
    try:
        if sess["state"]["remote_active"]:
            result = sess["remote"].run_worker('load_tdb', {'tdb_path': tdb_path})
            if result.get('error'):
                return jsonify(error=result['error']), 500
            sess["state"]["tdb_path"] = tdb_path
            sess["state"]["database"] = None  # remote_worker reloads from disk each call, stateless
            return jsonify(ok=True, filename=result['filename'],
                           elements=result['elements'], phases=result['phases'])
        db = load_database(tdb_path)
        sess["state"]["tdb_path"] = tdb_path
        sess["state"]["database"] = db
        phases = sorted(db.phases.keys())
        elements = sorted(db.elements)
        return jsonify(ok=True, filename=os.path.basename(tdb_path),
                        elements=elements, phases=phases)
    except Exception as e:
        traceback.print_exc()
        return jsonify(error=str(e)), 500


@app.route('/api/tdb/load_template', methods=['POST'])
@login_required
def api_tdb_load_template():
    """Loads a built-in template's TDB (and attaches its external data files)
    for the active session. Built-in templates only exist inside this
    container's read-only ../inputs/ (see discover_builtin_templates) -- a
    connected remote host never has them, so when remote_active this uploads
    them there first (same upload_file() path api_tdb_upload uses for a
    manually-picked file) before loading, instead of just failing/skipping."""
    sess = get_session()
    data = request.get_json(force=True) or {}
    key = data.get('key') or ''
    tmpl = discover_builtin_templates().get(key)
    if not tmpl:
        return jsonify(error=f"Unknown template: {key}"), 400

    tdb_path = tmpl.get('tdb_path')
    external_files = tmpl.get('external_files') or []

    if not sess["state"]["remote_active"]:
        # Local mode: these paths are already directly loadable/attachable,
        # same as api_tdb_load / the frontend's local external_files handling.
        result = {"ok": True, "tdb_path": tdb_path, "external_files": external_files}
        if tdb_path and _local_path_allowed(tdb_path):
            try:
                db = load_database(tdb_path)
                sess["state"]["tdb_path"] = tdb_path
                sess["state"]["database"] = db
                result["filename"] = os.path.basename(tdb_path)
                result["elements"] = sorted(db.elements)
                result["phases"] = sorted(db.phases.keys())
            except Exception as e:
                traceback.print_exc()
                return jsonify(error=str(e)), 500
        return jsonify(result)

    try:
        remote = sess["remote"]
        remote_uploads = str(Path(remote.remote_dir) / 'uploads')
        remote.run_command(f"mkdir -p '{remote_uploads}'")

        result = {"ok": True, "external_files": []}

        if tdb_path:
            if not _local_path_allowed(tdb_path):
                return jsonify(error="Invalid template TDB path"), 400
            remote_tdb_path = f"{remote_uploads}/{os.path.basename(tdb_path)}"
            remote.upload_file(tdb_path, remote_tdb_path)
            load_result = remote.run_worker('load_tdb', {'tdb_path': remote_tdb_path})
            if load_result.get('error'):
                return jsonify(error=load_result['error']), 500
            sess["state"]["tdb_path"] = remote_tdb_path
            sess["state"]["database"] = None  # remote_worker reloads from disk each call, stateless
            result.update(tdb_path=remote_tdb_path, filename=load_result['filename'],
                          elements=load_result['elements'], phases=load_result['phases'])

        for f in external_files:
            local_path = f.get('path')
            if not local_path or not _local_path_allowed(local_path):
                continue  # never upload a path outside the read-only template tree
            remote_path = f"{remote_uploads}/{f['filename']}"
            remote.upload_file(local_path, remote_path)
            result["external_files"].append({"filename": f['filename'], "path": remote_path})

        return jsonify(result)
    except RemoteSessionError as e:
        return jsonify(error=str(e)), 500


@app.route('/api/tdb/clear', methods=['POST'])
@login_required
def api_tdb_clear():
    sess = get_session()
    sess["state"]["tdb_path"] = None
    sess["state"]["database"] = None
    return jsonify(ok=True)


@app.route('/api/thermo/point', methods=['POST'])
@login_required
def api_thermo_point():
    """Ported from _calculate_point_equilibrium (VA is NOT special-cased here,
    matching the desktop app's exact -- if inconsistent -- behavior)."""
    sess = get_session()
    try:
        require_pycalphad_or_remote(sess)
        data = request.get_json(force=True)
        tdb_path = sess["state"].get('tdb_path')
        if not tdb_path:
            return jsonify(error="No TDB database loaded"), 400
        if sess["state"]["remote_active"]:
            result = sess["remote"].run_worker('point_equilibrium', {
                'tdb_path': tdb_path, 'temperature': data['temperature'], 'pressure': data['pressure'],
                'elements': data['elements'], 'composition': data.get('composition', {}),
            })
            if result.get('error'):
                return jsonify(error=result['error']), 500
            return jsonify(result)
        result = calc_point_equilibrium(_get_db(sess), tdb_path, data['temperature'], data['pressure'],
                                         data['elements'], data.get('composition', {}))
        result['ok'] = True
        return jsonify(result)
    except Exception as e:
        traceback.print_exc()
        return jsonify(error=str(e)), 500


@app.route('/api/thermo/stable_phases', methods=['POST'])
@login_required
def api_thermo_stable_phases():
    """Ported from _list_stable_phases."""
    sess = get_session()
    try:
        require_pycalphad_or_remote(sess)
        data = request.get_json(force=True)
        tdb_path = sess["state"].get('tdb_path')
        if not tdb_path:
            return jsonify(error="No TDB database loaded"), 400
        if sess["state"]["remote_active"]:
            _reset_remote_cancel_flag(sess)
            result = sess["remote"].run_worker('stable_phases', {
                'tdb_path': tdb_path, 'temp_min': data['temp_min'], 'temp_max': data['temp_max'],
                'pressure': data['pressure'], 'elements': data['elements'],
                'composition': data.get('composition', {}), 'cancel_flag_path': sess["remote_cancel_flag"],
            }, timeout=None)
            if result.get('error'):
                return jsonify(error=result['error']), 500
            return jsonify(result)
        sess["state"]["cancel_requested"] = False
        result = calc_stable_phases(_get_db(sess), tdb_path, data['temp_min'], data['temp_max'], data['pressure'],
                                     data['elements'], data.get('composition', {}),
                                     cancel_check=lambda: sess["state"].get('cancel_requested'))
        result['ok'] = True
        return jsonify(result)
    except Exception as e:
        traceback.print_exc()
        return jsonify(error=str(e)), 500


@app.route('/api/thermo/plot', methods=['POST'])
@login_required
def api_thermo_plot():
    """Ported from _plot_phase_fractions. Returns raw (T, fraction) series per
    phase; the frontend renders the chart (per dataviz guidance) instead of a
    server-rendered matplotlib image."""
    sess = get_session()
    try:
        require_pycalphad_or_remote(sess)
        data = request.get_json(force=True)
        tdb_path = sess["state"].get('tdb_path')
        if not tdb_path:
            return jsonify(error="No TDB database loaded"), 400
        if sess["state"]["remote_active"]:
            _reset_remote_cancel_flag(sess)
            result = sess["remote"].run_worker('plot_phase_fractions', {
                'tdb_path': tdb_path, 'temp_min': data['temp_min'], 'temp_max': data['temp_max'],
                'pressure': data['pressure'], 'elements': data['elements'],
                'composition': data.get('composition', {}),
                'selected_phases': data.get('selected_phases'), 'stable_phases': data.get('stable_phases'),
                'cancel_flag_path': sess["remote_cancel_flag"],
            }, timeout=None)
            if result.get('error'):
                return jsonify(error=result['error']), 500
            return jsonify(result)
        sess["state"]["cancel_requested"] = False
        result = calc_plot_phase_fractions(_get_db(sess), tdb_path, data['temp_min'], data['temp_max'], data['pressure'],
                                            data['elements'], data.get('composition', {}),
                                            selected_phases=data.get('selected_phases'),
                                            stable_phases=data.get('stable_phases'),
                                            cancel_check=lambda: sess["state"].get('cancel_requested'))
        result['ok'] = True
        return jsonify(result)
    except Exception as e:
        traceback.print_exc()
        return jsonify(error=str(e)), 500


@app.route('/api/batch/default_exe_folder', methods=['GET'])
@login_required
def api_batch_default_exe_folder():
    sess = get_session()
    if sess["state"]["remote_active"]:
        # Search from the project root (where `make` actually builds
        # main.exe/tdb-reader.exe), not the small ~/.pfm_webgui deployment
        # scratch dir -- the latter has no relation to the real project tree,
        # so searching its parents would essentially never find anything.
        remote = sess["remote"]
        start_dir = remote.project_root or remote.remote_dir
        result = remote.run_worker('default_exe_folder', {'start_dir': start_dir})
        if result.get('error'):
            return jsonify(error=result['error']), 500
        return jsonify(folder=result['folder'], found=result['found'])
    folder, found = find_default_exe_folder()
    return jsonify(folder=folder, found=found)


@app.route('/api/upload/data_file', methods=['POST'])
@login_required
def api_upload_data_file():
    """Saves an arbitrary external data file (diffusivity CSV, anisotropy
    CSV, temperature profile, etc.) server-side so batch generation can copy
    it into every case dir, mirroring the desktop app's 'Add Files...'."""
    sess = get_session()
    if 'file' not in request.files:
        return jsonify(error="No file uploaded"), 400
    f = request.files['file']
    data_dir = user_upload_dir(current_user.get_id()) / "data"
    data_dir.mkdir(exist_ok=True)
    if sess["state"]["remote_active"]:
        try:
            remote = sess["remote"]
            remote_data_dir = str(Path(remote.remote_dir) / 'data')
            remote.run_command(f"mkdir -p '{remote_data_dir}'")
            local_tmp = data_dir / f.filename
            f.save(local_tmp)
            remote_path = f"{remote_data_dir}/{f.filename}"
            remote.upload_file(str(local_tmp), remote_path)
            local_tmp.unlink(missing_ok=True)
            return jsonify(ok=True, filename=f.filename, path=remote_path)
        except RemoteSessionError as e:
            return jsonify(error=str(e)), 500
    dest = data_dir / f.filename
    f.save(dest)
    return jsonify(ok=True, filename=f.filename, path=str(dest))


@app.route('/api/tdb/status', methods=['GET'])
@login_required
def api_tdb_status():
    sess = get_session()
    if sess["state"]["remote_active"]:
        tdb_path = sess["state"].get('tdb_path')
        if not tdb_path:
            return jsonify(loaded=False, tdb_path=None, remote=True)
        result = sess["remote"].run_worker('load_tdb', {'tdb_path': tdb_path})
        if result.get('error'):
            return jsonify(loaded=False, tdb_path=tdb_path, remote=True, error=result['error'])
        return jsonify(loaded=True, tdb_path=tdb_path, remote=True,
                       elements=result['elements'], phases=result['phases'])
    db = sess["state"].get('database')
    if db is None:
        return jsonify(loaded=False, tdb_path=sess["state"].get('tdb_path'))
    return jsonify(loaded=True, tdb_path=sess["state"].get('tdb_path'),
                   elements=sorted(db.elements), phases=sorted(db.phases.keys()))


# ---------------------------------------------------------------------------
# Remote session management (SSH via jump host, see remote_session.py)
# ---------------------------------------------------------------------------
@app.route('/api/remote/connect', methods=['POST'])
@login_required
def api_remote_connect():
    sess = get_session()
    data = request.get_json(force=True) or {}
    try:
        jump_auth = data.get('jump_auth', {}) or {}
        target_auth = data.get('target_auth', {}) or {}
        use_jump = bool(data.get('use_jump_host') and data.get('jump_host'))
        with sess["lock"]:
            info = sess["remote"].connect(
                target_host=data['target_host'], target_port=int(data.get('target_port') or 22),
                target_user=data['target_user'],
                jump_host=data.get('jump_host') if use_jump else None,
                jump_port=int(data.get('jump_port') or 22) if use_jump else None,
                jump_user=data.get('jump_user') if use_jump else None,
                jump_password=jump_auth.get('password'), jump_key_path=jump_auth.get('key_path'),
                target_password=target_auth.get('password'), target_key_path=target_auth.get('key_path'),
                remote_dir=data.get('remote_dir') or '~/.pfm_webgui',
                remote_python=data.get('remote_python') or 'python3',
                project_root=data.get('project_root'),
            )
            sess["remote_cancel_flag"] = str(Path(info['remote_dir']) / 'cancel.flag')
        sess["state"]["remote_active"] = True
        sess["state"]["tdb_path"] = None
        sess["state"]["database"] = None
        return jsonify(ok=True, **info)
    except RemoteSessionError as e:
        sess["remote"].disconnect()
        return jsonify(error=str(e)), 500
    except Exception as e:
        traceback.print_exc()
        sess["remote"].disconnect()
        return jsonify(error=str(e)), 500


@app.route('/api/remote/disconnect', methods=['POST'])
@login_required
def api_remote_disconnect():
    sess = get_session()
    sess["remote"].disconnect()
    sess["state"]["remote_active"] = False
    sess["state"]["tdb_path"] = None
    sess["state"]["database"] = None
    return jsonify(ok=True)


@app.route('/api/remote/status', methods=['GET'])
@login_required
def api_remote_status():
    sess = get_session()
    connected = sess["state"]["remote_active"] and sess["remote"].is_connected()
    if not connected:
        return jsonify(connected=False)
    return jsonify(connected=True, **sess["remote"].info)


@app.route('/api/remote/browse', methods=['POST'])
@login_required
def api_remote_browse():
    sess = get_session()
    data = request.get_json(force=True) or {}
    path = data.get('path') or '.'
    if not sess["state"]["remote_active"]:
        return jsonify(error="Not connected to a remote host"), 400
    try:
        entries, resolved_path = sess["remote"].listdir(path)
        # Return the fully-resolved (no leading '~') path, not the raw request
        # path -- the frontend's file browser uses this as the basis for
        # subsequent navigation/selection, and downstream exists()/stat() calls
        # need an absolute path to work reliably.
        return jsonify(ok=True, path=resolved_path, entries=entries)
    except RemoteSessionError as e:
        return jsonify(error=str(e)), 500
    except Exception as e:
        return jsonify(error=str(e)), 500


@app.route('/api/remote/read_file', methods=['POST'])
@login_required
def api_remote_read_file():
    sess = get_session()
    data = request.get_json(force=True) or {}
    if not sess["state"]["remote_active"]:
        return jsonify(error="Not connected to a remote host"), 400
    try:
        content = sess["remote"].read_file(data['path'])
        return jsonify(ok=True, content=content)
    except Exception as e:
        return jsonify(error=str(e)), 500


@app.route('/api/remote/write_file', methods=['POST'])
@login_required
def api_remote_write_file():
    sess = get_session()
    data = request.get_json(force=True) or {}
    if not sess["state"]["remote_active"]:
        return jsonify(error="Not connected to a remote host"), 400
    try:
        sess["remote"].write_file(data['path'], data.get('content', ''))
        return jsonify(ok=True)
    except Exception as e:
        return jsonify(error=str(e)), 500


@app.route('/api/remote/detect_python', methods=['POST'])
@login_required
def api_remote_detect_python():
    """Finds the python3 that the account's normal interactive login session
    would use (after conda activate / module load / etc in ~/.bashrc), so the
    user doesn't have to SSH in by hand and copy-paste `which python3`."""
    sess = get_session()
    if not sess["state"]["remote_active"]:
        return jsonify(error="Not connected to a remote host"), 400
    try:
        result = sess["remote"].detect_python()
        return jsonify(ok=True, **result)
    except RemoteSessionError as e:
        return jsonify(error=str(e)), 500


@app.route('/api/remote/set_project_root', methods=['POST'])
@login_required
def api_remote_set_project_root():
    """Updates the active session's project root in place -- lets the user
    browse to it after connecting instead of having to reconnect just to
    pick up a changed path. Also validates the path (exists, has
    scripts/setup_fabric.sh, is a git checkout) so the frontend can tell the
    user whether the two project-root-dependent features will actually work."""
    sess = get_session()
    data = request.get_json(force=True) or {}
    if not sess["state"]["remote_active"]:
        return jsonify(error="Not connected to a remote host"), 400
    path = data.get('path') or None
    sess["remote"].project_root = path
    if not path:
        return jsonify(ok=True, project_root=None, validation=None)
    try:
        validation = sess["remote"].validate_project_root(path)
        return jsonify(ok=True, project_root=path, validation=validation)
    except RemoteSessionError as e:
        return jsonify(error=str(e)), 500


@app.route('/api/remote/validate_project_root', methods=['POST'])
@login_required
def api_remote_validate_project_root():
    """Validation-only (does not change the active session's project root) --
    used to check a favorite before applying it."""
    sess = get_session()
    data = request.get_json(force=True) or {}
    if not sess["state"]["remote_active"]:
        return jsonify(error="Not connected to a remote host"), 400
    try:
        validation = sess["remote"].validate_project_root(data.get('path') or '')
        return jsonify(ok=True, validation=validation)
    except RemoteSessionError as e:
        return jsonify(error=str(e)), 500


@app.route('/api/check_files', methods=['POST'])
@login_required
def api_check_files():
    """Checks whether each of `filenames` exists directly inside `path` --
    works against whichever filesystem is currently active (local or, if a
    remote session is connected, the remote host). Used by the Batch tab to
    validate the Executable Folder up front (main.exe / tdb-reader.exe),
    since that's what actually determines whether a generated case can run,
    rather than silently discovering it's missing only when the case is
    already on disk."""
    sess = get_session()
    data = request.get_json(force=True) or {}
    path = data.get('path') or ''
    filenames = data.get('filenames') or []
    try:
        if sess["state"]["remote_active"]:
            exists = sess["remote"].check_files(path, filenames)
        else:
            base = Path(path)
            exists = {name: (base / name).exists() for name in filenames}
        return jsonify(ok=True, path=path, exists=exists)
    except Exception as e:
        return jsonify(error=str(e)), 500


# ---------------------------------------------------------------------------
# Batch generation (ported from _generate_batch_cases and friends).
# Only writes input files / run scripts / machine files -- never executes them.
# ---------------------------------------------------------------------------
@app.route('/api/batch/preview', methods=['POST'])
@login_required
def api_batch_preview():
    data = request.get_json(force=True)
    try:
        cases = compute_batch_combinations(
            data.get('variations', []),
            data.get('combination_mode', 'full'),
            data.get('reference_values', {}),
        )
        return jsonify(ok=True, count=len(cases), cases=cases)
    except Exception as e:
        return jsonify(error=str(e)), 400


@app.route('/api/batch/resource_allocation', methods=['POST'])
@login_required
def api_batch_resource_allocation():
    """Preview-only simulation (mirrors _view_resource_allocation): runs the
    same greedy allocator against a throwaway copy of the pool."""
    data = request.get_json(force=True)
    try:
        machines_text = data.get('machines_text', '')
        np_per_case = int(data.get('np_per_case', 1))
        pool = []
        for line in machines_text.splitlines():
            line = line.strip()
            if not line:
                continue
            if ':' in line:
                name, cores = line.split(':', 1)
                try:
                    max_cores = int(cores)
                except ValueError:
                    max_cores = 1
            else:
                name, max_cores = line, 1
            pool.append({'name': name, 'max_cores': max_cores, 'used_cores': 0})

        cases = compute_batch_combinations(
            data.get('variations', []), data.get('combination_mode', 'full'),
            data.get('reference_values', {}),
        )
        results = []
        for i in range(1, len(cases) + 1):
            ok, err = generate_machine_file_with_pool_dryrun(pool, np_per_case)
            results.append({"case": i, "allocation": ok if ok else "INSUFFICIENT RESOURCES"})
        total_cores = sum(m['max_cores'] for m in pool)
        used_cores = sum(m['used_cores'] for m in pool)
        return jsonify(ok=True, results=results, total_machines=len(pool),
                        total_cores=total_cores, used_cores=used_cores,
                        num_cases=len(cases), np_per_case=np_per_case)
    except Exception as e:
        return jsonify(error=str(e)), 400


def generate_machine_file_with_pool_dryrun(resource_pool, np_required):
    total_available = sum(m['max_cores'] - m['used_cores'] for m in resource_pool)
    if total_available < np_required:
        return None, "insufficient"
    allocated = []
    cores_needed = np_required
    for machine in resource_pool:
        if cores_needed <= 0:
            break
        available = machine['max_cores'] - machine['used_cores']
        if available > 0:
            take = min(available, cores_needed)
            allocated.append(f"{machine['name']}:{take}")
            machine['used_cores'] += take
            cores_needed -= take
    if cores_needed > 0:
        return None, "insufficient"
    return ', '.join(allocated), None


@app.route('/api/batch/cluster_load', methods=['POST'])
@login_required
def api_batch_cluster_load():
    """Live CPU load average per configured HPC machine, via `psh <nodes>
    uptime` run on the connected remote login node -- unlike
    /api/batch/resource_allocation (a purely hypothetical dry-run over the
    typed machine list, assuming it's all free), this actually asks the
    cluster. Remote/HPC-only: `psh` is an external tool this app doesn't
    install or wrap beyond this one call, assumed already set up wherever
    the user's Remote session is connected (same assumption this app's
    generated killapp.sh already makes for `psh <nodes> "killall ..."`)."""
    sess = get_session()
    if not sess["state"]["remote_active"]:
        return jsonify(error="Connect to a remote host first (Remote tab)"), 400
    data = request.get_json(force=True) or {}
    node_names = []
    for line in (data.get('machines_text') or '').splitlines():
        line = line.strip()
        if not line:
            continue
        name = line.split(':', 1)[0].strip()
        if name:
            node_names.append(name)
    if not node_names:
        return jsonify(error="No machines configured"), 400
    try:
        out, err, code = sess["remote"].run_command(
            f'psh {shlex.quote(",".join(node_names))} uptime', timeout=30)
    except RemoteSessionError as e:
        return jsonify(error=str(e)), 500
    if not out.strip():
        return jsonify(error=err.strip() or f"psh produced no output (exit {code})"), 500
    return jsonify(ok=True, nodes=parse_psh_uptime(out), raw_output=out, raw_error=err)


@app.route('/api/batch/generate', methods=['POST'])
@login_required
def api_batch_generate():
    """Ported from _generate_batch_cases. Writes files to disk only -- never
    executes mpirun/mpiexec. When a remote session is active, the entire
    generation loop runs on the remote host via remote_worker.py so case
    files never round-trip through the local machine."""
    sess = get_session()
    data = request.get_json(force=True)
    tdb_file = data.get('tdb_file')
    if not tdb_file or not _path_exists(sess, tdb_file):
        return jsonify(error="TDB file not set or not found"), 400

    worker_args = dict(
        base_dir=data['base_dir'], batch_name=data['batch_name'],
        base_content=data['base_content'], elements=data['elements'],
        phases=data.get('phases', ''), tdb_file=tdb_file,
        exec_mode=data.get('exec_mode', 'Local'), np_value=int(data.get('np_value', 1)),
        machines_text=data.get('machines_text', ''),
        exe_folder=data.get('exe_folder', str(PROJECT_ROOT)),
        anisotropy_fname=data.get('anisotropy_fname'), mob_aniso_fname=data.get('mob_aniso_fname'),
        nucl_steps_fnames=data.get('nucl_steps_fnames', []), diffusivity_fname=data.get('diffusivity_fname'),
        batch_data_files=data.get('batch_data_files', []), variations=data.get('variations', []),
        combination_mode=data.get('combination_mode', 'full'), reference_values=data.get('reference_values', {}),
        composition_vars=data.get('composition_vars', {}),
    )
    try:
        if sess["state"]["remote_active"]:
            remote = sess["remote"]
            result = remote.run_worker('batch_generate',
                                        {**worker_args, 'project_root': remote.project_root},
                                        timeout=None)
        else:
            result = generate_batch_cases(project_root=str(PROJECT_ROOT), **worker_args)
        if result.get('error'):
            return jsonify(result), 500
        return jsonify(result)
    except Exception as e:
        traceback.print_exc()
        return jsonify(error=str(e)), 500


@app.route('/api/batch/load', methods=['POST'])
@login_required
def api_batch_load():
    """Reads back a previously generated batch's batch_config.json --
    generate_batch_cases() writes everything needed here (see its own
    docstring/comment) specifically so a batch can be reloaded later: the
    Batch tab's own settings (variations, exec mode, exe folder, ...) and the
    full original input-file template (base_content), plus the list of case
    dirs so Run/Cleanup can manage cases generated in an earlier session."""
    sess = get_session()
    data = request.get_json(force=True) or {}
    batch_dir = (data.get('batch_dir') or '').rstrip('/')
    if not batch_dir:
        return jsonify(error="batch_dir is required"), 400
    config_path = f"{batch_dir}/batch_config.json"
    try:
        if sess["state"]["remote_active"]:
            content = sess["remote"].read_file(config_path)
        else:
            if not os.path.exists(config_path):
                return jsonify(error=f"batch_config.json not found in {batch_dir}"), 404
            with open(config_path, 'r', encoding='utf-8') as f:
                content = f.read()
        config = json.loads(content)
    except RemoteSessionError as e:
        return jsonify(error=str(e)), 500
    except (OSError, json.JSONDecodeError) as e:
        return jsonify(error=f"Could not read/parse batch_config.json: {e}"), 400
    return jsonify(ok=True, batch_dir=batch_dir, config=config)


# ---------------------------------------------------------------------------
# Batch execution: this app never bundles/installs MPI itself (see
# find_mpi_executable's docstring) -- Run is only ever offered once a check
# confirms mpiexec/mpirun is already on PATH for whichever host will actually
# launch the job (this process for Local, the connected remote host for HPC).
# Once launched, each case's runscript.sh backgrounds the real mpiexec call
# on its own (nohup + &, writing nohup.out/run.pid), so status/log/cancel
# below are just file/process checks against that case directory, not a
# server-side job registry -- deliberately stateless like everything else
# batch-related, and works the same after a container restart.
# ---------------------------------------------------------------------------
@app.route('/api/batch/mpi_status', methods=['GET'])
@login_required
def api_batch_mpi_status():
    sess = get_session()
    mode = request.args.get('mode', 'Local')
    if mode == 'HPC':
        if not sess["state"]["remote_active"]:
            return jsonify(ok=True, available=False, path=None, version=None,
                            detail="Not connected to a remote host")
        try:
            result = sess["remote"].run_worker('check_mpi', {}, timeout=30)
        except RemoteSessionError as e:
            return jsonify(error=str(e)), 500
        if result.get('error'):
            return jsonify(error=result['error']), 500
        return jsonify(result)
    return jsonify(find_mpi_executable())


def _run_dispatch(sess, op, case_dir, timeout, **extra_args):
    args = {"case_dir": case_dir, **extra_args}
    if sess["state"]["remote_active"]:
        try:
            return sess["remote"].run_worker(op, args, timeout=timeout)
        except RemoteSessionError as e:
            return {"error": str(e)}
    fn = {"start_run": start_case_run, "run_status": case_run_status,
          "run_log": case_run_log_tail, "run_cancel": case_run_cancel,
          "run_cleanup": case_run_cleanup}[op]
    try:
        if op == "run_log":
            return fn(case_dir, max_bytes=extra_args.get("max_bytes", 8000))
        return fn(case_dir)
    except Exception as e:
        return {"error": str(e)}


@app.route('/api/batch/run', methods=['POST'])
@login_required
def api_batch_run():
    sess = get_session()
    data = request.get_json(force=True) or {}
    case_dir = data.get('case_dir')
    if not case_dir:
        return jsonify(error="case_dir is required"), 400
    result = _run_dispatch(sess, "start_run", case_dir, timeout=None)
    if result.get('error'):
        return jsonify(result), 500
    return jsonify(result)


@app.route('/api/batch/run_status', methods=['GET'])
@login_required
def api_batch_run_status():
    sess = get_session()
    case_dir = request.args.get('case_dir')
    if not case_dir:
        return jsonify(error="case_dir is required"), 400
    result = _run_dispatch(sess, "run_status", case_dir, timeout=30)
    if result.get('error'):
        return jsonify(result), 500
    return jsonify(result)


@app.route('/api/batch/run_log', methods=['GET'])
@login_required
def api_batch_run_log():
    sess = get_session()
    case_dir = request.args.get('case_dir')
    if not case_dir:
        return jsonify(error="case_dir is required"), 400
    result = _run_dispatch(sess, "run_log", case_dir, timeout=30, max_bytes=8000)
    if result.get('error'):
        return jsonify(result), 500
    return jsonify(result)


@app.route('/api/batch/run_cancel', methods=['POST'])
@login_required
def api_batch_run_cancel():
    sess = get_session()
    data = request.get_json(force=True) or {}
    case_dir = data.get('case_dir')
    if not case_dir:
        return jsonify(error="case_dir is required"), 400
    result = _run_dispatch(sess, "run_cancel", case_dir, timeout=60)
    if result.get('error'):
        return jsonify(result), 500
    return jsonify(result)


@app.route('/api/batch/run_cleanup', methods=['POST'])
@login_required
def api_batch_run_cleanup():
    """Clears a case's outputs/* (plus this app's run.pid/nohup.out) so a
    stalled/incomplete case can be Run again from scratch. Refuses while the
    case looks like it's still running -- Cancel first."""
    sess = get_session()
    data = request.get_json(force=True) or {}
    case_dir = data.get('case_dir')
    if not case_dir:
        return jsonify(error="case_dir is required"), 400
    result = _run_dispatch(sess, "run_cleanup", case_dir, timeout=60)
    if result.get('error'):
        return jsonify(result), 400
    return jsonify(result)


if __name__ == '__main__':
    # Local smoke-testing only -- debug=False always (this is the
    # multi-user deployment variant; a public/shared server must never run
    # with the Werkzeug debugger reachable). Production runs through
    # wsgi.py + gunicorn instead of this block; see README.md.
    app.run(host='127.0.0.1', port=5056, debug=False, threaded=True)
