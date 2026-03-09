# Backend API Analysis for Real-Time Trame Streaming

## Current Backend API Endpoints

Based on frontend code analysis, the backend (`https://pfm.cmsl-kookmin.com`) currently implements:

### ✅ Existing Endpoints

1. **POST `/api/v1/pipeline/start/stream`**
   - **Purpose**: Start PFM simulation pipeline with SSE (Server-Sent Events) streaming
   - **Request**:
     ```json
     {
       "prompt": "사용자 시뮬레이션 요청 텍스트",
       "auto_visualize": true,
       "wait_for_completion": true,
       "timeout": 3600
     }
     ```
   - **Response**: SSE stream with events like:
     ```
     data: {"status": "parsing", "progress": 0}
     data: {"status": "running", "progress": 10}
     data: {"status": "running", "progress": 38.3, "simulation_id": "sim-123"}
     ...
     data: {"status": "ready", "viewer_url": "http://localhost:18003", "visualization_session_id": "abc123"}
     ```

2. **GET `/api/v1/pipeline/{pipeline_id}`**
   - **Purpose**: Poll pipeline status (fallback if SSE fails)
   - **Response**:
     ```json
     {
       "status": "running",
       "progress": 45.2,
       "parsed_request": {...},
       "simulation_id": "sim-123",
       "simulation_name": "grain_growth_test",
       "viewer_url": null,  // ⚠️ null until status='ready'
       "visualization_session_id": null,
       "events": [...],
       "error": null,
       "report": null
     }
     ```

3. **POST `/api/v1/visualization/{session_id}/control`**
   - **Purpose**: Control Trame visualization (field, colormap, timestep)
   - **Request**:
     ```json
     {
       "action": "set_field",
       "value": "temperature"
     }
     ```

4. **GET `/api/v1/health`**
   - **Purpose**: Health check
   - **Response**: `{"status": "ok"}`

---

## ❌ Missing Endpoint (Needs Implementation)

### WebSocket `/ws/simulation/{simulation_id}/frames`

**Current Status**: Frontend code expects this endpoint (lines 172-230 of Simulation2Page.tsx) but backend **does NOT implement it yet**.

**Frontend WebSocket Handler**:
```typescript
// Line 180 in Simulation2Page.tsx
const wsUrl = `wss://pfm.cmsl-kookmin.com/ws/simulation/${simulationId}/frames`;
const ws = new WebSocket(wsUrl);

ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);

  // Frame update message
  if (msg.type === 'frame' || msg.timestep !== undefined) {
    setLiveFrame(msg.timestep);
    setPipeline(prev => ({...prev, totalTimesteps: msg.total_timesteps}));
  }

  // Viewer ready message (viewer_url sent early!)
  if (msg.type === 'viewer_ready' || msg.viewer_url) {
    setPipeline(prev => ({
      ...prev,
      viewerUrl: msg.viewer_url,
      sessionId: msg.session_id,
      fieldsAvailable: msg.fields_available,
    }));
  }

  // Complete message
  if (msg.type === 'complete' || msg.type === 'done') {
    setIsLiveStreaming(false);
  }
};
```

**Required WebSocket Messages**:

1. **Initial connection** (sent immediately when frontend connects):
   ```json
   {
     "type": "init",
     "timestep": 0,
     "total_timesteps": 1000,
     "viewer_url": "http://localhost:18003/session/abc123"
   }
   ```

2. **Viewer ready** (sent when Trame server starts - within 1 minute of simulation start):
   ```json
   {
     "type": "viewer_ready",
     "viewer_url": "http://localhost:18003/session/abc123",
     "session_id": "abc123",
     "fields_available": ["temperature", "phase_field", "concentration"]
   }
   ```

3. **Frame update** (sent every time a new timestep is computed):
   ```json
   {
     "type": "frame",
     "timestep": 42,
     "current_frame": 42,
     "total_timesteps": 1000
   }
   ```

4. **Completion** (sent when simulation finishes):
   ```json
   {
     "type": "complete"
   }
   ```

---

## 🔴 Root Cause of Current Problem

### What's Happening Now

1. User clicks "Start" → Frontend calls POST `/api/v1/pipeline/start/stream`
2. Backend SSE stream sends:
   ```
   data: {"status": "running", "progress": 38.3}
   data: {"status": "running", "progress": 38.5}
   data: {"status": "running", "progress": 38.6}
   ...
   (30+ minutes of progress updates)
   ...
   data: {"status": "ready", "viewer_url": "http://localhost:18003"}
   ```
3. **Only when status='ready'** (simulation 100% done) does backend send `viewer_url`
4. Frontend shows "시뮬레이션 실행 중..." for 30 minutes without any visualization

### What Should Happen

1. User clicks "Start" → Frontend calls POST `/api/v1/pipeline/start/stream`
2. Backend SSE stream sends:
   ```
   data: {"status": "parsing", "progress": 0}
   data: {"status": "running", "progress": 0, "simulation_id": "sim-123"}
   ```
3. **Within 1 minute**: Backend starts ParaView Trame server and sends:
   ```
   data: {"status": "running", "progress": 2, "viewer_url": "http://localhost:18003", "visualization_session_id": "abc123"}
   ```
4. Frontend immediately shows Trame iframe (embedded viewer)
5. Frontend connects WebSocket: `wss://pfm.cmsl-kookmin.com/ws/simulation/sim-123/frames`
6. Backend sends WebSocket frame updates as simulation computes:
   ```json
   {"type": "frame", "timestep": 10, "total_timesteps": 1000}
   {"type": "frame", "timestep": 20, "total_timesteps": 1000}
   {"type": "frame", "timestep": 30, "total_timesteps": 1000}
   ...
   ```
