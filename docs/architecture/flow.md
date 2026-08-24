# pfm-FE 주요 기능 흐름

## 문서 사용법

각 흐름은 actor, 진입점, 사전조건, 단계, validation, empty/error/permission/retry, side effect와 관련 API를 함께 기록한다. Backend DB table은 이 저장소가 소유하지 않으므로 PFM API가 영속성을 담당한다고만 표시한다.

## 1. 애플리케이션 bootstrap과 공개 CMS 조회

- Actor: 익명 또는 인증 사용자
- Entry point: `/`, `/introduction`, `/people/**`, `/publications`, `/research/**`, `/board/**`
- Preconditions: 없음

### Steps

1. `app/layout.tsx`가 공통 metadata, Header/Footer와 provider shell을 렌더한다.
2. `QueryClientProvider`, `AuthSessionProvider`, `LanguageProvider`, `Toaster`가 client context를 제공한다.
3. route page가 `components/pages/public/**` 또는 `components/pages/board/**`를 조립한다.
4. 동적 CMS 데이터가 필요한 화면은 canonical CMS query key와 `hooks/useCmsQueries.ts`를 통해 `lib/api/cms.ts`의 public helper를 호출한다.
5. browser request는 same-origin `/api/v1/cms/**`로 전송되고 catch-all proxy가 PFM API로 전달한다.
6. CMS record의 generic `data`를 page 경계에서 표시용 model로 좁힌다.

- Validation: CMS asset URL은 `lib/cmsUtils.ts`가 허용 경계로 정규화한다.
- Empty state: 목록/페이지 데이터가 없으면 각 공개 화면의 empty/fallback content를 표시한다.
- Error state: 조회 실패를 loading과 구분하고 기존 static shell을 유지한다.
- Permission: public CMS read에는 bearer token을 보내지 않는다.
- Retry/recovery: mutable CMS query는 stale time 0과 window-focus revalidation을 사용하고, 오류 화면의 명시적 재조회도 제공한다.
- Side effects: language 선택은 `app-language` localStorage와 `<html lang>`에 반영한다.
- Related API: `GET /api/v1/cms/{resourceName}`, `GET /api/v1/cms/{resourceName}/{contentId}`, `GET /api/v1/cms/pages`, `GET /api/v1/cms/pages/{pageKey}`, CMS asset content
- Persistence: PFM API DB

## 2. 로그인, token refresh, logout

- Actor: PFM 사용자
- Entry point: `/pfm_chat/login`
- Preconditions: 승인된 계정; 보호 기능은 이메일 인증 완료 필요

### Steps

1. 사용자가 login ID와 password를 제출한다.
2. `lib/auth.ts`가 `POST /api/v1/auth/login`을 호출한다.
3. 성공 응답의 access/refresh token을 현재 탭 `sessionStorage`에 저장한다.
4. JWT `exp`가 있으면 만료 60초 전 refresh timer를 예약한다.
5. `next` query가 안전한 내부 경로이면 그 경로로, 아니면 `/simulation2`로 이동한다.
6. 보호 요청은 bearer token을 첨부하고 `X-New-Access-Token`을 수신하면 access token을 교체한다.
7. 401이면 refresh를 single-flight로 실행한 뒤 원 요청을 한 번 재시도한다.
8. logout은 등록된 모든 visualization create/refresh/polling을 abort하고 확인된 public visualization session을 DELETE한 뒤 refresh token 폐기를 best-effort로 요청한다. 이 cleanup은 visualization에만 한정되며 실행 중인 Simulation/Job에는 취소 요청을 보내지 않는다. 인증 요청 성공 여부와 무관하게 local token/refresh timer를 제거한다. 현재 내부 path/query/hash가 안전하면 login `next`에 보존해 재로그인 후 같은 session으로 돌아오고, active Job snapshot이 있으면 monitor를 다시 시작해 재연결 안내를 표시한다.

- Validation: 빈 credential과 form mode별 필수 field는 Login page가 먼저 확인하고 서버가 최종 검증한다.
- Empty state: token이 없으면 login form을 그대로 표시한다.
- Error state: 401 credential 오류, 403 inactive, email verification 필요 등을 구분해 표시한다.
- Permission: refresh/login은 public; logout/me는 bearer 인증.
- Retry/recovery: refresh timeout은 10초, logout revoke는 3초다. 확정된 인증 거부/권한 회수 뒤 보호 route는 guard가 login으로 이동하지만 공개 CMS route는 현재 화면을 유지하고 익명 query로 재검증한다. 일시적 전송/서버 오류는 token을 지우지 않고 30초 간격으로 재시도한다.
- Side effects: token pair rotation, timer 예약/해제, 사용자 귀속 Query cache와 draft 정리, 보호 route guard의 이동.
- Related API: login, refresh, logout, me, email verification, password reset, account request
- Persistence: token은 `sessionStorage`; 계정/session은 PFM API DB

## 3. 보호 route와 권한 판정

- Actor: PFM 사용자 또는 관리자
- Entry point: `/simulation2/**`, board edit route, `/cmsl20043`
- Preconditions: route별 조건

### Steps

1. `AuthSessionProvider`가 access token 존재를 확인한다.
2. token이 있으면 공유 `GET /api/v1/auth/me` 요청으로 현재 계정을 확인하고, 성공한 user ID로 두 Zustand draft store의 owner를 활성화한다.
3. simulation guard는 `emailVerified=true`, admin guard는 `role=admin`과 active status를 공유 session snapshot에서 검사한다.
4. 확인 중에는 protected child 대신 loading fallback을 렌더한다.
5. 조건을 만족할 때만 child에 typed `AuthUser`를 전달한다.

- Validation: UI 조건은 visibility용이며 API 서버 권한 검사가 최종이다.
- Error state: anonymous redirect, forbidden UI, 전송 오류와 재시도 UI를 구분한다.
- Retry/recovery: `/auth/me`는 10초 timeout과 자동/수동 재시도, window focus revalidation을 사용한다. 일시적 오류는 기존 인증 snapshot을 제거하지 않는다.
- Side effects: 확정된 auth session 상실 시 token, Query cache와 사용자 귀속 draft를 원자적으로 정리한다.
- Related API: `GET /api/v1/auth/me`

## 4. Chat session 생성과 메시지 기반 simulation draft

- Actor: verified PFM 사용자
- Entry point: `/simulation2?session={sessionId}` 또는 새 session dialog
- Preconditions: 보호 route 통과

### Steps

