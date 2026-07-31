# 엔드포인트 목록 - pfm-FE

이 문서는 목록 전용이다. Request/Response 상세를 작성하지 않는다.

## 예외
- `/health`는 리소스 API가 아니라 배포/운영 상태 확인을 위한 public operational endpoint이므로 `/api/v1` prefix 예외로 유지한다.

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | /health | public | 상태 확인 |

## 프론트가 소비하는 PFM Backend endpoint
| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | /api/v1/auth/login | public | 로그인 및 email verification 상태 확인 |
| GET | /api/v1/auth/me | authenticated | 저장된 token 유효성과 email verification 상태 확인 |
| POST | /api/v1/auth/email-verifications | authenticated | 미인증 로그인 계정의 이메일 인증 코드 발송 |
| POST | /api/v1/auth/email-verifications/confirm | authenticated | 미인증 로그인 계정의 이메일 인증 코드 확인 |
| POST | /api/v1/auth/password-reset-codes | public | 인증된 이메일 계정의 비밀번호 재설정 코드 발송 요청 |
| POST | /api/v1/auth/password-resets | public | 비밀번호 재설정 코드 확인 및 새 비밀번호 저장 |
| GET | /api/v1/cms/pages | public | CMS page 목록 조회 |
| GET | /api/v1/cms/pages/{pageKey} | public | CMS page content 조회 |
| GET | /api/v1/cms/assets/{assetId} | public | CMS 파일 asset 메타데이터 조회 |
| GET | /api/v1/cms/assets/{assetId}/content | public | CMS 파일 asset 바이너리 본문 조회 |
| GET | /api/v1/cms/{resourceName} | public | CMS resource 목록 조회 |
| GET | /api/v1/cms/{resourceName}/{contentId} | public | CMS resource 단건 조회 |
| PATCH | /api/v1/admin/cms/pages/{pageKey} | authenticated admin | CMS page content 수정 |
| GET | /api/v1/admin/cms/assets | authenticated admin | CMS asset 목록 조회 |
| POST | /api/v1/admin/cms/assets/uploads | authenticated admin | 브라우저 multipart 파일을 CMS asset으로 업로드 |
| POST | /api/v1/admin/cms/assets | authenticated admin | 참조 스토리지 파일 1개를 CMS asset으로 가져오기 |
| POST | /api/v1/admin/cms/assets/batch | authenticated admin | 참조 스토리지 파일 여러 개를 CMS asset으로 가져오기 |
| PATCH | /api/v1/admin/cms/assets/{assetId} | authenticated admin | CMS asset 파일명 또는 논리 경로 수정 |
| DELETE | /api/v1/admin/cms/assets/{assetId} | authenticated admin | 참조 중이지 않은 CMS asset 삭제 |
| POST | /api/v1/admin/cms/{resourceName} | authenticated admin | CMS resource 생성 |
| PATCH | /api/v1/admin/cms/{resourceName}/{contentId} | authenticated admin | CMS resource 수정 |
| DELETE | /api/v1/admin/cms/{resourceName}/{contentId} | authenticated admin | CMS resource 삭제 |
| GET | /api/v1/admin/nodes/count | authenticated admin 또는 kmu_cmsl | Lab Gateway worker node 개수 조회 |
| GET | /api/v1/admin/nodes/cpu-usage | authenticated admin 또는 kmu_cmsl | Lab Gateway worker node별 CPU 사용량 조회 |
| GET | /api/v1/system/health | authenticated admin | API/AI/Lab/저장소 상태 요약 조회 |
| GET | /api/v1/system/ready | authenticated admin | AI/Lab/저장소 준비 여부 조회 |
| POST | /api/v1/chat-sessions | authenticated | chat session 생성 |
| GET | /api/v1/chat-sessions | authenticated | chat session 목록 조회 |
| GET | /api/v1/chat-sessions/{sessionId} | authenticated | chat session 상세 조회 |
| PATCH | /api/v1/chat-sessions/{sessionId} | authenticated | chat session 제목 수정 |
| DELETE | /api/v1/chat-sessions/{sessionId} | authenticated | chat session과 연결 리소스 삭제 |
| GET | /api/v1/chat-sessions/{sessionId}/messages | authenticated | chat message 목록 조회 |
| POST | /api/v1/chat-sessions/{sessionId}/messages | authenticated | 사용자 메시지 저장과 LLM canonical parameter 후보 처리 |
| GET | /api/v1/simulation-parameter-dictionary | authenticated | 최신 Lab public parameter identity dictionary 조회 |
| GET | /api/v1/simulation-input-templates | authenticated | 승인된 Lab input template 목록 조회 |
| GET | /api/v1/simulation-input-templates/{inputTemplate} | authenticated | 선택한 input template의 public parameter 기본 snapshot 조회 |
| GET | /api/v1/thermodynamic-databases | authenticated | 실행에 사용할 thermodynamic 데이터베이스 파일 목록 조회 |
| POST | /api/v1/simulations | authenticated | simulation draft 생성 또는 과거 Job canonical snapshot 불러오기 |
| GET | /api/v1/simulations | authenticated | 현재 사용자 simulation 목록 조회 (status/page/size) |
| GET | /api/v1/simulations/{simulationId} | authenticated | simulation detail과 저장된 Lab dictionary parameter 조회 |
| PUT | /api/v1/simulations/{simulationId}/parameters | authenticated | 최신 Lab dictionary 기반 수동 parameter snapshot 전체 교체 저장 |
| PATCH | /api/v1/simulations/{simulationId} | authenticated | legacy chat/LLM title 또는 typed parameter 초안 부분 수정 |
| GET | /api/v1/simulations/{simulationId}/input-preview | authenticated | `lab-simulation-request.json` Lab 제출 요청 snapshot 조회 |
| POST | /api/v1/simulations/{simulationId}/jobs | authenticated | 필수 제목으로 simulation job attempt 생성; timeout/502 뒤 blind retry 금지 |
| GET | /api/v1/simulations/{simulationId}/jobs | authenticated | simulation job 목록 및 불명확 submit attempt 재조정 |
| GET | /api/v1/job-inputs | authenticated | 현재 사용자가 불러올 수 있는 과거 Job 목록 조회 |
| GET | /api/v1/jobs/{jobId} | authenticated | job detail과 terminal/error 상태 조회 |
| PATCH | /api/v1/jobs/{jobId} | authenticated | 본인 소유 Job 제목 변경 |
| GET | /api/v1/jobs/{jobId}/input | authenticated | 과거 Job의 실제 Lab 입력 원문 조회 |
| GET | /api/v1/jobs/{jobId}/input-payload | authenticated | 과거 Job의 current canonical parameter payload 조회 |
| GET | /api/v1/jobs/{jobId}/events | authenticated | job event 목록 조회 |
| POST | /api/v1/jobs/{jobId}/cancel | authenticated | active job 취소 요청 |
| WS | /api/v1/jobs/{jobId}/monitor/ws | authenticated | public job monitor; open 직후 subscribe, ping 수신 시 pong |
| GET | /api/v1/simulations/{simulationId}/results | authenticated | simulation result 목록 조회 |
| GET | /api/v1/results/{resultId} | authenticated | result detail 조회; summary에 `appDirectory` 없음 |
| GET | /api/v1/results/{resultId}/fields | authenticated | result field catalog 조회 |
| GET | /api/v1/results/{resultId}/fields/{fieldName}/files | authenticated | 실제 output timestep label을 포함한 paginated field file 목록 조회 |
| GET | /api/v1/results/{resultId}/fields/{fieldName}/timesteps | authenticated | direct VTK viewer timestep 개수(`total_timesteps`) 조회; label 목록 아님 |
| GET | /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content | authenticated | 실제 field-file timestep label의 public VTK XML content와 `physical_time` 조회 |
| POST | /api/v1/results/{resultId}/visualizations | authenticated | backend visualization session 생성 |
| GET | /api/v1/visualizations/{visualizationId} | authenticated | nullable `websocketUrl`/`errorMessage`를 포함한 visualization detail 조회 |
| PATCH | /api/v1/visualizations/{visualizationId} | authenticated | `created`/`active` visualization control 갱신; explicit null 금지 |
| DELETE | /api/v1/visualizations/{visualizationId} | authenticated | `created`/`active` visualization 종료 |
| GET | /api/v1/visualizations/{visualizationId}/screenshot | authenticated | `created`/`active` visualization PNG 다운로드 (`transparent` 지원) |
| POST | /api/v1/visualizations/{visualizationId}/refresh | authenticated | Trame 세션 출력 파일 재스캔 |
| GET | /api/v1/visualizations/{visualizationId}/latest | authenticated | 최신 frame base64 조회 |
| POST | /api/v1/visualizations/{visualizationId}/field | authenticated | field 단독 변경 |
| POST | /api/v1/visualizations/{visualizationId}/timestep | authenticated | timestep 단독 변경 |
| POST | /api/v1/visualizations/{visualizationId}/colormap | authenticated | colormap 단독 변경 |
| POST | /api/v1/visualizations/{visualizationId}/view | authenticated | view 단독 변경 |
| POST | /api/v1/visualizations/{visualizationId}/camera-preset | authenticated | 카메라 preset 이동 및 clipping range 초기화 |
| POST | /api/v1/visualizations/{visualizationId}/representation | authenticated | representation/opacity/scalar range 제어 |
| GET | /api/v1/visualizations/{visualizationId}/view-state | authenticated | 현재 렌더 상태 조회 |
| GET | /api/v1/visualizations/{visualizationId}/time | authenticated | time 상태 조회 |
| POST | /api/v1/visualizations/{visualizationId}/time/control | authenticated | first/previous/next/last/set 타임스텝 이동 |
| POST | /api/v1/visualizations/{visualizationId}/animation | authenticated | 서버 사이드 animation 생성 |
| POST | /api/v1/visualizations/{visualizationId}/composite | authenticated | 멀티 패널 비교 PNG 생성 |
| POST | /api/v1/visualizations/{visualizationId}/exports | authenticated | export job 생성 (timeout 뒤 blind retry 금지) |
| GET | /api/v1/visualizations/{visualizationId}/exports/{exportJobId} | authenticated | export job 상태 조회 |
| GET | /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/manifest | authenticated | export manifest 조회 |
| POST | /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/cancel | authenticated | export job 취소 (terminal 은 no-op) |
| GET | /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/download | authenticated | export artifact 전체 다운로드 (다중 파일은 zip) |
| GET | /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/files/{relativePath} | authenticated | manifest relative_path 기준 개별 artifact 다운로드 |

