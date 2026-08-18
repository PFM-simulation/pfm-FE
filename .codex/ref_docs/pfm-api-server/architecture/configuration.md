# Runtime Configuration

## 설정 로딩 규칙

애플리케이션은 `DotenvConfigurationLoader`를 통해 설정을 읽는다. 값의 우선순위는 프로세스 환경 변수, 저장소 루트의 `.env`, 코드 기본값 순서다. 공백 문자열은 미설정으로 취급하며, `.env`의 빈 줄과 `#` 주석은 무시한다. `KEY=VALUE` 형식이 아닌 줄이 있으면 설정 조회 시 `RuntimeError`가 발생한다.

`.env.example`과 `.env.docker.example`은 복사해서 사용하는 예시일 뿐 애플리케이션이 직접 읽는 파일이 아니다. 로컬 실행은 `.env`를 읽고, Docker Compose의 `--env-file`은 Compose 변수 치환에만 사용된다. API 컨테이너로 실제 전달되는지는 `docker-compose.yml`의 `api.environment`가 결정한다.

## 코어·DB·인증·CMS

| 변수 | 코드 기본값 | 구현 계약 |
| --- | --- | --- |
| `DEV` | `false` | `true`이면 모든 Origin의 CORS와 credential을 허용하고 JWT 개발용 fallback secret을 허용한다. `false`이면 cross-origin을 열지 않는다. CORS 응답은 인증 갱신 헤더와 시각화 청크의 `Content-Range`, `X-Content-Version`, `X-Chunk-Number`, `X-Total-Chunks`를 브라우저에 노출한다. |
| `PFM_LOG_LEVEL` | `INFO` | Python 애플리케이션 로그 레벨. 알 수 없는 값은 `INFO`로 처리한다. |
| `PFM_MYSQL_HOST` | `127.0.0.1` | MySQL host. Compose 컨테이너에서는 `mysql`로 전달한다. |
| `PFM_MYSQL_PORT` | `3306` | MySQL port. 정수로 변환한다. |
| `PFM_MYSQL_USER` | 없음 | 필수 MySQL 사용자명. |
| `PFM_MYSQL_PASSWORD` | 빈 문자열 | MySQL 비밀번호. |
| `PFM_MYSQL_DATABASE` | 없음 | 필수 MySQL database 이름. |
| `PFM_ADMIN_LOGIN_ID` | 빈 문자열 | 초기 관리자 로그인 ID. 관리자 설정 네 값이 모두 비어 있으면 bootstrap을 건너뛴다. 일부만 지정하면 기동 오류다. |
| `PFM_ADMIN_PASSWORD` | 빈 문자열 | 초기 관리자 비밀번호. bootstrap을 사용할 때 필수다. |
| `PFM_ADMIN_NAME` | 빈 문자열 | 초기 관리자 이름. bootstrap을 사용할 때 필수다. |
| `PFM_ADMIN_ORGANIZATION` | 빈 문자열 | 초기 관리자 소속. 선택 값이다. |
| `JWT_SECRET` | 없음 | HS256 access token 서명 secret. 운영(`DEV=false`)에서는 `JWT_SECRET` 또는 호환 별칭 `ACCESS_TOKEN_SECRET`이 반드시 필요하다. |
| `ACCESS_TOKEN_EXPIRE_SECONDS` | `3600` | access token 만료 초. 미설정 시 호환 별칭 `JWT_ACCESS_TOKEN_EXPIRE_SECONDS`, 그 다음 `3600`을 사용한다. 1 이상의 정수여야 한다. |
| `API_SERVER_API_KEY` | 빈 문자열 | 6개 read-only Lab 참조 API의 `X-API-Key` 인증값. 비어 있으면 API Key 인증을 비활성화하고 기존 Bearer JWT 로그인만 허용한다. |
| `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED` | `true` | legacy typed payload의 로컬 전처리·검증 활성화 여부. canonical dictionary snapshot은 이 값과 무관하게 별도 exact 계약을 따른다. |
| `PFM_CMS_UPLOAD_MAX_SIZE_BYTES` | `10485760` | multipart CMS 업로드 최대 크기. 올바른 양의 정수가 아니면 10 MiB 기본값을 사용한다. |
| `PFM_CMS_REFERENCE_STORAGE_ROOT` | `.codex/ref_docs/수퍼베이스계정통합/supabase-export/storage` | 관리자 CMS reference import가 읽을 로컬 storage root. 실행 시 절대 경로로 해석한다. |