7. User sees **live visualization** updating in real-time during the 30-minute simulation

---

## Backend Implementation Requirements

### 1. Modify SSE Stream Logic

**File**: `pipeline_runner.py` or similar

**Current logic** (incorrect):
```python
def run_pipeline(pipeline_id, prompt):
    # Parse prompt
    emit_sse({"status": "parsing", "progress": 0})

    # Run simulation
    emit_sse({"status": "running", "progress": 0, "simulation_id": sim_id})
    for i in range(total_steps):
        compute_step(i)
        emit_sse({"status": "running", "progress": (i/total_steps)*100})

    # ⚠️ ONLY NOW: Start Trame
    viewer_url = start_trame_server(sim_id)
    emit_sse({"status": "ready", "viewer_url": viewer_url})
```

**Required logic**:
```python
def run_pipeline(pipeline_id, prompt):
    # Parse prompt
    emit_sse({"status": "parsing", "progress": 0})

    # Run simulation
    sim_id = generate_simulation_id()
    emit_sse({"status": "running", "progress": 0, "simulation_id": sim_id})

    # ✅ START TRAME EARLY (within first 1 minute)
    viewer_url, session_id = start_trame_server(sim_id, output_dir)
    emit_sse({
        "status": "running",
        "progress": 1,
        "viewer_url": viewer_url,
        "visualization_session_id": session_id,
        "fields_available": ["temperature", "phase_field"]
    })

    # ✅ Send viewer_ready via WebSocket too
    websocket_manager.broadcast(sim_id, {
        "type": "viewer_ready",
        "viewer_url": viewer_url,
        "session_id": session_id,
        "fields_available": ["temperature", "phase_field"]
    })

    # Simulation loop with live updates
    for i in range(total_steps):
        compute_step(i)
        write_vtk_file(f"{output_dir}/step_{i:04d}.vti", data)

        # Update SSE progress
        emit_sse({"status": "running", "progress": (i/total_steps)*100})

        # ✅ Update WebSocket frame
        websocket_manager.broadcast(sim_id, {
            "type": "frame",
            "timestep": i,
            "total_timesteps": total_steps
        })

        # ✅ Tell Trame to load latest timestep
        trame_server.load_timestep(i)

    # Complete
    emit_sse({"status": "ready", "progress": 100})
    websocket_manager.broadcast(sim_id, {"type": "complete"})
```

---

### 2. Implement WebSocket Endpoint

**File**: `websocket_handler.py` (new file)

