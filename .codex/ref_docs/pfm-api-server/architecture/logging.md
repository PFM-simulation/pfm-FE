# Logging

## 목적

API 서버 로그는 Grafana/Loki에서 요청 흐름, 외부 연동, WebSocket 이벤트를 같은 기준으로 검색할 수 있도록 JSON 구조화 로그로 기록한다.
모든 로그는 기존 JSON 라인 형식을 유지하며 검색용 `tag` 필드를 포함한다.

## 공통 필드

- `timestamp`: UTC ISO 8601 로그 생성 시각
- `level`: 로그 레벨
- `tag`: 검색용 태그. 단일 문자열 또는 문자열 배열
- `logger`: Python logger 이름
- `message`: 로그 메시지
- `request_id`: 요청 단위 식별자
- `trace_id`: trace 식별자
- `method`: HTTP method 또는 `WEBSOCKET`
- `path`: API path 또는 업스트림 endpoint path
- `status_code`: HTTP status 또는 WebSocket handshake status
- `duration_ms`: 처리 시간 밀리초
- `client_ip`: 클라이언트 IP

## HTTP 요청/응답 필드

- `direction`: `inbound` 또는 `outbound`
- `source`: `frontend`, `api_server`, `llm`, `labserver`
- `target`: `api_server`, `frontend`, `llm`, `labserver`
- `query_params`: 마스킹된 query parameter
- `headers`: 마스킹된 HTTP header
- `body`: 마스킹 및 크기 제한이 적용된 body
- `content_type`: 요청 또는 응답 content type
- `body_size_bytes`: 원본 body 크기
- `truncated`: body가 `LOG_BODY_MAX_BYTES`를 넘어 잘렸는지 여부
- `chunk_count`: streaming 또는 chunked body 메시지 수

## 로그 레벨 기준

- 정상 응답과 4xx 애플리케이션 검증/권한 오류의 완료 로그는 `INFO` 레벨로 기록한다.
- 5xx 서버 오류 응답의 완료 로그는 예외가 미들웨어까지 전파되지 않아도 `ERROR` 레벨로 기록한다.
- 요청 처리 중 예외가 전파되면 `application request failed` 를 `ERROR` 레벨로 기록한다.

## LLM proxy 추적과 오류 필드

- API 서버의 현재 `request_id` 는 LLM proxy 요청의 `X-Request-ID` 로 전달한다. 로컬 요청 ID가 없으면 API 서버가 임의 생성하지 않고 proxy가 생성한다.
- LLM proxy 요청 payload에 계약 밖 top-level 필드가 감지되면 값은 기록하지 않고 `removed_field_names` 에 필드명만 남긴 뒤 실제 outbound body에서 제거한다.
- proxy/worker 4xx·5xx 구조화 오류는 `upstream_status`, `upstream_error_code`, `upstream_error_detail_count`, `upstream_error_fields` 로 기록하고, body에 `requestId`가 제공된 경우 `upstream_request_id`도 기록한다. proxy 자체 오류처럼 body에 요청 ID가 없으면 공통 `request_id`와 upstream 응답 header 로그로 추적한다.
- worker/proxy 오류의 대표·세부 `message` 원문은 이 보조 metadata에 중복 기록하지 않는다. HTTP payload 로그가 활성화된 경우에도 기존 민감정보 마스킹과 body 크기 제한을 적용한다.
- HTTP 200 worker 연결 실패 fallback은 정상 파라미터 응답과 분리하며 요청 `parameter`를 cache 저장 후보로 기록하지 않는다.

## Tag 목록

- `health_check`: `/health`, `/healthz`, `/ready`, `/api/v1/system/health`, `/api/v1/system/ready` 계열
- `openapi`: `/openapi.json`, `/docs`, `/redoc` 계열. 실제 FastAPI 문서 route는 비활성화되어 있으며, 남아 있는 외부 polling 요청을 식별하기 위한 tag다.
- `frontend_inbound`: 프론트엔드에서 API 서버로 들어온 일반 HTTP 요청
- `llm_outbound`: API 서버에서 LLM proxy 로 나가는 HTTP 요청
- `llm_inbound`: LLM proxy 응답 처리
- `labserver_outbound`: API 서버에서 Lab Server 또는 Trame으로 나가는 요청
- `labserver_inbound`: Lab Server 또는 Trame 응답 처리
- `websocket`: 모든 WebSocket 로그
- `websocket_connect`: WebSocket 연결 시작 또는 handshake 성공
- `websocket_disconnect`: WebSocket 종료
- `websocket_message`: WebSocket 메시지 송수신
- `websocket_error`: WebSocket 예외 또는 실패
- `monitor websocket error payload send failed`: 모니터링 WebSocket 클라이언트에 오류 payload 전송이 실패했을 때 남기는 warning 로그. 이후 close 처리는 계속 수행한다.
- `websocket_stream`: WebSocket streaming 메타 로그
- `websocket_simulation`: 시뮬레이션 식별자가 포함된 WebSocket 로그
- `websocket_monitor`: 실행 모니터링 WebSocket 로그
- `error`: 예외 또는 실패 응답
- `simulation`: 시뮬레이션, 실행 작업, 결과, 시각화 도메인 요청
- `auth`: 인증/인가 요청

