import paramiko, io, time

SPARK_HOST = "210.121.155.249"
SPARK_USER = "intelligent04"
SPARK_PASS = "h81h81h81"
LAB_HOST = "210.121.155.52"
LAB_USER = "intelligent"
MAIN_PY = "/home/intelligent/server/PFMSimulationLLMServer/src/trame_service/main.py"

spark = paramiko.SSHClient()
spark.set_missing_host_key_policy(paramiko.AutoAddPolicy())
spark.connect(SPARK_HOST, username=SPARK_USER, password=SPARK_PASS, timeout=15, look_for_keys=False, allow_agent=False)
sftp_spark = spark.open_sftp()
with sftp_spark.open("/home/intelligent04/.ssh/id_ed25519", "r") as fh:
    key_data = fh.read().decode()
sftp_spark.close()
key = paramiko.Ed25519Key.from_private_key(io.StringIO(key_data))
lab = paramiko.SSHClient()
lab.set_missing_host_key_policy(paramiko.AutoAddPolicy())
lab.connect(LAB_HOST, username=LAB_USER, pkey=key, timeout=15, look_for_keys=False, allow_agent=False)
sftp_lab = lab.open_sftp()
print("Connected to lab server")

def run_lab(cmd, timeout=60):
    _, stdout, stderr = lab.exec_command(cmd, timeout=timeout)
    o = stdout.read().decode().strip()
    e = stderr.read().decode().strip()
    return o + ("\nSTDERR: " + e if e else "")

with sftp_lab.open(MAIN_PY, "r") as fh:
    content = fh.read().decode("utf-8")
print(f"Read {len(content)} bytes from {MAIN_PY}")

with sftp_lab.open(MAIN_PY + ".bak_interactive", "w") as fh:
    fh.write(content)
print("Backup created: " + MAIN_PY + ".bak_interactive")

# ---- Change 1: Add _cam_initialized after view_angle ----
OLD1 = '        self.view_angle = config.get("view_angle", "xy")'
NEW1 = '        self.view_angle = config.get("view_angle", "xy")' + "
" + '        self._cam_initialized = False'
assert OLD1 in content, f"Change 1 FAILED: view_angle line not found
Snippet: {content[content.find(chr(118)+chr(105)+chr(101)+chr(119)):content.find(chr(118)+chr(105)+chr(101)+chr(119))+200]}"
content = content.replace(OLD1, NEW1, 1)
print("Change 1 applied: _cam_initialized = False added")


