# pfm-FE 아키텍처

## 실험 공동 게시판

Route → 화면 컴포넌트 → feature hook → `lib/api/experiments` → API의 영속 저장 큐/NAS 경계를 따른다. 뷰어에서 직접 NAS나 Lab 서버에 접속하지 않는다. 입력 파라미터는 서버의 실행 snapshot을 사용하며 브라우저 초안을 업로드해 대체하지 않는다. 기존 개인 작업 저장과 공동 실험 저장은 각각의 의미와 공개 범위를 유지한다.

공개 사이트의 정적 이미지 파생 파일은 개발 단계 생성 도구 → public 파일/manifest → 공통 이미지
adapter/hook → UI 순서로 흐른다. CMS 데이터의 asset ID와 원본 다운로드는 유지하며, 본문 reader의
이미지 변환은 editor 저장 경계와 분리한다. [사이트 공통 이미지](public-image-thumbnails.md)를 따른다.

Stage A의 논문 분석 JSON은 세션 소유 API에 불변 자료로 저장한다. FE는 논문 추출을 실행하지 않으며 자료·조건·값을 선택하고 검토 기록을 표시한다. `researchSelection`은 기존 채팅 메시지의 선택 필드이고 Agent의 과학적 검증과 API의 소유권·내용 해시 검증을 대체하지 않는다. [분석 자료 흐름](research-inputs.md)을 참고한다.

PC·모바일 `VTK 업로드` 탭은 레거시 VTK/PVTK와 XML ASCII VTR/PVTR를 Worker에서 검증하고 선택 프레임을 렌더링한다. 파일 선택은 로컬 미리보기이며, XML의 명시적 `저장하고 분석하기`는 `useResultImport` → `lib/api/resultImports.ts` → 인증 API를 통해 원본을 보관하고 기존 결과·분석·비교·복원 경계로 연결한다. 업로드는 실제 솔버 실행과 별도 출처로 표시하며 단위와 상 의미를 추정하지 않는다. 상세 형식·한도는 [결과 열기와 저장](local-vtk-import.md)을 따른다.

PFM Tools의 Lab 메뉴는 `Navigation`·`MobileNavigation`에서 인증 여부와 관계없이 표시된다. `/lab-meeting`은 `ProtectedPfmRoute`를 통과한 뒤 `LabMeetingPage`를 렌더한다. `useLabMeetingFileDrag`는 PC·모바일 포인터 드래그와 드롭 대상 판정만 소유하고 `useLabMeetingWorkspace`가 폴더 생성, 파일 조회·업로드·이동·삭제·다운로드를 소유한다. 별도 창/탭의 `/lab-meeting/preview/{fileId}`도 같은 인증 경계를 통과한다. `useLabMeetingPreview`가 각 창의 인증된 PDF Blob 수명을 소유하며 원래 목록과 독립적이다. `lib/api/labMeetings.ts`가 확인된 PFM API 계약을 `lib/apiClient.ts`로 호출한다. 빈 폴더와 모든 형식의 원본·선택적 PDF 미리보기 및 파일 소속 변경은 PFM API 서버가 저장하며 FE에는 파일 DB 또는 영속 폴더 상태가 없다. PC와 모바일은 같은 API와 권한을 사용한다. [별도 창 계약](lab-meeting-preview-window.md)을 따른다.

피드백 게시판은 `useFeedbackBoard`가 PFM API의 전체 form과 각 form의 글 조회를 조정해 한 목록으로 만든다.
`FeedbackBoardPage`는 PC·모바일에 공통 이슈 목록과 Open/Closed 전환을 표현한다. 폴더 관계는
서버 DTO에 남지만 FE 화면에서 다루지 않는다. 이슈의 `open`·`closed`·`emergency_error` 상태는 API 서버가 저장하고,
FE는 서버 상태에 따라 목록을 나누며 긴급 상태를 Open 최상단에 둔다. FE에는 폴더나 이슈 상태 persistence entity가 없다.

결과 화면의 채팅 원본 연결과 시간 단위 처리는 [결과 필드 채팅 연결](result-field-chat.md)을 따른다.

## 문서 목적과 기준

2026-09-17 서버 dev `fa659e5979f9de922838f0ebbc0204cb7e67aac0`의 문서와 FE 소비 상태를
[대조 기록](../api/upstream-sync-20260917.md)에 정리했다. 피드백 row의 Job 독립화와
역할별 form 접근·게시글별 코멘트·파일 계약은 현재 FE 통합 이슈 화면에서 사용한다.
서버 문서에 존재하는 기능을 FE 구현이나 운영 배포 완료로 간주하지 않는다.

이 문서는 `pfm-FE` 저장소가 실제로 소유하는 런타임 경계, 의존성 방향, 인증 및 외부 연동 방식을 설명하는 프로젝트 기준 문서다. 백엔드의 전체 계약은 사용자 관리 참고자료인 [API 서버 명세](../../.codex/ref_docs/specification.md)를 따른다. 이 문서와 참고자료가 다르면 프런트엔드 구현 여부는 현재 소스가, upstream 계약은 참고자료가 기준이다. 현재 frontend runtime은 same-origin HTTP와 확인된 PFM WebSocket을 함께 사용한다. 제거된 Trame visualization/session 계약은 소비하지 않는다.

