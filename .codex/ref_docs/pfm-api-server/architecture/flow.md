# Flow

## 애플리케이션 시작 초기화 흐름

1. `ApplicationFactory` 가 FastAPI 애플리케이션을 생성한다.
2. `ApplicationLoggingConfigurator` 가 JSON 구조화 로그를 활성화한다.
3. `RequestTraceMiddleware` 가 모든 HTTP 요청에 `request_id`, `trace_id` 를 부여한다.
4. CORS 미들웨어, startup 핸들러, 예외 핸들러, 컨트롤러를 등록한다.
5. startup 시 `ApplicationDependencyContainer.initialize_infrastructure()` 가 실행된다.
6. `MysqlAuthenticationSchemaInitializer` 가 운영 테이블을 생성한다.
7. `MysqlCmsSchemaInitializer` 가 MySQL CMS 콘텐츠와 파일 자산 테이블을 생성한다.
8. `MysqlFeedbackFormSchemaInitializer` 가 피드백 form, 질문 컬럼, cell 값 3테이블을 생성한다.
9. `AdminAccountBootstrapService` 가 `.env` 설정을 읽어 기본 관리자 계정을 필요 시 생성한다.

## 풀링 배포 흐름

1. 운영자는 tmux 세션에서 `deploy-poller.sh`를 장기 실행한다.
2. 풀러는 `origin/${TARGET_BRANCH}`를 주기적으로 fetch 하고 마지막 성공 배포 SHA와 비교한다.
3. 새 커밋이 없으면 다음 주기까지 대기한다.
4. 새 커밋이 있으면 같은 브랜치의 중복 풀러가 실행 중인지 lock 파일로 확인한 뒤 `deploy.sh`를 실행한다.
5. `deploy.sh`는 저장소를 `origin/${TARGET_BRANCH}`로 강제 동기화하고 Docker Compose 스택을 재빌드한다.
6. API 컨테이너가 `Up` 상태가 되면 배포 성공으로 보고 현재 `HEAD` SHA를 상태 파일에 기록한다.
7. 배포가 실패하면 상태 파일을 갱신하지 않아 다음 polling 주기에 동일 원격 SHA를 다시 시도한다.

## 계정 요청 및 승인 흐름

1. 공개 사용자가 `POST /api/v1/account-requests` 로 계정 요청을 보낸다.
2. `AccountAuthenticationService` 가 중복 로그인 아이디와 기존 `pending` 요청을 검증한다.
3. 비밀번호를 SHA-256 해시로 변환한 뒤 `account_requests` 에 저장한다.
4. 저장 성공 후 `SmtpVerificationMailGateway` 가 SMTP 설정 메일 또는 `PFM_ACCOUNT_REQUEST_NOTIFICATION_RECIPIENT_EMAIL` 로 신규 계정 승인 요청 알림을 보낸다.
5. 알림 메일 발송 실패는 계정 요청 생성을 실패로 바꾸지 않고 에러 로그로 남긴다.
6. 관리자가 `PATCH /api/v1/admin/account-requests/{requestId}` 로 승인 또는 거절한다.
7. 승인 시 사용자 계정을 생성하고 요청 상태를 `approved` 로 갱신한다. 이때 `users.email` 과 `users.email_verified_at` 은 `null` 로 시작한다.
8. 거절 시 요청 상태를 `rejected` 로 갱신한다.

## 이메일 인증 흐름

1. 승인된 사용자는 로그인 후 이메일 인증 전까지 워크벤치, 관리자, 시스템 보호 API와 WebSocket을 사용할 수 없다.
2. 클라이언트가 보호 기능을 호출하면 `AuthenticationDependency` 가 JWT와 활성 상태를 검증한 뒤 이메일 인증 여부를 확인한다.
3. `PFM_ADMIN_LOGIN_ID` 환경변수로 생성된 기본 관리자 계정이면 이메일 인증 검사를 건너뛴다.
4. 기본 관리자 계정이 아니고 `users.email_verified_at` 이 `null` 이면 `403 EMAIL_VERIFICATION_REQUIRED` 를 반환한다.
5. 사용자는 `POST /api/v1/auth/email-verifications` 로 인증할 이메일을 제출한다.
6. `AccountEmailVerificationService` 가 승인/활성 계정 여부, 기본 관리자 예외, 이미 인증된 계정 여부, 이메일 중복 여부를 검증한다.
7. 6자리 인증 코드를 생성하고 SHA-256 해시만 `account_email_verifications` 에 저장한다.
8. `SmtpVerificationMailGateway` 가 `PFM_EMAIL_SMTP_*` 환경변수 기반 SMTP 서버로 인증 코드를 발송한다. Gmail을 사용할 경우 `smtp.gmail.com:587` STARTTLS 설정을 사용한다.
9. 사용자가 `POST /api/v1/auth/email-verifications/confirm` 으로 이메일과 인증 코드를 제출한다.
10. 서비스가 최신 미사용/미만료 인증 코드의 해시와 입력 코드를 비교한다.
11. 인증 성공 시 인증 코드를 소비 처리하고 `users.email`, `users.email_verified_at` 을 저장한다.
12. 이후 보호 API와 WebSocket 인증에서 이메일 인증 검사를 통과한다.

## 비밀번호 재설정 흐름

1. 사용자가 `POST /api/v1/auth/password-reset-codes` 로 로그인 아이디와 인증 완료된 이메일 주소를 제출한다.
2. `AccountPasswordResetService` 가 로그인 아이디와 이메일을 정규화하고 이메일 형식을 검증한다.
3. 서비스는 활성 계정, `users.email_verified_at` 존재 여부, 정규화된 `users.email` 일치 여부를 확인한다.
4. 계정이 없거나 이메일이 일치하지 않으면 계정 존재 여부를 노출하지 않기 위해 동일한 `202 Accepted` 응답만 반환하고 인증 코드 저장/발송은 수행하지 않는다.
5. 일치하는 계정이 있으면 6자리 인증 코드를 생성하고 SHA-256 해시만 `account_email_verifications` 에 저장한다.
6. `SmtpVerificationMailGateway` 가 기존 SMTP 설정으로 비밀번호 재설정 인증 코드를 발송한다.
7. 사용자가 `POST /api/v1/auth/password-resets` 로 로그인 아이디, 이메일, 인증 코드, 새 비밀번호를 제출한다.
8. 서비스는 최신 미사용/미만료 인증 코드의 해시와 입력 코드를 비교한다.
9. 검증 실패 시 계정 정보 불일치와 코드 오류를 구분하지 않고 `400 PASSWORD_RESET_CODE_INVALID` 를 반환한다.
10. 검증 성공 시 인증 코드를 소비 처리하고 `users.password_hash` 를 새 비밀번호 해시로 갱신한다.
11. 비밀번호 재설정 성공 후 해당 사용자의 활성 refresh token을 모두 폐기해 기존 로그인 세션을 재인증하도록 만든다.

## 로그인 및 인증 흐름

1. 사용자가 `POST /api/v1/auth/login` 으로 로그인한다.
2. `AccountAuthenticationService` 가 계정 조회, 비밀번호 해시 비교, 활성 상태 검증을 수행한다.
3. `JwtAccessTokenService` 가 `sub`, `loginId`, `role`, `status`, `iat`, `exp`, `jti` 를 포함한 HS256 JWT access token을 발급한다.
4. opaque refresh token을 생성하고 SHA-256 해시 값만 `user_refresh_tokens` 에 저장한다.
5. 보호된 HTTP 요청에서는 `AuthenticationDependency` 가 `Authorization: Bearer {accessToken}` 의 JWT 서명과 만료를 검증한 뒤 사용자 활성 상태와 이메일 인증 상태를 확인한다.
6. 로그인, refresh, logout, 내 프로필 조회, 이메일 인증 코드 발송/확인 API는 이메일 인증 전에도 접근할 수 있다. 비밀번호 재설정 API는 JWT 없이 공개 경로에서 동작하며 인증 완료된 이메일 일치 여부로 사용자를 확인한다.
7. 검증된 인증 계정을 요청 컨텍스트에 저장하고, 응답 헤더 `X-New-Access-Token` 으로 만료 시간이 갱신된 새 access token을 내려준다.
8. access token 만료 시 클라이언트는 `POST /api/v1/auth/refresh` 로 refresh token rotation을 수행해 새 access/refresh token을 받는다.
9. `POST /api/v1/auth/logout` 은 전달된 refresh token을 폐기한다. JWT access token은 서버에서 즉시 폐기하지 않고 짧은 만료 시간으로 처리한다.
10. WebSocket은 연결 시점의 JWT access token과 이메일 인증 상태를 검증한다. 만료 시 클라이언트가 refresh API 호출 후 재연결해야 한다.
11. 컨트롤러는 저장된 인증 계정을 서비스로 전달한다.