```python
from fastapi import WebSocket, WebSocketDisconnect
from typing import Dict, List
import asyncio
import json

class WebSocketManager:
    def __init__(self):
        self.active_connections: Dict[str, List[WebSocket]] = {}
        self.simulation_states: Dict[str, dict] = {}

    async def connect(self, simulation_id: str, websocket: WebSocket):
        """Accept WebSocket connection and send initial state"""
        await websocket.accept()

        if simulation_id not in self.active_connections:
            self.active_connections[simulation_id] = []
        self.active_connections[simulation_id].append(websocket)

        # Send initial state if simulation already started
        if simulation_id in self.simulation_states:
            state = self.simulation_states[simulation_id]
            await websocket.send_json({
                "type": "init",
                "timestep": state.get("current_timestep", 0),
                "total_timesteps": state.get("total_timesteps", 0),
                "viewer_url": state.get("viewer_url")
            })

    def disconnect(self, simulation_id: str, websocket: WebSocket):
        """Remove WebSocket connection"""
        if simulation_id in self.active_connections:
            self.active_connections[simulation_id].remove(websocket)
            if len(self.active_connections[simulation_id]) == 0:
                del self.active_connections[simulation_id]

    async def broadcast(self, simulation_id: str, message: dict):
        """Broadcast message to all connected clients for this simulation"""
        # Update simulation state cache
        if simulation_id not in self.simulation_states:
            self.simulation_states[simulation_id] = {}

        if message.get("type") == "frame":
            self.simulation_states[simulation_id]["current_timestep"] = message.get("timestep", 0)
            self.simulation_states[simulation_id]["total_timesteps"] = message.get("total_timesteps", 0)
        elif message.get("viewer_url"):
            self.simulation_states[simulation_id]["viewer_url"] = message["viewer_url"]

        # Broadcast to all connections
        if simulation_id in self.active_connections:
            dead_connections = []
            for connection in self.active_connections[simulation_id]:
                try:
                    await connection.send_json(message)
                except Exception:
                    dead_connections.append(connection)

            # Clean up dead connections
            for conn in dead_connections:
                self.disconnect(simulation_id, conn)

# Global manager instance
websocket_manager = WebSocketManager()

# FastAPI route
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
app = FastAPI()

@app.websocket("/ws/simulation/{simulation_id}/frames")
async def websocket_frames_endpoint(websocket: WebSocket, simulation_id: str):
    await websocket_manager.connect(simulation_id, websocket)
    try:
        # Keep connection alive
        while True:
            # Wait for client messages (ping/pong)
            data = await websocket.receive_text()
            # Echo back if needed
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        websocket_manager.disconnect(simulation_id, websocket)
```

**Usage in simulation runner**:
```python
from websocket_handler import websocket_manager

def run_simulation(sim_id, params):
    # Start Trame early
    viewer_url = start_trame(sim_id)
    asyncio.create_task(websocket_manager.broadcast(sim_id, {
        "type": "viewer_ready",
        "viewer_url": viewer_url
    }))

    # Simulation loop
    for timestep in range(total_steps):
        compute_step(timestep)
        asyncio.create_task(websocket_manager.broadcast(sim_id, {
            "type": "frame",
            "timestep": timestep,
            "total_timesteps": total_steps
        }))
```

---

### 3. Trame Server Lifecycle Management

**File**: `trame_manager.py`

The ParaView Trame server must:
- **Start when simulation begins** (not after completion)
- **Watch output directory** for new VTK files as they're written
- **Load latest timestep** automatically or on demand
- **Persist for the duration** of the simulation

