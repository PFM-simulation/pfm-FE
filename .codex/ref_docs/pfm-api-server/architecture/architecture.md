# Architecture

## 개요

이 프로젝트는 FastAPI를 사용하지만, 코드 구조는 Spring 스타일 계층형 아키텍처를 따른다.
핵심 흐름은 `Controller -> Service -> Repository -> MySQL` 이며, 외부 시스템 연동은 별도의 Gateway 클래스로 분리되어 있다.
최상위 패키지는 계층이 아니라 도메인으로 분리하며, 각 `app/<domain>` 아래에 Controller, Service, Repository, Entity, Schema를 둔다. 여러 도메인이 공유하는 인프라는 `app/shared/core`, 조립은 `app/application_dependency_container.py`가 담당한다.
운영 로그는 `request_id`, `trace_id`, `simulation_id` 를 기준으로 외부 연동 구간과 시뮬레이션 상태 전이를 함께 추적하도록 설계한다.

## 레이어 구조

- `Controller`: HTTP 요청과 응답 DTO를 처리하고 인증 컨텍스트를 서비스로 전달한다.
- `Service`: 유스케이스 중심 비즈니스 로직을 수행한다.
- `Repository`: MySQL 쿼리와 엔터티 매핑만 담당한다.
- `Entity`: DB 저장 구조를 표현한다.
- `Schema`: 요청과 응답 DTO를 표현한다.
- `Core`: `app/shared/core`에서 예외 처리, 설정, DB 연결, 외부 게이트웨이 공통 인프라를 제공한다. 인증처럼 한 도메인에 속하는 컴포넌트는 해당 도메인에 둔다.
- `Gateway`: AI, Lab Server, Visualization 외부 연동 경계를 제공한다. HTTP 호출과 응답 매핑, 실패 시 fallback 처리까지 담당한다.
- `Logging`: Request Trace Middleware, JSON Formatter, UpstreamRequestLogger, LogTagResolver, HttpLogSanitizer 로 tag 기반 구조화 운영 로그와 안전한 HTTP/WebSocket payload 요약 로그를 제공한다.
- `Support`: 컨트롤러·게이트웨이·서비스가 공유하는 보조(Support) 유틸 컴포넌트(`DurationCalculator`, `ErrorMessageSanitizer`, `WebsocketCloseFrameReader`, `CurrentDateTimeProvider`)를 단일 구현으로 제공한다. 재사용 가능한 보조 로직이 여러 컴포넌트에 중복되지 않도록 `app/shared/core/support` 패키지에 모은다. 사용자 기능에서 쓰는 현재 시각은 `CurrentDateTimeProvider` 가 대한민국 표준시(KST, UTC+09:00)로 제공한다.

## 데이터 흐름

기본 요청 흐름:
`Client -> Controller -> Service -> Repository -> MySQL`

인증 보호 요청 흐름:
`Client -> AuthenticationDependency -> AuthenticationRequestContextManager -> Controller -> Service -> Repository -> MySQL`

API Key 허용 Lab 참조 조회 흐름:
`Client -> AuthenticationDependency -> ApiKeyAuthenticationService -> SimulationController -> Simulation Service -> LabServerGateway`

CMS 공개 조회 흐름:
`Client -> CmsContentController -> CmsContentService -> CmsContentRepository -> MySQL`

CMS 관리자 수정 흐름:
`Client -> AuthenticationDependency -> CmsContentController -> CmsContentService(admin 검증) -> CmsContentRepository -> MySQL`

CMS 파일 자산 흐름:
`Client -> AuthenticationDependency -> CmsContentController -> CmsAssetService -> CmsAssetRepository -> MySQL(cms_assets)`

피드백 form 흐름:
`Client -> AuthenticationDependency -> FeedbackFormController -> FeedbackFormService -> FeedbackFormRepository -> MySQL`

외부 연동 요청 흐름:
`Client -> Controller -> Service -> Gateway -> External System`

운영 추적 흐름:
`Client -> RequestTraceMiddleware(tag/payload/masking) -> Service Lifecycle Log -> HttpGatewayClient / UpstreamRequestLogger -> External System`

## 애플리케이션 시작 구조