Docker 이미지의 MySQL 대기 스크립트는 같은 `PFM_MYSQL_*` 값과 `MYSQL_STARTUP_TIMEOUT_SECONDS`를 사용한다. 대기 제한의 기본값은 `90`초이며 2초 간격으로 접속을 재시도한다.

## 이메일

| 변수 | 코드 기본값 | 구현 계약 |
| --- | --- | --- |
| `PFM_EMAIL_VERIFICATION_CODE_EXPIRE_SECONDS` | `600` | 이메일 인증 코드 만료 초. 1 이상의 정수여야 한다. |
| `PFM_PASSWORD_RESET_CODE_EXPIRE_SECONDS` | 이메일 인증 코드 만료값 | 비밀번호 재설정 코드 만료 초. 1 이상의 정수여야 한다. |
| `PFM_EMAIL_SMTP_HOST` | 없음 | 메일을 실제 발송할 때 필수인 SMTP host. |
| `PFM_EMAIL_SMTP_PORT` | `587` | SMTP port. 1 이상의 정수여야 한다. |
| `PFM_EMAIL_SMTP_USE_SSL` | `false` | 처음부터 SSL 연결을 사용할지 여부. |
| `PFM_EMAIL_SMTP_USE_TLS` | `!PFM_EMAIL_SMTP_USE_SSL` | STARTTLS 사용 여부. SSL 사용 시 기본값은 `false`, 그 외에는 `true`다. |
| `PFM_EMAIL_SMTP_USERNAME` | 빈 문자열 | SMTP 로그인 사용자명. |
| `PFM_EMAIL_SMTP_AUTH_TOKEN` | 빈 문자열 | SMTP 비밀번호 또는 app token. `PFM_EMAIL_SMTP_USERNAME`을 지정하면 필수이며, 사용자명이 비어 있으면 SMTP 인증을 생략한다. |
| `PFM_EMAIL_SMTP_TIMEOUT_SECONDS` | `10` | SMTP 연결 timeout. 1 이상의 정수여야 한다. |
| `PFM_EMAIL_FROM_ADDRESS` | SMTP 사용자명 | 발신 주소. 두 값이 모두 비어 있으면 발송 시 설정 오류다. |
| `PFM_EMAIL_FROM_NAME` | `PFM Lab` | 발신자 표시 이름. |
| `PFM_EMAIL_VERIFICATION_SUBJECT` | `[PFM Lab] 이메일 인증 코드` | 이메일 인증 메일 제목. |
| `PFM_ACCOUNT_REQUEST_NOTIFICATION_RECIPIENT_EMAIL` | 발신 주소 | 신규 계정 승인 요청 알림 수신 주소. |
| `PFM_ACCOUNT_REQUEST_NOTIFICATION_SUBJECT` | `[PFM Lab] 신규 계정 승인 요청` | 계정 요청 알림 메일 제목. |

## LLM proxy

| 변수 | 코드 기본값 | 구현 계약 |
| --- | --- | --- |
| `PFM_LLM_PROXY_URL` | 빈 문자열 | 우선 사용하는 LLM proxy base URL. 비어 있으면 `PFM_LLM_SERVER_URL`을 사용한다. |
| `PFM_LLM_SERVER_URL` | `http://localhost:8010` | `PFM_LLM_PROXY_URL` 미설정 시 사용하는 호환 base URL. |
| `PFM_LLM_PROXY_API_KEY` | 빈 문자열 | 설정한 경우 proxy 요청에 API key header를 추가한다. |
| `PFM_LLM_PROXY_API_KEY_HEADER` | `X-API-Key` | proxy API key header 이름. |
| `PFM_LLM_TIMEOUT_SECONDS` | `30` | HTTP timeout 초. |
| `PFM_LLM_MAX_RETRIES` | `1` | proxy `check-param` 요청에서 전송·응답 실패가 retryable로 분류될 때의 최대 재시도 횟수. |
| `PFM_LLM_RETRY_BACKOFF_MS` | `250` | 재시도 backoff 밀리초. |
| `PFM_LLM_SLOW_THRESHOLD_MS` | `2000` | 지연 경고 기준 밀리초. |

