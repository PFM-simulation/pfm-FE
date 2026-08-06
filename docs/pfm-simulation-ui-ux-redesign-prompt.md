# PFM Simulation UI/UX 전면 개편 작업 프롬프트 — Design-led v2

너는 과학·엔지니어링 소프트웨어를 전문으로 하는 Principal Product Designer이자 Senior Frontend Engineer다.

이번 작업의 목표는 현재 CMSL 사이트와 PFM 경험을 유행하는 챗봇 UI로 덮어쓰는 것이 아니다. 실제 저장소 구조, 실제 브라우저 상태, 실제 API 계약, 연구자의 실행 과업을 먼저 이해한 뒤 `/pfm_chat/login`에서 `/simulation2`의 설정·실행·결과 분석까지 하나의 전문 연구 도구로 느껴지도록 전면 재구성하는 것이다.

결과가 “문제 목록과 CSS 미세 조정”에 머물러서는 안 된다. 조사 결과를 근거로 정보 구조, 시각 계층, 상태 전달, 핵심 action 배치, responsive composition, typography, density, color, motion을 실제 코드에서 바꿔야 한다. 기존 component와 3-pane layout은 출발점이지 정답이 아니다. 보존해야 하는 것은 기능 capability, API·auth 계약, 사용자 데이터와 접근성이지 현재 JSX composition이나 panel 배치 자체가 아니다.

완성된 결과는 다음 인상을 동시에 줘야 한다.

- 일반 CMS 페이지가 아니라 계산재료과학 연구자가 장시간 사용하는 전문 workbench
- AI 제안을 그대로 믿게 만드는 챗봇이 아니라 변경과 검증 근거를 확인할 수 있는 scientific co-pilot
- 카드가 쌓인 관리 dashboard가 아니라 현재 실험의 상태와 다음 행동이 명확한 작업 환경
- 화려한 장식보다 수치, 상태, parameter, result를 신뢰할 수 있는 정밀한 시각 언어

## 1. 작업 범위와 우선순위

이번 작업의 대상은 PFM 진입·인증 화면 `/pfm_chat/login`과 PFM 시뮬레이션 앱 `/simulation2`다. 홈과 전역 navigation은 PFM 진입점과 route 전환이 자연스러운지만 확인한다. 게시판·CMS 본문 앱(`/cmsl*`)은 별도 앱이며, 명시적 요구가 없는 한 수정하지 않는다.

규칙 우선순위는 다음과 같다.

1. 사용자의 현재 요청
2. `.codex/ai_rule_developer/GLOBAL_RULES.md`
3. `.codex/ai_rule_developer/MCP_USAGE_RULES.md`
4. 작업에 해당하는 아키텍처·서비스·API·문서·프론트엔드 규칙
5. 프로젝트 루트 `docs/`
6. `.codex/ref_docs/`의 외부 참고자료

작업 전에 다음을 수행한다.

- 저장소 루트와 현재 branch/worktree를 확인한다.
- `.codex`, `docs`, `.codex/ref_docs`의 줄 시작 conflict marker를 `rg -n "^(<<<<<<<|=======|>>>>>>>)" .codex docs`로 검사한다. marker가 있으면 해당 문서를 근거로 사용하기 전에 보고하고 해결한다.
- 이번 변경이 `/simulation2` 전용인지, 공유 전역 UI까지 영향을 주는지 명시한다.
- 실제 코드와 문서가 다르면 현재 요청과 최신 구현·계약을 기준으로 차이를 기록한다. 추측으로 계약을 만들지 않는다.
- 기존 사용자의 변경을 덮어쓰거나 `git reset`, broad refactor, unrelated CMS 수정은 하지 않는다.

## 2. 현재 저장소에서 확인해야 하는 사실

아래 내용은 설계 출발점이다. 구현 전에 실제 파일과 현재 실행 화면으로 다시 확인하되, 존재하지 않는 구조를 가정하지 않는다.

### 앱과 라우팅

- 스택은 Next.js 15 App Router와 TypeScript다.
- `app/layout.tsx`는 현재 공통 `Providers`, `Header`, `main`, `Footer`를 전체 사이트에 렌더링한다.
- `app/simulation2/layout.tsx`는 viewport와 `interactiveWidget: 'resizes-content'`를 설정하지만 별도 route shell을 아직 소유하지 않는다.
- `/simulation2`는 `ProtectedPfmRoute`를 통해 보호된다. access token이 없거나 `GET /api/v1/auth/me`의 `emailVerified`가 true가 아니면 `/pfm_chat/login`으로 이동한다.
- `/pfm_chat/login`의 `LoginPage` 하나가 로그인, 회원가입 요청, 신청 상태 조회, 이메일 인증, 비밀번호 재설정 UI를 소유한다. `/forgot-password`와 `/reset-password`는 호환 redirect 경로다.
- `Header`는 `/simulation2`에서 `pfm-workbench-header`와 PFM logout action을 적용하지만 CMSL 전역 header 자체를 제거하지는 않는다. footer도 root layout의 공통 경계에 있다.

