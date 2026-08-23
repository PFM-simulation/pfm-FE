# pfm-FE 아키텍처

## 문서 목적과 기준

이 문서는 `pfm-FE` 저장소가 실제로 소유하는 런타임 경계, 의존성 방향, 인증 및 외부 연동 방식을 설명하는 프로젝트 기준 문서다. 백엔드의 전체 REST/WebSocket 계약은 사용자 관리 참고자료인 [API 서버 명세](../../.codex/ref_docs/api-server-api-specification.md)를 따른다. 이 문서와 참고자료가 다르면 프런트엔드 구현 여부는 현재 소스가, upstream 계약은 참고자료가 기준이다.

## 시스템 요약

`pfm-FE`는 다음 기능을 한 Next.js 애플리케이션에서 제공한다.

- CMSL 연구실 공개 사이트와 CMS 콘텐츠 조회
- PFM 계정 신청, 로그인, 이메일 인증, 비밀번호 재설정
- 채팅 기반/수동 입력/`AA_PFM_input.txt` 변환 기반 시뮬레이션 작성과 실행
- Job 실시간 모니터링, 결과 탐색, VTK 시각화와 파생 결과 생성
- 관리자용 계정, 사용자, 시뮬레이션, CMS, 피드백 시트 관리
- 로컬 또는 Vercel Python 런타임을 이용한 PyCalphad 가능한 상 계산

## 기술 스택

| 영역 | 구현 |
| --- | --- |
| Framework | Next.js 15 App Router, 일부 Vercel Functions (`api/`) |
| UI | React 18, TypeScript, Tailwind CSS, shadcn/Radix UI |
| Server state | TanStack Query |
| Client state | React state, Zustand, `sessionStorage`, `localStorage` |
| Visualization | vtk.js, Three.js |
| Motion | Framer Motion, GSAP, Lenis |
| Local calculation | Python 3, PyCalphad |
| External AI | Google Gemini (`/api/chat`, 레거시) |
| Deployment | Vercel |
| QA | 사람이 직접 수행하며 저장소에 자동화 실행 경로를 두지 않음 |

이 저장소에는 애플리케이션 DB나 ORM이 없다. 영속 도메인 데이터는 PFM API 서버가 소유하고, 브라우저에는 토큰·편집 초안·환경설정만 저장한다. 자세한 경계는 [DB/저장소 문서](../database/schema.md)를 참고한다.

## 런타임 경계

```text
Browser
  App Router page
    -> page/feature component
      -> feature hook or Zustand/TanStack Query
        -> lib/api/* or lib/auth.ts
          -> lib/apiClient.ts
            -> same-origin /api/v1/*
              -> Next.js catch-all proxy
                -> PFM API server / Lab gateway

Browser -> /api/phase-calculator/* -> Node child process or Vercel Python function -> PyCalphad
Browser -> /api/chat -> Vercel Node function -> Gemini
Browser -> EmailJS browser SDK (현재 공개 문의 폼의 명시적 예외)
```

### 브라우저/UI 계층

- `app/**/page.tsx`는 URL 진입점과 화면 조립만 담당한다.
- `components/pages/**`는 기능 단위 화면을 구성한다.
- `components/simulation/**`, `components/node-monitoring/**`, `components/cms/**`는 도메인별 재사용 UI와 feature orchestration을 담당한다.
- `hooks/**`와 feature hook은 서버 상태 조회, 비동기 lifecycle, 복잡한 UI 전이를 캡슐화한다.
- `components/ui/**`는 도메인을 모르는 공통 primitive다.

### API/Application 경계

- `lib/api/*.ts`가 DTO, URL, query/body 변환, endpoint별 helper를 소유한다.
- `lib/auth.ts`가 로그인/인증 관련 use case와 토큰 lifecycle 진입점을 소유한다.
- `lib/apiClient.ts`가 인증 헤더, token refresh, timeout, 오류 정규화, same-origin URL 선택을 공통 처리한다.
- UI 컴포넌트는 PFM endpoint를 직접 조립하지 않는다.
- `app/api/v1/[...path]/route.ts`는 비즈니스 판단 없이 HTTP request/response를 upstream으로 전달한다.

