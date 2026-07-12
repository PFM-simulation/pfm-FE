import paramiko, io, time, sys, re, os
TEST_PASSWORD = os.environ.get('PFM_TEST_PASSWORD')
if not TEST_PASSWORD:
    raise RuntimeError('PFM_TEST_PASSWORD must be set before running this script.')
spark = paramiko.SSHClient()
spark.set_missing_host_key_policy(paramiko.AutoAddPolicy())
spark.connect('210.121.155.249', username='intelligent04', password=TEST_PASSWORD, timeout=15, look_for_keys=False, allow_agent=False)
sftp_spark = spark.open_sftp()
with sftp_spark.open('/home/intelligent04/.ssh/id_ed25519','r') as fh: key_data=fh.read().decode()
sftp_spark.close()
key = paramiko.Ed25519Key.from_private_key(io.StringIO(key_data))
lab = paramiko.SSHClient()
lab.set_missing_host_key_policy(paramiko.AutoAddPolicy())
lab.connect('210.121.155.52', username='intelligent', pkey=key, timeout=15, look_for_keys=False, allow_agent=False)
sftp_lab = lab.open_sftp()
print('Connected')
def run_lab(cmd, timeout=60):
    _, stdout, stderr = lab.exec_command(cmd, timeout=timeout)
    o = stdout.read().decode().strip()
    e = stderr.read().decode().strip()
    return o + (chr(10)+'STDERR: '+e if e else '')
MP = '/home/intelligent/server/PFMSimulationLLMServer/src/trame_service/main.py'
# Read original (from backup if it exists, else from current file)
_bak = MP+'.bak_interactive'
try:
    with sftp_lab.open(_bak,'r') as fh: content=fh.read().decode('utf-8')
    print('Read from backup, len='+str(len(content)))
except:
    with sftp_lab.open(MP,'r') as fh: content=fh.read().decode('utf-8')
    print('Read from current, len='+str(len(content)))
