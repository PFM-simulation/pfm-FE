import paramiko, io, time, sys, os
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
with sftp_lab.open(MP,'r') as fh: content=fh.read().decode('utf-8')
print('Read '+str(len(content)))
with sftp_lab.open(MP+'.bak_interactive','w') as fh: fh.write(content)
print('Backup OK')
# Change 1: add _cam_initialized
C1_OLD = '        self.view_angle = config.get("view_angle", "xy")'
C1_NEW = '        self.view_angle = config.get("view_angle", "xy")' + chr(10) + '        self._cam_initialized = False'
assert C1_OLD in content, 'C1 not found'
content = content.replace(C1_OLD, C1_NEW, 1)
print('C1 OK')

# Change 2: replace _render + add update_camera
NL = chr(10)
I4 = '    '
I8 = '        '
I12 = '            '
I16 = '                '

OLD_RENDER = (
    I4 + 'def _render(self, field: str, timestep: int):' + NL +
    I8 + 'if not VTK_AVAILABLE or not self.reader:' + NL +
    I12 + 'return' + NL +
    I8 + 'files = self.field_files.get(field, [])' + NL +
    I8 + 'if not files:' + NL +
    I12 + 'return' + NL +
    I8 + 'idx = min(int(timestep), len(files) - 1)' + NL +
    I8 + 'self.reader.SetFileName(files[idx])' + NL +
    I8 + 'self.reader.Update()' + NL +
    I8 + 'data = self.reader.GetOutput()' + NL +
    I8 + 'if data is None or data.GetPointData().GetNumberOfArrays() == 0:' + NL +
    I12 + 'return' + NL +
    I8 + 'self._cache_scalar_range(field)' + NL +
    I8 + 'sr = self.scalar_ranges.get(field, (0, 1))' + NL +
    I8 + 'self.lut.SetTableRange(sr[0], sr[1])' + NL +
    I8 + 'self.mapper.SetScalarRange(sr[0], sr[1])' + NL +
    I8 + 'self.scalar_bar.SetTitle(field)' + NL +
    I8 + '# Fix camera for 2D XZ plane (Y extent = 0)' + NL +
    I8 + '# Use actual geometry bounds in coordinate space (NOT index-space _extent values)' + NL +
    I8 + '# VTK ResetCamera for a flat Y=0 plane places camera along Z, causing the' + NL +
    I8 + '# geometry to be clipped by the near plane. Instead, view from the Y axis.' + NL +
    I8 + 'bounds = self.actor.GetBounds()' + NL +
    I8 + 'xmin_b, xmax_b, ymin_b, ymax_b, zmin_b, zmax_b = bounds' + NL +
    I8 + 'if (ymax_b - ymin_b) < 1e-30:' + NL +
    I12 + '# Flat XZ plane: position camera above in Y direction' + NL +
    I12 + 'xc = (xmin_b + xmax_b) / 2.0' + NL +
    I12 + 'zc = (zmin_b + zmax_b) / 2.0' + NL +
    I12 + 'xr = xmax_b - xmin_b' + NL +
    I12 + 'zr = zmax_b - zmin_b' + NL +
    I12 + 'extent = max(xr, zr)' + NL +
    I12 + 'dist = extent * 2.0' + NL +
    I12 + 'cam = self.renderer.GetActiveCamera()' + NL +
    I12 + 'cam.SetPosition(xc, dist, zc)' + NL +
    I12 + 'cam.SetFocalPoint(xc, 0.0, zc)' + NL +
    I12 + 'cam.SetViewUp(0.0, 0.0, 1.0)' + NL +
    I12 + 'cam.ParallelProjectionOn()' + NL +
    I12 + 'cam.SetParallelScale(extent / 2.0 * 1.1)' + NL +
    I12 + '# Set explicit clipping range: geometry is at y=0, camera at y=+dist' + NL +
    I12 + 'cam.SetClippingRange(dist * 0.01, dist * 2.0)' + NL +
    I8 + 'else:' + NL +
    I12 + 'self.renderer.ResetCamera()' + NL +
    I8 + 'self.render_window.Render()'
)

