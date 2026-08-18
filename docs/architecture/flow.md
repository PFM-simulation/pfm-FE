# 흐름 문서 - pfm-FE

## 2026-08-10 CMSL Cluster 보호 진입 및 VTK.js 묵업 흐름

1. desktop/mobile PFM Tools에는 Login 항목을 노출하지 않고 CMSL Cluster는 `/cmsl-cluster`를 가리킨다.
2. `/cmsl-cluster`의 `CmslClusterRoute`는 PFM access token과 verified user를 확인한다. 인증되지 않았으면 same-origin `/pfm_chat/login?next=%2Fcmsl-cluster`로 이동하며, login page는 기존 safe-local-path 검증 뒤 generator로 복귀시킨다.
3. 공통 `Header`는 보호된 `/cmsl-cluster`와 `/cmsl-cluster/lab`에서 기존 PFM logout action을 제공한다. 이 action은 refresh token 폐기를 best-effort로 요청하고 local auth token과 session flag를 비운 뒤 `/pfm_chat/login`으로 이동한다. 비연동 placeholder인 `/cmsl-cluster/login`과 `/cmsl-cluster/admin`에는 전역 logout action을 노출하지 않는다.
4. 실제 login 성공은 auth-session UI flag를 초기화한다. 인증된 사용자가 해당 PFM auth session에서 Cluster에 처음 진입하면 `ssh-prompt` boolean을 claim하고 SSH modal을 한 번 자동으로 연다. token refresh는 이 flag를 유지하고 logout/token drop 또는 다음 login은 이를 초기화한다. 사용자는 SSH user id/password/email/6자리 OTP를 입력하고 mock OTP 발송 뒤 연결한다. 실제 email/SSH 호출은 없고 password와 OTP는 close/connect 시 즉시 비운다.
5. 사용자가 연결 전 Visualization sidebar tab 또는 Connect action을 선택하면 같은 modal을 다시 연다. 연결 후에는 고정된 사용자 SSH directory와 정적 VTR/PVTR file descriptor 목록을 표시한다.
6. file row 선택은 candidate만 바꾸고 `VTK.js로 열기` intent에서만 viewer source를 교체한다. source provenance에는 SSH id, mock directory, VTK.js 경계를 표시한다.
7. `cmslClusterVtkMockDataSource`는 선택 file에 대응하는 one-timestep PVTR/VTR XML을 메모리에서 반환한다. `VtkRequestCacheProvider`가 이 source를 기존 `VtkResultViewer`에 주입해 실제 VTK.js scene을 만들며 API/network 요청은 발생하지 않는다.
8. data source를 지정하지 않은 `/simulation2` viewer는 계속 `apiVtkResultDataSource`를 사용해 `lib/api/results.ts` 계약을 호출한다. 실제 SSH/OTP/remote file 연동은 server-side authorization과 DTO 계약이 제공될 때 별도 adapter로 구현한다.

## 2026-08-05 CMSL Cluster UI 흐름

1. 사용자는 PFM Tools 메뉴에서 보호된 `/cmsl-cluster`로 이동한다. 인증 흐름은 위 2026-08-10 절을 따른다.
2. Generator는 UI-local draft를 편집하고 element/phase count 및 grid/MPI summary를 즉시 갱신한다.
3. Preview panel은 현재 UI draft의 display-only text를 보여 준다. byte-exact Fortran output, input parsing, file download, TDB/thermo calculation, remote HPC 작업은 원본 Cluster generator/API 계약이 추가되기 전까지 수행하지 않는다.
4. `/cmsl-cluster/login`과 `/cmsl-cluster/admin`은 해당 Flask route를 대체하는 인증/관리 호출을 만들지 않는다. 연결되지 않은 상태를 표시하고 account data나 mutation을 수행하지 않는다.
5. Desktop에서 사용자가 중앙 editor의 좌·우 separator를 drag하거나 키보드로 조절하면 editor가 tab sidebar 또는 preview panel 위로 확장된다. 하단 separator는 전체 Cluster shell 높이를 조절한다. 이 layout state는 backend 요청이나 generator draft를 변경하지 않으며 compact layout에서는 handle을 노출하지 않는다.

### Elevated Lab Workspace mock-up

1. 일반 `/cmsl-cluster`에서는 PFM 사용자 조회 결과가 nonblank verified email과 `admin`/`kmu_cmsl` 역할을 모두 만족할 때만 Remote tab, remote 상태, `/cmsl-cluster/lab` 링크를 표시한다. 그 외 역할에는 기능 이름과 control을 렌더링하지 않는다.
2. `/cmsl-cluster/lab` 직접 진입은 `ProtectedPfmRoute`로 플랫폼 인증과 이메일 확인을 거친 뒤 같은 permission policy를 다시 적용한다. 허용되지 않으면 Lab UI를 렌더링하지 않고 `/cmsl-cluster`로 이동한다. 이 frontend gate는 향후 SSH API의 server-side authorization을 대체하지 않는다.
3. 허용된 사용자는 terminal이 아닌 form에서 SSH host/account/password를 입력하고 인증된 플랫폼 이메일로 6자리 코드 발송 mock을 진행한다. submit은 실제 네트워크 연결 없이 local connected state만 만든 뒤 password/code를 비운다.
4. 파라미터와 TDB 관리는 이미 존재하는 generator로 이동한다. Lab Workspace는 해당 controls를 복제하지 않는다.
5. 연결 mock 이후 `실험 시작`은 `run script.sh` 실행 예정 경계를 보여 주되 local `running` 상태만 만든다. backend script allowlist, 계정 소유권, timeout, cancellation 계약 전에는 command를 전송하지 않는다.
6. 사용자는 mock outputs 폴더와 PVTR 파일을 선택한다. timeline mode는 폴더의 ordered PVTR list를 타임스텝처럼 이동하고, single-file mode는 선택한 파일 하나를 source로 사용한다.
7. viewer 영역은 기존 `VtkResultViewer`, analysis tools, request cache가 연결될 mount point임을 표시한다. 원격 폴더/file을 기존 result id/field/timestep/content 계약으로 mapping하는 backend adapter가 없으므로 가짜 VTK API 요청을 만들지 않는다. cache size control만 `useVtkCachePreferences`를 통해 실제 기존 설정을 공유한다.

## 2026-07-28 Historical Experiment Import Flow

### 입력 템플릿 출처 선택

1. 사용자가 새 chat session을 만들고 Parameters 탭에서 수동 입력을 시작한다.
2. frontend는 dynamic dictionary와 official template 목록을 조회하지만 template 기본 literal을 자동 적용하지 않는다.
3. 입력 템플릿 dropdown은 `Lab 서버 기본 템플릿`, `빈 템플릿`, `과거 실험 기록`의 세 `optgroup`을 표시한다. Lab 그룹에는 조회한 official template 목록을 넣고 나머지 그룹에는 action item 하나씩만 둔다. TDB는 입력 템플릿 dropdown 밖의 별도 control에서 선택하며, 같은 선택값을 수동 파라미터 편집 화면과 실행 검토 dialog가 공유한다.
4. Lab 기본 template item은 선택한 template detail의 기본 literal과 identity/version을 editor에 적용한다.
5. 빈 template item은 current dictionary empty-form을 불러와 모든 parameter `value`를 `null`로 표시한다. 가짜 template id를 만들지 않으므로 저장과 실행은 official Lab template를 선택할 때까지 차단한다.
6. 과거 실험 기록 item을 선택하면 추가 선택 단계 없이 modal을 자동으로 열고 `GET /job-inputs` 결과를 왼쪽 scroll Job 목록에 표시한다.
7. Job 선택 시 `GET /jobs/{jobId}/input`을 호출한다. 오른쪽에는 별도 파일 metadata card 없이 filename header와 Lab이 보관한 실제 solver input 원문만 표시하며, 원문 preview가 panel의 남은 높이를 사용한다.
8. 사용자가 `불러오기`를 누르면 `GET /jobs/{jobId}/input-payload`를 조회한다. frontend는 `unmappedInputNames`나 preview 성공 여부로 import를 선제 차단하지 않는다.
9. `POST /simulations`에 `sourceJobId`를 보내고 backend 응답을 authoritative하게 처리한다. `chatSessionId`는 현재 세션에 연결된 simulation이 아직 없을 때만 함께 보낸다. 한 chat session에는 simulation이 하나만 연결되므로, 이미 연결된 세션에서 현재 `chatSessionId`를 보내면 backend가 409 CONFLICT로 거부해 불러오기가 항상 실패한다. 그 경우에는 `chatSessionId`를 생략해 backend가 만든 새 session에 복제하고, historical import 응답의 `chatSessionId`로 세션을 전환한다(`router.replace`). 성공 응답의 exact canonical snapshot만 editor와 workflow에 반영하고 backend 오류는 import 오류로 표시한다.
10. `취소`, Escape, close는 저장을 만들지 않고 opener인 입력 템플릿 dropdown으로 keyboard focus를 돌려준다.

## 2026-07-24 Simulation2 Session Entry Flow
### 최신 세션 복원 또는 첫 세션 생성
- Actor: 인증된 PFM 사용자
- Entry point: session query가 없는 `/simulation2`
- Preconditions: PFM 인증과 이메일 확인이 완료되어야 한다.
- Steps:
  1. `ChatSessionEntryGate`가 `GET /api/v1/chat-sessions?page=1&size=1`을 호출한다.
  2. 목록의 첫 항목이 있으면 backend 정렬 계약에 따른 최신 사용 세션을 `/simulation2?session={sessionId}`로 연다.
  3. 세션이 없으면 중앙에 `새 세션 만들기` 버튼만 표시한다.
  4. 버튼을 누르면 제목 설정 dialog를 열고 제목을 검증한 뒤 `POST /api/v1/chat-sessions`를 호출한다.
  5. 생성 성공 시 새 session id를 URL에 반영해 워크벤치를 연다. 좌측 사이드바의 `새 채팅`도 같은 dialog를 사용하며 성공 전 현재 세션을 유지한다.
- Error state: 목록 조회 오류는 재시도 action을 표시하고, 생성 오류는 dialog 안에 표시해 입력과 focus를 유지한다.
- Related API: `GET /api/v1/chat-sessions?page=1&size=1`, `POST /api/v1/chat-sessions`