## 시스템 요약

`pfm-FE`는 다음 기능을 한 Next.js 애플리케이션에서 제공한다.

- CMSL 연구실 공개 사이트와 CMS 콘텐츠 조회
- PFM 계정 신청, 로그인, 이메일 인증, 비밀번호 재설정
- 채팅 기반/수동 입력/`AA_PFM_input.txt` 변환 기반 시뮬레이션 작성과 실행
- Job 실시간 모니터링, 결과 탐색, VTK 시각화와 파생 결과 생성
- 관리자용 계정, 사용자, 시뮬레이션, CMS, 연구자 게시판 관리
- 로컬 또는 Vercel Python 런타임을 이용한 PyCalphad 가능한 상 계산

## 기술 스택

| 영역 | 구현 |
| --- | --- |
| Framework | Next.js 15 App Router, 일부 Vercel Functions (`api/`) |
| UI | React 18, TypeScript, Tailwind CSS, shadcn/Radix UI |
| Server state | TanStack Query |
| Client state | React state, Zustand, `sessionStorage`, `localStorage` |
| Visualization | vtk.js, Three.js |
| PDF first-page conversion | PDF.js (`pdfjs-dist`, browser-only) |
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

Browser feature hook
  -> lib/api/resourceEvents.ts or lib/api/jobMonitor.ts
    -> lib/api/websocket.ts
      -> direct ws:/wss: PFM API server

