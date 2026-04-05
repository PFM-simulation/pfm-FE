# 4. Pipeline API — Pipeline & Visualization

> **파일**: `src/tools/pipeline_endpoints.py`
> **Prefix**: `/api/v1`
> **태그**: `PFM Pipeline`
> **인증**: 없음 (추후 추가 예정)

End-to-end 파이프라인(자연어 → 파라미터 → 시뮬레이션 → 시각화), 시각화 세션 관리,
WebSocket 실시간 업데이트, 인풋파일 조회/다운로드 API.

---

## Request Models

### `PipelineStartRequest`
```json
{
  "prompt": "Al-7%Si 합금 응고 시뮬레이션 (필수)",
  "auto_visualize": true,          // 완료 시 Trame 자동 생성
  "wait_for_completion": false,    // 시뮬레이션 완료 대기 여부
  "auto_execute": true,            // 파이프라인 자동 실행 여부 (false 시 승인 대기 상태 awaiting_approval 로 정지, 후속 execute 호출 필요)
  "timeout": 3600.0                // 최대 대기 시간(초)
}
```

### `PipelineContinueRequest`
```json
{
  "conversation_id": "conv_abc1234567 (필수)",
  "user_response": "Al-Si 합금, Si 7% (필수)"
}
```

### `VisualizationRequest`
```json
{
  "simulation_id": "sim_abc123 (필수)",
  "field": "phase",               // phase, temperature, concentration 등
  "colormap": "coolwarm",
  "view_angle": "xy"              // xy, xz, yz, 3d
}
```

### `VisualizationControlRequest`
```json
{
  "field": "temperature",          // optional
  "colormap": "viridis",           // optional
  "view_angle": "3d",              // optional
  "timestep": 50                   // optional
}
```

### `QuickRunRequest`
```json
{
  "alloy_system": "Al-Si (필수)",
  "composition": { "SI": 0.07 },
  "name": "my_sim",               // optional
  "grid_size": [100, 1, 100],
  "cooling_rate": 100.0
}
```

---

## Pipeline Endpoints

### `POST /api/v1/pipeline/start`

자연어 프롬프트로 전체 파이프라인 시작.

**파이프라인 단계**:
1. LLM 파싱 (자연어 → 구조화된 파라미터)
2. RAG 추천 (유사 사례 기반 파라미터 보강)
3. 파라미터 생성 (Simulation 객체 + AA_PFM_input.TXT)
4. Lab Cluster 제출 (MPI 시뮬레이션)
5. 진행 모니터링 (10초 간격 폴링)
6. Trame 시각화 생성 (auto_visualize=true)

**Request**: `PipelineStartRequest`

**Response** `200 OK` (`wait_for_completion=false`):
```json
{
  "pipeline_id": "pipe_20260309_abc123",
  "status": "submitted",
  "message": "Pipeline started. Use WebSocket or polling to monitor progress.",
  "websocket_url": "/api/v1/ws/pipeline/pipe_20260309_abc123"
}
```

**Response** `200 OK` (`wait_for_completion=true`):
```json
{
  "pipeline_id": "pipe_20260309_abc123",
  "status": "ready",
  "simulation_id": "sim_def456",
  "simulation_status": "completed",
  "viewer_url": "/trame/viewer/sess_xyz",
  "input_file": "AA_PFM_input.TXT",
  "parameters": { "alloy_system": "Al-Si", ... },
  "report": { "total_time": 120.5, "events": [...] }
}
```

---

### `POST /api/v1/pipeline/start/stream`

SSE(Server-Sent Events) 스트리밍으로 파이프라인 실시간 진행 수신.

**Request**: `PipelineStartRequest`

**Response** `200 OK` (`text/event-stream`):
```
data: {"status": "parsing", "message": "자연어 파싱 중..."}

data: {"status": "generating", "message": "파라미터 생성 중..."}

data: {"status": "submitting", "simulation_id": "sim_abc123"}

data: {"status": "needs_clarification", "conversation_id": "conv_abc1234567", "clarification_questions": ["어떤 합금계를 시뮬레이션하시겠습니까?", "용질 원소의 조성(wt%)을 알려주세요."], "partial_parsed": {"simulation_name": "sim_..."}}

data: {"status": "running", "progress": 25.0}

data: {"status": "running", "progress": 50.0}

data: {"status": "completed", "viewer_url": "/trame/viewer/sess_xyz"}
```

**`needs_clarification` 응답 시**: `conversation_id`를 사용해 `/api/v1/pipeline/continue/stream`으로 후속 입력.

---

### `POST /api/v1/pipeline/continue/stream`

추가 정보 입력 후 파이프라인 계속. (multi-turn clarification)

**Request**: `PipelineContinueRequest`

**Response** `200 OK` (`text/event-stream`): `start/stream`과 동일 형식