따라서 “PFM이 CMS 웹사이트 안에 들어가 있다”는 관찰은 유효하지만, 곧바로 전역 Header/Footer를 삭제하거나 별도 앱으로 분리하는 결론을 내리지 않는다. 집중도, 신뢰, 뒤로가기·브랜드 연속성, 인증 전환 비용, `/cmsl*` 회귀 위험을 근거로 route-scoped shell을 유지할지 점진적으로 분리할지 결정한다.

### 현재 PFM workbench 구조

현재 `/simulation2`는 이미 과거의 단순 세로 카드 페이지가 아니라 다음의 workbench 구조를 사용한다.

- 데스크톱(대체로 `min-width: 1280px`): 좌측 Simulation/Chat session tree, 중앙 work area, 우측 context panel의 3-column layout
- 좌측과 우측 panel은 열고 닫을 수 있고 데스크톱에서는 폭을 resize할 수 있다.
- workbench 높이도 접근 가능한 resize handle과 keyboard control을 가진다. 데스크톱 높이에는 고정 상한을 새로 만들지 않는다.
- 중앙 primary tabs: Chat, Parameters, Results
- Results 안의 secondary modes: Result Explorer, Visualization
- `admin` 또는 `kmu_cmsl`에만 권한형 Nodes 탭이 추가될 수 있다.
- `max-width: 1279px`에서는 side panel이 drawer로 바뀌고 backdrop, Escape, focus 복귀를 사용한다.
- 작은 portrait와 `932x536` 이하 landscape에서 command bar, tab orientation, panel, safe-area, keyboard resize 정책이 다르다.
- `components/simulation/workbench/*`는 배치와 presentation을 담당한다. `Simulation2Page`는 API orchestration과 workflow state를 담당한다.

3-pane workbench의 capability는 보존하되 현재 panel 수, 폭, 배치, 상시 노출 여부, tab hierarchy를 그대로 유지할 의무는 없다. 실제 과업과 viewport를 평가한 뒤 2-pane+inspector, focus mode, collapsible rail, task-stage composition 등 더 나은 구조가 입증되면 과감히 재구성한다. 단, session 탐색, Chat, Parameters, Result Explorer, Visualization, role-gated Nodes와 context tools가 사라지거나 찾기 어려워져서는 안 된다. 변경 전후의 탐색 비용, context switch 수, viewport 적합성을 비교해 구조 결정의 근거를 남긴다.

### 현재 시각 언어와 스타일 경계

- `/simulation2` 전용 semantic token은 `--pfm-*`, 전용 class는 `pfm-` namespace를 사용한다.
- CMSL 공유 token과 PFM token을 혼용하지 않는다.
- PFM token은 완전한 CSS color 값이므로 `var(--pfm-token)`으로 사용한다. 공유 shadcn HSL channel token만 `hsl(var(--token))`으로 소비한다.
- route 전용 selector와 theme은 `/simulation2` wrapper 또는 CSS Module 아래에 scope한다. `:root`, `body`, `main`, `button`, `input`을 전역으로 덮어써서 CMSL 앱에 전파하지 않는다.
- `components/ui`의 shadcn/Radix primitive를 직접 수정하지 말고 wrapper, `className`, CVA variant, 좁은 CSS Module을 사용한다.
- 기존 `--pfm-canvas`, `--pfm-surface`, `--pfm-surface-subtle`, `--pfm-border`, `--pfm-text`, `--pfm-primary`, status token, radius, shadow, reduced-motion 규칙을 먼저 평가한다.

## 3. 디자인 개편 명령

### 디자인의 주제와 한 가지 기억점

시각 언어는 계산재료과학의 실제 작업 세계에서 가져온다. microstructure, phase field, scalar map, simulation grid, laboratory instrument, solver input sheet, time evolution 같은 소재를 참고할 수 있지만 이를 배경 장식으로 남용하지 않는다.

구현 전에 이 제품만의 `signature element`를 하나 정한다. 예를 들면 실행 준비도와 parameter 변화가 한눈에 연결되는 상태 rail, phase evolution을 닮은 progress language, 실험 snapshot을 읽는 instrument-like header처럼 제품 과업을 설명하는 요소여야 한다. 단순 gradient, glow, hero illustration은 signature로 인정하지 않는다.

과감함은 이 한 곳에 집중하고 주변 UI는 조용하고 정밀하게 만든다. 기억점이 결정되면 왜 재료 시뮬레이션 제품에 적합한지, 어떤 사용자 판단을 빠르게 하는지 한 문장으로 설명한다.

### 구현 전에 반드시 만드는 design plan

코드를 바꾸기 전에 다음 design plan을 작성하고 자기 비평한 뒤 그대로 구현한다. 사소한 선택에 사용자 승인을 기다리지 말고, 조사 근거와 제품 목표로 결정한다.

