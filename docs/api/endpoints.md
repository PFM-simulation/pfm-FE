# pfm-FE 엔드포인트 목록

이 문서는 endpoint index 전용이다. Request/Response field, status code와 error 상세는 [API 명세](specification.md)에 기록한다.

## 인증 표기

- `public`: bearer token 불필요
- `PFM auth`: PFM access token 필요
- `admin`: active admin 필요
- `admin|kmu_cmsl`: 두 role 중 하나 필요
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

## 현재 frontend adapter가 사용하는 PFM upstream endpoint

아래 URL도 browser에서는 same-origin `/api/v1/*`로 보이지만 계약 owner는 PFM API 서버다. 전체 upstream 계약은 [외부 API 서버 명세](../../.codex/ref_docs/api-server-api-specification.md)를 참고한다.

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
| DELETE | `/api/v1/chat-sessions/{sessionId}` | PFM auth | Session과 연결 resource 삭제 |
| GET | `/api/v1/chat-sessions/{sessionId}/messages` | PFM auth | 메시지 목록 |
| POST | `/api/v1/chat-sessions/{sessionId}/messages` | PFM auth | 메시지 전송과 simulation draft 갱신 |
| PUT | `/api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback` | PFM auth | Assistant message 평가 저장 |

### Simulation catalog와 resource

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/simulation-parameter-dictionary` | PFM auth | `inputName` identity와 `actualInputName` runtime 철자를 포함한 Lab parameter dictionary |
| POST | `/api/v1/simulation-input-payloads` | PFM auth | UTF-8 `AA_PFM_input.txt` 원문을 현재 canonical identity payload로 변환 |
| POST | `/api/v1/simulation-input-previews` | PFM auth | Canonical identity와 exact runtime 철자를 보존한 payload를 실제 UTF-8 `AA_PFM_input.TXT`로 읽기 전용 렌더링 |
| GET | `/api/v1/simulation-input-templates` | PFM auth | 입력 template 목록 |
| GET | `/api/v1/simulation-input-templates/{inputTemplate}` | PFM auth | 입력 template 상세 |
| GET | `/api/v1/thermodynamic-databases` | PFM auth | TDB 목록 |
| GET | `/api/v1/thermodynamic-databases/{tdbFile}/preview` | PFM auth | TDB 원문 preview |
| GET | `/api/v1/thermodynamic-databases/{tdbFile}/capabilities` | PFM auth | TDB 원소/상 capability |
| POST | `/api/v1/simulations` | PFM auth | Simulation 생성 또는 historical source 복제 |
| GET | `/api/v1/simulations` | PFM auth | Simulation 목록 |
| GET | `/api/v1/simulations/{simulationId}` | PFM auth | Simulation 상세 |
| PATCH | `/api/v1/simulations/{simulationId}` | PFM auth | Title 또는 legacy draft 갱신 |
| PUT | `/api/v1/simulations/{simulationId}/parameters` | PFM auth | Canonical identity와 exact runtime 철자를 포함한 manual parameter 교체 |
| GET | `/api/v1/simulations/{simulationId}/input-preview` | PFM auth | 현재 Simulation의 backend outbound JSON snapshot인 `lab-simulation-request.json` preview. 관리자 상세 화면 전용이며 Parameters 화면은 사용하지 않음 |

### Job

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | `/api/v1/simulations/{simulationId}/jobs` | PFM auth | Job 제출 |
| GET | `/api/v1/simulations/{simulationId}/jobs` | PFM auth | Simulation Job 목록 |
| GET | `/api/v1/job-inputs` | PFM auth | Historical Job input 목록 |
| GET | `/api/v1/jobs/{jobId}` | PFM auth | Job 상세/status 동기화 |
| PATCH | `/api/v1/jobs/{jobId}` | PFM auth | Job title 수정 |
| GET | `/api/v1/jobs/{jobId}/input` | PFM auth | Historical input file |
| GET | `/api/v1/jobs/{jobId}/input-payload` | PFM auth | Historical `inputName`과 current exact runtime 철자 payload |
| POST | `/api/v1/jobs/{jobId}/cancel` | PFM auth | Job 취소/stop 요청 |
| GET | `/api/v1/jobs/{jobId}/events` | PFM auth | Job event 목록 |

### Result, field content와 derived output

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/simulations/{simulationId}/results` | PFM auth | Simulation result 목록 |
| GET | `/api/v1/results/{resultId}` | PFM auth | Result 상세 |
| GET | `/api/v1/results/{resultId}/fields` | PFM auth | Field catalog |
| GET | `/api/v1/results/{resultId}/fields/{fieldName}/files` | PFM auth | Field file 목록 |
| GET | `/api/v1/results/{resultId}/fields/{fieldName}/timesteps` | PFM auth | Field timestep 목록 |
| GET | `/api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content` | PFM auth | root/piece VTK 논리 stream manifest |
| GET | `/api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}` | PFM auth | manifest snapshot의 VTK 바이너리 chunk |
| GET | `/api/v1/results/{resultId}/files/{fileId}/download` | PFM auth | Result file 다운로드 |
| POST | `/api/v1/results/{resultId}/derived-outputs/dohyen` | PFM auth | ElectricPotential 파생 결과 생성 |
| GET | `/api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}` | PFM auth | 파생 결과 lifecycle 조회 |
| GET | `/api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content` | PFM auth | 파생 root/piece VTK 논리 stream manifest |
| GET | `/api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content/{chunkNumber}` | PFM auth | 파생 manifest snapshot의 VTK 바이너리 chunk |