1. `ChatSessionEntryGate`는 URL session이 없으면 session 생성/선택 UI를 연다.
2. 사용자가 title을 입력하면 `POST /chat-sessions`로 session을 생성한다.
3. URL의 `session` query와 현재 selection을 새 session ID로 맞춘다.
4. session 선택 시 session detail, messages와 linked simulation을 fresh request로 조회한다. URL session을 workflow로 복원하는 초기 hydration은 session/simulation 목록 invalidation을 발생시키지 않는다. 복원 generation과 session별 message mutation revision이 모두 최신인 응답만 게시하며, 빠른 A → B → A 선택에서도 이전 GET snapshot을 재사용하지 않는다. Messages는 session detail에 포함되지 않는 별도 server resource이므로 detail 조회가 실패해도 성공한 message snapshot은 독립 적용한다. 기존 session의 composer는 첫 authoritative message snapshot이 성공하기 전까지 잠근다. 따라서 이력 조회 실패 뒤 과거와 같은 문구를 전송해 과거 row를 새 전송 성공으로 오인하지 않는다. 새로 생성되어 message가 없음이 확정된 session만 별도 GET 없이 즉시 history-ready로 취급한다. 이 사실은 현재 탭의 60초 one-shot `sessionStorage` marker로 URL 전환까지만 전달하고 첫 복원에서 소비한다. `status=pending` user message는 세션 전환과 10분 timeout 경과 후에도 UI `deliveryStatus=sending`으로 복원하고, message가 하나도 없는 pending 화면에서도 assistant 응답 대기 UI를 표시한다. 이 표시는 별도 boolean이 아니라 server pending message 또는 local sending operation에서 파생한다. Timeout 전에는 composer도 잠근다. Pending session은 3초 간격으로 현재 session/messages/linked simulation을 다시 조회하며, 서버 terminal 상태가 확인된 뒤에만 user message를 `sent`로 전환하고 assistant message와 linked simulation 최신 상태를 반영한다. 10분 이상 같은 pending이 남으면 backend의 “다음 POST에서 stale pending 정리” 계약에 진입할 수 있도록 준비 문구와 `sending` 상태는 유지한 채 composer 잠금만 해제하고 timeout 안내를 표시한다. Authoritative GET에서 pending을 확인한 session은 다른 session으로 이동해도 rename/delete만 잠그고 selection은 허용하며, 다시 조회한 terminal snapshot에서 잠금을 해제한다. Chat scroll 위치와 title/delete 편집 상태는 session identity가 바뀔 때 초기화해 이전 session의 UI 상태가 새 session에 누수되지 않게 한다. Simulation inventory는 mutable `updatedAt DESC` offset page를 ID 중복과 `total` 변화 없이 끝까지 읽은 pass만 게시하고, 이동한 row가 page 경계에서 빠지면 최대 3회 전체 순회를 다시 시작한다. 불완전 pass는 기존 화면 snapshot을 덮지 않는다. Job 복원은 Job 목록 hook의 같은 simulation snapshot을 기다려 active/uncertain Job을 판정하므로 별도 Job 목록 요청을 만들지 않으며, linked simulation이 `queued|running`이면 초기 Result 목록 조회도 생략한다.
5. chat input은 session별 `sessionStorage` draft로 저장한다.
6. 메시지 전송 시 ref 기반 동기 lock으로 같은 render tick의 Enter/click 중복 진입을 막고 optimistic UI message를 `sending`으로 표시한 뒤 `POST /messages`의 `202 Accepted`를 최대 30초 동안 기다린다. Worker 처리 완료는 POST 연결을 유지하지 않고 GET polling으로 관찰하며, 10분은 server pending의 stale 판정 기준으로만 사용한다. 전송 작업은 `{sessionId, clientMessageId}` identity와 phase(`sending|pending|uncertain|failed`)로 추적한다. 사용자가 다른 session으로 이동해도 원 session의 작업을 완료 처리하거나 취소하지 않으며, session 생성 도중 이동한 경우에도 생성된 session에 원 message 전송을 계속하고 오류 시 그 session draft를 복구한다.
7. `202` response의 user/assistant message를 한 번의 state update로 server ID/시간에 맞춰 원자적으로 병합하고, 수락된 message가 갱신한 정렬/마지막 message metadata를 반영하도록 session 목록을 한 번 갱신한다. Pending은 즉시 GET을 한 번 호출한 뒤 3초 간격으로 순차 조회해 Worker가 저장한 terminal user/assistant message와 각 `status`를 화면에 반영한다. Assistant deduplication은 content가 아니라 server message ID를 사용하므로 같은 문구의 서로 다른 응답을 숨기지 않는다. Pending polling이나 workbench refresh에서 새 server user message가 먼저 확인되면, 기존 server ID에 없던 message와 같은 내용의 local `sending` message를 client ID 기준으로 일대일 조정해 서버 ID를 가진 message 하나만 남긴다. 이 server message도 처리 상태가 `pending`이면 `sending`을 유지하고 terminal 상태가 확인된 뒤에만 `sent`가 된다. 이미 표시된 과거 server message는 동일 문구여도 local message와 합치지 않는다. Timeout된 과거 pending을 정리하기 위해 보낸 다음 POST가 수락되면 message history를 한 번 fresh 조회해 과거 row의 server `failed` 전환도 즉시 반영한다. Message mutation 전에 시작한 refresh, 이전 session generation 또는 더 오래된 refresh sequence의 결과는 버린다. Stale POST 성공 응답과 그 callback의 reconciliation GET은 operation/draft 소유권만 조정하고 UI message snapshot을 직접 게시하지 않으며, 현재 session이면 진행 중인 restore가 끝난 뒤 fresh workbench refresh를 요청한다. Authoritative row가 해당 local operation을 확인하면 아직 그 operation이 소유한 동일-content draft도 함께 제거한다. POST 오류 시에는 history GET을 기다리기 전에 owner가 일치하는 원 session draft를 먼저 보존해 중간 session 전환·reload에도 원문을 잃지 않는다. POST 결과가 불확실하면 authoritative history를 조회해 stored message와 조정한다. 성공한 fresh 조회에서 새 row가 3회 연속 관찰되지 않을 때만 local delivery를 `failed`로 전환하며, GET 오류는 POST 미반영 증거로 사용하지 않고 `uncertain`을 유지한다.
8. `simulationDraft.draftUpdateAllowed=true`이면 linked simulation을 다시 조회해 parameter/executable/missing-field 상태를 반영하고 input preview refresh key를 증가시킨다. 이 canonical draft 변경 또는 연결 simulation identity/status의 실제 변경이 있을 때만 simulation 목록을 한 번 갱신한다. 최신 canonical parameter 반영과 같은 렌더에서 `POST /simulation-input-previews`를 다시 호출해 `AA_PFM_input.TXT` 원문을 교체한다. 이 draft 반영 단계에서는 아직 결과가 필요하지 않으므로 simulation result 목록을 조회하지 않는다.
9. 전송 성공 시 해당 session chat input draft를 지운다.
10. Chat panel은 사용자가 보낸 message, API 서버가 반환한 assistant message와 assistant 응답 대기만 표시한다. Workflow 오류·완료·parameter 검토 안내를 assistant message로 합성하지 않는다. Parameter 검토·수정은 Parameters tab, 새 simulation 실행은 workbench toolbar와 Parameters tab에서만 제공한다. 우측 `ChatContextPanel`에는 simulation 진행 상태와 렌더링된 `AA_PFM_input.TXT` 읽기 전용 미리보기를 표시한다. Simulation/Job ID는 기본 비노출이며 사용자가 `i` information toggle을 누른 동안에만 표시한다.
11. Job이 `submitted|pending|running`인 동안에도 Chat composer와 예시 prompt를 사용할 수 있다. Chat 입력은 현재 LLM message 요청이 처리 중일 때만 잠기며 Job monitor의 loading 상태는 채팅을 비활성화하지 않는다. LLM 응답이 `draftUpdateAllowed=false`인 경우 active Job의 stage, current step과 error 상태를 유지한다.
12. session 삭제를 확인하면 dialog를 즉시 닫고 현재 목록의 session과 total을 먼저 제거한 뒤 `DELETE /chat-sessions/{sessionId}`를 백그라운드에서 수행한다.
13. 삭제 성공 시 현재 page를 서버 목록과 재동기화하고 active session이면 workflow와 URL을 초기화한다. 실패나 timeout이면 목록을 다시 조회해 실제 server 상태를 확인하고, 남아 있는 session을 복구한 뒤 오류를 표시한다.