### 서버/인프라 경계

- `app/api/health/route.ts`는 Lab health endpoint를 5초 제한으로 조회한다.
- `app/api/phase-calculator/**`는 가능한 상 계산의 HTTP 경계다.
- `lib/server/phaseCalculatorProcess.ts`는 로컬 Python child process lifecycle과 timeout/output 제한을 관리한다.
- `api/phase_calculator.py`는 Vercel Python runtime adapter다.
- `api/chat.js`는 Gemini SDK를 호출하는 레거시 serverless API다.

## 의존성 방향

허용되는 기본 방향은 다음과 같다.

```text
app page/layout
  -> components/pages or route guard
    -> feature components/hooks/stores
      -> lib/api domain adapter
        -> lib/apiClient
          -> app/api route or external transport
```

| 호출자 | 호출 가능 | 금지/주의 |
| --- | --- | --- |
| `app/**` | page component, provider, route guard | 도메인 규칙과 API body 조립 |
| `components/ui/**` | React/Radix/style utility | `lib/api`, auth, feature store 의존 |
| Feature component | feature hook/store, `lib/api`의 좁은 helper | raw PFM URL 직접 호출 |
| Feature hook/store | `lib/api`, pure mapper/helper | DOM 표현 책임 혼합 |
| `lib/api/**` | `lib/apiClient`, DTO mapper | JSX와 화면 상태 |
| Route handler | server adapter, upstream `fetch` | 사용자 workflow 상태와 UI 규칙 |
| `lib/server/**` | Node/Python process 경계 | client component에서 import |

현재 구현에는 두 가지 명시적 legacy 예외가 있다.

1. `components/pages/public/ContactPage.tsx`가 EmailJS browser SDK를 직접 호출한다.
2. `lib/api/legacySimulation.ts`는 `NEXT_PUBLIC_BACKEND_URL`로 레거시 backend에 직접 요청한다.

신규 기능은 이 예외를 확장하지 않으며 `lib/api/*`와 same-origin proxy 경계를 사용한다.

## 애플리케이션 조립

`app/layout.tsx`는 전 페이지에 공통 metadata, font, Header, Footer, ScrollToTopButton을 적용한다. `app/providers.tsx`는 다음 provider를 조립한다.

1. `QueryClientProvider`: 기본 `staleTime` 30초, window focus 자동 refetch 비활성화. CMS/Admin/Experiment/Feedback처럼 mutable server resource는 feature query에서 `staleTime=0`, focus refetch를 명시한다.
2. `AuthSessionProvider`: 공유 `/auth/me`, auth-loss 전파, public CMS cache를 보존한 사용자 귀속 Query/Zustand cleanup 관리. 보호 route의 redirect는 각 guard가 담당한다.
3. `LanguageProvider`: 영어/한국어 번역과 `app-language` 설정 관리
4. `Toaster`: 전역 toast 렌더링

`/simulation2`의 nested layout은 모바일 viewport와 기능별 화면 컨테이너를 추가한다. 인증 자체는 middleware가 아니라 client route guard가 수행하며, 서버 API가 최종 권한 검사를 다시 수행해야 한다.

## 인증 및 권한 아키텍처

### 토큰 lifecycle

1. 로그인 성공 시 access/refresh token을 현재 탭의 `sessionStorage`에 저장한다.
2. JWT `exp`를 읽어 만료 60초 전에 proactive refresh를 예약한다.
3. 보호 API는 `Authorization: Bearer`를 첨부한다.
4. 응답에 `X-New-Access-Token`이 있으면 access token을 교체한다.
5. 보호 API가 401이면 refresh 요청을 single-flight로 한 번 수행하고 원 요청을 한 번 재시도한다.
6. refresh 실패 시 토큰을 지운다. logout은 모든 visualization 요청/session만 먼저 정리하고 서버 인증 폐기를 best-effort로 호출한 뒤 항상 로컬 토큰을 제거한다. 실행 중인 Simulation/Job은 취소하지 않으며, 안전한 현재 내부 path/query/hash를 login `next`에 보존한다.

