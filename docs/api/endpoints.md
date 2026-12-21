# pfm-FE 엔드포인트 목록

## 기존 실험 보관 자료 호환 경로

| Method | URL | 인증 | 설명 |
|---|---|---|---|
| POST | `/api/v1/experiment-saves` | Bearer | 폐지된 자동 저장 접수 거절 |
| GET | `/api/v1/experiment-saves` | Bearer | 공동 실험 목록 |
| GET | `/api/v1/experiment-saves/{save_id}` | Bearer | 상태·입력·화면 설정 |
| POST | `/api/v1/experiment-saves/{save_id}/retry` | Bearer/소유자 | 폐지된 자동 저장 재시도 거절 |
| GET | `/api/v1/experiment-saves/{save_id}/screenshot` | Bearer | 저장된 PNG |
| POST | `/api/v1/experiment-saves/{save_id}/download-ticket` | Bearer | 다운로드 권한 발급 |
| POST | `/api/v1/experiment-saves/{save_id}/download` | 단기 form token | 전체 ZIP 다운로드 |

이 문서는 endpoint index 전용이다. Request/Response field, status code와 error 상세는 [API 명세](specification.md)에 기록한다.

## 인증 표기

- `public`: bearer token 불필요
- `PFM auth`: PFM access token 필요
- `admin`: active admin 필요
- `admin|kmu_cmsl`: 두 role 중 하나 필요
- `PFM WS auth`: PFM access token 필요. Browser adapter가 PFM API server에 직접 `ws:`/`wss:`로 연결하고 `accessToken` query를 사용
- `pass-through`: proxy 자체는 인증하지 않고 upstream의 인증 규칙을 그대로 적용
- `internal adapter`: 다른 frontend route가 배포 runtime에서 호출하는 adapter; 별도 인증 구현 없음

## pfm-FE가 직접 소유하는 HTTP endpoint

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Lab health 응답을 5초 timeout으로 조회 |
| GET | `/api/phase-calculator/config` | public | PyCalphad 계산기 설정과 예시 반환 |
| POST | `/api/phase-calculator/possible-phases` | public | 가능한 상 계산을 Node/Python runtime으로 조정 |
| POST | `/api/phase_calculator` | internal adapter | Vercel Python 가능한 상 계산 handler |
| POST | `/api/chat` | public | Gemini 기반 레거시 simulation JSON 생성 |
| GET | `/api/v1/{path}` | pass-through | PFM upstream GET proxy |
| HEAD | `/api/v1/{path}` | pass-through | PFM upstream HEAD proxy |
| POST | `/api/v1/{path}` | pass-through | PFM upstream POST proxy |
| PATCH | `/api/v1/{path}` | pass-through | PFM upstream PATCH proxy |
| PUT | `/api/v1/{path}` | pass-through | PFM upstream PUT proxy |
| DELETE | `/api/v1/{path}` | pass-through | PFM upstream DELETE proxy |

## 현재 frontend 런타임이 호출하는 PFM upstream endpoint

채팅 원본 이미지는 configured API origin에 직접 GET한다. 나머지 아래 HTTP URL은 browser에서 same-origin `/api/v1/*`로 보이지만 계약 owner는 PFM API 서버다. WebSocket URL은 Next.js proxy를 통과하지 않고 configured PFM API origin에 직접 연결한다. 전체 upstream 계약은 [외부 API 서버 명세](../../.codex/ref_docs/specification.md)를 참고한다.

### Lab Meeting

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | `/api/v1/lab-meetings/folders` | PFM auth | 최상위 또는 선택한 부모 안에 빈 폴더 생성 |
| GET | `/api/v1/lab-meetings/folders` | PFM auth | 공유 게시판·폴더 목록 조회 |
| DELETE | `/api/v1/lab-meetings/folders/{folderId}` | admin | 하위 폴더가 없을 때 폴더와 직접 포함된 파일 삭제 |
| GET | `/api/v1/lab-meetings/files` | PFM auth | 폴더 ID의 파일 목록 조회 |
| POST | `/api/v1/lab-meetings/files` | PFM auth | PDF/PPTX 업로드 |
| PATCH | `/api/v1/lab-meetings/files/{fileId}` | PFM auth | 기존 파일을 지정한 폴더로 이동 |
| GET | `/api/v1/lab-meetings/files/{fileId}/preview` | PFM auth | PDF 미리보기 바이너리 조회 |
| GET | `/api/v1/lab-meetings/files/{fileId}/content` | PFM auth | 원본 바이너리 다운로드 |
| DELETE | `/api/v1/lab-meetings/files/{fileId}` | admin | 파일 원본과 미리보기 영구 삭제 |

