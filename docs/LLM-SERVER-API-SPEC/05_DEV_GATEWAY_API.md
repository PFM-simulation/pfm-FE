# 5. Dev Gateway API

> **파일**: `src/dev_gateway/app.py` + `src/dev_gateway/routes/`
> **포트**: 8003
> **인증**: `X-API-Key` 헤더 (환경변수 `DEV_API_KEY`)

개발/테스트용 통합 게이트웨이. vLLM 프록시 + Lab Cluster 프록시를 단일 포트로 제공.

---

## Cluster Mode 시스템

환경변수 `DEV_CLUSTER_MODE`로 Lab Cluster 접근 방식을 제어.

| 모드 | 설명 |
|------|------|
| `remote` | Lab Cluster에 실제 연결 (SSH 터널 필요) |
| `off` | `/cluster/*` 요청 차단 (503 반환) |
| `replay` | fixture 파일 기반 목업 응답 |

`/cluster/*` 이외 경로 (vLLM 프록시 등)는 모드에 무관하게 항상 동작.

---

## 엔드포인트

### Health

#### `GET /health`

게이트웨이 전체 상태 + 모든 업스트림 서비스 헬스체크. 인증 불요.

**Response** `200 OK`:
```json
{
  "status": "ok",
  "cluster_mode": "remote",
  "services": {
    "vllm": "healthy",
    "lab_gateway": "healthy",
    "lab_pfm": "healthy",
    "lab_trame": "healthy"
  }
}
```

**`cluster_mode: off`일 때**:
```json
{
  "status": "ok",
  "cluster_mode": "off",
  "services": {
    "vllm": "healthy",
    "lab_gateway": "disabled",
    "lab_pfm": "disabled",
    "lab_trame": "disabled"
  }
}
```

**`cluster_mode: replay`일 때**:
```json
{
  "status": "ok",
  "cluster_mode": "replay",
  "services": {
    "vllm": "healthy",
    "lab_gateway": "replay",
    "lab_pfm": "replay",
    "lab_trame": "replay"
  }
}
```

---

### vLLM Proxy (인증 필수)

> **파일**: `src/dev_gateway/routes/vllm.py`
> **Prefix**: 없음
> **Upstream**: `$VLLM_BASE_URL` (기본 `http://localhost:8000`)

#### `GET /v1/models`

vLLM 모델 목록 조회.

**Headers**: `X-API-Key: <DEV_API_KEY>`

**Response** `200 OK`:
```json
{
  "data": [
    {
      "id": "Meta-Llama-3.1-70B-Instruct-AWQ-INT4",
      "object": "model",
      "owned_by": "meta"
    }
  ]
}
```

---

#### `POST /v1/chat/completions`

OpenAI 호환 채팅 완성.

**Headers**: `X-API-Key: <DEV_API_KEY>`

**Request**:
```json
{
  "model": "Meta-Llama-3.1-70B-Instruct-AWQ-INT4",
  "messages": [
    { "role": "system", "content": "You are a PFM expert." },
    { "role": "user", "content": "Al-Si 합금의 응고 특성 설명" }
  ],
  "max_tokens": 1024,
  "temperature": 0.3,
  "stream": false
}
```

**Response** `200 OK`: OpenAI ChatCompletion 형식

---

#### `POST /v1/completions`

텍스트 완성.

**Headers**: `X-API-Key: <DEV_API_KEY>`

**Request**:
```json
{
  "model": "Meta-Llama-3.1-70B-Instruct-AWQ-INT4",
  "prompt": "The solidification of Al-Si alloy",
  "max_tokens": 256
}
```

**Response** `200 OK`: OpenAI Completion 형식

---

### Lab Cluster Gateway Proxy (인증 필수)

> **파일**: `src/dev_gateway/routes/lab_gateway.py`
> **Prefix**: `/cluster/gateway`
> **Upstream**: Lab Cluster Gateway 서비스 (기본 `http://localhost:18000`)

#### `ALL /cluster/gateway/{path}`

Lab Cluster Gateway 서비스로의 와일드카드 프록시.

| 항목 | 값 |
|------|----|
| Methods | GET, POST, PUT, DELETE |
| 인증 | `X-API-Key` 필수 |
| Cluster Mode | `remote`일 때만 동작 |