- Validation: message content는 non-empty이고 message `status`는 `pending|completed|failed` 중 하나여야 한다. stale outgoing sequence/selection/refresh 응답은 현재 화면을 덮지 않는다.
- Empty state: message가 없으면 example prompt와 안내를 표시한다.
- Error state: 전달 여부를 authoritative history로 확인하지 못한 local message는 제한된 재확인 뒤 `failed`와 오류 내용을 보존하여 재입력 가능하게 한다. 서버에 저장된 `status=failed`는 전달 성공(`sent`)과 별도의 챗봇 처리 실패 안내로 표시한다. 삭제 실패는 낙관적으로 숨긴 session을 server 목록 조회로 reconciliation한다.
- Permission: session owner 또는 admin의 backend 규칙을 따른다.
- Retry/recovery: 전송 timeout/network 오류는 즉시 성공·실패로 추측하지 않고 session history와 조정한다. linked simulation 조회 404는 session 관계를 한 번 다시 읽어 전환 중인 새 link이면 fresh restore를 수행한다. 확정 실패 message는 draft로 복원해 사용자가 재전송할 수 있다.
- Side effects: 수락된 AI message는 session 목록을 한 번 갱신하고, 실제 simulation 변경이 있으면 simulation 목록도 한 번 갱신한다. Create/rename/delete mutation owner도 영향받은 목록을 각각 한 번만 갱신하며 낙관적 session 목록과 URL selection을 반영한다. 초기 hydration은 목록 refresh side effect가 아니다.
- Related API: chat session CRUD, messages, message feedback, simulation detail
- Persistence: PFM API DB + browser chat draft

## 5. 수동 simulation parameter 작성과 저장

- Actor: verified PFM 사용자
- Entry point: `/simulation2` Parameters tab
- Preconditions: active Job 없음. 저장 대상은 `draft|ready`, 새 manual draft 또는 복제 가능한 terminal simulation

### Steps

1. parameter dictionary와 input template 목록을 병렬 조회한다.
2. 저장된 parameter draft가 dictionary version, canonical `inputName` identity 순서,
   template과 호환되는지 확인한다. nullable `parameterLabel`은 표시 metadata로만
   사용한다. 사용자가 template을 선택하면 template 상세의 ordered parameter와
   runtime literal을 editable input value로 그대로 채우며, 같은 응답을 기본 TDB와
   nullable canonical value의 안내에도 재사용해 effect에서 중복 조회하지 않는다.
3. 호환되면 복원하고, 아니면 stale draft를 폐기하고 dictionary/template baseline으로 시작한다.
4. 사용자는 값을 직접 편집하거나 UTF-8 `AA_PFM_input.txt` 전체 파일을 선택한다.
5. 파일을 선택하면 `POST /simulation-input-payloads`로 원문을 전송한다. 성공 응답의
   current dictionary ordered `inputName`, nullable label과 exact runtime literal을 선택
   template 또는 같은 version의 live dictionary와 대조해 required `actualInputName`을
   결합한 뒤 editable view model에 반영한다. 원본 파일 content는 browser storage나
   workflow state에 저장하지 않는다.
6. 파일 변환은 template, alloy family, TDB, MPI를 추정하지 않는다. 사용자는 저장 전에 지원되는 input template을 선택하며, UI는 `unmappedInputNames`를 별도로 표시하고 parameter key로 사용하지 않는다.
7. 사용자가 alloy type, template와 parameter 값을 검토·편집한다. UI는 field 목록을 고정하지 않고 API ordered `parameters[]` 전체로 12-category Map을 매번 다시 만든다. 백엔드에서 항목이 추가·삭제되면 category field count와 입력 UI가 함께 갱신되며, 새 family는 미분류에서도 누락 없이 표시한다. Phase family의 `NPHAT`는 canonical editor state와 요청에만 유지하고 입력 UI에서는 숨긴다. comma로 입력한 `PH*` 값 중 공백이 아닌 항목을 `PH1`, `PH2`, ...로 압축하고 그 개수를 `NPHAT`에 자동 반영한다. 사용자가 template/dictionary skeleton보다 많은 phase 값을 입력하면 프런트엔드 최대 개수를 두지 않고 `PH4`, `PH5`, ... canonical identity를 동적으로 추가하며, backend Lab parser가 허용 길이를 최종 검증한다. `MATRIX`와 `PRIMARY`는 Phase 카테고리에 계속 표시한다. `submitted|pending|running` Job 중에도 입력과 파일 가져오기는 가능하지만 새 Job 실행은 계속 차단한다.
8. 편집값은 simulation ID 또는 new-manual key로 현재 탭의 `sessionStorage`에 저장한다.
9. 저장 시 값 형식, weight fraction, LIQUID matrix 조건, canonical `inputName`과 exact
   runtime `actualInputName`을 포함한 request body를 검증한다.
10. simulation이 없으면 먼저 `POST /simulations`로 생성한 뒤 `PUT /simulations/{id}/parameters`를 호출한다.
11. 성공 response의 canonical snapshot으로 applied state를 교체하고 draft/recent file을 정리한다.
12. 409이면 simulation과 active Job을 다시 조회해 실제 상태를 reconciliation한다.
13. active 또는 terminal simulation의 parameter를 저장하면 실행 snapshot과 원 history를 변경하지 않고 새 simulation/session을 생성하여 편집값을 저장한다. 기존 active Job은 계속 실행되고 화면은 새 draft의 Parameters tab으로 전환된다. 새 workflow identity/status를 반영한 공통 transition effect가 session/simulation sidebar 목록을 한 번 갱신하며 복제 handler가 같은 refresh key를 다시 증가시키지 않는다.
14. 저장 성공 후 canonical parameter, 선택 template와 현재 TDB를 `POST /simulation-input-previews`에 보내 실제 `AA_PFM_input.TXT`를 렌더링한다. 파라미터 하단 카드와 chat 우측 `ChatContextPanel`에는 읽기 전용 원문과 다운로드 action만 표시하고 endpoint·staging 같은 구현 안내는 노출하지 않는다. Canonical parameter, simulation title, TDB 또는 executable 조건이 바뀔 때만 다시 렌더링하며, 전역 loading이나 Simulation 실행 status 변화만으로 같은 요청을 반복하지 않는다.
15. 미리보기는 Job, staging directory 또는 server file을 만들지 않는다. 편집이나 TDB 변경 즉시 이전 원문을 무효화하며, historical `/jobs/{jobId}/input`은 가져오기 대화상자에만 사용한다. 기존 `/simulations/{id}/input-preview` JSON snapshot은 관리자 화면에만 남긴다.