1. `ApplicationFactory.create_application()` 이 FastAPI 인스턴스를 생성한다.
2. `ApplicationLoggingConfigurator` 가 루트 로거를 JSON 구조화 로그 형식으로 설정한다.
3. `ApplicationCorsConfigurator` 와 `RequestTraceMiddleware` 가 전역 미들웨어로 등록된다.
4. startup 이벤트가 `ApplicationDependencyContainer.initialize_infrastructure()` 를 호출한다.
5. `MysqlAuthenticationSchemaInitializer` 가 서비스 운영 테이블을 생성한다.
6. `MysqlCmsSchemaInitializer` 가 MySQL CMS 콘텐츠와 파일 자산 테이블을 생성한다.
7. `MysqlFeedbackFormSchemaInitializer` 가 피드백 form 3테이블을 생성한다.
8. `AdminAccountBootstrapService` 가 `.env` 기반 기본 관리자 계정을 필요 시 생성한다.
9. `ApplicationExceptionHandler` 가 공통 `ApplicationException` 응답 포맷을 등록한다.
10. 인증, CMS, 피드백 form, 관리자, 워크벤치, 시스템 컨트롤러가 순서대로 라우트를 등록한다.

## 운영 배포 구조

GitHub Actions를 사용할 수 없는 운영 환경에서는 루트의 `deploy-poller.sh`가 `origin/main`의 SHA를 주기적으로 확인한다.
새 커밋이 감지되면 중복 실행 방지 lock을 잡은 단일 프로세스가 `deploy.sh`를 호출한다.
`deploy.sh`는 저장소를 `origin/${TARGET_BRANCH}`로 강제 동기화한 뒤 Docker Compose 스택을 재빌드하고 API 컨테이너가 `Up` 상태가 될 때까지 확인한다.
마지막 성공 배포 SHA와 lock 파일은 기본적으로 `.git/pfm-deploy` 아래에 저장되며, 운영에서는 tmux 세션으로 `deploy-poller.sh`를 장기 실행한다.
자세한 실행 방법은 `docs/architecture/deployment.md`를 따른다.

## 인증 흐름

1. 일반 보호 엔드포인트는 `AuthenticationDependency.ensure_authenticated_request()`를 사용한다.
2. DB를 사용하지 않는 parameter dictionary, input template 목록/상세, TDB 목록/preview/capabilities GET 6개만 `ensure_authenticated_or_api_key_request()`를 사용한다.
3. `ApiKeyAuthenticationService`는 `API_SERVER_API_KEY`와 `X-API-Key`를 상수 시간으로 비교한다. 설정값이 비어 있거나 일치하지 않으면 기존 Bearer JWT 인증으로 폴백한다.
4. API Key 인증 성공 시 MySQL 계정·세션을 조회하지 않고 최소 권한 요청 컨텍스트만 저장하며 이메일 검증과 `X-New-Access-Token` 발급을 수행하지 않는다.
5. JWT 인증은 `AccountAuthenticationService`와 `JwtAccessTokenService`가 Authorization 헤더의 Bearer access token 서명, 만료, `sub` 클레임을 검증한다.
6. `users`에서 계정을 조회해 활성 상태를 확인하고 `AuthenticatedAccountDto`로 변환한다.
7. 보호 API와 WebSocket은 `AccountEmailVerificationService`로 이메일 인증 완료 여부를 확인한다. `PFM_ADMIN_LOGIN_ID` 환경변수로 생성된 기본 관리자 계정만 예외다.
8. 로그인, refresh, logout, 내 프로필 조회, 이메일 인증 코드 발송/확인 API는 이메일 인증 전에도 접근할 수 있다. 비밀번호 재설정 API는 JWT 없이 공개 경로에서 동작하되, 계정에 이미 인증된 이메일이 일치할 때만 인증 코드를 발송한다.
9. 검증된 인증 계정을 `request.state`에 저장하고 JWT 인증 HTTP 응답에는 만료 시간이 갱신된 JWT를 `X-New-Access-Token` 헤더로 내려준다.
10. 컨트롤러는 `AuthenticationRequestContextManager`로 인증 계정을 읽어 서비스에 전달한다.
11. 워크벤치 DB 리소스는 API Key 허용 대상이 아니며 `WorkbenchAccessService`가 JWT 인증 계정의 소유자 또는 관리자 여부를 검증한다.

## API 처리 흐름

- 공개 인증 API:
  `AccountAuthenticationController -> AccountAuthenticationService / AccountEmailVerificationService / AccountPasswordResetService -> AccountRepository / AccountEmailVerificationRepository / AccountRequestRepository / AccountSessionRepository`
- 관리자 API:
  `AdministrationController -> AdministrationService -> AccountRepository / AccountRequestRepository / SimulationRepository / LabServerGateway`
  - 노드 모니터링 API는 `AdministrationService` 가 `UserRole.ADMIN` 또는 `UserRole.KMU_CMSL` 을 검증한 뒤 `LabServerGateway` 로 위임하고, 랩서버 응답을 관리자 응답 DTO로 변환한다. `availableCpuSlots`는 `totalCpus - reservedCpus - usedCpuSlots` 기반 조회 시점 추정치이며, `/proc/stat` sample 실패 시 1분 load average를 보수적으로 사용한다. `UserRole.KMU_CMSL` 은 노드 상태 열람과 피드백 form 작성/관리만 추가로 허용되며 사용자/시뮬레이션/CMS 관리자 기능에는 접근할 수 없다.