Lab composite와 visualization export endpoint는 외부 canonical specification이 제공되지 않아 현재 프론트에 구현하지 않았으며, 이 목록에 추정 endpoint를 추가하지 않는다.

## 2026-07-11 Feedback Endpoints

| Method | URL | Auth | Description |
| --- | --- | --- | --- |
| PUT | /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback | authenticated admin or kmu_cmsl | Save LIKE/DISLIKE feedback for an AI assistant chat message |
| GET | /api/v1/feedback-forms | authenticated admin or kmu_cmsl | Feedback sheet form list |
| POST | /api/v1/feedback-forms | authenticated admin or kmu_cmsl | Create feedback sheet form |
| GET | /api/v1/feedback-forms/{formId} | authenticated admin or kmu_cmsl | Feedback sheet form detail with columns |
| PATCH | /api/v1/feedback-forms/{formId} | authenticated admin or kmu_cmsl | Update feedback sheet form metadata |
| DELETE | /api/v1/feedback-forms/{formId} | authenticated admin or kmu_cmsl | Delete feedback sheet form |
| POST | /api/v1/feedback-forms/{formId}/columns | authenticated admin or kmu_cmsl | Create feedback sheet column |
| PATCH | /api/v1/feedback-forms/{formId}/columns/{columnId} | authenticated admin or kmu_cmsl | Update feedback sheet column |
| DELETE | /api/v1/feedback-forms/{formId}/columns/{columnId} | authenticated admin or kmu_cmsl | Delete feedback sheet column |
| GET | /api/v1/feedback-forms/{formId}/rows | authenticated admin or kmu_cmsl | Feedback sheet row list, optionally filtered by jobId or authorUserId |
| POST | /api/v1/feedback-forms/{formId}/rows | authenticated admin or kmu_cmsl | Create feedback row for a job |
| PATCH | /api/v1/feedback-forms/{formId}/rows/{rowId} | authenticated admin or kmu_cmsl | Update own feedback row values |
| DELETE | /api/v1/feedback-forms/{formId}/rows/{rowId} | authenticated admin or kmu_cmsl | Delete own feedback row |