- Validation: UTF-8 파일명/content, parameter identity/version, numeric literal, template version, backend validation.
- Empty state: template 미선택 또는 blank template은 저장 가능한 필드가 준비될 때까지 실행을 차단한다.
- Error state: 파일 변환·미리보기 422/502/503과 미매핑 입력명을 각 영역에 표시하고, 저장 validation은 field details, conflict는 dialog와 current server snapshot을 표시한다.
- Permission: resource owner/admin backend 규칙.
- Retry/recovery: direct PUT 중 active Job이 확인되면 원 simulation PUT을 반복하지 않는다. 사용자는 현재 편집값을 새 simulation/session에 저장할 수 있다.
- Side effects: draft move/clear, 공통 workflow transition effect의 session/simulation 목록 1회 refresh, generated input invalidation.
- Related API: dictionary, input payload conversion/preview, templates, TDB 목록, simulation create/detail/parameters
- Persistence: PFM API DB + local parameter draft

## 6. TDB 가능한 상 계산

- Actor: 수동 parameter 편집 사용자
- Entry point: Parameter panel의 명시적 “가능한 상 찾기” 버튼
- Preconditions: TDB 선택, alloy system/composition 준비

### Steps

1. 기존 서버 phase 값은 계산 여부와 무관하게 Phase 카테고리에 표시한다. PyCalphad 계산은 화면 진입이나 canonical parameter hydration으로 자동 실행하지 않는다.
2. 사용자가 재계산이 필요하다고 판단해 “가능한 상 찾기” 버튼을 누르면 PFM API에서 TDB 목록을 조회한다.
3. 선택한 파일의 capabilities와 preview 원문을 조회한다.
4. capabilities를 local calculator database model로 변환한다.
5. `database`, `phase_catalog`, `alloy_system`, `composition`, `composition_basis`, `database_content`를 same-origin calculator endpoint로 보낸다.
6. 로컬 개발에서는 Node route가 Python CLI child process를 실행한다.
7. Vercel에서는 Node route가 `/api/phase_calculator` Python function으로 전달한다.
8. Python은 preview/capabilities/PyCalphad phase catalog 일치, 원소/조성/TDB/온도 범위를 검증한다.
9. 300~3000 °C, 25 °C step과 TDB 공통 유효 범위에서 equilibrium을 계산한다.
10. `LIQUID:L`을 첫 matrix phase로 정렬해 Phase 파라미터를 교체하고 계산 결과 상태를 보조 정보로 표시한다.

`가능한 상 찾기`는 Phase 입력을 돕는 선택적 계산 기능이다. 이 계산을 실행하지 않아도 유효한 canonical parameter snapshot을 저장하고 Job을 실행할 수 있으며, 계산 성공 상태를 실행 필요조건으로 사용하지 않는다.

- Validation: request 512 KiB 제한, TDB content 384 KiB 제한, 최소 2원소, 조성 합계/지원 원소, phase catalog 일치.
- Empty state: 가능한 phase 없음은 사용자 수정 가능한 400 오류다.
- Error state: invalid JSON/계산 입력은 400, runtime 없음 503, timeout 504, invalid/large output 502.
- Permission: frontend-owned calculator endpoint는 별도 인증 없음. 입력 TDB를 얻는 PFM endpoint는 인증 필요.
- Retry/recovery: 입력 오류는 수정 후 재요청; runtime/timeout은 환경 확인 후 재시도.
- Side effects: Python process와 in-process TDB cache; PFM DB 변경 없음.
- Related API: TDB capabilities/preview, `/api/phase-calculator/possible-phases`

## 7. 실행 전 검토와 Job 제출

- Actor: verified PFM 사용자
- Entry point: “시뮬레이션 시작”
- Preconditions: canonical parameters, executable simulation, generated input, active Job 없음

### Steps

1. 실행 버튼 활성 조건을 UI에서 확인하고 첫 click과 같은 event loop에서 공용 Run request lock을 획득한다. 모든 Run 진입점은 즉시 비활성화한다.
2. simulation Job 목록을 cache-only로 조회해 active Job이 있으면 해당 monitor로 전환한다.
3. server의 최신 simulation detail과 canonical parameter snapshot을 조회한다.
4. canonical parameter contract와 `isExecutable`을 다시 확인한다.
5. 사용자가 확정한 TDB와 MPI node를 포함해 `POST /simulation-input-previews`로 실제 `AA_PFM_input.TXT`를 다시 렌더링한다. 선택 case의 baseline을 유지하는 `null` Phase 값은 정상 canonical 계약이므로, 미리보기에 `PH1`/`MATRIX` 할당이 명시적으로 있는지를 프런트엔드 실행 필요조건으로 삼지 않는다.
6. review dialog를 열고 title, optional description, MPI nodes, TDB override와 실제 제출 snapshot 상태만 표시한다. API가 제공하지 않는 version/hash, 예상 시간/비용 자리표시자는 노출하지 않는다.
7. confirm 직전 현재 server snapshot이 사용자가 검토한 snapshot과 같은지 다시 비교한다.
8. Job 목록을 다시 조회하고 request 전 known Job IDs를 기록한다.
9. `POST /simulations/{id}/jobs`를 `autoVisualization=false`로 호출한다.
10. 성공 시 Job ID/status를 workflow에 반영하고 monitor를 시작한다. 제출 직후에는 결과 목록을 조회하지 않고 terminal Job을 확인한 monitor가 결과 availability를 조회한다. `submitted|pending|running` 동안 모든 Run 진입점은 비활성 상태를 유지하고 terminal Job을 확인한 뒤에만 다시 활성화한다.

- Validation: title 1~200자, active Job 차단, canonical contract, preview 일치, 선택 TDB/MPI는 제출 시점 옵션.
- Empty state: input preview나 simulation ID가 없으면 review/submit을 차단한다.
- Error state: 409는 blind retry하지 않고 simulation/Job을 재조회한다.
- Permission: owner/admin backend 규칙.
- Retry/recovery: 408/502/504, upstream/unknown network 오류는 create 결과가 불확실하므로 자동 POST 재시도 금지.
- Side effects: Run request lock, uncertain marker, result/viewer selection reset, list refresh.
- Related API: simulation detail, simulation input preview, jobs list, Job submit
- Persistence: Job과 parameter snapshot은 PFM API DB

### 불확실한 create reconciliation