- CMS 공개/관리자 API:
  `CmsContentController -> CmsContentService / CmsAssetService -> CmsContentRepository / CmsAssetRepository`
  - 공개 조회는 인증 없이 `pages`, `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups` 테이블을 읽는다.
  - 파일 조회는 `cms_assets.content_data` 에 저장된 바이너리를 직접 반환하며 Supabase Storage URL로 리다이렉트하지 않는다.
  - 파일 업로드는 `/api/v1/admin/cms/assets/uploads` 로 제공하며, 파일 가져오기는 단건 `/api/v1/admin/cms/assets` 와 배치 `/api/v1/admin/cms/assets/batch` 를 제공한다.
  - 파일 삭제는 `/api/v1/admin/cms/assets/{assetId}` 로 제공하며, CMS 콘텐츠나 페이지에서 참조 중인 자산은 `409 CONFLICT` 로 차단한다.
  - 파일 업로드, 파일 가져오기, 파일 삭제와 생성/수정/삭제는 `AuthenticationDependency` 로 인증한 뒤 서비스 계층이 `UserRole.ADMIN` 을 추가 검증한다.
  - `CmsStorageUrlPolicy` 는 페이지 JSON과 게시물 데이터에 Supabase Storage URL이 저장되거나 응답되는 것을 차단한다.
  - `CmsContentService` 는 `*_asset_id` 단일 참조와 `*_asset_ids` 다중 참조 배열이 양의 정수 asset ID 형식인지 검증한다.
  - Supabase Auth는 사용하지 않고 현재 서비스의 `users.role` 값 중 `admin` 만 CMS 관리자 권한 기준으로 사용한다. `kmu_cmsl` 은 CMS 관리자 권한이 아니다.
- 피드백 form API:
  `FeedbackFormController -> FeedbackFormService -> FeedbackFormRepository`
  - 모든 피드백 form API는 인증된 사용자만 접근한다.
  - form/column 생성·수정·삭제와 row 작성은 서비스 계층에서 `UserRole.ADMIN` 또는 `UserRole.KMU_CMSL` 로 제한한다.
  - row 수정·삭제는 작성자 본인만 가능하며, 타인이 작성한 row 는 같은 권한 사용자라도 열람만 가능하다.
  - 질문 컬럼의 `dataType` 은 metadata 이며, 실제 답변 값은 `feedback_form_cell_values.value_text` 에 문자열로 저장한다.
  - row 작성 시 `authorUserId` 와 `jobId` 를 함께 저장하지만, row 값이 job 의 실제 합금/조성/파라미터와 일치하는지는 검증하지 않는다.
- 워크벤치 채팅 API:
  `ChatSessionController -> WorkbenchChatService -> ChatSession / ChatMessage / ChatMessageFeedback / Simulation 하위 서비스`
  - 세션 삭제는 `WorkbenchChatSessionService` 가 랩서버 결과 삭제를 먼저 수행한 뒤 `ChatSessionRepository` 의 로컬 cascade 삭제를 호출한다.
  - AI assistant 메시지 좋아요/싫어요 피드백은 `WorkbenchChatMessageFeedbackService` 가 ADMIN/KMU_CMSL 권한과 assistant 메시지 여부를 검증한 뒤 `chat_message_feedbacks` 에 저장한다.
  - LLM proxy의 canonical `lab_parameter_dictionary_v1` 응답은 `WorkbenchChatMessageService -> WorkbenchSimulationService -> WorkbenchSimulationCommandService` 경로에서 검증·저장한다. Controller나 Gateway는 파라미터를 DB 형태로 조립하지 않는다.