1. `Keep / Refine / Recompose / Replace` matrix
   - Login, global PFM header, workbench command bar, session tree, primary tabs, context panel, Chat, Parameters, run review, job progress, Result Explorer, Visualization을 각각 분류한다.
   - `Keep`도 시각·접근성 검토를 생략한다는 뜻은 아니다.
2. 서로 다른 3개 방향의 desktop/mobile ASCII wireframe
   - panel 위치만 조금 바꾼 변형은 별도 방향으로 세지 않는다.
   - 각 방향은 navigation model, primary action 위치, state visibility, mobile adaptation이 달라야 한다.
3. 선택 방향의 visual system
   - 4~6개의 역할 기반 palette와 실제 hex/HSL 값을 정하고 `--pfm-*` semantic token에 매핑한다.
   - display/section, body/UI, data/mono의 typography 역할을 정의한다. 새 font는 한글·영문·숫자 fallback과 성능 이득이 분명할 때만 추가한다.
   - compact/comfortable density, spacing rhythm, border, radius, elevation, focus ring 규칙을 정의한다.
   - 상태별 success/warning/danger/info가 색상 외에 어떤 icon·shape·copy로 구분되는지 정의한다.
   - motion은 한 가지 전환 grammar로 제한하고 duration/easing/reduced-motion 대안을 정의한다.
4. uniqueness critique
   - “일반 SaaS admin”, “Claude clone”, “Linear clone”, “카드 dashboard”, “검은 화면+형광 accent”, “cream+serif” 중 하나로 쉽게 치환될 수 있는 부분을 찾아 수정한다.
   - 이 제품의 실제 parameter, job, result content가 빠져도 같은 디자인이 성립한다면 아직 충분히 제품 고유하지 않은 것이다.

### 최소 개편 범위

다음 surface는 모두 조사하고, 현 상태가 충분하다는 구체적 증거가 없는 한 선택 방향에 맞춰 실제로 개선한다.

- PFM login과 회원가입/승인/이메일 인증/비밀번호 재설정 dialog
- `/simulation2` route shell, 전역 CMSL header/footer와의 관계, workbench command bar
- session/simulation/job navigation과 현재 선택 상태
- Chat empty/conversation/pending/failure와 message composer
- Parameters empty/template/history/manual edit/missing/validation/dirty/saved/read-only 상태
- 실행 준비 상태, blocking reason, Save/Run, pre-run review, uncertain submission
- job queued/running/progress/cancel/failed/completed 상태
- Result Explorer empty/list/detail과 Visualization loading/viewer/tools
- desktop, tablet, mobile portrait, low-height landscape의 adaptive composition

색상과 radius만 바꾸고 위 surface의 hierarchy와 interaction을 그대로 두는 결과는 완료가 아니다.

### 화면 전반에 적용할 핵심 UX 원리

- 현재 session, simulation, job, workflow status, unsaved 여부, 실행 준비 여부 중 사용자가 판단에 필요한 정보가 tab을 이동해도 끊기지 않게 한다.
- primary action은 화면마다 하나가 명확해야 한다. Save, Run, Open visualization이 동시에 같은 강조 강도로 경쟁하지 않게 한다.
- disabled button만 두지 말고 차단 이유와 해결 action을 같은 시야에 둔다.
- Chat의 assistant 메시지와 server parameter write 결과를 시각적으로 분리한다. AI 답변이 도착했지만 parameter가 반영되지 않은 상태를 성공처럼 표현하지 않는다.
- provenance는 확인 가능한 범위에서만 표현한다. 현재 interaction에서 발생한 user edit, LLM 반영, template baseline, saved server snapshot 간 diff는 보여줄 수 있지만 backend가 제공하지 않은 신뢰도·근거·출처를 만들어내지 않는다.
- 143개 안팎으로 변할 수 있는 dynamic parameter는 스캔, category 이동, missing/invalid/changed item 찾기, 현재 위치 인지를 개선한다. 존재하지 않는 type·unit·range metadata는 추론하지 않는다.
- Result Explorer는 “무엇이 생성됐는가”, Visualization은 “어떻게 관찰·분석하는가”에 집중시켜 역할을 구분한다.
- loading skeleton은 기다리는 resource와 다음 상태를 설명해야 한다. 무기한 shimmer나 화면 전체 placeholder로 불확실성을 숨기지 않는다.
- empty/error state는 분위기 문구가 아니라 사용자가 실행할 다음 행동을 제공한다.
- 모바일은 desktop panel을 축소해서 겹치지 않는다. 한 번에 하나의 primary task를 보여주고, session/context는 명확한 drawer 또는 sheet로 전환하며 backdrop이 중첩되지 않게 한다.

## 4. 제품 목표