NEW_RENDER = (
    I4 + 'def _render(self, field: str, timestep: int, reset_camera: bool = False):' + NL +
    I8 + 'if not VTK_AVAILABLE or not self.reader:' + NL +
    I12 + 'return' + NL +
    I8 + 'files = self.field_files.get(field, [])' + NL +
    I8 + 'if not files:' + NL +
    I12 + 'return' + NL +
    I8 + 'idx = min(int(timestep), len(files) - 1)' + NL +
    I8 + 'self.reader.SetFileName(files[idx])' + NL +
    I8 + 'self.reader.Update()' + NL +
    I8 + 'data = self.reader.GetOutput()' + NL +
    I8 + 'if data is None or data.GetPointData().GetNumberOfArrays() == 0:' + NL +
    I12 + 'return' + NL +
    I8 + 'self._cache_scalar_range(field)' + NL +
    I8 + 'sr = self.scalar_ranges.get(field, (0, 1))' + NL +
    I8 + 'self.lut.SetTableRange(sr[0], sr[1])' + NL +
    I8 + 'self.mapper.SetScalarRange(sr[0], sr[1])' + NL +
    I8 + 'self.scalar_bar.SetTitle(field)' + NL +
    I8 + '# Only reset camera on first render or when explicitly requested' + NL +
    I8 + 'if not self._cam_initialized or reset_camera:' + NL +
    I12 + 'bounds = self.actor.GetBounds()' + NL +
    I12 + 'xmin_b, xmax_b, ymin_b, ymax_b, zmin_b, zmax_b = bounds' + NL +
    I12 + 'if (ymax_b - ymin_b) < 1e-30:' + NL +
    I16 + 'xc = (xmin_b + xmax_b) / 2.0' + NL +
    I16 + 'zc = (zmin_b + zmax_b) / 2.0' + NL +
    I16 + 'xr = xmax_b - xmin_b' + NL +
    I16 + 'zr = zmax_b - zmin_b' + NL +
    I16 + 'extent = max(xr, zr)' + NL +
    I16 + 'dist = extent * 2.0' + NL +
    I16 + 'cam = self.renderer.GetActiveCamera()' + NL +
    I16 + 'cam.SetPosition(xc, dist, zc)' + NL +
    I16 + 'cam.SetFocalPoint(xc, 0.0, zc)' + NL +
    I16 + 'cam.SetViewUp(0.0, 0.0, 1.0)' + NL +
    I16 + 'cam.ParallelProjectionOn()' + NL +
    I16 + 'cam.SetParallelScale(extent / 2.0 * 1.1)' + NL +
    I16 + 'cam.SetClippingRange(dist * 0.01, dist * 2.0)' + NL +
    I12 + 'else:' + NL +
    I16 + 'self.renderer.ResetCamera()' + NL +
    I12 + 'self._cam_initialized = True' + NL +
    I8 + 'self.render_window.Render()' + NL +
    NL +
    I4 + 'def update_camera(self, delta_azimuth: float = 0.0, delta_elevation: float = 0.0,' + NL +
    I4 + '                  zoom: float = 1.0, pan_x: float = 0.0, pan_y: float = 0.0,' + NL +
    I4 + '                  reset: bool = False):' + NL +
    I8 + chr(34)*3 + 'Apply incremental camera transformation and re-render.' + chr(34)*3 + NL +
    I8 + 'if not VTK_AVAILABLE or not self.reader:' + NL +
    I12 + 'return' + NL +
    I8 + 'cam = self.renderer.GetActiveCamera()' + NL +
    I8 + 'if reset:' + NL +
    I12 + 'self._cam_initialized = False' + NL +
    I12 + 'self._render(self.field, self.timestep, reset_camera=True)' + NL +
    I12 + 'return' + NL +
    I8 + 'if delta_azimuth != 0 or delta_elevation != 0:' + NL +
    I12 + 'cam.Azimuth(delta_azimuth)' + NL +
    I12 + 'cam.Elevation(delta_elevation)' + NL +
    I12 + 'cam.OrthogonalizeViewUp()' + NL +
    I8 + 'if zoom != 1.0:' + NL +
    I12 + 'if cam.GetParallelProjection():' + NL +
    I16 + 'cam.SetParallelScale(cam.GetParallelScale() / zoom)' + NL +
    I12 + 'else:' + NL +
    I16 + 'cam.Dolly(zoom)' + NL +
    I8 + 'if pan_x != 0.0 or pan_y != 0.0:' + NL +
    I12 + 'import math' + NL +
    I12 + 'pos = list(cam.GetPosition())' + NL +
    I12 + 'foc = list(cam.GetFocalPoint())' + NL +
    I12 + 'vup = list(cam.GetViewUp())' + NL +
    I12 + 'fwd = [foc[i] - pos[i] for i in range(3)]' + NL +
    I12 + 'dist = math.sqrt(sum(d*d for d in fwd))' + NL +
    I12 + 'if dist < 1e-10:' + NL +
    I16 + 'return' + NL +
    I12 + 'right = [' + NL +
    I16 + 'fwd[1]*vup[2] - fwd[2]*vup[1],' + NL +
    I16 + 'fwd[2]*vup[0] - fwd[0]*vup[2],' + NL +
    I16 + 'fwd[0]*vup[1] - fwd[1]*vup[0],' + NL +
    I12 + ']' + NL +
    I12 + 'rlen = math.sqrt(sum(r*r for r in right))' + NL +
    I12 + 'if rlen < 1e-10:' + NL +
    I16 + 'return' + NL +
    I12 + 'right = [r/rlen for r in right]' + NL +
    I12 + 'true_up = [' + NL +
    I16 + 'right[1]*fwd[2] - right[2]*fwd[1],' + NL +
    I16 + 'right[2]*fwd[0] - right[0]*fwd[2],' + NL +
    I16 + 'right[0]*fwd[1] - right[1]*fwd[0],' + NL +
    I12 + ']' + NL +
    I12 + 'ulen = math.sqrt(sum(u*u for u in true_up))' + NL +
    I12 + 'if ulen > 1e-10:' + NL +
    I16 + 'true_up = [u/ulen for u in true_up]' + NL +
    I12 + 'scale = cam.GetParallelScale() * 2.0 if cam.GetParallelProjection() else dist' + NL +
    I12 + 'dx = pan_x * scale' + NL +
    I12 + 'dy = pan_y * scale' + NL +
    I12 + 'new_pos = [pos[i] + right[i]*dx + true_up[i]*dy for i in range(3)]' + NL +
    I12 + 'new_foc = [foc[i] + right[i]*dx + true_up[i]*dy for i in range(3)]' + NL +
    I12 + 'cam.SetPosition(*new_pos)' + NL +
    I12 + 'cam.SetFocalPoint(*new_foc)' + NL +
    I8 + 'self.renderer.ResetCameraClippingRange()' + NL +
    I8 + 'self.render_window.Render()'
)
assert OLD_RENDER in content, 'C2 OLD not found in content'
content = content.replace(OLD_RENDER, NEW_RENDER, 1)
print('C2 OK')