- 워크벤치 시뮬레이션 API:
  `SimulationController -> WorkbenchSimulationService -> Draft / Query / Command / InputTemplate / Parameter / Preview / ThermodynamicDatabase / Validation 서비스`
  - `WorkbenchSimulationInputTemplateService`는 Lab의 승인된 7개 case 목록과 선택 case 상세의 현재 active 기본값을 읽기 전용으로 검증해 camelCase DTO로 반환한다. 상세 응답이 권위 있는 기본값 출처이며 API 서버는 Python GUI나 과거 공통값으로 default를 합성하지 않는다.
  - `WorkbenchSimulationThermodynamicDatabaseService`는 Lab의 현재 정렬된 TDB 파일 catalog와 선택 TDB의 원문·원소·상·상별 허용 원소를 조회·검증해 camelCase DTO로 변환한다. 원소와 `LIQUID:L` 같은 phase identifier는 대소문자·별칭 정규화나 type suffix 제거 없이 TDB 원문 token 그대로 보존한다. TDB detail 요청은 안전한 단일 파일명만 URL-encoding해 Gateway로 보내고, upstream 파일명 일치·원문 UTF-8 byte 크기·원소/상 count·상별 원소의 exact identifier 참조 관계를 검증한다. non-null 실행 선택값은 catalog exact membership만 검사하고 template 또는 alloy family와 결합하지 않으며, 생략하면 Lab template 기본 TDB를 유지한다.
  - `WorkbenchSimulationParameterDictionaryService`는 Lab dictionary 조회·검증을 수동 PUT과 자동 migration에 공통 제공한다. `WorkbenchSimulationParameterMigrationService`는 Query/Draft/Command/Execution 서비스가 legacy 값을 실제 사용할 때 이를 호출해 current/final snapshot과 preview를 full-snapshot CAS로 저장한다.
  - 자동 migration은 저장된 값이 현재 공식 case이면 해당 template을 사용하고, case가 없거나 알 수 없으면 유사도 추측 없이 고정 reference `alsi_dendritic`을 로드한다. 이미 canonical이면 외부 조회와 write가 없고, `queued`/`running`, mapping/contract 실패와 CAS 충돌은 부분 저장 없이 종료한다.
  - 실행 가능한 canonical 초안은 생성 출처와 무관하게 `parameters.inputTemplate`에 Al 4개 또는 NdFeB 3개 공식 case 중 하나를 명시한다. Detail 기반 수동 저장은 `inputTemplateVersion`을 함께 보존해 선택 파일 변경을 제출 시점에 검출하고, dictionary 기반 빈 편집 또는 LLM snapshot은 이 token을 `null`로 둘 수 있다.
  - 입력 preview는 `lab-simulation-request.json` outbound snapshot이다. 기본 preview에는 실행 옵션인 TDB가 없고 실제 제출 snapshot에는 선택한 `tdb_file`이 포함될 수 있다. 실제 `AA_PFM_input.TXT`와 runtime package materialization은 Lab Server 책임이다.
- 워크벤치 실행 API:
  `SimulationExecutionController -> WorkbenchExecutionService -> Command(facade) / Query 서비스`
  - Command facade 는 다음 6개 책임 단위 서비스로 위임된다:
    `Submission / Cancellation / StatusSynchronization / LabMonitorStateMapping / ExecutionStatusSyncEventComposer / LabUpstreamErrorClassifier`
- 실행 모니터링 WebSocket:
  `SimulationExecutionController -> ExecutionMonitorWebsocketProxyService -> Lab Server 모니터링 WebSocket`
  - 프록시는 client/upstream 메시지를 그대로 릴레이한다. 브라우저는 연결 후 10초 안에 `subscribe`를 보내고 application-level `ping`에 `pong`으로 응답한다.
- 결과 API:
  `ResultController -> WorkbenchResultService -> WorkbenchResultSynchronizationService(facade)`
  - 동기화 facade 는 다음 3개 책임 단위 컴포넌트로 위임된다:
    `LabResultUpstreamPayloadFetcher / ResultArtifactInterpreter`
    출력 파일 카탈로그는 DB 에 보관하지 않고 결과 도메인 엔드포인트가 호출 시점에 lab 에서 라이브로 가져와 메모리에서 페이지네이션한다.
  - vtk.js 직접 렌더링용 timestep 총 개수와 PVTR/VTR content 조회는 `ResultController -> WorkbenchResultService -> LabServerGateway` 흐름의 인증 프록시로 처리한다. 일반 content는 Lab manifest와 번호 기반 binary chunk를 분리해 프론트에 전달하며 API 서버에서 청크를 연결하거나 XML 파일로 복원하지 않는다. timestep 조회는 `total_timesteps` 단일 필드만 반환하고 랩서버 manifest/chunk를 DB에 저장하지 않는다. 이 값은 개수일 뿐 실제 label 목록이 아니므로 실제 label은 field files의 `items[].timestep`을 사용한다.
  - Dohyen 추가 분석도 같은 결과 도메인 경로에서 실제 output timestep으로 Lab Gateway를 호출한다. Lab Server는 `completed` 또는 선택 timestep input artifact 검증을 통과한 `stopped` 작업만 수락하며, API 서버는 로컬 완료 상태로 이를 선차단하지 않는다. 요청·상태·manifest·번호 기반 binary chunk는 로컬 lifecycle을 만들지 않고 실시간 프록시하며, 일반 simulation·result·시각화 세션을 수정하거나 취소하지 않는다. Dohyen manifest는 일반 output DTO로 재해석하지 않고 `tool=dohyen`, `sourceTimestep`, 고정 field `ElectricPotential_V`를 보존하는 전용 DTO로 반환하며, API 서버는 청크를 연결하거나 XML로 복원하지 않는다.