핵심 사용자는 phase-field simulation과 재료공학에는 익숙하지만, 현재 Lab input template와 실행 계약을 모두 기억하지 않을 수 있는 연구자와 대학원생이다.

제품의 핵심 과업은 다음이다.

1. 자연어 또는 직접 입력으로 시뮬레이션 의도를 표현한다.
2. 공식 input template와 현재 parameter dictionary에 맞춰 값을 검토한다.
3. 무엇이 사용자 입력인지, LLM 제안인지, template baseline인지, 서버 검증 결과인지 구분한다.
4. 누락·검증 오류를 수정한다.
5. 저장된 canonical snapshot이 실행 가능한지 확인한다.
6. 실행 metadata를 검토하고 job을 제출한다.
7. job을 안전하게 모니터링하고, 완료된 결과를 탐색·시각화한다.

성공 기준은 “더 멋있어 보이는 화면”이 아니라 다음이다.

- 연구자가 현재 상태와 다음 행동을 즉시 이해한다.
- 실행 가능한 canonical parameter snapshot에 더 빨리 도달한다.
- AI가 바꾼 값과 바꾸지 않은 값을 구분하고 검증할 수 있다.
- 저장·실행 불가 상태가 막다른 dead end가 아니라 해결 가능한 작업 목록으로 보인다.
- 느린 요청, timeout, 불확실한 job 제출, terminal 상태, stale response에서도 데이터가 안전하게 보존된다.
- 결과 탐색과 direct VTK visualization의 차이가 명확하다.
- 한국어·영어, 긴 parameter label, 작은 화면, keyboard, 200% zoom에서 핵심 정보가 손실되지 않는다.

## 5. 실제 API·상태 계약

이 절을 시각 디자인보다 우선한다. API 계약을 바꿔 UI를 쉽게 만드는 선택은 하지 않는다.

### API 경계

- UI와 route component에서 backend URL, `fetch`, Authorization header, response mapping을 직접 작성하지 않는다.
- API 호출은 `lib/api/*` adapter와 `lib/apiClient.ts` 경계만 사용한다.
- `lib/apiClient.ts`가 base URL, token, refresh, timeout, JSON error normalization을 소유한다.
- 계약이 확인되지 않은 외부 연동은 fake success, mock fallback, 임의 endpoint로 완성하지 않는다.
- API·auth·state·architecture·flow 계약이 바뀌면 루트 `docs/`를 같은 작업에서 갱신한다.

### 인증과 계정 상태

다음 상태를 하나의 일관된 여정으로 설계하되, 인증 계약을 바꾸지 않는다.

- 비인증: `/simulation2` 진입 시 로그인으로 이동
- 로그인 실패: 401/403을 구분하고 입력 오류와 계정 승인/활성 상태를 설명
- 승인 대기: 회원가입 요청 후 신청 상태 조회 가능
- 승인 완료지만 이메일 미인증: `/simulation2`로 바로 보내지 않고 이메일 인증 modal을 연다.
- 인증 완료 active 계정: `/simulation2` 진입 및 session 복원
- 비밀번호 재설정: login page의 기존 dialog/flow와 redirect 호환성 보존

비밀번호, access token, refresh token, Authorization header, 운영 계정 정보는 화면·로그·프롬프트 결과물에 출력하지 않는다.

### Dynamic parameter 계약

- `GET /api/v1/simulation-parameter-dictionary`의 현재 응답이 parameter identity의 source of truth다.
- public identity는 `(parameterName, occurrence)`다. `mappings[].inputName`은 trace metadata이며 UI identity나 PUT payload에 쓰지 않는다.
- official input template은 `GET /api/v1/simulation-input-templates` 목록에서 고르고, detail에서 현재 기본값과 version을 읽는다.
- 현재 UI는 public parameter를 12개 scientific category로 그룹화할 수 있지만, category id/label은 UI metadata이며 API·persisted state가 아니다.
- 반복 parameter name은 UI에서 comma-separated input으로 보일 수 있지만 API에는 `values` wrapper나 comma string을 보내지 않고 순차 `(parameterName, occurrence)` item으로 변환한다.
- `value`는 정확한 `string | null`이다. 숫자·boolean·원소·phase alias·공백·scientific notation을 프론트가 추론하거나 정규화하지 않는다.
- dictionary/template이 unavailable이면 static raw-key 목록, 추정 template, 임의 default를 만들지 않는다.
- manual save는 `PUT /api/v1/simulations/{simulationId}/parameters` 전체 snapshot 교체다. 계약은 다음 의미를 보존해야 한다.

```json
{
  "alloyType": "aluminum",
  "inputTemplate": "alsi_dendritic",
  "inputTemplateVersion": "optional-or-null-version",
  "parameterDictionaryVersion": "current-dictionary-version",
  "parameters": [
    {
      "parameterName": "public-name",
      "occurrence": 1,
      "value": "exact-literal-or-null"
    }
  ]
}
```