## Lab 기준 정보 API Key 대체 인증 흐름

1. 클라이언트는 Lab 기준 정보를 조회하는 6개 GET API에 `Authorization: Bearer {accessToken}` 또는 `X-API-Key: {apiKey}` 중 하나를 전달한다.
2. `AuthenticationDependency` 는 `X-API-Key`가 있으면 `ApiKeyAuthenticationService` 로 위임한다.
3. `ApiKeyAuthenticationService` 는 `API_SERVER_API_KEY` 설정값이 비어 있지 않은 경우에만 요청 키를 constant-time 방식으로 비교한다.
4. API Key가 일치하면 DB 계정 조회, 이메일 인증 검사와 JWT 재발급 없이 최소 권한 요청 계정을 컨텍스트에 저장한다.
5. API Key가 없거나 일치하지 않으면 기존 Bearer JWT 인증 흐름으로 전환한다.
6. 두 인증 수단이 모두 유효하지 않으면 `401 UNAUTHORIZED`를 반환한다.
7. 대체 인증은 parameter dictionary, input template 목록·상세, TDB 목록·preview·capabilities 조회에만 적용하며 시뮬레이션·작업·관리자 API는 JWT 인증만 허용한다.

## 관리자 노드 모니터링 흐름

1. 관리자 또는 KMU_CMSL 사용자가 `GET /api/v1/admin/nodes/count` 또는 `GET /api/v1/admin/nodes/cpu-usage` 를 호출한다.
2. `AuthenticationDependency` 가 JWT와 계정 활성/이메일 인증 상태를 먼저 검증한다.
3. `AdministrationController` 는 인증 계정을 `AdministrationService` 로 전달한다.
4. `AdministrationService` 는 `UserRole.ADMIN` 또는 `UserRole.KMU_CMSL` 여부를 검증한다. 일반 사용자는 `403 FORBIDDEN` 으로 차단하고, KMU_CMSL 사용자는 노드 상태 열람과 피드백 form 작성/관리 외의 관리자 기능에서는 일반 사용자처럼 차단된다.
5. 서비스는 DB를 조회하지 않고 `LabServerGateway.fetch_node_count()` 또는 `LabServerGateway.fetch_node_cpu_usage()` 로 위임한다.
6. `LabServerRestGateway` 는 공개 Lab Gateway 보호 경로인 `/api/v1/nodes/count`, `/api/v1/nodes/cpu-usage` 로 요청을 전달하고 Gateway API Key/Cloudflare 헤더를 공통으로 적용한다.
7. 랩서버 응답은 API 서버 관리자 응답 DTO로 변환되어 camelCase JSON으로 반환된다. 업스트림 호출 실패는 공통 `UPSTREAM_REQUEST_ERROR` JSON 응답으로 변환된다.

## MySQL CMS 공개 조회 및 관리자 수정 흐름

1. 비로그인 사용자 또는 일반 사용자가 `GET /api/v1/cms/pages`, `GET /api/v1/cms/pages/{pageKey}`, `GET /api/v1/cms/{resourceName}` 또는 `GET /api/v1/cms/{resourceName}/{contentId}` 를 호출한다.
2. `CmsContentController` 는 인증 의존성을 요구하지 않고 요청 path/query 값만 `CmsContentService` 로 전달한다.
3. `CmsContentService` 는 `CmsContentResourceRegistry` 에서 허용된 리소스인지 확인한다.
4. `MysqlCmsContentRepository` 는 MySQL CMS 테이블에서 데이터를 조회해 엔터티로 변환한다.
5. `CmsStorageUrlPolicy` 는 응답 DTO 생성 전에 Supabase Storage URL 잔존 여부를 검사한다.
6. 서비스는 엔터티를 CMS 응답 DTO로 변환해 반환한다. Entity는 외부 응답에 직접 노출하지 않는다.
7. 사용자가 `GET /api/v1/cms/assets/{assetId}/content` 를 호출하면 `CmsAssetService` 가 `cms_assets.content_data` 를 조회하고 컨트롤러가 바이너리 HTTP 응답만 구성한다.
8. 관리자가 `POST /api/v1/admin/cms/assets/uploads` 를 호출하면 컨트롤러가 multipart 파일 bytes를 읽고 서비스가 파일명, 크기, 상대 경로를 검증한 뒤 MySQL `cms_assets` 에 bytes 그대로 저장한다. `POST /api/v1/admin/cms/assets` 또는 `POST /api/v1/admin/cms/assets/batch` 는 참조 스토리지 루트 하위 파일을 같은 테이블로 가져온다.
9. 관리자가 `DELETE /api/v1/admin/cms/assets/{assetId}` 를 호출하면 서비스가 관리자 권한과 자산 존재 여부를 검증하고, Repository가 CMS 페이지/콘텐츠 참조 개수를 조회한다. 참조가 있으면 `409 CONFLICT` 로 차단하고, 참조가 없으면 `cms_assets` 행을 hard delete 한다.
10. 관리자가 `PATCH /api/v1/admin/cms/pages/{pageKey}`, `POST /api/v1/admin/cms/{resourceName}`, `PATCH /api/v1/admin/cms/{resourceName}/{contentId}`, `DELETE /api/v1/admin/cms/{resourceName}/{contentId}` 를 호출하면 `AuthenticationDependency` 가 먼저 JWT와 이메일 인증 상태를 검증한다.
11. `CmsContentController` 는 요청 컨텍스트의 인증 계정을 서비스로 전달한다.
12. `CmsContentService` 또는 `CmsAssetService` 는 인증 계정의 `UserRole.ADMIN` 여부를 검증한다. 일반 사용자와 KMU_CMSL 사용자는 `403 FORBIDDEN` 으로 차단된다.
13. 서비스는 리소스별 허용 컬럼, 필수 생성 필드, Supabase Storage URL 금지 정책, `*_asset_id` 단일 참조와 `*_asset_ids` 다중 참조 배열의 양의 정수 형식을 검증한다.
14. Repository가 MySQL에 생성/수정/삭제를 반영한다.
15. Supabase Auth 계정이나 Supabase RLS는 사용하지 않으며, 기존 서비스 `users.role=admin` 이 CMS 관리자 권한의 단일 기준이다.

## 시뮬레이션 job 피드백 form 유저 스토리