- 시각화 API:
  `VisualizationController -> WorkbenchVisualizationService -> VisualizationGateway / VisualizationExportRepository`
  - public camelCase DTO를 Trame snake_case 계약으로 변환한다. 공개 path와 DTO에는 API 서버 `visualizationId`만 사용하고, 소유권 확인 뒤 `visualizations.trame_session_id`로 변환해 upstream path/body에 사용한다. composite의 nested `panels[].sessionId`, export의 object `timeRange`와 `trigger`까지 명시적으로 변환·검증한다.
  - Trame 통합 control의 invalid field는 no-op이고 timestep은 active field 범위로 clamp되므로, 서비스는 요청 원본이 아니라 업스트림이 실제 적용한 field/timestep을 로컬 시각화 상태에 반영한다.
  - export 생성 성공 시 upstream `export_job_id`와 부모 `visualizations.id`, 타입, 상태를 `visualization_exports`에 저장한다. 상태·manifest·취소·다운로드 요청은 `(visualization_uuid, export_job_id)` exact mapping과 시각화 소유권을 먼저 검증하고, 상태·취소 응답의 lifecycle 변경을 로컬 매핑에 동기화한다.
  - job/session/export create는 새 원격 resource를 만들므로 timeout 후 blind retry하지 않고 저장된 mapping 또는 upstream 상태를 먼저 reconcile한다.
- 시스템 API:
  `SystemController -> SystemService`

## 데이터 저장 흐름

- 인증 상태는 `users`, `account_email_verifications`, `account_requests`, `user_refresh_tokens` 테이블에 저장된다. `users.email` 은 인증 완료 후에만 저장하며, 기존 사용자와 신규 승인 직후 사용자는 `null` 이다. `account_email_verifications` 는 이메일 인증 코드와 비밀번호 재설정 인증 코드를 함께 저장한다. `user_refresh_tokens` 는 JWT가 아닌 opaque refresh token 해시만 저장하며 access token 검증에는 사용하지 않는다.
- CMS 상태는 `cms_assets`, `pages`, `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups` 테이블에 저장된다. 이미지와 첨부 파일은 Supabase Storage URL이 아니라 업로드 또는 참조 스토리지 import 로 생성한 `cms_assets` 바이너리와 asset ID 참조로 관리한다. 대표 이미지/썸네일은 `*_asset_id` 단일 컬럼을 사용하고, 게시글/갤러리/멤버 등 여러 이미지는 `image_asset_ids` JSON 배열로 연결한다.
- 피드백 form 상태는 `feedback_forms`, `feedback_form_columns`, `feedback_form_cell_values` 테이블에 저장된다. row 별 답변은 별도 row 테이블 없이 `row_uuid` 로 cell 값 행들을 묶고, 모든 값은 문자열로 저장한다. form/column/row 삭제는 `deleted_at` 기반 soft delete 로 처리한다.
- 워크벤치 상태는 `chat_sessions`, `chat_messages`, `chat_message_feedbacks`, `simulations`, `simulation_jobs`, `simulation_job_events`, `simulation_results`, `visualizations`, `visualization_exports` 테이블에 저장된다. `chat_message_feedbacks` 는 AI 학습용 assistant 메시지 좋아요/싫어요 피드백을 보관하고, `simulations` 는 현재 초안/최신 Lab outbound request preview를 보관한다. 과거 typed/raw `simulations` JSON은 bulk backfill하지 않고 상세/preview/채팅/PATCH/LLM/실행 제출처럼 실제 사용되는 시점에 canonical JSON으로 원자적 교체한다. `simulation_jobs` 는 제출 당시 파라미터와 Lab 요청 snapshot을 별도로 보관하며 이 불변 과거 snapshot은 latest template로 다시 쓰지 않는다. `simulation_jobs`의 input snapshot은 실제 Lab-generated `AA_PFM_input.TXT`의 권위 있는 사본이 아니다. `visualizations`는 공개 `visualization_uuid`와 내부 `trame_session_id`를 별도 unique 컬럼으로 매핑하고, `visualization_exports`는 upstream artifact가 아니라 시각화별 export job 소유권과 마지막 lifecycle 상태만 보관한다.
- 결과 출력 파일 메타데이터는 의도적으로 DB 에 저장하지 않는다. 영구 보관/오프라인 열람/후처리 요구사항이 없는 현재 단계에서는 DB 캐시가 즉시 무효화되는 1 회용 캐시에 불과하므로, 모든 출력 파일 목록은 결과 도메인 엔드포인트 호출 시점에 lab 서버에서 직접 라이브로 가져온다. 다운로드 식별자는 (파일 유형·필드·타임스텝·파일명) 의 base64url 토큰으로 무상태 인코딩한다.
- 애플리케이션 계층에서는 Enum을 사용하고, 저장소 계층에서 소문자 문자열로 변환해 DB에 저장한다.
- 외부 공개 식별자는 원칙적으로 UUID 컬럼을 사용하고, MySQL 내부 조인에는 `BIGINT` PK를 사용한다. 시각화 public `visualization_uuid`와 Trame `trame_session_id`는 서로 다른 식별자로 취급하며 후자는 public response와 브라우저 URL에 노출하지 않는다. export API는 upstream `export_job_id`를 기존 공개 식별자로 유지하며 `visualization_exports.visualization_id`로 로컬 부모를 매핑한다.