### 계정과 인증

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | `/api/v1/account-requests` | public | 계정 승인 요청 생성 |
| GET | `/api/v1/account-requests/me` | public | login ID 기준 최신 요청 상태 조회 |
| POST | `/api/v1/auth/login` | public | access/refresh token 발급 |
| POST | `/api/v1/auth/refresh` | public | refresh token rotation |
| POST | `/api/v1/auth/password-reset-codes` | public | 비밀번호 재설정 코드 요청 |
| POST | `/api/v1/auth/password-resets` | public | 인증 코드로 비밀번호 재설정 |
| POST | `/api/v1/auth/logout` | PFM auth | refresh token 폐기/로그아웃 |
| GET | `/api/v1/auth/me` | PFM auth | 현재 사용자 조회 |
| POST | `/api/v1/auth/email-verifications` | PFM auth | 이메일 인증 코드 발송 |
| POST | `/api/v1/auth/email-verifications/confirm` | PFM auth | 이메일 인증 코드 확인 |

### Chat session과 message

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | `/api/v1/chat-sessions` | PFM auth | Chat session 생성 |
| GET | `/api/v1/chat-sessions` | PFM auth | Chat session 목록/검색 |
| GET | `/api/v1/chat-sessions/{sessionId}` | PFM auth | Chat session 상세 |
| PATCH | `/api/v1/chat-sessions/{sessionId}` | PFM auth | Chat session title 수정 |
| DELETE | `/api/v1/chat-sessions/{sessionId}` | PFM auth | `deletionType=soft|hard`에 따른 Session 표시 삭제 또는 영구 삭제 |
| GET | `/api/v1/chat-sessions/{sessionId}/messages` | PFM auth | 메시지 목록 |
| GET | `/api/v1/chat-images/{assetId}/content` | PFM auth | 설정된 API origin에서 인증된 원본 이미지 직접 조회 |
| HEAD | `/api/v1/chat-images/{assetId}/content` | Bearer | 저장된 채팅 이미지의 접근 권한·무결성 및 원본 헤더 확인 |
| POST | `/api/v1/chat-sessions/{sessionId}/messages` | PFM auth | `pending` 메시지 수락(`202`), Worker 결과는 message event WebSocket으로 수신 |
| GET | `/api/v1/chat-sessions/{sessionId}/messages/{messageId}/parameter-evidence` | PFM auth | 답변에 연결된 파라미터 생성 근거 조회. 상세 계약은 [API 명세](specification.md#parameter-generation-evidence) 참고 |
| PUT | `/api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback` | PFM auth | Assistant message 평가 저장 |
| WS | `/api/v1/chat-sessions/{sessionId}/events/ws` | PFM WS auth | 전체 message `snapshot|updated`와 heartbeat/error 수신 |

### Simulation catalog와 resource

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/simulation-parameter-dictionary` | PFM auth | 선택 simulationId의 고정 버전 또는 현재 Lab parameter dictionary |
| POST | `/api/v1/simulation-input-payloads` | PFM auth | 선택 simulationId의 고정 버전 또는 현재 사전으로 UTF-8 원문을 변환 |
| POST | `/api/v1/simulation-input-previews` | PFM auth | 저장 시뮬레이션의 버전·입력값을 검증해 실제 UTF-8 `AA_PFM_input.TXT`로 읽기 전용 렌더링 |
| GET | `/api/v1/simulation-input-templates` | PFM auth | 입력 template 목록 |
| GET | `/api/v1/simulation-input-templates/{inputTemplate}` | PFM auth | 선택 reader의 RNG 등 기본값과 null을 보존하는 입력 template 상세 |
| GET | `/api/v1/thermodynamic-databases` | PFM auth | TDB 목록 |
| GET | `/api/v1/thermodynamic-databases/{tdbFile}/preview` | PFM auth | TDB 원문 preview |
| GET | `/api/v1/thermodynamic-databases/{tdbFile}/capabilities` | PFM auth | TDB 원소/상 capability |
| WS | `/api/v1/catalogs/events/ws` | PFM WS auth | Opaque aggregate catalog version 변경 수신 후 사용 중인 HTTP catalog 재조회 |
| POST | `/api/v1/simulations` | PFM auth | Simulation 생성 또는 historical source 복제 |
| GET | `/api/v1/simulations` | PFM auth | 전체 또는 `status`로 필터링한 Simulation 목록 |
| GET | `/api/v1/simulations/{simulationId}` | PFM auth | Simulation 상세 |
| PUT | `/api/v1/simulations/{simulationId}/parameters` | PFM auth | Canonical identity와 exact runtime 철자를 포함한 manual parameter 교체. Job 상태와 관계없이 호출할 수 있으며 기존·실행 중 Job의 immutable parameter snapshot은 변경하지 않음 |
| PUT | `/api/v1/simulations/{simulationId}/parameters/review-confirmation` | PFM auth | 본문의 inputNames에 지정한 canonical parameter들을 원자적으로 검토 완료하고 전체 Simulation detail 반환 |
| GET | `/api/v1/simulations/{simulationId}/input-preview` | PFM auth | 현재 Simulation의 backend outbound JSON snapshot인 `lab-simulation-request.json` preview. 관리자 상세 화면 전용이며 Parameters 화면은 사용하지 않음 |
| WS | `/api/v1/simulations/{simulationId}/events/ws` | PFM WS auth | 소유 Simulation의 전체 Job snapshot, output count와 Result 준비 Job ID 수신 |

### Job

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/jobs/{jobId}/integrated-data/timesteps` | PFM auth | 통합 CSV snapshot의 실제 solver step 목록 |
| GET | `/api/v1/jobs/{jobId}/integrated-data/download` | PFM auth | 전체 또는 선택 solver step 범위의 원본 CSV |
| POST | `/api/v1/simulations/{simulationId}/jobs` | PFM auth | 독립 Job 제출. `autoSubmit=true`는 `title`을 생략하고 서버가 canonical parameter로 제목을 생성하며, 수동 제출은 제목을 전송. 기존 active Job은 차단 조건이 아니며 `409`는 canonical/prepared snapshot precondition으로 처리 |
| GET | `/api/v1/simulations/{simulationId}/jobs` | PFM auth | Simulation Job 목록 |
| GET | `/api/v1/job-inputs` | PFM auth | Historical Job input 목록 |
| GET | `/api/v1/jobs/{jobId}` | PFM auth | Job 상세 조회. Monitor는 events `sync=true` 뒤 detail `sync=false` 사용 |
| PATCH | `/api/v1/jobs/{jobId}` | PFM auth | Job title 수정 |
| GET | `/api/v1/jobs/{jobId}/input` | PFM auth | Historical input file |
| GET | `/api/v1/jobs/{jobId}/input-payload` | PFM auth | Historical `inputName`과 current exact runtime 철자 payload; 데스크톱 Job hover의 실제 파라미터 source |
| GET | `/api/v1/jobs/{jobId}/log` | PFM auth | 최근 줄 또는 오래된 순서로 증가하는 section snapshot과 cursor 증분 기반 Job 로그 조회 |
| GET | `/api/v1/jobs/{jobId}/log/sections` | PFM auth | 완료된 Job 로그 section 수 조회 |
| POST | `/api/v1/jobs/{jobId}/cancel` | PFM auth | Job 취소/stop 요청 |
| GET | `/api/v1/jobs/{jobId}/events` | PFM auth | Job event 목록. Monitor의 `sync=true` Lab 상태 동기화 경계 |
| WS | `/api/v1/jobs/{jobId}/monitor/ws` | PFM WS auth | Status, scalar, image, log, output, derived-output 구독형 monitor |

### Result, field content와 derived output

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/simulations/{simulationId}/results` | PFM auth | Simulation result 목록·저장 snapshot 조회 |
| GET | `/api/v1/results/{resultId}` | PFM auth | Result 상세·저장 snapshot 조회 |
| GET | `/api/v1/results/{resultId}/fields` | PFM auth | Field catalog |
| GET | `/api/v1/results/{resultId}/fields/{fieldName}/files` | PFM auth | Field file 목록 |
| GET | `/api/v1/results/{resultId}/fields/{fieldName}/timesteps` | PFM auth | Field timestep 개수(`total_timesteps`). 실제 label은 field file 목록의 `items[].timestep`에서 수집 |
| GET | `/api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content` | PFM auth | root/piece VTK 논리 stream manifest |
| GET | `/api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}` | PFM auth | manifest snapshot의 VTK 바이너리 chunk |
| POST | `/api/v1/results/{resultId}/derived-outputs/dohyen` | PFM auth | ElectricPotential 파생 결과 생성 |
| GET | `/api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}` | PFM auth | 파생 결과 lifecycle 조회 |
| GET | `/api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content` | PFM auth | 파생 root/piece VTK 논리 stream manifest |
| GET | `/api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content/{chunkNumber}` | PFM auth | 파생 manifest snapshot의 VTK 바이너리 chunk |
| WS | `/api/v1/results/{resultId}/events/ws` | PFM WS auth | 선택 outputs/derived_outputs snapshot과 변경 이벤트 수신 |

### Public/Admin CMS

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/cms/pages` | public | CMS page 목록 |
| GET | `/api/v1/cms/pages/{pageKey}` | public | CMS page 상세 |
| GET | `/api/v1/cms/{resourceName}` | public | CMS resource 목록 |
| GET | `/api/v1/cms/{resourceName}/{contentId}` | public | CMS content 상세 |
| GET | `/api/v1/cms/assets/{assetId}/content` | public | CMS asset binary |
| PATCH | `/api/v1/admin/cms/pages/{pageKey}` | admin | CMS page content 수정 |
| POST | `/api/v1/admin/cms/{resourceName}` | admin | CMS content 생성 |
| PATCH | `/api/v1/admin/cms/{resourceName}/{contentId}` | admin | CMS content 수정 |
| DELETE | `/api/v1/admin/cms/{resourceName}/{contentId}` | admin | CMS content 삭제 |
| GET | `/api/v1/admin/cms/assets` | admin | CMS asset 목록 |
| POST | `/api/v1/admin/cms/assets/uploads` | admin | Multipart asset 업로드 |
| POST | `/api/v1/admin/cms/assets` | admin | 기존 URL/path asset 가져오기 |
| POST | `/api/v1/admin/cms/assets/batch` | admin | Asset batch import |
| PATCH | `/api/v1/admin/cms/assets/{assetId}` | admin | Asset metadata/path 수정 |
| DELETE | `/api/v1/admin/cms/assets/{assetId}` | admin | Asset 삭제 |

