# Backend Requirements for Real-Time ParaView Trame Streaming

## Current Problem

### Frontend Status (✅ Complete)
- WebSocket connection implemented in `Simulation2Page.tsx`
- Connects to: `wss://pfm.cmsl-kookmin.com/ws/simulation/${simulationId}/frames`
- Can receive real-time frame updates during simulation execution
- Displays Trame iframe when `status === 'running'` (not just `'ready'`)
- Shows LIVE badge and frame progress

### Backend Issue (❌ Not Implemented)
User reports: **30+ minutes of waiting showing only progress updates (38.3%, 38.5%, ...) without any Trame visualization appearing**

**Root Cause**: Backend currently starts ParaView Trame server AFTER simulation completes (status='ready'), not during execution (status='running').

---

## What Needs To Be Fixed on Backend

### 1. ParaView Trame Server Initialization Timing

**Current behavior** (incorrect):
```python
# Simulation starts → status='running'
# ... 30 minutes of computation ...
# Simulation completes → status='ready'
# ONLY NOW: Start ParaView Trame server → send viewer_url via SSE
```

**Required behavior**:
```python
# Simulation starts → status='running'
# IMMEDIATELY: Start ParaView Trame server
# → Send viewer_url via SSE (so frontend shows iframe within 1 minute)
# → As simulation computes frames → send frame updates via WebSocket
# → User sees live progress in Trame viewer
# Simulation completes → status='ready'
```

---

## Backend Implementation Checklist

### ✅ Step 1: Start Trame Server Early

**File to modify**: Backend simulation pipeline (likely `simulation_runner.py` or similar)

```python
def start_simulation(simulation_id: str, params: dict):
    # 1. Update status to 'running'
    update_simulation_status(simulation_id, 'running')

    # 2. START PARAVIEW TRAME SERVER IMMEDIATELY (NEW)
    trame_server = start_paraview_trame_server(simulation_id, output_dir)
    viewer_url = trame_server.get_url()  # e.g., http://lab-server:8080/session/xyz

    # 3. Send viewer_url via SSE early (NEW)
    sse_broadcast(simulation_id, {
        'status': 'running',
        'viewer_url': viewer_url,
        'session_id': trame_server.session_id
    })

    # 4. Run simulation loop
    for timestep in range(total_timesteps):
        # Compute phase field evolution
        compute_timestep(timestep)

        # Write VTK file for this timestep (NEW)
        write_vtk_output(f'{output_dir}/timestep_{timestep:04d}.vti', data)

        # Update Trame viewer to show latest timestep (NEW)
        trame_server.load_timestep(timestep)

        # Send WebSocket frame update (NEW)
        websocket_broadcast(simulation_id, {
            'type': 'frame',
            'timestep': timestep,
            'total_timesteps': total_timesteps
        })

        # Send SSE progress update (EXISTING)
        sse_broadcast(simulation_id, {
            'status': 'running',
            'progress': (timestep / total_timesteps) * 100
        })

    # 5. Mark complete
    update_simulation_status(simulation_id, 'ready')
```

---

### ✅ Step 2: Implement WebSocket Endpoint

**File to create/modify**: Backend WebSocket handler (likely `websocket_handler.py`)

```python
from fastapi import WebSocket, WebSocketDisconnect

# WebSocket connection manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, list[WebSocket]] = {}

    async def connect(self, simulation_id: str, websocket: WebSocket):
        await websocket.accept()
        if simulation_id not in self.active_connections:
            self.active_connections[simulation_id] = []
        self.active_connections[simulation_id].append(websocket)

    def disconnect(self, simulation_id: str, websocket: WebSocket):
        self.active_connections[simulation_id].remove(websocket)

    async def broadcast(self, simulation_id: str, message: dict):
        if simulation_id in self.active_connections:
            for connection in self.active_connections[simulation_id]:
                try:
                    await connection.send_json(message)
                except:
                    pass

manager = ConnectionManager()

@app.websocket("/ws/simulation/{simulation_id}/frames")
async def websocket_frames(websocket: WebSocket, simulation_id: str):
    await manager.connect(simulation_id, websocket)
    try:
        # Send current state immediately
        simulation = get_simulation(simulation_id)
        await websocket.send_json({
            'type': 'init',
            'timestep': simulation.current_timestep,
            'total_timesteps': simulation.total_timesteps,
            'viewer_url': simulation.viewer_url
        })

        # Keep connection alive
        while True:
            data = await websocket.receive_text()
            # Handle ping/pong if needed
    except WebSocketDisconnect:
        manager.disconnect(simulation_id, websocket)

# Called from simulation loop
def websocket_broadcast(simulation_id: str, message: dict):
    asyncio.create_task(manager.broadcast(simulation_id, message))
```

---