- simulation detail의 `parameters.contract = "lab_parameter_dictionary_v1"`, canonical snapshot, `isExecutable`, `missingFields`, `warnings`가 실행 준비의 authoritative state다.
- `parameters.contract`와 `inputName`을 별도 사용자 입력 control로 만들지 않는다.

### Chat/LLM 계약

- message request body는 `{ content }` 하나다.
- LLM worker 정상 응답의 공개 필드는 `canRun`, `parameter`, `missingFields`, `llmResponse`일 수 있지만, frontend가 이 네 필드를 단순히 곧바로 local state에 덮어쓰는 구조로 이해하지 않는다.
- 실제 chat response는 assistant message와 `simulationDraft`를 함께 소비한다.
- HTTP `201` 또는 assistant message 존재만으로 simulation parameter가 저장되었다고 판단하지 않는다.
- `simulationDraft.draftUpdateAllowed === true`일 때만 서버 canonical snapshot이 갱신된 것으로 보고 local parameter draft, preview, result context를 새 detail로 reconcile한다.
- `draftUpdateAllowed === false`인 `missing_current_param`, `empty_current_param`, `simulation_not_editable`, `canonical_contract_downgrade`, `unchanged_parameter_echo` 등의 결과에서는 assistant를 표시하되 기존 unsaved draft, preview, result context를 보존한다.
- 동일 canonical echo나 worker connection failure fallback을 성공적인 새 parameter snapshot으로 표시하지 않는다.
- 오래 걸리는 요청은 최신 요청이 이전 요청의 결과를 덮어쓰지 않게 request identity, cancellation 또는 sequence guard를 유지한다.

### Run/job 계약

- 실행 전 `PreRunReviewDialog`에서 job title과 optional description을 검토한다.
- `POST /api/v1/simulations/{simulationId}/jobs`에는 job metadata와 `autoVisualization: false`를 보내며 parameter snapshot을 body에 다시 넣지 않는다.
- 실행 직전 임의 `PATCH`/`PUT`로 parameter를 재동기화하지 않는다.
- `isExecutable=false` 또는 canonical contract가 확인되지 않으면 backend 권위 오류와 필요한 다음 행동을 표시한다.
- 같은 simulation에 terminal Job 이력이 있어도 같은 `simulationId`로 다음 Job을 제출한다. active Job이 있으면 실행 dialog와 POST를 차단하고 해당 Job monitoring을 재개한다. Job별 parameter snapshot과 lifecycle은 독립이며 historical import 외에는 재실행을 위해 simulation/session을 복제하지 않는다.
- create timeout/network/502/408/504 이후 blind POST retry를 하지 않는다. POST 직전 cache-only job ID 기준선을 저장하고 재조회에서 새로 생긴 attempt만 reconcile하며, 결과가 불확실하면 사용자의 명시적 확인 전까지 중복 실행을 막는다.
- 유일한 active Job은 `sync=true` event와 `sync=false` detail의 동기 HTTP polling으로 monitor한다. WebSocket은 사용하지 않으며 terminal 확인 뒤에만 다음 Job을 제출한다.
- terminal job status(`completed`, `failed`, `cancelled`)를 stale non-terminal polling으로 되돌리지 않는다.
- 완료/실패 simulation에서도 저장된 canonical snapshot이 실행 가능하면 같은 simulation에 새 Job을 제출한다. source job 복제는 historical import 요구가 있을 때만 사용한다.

### Result/Visualization 계약

- result 탐색과 visualization 열기는 분리한다. result row 선택만으로 고비용 viewer를 자동 생성하지 않는다.
- 기본 `/simulation2` viewer는 backend visualization session이나 Lab Server/Gateway URL을 직접 열지 않고 API server의 public VTK result content를 `lib/api/results.ts`를 통해 읽어 VTK.js로 렌더링한다.
- timestep은 count로 `0..N-1`을 만들어 호출하지 않고 field files의 실제 `items[].timestep` label을 사용한다.
- field, timestep, colormap, camera, split pane, analysis, export UI가 backend 계약을 새로 만들지 않도록 한다.
- Viewer loading, content error, missing field, empty result, terminal failed job, closed/unavailable visualization을 별도 상태로 설계한다.

## 6. 조사 workflow

구현 전에 다음 순서를 지킨다.

### A. 저장소와 실행 화면 조사

- `app/layout.tsx`, `app/simulation2/*`, `app/pfm_chat/login/page.tsx`
- `components/pages/simulation/Simulation2Page.tsx`
- `components/pages/auth/LoginPage.tsx`
- `components/simulation/workbench/*`
- `components/pages/simulation/simulation2/*`
- `lib/auth.ts`, `lib/apiClient.ts`, `lib/api/chatSessions.ts`, `lib/api/simulations.ts`, `lib/api/jobs.ts`, `lib/api/results.ts`
- `app/globals.css`와 PFM CSS Module
- 관련 `docs/api`, `docs/architecture`, `docs/handoff`