1. submit 전 Job IDs와 함께 `uncertainJobSubmissions[simulationId]`를 session storage에 기록한다.
2. Job 목록을 조회해 이전에 없던 새 Job을 찾는다.
3. 새 Job이 있으면 그 Job을 표시/monitor한다.
4. 찾지 못해도 원 POST를 자동 반복하지 않고 사용자에게 불확실 상태를 표시하며, Job 목록 GET만 3초부터 최대 30초 backoff로 순차 재확인한다.
5. GET 재확인은 최대 8회 또는 180초에서 중단하고 marker를 유지한다. 사용자의 workbench 새로고침 또는 visible focus가 한 번의 새 확인 구간을 연다.
6. 후속 목록에서 새 attempt가 확인되거나 상태가 진행되면 marker를 제거한다.

## 8. Job WebSocket monitor와 HTTP fallback

- Actor: simulation 사용자/admin
- Entry point: Job 제출 성공 또는 active Job 선택
- Preconditions: Job ID, simulation ID, access token

### Steps

1. 새 generation token을 만들어 이전 monitor 응답을 무효화한다.
2. 즉시 HTTP snapshot을 한 번 요청하면서 configured PFM origin의 `WS /jobs/{jobId}/monitor/ws?accessToken=...&sync=true`에 직접 연결한다. 연결 전에는 3초 HTTP fallback을 유지한다.
3. WebSocket open 직후 10초 제한 안에 현재 UI가 소비하는 `status` channel만 subscribe하고 `ping`에는 `pong`으로 응답한다. Scalar 표시 UI가 없으므로 `scalars`는 구독하지 않는다.
4. `status` 또는 `error` 알림을 받으면 events를 `sync=true`로 먼저 조회하고 Job detail을 `sync=false`로 조회한다. WebSocket의 upstream state 문자열이나 public error payload를 frontend 상태/오류 DTO로 추측 변환하지 않는다. Snapshot 요청 중 도착한 알림은 버리지 않고 요청 종료 직후 같은 generation의 trailing snapshot 한 번으로 합친다.
5. WebSocket 연결 중에도 30초마다 canonical HTTP snapshot을 안전 확인한다. socket이 닫히면 즉시 3초 fallback으로 전환하고, 유효한 non-error 공개 message를 받기 전 close는 attempt를 유지한 채 최대 30초 지수 backoff로 재연결한다. Close `1008`은 정상 application message 사이에서 한 번만 refresh token 요청 후 새 access token을 사용하고, 정상 message 없이 반복되면 재연결하지 않는다. 정상 message 뒤에는 장기 Job의 다음 token 만료를 위해 allowance를 다시 연다. Subscribe protocol timeout `4000`도 같은 payload 재시도 없이 HTTP fallback만 유지한다.
6. Job이 terminal일 때만 공유 Job/Result 목록 owner와 최종 simulation status를 갱신한다. Result/visualization availability는 같은 Result 목록 snapshot에서 현재 `jobId`에 속한 completed Result로 판정하며 Sidebar, Result 표와 workflow가 별도 Result 목록 요청을 만들지 않는다. Terminal/cancel mutation 전에 시작한 목록 GET이 남아 있으면 완료를 기다린 뒤 fresh read를 한 번만 실행해 stale snapshot 재사용을 막고, 동일 transition key의 동시 consumer는 그 요청을 공유한다. Active Job에서는 Job detail을 상태 source로 사용해 Result 목록과 최종 simulation status 조회를 생략한다. 최종 Simulation status 변경에 따른 sidebar simulation 목록 갱신은 단일 owner가 한 번만 수행한다.
7. 응답을 반영하기 직전에도 generation과 Job/simulation identity가 현재 값인지 확인하며, 이전 Job 응답은 같은 simulation의 새 Job 상태도 덮지 못한다.
8. 모든 terminal Job은 events `sync=true` → Job detail `sync=false` → Result domain → Job detail 재확인 → parent simulation → 현재 simulation의 Job 목록 순서의 최종 수렴을 완료할 때까지 3초부터 최대 30초까지 backoff하며 순차 확인한다. Job 목록은 exact `jobId`가 같은 terminal status로 반영된 경우에만 성공 처리하며 실패하거나 아직 active snapshot이면 다음 bounded retry에서 fresh read한다. `completed`는 여기에 현재 Job의 Result record materialization까지 성공 조건으로 요구한다. 중첩 요청은 만들지 않고 최대 8회 또는 180초에서 자동 확인을 중단하며, workbench 새로고침/visible focus에서 GET-only 확인 구간을 다시 연다. Sidebar의 현재 Simulation summary는 목록 replica보다 canonical detail status/title을 우선한다.
9. 최종 수렴이 성공하면 terminal correction과 Result/Simulation 목록을 함께 반영한다. `failed|cancelled`도 Result domain 또는 parent Simulation 갱신이 실패한 채 monitor를 종료하지 않는다.
10. 종료 조건 충족 시 socket, reconnect timer, polling timer와 monitor token을 정리한다.
11. Canonical HTTP snapshot에서 확인한 현재 status, 최근 event와 실행 오류는 chat message stream이 아니라 우측 `ChatContextPanel`에 표시한다. Backend progress 값은 workflow 상태로 유지하되 퍼센트 UI로 표시하지 않는다.
12. workbench가 visible focus를 되찾으면 1.5초 중복 방지 구간 안에서 session/simulation 목록, 현재 session detail/messages와 연결 simulation/Job/Result를 GET-only로 재검증한다. Job log는 사용자의 명시적 refresh에서만 읽는다.
13. Sidebar에서 펼친 비현재 Simulation의 Job 목록은 Lab 동기화 조회를 사용하고, 이어서 exact Simulation detail을 읽은 뒤에만 자식 Job과 부모 Simulation snapshot을 함께 게시한다. Detail 응답보다 최신 `updatedAt`의 inventory snapshot이 이미 있으면 늦은 detail은 버린다. Active Job이 있으면 각 요청 완료 5초 뒤 다음 조회를 예약한다. Terminal 보정 중 한 요청만 실패해도 최대 8회까지 같은 completion-based 재시도를 유지하고, 성공한 terminal/collapse/unmount에서는 중단한다. 다시 펼칠 때와 visible focus에서는 재시도 구간을 초기화하고 강제 fresh read한다.
14. 피드백 기능을 사용할 수 있는 사용자가 terminal Job을 선택하거나 terminal 전이를 확인하면 피드백 팝업을 열기 전에 현재 로그인 세션의 `localStorage` 억제 목록에서 exact `jobId`를 확인한다. 사용자가 `나중에`를 누르면 해당 Job ID를 기록해 같은 로그인 세션에서 다시 선택해도 팝업을 열지 않는다. `Sheet 열기`는 억제 기록을 만들지 않으며 새 로그인 세션은 새 session marker를 사용한다.