### ✅ Step 3: ParaView Trame Server Configuration

**File to check**: `trame_server.py` or ParaView Trame initialization script

#### Critical Configuration Points:

1. **Server Lifetime**: Trame server must stay alive during entire simulation
2. **Output Directory Watching**: Trame should monitor output directory for new VTK files
3. **Session Persistence**: Each simulation gets unique Trame session ID
4. **Port Management**: Dynamic port allocation or port pool to avoid conflicts

**Example ParaView Trame Server**:

```python
from trame.app import get_server
from paraview import simple
import os

class TrameVisualizationServer:
    def __init__(self, simulation_id: str, output_dir: str):
        self.simulation_id = simulation_id
        self.output_dir = output_dir
        self.server = get_server(f"sim-{simulation_id}")
        self.reader = None
        self.view = None
        self._setup_visualization()

    def _setup_visualization(self):
        # Create ParaView pipeline
        self.reader = simple.XMLImageDataReader(
            FileName=[f"{self.output_dir}/timestep_*.vti"]
        )

        # Create render view
        self.view = simple.GetRenderView()
        simple.Show(self.reader, self.view)
        self.view.ResetCamera()

    def load_timestep(self, timestep: int):
        """Update visualization to show specific timestep"""
        if self.reader:
            vtk_file = f"{self.output_dir}/timestep_{timestep:04d}.vti"
            if os.path.exists(vtk_file):
                self.reader.FileName = [vtk_file]
                simple.Render(self.view)

    def get_url(self) -> str:
        """Return public URL for this Trame session"""
        return f"http://lab-server:{self.server.port}/index.html?sessionId={self.simulation_id}"

    def start(self):
        """Start Trame server (non-blocking)"""
        self.server.start(
            port=0,  # Auto-assign port
            thread=True  # Run in background
        )
```

---

### ✅ Step 4: Environment Variables

Ensure backend has proper configuration:

```bash
# Lab server configuration
TRAME_SERVER_HOST=0.0.0.0
TRAME_SERVER_PORT_MIN=8000
TRAME_SERVER_PORT_MAX=9000

# WebSocket configuration
WEBSOCKET_ENABLED=true
WEBSOCKET_PING_INTERVAL=30

# Simulation output
SIMULATION_OUTPUT_DIR=/mnt/simulations
VTK_OUTPUT_FORMAT=vti
```

---

## How to Check Current Backend Configuration

### SSH Access Required

Since you mentioned accessing lab server from DGX Spark:

```bash
# From DGX Spark, connect to lab server
ssh user@lab-server

# Check if ParaView/Trame is installed
which pvpython
pvpython --version

# Check running Trame processes
ps aux | grep trame
ps aux | grep paraview

# Check simulation output directory
ls -la /mnt/simulations/  # or wherever simulations are stored

# Check backend logs
tail -f /var/log/pfm-backend.log  # or journalctl -u pfm-backend -f

# Check WebSocket endpoint
curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: test" \
  http://localhost:8000/ws/simulation/test/frames
```

### What to Look For

1. **Trame initialization timing**: Check logs to see WHEN Trame server starts relative to simulation start
2. **VTK output files**: Verify that `.vti` or `.vtp` files are being written during simulation (not after)
3. **WebSocket endpoint**: Confirm `/ws/simulation/{id}/frames` endpoint exists
4. **Port availability**: Ensure ports 8000-9000 are not blocked by firewall

---

## Expected Timeline After Fix

| Time | Frontend Shows | Backend Doing |
|------|----------------|---------------|
| T+0s | "시뮬레이션 실행 중..." | Queued → Running |
| T+10s | **Trame iframe appears** | Trame server started, viewer_url sent |
| T+20s | **First visualization frame** | First VTK file written, frame 0 displayed |
| T+30s | **LIVE badge, frame 1/1000** | Frame updates streaming via WebSocket |
| T+10min | **Frame 500/1000 (50%)** | Simulation half done, live progress visible |
| T+20min | **Frame 1000/1000 (100%)** | Simulation complete, status → ready |

**Target: User sees Trame visualization within 1 minute of clicking "Start"**

---

## Questions for Backend Team

1. Where is the backend code repository located?
2. What simulation runner framework is used? (Celery? RQ? Custom?)
3. Is ParaView already installed on the lab server?
4. What is the current VTK output strategy? (buffered? streamed?)
5. Are there existing WebSocket endpoints, or need to add FastAPI WebSocket support?
6. What is the lab server hostname/IP for SSH access from DGX Spark?

---

## Contact for Implementation

This document should be shared with the backend developer responsible for:
- PFM simulation pipeline
- ParaView Trame integration
- WebSocket API implementation

**Frontend is ready** ✅ — waiting for backend to provide real-time viewer_url and frame streaming.