1. 관리자 또는 KMU_CMSL 사용자가 시뮬레이션을 생성하고 실행한다.
2. 실행 작업이 완료, 실패, 또는 취소 상태가 되면 클라이언트는 해당 `jobId` 를 가지고 피드백 form 화면으로 이동한다.
3. 사용자는 `GET /api/v1/feedback-forms` 로 미리 만들어진 Al-Si, Al-Cu-Mn 같은 피드백 sheet 목록을 조회한다.
4. 사용자는 `GET /api/v1/feedback-forms/{formId}` 로 질문 컬럼 metadata 를 읽고 sheet 형태의 컬럼을 구성한다.
5. 사용자는 `GET /api/v1/feedback-forms/{formId}/rows` 로 타인이 작성한 row 를 포함한 기존 피드백 데이터를 조회한다.
6. 사용자가 새 답변을 남기면 `POST /api/v1/feedback-forms/{formId}/rows` 요청 body 에 `jobId` 와 `columnId -> string value` 맵을 함께 보낸다.
7. `FeedbackFormService` 는 현재 사용자가 `ADMIN` 또는 `KMU_CMSL` 인지 검증하고, `jobId` 가 `simulation_jobs` 에 존재하는지만 확인한다. 합금, 조성, 냉각 속도 같은 row 값이 실제 job 파라미터와 일치하는지는 사용자 책임이며 시스템은 판별하거나 필터링하지 않는다.
8. 저장소는 별도 row 테이블을 만들지 않고 `feedback_form_cell_values.row_uuid` 로 같은 row 의 cell 값들을 묶어 저장한다. 각 cell 값에는 작성자 사용자 UUID와 simulation job UUID에 대응되는 FK가 함께 저장된다.
9. 사용자는 본인이 작성한 row 만 `PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}` 또는 `DELETE /api/v1/feedback-forms/{formId}/rows/{rowId}` 로 수정/soft delete 할 수 있다.
10. 타인이 작성한 row 는 열람 가능하지만 편집할 수 없다.
11. 관리자는 부족하거나 불확실한 데이터가 많은 form row 를 보고 다시 실험을 진행할 대상을 판단한다.
12. 관리자 또는 KMU_CMSL 사용자는 `POST /api/v1/feedback-forms`, `POST /api/v1/feedback-forms/{formId}/columns` 로 다양한 질문지를 미리 만들고, 필요 시 column 의 `dataType` 을 변경한다.
13. column `dataType` 은 표시용 metadata 이며 실제 값은 항상 문자열로 저장되므로, 타입 변경이 기존 row 값의 DB 타입 오류를 만들지 않는다.
14. form, column, row 삭제는 모두 `deleted_at` 을 설정하는 soft delete 이며, 추후 hard delete 전환 시 FK 역순으로 물리 삭제할 수 있다.

## 대화 메시지 생성 흐름