## Silent Access Log Path Prefixes

정상 응답 기준으로 아래 path prefix 는 `application request started`,
`application request completed`, `http inbound request`, `http inbound response`
로그를 남기지 않는다. 라우팅과 응답 처리는 그대로 수행하며, 요청 처리 중 예외가
발생하면 `application request failed` 에러 로그는 기존처럼 기록한다.

- `/health`
- `/healthz`
- `/ready`
- `/api/v1/health`
- `/api/v1/ready`
- `/api/v1/system/health`
- `/api/v1/system/ready`
- `/openapi.json`
- `/docs`
- `/redoc`
- `/favicon.ico`

하위 경로도 같은 규칙을 따른다. 예를 들어 `/docs/oauth2-redirect`,
`/health/`, `/health/live`, `/health/ready` 는 정상 처리 시 silent 대상이다.
컨테이너와 README의 uvicorn 실행 예시는 `--no-access-log` 를 사용해 uvicorn
access log 도 별도로 출력하지 않는다.

## Grafana/Loki 검색 예시

전체 API 요청:

```logql
{app="pfm-llm-server"} | json | tag =~ ".*frontend_inbound.*"
```

health check 제외:

```logql
{app="pfm-llm-server"} | json | tag !~ ".*health_check.*"
```

health check와 OpenAPI 접근 모두 제외:

```logql
{app="pfm-llm-server"} | json | tag !~ ".*health_check.*" | tag !~ ".*openapi.*"
```

LLM outbound 실패:

```logql
{app="pfm-llm-server"} | json | tag =~ ".*llm_outbound.*" | tag =~ ".*error.*"
```

랩서버 응답 지연 또는 실패 추적:

```logql
{app="pfm-llm-server"} | json | tag =~ ".*labserver_inbound.*" | duration_ms > 3000
```

특정 시뮬레이션 WebSocket 모니터링:

```logql
{app="pfm-llm-server"} | json | tag =~ ".*websocket_monitor.*" | simulation_id="simulation-uuid"
```

## 민감정보 마스킹 정책

아래 이름을 가진 헤더, query parameter, JSON field는 원문을 남기지 않고 `[REDACTED]`로 기록한다.

- `Authorization`
- `Cookie`
- `Set-Cookie`
- `X-API-Key`
- `password`
- `token`
- `accessToken`
- `refreshToken`
- `secret`
- `apiKey`
- `jwt`
- `inputPreviewContent`, `latestInputContent`

중첩 JSON body도 같은 규칙으로 재귀 마스킹한다. Public parameter identity와 함께 있는
non-null `value` runtime literal은 `[REDACTED]`로 기록하고, Lab
`SimulationInputPreviewResponse` shape의 `content`도 파일명·인코딩·미디어 타입·크기
metadata만 유지한 채 `[REDACTED]`로 기록한다. 일반 LLM/chat 메시지의 `content`는 이
shape 기반 규칙의 대상이 아니다.

## Body 크기 제한

HTTP body는 기본 `8192` bytes까지만 기록한다.
초과하면 `truncated=true`를 함께 남기고 `body_size_bytes`에는 원본 크기를 기록한다.
바이너리, 파일 다운로드, streaming 응답은 body 전문을 기록하지 않고 `kind`, `content_type`, `size_bytes` 메타정보만 기록한다.

## Streaming/WebSocket 정책

SSE, chunked streaming, 파일 다운로드 응답은 body 전문을 남기지 않는다.
대신 `stream_started`, `stream_finished`, `chunk_count`, `duration_ms`, `status_code` 같은 메타정보를 기록한다.

WebSocket 메시지는 기본적으로 payload 전문을 남기지 않는다.
송수신 로그에는 `message_type`, `message_size`, `direction`만 기록한다.
DEBUG 레벨에서만 마스킹과 크기 제한이 적용된 `payload_preview`를 남길 수 있다.
WebSocket 연결 단위 로그에는 API 서버가 생성한 추적용 `websocket_session_id`, 가능한 경우 public `visualization_id`, `simulation_id`, `job_id`, `user_id`, `client_ip`를 포함한다. 이 추적 ID는 Trame `session_id`가 아니며, 내부 `visualizations.trame_session_id`와 직접 upstream URL은 로그에 기록하지 않는다.

## 환경변수

- `PFM_LOG_LEVEL`: 애플리케이션 로그 레벨. 기본 `INFO`이며 알 수 없는 값도 `INFO`로 처리
- `LOG_HTTP_PAYLOAD_ENABLED`: HTTP payload 구조화 로그 활성화 여부. 기본 `true`
- `LOG_BODY_MAX_BYTES`: body 최대 기록 바이트 수. 기본 `8192`
- `LOG_HEALTH_CHECK`: health check 접근 로그 활성화 여부. 기본 `true`
- `LOG_OPENAPI_ACCESS`: OpenAPI/Swagger/ReDoc 접근 로그 활성화 여부. 기본 `true`
- `LOG_HEADER_ENABLED`: HTTP header 로그 활성화 여부. 기본 `true`
- `LOG_BODY_ENABLED`: HTTP body 로그 활성화 여부. 기본 `true`
