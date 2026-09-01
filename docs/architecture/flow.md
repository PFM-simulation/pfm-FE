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
6. 전체 CMS record/asset 목록이 필요한 query는 `cmsStableTraversal.ts`를 통해 모든 page의 `page/size/total`, page별 item 수와 ID 중복을 검증하고 첫 page를 다시 확인한다. 순회 중 목록이 바뀌면 전체 순회를 한 번만 다시 시작하며, 두 번째에도 일관된 snapshot을 만들지 못하면 부분 배열을 게시하지 않는다.
7. CMS record의 generic `data`를 page 경계에서 표시용 model로 좁힌다.
8. `/people/professor`는 `professor` page의 단일 profile을 공통 교수 표현에 전달한다. `/people/emeritus`는 `emeritus.content.profiles[]`를 배열 순서대로 명예교수 전용 wrapper에 전달하며, 교수 항목 중 `experience` 경력만 제외한다.
9. Members는 `position=Researcher`를 Postdoctoral Researcher 다음 group으로 분류하고, Alumni는 `degree=Research Professor` → `Ph.D.` → `M.S.` 순서로 비어 있지 않은 group만 표시한다. `Research Professor`의 한국어 tab/group label은 `연구교수`다.
10. Alumni의 `image_asset_ids[0]`이 있으면 대표 사진을 표시하고, 없으면 별도 빈 이미지 영역 없이 text card를 표시한다.

- Validation: CMS asset URL은 `lib/cmsUtils.ts`가 허용 경계로 정규화한다. 전체 목록 수집은 page metadata, exact item 수, 양의 safe-integer unique ID와 confirmation page가 모두 일치하고 100-page client safety cap 안에 있어야 성공한다.
- Empty state: 목록/페이지 데이터가 없으면 각 공개 화면의 empty/fallback content를 표시한다. 명예교수 목록이 비었거나 Member/Alumni에 표시 가능한 canonical record가 없으면 localized empty 안내를 표시하고, 개별 빈 category는 숨긴다.
- Error state: 조회 실패를 loading과 구분하고 기존 static shell을 유지한다. People 화면은 localized 독립 오류 상태를 표시한다.
- Permission: public CMS read에는 bearer token을 보내지 않는다.
- Retry/recovery: mutable CMS query는 stale time 0과 window-focus revalidation을 사용한다. Pagination consistency mismatch는 adapter 내부에서 한 번만 전체 재순회하고, `CMS_PAGINATION_INCOMPLETE` 뒤에는 bounded 전체 목록 query의 focus/reconnect/remount 자동 순회를 중단해 기존 snapshot을 유지한 채 오류 화면의 명시적 재조회만 제공한다.
- Side effects: language 선택은 `app-language` localStorage와 `<html lang>`에 반영한다.
- Related API: `GET /api/v1/cms/{resourceName}`, `GET /api/v1/cms/{resourceName}/{contentId}`, `GET /api/v1/cms/pages`, `GET /api/v1/cms/pages/{pageKey}`, CMS asset content
- Persistence: PFM API DB

## 2. 로그인, token refresh, logout

- Actor: PFM 사용자
- Entry point: `/pfm_chat/login`
- Preconditions: 승인된 계정; 보호 기능은 이메일 인증 완료 필요

### Steps

1. 사용자가 login ID와 password를 제출한다. Component는 API dispatch 전에 ref operation을 확보해 같은 render tick의 중복 로그인을 차단한다.
2. `lib/auth.ts`가 `POST /api/v1/auth/login`을 호출한다.
3. 성공 응답의 access/refresh token을 현재 탭 `sessionStorage`에 저장한다.
4. JWT `exp`가 있으면 만료 60초 전 refresh timer를 예약한다.
5. `lib/authRedirect.ts`가 `next` query를 검증해 안전한 내부 경로이면 그 경로로, 아니면 `/simulation2`로 이동한다.
6. 보호 요청은 bearer token을 첨부하고 `X-New-Access-Token`을 수신하면 access token을 교체한다.
7. 401이면 refresh를 single-flight로 실행한 뒤 원 요청을 한 번 재시도한다.
8. `useEmailVerificationFlow`는 이메일 미인증 계정의 코드 발송/확인을 하나의 ref 기반 operation으로 직렬화한다. Dialog를 닫거나 다른 미인증 계정으로 로그인하면 generation과 계정/email identity를 무효화해 이전 success/error/focus/redirect callback이 새 dialog에 반영되지 않게 한다.
9. logout은 진행 중인 인증·HTTP 요청을 abort하고 refresh token 폐기를 best-effort로 요청한다. 실행 중인 Simulation/Job에는 취소 요청을 보내지 않는다. 인증 요청 성공 여부와 무관하게 local token/refresh timer를 제거한다. 현재 내부 path/query/hash가 안전하면 login `next`에 보존해 재로그인 후 같은 session으로 돌아오고, active Job snapshot이 있으면 HTTP monitor를 다시 시작해 재연결 안내를 표시한다.

- Validation: 빈 credential과 form mode별 필수 field는 Login page가 먼저 확인하고 서버가 최종 검증한다.
- Empty state: token이 없으면 login form을 그대로 표시한다.
- Error state: 401 credential 오류, 403 inactive, email verification 필요 등을 구분해 표시한다.
- Permission: refresh/login은 public; logout/me는 bearer 인증.
- Retry/recovery: refresh timeout은 10초, logout revoke는 3초다. 확정된 인증 거부/권한 회수 뒤 보호 route는 guard가 login으로 이동하지만 공개 CMS route는 현재 화면을 유지하고 익명 query로 재검증한다. 일시적 전송/서버 오류는 token을 지우지 않고 30초 간격으로 재시도한다. 이메일 인증 dialog를 닫은 뒤 완료된 이전 요청은 사용자 상태나 이동을 재개하지 않는다.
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
5. anonymous이거나 email verification이 필요해 기본 login 경로로 이동할 때는 현재의 안전한 내부 `pathname + search + hash`를 `next`로 보존한다.
6. 조건을 만족할 때만 child에 typed `AuthUser`를 전달한다.

- Validation: UI 조건은 visibility용이며 API 서버 권한 검사가 최종이다.
- Error state: anonymous redirect, forbidden UI, 전송 오류와 재시도 UI를 구분한다.
- Retry/recovery: `/auth/me`는 10초 timeout과 자동/수동 재시도, window focus revalidation을 사용한다. 일시적 오류는 기존 인증 snapshot을 제거하지 않는다.
- Side effects: 확정된 auth session 상실 시 token, Query cache와 사용자 귀속 draft를 원자적으로 정리한다.
- Related API: `GET /api/v1/auth/me`

## 4. Chat session 생성과 메시지 기반 simulation draft

- Actor: verified PFM 사용자
- Entry point: `/simulation2?session={sessionId}` 또는 새 session dialog
- Preconditions: 보호 route 통과
- Status presentation: 선택된 linked Simulation의 API status snapshot은 Sidebar session 행과 Results 최상위 tab label 옆의 동일한 색상 dot에 함께 반영하며, 별도 status 요청이나 추론 상태를 만들지 않는다.

### Steps

