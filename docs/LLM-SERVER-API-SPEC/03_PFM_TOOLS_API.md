# 3. PFM Tools API — Lab Cluster 직접 도구

> **파일**: `src/tools/api_endpoints.py`
> **Prefix**: `/pfm`
> **태그**: `PFM Simulation`
> **인증**: 없음 (내부 서비스 간 통신 용도)

Lab Cluster에 대한 직접 시뮬레이션 관리, 도구 호출, RAG 추천, 파이프라인 API.

---

## Request Models

### `SimulationRequest`
```json
{
  "simulation_name": "al_si_solidification (필수)",
  "alloy_system": "Al-Si (필수)",
  "composition": { "SI": 0.07 },
  "grid_size": [100, 1, 100],     // default
  "cooling_rate": 100.0,           // K/s, default
  "mpi_processes": 4               // default
}
```

### `ToolCallRequest`
```json
{
  "tool_name": "run_pfm_simulation (필수)",
  "arguments": { "key": "value" }
}
```

### `ChatRequest`
```json
{
  "message": "string (필수)",
  "max_tool_calls": 5              // default
}
```

### `PipelineRequest`
```json
{
  "request": "Al-5%Mg 합금 응고 시뮬레이션 (필수)",
  "auto_execute": true,            // default
  "wait_for_completion": false     // default
}
```

### `RecommendationRequest`
```json
{
  "alloy_system": "Al-Si (필수)",
  "description": "응고 시뮬레이션",
  "composition": { "SI": 0.07 }   // optional
}
```

---

## 엔드포인트

### Lab Server Health

#### `GET /pfm/health`

Lab Cluster 헬스체크.

**Response** `200 OK`:
```json
{ "status": "healthy", "timestamp": "2026-03-09T..." }
```

---

#### `GET /pfm/ready`

Lab Cluster readiness (시뮬레이션 수용 가능 여부).

**Response** `200 OK`:
```json
{ "status": "ready", "available_nodes": 23 }
```

---

#### `GET /pfm/test`

Lab Cluster 연결 테스트.

**Response** `200 OK`:
```json
{ "connected": true, "latency_ms": 12 }
```

---

### Simulation Management

#### `GET /pfm/simulations`

Lab Cluster의 모든 시뮬레이션 목록.

**Response** `200 OK`:
```json
{
  "simulations": [
    {
      "simulation_id": "sim_20260309_abc123",
      "status": "running",
      "progress": 45.2,
      "alloy_system": "Al-Si"
    }
  ]
}
```

---

#### `GET /pfm/simulations/{simulation_id}`

특정 시뮬레이션 상태 조회.

| Path Param | 설명 |
|------------|------|
| `simulation_id` | Snowflake ID |

**Response** `200 OK`:
```json
{
  "simulation_id": "sim_20260309_abc123",
  "status": "running",
  "progress": 45.2,
  "mpi_processes": 16,
  "node": "i003",
  "start_time": "2026-03-09T10:30:00Z"
}
```

**Error** `404`: `{ "detail": "Simulation not found" }`

---

#### `POST /pfm/simulations`

새 시뮬레이션 생성 및 Lab Cluster에 제출.

**Request**: `SimulationRequest`

**Response** `200 OK`:
```json
{
  "simulation_id": "sim_20260309_def456",
  "status": "submitted",
  "node": "i005",
  "mpi_processes": 4,
  "input_file": "AA_PFM_input.TXT"
}
```

**Error** `400`: `{ "detail": "Invalid alloy system" }`

---

#### `GET /pfm/simulations/{simulation_id}/outputs`

시뮬레이션 출력 파일 목록.

**Response** `200 OK`:
```json
{
  "simulation_id": "sim_20260309_abc123",
  "files": [
    { "name": "AA_PFM_input.TXT", "size": 4096 },
    { "name": "phase_0001.vtk", "size": 1048576 },
    { "name": "phase_0002.vtk", "size": 1048576 }
  ]
}
```

---

### Tool Calling

#### `GET /pfm/tools`

사용 가능한 LLM function calling 도구 스키마 목록.

**Response** `200 OK`:
```json
{
  "tools": [
    {
      "name": "run_pfm_simulation",
      "description": "Run a PFM simulation on Lab Cluster",
      "parameters": { "type": "object", "properties": { ... } }
    },
    {
      "name": "get_simulation_status",
      "description": "Get status of a running simulation",
      "parameters": { ... }
    }
  ]
}
```

---

#### `POST /pfm/tools/execute`

도구 직접 실행.

**Request**: `ToolCallRequest`
```json
{
  "tool_name": "get_simulation_status",
  "arguments": { "simulation_id": "sim_abc123" }
}
```

**Response** `200 OK`: 도구 실행 결과 (도구별 상이)

**Error** `400`: `{ "detail": "Unknown tool: ..." }`

---

#### `POST /pfm/chat`

LLM에게 PFM 도구를 사용한 대화형 질의. LLM이 자동으로 도구를 호출.

**Request**: `ChatRequest`
```json
{
  "message": "Al-7%Si 합금 시뮬레이션을 실행해줘",
  "max_tool_calls": 5
}
```

**Response** `200 OK`:
```json
{
  "response": "Al-7%Si 합금 시뮬레이션을 시작했습니다. ID: sim_abc123",
  "tool_calls": [
    { "tool": "run_pfm_simulation", "result": { ... } }
  ]
}
```

---

### RAG Parameter Recommendation

#### `POST /pfm/recommend`

RAG 기반 파라미터 추천. Milvus에서 유사 시뮬레이션 사례 검색.

**Request**: `RecommendationRequest`

**Response** `200 OK`:
```json
{
  "recommendations": {
    "cooling_rate": { "suggested": 100.0, "range": [10, 1000], "source": "similar_simulation" },
    "grid_size": { "suggested": [200, 1, 200], "source": "ontology" },
    "DXL": { "suggested": 1e-7, "source": "physics_rule" }
  },
  "similar_cases": [
    { "description": "Al-8%Si solidification", "score": 0.89 }
  ]
}
```

---

### Pipeline Management

#### `POST /pfm/pipeline`

자연어 시뮬레이션 파이프라인 시작. (간소화 버전, `/api/v1/pipeline/start`와 별도)

**Request**: `PipelineRequest`

**Response** `200 OK` (`wait_for_completion=true`):
```json
{
  "pipeline_id": "pipe_abc123",
  "stage": "completed",
  "simulation_id": "sim_def456",
  "parameters": { "alloy_system": "Al-Mg", ... }
}
```

**Response** `200 OK` (`wait_for_completion=false`):
```json
{
  "pipeline_id": "pipe_abc123",
  "stage": "submitted",
  "simulation_id": "sim_def456"
}
```

---

#### `GET /pfm/pipeline/{pipeline_id}`

파이프라인 상태 조회.

**Error** `404`: `{ "detail": "Pipeline not found" }`

---

#### `GET /pfm/pipelines`

모든 파이프라인 목록.

**Response** `200 OK`:
```json
{ "pipelines": [ { "pipeline_id": "...", "stage": "..." } ] }
```

---

### Quick Actions

#### `POST /pfm/quick-run`

최소 파라미터로 빠른 시뮬레이션 실행.

**Request Body** (JSON):
```json
{
  "alloy": "Al-Si (필수)",
  "composition": { "SI": 0.07 },
  "name": "my_quick_sim"
}
```

| 필드 | 타입 | 설명 |
|------|------|------|
| `alloy` | string | 합금계 (필수) |
| `composition` | object | 조성 (필수) |
| `name` | string | 이름 (optional) |

**Response** `200 OK`: 시뮬레이션 생성 결과