### System/Admin/Node monitoring

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/system/health` | admin | 시스템 서비스 상태 |
| GET | `/api/v1/system/ready` | admin | 시스템 준비 상태 |
| GET | `/api/v1/admin/account-requests` | admin | 계정 요청 목록 |
| PATCH | `/api/v1/admin/account-requests/{requestId}` | admin | 계정 요청 승인/거절 |
| GET | `/api/v1/admin/users` | admin | 사용자 목록 |
| PATCH | `/api/v1/admin/users/{userId}` | admin | role/status 수정 |
| GET | `/api/v1/admin/simulations` | admin | 전체 simulation 목록, 저장된 MPI 노드와 실행 중인 노드 이름 |
| GET | `/api/v1/admin/nodes/count` | admin\|kmu_cmsl | Node 수/상태 조회 |
| GET | `/api/v1/admin/nodes/cpu-usage` | admin\|kmu_cmsl | Node CPU/capacity 조회 |
| WS | `/api/v1/admin/nodes/monitor/ws` | PFM WS auth | 모든 인증 role이 node count/CPU 통합 snapshot과 변경 이벤트 수신 |

### Feedback form

아래는 FE adapter에서 지원하는 서버 경로다. 통합 이슈 화면은 form 목록·각 form의 row·상세·댓글·첨부 경로를 사용하며 폴더 관리·form 수정/삭제 경로는 호출하지 않으며 공통 form이 없을 때만 form 생성 경로를 사용한다. 상세 계약은 [피드백 명세](feedback-forms.md)에 있다.

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/feedback-folders` | PFM auth | 접근 가능한 폴더 목록 |
| POST | `/api/v1/feedback-folders` | admin\|kmu_cmsl | 빈 폴더 생성 |
| GET | `/api/v1/feedback-folders/{folderId}` | PFM auth + 폴더 접근 | 폴더 상세 |
| PATCH | `/api/v1/feedback-folders/{folderId}` | admin\|kmu_cmsl | 폴더 이름 변경 |
| DELETE | `/api/v1/feedback-folders/{folderId}` | admin\|kmu_cmsl | 빈 폴더 soft delete |
| GET | `/api/v1/feedback-folders/{folderId}/forms` | PFM auth + 폴더 접근 | 폴더의 게시판 목록 |
| POST | `/api/v1/feedback-folders/{folderId}/forms` | admin\|kmu_cmsl | 폴더에 게시판 추가 |
| GET | `/api/v1/feedback-forms` | PFM auth | Form 목록 |
| POST | `/api/v1/feedback-forms` | admin\|kmu_cmsl | Form·동일명 폴더 생성; 새 이슈 동작에서 공통 form이 없을 때 사용 |
| GET | `/api/v1/feedback-forms/{formId}` | PFM auth | Form/column 상세 |
| PATCH | `/api/v1/feedback-forms/{formId}` | admin\|kmu_cmsl | Form 수정 |
| DELETE | `/api/v1/feedback-forms/{formId}` | admin\|kmu_cmsl | Form soft delete |
| POST | `/api/v1/feedback-forms/{formId}/columns` | admin\|kmu_cmsl | Column 추가 |
| PATCH | `/api/v1/feedback-forms/{formId}/columns/{columnId}` | admin\|kmu_cmsl | Column 수정 |
| DELETE | `/api/v1/feedback-forms/{formId}/columns/{columnId}` | admin\|kmu_cmsl | Column soft delete |
| GET | `/api/v1/feedback-forms/{formId}/rows` | PFM auth | Row 목록 |
| POST | `/api/v1/feedback-forms/{formId}/rows` | admin\|kmu_cmsl + form 접근 | 선택한 form에 이슈 row 생성 |
| PATCH | `/api/v1/feedback-forms/{formId}/rows/{rowId}` | 작성자 + 허용 role | Row 수정 |
| PATCH | `/api/v1/feedback-forms/{formId}/rows/{rowId}/status` | 게시판 접근이 허용된 관리자·연구자 | `open`·`closed`·`emergency_error` 상태 변경 |
| DELETE | `/api/v1/feedback-forms/{formId}/rows/{rowId}` | 작성자 + 허용 role | Row soft delete |

