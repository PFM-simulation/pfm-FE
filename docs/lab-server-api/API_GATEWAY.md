# API Gateway 명세서 (port 8000)

PFM Simulation Platform의 진입점. 모든 외부 요청을 수신하여 하위 서비스(PFM Service, Trame Service)로 프록시합니다.

**Base URL:** `http://localhost:8000`

---

## 인증 및 보안

### 미들웨어 (등록 순서)

| 미들웨어 | 상태 | 설명 |
|----------|------|------|
| SecurityHeadersMiddleware | 활성 | OWASP 보안 응답 헤더 (HSTS, CSP 등) |
| RateLimitMiddleware | 비활성 | IP별 Rate Limiting (기본 100req/60s) |
| CloudflareAccessMiddleware | 비활성 | Cloudflare Access JWT 검증 |
| APIKeyMiddleware | 비활성 | 서버-서버 API Key 검증 |

### 인증 방식 (프로덕션 활성화 시)

**API Key** — 두 가지 방법 중 택1:
```
X-API-Key: <GATEWAY_API_KEY>
Authorization: Bearer <GATEWAY_API_KEY>
```

**Cloudflare Access JWT:**
```
Cf-Access-Jwt-Assertion: <jwt-token>
```

### 인증 면제 경로
`/health`, `/healthz`, `/ready`, `/docs`, `/redoc`, `/openapi.json`

### CORS 허용 Origin
- `https://cmsl.vercel.app`
- `https://cmsl.kookmin.ac.kr`
- `https://cmsl-cmsls-projects.vercel.app`
- `https://*.ngrok-free.app` (개발용)
- Regex: `https://cmsl(-[a-z0-9]+)?(-cmsls-projects)?\.vercel\.app`