API 서버는 LLM worker를 직접 호출하지 않고 `{baseUrl}/llm-api/v1/check-param`만 호출한다. `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED`는 proxy 실패 시 로컬 보조 검증을 사용할지 결정하며 외부 호출 자체를 끄는 설정이 아니다.

## Lab Gateway와 모니터링 WebSocket

| 변수 | 코드 기본값 | 구현 계약 |
| --- | --- | --- |
| `PFM_LAB_SERVER_URL` | `https://lab.cmsl-kookmin.com` | 현재 구현은 설정값과 무관하게 공개 Lab Gateway URL로 보정하며 8001 직접 호출을 허용하지 않는다. |
| `PFM_LAB_SERVER_API_KEY` | 빈 문자열 | 우선 사용하는 Gateway API key. 비어 있으면 `GATEWAY_API_KEY`를 호환 별칭으로 사용한다. |
| `PFM_LAB_TIMEOUT_SECONDS` | `300` | 일반 Lab HTTP timeout 초. dictionary·template·TDB·과거 입력 등 일부 안전 조회는 요청 정의의 고정 30초 timeout을 사용한다. |
| `PFM_LAB_MAX_RETRIES` | `2` | 재시도 가능한 안전 요청의 최대 재시도 횟수. 생성·분석 POST 등 멱등하지 않은 요청에는 그대로 적용하지 않는다. |
| `PFM_LAB_RETRY_BACKOFF_MS` | `1000` | Lab HTTP 재시도 backoff 밀리초. |
| `PFM_LAB_SLOW_THRESHOLD_MS` | `5000` | Lab HTTP 지연 경고 기준 밀리초. |
| `PFM_LAB_MONITOR_WS_OPEN_TIMEOUT_SECONDS` | `10` | 브라우저 모니터 relay가 upstream WebSocket을 여는 timeout 초. |
| `PFM_LAB_MONITOR_WS_MAX_RETRIES` | `20` | 초기 `NOT_FOUND` 또는 첫 메시지 전 조기 종료의 최대 재시도 횟수. |
| `PFM_LAB_MONITOR_WS_RETRY_BACKOFF_MS` | `1000` | 모니터 WebSocket 재연결 backoff 밀리초. |
| `PFM_LAB_MONITOR_WS_SLOW_THRESHOLD_MS` | `10000` | upstream WebSocket 연결 지연 경고 기준 밀리초. |

헤더 설정은 `PFM_LAB_SERVER_ACCEPT_HEADER`(기본 `application/json, text/plain, */*`), `PFM_LAB_SERVER_USER_AGENT`(기본 `PFM-LLM-Server/1.0`), 선택 값인 `PFM_LAB_SERVER_ACCEPT_LANGUAGE`, `PFM_LAB_SERVER_ORIGIN`, `PFM_LAB_SERVER_REFERER`, `PFM_LAB_SERVER_BROWSER_HEADERS_JSON`을 사용한다. Cloudflare Access는 `PFM_LAB_SERVER_CF_ACCESS_JWT` 또는 `PFM_LAB_SERVER_CF_ACCESS_CLIENT_ID`/`PFM_LAB_SERVER_CF_ACCESS_CLIENT_SECRET` 쌍으로 구성한다.

## Trame Gateway

