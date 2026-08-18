# Component

## 컴포넌트 분리 기준

- 컨트롤러는 HTTP 입출력과 인증 컨텍스트 전달만 담당한다.
- 서비스는 유스케이스 단위 비즈니스 로직만 담당한다.
- 저장소는 MySQL 쿼리와 엔터티 매핑만 담당한다.
- 외부 시스템 연동은 서비스에서 직접 구현하지 않고 Gateway로 분리한다.
- 최상위 패키지는 도메인으로 분리하고, 공통 예외·설정·DB 연결은 `app/shared/core` 로 모은다. 인증처럼 단일 도메인에 속하는 컴포넌트는 해당 도메인에 둔다.

## 공통 컴포넌트

- `ApplicationFactory`: 애플리케이션 부팅과 라우트 조립 진입점
- `ApplicationDependencyContainer`: 컨트롤러, 서비스, 저장소, Gateway 조립
- `AuthenticationDependency`: 보호 라우트의 Bearer JWT 인증과 허용된 무DB Lab 참조 API의 Bearer JWT/API Key 선택 인증 검증
- `ApiKeyAuthenticationService`: `API_SERVER_API_KEY`와 `X-API-Key`를 상수 시간으로 비교하고 DB 조회 없는 최소 권한 요청 인증 정보를 생성
- `AuthenticationRequestContextManager`: 요청 범위 인증 계정 저장/조회
- `JwtAccessTokenService`: HS256 JWT access token 발급, 검증, 갱신
- `ApplicationExceptionHandler`: `ApplicationException`, 처리되지 않은 업스트림 예외, 예상치 못한 내부 예외를 공통 JSON 에러 응답으로 변환
- `ApplicationCorsConfigurator`: 전역 CORS 등록과 인증 갱신·시각화 청크 응답 헤더 expose 정책
- `MysqlConnectionFactory`: MySQL 연결 생성
- `MysqlAuthenticationSchemaInitializer`: 서비스 운영 테이블과 `visualization_exports` 소유권 매핑 테이블 생성, AI 채팅 피드백 테이블 생성, 기존 `simulation_jobs` 제목·설명과 제출 snapshot 컬럼 및 `visualizations.trame_session_id` 내부 매핑 컬럼/unique index 보강
- `MysqlCmsSchemaInitializer`: MySQL CMS 콘텐츠와 파일 자산 테이블 생성
- `MysqlFeedbackFormSchemaInitializer`: 피드백 form, 질문 컬럼, cell 값 3테이블 생성
- `CmsContentResourceRegistry`: CMS 리소스별 테이블, 허용 컬럼, JSON 컬럼, 정렬 정책 제공
- `CmsStorageUrlPolicy`: CMS 데이터의 Supabase Storage URL 저장/응답 차단
- `UpstreamDetailSanitizer`: 외부 오류 detail의 shape를 보존하면서 credential, runtime literal, 내부 경로·URL, Trame session ID를 public 오류와 로그에서 제거
- `AiChatGateway`, `LabServerGateway`, `VisualizationGateway`: 외부 연동 경계

## 기능 컴포넌트

- 인증 컴포넌트:
  `AccountAuthenticationController`, `AccountAuthenticationService`, `ApiKeyAuthenticationService`, `AccountEmailVerificationService`, `AccountPasswordResetService`, `JwtAccessTokenService`, 계정/이메일 인증 코드/요청/refresh token 저장소
- 관리자 컴포넌트:
  `AdministrationController`, `AdministrationService`, 계정/요청/시뮬레이션 저장소, `LabServerGateway`
  계정 요청/사용자/시뮬레이션 관리는 저장소를 사용하고, 노드 모니터링 proxy는 `UserRole.ADMIN` 또는 `UserRole.KMU_CMSL` 의 노드 상태 열람 권한 검증 후 `LabServerGateway` 로 위임한다. `UserRole.KMU_CMSL` 은 노드 상태 열람과 피드백 form 작성/관리 외의 관리자 기능에는 사용할 수 없다.
- CMS 컴포넌트:
  `CmsContentController`, `CmsContentService`, `CmsAssetService`, `MysqlCmsContentRepository`, `MysqlCmsAssetRepository`, `CmsContentResourceRegistry`, `CmsStorageUrlPolicy`
  공개 조회는 인증 없이 처리하고, 파일 가져오기와 생성/수정/삭제는 서비스 계층에서 현재 사용자 `UserRole.ADMIN` 여부를 검증한다. CMS 파일은 `cms_assets.content_data` 에 직접 저장하고, 콘텐츠 테이블은 asset ID만 참조한다. 파일 가져오기는 단건과 배치를 모두 지원하며, 여러 이미지는 각 리소스의 `image_asset_ids` JSON 배열에 `cms_assets.id` 목록으로 저장한다.
  `UserRole.KMU_CMSL` 은 CMS 파일 가져오기, 게시물 생성/수정/삭제, 페이지 편집 권한으로 취급하지 않는다.