Browser -> /api/phase-calculator/* -> Node child process or Vercel Python function -> PyCalphad
Browser -> /api/chat -> Vercel Node function -> Gemini
Browser -> ContactPage -> lib/contactEmailClient -> EmailJS browser SDK
```

### 브라우저/UI 계층

시각화 분석은 기존 우측 panel 안에서 인스턴스별로 관리한다. `viewer/analysis`의 모델/registry, UI, Worker 계산, VTK actor adapter를 분리하며 서버 simulation 계산/API 계약은 바꾸지 않는다. 로드된 모델 기반 계산과 정확도 제한은 [분석 workspace](analysis-workspace.md)에 명시한다.

- `app/**/page.tsx`는 URL 진입점과 화면 조립만 담당한다.
- `components/pages/**`는 기능 단위 화면을 구성한다.
- `components/simulation/**`, `components/node-monitoring/**`, `components/cms/**`는 도메인별 재사용 UI와 feature orchestration을 담당한다.
- `hooks/**`와 feature hook은 서버 상태 조회, 비동기 lifecycle, 복잡한 UI 전이를 캡슐화한다.
- `components/ui/**`는 도메인을 모르는 공통 primitive다.
- 홈의 Latest Research 카드는 `useHomePublicationPopup`이 CMS snapshot·carousel·숨김을, `useResearchPopupDrag`가 Desktop 위치를, `HomePublicationPopup`이 Desktop/Mobile별 표현을 소유한다. 세부 계약은 [Home 연구 카드](home-research-card.md)를 따른다.

### API/Application 경계

- `lib/api/*.ts`가 DTO, URL, query/body 변환, endpoint별 helper를 소유한다.
- `lib/auth.ts`가 로그인/인증 관련 use case와 토큰 lifecycle 진입점을 소유한다.
- `lib/authRedirect.ts`가 로그인 화면과 보호 route guard가 공유하는 내부 redirect 검증을 소유한다.
- `lib/api/cmsStableTraversal.ts`는 `cms.ts` 공개 adapter 뒤에서 전체 목록의 runtime page 검증과 consistency-only 재순회를 소유한다.
- `lib/pdfFirstPageImage.ts`는 관리자 브라우저에서 선택한 PDF의 첫 페이지만 JPEG로 변환한다. PDF 원본은 API 요청에 포함하지 않고 생성된 JPEG만 기존 CMS asset adapter로 전달한다.
- `lib/apiClient.ts`가 인증 헤더, token refresh, timeout, 오류 정규화, same-origin URL 선택을 공통 처리한다.
- `lib/api/websocket.ts`가 direct PFM WebSocket URL, access-token query, bounded reconnect와 auth-loss cleanup을 소유하고 `resourceEvents.ts`와 `jobMonitor.ts`가 event DTO/protocol을 검증한다.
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

런타임 PFM 연동은 `lib/api/*` adapter로 일원화되어 있다. HTTP는 same-origin `/api/v1/*`
proxy를 사용하고 WebSocket은 configured PFM API origin에 직접 연결한다. 공개 문의 폼의 EmailJS
SDK 호출은 `lib/contactEmailClient.ts` 전용 client 경계가 소유한다.

## 애플리케이션 조립

`app/layout.tsx`는 전 페이지에 공통 metadata, font, route-aware Header/Footer, ScrollToTopButton을 적용한다. 로그인 화면과 정확한 `/simulation2` workbench 경로에서는 Header/Footer를 렌더링하지 않는다. `app/providers.tsx`는 다음 provider를 조립한다.

1. `QueryClientProvider`: 기본 `staleTime` 30초, window focus 자동 refetch 비활성화, `shouldRetryApiRequest`를 사용한 retryable 오류 최대 2회 재시도. CMS/Admin/Experiment/Feedback처럼 mutable server resource는 feature query에서 `staleTime=0`, focus refetch를 명시하고 필요하면 query별 `retry`로 공통 기본값을 대체한다.
2. `AuthSessionProvider`: 공유 `/auth/me`, auth-loss 전파, public CMS cache를 보존한 사용자 귀속 Query/Zustand cleanup 관리. 보호 route의 redirect는 각 guard가 담당한다.
3. `LanguageProvider`: 영어/한국어 번역과 `app-language` 설정 관리
4. `Toaster`: 전역 toast 렌더링

`/simulation2`의 nested layout은 모바일 viewport를 추가하고, workbench는 전역 Header/Footer 없이 전체 browser viewport를 채운다. 로그아웃 action은 workbench 상단 명령 영역에 있으며 session 진입 상태에서도 접근할 수 있다. 인증 자체는 middleware가 아니라 client route guard가 수행하며, 서버 API가 최종 권한 검사를 다시 수행해야 한다.

## 인증 및 권한 아키텍처

### 토큰 lifecycle

1. 로그인 성공 시 access/refresh token을 현재 탭의 `sessionStorage`에 저장한다.
2. JWT `exp`를 읽어 만료 60초 전에 proactive refresh를 예약한다.
3. 보호 API는 `Authorization: Bearer`를 첨부한다.
4. 응답에 `X-New-Access-Token`이 있으면 access token을 교체한다.
5. 보호 API가 401이면 refresh 요청을 single-flight로 한 번 수행하고 원 요청을 한 번 재시도한다.
6. refresh 실패 시 토큰을 지운다. logout은 진행 중인 보호 HTTP 요청을 취소하고 서버 인증 폐기를 best-effort로 호출한 뒤 항상 로컬 토큰을 제거한다. 실행 중인 Simulation/Job은 취소하지 않으며, 안전한 현재 내부 path/query/hash를 login `next`에 보존한다.

브라우저 HTTP의 `/api/v1/*` 요청은 same-origin proxy를 사용한다. Native WebSocket은 custom
Authorization header를 보낼 수 없으므로 direct PFM `ws:`/`wss:` URL의 `accessToken` query로
인증한다. 서버가 `UNAUTHORIZED` error를 보낸 뒤 `1008`로 닫은 경우에만 HTTP token refresh 후
새 token으로 한 번 재연결한다. 다른 policy/query/contract 오류와 protocol close는 terminal이며,
재연결 budget은 정상 message와 5초 안정 구간을 모두 확인한 뒤 초기화한다. Auth-loss/logout은 모든
socket을 닫는다. Credential이 포함된 URL은 로그·오류·storage에 남기지 않는다. Job, chat, catalog,
Simulation, Result와 node 변경은 typed WebSocket adapter로 수신하고, 시각화 content는 Result HTTP와
browser vtk.js로 직접 렌더링한다. Server viewer session은 만들지 않는다.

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

피드백 첨부 업로드 `POST /api/v1/feedback-forms/{formId}/files`와 Lab Meeting `POST /api/v1/lab-meetings/files`의 multipart 요청은 `next.config.ts`의 external `beforeFiles` rewrite로 동일한 API origin에 전달한다. 브라우저에서는 같은 출처 URL을 유지하며, 배포 시 설정된 PFM API origin으로 직접 프록시하여 Vercel Function의 4.5MB 요청 본문 제한을 거치지 않는다. Lab Meeting 파일 목록 GET 등 multipart가 아닌 PFM REST 경로는 아래 Route Handler를 사용한다. rewrite에는 기존 `NEXT_PUBLIC_PFM_API_URL`(fallback `NEXT_PUBLIC_PFM_API_BASE_URL`) 설정을 사용하며, 값이 없으면 해당 rewrite를 등록하지 않는다. 외부 프록시 요청은 Vercel의 120초 제한을 받으므로 배포 환경의 전송 시간과 저장 한계를 별도로 확인해야 한다. Lab Meeting의 FE 파일 크기 상한은 제거되었으며 이 변경이 인프라의 무제한 전송·저장을 보장하지 않는다. 피드백 첨부의 기존 50MiB 정책은 별도 계약이다.

- upstream origin 우선순위: `NEXT_PUBLIC_PFM_API_URL` → `NEXT_PUBLIC_PFM_API_BASE_URL`
- 설정 값 끝의 `/`와 `/api/v1`은 제거한 뒤 원래 path/query를 붙인다.
- request의 hop-by-hop header를 제거하고 나머지 header/body를 보존한다.
- response body/status/header를 streaming한다. 일반 응답의 `content-encoding`, `content-length`, `transfer-encoding`은 제거한다. Integrated CSV 성공 응답은 identity encoding을 요구하고 원본 Content-Length를 보존해 수신 완전성을 검증한다.
- origin 누락은 `500 CONFIGURATION_ERROR`, network 실패는 retryable `502 UPSTREAM_REQUEST_ERROR`다.
- client request abort를 upstream fetch에 전달하며 body 완료/취소/오류까지 listener를 유지한다. `lib/server/proxyResponseStream.ts`가 reader 정리와 downstream 취소를 연결한다.
- redirect는 자동 추적하지 않고 upstream 응답을 그대로 반환한다.

### 오류와 retry

`lib/apiClient.ts`는 오류를 `ApiError { status, code, message, details }`로 정규화한다. FastAPI 422 `detail[]`도 `VALIDATION_ERROR`와 camelCase field 정보로 변환하되 `parameters` 아래의 Lab parameter 이름은 원형을 보존한다.

공통 validation 제목은 요청 입력 오류로 표시하고 feature 경계가 원본 `sourceField`를 사용해 복구 행동을 결정한다. Job 제출의 422에서는 `body.parameters` 하위 오류만 parameter editor로 보내고 top-level Job DTO 오류는 실행 요청 실패로 남겨 transport 필드가 시뮬레이션 parameter로 노출되지 않게 한다.

- retry 가능 기본 HTTP 상태: `408`, `425`, `429`, `500`, `502`, `503`, `504`
- retry 금지 기본 HTTP 상태: `400`, `401`, `403`, `404`, `409`, `422`
- server의 `details.retryable`이 있으면 그것이 최우선이다.
- network `TypeError`와 timeout은 retry 가능, 사용자 abort는 retry 금지다.
- `QueryClientProvider`의 기본 query retry는 `shouldRetryApiRequest`로 위 분류를 적용하며 retryable 오류만 최대 2회 재시도한다. 기능별 query/hook은 자신의 `retry`를 명시해 공통 기본값을 대체할 수 있다.

## 서버 상태와 클라이언트 상태

TanStack Query는 관리자, 실험 dashboard, node monitoring처럼 cache/refetch가 필요한 server state를 담당한다. Experiment query 조립과 enrichment는 `useExperimentDashboardData`가 소유하고 page는 필터·내보내기·표현을 담당한다. `/simulation2` workflow의 연속 전이는 page와 feature hook이 관리하고, 복구가 필요한 draft만 Zustand로 저장한다.

`/simulation2`의 session/simulation 목록과 선택 simulation의 Job/Result 목록은 resource별 단일 feature hook이 snapshot을 소유한다. URL과 서버 응답을 workflow state로 복원하는 hydration은 mutation이나 목록 invalidation으로 취급하지 않는다. 최초/manual/focus HTTP snapshot 뒤 chat/Simulation/Result event가 같은 owner를 갱신하며 여러 화면 소비자는 이를 공유한다. Simulation event는 복수 active Job을 포함한 전체 Job 배열을 보존하고, 별도 Job monitor는 화면에서 선택한 한 Job만 추적한다. Mutation 성공과 terminal Job 전이는 영향받은 resource owner에 한 번만 refresh를 요청한다. Result availability, 최신 Result 후보와 Visualization selector option도 같은 Result 목록 snapshot에서 파생하되 terminal 확인은 현재 `jobId`에 속한 Result만 인정한다. Selector draft는 현재 session·Simulation 범위의 비영속 UI state이고 명시적 열기·교체 전에는 viewer source를 바꾸지 않는다. Active simulation 선택은 Job 목록만 먼저 조회하고 초기 Result 목록은 생략하며, Job 복원은 이 hook의 같은 simulation snapshot을 기다려 사용한다. 같은 `resultId`의 detail은 page가 in-flight request와 선택 snapshot을 공유해 Result Explorer와 visualization 진입이 재사용하고, 응답 시점의 session/simulation/result identity가 바뀌었으면 화면 상태에 반영하지 않는다. Viewer용 Result identity는 `visualizableResultId`와 `visualizationResultId`로 의미를 분리하며 둘 다 backend Result UUID다. 별도 visualization/session ID는 생성하거나 Zustand와 browser storage에 저장하지 않는다.

Job 제출은 request single-flight와 parameter snapshot CAS만 직렬화하며 기존 active Job을 차단하지 않는다.
`409`는 canonical/prepared snapshot precondition 실패로만 처리하고 기존 active Job의 존재에 귀속하지 않는다.
성공한 Job 응답은 해당 Job의 workflow만 시작하며 부모 Simulation에 `queued`를 합성하지 않는다.
Job status와 Result `summary.jobStatus`가 해당 실행의 권위 값이고, 부모 Simulation status는 모든 자식 중
`running`이 하나라도 있으면 `running`, 아니면 `isExecutable`에 따른 `ready|draft` aggregate다.
Parameters 입력·파일 가져오기·PyCalphad 재계산·저장은 Job 상태와 독립적이다. Canonical parameter
교체는 이후 생성하는 Job에만 적용하며 기존·실행 중 Job이 소유한 immutable parameter snapshot은 바꾸지 않는다.
Simulation event WebSocket의 공통 권한 계약은 소유자 또는 admin이다. Admin active Job은 초기·수동·
visible/focus HTTP snapshot 뒤 선택 Simulation WebSocket의 전체 Simulation/Job snapshot으로 Query
cache를 갱신하며, 선택 Job event와 Result readiness는 event 신호당 HTTP read 한 번으로 보강한다.
Experiment는 현재 page의 Job 미확인/active Simulation만 page-scoped WebSocket으로 구독한다. Admin은
10초, Experiment는 5초의 서버 producer 주기를 명시하며 browser HTTP polling timer는 사용하지 않는다.
Terminal Result materialization은 terminal Job별 `AbortController`를 가진 bounded async promise가
delay와 ordered HTTP convergence를 순서대로 await한다.

- 인증 token, chat/parameter draft, 새 빈 chat session one-shot handoff와 불확실한 create marker: 탭 범위 `sessionStorage`
- VTK renderer·geometry·resolution·cache 설정, 언어와 workbench disclosure preference: `localStorage`
- 홈 연구 카드의 오늘/7일 숨김: popup ID·수정 버전·만료 시각을 `localStorage`에 저장하며 Desktop 위치는 별도 versioned 좌표로 보관한다. 기존 오늘 숨김 저장값도 읽는다.
- VTK XML payload: 메모리 byte-LRU와 IndexedDB persistent cache
- PFM 도메인 resource: PFM API 서버가 source of truth

상태 enum과 전이는 [상태 문서](state.md)에 정의한다.

## 주요 외부 연동

| 외부 시스템 | Adapter/진입점 | 계약과 실패 경계 |
| --- | --- | --- |
| PFM API server | `lib/api/*` → `lib/apiClient.ts` → `/api/v1/*` | 외부 명세 기준, proxy 500/502 정규화 |
| PFM resource WebSocket | feature hook → `resourceEvents.ts`/`jobMonitor.ts` → `websocket.ts` | Direct `ws:`/`wss:`와 access-token query, strict DTO/sequence, `UNAUTHORIZED`+`1008` refresh 1회와 최대 30초 bounded reconnect |
| Lab input payload converter | `convertSimulationInputPayload` → `POST /api/v1/simulation-input-payloads` | exact root/nested DTO, dictionary version/count/order와 canonical `inputName`·required exact `actualInputName`을 검증하고 원문은 저장하지 않음 |
| Lab input preview renderer | `previewSimulationInput` → `POST /api/v1/simulation-input-previews` | canonical `inputName`과 exact `actualInputName`, 실행 옵션으로 `AA_PFM_input.TXT`를 읽기 전용 렌더링; Job/file lifecycle 없음 |
| Historical Lab solver input | 실행 `JobInputPreview` → `useJobInputPreview` → `jobInputPreviewRequest` → `getHistoricalJobInputFile` → `GET /api/v1/jobs/{jobId}/input` | 제출 시도별 201·Lab 식별자를 확인하며 현재 WS와 `sync=false` 상세 조회로 준비 상태를 조정한다. 계정·Job·파일 종류별 단일 요청, 최대 5회 상세 재조회·총 30초 한도, 오류 분류와 숨김·선택·인증 변경 취소는 feature coordinator가 소유한다. 실제 원문만 표시하고 현재 파라미터 preview와 분리한다. 과거 실행 가져오기도 같은 저장 파일 adapter를 사용한다 |
| Job hover preview | `JobVisualizationPreview` → `useJobVisualizationPreview`/`useJobParameterPreview` → `GET /api/v1/jobs/{jobId}/visualization-preview` + `GET /api/v1/jobs/{jobId}/input-payload` | 데스크톱 hover에서 DB PNG와 historical solver input의 current-dictionary 파라미터를 독립 조회한다. parameter adapter가 Job identity와 exact DTO 불변식을 검증하고 UI는 non-null 실제 값만 표시한다. 시각화 응답의 `temporary_static` 템플릿과 raw `/input`은 사용하지 않는다 |
| Chat/catalog/Simulation/node events | `Simulation2Page`, Admin/Experiment resource hooks → `resourceEvents.ts` | 전체 snapshot을 적용하고 catalog version은 opaque invalidation으로만 사용. Admin/Experiment는 admin 권한으로 page/selection-scoped Simulation snapshot을 적용하며 node event는 HTTP query cache를 교체 |
| Job monitor | `useJobMonitorSession.ts` → `jobMonitor.ts` + `jobs.ts` | `status,outputs` event마다 ordered events/detail HTTP snapshot을 한 번 읽고 terminal에서 Result/Simulation을 수렴. Active interval 없음 |
| Direct VTK result | Result 화면/Admin → `resourceEvents.ts`/`lib/api/results.ts` → `VtkResultViewer` | Active Simulation viewer는 output event로 metadata 변경을 감지하고 Result content HTTP를 읽어 PVTR/VTR을 browser vtk.js로 렌더링. Admin은 HTTP adapter를 공유 |
| Lab Job log | `JobLogTargetSelect.tsx`/`JobLogConsolePanel.tsx` → `useJobLog.ts`/`jobLogSnapshotService.ts`/`jobLogMemoryCache.ts` → `jobs.ts` | PC·모바일 공통 패널에서 명시적 새로고침을 누를 때만 REST로 count-stable 최신 section을 읽는다. 과거 section도 버튼을 누를 때만 조회한다. 패널 열기·Job 변경·스크롤·실행 중 상태로는 로그 REST 조회나 `log` WebSocket 구독을 시작하지 않는다. 기존 메모리 snapshot은 다시 표시할 수 있다 |
| Lab health | `/api/health` | 5초 timeout, JSON object가 아니면 502 |
| PyCalphad | `/api/phase-calculator/*` → Python | 120초 process timeout, 입력/출력 크기 제한 |
| Gemini | `/api/chat` | `GEMINI_API_KEY`, JSON 응답 강제, 레거시 전용 |
| EmailJS | `lib/contactEmailClient.ts` | 공개 browser key와 SDK 호출/실패 매핑; `ContactPage`는 form state와 성공/실패 UI만 소유 |
| Vercel Analytics | `app/layout.tsx` | Vercel 환경에서만 로드 |

## 환경 변수

`.env.example`은 배포/로컬 설정의 기본 목록이다. `PFM_HEALTH_CHECK_URL`과 `PFM_PHASE_CALCULATOR_PYTHON`은 주석 처리된 선택 override다. 실제 secret이나 credential은 문서, 로그, commit에 넣지 않는다.

| 변수 | 노출 | 소비처 | 동작 |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_PFM_API_URL` | browser/server | `lib/apiClient.ts`, PFM proxy | PFM origin의 우선 설정 |
| `NEXT_PUBLIC_PFM_API_BASE_URL` | browser/server | 위와 동일 | 호환용 fallback |
| `PFM_HEALTH_CHECK_URL` | server | `/api/health` | 미설정 시 `https://lab.cmsl-kookmin.com/health` |
| `PFM_PHASE_CALCULATOR_PYTHON` | server | phase calculator process | Python executable override |
| `NEXT_PUBLIC_EMAILJS_SERVICE_ID` | browser | Contact email client | build와 문의 발송에 필요 |
| `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID` | browser | Contact email client | build와 문의 발송에 필요 |
| `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY` | browser | Contact email client | 공개 EmailJS key |
| `GEMINI_API_KEY` | server | `/api/chat` | 없으면 500 configuration error |
| `VERCEL`, `VERCEL_ENV` | server platform | phase calculator route | Python Vercel function 사용 여부 |

로컬 phase calculator는 Python 3.12 전용 `.phase-calculator-venv`를 사용한다.
runtime resolver는 Windows 표준 venv의 `Scripts/python.exe`, POSIX venv의
`bin/python`, Windows Conda prefix의 `python.exe`를 순서에 맞게 탐색하며,
override가 있으면 `PFM_PHASE_CALCULATOR_PYTHON`을 최우선으로 사용한다.

## 아키텍처 결정 기록

| 결정 | 이유 | 영향 |
| --- | --- | --- |
| PFM transport를 HTTP proxy와 direct typed WebSocket으로 분리 | Native browser WebSocket의 header 제약과 server push 계약 수용 | HTTP는 same-origin `/api/v1/*`, 확인된 event endpoint만 direct `ws:`/`wss:` adapter 사용 |
| PFM DTO를 `lib/api/*`가 소유 | UI와 transport 계약 분리 | component에서 raw endpoint 조립 금지 |
| 토큰을 `sessionStorage`에 저장 | 탭 session 범위 유지 | 탭 간 자동 공유 없음, logout 시 즉시 제거 |
| Resource 변경 감지는 generation-scoped WebSocket으로 수신 | 주기 polling을 제거하면서 stale event가 새 selection을 덮지 않게 함 | Chat/catalog/Simulation/Result/node event와 Job monitor를 strict parser로 구독하고 HTTP는 bootstrap·manual/focus·recovery에 유지 |
| Result content를 browser vtk.js로 직접 렌더링 | 레거시 session/readiness와 server renderer 의존 제거 | Result UUID만 소유하고 browser PNG/CSV를 제공; 대체 계약 없는 server animation/composite/export는 미지원 |
| Simulation workbench 조회는 resource별 단일 feature hook snapshot을 공유 | mount, hydration, 복수 consumer가 같은 GET을 반복하는 문제 방지 | hydration은 invalidate하지 않고 mutation/terminal event가 관련 resource를 한 번만 갱신 |
| VTK cache를 memory LRU + pinned IndexedDB로 계층화 | 재방문·재탐색 다운로드를 없애면서 큰 XML payload가 렌더링 메모리를 고갈시키는 문제 방지 | memory hot set은 250/200 MiB로 고정하고 persistent IndexedDB는 사용자 상한 1/2/4/8 GiB와 browser origin 가용 quota 중 작은 값 적용 |
| VTK renderer와 rendering budget을 browser capability에 맞춰 선택 | WebGPU 가속을 사용할 수 있는 환경에서는 우선 활용하고, 고밀도 grid의 geometry·pixel 비용을 사용자 장치에 맞게 제한 | `auto`는 WebGPU adapter/device 검증 뒤 실험적 vtk.js WebGPU backend를 우선하고 실패하면 WebGL로 fallback. 지원되지 않는 명시 backend는 설정에서 비활성화하며 geometry point budget과 framebuffer scale은 원본 Result/cache를 변경하지 않음 |
| PyCalphad를 별도 process/runtime 경계에 배치 | Python 의존성과 Next UI 분리 | 로컬 child process와 Vercel function 두 실행 경로 |
| People 인물 분류는 기존 CMS page/resource 계약을 재사용 | 새 endpoint 없이 교수·명예교수·구성원·졸업생 관리 경계를 일관되게 유지 | `professor` singleton, 경력을 제외한 `emeritus.profiles[]` UI, canonical category 값과 CMS asset ID 사용 |
| 백엔드 전체 명세를 `.codex/ref_docs`로 분리 | frontend 소유 계약과 외부 계약 혼동 방지 | 루트 docs는 실제 frontend surface와 mapping만 문서화 |

## 관련 문서

- [UI Preferences와 전역 UI 크기](ui-preferences.md): `LanguageProvider` 아래 전역 `UIPreferencesProvider`가 기존 browser settings 저장 경계를 한 번만 소유한다. UI control/token/portal에 적용하며 server state·API·과학적 데이터 계산에 의존하지 않는다. 기존 VTK 설정은 해당 viewer panel에서 계속 편집하며 UI transfer/reset과 분리한다.

- [디렉토리와 route](directory.md)
- [컴포넌트/모듈 경계](component.md)
- [상태와 전이](state.md)
- [기능 흐름](flow.md)
- [프런트엔드 endpoint index](../api/endpoints.md)
- [프런트엔드 API 명세](../api/specification.md)
- [DB 및 브라우저 저장소 경계](../database/schema.md)

## 채팅 원본 이미지 전달 (2026-09-10)

Desktop/Mobile의 로그인 세션별 IndexedDB 저장·새로고침 복원 경계는 [채팅 이미지 캐시](chat-image-cache.md)를 따른다. `chatImageCache`가 `chatImageStorage` adapter로 원본을 저장하고 인증 epoch 변경 시 저장 namespace도 폐기한다.

API/WS message의 `images` (이전 응답 생략은 빈 배열로 정규화)를 공용 parser로 검증하고 UI view model까지 보존한다. `ChatOriginalImage` → `useChatImage` → `chatImageCache` → `lib/api/chatImages.ts` → 기존 `authFetch` 순서로 책임을 나눈다. 원본 binary는 configured API origin에서 browser로 직접 전달하며 JSON/WS/Vercel proxy를 거치지 않는다. 저장·생성 책임은 API/Worker에 있고 FE는 기존 PNG Markdown 호환성을 유지하면서 asset 참조를 추가 표시한다. 상세 wire·CORS·한도는 [API 계약](../api/specification.md#채팅-원본-이미지-adapter)을 따른다.

## 시각화 범위 다운로드

Integrated 그래프는 `IntegratedChartsDialog` → `useIntegratedCharts` → 기존 integrated API adapter / `IntegratedChartSession` Worker로 흐른다. Worker가 CSV 수치 원본을 소유하고 UI에는 축·표시점 view model만 전달한다. [범위·열 그래프의 데이터 의미와 수명](integrated-data-charts.md)을 따른다.

Workbench의 그래프 상태 소유자는 선택 Job에 귀속된 `VisualizationContextPanel`이다. 첫 Result 생성 전후에 동일 컴포넌트를 유지하며 VTK 파일·actor·field·pane 수명과 분리한다. `VtkResultViewer`의 외부 도구 portal에는 중복 그래프 인스턴스를 만들지 않는다. Job 변경·해제와 인증 변경은 기존 요청/캐시 무효화 경계를 유지한다.

Hook의 `IntegratedChartCache`가 완성된 범위별 Worker·헤더 통계·마지막 그래프를 메모리에 소유한다. 재열기/동일 범위는 캐시를 먼저 복원하며 LRU·용량 제한으로 Worker 수명을 관리한다. 요청 중인 Worker와 완료 캐시의 소유를 구별하고 Job/owner/인증 변경·unmount·명시적 목록 새로고침 시 모두 해제한다. HTTP/API 계약과 브라우저 영속 저장 구조는 변경하지 않는다.

그래프 배율·이동은 `IntegratedChartControls`/`IntegratedChartPlot` → `useIntegratedChartViewport` → 순수 `integratedChartViewport` 계산으로 흐른다. `useIntegratedPlotNavigation`은 SVG별 Space·wheel·pointer capture와 마우스/터치 드래그 수명을 관리한다. Worker가 만든 표시점을 재투영하며 API/CSV 원본 경계를 호출하지 않는다. 원본 그래프와 확대창은 같은 viewport를 공유하고 PNG는 그 표시 결과를 저장한다.

Hover는 `IntegratedChartPlot` → 순수 `integratedChartHover`의 표시선/점 탐색 → `IntegratedChartTooltip`으로 흐른다. 원본점 값과 표시선의 선형 보간 값을 별도의 일시 view model로 전달하며 CSV/공개 DTO를 변경하지 않는다.

공통 UI → feature hook/source → integrated API adapter 또는 공유 VTK cache/별도 분석 Worker로 흐른다. 생성·수신 파일은 256 MiB 출력 예산 안에서 정상 완료된 경우만 저장한다. [상세 흐름과 정확도](sidebar-download-plan.md), [서버 CSV 계약](../api/integrated-data.md)을 따른다.

연구자 게시판은 [게시판 명세](research-feedback-board.md)의 UI/hook/API 분리를 따른다. 기존 Google Form형 시트 component는 제거하고 관리자 embed와 연구자 route에서 같은 게시판 기능을 조립한다.


## 시각화 요청 조절과 다운로드 오류 처리 (2026-09-19)

PC·모바일 공통 manifest 공유·동시성·대기열·재시도 예산, CSV snapshot 복구와 검증 한계는 [요청 조절 명세](visualization-resilience.md)를 따른다. `lib/api/visualizationManifestRequests.ts`가 탭 단위 manifest 요청과 세션별 구독을 소유하고 기존 UI hook은 선택과 표시 상태를 소유한다.


## 시각화 증분 갱신 적용 (2026-09-20)

시간 metadata와 이벤트 병합, 자동 다운로드 정책은 각각 `physicalTimeCatalogStore.ts`, `resultOutputUpdateCoordinator.ts`, `vtkBackgroundLoadPolicy.ts`가 소유한다. UI에는 transport/재시도 규칙을 두지 않는다.

기존 전체 catalog 자동 캐싱·24개 선행 로딩 설명은 현재 기준 최대 4개 이웃 정책으로 대체한다. 24개 window는 보존 범위다. 상세 계약 한계와 검증은 [구현 결과](visualization-incremental-update-plan.md#구현-결과-2026-09-20)를 따른다.

## 선택 출력의 catalog 독립 로딩 (2026-09-21)

PC·모바일 공통 `useDirectVisualizationPreparation`이 확인된 field를 조기에 게시하고, `useVtkTimestepCache`가 확인된 초기 선택 또는 첫 files page의 실제 label로 전체 catalog 완료 전에 demand를 시작한다. 부분 discovery와 committed catalog를 구별하며 jobs/results/fields 갱신 실패는 기존 선택과 화면을 지우지 않는다. [동작·측정·백엔드 의존성](visualization-early-load.md).

## 시각화 서버 gzip 전송

설정 owner → 전송 preference → 일반/Dohyen adapter → Next proxy → raw Node HTTP(S) adapter → PFM API 경계를 사용한다. 서버 gzip body를 재압축 없이 브라우저에 전달하고 Fetch가 자동 해제한다. PC·모바일 기본 gzip이며 원본 선택 시 속도 경고를 표시한다. [설정·전송·캐시 호환](visualization-transfer.md)을 따른다.


## 실험 간 비교 (2026-10-18)

실험 간 비교는 UI → 선택/요청 hook → 전용 adapter → dev API → 원본 계산 Agent 흐름이다. 수치 계산과 권한은 서버에서 검증한다. [상세 명세](experiment-comparison.md).


## 작업 상태 저장·복원

계정 작업 상태는 서버 API에 저장한다. UI → feature hook → workbenchState adapter → apiClient → API. auth epoch 변경 시 비동기 응답을 폐기하며 browser localStorage에 과학 보고서를 저장하지 않는다. 자세한 범위는 docs/workspace-restoration.md.

카메라·줌과 이름 있는 최대20개 결과 보기 저장은 [저장한 보기 계약](viewer-snapshots.md)을 따른다. 기존 마지막 작업 저장은 유지하고, 원본 hash·선택·소유권을 검증한 뒤 동일 source의 카메라를 복원한다. `state/useViewerSnapshots.ts`가 CAS·인증 세대·실패 보존을, 보존된 `ViewerSnapshotsDialog.tsx`가 반응형 UI를 소유한다. 2026-11-24부터 결과 뷰어의 저장한 보기 진입점은 제거했다. [현재 도구 모음과 임시 UI 표시 정책](viewer-toolbar-controls.md)을 따른다.


## 실행 준비와 실제 제출의 분리 (2026-10-26)

PC·모바일 공통 준비 UI → `useExecutionPreparation` → `lib/api/simulations.ts` → 기존
`apiClient` → 소유권·snapshot 검증 API 경계를 따른다. 순수 snapshot/옵션 규칙은
`executionPreparation.ts`가 담당한다. 준비 hook은 Job adapter를 사용하지 않는다.
실제 제출은 기존 실행 유스케이스 → 최신 SimulationDetail 검증 → `lib/api/jobs.ts`이며,
준비 metadata가 있는 새 경로에만 현재 receipt를 전달한다. 서버 readiness와 로컬 편집
상태는 분리하고 준비/제출의 권한을 결합하지 않는다. 자세한 흐름은 [실행 준비](flow.md#저장된-입력의-실행-준비-2026-10-26)를 따른다.


## Source draft review and application (Stage B)

Stage B source-linked draft application and frozen thermodynamic review reuse the normal simulation workbench; see [research draft architecture](research-drafts.md).


## Stage C literature comparison

See [literature comparison](literature-comparison.md) for original-preserving image alignment, per-result CAS restoration, protected image lifecycle and quantitative-basis separation.


## 체크포인트 제어 상태 (2026-11-21)

`pausing`, `paused`, `resuming`은 nonterminal Job 상태다. pause는 자원 해제 확인 후 확정하고 resume는 같은 Job/입력/MPI rank 구성을 재사용한다. `paused`는 노드 점유에서 제외한다. 세대별 관측·저장 조건과 이전 출력 보존 규칙은 [구현 계약](../operations/checkpoint-pause-20261121.md)을 따른다.

### VTK 시점 전환의 비동기 모델 준비

원본 조회는 shared request cache/API adapter가 소유하고, viewer/player의 `VtkModelPreparation`은 단일 Worker와 bounded decoded-model LRU를 소유한다. Worker가 기존 rectilinear 계산을 완료한 뒤 viewer가 활성 선택을 확인하고 GPU scene에 연결한다. 드래그 draft는 선택/서버 상태와 분리한다. 검증·메모리·첫 프레임 지연의 한계는 [타임스텝 드래그·재생 개선](../development/vtk-scrubbing-20261124.md)을 따른다.