| 변수 | 코드 기본값 | 구현 계약 |
| --- | --- | --- |
| `PFM_TRAME_SERVER_URL` | `https://lab.cmsl-kookmin.com` | 현재 구현은 설정값과 무관하게 공개 Lab Gateway URL로 보정하며 8003 직접 호출을 허용하지 않는다. |
| `PFM_TRAME_TIMEOUT_SECONDS` | `60` | Trame HTTP timeout 초. |
| `PFM_TRAME_MAX_RETRIES` | `1` | GET 계열 안전 요청의 최대 재시도 횟수. resource 생성과 GET 이외 요청은 무재시도다. |
| `PFM_TRAME_RETRY_BACKOFF_MS` | `500` | Trame GET 재시도 backoff 밀리초. |
| `PFM_TRAME_SLOW_THRESHOLD_MS` | `3000` | Trame 응답 지연 경고 기준 밀리초. |

Trame REST와 WebSocket은 별도 credential 설정을 사용하지 않고 Lab Gateway와 동일한 API key, Cloudflare Access, 브라우저 호환 header 묶음을 사용한다.

## 로깅 설정

`PFM_LOG_LEVEL` 외 payload 기록 설정은 `LOG_HTTP_PAYLOAD_ENABLED`, `LOG_BODY_MAX_BYTES`, `LOG_HEALTH_CHECK`, `LOG_OPENAPI_ACCESS`, `LOG_HEADER_ENABLED`, `LOG_BODY_ENABLED`다. 각 기본값과 민감정보 마스킹 범위는 [Logging](./logging.md)을 따른다.

## 현재 Docker Compose 전달 경계

`docker compose --env-file .env.docker`는 `.env.docker`의 값을 Compose `${...}` 치환에 사용하지만 파일 전체를 API 컨테이너 환경으로 주입하지 않는다. `APP_PORT`는 host port mapping에만 쓰이고, `MYSQL_APP_USER`와 `MYSQL_APP_PASSWORD`는 API 컨테이너의 `PFM_MYSQL_USER`/`PFM_MYSQL_PASSWORD` 및 MySQL 컨테이너 변수로 이름을 바꾸어 전달된다.

`API_SERVER_API_KEY`는 `docker-compose.yml`의 `api.environment`에 명시되어 있어 `.env.docker`의 값이 API 컨테이너에 전달된다. 빈 값이면 로그인 전용 동작을 유지한다.

현재 `api.environment`가 전달하지 않는 애플리케이션 설정은 다음과 같다.

- 인증·공통: `PFM_LOG_LEVEL`, `JWT_SECRET`, `ACCESS_TOKEN_SECRET`, `ACCESS_TOKEN_EXPIRE_SECONDS`, `JWT_ACCESS_TOKEN_EXPIRE_SECONDS`
- CMS: `PFM_CMS_UPLOAD_MAX_SIZE_BYTES`, `PFM_CMS_REFERENCE_STORAGE_ROOT`
- LLM: `PFM_LLM_PROXY_URL`, `PFM_LLM_PROXY_API_KEY`, `PFM_LLM_PROXY_API_KEY_HEADER`, `PFM_LLM_MAX_RETRIES`, `PFM_LLM_RETRY_BACKOFF_MS`, `PFM_LLM_SLOW_THRESHOLD_MS`
- Lab: `GATEWAY_API_KEY`, `PFM_LAB_SLOW_THRESHOLD_MS`, `PFM_LAB_MONITOR_WS_OPEN_TIMEOUT_SECONDS`, `PFM_LAB_MONITOR_WS_MAX_RETRIES`, `PFM_LAB_MONITOR_WS_RETRY_BACKOFF_MS`, `PFM_LAB_MONITOR_WS_SLOW_THRESHOLD_MS`
- Trame: `PFM_TRAME_SLOW_THRESHOLD_MS`
- 구조화 로그: 모든 `LOG_*` 설정

따라서 현재 Compose 정의에서 `.env.docker`에 위 값을 적는 것만으로는 API 프로세스에 전달되지 않는다. 특히 `DEV=false`인 기본 운영 모드는 `JWT_SECRET` 또는 `ACCESS_TOKEN_SECRET`이 없으면 애플리케이션 생성 단계에서 중단되므로, 운영 배포 전 `docker-compose.yml`의 `api.environment` 또는 별도 컨테이너 secret/environment 주입 방식으로 반드시 전달해야 한다.