1. `ChatSessionEntryGate`는 URL session이 없으면 session 생성/선택 UI를 연다.
2. 사용자가 title을 입력하면 `POST /chat-sessions`로 session을 생성한다.
3. URL의 `session` query와 현재 selection을 새 session ID로 맞춘다.
4. session 선택 시 session detail, messages와 linked simulation을 fresh request로 조회한다. URL session을 workflow로 복원하는 초기 hydration은 session/simulation 목록 invalidation을 발생시키지 않는다. 복원 generation과 session별 message mutation revision이 모두 최신인 응답만 게시하며, 빠른 A → B → A 선택에서도 이전 GET snapshot을 재사용하지 않는다. Messages는 session detail에 포함되지 않는 별도 server resource이므로 message GET이 성공하면 함께 시작한 detail 요청의 완료를 기다리지 않고 snapshot을 즉시 독립 적용한다. Detail 조회가 이후 실패해도 이미 성공한 message snapshot을 폐기하지 않는다. 기존 session의 composer는 첫 authoritative message snapshot이 성공하기 전까지 잠근다. 따라서 이력 조회 실패 뒤 과거와 같은 문구를 전송해 과거 row를 새 전송 성공으로 오인하지 않는다. 새로 생성되어 message가 없음이 확정된 session만 별도 GET 없이 즉시 history-ready로 취급한다. 이 사실은 현재 탭의 60초 one-shot `sessionStorage` marker로 URL 전환까지만 전달하고 첫 복원에서 소비한다. API의 `status=pending` user message는 세션 전환과 10분 timeout 경과 후에도 `deliveryStatus=sent`와 assistant 응답 대기 UI를 복원한다. 이 표시는 현재 message snapshot, 마지막으로 확인한 session별 server pending 집합 또는 local sending operation에서 파생하며, 실제 POST가 진행 중인 optimistic message만 `deliveryStatus=sending`이다. Timeout 전에는 composer도 잠근다. Pending session은 첫 authoritative history가 준비되는 즉시, URL 복원이 계속 중이어도 session/simulation detail과 분리된 message 전용 sequence로 3초 간격 GET을 계속한다. 서버 terminal 상태가 확인되면 message polling을 끝낸 다음 session과 linked simulation을 한 번 갱신한다. 복원이 아직 진행 중이면 related-resource refresh는 복원 완료 직후 수행한다. 따라서 detail 요청이 지연되거나 멈춰도 후속 assistant message 조회는 중단되지 않는다. 10분 이상 같은 pending이 남으면 backend의 “다음 POST에서 stale pending 정리” 계약에 진입할 수 있도록 준비 문구와 `sent` 상태는 유지한 채 composer 잠금만 해제하고 timeout 안내를 표시한다. Authoritative GET에서 pending을 확인한 session은 다른 session으로 이동해도 rename/delete만 잠그고 selection은 허용하며, 다시 조회한 terminal snapshot에서 잠금을 해제한다. Chat scroll 위치와 title/delete 편집 상태는 session identity가 바뀔 때 초기화해 이전 session의 UI 상태가 새 session에 누수되지 않게 한다. Simulation inventory는 mutable `updatedAt DESC` offset page를 ID 중복과 `total` 변화 없이 끝까지 읽은 pass만 게시하고, 이동한 row가 page 경계에서 빠지면 최대 3회 전체 순회를 다시 시작한다. 불완전 pass는 기존 화면 snapshot을 덮지 않는다. Sidebar의 새로고침·새 세션 control 아래에 있는 `status` 색상 dropdown을 선택하면 같은 status query를 모든 Simulation page에 적용하고, 그 응답 순서대로 현재 Chat Session page에서 연결된 session만 표시한다. `all`은 status query를 생략하며 filter 변경은 server resource나 browser storage를 수정하지 않는다. Job 복원은 Job 목록 hook의 같은 simulation snapshot을 기다려 active/uncertain Job을 판정하므로 별도 Job 목록 요청을 만들지 않으며, linked simulation이 `queued|running`이면 초기 Result 목록 조회도 생략한다.

   Linked Simulation의 identity와 parameter snapshot은 Job 목록 조회를 시작하기 위해 먼저 내부 workflow에 연결하지만, 실행 `stage`와 오류는 이 중간 Simulation snapshot에서 사용자에게 확정해 보이지 않는다. `useSimulationJobResults`의 같은 Simulation Job snapshot이 준비되면 active Job을 우선하고, active Job이 없으면 최신 terminal Job을 기준으로 `jobId`, `jobStatus`, `stage`, `currentStep`, 오류를 한 번에 반영한다. Job이 하나도 없을 때만 Simulation status를 fallback으로 사용한다. Job 목록 조회가 실패하면 Simulation status로 실행 결과를 추측하지 않고 workflow snapshot 복원 오류를 표시하며, 실행·파라미터 mutation은 명시적 새로고침으로 Job snapshot이 확인될 때까지 차단한다.
5. chat input은 session별 `sessionStorage` draft로 저장한다.
6. 메시지 전송 시 ref 기반 동기 lock으로 같은 render tick의 Enter/click 중복 진입을 막고 optimistic UI message를 `sending`으로 표시한 뒤 `POST /messages`의 `202 Accepted`를 최대 30초 동안 기다린다. Worker 처리 완료는 POST 연결을 유지하지 않고 GET polling으로 관찰하며, 10분은 server pending의 stale 판정 기준으로만 사용한다. 전송 작업은 `{sessionId, clientMessageId}` identity와 phase(`sending|pending|uncertain|failed`)로 추적한다. 사용자가 다른 session으로 이동해도 원 session의 작업을 완료 처리하거나 취소하지 않으며, session 생성 도중 이동한 경우에도 생성된 session에 원 message 전송을 계속하고 오류 시 그 session draft를 복구한다.
7. `202` response의 user/assistant message를 한 번의 state update로 server ID/시간에 맞춰 원자적으로 병합하고, 수락된 message가 갱신한 정렬/마지막 message metadata를 반영하도록 session 목록을 한 번 갱신한다. Pending은 message resource만 즉시 한 번 호출한 뒤 완료된 요청 기준 3초 간격으로 순차 조회해 Worker가 저장한 terminal user/assistant message와 각 `status`를 화면에 반영한다. GET/POST message의 `status` 누락, `null`, 빈 문자열과 미지원 값은 추론하지 않고 계약 오류로 처리한다. Assistant deduplication은 content가 아니라 server message ID를 사용하므로 같은 문구의 서로 다른 응답을 숨기지 않는다. Pending polling이나 workbench refresh에서 새 server user message가 먼저 확인되면, 기존 server ID에 없던 message와 같은 내용의 local `sending` message를 client ID 기준으로 일대일 조정해 서버 ID를 가진 message 하나만 남긴다. 서버 row가 확인되는 즉시 transport는 `sent`로 전환하고, LLM 진행 여부는 독립적인 `processingStatus=pending`으로 유지한다. 이미 표시된 과거 server message는 동일 문구여도 local message와 합치지 않는다. Timeout된 과거 pending을 정리하기 위해 보낸 다음 POST가 수락되면 message history를 한 번 fresh 조회해 과거 row의 server `failed` 전환도 즉시 반영한다. Message mutation 전에 시작한 refresh, 이전 session generation 또는 더 오래된 message refresh sequence의 결과는 버린다. Stale POST 성공 응답과 그 callback의 reconciliation GET은 operation/draft 소유권만 조정하고 UI message snapshot을 직접 게시하지 않으며, 현재 session이면 진행 중인 restore가 끝난 뒤 fresh workbench refresh를 요청한다. Authoritative row가 해당 local operation을 확인하면 아직 그 operation이 소유한 동일-content draft도 함께 제거한다. POST 오류 시에는 history GET을 기다리기 전에 owner가 일치하는 원 session draft를 먼저 보존해 중간 session 전환·reload에도 원문을 잃지 않는다. POST 결과가 불확실하면 authoritative history를 조회해 stored message와 조정한다. 성공한 fresh 조회에서 새 row가 3회 연속 관찰되지 않을 때만 local delivery를 `failed`로 전환하며, GET 오류는 POST 미반영 증거로 사용하지 않고 `uncertain`을 유지한다.
8. `simulationDraft.draftUpdateAllowed=true`이면 linked simulation을 다시 조회해 parameter/executable/missing-field 상태를 반영하고 input preview refresh key를 증가시킨다. 이 canonical draft 변경 또는 연결 simulation identity/status의 실제 변경이 있을 때만 simulation 목록을 한 번 갱신한다. 최신 canonical parameter 반영과 같은 렌더에서 `POST /simulation-input-previews`를 다시 호출해 `AA_PFM_input.TXT` 원문을 교체한다. 이 draft 반영 단계에서는 아직 결과가 필요하지 않으므로 simulation result 목록을 조회하지 않는다.
9. 전송 성공 시 해당 session chat input draft를 지운다.
10. Chat panel은 사용자가 보낸 message, API 서버가 반환한 assistant message와 assistant 응답 대기만 표시한다. Workflow 오류·완료·parameter 검토 안내를 assistant message로 합성하지 않는다. Parameter 검토·수정은 Parameters tab, 새 simulation 실행은 workbench toolbar와 Parameters tab에서만 제공한다. 우측 `ChatContextPanel`에는 simulation 진행 상태와 렌더링된 `AA_PFM_input.TXT` 읽기 전용 미리보기만 VS Code Explorer형 평면 disclosure section으로 표시하며 Chat과 Parameters tab이 같은 panel instance를 공유한다. 중앙·좌측 제어와 중복되는 결과 실행 작업은 표시하지 않는다. Simulation/Job UUID는 기본 비노출이며 비버튼 `i` 아이콘에 pointer를 올리거나 keyboard focus를 둔 동안 간단한 미리보기 tooltip으로 표시한다. Section을 닫아도 내부 상태는 mount 상태로 유지되고 API 동작은 발생하지 않는다.
11. Job이 `submitted|pending|running`인 동안에도 Chat composer와 예시 prompt를 사용할 수 있다. 빈 채팅 화면의 예시 prompt 버튼은 `… 실험 준비해줘.` 형태의 문구를 표시하며, 클릭하면 표시된 문자열 전체를 그대로 user message로 전송한다. Chat 입력은 현재 LLM message 요청이 처리 중일 때만 잠기며 Job monitor의 loading 상태는 채팅을 비활성화하지 않는다. LLM 응답이 `draftUpdateAllowed=false`인 경우 active Job의 stage, current step과 error 상태를 유지한다.
12. session 삭제 dialog는 기본 `soft` 표시 삭제와 `hard` 영구 삭제의 영향을 분리해 보여준다. `soft`는 별도 문구 없이 확인하고, 하위 DB/Lab 데이터를 지우는 `hard`는 exact `영구 삭제` 입력 뒤에만 활성화한다. 복구/휴지통 API가 없으므로 표시 삭제 뒤 복구 기능은 노출하지 않는다.
13. 삭제를 확인하면 dialog를 즉시 닫고 현재 목록의 session과 total을 먼저 제거한 뒤 `DELETE /chat-sessions/{sessionId}?deletionType={soft|hard}`를 백그라운드에서 수행한다. Frontend는 upstream 기본값 `hard`에 의존하지 않고 query를 항상 명시하며 요청 방식과 응답 `soft_deleted|deleted`가 일치하지 않으면 계약 오류로 처리한다.
14. 삭제 성공 시 현재 page를 서버 목록과 재동기화하고 active session이면 workflow와 URL을 초기화한다. 두 방식 모두 일반 API에서 세션을 다시 읽을 수 없으므로 client message operation과 browser draft를 정리한다. 하위 Simulation/Job 목록은 실제 삭제 건수가 있는 `hard` 성공에서만 갱신한다. 실패나 timeout이면 목록을 다시 조회해 실제 server 상태를 확인하고, 남아 있는 session을 복구한 뒤 오류를 표시한다.
15. 좌측 sidebar의 `한번에 삭제하기`는 sidebar 검색/page와 분리된 modal 전용 session page를 연다. 사용자는 checkbox로 여러 page의 session을 선택할 수 있고 진행 중인 message 요청 또는 URL session 복원으로 잠긴 session은 선택할 수 없다. 외부 변경으로 요청 page가 사라진 경우 응답의 `total`을 기준으로 실제 마지막 page를 다시 읽고, 실패한 page 조회의 retry는 마지막으로 요청한 page를 유지한다.
16. 첫 modal에서 삭제 후보를 확정하면 두 번째 확인 modal이 선택한 session 제목과 짧은 UUID를 다시 표시하고 선택 집합 전체에 적용할 `soft|hard` 방식을 고른다. `soft`는 일반 확인으로 실행하고 `hard`만 exact `영구 삭제` 입력을 요구한다. 한 번의 실행에서 session별 삭제 방식을 섞지 않는다.
17. Bulk application hook은 별도 bulk endpoint를 추측하지 않고 확인된 단건 `DELETE /chat-sessions/{sessionId}`를 선택 session마다 한 번씩 순차 호출하며 동일한 `deletionType`을 항상 전달한다. 병렬 호출과 자동 retry를 하지 않으며, 현재 선택 session은 목록의 마지막에 처리한다.
18. 모든 호출이 끝나면 삭제 방식과 session별 성공·정규화된 실패를 집계한다. 성공 session의 message operation, chat draft와 알려진 linked simulation의 parameter/recent-file/uncertain-create 상태를 정리하고 session 목록은 한 번, `hard` 응답에 삭제된 simulation이 있으면 simulation 목록도 한 번만 갱신한다. 현재 session은 실제 삭제 성공 목록에 있을 때만 workflow와 URL을 초기화한다.
19. 일부 session이 `hard`의 `409`, upstream 오류 또는 다른 이유로 실패해도 다른 선택 session의 처리를 되돌리지 않는다. 성공한 항목은 선택에서 제거하고 실패한 session과 사유 및 삭제 방식을 확인 modal에 유지한다. 사용자가 방식을 바꾸거나 실패 항목을 다시 요청하려면 명시적으로 다시 확인해야 한다.
20. Assistant message의 LIKE/DISLIKE는 `{sessionId, messageId}`별 ref operation을 먼저 확보한 뒤 PUT한다. 같은 render tick의 반복 조작을 한 요청으로 제한하고, message/session identity가 바뀐 뒤 도착한 응답은 현재 선택을 덮지 않는다.