### Visualization session과 export

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | `/api/v1/results/{resultId}/visualizations` | PFM auth | Visualization session 생성 |
| GET | `/api/v1/visualizations/{visualizationId}` | PFM auth | Session 상세 |
| PATCH | `/api/v1/visualizations/{visualizationId}` | PFM auth | Field/colormap/view/timestep/camera 갱신 |
| DELETE | `/api/v1/visualizations/{visualizationId}` | PFM auth | Session 종료 |
| GET | `/api/v1/visualizations/{visualizationId}/screenshot` | PFM auth | Screenshot 다운로드 |
| POST | `/api/v1/visualizations/{visualizationId}/refresh` | PFM auth | 새 output 재스캔 |
| GET | `/api/v1/visualizations/{visualizationId}/latest` | PFM auth | 최신 frame 조회 |
| POST | `/api/v1/visualizations/{visualizationId}/field` | PFM auth | Field 변경 |
| POST | `/api/v1/visualizations/{visualizationId}/timestep` | PFM auth | Timestep 변경 |
| POST | `/api/v1/visualizations/{visualizationId}/colormap` | PFM auth | Colormap 변경 |
| POST | `/api/v1/visualizations/{visualizationId}/view` | PFM auth | View angle 변경 |
| POST | `/api/v1/visualizations/{visualizationId}/camera-preset` | PFM auth | Camera preset 적용 |
| POST | `/api/v1/visualizations/{visualizationId}/representation` | PFM auth | Representation/scalar range 적용 |
| GET | `/api/v1/visualizations/{visualizationId}/view-state` | PFM auth | 현재 view state |
| GET | `/api/v1/visualizations/{visualizationId}/time` | PFM auth | Time/timestep state |
| POST | `/api/v1/visualizations/{visualizationId}/time/control` | PFM auth | Time 이동 |
| POST | `/api/v1/visualizations/{visualizationId}/animation` | PFM auth | Animation 생성 |
| POST | `/api/v1/visualizations/{visualizationId}/composite` | PFM auth | Multi-panel PNG 생성 |
| POST | `/api/v1/visualizations/{visualizationId}/exports` | PFM auth | Export Job 생성 |
| GET | `/api/v1/visualizations/{visualizationId}/exports/{exportJobId}` | PFM auth | Export Job 조회 |
| GET | `/api/v1/visualizations/{visualizationId}/exports/{exportJobId}/manifest` | PFM auth | Export manifest 조회 |
| POST | `/api/v1/visualizations/{visualizationId}/exports/{exportJobId}/cancel` | PFM auth | Export 취소 |
| GET | `/api/v1/visualizations/{visualizationId}/exports/{exportJobId}/download` | PFM auth | Export 전체 다운로드 |
| GET | `/api/v1/visualizations/{visualizationId}/exports/{exportJobId}/files/{relativePath}` | PFM auth | Export 개별 파일 다운로드 |
| WS | `/api/v1/visualizations/{visualizationId}/ws` | PFM auth | Visualization 실시간 channel |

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
| GET | `/api/v1/admin/simulations` | admin | 전체 simulation 목록 |
| GET | `/api/v1/admin/nodes/count` | admin\|kmu_cmsl | Node 수/상태 조회 |
| GET | `/api/v1/admin/nodes/cpu-usage` | admin\|kmu_cmsl | Node CPU/capacity 조회 |

### Feedback form

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | `/api/v1/feedback-forms` | PFM auth | Form 목록 |
| POST | `/api/v1/feedback-forms` | admin\|kmu_cmsl | Form 생성 |
| GET | `/api/v1/feedback-forms/{formId}` | PFM auth | Form/column 상세 |
| PATCH | `/api/v1/feedback-forms/{formId}` | admin\|kmu_cmsl | Form 수정 |
| DELETE | `/api/v1/feedback-forms/{formId}` | admin\|kmu_cmsl | Form soft delete |
| POST | `/api/v1/feedback-forms/{formId}/columns` | admin\|kmu_cmsl | Column 추가 |
| PATCH | `/api/v1/feedback-forms/{formId}/columns/{columnId}` | admin\|kmu_cmsl | Column 수정 |
| DELETE | `/api/v1/feedback-forms/{formId}/columns/{columnId}` | admin\|kmu_cmsl | Column soft delete |
| GET | `/api/v1/feedback-forms/{formId}/rows` | PFM auth | Row 목록 |
| POST | `/api/v1/feedback-forms/{formId}/rows` | admin\|kmu_cmsl | Job-linked row 생성 |
| PATCH | `/api/v1/feedback-forms/{formId}/rows/{rowId}` | 작성자 + 허용 role | Row 수정 |
| DELETE | `/api/v1/feedback-forms/{formId}/rows/{rowId}` | 작성자 + 허용 role | Row soft delete |

## 목록 제외 기준

- `app/api/labserver/**`는 handler file이 없어 endpoint가 아니다.
- `lib/api/legacySimulation.ts`의 외부 `/api/run-simulation`과 `/api/ws/status/{taskId}`는 pfm-FE 소유 endpoint가 아니며 신규 코드에서 사용하지 않는다.
- PFM upstream에 존재하지만 현재 frontend adapter가 참조하지 않는 endpoint는 위 mapping 목록에 추가하지 않는다.