## 외부 연동 구조

- `AiChatGateway`: 채팅 보조 응답 요청 경계
- `SmtpVerificationMailGateway`: 이메일 인증 코드, 비밀번호 재설정 코드, 신규 계정 승인 요청 알림 발송 경계. 범용 SMTP 설정으로 인증/알림 메일을 발송하며, 기본 예시는 연구실 대표 Gmail SMTP 서버다.
- `LabServerGateway`: 랩서버 연동 facade. 내부적으로 `LabServerRestGateway`(parameter dictionary, 입력 템플릿 목록/상세, 과거 입력 원문/current-version payload, Dohyen 분석 요청·상태·청크 manifest/binary chunk, 제출 응답 유실 재조정, HTTP 상태 상세/제출/취소/결과/노드 모니터링), `LabMonitorWebsocketGateway`(모니터 WebSocket 보조), `LabServerConfigurationReader`, `LabRequestPathFactory`, `LabRequestLogDefinitionFactory` 5개 컴포넌트로 책임이 분리되어 있다. Dictionary·입력 템플릿·과거 입력·제출 재조정 목록 조회는 공개 Lab Gateway에 API key를 포함한 실제 GET 요청을 보내며 고정 30초 timeout과 읽기 재시도 정책을 사용한다. Dohyen 생성 POST는 중복 분석을 만들지 않도록 자동 재시도하지 않는다. 과거 입력 로그는 파일 원문과 ordered parameter 값을 요약 필드에서 제외한다.
  랩서버 명세의 `user_uuid` 는 API 서버의 사용자 UUID를 의미하므로 제출 시에는 인증 컨텍스트의 `account_id` 를, 기존 작업 조회/취소/결과/모니터링에서는 작업 소유자 UUID를 URL path 네임스페이스에 전달한다.
  PFM Service 8001 포트 직접 호출은 허용하지 않고 `https://lab.cmsl-kookmin.com` 의 `/api/v1/users/{userUuid}/simulations`, `/api/v1/pfm/users/{userUuid}/simulations/*`, `/api/v1/ws/users/{userUuid}/simulations/*` 프록시 경로를 사용한다.
  관리자 노드 모니터링은 같은 공개 Gateway 의 `/api/v1/nodes/count`, `/api/v1/nodes/cpu-usage` 보호 경로를 사용하며 API 서버 서비스 계층에서 `UserRole.ADMIN` 또는 `UserRole.KMU_CMSL` 로 제한한다.
  Gateway 취소 경로는 `lab_server_api_docs.md` 기준 `/api/v1/users/{userUuid}/simulations/{labJobId}/stop` 을 사용한다.
  세션 삭제 시 결과 파일 삭제 경로는 `/api/v1/users/{userUuid}/simulations/{labJobId}/outputs` 를 우선 사용하고, 필요하면 `/api/v1/users/{userUuid}/simulations/{labJobId}/results`, `/api/v1/pfm/users/{userUuid}/simulations/{labJobId}/outputs`, `/api/v1/pfm/users/{userUuid}/simulations/{labJobId}/results` alias 를 순서대로 사용한다.
- `VisualizationGateway`: 시각화 생성, 제어, 종료 경계.
  Trame Service 8003 포트 직접 호출은 허용하지 않고 서버 내부에서 `https://lab.cmsl-kookmin.com` 의 `/api/v1/trame/*`, `/api/v1/sessions/*`, `/trame-app/*` 프록시 경로를 사용한다. 각 path의 session segment에는 Repository에서 조회한 `trame_session_id`만 사용하며 public `visualizationId`를 그대로 upstream에 전달하지 않는다.
  export job과 composite panel의 소유권 검증은 Gateway가 아니라 `WorkbenchVisualizationService`가 로컬 Repository를 통해 수행한다. 검증을 통과한 내부 식별자만 Gateway 경로에 사용하고, upstream `session_id`와 직접 Trame viewer/WebSocket URL은 public response·로그·브라우저에 노출하지 않는다. 브라우저 WebSocket은 API 서버 `/api/v1/visualizations/{visualizationId}/ws`로 중계하며 viewer relay가 없는 동안 `viewerUrl`은 `null`이다.