**주요 프록시 경로 예시**:
| 클라이언트 | 업스트림 |
|-----------|----------|
| `GET /cluster/gateway/health` | Lab Gateway `/health` |
| `GET /cluster/gateway/nodes` | Lab Gateway `/nodes` |
| `POST /cluster/gateway/simulations` | Lab Gateway `/simulations` |

**Error** (`cluster_mode=off`):
```json
{ "detail": "Lab Cluster access disabled (DEV_CLUSTER_MODE=off)" }
```
Status: `503`

---

### Lab Cluster PFM Proxy (인증 필수)

> **파일**: `src/dev_gateway/routes/lab_pfm.py`
> **Prefix**: `/cluster/pfm`
> **Upstream**: Lab Cluster PFM 서비스 (기본 `http://localhost:18001`)

#### `ALL /cluster/pfm/{path}`

Lab Cluster PFM 서비스로의 와일드카드 프록시.

| 항목 | 값 |
|------|----|
| Methods | GET, POST, PUT, DELETE |
| 인증 | `X-API-Key` 필수 |
| 타임아웃 | 120s |

**주요 프록시 경로 예시**:
| 클라이언트 | 업스트림 |
|-----------|----------|
| `GET /cluster/pfm/simulations` | PFM Service `/simulations` |
| `POST /cluster/pfm/submit` | PFM Service `/submit` |
| `GET /cluster/pfm/status/{id}` | PFM Service `/status/{id}` |

---

### Lab Cluster Trame Proxy (인증 필수)

> **파일**: `src/dev_gateway/routes/lab_trame.py`
> **Prefix**: `/cluster/trame`
> **Upstream**: Lab Cluster Trame 서비스 (기본 `http://localhost:18003`)

#### `ALL /cluster/trame/{path}`

Trame HTTP 프록시.

| 항목 | 값 |
|------|----|
| Methods | GET, POST, PUT, DELETE |
| 인증 | `X-API-Key` 필수 |
| 타임아웃 | 60s |

---

#### `WS /cluster/trame/ws/{session_id}`

Trame WebSocket 프록시. 3D 시각화 인터랙션용.

| 항목 | 값 |
|------|----|
| 인증 | WebSocket 토큰 (`require_ws_token`) |
| Upstream | `ws://<trame_base>/ws/{session_id}` |
| 프로토콜 | 양방향 메시지 릴레이 |

---

## 인증

모든 엔드포인트 (health 제외)는 `X-API-Key` 헤더가 필요.

```
X-API-Key: <DEV_API_KEY>
```

WebSocket은 연결 시 토큰 검증 (`require_ws_token`).

**Error** `401 Unauthorized`:
```json
{ "detail": "Invalid API key" }
```

---

## 환경변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| `DEV_API_KEY` | (필수) | 게이트웨이 인증 키 |
| `DEV_CLUSTER_MODE` | `remote` | Cluster 모드 (remote/off/replay) |
| `VLLM_BASE_URL` | `http://localhost:8000` | vLLM 서버 URL |
| `VLLM_API_KEY` | (빈 문자열) | vLLM 인증 키 |
| `LAB_GATEWAY_URL` | `http://localhost:18000` | Lab Gateway URL |
| `LAB_PFM_URL` | `http://localhost:18001` | Lab PFM Service URL |
| `LAB_TRAME_URL` | `http://localhost:18003` | Lab Trame Service URL |

---

## 주요 차이점: Main App (8001) vs Dev Gateway (8003)

| 항목 | Main App (8001) | Dev Gateway (8003) |
|------|-----------------|-------------------|
| 용도 | 프로덕션 API 서버 | 개발/테스트용 게이트웨이 |
| vLLM 프록시 | `/v1/*` (인증 없음) | `/v1/*` (API Key 필수) |
| Lab Cluster | 내부 클라이언트 사용 | `/cluster/*` 직접 프록시 |
| Cluster Mode | 항상 활성 | off/remote/replay 전환 가능 |
| 파이프라인 | `/api/v1/pipeline/*` | 없음 (Main App 위임) |
| 시각화 관리 | `/api/v1/visualization/*` | Trame 프록시만 |
