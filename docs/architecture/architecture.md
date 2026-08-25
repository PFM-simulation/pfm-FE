# pfm-FE 아키텍처

## 문서 목적과 기준

이 문서는 `pfm-FE` 저장소가 실제로 소유하는 런타임 경계, 의존성 방향, 인증 및 외부 연동 방식을 설명하는 프로젝트 기준 문서다. 백엔드의 전체 계약은 사용자 관리 참고자료인 [API 서버 명세](../../.codex/ref_docs/API_specification.md)를 따른다. 이 문서와 참고자료가 다르면 프런트엔드 구현 여부는 현재 소스가, upstream 계약은 참고자료가 기준이다. 현재 frontend runtime은 PFM 연동에 HTTP만 사용하며 참고자료의 Trame/WebSocket 계약은 레거시로 소비하지 않는다.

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
Browser -> ContactPage -> lib/contactEmailClient -> EmailJS browser SDK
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
- `lib/authRedirect.ts`가 로그인 화면과 보호 route guard가 공유하는 내부 redirect 검증을 소유한다.
- `lib/api/cmsStableTraversal.ts`는 `cms.ts` 공개 adapter 뒤에서 전체 목록의 runtime page 검증과 consistency-only 재순회를 소유한다.
- `lib/apiClient.ts`가 인증 헤더, token refresh, timeout, 오류 정규화, same-origin URL 선택을 공통 처리한다.
- UI 컴포넌트는 PFM endpoint를 직접 조립하지 않는다.
- `app/api/v1/[...path]/route.ts`는 비즈니스 판단 없이 HTTP request/response를 upstream으로 전달한다.

People 공개 화면과 관리자 편집기는 새 endpoint를 만들지 않고 기존 CMS adapter를 공유한다. `professor` page는 단일 프로필 객체, `emeritus` page는 표시 순서가 보존되는 `profiles[]`를 사용한다. 명예교수는 교수 프로필의 표시·편집 항목을 재사용하되 `experience` 경력 항목은 공개 화면과 관리자 폼에서 제외한다. 구성원과 졸업생은 각각 `members`, `alumni` resource의 canonical 영문 값을 저장하고 `LanguageProvider`가 UI label만 번역한다. 졸업생 `degree=Research Professor`의 한국어 UI label은 `연구교수`이며, 대표 사진은 `image_asset_ids[0]`을 읽는다. 브라우저는 asset URL이나 mutation endpoint를 직접 조립하지 않는다.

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

현재 구현에는 한 가지 명시적 legacy 예외가 있다.

1. `lib/api/legacySimulation.ts`는 `NEXT_PUBLIC_BACKEND_URL`로 레거시 backend에 직접 요청한다.

공개 문의 폼의 EmailJS SDK 호출은 `lib/contactEmailClient.ts` 전용 client 경계로 분리했다. 신규 기능은 남은 legacy 예외를 확장하지 않으며 `lib/api/*`, 전용 external client와 same-origin proxy 경계를 사용한다.

## 애플리케이션 조립

`app/layout.tsx`는 전 페이지에 공통 metadata, font, Header, Footer, ScrollToTopButton을 적용한다. `app/providers.tsx`는 다음 provider를 조립한다.

1. `QueryClientProvider`: 기본 `staleTime` 30초, window focus 자동 refetch 비활성화, `shouldRetryApiRequest`를 사용한 retryable 오류 최대 2회 재시도. CMS/Admin/Experiment/Feedback처럼 mutable server resource는 feature query에서 `staleTime=0`, focus refetch를 명시하고 필요하면 query별 `retry`로 공통 기본값을 대체한다.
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
6. refresh 실패 시 토큰을 지운다. logout은 진행 중인 보호 HTTP 요청을 취소하고 서버 인증 폐기를 best-effort로 호출한 뒤 항상 로컬 토큰을 제거한다. 실행 중인 Simulation/Job은 취소하지 않으며, 안전한 현재 내부 path/query/hash를 login `next`에 보존한다.

브라우저의 `/api/v1/*` 요청은 모두 same-origin HTTP proxy를 사용한다. Job monitor는 3초마다 events `sync=true`를 완료한 뒤 detail `sync=false`를 읽는 순차 polling을 canonical source로 사용한다. 시각화는 Result HTTP content와 browser vtk.js로 직접 렌더링하며 server viewer session이나 access token query를 만들지 않는다. 실제 토큰은 로그나 문서 예시에 남기지 않는다.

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
- client request abort를 upstream fetch에 전달한다.
- redirect는 자동 추적하지 않고 upstream 응답을 그대로 반환한다.

### 오류와 retry

`lib/apiClient.ts`는 오류를 `ApiError { status, code, message, details }`로 정규화한다. FastAPI 422 `detail[]`도 `VALIDATION_ERROR`와 camelCase field 정보로 변환하되 `parameters` 아래의 Lab parameter 이름은 원형을 보존한다.