그 다음 `npm.cmd run dev`로 `http://localhost:3000`을 실행하고, 가능한 브라우저 MCP로 실제 화면을 확인한다. 로그인에는 `.env.local`의 `PFM_LOGIN_ID`, `PFM_LOGIN_PASSWORD`를 사용하되 값을 출력·복사·문서화하지 않는다. 브라우저 세션이 없으면 HTTP 200이나 소스 검토만으로 시각 검증을 완료했다고 말하지 않는다.

코드를 수정하기 전에 login, Chat, Parameters, Results/Visualization의 대표 상태를 desktop과 mobile에서 screenshot으로 남긴다. 변경 후 동일 route, state, viewport를 다시 캡처해 visual hierarchy와 interaction 차이를 비교한다. baseline 없이 기억만으로 개선됐다고 판단하지 않는다.

### B. 반드시 확인할 사용자 흐름

1. 홈에서 PFM Tools를 찾고 `/simulation2`로 진입
2. 비인증 상태에서 `/simulation2` → `/pfm_chat/login` 전환
3. 로그인 성공 후 email verification/auth gate를 통과해 `/simulation2` 진입
4. 회원가입 요청, 신청 상태 조회, 비밀번호 찾기 dialog의 loading/error/success/focus 복귀
5. session 없음 → 새 Chat session 생성
6. session 복원 → Chat, Parameters, Results 상태 확인
7. Chat 자연어 입력 → assistant 응답 → parameter write 여부가 true/false일 때 각각 확인
8. Parameters에서 official template 선택, 빈 draft, 직접 입력, 반복 이름 comma 입력, validation error, Save
9. 누락 필드가 있는 draft와 `isExecutable=true` ready state의 차이
10. Run review → job submit → WS/polling 진행 → completed/failed/cancelled 상태
11. Results 탐색 → Visualization 진입 → 첫 timestep loading → VTK viewer → field/timestep/control
12. drawer, panel close/open, resize, modal, Escape, keyboard focus return

실제 데이터는 dev 계정과 현재 backend 응답을 사용한다. simulation/job을 새로 만들거나 삭제하는 작업은 명시적 승인이 없으면 하지 않는다. mutation이 필요한 경우 먼저 read-only 흐름을 완료하고, 사용자 데이터와 토큰을 기록하지 않는다.

### C. 조사 결과를 증거와 제안으로 분리

발견 사항마다 다음을 구분해 기록한다.

- `Observed`: 코드·브라우저·network에서 확인한 사실
- `Contract`: 문서/API가 보장하는 사실
- `Inference`: 관찰에서 도출한 UX 가설
- `Proposal`: 디자인 변경안

예를 들어 “로딩이 길다”와 “dictionary/template/jobs 중 무엇을 기다리는지 구분되지 않는다”는 서로 다른 관찰이다. 해결책을 관찰 사실처럼 쓰지 않는다.

## 7. 디자인 탐색과 선택

최소 3개의 방향을 탐색하되, 단순 색상·radius·카드 변형은 별도 방향으로 세지 않는다. 방향은 정보 구조와 상호작용 원리가 달라야 한다. 예시는 출발점일 뿐이다.

- 기존 3-pane workbench를 유지하면서 상태·다음 행동·신뢰 정보를 강화하는 방향
- Parameters를 실행 준비 중심으로 끌어올리고 Chat/Results를 과업 단계에 맞춰 보조하는 방향
- 모바일과 좁은 화면에서 task mode를 명확히 하되 데스크톱 workbench와 상태 모델을 공유하는 방향

각 방향을 다음 기준으로 평가한다.

- 실행 성공률과 입력 오류 회복성
- parameter provenance와 검증 가능성
- session/result 탐색 비용
- 인지 부하와 정보 밀도
- 모바일·keyboard·200% zoom 적합성
- API/auth/state 계약 보존성
- 구현 규모와 회귀 위험
- 되돌리기 쉬운 정도

최종 선택은 “가장 새로워 보이는 방향”이 아니라 과업 성공과 계약 안전성이 가장 높은 방향으로 한다. 선택하지 않은 방향도 왜 버렸는지 간단히 남긴다.

## 8. 화면별 redesign acceptance criteria

### PFM login/auth

- PFM을 사용하려는 연구자가 로그인 뒤 무엇을 할 수 있는지 짧고 구체적으로 이해한다.
- CMSL brand와 PFM product identity의 관계가 보이되 marketing hero가 form보다 강하지 않다.
- 로그인, 계정 요청, 상태 조회, 이메일 인증, 비밀번호 재설정의 hierarchy가 명확하고 modal backdrop 아래의 form이 시각적으로 경쟁하지 않는다.
- mobile keyboard가 열린 상태에서도 active field, error, submit action이 보인다.
- dialog는 한 번에 하나의 task만 수행하며 close 후 trigger로 focus가 돌아간다.

### Workbench shell/navigation

