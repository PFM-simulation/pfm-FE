import paramiko
import io
import os

TEST_PASSWORD = os.environ.get("PFM_TEST_PASSWORD")
if not TEST_PASSWORD:
    raise RuntimeError("PFM_TEST_PASSWORD must be set before running this script.")

spark = paramiko.SSHClient()
spark.set_missing_host_key_policy(paramiko.AutoAddPolicy())
spark.connect("210.121.155.249", username="intelligent04", password=TEST_PASSWORD, timeout=15, look_for_keys=False, allow_agent=False)
sftp_spark = spark.open_sftp()

def run_spark(cmd, timeout=60):
    stdin, stdout, stderr = spark.exec_command(cmd, timeout=timeout)
    o = stdout.read().decode().strip()
    e = stderr.read().decode().strip()
    return o + (("\nSTDERR: " + e) if e else "")

with sftp_spark.open('/home/intelligent04/.ssh/id_ed25519', 'r') as f:
    key_data = f.read().decode()

key = paramiko.Ed25519Key.from_private_key(io.StringIO(key_data))
lab = paramiko.SSHClient()
lab.set_missing_host_key_policy(paramiko.AutoAddPolicy())
lab.connect("210.121.155.52", username="intelligent", pkey=key, timeout=15, look_for_keys=False, allow_agent=False)
sftp_lab = lab.open_sftp()

def run_lab(cmd, timeout=120):
    stdin, stdout, stderr = lab.exec_command(cmd, timeout=timeout)
    o = stdout.read().decode().strip()
    e = stderr.read().decode().strip()
    return o + (("\nSTDERR: " + e) if e else "")

SIM_DIR = "/home/intelligent/dukim2024/aluminum2024/sim_20260226_051234"
OUT_DIR = "/tmp/sim_frames"
VIDEO_PATH = "/tmp/sim_20260226_051234_iP1.mp4"

# 1. Check available PVTR files
print("=== PVTR files available ===")
pvtr_list = run_lab(f"find {SIM_DIR}/outputs/iP1 -name '*.pvtr' | sort | head -5")
print(pvtr_list)
total = run_lab(f"find {SIM_DIR}/outputs/iP1 -name '*.pvtr' | wc -l")
print(f"Total PVTR files: {total}")

# 2. Check ffmpeg availability
print("\n=== ffmpeg check ===")
print(run_lab("which ffmpeg && ffmpeg -version 2>&1 | head -2"))