| GET | `/api/v1/feedback-forms/{formId}/comments` | PFM auth + form role | 게시판 공용 댓글 목록 |
| POST | `/api/v1/feedback-forms/{formId}/comments` | PFM auth + form role | 공용 댓글 작성 |
| PATCH | `/api/v1/feedback-forms/{formId}/comments/{commentId}` | 작성자 + form role | 댓글 수정 |
| DELETE | `/api/v1/feedback-forms/{formId}/comments/{commentId}` | 작성자 + form role | 댓글 삭제 |
| POST | `/api/v1/feedback-forms/{formId}/files` | PFM auth + form role | 첨부파일 업로드 |
| GET | `/api/v1/feedback-forms/{formId}/files/{attachmentId}` | PFM auth + attachment access | 첨부 metadata |
| GET | `/api/v1/feedback-forms/{formId}/files/{attachmentId}/content` | PFM auth + attachment access | 첨부 원본 다운로드 |
| GET | `/api/v1/feedback-forms/{formId}/files/{attachmentId}/preview` | PFM auth + attachment access | 게시글 PPTX의 PDF 미리보기 |
| DELETE | `/api/v1/feedback-forms/{formId}/files/{attachmentId}` | 업로더 + form role | 미연결 첨부 삭제 |

| GET | `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments` | PFM auth + form role | 해당 게시글 댓글 목록 |
| POST | `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments` | PFM auth + form role | 해당 게시글 댓글 작성 |
| PATCH | `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}` | 작성자 + form role | 해당 게시글 댓글 수정 |
| DELETE | `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}` | 작성자 + form role | 해당 게시글 댓글 삭제 |