# backup already handled above
# Change 1: add _cam_initialized
C1_OLD = '        self.view_angle = config.get("view_angle", "xy")'
C1_NEW = C1_OLD + chr(10) + '        self._cam_initialized = False'
assert C1_OLD in content, 'C1 not found'
content = content.replace(C1_OLD, C1_NEW, 1)
print('C1 OK')
# Change 2: replace _render + add update_camera
NL = chr(10)
old_parts = [
    '    def _render(self, field: str, timestep: int):',
    '        if not VTK_AVAILABLE or not self.reader:',
    '            return',
    '        files = self.field_files.get(field, [])',
    '        if not files:',
    '            return',
    '        idx = min(int(timestep), len(files) - 1)',
    '        self.reader.SetFileName(files[idx])',
    '        self.reader.Update()',
    '        data = self.reader.GetOutput()',
    '        if data is None or data.GetPointData().GetNumberOfArrays() == 0:',
    '            return',
    '        self._cache_scalar_range(field)',
    '        sr = self.scalar_ranges.get(field, (0, 1))',
    '        self.lut.SetTableRange(sr[0], sr[1])',
    '        self.mapper.SetScalarRange(sr[0], sr[1])',
    '        self.scalar_bar.SetTitle(field)',
    '        # Fix camera for 2D XZ plane (Y extent = 0)',
    '        # Use actual geometry bounds in coordinate space (NOT index-space _extent values)',
    '        # VTK ResetCamera for a flat Y=0 plane places camera along Z, causing the',
    '        # geometry to be clipped by the near plane. Instead, view from the Y axis.',
    '        bounds = self.actor.GetBounds()',
    '        xmin_b, xmax_b, ymin_b, ymax_b, zmin_b, zmax_b = bounds',
    '        if (ymax_b - ymin_b) < 1e-30:',
    '            # Flat XZ plane: position camera above in Y direction',
    '            xc = (xmin_b + xmax_b) / 2.0',
    '            zc = (zmin_b + zmax_b) / 2.0',
    '            xr = xmax_b - xmin_b',
    '            zr = zmax_b - zmin_b',
    '            extent = max(xr, zr)',
    '            dist = extent * 2.0',
    '            cam = self.renderer.GetActiveCamera()',
    '            cam.SetPosition(xc, dist, zc)',
    '            cam.SetFocalPoint(xc, 0.0, zc)',
    '            cam.SetViewUp(0.0, 0.0, 1.0)',
    '            cam.ParallelProjectionOn()',
    '            cam.SetParallelScale(extent / 2.0 * 1.1)',
    '            # Set explicit clipping range: geometry is at y=0, camera at y=+dist',
    '            cam.SetClippingRange(dist * 0.01, dist * 2.0)',
    '        else:',
    '            self.renderer.ResetCamera()',
    '        self.render_window.Render()',
]
OLD_RENDER = NL.join(old_parts)
new_parts = [
    '    def _render(self, field: str, timestep: int, reset_camera: bool = False):',
    '        if not VTK_AVAILABLE or not self.reader:',
    '            return',
    '        files = self.field_files.get(field, [])',
    '        if not files:',
    '            return',
    '        idx = min(int(timestep), len(files) - 1)',
    '        self.reader.SetFileName(files[idx])',
    '        self.reader.Update()',
    '        data = self.reader.GetOutput()',
    '        if data is None or data.GetPointData().GetNumberOfArrays() == 0:',
    '            return',
    '        self._cache_scalar_range(field)',
    '        sr = self.scalar_ranges.get(field, (0, 1))',
    '        self.lut.SetTableRange(sr[0], sr[1])',
    '        self.mapper.SetScalarRange(sr[0], sr[1])',
    '        self.scalar_bar.SetTitle(field)',
    '        # Only reset camera on first render or when explicitly requested',
    '        if not self._cam_initialized or reset_camera:',
    '            bounds = self.actor.GetBounds()',
    '            xmin_b, xmax_b, ymin_b, ymax_b, zmin_b, zmax_b = bounds',
    '            if (ymax_b - ymin_b) < 1e-30:',
    '                xc = (xmin_b + xmax_b) / 2.0',
    '                zc = (zmin_b + zmax_b) / 2.0',
    '                xr = xmax_b - xmin_b',
    '                zr = zmax_b - zmin_b',
    '                extent = max(xr, zr)',
    '                dist = extent * 2.0',
    '                cam = self.renderer.GetActiveCamera()',
    '                cam.SetPosition(xc, dist, zc)',
    '                cam.SetFocalPoint(xc, 0.0, zc)',
    '                cam.SetViewUp(0.0, 0.0, 1.0)',
    '                cam.ParallelProjectionOn()',
    '                cam.SetParallelScale(extent / 2.0 * 1.1)',
    '                cam.SetClippingRange(dist * 0.01, dist * 2.0)',
    '            else:',
    '                self.renderer.ResetCamera()',
    '            self._cam_initialized = True',
    '        self.render_window.Render()',
    '',
    '    def update_camera(self, delta_azimuth: float = 0.0, delta_elevation: float = 0.0,',
    '                      zoom: float = 1.0, pan_x: float = 0.0, pan_y: float = 0.0,',
    '                      reset: bool = False):',
]
new_parts += [
    '        ' + chr(34)*3 + 'Apply incremental camera transformation and re-render.' + chr(34)*3,
    '        if not VTK_AVAILABLE or not self.reader:',
    '            return',
    '        cam = self.renderer.GetActiveCamera()',
    '        if reset:',
    '            self._cam_initialized = False',
    '            self._render(self.field, self.timestep, reset_camera=True)',
    '            return',
    '        if delta_azimuth != 0 or delta_elevation != 0:',
    '            cam.Azimuth(delta_azimuth)',
    '            cam.Elevation(delta_elevation)',
    '            cam.OrthogonalizeViewUp()',
    '        if zoom != 1.0:',
    '            if cam.GetParallelProjection():',
    '                cam.SetParallelScale(cam.GetParallelScale() / zoom)',
    '            else:',
    '                cam.Dolly(zoom)',
    '        if pan_x != 0.0 or pan_y != 0.0:',
    '            import math',
    '            pos = list(cam.GetPosition())',
    '            foc = list(cam.GetFocalPoint())',
    '            vup = list(cam.GetViewUp())',
    '            fwd = [foc[i] - pos[i] for i in range(3)]',
    '            dist = math.sqrt(sum(d*d for d in fwd))',
    '            if dist < 1e-10:',
    '                return',
    '            right = [',
    '                fwd[1]*vup[2] - fwd[2]*vup[1],',
    '                fwd[2]*vup[0] - fwd[0]*vup[2],',
    '                fwd[0]*vup[1] - fwd[1]*vup[0],',
    '            ]',
    '            rlen = math.sqrt(sum(r*r for r in right))',
    '            if rlen < 1e-10:',
    '                return',
    '            right = [r/rlen for r in right]',
    '            true_up = [',
    '                right[1]*fwd[2] - right[2]*fwd[1],',
    '                right[2]*fwd[0] - right[0]*fwd[2],',
    '                right[0]*fwd[1] - right[1]*fwd[0],',
    '            ]',
    '            ulen = math.sqrt(sum(u*u for u in true_up))',
    '            if ulen > 1e-10:',
    '                true_up = [u/ulen for u in true_up]',
    '            scale = cam.GetParallelScale() * 2.0 if cam.GetParallelProjection() else dist',
    '            dx = pan_x * scale',
    '            dy = pan_y * scale',
    '            new_pos = [pos[i] + right[i]*dx + true_up[i]*dy for i in range(3)]',
    '            new_foc = [foc[i] + right[i]*dx + true_up[i]*dy for i in range(3)]',
    '            cam.SetPosition(*new_pos)',
    '            cam.SetFocalPoint(*new_foc)',
    '        self.renderer.ResetCameraClippingRange()',
    '        self.render_window.Render()',
]
NEW_RENDER = NL.join(new_parts)
assert OLD_RENDER in content, 'C2 OLD_RENDER not found'
content = content.replace(OLD_RENDER, NEW_RENDER, 1)
print('C2 OK')
# Change 3: add /camera endpoint after /view
c3_old_parts = [
    '@app.post("/api/v1/sessions/{session_id}/view")',
    'async def set_view(session_id: str, body: dict):',
    '    session = sessions.get(session_id)',
    '    if not session:',
    '        raise HTTPException(status_code=404, detail="Session not found")',
    '    session.view_angle = body.get("view", "xy")',
    '    return {"view": session.view_angle}',
]
C3_OLD = NL.join(c3_old_parts)
cam_ep_parts = [
    '@app.post("/api/v1/sessions/{session_id}/camera")',
    'async def update_camera_endpoint(session_id: str, body: dict):',
    '    ' + chr(34)*3 + 'Apply incremental camera: delta_azimuth, delta_elevation, zoom, pan_x, pan_y, reset.' + chr(34)*3,
    '    session = sessions.get(session_id)',
    '    if not session:',
    '        raise HTTPException(status_code=404, detail="Session not found")',
    '    session.update_camera(',
    '        delta_azimuth=float(body.get("delta_azimuth", 0)),',
    '        delta_elevation=float(body.get("delta_elevation", 0)),',
    '        zoom=float(body.get("zoom", 1.0)),',
    '        pan_x=float(body.get("pan_x", 0)),',
    '        pan_y=float(body.get("pan_y", 0)),',
    '        reset=bool(body.get("reset", False)),',
    '    )',
    '    return {"status": "ok"}',
]
CAM_EP = NL.join(cam_ep_parts)
assert C3_OLD in content, 'C3 /view endpoint not found'
content = content.replace(C3_OLD, C3_OLD + NL + NL + CAM_EP, 1)
print('C3 OK')
# Change 4: replace VIEWER_HTML (read from local file, then send to remote)
_html_local = os.path.join(os.environ['USERPROFILE'], 'Documents', 'GitHub', 'cmsl', 'patch_viewer.html')
with open(_html_local, 'r', encoding='utf-8') as _hf: NEW_VIEWER_HTML = _hf.read().rstrip(chr(10))
viewer_pat = re.compile(r'VIEWER_HTML\s*=\s*""".*?"""', re.DOTALL)
m = viewer_pat.search(content)
assert m, 'C4 VIEWER_HTML not found'
TQ = chr(34)*3
content = content[:m.start()] + 'VIEWER_HTML = ' + TQ + NEW_VIEWER_HTML + TQ + content[m.end():]
print('C4 OK')
# Write patched file to remote
with sftp_lab.open(MP, 'w') as fh: fh.write(content)
print('Written '+str(len(content))+' bytes')
# Syntax check via py_compile
syn = run_lab("python3 -m py_compile '/home/intelligent/server/PFMSimulationLLMServer/src/trame_service/main.py' && echo SYNTAX_OK")
print('Syntax:', syn)
assert 'SYNTAX_OK' in syn, 'SYNTAX CHECK FAILED: '+syn
# Kill old trame service
print('Killing old service:', run_lab('pkill -f "uvicorn.*trame_service" 2>/dev/null || echo none'))
import time as _time; _time.sleep(2)
# Start new service
start_cmd = ('cd /home/intelligent/server/PFMSimulationLLMServer && '
    'nohup /home/intelligent/miniforge3/envs/icapepfm/bin/python -m uvicorn '
    'src.trame_service.main:app --host 0.0.0.0 --port 8003 '
    '> /tmp/trame_service.log 2>&1 &')
_, _so, _se = lab.exec_command(start_cmd, timeout=5)
# nohup cmd: don't read stdout (would block) - just close channel
_so.channel.close()
_time.sleep(5)
# Health check
health = run_lab('curl -sf http://localhost:8003/health || echo HEALTH_FAIL')
print('Health:', health)
# Verify /camera in OpenAPI paths
paths_json = run_lab('curl -sf http://localhost:8003/openapi.json')
import json as _json
try:
    paths = sorted(_json.loads(paths_json)['paths'].keys())
    print('OpenAPI paths:')
    for p in paths: print(' ', p)
    assert '/api/v1/sessions/{session_id}/camera' in paths, '/camera missing from OpenAPI'
    print('ALL DONE - /camera endpoint confirmed')
except Exception as e:
    print('Paths parse error:', e)
    print('Raw:', paths_json[:500])
lab.close(); spark.close()