- Validation: message content는 non-empty이고 message `status`는 `pending|completed|failed` 중 하나여야 한다. stale outgoing sequence/selection/refresh 응답은 현재 화면을 덮지 않는다.
- Empty state: message가 없으면 example prompt와 안내를 표시한다.
- Error state: 전달 여부를 authoritative history로 확인하지 못한 local message는 제한된 재확인 뒤 `failed`와 오류 내용을 보존하여 재입력 가능하게 한다. 서버에 저장된 `status=failed`는 전달 성공(`sent`)과 별도의 챗봇 처리 실패 안내로 표시한다. 단건 삭제 실패는 낙관적으로 숨긴 session을 server 목록 조회로 reconciliation한다. 다중 삭제는 삭제 방식과 성공·실패를 session별로 분리하고 실패 목록을 modal에 유지한다.
- Permission: session owner 또는 admin의 backend 규칙을 따른다.
- Retry/recovery: 전송 timeout/network 오류는 즉시 성공·실패로 추측하지 않고 session history와 조정한다. linked simulation 조회 404는 session 관계를 한 번 다시 읽어 전환 중인 새 link이면 fresh restore를 수행한다. 확정 실패 message는 draft로 복원해 사용자가 재전송할 수 있다. Session DELETE는 `soft`의 멱등성 여부와 관계없이 자동 retry하지 않으며 다중 삭제 실패 항목도 사용자의 모드 확인 없이는 다시 호출하지 않는다.
- Side effects: 수락된 AI message는 session 목록을 한 번 갱신하고, 실제 simulation 변경이 있으면 simulation 목록도 한 번 갱신한다. Create/rename/delete mutation owner도 영향받은 목록을 각각 한 번만 갱신하며 낙관적 session 목록과 URL selection을 반영한다. 다중 삭제도 성공 건수와 무관하게 각 영향 목록을 aggregate 완료 시 한 번만 갱신한다. 초기 hydration은 목록 refresh side effect가 아니다.
- Related API: chat session CRUD, messages, message feedback, simulation detail
- Persistence: PFM API DB + browser chat draft

## 5. 수동 simulation parameter 작성과 저장

- Actor: verified PFM 사용자
- Entry point: `/simulation2` Parameters tab
- Preconditions: 현재 Job status가 `running`이 아니거나 Job이 없음. Simulation status와 과거 Job 이력은 parameter 편집 잠금 조건이 아님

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
   current dictionary ordered `inputName`, required exact `actualInputName`, nullable label과
   exact runtime literal을 직접 보존한다. 선택 template 또는 같은 version의 live dictionary와
   version·순서·canonical/runtime identity를 대조하되 runtime 철자를 재생성하지 않으며,
   하나라도 다르면 import를 중단한다. 원본 파일 content는 browser storage나 workflow state에
   저장하지 않는다.
6. 파일 변환은 template, alloy family, TDB, MPI를 추정하지 않는다. 사용자는 저장 전에 지원되는 input template을 선택하며, UI는 `unmappedInputNames`를 별도로 표시하고 parameter key로 사용하지 않는다.
7. 사용자가 alloy type, template와 parameter 값을 검토·편집한다. Parameters 화면은 외곽 card와 고정 max-width 없이 main stage 전체 폭을 사용하며, category tablist를 메인 Parameters content 왼쪽의 형제 navigation rail로 두고 오른쪽에 공통 설정과 선택 category 본문을 표시한다. Desktop rail은 Map/DOM 순서를 유지한 2열 grid로 항목을 균등 배치한다. 각 행은 trigger 내용이 들어갈 최소 높이를 가지며 rail 높이가 부족하면 rail 내부만 세로로 scroll해 인접 trigger나 오른쪽 content를 침범하지 않는다. 767px 이하 compact 화면에서는 tablist를 본문 위의 한 행 가로 scroll로 전환한다. UI는 field 목록을 고정하지 않고 API ordered `parameters[]` 전체로 12-category Map을 매번 다시 만든다. 비어 있지 않은 category는 Map 순서로 놓고 첫 유효 category를 기본 선택한다. Compact tablist 위에서 수직 우세 wheel의 `deltaY`를 가로 이동량으로 변환하고, 수평 우세 `deltaX`는 browser native 가로 scroll에 맡긴다. 해당 방향으로 더 이동할 수 있을 때만 기본 event를 막고, 가로 경계에서는 event를 소비하지 않아 같은 수직 wheel 입력이 page scroll로 전달된다. 탭 전환은 편집값을 유지하고 API side effect를 만들지 않으며, 선택 category가 template/API 갱신으로 사라지면 첫 유효 category로 전환한다. Backend validation field가 있는 category는 해당 탭에 검토 표시를 제공한다. 가능한 상 계산을 시작한 category에 사용자가 계속 머물러 있으면 완료 후 Phase 탭으로 전환해 결과를 표시하고, 계산 버튼이 focus를 소유했다면 Phase 탭 trigger로 focus를 이어간다. 백엔드에서 항목이 추가·삭제되면 category field count와 입력 UI가 함께 갱신되며, 새 family는 미분류에서도 누락 없이 표시한다. Phase family의 `NPHAT`는 canonical editor state와 요청에만 유지하고 입력 UI에서는 숨긴다. comma로 입력한 `PH*` 값 중 공백이 아닌 항목은 current dictionary가 제공한 ordered Phase 행에만 순서대로 반영하고 그 개수를 `NPHAT`에 자동 반영한다. Dictionary에 없는 `PH*` identity나 `actualInputName`은 동적으로 생성하지 않으며 입력값이 제공된 행 수보다 많으면 초과값을 요청에 포함하지 않는다. `MATRIX`와 `PRIMARY`는 Phase 카테고리에 계속 표시한다. 현재 Job status가 정확히 `running`인 동안만 parameter 입력·파일 가져오기·재계산·저장을 잠그며, Job이 없거나 `submitted|pending|completed|failed|cancelled`이면 과거 Job 이력과 관계없이 편집할 수 있다. 파라미터 저장 버튼은 scrollable editor 본문이 아니라 고정 하단 action bar에 배치하며, 저장 validation과 잠금 사유도 같은 bar에서 연결한다.
8. 편집값은 simulation ID 또는 new-manual key로 현재 탭의 `sessionStorage`에 저장한다.
9. 저장 시 값 형식, weight fraction, LIQUID matrix 조건, canonical `inputName`과 exact
   runtime `actualInputName`을 포함한 request body를 검증한다.