- 5초 안에 현재 session/simulation/job과 지금 할 수 있는 primary action을 찾을 수 있어야 한다.
- session tree의 hierarchy, selected row, status, expand/collapse, rename/cancel action이 밀도는 높되 혼잡하지 않다.
- command bar는 title과 status, global action, panel control의 우선순위를 분리한다.
- panel을 닫아도 숨겨진 기능이 어디 있는지 알 수 있고, compact drawer가 canvas와 동시에 interaction되지 않는다.
- footer나 CMSL navigation 때문에 workbench의 주요 높이가 불필요하게 줄어들면 route-scoped shell 재구성을 검토한다.

### Chat

- conversation, system progress, job event를 같은 message style로 섞지 않는다.
- message composer는 입력 label, 예시, 전송 상태, 실패 복구, 중복 전송 위험을 명확히 한다.
- AI 응답 후 “답변 수신”과 “parameter snapshot 갱신”을 별도 feedback으로 표현한다.
- parameter 변경이 확인되면 변경 수와 Parameters로 이동하는 action을 제공하되, backend가 주지 않은 설명을 생성하지 않는다.
- 긴 markdown, code, scientific notation, 한국어·영어 혼합이 overflow 없이 읽힌다.

### Parameters

- template source(official/blank/historical), current template/version 상태, dirty/saved/read-only 상태가 혼동되지 않는다.
- category는 탐색 수단으로 작동해야 하며 숫자 badge와 accordion을 장식으로 사용하지 않는다.
- missing, invalid, changed parameter를 빠르게 찾고 해당 control로 이동할 수 있다.
- repeated-name comma input의 의미를 과도한 기술 설명 없이 이해할 수 있다.
- Save와 Run의 차이, 저장 차단 이유, 실행 차단 이유가 서로 구분된다.
- 완료/실패 simulation에서 read-only와 새 simulation replay/clone 흐름을 사용자가 예측할 수 있다.

### Run/job monitoring

- 실행 직전 snapshot과 job title/description 검토가 같은 dialog 안에서 hierarchy를 가진다.
- queued/submitted/running과 progress/current step을 구분한다.
- cancel은 위험과 결과를 설명하고 terminal 상태로 낙관적으로 바꾸지 않는다.
- timeout/502 뒤 결과 불확실 상태는 retry button을 즉시 강조하지 않고 reconciliation 중임을 보여준다.
- completed/failed/cancelled는 다음 action(Result 보기, 오류 검토, 새 simulation으로 재실행)이 다르다.

### Results/Visualization

- result list, selected result detail, visualization availability와 viewer loading을 하나의 모호한 “결과” 상태로 합치지 않는다.
- “Open visualization”은 사용 가능한 result/field가 준비되기 전까지 이유가 보이고, 준비되면 명확한 action이 된다.
- VTK canvas가 primary surface일 때 주변 control은 분석을 방해하지 않으며 keyboard/touch로 접근 가능하다.
- timestep, field, color map, camera, split view, analysis 도구는 빈번도와 위험도에 따라 progressive disclosure한다.
- 수치와 timestep은 tabular numerals를 사용하고 실제 label과 physical time이 혼동되지 않는다.
- dark canvas와 light workbench 사이 대비, focus ring, tooltip, legend의 가독성을 확인한다.

### Responsive/adaptive

- `1440x900`에서는 정보 밀도와 long-session 효율을 우선한다.
- `1280x720`에서는 낮은 높이에서도 command bar/tab/action이 content를 압도하지 않는다.
- `768x1024`에서는 drawer와 central task가 동시에 겹치지 않는다.
- `360x800`에서는 Chat, Parameters, Results의 핵심 task를 실제로 완료할 수 있다.
- `932x536` landscape에서는 vertical tabs, safe-area, toolbar overflow, canvas control을 검증한다.
- 200% zoom과 긴 영어/한국어 copy에서도 horizontal page overflow가 없어야 한다.

## 9. 구현 규칙