1. 사용자가 `POST /api/v1/chat-sessions/{sessionId}/messages` 로 메시지를 보낸다.
2. `WorkbenchAccessService` 가 세션 접근 권한을 검증한다.
3. `WorkbenchChatMessageService` 가 사용자 메시지를 저장한다.
4. 세션의 `updatedAt`, `lastMessageAt` 를 갱신한다.
5. 연결된 시뮬레이션이 없으면 `WorkbenchSimulationDraftService` 가 `draft` 시뮬레이션을 생성해 세션에 연결한다.
6. `WorkbenchChatMessageService` 가 `simulation_id`, 현재 draft 상태를 구조화 로그로 남긴다.
7. `WorkbenchChatMessageService` 가 세션에 저장된 레거시 `DUPLICATE_CONFIRMATION` pending action 을 확인한다. 유효하면 저장된 원본 JSON 을 다음 LLM proxy 요청의 `duplicatePendingState` 로 첨부할 수 있으며, 만료 또는 실행 시작 상태면 제거한다. 최신 worker public 응답은 새 duplicate pending state 를 반환하지 않는다.
8. `WorkbenchChatMessageService` 가 현재 시뮬레이션 파라미터, 최신 사용자 메시지, 세션 ID, `chatSessionUuid`, `chatSessionTitle`, 최신 사용자 메시지를 제외한 최근 5턴 대화 이력, `duplicatePendingState` 값 또는 `null` 로 `LlmProxyCheckParamRequestDto` 를 생성한다. Proxy inbound는 `userId`, `organizationId`를 optional 호환 필드로 허용하지만 API 서버는 이를 사용하지 않고 Worker에도 허용되는 identity-free 일곱 필드로 body를 다시 투영한다. 현재 inbound `X-Request-ID`는 body가 아닌 header로 같은 값을 전달한다. 연결 초안에 legacy runtime 값이 있으면 `WorkbenchSimulationDraftService`가 먼저 canonical snapshot으로 자동 이관해 저장한다. 변환할 값이 없는 빈 legacy 초안만 기존 nested `param` 호환 투영을 사용할 수 있다. `lab_parameter_dictionary_v1` 초안은 DB 내부 migration fingerprint를 제거하고 초기 snapshot의 누락된 `inputTemplateVersion`을 DB에서 `null`로 보완한 뒤 exact 6-field와 최소 1개 parameter 계약을 검증하며 배열 순서와 literal을 보존한다. API 서버는 pfm-llm-worker 를 직접 호출하거나 proxy raw `/llm-api/v1/chat/completions` 를 사용하지 않는다.
9. `HttpGatewayClient` 가 LLM proxy 호출 시작/성공/실패/재시도 로그를 공통 형식으로 남긴다.
10. LLM proxy 최신 public 정상 응답은 `canRun:boolean`, `parameter:object|null`, `missingFields:array<string>`, `llmResponse:string`의 정확한 네 필드로 고정된다. 누락·추가·타입 오류가 있으면 기본값이나 문자열 coercion을 적용하지 않고 외부 연동 실패로 격리한다. 유효한 경우에만 `llmResponse`를 assistant 메시지로, `parameter`를 시뮬레이션 parameter cache 후보로 사용한다.
11. `LlmParameterPayloadNormalizer` 는 `contract`, canonical 전용 version 필드 또는 `parameters[]`가 있으면 Lab parameter dictionary 후보로 분류한다. 후보는 legacy projection을 적용하지 않고 exact 6-field root, 필수 nullable `inputTemplateVersion`, 최소 1개인 ordered parameters, exact item shape, case family, SHA-256 형식, identity 중복과 runtime literal을 검증하며 DB 내부 `_legacyMigrationRequestFingerprint`를 거부한다. unknown contract와 canonical·legacy 혼합은 legacy fallback 없이 `422`다.
12. canonical 응답은 `canRun=true`이고 `missingFields=[]`일 때만 `ready`, `isExecutable=true`로 parameter/final snapshot과 preview를 함께 저장한다. `canRun=false`이거나 누락 목록이 있으면 `draft`, `isExecutable=false`로 저장하고 final과 preview를 제거하며 `missingFields`를 영속화한다. false인데 누락 목록도 비어 있으면 내부 `llmValidation` sentinel을 사용한다.
13. 저장된 공개 canonical snapshot과 동일한 유효 canonical `parameter`를 `canRun=false`, `missingFields=[]`로 echo한 조회성 응답만 `unchanged_parameter_echo` no-op으로 처리해 기존 ready/final/preview와 LLM 설명을 유지한다.
14. legacy Worker 응답은 flat/nested 정규화, typed missing 계산과 선택적 `SimulationPayloadPreprocessor`를 적용한 뒤 current dictionary와 reference template으로 canonical snapshot을 만든다. 저장된 공식 case가 없거나 알 수 없으면 고정 reference `alsi_dendritic`을 사용한다. 변환 결과와 LLM 상태는 최초 simulation row 기준 full-snapshot CAS 한 번으로 저장한다. canonical 응답은 typed 전처리기를 우회하고 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED`와 무관하게 계약 검증을 수행한다.
15. legacy 초안은 저장값 자동 migration 또는 canonical 응답으로 전체 snapshot 승격할 수 있다. 이미 canonical인 초안에 legacy 응답이 오면 `canonical_contract_downgrade`로 write를 차단하고 안전한 assistant 문구를 반환한다. 모든 write는 full-snapshot CAS와 활성 job 검사를 사용한다.
16. `parameter`가 `null`이거나 빈 객체이면 초안을 덮어쓰지 않는다. `task_type`, `validation_status`, `backend_action`, `duplicate_pending_state` 등은 최신 public 응답에 포함되지 않으며 API 서버가 복원하지 않는다.
17. proxy의 HTTP 200 worker 연결 실패 fallback은 `parameter`가 요청 param을 그대로 담더라도 정상 응답으로 보지 않고 초안 갱신을 차단한다. 4xx/5xx 오류도 정상 네 필드 DTO와 분리한다. 호출 실패 시 로컬 보조 메시지를 만들 수 있지만 실패 모델로 표시해 시뮬레이션 상태는 변경하지 않는다.



## AI 채팅 피드백 저장 흐름

1. ADMIN 또는 KMU_CMSL 사용자가 AI assistant 메시지에 좋아요 또는 싫어요를 누른다.
2. 클라이언트는 `PUT /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback` 으로 `feedbackType` 값을 전송한다. 사용자가 피드백을 누르지 않으면 API를 호출하지 않고 DB row도 생성하지 않는다.
3. `ChatSessionController` 는 인증 계정과 path/body 값만 `WorkbenchChatService` 로 전달한다.
4. `WorkbenchChatMessageFeedbackService` 는 먼저 사용자의 역할이 `ADMIN` 또는 `KMU_CMSL` 인지 검증한다.
5. `WorkbenchAccessService` 는 대화 세션 접근 권한을 검증한다.
6. `ChatMessageRepository` 는 대상 메시지를 조회하고, 서비스는 해당 메시지가 같은 세션의 `assistant` 메시지인지 확인한다.
7. `ChatMessageFeedbackRepository` 는 같은 사용자와 같은 메시지의 기존 피드백을 조회한다.
8. 기존 피드백이 없으면 새 `feedback_uuid` 로 row를 생성하고, 기존 피드백이 있으면 같은 row의 `feedback_type` 과 `updated_at` 만 갱신한다.
9. 저장된 피드백은 현재 DB에만 남기며, 사용자 화면용 집계나 LLM 재학습 파이프라인 호출은 아직 수행하지 않는다.

## 대화 세션 삭제 흐름

1. 사용자가 `DELETE /api/v1/chat-sessions/{sessionId}` 로 세션 삭제를 요청한다.
2. `WorkbenchAccessService` 가 세션 존재 여부와 소유자 또는 관리자 권한을 검증한다.
3. `WorkbenchChatSessionService` 가 세션에 종속된 실행 작업을 조회하고 `submitted`, `pending`, `running` 작업이 있으면 `409 CONFLICT` 로 삭제를 중단한다.
4. 삭제 가능한 작업마다 `LabServerGateway.delete_simulation_results()` 를 호출해 랩서버의 실제 output/result 파일을 먼저 삭제한다.
5. 랩서버 결과 삭제는 `/api/v1/users/{userUuid}/simulations/{labJobId}/outputs` 를 우선 사용하고, 배포 차이가 있으면 `/api/v1/users/{userUuid}/simulations/{labJobId}/results`, `/api/v1/pfm/users/{userUuid}/simulations/{labJobId}/outputs`, `/api/v1/pfm/users/{userUuid}/simulations/{labJobId}/results` 후보를 순서대로 사용한다.
6. 랩서버가 `404` 를 반환하면 이미 원격 작업 또는 결과가 없는 것으로 보고 로컬 삭제를 계속한다. `409` 또는 기타 업스트림 실패는 로컬 삭제 전에 중단한다.
7. 랩서버 삭제가 끝나면 `MysqlChatSessionRepository.delete_cascade_by_session_id()` 가 `visualizations -> simulation_results -> simulation_job_events -> simulation_jobs -> simulations -> chat_message_feedbacks -> chat_messages -> chat_sessions` 순서로 로컬 레코드를 한 트랜잭션에서 물리 삭제한다.
8. 응답에는 로컬 삭제 건수와 랩서버 결과 삭제 요약을 반환한다.

## dictionary 기반 수동 시뮬레이션 생성·수정 및 입력 미리보기 흐름

1. 사용자가 `POST /api/v1/simulations`로 시뮬레이션 초안을 만든다. `chatSessionId`를 보내지 않으면 `WorkbenchSimulationCommandService`가 메시지 없는 `active` 대화 세션 엔터티를 만든다. `MysqlSimulationRepository`는 세션 생성, 시뮬레이션 저장, 역방향 연결을 한 트랜잭션에서 처리하며 기존 세션은 `FOR UPDATE`로 잠가 세션 하나에 시뮬레이션 하나만 연결한다.
2. 프론트는 채팅 메시지 API를 호출하지 않고 `GET /api/v1/simulation-input-templates`로 Lab이 승인하고 원본을 검증한 7개 case를 요청한다.
3. `WorkbenchSimulationInputTemplateService`는 목록의 exact root/nested shape, `templateCount=7`, slug 중복과 공식 case-family 대응을 검증한 뒤 camelCase DTO로 반환한다.
4. 사용자가 case를 선택하면 프론트는 `GET /api/v1/simulation-input-templates/{inputTemplate}`로 해당 case의 현재 기본값을 요청한다.
5. `WorkbenchSimulationInputTemplateService`는 상세의 exact shape, 요청 case 일치, 두 lowercase SHA-256 version, 양수인 `parameterCount == parameters.length`, family/case/version/기본 `tdbFile`의 top-level·payload 일치, TDB exact 파일명 안전성, `simulationName=null`, `mpiNodes=[]`, identity와 runtime literal 안전성을 검증한다. 현재 운영 개수 `143`은 코드에 고정하지 않는다. non-null 기본값은 변환하지 않은 string으로, inactive/absent 또는 disabled-placeholder-only 값은 `null`로 반환한다.
6. 프론트는 상세 `requestPayload.parameters`를 편집 state로 복사한다. 기본값 없는 empty-form이 필요할 때만 `GET /api/v1/simulation-parameter-dictionary`의 전체 `value=null` 골격을 사용하며, 이 경우 `inputTemplateVersion=null`로 저장한다.
7. 사용자는 상세 payload를 통째로 보내지 않고 `alloyType`, `inputTemplate`, nullable `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters[]` 다섯 필드만 골라 `PUT /api/v1/simulations/{simulationId}/parameters`로 전체 snapshot을 보낸다. `simulationName`과 `mpiNodes`는 PUT의 strict 계약에 포함되지 않는다.
8. `WorkbenchSimulationValidationService`는 수정 가능 상태, 대화 세션 귀속, case family, dictionary/template version 형식, identity 중복과 runtime literal 안전성을 검증한다. 구 typed 필드와 `inputName` 같은 미정의 필드는 strict DTO에서 `422`로 거부하며 runtime literal의 양끝 공백도 허용하지 않는다.
9. PUT에서는 `WorkbenchSimulationLegacyParameterMigrationService`가 저장된 snapshot이 이미 수동 계약인지, 파라미터와 `composition_json`의 runtime 값이 모두 비어 있거나 null인지, 저장 case와 요청 case가 다른지 먼저 분류한다. 이 세 경우에는 migration 외부 조회를 하지 않고 기존 PUT의 전체 교체 의미를 유지한다. 다른 case를 선택했으면 과거 값은 하나도 carry하지 않는다.
10. 별도 startup backfill, DB bulk update, 스키마 migration 또는 migration endpoint는 없다. 대신 `WorkbenchSimulationParameterMigrationService`가 상세 GET, preview GET, legacy PATCH·LLM 저장, 채팅 연결 초안 사용, 실행 제출과 내부 duplicate 재사용처럼 실제 legacy 값을 읽는 경계에서 자동 이관한다. List와 과거 job 불변 snapshot은 제외한다. parameter/final metadata 또는 과거 별도 컬럼에 현재 공식 case가 있으면 해당 template을 사용하고, 없거나 알 수 없으면 고정 reference `alsi_dendritic`을 사용한다.
11. `WorkbenchSimulationParameterDictionaryService`가 현재 dictionary만 조회한다. `WorkbenchSimulationLegacyParameterMigrationService`는 dictionary의 exact `inputName -> (parameterName, occurrence)` mapping과 `requestPayload`의 전체 `value=null` skeleton을 baseline으로 join하며, template detail을 조회하지 않고 문자열 유사도나 표시 이름 추측도 사용하지 않는다.
12. 저장된 raw actual-name은 current dictionary exact key로만 연결한다. typed 필드는 명시적 scalar/composite mapping만 사용하고, phase alias와 matrix index, grid/MPI/temperature-gradient 축을 결정적으로 풀어낸다. 구 typed `coolingRate`의 양수 크기는 과거 raw 계약과 같은 음수 `COOLRATE` literal로 바꾼다.
13. 구 `composition_json`의 solvent/nested 또는 flat solute 값은 uppercase 원소 기호와 `nABT`, `AB1..ABn`, `WF2..WFn`으로 옮긴다. 서로 다른 원본 solute key가 공백 제거·대문자 변환 후 같아지면 map 덮어쓰기 전에 `422 duplicate_normalized_symbol`로 거부한다. 같은 `ABn`의 대소문자 차이와 같은 `WFn`의 동등한 finite 숫자 표기는 의미상 같은 값이고, 다른 값은 충돌이다. `WFi`는 exact current `WFi`가 없으면 이 조성에서 유도한 `nABT` 또는 구 raw `nABT`/연속 `ABn`으로 binary 조성을 확정하고 `WF2`가 있을 때만 옮긴다. 조성에서 만든 `WF2`와 다른 값이거나 다성분·불명 조성이면 `422`다.
14. 자동 migration 값은 Lab payload skeleton baseline 위에 저장 legacy 값을 올린다. PUT request-aware migration은 그 위에 사용자가 non-null로 명시한 값을 다시 덮고, 요청이 `null`로 남긴 identity는 legacy 값을 유지한다. 결과는 dictionary skeleton의 전체 canonical 순서와 개수, 현재 dictionary version, 요청이 보낸 nullable `inputTemplateVersion`을 그대로 가진다. 값을 지정하지 않은 identity는 `null`로 남아 Lab 제출 시 선택 case의 값이 유지되므로 stale template 기본값이 snapshot에 고정되지 않는다. current/final에 서로 다른 값이 있으면 독립 변환하고 실행 가능한 과거 row의 final이 없거나 비었으면 current 결과를 복사한다. unknown non-null field, 충돌, 안전하지 않은 literal과 사용자 stale dictionary version은 `422`, Lab dictionary 응답 자체의 version/count/order/identity 모순이나 non-null skeleton 값은 `502`이며 일부 값만 옮기는 부분 성공은 없다.
15. PUT migration 대상이 아니면 요청의 `string|null`, 순서와 nullable `inputTemplateVersion`을 기존 전체 교체 규칙대로 보존한다. 두 PUT 경로 모두 최종 `lab_parameter_dictionary_v1` snapshot을 `parameters_json`과 `final_parameters_json`에 저장하며, request-aware migration 결과에는 동일 요청 재시도용 optional `_legacyMigrationRequestFingerprint`를 내부 저장할 수 있다. 자동 access migration 결과에는 fingerprint를 만들지 않으며, 초기 canonical revision의 누락된 `inputTemplateVersion`만 외부 조회 없이 `null`로 보완한다.
16. 저장 전 `WorkbenchSimulationPreviewService`가 같은 canonical snapshot으로 최신 Lab request exact shape의 `lab-simulation-request.json`을 만든다. 수동 요청은 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED` 값과 관계없이 `SimulationPayloadPreprocessor`를 호출하지 않으며 내부 fingerprint는 preview/Lab payload에 넣지 않는다.
17. 자동 migration, 수동 PUT과 시뮬레이션 전체를 다시 쓰는 legacy/LLM/title PATCH writer는 서비스가 읽은 제목·상태·typed/조성/parameter/final/missing/executable·preview·실행 시각·귀속 세션·생성/수정 시각의 전체 persisted snapshot을 Repository에 기대값으로 넘긴다. `MysqlSimulationRepository`는 부모 row를 `FOR UPDATE`로 다시 읽어 full-snapshot CAS와 활성 job 부재 검사를 수행한다. 자동 migration은 `queued`/`running`을 외부 조회 전에 거부하고, 수동 PUT은 `draft`/`ready`만 허용하며, 기존 PATCH writer는 `queued`/`running`만 금지해 `completed`/`failed` 수정 계약을 유지한다. snapshot이나 허용 조건이 바뀌면 `409`이며 계산한 migration과 preview를 저장하지 않는다. 기대 snapshot이 일치한 동일 값 UPDATE의 MySQL `rowcount=0`은 no-op 성공이다.
18. 동일 migration PUT의 순차 재시도는 fingerprint가 맞으면 외부 조회와 write 없이 기존 성공 응답을 반환한다. 동시 PUT은 한 요청이 CAS를 완료한 뒤 패배한 요청이 최신 row fingerprint를 확인해 같은 `200`으로 수렴한다. 자동 migration도 최신 canonical row를 다시 읽으면 그 row로 수렴하고, 최신 row가 여전히 legacy이면 `409`다. 이미 canonical인 자동 migration 재호출은 외부 조회와 write가 없다.
19. 유효한 수동 PUT snapshot은 시뮬레이션을 `ready`, `is_executable=true`로 바꾼다. 자동 migration은 기존 status와 실행 가능성을 새로 추론하지 않고 구조만 교체하며, legacy typed/composition 컬럼은 canonical snapshot에 통합해 비운다. 대화 세션 제목 동기화와 preview 저장은 다른 상태를 덮지 않는 partial writer를 사용하고, preview writer는 full persisted snapshot 일치 조건을 확인한다.
20. `GET /api/v1/simulations/{simulationId}/input-preview`는 먼저 legacy snapshot을 자동 이관하고, 저장된 request JSON과 두 version, parameter 개수, non-null 값 개수인 `suppliedValueCount` 요약을 반환한다. 이관 실패 시 과거 preview cache를 최신 request로 노출하지 않는다. 상세 기본값도 non-null 값에 포함되므로 이를 사용자 override 개수로 해석하지 않는다.
21. 실제 `AA_PFM_input.TXT`, 최신 identity/dictionary version, 제공된 template version과 현재 raw file 일치, case baseline과 runtime dependency 검증은 Lab Server 책임이다.
22. `PATCH /api/v1/simulations/{simulationId}`는 기존 채팅/LLM typed 입력을 부분 merge한 뒤 canonical로 자동 이관해 같은 CAS에 저장한다. 제목만 수정해도 기존 legacy row를 먼저 이관한다. 기존 계약대로 `queued`/`running`만 수정 금지 상태이며 `completed`/`failed`도 수정할 수 있다. 이미 canonical인 row의 parameter 값 교체는 전용 PUT을 사용한다.
23. Dictionary, input template list/detail과 TDB catalog·preview·capabilities는 API 서버가 공개 Lab Gateway의 동일 경로를 API key, 고정 30초 timeout과 읽기 재시도 정책으로 호출한다. TDB catalog는 최소 한 개의 안전한 `.TDB`/`.TXT` exact 파일명이 대소문자 비구분 순서로 정렬된 계약까지 검증한다. TDB preview/capabilities는 안전한 단일 파일명만 URL-encoding해 호출하고 요청·응답 파일명 일치, UTF-8 원문 byte 크기, 원소·상 count와 상별 원소의 전체 원소 exact identifier 포함 관계까지 검증한다. 원소와 `LIQUID:L` 같은 phase identifier는 대소문자나 별칭을 바꾸거나 type suffix를 제거하지 않고 Lab 응답 token 그대로 공개한다. 정상 응답만 camelCase DTO로 변환하고, 상세 resource의 Lab `404`는 `THERMODYNAMIC_DATABASE_NOT_FOUND`, 연결 실패·timeout·Lab `503`은 retryable 정보를 보존한 `503`, 그 밖의 upstream 또는 응답 계약 오류는 `502`로 변환한다. PUT 및 access-triggered migration은 live dictionary/detail을 공유하고, TDB catalog는 목록 조회와 non-null job 선택 검증에만 사용한다.
24. HTTP 요청/응답 및 업스트림 오류 로그에서는 `parameters[].value`, input preview 원문과 Lab 422의 `input`/`actual` runtime literal을 마스킹한다. 두 version, parameter 개수와 `supplied_value_count`만 운영 요약으로 남긴다.