10. 저장 owner는 request dispatch 전에 in-flight token을 확보하고 현재 token이 있는 동안 후속 저장 action을 무시한다. 이 lock은 render state 반영 전의 빠른 반복 입력도 막는다. Template runtime metadata의 성공과 오류도 시작 session generation이 현재 owner일 때만 게시한다.
11. simulation이 없으면 먼저 `POST /simulations`로 생성한 뒤 `PUT /simulations/{id}/parameters`를 호출한다.
12. 성공 response의 canonical snapshot으로 applied state를 교체하고 draft/recent file을 정리한다. 완료 시 자신이 현재 token owner일 때만 lock을 해제한다.
13. 409이면 simulation과 active Job을 다시 조회해 실제 상태를 reconciliation한다.
14. 과거 Job 이력은 parameter 변경을 막지 않는다. 현재 Job status가 `running`이면 편집 control을 잠그고, 다른 status 또는 Job 없음이 확인되면 같은 simulation의 parameter를 다시 편집·저장한다. Chat session과 simulation의 1:1 연결은 유지하며 후속 실행은 같은 simulation 아래에 Job만 추가한다.
15. 저장 성공 후 canonical parameter, 선택 template와 현재 TDB를 `POST /simulation-input-previews`에 보내 실제 `AA_PFM_input.TXT`를 렌더링한다. Parameters 본문 하단에는 이 미리보기를 중복 표시하지 않고, 우측 `ChatContextPanel`의 독립 입력 미리보기 disclosure에만 원문과 header 전체보기·복사·download action을 표시한다. 전체보기는 같은 원문을 별도 API 호출 없이 viewport 크기의 읽기 전용 modal로 확대하고, focus trap·Escape/overlay 닫기·trigger focus 복귀를 제공한다. Sidebar와 modal은 accessibility tree와 복사 action에 포함되지 않는 줄 번호 gutter 및 구문 강조를 공유한다. 원본 개행과 공백은 두 영역에서 유지하고 긴 한 줄은 각 표시 영역 폭 안에서 자동 개행해 가로 스크롤 없이 읽을 수 있게 한다. 복사와 다운로드는 server renderer가 반환한 원문만 사용하며 줄 번호나 구문 표시 metadata를 포함하지 않는다. Endpoint·staging 같은 구현 안내는 노출하지 않는다. Canonical parameter, simulation title, TDB 또는 executable 조건이 바뀔 때만 다시 렌더링하며, 전역 loading이나 Simulation 실행 status 변화만으로 같은 요청을 반복하지 않는다.
16. 미리보기는 Job, staging directory 또는 server file을 만들지 않는다. 편집이나 TDB 변경 즉시 이전 원문을 무효화한다. `useHistoricalJobInputSelection`은 대화상자의 한 open generation에 Job 목록·선택·미리보기·import를 함께 귀속해 닫힌·재조회 후 도착한 stale completion을 폐기한다. 선택한 Job의 `/jobs/{jobId}/input` payload도 현재 import operation과 open generation이 모두 일치할 때만 반영하며 Import 중에는 선택 Job과 control을 잠근다. Historical `/jobs/{jobId}/input`은 Result Overview의 실행 파라미터 미리보기에도 사용하고, 기존 `/simulations/{id}/input-preview` JSON snapshot은 관리자 화면에만 남긴다.

- Validation: UTF-8 파일명/content, parameter identity/version, numeric literal, template version, backend validation.
- Empty state: template 미선택 또는 blank template은 저장 가능한 필드가 준비될 때까지 실행을 차단한다.
- Error state: 파일 변환·미리보기 422/502/503과 미매핑 입력명을 각 영역에 표시하고, 저장 validation은 field details, conflict는 dialog와 current server snapshot을 표시한다. 파라미터 저장 click, request-body 생성, simulation 확보, PUT dispatch/response 단계는 runtime literal을 기록하지 않는 `ParameterSave` console 진단과 구체적인 error code를 남기며 `Unknown error`를 사용자 오류 원인으로 사용하지 않는다. 저장·실행을 포함한 workbench action 오류는 우측 ContextPanel 내부에 중복 표시하지 않고 viewport 우측 하단의 닫을 수 있는 독립 팝업으로 표시한다. 팝업은 최대 `min(26rem, 50dvh)` 높이를 사용하고 제목·닫기 action을 노출한 채 긴 메시지와 상세 정보만 내부에서 scroll한다.
- Permission: resource owner/admin backend 규칙.
- Retry/recovery: direct PUT의 409는 blind retry하지 않고 현재 Simulation과 Job을 다시 조회한다. 확인된 현재 Job이 `running`이면 편집을 잠그고, Job이 없거나 다른 status이면 같은 simulation에서 draft를 유지해 사용자가 다시 저장할 수 있게 한다. 새 simulation/session을 자동 생성하지 않는다.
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
9. 현재 chat session의 `linkedSimulationId`와 실행 대상 simulation ID가 같은지 확인한다.
10. `POST /simulations/{id}/jobs`를 title, optional description, MPI nodes, TDB override로 호출한다. 새 chat session이나 simulation은 생성하지 않는다.
11. 성공 시 Job ID/status를 workflow에 반영하고 monitor를 시작한다. 제출 직후에는 결과 목록을 조회하지 않고 terminal Job을 확인한 monitor가 결과 availability를 조회한다. `submitted|pending|running` 동안 모든 Run 진입점은 비활성 상태를 유지하고 terminal Job을 확인한 뒤에만 다시 활성화한다.

- Validation: title 1~200자, active Job 차단, canonical contract, preview 일치, 선택 TDB/MPI는 제출 시점 옵션.
- Empty state: input preview나 simulation ID가 없으면 review/submit을 차단한다.
- Error state: 409는 blind retry하지 않고 simulation/Job을 재조회한다. 422의 원본 위치가 `body.parameters` 하위인 경우에만 parameter 편집 상태로 돌아가며, 그 밖의 Job body 형식 오류는 실행 요청 실패로 표시한다.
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

## 8. Job HTTP polling monitor

- Actor: simulation 사용자/admin
- Entry point: Job 제출 성공 또는 active Job 선택
- Preconditions: Job ID, simulation ID, 인증된 HTTP session

### Steps