## 목록 제외 기준

- 제거된 `POST /api/v1/results/{resultId}/visualizations`와 모든 `/api/v1/visualizations*` endpoint는 목록에 포함하지 않는다.
- 시각화는 Result detail/fields/files/timesteps/content HTTP endpoint와 browser vtk.js만 사용한다. 이를 대체할 HTTP server animation/composite/export 계약은 없어 해당 server 기능은 지원하지 않는다.
- Admin의 타 사용자 active Job은 `/simulations/{simulationId}/events/ws?pollIntervalSeconds=10`으로 갱신하고 HTTP는 초기·명시적 갱신과 제한된 recovery에 사용한다.
- Experiment는 현재 page의 Job 미확인·active Simulation을 `/simulations/{simulationId}/events/ws?pollIntervalSeconds=5`로 구독한다.
- PFM upstream에 존재하지만 현재 frontend 런타임이 호출하지 않는 endpoint는 위 mapping 목록에 추가하지 않는다.
- `PATCH /simulations/{id}`는 현재 title owner와 중복되어 의도적으로 지원하지 않는다.

## 서버 제공·FE 미연동 endpoint (2026-09-17)

현재 FE 호출 목록과 구분한 upstream 계약 index다. 상세는 [피드백 명세](feedback-forms.md)와
[서버 버전 계약](upstream-sync-20260917.md)을 따른다.

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/ver.txt` | public | API 서버 버전 plain text 조회 |
| GET | `/api/v1/feedback-forms/{formId}/comments` | PFM auth + form 접근 | Form 코멘트 목록 |
| POST | `/api/v1/feedback-forms/{formId}/comments` | PFM auth + form 접근 | Form 코멘트 생성 |
| PATCH | `/api/v1/feedback-forms/{formId}/comments/{commentId}` | 작성자 + form 접근 | 본인 코멘트 수정 |
| DELETE | `/api/v1/feedback-forms/{formId}/comments/{commentId}` | 작성자 + form 접근 | 본인 코멘트 soft delete |
| POST | `/api/v1/feedback-forms/{formId}/files` | PFM auth + form 접근 | 파일 업로드 |
| GET | `/api/v1/feedback-forms/{formId}/files/{attachmentId}` | PFM auth + form/파일 접근 | 파일 metadata 조회 |
| GET | `/api/v1/feedback-forms/{formId}/files/{attachmentId}/content` | PFM auth + form/파일 접근 | 원본 파일 다운로드 |
| DELETE | `/api/v1/feedback-forms/{formId}/files/{attachmentId}` | 업로더 + form 접근 | 미연결 파일 삭제 |

## 저장된 시각화 미리보기

- PUT `/api/v1/results/{resultId}/visualization-preview` — 인증 필요, 실제 표시한 프레임 PNG 저장.
- GET `/api/v1/jobs/{jobId}/visualization-preview` — 인증 필요, 작업의 마지막 표시 이미지 조회. 응답의 임시 파라미터 템플릿은 FE hover에서 사용하지 않음.

POST `/api/v1/result-comparisons` — 두 실행의 원본 통계·저장 입력 비교.
GET `/api/v1/results/{result_id}/output-fields` — 비교 선택을 위한 부분 필드 목록.
GET `/api/v1/results/{result_id}/fields/{field_name}/timestep-labels` — 실제 저장 출력 번호 부분 목록.


- `GET /api/v1/workbench-states/viewer` — 인증. 결과 화면 저장 상태 및 현재 원본 확인.
- `PUT /api/v1/workbench-states/viewer` — 인증. 렌더 완료된 화면·분석 설정 저장.
- `GET /api/v1/workbench-states/comparison` — 인증. 재검증된 비교 선택·보고서 조회.
- `PUT /api/v1/workbench-states/comparison` — 인증. 한 번의 원본 계산 및 서버 보고서 저장.

### 분석 근거 조회

`GET /api/v1/chat-sessions/{session_id}/messages/{message_id}/evidence`, 인증 필수. `pfm.analysis_evidence.v1`, readOnly=true, messageId/evidenceId/recordedAt/status/message/sources. current/stale만 source를 포함하며 unavailable/legacy는 원본 내용을 반환하지 않는다. 원본 파일 metadata는 기존 snake_case, 근거 DTO는 camelCase. 채팅 DTO의 optional analysisEvidence `{status: recorded|legacy}`를 통해서만 진입 버튼을 표시한다. [화면·권한·이동 계약](../architecture/analysis-evidence.md).

- POST `/api/v1/result-imports` — 인증, 기존 대화에 XML 원본 파일을 업로드 결과로 저장.
- GET `/api/v1/result-imports/{resultId}` — 인증, 본인 업로드 결과 연결 정보 조회.
- DELETE `/api/v1/result-imports/{resultId}` — 인증, 본인 업로드 원본 정리.

- GET `/api/v1/workbench-states/viewer/snapshots` — 인증, 본인 저장한 보기 목록 메타데이터.
- POST `/api/v1/workbench-states/viewer/snapshots` — 인증, 원본 검증 후 이름 있는 보기 생성.
- GET `/api/v1/workbench-states/viewer/snapshots/{snapshotId}` — 인증, 원본을 재검증한 저장 보기 조회.
- PUT `/api/v1/workbench-states/viewer/snapshots/{snapshotId}` — 인증, revision 일치 시 현재 보기로 갱신.
- DELETE `/api/v1/workbench-states/viewer/snapshots/{snapshotId}` — 인증, revision 일치 시 보기 삭제.

## 실행 준비

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/simulations/{simulationId}/execution-preparations` | Bearer, owner | 저장 입력 검토 및 실행 준비, Job 제출 없음 |