브라우저의 HTTP `/api/v1/*` 요청은 same-origin proxy를 사용한다. Job monitor WebSocket URL은 `lib/api/http.ts`가 configured PFM origin을 `ws:`/`wss:`로 바꾸어 직접 생성하며, 호출자가 필요한 인증 query를 전달할 수 있다. Job monitor는 WebSocket 알림을 주 경로로 사용하되 HTTP events/detail snapshot을 canonical DTO source와 단절 fallback으로 유지한다. Visualization WebSocket은 raw Trame relay 외의 client 계약이 없어 URL helper/TODO만 있고 runtime에서는 연결하지 않는다. 실제 토큰은 로그나 문서 예시에 남기지 않는다.

### UI 접근 경계

| 경계 | UI 조건 | 실패 동작 |
| --- | --- | --- |
| `/simulation2/**` | access token 존재, `GET /auth/me` 성공, `emailVerified=true` | `/pfm_chat/login`으로 이동 |
| 게시물 edit route | `role=admin`, `status=active`, `emailVerified=true` | anonymous/비활성/미인증/비관리자별 차단 UI |
| `/cmsl20043` | `role=admin`, `status=active`, `emailVerified=true` | 로그인/비활성/미인증/권한 오류 화면 |
| Feedback mutation | `admin` 또는 `kmu_cmsl` | UI 비활성/오류 표시, 서버가 최종 403 |

UI guard는 가시성과 이동을 제어할 뿐 authorization의 보안 경계가 아니다. PFM API 서버가 모든 보호 endpoint에서 인증과 권한을 다시 검증한다.

## API와 네트워크 흐름

### PFM REST proxy

`app/api/v1/[...path]/route.ts`는 `GET`, `HEAD`, `POST`, `PATCH`, `PUT`, `DELETE`를 지원한다.

- upstream origin 우선순위: `NEXT_PUBLIC_PFM_API_URL` → `NEXT_PUBLIC_PFM_API_BASE_URL`
- 설정 값 끝의 `/`와 `/api/v1`은 제거한 뒤 원래 path/query를 붙인다.
- request의 hop-by-hop header를 제거하고 나머지 header/body를 보존한다.
- response body/status/header를 streaming하며 재압축으로 잘못된 길이가 전달되지 않도록 `content-encoding`, `content-length`, `transfer-encoding`을 제거한다.
- origin 누락은 `500 CONFIGURATION_ERROR`, network 실패는 retryable `502 UPSTREAM_REQUEST_ERROR`다.
- client request abort를 upstream fetch에 전달한다. Visualization refresh proxy는 30초를 넘기면 retryable `504 UPSTREAM_REQUEST_ERROR`를 반환한다.
- redirect는 자동 추적하지 않고 upstream 응답을 그대로 반환한다.

### 오류와 retry

`lib/apiClient.ts`는 오류를 `ApiError { status, code, message, details }`로 정규화한다. FastAPI 422 `detail[]`도 `VALIDATION_ERROR`와 camelCase field 정보로 변환하되 `parameters` 아래의 Lab parameter 이름은 원형을 보존한다.

- retry 가능 기본 HTTP 상태: `408`, `425`, `429`, `500`, `502`, `503`, `504`
- retry 금지 기본 HTTP 상태: `400`, `401`, `403`, `404`, `409`, `422`
- server의 `details.retryable`이 있으면 그것이 최우선이다.
- network `TypeError`와 timeout은 retry 가능, 사용자 abort는 retry 금지다.
- 공통 최대 retry 판단 값은 2회이며 실제 재시도 횟수와 주기는 각 query/hook이 소유한다.

## 서버 상태와 클라이언트 상태

TanStack Query는 관리자, 실험 dashboard, node monitoring처럼 cache/refetch가 필요한 server state를 담당한다. `/simulation2` workflow의 연속 전이는 page와 feature hook이 관리하고, 복구가 필요한 draft만 Zustand로 저장한다.

