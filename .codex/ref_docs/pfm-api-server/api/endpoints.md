# API Endpoints

## Public

GET /health
-> 컨테이너 liveness 확인을 위한 공개 health check를 조회한다.

POST /api/v1/account-requests
-> 계정 승인 요청을 생성하고 관리자 알림 메일 발송을 시도한다.

GET /api/v1/account-requests/me
-> 로그인 아이디 기준 최신 계정 요청 상태를 조회한다.

GET /api/v1/cms/pages
-> 홈페이지 문구와 페이지 JSON 콘텐츠 목록을 조회한다.

GET /api/v1/cms/pages/{pageKey}
-> 홈페이지 문구와 페이지 JSON 콘텐츠를 page key 기준으로 조회한다.

GET /api/v1/cms/assets/{assetId}
-> MySQL에 저장된 CMS 파일 자산 메타데이터를 조회한다.

GET /api/v1/cms/assets/{assetId}/content
-> MySQL에 저장된 CMS 파일 자산 바이너리 본문을 조회한다.

GET /api/v1/cms/{resourceName}
-> MySQL CMS 게시물성 리소스 목록을 조회한다.

GET /api/v1/cms/{resourceName}/{contentId}
-> MySQL CMS 게시물성 리소스 단건을 조회한다.

POST /api/v1/auth/login
-> 로그인하고 JWT access token과 opaque refresh token을 발급한다.

POST /api/v1/auth/refresh
-> refresh token rotation 후 새 JWT access token과 refresh token을 발급한다.

POST /api/v1/auth/password-reset-codes
-> 인증된 이메일로 비밀번호 재설정 인증 코드를 발송한다.

POST /api/v1/auth/password-resets
-> 비밀번호 재설정 인증 코드를 확인하고 새 비밀번호를 설정한다.

## Authenticated or API Key

GET /api/v1/simulation-parameter-dictionary
-> 수동 편집용 최신 Lab parameter dictionary와 전체 `value=null` empty-form 골격을 조회한다.

GET /api/v1/simulation-input-templates
-> Lab이 승인하고 원본 파일을 검증한 7개 시뮬레이션 입력 템플릿 목록을 조회한다.

GET /api/v1/simulation-input-templates/{inputTemplate}
-> 선택한 입력 템플릿의 현재 기본값과 dictionary/template 버전이 포함된 상세 정보를 조회한다.

GET /api/v1/thermodynamic-databases
-> 실행 작업에서 선택할 수 있는 현재 Lab TDB exact 파일명 목록을 조회한다.

GET /api/v1/thermodynamic-databases/{tdbFile}/preview
-> 선택한 Lab TDB 원문과 인코딩·크기 metadata를 조회한다.

GET /api/v1/thermodynamic-databases/{tdbFile}/capabilities
-> 선택한 Lab TDB의 전체 원소·상과 각 상이 허용하는 원소 목록을 조회한다.

## Authenticated

POST /api/v1/auth/logout
-> 현재 클라이언트가 가진 refresh token을 폐기한다.

GET /api/v1/auth/me
-> 현재 인증된 계정 프로필을 조회한다.

POST /api/v1/auth/email-verifications
-> 현재 인증 계정의 이메일 인증 코드를 발송한다.

POST /api/v1/auth/email-verifications/confirm
-> 현재 인증 계정의 이메일 인증 코드를 확인한다.

POST /api/v1/chat-sessions
-> 대화 세션을 생성한다.

GET /api/v1/chat-sessions
-> 현재 사용자의 대화 세션 목록을 title 검색 조건과 page 기반으로 조회한다.

GET /api/v1/chat-sessions/{sessionId}
-> 대화 세션 상세 정보를 조회한다.

PATCH /api/v1/chat-sessions/{sessionId}
-> 대화 세션 제목을 변경하고 연결된 시뮬레이션 제목도 함께 변경한다.

DELETE /api/v1/chat-sessions/{sessionId}
-> 대화 세션과 종속 AI 채팅 피드백, 채팅 기록, 시뮬레이션, 실행 작업, 결과를 삭제한다.

GET /api/v1/chat-sessions/{sessionId}/messages
-> 대화 세션 메시지 목록을 조회한다.

POST /api/v1/chat-sessions/{sessionId}/messages
-> 사용자 메시지를 저장한다. 연결 초안의 legacy 파라미터와 Worker가 반환한 legacy 파라미터는 현재 canonical 계약으로 자동 이관한 뒤 LLM 요청 또는 DB 저장에 사용하며, 검증 응답으로 초안을 갱신하거나 실패 사유를 반환한다.

PUT /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback
-> ADMIN 또는 KMU_CMSL 사용자가 AI assistant 메시지에 좋아요/싫어요 피드백을 저장하거나 기존 피드백을 갱신한다. 피드백을 누르지 않은 경우 DB row를 만들지 않는다.