# Change 3: add /camera endpoint after /view endpoint
C3_OLD = (
    '@app.post("/api/v1/sessions/{session_id}/view")' + NL +
    'async def set_view(session_id: str, body: dict):' + NL +
    '    session = sessions.get(session_id)' + NL +
    '    if not session:' + NL +
    '        raise HTTPException(status_code=404, detail="Session not found")' + NL +
    '    session.view_angle = body.get("view", "xy")' + NL +
    '    return {"view": session.view_angle}'
)
C3_NEW = C3_OLD + NL + NL + (
    '@app.post("/api/v1/sessions/{session_id}/camera")' + NL +
    'async def update_camera_endpoint(session_id: str, body: dict):' + NL +
    '    ' + chr(34)*3 + 'Apply incremental camera: delta_azimuth, delta_elevation, zoom, pan_x, pan_y, reset.' + chr(34)*3 + NL +
    '    session = sessions.get(session_id)' + NL +
    '    if not session:' + NL +
    '        raise HTTPException(status_code=404, detail="Session not found")' + NL +
    '    session.update_camera(' + NL +
    '        delta_azimuth=float(body.get("delta_azimuth", 0)),' + NL +
    '        delta_elevation=float(body.get("delta_elevation", 0)),' + NL +
    '        zoom=float(body.get("zoom", 1.0)),' + NL +
    '        pan_x=float(body.get("pan_x", 0)),' + NL +
    '        pan_y=float(body.get("pan_y", 0)),' + NL +
    '        reset=bool(body.get("reset", False)),' + NL +
    '    )' + NL +
    '    return {"status": "ok"}'
)
assert C3_OLD in content, 'C3 /view endpoint not found'
content = content.replace(C3_OLD, C3_NEW, 1)
print('C3 OK')

# Change 4: replace VIEWER_HTML
# We need to find the VIEWER_HTML = """

# Change 4: replace VIEWER_HTML using regex to find the block
import re

# The new interactive VIEWER_HTML
NEW_HTML = (
