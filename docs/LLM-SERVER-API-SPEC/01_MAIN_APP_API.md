# 1. Main App API — Health & Proxy

> **파일**: `src/api/endpoints.py`
> **포트**: 8001
> **Prefix**: 없음 (루트)

메인 FastAPI 앱의 헬스체크, 메트릭, vLLM/Trame 프록시 엔드포인트.

---

## 라우터 마운트 구조

```python
app.include_router(router_api)        # prefix="/router"
app.include_router(pfm_tools_router)  # prefix="/pfm"
app.include_router(pipeline_router)   # prefix="/api/v1"
```

## CORS 설정

| 항목 | 값 |
|------|----|
| 허용 Origin 패턴 | `cmsl.vercel.app`, `cmsl-*.vercel.app`, `localhost:3000/8001/7860` |
| 환경변수 | `CORS_ORIGIN_REGEX`, `CORS_ORIGINS` |
| Credentials | 허용 |

---

## 엔드포인트

### `GET /health`

Liveness 헬스체크. 서버 프로세스가 살아있으면 항상 200.

**Response** `200 OK`
```json
{
  "status": "ok"
}
```

---

### `GET /health/ready`

의존 서비스(vLLM, Redis, Milvus) 포함 readiness 체크.

**Response** `200 OK` / `503 Service Unavailable`
```json
{
  "ready": true,
  "checks": {
    "vllm": { "status": "healthy", "latency_ms": 45 },
    "redis": { "status": "healthy" },
    "milvus": { "status": "healthy" }
  }
}
```

---

### `GET /health/live`

Kubernetes liveness probe. 프로세스 장애 아닌 한 항상 200.

**Response** `200 OK`
```json
{
  "status": "alive"
}
```

---

### `GET /metrics`

Prometheus 포맷 메트릭 출력.

**Response** `200 OK`
- `Content-Type`: `text/plain; version=0.0.4; charset=utf-8`
- Body: Prometheus exposition format

**메트릭 종류**: 요청 수, 레이턴시 히스토그램, 토큰 수, GPU 메모리 게이지 등.

---

### `ALL /v1/{path}` — vLLM 프록시

vLLM 서버(기본 `localhost:8000`)로의 투명 프록시. SSE 스트리밍 지원.

| 항목 | 값 |
|------|----|
| Methods | GET, POST, PUT, DELETE |
| Upstream | `$VLLM_BASE_URL/v1/{path}` |
| 스트리밍 | `body.stream == true`일 때 SSE 청크 전달 |
| 타임아웃 | 스트리밍 300s, 일반 120s |

**주요 프록시 경로**:
| 클라이언트 요청 | 업스트림 | 설명 |
|----------------|----------|------|
| `GET /v1/models` | vLLM `/v1/models` | 모델 목록 |
| `POST /v1/chat/completions` | vLLM `/v1/chat/completions` | OpenAI 호환 채팅 |
| `POST /v1/completions` | vLLM `/v1/completions` | 텍스트 완성 |

**Request** (예: Chat Completions)
```json
{
  "model": "Meta-Llama-3.1-70B-Instruct-AWQ-INT4",
  "messages": [
    { "role": "user", "content": "Al-7%Si 합금 응고 시뮬레이션" }
  ],
  "stream": true,
  "max_tokens": 2048,
  "temperature": 0.3
}
```

**Response**: vLLM 응답을 그대로 전달 (SSE 또는 JSON)

---

### `ALL /trame/{path}` — Trame HTTP 프록시

Lab Cluster의 ParaView Trame 서비스로의 HTTP 프록시.

| 항목 | 값 |
|------|----|
| Methods | GET, POST, PUT, DELETE |
| Upstream | `$LAB_TRAME_SERVICE_URL/{path}` (기본 `http://172.18.0.1:18003`) |
| 타임아웃 | 30s |

---

### `WS /trame/ws/{session_id}` — Trame WebSocket 프록시

Trame 3D 시각화 인터랙션을 위한 WebSocket 양방향 프록시.

| 항목 | 값 |
|------|----|
| Upstream | `ws://172.18.0.1:18003/ws/{session_id}` |
| 프로토콜 | 텍스트 + 바이너리 메시지 양방향 전달 |

**연결 흐름**:
1. 클라이언트 → `ws://DGX:8001/trame/ws/{session_id}`
2. DGX FastAPI → `ws://LabCluster:18003/ws/{session_id}`
3. 양방향 메시지 릴레이

---

### `ALL /api/v1/sessions/{path}` — Trame 세션 API 프록시

Trame 뷰어 HTML이 사용하는 세션 API를 Lab Cluster로 프록시.

| 항목 | 값 |
|------|----|
| Methods | GET, POST, PUT, DELETE |
| Upstream | `$LAB_TRAME_SERVICE_URL/api/v1/sessions/{path}` |
| 용도 | 스크린샷, 뷰 제어 등 |

---

## 환경변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| `VLLM_BASE_URL` | `http://localhost:8000` | vLLM 서버 URL |
| `VLLM_API_KEY` | (빈 문자열) | vLLM 인증 키 |
| `LAB_TRAME_SERVICE_URL` | `http://172.18.0.1:18003` | Trame 서비스 URL |
| `CORS_ORIGIN_REGEX` | CSML Vercel + localhost | CORS 허용 Origin 패턴 |
| `CORS_ORIGINS` | (빈) | 명시적 Origin 목록 (쉼표 구분) |
| `MILVUS_HOST` | `localhost` | Milvus 호스트 |
| `MILVUS_PORT` | `19530` | Milvus 포트 |
| `REDIS_URL` | `redis://localhost:6379/0` | Redis URL |