## 실행 작업 생성 및 취소 흐름

1. 사용자가 `POST /api/v1/simulations/{simulationId}/jobs`로 `autoVisualization`, 선택적 `mpiNodes`와 선택적 `tdbFile`을 보내 실행을 요청한다.
2. 서비스가 시뮬레이션 접근 권한을 확인한 뒤 legacy 부모 snapshot이면 현재 dictionary와 선택된 reference template으로 자동 이관해 DB와 preview를 먼저 저장한다. 저장된 case가 없거나 알 수 없으면 고정 reference `alsi_dendritic`을 사용한다. 이어 생성 출처와 무관한 `lab_parameter_dictionary_v1` canonical snapshot, 실행 가능 여부와 기존 활성 작업 존재 여부를 검증한다. 안전하게 변환할 수 없는 구 typed/raw snapshot은 Lab 제출 전에 `422`로 원본을 보존한다.
3. 활성 작업이 없고 `tdbFile`이 non-null이면 현재 TDB catalog exact membership을 검증한다. template/family 대응을 추론하지 않으며, 목록에 없으면 local attempt와 외부 제출 전에 `422`다. 생략 또는 `null`이면 catalog 조회를 하지 않는다.
4. 수동 snapshot은 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED` 값과 무관하게 `SimulationPayloadPreprocessor`를 우회한다. 저장된 `string|null` literal과 public identity를 변환하지 않고 `simulation_name`, `alloy_type`, `input_template`, 선택적 `input_template_version`, `parameter_dictionary_version`, `parameters`, 선택적 `mpi_nodes`, 선택적 `tdb_file`의 최신 Lab payload로 만든다. template version과 TDB는 non-null일 때만 전송한다.
5. API 서버는 새 UUID를 한 번 만들고 public `jobId`, 로컬 attempt ID, Lab `simulation_name`의 8자리 suffix에 함께 사용한다. 이 이름과 정확한 payload, `lab-simulation-request.json` snapshot은 attempt 수명 동안 바뀌지 않는다.
6. `MysqlSimulationJobRepository.save_if_no_active_job()`은 부모 simulation 행을 `FOR UPDATE`로 잠근 트랜잭션에서 부모가 여전히 `ready`인지, DB `parameters_json`이 제출 준비 때 읽은 내부 기대 snapshot과 같은지, 활성 작업이 없는지 다시 확인하고 `status=submitted`, `lab_job_id=null`, `submissionState=awaiting_upstream_response` attempt를 INSERT한다. 내부 기대 snapshot에는 optional migration fingerprint가 유지되지만 job의 공개 parameter/final snapshot에는 이를 제거한다. 동시 PUT으로 revision이 바뀌었거나 활성 작업이 생기면 외부 호출 없이 `409`다.
7. API 서버는 실제 제출 snapshot과 `JOB_SUBMISSION_REQUESTED` 이벤트를 저장한 뒤 `LabServerGateway.submit_simulation_job()`을 정확히 한 번 호출한다. Gateway 경로는 `POST /api/v1/users/{userUuid}/simulations`이며 create에는 자동 재시도를 적용하지 않는다. Lab은 제출 시 최신 DOCX/template를 다시 읽어 dictionary version, 제공된 template version, identity, literal, rendered input과 runtime dependency를 최종 검증한다.
8. `accepted` 응답의 사용자·stable name·비어 있지 않은 `simulation_id`가 요청과 일치하면 기존 attempt에 `lab_job_id`, `submissionState=accepted`를 연결하고 부모 시뮬레이션을 `queued`로 전이한다. `accepted`는 background materialization/build/run 완료가 아니다.
9. 명확한 validation/rejection은 attempt를 `failed`로 종결한다. timeout, connection reset, malformed 응답, `409`, `502`/`503`/`504`/`530`처럼 원격 생성 여부가 불명확한 실패는 attempt를 `submitted`, 부모를 `queued`, `submissionState=reconciliation_required`로 유지해 동일 실행의 blind resubmit을 차단한다.
10. 상태 동기화는 API key, 고정 30초 timeout과 읽기 재시도 정책으로 `GET /api/v1/users/{userUuid}/simulations`를 호출하고 저장한 `simulation_name`과 exact match한다. 정확히 한 작업이면 기존 attempt에 연결하고, 정상 목록에서 일치 항목이 없으면 attempt를 실패로 종결해 제출 전 부모 상태를 복원한다. 둘 이상 일치하거나 목록 계약이 깨졌거나 호출이 실패하면 `not_found`로 오인하지 않고 기존 `reconciliation_required` 상태를 유지한다.
11. 취소 요청은 `LabServerGateway.cancel_simulation_job()`을 호출하며 Gateway 경로는 `POST /api/v1/users/{userUuid}/simulations/{labJobId}/stop`이다. 성공 payload의 wrapper `labJobId`, raw `user_uuid`/`simulation_id`, `stop_result` 상태 조합이 현재 작업과 정확히 일치할 때만 `stop_pending` 또는 취소 완료로 신뢰한다. `stop_pending`/`stopping`은 terminal이 아니므로 상태 polling을 계속한다.
12. 취소 `409` 등 실패 payload의 root 또는 `detail`에 terminal 상태가 있어도 그 객체의 사용자 UUID와 Lab 작업 ID가 현재 작업과 모두 정확히 일치할 때만 로컬 terminal 상태로 재조정한다. 식별자 누락·불일치·generic 문구는 로컬 상태를 바꾸지 않는다.
13. 취소 완료가 확인되면 결과 요약과 출력 필드를 동기화하고, 부분 아티팩트가 있으면 부모 시뮬레이션 `completed`, 없으면 `failed`로 후처리한다. 이미 terminal인 부모 상태는 덮어쓰지 않는다.
14. `WS /api/v1/jobs/{jobId}/monitor/ws`는 권한과 `labJobId`를 확인하고 필요하면 HTTP 상태를 1회 동기화한 뒤 upstream에 연결한다. client→upstream subscribe/pong은 전달하지만 upstream→client 메시지는 type별 allowlist로 변환하며 항상 backend `jobId`/`simulationId`만 넣고 Lab `user_uuid`/`simulation_id`/`simulation_name`을 제거한다.
15. 실행 조회 API의 `sync=true`는 Gateway 상태 상세로 실행 상태와 MPI 자원 캐시를 갱신하고, 일시 실패에는 메모리 TTL 쿨다운을 적용한다. `completed`/`failed` job도 MPI snapshot 유무와 관계없이 다시 조회하며 Lab이 서로 다른 terminal 상태를 반환하면 job snapshot, 최신 실행의 부모 status, job event를 교정한다. 부모 status partial writer는 해당 job이 최신이고 기대 job status인지 확인하는 동시에, 내부 metadata를 제거한 현재 공개 parameter revision이 job snapshot과 같은지 검사하고 DB UPDATE에도 내부 parameter/final snapshot exact precondition을 건다. 제출 이후 parameter revision이 달라졌으면 과거 job 상태로 부모를 덮지 않는다. terminal job 조회 결과가 stale non-terminal이면 기존 상태·오류·진행률·현재 단계·시각·terminal progress snapshot을 보존하고, 엄격히 검증된 MPI 정보만 보강한다. 부모 시뮬레이션도 회귀시키지 않는다. 로컬 `cancelled`는 사용자 취소 보호를 위해 재조회하지 않는다. `sync=false`는 DB 캐시만 읽으며 결과 metadata는 결과 도메인에서 별도 동기화한다.
16. Lab raw state는 `pending -> pending`, `building/running/stopping -> running`, `completed -> completed`, `failed -> failed`, `stopped -> cancelled`로 매핑한다.

## 과거 실행 입력 조회 및 새 세션 수동 불러오기 흐름

1. 실행 생성 시 사용자는 필수 `title`과 optional `description`을 지정한다. 제목은 trim 후 빈 문자열일 수 없고 설명의 빈 문자열은 `NULL`로 정규화한다.
2. `GET /api/v1/job-inputs?page={page}&pageSize={pageSize}&title={검색어}`는 인증 사용자 소유이면서 `labJobId`가 있는 Job을 최신순으로 페이지 조회한다. optional 제목 검색은 trim한 literal 부분 일치이며, 목록은 `jobId`, `title`만 반환하고 느린 마이그레이션 중인 빈 제목은 `jobId`로 대체한다. 시뮬레이션별 `GET /api/v1/simulations/{simulationId}/jobs`도 같은 제목 검색 규칙을 사용한다.
3. `PATCH /api/v1/jobs/{jobId}`는 Job 소유권을 확인하고 필수 제목과 수정 시각만 partial update한다. 제목이 같으면 no-op으로 처리하며 Lab Server는 호출하지 않는다.
4. 과거 실행 선택 화면은 목록의 제목으로 대상을 고르고 `GET /api/v1/jobs/{jobId}/input`의 제목·설명과 실제 원문으로 최종 확인한다.
5. `GET /api/v1/jobs/{jobId}/input`은 Job 소유권과 저장된 `(ownerAccountId, labJobId)` 매핑을 확인한 뒤 Lab `GET /api/v1/users/{userUuid}/simulations/{labJobId}/input`의 실제 `AA_PFM_input.TXT` 원문을 조회한다.
6. `GET /api/v1/jobs/{jobId}/input-payload`는 같은 권한·ID 검증 뒤 Lab `GET .../{labJobId}/input-payload`의 current dictionary version, 최상위·재사용 payload에서 항상 `null`인 template version과 서로 같은 원본 `tdbFile`, ordered public parameter identity와 `unmappedInputNames`를 조회한다. Lab이 template 파일을 읽지 않는 계약이므로 저장 case 이름이 현재 승인 catalog에 없어도 조회는 `200`으로 값을 보존한다.
7. API 서버는 두 Lab 응답의 `user_uuid`, `simulation_id`, 저장된 `lab_simulation_name`, exact field shape를 검증하고 Lab 내부 경로와 식별자를 공개 응답에서 제거한다.
8. 사용자가 `POST /api/v1/simulations`에 `sourceJobId`를 지정하면 새 빈 대화 세션 또는 명시한 연결 가능 세션을 준비하고, 과거 payload를 `lab_parameter_dictionary_v1` canonical snapshot으로 변환한다.
9. `unmappedInputNames`가 하나라도 있으면 과거 active assignment를 임의 추정하지 않고 `409 HISTORICAL_INPUT_MAPPING_REQUIRED`로 자동 불러오기를 중단한다. 저장 case가 현재 승인 catalog에 없으면 case를 추측하지 않고 `409 HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED`로 중단한다.
10. 검증된 snapshot은 새 시뮬레이션에 `ready`, `isExecutable=true`로 저장하고 같은 snapshot의 `lab-simulation-request.json` 미리보기를 생성한다. 원본 Job, Lab 작업과 기존 시뮬레이션은 수정하지 않는다.
11. `LabServerGateway.fetch_simulation_job_input_preview()`와 `fetch_simulation_job_input_payload()`는 공개 Lab Gateway에 API Key를 포함한 실제 GET 요청을 보내고, 30초 timeout과 읽기 재시도 정책을 사용한다. 입력 원문, ordered parameter 값과 unmapped input 이름은 운영 로그 요약에서 제외한다. 로컬 `job-inputs` 목록·검색과 Job 제목 변경은 외부 호출 없이 사용할 수 있다.

## 결과 조회 및 파일 다운로드 흐름

1. 사용자가 결과 목록 또는 상세를 요청한다.
2. `WorkbenchAccessService` 가 시뮬레이션 또는 결과 접근 권한을 검증한다.
3. `WorkbenchResultSynchronizationService` 가 랩서버 상태, 출력 요약, 출력 필드, 로그/BASIC 요약을 먼저 읽어 `simulation_results` 의 결과 상태(`completed`/`failed`) 와 요약 캐시를 갱신한다. 최신 출력 요약은 `fields` object, `total_fields`, `total_size_bytes` exact shape로 검증하며 public `totalFiles`는 각 field의 `vtr_files + pvtr_files` 합으로 계산한다. 내부 `app_directory`는 public summary에 넣지 않는다. 이때 랩서버 상태가 `pending`, `running` 같은 진행 상태이면 결과 레코드 생성 여부와 무관하게 active `simulation_jobs.status` 를 먼저 동기화하고, `completed`, `failed`, `stopped`/`cancelled` 같은 종료 상태이고 실행 작업이 아직 `submitted`, `pending`, `running` 이면 `simulation_jobs.status` 도 같은 종료 상태로 동기화한다. 실행·결과 상태에서 부모 시뮬레이션 상태를 계산할 수 있고 해당 작업이 시뮬레이션의 최신 실행이면 `simulations.status` 도 함께 보정한다. 과거 실행 결과는 자신의 job/result 상태만 갱신하고 부모 시뮬레이션 상태는 덮어쓰지 않는다. 출력 파일 메타데이터는 DB 에 저장하지 않는다. Lab Gateway 가 Cloudflare Tunnel 530 같은 일시 장애를 반환하면 기존 결과 캐시를 보존하고 현재 동기화만 건너뛴다.
4. 결과 상세 조회의 `files` 배열은 실행 작업 Lab request snapshot + 로그/BASIC 텍스트 파일 항목만 포함하며, job snapshot이 없는 기존 데이터는 시뮬레이션 최신 request preview로 fallback 한다. 실제 Lab-generated solver input을 뜻하지 않으며 output 파일 카탈로그는 별도 엔드포인트에서 라이브로 조회한다.
5. 사용자가 특정 필드 파일 목록을 요청하면 `WorkbenchResultService` 가 lab 서버에서 해당 필드 파일 목록을 1 회 받아와 from/to 타임스텝 필터 적용 후 메모리에서 page/size 슬라이스를 반환한다.
6. 랩서버가 output 파일 목록 pagination 을 지원하지 않으므로 백엔드는 lab 응답을 받아 메모리에서 페이지네이션하고, 응답 크기를 최대 100 개로 제한한다.
7. 파일 다운로드는 `fileId` 토큰을 디코딩해 INPUT(job Lab request snapshot, 없으면 legacy 시뮬레이션 request preview) / OUTPUT(lab download) / LOG / METADATA 중 어떤 경로로 가져올지 결정하고 attachment 응답을 반환한다.
8. job detail의 `inputFile.path`는 `generated/...` 같은 상대 경로를 보존하지만 Windows/POSIX 절대 경로는 `[REDACTED_PATH]`로 마스킹한다.
9. timestep content는 Lab 응답의 사용자/job/field/timestep identity와 청크 manifest shape를 검증한 뒤 공개 allowlist DTO로 변환한다. `user_uuid`, `simulation_id`와 임의 upstream 필드는 브라우저 응답에서 제거한다.
10. 프론트가 manifest의 `content_version`과 1-based chunk 번호로 content chunk API를 호출하면 API 서버는 Lab의 번호 기반 binary endpoint를 같은 값으로 호출한다. 각 청크의 원본 bytes와 range/version/number 헤더만 전달하며 서버에서 연결·XML 복원·DB 저장을 수행하지 않는다.

## Dohyen 추가 분석 흐름

1. 사용자는 `completed` 또는 `stopped` 일반 결과 작업의 field 파일 목록 `items[].timestep` 중 실제 output timestep을 선택해 `POST /api/v1/results/{resultId}/derived-outputs/dohyen`으로 분석을 요청한다. `stopped` 작업은 Lab의 선택 timestep input artifact 검증을 통과해야 한다.
2. `ResultController -> WorkbenchResultService`는 결과 접근 권한과 연결된 Lab 작업을 확인한 뒤, 공개 Lab Gateway `POST /api/v1/pfm/users/{userUuid}/simulations/{labJobId}/derived-outputs/dohyen`에 `output_timestep`만 전송한다. terminal 상태 및 `stopped` artifact 검증은 Lab 계약에 따라 upstream이 판단하며, 생성 요청은 응답 유실 시 중복 분석을 만들 수 있으므로 자동 재시도하지 않는다.
3. 응답의 simulation/tool/source timestep/status URL/content URL/provenance를 요청 대상과 대조한 뒤, 공개 allowlist lifecycle DTO만 반환한다. 이 과정은 기존 simulation, job, result, 일반 시각화 세션을 변경하거나 취소하지 않으며 DB에 Dohyen 상태를 저장하지 않는다.
4. 프론트는 같은 result ID와 timestep으로 `GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}`을 폴링한다. API 서버는 매 호출에서 Lab 상태를 다시 조회하고 nullable lifecycle/error 값을 검증·정제한다.
5. 상태가 `completed`이면 프론트는 content endpoint를 호출한다. 서버는 Lab manifest에서 작업·`tool=dohyen`·`source_timestep` identity, 고정 field `ElectricPotential_V`, snapshot과 파일 범위를 검증하고 `tool`, `sourceTimestep`을 보존한 Dohyen 전용 manifest DTO로 반환한다.
6. 프론트는 manifest의 `contentVersion`과 `1..totalChunks` 번호로 Dohyen content chunk API를 호출한다. API 서버는 매 요청을 Lab 번호 기반 binary endpoint에 전달하고 원본 bytes와 range/version/number 헤더만 반환하며, 청크 연결·XML 복원·DB 저장은 수행하지 않는다. `409`이면 프론트가 기존 bytes를 폐기하고 Dohyen manifest부터 다시 조회한다.
6. 프론트는 이 본문을 일반 simulation 결과와 같은 방식으로 별도 팝업 시각화에 사용한다. 분석이 `queued`, `running`, `failed`이면 content 요청은 `409`로 변환하며, 원본 simulation을 취소하거나 기존 뷰를 닫지 않는다.

## 부분 결과 폴링 흐름

랩서버 작업이 끝나기 전에도 출력 파일이 누적되는 동안 결과를 보여주려면 다음 폴링 패턴을 따른다.

1. 사용자가 `POST /api/v1/simulations/{simulationId}/jobs` 로 실행을 제출하고 `jobId` 를 받는다.
2. 클라이언트는 `GET /api/v1/jobs/{jobId}` 를 일정 주기로 폴링한다. 기본 `sync=true` 응답은 랩서버 HTTP 상태 상세로 실행 상태와 MPI 자원 캐시를 갱신하지만, 출력 파일/로그/BASIC 기반 결과 메타데이터는 갱신하지 않는다.
3. 결과 화면 진입 여부가 필요하면 클라이언트는 결과 도메인 엔드포인트(`GET /api/v1/simulations/{simulationId}/results` 또는 `GET /api/v1/results/{resultId}`)를 조회한다. 이 응답의 `summary.fields` 와 `summary.fieldSummaries` 가 사용 가능한 필드 셀렉터의 입력이 된다.
4. 사용자가 필드를 선택하면 클라이언트는 `GET /api/v1/results/{resultId}/fields/{fieldName}/files?refresh=true&page=1&size=100` 를 호출해 해당 필드 파일을 강제 동기화하고 타임스텝 목록을 받는다.
5. 진행 중에는 활성 필드에 대해 `refresh=true` 를 붙여 같은 엔드포인트를 주기적으로 다시 호출한다. `total` 이 증가하면 새 타임스텝이 생성됐다는 의미이며, `items[].timestep` 으로 정렬해 누적 표시한다.
6. 폴링 종료 판정은 `summary.jobStatus` 또는 `GET /api/v1/jobs/{jobId}` 의 `status` 가 `completed`, `failed`, `cancelled` 중 하나가 되면 멈춘다. `cancelled` 여도 부분 결과는 그대로 유효하므로 화면을 닫지 않는다.
7. 결과 detail 의 `status` 필드는 아티팩트 유무 기반이라 사용자 취소 시에도 부분 결과가 있으면 `completed` 로 표시될 수 있다. 실행 종료 여부 판단은 항상 `summary.jobStatus` 를 우선한다.

## 시각화 흐름

1. 사용자가 결과 기반 시각화 생성 요청을 보낸다.
2. 서비스가 결과 접근 권한을 검증하고 `VisualizationGateway` 호출 payload 를 만든다. 이때 Trame 세션 생성 body 의 `simulation_id` 는 결과에 연결된 실행 작업의 `lab_job_id` 를 사용하며, body 는 `user_uuid`, `simulation_id`, `config` 만 포함하고 `live` 필드는 포함하지 않는다.
3. 실행 상태 snapshot에 PFM이 만든 `trame_session_id`가 있으면 먼저 그 세션을 GET 검증한다. 같은 결과·소유자의 operable 로컬 매핑이 있으면 설정을 적용해 기존 public `visualizationId`를 반환하고, 매핑이 없으면 새 public 매핑만 만든다. `404`/`error`이면 기존 mapping을 `failed`로 표시하고 새 Trame session POST를 시도한다.
4. 새 세션을 만들거나 유효한 PFM 세션을 채택하면 public `visualization_uuid`와 internal `trame_session_id`를 분리해 저장한다. 동시 저장 충돌에서 새로 POST한 orphan만 닫고 PFM 공유 세션은 닫지 않는다.
5. `GET /api/v1/visualizations/{visualizationId}`는 upstream field/timestep/status/error를 동기화한다. operable 세션이 `404`이면 같은 public ID로 새 session을 만들고 이전 internal ID가 일치할 때만 compare-and-swap한다. 동시 재생성 loser는 자신이 만든 세션을 닫고 승자 mapping을 반환한다.
6. `created`, `active`만 제어 가능하다. `closing`, `closed`, `failed`에서 수정, screenshot/latest/refresh, control, composite/export, WebSocket을 요청하면 upstream을 호출하지 않고 `409`다. 제어 불가 상태도 상세 조회는 허용하지만 `websocketUrl=null`이며 실패 진단은 안전한 `errorMessage`로 제공한다.
7. 종료는 upstream DELETE 전에 `closing` intent를 저장한다. 성공 또는 upstream `404`는 `closed`, 명확한 non-404 4xx는 이전 상태 복원, timeout/5xx는 `closing` 유지다. 이후 상세 조회·종료 재요청은 같은 internal session 종료를 재조정한다.
8. field/timestep/colormap/view/preset 단일 제어 body는 optional non-null 필드다. 생략은 upstream 기본값을 적용하지만 명시적 `null`은 `422`다. composite의 `panels[].sessionId`는 public UUID로 권한 검사 후 internal ID로 변환한다.
9. export 생성 응답은 `job_id`, 요청 session/type, status, finite `progress`, 0 이상 `planned_frames`, non-empty `created_at`을 검증한다. 로컬 mapping에는 사전 조회한 부모 값이 아니라 실제 검증 완료된 생성 응답의 `session_id`를 `source_trame_session_id` snapshot으로 저장하고, 이후 상태/manifest/cancel identity 검증은 부모의 현재 session이 아니라 이 snapshot을 사용한다.
10. export status/cancel은 전체 Export Job의 progress/planned frames/partial/files/environment/lifecycle timestamp/error 타입과 file item shape를 검증한다. manifest는 version, source identity, lifecycle, request/environment, files/logs와 timestamp/null shape까지 검증하고 request snapshot을 type별 공개 DTO로 재검증해 미정의 top-level/nested key를 거부한다. 불일치하면 로컬 상태를 갱신하지 않고 `502`다.
11. export/manifest/cancel 공개 JSON은 문서화된 top-level/nested allowlist만 남기고 `session_id`, `user_uuid`, `simulation_id`, `environment`, 내부 경로/URL과 미정의 필드를 재귀 제거한다. 개별 artifact 다운로드는 안전한 상대 경로인지 확인한 뒤 같은 export job의 검증된 manifest `files[].relative_path` exact member인 경우에만 파일 Gateway를 호출한다. 단일 파일은 manifest의 media type/size/optional SHA-256와 대조하고, 여러 파일의 전체 다운로드는 non-empty ZIP만 허용하며 manifest와 불일치하는 JSON/HTML 오류 문서나 다른 metadata 불일치는 `502`로 거부한다. manifest가 JSON artifact를 선언한 경우에는 일치하는 정상 JSON을 허용한다. artifact/manifest 본문은 DB에 저장하지 않으며 export create timeout을 blind retry하지 않는다.
12. 직접 Trame viewer/WebSocket URL과 internal ID는 브라우저에 전달하지 않는다. 인증된 viewer relay가 별도로 제공되기 전까지 `viewerUrl`은 `null`이고 공개 WebSocket은 `/api/v1/visualizations/{visualizationId}/ws`만 사용한다.
