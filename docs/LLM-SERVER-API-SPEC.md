# LLM 서버 API 명세서 (프론트엔드 연동용)

> Base URL: `https://pfm.cmsl-kookmin.com`
> 프론트엔드(Next.js)가 직접 호출하는 모든 엔드포인트를 정의합니다.

---

## 1. 이미 구현된 API (동작 확인됨)

| 엔드포인트 | 메서드 | 상태 |
|-----------|--------|------|
| `/api/v1/health` | GET | ✅ 동작 |
| `/api/v1/pipeline/start/stream` | POST | ✅ 동작 |
| `/api/v1/pipeline/start` | POST | ✅ 동작 |
| `/api/v1/pipeline/{pipeline_id}` | GET | ✅ 동작 |
| `/api/v1/ws/pipeline/{pipeline_id}` | WebSocket | ✅ 동작 |
| `/api/v1/visualization/{session_id}/control` | POST | ✅ 동작 |

---

## 2. 새로 구현 필요한 API

---

### 2-1. `POST /api/v1/simulation/{simulation_id}/stop`

**목적**: 실행 중인 시뮬레이션을 중단한다.
**호출 시점**: 사용자가 파라미터를 수정한 후 "중단 후 재실행" 버튼을 클릭할 때.
**프론트엔드 호출 방식**: fire-and-forget (응답을 기다리지 않음)

#### Request

```http
POST /api/v1/simulation/db1a7ae5/stop
Content-Type: application/json
```

Body (선택사항):
```json
{
  "reason": "user_resubmit"
}
```

#### Response

**200 OK** — 정상 중단
```json
{
  "simulation_id": "db1a7ae5",
  "status": "cancelled",
  "message": "Simulation stopped successfully",
  "stopped_at": "2026-03-09T18:30:00Z"
}
```

**404 Not Found** — 시뮬레이션 없음
```json
{
  "error": "Simulation not found",
  "simulation_id": "db1a7ae5"
}
```

**409 Conflict** — 이미 종료됨
```json
{
  "error": "Simulation already completed",
  "simulation_id": "db1a7ae5",
  "current_status": "completed"
}
```

#### 서버 내부 동작

```
1. simulation_id로 실행 중인 시뮬레이션 조회
2. PFM 시뮬레이션 서버에 중단 요청 전달 (MPI 프로세스 kill)
3. 파이프라인 상태를 'cancelled'로 업데이트
4. 연결된 SSE/WebSocket 클라이언트에 통지:
   data: {"status": "cancelled", "message": "Simulation stopped by user"}
```

---

### 2-2. `GET /api/v1/simulation/{simulation_id}/input-file`

**목적**: 시뮬레이션 생성 시 사용된 Fortran namelist 입력 파일(AA_PFM_input.TXT) 내용을 반환한다.
**호출 시점**: 시뮬레이션이 `running` / `visualizing` / `ready` / `completed` 상태일 때 프론트엔드가 자동 호출.

#### Request

```http
GET /api/v1/simulation/db1a7ae5/input-file
```

#### Response

**200 OK**
```json
{
  "simulation_id": "db1a7ae5",
  "filename": "AA_PFM_input.TXT",
  "input_file_content": "&AA_PFM_INPUT\n  ALLOY = 'AlSi'\n  CSOL(1) = 0.07\n  NX = 500\n  NY = 1\n  NZ = 500\n  ...\n/\n",
  "created_at": "2026-03-09T18:25:00Z"
}
```

**404 Not Found** — 시뮬레이션 또는 입력 파일 없음
```json
{
  "error": "Input file not found",
  "simulation_id": "db1a7ae5"
}
```

#### 참고

- 이 값은 SSE 스트리밍 중 `input_file_content` 필드로도 전달 가능
- SSE에서 전달되지 않았을 때 프론트엔드가 이 API로 fallback 조회함
- 따라서 **SSE 이벤트에 `input_file_content`를 포함시키는 것이 더 효율적** (별도 API 호출 불필요)

---

### 2-3. `GET /api/v1/simulation/{simulation_id}/input-file/download`

**목적**: 입력 파일을 텍스트 파일로 직접 다운로드한다.
**호출 시점**: 사용자가 입력파일 카드의 다운로드 아이콘 클릭 시 `window.open()`으로 호출.

#### Request

```http
GET /api/v1/simulation/db1a7ae5/input-file/download
```

#### Response

**200 OK** — 파일 다운로드
```http
Content-Type: text/plain; charset=utf-8
Content-Disposition: attachment; filename="AA_PFM_input.TXT"

&AA_PFM_INPUT
  ALLOY = 'AlSi'
  CSOL(1) = 0.07
  NX = 500
  NY = 1
  NZ = 500
  ...
/
```

**404 Not Found**
```json
{
  "error": "Input file not found",
  "simulation_id": "db1a7ae5"
}
```

---

### 2-4. `POST /api/v1/pipeline/continue/stream`

**목적**: `needs_clarification` 상태에서 사용자의 추가 정보를 받아 파이프라인을 재개한다.
**호출 시점**: LLM이 파라미터 해석 중 추가 정보가 필요하다고 판단했을 때, 사용자가 응답을 입력하면 호출.

#### Request

```http
POST /api/v1/pipeline/continue/stream
Content-Type: application/json
```