`/simulation2`의 session/simulation 목록과 선택 simulation의 Job/Result 목록은 resource별 단일 feature fetch hook이 조회 snapshot을 소유한다. URL과 서버 응답을 workflow state로 복원하는 hydration은 mutation이나 목록 invalidation으로 취급하지 않는다. 여러 화면 소비자는 같은 snapshot을 공유하고, mutation 성공과 terminal Job 전이는 영향받은 resource owner에 한 번만 refresh를 요청한다. Result availability와 최신 Result 선택도 같은 Result 목록 snapshot에서 파생하되 terminal 확인은 현재 `jobId`에 속한 Result만 인정한다. Active simulation 선택은 Job 목록만 먼저 조회하고 초기 Result 목록은 생략하며, Job 복원은 이 hook의 같은 simulation snapshot을 기다려 사용한다. 같은 `resultId`의 detail은 page가 in-flight request와 선택 snapshot을 공유해 Result Explorer와 visualization 진입이 재사용하고, 응답 시점의 session/simulation/result identity가 바뀌었으면 화면 상태에 반영하지 않는다. Viewer용 Result identity는 `visualizableResultId`와 `visualizationResultId`로 의미를 분리하고, backend public `visualizationId`는 `useVisualizationSession`의 비영속 operation registry 한 곳만 소유한다. 활성 ID는 Zustand나 browser storage에 저장하지 않는다.

- 인증 token, chat/parameter draft, 새 빈 chat session one-shot handoff와 불확실한 create marker: 탭 범위 `sessionStorage`
- VTK cache 설정과 언어: `localStorage`
- VTK XML payload: 메모리 byte-LRU(브라우저 저장소에 payload를 쓰지 않음)
- PFM 도메인 resource: PFM API 서버가 source of truth

상태 enum과 전이는 [상태 문서](state.md)에 정의한다.

## 주요 외부 연동

| 외부 시스템 | Adapter/진입점 | 계약과 실패 경계 |
| --- | --- | --- |
| PFM API server | `lib/api/*` → `lib/apiClient.ts` → `/api/v1/*` | 외부 명세 기준, proxy 500/502 정규화 |
| Lab input preview renderer | `previewSimulationInput` → `POST /api/v1/simulation-input-previews` | canonical `inputName`과 exact `actualInputName`, 실행 옵션으로 `AA_PFM_input.TXT`를 읽기 전용 렌더링; Job/file lifecycle 없음 |
| Job monitor HTTP polling | `useJobMonitorSession.ts` → `lib/api/jobs.ts` | events/detail snapshot을 3초 간격으로 조회 |
| Visualization session/readiness | `SimulationTreeSidebar.tsx`/Result 화면 → `Simulation2Page.tsx` → `useVisualizationSession.ts` → `lib/api/visualizations.ts` | 좌측 Simulation/Job 선택 또는 Result 탭 진입마다 독립된 `{resultId, visualizationId}` runtime operation을 추가한다. 기존 create/refresh/polling을 교체하지 않고 마지막 operation만 UI 전경 상태에 반영한다. Create 뒤 refresh를 즉시 호출하며 `initializing` 동안 3초 순차 조회하고, 로그아웃 때 모든 visualization operation/session만 정리한다 |
| Lab Job log tail | `JobLogContextPanel.tsx` → `useJobLog.ts` → `lib/api/jobs.ts` | 결과 sidebar 마지막에서 선택 Result Job을 우선해 최근 100줄을 5초 간격으로 순차 조회하고 browser storage에는 저장하지 않음 |
| Visualization WebSocket | `lib/api/visualizations.ts` | 직접 WSS, viewer HTTP 경로와 분리 |
| Lab health | `/api/health` | 5초 timeout, JSON object가 아니면 502 |
| PyCalphad | `/api/phase-calculator/*` → Python | 120초 process timeout, 입력/출력 크기 제한 |
| Gemini | `/api/chat` | `GEMINI_API_KEY`, JSON 응답 강제, 레거시 전용 |
| EmailJS | `ContactPage.tsx` | 공개 browser key 사용, 폼 성공/실패 UI |
| Vercel Analytics | `app/layout.tsx` | Vercel 환경에서만 로드 |

## 환경 변수

`.env.example`은 배포/로컬 설정의 기본 목록이다. 아래의 `PFM_HEALTH_CHECK_URL`과 `PFM_PHASE_CALCULATOR_PYTHON`은 코드가 지원하지만 현재 예시 파일에는 없는 선택 override다. 실제 secret이나 credential은 문서, 로그, commit에 넣지 않는다.