**Error** `404`: `{ "detail": "대화 세션이 만료되었습니다. 다시 입력해주세요." }`

**Clarification 흐름**:
```
1. POST /api/v1/pipeline/start/stream
   → data: {"status": "needs_clarification", "conversation_id": "conv_xxx", "clarification_questions": [...]}

2. POST /api/v1/pipeline/continue/stream
   { "conversation_id": "conv_xxx", "user_response": "Al-Si 합금, Si 7%" }
   → data: {"status": "generating", ...}
   → data: {"status": "completed", ...}
```

**제약**: 최대 3턴 (turn_count < 3). 대화 세션 TTL: 5분.

---

### `GET /api/v1/pipeline/{pipeline_id}`

파이프라인 상태 조회. 최신 시뮬레이션 상태도 함께 갱신.

**Response** `200 OK`:
```json
{
  "pipeline_id": "pipe_abc123",
  "status": "running",
  "simulation_id": "sim_def456",
  "simulation_status": "running",
  "progress": 45.2,
  "viewer_url": null,
  "created_at": "2026-03-09T10:30:00Z",
  "updated_at": "2026-03-09T10:35:00Z"
}
```

**Error** `404`: `{ "detail": "Pipeline not found: ..." }`

---

### `GET /api/v1/pipelines`

모든 파이프라인 목록.

**Response** `200 OK`:
```json
{
  "pipelines": [
    { "pipeline_id": "...", "status": "completed", "simulation_id": "..." }
  ]
}
```

---

### `DELETE /api/v1/pipeline/{pipeline_id}`

실행 중인 파이프라인 취소.

**Response** `200 OK`:
```json
{ "status": "cancelled", "pipeline_id": "pipe_abc123" }
```

**Error** `404`: `{ "detail": "Pipeline not found: ..." }`

---

## Simulation History

### `GET /api/v1/simulation-history`

JSONL 로그에서 시뮬레이션 이력 조회. 페이지네이션 및 필터 지원.

| Query Param | 타입 | 기본값 | 설명 |
|-------------|------|--------|------|
| `offset` | int | 0 | 페이지 오프셋 |
| `limit` | int | 50 | 페이지 크기 (1~200) |
| `status` | string | null | 상태 필터 |
| `keyword` | string | null | 프롬프트 키워드 검색 |
| `date_from` | string | null | 시작일 (ISO 8601) |
| `date_to` | string | null | 종료일 (ISO 8601) |

**Response** `200 OK`:
```json
{
  "total": 150,
  "offset": 0,
  "limit": 50,
  "records": [
    {
      "simulation_id": "sim_abc123",
      "prompt": "Al-7%Si 응고",
      "status": "completed",
      "created_at": "2026-03-09T...",
      "parameters": { ... }
    }
  ]
}
```

---

## Visualization Endpoints

### `POST /api/v1/visualization/create`

ParaView Trame 시각화 세션 생성.

**Request**: `VisualizationRequest`

**Response** `200 OK`:
```json
{
  "session_id": "sess_xyz789",
  "viewer_url": "/trame/viewer/sess_xyz789",
  "websocket_url": "/api/v1/ws/trame/sess_xyz789",
  "status": "active",
  "fields_available": ["phase", "temperature", "concentration"]
}
```

---

### `GET /api/v1/visualization/{session_id}`

시각화 세션 상태 조회.

**Response** `200 OK`:
```json
{
  "session_id": "sess_xyz789",
  "simulation_id": "sim_abc123",
  "status": "active",
  "websocket_url": "ws://...",
  "viewer_url": "/trame/viewer/sess_xyz789",
  "fields_available": ["phase", "temperature"],
  "current_timestep": 50,
  "total_timesteps": 200
}
```

**Error** `404`: `{ "detail": "Session not found: ..." }`

---

### `POST /api/v1/visualization/{session_id}/control`

시각화 설정 변경 (필드, 컬러맵, 시점, 타임스텝).

**Request**: `VisualizationControlRequest`

**Response** `200 OK`:
```json
{
  "session_id": "sess_xyz789",
  "updated": {
    "field": { "status": "ok", "value": "temperature" },
    "colormap": { "status": "ok", "value": "viridis" }
  }
}
```

---

### `GET /api/v1/visualization/{session_id}/screenshot`

현재 시각화 상태의 스크린샷 캡처.

| Query Param | 기본값 | 범위 | 설명 |
|-------------|--------|------|------|
| `width` | 1920 | 100~4096 | 이미지 너비 (px) |
| `height` | 1080 | 100~4096 | 이미지 높이 (px) |
| `format` | png | png, jpg | 이미지 포맷 |

**Response** `200 OK`:
- `Content-Type`: `image/png` 또는 `image/jpg`
- Body: 바이너리 이미지 데이터

**Error** `500`: `{ "detail": "Failed to capture screenshot" }`