- 피드백 form 컴포넌트:
  `FeedbackFormController`, `FeedbackFormService`, `MysqlFeedbackFormRepository`, `MysqlFeedbackFormSchemaInitializer`
  인증된 사용자는 form 과 row 를 열람할 수 있고, form/column 생성·수정·삭제와 row 작성은 `UserRole.ADMIN` 또는 `UserRole.KMU_CMSL` 만 수행한다. row 수정·삭제는 작성자 본인에게만 허용한다. 질문 컬럼의 `dataType` 은 값 검증/DB 변환이 아니라 표시용 metadata 로 사용하며, 실제 cell 값은 문자열로 저장한다.
- 채팅 컴포넌트:
  `ChatSessionController`, `WorkbenchChatService`, `WorkbenchChatSessionService`, `WorkbenchChatMessageService`, `WorkbenchChatMessageFeedbackService`
  AI assistant 메시지 피드백은 `WorkbenchChatMessageFeedbackService` 가 권한과 메시지 역할을 검증한 뒤 `MysqlChatMessageFeedbackRepository` 에 저장한다.
- 시뮬레이션 컴포넌트:
  `SimulationController`, `WorkbenchSimulationService`, Command/Query/Draft/InputTemplate/InputReuse/Parameter/ParameterDictionary/ParameterMigration/Preview/Validation/ResponseFactory 서비스
  `WorkbenchSimulationInputTemplateService`는 공식 7개 목록과 선택 case의 두 version, 기본 `tdbFile`, live parameter count와 `string|null` 기본값 및 copy-ready payload 불변식을 검증한다. 최상위와 payload의 TDB 파일명이 같은 안전한 exact 파일명인지 확인하며 현재 운영 count는 코드에 고정하지 않는다. `WorkbenchSimulationParameterDictionaryService`는 dictionary 조회와 exact 검증을 공통 제공하고, `WorkbenchSimulationParameterService`는 프론트가 선택한 `inputTemplateVersion`과 수정값을 canonical snapshot으로 저장한다.
  `WorkbenchSimulationParameterMigrationService`는 상세/preview/채팅/PATCH/LLM/실행 제출 경계에서 저장된 legacy current/final snapshot을 현재 dictionary와 하나의 reference template으로 변환해 full-snapshot CAS 저장한다. 저장된 공식 case가 있으면 그대로 사용하고 없거나 알 수 없으면 고정 reference `alsi_dendritic`을 사용한다. 이미 canonical이면 no-op이고 활성 상태·계약 실패에서는 부분 저장하지 않는다.
  `WorkbenchSimulationInputReuseService`는 과거 Job 소유권과 Lab 식별자 매핑을 확인하고 실제 입력 원문과 current-dictionary 재사용 payload를 별도 DTO로 제공한다. 재사용 payload는 Lab이 template 파일을 읽지 않는 계약이므로 저장 case 이름과 alloy family를 검증 없이 그대로 노출하고 `inputTemplateVersion`은 항상 `null`, 원본 `tdbFile`은 최상위와 중첩 create payload에서 같은 값으로 검증해 재실행 기본값으로 제공한다. 새 시뮬레이션 생성의 `sourceJobId`가 있으면 ordered identity와 dictionary version을 보존한 수동 snapshot을 구성하며, `unmappedInputNames`가 있거나 저장 case가 현재 승인 catalog에 없으면 자동 가져오기를 차단한다.
  `parameters.inputTemplate`을 공식 Lab case로 검증하고 public DTO를 Lab `SimulationRequest`로 변환한다. non-null `inputTemplateVersion`은 `input_template_version`으로 그대로 전달한다. `WorkbenchSimulationThermodynamicDatabaseService`는 최소 한 개의 `.TDB`/`.TXT` 파일명이 대소문자 비구분 순서로 정렬된 현재 Lab TDB catalog를 별도 조회하며, job의 non-null `tdbFile`을 template/family 추론 없이 exact membership으로 검증한다. Preview 서비스의 산출물은 `lab-simulation-request.json` outbound snapshot이며 실제 solver input 생성은 Lab Server 책임이다.
- 실행 컴포넌트:
  `SimulationExecutionController`, `WorkbenchExecutionService`, Command/Query/Metadata 서비스, 실행 모니터링 WebSocket 프록시
  실행 제출 시 `WorkbenchExecutionSubmissionService` 는 필수 사용자 제목·nullable 설명, 선택적 TDB 파일, 제출 시점 파라미터와 Lab request snapshot 을 `simulation_jobs` 에 함께 저장한다. TDB를 생략하면 catalog 조회와 `tdb_file` 전달을 모두 생략해 template 기본값을 유지한다. `WorkbenchExecutionQueryService`는 시뮬레이션 Job 목록과 `labJobId`가 있는 현재 사용자 과거 Job 페이지에 optional 제목 부분 검색을 적용하고 legacy 빈 제목을 Job UUID로 대체한다. `WorkbenchExecutionMetadataService`는 소유권을 확인한 뒤 Job 제목만 partial update하며 Lab Server를 호출하지 않는다. 프록시는 브라우저의 subscribe와 ping/pong application message를 가공하지 않고 전달한다.
