# pfm-FE 작업 컨텍스트

이 문서는 Codex가 저장소를 빠르게 탐색하기 위한 운영 색인이다. 프로젝트 계약의 정본은 루트 `docs/`이며, 이 문서와 소스 또는 루트 문서가 다르면 현재 소스·설정·테스트를 확인한 뒤 정본을 갱신한다.

검증 기준일: 2026-08-10

## 1. 현재 프로젝트

- Next.js 15 App Router, React 18, TypeScript(`strict: false`), Tailwind CSS 3, shadcn/Radix UI 기반 프런트엔드다.
- TanStack Query가 서버 상태를, React state/context와 일부 Zustand store가 화면·초안 상태를 담당한다.
- 시각화는 VTK.js와 Three.js, 모션은 Framer Motion과 GSAP를 사용한다.
- 패키지 기준 런타임은 Node.js 24.x, npm 11.x다.
- 루트 `app/layout.tsx`가 공통 레이아웃을, `app/providers.tsx`가 QueryClient·언어·toast provider를 구성한다.

## 2. 제품 경계

| 영역 | 주요 경로 | 현재 데이터/API 경계 | 변경 원칙 |
| --- | --- | --- | --- |
| 공공 사이트·CMS/게시판 | `/`, `/board/*`, `/people/*`, `/research/*`, `/cmsl*`, 관리자 화면 | `lib/api/cms.ts`를 포함한 API adapter와 `/api/v1/cms*`, `/api/v1/admin/cms*` | 별도 요청이 없으면 기능·인증·스타일을 수정하지 않는다. |
| PFM 시뮬레이션 앱 | `/simulation2`, `/simulation2/experiments`, `/simulation2/feedback-sheet`, `/viewer` | PFM auth/session/simulation/job/result/visualization adapter | Job·결과·모니터 상태는 session/simulation/job 식별자를 혼용하지 않는다. |
| 레거시 AI 경계 | `api/chat.js` 및 명시된 legacy helper | 별도 외부 AI 연동 | PFM API base URL이나 same-origin proxy의 fallback으로 사용하지 않는다. |

두 제품 영역은 같은 Next.js 프런트에 존재하지만 기능 상태와 style/theme 소유권을 분리한다. 현재 저장소와 루트 문서에서 CMS 런타임은 PFM 백엔드 API와 MySQL을 기준으로 한다. `.codex/ref_docs`의 Supabase 자료는 CMS 마이그레이션 이력/참고자료이며 현재 프런트 런타임의 근거가 아니다.

## 3. 코드 지도와 의존 방향

```text
app route/page
  -> components/pages 또는 feature component
    -> feature hook / 순수 workflow helper
      -> lib/api/* adapter
        -> lib/apiClient.ts
          -> same-origin /api/v1/*
            -> app/api/v1/[...path]/route.ts
              -> PFM backend
```

- `app/`: App Router의 route, layout, proxy route 경계. 페이지 파일은 가능한 한 화면 컴포넌트에 위임한다.
- `components/pages/`: 화면 단위 orchestration. 큰 화면은 feature component와 hook으로 점진적으로 분리한다.
- `components/simulation/`: `/simulation2` 전용 UI, workbench, session, result, visualization 경계.
- `components/ui/`: shadcn primitive. 제품별 정책과 비즈니스 로직을 넣지 않는다.
- `hooks/`: 재사용 가능한 브라우저·query·상태 orchestration.
- `lib/api/`: 리소스별 PFM API adapter, DTO, mapping의 기본 위치.
- `lib/apiClient.ts`: base URL, auth/refresh, timeout, 공통 오류·retry 분류 경계.
- `lib/`: 순수 helper, 상태 전이, view-model mapping, 공통 utility.
- `api/`: Vercel/legacy API function. App Router proxy와 목적을 구분한다.
- `scripts/`: boundary, approval gate, scope, route smoke 등 저장소 검증 도구.

프런트엔드에는 백엔드식 Service class를 의무화하지 않는다. 화면 orchestration은 page/hook, 재사용 가능한 규칙은 순수 helper/module, 네트워크 계약은 `lib/api/*`가 소유한다. 컴포넌트가 endpoint, 인증 헤더, backend DTO 해석을 직접 소유하지 않게 하는 것이 핵심이다.

## 4. API·인증·프록시 계약

- 브라우저의 PFM JSON 요청은 상대 경로 `/api/v1/*`를 사용한다.
- `app/api/v1/[...path]/route.ts`는 `NEXT_PUBLIC_PFM_API_URL`, 없으면 legacy `NEXT_PUBLIC_PFM_API_BASE_URL`을 upstream origin으로 사용한다.
- PFM proxy는 LLM worker URL로 fallback하지 않는다. origin 누락은 구성 오류, upstream network 실패는 retry 가능한 `502 UPSTREAM_REQUEST_ERROR`로 구분한다.
- access/refresh token, proactive refresh, single-flight refresh, timeout, 인증 오류 분류는 공통 client 경계를 우회하지 않는다.
- CMS와 simulation 호출 모두 UI에서 직접 `fetch`하지 않고 기존 `lib/api/*` helper를 사용한다.
- 인증되지 않음(401), 권한 부족(403), 충돌(409), validation(422), upstream/transport 오류를 같은 사용자 상태로 뭉개지 않는다.

세부 계약은 `docs/api/specification.md`, 프런트 helper와 backend family의 연결은 `docs/api/frontend-backend-api-map.md`를 따른다. 이 저장소에는 현재 `docs/api/endpoints.md`가 없으므로 존재를 가정하지 않는다.

