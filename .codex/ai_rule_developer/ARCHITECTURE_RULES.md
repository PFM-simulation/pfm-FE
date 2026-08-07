# 아키텍처 규칙 - pfm-FE

이 프로젝트는 backend 계층을 복제하는 저장소가 아니라 Next.js 프런트엔드다. 책임과 의존성 방향을 분리하되, 현재 구현의 page/component/hook/helper/API adapter 경계를 따른다.

권장 의존 방향은 `app route/page -> page/feature component -> hook 또는 pure workflow helper -> lib/api adapter -> lib/apiClient -> /api/v1 proxy -> PFM backend`다.

[디렉토리 구조]
- `app`: Next.js App Router 페이지, 레이아웃, route handler, server action 경계.
- `pages`: 기존 Pages Router 호환 경로. 신규 라우트는 특별한 이유가 없으면 `app`을 우선한다.
- `components`: 공통 UI와 화면 조립 컴포넌트. endpoint, 인증 header, backend DTO mapping을 직접 소유하지 않는다.
- `components/ui`: shadcn/ui primitive. 명시적 요청이나 shadcn 업데이트 목적이 아니면 직접 수정하지 않는다.
- `hooks`: 브라우저 상태, 이벤트, 클라이언트 데이터 조합을 위한 React hook.
- `lib`: shared utility, 순수 workflow helper, API client, adapter, 상태 전이와 view-model mapping.
- `lib/api`: 백엔드 API 호출 adapter와 DTO mapping의 기본 위치.
- `api`: Vercel/legacy API function 경계. `api/chat.js` 같은 endpoint는 외부 연동/API boundary로 취급한다.
- `docs`: 프로젝트 명세, API 계약, 아키텍처 문서.
- `scripts`: 검증, 마이그레이션, 문서 점검 등 개발/운영 보조 스크립트.
- `public`: 정적 asset.

[계층 책임]
- Route/Page는 routing, provider, guard, 화면 진입 조립을 담당한다.
- Component는 표현과 사용자 입력을 담당하고 transport 세부사항을 adapter에 위임한다.
- Hook은 query/mutation과 화면 상태를 조합하며, 순수 helper는 상태 전이, validation, payload 조립, retry/terminal 판단을 담당한다.
- `lib/api/*`는 backend 계약과 프런트 호출자의 경계를, `lib/apiClient.ts`는 auth/refresh/timeout과 공통 오류 분류를 담당한다.
- Proxy는 path/query/body/header 전달과 좁은 오류 매핑만 담당하고 backend 도메인 로직을 복제하지 않는다.
- API response, canonical snapshot, local draft, form input, view model을 서로 혼용하지 않는다.

[의존성 방향]
- UI는 feature hook/helper와 좁은 API adapter를 호출한다.
- API adapter와 순수 helper는 UI component를 import하지 않는다.
- 의존성 역전이 실익 없는 프런트 기능에 interface, repository, service class를 형식적으로 추가하지 않는다.
- TanStack Query는 server state를, React state/context와 기존 Zustand store는 화면·초안 상태를 소유한다. 동일 server state를 local store에 이유 없이 복제하지 않는다.

[프로필별 아키텍처]

### Next.js
- app 디렉토리는 라우트, 레이아웃, 서버 데이터 로딩의 기준 위치로 사용한다.
- 기존 `pages` 라우트는 호환 목적일 때만 유지하고, 신규 작업은 현재 라우팅 구조와 충돌하지 않게 결정한다.
- Server Component는 데이터 조회와 정적/서버 렌더링 책임을 담당한다.
- Client Component는 브라우저 상태, 이벤트, 인터랙션이 필요한 경우에만 사용한다.
- route handler와 legacy API function은 API boundary 또는 backend proxy boundary이며 복잡한 상태 전이는 helper/adapter 계층으로 분리한다.
- 권장 흐름: Route/Page/Component -> hook 또는 service/helper -> `lib/api` adapter -> backend/proxy API.

## 외부 연동 계층
- 외부 HTTP/SDK 연동은 client 또는 adapter 모듈 뒤에 둔다.
- Service는 비즈니스 의도를 드러내는 좁은 메서드로 adapter를 호출한다.
- Upstream DTO와 내부 DTO를 분리한다.

## 제품 경계
- 공공/CMS 영역과 `/simulation2`는 route 전용 상태·인증·style/theme을 공유하지 않는다.
- CMS는 현재 `/api/v1/cms*`, `/api/v1/admin/cms*` adapter 계약을 사용한다. backend migration 문서를 근거로 UI가 Supabase에 직접 접근하게 만들지 않는다.
- simulation은 session -> simulation -> job -> result/visualization 소유 관계를 유지하고 cache/monitor 상태를 가장 좁은 식별자에 귀속한다.
- `api/chat.js` 같은 legacy AI 연동과 PFM backend proxy는 서로 fallback 관계가 아니다.

## 인증 경계
- Authentication은 호출자를 식별하고 authorization은 해당 동작 가능 여부를 결정한다.
- Password hashing, token handling, session persistence는 전용 모듈에 둔다.
- 보호된 service method는 필요한 경우 명시적 actor/user context를 전달받는다.