## 2026-07-27 Simulation2 LLM Canonical Parameter Flow
### 검증된 LLM snapshot 반영과 zero-write 보존
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2`의 `Chat` 탭
- Preconditions: active chat session 또는 새 메시지에서 생성 가능한 session이 있어야 하며 같은 session에 처리 중인 LLM 메시지가 없어야 한다.
- Steps:
  1. 사용자가 메시지를 보내면 `sendChatSessionMessage`가 `POST /api/v1/chat-sessions/{sessionId}/messages`에 exact `{ content }` body를 전송한다.
  2. backend는 identity-free 7-field request를 LLM proxy `/llm-api/v1/check-param`에 전달하며, frontend는 worker/proxy endpoint나 payload를 직접 만들지 않는다.
  3. frontend는 `assistantMessage`를 채팅에 표시하고 `simulationDraft`가 있으면 `draftUpdateAllowed`를 확인한다.
  4. `draftUpdateAllowed=true`이면 backend가 LLM candidate를 simulation에 저장한 것으로 취급한다. 해당 simulation의 local parameter draft, input preview와 이전 result context를 무효화한 뒤 `GET /api/v1/simulations/{simulationId}`로 canonical snapshot, `isExecutable`, `missingFields`, `warnings`를 다시 읽는다.
  5. detail의 `parameters.contract="lab_parameter_dictionary_v1"` exact snapshot은 manual PUT 결과와 동일하게 Parameters editor와 Run 경계에 hydration한다. 별도 manual PUT/PATCH를 보내지 않는다.
  6. `draftUpdateAllowed=false`이면 HTTP `201`과 assistant message는 성공으로 처리하지만 simulation write로 간주하지 않는다. 기존 unsaved parameter draft, preview, result context와 dirty state를 유지하면서 detail의 backend 상태만 새로 확인한다.
  7. `canonical_contract_downgrade`는 legacy candidate가 기존 canonical을 덮지 못한 경우이고, `unchanged_parameter_echo`는 동일 canonical echo가 기존 ready/final/preview를 유지한 경우다. 둘 다 zero-write이며 local draft를 지우지 않는다.
- Validation: `draftUpdateFailureReason`의 알려진 값은 `missing_current_param`, `empty_current_param`, `simulation_not_editable`, `canonical_contract_downgrade`, `unchanged_parameter_echo`다. canonical snapshot은 exact 6-field root, exact 3-field parameter item, unique `(parameterName, occurrence)`, `string|null` literal을 만족할 때만 editable/run 계약으로 사용한다.
- Error state: message 처리 `409`는 session 처리 중이거나 simulation full-snapshot CAS 충돌일 수 있다. 기존 active job 존재는 새 job 제출의 409 사유가 아니다. Worker canonical 계약 위반은 `422`다. Proxy/worker 연결 실패 fallback과 4xx/5xx 오류는 기존 simulation parameter state를 덮어쓰지 않는다.
- Retry or recovery: 메시지가 backend에 도달하기 전 실패한 경우 chat draft를 복원한다. 메시지 저장 후 detail refresh가 실패하면 이미 전송된 메시지를 draft로 복원하지 않으며 사용자가 Refresh로 backend 상태를 재조회한다.
- Side effects: assistant message 저장과 simulation parameter write는 별도 결과다. canonical write가 확인된 경우에만 local parameter/preview cache를 폐기한다.
- Related API: `POST /api/v1/chat-sessions/{sessionId}/messages`, `GET /api/v1/simulations/{simulationId}`, `GET /api/v1/simulations/{simulationId}/input-preview`, `POST /api/v1/simulations/{simulationId}/jobs`

## 2026-07-25 Simulation2 Dynamic Manual Parameter Flow
### Dynamic dictionary/template에서 파라미터 입력·저장·실행
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2`의 `Parameters` 탭
- Preconditions: `/simulation2` 인증 확인이 끝나고 실행 중이거나 대기 중인 simulation job이 없어야 한다.
- Steps:
  1. 파라미터가 없는 상태에서 사용자가 `파라미터 직접 입력`을 선택한다.
  2. `Simulation2Page`가 `GET /api/v1/simulation-parameter-dictionary`와 `GET /api/v1/simulation-input-templates`를 조회한다. 공식 template이 선택되거나 실행 검토 dialog를 열면 `GET /api/v1/thermodynamic-databases`를 한 번 조회해 두 TDB control에 같은 exact catalog를 제공하며, raw key나 guessed template/TDB로 fallback하지 않는다. 사용자 승인 12개 category는 `ParameterPanel`의 표시 구조에만 사용한다.
  3. 사용자가 공식 template을 선택하면 `GET /api/v1/simulation-input-templates/{inputTemplate}`가 해당 case의 기본값, `tdbFile`, complete `parameters[]`를 반환한다. mapper는 `alloyType`, `inputTemplate`, `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters[]`만 editable snapshot에 복사하고, `tdbFile`은 TDB control의 `케이스 기본값 사용` 안내로만 사용한다.
  4. `ParameterPanel`은 public `parameterName`을 사용자 승인 12개 scientific category로 묶고 이름당 input을 하나만 표시한다. 같은 이름의 여러 occurrence는 `Al,Si,Fe` 같은 쉼표 구분 문자열로 편집하며, 변경 시 쉼표로만 분리한 literal을 순서대로 occurrence `1..n` 항목으로 전체 교체한다. 빈 입력은 occurrence 1의 `null` 하나로 유지한다. input runtime name, numeric/boolean/phase alias는 frontend가 추론하거나 변환하지 않으며 category/list 문자열도 payload에 넣지 않는다.
  5. 각 입력 변경은 complete editable snapshot으로 `usePfmParameterDraftStore`의 `localStorage`에 즉시 저장된다. 최초 저장 전에는 새 수동 simulation 전용 key를 사용하고, static/typed legacy local draft는 변환하지 않고 폐기한다.
  6. template 선택은 detail의 파라미터를 local editable draft에 복사할 뿐 session이나 simulation을 생성하지 않는다. 저장 시 simulation이 없으면 현재 chat session이 있는 경우 `POST /api/v1/simulations`에 `{ title, chatSessionId }`를 보내 그 세션을 유지한다. session이 없는 독립 수동 진입에서만 `{ title }`를 보내며, 이 경우 backend가 빈 active session을 생성하고 반환한 `simulationId`와 `chatSessionId`를 authoritative하게 사용한다.
  7. `PUT /api/v1/simulations/{simulationId}/parameters`로 `{ alloyType, inputTemplate, inputTemplateVersion?, parameterDictionaryVersion, parameters: [{ parameterName, occurrence, value }] }` 전체 snapshot을 저장한다. outer `parameters: null`, `values` wrapper, raw `inputName`, legacy typed field, manual-save `PATCH`는 전송하지 않는다. 성공 응답의 canonical snapshot, `isExecutable`, `missingFields`, `warnings`를 workflow state에 반영한다.
  8. 저장 후 일부 `value`가 `null`이어도 frontend가 값별 required 규칙을 추론하지 않는다. 다만 아직 실행 불가능한 draft에 대한 예상 가능한 preview 409를 만들지 않도록 Backend detail이 `isExecutable=true`라고 확인된 뒤에만 `GET /api/v1/simulations/{simulationId}/input-preview`를 조회한다. 반환된 `lab-simulation-request.json` preview는 다운로드할 수 있고, 실행 검토 dialog와 Job 제출도 같은 authoritative executable snapshot에서만 허용한다.
  9. 입력 템플릿과 분리된 TDB control에서 선택 case의 기본 TDB를 그대로 쓰거나 current catalog의 exact filename을 임의 선택한다. 이 control은 수동 파라미터 편집 화면과 실행 검토 dialog 두 곳에 있고 `Simulation2Page`가 소유한 같은 값을 편집하므로, 파라미터 창에서 고른 파일명이 실행 검토에도 그대로 나타난다. catalog는 template/alloy family로 좁혀지지 않으므로 어떤 공식 case에서도 목록의 파일명을 고를 수 있다. 선택하지 않으면 `tdbFile`을 생략하며 catalog 실패는 안내만 표시하고 기본 실행을 막지 않는다. 다른 simulation으로 전환하면 선택을 비우고, 최초 저장으로 수동 draft에 simulation id가 생기는 전환에서는 유지한다.
  10. 실행 검토 dialog에서 과거 실험 식별용 Job title(필수, 현재 simulation title 기본값 fallback)과 description(선택)을 입력한다. 공백 제거 후 title이 비면 simulation title로 fallback하고 description은 비면 생략한다.
  11. 검토 snapshot이 여전히 같고 active Job이 없으면 `POST /api/v1/simulations/{simulationId}/jobs`에 `{ title, description?, autoVisualization: false, tdbFile?, mpiNodes? }`를 한 번 보낸다. parameter PATCH/PUT 재동기화나 job body에 parameter embedding을 하지 않는다.
- Validation: dictionary/template version, official case family, full public identity, literal 안전성, 저장된 legacy snapshot의 atomic migration은 backend가 authoritative하게 검증한다. frontend는 label에서 type/unit/default/range를 추론하거나 legacy 값을 raw key로 변환하지 않는다.
- Empty state: 사용자는 수동 입력과 Chat 기반 초안 생성 중 하나를 선택할 수 있다.
- Restore/migration: current canonical snapshot은 저장 출처와 무관하게 exact shape를 만족하고 local draft의 dictionary/template version과 ordered identity가 일치할 때만 복원한다. 기존 server legacy payload의 migration은 valid manual PUT 내부에서 backend만 수행한다.
- 재개 흐름에서는 채팅 메시지가 없고 수동 파라미터 값이 존재하면 워크벤치 기본 탭을 `Parameters`로 설정한다. 이 진입 규칙은 표시 규칙일 뿐이며 저장/실행 가능 여부에는 관여하지 않는다.
- 같은 simulation row의 저장 가능 여부는 backend 계약으로 판정한다. `PUT /parameters`는 `draft`/`ready`에서만 허용되며, 제출·대기·실행 workflow stage와 `completed`/`failed` terminal simulation에서는 editor와 Save를 잠근다. Terminal simulation은 저장된 canonical snapshot을 읽기 전용으로 표시하고, 다음 Job 실행은 그 snapshot과 현재 session/simulation identity를 그대로 사용한다. 프론트는 terminal Save를 새 simulation/session 생성으로 우회하지 않는다. `저장되지 않은 변경` 배지는 실제 변경 여부만 표시한다.
- 첫 수동 저장은 simulation 생성 직후 `PUT /parameters`를 연속 실행한다. `GET /input-preview`도 backend에서 full-snapshot CAS 조건을 사용하는 preview writer가 될 수 있으므로, 프론트는 생성된 simulation ID만으로 preview를 시작하지 않고 저장 성공 응답의 `isExecutable=true`까지 확인한다. 이미 시작한 writer 또는 다른 tab과 PUT이 경쟁해 409가 나면 latest detail과 cache-only Job 목록을 재조회하고, active Job이 없는 `draft`/`ready` row에서만 같은 full snapshot을 정확히 한 번 재시도한다.
- 실행 버튼 클릭과 실행 검토 확정 시 각각 `GET /simulations/{id}/jobs?sync=false`로 active Job을 확인한다. active Job이 있으면 이전 Job 종료 확인을 표시하고, 사용자가 동의하면 `DELETE /jobs/{jobId}`를 요청한다. 응답이 `cancelled`일 때만 같은 `simulationId`의 실행 검토/제출을 계속하고 `stop_pending`이면 POST 없이 해당 Job의 WebSocket/HTTP fallback monitoring을 유지한다. 그 뒤 `GET /simulations/{id}`에서 canonical snapshot과 `isExecutable=true`를 확인하고, POST 직전에도 cache-only 목록을 다시 읽는다.
- 실행 버튼 활성 판정은 한 곳(`canStartSimulation`)에서만 계산하고, 하위 view가 `isEditing` 같은 조건을 중복 적용하지 않는다. 채팅의 처음 실행 안내는 실행 권한과 별개인 표시 게이트로 제한해 초기 `draft`/`ready` simulation에 Job/result가 없을 때만 노출하며, active/terminal Job과 result 단계에서는 숨긴다.
- Error state: dictionary/template `503`은 upstream availability 오류로 표시하고 static fallback을 만들지 않는다. create/PUT/validation 오류는 editable draft와 API error details에 남기며 job을 제출하지 않는다. 재조정과 단일 재시도 뒤에도 남은 manual-save 409는 backend의 안전한 error message를 파라미터 패널과 focus-return modal alert에 reason으로 표시한다. `parameters.contract`와 `inputName`은 control을 만들지 않고 raw 진단 path는 `sourceField`에만 남긴다.
- Retry or recovery: 입력 변경은 `localStorage`에 보존되며 PUT 실패 후에도 수정·재저장할 수 있다. Manual PUT의 자동 재시도는 active Job이 없는 latest `draft`/`ready` row의 full-snapshot conflict에만 한 번 허용한다. terminal/active 상태 충돌은 재시도하지 않으며 최신 상태를 반영한다. 실행 전 서버 snapshot이 바뀌면 최신 값을 다시 검토해야 한다. Job create timeout/network/502(HTTP 408/504 포함)는 아래 Job Monitoring 흐름에서 목록을 재조정하며 같은 POST를 자동 재전송하지 않는다.
- Side effects: dictionary/template read와 local draft 편집은 session을 전환하거나 서버 simulation 상태를 바꾸지 않는다. 최초 Save는 가능한 경우 현재 chat session에 simulation을 연결한다. Terminal snapshot은 읽기 전용이며 Run/Save 어느 경로도 암묵적으로 새 session/simulation을 만들거나 URL identity를 전환하지 않는다. valid manual PUT 성공 뒤에만 최초 job 실행을 시도한다.
- Related API: `GET /api/v1/simulation-parameter-dictionary`, `GET /api/v1/simulation-input-templates`, `GET /api/v1/simulation-input-templates/{inputTemplate}`, `GET /api/v1/thermodynamic-databases`, `POST /api/v1/simulations`, `PUT /api/v1/simulations/{simulationId}/parameters`, `GET /api/v1/simulations/{simulationId}/input-preview`, `POST /api/v1/simulations/{simulationId}/jobs`
- Related DB tables: backend simulation/job tables