POST /api/v1/simulations
-> 시뮬레이션 초안을 생성한다. `sourceJobId`가 있으면 소유한 과거 실행 payload를 불러오고, `chatSessionId`가 없으면 메시지 없는 새 귀속 세션도 함께 생성한다.

GET /api/v1/simulations
-> 현재 사용자의 시뮬레이션 목록을 조회한다.

GET /api/v1/simulations/{simulationId}
-> 시뮬레이션 상세 정보를 조회한다. 저장된 파라미터가 legacy이면 현재 Lab dictionary skeleton 계약으로 자동 이관해 DB와 preview를 갱신한 뒤 canonical 응답을 반환한다.

PUT /api/v1/simulations/{simulationId}/parameters
-> Lab dictionary 버전, 공식 case, `string|null` runtime literal 파라미터 집합을 전체 교체한다. 같은/미지정 case의 non-null 구 파라미터 또는 `composition_json`은 요청값과 함께 current identity로 지연 이관한다. 최신 계약, 구 값과 조성이 모두 빈/전체 null인 row, 다른 case row는 migration 조회 없이 전체 교체한다. 동일 migration PUT의 순차·동시 재시도는 내부 fingerprint로 멱등하게 수렴하지만 해당 값은 API/preview/Lab/job snapshot에 노출하지 않는다. 사용자 stale/mapping 실패는 `422`, malformed upstream 계약은 `502`, 독립 조회 version race 또는 Lab 조회 일시 장애는 `503`이다.

PATCH /api/v1/simulations/{simulationId}
-> 제목 또는 legacy typed 파라미터를 full-snapshot CAS로 부분 수정한다. legacy 입력을 반영한 결과는 현재 canonical 계약으로 자동 이관해 한 번에 저장하며, 제목만 수정해도 기존 legacy snapshot을 먼저 이관한다. 기존 계약대로 `queued`/`running`만 금지하므로 `completed`/`failed`도 수정할 수 있다.

GET /api/v1/simulations/{simulationId}/input-preview
-> legacy snapshot이면 현재 canonical 계약으로 자동 이관한 뒤 Lab Server 제출용 `lab-simulation-request.json` outbound snapshot을 조회한다.

POST /api/v1/simulations/{simulationId}/jobs
-> 실행 가능한 legacy 부모 snapshot을 먼저 현재 canonical 계약으로 자동 이관하고, 제목·설명, dictionary 기반 파라미터와 선택적 MPI 노드로 실행 작업을 랩 Gateway 또는 PFM Service에 제출한다.

GET /api/v1/simulations/{simulationId}/jobs
-> 시뮬레이션 실행 작업 목록을 optional `title` 부분 검색으로 조회하고, `sync` 기본값 `true` 로 랩서버 HTTP 상태 상세를 동기화한다.

GET /api/v1/job-inputs
-> 현재 사용자가 과거 실행 입력 파일을 선택할 수 있도록 Job UUID·제목을 페이지 단위로 조회하며 optional `title`로 제목 부분 검색할 수 있다.

GET /api/v1/jobs/{jobId}
-> 제목·설명을 포함한 시뮬레이션 실행 작업 상세와 제출 시점 파라미터/입력 파일 snapshot 을 조회하고, `sync` 기본값 `true` 로 랩서버 HTTP 상태 상세와 MPI 자원 캐시를 동기화한다.

PATCH /api/v1/jobs/{jobId}
-> 본인이 소유한 실행 작업의 필수 제목을 변경한다.

GET /api/v1/jobs/{jobId}/input
-> 소유한 과거 실행의 실제 Lab 입력 파일 원문과 작업 제목·설명을 조회한다.

GET /api/v1/jobs/{jobId}/input-payload
-> 소유한 과거 실행을 새 수동 시뮬레이션에 불러올 current-version payload와 작업 제목·설명을 조회한다.

POST /api/v1/jobs/{jobId}/cancel
-> 시뮬레이션 실행 작업 취소를 랩 Gateway 또는 PFM Service에 전달한다.

GET /api/v1/jobs/{jobId}/events
-> 시뮬레이션 실행 이벤트 목록을 조회하고, `sync` 기본값 `true` 로 랩서버 HTTP 상태 상세 기반 이벤트를 생성할 수 있다.

WS /api/v1/jobs/{jobId}/monitor/ws
-> JWT access token을 `Authorization` 헤더 또는 `accessToken` 쿼리로 인증한 실행 모니터링 WebSocket을 업스트림 랩 모니터링 세션으로 프록시하고, 업스트림 handshake 에 Gateway API Key 헤더를 전달하며, `sync` 기본값 `true` 로 연결 전 상태 캐시를 갱신한다.

GET /api/v1/simulations/{simulationId}/results
-> 시뮬레이션 결과 목록을 조회한다.