- `HttpGatewayClient`: 외부 HTTP 호출 단일 진입점, 재시도, 오류 유형 분류, HTML 오류 본문 정규화, 구조화 로그 공통 처리
- `UpstreamRequestLogger`: 시작/성공/실패/재시도/지연 경고와 HTTP/WebSocket payload 메타정보를 동일 형식으로 기록
- `UpstreamDetailSanitizer`: Lab·LLM·Trame 오류 detail의 컨테이너 구조는 유지하되 credential, canonical parameter runtime literal, 내부 절대 경로·URL, 비공개 Trame session ID를 재귀적으로 제거한다. 정제된 detail만 public `ApplicationException`과 로그 metadata에 사용한다.
- `RequestTraceMiddleware`: `request_id`, `trace_id` 를 요청 컨텍스트와 응답 헤더에 주입하고, `DurationCalculator` 로 요청 duration 을 기록하며 inbound HTTP 요청/응답의 tag, header, body 요약을 남긴다.
- `LogTagResolver`, `HttpLogSanitizer`, `LoggingRuntimeSettings`: tag 분류, 민감정보 마스킹, body 크기 제한, health/openapi 로그 토글을 담당한다.
- `DurationCalculator`, `ErrorMessageSanitizer`, `WebsocketCloseFrameReader`, `CurrentDateTimeProvider`: 컨트롤러·게이트웨이·미들웨어·서비스가 공유하는 보조 유틸 컴포넌트로 `app/shared/core/support` 패키지에서 제공. `CurrentDateTimeProvider` 는 채팅/워크벤치/인증 등 사용자 기능에 기록되는 현재 시각을 KST 로 반환한다.

`WorkbenchChatMessageService` 는 `LlmProxyCheckParamRequestDto` 로 proxy 요청을 생성한다. `AiChatGateway` 는 pfm-llm-worker 를 직접 호출하거나 proxy raw `/llm-api/v1/chat/completions` 를 사용하지 않고 LLM proxy `/llm-api/v1/check-param` 만 호출한다. Proxy inbound는 호환용 `userId`, `organizationId`를 선택적으로 허용하지만 API 서버는 identity-free subset인 `param`, `msg`, `conversationHistory`, `sessionId`, `chatSessionUuid`, `chatSessionTitle`, `duplicatePendingState` 일곱 필드만 전송하며 Proxy가 Worker로 전달하는 계약도 이 정확한 일곱 필드다. 연결 초안에 실제 legacy runtime 값이 있으면 proxy 요청 전에 current canonical snapshot으로 자동 이관하며, 변환할 값이 없는 빈 legacy 초안에만 `alloy_system`과 정규화한 조성을 포함한 호환 `param`을 사용할 수 있다. canonical `param`은 내부 fingerprint 제거와 초기 snapshot의 `inputTemplateVersion:null` DB 보완 후 exact 6-field/minimum 1-entry 계약을 검증한다. Worker가 반환한 legacy payload도 저장 전에 canonical로 이관한다. 원소 whitelist는 두지 않고 실제 지원 여부는 worker/Agent capability에 맡긴다. 최신 public 정상 응답은 정확한 `canRun`, `parameter`, `missingFields`, `llmResponse` 네 필드와 타입을 모두 검증한다. 필드 누락·추가·타입 오류, HTTP 200 worker 연결 실패 fallback과 4xx/5xx 구조화 오류는 정상 파라미터 응답과 분리해 초안 갱신을 차단한다. `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED=true` 일 때만 실패 시 로컬 검증 메시지와 로컬 `missingFields` 를 생성하며, `false` 이면 로컬 검증 없이 요청 파라미터를 보조 응답에 포함하되 실패 모델로 표시한다.
`LabServerGateway` 는 실행 제출, 과거 입력 원문/current-version payload 조회, 취소, HTTP 상태 상세 동기화, Gateway metrics 조회, 노드 모니터링 조회, 모니터링 WebSocket 연결에 필요한 Gateway 또는 PFM Service 경로와 API Key, 선택적 Cloudflare Access 헤더, 추가 브라우저 헤더 묶음을 공통으로 조합하고 요청/응답 요약과 상태 전이 로그를 함께 남긴다. API Key 는 `PFM_LAB_SERVER_API_KEY` 를 우선 사용하고 값이 없으면 랩 Gateway 명세의 `GATEWAY_API_KEY` 를 호환 별칭으로 사용한다.
`VisualizationGateway` 는 Trame 세션 생성, 제어, 종료, 스크린샷 조회를 담당하며, Trame HTTP 호출도 동일한 업스트림 로그 체계를 사용한다. 응답의 `session_id`는 서비스 내부 매핑에만 전달되고 public 응답 변환 단계에서 제거된다.
`ApplicationExceptionHandler` 는 공통 애플리케이션 예외뿐 아니라 처리되지 않은 업스트림 예외와 예상치 못한 내부 예외도 모두 JSON 응답으로 변환한다.