# 3. Write a Python rendering script on the lab server
render_script = r'''#!/usr/bin/env python3
import vtk
import os
import sys
import glob

SIM_DIR = "/home/intelligent/dukim2024/aluminum2024/sim_20260226_051234"
OUT_DIR = "/tmp/sim_frames"
os.makedirs(OUT_DIR, exist_ok=True)

# Get all PVTR files sorted
pvtr_files = sorted(glob.glob(f"{SIM_DIR}/outputs/iP1/*.pvtr"))
print(f"Found {len(pvtr_files)} PVTR files")

# VTK renderer setup
renderer = vtk.vtkRenderer()
renderer.SetBackground(0.1, 0.1, 0.2)  # Dark blue background

render_window = vtk.vtkRenderWindow()
render_window.SetOffScreenRendering(1)
render_window.AddRenderer(renderer)
render_window.SetSize(800, 600)

reader = vtk.vtkXMLPRectilinearGridReader()

for i, pvtr_file in enumerate(pvtr_files):
    reader.SetFileName(pvtr_file)
    reader.Update()
    data = reader.GetOutput()
    
    if data.GetNumberOfPoints() == 0:
        print(f"  Skip {i}: no data")
        continue
    
    bounds = data.GetBounds()
    
    # Try point data first, then cell data
    array = None
    for arr_name in ['iP1', 'MG', 'TEMP']:
        arr = data.GetPointData().GetArray(arr_name)
        if arr is None:
            arr = data.GetCellData().GetArray(arr_name)
        if arr is not None:
            array = arr
            break
    
    if array is None and data.GetPointData().GetNumberOfArrays() > 0:
        array = data.GetPointData().GetArray(0)
    if array is None and data.GetCellData().GetNumberOfArrays() > 0:
        array = data.GetCellData().GetArray(0)
    
    arr_name = array.GetName() if array else 'unknown'
    arr_range = array.GetRange() if array else (0, 1)
    
    # Setup geometry filter to get surface
    geom = vtk.vtkRectilinearGridGeometryFilter()
    geom.SetInputConnection(reader.GetOutputPort())
    # Get Z midplane
    dims = data.GetDimensions()
    z_mid = dims[2] // 2
    geom.SetExtent(0, dims[0]-1, 0, dims[1]-1, z_mid, z_mid)
    
    # Color mapping
    lut = vtk.vtkLookupTable()
    lut.SetHueRange(0.667, 0.0)  # Blue to Red
    lut.SetRange(arr_range[0], arr_range[1])
    lut.Build()
    
    mapper = vtk.vtkPolyDataMapper()
    mapper.SetInputConnection(geom.GetOutputPort())
    if array:
        mapper.SetScalarModeToUseCellData() if data.GetCellData().GetArray(arr_name) else mapper.SetScalarModeToUsePointData()
        mapper.SetColorModeToMapScalars()
        mapper.SetLookupTable(lut)
        mapper.SetScalarRange(arr_range[0], arr_range[1])
    
    actor = vtk.vtkActor()
    actor.SetMapper(mapper)
    
    # Add scalar bar
    scalar_bar = vtk.vtkScalarBarActor()
    scalar_bar.SetLookupTable(lut)
    scalar_bar.SetTitle(arr_name)
    scalar_bar.SetNumberOfLabels(5)
    scalar_bar.GetTitleTextProperty().SetFontSize(14)
    scalar_bar.GetLabelTextProperty().SetFontSize(10)
    
    # Add text annotation
    text = vtk.vtkTextActor()
    text.SetInput(f"Timestep: {i+1}/{len(pvtr_files)} | Field: {arr_name}")
    text.GetTextProperty().SetFontSize(14)
    text.GetTextProperty().SetColor(1, 1, 1)
    text.SetPosition(10, 10)
    
    renderer.RemoveAllViewProps()
    renderer.AddActor(actor)
    renderer.AddActor2D(scalar_bar)
    renderer.AddActor2D(text)
    renderer.ResetCamera()
    
    render_window.Render()
    
    # Save PNG
    w2i = vtk.vtkWindowToImageFilter()
    w2i.SetInput(render_window)
    w2i.Update()
    
    png_writer = vtk.vtkPNGWriter()
    png_writer.SetFileName(f"{OUT_DIR}/frame_{i:04d}.png")
    png_writer.SetInputConnection(w2i.GetOutputPort())
    png_writer.Write()
    
    if i % 10 == 0:
        print(f"  Rendered frame {i+1}/{len(pvtr_files)}: {arr_name} range={arr_range}")

print(f"Done! Rendered to {OUT_DIR}/")
'''

# Write render script to lab server
with sftp_lab.open('/tmp/render_sim.py', 'w') as f:
    f.write(render_script)
print("\nRender script written to lab server")

# Run the render script
print("\n=== Running VTK renderer ===")
result = run_lab("cd /tmp && python3 render_sim.py 2>&1", timeout=300)
print(result)

# Check how many frames were rendered
print("\n=== Frame count ===")
print(run_lab("ls /tmp/sim_frames/ | wc -l"))
print(run_lab("ls /tmp/sim_frames/ | head -5"))
print(run_lab("ls /tmp/sim_frames/ | tail -5"))

# Create video with ffmpeg
print("\n=== Creating mp4 video ===")
ffmpeg_result = run_lab(
    f"ffmpeg -y -framerate 10 -i '/tmp/sim_frames/frame_%04d.png' "
    f"-c:v libx264 -pix_fmt yuv420p -crf 23 {VIDEO_PATH} 2>&1 | tail -10",
    timeout=120
)
print(ffmpeg_result)

# Check video size
print("\n=== Video file ===")
print(run_lab(f"ls -lh {VIDEO_PATH} 2>/dev/null"))

# Copy video to spark-0065
print("\n=== Copying video to spark-0065 ===")
copy_result = run_lab(
    f"scp -o StrictHostKeyChecking=no -i /home/intelligent/.ssh/id_ed25519 "
    f"{VIDEO_PATH} intelligent04@210.121.155.249:/tmp/ 2>&1",
    timeout=60
)
print(f"SCP result: {copy_result}")

# Try alternative: use sftp to download to spark-0065
try:
    print("\n=== Downloading video via SFTP ===")
    sftp_lab.get(VIDEO_PATH, '/tmp/sim_20260226_051234_iP1.mp4')
    # Now copy from lab to spark via SFTP
    sftp_spark.put('/tmp/sim_20260226_051234_iP1.mp4', '/tmp/sim_20260226_051234_iP1.mp4')
    print("Copied to spark-0065: /tmp/sim_20260226_051234_iP1.mp4")
    size = run_spark("ls -lh /tmp/sim_20260226_051234_iP1.mp4 2>/dev/null")
    print(f"File on spark: {size}")
except Exception as e:
    print(f"SFTP error: {e}")

sftp_lab.close()
sftp_spark.close()
lab.close()
spark.close()
print("\nDone!")