1. 새 generation token을 만들어 이전 monitor 응답을 무효화한다.
2. 즉시 `GET /jobs/{jobId}/events?sync=true`를 호출하고 완료 후 `GET /jobs/{jobId}?sync=false`를 호출해 canonical snapshot을 만든다.
3. Job이 `submitted|pending|running`이면 3초 interval tick으로 같은 순서를 반복한다. 이전 snapshot이 진행 중인 tick과 같은 generation의 추가 refresh 신호는 trailing snapshot 한 번으로 합쳐 HTTP 요청을 중첩하지 않는다.
4. Job이 terminal일 때만 공유 Job/Result 목록 owner와 최종 simulation status를 갱신한다. Result availability는 같은 Result 목록 snapshot에서 현재 `jobId`에 속한 completed Result로 판정하며 Sidebar, Result 표와 workflow가 별도 Result 목록 요청을 만들지 않는다. Terminal/cancel mutation 전에 시작한 목록 GET이 남아 있으면 완료를 기다린 뒤 fresh read를 한 번만 실행해 stale snapshot 재사용을 막고, 동일 transition key의 동시 consumer는 그 요청을 공유한다. Active Job에서는 Job detail을 상태 source로 사용해 Result 목록과 최종 simulation status 조회를 생략한다. 최종 Simulation status 변경에 따른 sidebar simulation 목록 갱신은 단일 owner가 한 번만 수행한다.
5. 응답을 반영하기 직전에도 generation과 Job/simulation identity가 현재 값인지 확인하며, 이전 Job 응답은 같은 simulation의 새 Job 상태도 덮지 못한다.
6. 모든 terminal Job은 events `sync=true` → Job detail `sync=false` → Result domain → Job detail 재확인 → parent simulation → 현재 simulation의 Job 목록 순서의 최종 수렴을 완료할 때까지 3초부터 최대 30초까지 backoff하며 순차 확인한다. Job 목록은 exact `jobId`가 같은 terminal status로 반영된 경우에만 성공 처리하며 실패하거나 아직 active snapshot이면 다음 bounded retry에서 fresh read한다. `completed`는 여기에 현재 Job의 Result record materialization까지 성공 조건으로 요구한다. 중첩 요청은 만들지 않고 최대 8회 또는 180초에서 자동 확인을 중단하며, workbench 새로고침/visible focus에서 GET-only 확인 구간을 다시 연다. Sidebar의 현재 Simulation summary는 목록 replica보다 canonical detail status/title을 우선한다.
7. 최종 수렴이 성공하면 terminal correction과 Result/Simulation 목록을 함께 반영한다. `failed|cancelled`도 Result domain 또는 parent Simulation 갱신이 실패한 채 monitor를 종료하지 않는다.
8. 종료 조건 충족 시 polling/convergence timer와 monitor token을 정리한다.
9. Canonical HTTP snapshot에서 확인한 현재 status와 최근 event는 chat message stream이 아니라 우측 `ChatContextPanel`의 진행 disclosure에 표시한다. Job/Simulation이 terminal `failed`면 upstream 실패 로그 상세를 노출하지 않고 `simulation failed`라는 요약만 표시하며, 범용 action error alert는 띄우지 않는다. Disclosure가 접혀도 monitor와 workflow 상태는 유지한다. Backend progress 값은 workflow 상태로 유지하되 퍼센트 UI로 표시하지 않는다.
10. workbench가 visible focus를 되찾으면 1.5초 중복 방지 구간 안에서 session/simulation 목록, 현재 session detail/messages와 연결 simulation/Job/Result를 GET-only로 재검증한다. Session 목록은 현재 pagination page를 유지한 채 같은 page를 재조회하며, session을 펼쳐 Job 목록을 조회하거나 session/simulation 관계를 재검증하는 동작도 page를 1로 되돌리지 않는다. 닫힌 Job log panel은 이 focus refresh로 열거나 조회하지 않으며, 열린 panel은 active Job일 때 자체 3초 completion-based section polling을 유지한다.
11. Sidebar에서 펼친 비현재 Simulation의 Job 목록은 Lab 동기화 조회를 사용하고, 이어서 exact Simulation detail을 읽은 뒤에만 자식 Job과 부모 Simulation snapshot을 함께 게시한다. Detail 응답보다 최신 `updatedAt`의 inventory snapshot이 이미 있으면 늦은 detail은 버린다. Active Job이 있으면 각 요청 완료 5초 뒤 다음 조회를 예약한다. Terminal 보정 중 한 요청만 실패해도 최대 8회까지 같은 completion-based 재시도를 유지하고, 성공한 terminal/collapse/unmount에서는 중단한다. 다시 펼칠 때와 visible focus에서는 재시도 구간을 초기화하고 강제 fresh read한다.
12. 피드백 기능을 사용할 수 있는 사용자가 terminal Job을 선택하거나 terminal 전이를 확인하면 피드백 팝업을 열기 전에 현재 로그인 세션의 `localStorage` 억제 목록에서 exact `jobId`를 확인한다. 사용자가 `나중에`를 누르면 해당 Job ID를 기록해 같은 로그인 세션에서 다시 선택해도 팝업을 열지 않는다. `Sheet 열기`는 억제 기록을 만들지 않으며 새 로그인 세션은 새 session marker를 사용한다.

- Validation: terminal 상태 역행 차단, current generation과 Job/Simulation identity 일치.
- Empty state: event 목록이 없어도 Job detail을 상태 source로 사용한다.
- Error state: events 실패는 monitor를 중단하지 않는다; detail 3회 연속 실패 후 retry 안내를 표시한다. 이 transport/polling 오류는 terminal `failed` 실행 결과와 분리해 기존 오류 UI를 유지한다.
- Permission: 모든 polling snapshot은 same-origin 인증 proxy를 사용한다. Token은 URL, 오류 UI 또는 로그에 남기지 않는다.
- Retry/recovery: active polling은 일시 오류 뒤 다음 3초 주기에 계속하며 공유 Job/Result snapshot과 순차 확인으로 동일 snapshot 중복 요청을 막는다.
- Side effects: workflow progress/status/events/result, list refresh와 사용자가 선택한 Job별 feedback prompt deferral.
- Related API: Job events/detail, simulation results/detail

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
- Entry point: Result Explorer 또는 completed Job의 Visualization 하위 탭
- Preconditions: completed result와 field catalog
- Navigation: 개요/시각화 2차 tablist는 최상위 inset rail보다 한 단계 밝은 surface에 올라가며, 활성 1차 탭은 이 2차 rail로 이어지고 활성 2차 탭은 흰 하위 Result page와 같은 surface와 곡면으로 연결된다.

### Steps