- 먼저 상태 모델·정보 구조·loading/error/empty/disabled/partial 상태를 정리하고, 그 다음 typography·spacing·color·motion을 다듬는다.
- 조사만 하고 멈추지 않는다. 선택한 방향을 login/auth와 핵심 workbench flow에 end-to-end로 구현하고, 기존 화면과 새 화면이 어정쩡하게 섞이지 않게 한다.
- visual system 변경은 token과 reusable feature component에 반영한다. 같은 역할의 surface·status·control이 화면마다 다른 raw style을 갖지 않게 한다.
- 각 주요 surface를 구현한 뒤 screenshot으로 자기 비평한다. hierarchy가 약하면 색을 더하기 전에 spacing, grouping, type scale, action placement를 먼저 수정한다.
- `Presentation -> Controller/Page -> Service/Helper -> lib/api adapter -> backend` 책임 방향을 지킨다.
- UI component에 simulation status 조합, API retry, canonical snapshot 판정, 외부 연동 로직을 넣지 않는다.
- `Entity`, DTO, schema, domain model, view model을 혼용하지 않는다.
- 현재 component ownership을 존중한다. `Simulation2Page`의 orchestration을 임의로 여러 presentation component에 복제하지 않는다.
- API 호출, 인증 header, URL, websocket URL은 UI에서 조립하지 않는다.
- `/cmsl*` 전역 style/theme을 수정하지 않고, 공유 global token 변경이 정말 필요한 경우 양쪽 앱 smoke test를 추가한다.
- 신규 색상·shadow·radius·font를 화면마다 하드코딩하지 말고 기존 PFM semantic token을 확장한다.
- `transition: all`, 과도한 gradient/blur, 큰 장식 animation, 임의 `z-[9999]`, 전역 `overflow-x: hidden` 추가를 피한다.
- modal/dialog/drawer는 기존 Radix/shadcn primitive와 portal/focus behavior를 재사용한다.
- interactive control은 keyboard로 도달·실행할 수 있어야 하며 coarse pointer에서 44px hit area를 유지한다.
- 상태를 색상만으로 표시하지 않는다. text, icon, shape, accessible label을 함께 사용한다.
- 변경 전후와 원인을 확인할 수 있고, 가능한 경우 restore/undo 또는 명확한 재검토 경로를 제공한다.
- 한국어와 영어의 긴 label, 빈 값, validation message, error detail, title이 layout을 깨지 않게 한다.
- 사용자가 요청하지 않은 backend schema, auth flow, role, endpoint, scientific default, parameter type/range를 임의로 추가하지 않는다.

## 10. 검증 gate

변경을 완료로 보고하기 전에 다음을 수행한다.

### 정적·코드 검증

- 변경 범위의 unit/component/integration test
- `npm.cmd run lint`
- 변경 위험에 맞는 TypeScript/build 검증
- `npm.cmd run test:boundaries`
- 필요 시 `npm.cmd run test:diff-check`, route smoke, 관련 API contract test
- API·architecture·state·flow·directory 문서가 실제 변경과 일치하는지 확인

### 브라우저 검증

가능한 경우 Playwright 또는 Chrome DevTools MCP로 실제 localhost 화면을 확인한다. 최소 viewport는 다음과 같다.

- `360x800`
- `768x1024`
- `1280x720`
- `1440x900`
- PFM workbench의 `932x536` landscape
- mobile keyboard로 content가 resize되는 상태

각 핵심 흐름에서 다음을 확인한다.

- 실제 render와 empty/loading/error/partial/ready/running/success 상태
- click/type/submit/escape
- keyboard tab order, visible focus, dialog/drawer focus trap 및 close 후 focus return
- panel resize와 drawer overflow
- 긴 한국어/영어 문자열, narrow width, 200% zoom
- console error/warning과 실패·중복·민감한 network 요청
- 대표 viewport screenshot
- `prefers-reduced-motion`

대표 viewport에서는 변경 전과 변경 후를 동일한 route/state/viewport로 캡처해 비교한다. 다음 항목을 screenshot review에 명시한다.

- 첫 시선이 향하는 곳과 primary action
- 현재 session/simulation/job 상태의 발견성
- content density와 불필요한 chrome 비율
- dialog/drawer backdrop과 layer 충돌
- parameter label·error·action의 스캔 가능성
- mobile에서 한 번에 노출되는 task 수
- 선택한 signature element가 실제 판단을 돕는지 여부

시각 결과가 선택한 design plan과 다르면 계획 문구를 사후에 맞추지 말고 구현을 수정한다. 한 번의 screenshot pass로 끝내지 않고 최소 한 차례 visual critique와 refinement를 수행한다.

브라우저 MCP가 없거나 세션을 열 수 없으면 HTTP 200, source review, test 통과를 브라우저 검증으로 포장하지 말고 “viewport/keyboard/focus/console/network/screenshot 미수행”을 명시한다.

## 11. 최종 보고 형식

마지막에는 다음을 근거와 함께 간결하게 보고한다.

1. 실제로 관찰한 핵심 문제와 영향도/빈도 우선순위
2. 탐색한 3개 이상 방향과 최종 선택 이유
3. 선택한 signature element, palette, typography, density, motion 원칙
4. `Keep / Refine / Recompose / Replace` 결정과 변경한 사용자 흐름·component·style scope
5. 화면별 before/after와 개선된 hierarchy·interaction
6. 보존한 auth/API/parameter/job/result 계약
7. 실행한 test, lint/type/build, viewport, keyboard/focus, console/network, screenshot 검증
8. 브라우저 또는 backend가 unavailable했던 검증과 그 한계
9. 남은 위험과 다음에 검증할 사용자 가설

보고서에는 token, password, cookie, Authorization header, 운영 URL의 credential query, 사용자 개인 정보를 포함하지 않는다.