## 논문 분석 자료

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/chat-sessions/{sessionId}/research-inputs` | PFM auth | 세션에 불변 논문 분석 JSON 가져오기 (PFM 표준 또는 외부 분석 1.0) |
| GET | `/api/v1/chat-sessions/{sessionId}/research-inputs` | PFM auth | 세션의 분석 자료 목록 조회 |
| GET | `/api/v1/chat-sessions/{sessionId}/research-inputs/{analysisId}` | PFM auth | 분석 자료의 원본 값·출처 조회 |
| GET | `/api/v1/chat-sessions/{sessionId}/messages/{messageId}/research-evidence` | PFM auth | 답변의 출처 연결 검토 조회 |


## Source draft review and application (Stage B)

Source draft apply/status and original-draft thermodynamic review endpoints are documented in [research-drafts.md](research-drafts.md). Ordinary message requests remain compatible.


## Stage C literature comparison

Authenticated original-image upload/content and per-result comparison state: [contract](literature-comparison.md). Quantitative evidence adds explicitly distinct dominant-phase occupancy without changing legacy required fields.

## Feedback user mentions (2026-11-16)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/v1/feedback-forms/{formId}/mention-users` | Bearer, form access | Search eligible tag recipients |
| GET | `/api/v1/feedback-forms/{formId}/rows/{rowId}/mentions` | Bearer, form access | Read post tags |
| PUT | `/api/v1/feedback-forms/{formId}/rows/{rowId}/mentions` | Bearer, post author | Replace tags and deliver unsent email notifications |
| GET | `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}/mentions` | Bearer, form access | Read comment tags |
| PUT | `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}/mentions` | Bearer, comment author | Replace tags and deliver unsent email notifications |