1. 공유 simulation Result 목록 snapshot에서 completed Result 후보를 구성한다. Visualization selector는 명시 선택, 현재 viewer source, Result Explorer 선택, 최신 visualizable Result 순으로 기본값을 정한다. Action은 viewer가 닫혀 있으면 선택 Result를 열고, 열려 있으면 현재 viewer를 닫는 toggle로 동작한다. Dropdown 변경만으로 현재 viewer source나 Result Explorer 선택은 바뀌지 않으며, 다른 Result로 전환하려면 현재 viewer를 닫은 뒤 선택 Result를 연다.
2. `resultId`별 Result detail은 page의 같은 in-flight request 또는 이미 선택된 detail snapshot을 Result Explorer와 Visualization 진입 경로가 재사용한다. 선택 session/simulation/result가 바뀌면 이전 응답은 렌더링하거나 새 workflow에 반영하지 않는다.
3. Result detail의 field 후보와 `GET /results/{resultId}/fields`, `GET /results/{resultId}/fields/{fieldName}/files`, `GET /results/{resultId}/fields/{fieldName}/timesteps`를 함께 사용해 field/timestep catalog를 만든다. 실제 timestep label은 files 응답을 우선하고 timesteps count와 함께 검증한다.
4. Owning Job이 `submitted|pending|running`이면 metadata를 10초마다 다시 조회한다. Terminal 전환에서는 진행 중 metadata 요청이 끝난 뒤 한 번 더 강제 fresh read한 다음 interval을 중단한다. Terminal viewer 최초 mount와 visible focus도 fresh read하므로 마지막 catalog가 캐시된 중간 snapshot에 고정되지 않는다.
5. Current timestep의 root/piece 전체 manifest를 `GET /results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content`로 요청한다.
6. 응답의 root content와 `piece_files`, `total_piece_files`, encoding/media metadata를 검증한다. Chunk는 한 manifest snapshot에서 worker 최대 2개로 읽고 chunk 번호별 byte range 순서로만 조립한다.
7. Root `.pvtr`와 포함된 piece `.vtr` content를 browser의 VTK.js model로 변환한다.
8. Shared memory request cache와 IndexedDB에 저장하고, catalog의 나머지 timestep도 background에서 자동 저장한다.
9. Viewer가 field, timestep, colormap, camera, representation과 분석 도구를 불투명 흰색 vtk.js renderer 배경 위에 렌더한다. Job 실행 후 timestep 0이 준비되기 전에는 시뮬레이션 Grid의 물리 extent와 분리된 단일 quad의 반투명 정사각형 XZ Ground Plane을 vtk.js `PlaneSource`로 표시하며 polygon edge는 그리지 않는다. 카메라는 XZ 정면을 바라보고 canvas 종횡비와 정사각형 plane bounds를 기준으로 2% 여백을 적용하며, 초기 layout resize에서도 다시 맞춘다. Grid의 한 축이 한 점이거나 물리 길이 비율이 커도 Ground Plane 표시 비율에는 영향을 주지 않는다. 실제 timestep 0 frame 렌더가 성공한 같은 scene update에서 임시 Ground Plane actor와 source를 제거한다. 기본 `surface`와 `wireframe`은 rectilinear polygon cell만 활성화하고, `points`는 vertex cell만 활성화해 선택 즉시 mapper topology와 actor representation을 함께 바꾼다. 대용량 격자는 축별 stride와 끝점을 보존한 구조적 샘플링으로 surface quad를 유지하며 실제 polygon을 만들 수 없는 데이터만 points로 폴백한다. PNG와 CSV 생성도 browser 기능을 사용한다. 우측 Visualization sidebar는 상태/필드/화면 분할/타임스텝 이동/전기화학 전위/뷰어 도구를 평면 disclosure로 나누고 결과 실행 작업은 표시하지 않으며, 기존 timestep 이동 section만 처음 접고 나머지는 처음 펼친다. 중앙 상단 Result selector는 viewer 활성 여부와 관계없이 유지되며 action button은 닫힌 viewer에서 선택 Result를 열고 열린 viewer를 닫는다. 준비 중에는 열기 action이 불러오기 취소 action으로 전환된다. 열린 direct viewer의 종료는 같은 selector action과 중앙 `ResultWorkspace` header에서 제공한다. Disclosure를 닫아도 custom field draft, 전기화학 전위 요청과 VTK tool/timestep portal target을 unmount하지 않는다.
10. Memory hot set이 250 MiB에 도달하면 LRU를 200 MiB까지 정리하되 IndexedDB entry는 유지한다. Persistent cache는 기본 4 GiB에서 browser origin quota의 90%까지 자동 확장한다.
11. 결과 Overview 중앙에는 선택 Result의 `ResultExplorerPanel`만 표시한다. Job/Result 목록은 같은 공유 snapshot과 선택 callback을 유지한 채 우측 `ResultContextPanel`의 결과 목록 disclosure로 이동하며, 좁은 panel에서는 wide table 대신 Job 제목·상태·상대 시각, Result 상태·짧은 ID와 필요한 icon action만 있는 세로형 compact row를 사용해 가로 overflow를 만들지 않는다. Chat·Parameters·Result Explorer·Visualization을 포함한 모든 우측 panel에는 중앙 화면·상위 tab·좌측 sidebar의 기존 제어와 중복되는 별도 결과 작업 disclosure를 두지 않는다. Result 세부 카드는 Result ID·상태·완료 시각과 Job 상태·온도만 표시하며 직접 시각화를 여는 action은 제공하지 않는다. 별도의 시각화 field 선택 section, 파일 개수·Simulation 상태·전체 크기·현재 timestep·solid fraction·walltime, 기본 파일 목록, BASIC excerpt와 owning Job의 `AA_PFM_input.TXT` 미리보기도 표시하지 않는다. Result 시각화 열기·닫기는 Visualization 하위 탭의 selector가 전담한다. Result 파일 다운로드 action도 제공하지 않으며 Job 로그 조회는 하단 `JobLogConsolePanel`이 전담한다.
12. Job 로그는 Results 탭이 활성화된 동안에만 `WorkbenchTabs` 아래의 별도 `JobLogConsolePanel`에 표시한다. Panel은 main stage와 같은 좌우 경계를 사용하고 header tab으로 자유롭게 접고 펼치며, 좌우 sidebar sash와 같은 inset grip을 가진 위쪽 separator를 pointer drag 또는 keyboard로 움직여 높이를 조절한다. 펼친 header의 Job selector는 현재 chat session과 1:1로 연결된 Simulation의 공유 Job 목록 snapshot을 사용해 제목·status·짧은 UUID로 대상을 구분한다. 선택 변경은 Result 선택이나 Job monitor를 바꾸거나 Job 목록 API를 추가 호출하지 않고 기존 `useJobLog` generation만 교체한다. 사용자가 특정 Job을 선택하면 그 Job이 최우선이며, 자동 선택에서는 현재 active workflow Job, 현재 Simulation의 최신 active Job 순서로 우선하고 active Job이 없을 때만 선택 Result의 Job, 선택 Job, workflow/latest Job으로 fallback한다. 선택 대상이 `submitted|pending|running`이면 completion-based 3초 follow를 사용하고 terminal이면 fresh snapshot 후 정지한다.
13. Panel을 열면 `/log/sections` → `section=total_sections-1` → `/log/sections` 순으로 bootstrap하고 두 count가 같은 snapshot만 ready로 게시한다. Section query의 유효 범위는 `0..total_sections-1`이며 `total_sections=0`이면 section endpoint를 호출하지 않고 count를 한 번 더 확인한 뒤 query 없는 recent-lines를 표시한다. Recent-lines도 비어 있으면 0줄 정상 empty snapshot이다. 초기 section 화면은 최신 section부터 번호를 감소시키며 API `total_lines` 합계가 50 이상일 때까지 읽고 작은 section 번호의 과거 원문이 위에 오도록 조립한다. 아직 Lab Job ID가 없는 `409 LAB_JOB_ID_REQUIRED`도 정상 empty snapshot으로 표시한다. Active Job은 recent-lines 또는 empty 상태를 포함해 요청 완료 3초 뒤 다시 조회하며 중첩 요청을 만들지 않는다.
14. Cursor batch의 `append` event는 배열 순서대로 가장 큰 최신 index의 stable `section_id` 원문 아래에 이어붙인다. `append.content`의 선행 newline은 제거하거나 다시 만들지 않는다. `has_more=true`는 non-null `next_cursor`로 즉시 drain하며 반복 cursor 또는 100 batch 상한에서는 full snapshot으로 수렴한다. `reset=true`는 해당 Job cache를 비우고, `complete|section` event, append의 `complete=true` 전환 또는 identity/revision 단절은 외부 field를 추측하지 않고 count-stable snapshot으로 재동기화한다. 재동기화에서 최신 index가 `10 → 20 → 30`처럼 크게 증가해도 마지막 UI 표시 index 다음 번호부터 새 최신까지 누락 section을 오름차순으로 요청한다. 각 section 응답을 검증한 즉시 cache와 화면 아래에 이어 붙이며 target 최신 index 도달 전에는 cursor polling을 시작하지 않는다.
15. 로그 section 사이에는 번호나 별도 section UI 대신 `--------------------------------`를 넣는다. 사용자가 맨 위까지 스크롤하면 loading 상태를 표시하면서 현재 최소 section보다 하나 작은 번호부터 합계 50줄이 될 때까지 순차 요청한다. Window 전체 응답을 모아두지 않고 section 하나가 도착할 때마다 즉시 화면 위에 prepend하며, 매번 직전 높이와의 차이를 누적 보정해 읽던 위치를 유지한다. `section=0`에 도달하면 과거 조회를 종료한다.
16. 조회한 모든 section은 Job UUID별 탭 memory cache에 남긴다. Stable `section_id`별 본문/cursor/revision, 오래된 `0`부터 최신 방향으로 증가하는 stable index Map과 snapshot ready 여부를 분리하고 낮은 revision은 무시한다. Snapshot 조회 중 count가 변하면 cache를 ready로 게시하지 않고 최대 두 번 다시 읽는다. Count-stable한 최신 section이 검증되면 즉시 ready로 게시하며, 초기 50줄 과거 보강이 실패해도 최신 원문과 그때까지 연속으로 조립된 원문은 유지하고 과거 로드 재시도 상태만 표시한다. Panel을 닫거나 다른 Job을 본 뒤 돌아와도 같은 탭에서는 ready cache를 먼저 표시하지만 browser storage에는 저장하지 않는다.

- Selection: pane별 timestep은 page state에 반영하며, 동일 result viewer 재마운트나 metadata 갱신은 catalog에 남아 있는 사용자 선택을 첫 timestep으로 덮어쓰지 않는다.

- Validation: field/timestep/path encoding, content shape, `total_piece_files`, piece file 역할.
- Empty state: result/field/timestep 없음은 각 단계의 empty UI로 표시한다. Job이 없거나 첫 Lab log section 생성 전이면 하단 로그 영역에서 각각의 안내 상태를 표시한다.
- Error state: Metadata 또는 content load 실패는 해당 단계의 안전 오류와 retry를 표시한다. Viewer load 실패 시 마지막 정상 model을 유지하고 실패 overlay/toast를 표시한다. Job 목록 조회가 실패하면 selector는 빈 세션으로 표시하지 않고 워크벤치 새로고침 안내를 제공하며, 이미 가진 option snapshot은 계속 선택할 수 있다. Job 로그의 아직 생성되지 않은 Lab ID/section은 empty이고, 그 밖의 current section/count/cursor 오류는 마지막 cache view와 수동 refresh를 유지하며 active Job의 completion-based 다음 tick에서 다시 확인한다. 과거 50줄 load 오류는 follow 상태를 바꾸지 않고 상단 overlay retry로 같은 window를 다시 요청한다.
- Permission: result owner/admin backend 규칙.
- Retry/recovery: VTK content는 250/500/1000ms backoff로 최대 3회 재시도한다. Chunk 요청이 `409`를 반환하면 manifest를 한 번만 다시 받은 뒤 재시도한다. Viewer는 사용자의 timestep 재선택/새로고침과 cache request로 다시 시도한다. Job 로그는 active Job의 완료 후 3초 tick과 수동 refresh로 재시도한다. Cursor backlog는 API의 opaque `next_cursor`만 사용하고 임의 값을 합성하지 않으며 단절 시 snapshot으로 복구한다.
- Side effects: server viewer/session resource를 만들지 않는다. VTK payload와 fetched Job 로그 section은 browser memory에서만 유지하며 로그 cache는 browser storage에 저장하지 않는다.
- Related API: Result detail/fields/files/timesteps/content, Job log