## PFM Payload Preprocessor

LLM 이 자연어를 PFM 시뮬레이션 파라미터로 변환할 때 발생할 수 있는 모순(`gridSize=[500,500,1] + mpiPartition=[2,2,2]` 같이 1셀 축에 분할이 들어가는 케이스)이 랩서버 솔버 SIGSEGV 로 이어진 사례가 있어, `app/simulation/services/preprocessing` 패키지를 추가했다.

- `PhaseAliasNormalizer`: `ALPHA`, `FCC`, `LIQUID` 같은 별칭을 TDB canonical 상 이름으로 정규화한다. `LIQUID:S` 처럼 의도가 모호한 입력은 422 로 거부한다.
- `AlloyCompositionValidator`: `alloySystem` 필수 여부를 확인하고 `composition.solvent` 와 `solutes` 의 원소 기호를 대문자로 정규화한다. 합금계 whitelist 와 alloySystem 기반 용매/용질 원소 제한은 적용하지 않는다.
- `SoluteSymbolCollisionValidator`: 서로 다른 solute key가 공백 제거와 대문자 변환 후 같은 기호가 되면 dictionary 덮어쓰기로 조성이 유실되기 전에 `422 VALIDATION_ERROR`를 발생시킨다. 오류 detail에는 `duplicate_normalized_symbol`, 정규화된 기호와 충돌한 원본 key 목록을 포함한다.
- `LiquidusTemperatureChecker`: 알려진 액상선 온도(또는 fallback 범위)를 사용해 `tempMin`/`tempMax` 를 점검하고, `tempMin > liquidus` 면 `liquidus - 30K` 로 자동 보정한다. 데이터가 없으면 `liquidus_knowledge_gap` warning 을 남긴다.
- `GridPartitionNormalizer`: 1셀 축의 mpiPartition 을 1로 강제하고, `auto` 입력에 대해서는 안전한 분할을 계산한다. 나누어떨어지지 않거나 local domain size 가 0 이 되면 422.
- `OutputGaCompatibilityChecker`: 2D 시뮬레이션 + NPX=NPY=1 + `outputGa=true` 솔버 버그를 회피하기 위해 `outputGa` 를 false 로 강제한다.
- `GeneralSanityChecker`: `interfaceWidth` 강제 범위(2~6), 각 solute weight fraction의 finite `[0,1)` 및 합 `<1` 계약 같은 강제 거부 조건과 `gridSpacing`, `coolingRate`, `nucleationCheckInterval` 권장 범위 warning 을 처리한다.

`SimulationPayloadPreprocessor` 는 위 컴포넌트들을 조합한 레거시 typed 파라미터 퍼사드이며 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED=true` 일 때만 아래 두 지점에서 호출된다. `lab_parameter_dictionary_v1` canonical snapshot은 생성 출처와 설정값에 관계없이 이 전처리기를 우회해 ordered identity와 `string|null` literal을 보존한다. 레거시 LLM 초안에서 명시적 합금계가 없어 composition으로 표시값을 보완할 때는 저장된 solvent와 모든 solute identifier를 표기·순서 그대로 사용하고 원소를 두 개로 축약하지 않는다. 레거시 경로에서 설정값이 `false`이면 LLM 이 저장한 파라미터를 보정하지 않고, 실행 제출 직전 로컬 범위 검증도 수행하지 않는다.

1. `WorkbenchSimulationCommandService.update_simulation` / `apply_llm_parameter_state`: `is_executable=True` 인 시뮬레이션 초안에 적용해 정규화된 데이터로 저장하고 `warnings` 를 응답에 포함한다.
2. `WorkbenchExecutionCommandService.create_simulation_execution`: 랩서버 호출 직전 최종 방어선으로 한 번 더 실행한다. 위반이 있으면 `422 VALIDATION_ERROR`, 정상이면 `mpiPartition` 정규화 결과로 payload 를 만들고 `warnings`, `expectedProcessCount` 를 작업 생성 응답에 포함한다.

최신 LLM 요청·응답과 canonical 계약은 `.codex/ref_docs/llm_server/llm_worker_api.md` 및 `.codex/ref_docs/llm_server/llm_proxy_api.md`를 참조한다.