---

### `GET /api/v1/visualization/{session_id}/animation`

시뮬레이션 타임스텝 애니메이션 생성.

| Query Param | 기본값 | 범위 | 설명 |
|-------------|--------|------|------|
| `start_timestep` | 0 | ≥ 0 | 시작 타임스텝 |
| `end_timestep` | null | | 종료 타임스텝 (null=마지막) |
| `fps` | 10 | 1~30 | 프레임 레이트 |
| `format` | mp4 | mp4, gif | 동영상 포맷 |

**Response** `200 OK`:
- `Content-Type`: `video/mp4` 또는 `image/gif`
- Body: 바이너리 미디어 데이터

---

### `GET /api/v1/visualizations`

모든 활성 시각화 세션 목록.

**Response** `200 OK`:
```json
{
  "sessions": [
    {
      "session_id": "sess_xyz789",
      "simulation_id": "sim_abc123",
      "status": "active",
      "viewer_url": "/trame/viewer/sess_xyz789",
      "created_at": "2026-03-09T..."
    }
  ]
}
```

---

### `DELETE /api/v1/visualization/{session_id}`

시각화 세션 종료.

**Response** `200 OK`:
```json
{ "status": "closed", "session_id": "sess_xyz789" }
```

---

## Quick Run

### `POST /api/v1/quick-run`

LLM 파싱 없이 직접 파라미터로 시뮬레이션 실행.

**Request**: `QuickRunRequest`

**Response** `200 OK`: 시뮬레이션 생성 결과

**Error** `400`: `{ "detail": "Invalid parameters" }`

---

## Input File Endpoints

### `GET /api/v1/simulation/{simulation_id}/input-file`

생성된 AA_PFM_input.TXT 내용 + 메타데이터 조회.

**Response** `200 OK`:
```json
{
  "simulation_id": "sim_abc123",
  "filename": "AA_PFM_input.TXT",
  "content": "ISEED = 12345\nIMORI = 200\nJMORI = 1\n...",
  "metadata": {
    "alloy_system": "Al-Si",
    "composition": { "SI": 0.07 },
    "created_at": "2026-03-09T..."
  },
  "summary": "Al-Si alloy solidification, 2D 200x200 grid..."
}
```

**Error**:
- `400`: `{ "detail": "Invalid simulation ID" }` (path traversal 시도)
- `404`: `{ "detail": "File not found" }`

**보안**: path traversal 방지 (`/`, `\`, `..` 차단, resolve() 검증)

---

### `GET /api/v1/simulation/{simulation_id}/input-file/download`

AA_PFM_input.TXT 파일 다운로드.

**Response** `200 OK`:
- `Content-Type`: `text/plain`
- `Content-Disposition`: `attachment; filename="AA_PFM_input.TXT"`
- Body: 파일 내용

---

## Health Endpoints

### `GET /api/v1/health`

Lab Cluster + Trame + Orchestrator 전체 헬스체크.

**Response** `200 OK`:
```json
{
  "status": "healthy",
  "services": {
    "lab_cluster": { "status": "ok" },
    "trame": { "status": "healthy" },
    "orchestrator": "healthy"
  }
}
```

---

### `GET /api/v1/ready`

파이프라인 처리 준비 상태 확인.

**Response** `200 OK`:
```json
{
  "ready": true,
  "lab_cluster": { "status": "ready" },
  "trame_ready": true
}
```

---

## WebSocket Endpoints

### `WS /api/v1/ws/pipeline/{pipeline_id}`

특정 파이프라인의 실시간 상태 업데이트 수신.

**메시지 형식** (서버 → 클라이언트):
```json
{
  "pipeline_id": "pipe_abc123",
  "status": "running",
  "progress": 45.2,
  "simulation_status": "running",
  "message": "시뮬레이션 진행 중..."
}
```

---

### `WS /api/v1/ws/pipelines`

모든 파이프라인의 업데이트를 수신하는 브로드캐스트 채널.

---

### `WS /api/v1/ws/trame/{session_id}`

Trame 시각화 인터랙티브 WebSocket. Lab Cluster Trame 서비스로 프록시.

---

### `WS /api/v1/ws/simulation/{simulation_id}/frames`

시뮬레이션 프레임 스트리밍. 해당 시뮬레이션의 활성 Trame 세션을 자동으로 찾아 프록시.

**Error**: `1008 Policy Violation` — 활성 시각화 세션 없음

---

### `GET /api/v1/ws/stats`

WebSocket 연결 통계 조회.

**Response** `200 OK`:
```json
{
  "active_connections": 5,
  "pipeline_subscriptions": 3,
  "trame_proxies": 2
}
```

---

## 환경변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| `PFM_OUTPUT_DIR` | `/home/intelligent04/server/outputs` | 시뮬레이션 출력 기본 디렉토리 |
