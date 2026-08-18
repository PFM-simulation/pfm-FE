# pfm-FE 아키텍처

## 범위

`pfm-FE`는 Next.js App Router 기반 프런트엔드다. 한 배포 안에 공공/CMS 앱과 PFM 시뮬레이션 앱이 있지만 인증, 상태, API adapter, style/theme 경계를 분리한다.

| 영역 | 주요 route | API 경계 |
| --- | --- | --- |
| 공공/CMS | `/`, `/board/*`, `/people/*`, `/research/*`, `/cmsl*`, `/cmsl20043` | `lib/api/cms.ts`, admin adapter |
| PFM simulation | `/simulation2`, `/simulation2/experiments`, `/simulation2/feedback-sheet`, `/viewer` | auth/session/simulation/job/result adapter |
| Legacy AI | 명시된 legacy 화면과 `api/chat.js` | PFM API와 분리된 외부 AI 경계 |

## 의존 방향

```text
app route/page
  -> page 또는 feature component
    -> hook / pure workflow helper
      -> lib/api/* adapter
        -> lib/apiClient.ts
          -> same-origin /api/v1/*
            -> app/api/v1/[...path]/route.ts
              -> PFM backend
```

- Route/page는 진입, provider, guard, 화면 조립을 담당한다.
- Component는 표현과 사용자 입력을 담당하며 endpoint, 인증 header, backend DTO mapping을 만들지 않는다.
- Hook은 query/mutation과 화면 상태를 조합한다. 순수 helper는 validation, 상태 전이, payload mapping을 담당한다.
- `lib/api/*`는 리소스별 transport 계약과 DTO를, `lib/apiClient.ts`는 auth/refresh/timeout/공통 오류를 소유한다.
- Proxy는 path/query/body/header 전달과 좁은 오류 매핑만 수행한다.

## API와 인증

- 브라우저 JSON 요청은 same-origin `/api/v1/*`를 사용한다.
- Proxy upstream은 `NEXT_PUBLIC_PFM_API_URL`, 그다음 legacy `NEXT_PUBLIC_PFM_API_BASE_URL`에서만 선택한다. LLM worker URL은 fallback이 아니다.
- 401, 403, 409, 422, upstream/transport 오류를 같은 상태로 합치지 않는다.
- CMS와 simulation UI 모두 직접 `fetch`하지 않고 기존 `lib/api/*` helper를 사용한다.
- 토큰과 credential은 공통 auth/client 경계를 우회해 저장·로그·문서화하지 않는다.

## 상태 소유권

- TanStack Query: 서버 상태와 mutation 결과.
- React state/context: 화면 수명에 한정된 interaction과 orchestration.
- 기존 Zustand store: 브라우저에 복구해야 하는 PFM draft.
- Backend: simulation/job/result의 authoritative 상태와 validation.

Request/response DTO, canonical parameter snapshot, local draft, form input, view model을 서로 같은 객체로 취급하지 않는다.

## Simulation 핵심 계약

- Parameter dictionary와 canonical snapshot이 실행 입력의 기준이다.
- 한 simulation에는 `submitted`/`pending`/`running` Job을 동시에 하나만 허용한다.
- Terminal Job 이력이 있어도 active Job이 없고 현재 snapshot이 실행 가능하면 같은 simulation에 다음 Job을 순차 제출한다.
- Job monitor는 event `sync=true` 뒤 detail `sync=false` HTTP polling을 사용한다. 상태와 result는 해당 `jobId`에 귀속한다.
- Result field/timestep은 실제 backend label을 사용한다. `/simulation2` 기본 viewer는 result API의 VTK XML을 VTK.js로 직접 렌더링하며 Lab/Gateway URL을 브라우저에 노출하지 않는다.

## 문서와 변경 원칙

- API 상세 계약: `docs/api/specification.md`의 관련 endpoint 절.
- 컴포넌트/상태/흐름: 같은 디렉터리의 `component.md`, `state.md`, `flow.md`.
- 환경 변수: `environment.md`.
- Backend 참고자료는 `.codex/PROJECT_CONTEXT.md`의 라우팅에 따라 필요한 파일만 확인한다.
- 일회성 결정, audit, handoff, validation 기록은 새 Markdown으로 누적하지 않고 Git/PR/issue 이력에 둔다.