GET /api/v1/results/{resultId}
-> 전체 출력 파일 목록 없이 시뮬레이션 결과 상세와 출력 요약을 조회한다.

GET /api/v1/results/{resultId}/fields
-> 결과 출력 필드 목록과 캐시된 파일 집계 정보를 조회한다.

GET /api/v1/results/{resultId}/fields/{fieldName}/files
-> 특정 출력 필드의 파일 목록을 페이지 단위로 조회한다.

GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps
-> 결과 field 의 timestep 총 개수를 API 서버 인증 후 랩서버에서 프록시 조회한다.

GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content
-> 결과 field 의 특정 timestep 시각화 파일 청크 manifest를 API 서버 인증 후 랩서버에서 프록시 조회한다.

GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}
-> manifest의 content version과 청크 번호로 랩서버 바이너리 청크를 조회해 원본 헤더와 함께 프록시한다.

POST /api/v1/results/{resultId}/derived-outputs/dohyen
-> 선택한 결과 timestep의 Dohyen 추가 분석을 비동기로 요청한다.

GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}
-> 선택한 timestep의 Dohyen 추가 분석 상태를 조회한다.

GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content
-> 완료된 Dohyen 추가 분석의 시각화 파일 청크 manifest를 조회한다.

GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content/{chunkNumber}
-> Dohyen manifest의 content version과 청크 번호로 바이너리 청크를 원본 헤더와 함께 프록시한다.

GET /api/v1/results/{resultId}/files/{fileId}/download
-> 결과 파일 다운로드 응답을 반환한다.

POST /api/v1/results/{resultId}/visualizations
-> 결과 기반 시각화 세션을 생성한다.

아래 Trame 연동 REST endpoint는 upstream `400/404/409/422/503/504`를 동일 public status로 보존하고, 그 밖의 전송·응답 형식 오류는 `502`로 변환한다. 구조화 오류의 배열·문자열·객체 `detail`은 `error.details.upstreamDetail`에 원형 보존하며 전체 계약은 `specification.md`의 시각화 공통 업스트림 오류 계약을 따른다.

GET /api/v1/visualizations/{visualizationId}
-> 시각화 세션 상세를 조회한다.

PATCH /api/v1/visualizations/{visualizationId}
-> 시각화 세션 제어를 요청한다.

DELETE /api/v1/visualizations/{visualizationId}
-> 시각화 세션 종료를 요청한다.

GET /api/v1/visualizations/{visualizationId}/screenshot
-> 시각화 스크린샷 PNG를 반환한다.

POST /api/v1/visualizations/{visualizationId}/refresh
-> 시각화 세션 refresh를 Trame Gateway로 전달한다.

GET /api/v1/visualizations/{visualizationId}/latest
-> 시각화 세션의 최신 frame 정보를 조회한다.

POST /api/v1/visualizations/{visualizationId}/field
-> 시각화 field 변경을 Trame Gateway로 전달한다.

POST /api/v1/visualizations/{visualizationId}/timestep
-> 시각화 timestep 변경을 Trame Gateway로 전달한다.

POST /api/v1/visualizations/{visualizationId}/colormap
-> 시각화 colormap 변경을 Trame Gateway로 전달한다.

POST /api/v1/visualizations/{visualizationId}/view
-> 시각화 view 변경을 Trame Gateway로 전달한다.

POST /api/v1/visualizations/{visualizationId}/camera-preset
-> 시각화 camera preset 변경을 Trame Gateway로 전달한다.

POST /api/v1/visualizations/{visualizationId}/representation
-> 시각화 representation 변경을 Trame Gateway로 전달한다.

GET /api/v1/visualizations/{visualizationId}/view-state
-> 시각화 view-state를 조회한다.

GET /api/v1/visualizations/{visualizationId}/time
-> 시각화 time 상태를 조회한다.

POST /api/v1/visualizations/{visualizationId}/time/control
-> 시각화 time control 요청을 Trame Gateway로 전달한다.

POST /api/v1/visualizations/{visualizationId}/animation
-> 시각화 animation 생성을 Trame Gateway로 전달한다.

POST /api/v1/visualizations/{visualizationId}/composite
-> 시각화 composite PNG 생성을 Trame Gateway로 전달한다.

POST /api/v1/visualizations/{visualizationId}/exports
-> object 형태의 `timeRange`/`trigger` 계약을 포함한 시각화 export job 생성을 Trame Gateway로 전달한다.

GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}
-> 시각화 export job 상태를 조회한다.

GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/manifest
-> 시각화 export manifest를 조회한다.

POST /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/cancel
-> 시각화 export job 취소를 Trame Gateway로 전달한다.

GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/download
-> 시각화 export artifact 파일을 다운로드한다.

GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/files/{relativePath}
-> 같은 export job의 검증된 manifest `files[].relative_path`와 정확히 일치하는 개별 artifact 파일을 다운로드한다.