- Validation: terminal 상태 역행 차단, 공개 message의 non-empty Job/Simulation ID와 current generation/identity 일치.
- Empty state: event 목록이 없어도 Job detail을 상태 source로 사용한다.
- Error state: events 실패는 monitor를 중단하지 않는다; detail 3회 연속 실패 후 retry 안내를 표시한다.
- Permission: HTTP snapshot은 same-origin 인증 proxy를 사용하고 WebSocket만 access token query로 configured PFM origin에 직접 연결한다. token/URL은 오류 UI나 로그에 남기지 않는다.
- Retry/recovery: WebSocket 단절 중 HTTP fallback이 자동 계속되며 공유 Job/Result snapshot과 순차 확인으로 동일 snapshot 중복 요청을 막는다.
- Side effects: workflow progress/status/events/result, list refresh와 사용자가 선택한 Job별 feedback prompt deferral.
- Related API: Job monitor WebSocket, Job events/detail, simulation results/detail

## 9. Job 취소

- Actor: owner/admin
- Entry point: sidebar/admin cancel action
- Preconditions: Job status `submitted|pending|running`, 다른 backend action 없음

### Steps

1. UI가 cancellable status와 action lock을 확인한다.
2. `POST /jobs/{jobId}/cancel`을 호출한다.
3. `cancelled`이면 terminal 상태로 반영한다.
4. `stop_pending`이면 `cancelRequested=true`를 유지하고 monitor가 최종 상태를 확인한다.
5. terminal에 도달하면 flag와 monitor resource를 정리한다.

- Error state: API error를 표시하되 기존 Job monitor를 유지한다.
- Retry/recovery: 사용자가 server 상태를 새로고침; terminal Job에 취소를 반복하지 않는다.
- Side effects: Lab stop 요청, feedback prompt 조건 갱신.

## 10. Result 탐색과 VTK 렌더링

- Actor: simulation 사용자/admin
- Entry point: result explorer 또는 completed Job의 visualization tab
- Preconditions: completed result와 field catalog

### Steps

1. 공유 simulation Result 목록 snapshot에서 최신 completed result를 선택한다. Workflow availability와 Result Explorer는 이 목록을 함께 사용한다.
2. `resultId`별 result detail은 page의 같은 in-flight request 또는 이미 선택된 detail snapshot을 Result Explorer와 visualization 진입 경로가 재사용하고 field catalog를 조회한다. 응답 전에 선택 session/simulation/result generation이 바뀌면 이전 detail은 렌더링하거나 새 workflow에 반영하지 않는다.
3. 좌측 Simulation을 클릭하면 최신 completed Result를, 좌측 Job을 클릭하면 해당 Job의 completed Result를 찾아 Result 탭 진입 전에 `POST /results/{resultId}/visualizations`를 호출한다. Simulation/Job은 준비 중이거나 같은 target이어도 매 클릭을 독립된 요청 generation으로 처리한다. 새 요청은 기존 create/refresh/polling을 abort·cleanup하거나 기존 runtime session을 교체하지 않으며, UI의 전경 상태만 마지막 클릭 target을 반영한다. Result 탭에 들어왔고 준비된 viewer가 없을 때도 선택된 completed Result 또는 최신 visualizable Result를 대상으로 같은 lifecycle을 시작한다. 명시적 시각화 열기 action도 같은 lifecycle을 사용한다. 준비 중 관련 버튼은 기존 icon/text를 낮은 opacity로 남기고 별도 overlay에서 회전 icon과 `시각화 요청 중` 문구를 표시한다. `useVisualizationSession`이 요청별 `{resultId, visualizationId}` runtime handle을 비영속 registry로 소유하며 workflow/Zustand에는 public session ID를 복제하지 않는다.
4. `POST /visualizations/{visualizationId}/refresh`를 즉시 호출한다. `initializing`이면 각 요청이 끝난 뒤 3초 후 다음 요청을 보내며, `ready`에서만 VTK viewer 진입을 계속한다. 각 refresh는 15초 client timeout과 lifecycle AbortSignal을 사용한다. `error` 또는 terminal HTTP 오류면 viewer를 열지 않는다.
5. 선택 field의 timestep metadata를 조회한다. Owning Job이 `submitted|pending|running`인 동안에는 10초마다 조회하고 terminal 전환에서는 진행 중 metadata 요청이 끝난 뒤 한 번 더 강제 fresh read한 다음 interval을 중단한다. Terminal viewer 최초 mount와 visible focus도 fresh read하므로 마지막 timestep catalog가 캐시된 중간 snapshot에 고정되지 않는다.
6. current timestep content를 `includePieces` 조건과 함께 요청한다.
7. 응답의 root content와 `piece_files`, `total_piece_files`, encoding/media metadata를 검증한다.
8. root `.pvtr`와 포함된 piece `.vtr` content를 vtk.js model로 변환한다.
9. shared memory request cache와 IndexedDB에 저장하고, catalog의 나머지 timestep도 background에서 자동 저장한다.
10. viewer가 field, timestep, colormap, camera, representation과 분석 도구를 렌더한다.
11. memory hot set이 250 MiB에 도달하면 LRU를 200 MiB까지 정리하되 IndexedDB entry는 유지한다. Persistent cache는 기본 4 GiB에서 browser origin quota의 90%까지 자동 확장한다.
12. 결과 개요 우측 sidebar는 중복된 상단 결과 header, information toggle, Result/Job/생성 메타데이터, 상태/필드 badge를 렌더링하지 않는다. 결과 action 다음의 마지막 `JobLogContextPanel`은 선택 Result의 Job을 우선하고, 선택 Result가 없으면 현재 workflow Job, 이어서 현재 simulation의 최신 Job을 대상으로 삼는다.
13. 사용자가 workbench refresh 버튼을 누를 때만 `GET /jobs/{jobId}/log?lines=100`을 한 번 호출한다. 탭이나 Result/Job이 바뀌면 진행 중 요청을 중단하고 이전 로그 상태를 비운다.

- Selection: pane별 timestep은 page state에 반영하며, 동일 result viewer 재마운트나 metadata 갱신은 catalog에 남아 있는 사용자 선택을 첫 timestep으로 덮어쓰지 않는다.

- Validation: field/timestep/path encoding, content shape, `total_piece_files`, piece file 역할.
- Empty state: result/field/timestep 없음은 각 단계의 empty UI로 표시한다. Job이 없거나 Lab 로그 파일이 없으면 로그 영역에서 각각의 안내 상태를 표시한다.
- Error state: 준비 UI는 `creating|initializing|retrying|uncertain|failed`를 구분하고 확인 횟수와 최근 안전 오류를 표시한다. Viewer load 실패 시 마지막 정상 model을 유지하고 실패 overlay/toast를 표시한다. Job 로그의 HTTP 오류와 HTTP 200 파일 읽기 실패 variant는 정상 로그와 구분한다.
- Permission: result owner/admin backend 규칙.
- Retry/recovery: visualization create 결과가 불확실하면 marker와 명시적 재연결 action을 표시하고 같은 Result 탭 체류 중에는 POST를 반복하지 않는다. Result 탭을 나갔다가 다시 들어오는 행위는 새 사용자 진입으로 처리하며 backend의 기존 mapping 재사용 계약을 통해 준비를 다시 시도할 수 있다. 준비 중 취소는 현재 전경 visualization 요청을 abort하고 해당 public session을 DELETE한다. 로그아웃은 모든 visualization 요청/session만 정리하며 실행 중인 Job은 계속 유지한다. 생성 응답 전 취소·로그아웃·세션 전환처럼 create request가 중단되면 불확실 marker를 보존한다. Public ID를 받은 뒤 Refresh의 일시적 upstream 오류는 `retrying`으로 표시하고 Result 탭 하위 mode와 무관하게 다음 3초 주기에 재시도한다. Viewer는 사용자의 timestep 재선택/새로고침과 cache request로 재시도하고, 로그는 활성 상태에서 완료된 요청마다 5초 뒤 순차 재조회해 느린 요청을 중첩하지 않는다.
- Side effects: server visualization session을 생성하고 viewer 닫기에는 DELETE, 화면/session 전환에는 keepalive cleanup을 사용한다. VTK payload와 최신 로그 tail은 browser memory에서만 유지하며 localStorage에 저장하지 않는다.
- Related API: visualization create/refresh/delete, result detail/fields/files/timesteps/content/download, Job log