```json
{
  "conversation_id": "conv_abc123",
  "user_response": "냉각속도는 10 K/s로 하고, 등축정 조직을 원합니다"
}
```

#### Response

SSE 스트리밍 (기존 `/pipeline/start/stream`과 동일한 형식):

```
data: {"status": "parsing", "message": "AI가 추가 정보를 반영하여 분석 중..."}

data: {"status": "recommending", "message": "최적 파라미터를 추천 중...", "parsed_request": {...}}

data: {"status": "creating", "simulation_id": "new_sim_id", ...}

...이하 기존 SSE 흐름과 동일...

data: [DONE]
```

#### `needs_clarification` SSE 이벤트 형식

LLM이 추가 정보를 요청할 때 보내는 SSE 이벤트:

```
data: {
  "status": "needs_clarification",
  "conversation_id": "conv_abc123",
  "clarification_questions": [
    "냉각속도를 지정해 주세요 (예: 5 K/s, 10 K/s)",
    "어떤 조직 형태를 원하시나요? (등축정, 주상정, 혼합)"
  ],
  "partial_parsed": {
    "alloy_system": "Al-Si",
    "composition": {"SI": 0.07}
  }
}
```

프론트엔드는 이 이벤트를 받으면:
1. SSE 처리를 중단
2. `clarification_questions`를 채팅에 표시
3. 사용자 입력을 받아 `/pipeline/continue/stream` 호출

---

## 3. SSE 이벤트 필드 전체 정의

`/api/v1/pipeline/start/stream` 및 `/api/v1/pipeline/continue/stream`에서 전송하는 SSE 이벤트의 전체 필드:

```typescript
interface SSEEvent {
  // 필수
  status: 'parsing' | 'needs_clarification' | 'recommending' | 'creating'
        | 'queued' | 'running' | 'visualizing' | 'ready' | 'completed' | 'failed';
  message: string;                    // 사람이 읽을 수 있는 상태 메시지

  // 파이프라인 식별
  pipeline_id?: string;               // 파이프라인 고유 ID

  // LLM 분석 결과 (recommending 단계)
  parsed_request?: {
    alloy_system: string;             // "Al-Si"
    composition: Record<string, number>; // {"SI": 0.07}
    grid_size: [number, number, number]; // [500, 1, 500]
    cooling_rate: number;             // 5.0 (K/s)
    temperature_gradient: number;     // 5000.0 (K/m)
    mpi_processes: number;            // 25
    simulation_name: string;          // "Al_Si_7_percent_equiaxial"
  };

  // 시뮬레이션 생성 (creating 단계)
  simulation_id?: string;             // "db1a7ae5"
  simulation_name?: string;           // "Al_Si_7_percent_equiaxial_simulation_abc123"
  input_file_content?: string;        // ★ Fortran namelist 전체 내용

  // 실행 진행률 (running 단계)
  progress?: number;                  // 0~100
  simulation_status?: string;         // "running" | "completed" | "failed"

  // 시각화 (visualizing/ready 단계)
  viewer_url?: string;                // Trame 뷰어 URL
  visualization_session_id?: string;  // 시각화 세션 ID
  fields_available?: string[];        // ["SI", "TEMP", "iP1"]
  total_timesteps?: number;           // 100

  // needs_clarification 전용
  conversation_id?: string;           // 대화 ID (continue에 사용)
  clarification_questions?: string[]; // 추가 질문 목록
  partial_parsed?: object;            // 부분 파싱된 파라미터

  // 이벤트 로그
  events?: Array<{
    timestamp: string;
    status: string;
    message: string;
    data?: any;
  }>;

  // 완료/오류
  report?: string;                    // 최종 보고서
  error?: string;                     // 오류 메시지
}
```

---

## 4. 구현 우선순위

| 순위 | API | 이유 |
|------|-----|------|
| 🔴 1 | `POST .../stop` | 재실행 기능의 핵심. 없으면 이전 시뮬레이션이 서버 자원 계속 점유 |
| 🔴 2 | SSE에 `input_file_content` 포함 | 가장 간단. creating 단계에서 필드 하나만 추가하면 됨 |
| 🟡 3 | `GET .../input-file` | SSE에 포함시키면 fallback용. 우선순위 낮음 |
| 🟡 4 | `GET .../input-file/download` | `input-file` 구현 후 Content-Disposition 헤더만 추가 |
| 🟢 5 | `POST .../continue/stream` | needs_clarification 흐름. 기본 시뮬레이션 동작에는 불필요 |

---

## 5. 프론트엔드 호출 흐름 요약

```
[일반 시뮬레이션]
사용자 입력 → POST /pipeline/start/stream → SSE 스트리밍 → 완료

[파라미터 수정 후 재실행]
편집 버튼 → 파라미터 수정 → "중단 후 재실행" 클릭
  → POST /simulation/{id}/stop (fire-and-forget)
  → 프론트엔드 SSE abort
  → 100ms 대기
  → POST /pipeline/start/stream (수정된 파라미터를 자연어 프롬프트로 변환)
  → 새 SSE 스트리밍 → 완료

[추가 정보 요청 흐름]
POST /pipeline/start/stream → SSE: needs_clarification
  → 프론트엔드가 질문 표시
  → 사용자 응답
  → POST /pipeline/continue/stream → SSE 스트리밍 → 완료
```