### Rate Limit 응답 헤더
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1709000000
```

---

## 헬스체크

### GET /health

서비스 상태 확인. 모니터링 및 Cloudflare Tunnel 용도. 인증 불필요.

**Response** `200 OK`
```json
{
  "status": "healthy",
  "service": "PFM Simulation Gateway",
  "version": "1.0.0",
  "environment": "development",
  "timestamp": 1709000000.123
}
```

### GET /healthz

Kubernetes 스타일 헬스체크. 인증 불필요.

**Response** `200 OK`
```json
{
  "status": "ok"
}
```

### GET /ready

하위 서비스 연결 상태 확인 (Readiness Probe).

**Response** `200 OK`
```json
{
  "status": "ready",
  "services": {
    "pfm": "healthy",
    "trame": "healthy"
  }
}
```
- `status`: `"ready"` (모두 healthy) | `"degraded"` (일부 unhealthy)
- 각 서비스: `"healthy"` | `"unhealthy"` | `"unavailable"`

---

## 일반

### GET /

Gateway 루트.

**Response** `200 OK`
```json
{
  "message": "PFM Simulation Gateway",
  "status": "running",
  "version": "1.0.0",
  "docs": "/docs"
}
```

### GET /api/v1/info

API 정보 및 인증된 사용자 정보.

**Response** `200 OK`
```json
{
  "gateway_version": "1.0.0",
  "environment": "development",
  "authenticated_user": "user@example.com",
  "endpoints": {
    "simulate": "/api/v1/simulate",
    "predict": "/api/v1/predict",
    "visualize": "/api/v1/visualize"
  }
}
```

### GET /api/v1/test

Lab 서버 연결 테스트.

**Response** `200 OK`
```json
{
  "status": "success",
  "message": "Lab server connection successful!",
  "server": "PFM Simulation Gateway",
  "version": "1.0.0",
  "timestamp": 1709000000.123,
  "services": {
    "pfm": "healthy",
    "trame": "unavailable"
  }
}
```

---

## 시뮬레이션 (Convenience Endpoints)

PFM Service(8001)로 프록시하는 편의 엔드포인트.

### GET /api/v1/simulations

시뮬레이션 목록 조회. → PFM Service `GET /simulations`

**Response** `200 OK` — `SimulationListItem[]`
```json
[
  {
    "simulation_id": "uuid-string",
    "simulation_name": "AlMg_test01",
    "state": "running",
    "created_at": "2026-03-10T12:00:00Z",
    "mpi_processes": 5,
    "grid_size": [100, 1, 100],
    "output_count": 15
  }
]
```

**Response** `503 Service Unavailable`
```json
{ "detail": "PFM Service unavailable" }
```

### POST /api/v1/simulations

시뮬레이션 생성. → PFM Service `POST /simulations`

**Request Body:** `SimulationRequest` (상세는 PFM Service 명세 참조)

**Response** `200 OK` — `SimulationResponse`
```json
{
  "status": "accepted",
  "simulation_id": "uuid-string",
  "simulation_name": "AlMg_test01",
  "message": "Simulation queued for execution",
  "app_directory": "/home/intelligent/dukim2024/aluminum2024/AlMg_test01"
}
```

### GET /api/v1/simulations/{simulation_id}

시뮬레이션 상태 조회. → PFM Service `GET /simulations/{simulation_id}`

**Path Parameters:**
| 파라미터 | 타입 | 설명 |
|----------|------|------|
| simulation_id | string | 시뮬레이션 UUID |

**Response** `200 OK` — `SimulationStatus` (상세는 PFM Service 명세 참조)

### POST /api/v1/simulation/{simulation_id}/stop

시뮬레이션 중지. → PFM Service `POST /simulations/{simulation_id}/stop`

**Path Parameters:**
| 파라미터 | 타입 | 설명 |
|----------|------|------|
| simulation_id | string | 시뮬레이션 UUID |

**Request Body (optional):**
```json
{ "reason": "사용자 요청으로 중지" }
```

**Response** `200 OK`
```json
{
  "simulation_id": "uuid-string",
  "status": "cancelled",
  "message": "Simulation stopped successfully",
  "stopped_at": "2026-03-10T12:30:00Z"
}
```

---

## 프록시 라우트

### ALL /api/v1/pfm/{path}

PFM Service(8001)로 모든 요청 프록시.

- **Methods:** GET, POST, PUT, DELETE
- **Timeout:** 300초 (시뮬레이션 작업 고려)
- Query parameters, request body, Content-Type 헤더 자동 전달

**Error Responses:**
| 코드 | 설명 |
|------|------|
| 503 | PFM Service unavailable (연결 실패) |
| 504 | PFM Service timeout (300초 초과) |

### GET/POST /api/v1/trame/{path}

Trame Service(8003)로 요청 프록시.

- **Methods:** GET, POST
- **Timeout:** 60초

**Error Responses:**
| 코드 | 설명 |
|------|------|
| 503 | Trame Service unavailable |

---

## WebSocket

### WS /api/v1/ws/simulations/{simulation_id}/monitor

실시간 시뮬레이션 모니터링 WebSocket 프록시.

**동작:** 클라이언트 ↔ Gateway ↔ PFM Service (`ws://localhost:8001/ws/simulations/{simulation_id}/monitor`)

- 양방향 메시지 전달 (full duplex)
- 최대 메시지 크기: 50MB
- 한쪽 연결 끊기면 양쪽 모두 종료

**프로토콜:** PFM Service WebSocket 명세 참조

---

## 에러 응답

### 404 Not Found
```json
{
  "detail": "Endpoint not found",
  "path": "/api/v1/unknown"
}
```

### 429 Too Many Requests (Rate Limit 활성 시)
```json
{
  "detail": "Rate limit exceeded. Please try again later.",
  "retry_after": 45
}
```

### 500 Internal Server Error
```json
{ "detail": "Internal server error" }
```

---

## 환경 변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| ALLOWED_ORIGINS | cmsl.vercel.app,... | CORS 허용 Origin (쉼표 구분) |
| ENVIRONMENT | development | 환경 (production일 때 /docs 비활성) |
| GATEWAY_VERSION | 1.0.0 | API 버전 |
| PFM_SERVICE_URL | http://localhost:8001 | PFM Service URL |
| TRAME_SERVICE_URL | http://localhost:8003 | Trame Service URL |
| GATEWAY_API_KEY | your-secret-api-key-here | API Key (프로덕션 변경 필수) |
| CLOUDFLARE_TEAM_DOMAIN | pfmsim-team | Cloudflare Zero Trust 팀 도메인 |
| RATE_LIMIT_REQUESTS | 100 | 윈도우당 최대 요청 수 |
| RATE_LIMIT_WINDOW_SECONDS | 60 | Rate Limit 윈도우 (초) |