## 체크포인트 일시중지·재개 (2026-11-21)


세 경로 모두 로그인과 기존 `WorkbenchAccessService.find_accessible_simulation_execution`의 Job 접근 권한 확인을 거친다. API Job UUID를 Lab ID로 오인하지 않고 저장된 owner UUID와 `lab_job_id`로 상류를 호출한다.

| Method | 경로 | 결과 |
| --- | --- | --- |
| GET | `/api/v1/jobs/{job_id}/checkpoints` | PC·모바일 공용 체크포인트 상태·제어 가능 여부 조회 |
| POST | `/api/v1/jobs/{job_id}/pause-requests` | 소유 Job 일시중지 요청 |
| POST | `/api/v1/jobs/{job_id}/resume-requests` | 같은 소유 Job 재개 요청 |

응답: `jobId`, `status` (`running|pausing|paused|resuming`, 조회 중 종료된 경우 `completed|failed|cancelled`), `checkpoint`, `latest`, `canPause`, `canResume`, `reason`. `checkpoint`는 nullable `snapshot`, `step`, `time`, `operationId`, `outputHistory`를 갖는다. API는 확인한 상태를 200으로 반환하며 클라이언트는 `status`를 읽어 진행 대기와 완료를 구분한다. Lab 409는 API 409로, 상류 장애·미배포·잘못된 Job 식별 응답은 502로 반환하며 성공 상태를 추정하지 않는다. POST timeout 후 GET으로 실제 상태를 조회한다.

MySQL `simulation_jobs.status` ENUM의 기존 순서를 유지하고 `pausing`, `paused`, `resuming`을 끝에 추가한다. startup의 기존 상태 보강 경계가 새 설치와 구버전 DB를 처리한다. 추가 테이블·입력 데이터 재작성은 없다. 상태 변경과 기존 `latest_progress_json.checkpoint`의 operation/phase 조건을 같은 UPDATE에 적용한다. 부모 상태와 실행 노드 집계는 새 상태 의미를 반영한다.