**Key configuration**:
```python
import paraview.simple as pvs
from trame.app import get_server

class TrameSessionManager:
    def __init__(self):
        self.sessions = {}

    def create_session(self, simulation_id: str, output_dir: str):
        """Create Trame server for this simulation"""
        server = get_server(f"sim-{simulation_id}")

        # Create ParaView pipeline that watches directory
        reader = pvs.XMLImageDataReader(
            FileName=[f"{output_dir}/step_*.vti"]
        )

        # Setup visualization
        view = pvs.GetRenderView()
        pvs.Show(reader, view)
        view.ResetCamera()

        # Start Trame server in background thread
        server_thread = threading.Thread(
            target=server.start,
            kwargs={"port": 0, "open_browser": False}
        )
        server_thread.daemon = True
        server_thread.start()

        # Wait for server to start
        time.sleep(2)

        session_id = simulation_id
        viewer_url = f"http://localhost:{server.port}/index.html?sessionId={session_id}"

        self.sessions[simulation_id] = {
            "server": server,
            "reader": reader,
            "view": view,
            "url": viewer_url
        }

        return viewer_url, session_id

    def update_timestep(self, simulation_id: str, timestep: int):
        """Tell Trame to load a specific timestep"""
        if simulation_id not in self.sessions:
            return

        session = self.sessions[simulation_id]
        reader = session["reader"]
        view = session["view"]

        # Update reader to latest files
        reader.UpdatePipelineInformation()
        reader.TimestepValues = sorted(reader.TimestepValues)

        # Set timestep
        if timestep < len(reader.TimestepValues):
            view.ViewTime = reader.TimestepValues[timestep]
            pvs.Render(view)
```

---

## SSH Access Instructions for Backend Team

Since the backend code is not in this repository, you need to:

1. **SSH into DGX Spark**:
   ```bash
   ssh <username>@<dgx-spark-hostname-or-ip>
   ```

2. **From DGX Spark, SSH into lab server** (where Trame runs):
   ```bash
   ssh <username>@<lab-server-hostname>
   ```

3. **Check backend service**:
   ```bash
   # Find backend process
   ps aux | grep "python.*pfm.*backend"
   ps aux | grep "uvicorn\|gunicorn\|fastapi"

   # Check logs
   journalctl -u pfm-backend -f
   # or
   tail -f /var/log/pfm-backend.log

   # Check if WebSocket endpoint exists
   curl -i -N \
     -H "Connection: Upgrade" \
     -H "Upgrade: websocket" \
     -H "Sec-WebSocket-Version: 13" \
     -H "Sec-WebSocket-Key: dGVzdA==" \
     http://localhost:8000/ws/simulation/test/frames
   ```

4. **Locate backend code**:
   ```bash
   # Common locations
   ls -la /opt/pfm-backend
   ls -la /home/<user>/pfm-backend
   ls -la /srv/pfm-backend

   # Find Python files
   find /opt -name "*pipeline*.py" 2>/dev/null
   find /home -name "*trame*.py" 2>/dev/null
   ```

5. **Check ParaView/Trame installation**:
   ```bash
   which pvpython
   pvpython --version
   pip list | grep trame
   pip list | grep paraview
   ```

---

## Testing the Fix

After implementing WebSocket endpoint and early Trame startup:

1. **Test WebSocket connection**:
   ```bash
   # Install wscat if needed: npm install -g wscat
   wscat -c "wss://pfm.cmsl-kookmin.com/ws/simulation/test-123/frames"
   ```

2. **Expected behavior**:
   - Within 1 minute of starting simulation: Frontend shows Trame iframe
   - During simulation: Live frame updates visible in Trame viewer
   - LIVE badge appears in UI
   - Timestep slider moves automatically

3. **Verify with frontend**:
   - Deploy updated backend
   - Open https://pfm.cmsl-kookmin.com/simulation2
   - Start a simulation
   - **Within 1 minute**: Trame viewer should appear (not after 30 minutes)

---

## Summary

| Component | Status | Action Required |
|-----------|--------|-----------------|
| Frontend | ✅ Complete | None - already supports real-time streaming |
| Backend SSE | ⚠️ Partial | Modify to send `viewer_url` early (during `running` status) |
| Backend WebSocket | ❌ Missing | Implement `/ws/simulation/{id}/frames` endpoint |
| Trame Startup | ❌ Too Late | Start Trame when simulation begins (not after completion) |
| VTK Output | ⚠️ Unknown | Ensure VTK files written during simulation (not buffered) |

**Priority**: Implement WebSocket endpoint and modify Trame startup timing in backend.