WS /api/v1/visualizations/{visualizationId}/ws
-> JWT access token을 `Authorization` 헤더 또는 `accessToken` 쿼리로 인증한 시각화 WebSocket을 업스트림 세션으로 프록시하고, 업스트림 연결에 Lab/Trame 공통 Gateway API Key 헤더를 전달한다.

GET /api/v1/feedback-forms
-> 인증된 사용자가 피드백 form 목록을 조회한다.

POST /api/v1/feedback-forms
-> 관리자 또는 KMU_CMSL 권한으로 피드백 form을 생성한다.

GET /api/v1/feedback-forms/{formId}
-> 인증된 사용자가 피드백 form 상세와 질문 컬럼 목록을 조회한다.

PATCH /api/v1/feedback-forms/{formId}
-> 관리자 또는 KMU_CMSL 권한으로 피드백 form 기본 정보를 수정한다.

DELETE /api/v1/feedback-forms/{formId}
-> 관리자 또는 KMU_CMSL 권한으로 피드백 form을 soft delete 처리한다.

POST /api/v1/feedback-forms/{formId}/columns
-> 관리자 또는 KMU_CMSL 권한으로 피드백 form 질문 컬럼을 추가한다.

PATCH /api/v1/feedback-forms/{formId}/columns/{columnId}
-> 관리자 또는 KMU_CMSL 권한으로 피드백 form 질문 컬럼을 수정한다.

DELETE /api/v1/feedback-forms/{formId}/columns/{columnId}
-> 관리자 또는 KMU_CMSL 권한으로 피드백 form 질문 컬럼을 soft delete 처리한다.

GET /api/v1/feedback-forms/{formId}/rows
-> 인증된 사용자가 피드백 form row 목록을 조회한다.

POST /api/v1/feedback-forms/{formId}/rows
-> 관리자 또는 KMU_CMSL 권한으로 시뮬레이션 job 피드백 row를 작성한다.

PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}
-> 작성자 본인이 피드백 form row 값을 수정한다.

DELETE /api/v1/feedback-forms/{formId}/rows/{rowId}
-> 작성자 본인이 피드백 form row를 soft delete 처리한다.

## Admin

GET /api/v1/admin/account-requests
-> 계정 요청 목록을 조회한다.

PATCH /api/v1/admin/account-requests/{requestId}
-> 계정 요청을 승인 또는 거절한다.

GET /api/v1/admin/users
-> 전체 사용자 목록을 조회한다.

PATCH /api/v1/admin/users/{userId}
-> 사용자 역할 또는 상태를 수정한다.

GET /api/v1/admin/simulations
-> 전체 시뮬레이션 목록을 조회한다.

GET /api/v1/admin/nodes/count
-> 관리자 또는 KMU_CMSL 권한으로 랩서버 워커 노드 개수를 조회한다.

GET /api/v1/admin/nodes/cpu-usage
-> 관리자 또는 KMU_CMSL 권한으로 랩서버 워커 노드별 CPU 사용량을 조회한다.

PATCH /api/v1/admin/cms/pages/{pageKey}
-> 관리자 권한으로 홈페이지 문구와 페이지 JSON 콘텐츠를 수정한다.

GET /api/v1/admin/cms/assets
-> 관리자 권한으로 CMS 파일 자산 목록을 조회한다.

POST /api/v1/admin/cms/assets
-> 참조 스토리지 파일을 MySQL CMS 파일 자산으로 가져온다.

POST /api/v1/admin/cms/assets/uploads
-> 관리자 권한으로 multipart 파일을 MySQL CMS 파일 자산으로 업로드한다.

POST /api/v1/admin/cms/assets/batch
-> 여러 참조 스토리지 파일을 MySQL CMS 파일 자산으로 가져온다.

PATCH /api/v1/admin/cms/assets/{assetId}
-> CMS 파일 자산의 파일명 또는 논리적 원본 상대 경로를 수정한다.

DELETE /api/v1/admin/cms/assets/{assetId}
-> 참조 중이 아닌 CMS 파일 자산을 삭제한다.

POST /api/v1/admin/cms/{resourceName}
-> 관리자 권한으로 MySQL CMS 게시물성 리소스를 생성한다.

PATCH /api/v1/admin/cms/{resourceName}/{contentId}
-> 관리자 권한으로 MySQL CMS 게시물성 리소스를 수정한다.

DELETE /api/v1/admin/cms/{resourceName}/{contentId}
-> 관리자 권한으로 MySQL CMS 게시물성 리소스를 삭제한다.

## System

GET /api/v1/system/health
-> 관리자 권한이 필요한 시스템 헬스 상태를 조회한다.

GET /api/v1/system/ready
-> 관리자 권한이 필요한 시스템 준비 상태를 조회한다.