| 변수 | 노출 | 소비처 | 동작 |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_PFM_API_URL` | browser/server | `lib/apiClient.ts`, PFM proxy | PFM origin의 우선 설정 |
| `NEXT_PUBLIC_PFM_API_BASE_URL` | browser/server | 위와 동일 | 호환용 fallback |
| `PFM_HEALTH_CHECK_URL` | server | `/api/health` | 미설정 시 `https://lab.cmsl-kookmin.com/health` |
| `PFM_PHASE_CALCULATOR_PYTHON` | server | phase calculator process | Python executable override |

로컬 phase calculator는 Python 3.12 전용 `.phase-calculator-venv`를 사용한다.
runtime resolver는 Windows 표준 venv의 `Scripts/python.exe`, POSIX venv의
`bin/python`, Windows Conda prefix의 `python.exe`를 순서에 맞게 탐색하며,
override가 있으면 `PFM_PHASE_CALCULATOR_PYTHON`을 최우선으로 사용한다.
| `NEXT_PUBLIC_EMAILJS_SERVICE_ID` | browser | Contact page | build와 문의 발송에 필요 |
| `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID` | browser | Contact page | build와 문의 발송에 필요 |
| `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY` | browser | Contact page | 공개 EmailJS key |
| `GEMINI_API_KEY` | server | `/api/chat` | 없으면 500 configuration error |
| `NEXT_PUBLIC_BACKEND_URL` | browser | legacy simulation adapter | 레거시 전용, 신규 사용 금지 |
| `VERCEL`, `VERCEL_ENV` | server platform | phase calculator route | Python Vercel function 사용 여부 |

## 아키텍처 결정 기록

| 결정 | 이유 | 영향 |
| --- | --- | --- |
| Browser PFM REST를 same-origin `/api/v1/*`로 고정 | CORS와 refresh 경로 불일치 방지 | HTTP는 catch-all proxy, Job monitor WebSocket만 직접 연결; Visualization relay는 계약 확정 전 boundary-only |
| PFM DTO를 `lib/api/*`가 소유 | UI와 transport 계약 분리 | component에서 raw endpoint 조립 금지 |
| 토큰을 `sessionStorage`에 저장 | 탭 session 범위 유지 | 탭 간 자동 공유 없음, logout 시 즉시 제거 |
| Job monitor는 generation-scoped WebSocket 알림과 HTTP canonical snapshot을 결합 | 오래된 비동기 응답이 새 Job 상태를 덮는 문제와 socket 단절 시 상태 누락 방지 | 연결 중 30초 안전 확인, 단절 시 3초 fallback, events `sync=true` 후 detail `sync=false` |
| Simulation workbench 조회는 resource별 단일 feature hook snapshot을 공유 | mount, hydration, 복수 consumer가 같은 GET을 반복하는 문제 방지 | hydration은 invalidate하지 않고 mutation/terminal event가 관련 resource를 한 번만 갱신 |
| VTK cache를 memory LRU + pinned IndexedDB로 계층화 | 재방문·재탐색 다운로드를 없애면서 큰 XML payload가 렌더링 메모리를 고갈시키는 문제 방지 | memory 250/200 MiB, persistent 기본 4 GiB 및 browser quota 90% |
| PyCalphad를 별도 process/runtime 경계에 배치 | Python 의존성과 Next UI 분리 | 로컬 child process와 Vercel function 두 실행 경로 |
| 백엔드 전체 명세를 `.codex/ref_docs`로 분리 | frontend 소유 계약과 외부 계약 혼동 방지 | 루트 docs는 실제 frontend surface와 mapping만 문서화 |

## 관련 문서

- [디렉토리와 route](directory.md)
- [컴포넌트/모듈 경계](component.md)
- [상태와 전이](state.md)
- [기능 흐름](flow.md)
- [프런트엔드 endpoint index](../api/endpoints.md)
- [프런트엔드 API 명세](../api/specification.md)
- [DB 및 브라우저 저장소 경계](../database/schema.md)