## 5. `/simulation2` 핵심 불변식

- parameter dictionary와 canonical snapshot이 입력 계약의 기준이다. UI draft, API payload, 저장 snapshot을 동일 객체로 취급하지 않는다.
- backend resource 위계는 `Session -> linked Simulation -> Jobs`다. 한 simulation은 여러 terminal Job 이력을 순차적으로 소유할 수 있으며, Job 실행은 현재 session/simulation identity를 절대 새로 만들지 않는다. active Job이 없으면 같은 `simulationId`로 바로 submit하고, 있으면 사용자 종료 확인과 backend `cancelled` 확인 뒤에만 같은 `simulationId`로 다음 Job을 submit한다. `stop_pending`에는 submit하지 않는다. Terminal simulation의 parameter snapshot은 읽기 전용으로 표시하며 Save를 replacement session/simulation 생성으로 우회하지 않는다.
- 현재 프런트 Job monitor는 첨부 backend 계약의 `/jobs/{jobId}/monitor/ws`를 채택한다. 연결 전에는 HTTP event/detail snapshot을 읽고, WebSocket 연결 실패·인증 refresh 재연결 대기에는 같은 single-flight HTTP polling으로 fallback한다.
- current source/root docs 기준 한 simulation의 active Job 제한이 존재한다. 동시 active Job 지원은 frontend gate와 backend authoritative constraint가 함께 바뀌기 전까지 구현된 것으로 기록하지 않는다.
- Job snapshot, result, monitor, cancel 상태는 해당 `jobId`에 귀속시킨다. 이전 Job의 terminal/monitor 상태를 새 Job에 재사용하지 않는다.
- 결과·VTK 파일은 result API와 기존 viewer adapter를 통해 읽는다. 브라우저가 Lab/Gateway 저장소를 직접 호출하지 않는다.
- timestep UI는 배열 index가 아니라 실제 timestep label을 표시하고, polling/retry는 query policy와 terminal guard를 따른다.

## 6. 문서 라우팅

| 질문 | 먼저 볼 문서 | 보조 확인 |
| --- | --- | --- |
| 전체 구조·의존 방향 | `docs/architecture/architecture.md`, `directory.md` | 실제 route/import와 tests |
| 컴포넌트·상태 소유권 | `docs/architecture/component.md`, `state.md` | 관련 page/hook/store |
| 사용자·Job·결과 흐름 | `docs/architecture/flow.md`, `query-policy.md` | workflow helper와 query tests |
| 환경 변수·origin | `docs/architecture/environment.md` | `.env.example`, `lib/apiClient.ts`, proxy route |
| API 계약 | `docs/api/specification.md` | `lib/api/*`, backend reference |
| FE↔BE 호출 지도 | `docs/api/frontend-backend-api-map.md` | adapter/proxy tests |
| parameter catalog | `docs/api/simulation-parameter-catalog.md` | dictionary/snapshot helpers |
| backend 내부 구조·DB·migration | `.codex/ref_docs/pfm-api-server/*` | 루트 계약과 현재 source로 채택 여부 확인 |

`.codex/ref_docs/pfm-api-server`는 backend 저장소에서 동기화된 참고 미러다. `architecture.md`, `flow.md`, `backend_api.md`, `lab_runtime_migration_guide.md` 같은 일부 파일은 다른 ref 파일의 호환 alias이므로 직접 편집하지 않는다. backend 전용 DB 구조, WebSocket, migration 계획이 루트 프런트 계약보다 우선하지 않는다.

## 7. 검증 선택

- 기본 정적 검사: `npm.cmd run lint`, 관련 Vitest, `npm.cmd run test:boundaries`.
- API/경계 변경: 관련 unit test와 `test:route-smoke`, `test:approval-gates`, 필요 시 `test:strict-scope` 계열을 추가한다.
- 넓은 변경: `npm.cmd run test:run`, `npm.cmd run build`를 위험도에 맞춰 실행한다.
- UI/API 연동/route/반응형/접근성/motion 변경: localhost browser QA가 필수다. `local_browser_qa` 또는 main Codex의 project-local Playwright를 기본으로 하고 Chrome DevTools를 진단 대안으로 사용해 렌더링, 핵심 상호작용, viewport, keyboard/focus, console, network, screenshot을 확인한다. 인증·비공개 데이터는 외부 Claude로 보내지 않으며 외부 보조 검증 실패가 로컬 QA를 막지 않게 한다.
- 문서·Codex 규칙만 변경: conflict marker, 참조 경로, Markdown 구조, `git diff --check`, 관련 hook test, 최종 diff/status를 검증한다. 브라우저 QA 대상이 아니다.

## 8. 드리프트 주의점

- 날짜가 붙은 audit, handoff, validation 문서는 특정 시점의 증거다. 서로 충돌하면 최신 정본 문서와 현재 source/test를 확인한다.
- `CLAUDE.md`, 사용자 제공 안내, backend migration 문서에 남은 Supabase 표현을 현재 CMS 런타임 사실로 자동 승격하지 않는다.
- ref backend 문서의 새 endpoint나 migration target은 프런트 adapter와 루트 API 명세에 반영됐는지 확인한다.
- 대형 page component의 기존 구조는 사실이지만 새 로직을 계속 쌓아야 한다는 근거가 아니다. 현재 요청 범위 안에서 ownership boundary를 지킨다.
- commit, push, deploy, GitHub write, 운영 변경은 명시적 요청이 있을 때만 한다.