- retry 가능 기본 HTTP 상태: `408`, `425`, `429`, `500`, `502`, `503`, `504`
- retry 금지 기본 HTTP 상태: `400`, `401`, `403`, `404`, `409`, `422`
- server의 `details.retryable`이 있으면 그것이 최우선이다.
- network `TypeError`와 timeout은 retry 가능, 사용자 abort는 retry 금지다.
- `QueryClientProvider`의 기본 query retry는 `shouldRetryApiRequest`로 위 분류를 적용하며 retryable 오류만 최대 2회 재시도한다. 기능별 query/hook은 자신의 `retry`를 명시해 공통 기본값을 대체할 수 있다.

## 서버 상태와 클라이언트 상태

TanStack Query는 관리자, 실험 dashboard, node monitoring처럼 cache/refetch가 필요한 server state를 담당한다. Experiment query 조립과 enrichment는 `useExperimentDashboardData`가 소유하고 page는 필터·내보내기·표현을 담당한다. `/simulation2` workflow의 연속 전이는 page와 feature hook이 관리하고, 복구가 필요한 draft만 Zustand로 저장한다.

`/simulation2`의 session/simulation 목록과 선택 simulation의 Job/Result 목록은 resource별 단일 feature fetch hook이 조회 snapshot을 소유한다. URL과 서버 응답을 workflow state로 복원하는 hydration은 mutation이나 목록 invalidation으로 취급하지 않는다. 여러 화면 소비자는 같은 snapshot을 공유하고, mutation 성공과 terminal Job 전이는 영향받은 resource owner에 한 번만 refresh를 요청한다. Result availability, 최신 Result 후보와 Visualization selector option도 같은 Result 목록 snapshot에서 파생하되 terminal 확인은 현재 `jobId`에 속한 Result만 인정한다. Selector draft는 현재 session·Simulation 범위의 비영속 UI state이고 명시적 열기·교체 전에는 viewer source를 바꾸지 않는다. Active simulation 선택은 Job 목록만 먼저 조회하고 초기 Result 목록은 생략하며, Job 복원은 이 hook의 같은 simulation snapshot을 기다려 사용한다. 같은 `resultId`의 detail은 page가 in-flight request와 선택 snapshot을 공유해 Result Explorer와 visualization 진입이 재사용하고, 응답 시점의 session/simulation/result identity가 바뀌었으면 화면 상태에 반영하지 않는다. Viewer용 Result identity는 `visualizableResultId`와 `visualizationResultId`로 의미를 분리하며 둘 다 backend Result UUID다. 별도 visualization/session ID는 생성하거나 Zustand와 browser storage에 저장하지 않는다.

- 인증 token, chat/parameter draft, 새 빈 chat session one-shot handoff와 불확실한 create marker: 탭 범위 `sessionStorage`
- VTK cache 설정, 언어와 workbench disclosure preference: `localStorage`
- VTK XML payload: 메모리 byte-LRU와 IndexedDB persistent cache
- PFM 도메인 resource: PFM API 서버가 source of truth

상태 enum과 전이는 [상태 문서](state.md)에 정의한다.

## 주요 외부 연동