# ---- Change 2: Replace _render() + add update_camera() ----
OLD_RENDER = (
    "    def _render(self, field: str, timestep: int):
"
    "        if not VTK_AVAILABLE or not self.reader:
"
    "            return
"
    "        files = self.field_files.get(field, [])
"
    "        if not files:
"
    "            return
"
    "        idx = min(int(timestep), len(files) - 1)
"
    "        self.reader.SetFileName(files[idx])
"
    "        self.reader.Update()
"
    "        data = self.reader.GetOutput()
"
    "        if data is None or data.GetPointData().GetNumberOfArrays() == 0:
"
    "            return
"
    "        self._cache_scalar_range(field)
"
    "        sr = self.scalar_ranges.get(field, (0, 1))
"
    "        self.lut.SetTableRange(sr[0], sr[1])
"
    "        self.mapper.SetScalarRange(sr[0], sr[1])
"
    "        self.scalar_bar.SetTitle(field)
"
    "        # Fix camera for 2D XZ plane (Y extent = 0)
"
    "        # Use actual geometry bounds in coordinate space (NOT index-space _extent values)
"
    "        # VTK ResetCamera for a flat Y=0 plane places camera along Z, causing the
"
    "        # geometry to be clipped by the near plane. Instead, view from the Y axis.
"
    "        bounds = self.actor.GetBounds()
"
    "        xmin_b, xmax_b, ymin_b, ymax_b, zmin_b, zmax_b = bounds
"
    "        if (ymax_b - ymin_b) < 1e-30:
"
    "            # Flat XZ plane: position camera above in Y direction
"
    "            xc = (xmin_b + xmax_b) / 2.0
"
    "            zc = (zmin_b + zmax_b) / 2.0
"
    "            xr = xmax_b - xmin_b
"
    "            zr = zmax_b - zmin_b
"
    "            extent = max(xr, zr)
"
    "            dist = extent * 2.0
"
    "            cam = self.renderer.GetActiveCamera()
"
    "            cam.SetPosition(xc, dist, zc)
"
    "            cam.SetFocalPoint(xc, 0.0, zc)
"
    "            cam.SetViewUp(0.0, 0.0, 1.0)
"
    "            cam.ParallelProjectionOn()
"
    "            cam.SetParallelScale(extent / 2.0 * 1.1)
"
    "            # Set explicit clipping range: geometry is at y=0, camera at y=+dist
"
    "            cam.SetClippingRange(dist * 0.01, dist * 2.0)
"
    "        else:
"
    "            self.renderer.ResetCamera()
"
    "        self.render_window.Render()"
)
NEW_RENDER = (
    "    def _render(self, field: str, timestep: int, reset_camera: bool = False):
"
    "        if not VTK_AVAILABLE or not self.reader:
"
    "            return
"
    "        files = self.field_files.get(field, [])
"
    "        if not files:
"
    "            return
"
    "        idx = min(int(timestep), len(files) - 1)
"
    "        self.reader.SetFileName(files[idx])
"
    "        self.reader.Update()
"
    "        data = self.reader.GetOutput()
"
    "        if data is None or data.GetPointData().GetNumberOfArrays() == 0:
"
    "            return
"
    "        self._cache_scalar_range(field)
"
    "        sr = self.scalar_ranges.get(field, (0, 1))
"
    "        self.lut.SetTableRange(sr[0], sr[1])
"
    "        self.mapper.SetScalarRange(sr[0], sr[1])
"
    "        self.scalar_bar.SetTitle(field)
"
    "        # Only reset camera on first render or when explicitly requested
"
    "        if not self._cam_initialized or reset_camera:
"
    "            bounds = self.actor.GetBounds()
"
    "            xmin_b, xmax_b, ymin_b, ymax_b, zmin_b, zmax_b = bounds
"
    "            if (ymax_b - ymin_b) < 1e-30:
"
    "                xc = (xmin_b + xmax_b) / 2.0
"
    "                zc = (zmin_b + zmax_b) / 2.0
"
    "                xr = xmax_b - xmin_b
"
    "                zr = zmax_b - zmin_b
"
    "                extent = max(xr, zr)
"
    "                dist = extent * 2.0
"
    "                cam = self.renderer.GetActiveCamera()
"
    "                cam.SetPosition(xc, dist, zc)
"
    "                cam.SetFocalPoint(xc, 0.0, zc)
"
    "                cam.SetViewUp(0.0, 0.0, 1.0)
"
    "                cam.ParallelProjectionOn()
"
    "                cam.SetParallelScale(extent / 2.0 * 1.1)
"
    "                cam.SetClippingRange(dist * 0.01, dist * 2.0)
"
    "            else:
"
    "                self.renderer.ResetCamera()
"
    "            self._cam_initialized = True
"
    "        self.render_window.Render()
"
    "
"
    "    def update_camera(self, delta_azimuth: float = 0.0, delta_elevation: float = 0.0,
"
    "                      zoom: float = 1.0, pan_x: float = 0.0, pan_y: float = 0.0,
"
    "                      reset: bool = False):
"
    '        \"\"\"Apply incremental camera transformation and re-render.\"\"\"
'
    "        if not VTK_AVAILABLE or not self.reader:
"
    "            return
"
    "        cam = self.renderer.GetActiveCamera()
"
    "        if reset:
"
    "            self._cam_initialized = False
"
    "            self._render(self.field, self.timestep, reset_camera=True)
"
    "            return
"
    "        if delta_azimuth != 0 or delta_elevation != 0:
"
    "            cam.Azimuth(delta_azimuth)
"
    "            cam.Elevation(delta_elevation)
"
    "            cam.OrthogonalizeViewUp()
"
    "        if zoom != 1.0:
"
    "            if cam.GetParallelProjection():
"
    "                cam.SetParallelScale(cam.GetParallelScale() / zoom)
"
    "            else:
"
    "                cam.Dolly(zoom)
"
    "        if pan_x != 0.0 or pan_y != 0.0:
"
    "            import math
"
    "            pos = list(cam.GetPosition())
"
    "            foc = list(cam.GetFocalPoint())
"
    "            vup = list(cam.GetViewUp())
"
    "            fwd = [foc[i] - pos[i] for i in range(3)]
"
    "            dist = math.sqrt(sum(d*d for d in fwd))
"
    "            if dist < 1e-10:
"
    "                return
"
    "            right = [
"
    "                fwd[1]*vup[2] - fwd[2]*vup[1],
"
    "                fwd[2]*vup[0] - fwd[0]*vup[2],
"
    "                fwd[0]*vup[1] - fwd[1]*vup[0],
"
    "            ]
"
    "            rlen = math.sqrt(sum(r*r for r in right))
"
    "            if rlen < 1e-10:
"
    "                return
"
    "            right = [r/rlen for r in right]
"
    "            true_up = [
"
    "                right[1]*fwd[2] - right[2]*fwd[1],
"
    "                right[2]*fwd[0] - right[0]*fwd[2],
"
    "                right[0]*fwd[1] - right[1]*fwd[0],
"
    "            ]
"
    "            ulen = math.sqrt(sum(u*u for u in true_up))
"
    "            if ulen > 1e-10:
"
    "                true_up = [u/ulen for u in true_up]
"
    "            scale = cam.GetParallelScale() * 2.0 if cam.GetParallelProjection() else dist
"
    "            dx = pan_x * scale
"
    "            dy = pan_y * scale
"
    "            new_pos = [pos[i] + right[i]*dx + true_up[i]*dy for i in range(3)]
"
    "            new_foc = [foc[i] + right[i]*dx + true_up[i]*dy for i in range(3)]
"
    "            cam.SetPosition(*new_pos)
"
    "            cam.SetFocalPoint(*new_foc)
"
    "        self.renderer.ResetCameraClippingRange()
"
    "        self.render_window.Render()"
)
assert OLD_RENDER in content, "Change 2 FAILED: _render() not found"
content = content.replace(OLD_RENDER, NEW_RENDER, 1)
print("Change 2 applied: _render() + update_camera() updated")