## 2026-08-07 Simulation2 Sequential Job Submission Flow
### 기존 session/simulation에 terminal 이력을 유지하며 다음 Job 실행
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2`의 실행 버튼(toolbar, `Parameters` 탭, 채팅 액션 바)
- Preconditions: `ChatSession.linkedSimulationId`가 가리키는 기존 simulation에 `lab_parameter_dictionary_v1` canonical snapshot이 있고 `isExecutable=true`이며, local parameter 편집 중이 아니고 job 제출 불확실 lock이 없어야 한다. active Job은 실행 금지 조건이 아니라 명시적 종료 확인 조건이다.
- Steps:
  1. `canStartSimulation`은 canonical/executable/local-edit/불확실성 조건만 판정한다. `submitted`/`pending`/`running` Job은 parameter 편집을 계속 잠그지만 Run intent 자체는 허용한다.
  2. 실행 버튼 클릭 시 cache-only Job 목록을 읽는다. active Job이 없으면 현재 simulation의 실행 검토 dialog를 그대로 연다.
  3. active Job이 있으면 “이전 job을 종료하고 새 job을 실행하시겠습니까?” alert dialog를 연다. 취소하면 이전 Job monitoring과 session/simulation identity를 유지한다.
  4. 동의하면 기존 `jobId`에 cancel을 요청한다. 즉시 `cancelled`가 확인되면 이전 Job 이력은 남긴 채 실행 검토를 계속한다. `stop_pending` 또는 cancel 실패면 새 Job을 제출하지 않고 terminal 상태가 확인될 때까지 기존 Job을 monitoring한다.
  5. dialog 확정 시 목록을 다시 확인한다. 검토 중 다른 active Job이 생겼다면 같은 종료 확인/cancel 절차를 적용하고, 종료가 확인된 경우에만 계속한다.
  6. 최신 simulation detail의 canonical snapshot과 `isExecutable`을 재검증한다. 이전 simulation 상태가 `ready`, `completed`, `failed` 중 무엇인지와 무관하게 snapshot이 실행 가능하면 현재 session과 `simulationId`를 유지한다.
  7. `submitJob`은 같은 simulation의 POST 직전 목록을 한 번 더 확인해 active Job 부재와 기존 job ID 기준선을 확정한다. 늦은 race로 active Job이 발견되어도 같은 종료 확인 절차를 거친다. `submitSimulationJob`은 현재 `simulationId`로 browser same-origin `POST /api/v1/simulations/{simulationId}/jobs`를 호출한다.
  8. 성공하면 응답 `jobId`를 current 상세 대상으로 두고 연결 전 HTTP snapshot과 Job monitor WebSocket을 시작한다. Socket open 뒤 첫 message로 subscribe하고 current public `jobId`/`simulationId`가 일치하는 message만 반영한다. Monitor의 sticky terminal과 progress/result/error state는 `jobId`별로 격리한다.
  9. 제출 응답이 timeout/network/502로 불확실하면 POST 후 대상 simulation의 job 목록에서 기준선에 없던 job만 방금 생성된 attempt로 재조정한다. 이전 terminal job을 새 attempt로 오인하지 않는다.
- Validation: backend와 frontend 모두 한 simulation의 active job을 최대 하나로 제한한다. 이전 terminal Job은 같은 simulation의 이력으로 남고 다음 실행은 새 `jobId`만 만든다. chat session과 simulation identity는 바뀌지 않는다.
- Empty state: canonical executable snapshot이 없으면 실행하지 않고 `Parameters` 검토 안내를 표시한다.
- Error state: active Job cancel이 `stop_pending`이거나 실패하면 frontend가 새 POST를 보내지 않아 예상 가능한 `409`를 예방한다. 다른 tab과의 race로 backend `409`가 발생하면 현재 simulation detail과 cache-only Job 목록을 재조회하고 active Job monitoring을 재개한다. PFM API origin이 없으면 proxy가 `500 CONFIGURATION_ERROR`, upstream network가 실패하면 retryable `502 UPSTREAM_REQUEST_ERROR`를 반환하며 LLM worker로 fallback하지 않는다.
- Retry or recovery: create POST는 자동 재전송하지 않는다. 기준선이 없어 새 attempt를 특정할 수 없으면 simulation 단위 불확실 lock을 유지한다.
- Side effects: `ready`/`completed`/`failed` simulation 실행과 active Job 교체 실행은 같은 URL과 workflow의 session/simulation identity를 유지하고 새 Job만 생성한다. Run과 terminal parameter view 경로에서는 `POST /chat-sessions` 또는 `POST /simulations`를 호출하지 않는다. 새 Job 성공 시 이전 Job의 progress, events, result, visualization 상태를 초기화한 뒤 새 `jobId` monitor를 시작한다.
- Related API: `GET /api/v1/simulations/{simulationId}`, `GET /api/v1/simulations/{simulationId}/jobs`, `GET /api/v1/simulations/{simulationId}/input-preview`, `DELETE /api/v1/jobs/{jobId}`, `POST /api/v1/simulations/{simulationId}/jobs`
- Related DB tables: backend simulation/job/chat session tables

## 2026-07-11 Public Home CMS Read Failure Flow
### Home 초기 콘텐츠 조회와 복구
- Actor: public visitor
- Entry point: `/`
- Preconditions: 없음. Home은 public CMS page/resource read만 호출한다.
- Steps:
  1. `HomePage`는 `getCmsPageContent('home')`과 publications/projects/notices/gallery 첫 page를 기존 `lib/api/cms.ts` helper로 병렬 조회한다.
  2. 모든 응답이 성공하고 Home `content`가 있으면 page content, achievement, latest news view state를 갱신한다.
  3. 하나라도 실패하거나 Home `content`가 없으면 rejection을 effect 내부에서 처리하고 stale content/list를 비운 뒤 error/retry 상태로 전환한다.
  4. 사용자가 `다시 시도`를 누르면 같은 기존 read 집합을 다시 요청한다.
- Error state: API 오류를 uncaught promise rejection이나 영구 loading으로 남기지 않는다. Backend 오류 세부 정보는 public 화면에 노출하지 않는다.
- Retry or recovery: 사용자 명시 retry만 수행하며 mutation이나 자동 무한 retry는 없다.
- Browser verification: 실제 backend URL이 없을 때 local route smoke는 API 명세의 `{ pageKey, content, updatedAt }` page DTO와 `{ items, page, size, total }` resource list DTO를 read-only fixture로 제공한다. 실제 API 환경 변수가 있으면 fixture를 사용하지 않는다.
- Related API: `GET /api/v1/cms/pages/home`, `GET /api/v1/cms/{resourceName}`

## 2026-06-29 Admin Console Consolidation Flow
### 통합 관리자 콘솔 탭 접근
- Actor: PFM admin user
- Entry point: `/cmsl20043`, `/cmsl20043?tab=overview`, `/cmsl20043?tab=cms-posts`, `/cmsl20043?tab=cms-content`, `/cmsl20043?tab=feedback-sheets`
- Preconditions: 브라우저에 유효한 PFM access token이 있어야 하며 계정은 `role=admin`, `status=active`여야 한다.
- Steps:
  1. `app/cmsl20043/page.tsx`가 `AdminPage3`를 렌더링한다.
  2. `AdminPage3`는 `getCurrentAccount()`로 `/api/v1/auth/me`를 호출해 관리자 권한을 확인한다.
  3. URL의 `tab` query를 `adminUrlState`가 정규화한다. 허용 값은 `overview`, `account-requests`, `users`, `simulations`, `cms-posts`, `cms-content`, `cms-assets`, `feedback-sheets`다.
  4. `overview` System 탭은 `AdminOverviewPanel`로 worker node count/CPU usage를 표시한다.
  5. `cms-posts` 탭은 `AdminPage`를 embedded mode로 렌더링하고 CMS 게시물 생성 form과 게시물 목록/편집/삭제 화면을 표시한다.
  6. `cms-content` 탭은 `AdminPage2`를 embedded mode로 렌더링하고 CMS 페이지/멤버/졸업생/팝업 관리 화면을 표시한다.
  7. `cms-assets` 탭은 `AdminCmsAssetsPanel`을 렌더링하고 CMS 자산 브라우저를 표시한다.
  8. `feedback-sheets` 탭은 `FeedbackSheetPage`를 embedded mode로 렌더링해 버튼 단독 sheet 생성, 선택된 form metadata, 고정 5개 column 기반 row 값을 관리한다.
  9. 기존 `/cmsl2004`와 `/cmsl20042`는 각각 `cms-posts`, `cms-content` 탭 URL로 리다이렉트한다.
- Validation: 허용되지 않는 tab 값은 `overview`로 정규화한다. Node monitoring query는 관리자 인증과 `overview` 활성 상태에서만 실행한다. CMS mutation request body는 `lib/api/cms.ts`가 `{ data }` 또는 `{ content }` wrapper로 만들며 admin resource 생성/수정에서 legacy media field(`image_url`, `thumbnail_url`, `attachments`)를 제거한다. CMS admin 파일 입력은 `CmsAssetPickerDialog`에서 저장 폴더를 선택한 뒤 `/api/v1/admin/cms/assets/uploads`로 업로드하고 asset ID를 저장한다. 새 게시물/콘텐츠 파일은 `attachment_asset_ids`, `thumbnail_asset_id`, `image_asset_id`를 우선 사용한다.
- Empty state: CMS 목록이 비어 있으면 각 embedded 화면의 기존 empty/loading state를 사용한다.
- Error state: 관리자 인증 실패는 `AdminGuardMessage`에서 `/pfm_chat/login` 이동 액션을 표시한다. CMS API 실패는 기존 form/list 오류 표시를 사용한다.
- Permission behavior: 최종 권한 검증은 backend admin CMS/admin API가 수행한다. UI guard는 관리자 화면 노출을 제어하는 보조 경계다.
- Retry or recovery: 사용자는 `AdminPage3`의 탭을 전환하거나 login page에서 다시 로그인한 뒤 관리자 URL을 재방문할 수 있다.
- Side effects: 기존 독립 admin login page는 없다. `/forgot-password`와 `/reset-password`는 `/pfm_chat/login`으로 리다이렉트하고 `LoginPage` password reset dialog를 사용한다.
- Related API: `GET /api/v1/auth/me`, `/api/v1/admin/*`, `/api/v1/cms/*`, `/api/v1/admin/cms/*`
- Related DB tables: backend 인증 및 CMS 테이블

## 2026-07-06 Node Monitoring Flow
### Admin System 탭과 Simulation 권한형 Nodes 탭
- Actor: PFM admin user 또는 `kmu_cmsl` user
- Entry point: `/cmsl20043?tab=overview`, `/simulation2`의 `Nodes` 탭
- Preconditions: 브라우저에 유효한 PFM access token이 있고 계정은 `status=active`, `emailVerified=true`여야 한다. Admin 콘솔은 `role=admin`만 접근 가능하며, Simulation `Nodes` 탭은 `role=admin` 또는 `role=kmu_cmsl`일 때만 보인다.
- Steps:
  1. `AdminPage3`는 `overview` System 탭이 활성화되고 관리자 권한이 확인되면 node monitoring query를 실행한다.
  2. `/simulation2`는 `ProtectedPfmRoute`의 `/auth/me` 응답 role을 `Simulation2Page`에 전달한다.
  3. `Simulation2Page`는 `canAccessNodeMonitoring(role)`이 true일 때만 `WorkbenchTabs`에 `Nodes` 탭을 렌더링한다.
  4. 일반 `user` role은 `Nodes` 탭을 볼 수 없고, `nodeMonitoring` tab state가 들어와도 `chat` 탭으로 되돌린다.
  5. `Nodes` 탭이 활성화되면 `NodeMonitoringQueryPanel`이 `GET /api/v1/admin/nodes/count`와 `GET /api/v1/admin/nodes/cpu-usage`를 호출한다.
  6. `NodeMonitoringPanel`은 live node count, checkedAt, reserved CPUs per node와 node별 CPU/slot/load average를 표시한다. Phone에서는 KPI/요약 card와 펼침 상세를 사용하고 실제 table은 숨기며, tablet 이상에서는 비교용 semantic table을 사용한다.
- Validation: frontend role check는 탭 노출 제어용이다. 최종 권한 검증은 backend node monitoring API가 수행한다.
- Empty state: CPU usage 응답의 `nodes`가 비어 있으면 node metrics empty row를 표시한다.
- Error state: node count 또는 CPU usage API 실패는 panel alert와 API error details로 표시한다.
- Permission behavior: `kmu_cmsl`은 Admin 콘솔/CMS에 접근할 수 없지만, backend 계약과 frontend role gate에 따라 node monitoring과 Feedback Form 작성·관리 화면을 사용할 수 있다.
- Retry or recovery: node monitoring query는 활성 화면에서 15초 refetch interval을 사용하며 사용자가 Refresh 버튼으로 즉시 재조회할 수 있다.
- Side effects: Admin System 탭과 Simulation Nodes 탭은 각각 활성 상태에서만 node monitoring을 조회하며, 비관리자/비허용 role에는 관련 query를 실행하지 않는다.
- Related API: `GET /api/v1/auth/me`, `GET /api/v1/admin/nodes/count`, `GET /api/v1/admin/nodes/cpu-usage`
- Related DB tables: backend users/auth tables

## 2026-07-06 CMS Asset Management Flow
### CMS 자산 탐색과 콘텐츠 삽입
- Actor: PFM admin user
- Entry point: `/cmsl20043?tab=cms-assets`, CMS 게시물/콘텐츠 편집 화면의 파일/이미지 버튼
- Preconditions: 브라우저에 유효한 PFM access token이 있고 계정은 `role=admin`, `status=active`여야 한다.
- Steps:
  1. 관리자가 `cms-assets` 탭을 열면 `CmsAssetBrowser`가 `collectAllCmsAssets()`로 `GET /api/v1/admin/cms/assets` 목록을 조회한다.
  2. 브라우저는 각 asset의 `sourceRelativePath`를 기준으로 접기/펼치기 가능한 폴더 트리와 현재 폴더 파일 목록을 계산한다.
  3. 사용자가 폴더 chevron을 누르면 해당 폴더의 자식 표시만 UI-local state에서 접거나 펼친다. 폴더명을 누르면 현재 폴더로 선택하고 필요한 조상 폴더를 자동으로 펼친다.
  4. 사용자가 파일을 선택하면 오른쪽 preview panel이 image, video, PDF를 가능한 범위에서 미리보기한다.
  5. 사용자가 drag/drop, 붙여넣기 또는 업로드 버튼으로 로컬 파일을 지정하면 에디터는 파일의 직접 삽입을 막고 `CmsAssetPickerDialog`를 연다.
  6. 팝업은 전달받은 로컬 파일을 즉시 업로드하지 않고, 별도 저장 폴더 선택 팝업에서 CMS 폴더 경로를 확정한다.
  7. 저장 폴더가 확정되면 팝업은 선택 폴더와 파일명을 합친 `sourceRelativePath`로 `uploadCmsAsset()`을 호출하고 `POST /api/v1/admin/cms/assets/uploads` multipart 요청에 올린다.
  8. 게시글/멤버/프로젝트/논문/팝업 편집 중 파일 기능을 누르면 `CmsAssetPickerDialog`가 열린다.
  9. 팝업에서 업로드 또는 기존 asset 선택을 마치면 상위 편집 화면은 asset ID를 `thumbnail_asset_id`, `image_asset_id`, `attachment_asset_ids`로 저장하거나 HTML 본문에 `/api/v1/cms/assets/{assetId}/content`를 삽입한다. `AdminPage`의 Quill `onChange`는 편집 중 원문 HTML을 local state에 유지하고, 게시물 제출 직전에만 `stripUnsafeCmsHtmlImages()`로 browser-local image를 제거한다.
  10. 이름 변경은 `updateCmsAsset(assetId, { fileName })`이 `PATCH /api/v1/admin/cms/assets/{assetId}`를 호출하고, 성공 응답의 `fileName`/`sourceRelativePath`로 목록과 미리보기를 갱신한다.
  11. 폴더 이동은 현재 파일명을 유지한 새 `sourceRelativePath`를 만들어 `updateCmsAsset(assetId, { sourceRelativePath })`로 저장한다.
  12. 삭제는 `deleteCmsAsset()`이 `DELETE /api/v1/admin/cms/assets/{assetId}`를 호출한다. 참조 중인 asset 삭제는 backend가 `409 CONFLICT`로 차단한다.
- Validation: 이미지 전용 필드는 image MIME asset만 선택한다. Quill 입력 정규화는 매 입력이 아니라 submit boundary에서 수행해 편집 중 selection/DOM 정합성을 유지한다. 저장 payload는 legacy URL field 대신 asset ID field만 보낸다. 최종 파일 크기, 경로, MIME, 참조 중 삭제 가능 여부는 backend가 검증한다.
- Empty state: 목록 API가 없거나 폴더에 파일이 없으면 빈 상태를 표시한다. 업로드/가져오기 성공 asset은 현재 세션 목록에 즉시 반영한다.
- Error state: 목록 API가 404/미구현이면 관리자는 업로드/가져온 자산만 선택할 수 있고, 화면에는 `GET /api/v1/admin/cms/assets` 계약 필요 안내를 표시한다. 업로드/삭제 실패는 asset browser 내부 alert로 표시한다.
- Permission behavior: CMS asset 목록/업로드/가져오기/삭제 권한은 backend admin API가 검증한다.
- Retry or recovery: 사용자는 새로고침 버튼으로 목록을 다시 조회하거나 파일을 다시 업로드할 수 있다.
- Side effects: 콘텐츠 저장 시 legacy URL field 대신 CMS asset ID field를 우선 갱신한다. 에디터 paste/drop 파일은 브라우저 `data:` URL 또는 blob URL로 저장하지 않는다. 이름 변경과 폴더 이동은 asset binary 본문을 바꾸지 않고 metadata만 갱신한다.
- Related API: `GET /api/v1/admin/cms/assets`, `POST /api/v1/admin/cms/assets/uploads`, `POST /api/v1/admin/cms/assets`, `PATCH /api/v1/admin/cms/assets/{assetId}`, `DELETE /api/v1/admin/cms/assets/{assetId}`, `GET /api/v1/cms/assets/{assetId}/content`
- Related DB tables: backend CMS asset/content 참조 테이블

## 2026-06-22 VTK Custom Field Flow
### 사용자 지정 field 수식 시각화
- Actor: authenticated PFM user
- Entry point: `/simulation2` Visualization tab field selector 또는 VTK viewer toolbar field selector
- Preconditions: 완료된 result가 열려 있고, result detail에서 선택 가능한 field 목록을 확보해야 한다.
- Steps:
  1. 사용자가 field 선택지에서 `사용자 지정 field`를 선택한다.
  2. `CustomFieldSelector`가 수식 입력값을 local draft로 관리한다.
  3. 사용자가 적용하면 `vtkCustomField.ts`가 수식을 tokenize/parse하고, 식별자가 모두 `fieldsAvailable` 안에 있는지 대소문자 무관하게 검증한다.
  4. 검증 실패 시 selector 영역에 오류를 표시하고 `onFieldChange`를 호출하지 않는다. 따라서 viewer는 기존 field를 유지하고 새 시각화를 수행하지 않는다.
  5. 검증 성공 시 selector는 `custom-field:{encodedExpression}` 값을 `Simulation2Page`의 selected field state로 전달한다.
  6. `VtkResultViewer`는 encoded expression을 다시 해석해 source field 목록을 얻는다.
  7. 첫 번째 source field는 기존 `useVtkTimestepCache` 기준 field로 사용해 timestep metadata와 current/cache window를 유지한다.
  8. 두 번째 이후 source field는 `useVtkSupplementalFieldCache`가 같은 timestep window에서 `getResultFieldTimestepContent(...)`로 보조 로드한다. 이 helper가 content manifest와 순번 chunk를 조립하므로 hook은 기존 root/piece view model만 소비한다.
  9. 현재 timestep의 모든 source field content가 준비되면 `buildCustomFieldPointCloud`가 source scalar arrays와 expression AST로 custom scalar array를 계산한다.
  10. custom scalar array는 VTK 렌더링 scalar로 사용되고, source field arrays는 analysis view model 안에 함께 유지된다.
  11. custom field가 두 개 이상의 source field를 참조하면 analysis graph는 source field series와 formula series를 함께 표시한다.
  12. 사용자가 graph series color input을 바꾸면 viewer-local graph color만 갱신한다.
- Validation: 수식은 숫자, field identifier, `+`, `-`, `*`, `/`, 괄호, 숫자와 field 사이의 암시적 곱셈을 지원한다. 선택 가능한 field에 없는 identifier가 있으면 실패한다. Source field point/grid가 다르면 custom scalar를 만들지 않고 viewer-local error를 표시한다.
- Empty state: 수식 입력 전에는 기존 field 시각화 상태를 유지한다.
- Error state: invalid expression은 selector 오류로 표시한다. Supplemental field content fetch 실패는 viewer error boundary에 표시한다. Grid mismatch나 custom scalar 계산 실패는 render error로 표시한다.
- Permission behavior: result content 접근 권한은 기존 backend direct VTK endpoint가 검증한다.
- Retry or recovery: 사용자는 수식을 고쳐 다시 적용하거나 기본 field를 선택해 기존 viewer 경로로 돌아갈 수 있다.
- Side effects: 새 backend endpoint, backend visualization session, Lab Server direct URL 호출은 없다.
- Related API: `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps`, `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content`, `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}?content_version={contentVersion}`
- Related DB tables: 없음

## 2026-06-19 Visualization Split View Flow
### VTK viewer split layout
- Actor: authenticated PFM user
- Entry point: `/simulation2` Visualization tab right context panel layout buttons
- Preconditions: a direct VTK result viewer is open.
- Steps:
  1. `ResultWorkspace` measures the actual viewer surface with `ResizeObserver` and reports whether 2-way and 4-way layouts can keep every pane at least `240x160px`.
  2. The user chooses an available single, 2-way, or 4-way layout from `VisualizationContextPanel`; unavailable buttons remain disabled with a visible reason.
  3. `Simulation2Page` updates the split mode and clamps the selected pane index. If rotation or resize removes support for the active mode, it downgrades split-4 → split-2 → single through the same handler while preserving the four pane-field slots.
  4. `ResultWorkspace` renders one, two, or four independent `VtkResultViewer` panes for the same result.
  5. Clicking or focusing a pane selects it. The selected pane receives a 2px inner primary ring and a top-right pane label so it does not overlap the camera-axis overlay.
  6. In split mode, the selected pane portals its viewer toolbar/status into the fixed top toolbar host above the split grid and mounts its VTK tools into the right context panel portal.
  7. The top toolbar and right field selector read and update the selected pane only. Other panes keep their own field/timestep/camera state.
  8. Dragging the split handle adjusts the local column or row ratio; keyboard arrows on the separator adjust the same ratio.
- Validation: mode capability, drag, Home/End, and arrow-key resizing all use the same `240x160px` pane minimum. Pane indexes are clamped when the split mode changes.
- Error state: VTK metadata/content/render errors remain isolated to the affected `VtkResultViewer` pane.
- Side effects: no new backend endpoint or visualization session is created; each visible pane uses the existing direct VTK result metadata/content helpers through its own cache.

## 2026-06-19 Color Map Tool Tab Flow
### Color Map as an analysis tool
- Actor: authenticated PFM user
- Entry point: `/simulation2` Visualization tab right context panel, `Analysis / Tools`
- Preconditions: a direct VTK result viewer is open.
- Steps:
  1. The user opens the `Color Map` tab inside `Analysis / Tools`.
  2. `VtkResultViewer` keeps the color map template selector and custom stop editor in that tab, while the selected pane renders its scalar legend as a vertical `ScalarBarActor` on the right side of the VTK view.
  3. Changing a color map updates only the selected viewer pane's VTK lookup table and scalar bar. The bar maps normalized positions `0.0..1.0` to the applied scalar range with tick marks every 0.1.
- Side effects: no backend endpoint or visualization session contract changes.

주요 기능 흐름을 단계별로 기록한다.

## 흐름 템플릿
### Flow Name
- Actor:
- Entry point:
- Preconditions:
- Steps:
- Validation:
- Empty state:
- Error state:
- Permission behavior:
- Retry or recovery:
- Side effects:
- Related API:
- Related DB tables:

## Simulation2 인증 진입 흐름
### `/simulation2` 페이지 인증 확인
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2`, `/simulation2?session={sessionId}`
- Preconditions: 브라우저 `sessionStorage`에 `access_token`이 있을 수 있다.
- Steps:
  1. `app/simulation2/page.tsx`가 `getAccessToken()`으로 토큰 존재 여부를 확인한다.
  2. 토큰이 없으면 `/pfm_chat/login`으로 이동한다.
  3. 토큰이 있으면 `getMe()`로 `GET /api/v1/auth/me`를 1회 호출해 토큰 유효성을 확인한다.
  4. `getMe()` 응답의 `emailVerified`가 `false`이면 `/pfm_chat/login`으로 이동하고 `Simulation2Page`를 마운트하지 않는다.
  5. `emailVerified=true` 확인에 성공하면 `Simulation2Page`를 마운트한다.
  6. `Simulation2Page` 내부에서는 `/api/v1/auth/me`를 서버 상태 확인이나 polling 용도로 호출하지 않는다.
- Validation: `getMe()` 실패 또는 `emailVerified=false`는 인증 완료 상태가 아니므로 로그인 페이지로 이동한다.
- Empty state: 인증 확인 전에는 loading 화면만 표시한다.
- Error state: 인증 실패는 로그인 페이지 이동으로 처리하고, 기능별 API 실패는 각 요청의 기존 error handling으로 표시한다.
- Permission behavior: `/api/v1/auth/me`는 `/simulation2` 진입 시 token과 email verification 검증용 1회 호출만 허용한다.
- Retry or recovery: access token 갱신은 `apiRequest`/auth 유틸의 refresh 흐름에 맡기며, 별도 `/auth/me` 주기 호출은 하지 않는다.
- Side effects: 서버 상태 카드는 표시하지 않는다.
- Related API: `GET /api/v1/auth/me`
- Related DB tables: 없음

### 로그인 후 이메일 인증 모달 흐름
- Actor: 승인되었지만 이메일 인증이 완료되지 않은 PFM 사용자
- Entry point: `/pfm_chat/login` 로그인 form
- Preconditions: 사용자가 관리자 승인을 받은 계정의 로그인 아이디와 비밀번호를 입력한다.
- Steps:
  1. 사용자가 로그인하면 `LoginPage`가 `login()` helper로 `POST /api/v1/auth/login`을 호출한다.
  2. helper는 응답의 `accessToken`과 `refreshToken`을 저장한다.
  3. `user.emailVerified=true`이면 기존처럼 `/simulation2`로 이동한다.
  4. `user.emailVerified=false`이면 `/simulation2`로 이동하지 않고 `LoginPage`가 이메일 인증 모달을 연다.
  5. 사용자가 이메일 주소를 입력하고 인증 코드 발송을 누르면 `requestEmailVerification()` helper가 `POST /api/v1/auth/email-verifications`를 호출한다.
  6. 사용자가 이메일로 받은 6자리 코드를 입력하고 인증 완료를 누르면 `confirmEmailVerification()` helper가 `POST /api/v1/auth/email-verifications/confirm`을 호출한다.
  7. 응답의 `emailVerified=true`가 확인되면 `/simulation2`로 이동한다.
  8. 사용자가 모달을 닫거나 `다시 로그인`을 누르면 임시 저장한 token pair를 삭제하고 로그인 화면에 남는다.
- Validation: 이메일 주소는 browser email input과 backend 검증을 함께 사용한다. 인증 코드는 프론트에서 6자리 숫자만 전송하고 최종 유효성은 backend가 판단한다.
- Empty state: login 응답에 기존 이메일이 없으면 이메일 input은 빈 값으로 시작한다.
- Error state: `EMAIL_VERIFICATION_CODE_INVALID`, `EMAIL_ALREADY_USED`, `EMAIL_VERIFICATION_NOT_REQUIRED`, `EMAIL_ALREADY_VERIFIED`와 SMTP/auth 오류는 error code를 우선해 modal 내부 메시지로 표시한다. 식별되지 않은 409/400/422에만 status 기반 일반 메시지를 사용한다.
- Permission behavior: 이메일 인증 코드 발송/확인은 login 직후 저장한 access token으로 호출한다. 이메일 인증 전에는 워크벤치 보호 API를 사용할 수 없다.
- Retry or recovery: 사용자는 이메일 주소를 수정해 코드를 다시 발송하거나 로그인부터 다시 시작할 수 있다.
- Side effects: 이메일 인증 성공 전에는 PFM workflow, simulation, job, result 상태를 변경하지 않는다.
- Related API: `POST /api/v1/auth/login`, `POST /api/v1/auth/email-verifications`, `POST /api/v1/auth/email-verifications/confirm`
- Related DB tables: backend 인증 테이블(`users`, `account_email_verifications`)

### 로그인 화면 비밀번호 재설정 흐름
- Actor: 인증된 이메일 주소를 가진 PFM 사용자
- Entry point: `/pfm_chat/login` 로그인 form 하단 회원가입 요청 박스의 `내 비밀번호 찾기` 버튼
- Preconditions: 사용자는 로그인 아이디와 해당 계정에 인증 완료된 이메일 주소를 알고 있어야 한다.
- Steps:
  1. 사용자가 `내 비밀번호 찾기`를 누르면 `LoginPage`가 비밀번호 재설정 dialog를 연다.
  2. 사용자가 로그인 아이디와 인증 완료된 이메일을 입력하고 `이메일 인증 코드 요청`을 누른다.
  3. `LoginPage`는 `requestPasswordResetCode()` helper로 `POST /api/v1/auth/password-reset-codes`를 호출한다.
  4. 요청이 수락되면 `LoginPage`는 인증 코드, 새 비밀번호, 비밀번호 확인 form을 노출한다.
  5. 사용자가 인증 코드와 새 비밀번호를 입력하고 `확인`을 누르면 UI가 코드 형식, 새 비밀번호 길이, 비밀번호 확인 일치 여부를 먼저 검증한다.
  6. 유효하면 `resetPassword()` helper가 `POST /api/v1/auth/password-resets`로 `{ userId, email, code, newPassword }`를 전송한다.
  7. `passwordReset=true` 응답이면 성공 메시지를 표시하고 사용자는 새 비밀번호로 다시 로그인할 수 있다.
- Validation: 비밀번호 재설정 코드 발송 endpoint는 계정 존재 여부를 노출하지 않는다. 별도 코드 검증 전용 endpoint가 없으므로 실제 코드 유효성은 최종 password reset 요청에서 backend가 검증한다.
- Empty state: 로그인 form에 입력된 아이디가 있으면 dialog의 로그인 아이디 입력 초기값으로 사용한다.
- Error state: 이메일 형식 오류, SMTP 오류, 코드 불일치/만료, 비밀번호 불일치는 dialog 내부 오류 메시지로 표시한다.
- Permission behavior: 비밀번호 재설정 API는 public endpoint이며 저장된 access token을 `Authorization` header로 보내지 않는다.
- Retry or recovery: 사용자는 같은 dialog에서 코드를 다시 요청하거나 입력값을 수정해 재시도할 수 있다.
- Side effects: 성공 시 backend는 새 비밀번호를 저장하고 기존 refresh token을 폐기한다. 프론트는 로그인 token이나 PFM workflow 상태를 변경하지 않는다.
- Related API: `POST /api/v1/auth/password-reset-codes`, `POST /api/v1/auth/password-resets`
- Related DB tables: backend 인증 테이블(`users`, `account_email_verifications`, `user_refresh_tokens`)

## Simulation2 버그 리포트 흐름
### Google Form 기반 버그 리포트
- Actor: LLM 기반 PFM 시뮬레이션 사용자
- Entry point: `/simulation2` 페이지 헤더의 `버그 리포트` 버튼
- Preconditions: `/simulation2` 페이지가 렌더링되어 있어야 한다.
- Steps:
  1. 사용자가 `버그 리포트` 버튼을 클릭한다.
  2. 브라우저가 새 탭에서 Google Form URL을 연다.
- Validation: 입력 검증은 Google Form에서 수행한다.
- Empty state: 없음
- Error state: 팝업 차단 또는 네트워크 오류는 브라우저/Google Form 동작을 따른다.
- Permission behavior: 내부 API 권한 검사를 수행하지 않는다.
- Retry or recovery: 사용자가 버튼을 다시 클릭해 새 탭을 다시 열 수 있다.
- Side effects: 현재 PFM 시뮬레이션 세션, job, visualization 상태를 변경하지 않는다.
- Related API: 없음
- Related DB tables: 없음

## Simulation2 워크벤치 탐색 흐름
### 좌측 트리, 중앙 탭, 우측 컨텍스트 패널 전환
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지 워크벤치
- Preconditions: `/simulation2` 인증 확인이 끝나고 `Simulation2Page`가 마운트되어 있어야 한다.
- Steps:
  1. `SimulationTreeSidebar`는 chat session 목록과 simulation 목록을 읽어 각 chat session의 linked simulation을 찾되, simulation 행은 렌더링하지 않고 session expander 아래에 해당 simulation의 job을 직접 배치한다. 현재 session에서 simulation id 또는 status가 바뀌면 `Simulation2Page`가 session 목록과 simulation 목록 refresh key를 각각 한 번 증가시켜 backend의 `linkedSimulationId`와 simulation status를 즉시 다시 읽는다.
  2. chat session 목록은 backend `page`/`size` 응답을 사용하며, 좌측 패널 상단 이전/다음 버튼으로 모든 세션 페이지를 탐색한다.
  3. 현재 선택된 simulation의 중앙/공유 목록은 `useSimulationJobResults`가 `listSimulationJobs(simulationId, { sync: false })`와 `listSimulationResults(simulationId)`를 호출한다. 좌측 session expander는 linked simulation별로 cache-only job 목록을 별도 조회하며, simulation id별 in-flight Promise, loading, error, 결과 cache를 독립적으로 유지한다. 여러 session을 빠르게 펼쳐도 먼저 시작한 요청을 무효화하거나 취소하지 않고 각 응답을 해당 session의 job 목록에 반영한다. simulation/job별 추가 folder expander는 없고, 로드된 job 배열이 많으면 트리 내부 job page로 나눠 표시한다.
  4. 사용자가 session row를 선택하면 `Simulation2Page`가 기존 session restore 흐름으로 `/simulation2?session={sessionId}`를 연다.
  5. 중앙 탭은 기본적으로 `chat`, `visualization`, `resultExplorer` 세 개를 사용한다. `admin` 또는 `kmu_cmsl` 역할이면 권한형 `nodeMonitoring` 탭이 추가되어 네 개가 된다.
  6. result row 선택은 `selectedResultSummary`만 갱신하고 중앙 탭을 `resultExplorer`로 전환한다.
  7. 사용자가 시각화 열기를 명시하면 direct VTK viewer state를 열고 중앙 탭을 `visualization`으로 전환한다.
  8. 우측 context panel은 active tab에 맞는 요약과 intent button을 표시한다. Visualization 탭에서는 `VtkResultViewer`가 소유한 color map 선택·custom stop 편집, scalar range, probe/profile/stats/time/export 도구가 우측 panel host로 portal 렌더링되고 scalar bar는 선택 pane의 VTK render view 안에 남는다.
  9. 좌측 트리, 중앙 탭 영역, 우측 context panel은 VTK.js viewer를 더 넓게 보여줄 수 있는 같은 workbench 높이 안에 고정되고 각 패널 내부 스크롤로 긴 내용을 탐색한다. 데스크톱 layout에서는 좌측/우측 패널 경계 handle을 drag하거나 키보드로 조작해 각 패널 폭을 UI-local state로 조절할 수 있고, 하단 전체 높이 handle을 drag하면 좌측/중앙/우측 패널의 공통 세로 높이가 최소 높이 아래로는 줄지 않되 고정 최대값이나 viewport 상한 없이 함께 늘어난다.
  10. `xl` 미만 compact layout에서는 좌측 트리와 우측 context panel을 중앙 workspace 아래에 세로로 쌓지 않는다. 좌측 toolbar 버튼은 세션 트리 `Sheet`를 좌측에서 열고, 우측 toolbar 버튼은 context/tool `Sheet`를 우측에서 열며, 각 drawer는 desktop에서 쓰는 동일한 sidebar/contextPanel node를 표시한다. Drawer는 backdrop, Escape, 내부 44px close로 닫을 수 있고 focus를 가둔 뒤 닫힐 때 해당 toolbar trigger로 돌려준다. Radix가 body scroll을 잠그며, viewport 기준 workbench 높이를 적용하고 데스크톱 전용 좌우 폭·하단 높이 handle은 숨긴다.
  11. Workspace navigation은 화면 비율에 따라 위치만 바뀐다. 390x844 phone portrait에서는 52px 하단 tab bar, 높이 536px 이하의 짧은 landscape에서는 52px 좌측 icon rail, tablet에서는 상단 segmented tab bar를 사용한다. active tab state와 tabpanel ownership은 동일하다.
  12. 짧은 landscape의 command bar는 48px 주요 `Run` intent와 44px secondary-action overflow를 유지해 좌우 panel trigger 또는 composer를 가리지 않는다. `/simulation2`의 compact header는 footer/scroll-to-top 없이 workbench가 viewport 안에서 독립적으로 scroll되도록 한다.
- Validation: 좌측 트리는 simulation 행을 노출하지 않으며, 없는 linked simulation은 안전하게 빈 상태로 표시한다. job empty state는 해당 simulation의 독립 요청이 완료된 뒤에만 표시하고, loading 중인 다른 simulation 요청 때문에 `no jobs`로 바꾸지 않는다. 펼치지 않은 session의 job은 조회하지 않으며 active job이 현재 job page 밖에 있으면 해당 job page로 자동 이동한다.
- Empty state: session이 없으면 워크벤치 대신 중앙에 새 세션 생성 버튼만 표시하고, result가 선택되지 않으면 Result Explorer 탭은 빈 상태를 표시한다.
- Error state: session/simulation/job-result 목록 조회 오류는 좌측 트리 영역에 표시한다. 기능별 backend 오류는 기존 `ApiErrorNotice` 경계를 유지한다.
- Permission behavior: session/simulation/job/result 접근 권한은 backend API가 검증한다.
- Retry or recovery: toolbar 새로고침은 session, simulation, 현재 job/result refresh key를 증가시키고, 펼쳐진 다른 simulation의 job 목록도 simulation별 독립 요청으로 다시 조회한다. 현재 simulation의 visualization availability도 다시 확인한다.
- Side effects: 워크벤치 탭, panel collapse, panel scroll 상태는 UI-local 상태이며 API contract, workflow persistence, direct VTK cache 정책을 바꾸지 않는다.
- Related API: `GET /api/v1/chat-sessions`, `GET /api/v1/simulations`, `GET /api/v1/simulations/{simulationId}/jobs?sync=false`, `GET /api/v1/simulations/{simulationId}/results`
- Related DB tables: backend 관리 테이블(`chat_sessions`, `simulations`, `simulation_jobs`, `simulation_results`)

## Simulation2 세션 이름 변경 흐름
### 세션 목록에서 채팅 세션 rename
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 좌측 `Workspace` 트리 또는 채팅 탭 header
- Preconditions: 사용자가 세션 목록을 조회할 수 있고, 대상 세션에 접근 권한이 있어야 한다.
- Steps:
  1. 사용자가 세션 row 또는 채팅 header의 이름 변경 버튼을 누른다.
  2. `SimulationTreeSidebar`는 row 안에서, `ChatPanel`은 header 안에서 compact title input과 저장/취소 버튼을 표시한다.
  3. 사용자가 저장하면 UI가 title을 `trim()`하고 빈 문자열 또는 200자 초과를 먼저 차단한다.
  4. 유효한 title이면 `updateChatSession()` helper를 통해 `PATCH /api/v1/chat-sessions/{sessionId}`를 호출한다.
  5. 성공 응답을 받은 뒤 좌측 트리는 현재 검색어와 page 조건을 유지해 세션 목록을 다시 조회한다.
  6. rename된 세션이 현재 열린 세션이면 `Simulation2Page`가 현재 chat session summary와 workflow의 `simulationTitle`을 갱신하고 simulation/session 목록 refresh key를 증가시킨다.
- Validation: title은 1~200자 계약을 따른다. UI는 최소 검증만 수행하고 최종 판단은 backend 422 응답에 맡긴다.
- Empty state: 검색 조건에서 rename된 title이 벗어나면 목록 reload 후 해당 row가 사라질 수 있다.
- Error state: rename 실패 시 edit mode와 입력값을 유지하고 row-level error를 표시한다.
- Permission behavior: 인증과 세션 접근 권한은 backend API가 검증한다.
- Retry or recovery: 사용자는 title을 수정해 저장을 다시 시도하거나 취소로 edit mode를 종료할 수 있다.
- Side effects: backend는 세션 제목 변경 시 연결된 시뮬레이션 제목도 같은 값으로 갱신할 수 있다. 프론트는 별도 simulation detail 검증 호출 없이 목록 refresh로 서버 상태를 다시 읽는다.
- Related API: `PATCH /api/v1/chat-sessions/{sessionId}`, `GET /api/v1/chat-sessions`, `GET /api/v1/simulations`
- Related DB tables: backend 관리 테이블(`chat_sessions`, `simulations`)

## Simulation2 세션 삭제 흐름
### 세션 목록에서 채팅 세션 delete
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 좌측 `Workspace` 트리 또는 채팅 탭 header
- Preconditions: 사용자가 세션 목록을 조회할 수 있고, 대상 세션에 접근 권한이 있어야 한다.
- Steps:
  1. 사용자가 세션 row 또는 채팅 header의 삭제 버튼을 누른다.
  2. UI는 `SessionDeleteDialog`로 세션, 채팅 기록, 연결된 시뮬레이션, job, result가 삭제될 수 있음을 확인한다.
  3. 사용자가 삭제를 확정하면 UI가 `deleteChatSession()` helper를 통해 `DELETE /api/v1/chat-sessions/{sessionId}`를 호출한다.
  4. 좌측 트리 삭제는 성공 응답 후 현재 검색어와 page 조건을 유지해 세션 목록을 다시 조회하고, 채팅 header 삭제는 현재 세션 초기화 흐름으로 진입한다. 두 경로 모두 simulation/job/result 목록 refresh를 트리거한다.
  5. 삭제된 세션이 현재 열린 세션이면 `Simulation2Page`가 workflow, 선택 result/field, visualization state를 초기화하고 `/simulation2`로 이동한다.
- Validation: 삭제 전 별도 프론트 도메인 검증은 하지 않는다. 대상 세션 접근 권한과 종속 리소스 삭제 가능 여부는 backend가 검증한다.
- Empty state: 삭제 후 현재 page가 비면 이전 page로 보정할 수 있으며, 남은 세션이 없으면 좌측 트리는 빈 상태를 표시한다.
- Error state: 삭제 실패 시 세션 목록 영역의 error boundary에 backend error message를 표시하고 현재 세션/workflow 상태는 유지한다.
- Permission behavior: 인증과 세션 접근 권한은 backend API가 검증한다.
- Retry or recovery: 사용자는 삭제 실패 후 다시 삭제를 시도하거나 목록을 새로고침할 수 있다.
- Side effects: backend는 세션에 종속된 채팅 기록, 시뮬레이션, job/event, result, visualization local record와 Lab 결과 파일 삭제를 수행할 수 있다. 프론트는 성공 후 목록을 다시 읽고 현재 세션이 삭제된 경우 로컬 workflow를 초기화한다.
- Related API: `DELETE /api/v1/chat-sessions/{sessionId}`, `GET /api/v1/chat-sessions`, `GET /api/v1/simulations`, `GET /api/v1/simulations/{simulationId}/jobs?sync=false`, `GET /api/v1/simulations/{simulationId}/results`
- Related DB tables: backend 관리 테이블(`chat_sessions`, `chat_messages`, `simulations`, `simulation_jobs`, `simulation_job_events`, `simulation_results`, `visualizations`)

## Simulation2 LLM 메시지 흐름
### 채팅 메시지 전송과 LLM 초안 생성
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 채팅 입력, legacy PFM workbench 채팅 입력
- Preconditions: 사용자가 입력한 메시지가 비어 있지 않아야 하며, 기존 세션이 없으면 새 chat session을 먼저 생성한다.
- Steps:
  1. UI는 세션이 없으면 `createChatSession()` helper로 `POST /api/v1/chat-sessions`를 호출한다.
  2. UI는 `sendChatSessionMessage()` helper로 `POST /api/v1/chat-sessions/{sessionId}/messages`를 호출한다.
  3. helper는 LLM 보조 응답 생성이 포함된 장기 요청임을 반영해 10분 transport timeout을 적용한다.
  4. 응답의 `assistantMessage`는 채팅 메시지로 표시하고, `simulationDraft`가 있으면 workflow의 simulation draft 상태를 갱신한다.
- Validation: 빈 메시지는 UI에서 먼저 차단하고, 최종 body 검증은 backend 422 응답에 맡긴다.
- Empty state: assistant 응답이 없으면 기존 workflow 상태를 유지하고 안내 메시지를 표시한다.
- Error state: timeout, 409 LLM 처리 중, 422 validation, upstream failure는 기존 `ApiErrorNotice` 또는 채팅 오류 메시지로 표시한다.
- UI behavior: `/simulation2` 워크벤치 채팅 탭은 하단 입력 영역을 고정하고, 누적 메시지와 workflow notice가 표시되는 message timeline 영역만 내부 스크롤한다. 채팅 영역 자체 높이는 내부 handle이 아니라 워크벤치 하단 전체 높이 handle이 좌측/중앙/우측 패널과 함께 조절한다.
- Permission behavior: 세션 접근 권한과 인증은 backend API가 검증한다.
- Retry or recovery: 사용자는 timeout 또는 일시 오류 후 같은 메시지를 다시 전송할 수 있다. 같은 세션의 이전 LLM 처리가 진행 중이면 backend 409 응답을 따른다.
- Side effects: backend는 사용자 메시지를 저장하고 LLM proxy를 호출하며, 가능한 경우 시뮬레이션 초안을 생성 또는 갱신한다.
- Related API: `POST /api/v1/chat-sessions`, `POST /api/v1/chat-sessions/{sessionId}/messages`
- Related DB tables: backend 관리 테이블(`chat_sessions`, `chat_messages`, `simulations`)

## Simulation2 Job Monitoring 흐름
### 실행 작업 제출, 모니터링, 취소
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 `시뮬레이션 시작`, `작업 취소`, `시뮬레이션 중단` 버튼
- Preconditions: 현재 workflow에 실행 가능한 simulation draft가 있고, 사용자는 대상 simulation/job에 접근 권한이 있어야 한다.
- Steps:
  1. 사용자가 `시뮬레이션 시작`을 누르면 실행 검토 dialog가 열리고, 과거 실험에서 구분할 Job title(필수, 기본값은 simulation title)과 description(선택)을 입력한다.
  2. 저장된 canonical parameter/input snapshot을 다시 검증한다. 부모에 terminal Job 이력이 있어도 active Job이 없으면 현재 `simulationId`를 그대로 사용해 `submitSimulationJob(simulationId, { title, description?, autoVisualization: false })`로 다음 Job을 제출한다. 빈 title은 simulation title로 fallback하고, 빈 description은 생략한다.
  3. submit 응답의 `jobId`, `status`를 workflow에 반영하고 `startJobMonitoring(jobId, simulationId)`를 시작한다.
  4. submit이 timeout/network/502(HTTP 408/504 포함)로 끝나면 simulation별 id-only uncertainty marker를 `sessionStorage`에 즉시 기록한 뒤 `listSimulationJobs(simulationId, { sync: false })`를 한 번 조회한다. `pending`/`running` attempt가 확인되면 marker를 지우고 해당 `jobId`를 monitoring한다. `submitted`, active attempt 부재 또는 목록 조회 실패에서는 같은 탭 reload/session 전환 뒤에도 “제출 결과 불확실” lock을 유지한다. 어느 경우에도 create POST를 자동 재전송하지 않는다.
  5. `Simulation2Page`는 `startJobMonitoring(jobId, simulationId)`를 통해 유일한 active Job의 authenticated monitor WebSocket과 HTTP fallback lifecycle을 시작한다. endpoint/token query는 `lib/api/jobs.ts` adapter가 조립한다. 현재 Job의 terminal 확인 전에는 저장·재실행을 차단하고 terminal 이력은 원본 session 아래 sidebar 목록에 `jobId`별로 유지한다.
  6. monitor는 즉시 `listJobEvents(jobId, { sync: true })`를 호출해 backend/Lab 상태를 동기화한 뒤 `getJob(jobId, { sync: false })`를 호출한다. 두 응답은 `jobId` session token으로 보호한다.
  7. 위 snapshot cycle은 3초 주기로 반복하며, 같은 cycle이 끝나기 전에는 다음 요청을 시작하지 않는다. 각 status/events request에는 transport timeout을 적용한다.
  8. 매 cycle에서 result availability와 부모 `getSimulation(simulationId)`도 갱신해 simulation status, 실행 가능 여부, warning, missing field와 결과 가능성을 새로고침 없이 반영한다.
  9. `completed`, `failed`, `cancelled` terminal 상태를 감지하면 socket, reconnect timer와 fallback polling을 정리한다. 한 번 관찰한 terminal 상태는 같은 `jobId`의 stale WebSocket/HTTP non-terminal 응답으로 회귀시키지 않으며 새 `jobId`에는 이전 status/progress/result/error를 적용하지 않는다.
  10. `completed` 또는 `cancelled`에서 result가 아직 없으면 partial/result 지연 가능성을 고려해 제한된 횟수로 availability를 다시 확인한다.
  11. 취소 응답이 `cancelled`이면 종료가 확정된 것으로 보고 local workflow와 monitor를 정리한다.
  12. 취소 응답이 정확히 `cancelled`가 아니고 `stop_pending`/`stopping` 의미이면 번역된 title/description의 안내 toast를 표시하고 `cancelRequested`를 transient state로 유지한 채 current monitor transport로 terminal 상태를 계속 확인한다. 이 상태에서는 active Job 종료를 전제로 한 parameter 저장을 진행하지 않는다.
- Validation: `submitted`, `pending`, `running` job만 취소 요청을 허용한다. `completed`, `failed`, `cancelled`는 terminal로 보고 취소 버튼을 노출하지 않는다.
- Empty state: job이 없으면 `JobResultListCard`는 “아직 실행 작업이 없습니다.”를 표시한다.
- Error state: cancel 실패/502 또는 `stop_pending`/`stopping` 의미 응답에서는 local workflow를 `cancelled`로 바꾸지 않고 monitoring과 마지막 확인 상태를 유지한다. Submit 502는 form field 오류가 아니라 결과 불확실/runtime 오류로 표시한다. Submit `VALIDATION_ERROR`는 failed가 아니라 draft/editing context로 돌아가고 camelCase invalid field와 각 `validationErrors[].message`를 해당 파라미터 control 인접 위치에 표시한다. WebSocket handshake/upstream failure는 HTTP fallback으로 전환하고, HTTP read 오류는 single-flight monitor가 다음 주기에 다시 시도하며 threshold 이후 inline retry notice를 표시한다.
- Permission behavior: job submit/detail/events/cancel 권한은 backend가 검증한다.
- Retry or recovery: close code `1008`은 access token refresh 뒤 제한 횟수로 WebSocket 재연결하고, 연결 실패·`1013`·재연결 대기에는 명시된 timeout과 주기 HTTP polling으로 복구한다. Job create 결과가 불명확할 때는 목록/detail 재조회만 허용하고 blind POST retry를 하지 않는다.
- Side effects: Job 상태 전이에 따라 simulation/job/result 목록 refresh key가 증가한다. Job monitor socket/polling lifecycle은 direct VTK viewer cache lifecycle과 분리된다.
- Related API: `POST /api/v1/simulations/{simulationId}/jobs`, `WS /api/v1/jobs/{jobId}/monitor/ws`, `GET /api/v1/simulations/{simulationId}/jobs?sync=false`, `GET /api/v1/jobs/{jobId}?sync=false`, `GET /api/v1/jobs/{jobId}/events?sync=true`, `POST /api/v1/jobs/{jobId}/cancel`, `GET /api/v1/simulations/{simulationId}`, `GET /api/v1/simulations/{simulationId}/results`
- Related DB tables: backend 관리 테이블(`simulation_jobs`, `job_events`, `simulation_results`)

## Simulation2 Result / Visualization 흐름
### 결과 선택과 VTK.js 직접 시각화
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2` 페이지의 Result Explorer 탭 Task 표, `시각화 열기` 버튼
- Preconditions: 현재 workflow에 simulation id가 있고, backend가 result 목록을 반환할 수 있어야 한다.
- Steps:
  1. `JobResultListCard`는 `listSimulationJobs(simulationId, { sync: false })`와 `listSimulationResults(simulationId)`를 조회한다. result 목록 API에는 `sync` 같은 명세 외 query를 붙이지 않는다.
  2. `JobResultListCard`는 실행 작업을 기준으로 하나의 semantic Task table을 만들고, 같은 `jobId`를 가진 result가 있으면 해당 행의 Result 컬럼에 연결한다. `sm` 미만에서는 같은 DOM을 label이 있는 card/list로 reflow하고 `sm` 이상에서는 table로 표시한다. Job 상태와 Result 상태는 별도 badge로 표시하며, result가 없으면 Result 상태를 Job 상태로 대체하지 않고 `결과 없음`으로 표시한다.
  3. 사용자가 Task table/card의 result control을 클릭하면 `Simulation2Page`의 selected result state만 갱신하고, main area의 `ResultExplorerPanel`이 `getResult(resultId)`로 상세, 기본 파일, 로그/BASIC excerpt, field 후보를 불러온다.
  4. row 선택만으로 visualization session 생성 API 또는 VTK content API를 호출하지 않는다.
  5. `ResultExplorerPanel`은 field catalog 조회와 field file 조회/다운로드 UI를 제공하지 않는다. 기본 result file 다운로드만 `downloadResultFile` helper로 수행한다.
  6. 사용자가 별도 `시각화 열기` 액션을 누르면 `getResult(resultId)`로 lightweight detail과 field 후보를 다시 확인한다.
  7. 사용자가 Result Explorer에서 detail 응답에 포함된 field 후보를 골랐고 그 field가 실제 후보에 있으면 우선 사용한다. 없으면 `phase`가 실제 field 후보에 있을 때만 `phase`를 사용하고, 아니면 첫 field를 사용한다. field 후보가 없으면 visualization 생성 요청을 보내지 않는다.
  8. field가 결정되면 `Simulation2Page`는 backend visualization session을 만들지 않고 `ResultWorkspace`에 `resultId`, `fieldName`, `fieldsAvailable`만 전달한다.
  8-1. `시각화 열기` 버튼은 `Simulation2Page`의 `visualizationAvailability` 상태 머신이 결과 목록에서 완료된 시각화 가능 result를 확인할 때까지 비활성이다. 가용성 확인은 `listSimulationResults`를 사용하며, 버튼 게이트만을 위해 timestep content manifest나 chunk를 미리 다운로드하지 않는다. 확인에 실패하면 버튼은 비활성으로 남고 result 재조회 시 다시 시도한다.
  9. `VtkResultViewer`가 열리면 `VtkRequestCache`가 `listResultFieldTimesteps(resultId, fieldName)`로 count metadata를 조회하고, `listResultFieldTimestepLabels`가 paginated field files API의 `items[].timestep` 실제 label을 수집한다. 첫 page가 완료되면 partial label을 hook에 전달해 current content를 먼저 시작한다. 뒤쪽 page 실패 시 partial progress를 유지하고 다음 refresh가 마지막 미완성 page부터 이어 받는다. `total_timesteps`로 `0..N-1` label을 생성하지 않는다.
     - 10초 주기 metadata polling은 silent background refresh로 처리하며 현재 렌더링된 scene 위에 VTK loading overlay를 표시하지 않는다. 최초 viewer 로드와 사용자의 수동 metadata refresh는 pending UI를 표시할 수 있다.
  10. 사용자가 field를 변경하면 이전 actor와 범례를 즉시 stale 처리한다. `useVtkTimestepCache`는 같은 result의 기존 current label을 provisional label로 유지해 새 field의 content manifest와 전체 metadata catalog를 병렬로 즉시 요청한다. adapter가 manifest의 모든 chunk를 조립한 뒤 기존 root/piece view model을 반환한다. 실제 label 목록이 도착하면 기존 label이 있으면 유지하고, 없으면 첫 실제 label로 보정한다.
  11. `useVtkCachePreferences`는 브라우저 저장값 또는 기본 간격 1/배수 5를 읽어 viewer에 전달한다. Timestep jump size는 이동 전용이고 cache 간격과 분리된다. Cache window는 정렬된 실제 label 배열에서 current 위치를 기준으로 `±간격×배수` 위치를 대칭 선택한다.
  11-1. 배수 입력은 앱 안전 상한 100으로 제한한다. Local window 크기와 별도로 shared content cache는 실제 root/piece `size_bytes` 합계로 관리하고 자동 warm은 200 MiB에서 멈춘다.
  12. 사용자가 새 timestep을 선택하거나 cache 간격/배수를 줄이면 `useVtkTimestepCache`는 window 밖의 local buffer consumer를 abort한다. 현재의 실제 label은 `getResultFieldTimestepContent(resultId, fieldName, currentTimestep, { signal })`에 전달하며 `VtkRequestCache`의 동일 label in-flight entry가 manifest부터 마지막 chunk까지 하나의 요청 chain을 공유한다. local ready entry를 고르면 demand cache hit로 별도 계측한다.
  12-1. Direct VTK와 Dohyen `ElectricPotential_V` adapter는 먼저 query 없는 content endpoint에서 manifest를 받고, `1..totalChunks` chunk endpoint를 `content_version`과 함께 순서대로 호출한다. 각 octet-stream 응답의 `Content-Range`, `X-Content-Version`, `X-Chunk-Number`, `X-Total-Chunks`와 byte 길이를 검증하고 하나의 `Uint8Array`에 이어 붙인 뒤 manifest의 file byte range로 PVTR/VTR XML을 UTF-8 decode한다. manifest와 각 chunk는 공통 retry 판정이 허용하는 502·timeout·network read 오류만 250/500/1000 ms 간격으로 최대 3회 재시도한다. 동일 cache entry와 AbortSignal이 전체 chain을 공유하며 4xx와 명시적 non-retryable 오류는 즉시 종료한다.
  13. Chunk가 snapshot 변경을 뜻하는 `409 CONFLICT`를 반환하면 이미 받은 byte를 모두 버리고 manifest부터 한 번만 다시 시작한다. 반복 conflict는 오류로 종료한다. 조립 후 root PVTR이 선언한 piece와 manifest에서 복원한 VTR piece를 검증하며, 불완전하면 cache entry를 무효화하고 viewer error를 표시한다.
  14. Current content가 검증되어 도착하면 렌더 완료를 기다리지 않고 설정 window의 주변 label prefetch를 시작한다. 그 뒤 current에 가까운 label부터 낮은 우선순위 한 요청씩 shared cache를 200 MiB까지 자동 warm한다. Shared byte LRU는 250 MiB를 초과하기 전에는 entry를 삭제하지 않고, 초과 시 oldest entry부터 200 MiB 이하까지 정리한다. Demand hit/miss와 background prefetch hit/miss는 별도 집계한다.
  15. timeline slider drag는 draft 값만 바꾸고 약 450ms debounce 또는 slider commit 이후에만 현재 timestep을 확정한다. 사용자의 non-negative integer 직접 입력은 실제 label 목록에서 가장 가까운 label로 보정된다. 따라서 drag 중 모든 중간 값에 대해 content API를 호출하지 않고, content path에는 count-generated index가 아닌 실제 label만 전달한다.
  15-1. 현재 timestep이 확정된 순간부터 해당 label의 모델이 VTK scene에 실제 render될 때까지 viewer canvas 위에 blocking loading overlay를 표시한다. shared cache hit처럼 네트워크 대기가 없어도 render 전환이 끝나기 전에는 이전 timestep과 상호작용하지 못하게 하며, overlay의 `role=status`와 viewer의 `aria-busy`로 보조기기에 상태를 알린다. background prefetch와 silent metadata polling은 overlay를 켜지 않는다.
  16. 선택된 timestep content 로드가 실패하면 `VtkResultViewer`는 실패 timestep 선택을 유지하고 stale scene을 제거한다. 현재 선택의 inline error와 destructive toast로 실패를 알리며 이전 timestep을 자동 선택하지 않는다.
  17. API 서버가 반환한 PVTR root XML과 VTR piece XML은 브라우저에서 `DOMParser`로 해석하고, VTK.js `PolyData` points와 가능한 surface quad cells로 변환해 `vtkMapper`/`vtkActor`/`vtkGenericRenderWindow`로 렌더링한다. timestep content 응답에 `physical_time`이 있으면 이를 현재 timestep의 실제 물리 시간으로 view model에 우선 보관하고, 없으면 VTK FieldData 또는 TimeValue 계열 메타데이터를 fallback으로 사용한다. 둘 다 없으면 timestep index를 시간으로 추정하지 않는다.
  18. 사용자가 render mode를 바꾸면 `VtkResultViewer`는 `points`, `surface`, `wireframe` 선택값을 유지하고 VTK actor representation을 전환한다. Surface topology가 없는 데이터는 실제 적용 representation만 points mode로 보정하고, toolbar status에 요청한 mode와 적용 mode 차이를 표시한다. 사용자가 viewer background color를 바꾸면 VTK renderer background만 갱신하고 API 서버 content/cache는 다시 요청하지 않는다.
  19. `/simulation2` 워크벤치에서 color map 선택·custom stop 편집, scalar range, probe/profile/stats/time/export 도구 UI는 `VisualizationContextPanel`의 host로 portal 렌더링된다. 각 도구의 도움말 버튼은 정적 사용법 dialog를 열며, `VtkResultViewer`는 계산 상태와 handler를 계속 소유한다. 색상-값 범례는 portal의 가로 gradient/표가 아니라 각 중앙 VTK render view 우측의 세로 scalar bar로 한 번만 표시한다.
  19-1. Electric Potential은 일반 result field selector에 추가하지 않는다. exact `iP1` field가 있는 상태에서 오른쪽 `ElectricPotentialPanel`의 `convert to electrochemical potential energy` 버튼을 클릭하면 선택된 viewer pane의 현재 실제 timestep으로 `POST create → queued/running GET lifecycle polling → GET content manifest → 순번 chunk GET`을 수행한다. 별도 popup이나 viewer를 생성하지 않으며, 처리 중에는 같은 pane의 기존 `VtkTimestepLoadingOverlay`를 재사용한다. 완료되면 `lib/api/resultDerivedOutputs.ts`가 canonical camelCase manifest를 검증하고 공통 chunk loader로 파일을 조립한 뒤 일반 VTK content view model로 변환하며, 같은 `VtkResultViewer`의 field source를 `ElectricPotential_V`로 교체해 현재 timestep 이미지를 대체한다. 원본 field content와 파생 content는 공유 `VtkRequestCache`에 field별 key로 함께 저장한다. 이때 버튼은 `convert to previous field`로 바뀌며, 이를 클릭하면 추가 POST/GET 없이 pane의 derived override를 해제해 cache의 일반 field와 이전 사용자 color map을 복원하고 버튼 문구도 최초 상태로 되돌린다. 같은 result/timestep의 파생 cache entry가 남아 있는 동안 다시 변환 버튼을 누르면 POST/lifecycle/content GET을 모두 건너뛰고 cached `ElectricPotential_V`를 다시 렌더링한다. `ElectricPotential_V`에는 signed potential용 `Cool warm` diverging color map을 적용한다. timestep catalog metadata는 exact `iP1`에서 읽는다. lifecycle/content manifest의 `409 CONFLICT`는 artifact 준비 전 상태로 polling 후 재조회하고, chunk의 `409 CONFLICT`는 snapshot 변경으로 구분해 byte를 폐기한 뒤 manifest부터 한 번만 재시작한다. 파생 field는 선택 timestep만 요청하며 인접 timestep prefetch를 하지 않는다. 사용자가 pane의 field 또는 timestep을 바꿔도 derived override를 해제한다.
  20. 데스크톱에서 사용자가 워크벤치 하단 전체 높이 handle을 drag하면 `PfmWorkbenchLayout`이 좌측/중앙/우측 패널의 공통 높이를 UI-local 상태로 조절한다. Compact layout에서는 이 handle을 숨기고 viewport 기준 높이를 사용한다. `VtkResultViewer`는 별도 내부 높이 handle을 두지 않고 중앙 viewer container의 남은 높이를 채우며, ResizeObserver를 통해 VTK render window를 resize한다.
  21. 사용자가 color map template을 선택하거나 사용자 팔레트에서 색상 stop을 추가/삭제/조정하면 `VtkResultViewer`가 VTK.js `ColorTransferFunction` lookup table과 같은 pane의 `ScalarBarActor`를 갱신한다. scalar bar는 field 이름을 title로 사용하고 우측 세로 방향에서 정규화 위치 `0.0..1.0`을 0.1 간격의 11개 tick으로 현재 적용 scalar range에 매핑한다. 사용자 지정 팔레트의 각 stop 행은 의미 이름, 위치 의미, 적용 scalar 값을 계속 표시한다. 이 동작은 브라우저 렌더링 상태만 변경하며 backend API를 추가 호출하지 않는다.
  22. 사용자가 scalar range mode를 바꾸면 `VtkResultViewer`는 현재 timestep range, cached timestep range, manual range 중 하나를 lookup table과 scalar bar 기준으로 적용한다. Cached Global은 이미 `useVtkTimestepCache`가 받아 둔 사용자 설정 window content만 사용하고 전체 timestep을 새로 호출하지 않는다.
  23. 초기 camera, Top View, Reset Camera는 2D PFM grid가 `x,1,z` 평면이라는 전제를 사용해 y축 방향에서 x,z 평면을 바라보도록 맞춘다. Fit to Screen은 현재 visible bounds 기준으로 camera를 맞추되, Lock 2D View가 켜져 있으면 x-z top view 기준 fit을 유지한다. Lock 2D View가 켜져 있을 때 일반 viewer interaction은 확대/축소와 이동 상태를 유지하고, 회전은 y축 시선 방향을 유지하는 x-z 평면 내 회전으로만 제한한다. Touch pointer는 한 손가락에서 기존 VTK trackball 회전, 두 손가락에서 pinch 확대·축소, 세 손가락에서 pan 이동으로 고정한다. 손가락 수가 바뀌면 진행 중 gesture를 종료하고 새 baseline을 시작하며, mouse/keyboard interaction은 기존 경로를 유지한다.
  24. `VtkResultViewer`는 VTK camera position/focal point/view-up에서 X/Y/Z 축의 현재 화면 방향을 계산해 VTK canvas 좌측 상단에 작은 3D 축 overlay를 표시한다. 이 overlay는 카메라 reset/fit/2D lock/interactor 조작 뒤 브라우저 animation frame에서 갱신되며 backend API나 timestep cache를 호출하지 않는다.
  25. 사용자가 VTK canvas 영역을 클릭하면 `VtkResultViewer`는 x-z top view 투영 좌표를 계산한 뒤 현재 point view model에서 nearest point를 찾는다. 내부 계산은 point id를 사용하지만 화면에는 x/y/z 좌표, i/j/k grid 좌표, 선택 scalar와 가능한 scalar 배열 값을 표시한다. 이 probe는 VTK.js picker나 backend 호출 없이 현재 렌더링 model에서 계산한다.
  26. Line Profile Mode에서는 첫 번째 클릭을 start coordinate, 두 번째 클릭을 end coordinate로 표시하고, 내부적으로는 두 지점의 point id를 사용해 nearest point 방식으로 현재 scalar profile을 샘플링한다. 두 좌표가 모두 선택되면 `VtkResultViewer`는 별도 VTK line actor로 뷰어 안에 선분을 표시하고 사용자가 고른 line 색상과 solid/dashed/dotted 스타일을 적용한다. 각 샘플은 hover 가능한 line graph와 x/y 값 표로 표시하며 x는 시작점부터의 거리, y는 현재 scalar 값이다. 그래프에 마우스를 올리면 가장 가까운 샘플의 x/y 값과 실제 값을 읽은 nearest point id, x/y/z 좌표를 tooltip으로 표시한다. 복잡한 보간이나 서버 계산은 수행하지 않는다.
  27. Histogram, ROI Statistics는 현재 timestep의 현재 scalar array에서 계산한다. Histogram은 hover 가능한 bar graph와 x/y 값 표로 표시하며 x는 scalar 값 구간, y는 해당 구간의 point 개수다. 그래프에 마우스를 올리면 가장 가까운 bin의 scalar 구간과 point 개수를 tooltip으로 표시한다. ROI는 drag box 대신 grid index range 입력을 사용하며, NaN/Infinity는 invalid count로 분리한다.
  28. Phase Fraction과 Mass Check는 현재 선택 field의 cached timestep model만 사용한다. Time-series 값은 hover 가능한 line graph와 x/y 값 표로 표시하며 x는 cached timestep, y는 각각 phase fraction 평균값 또는 point-average scalar 평균값이다. 그래프에 마우스를 올리면 가장 가까운 cached timestep의 x/y 값을 tooltip으로 표시한다. Phase 후보가 없거나 0~1 범위로 판단되지 않으면 안내 메시지를 표시하고, Mass Check는 point-average 기준임을 명시한다.
  29. PNG 저장은 브라우저 VTK render window의 `captureImages('image/png', { resetCamera: false })`로 처리한다. 연구자가 임의로 조작한 카메라 각도, zoom, color map, scalar range와 VTK `ScalarBarActor`가 현재 화면에 보이는 그대로 저장되며 backend visualization control/screenshot API를 호출하지 않는다. VTK capture가 실패하면 현재 canvas `toDataURL` fallback을 사용한다. Scalar data, point probe, line profile, ROI statistics, histogram, cached phase fraction, cached mass check CSV export도 브라우저에서 생성한다.
- Validation: failed result는 선택할 수 있지만 visualization action은 비활성화한다. Result summary의 `appDirectory`를 기대하지 않는다. VTK content adapter는 public root/piece allowlist만 반환하고 private `user_uuid`/Lab `simulation_id`를 제거한다. 브라우저는 API 서버 result endpoint만 읽고 Lab Server 또는 Lab Gateway URL을 직접 호출하지 않는다.
- Empty state: Task가 없으면 Task 표는 빈 상태를 표시한다. result가 없는 Task는 Result 컬럼에 `결과 없음`을 표시하고, 실패한 작업은 시뮬레이션 실패로 산출물이 없음을 안내한다. 선택된 result가 없으면 `ResultExplorerPanel`은 오류가 아니라 열람할 Result가 없다는 빈 안내를 표시한다.
- Error state: result detail 또는 기본 파일 다운로드 오류는 Result Explorer의 해당 영역에 `ApiErrorNotice`로 표시한다. timestep metadata 오류와 VTK render/parsing 오류는 viewer 안에 표시한다. 선택 timestep content 오류는 선택을 유지하고 stale scene을 제거한 뒤 viewer inline error와 toast로 안내한다. Manifest file range, chunk header/range/길이, snapshot version 또는 UTF-8 decode 계약이 맞지 않거나 조립한 PVTR에 필요한 VTR piece가 없으면 해당 cache entry를 무효화하고 viewer error를 표시한다. 지원하지 않는 VTK XML `DataArray format` 또는 파싱 오류는 viewer render error로 표시하고 Lab fallback을 호출하지 않는다. 분석 기능은 필요한 scalar/grid 정보가 없으면 해당 패널에서 fallback 안내를 표시한다.
- Permission behavior: result/detail/timestep/content 권한 검증은 backend API가 수행한다.
- Retry or recovery: metadata polling은 hidden tab에서 멈추고 visible 복귀 시 다시 조회한다. 선택 timestep content 실패는 즉시 무한 재시도하지 않고 실패한 선택을 유지한다. 사용자는 field 변경, window 재진입, metadata refresh 후 다시 시도할 수 있다.
- Side effects: direct VTK viewer는 backend visualization session을 생성하지 않으므로 unload cleanup용 DELETE/keepalive 요청이 없다. result/job/session 목록 refresh key는 기존 workflow 전이에 따라 유지된다.
- Related API: `GET /api/v1/simulations/{simulationId}/jobs?sync=false`, `GET /api/v1/simulations/{simulationId}/results`, `GET /api/v1/results/{resultId}`, `GET /api/v1/results/{resultId}/files/{fileId}/download`, `GET /api/v1/results/{resultId}/fields/{fieldName}/files?page=...&size=100&refresh=false`, `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps`, `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{actualLabel}/content`, `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{actualLabel}/content/{chunkNumber}?content_version={contentVersion}`, `POST /api/v1/results/{resultId}/derived-outputs/dohyen`, `GET /api/v1/results/{resultId}/derived-outputs/dohyen/{actualLabel}`, `GET /api/v1/results/{resultId}/derived-outputs/dohyen/{actualLabel}/content`, `GET /api/v1/results/{resultId}/derived-outputs/dohyen/{actualLabel}/content/{chunkNumber}?content_version={contentVersion}`
- Related DB tables: backend 관리 테이블(`simulation_results`). VTK XML content는 API 서버가 권한 검증 후 내부 upstream에서 읽어 프론트에 전달한다.

## 2026-07-24 Backend Visualization Session Flow
### Admin/legacy visualization detail과 제어
- Actor: 인증된 관리자 또는 backend visualization helper를 사용하는 legacy 화면
- Entry point: 관리자 result/visualization panel
- Preconditions: 접근 가능한 result/visualization id가 있어야 한다.
- Steps:
  1. Detail 응답의 public status, nullable `viewerUrl`/`websocketUrl`, nullable `errorMessage`를 읽되 URL 원문과 query token은 화면에 렌더링하거나 복사하지 않는다.
  2. `created` 또는 `active`일 때만 control form, screenshot, close action을 활성화한다.
  3. `closing`, `closed`, `failed`이면 detail은 계속 표시하되 모든 제어 action을 비활성화한다.
  4. `failed`이면 `errorMessage`를 안전한 오류 안내로 표시하고 `websocketUrl=null`을 정상적인 lifecycle shape로 처리한다.
- Validation: Update body는 사용자가 명시한 non-null 필드만 보낸다. Explicit null은 422 계약이므로 adapter가 transport 전에 거부하고, 빈 body도 호출하지 않는다.
- Retry or recovery: visualization create timeout/network/502는 새 upstream resource 중복 위험이 있어 자동 재전송하지 않는다. Admin 화면은 result별 id-only uncertainty marker를 먼저 `sessionStorage`에 기록하고 result detail을 다시 조회한다. 기존 session을 확인할 수 없으면 같은 탭 reload 뒤에도 “결과 불확실” 상태와 `Review retry` action을 표시한다. 해당 action은 중복 위험을 설명하는 confirmation dialog를 열며, 사용자가 명시적으로 확인한 경우에만 create를 다시 보낸다.
- Out of scope: composite, visualization export, 그리고 5개 단일 control proxy는 제공된 외부 Runtime 가이드가 별도 `specification.md`에 정확한 response schema를 위임했으나 그 원문이 제공되지 않았다. 현재 frontend adapter에는 구현하지 않으며 endpoint/DTO를 추정하지 않는다.
- Related API: `POST /api/v1/results/{resultId}/visualizations`, `GET/PATCH/DELETE /api/v1/visualizations/{visualizationId}`, `GET /api/v1/visualizations/{visualizationId}/screenshot`

## 2026-07-11 Feedback 흐름

### AI 응답 말풍선 피드백
- Actor: `admin` 또는 `kmu_cmsl` 권한을 가진 인증 사용자.
- Entry point: `/simulation2` 채팅 타임라인의 AI assistant 응답 말풍선.
- Preconditions: 현재 chat session id가 있고, assistant message에 backend `messageId`가 있어야 한다.
- Steps:
  1. `Simulation2Page`가 `canUseFeedbackFeature(userRole)` 결과를 `ChatPanel`에 전달한다.
  2. `ChatPanel`은 assistant message 하단에만 `좋아요`/`싫어요` 버튼을 렌더링한다.
  3. 사용자가 버튼을 누르면 `saveChatMessageFeedback(sessionId, messageId, { feedbackType })`를 호출한다.
  4. 성공 응답의 `feedbackType`을 local selected state로 반영한다.
- Validation: role이 `admin` 또는 `kmu_cmsl`이 아니거나 message id가 없으면 버튼을 렌더링하지 않는다.
- Error state: 저장 실패는 말풍선 하단 inline error text로 표시하고 chat/session workflow 상태를 변경하지 않는다.
- Related API: `PUT /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback`.

### 종료 job Feedback Sheet
- Actor: `admin` 또는 `kmu_cmsl` 권한을 가진 인증 사용자.
- Entry point: `/simulation2`에서 job이 `completed`, `failed`, `cancelled` 중 하나로 종료되는 순간, 또는 Job Explorer의 terminal job 행.
- Preconditions: `workflow.jobId`가 있고 terminal job status가 확인되어야 한다.
- Steps:
  1. `Simulation2Page`가 `workflow.jobId`와 `workflow.jobStatus` 변화를 감시한다.
  2. terminal status에 처음 도달한 job id이면 "피드백을 남기겠습니까?" dialog를 연다.
  3. 사용자가 `Sheet 열기`를 누르면 `/simulation2/feedback-sheet?jobId={jobId}`로 이동한다.
  4. 이미 종료된 실험을 나중에 피드백하려는 경우, Job Explorer의 job list에서 terminal job 행의 sheet action을 누르면 같은 route로 이동한다.
  5. feedback sheet route가 `ProtectedPfmRoute`로 인증 사용자를 확인하고 `FeedbackSheetPage`를 `experimenter` mode로 렌더링하며 URL/세션의 `jobId`를 내부 저장 컨텍스트로 전달한다.
  6. 실험자 화면은 form 목록을 먼저 표시하고 자동 선택하지 않는다. 사용자는 관리자가 만든 form 중 방금 종료한 실험과 일치하는 form을 직접 선택한다.
  7. 선택 후 form 상세와 내부 `jobId`로 필터링된 row 목록을 조회한다. 실험자 화면은 form metadata 또는 column을 생성·수정·삭제하지 않는다.
  8. 사용자가 새 row를 저장하면 `FeedbackSheetPage`는 내부 컨텍스트의 동일한 `jobId`와 문자열 cell 값을 `createFeedbackFormRow`에 전달한다. 사용자는 Job ID를 입력하거나 시트에 미리 연결하지 않는다.
  9. 기존 row는 작성자 본인인 경우에만 수정하거나 삭제할 수 있다.
  10. 사용자가 다른 feedback sheet를 선택할 때 현재 시트에 저장되지 않은 기존 응답 수정 또는 새 응답 draft가 있으면 `FeedbackSheetPage`가 먼저 row 저장 API를 호출한 뒤 다음 sheet를 선택한다.
- Validation: role이 `admin` 또는 `kmu_cmsl`이 아니면 prompt를 열지 않고 sheet page에서도 접근 제한 안내만 표시한다. 같은 job id에 대해서는 prompt를 한 번만 연다. 실험자 화면은 carried job id를 UI에 표시하거나 수정하지 않으며, 내부 컨텍스트가 누락되면 row 추가를 비활성화한다. Sheet UI는 표준 5개 column만 렌더링하고 각 card 입력은 compact multiline textarea로 Enter/Shift+Enter 줄바꿈을 보존하며 내용 높이에 맞춰 card와 함께 확장된다. Sheet 전환 시 저장되지 않은 응답은 팝업 없이 자동 저장하고, 저장/검증 실패 시 현재 sheet를 유지한다. 화면에는 row/column 개수, spreadsheet 좌표, 고정 column 진단 정보를 표시하지 않는다. `/cmsl20043?tab=feedback-sheets`의 `manager` mode만 버튼 단독 sheet 생성, selected form metadata 관리, 누락된 표준 column 생성을 수행한다.
- Error state: sheet API 오류는 `ApiErrorNotice`로 표시하고 입력 draft는 보존한다.
- Related API: `/api/v1/feedback-forms`, `/api/v1/feedback-forms/{formId}/columns`, `/api/v1/feedback-forms/{formId}/rows`.
- Additional entry points: `Simulation2Page` exposes a direct `Sheet` button for `admin` and `kmu_cmsl` users, `JobResultListCard` exposes row-level sheet navigation for terminal jobs in Job Explorer, and `AdminPage3` embeds the `manager` mode at `/cmsl20043?tab=feedback-sheets` for admin sheet creation and format configuration.

## Phase 7 회귀 검증 흐름
### API helper와 UI 경계 검증
- Actor: pfm-FE 개발자
- Entry point: Phase 1~6 관련 API helper, Simulation2 화면, visualization control 변경
- Preconditions: 변경 사항이 저장되어 있고 의존성이 설치되어 있어야 한다.
- Steps:
  1. `npm run test:boundaries`로 `Simulation2Page`가 raw resource endpoint 또는 `apiRequest`/`authFetch`를 직접 사용하지 않는지 확인한다.
  2. `npm run test:run`으로 API helper contract, component state, page orchestration 회귀 테스트를 실행한다.
  3. `npx tsc --noEmit --pretty false`로 TypeScript 계약을 확인한다.
  4. helper-to-endpoint 정책이 바뀌면 `docs/api/frontend-backend-api-map.md`와 관련 `lib/api/*.test.ts`를 함께 갱신한다.
- Validation: path/query/body/binary/WebSocket URL 규칙은 `lib/api/*.test.ts`에서, UI intent 분리는 component/page test에서 검증한다.
- Empty state: 변경된 API helper나 UI 경계가 없으면 `test:boundaries`, TypeScript check, 관련 smoke test만 실행할 수 있다.
- Error state: 테스트가 실패하면 구현 또는 테스트 기대값을 backend 계약과 Phase 문서 기준으로 맞춘 뒤 다시 실행한다.
- Permission behavior: 검증 명령은 로컬 개발 환경에서만 실행하며 token, secret, access URL 전체를 로그에 남기지 않는다.
- Retry or recovery: Vitest 설정 로딩이 샌드박스 제한에 막히면 같은 명령을 승인된 로컬 실행 경로에서 재시도한다.
- Side effects: `test:boundaries`는 파일을 수정하지 않고 실패 시 non-zero exit만 반환한다.
- Related API: 프론트 public API 추가 없음. backend 사용 맵은 `docs/api/frontend-backend-api-map.md`를 따른다.
- Related DB tables: 없음

## Claude Opus localhost 브라우저 QA 흐름

- Actor: main Codex, Codex 사용자 정의 하위 에이전트 `claude_browser_qa`, 외부 독립 검증기 Claude Opus.
- Entry point: UI, API 연동, route, 반응형, 접근성, focus 또는 motion 변경 후 가능한 경우 `claude_browser_qa`에 위임하고, 미지원 클라이언트에서는 main Codex가 `npm.cmd run qa:claude-browser`를 직접 실행한다.
- Preconditions: localhost dev server가 실행 중이고, 인증된 화면을 외부 Claude로 검증할 때 사용자가 화면·접근성 tree·console/network metadata·screenshot 전송 범위를 승인해야 한다. 인증 흐름은 `.env.local`에 `PFM_LOGIN_ID`, `PFM_LOGIN_PASSWORD`가 있어야 한다.
- Steps:
  1. main Codex가 localhost port를 확인한 뒤 `claude_browser_qa`에 검증 target과 기대 행동을 전달한다. wrapper는 실제 호출과 같은 options로 `npm.cmd run qa:claude-browser -- --dry-run`을 먼저 확인한다. 사용자 정의 하위 에이전트를 사용할 수 없으면 main Codex가 이 단계를 직접 수행한다.
  2. 실행기가 target을 `http://localhost` 또는 `http://127.0.0.1`로 제한하고 `.codex/claude-browser-mcp.json`을 strict config로 선택한다.
  3. 인증 흐름이면 실행기가 same-origin login API를 호출한다. credential과 refresh token은 Claude에 전달하지 않고 access token만 정확한 localhost origin용 임시 init script에 기록한다.
  4. 실행기는 사용자 전역 Claude settings/hook/plugin/MCP를 제외하고 built-in tool 없이 Opus를 시작한다. Playwright와 Chrome DevTools MCP만 허용한다.
  5. Claude는 Playwright를 우선 사용해 desktop/mobile viewport, 핵심 interaction, keyboard/focus, console, network, screenshot을 검증하고 필요한 경우 Chrome DevTools로 비인증 진단을 보조한다.
  6. `claude_browser_qa`가 Claude 보고와 stable error를 main Codex에 반환하고, main Codex가 보고된 상호작용과 screenshot 경로를 실제 수정·정적 테스트 결과와 함께 검토한다.
  7. Claude 종료 시 실행기가 init script 파일과 검증된 전용 임시 디렉터리를 삭제한다.
- Validation: `npm run test:claude-browser-runner`가 외부 URL 거부, prompt 인자 순서, project-only settings, strict MCP config, built-in tool 차단, access-token-only bootstrap을 검증한다.
- Error state: sandbox 외부 네트워크가 승인되지 않으면 Anthropic API가 `ConnectionRefused`로 실패할 수 있다. Claude 설치, local server, auth bootstrap, Claude exit 실패는 stable error prefix로 구분한다.
- Permission behavior: `claude_browser_qa` wrapper는 Codex 네이티브 subagent지만 외부 Claude 프로세스 실행과 인증된 로컬 화면 전송은 별도 경계다. 이 저장소의 제한된 상시 승인 범위만 적용하며 credential, Cookie, Authorization header, token은 prompt와 결과에 포함하지 않는다.
- Side effects: screenshot은 Git에서 제외된 `test-results/claude-browser/`에만 생성한다. 앱 runtime, API 계약, DB에는 변경이 없다.

## Backend 참고 문서 동기화 흐름

- Actor: `PFM-simulation/pfm-api-server`의 `main-clone` GitHub Actions와 제한된 GitHub App.
- Entry point: `main` 변경을 merge한 `main-clone`에 `docs/**` 또는 동기화 workflow 변경이 push됨.
- Preconditions: backend repository variable `PFM_FE_SYNC_APP_ID`, secrets `PFM_FE_SYNC_APP_PRIVATE_KEY`, `SLACK_FRONTEND_WEBHOOK_URL`이 설정되어 있고 GitHub App이 `pfm-FE`에 설치되어 있어야 한다.
- Steps:
  1. backend source 문서의 전체 스냅샷과 변경 파일 목록을 검증한다.
  2. GitHub App 단기 token으로 `pfm-FE/dev`를 checkout한다.
  3. `.codex/ref_docs/pfm-api-server/`와 네 개 기존 호환 파일만 갱신한다.
  4. 변경이 있으면 `automation/sync-pfm-api-docs` branch를 갱신하고 `dev` 대상 pull request를 생성하거나 갱신한다.
  5. 성공, 무변경, 실패 결과를 Slack frontend 채널에 알린다.
- Validation: source/target Markdown conflict marker, `git diff --check`, 비어 있는 source, 자동화 소유 경계 밖 변경을 모두 실패로 처리한다.
- Empty state: target이 source와 같으면 commit, branch push, PR 갱신을 생략하지만 Slack에는 무변경 결과를 알린다.
- Error state: GitHub App 또는 Slack 설정 누락, target push/PR 실패, 검증 실패는 workflow 실패로 남고 Slack 실패 알림을 시도한다.
- Permission behavior: source workflow의 `GITHUB_TOKEN`은 `contents: read`만 사용하고 target write 및 PR 권한은 `pfm-FE`에 한정된 GitHub App token만 사용한다.
- Retry or recovery: 동일 concurrency group에서 최신 실행만 유지한다. bot 소유 branch는 원격 SHA에 대한 force-with-lease가 일치할 때만 갱신한다.
- Side effects: frontend runtime/API/DB 상태는 바뀌지 않으며, 실제 `dev` 반영은 생성된 pull request가 병합될 때 발생한다.
