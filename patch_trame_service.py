"""
Patch trame_service/main.py on lab server to:
1. Query lab server API to resolve simulation_id -> app_directory
2. Add POST /api/v1/sessions/{session_id}/refresh endpoint
"""
import sys

FILEPATH = '/home/intelligent/server/PFMSimulationLLMServer/src/trame_service/main.py'

with open(FILEPATH, 'r') as f:
    content = f.read()

# Check if already patched
if 'localhost:8000/api/v1/simulations' in content:
    print("ALREADY PATCHED")
    sys.exit(0)

# Backup
import shutil
shutil.copy(FILEPATH, FILEPATH + '.bak')
print("Backup created:", FILEPATH + ".bak")

# =========================================================================
# PATCH 1: Modify _find_data to query lab server API for app_directory
# =========================================================================

OLD_CANDIDATES = """        candidates = [
            PFM_BASE_DIR / self.simulation_id / "outputs",
            PFM_BASE_DIR / self.simulation_id,
        ]

        for candidate in candidates:"""

NEW_CANDIDATES = """        candidates = [
            PFM_BASE_DIR / self.simulation_id / "outputs",
            PFM_BASE_DIR / self.simulation_id,
        ]

        # Query lab server API to resolve simulation_id -> app_directory
        # Handles cases where directory name differs from simulation_id
        try:
            import urllib.request as _ureq, json as _json
            _req = _ureq.Request(
                f"http://localhost:8000/api/v1/simulations/{self.simulation_id}",
                headers={"Accept": "application/json"},
            )
            with _ureq.urlopen(_req, timeout=3) as _resp:
                _sim = _json.loads(_resp.read().decode())
                _app_dir = _sim.get("app_directory")
                if _app_dir:
                    from pathlib import Path as _Path
                    _p = _Path(_app_dir)
                    candidates = [_p / "outputs", _p] + candidates
        except Exception:
            pass

        for candidate in candidates:"""

if OLD_CANDIDATES in content:
    content = content.replace(OLD_CANDIDATES, NEW_CANDIDATES)
    print("PATCH 1 APPLIED: _find_data now queries lab server API")
else:
    print("FATAL: Could not find candidates block in _find_data")
    sys.exit(1)

# =========================================================================
# PATCH 2: Add POST /refresh endpoint
# =========================================================================

REFRESH_ENDPOINT = '''
@app.post("/api/v1/sessions/{session_id}/refresh")
async def refresh_session(session_id: str):
    """Refresh session data (for live sessions waiting for simulation data)."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    session = sessions[session_id]
    result = session.refresh()
    return {
        "session_id": session_id,
        "status": session.status,
        "new_files": result.get("new_files", False),
        "total_timesteps": result.get("total_timesteps", 0),
        "fields": result.get("fields", []),
    }


'''

INSERT_BEFORE = '@app.delete("/api/v1/sessions/{session_id}")'
if INSERT_BEFORE in content and '/api/v1/sessions/{session_id}/refresh' not in content:
    content = content.replace(INSERT_BEFORE, REFRESH_ENDPOINT + INSERT_BEFORE)
    print("PATCH 2 APPLIED: Added POST /api/v1/sessions/{session_id}/refresh endpoint")
else:
    print("PATCH 2: Already applied or insert point not found")

with open(FILEPATH, 'w') as f:
    f.write(content)

print("\nDone! Verifying...")
with open(FILEPATH, 'r') as f:
    verify = f.read()

if 'localhost:8000/api/v1/simulations' in verify:
    print("VERIFIED: lab server API query found in _find_data")
if '/api/v1/sessions/{session_id}/refresh' in verify:
    print("VERIFIED: refresh endpoint found")

print("\nRestart trame service to apply changes.")