## 11. 전기화학 전위 파생 분석

- Actor: result viewer 사용자
- Entry point: viewer의 전기화학 전위 분석 control
- Preconditions: source result/timestep, 필요한 source field

### Steps

1. 사용자 action은 source Result/timestep identity의 single-flight token을 먼저 확보한 뒤 완료 content cache를 비동기로 확인한다. Cache lookup 중에도 같은 control의 중복 action을 받지 않는다.
2. Cache에 완료 content가 있으면 POST 없이 선택 pane에 활성화하고, 없으면 `POST /results/{resultId}/derived-outputs/dohyen`으로 output timestep 생성을 요청한다.
3. status가 queued/running이면 lifecycle endpoint를 polling한다.
4. completed이면 root/piece content를 한 응답으로 조회한다.
5. field가 `ElectricPotential_V`, source timestep이 요청과 같은지 검증한다.
6. 기존 VTK content pipeline으로 조립하고 현재 operation token과 일치할 때만 선택 pane에 활성화한다.

- Error state: failed lifecycle의 error code/message 또는 content 형식 오류를 표시한다.
- Retry/recovery: lifecycle 대기는 2초 간격 최대 150회, completed 뒤 content `409` availability 재확인은 최대 30회로 제한한다. 재시도는 기존 lifecycle을 GET으로 먼저 복원하며 없음/failed일 때만 명시적 사용자 action으로 POST한다. 이미 완료된 cache가 있으면 재생성 대신 activate-cached/restore 경로를 사용한다.
- Side effects: viewer pane의 derived source와 operation state.

## 12. 관리자 Result 탐색과 direct VTK

- Actor: admin
- Entry point: `/cmsl20043`의 Simulation/Result 관리 화면
- Preconditions: 선택한 Simulation 또는 Result, Result 읽기 권한

### Steps

1. 선택한 Simulation의 Result 목록을 읽고 Result detail metadata를 표시한다.
2. 선택 Result의 fields/files/timesteps를 읽어 field/timestep catalog와 파일 목록을 구성한다.
3. 파일 목록은 읽기 전용 metadata로만 표시하며 Result artifact 다운로드 action은 제공하지 않는다.
4. 사용자가 Visualization을 열면 `/simulation2`와 같은 Result adapter 및 browser VTK.js viewer를 사용해 선택 timestep content를 직접 렌더링한다.
5. Field/timestep/colormap/camera/representation은 browser viewer state로만 갱신하며 server viewer session을 만들지 않는다. VTK renderer는 불투명 흰색 배경을 유지하고 Shift+왼쪽 버튼 drag는 grid를 회전하지 않고 화면 평면에서 이동한다.
6. PNG와 CSV는 browser viewer 기능으로 생성한다.
7. Admin에서 다른 Result를 선택하면 generation과 Result ID를 확인해 늦은 metadata/content 응답이 새 선택을 덮지 못하게 한다.

- Validation: Result/field/timestep identity, file path와 content manifest/chunk shape.
- Empty state: Result, field, timestep 또는 file이 없으면 해당 단계의 empty UI를 표시한다.
- Error state: Metadata/file/content 오류는 해당 panel 또는 viewer에 표시하고 마지막 정상 frame은 유지한다.
- Retry/recovery: direct VTK content는 일반 Result viewer와 같은 bounded retry/cache 규칙을 사용한다.
- Side effects: Result metadata와 VTK payload를 browser cache에 반영할 뿐 server visualization/export resource를 만들지 않는다.

확인된 HTTP 대체 계약이 없는 server animation, composite와 export는 Admin에서도 지원하지 않는다. Result 원본 파일 다운로드도 제공하지 않으며 browser viewer의 PNG/CSV 기능만 유지한다.

## 13. Feedback sheet

- Actor: 읽기는 인증 사용자, 관리는 `admin|kmu_cmsl`
- Entry point: `/simulation2/feedback-sheet` 또는 admin tab
- Preconditions: protected route, mutation은 권한 role

### Steps

1. form 목록을 pagination 끝까지 순회해 선택 목록을 만든다. Query 함수는 GET만 수행하며 retry/focus refetch에서 form이나 기본 column을 생성하지 않는다. 최초 `total`을 고정하고 각 응답의 requested page/size, exact item 수와 unique `formId`/`rowId`를 검증한다. 50-page 안전 한도 또는 metadata/ID 검증을 통과하지 못하면 부분 목록을 성공 data로 반환하지 않고 status `502`, `retryable=false`인 `FEEDBACK_PAGINATION_INCOMPLETE`로 실패한다.
2. 선택 form의 column과 row를 조회한다. 기본 column seed는 사용자가 새 form을 명시적으로 만든 직후에만, 이미 존재하는 정규화 이름을 제외하고 실행한다.
3. 필요하면 `jobId`, `authorUserId` filter를 적용한다.
4. manager는 form/column을 생성·수정·soft delete한다.
5. 허용 role은 Job ID와 `columnId -> string` values로 row를 생성한다.
6. row 수정/삭제는 backend의 작성자 규칙을 따른다.
7. `initialJobId`가 바뀌거나 다른 sheet/action으로 전환할 때 form, 기존/신규 column, dirty row/new-row 초안을 모두 save/discard/cancel guard에 포함한다. 결정 전에는 query key와 mutation body를 기존 active Job과 source form에 고정하고, Job 전환 완료 시 가장 최근 요청 Job을 적용한다. 사용자가 Job 전환을 보류하면 현재 active Job과 요청 Job을 함께 표시하고 명시적인 재개 action을 제공하며, 부모 요청이 원래 Job으로 돌아오면 stale dialog를 닫고 초안을 유지한다.
8. dirty row의 server `updatedAt`/values 변경, server 삭제, column schema 및 form/column snapshot 변경은 초안을 덮지 않고 conflict로 표시한다. 사용자가 server snapshot 적용, local 초안 유지 또는 삭제 row를 새 응답으로 복구하는 동작을 명시적으로 선택하기 전에는 관련 저장을 차단한다. 신규 column 초안은 form identity에 귀속해 form 전환 시 다른 form으로 운반하지 않는다.
9. focus refetch에서 현재 form이 목록에서 사라지면 dirty 초안과 source form ID를 tombstone처럼 유지하고 모든 write를 차단한다. Clean form만 다음 form으로 자동 보정하며, dirty form은 사용자가 삭제 사실을 확인하고 초안을 명시적으로 버린 뒤에만 fallback form으로 이동한다.
10. form/column write 직전에는 form과 column의 fresh snapshot을, row update/delete 직전에는 해당 Job의 fresh row 목록을 읽어 편집 baseline과 비교한다. 불일치하면 write를 보내지 않고 conflict로 전환한다. Mutation 응답은 exact cache에 즉시 반영하고 column delete는 tombstone을 먼저 게시한 뒤 canonical GET으로 확인한다. API 계약에 version/ETag 조건부 쓰기가 없으므로 이 검사는 best-effort이며 GET과 mutation 사이의 동시 변경을 완전히 막으려면 backend CAS 계약이 필요하다.

- Validation: required column, 존재하는 column ID, column data type, pagination 최대 100/page, 전체 순회의 stable total과 unique resource ID.
- Empty state: form/row 없음, 선택 Job 없음.
- Error state: 400 validation, 403 role/owner, 404 soft-deleted resource.
- Retry/recovery: 목록/선택 sheet 재조회. `FEEDBACK_PAGINATION_INCOMPLETE`는 50-page client safety cap 전체를 자동으로 반복 순회하지 않고 화면의 명시적 새로고침만 복구 경로로 사용한다. Dirty row 충돌은 row별 server 적용/local 유지로, 삭제 충돌은 새 row 복구 또는 local 폐기로 해결한다.
- Side effects: PFM API DB의 soft delete/update.

### Experiment dashboard enrichment

`/simulation2/experiments`의 `useExperimentDashboardData`는 최상위 Simulation query와 현재 page의 detail, Job, Feedback annotation query를 조립한다. 초기 실패와 마지막 성공 snapshot을 유지한 재조회 실패를 구분하고 각 source를 `loading|error|complete`로 보존하며, 확인되지 않은 Job을 미실행·실패로, Feedback을 미작성으로 추측하지 않는다. Outcome 집계는 Job enrichment가 `complete`인 row만 사용하고 불완전 row를 `unknown`으로 구분한다. Page는 반환된 row의 필터·표현·CSV intent를 담당하며, 필터된 row가 있고 최상위 목록에 오류가 없고 모든 enrichment가 `complete`이며 관련 query가 refetch 중이 아닐 때만 CSV 내보내기를 허용한다.

## 14. 통합 관리자

- Actor: active admin
- Entry point: `/cmsl20043?tab=...`
- Preconditions: `GET /auth/me`가 active admin

### Steps