## 11. 전기화학 전위 파생 분석

- Actor: result viewer 사용자
- Entry point: viewer의 전기화학 전위 분석 control
- Preconditions: source result/timestep, 필요한 source field

### Steps

1. `POST /results/{resultId}/derived-outputs/dohyen`으로 output timestep 생성을 요청한다.
2. status가 queued/running이면 lifecycle endpoint를 polling한다.
3. completed이면 root/piece content를 한 응답으로 조회한다.
4. field가 `ElectricPotential_V`, source timestep이 요청과 같은지 검증한다.
5. 기존 VTK content pipeline으로 조립하고 선택 pane에 활성화한다.

- Error state: failed lifecycle의 error code/message 또는 content 형식 오류를 표시한다.
- Retry/recovery: lifecycle 대기는 2초 간격 최대 150회, completed 뒤 content 409 readiness는 최대 30회로 제한한다. 재시도는 기존 lifecycle을 GET으로 먼저 복원하며 없음/failed일 때만 명시적 사용자 action으로 POST한다. 이미 완료된 cache가 있으면 재생성 대신 activate-cached/restore 경로를 사용한다.
- Side effects: viewer pane의 derived source와 operation state.

## 12. 관리자 Server visualization session과 export

- Actor: user/admin
- Entry point: `/simulation2` result visualization action 또는 visualization context/admin panel
- Preconditions: visualizable result

### Steps

1. `POST /results/{resultId}/visualizations`으로 session을 생성한다.
2. create 결과가 불확실하면 result별 uncertain marker를 남기고 blind retry를 막는다.
3. session 생성 성공 응답의 `visualizationId`로 이전 readiness cache와 분리된 polling generation을 시작해 `POST /visualizations/{visualizationId}/refresh`를 즉시 호출하고, Trame status가 `initializing`인 동안 3초 간격으로 polling한다. Backend가 기존 로컬 매핑을 재사용해 같은 `visualizationId`를 반환해도 새 generation은 이전 `ready` 응답을 재사용하지 않는다. Readiness query는 background tab에서도 interval을 유지한다. URL의 현재 visualization selection은 이 polling lifecycle을 소유하지 않는다.
4. refresh가 `new_files=true`를 반환하면 `fields`와 `total_timesteps`를 해당 visualization detail cache에 반영하고, `ready|error`에서 readiness polling을 종료한다.
5. 사용자가 명시적으로 요청할 때 view state, latest PNG와 time state를 조회한다. Latest/time은 background polling하지 않으며 응답 metadata, PNG 또는 오류를 panel에 표시한다.
6. field/timestep/colormap/view/camera delta는 기존 generic `PATCH /visualizations/{id}` 한 경로로 전송한다. Camera preset, representation/scalar range와 time navigation만 각각의 별도 endpoint를 사용하고 specialized `/field`, `/timestep`, `/colormap`, `/view`를 중복 호출하지 않는다. Representation form은 `unchanged`를 유지하며 log scale도 사용자가 enabled/disabled를 명시한 경우에만 body에 포함한다.
7. animation 생성 응답의 message/frame 수/field를 표시한다. Composite는 해당 session의 available field를 선택한 별도 form으로 요청하고 성공 PNG를 즉시 다운로드한다.
8. non-idempotent export POST 직전에 visualization별 uncertainty marker를 남기고 성공 또는 확정 실패에서 제거한다. 생성 성공 시 Job ID를 visualization별 sessionStorage reference로 먼저 보존한 뒤 status를 읽는다. Timeout/network 오류는 marker를 유지해 route remount/reload 뒤에도 사용자가 backend 확인을 명시적으로 승인하기 전 blind retry를 막는다. 상태 조회가 실패하거나 reload되어도 ID를 보존해 status/manifest 조회와 cancel 경로를 잃지 않는다. 한 visualization은 한 Job만 추적하며 terminal 상태와 manifest 확인, 복구 불가 경고 승인에 따른 명시적 release 전에는 다음 create를 차단한다. Admin form은 exact body를 구성할 수 있는 screenshot/animation만 노출하고 animation 숫자 입력은 POST 전에 finite/integer와 양수/범위 조건을 검증한다.
9. 사용자가 manifest를 읽으면 version/status/expiry/request/files/logs/error를 표시한다. 개별 다운로드는 manifest의 exact `relative_path`만 사용하며 전체 artifact download도 manifest 확인 뒤 제공한다.
10. export state와 pending create lock은 `visualizationId`와 `exportJobId`에 함께 scope하여 선택이 바뀐 동안 돌아온 응답이 다른 session에 표시되거나 같은 visualization의 POST가 중복되지 않게 한다.
11. session 종료 시 DELETE를 호출한다.
12. Admin에서 visualization create가 진행되는 동안 다른 Result를 선택할 수 있지만, 성공 응답은 요청 `resultId`가 여전히 현재 선택일 때만 URL selection과 readiness UI를 연다. 선택이 바뀌었으면 생성된 visualization/원 Result cache만 갱신하고 현재 Result를 유지하며, Result 변경 시 이전 readiness target을 정리한다.

- Validation: controllable status는 `created|active`; readiness는 refresh의 `initializing|ready|error` exact status로 판단하고 `400|401|403|404|409|422`에서 중단한다. Composite field는 현재 session의 `fieldsAvailable`에서만 고르고 typed adapter가 공개 key shape를 유지한다. Undocumented resolution limit과 enum/scalar range/export body의 최종 유효성은 backend가 검증한다.
- Error state: upstream Lab 오류는 read/mutation별 panel error 또는 action toast로 표시한다. Latest HTTP 200의 `status=error`도 renderer message를 alert로 표시한다.
- Retry/recovery: refresh의 일시적 upstream 오류는 다음 3초 주기에 재시도하고, create는 uncertain reconciliation 후 사용자가 확인한다.
- Side effects: server visualization/export resource와 local selection.

`/simulation2` viewer는 이 흐름에 참여하지 않고 Result VTK content를 직접 렌더한다.
`WS /visualizations/{visualizationId}/ws`는 raw Trame text/binary relay 외의 client protocol이
명세되지 않아 URL helper/TODO 경계만 유지하며 실제 socket을 열지 않는다.

