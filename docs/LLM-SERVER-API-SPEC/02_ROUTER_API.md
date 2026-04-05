# 2. Router API — Chat & Session

> **파일**: `src/api/router_endpoints.py`
> **Prefix**: `/router`
> **태그**: `router`
> **인증**: 모든 엔드포인트에 `get_current_user` (JWT / API Key) 필수

채팅, PFM 파라미터 생성, RAG 쿼리, 세션 관리, 큐 통계 API.

---

## Request Models

### `ChatRequest`
```json
{
  "message": "string (1~4096자, 필수)",
  "session_id": "string | null",
  "model": "string | null",
  "max_tokens": 512,       // 1~4096
  "temperature": 0.7       // 0.0~2.0
}
```

### `PFMGenerateRequest`
```json
{
  "prompt": "string (1~2048자, 필수)",
  "session_id": "string | null"
}
```

### `RAGQueryRequest`
```json
{
  "query": "string (1~1024자, 필수)",
  "top_k": 5,              // 1~20
  "threshold": 0.7          // 0.0~1.0
}
```

### `SessionCreateRequest`
```json
{
  "preferences": { "key": "value" }  // optional
}
```

---

## Response Models

### `RequestResponse`
```json
{
  "request_id": "string",
  "status": "queued | processing | completed | processing_or_completed",
  "position": 3,            // 큐 내 위치 (optional)
  "response": "string",     // LLM 응답 (optional)
  "parameters": {},          // PFM 파라미터 (optional)
  "time_estimation": {},     // 예상 시간 (optional)
  "error": "string"          // 에러 메시지 (optional)
}
```

### `SessionResponse`
```json
{
  "session_id": "string",
  "user_id": "string",
  "created_at": "ISO 8601",
  "last_active": "ISO 8601",
  "message_count": 5
}
```

### `QueueStatsResponse`
```json
{
  "total_pending": 12,
  "by_priority": { "CRITICAL": 0, "HIGH": 2, "NORMAL": 8, "LOW": 2, "BATCH": 0 },
  "processing": 3,
  "avg_wait_time": 4.2,
  "oldest_request_age": 15.3
}
```

---

## 엔드포인트

### Chat & LLM

#### `POST /router/chat`

LLM 채팅 요청. 우선순위 큐를 통해 vLLM으로 라우팅.

| 항목 | 값 |
|------|----|
| 인증 | 필수 (JWT/API Key) |
| 우선순위 | premium 사용자: HIGH, 일반: NORMAL |
| 동기/비동기 | 동기 (결과 대기) |

**Request**: `ChatRequest`

**Response** `200 OK`: `RequestResponse`
```json
{
  "request_id": "req_abc123",
  "status": "completed",
  "response": "Al-7%Si 합금의 응고 시뮬레이션을 위해 다음 파라미터를 추천합니다..."
}
```

**Error** `500`: `{ "detail": "error message" }`

---

#### `POST /router/pfm/generate`

PFM 파라미터 동기 생성. 결과가 나올 때까지 대기.

**Request**: `PFMGenerateRequest`

**Response** `200 OK`: `RequestResponse`
```json
{
  "request_id": "req_def456",
  "status": "completed",
  "parameters": {
    "alloy_system": "Al-Si",
    "composition": { "SI": 0.07 },
    "IMORI": 200, "JMORI": 1, "KMORI": 200,
    "NPX": 4, "NPY": 1, "NPZ": 4
  }
}
```

---

#### `POST /router/pfm/generate/async`

PFM 파라미터 비동기 생성. 즉시 `request_id` 반환.

**Request**: `PFMGenerateRequest`

**Response** `200 OK`: `RequestResponse`
```json
{
  "request_id": "req_ghi789",
  "status": "queued",
  "position": 5
}
```

이후 `GET /router/request/{request_id}`로 상태 폴링.

---

#### `POST /router/rag/query`

Milvus 벡터 스토어에서 PFM 온톨로지 관련 문서 검색.

**Request**: `RAGQueryRequest`

**Response** `200 OK`:
```json
{
  "results": [
    {
      "content": "KKS 모델에서 anti-trapping 계수 AAA2는...",
      "score": 0.92,
      "metadata": { "source": "pfm_ontology", "topic": "kks_model" }
    }
  ]
}
```

---

### Request Status

#### `GET /router/request/{request_id}`

비동기 요청의 상태 및 큐 위치 조회.

| Path Param | 설명 |
|------------|------|
| `request_id` | 요청 ID |

**Response** `200 OK`: `RequestResponse`
```json
{
  "request_id": "req_ghi789",
  "status": "queued",
  "position": 3
}
```

---

### Session Management

#### `POST /router/session`

새 세션 생성.

**Request**: `SessionCreateRequest`

**Response** `200 OK`: `SessionResponse`

---

#### `GET /router/session/{session_id}`

세션 정보 조회. 본인 세션 또는 admin만 접근 가능.

**Response** `200 OK`: `SessionResponse`

**Error**:
- `404`: 세션 없음
- `403`: 접근 권한 없음

---

#### `GET /router/session/{session_id}/history`

세션 대화 기록 조회.

| Query Param | 기본값 | 설명 |
|-------------|--------|------|
| `last_n` | 10 | 최근 N개 메시지 |

**Response** `200 OK`:
```json
{
  "session_id": "sess_abc",
  "messages": [
    { "role": "user", "content": "Al-Mg 합금 시뮬레이션", "timestamp": "2026-03-09T..." },
    { "role": "assistant", "content": "...", "timestamp": "2026-03-09T..." }
  ]
}
```

---

#### `DELETE /router/session/{session_id}`

세션 삭제.

**Response** `200 OK`:
```json
{ "status": "deleted", "session_id": "sess_abc" }
```

---

#### `GET /router/sessions`

현재 사용자의 모든 세션 ID 목록.

**Response** `200 OK`:
```json
["sess_abc", "sess_def", "sess_ghi"]
```

---

### Statistics & Health

#### `GET /router/stats`

Redis 기반 우선순위 큐 통계.

**Response** `200 OK`: `QueueStatsResponse`

---

#### `GET /router/health`

라우터 및 백엔드 서비스 상태. 인증 불요.

**Response** `200 OK`: `HealthResponse`
```json
{
  "status": "healthy",
  "backends": { "vllm": true, "redis": true },
  "queue_stats": {
    "total_pending": 5,
    "by_priority": { "HIGH": 2, "NORMAL": 3 },
    "processing": 1,
    "avg_wait_time": 2.1,
    "oldest_request_age": 8.5
  }
}
```