1. URL query를 tab/filter/page/selection state로 parse한다.
2. active tab에 필요한 TanStack Query만 enable한다. 특히 계정 요청 목록과 사용자 목록은 각각 해당 tab이 활성화될 때만 조회한다.
3. overview는 system/node 상태, requests/users/simulations 탭은 각 resource를 조회한다.
4. Simulations tab은 `simulationId`가 없을 때 filter·페이지네이션과 Simulation 요약 목록만 전체 폭으로 표시한다.
5. 목록의 상세 보기 action은 `simulationId`를 URL에 기록하면서 이전 `jobId`/`resultId`를 지우고, 선택 Simulation의 metadata·Jobs·Results를 읽기 전용 모달에서 표시한다. `simulationId`가 포함된 직접 URL 진입도 같은 모달을 연다.
6. 상세 모달을 닫거나 선택 Simulation이 404이면 `simulationId`/`jobId`/`resultId`를 한 번에 지워 selection-scoped query와 polling을 중단한다. 별도의 modal-open boolean은 두지 않는다.
7. mutation 성공 시 canonical parent ID로 관련 query key를 invalidate/refetch한다. URL의 Job/Result가 선택된 상위 Simulation과 실제로 연결되지 않으면 선택을 지우고 read/write를 차단한다.
8. 선택한 active Job은 공통 monitor로 events `sync=true` → detail `sync=false`를 3초마다 순차 polling한다. Terminal 전이는 Result domain → Job detail 재확인 → parent Simulation → exact Job 목록 순서까지 수렴시킨다.
9. CMS/feedback tab은 기존 feature page를 embedded mode로 재사용한다.
10. CMS members/alumni/pages/popups 목록은 초기 조회 실패와 기존 snapshot을 유지한 재조회 실패를 구분하고 수동 재시도를 제공한다. `useCmsRecordDelete`는 resource별 exact row의 pending ID와 ref lock을 소유해 반복 삭제와 편집·추가를 잠그고, 실패는 목록을 비우지 않고 별도 오류로 표시한다.
11. `useAdminInputPreview`는 request ID와 현재 simulation ID를 함께 소유한다. A의 preview 요청 중 B로 선택이 바뀌거나 page가 unmount되면 A의 success/error ownership을 무효화하며, owner가 다른 mutation state와 preview snapshot도 새 선택에 노출하지 않는다.
12. `useCmsAssetDelete`는 CMS asset hard delete의 고정 target과 ref lock을 소유한다. 화면은 파일명, 전체 경로와 Asset ID 확인 dialog를 표시하고 confirm에서만 dispatch한다. 실패 시 target과 선택을 유지해 취소 또는 명시적 재시도를 허용하며 `409 CONFLICT`는 참조 중인 자산 안내로 표시한다.
13. CMS content 화면의 명예교수 하위 탭은 `GET /api/v1/cms/pages/emeritus`로 page document를 불러와 `profiles[]`를 공개 순서대로 목록에 표시한다. startup bootstrap 직전의 `404 NOT_FOUND`만 optional CMS adapter가 빈 page state로 좁혀 최초 등록 진입을 허용하며, 그 밖의 조회 오류는 오류·재시도 상태로 보존한다.
14. 명예교수 등록·수정 form은 교수 profile 항목 중 `experience` 경력만 제외하는 전용 editor를 사용한다. 신규 등록은 `profiles[]` 끝에 추가하고, 수정은 선택한 배열 항목만 교체하며, 삭제·순서 변경을 포함한 모든 mutation은 `PATCH /api/v1/admin/cms/pages/emeritus`로 ordered array 전체를 저장한다.
15. faculty page 저장은 원본 page/profile JSON object에 알려진 field만 반영해 편집기가 알지 못하는 field를 보존한다. 프로필 이미지는 먼저 CMS asset을 선택한 뒤 `profile_image_asset_id`로 연결하고, 제거 시 기존 asset ID와 URL field를 함께 제거한다.
16. Member 편집은 canonical `position=Researcher` 선택지를 제공한다. Alumni 편집은 기존 `degree` 값을 보존하면서 `Research Professor`를 선택할 수 있고, 대표 사진 교체는 `image_asset_ids=[assetId]`, 제거는 `image_asset_ids=[]`로 저장한다.
17. CMS content 목록과 수정 form의 label, loading/error/empty/success 상태는 `LanguageProvider`의 EN/KO 상태를 사용한다. 인물 입력값 자체는 언어별로 복제하지 않는다.

- Validation: query의 허용 enum/page/size를 `adminUrlState.ts`가 정규화한다.
- Empty state: 각 panel이 성공한 빈 snapshot일 때만 독립 empty state를 표시한다.
- Error state: auth, 초기 query, snapshot을 유지한 재조회, mutation 오류를 panel/guard 수준에서 구분한다. 명예교수 저장에서 page `404`가 반환되면 API server의 bootstrap 미적용 상태임을 EN/KO로 안내하며 입력값을 유지한다.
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
3. 통과하면 `lib/contactEmailClient.ts`가 환경 설정과 EmailJS browser SDK `sendForm` 호출을 소유한다. Component의 ref lock은 같은 render tick의 중복 발송을 차단한다.
4. 성공 시 form을 reset하고 localized success message를 표시한다.
5. 실패 시 provider error text를 노출하지 않고, 입력 보존과 재시도 방법을 포함한 localized error message를 표시한다.

- Validation: required field와 email 형식.
- Empty state: 초기 빈 form.
- Error state: build 시 env 누락은 client module 설정 오류; runtime 전송 실패는 SDK 원문을 숨긴 form alert.
- Permission: public.
- Retry/recovery: 사용자가 내용을 유지한 채 다시 제출.
- Side effects: EmailJS 외부 전송. PFM DB 변경 없음.

EmailJS 설정·SDK 호출·provider 실패 매핑은 전용 client 경계에 두고, 공개 page component는 form state와 사용자 피드백만 소유한다.

## 16. Workbench disclosure와 Workspace overlay

- Actor: `/simulation2` workbench 사용자
- Entry point: workbench 재접속, Workspace hamburger/edge hover 또는 context section/Job log panel toggle

### Steps

1. Client hydration 뒤 `pfm-workbench-preferences-v1`의 version과 boolean disclosure 값을 검증한다.
2. 저장값이 있으면 desktop 우측 Context, 우측 section과 하단 Job log panel의 open 상태를 복원하고, 없거나 유효하지 않으면 component 기본값을 사용한다.
3. 좌측 Workspace는 저장값과 무관하게 `/simulation2` 진입 시 닫힌 상태로 시작한다. Desktop에서는 hamburger click 또는 왼쪽 12px edge의 mouse pointer 진입으로 main stage보다 높은 z-index에서 열리고, main stage의 위치와 폭을 변경하지 않은 채 그 위를 동적으로 덮는다. Edge hover로 연 경우에만 중앙 main stage로 pointer가 이동하거나 session을 선택할 때 자동으로 닫는다. Hamburger로 수동 연 경우에는 command hamburger가 hover style을 유지하고, hamburger 재클릭 또는 `Escape` 전까지 열린 상태를 유지한다.
4. Workspace open/close와 폭 조절은 중앙 main grid track, 우측 Context panel, API와 workflow state를 변경하지 않는다. 좌측 sidebar에는 그림자를 적용하지 않는다.
5. 사용자가 영속 구조 disclosure를 접거나 펼치면 해당 stable key만 갱신하고 다른 preference는 유지한다.
6. Compact layout의 좌·우 drawer는 화면을 가리는 modal overlay이므로 layout mode 진입 시 닫고 edge hover를 적용하지 않는다.
7. 저장 실패는 영속 UI toggle을 막지 않으며 현재 component state로 계속 동작한다.

- Validation: schema version 1, stable key 조회 시 boolean 여부.
- Side effects: browser `localStorage` 갱신만 수행하며 API 호출과 workflow/server state 전이는 없음.
- Persistence: browser profile 범위. Workspace open/width, 다른 panel 크기, 활성 navigation, modal/form state와 resource identity는 저장하지 않음.

## 공통 실패 처리 원칙

- validation, auth, permission, conflict, upstream, unknown 오류를 동일 메시지로 뭉개지 않는다.
- TanStack Query의 공통 기본값은 `shouldRetryApiRequest`가 retryable로 분류한 오류만 최대 2회 재시도하며, 기능별 query는 필요할 때 자신의 `retry`로 공통 기본값을 대체한다.
- create timeout은 중복 resource 위험 때문에 read/update와 같은 자동 retry 정책을 쓰지 않는다.
- UI guard는 서버 authorization을 대체하지 않는다.
- stale async response는 selection/generation ID가 다르면 폐기한다.
- terminal backend status는 늦은 snapshot으로 non-terminal로 되돌리지 않는다.
- 외부 계약이 없는 기능은 TODO/mock 경계를 표시하고 실제 성공처럼 문서화하지 않는다.