- 결과 컴포넌트:
  `ResultController`, `WorkbenchResultService`
  입력 파일 다운로드와 결과 상세의 input 파일 항목은 `simulation_jobs` snapshot 을 우선 사용하고, 기존 데이터는 `simulations.latest_input_*` 로 fallback 한다.
- 시각화 컴포넌트:
  `VisualizationController`, `WorkbenchVisualizationService`, `VisualizationGateway`, `VisualizationRepository`, `MysqlVisualizationRepository`, `VisualizationEntity`, `VisualizationExportRepository`, `MysqlVisualizationExportRepository`, `VisualizationExportEntity`
  시각화 엔터티/저장소는 public `visualization_id`와 internal `trame_session_id`를 분리한다. 서비스는 public ID로 접근 권한을 확인한 뒤 내부 ID로 Gateway 요청을 만들고, composite panel과 export의 `(visualizationId, exportJobId)` 부모 매핑을 검증한다. Gateway는 검증을 통과한 Trame ID로 외부 요청만 수행하며 public 응답에서는 `session_id`와 직접 Trame URL을 제거한다.
- 시스템 컴포넌트:
  `SystemController`, `SystemService`

## 프론트 MVP 컴포넌트

- `frontend-mvp`는 단일 정적 페이지에서 인증, 워크벤치, 일부 관리자/시스템 API를 수동 검증하는 Git 비추적 로컬 전용 HTML/CSS/JS 도구다. 전체 endpoint를 구현한 제품 프론트나 배포 대상이 아니다.
- simulation form은 template 목록 API의 7개 case를 family별 select로 제공하고, 선택 case 상세의 `requestPayload.parameters`를 현재 기본값으로 복사한다. 저장 시 `alloyType`, `inputTemplate`, `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters`만 PUT payload에 포함하며 `simulationName`과 `mpiNodes`는 제외한다.
- 실행 form은 TDB catalog 전체를 별도 select로 제공하고 template family로 필터링하지 않는다. 선택값은 job create의 optional `tdbFile`이며 미선택은 template 기본 TDB를 뜻한다.
- 입력 preview panel은 `lab-simulation-request.json` outbound snapshot을 표시하며 실제 `AA_PFM_input.TXT` viewer로 동작하지 않는다.
- 실행 monitor WebSocket은 open 직후 최소 `status`, `scalars` channel을 subscribe하고 application-level server `ping`에 `pong`을 보낸다.
- 시각화 panel은 생성/상세/수정/종료, screenshot과 WebSocket 연결을 수동 검증한다. iframe viewer나 자동 refresh 기능은 현재 제공하지 않는다.
- 요청/응답 Inspector는 최근 HTTP/WebSocket 호출을 공통 포맷으로 기록하되 access token query와 credential을 마스킹한다.

### 프론트 props와 DOM 계약

현재 MVP는 React/Vue 같은 컴포넌트 framework를 사용하지 않으므로 component props는 없다. 대신 다음 계약을 지킨다.

- `cacheRefs()`가 `index.html`의 고정 element ID를 `refs`에 등록한다.
- event handler는 DOM 값을 request payload로 변환하고 API 성공 후 중앙 `state`를 갱신한다.
- render 함수는 `state`를 읽어 DOM을 갱신하며, DB/entity 또는 Lab upstream DTO를 직접 소유하지 않는다.
- API 서버 public DTO는 camelCase를 사용한다. Lab raw snake_case가 통과하는 일부 result/Trame proxy 응답도 내부 `trame_session_id`, credential, 직접 Trame URL은 제거하며 시각화 식별자가 필요하면 public `visualizationId`만 사용한다.

## DTO 설계 원칙

- 요청 DTO와 응답 DTO는 `app/<domain>/schemas/request`, `app/<domain>/schemas/response` 로 분리한다.
- DTO는 `CamelCaseBaseModel` 을 상속해 camelCase JSON 계약을 유지한다.
- Entity는 내부 저장 구조이며 외부 응답에 직접 노출하지 않는다.
- 목록 응답과 상세 응답은 별도 DTO를 사용해 API 계약을 명확히 유지한다.

## 재사용 기준

- 워크벤치 리소스 접근 권한 검증은 `WorkbenchAccessService` 로 공통화한다.
- export job은 공개 upstream ID만으로 조회하지 않고 `VisualizationExportRepository`에서 부모 시각화 UUID와 함께 조회한다. composite panel의 명시적 `sessionId`도 `WorkbenchAccessService`를 통해 로컬 시각화 접근 권한을 검증한다.
- 시뮬레이션 로직은 생성, 수정, 조회, 검증, 미리보기 생성을 하위 서비스로 분리해 재사용한다.
- 공통 예외 응답 구조는 `ApplicationException` 과 `ApplicationExceptionHandler` 로 통일하고, HTML 오류 페이지도 그대로 전달하지 않는다.
- 외부 연동이 필요한 기능은 Gateway를 통해 동일한 실패 처리 패턴을 사용한다.