| 외부 시스템 | Adapter/진입점 | 계약과 실패 경계 |
| --- | --- | --- |
| PFM API server | `lib/api/*` → `lib/apiClient.ts` → `/api/v1/*` | 외부 명세 기준, proxy 500/502 정규화 |
| Lab input payload converter | `convertSimulationInputPayload` → `POST /api/v1/simulation-input-payloads` | exact root/nested DTO, dictionary version/count/order와 canonical `inputName`·required exact `actualInputName`을 검증하고 원문은 저장하지 않음 |
| Lab input preview renderer | `previewSimulationInput` → `POST /api/v1/simulation-input-previews` | canonical `inputName`과 exact `actualInputName`, 실행 옵션으로 `AA_PFM_input.TXT`를 읽기 전용 렌더링; Job/file lifecycle 없음 |
| Historical Lab solver input | `ResultJobInputPreview`/과거 실행 가져오기 → `getHistoricalJobInputFile` → `GET /api/v1/jobs/{jobId}/input` | API 서버가 소유권과 저장된 Lab mapping을 검증해 반환한 실제 `AA_PFM_input.TXT`만 표시. Job detail의 outbound JSON snapshot과 분리하고 선택 변경 시 stale request를 abort |
| Job monitor HTTP polling | `useJobMonitorSession.ts` → `lib/api/jobs.ts` | 3초마다 events `sync=true` → detail `sync=false`를 순차 조회하고 terminal에서 Result/Simulation을 수렴 |
| Direct VTK result | Result 화면/Admin → `lib/api/results.ts` → `VtkResultViewer` | Result detail/fields/files/timesteps/content를 읽고 PVTR/VTR을 browser vtk.js로 렌더링. Active Job metadata는 10초 polling하고 terminal에서 final fresh read |
| Lab Job log | `JobLogTargetSelect.tsx`/`JobLogConsolePanel.tsx` → `useJobLog.ts`/`jobLogSnapshotService.ts`/`jobLogMemoryCache.ts` → `lib/api/jobs.ts` | 현재 session에서 선택한 Job의 `total_sections-1` 최신 section을 count-stable하게 bootstrap한 뒤 active 상태에서는 opaque cursor를 요청 완료 3초 후 조회한다. 유효 index는 `0..total_sections-1`이고 `section=0`은 가장 오래되며 더 큰 최신 index가 확인되면 마지막 표시 index 다음부터 오름차순 요청해 각 응답 직후 화면을 한 section씩 전진시킨다. `append` 원문은 최신 `section_id` cache 아래에 붙이고 backlog는 즉시 drain하며 reset·section 전환은 strict snapshot으로 재동기화한다 |
| Lab health | `/api/health` | 5초 timeout, JSON object가 아니면 502 |
| PyCalphad | `/api/phase-calculator/*` → Python | 120초 process timeout, 입력/출력 크기 제한 |
| Gemini | `/api/chat` | `GEMINI_API_KEY`, JSON 응답 강제, 레거시 전용 |
| EmailJS | `lib/contactEmailClient.ts` | 공개 browser key와 SDK 호출/실패 매핑; `ContactPage`는 form state와 성공/실패 UI만 소유 |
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
| `NEXT_PUBLIC_EMAILJS_SERVICE_ID` | browser | Contact email client | build와 문의 발송에 필요 |
| `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID` | browser | Contact email client | build와 문의 발송에 필요 |
| `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY` | browser | Contact email client | 공개 EmailJS key |
| `GEMINI_API_KEY` | server | `/api/chat` | 없으면 500 configuration error |
| `NEXT_PUBLIC_BACKEND_URL` | browser | legacy simulation adapter | 레거시 전용, 신규 사용 금지 |
| `VERCEL`, `VERCEL_ENV` | server platform | phase calculator route | Python Vercel function 사용 여부 |

## 아키텍처 결정 기록

| 결정 | 이유 | 영향 |
| --- | --- | --- |
| Browser PFM 연동을 same-origin HTTP `/api/v1/*`로 고정 | CORS와 refresh 경로 불일치 방지 | 모든 runtime PFM 요청은 catch-all proxy를 사용하며 별도 streaming/session 경계를 두지 않음 |
| PFM DTO를 `lib/api/*`가 소유 | UI와 transport 계약 분리 | component에서 raw endpoint 조립 금지 |
| 토큰을 `sessionStorage`에 저장 | 탭 session 범위 유지 | 탭 간 자동 공유 없음, logout 시 즉시 제거 |
| Job monitor는 generation-scoped HTTP polling만 사용 | 오래된 비동기 응답이 새 Job 상태를 덮는 문제와 중복 Lab 동기화 방지 | 3초마다 events `sync=true` 후 detail `sync=false`, 요청 중첩 방지와 terminal bounded convergence |
| Result content를 browser vtk.js로 직접 렌더링 | 레거시 session/readiness와 server renderer 의존 제거 | Result UUID만 소유하고 browser PNG/CSV를 제공; 대체 계약 없는 server animation/composite/export는 미지원 |
| Simulation workbench 조회는 resource별 단일 feature hook snapshot을 공유 | mount, hydration, 복수 consumer가 같은 GET을 반복하는 문제 방지 | hydration은 invalidate하지 않고 mutation/terminal event가 관련 resource를 한 번만 갱신 |
| VTK cache를 memory LRU + pinned IndexedDB로 계층화 | 재방문·재탐색 다운로드를 없애면서 큰 XML payload가 렌더링 메모리를 고갈시키는 문제 방지 | memory 250/200 MiB, persistent 기본 4 GiB 및 browser quota 90% |
| PyCalphad를 별도 process/runtime 경계에 배치 | Python 의존성과 Next UI 분리 | 로컬 child process와 Vercel function 두 실행 경로 |
| People 인물 분류는 기존 CMS page/resource 계약을 재사용 | 새 endpoint 없이 교수·명예교수·구성원·졸업생 관리 경계를 일관되게 유지 | `professor` singleton, 경력을 제외한 `emeritus.profiles[]` UI, canonical category 값과 CMS asset ID 사용 |
| 백엔드 전체 명세를 `.codex/ref_docs`로 분리 | frontend 소유 계약과 외부 계약 혼동 방지 | 루트 docs는 실제 frontend surface와 mapping만 문서화 |

## 관련 문서

- [디렉토리와 route](directory.md)
- [컴포넌트/모듈 경계](component.md)
- [상태와 전이](state.md)
- [기능 흐름](flow.md)
- [프런트엔드 endpoint index](../api/endpoints.md)
- [프런트엔드 API 명세](../api/specification.md)
- [DB 및 브라우저 저장소 경계](../database/schema.md)