FE의 공용 `JobCheckpointControls`는 PC·모바일의 Job 목록과 선택 Job 진행 화면에서 사용한다. 클릭 후 상태와 체크포인트 단계를 조회하고 되감기·이전 출력 보존 안내를 표시한다. API adapter는 응답 Job ID·상태·단계·boolean을 검사한다. 비동기 hook은 중복 요청과 선택 변경 후 늦은 응답 적용을 막는다. 불명확한 POST 결과는 조회로 확인하고 오류를 유지한다. `paused`는 재개 가능한 nonterminal 상태다.

상태·파일 보존·실패 복구와 배포 한계는 [계약 문서](../operations/checkpoint-pause-20261121.md)를 따른다.


### NAS 직접 업로드 자료

Lab Meeting API의 파일 응답은 NAS에서 직접 등록된 파일에 `uploaderAccountId: null`을 반환할 수 있다. 사이트 사용자가 올린 파일은 기존 사용자 UUID를 유지한다. NAS 원본도 기존 인증된 목록·메타데이터·다운로드·PDF 미리보기 API를 사용한다. 임의의 관리자 계정으로 업로더를 대체하지 않는다.


### 관리자 MPI 표시와 Job 제어 (2026-11-25)

`GET /api/v1/admin/simulations`의 `mpiNodes`는 모든 Job에 저장된 노드 이름의 합집합이다. `runningNodes`는 기존 실행 중 점유 의미를 유지한다. API 전환 중 `mpiNodes`가 없는 응답은 기존 `runningNodes`로 표시한다. 빈 배열은 배정 없음(`-`)으로 표시한다.

관리자 상세 Jobs 화면은 기존 `/jobs/{jobId}/cancel`, `/checkpoints`, `/pause-requests`, `/resume-requests`를 재사용한다. API의 관리자/소유자 검사가 최종 권한 경계이며 Lab 요청에는 Job의 원래 소유자가 사용된다. 중지 확인과 체크포인트 단계·보관 안내를 거친 뒤 실제 요청한다. `pausing/paused/resuming`의 중지는 기존 API 제한에 맞춰 비활성화하고 재개 후 중지 안내를 표시한다.

외부 분석 1.0 파일은 파일에 기록된 공백·단위·원문을 포함한 JSON 텍스트 그대로 인증된 세션에 전달한다. API가 지원되는 공정 조건을 구분하여 표준 패키지를 생성한다. 화면은 응답의 자료 ID로 상세 자료를 조회하고 저장 해시가 일치할 때 조건별 값을 표시한다. 사용자는 한 조건에서 다음 메시지에 사용할 값을 직접 선택한다.

## 실행 품질 평가

| Method | URL | 인증 | 설명 |
|---|---|---|---|
| GET | `/api/v1/results/{resultId}/quality-assessments` | PFM auth | 소유한 결과의 평가 이력과 복원한 원본 평가 |
| POST | `/api/v1/results/{resultId}/quality-assessments` | PFM auth | 선택한 목표·기준·원본으로 평가 저장 |
| GET | `/api/v1/results/{resultId}/quality-assessments/{assessmentId}` | PFM auth | 저장된 평가와 원본 근거 |
| GET | `/api/v1/results/{resultId}/quality-assessments/{assessmentId}/text` | PFM auth | 선택한 평가의 UTF-8 TXT |

## 계면 두께 분석

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | `/api/v1/results/{result_id}/derived-outputs/interface-thickness` | Bearer + 결과 접근 권한 | 실행 중 저장 완료분 또는 완료·중지된 실험 전체의 두께 분석 접수 |
| GET | `/api/v1/results/{result_id}/derived-outputs/interface-thickness` | Bearer + 결과 접근 권한 | 분석 상태·진행률·요약 조회 |
| GET | `/api/v1/results/{result_id}/derived-outputs/interface-thickness/files/{filename}` | Bearer + 결과 접근 권한 | JSON·CSV·PNG 산출물 다운로드 |

## 품질 평가 열역학 참조

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | `/api/phase-calculator/quality-reference` | 기존 가능한 상 계산과 같이 자체 인증 없음 | 전달된 실행 입력·TDB의 평형·Scheil 참조 계산. 원본 조회는 기존 PFM 인증 API 사용 |


## 자동 실행 품질 평가 (2026-12-21)

완료 후 서버 자동 A1 판정, 실행 라벨, A2·A5 응고 결과, 케이스별 기준과 다운로드 계약은 [자동 품질 평가 명세](automatic-run-quality.md)를 따른다. 기존 수동 품질 팝업은 통합 보고서로 교체한다.