## 13. Feedback sheet

- Actor: 읽기는 인증 사용자, 관리는 `admin|kmu_cmsl`
- Entry point: `/simulation2/feedback-sheet` 또는 admin tab
- Preconditions: protected route, mutation은 권한 role

### Steps

1. form 목록을 pagination 끝까지 순회해 선택 목록을 만든다. Query 함수는 GET만 수행하며 retry/focus refetch에서 form이나 기본 column을 생성하지 않는다.
2. 선택 form의 column과 row를 조회한다. 기본 column seed는 사용자가 새 form을 명시적으로 만든 직후에만, 이미 존재하는 정규화 이름을 제외하고 실행한다.
3. 필요하면 `jobId`, `authorUserId` filter를 적용한다.
4. manager는 form/column을 생성·수정·soft delete한다.
5. 허용 role은 Job ID와 `columnId -> string` values로 row를 생성한다.
6. row 수정/삭제는 backend의 작성자 규칙을 따른다.
7. `initialJobId`가 바뀌거나 다른 sheet/action으로 전환할 때 form, 기존/신규 column, dirty row/new-row 초안을 모두 save/discard/cancel guard에 포함한다. 결정 전에는 query key와 mutation body를 기존 active Job과 source form에 고정하고, Job 전환 완료 시 가장 최근 요청 Job을 적용한다. 사용자가 Job 전환을 보류하면 현재 active Job과 요청 Job을 함께 표시하고 명시적인 재개 action을 제공하며, 부모 요청이 원래 Job으로 돌아오면 stale dialog를 닫고 초안을 유지한다.
8. dirty row의 server `updatedAt`/values 변경, server 삭제, column schema 및 form/column snapshot 변경은 초안을 덮지 않고 conflict로 표시한다. 사용자가 server snapshot 적용, local 초안 유지 또는 삭제 row를 새 응답으로 복구하는 동작을 명시적으로 선택하기 전에는 관련 저장을 차단한다. 신규 column 초안은 form identity에 귀속해 form 전환 시 다른 form으로 운반하지 않는다.
9. focus refetch에서 현재 form이 목록에서 사라지면 dirty 초안과 source form ID를 tombstone처럼 유지하고 모든 write를 차단한다. Clean form만 다음 form으로 자동 보정하며, dirty form은 사용자가 삭제 사실을 확인하고 초안을 명시적으로 버린 뒤에만 fallback form으로 이동한다.
10. form/column write 직전에는 form과 column의 fresh snapshot을, row update/delete 직전에는 해당 Job의 fresh row 목록을 읽어 편집 baseline과 비교한다. 불일치하면 write를 보내지 않고 conflict로 전환한다. Mutation 응답은 exact cache에 즉시 반영하고 column delete는 tombstone을 먼저 게시한 뒤 canonical GET으로 확인한다. API 계약에 version/ETag 조건부 쓰기가 없으므로 이 검사는 best-effort이며 GET과 mutation 사이의 동시 변경을 완전히 막으려면 backend CAS 계약이 필요하다.

- Validation: required column, 존재하는 column ID, column data type, pagination 최대 100/page.
- Empty state: form/row 없음, 선택 Job 없음.
- Error state: 400 validation, 403 role/owner, 404 soft-deleted resource.
- Retry/recovery: 목록/선택 sheet 재조회. Dirty row 충돌은 row별 server 적용/local 유지로, 삭제 충돌은 새 row 복구 또는 local 폐기로 해결한다.
- Side effects: PFM API DB의 soft delete/update.

## 14. 통합 관리자

- Actor: active admin
- Entry point: `/cmsl20043?tab=...`
- Preconditions: `GET /auth/me`가 active admin

### Steps

1. URL query를 tab/filter/page/selection state로 parse한다.
2. active tab에 필요한 TanStack Query만 enable한다. 특히 계정 요청 목록과 사용자 목록은 각각 해당 tab이 활성화될 때만 조회한다.
3. overview는 system/node 상태, requests/users/simulations 탭은 각 resource를 조회한다.
4. mutation 성공 시 canonical parent ID로 관련 query key를 invalidate/refetch한다. URL의 Job/Result/Visualization이 선택된 상위 Simulation/Result와 실제로 연결되지 않으면 선택을 지우고 read/write를 차단한다.
5. Job 목록은 active row가 있는 동안 `sync=true`로 polling한다. Detail/events는 cache-only snapshot을 사용하고 terminal 전이는 events → pre-Result Job detail → Result domain → post-Result Job detail → parent Simulation → exact Job 목록 순서로 수렴시킨다.
6. CMS/feedback tab은 기존 feature page를 embedded mode로 재사용한다.

- Validation: query의 허용 enum/page/size를 `adminUrlState.ts`가 정규화한다.
- Empty state: 각 panel이 독립 empty state를 표시한다.
- Error state: auth, query, mutation 오류를 panel/guard 수준에서 구분한다.
- Permission: UI와 backend 모두 admin 검사; node/feedback의 `kmu_cmsl` 권한이 admin 전체 권한으로 확대되지 않는다.
- Retry/recovery: 수동 refresh, active Job polling, mutation별 재시도.
- Side effects: URL replace, query invalidation, PFM resource mutation.

## 15. 문의 폼과 외부 EmailJS

- Actor: 공개 사이트 방문자
- Entry point: `/contact`
- Preconditions: 3개 `NEXT_PUBLIC_EMAILJS_*` 값 설정

### Steps

1. name, email, subject, message를 browser에서 검증한다.
2. 첫 오류 field에 focus를 이동하고 오류 summary를 표시한다.
3. 통과하면 EmailJS browser SDK `sendForm`을 직접 호출한다.
4. 성공 시 form을 reset하고 localized success message를 표시한다.
5. 실패 시 localized error message를 표시한다.

- Validation: required field와 email 형식.
- Empty state: 초기 빈 form.
- Error state: build 시 env 누락은 page import 단계 오류; runtime 전송 실패는 form alert.
- Permission: public.
- Retry/recovery: 사용자가 내용을 유지한 채 다시 제출.
- Side effects: EmailJS 외부 전송. PFM DB 변경 없음.

이 흐름은 현재 component에서 외부 SDK를 직접 호출하는 legacy 예외다. 신규 외부 연동은 client/adapter 경계로 분리한다.

## 공통 실패 처리 원칙

- validation, auth, permission, conflict, upstream, unknown 오류를 동일 메시지로 뭉개지 않는다.
- create timeout은 중복 resource 위험 때문에 read/update와 같은 자동 retry 정책을 쓰지 않는다.
- UI guard는 서버 authorization을 대체하지 않는다.
- stale async response는 selection/generation ID가 다르면 폐기한다.
- terminal backend status는 늦은 snapshot으로 non-terminal로 되돌리지 않는다.
- 외부 계약이 없는 기능은 TODO/mock 경계를 표시하고 실제 성공처럼 문서화하지 않는다.
