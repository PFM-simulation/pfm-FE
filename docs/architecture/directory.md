# pfm-FE 디렉토리와 Route

## 문서 목적

현재 저장소의 실제 디렉토리, 주요 파일, 소유 계층과 route wiring을 기록한다. 이 프로젝트는 `src/`를 사용하지 않고 저장소 루트의 `app/`, `components/`, `hooks/`, `lib/`를 `@/*` alias로 참조한다.

## 루트 구조

| Path | Type | 책임 | Owner/계층 | 중요 의존성 및 주의 |
| --- | --- | --- | --- | --- |
| `app/` | directory | Next.js App Router page, layout, route handler | Presentation/HTTP | route는 화면 조립 또는 transport만 담당 |
| `components/` | directory | 공통 UI와 기능별 화면/컴포넌트 | Presentation/Feature | PFM 호출은 `lib/api/*` 사용 |
| `hooks/` | directory | 횡단 UI hook과 query orchestration | Application/UI | auth, health, node monitoring 등 |
| `lib/` | directory | API adapter, auth, permission, utility, server adapter | Application/Infrastructure | UI JSX를 두지 않음 |
| `api/` | directory | Vercel Node/Python Functions | Server/HTTP | `chat.js`, `phase_calculator.py` |
| `phase-calculator/` | directory | standalone PyCalphad 계산기 | Python domain/infrastructure | Next build와 별도 Python dependency |
| `scripts/` | directory | boundary/회귀/QA 검사 | Tooling | runtime bundle에 포함하지 않음 |
| `public/` | directory | image, texture, video, manifest 등 정적 asset | Static asset | 사용자 업로드 저장소가 아님 |
| `docs/` | directory | 현재 프로젝트 명세 | Documentation | 구현과 함께 갱신 |
| `.codex/ai_rule_developer/` | directory | 저장소 작업 규칙 | Governance | 프로젝트 명세가 아님 |
| `.codex/ref_docs/` | directory | 외부/사용자 참고자료 | Reference | 생성 문서의 저장 위치가 아님 |
| `.claude/`, `.playwright-mcp/` | directory | 로컬 browser QA 설정 | Tooling | 앱 runtime과 분리 |
| `.next/`, `node_modules/` | generated | build/cache/dependency | Generated | 직접 편집하거나 문서 계약으로 취급하지 않음 |

## App Router

### 공통 파일

| Path | 책임 |
| --- | --- |
| `app/layout.tsx` | metadata, font, Header/Footer, provider shell, Vercel Analytics |
| `app/providers.tsx` | TanStack Query, language, toast provider 조립 |
| `app/globals.css` | global token과 base style |
| `app/loading.tsx` | 전역 loading UI |
| `app/error.tsx` | 전역 client error boundary UI |
| `app/not-found.tsx` | 404 UI |

### 화면 route

| URL | Page/component | 접근 경계 | 역할 |
| --- | --- | --- | --- |
| `/` | `HomePage` | public | 홈/CMS 콘텐츠 |
| `/introduction` | `IntroductionPage` | public | 연구실 소개 |
| `/people/professor` | `ProfessorPage` | public | 교수 소개 |
| `/people/members` | `MembersPage` | public | 구성원 목록 |
| `/people/alumni` | `AlumniPage` | public | 졸업생 목록 |
| `/publications` | `PublicationsPage` | public | 연구 성과 |
| `/research/pfm` | `RealScalePfmResearchPage` | public | PFM 연구 소개 |
| `/research/films` | `ThinFilmsPage` | public | 박막 연구 소개 |
| `/research/biodegradable` | `BiodegradableAlloysPage` | public | 생분해성 합금 연구 소개 |
| `/contact` | `ContactPage` | public | EmailJS 문의 폼 |
| `/board/news` | `NoticeBoardPage` | public | 공지 목록 |
| `/board/news/{id}` | `NoticeDetailPage` | public | 공지 상세 |
| `/board/news/{id}/edit` | `CmsAdminRouteGuard` + `EditNoticePage` | admin UI guard | 공지 편집 |
| `/board/gallery` | `GalleryBoardPage` | public | 갤러리 목록 |
| `/board/gallery/{id}` | `GalleryDetailPage` | public | 갤러리 상세 |
| `/board/gallery/{id}/edit` | `CmsAdminRouteGuard` + `EditGalleryPage` | admin UI guard | 갤러리 편집 |
| `/pfm_chat/login` | `RedirectIfAuthenticated` + `LoginPage` | public | 로그인/계정 신청/이메일 인증/비밀번호 재설정 |
| `/forgot-password` | redirect | public | `/pfm_chat/login`으로 이동 |
| `/reset-password` | redirect | public | `/pfm_chat/login`으로 이동 |
| `/simulation2` | `ProtectedPfmRoute` + `ChatSessionEntryGate` + `Simulation2Page` | verified account | PFM workbench |
| `/simulation2/experiments` | `ProtectedPfmRoute` + `ExperimentDashboardPage` | verified account | 실험 검색/대시보드 |
| `/simulation2/feedback-sheet` | `ProtectedPfmRoute` + `FeedbackSheetPage` | verified account | 피드백 시트 |
| `/viewer` | dynamic `VtiViewerPage` | public route | 독립 VTI viewer |
| `/cmsl20043` | `AdminPage3` | active admin | 통합 관리자 UI |
| `/cmsl2004` | redirect | admin target | `/cmsl20043?tab=cms-posts`로 이동 |
| `/cmsl20042` | redirect | admin target | `/cmsl20043?tab=cms-content`로 이동 |
| `/cmsl-cluster` | `ProtectedPfmRoute` + `CmslClusterGenerator` | verified account | 입력 생성기/mock workspace |
| `/cmsl-cluster/lab` | `CmslClusterLabRoute` | verified `admin`/`kmu_cmsl` | session-scoped Lab mock |
| `/cmsl-cluster/login` | `CmslClusterLoginPage` | public mock | 실제 인증 연동 없음 |
| `/cmsl-cluster/admin` | `CmslClusterAdminPage` | public mock route | disabled admin placeholder, 실제 관리 API 없음 |

`app/api/labserver/**`와 `app/pfm-input-file-generator/`는 현재 route file이 없는 빈 디렉토리이므로 공개 route로 간주하지 않는다.

### 프런트엔드 소유 HTTP route

| Path | Handler | 역할 |
| --- | --- | --- |
| `app/api/v1/[...path]/route.ts` | GET/HEAD/POST/PATCH/PUT/DELETE | same-origin PFM REST proxy |
| `app/api/health/route.ts` | GET | Lab health proxy |
| `app/api/phase-calculator/config/route.ts` | GET | 계산기 정적 capability/config |
| `app/api/phase-calculator/possible-phases/route.ts` | POST | Node/Python 가능한 상 계산 조정 |
| `api/chat.js` | POST | Gemini 레거시 simulation assistant |
| `api/phase_calculator.py` | POST | Vercel Python 가능한 상 계산 adapter |

전체 계약은 [endpoint index](../api/endpoints.md)와 [API 명세](../api/specification.md)에 있다.

## Components

| Path | 주요 책임 | 대표 파일 |
| --- | --- | --- |
| `components/ui/` | 도메인 독립 UI primitive | `button.tsx`, `dialog.tsx`, `table.tsx`, `tiptap-editor.tsx` |
| `components/layout/` | 사이트 shell/navigation | `Header.tsx`, `Navigation.tsx`, `Footer.tsx` |
| `components/common/` | 횡단 오류 표시 | `ApiErrorNotice.tsx`, `ApiErrorDetailsPanel.tsx` |
| `components/providers/` | 전역 provider | `LanguageProvider.tsx` |
| `components/public-site/` | 공개 페이지 재사용 표현 | carousel, slider, modal, animation |
| `components/cms/` | CMS asset 표현 | `CmsImage.tsx` |
| `components/pages/public/` | 공개 route 화면 | Home, People, Research, Contact |
| `components/pages/board/` | CMS board 목록/상세/편집과 guard | Notice, Gallery, `CmsAdminRouteGuard.tsx` |
| `components/pages/cms/` | CMS page/record/asset 편집기 | edit forms, asset picker/browser |
| `components/pages/auth/` | PFM 로그인 화면과 redirect 계산 | `LoginPage.tsx`, `postLoginRedirect.ts` |
| `components/pages/admin/` | 통합 admin page와 panel | `AdminPage3.tsx`, URL state, query/mutation panels |
| `components/node-monitoring/` | Lab node 상태 표현 | monitoring panel/query panel |
| `components/pages/simulation/` | simulation route-level 화면 | `Simulation2Page.tsx`, experiments, feedback |
| `components/simulation/sessions/` | chat/simulation 목록과 persisted draft | session/list hooks, Zustand stores |
| `components/simulation/workbench/` | 3-column workbench shell/context | layout, sidebar, tabs, context panels |
| `components/simulation/results/` | 결과 목록/탐색 orchestration | result explorer와 query hook |
| `components/simulation/viewer/` | VTK 데이터/cache/render/control | `VtkResultViewer.tsx`, cache/data source, analysis |
| `components/pages/cmsl-cluster/` | CMSL generator/Lab/SSH/VTK mock | 실제 credential/API 호출 없는 mock 기능 |
| `components/reactbits/` | 시각 효과 component | blur, gradient, tilt, background effects |

컴포넌트의 props와 소유 경계는 [컴포넌트 문서](component.md)를 따른다.

## Hooks와 상태 저장소

| Path | 책임 |
| --- | --- |
| `hooks/useCmsAdminUser.ts` | CMS edit route의 admin 확인 |
| `hooks/useLabServerAccess.ts` | Lab workspace 노출 조건 확인 |
| `hooks/useLabHealthCheck.ts` | `/api/health` mutation state |
| `hooks/useNodeMonitoringQueries.ts` | node count/CPU TanStack Query |
| `hooks/use-mobile.ts` | responsive breakpoint |
| `hooks/use-prefers-reduced-motion.ts` | motion preference |
| `components/simulation/sessions/usePfmDraftStore.ts` | session-scoped chat/file/uncertain-create draft |
| `components/simulation/sessions/usePfmParameterDraftStore.ts` | local persisted manual parameter draft |
| `components/pages/simulation/simulation2/useJobMonitorSession.ts` | generation-scoped HTTP polling Job monitor lifecycle |
| `components/simulation/viewer/useVtkTimestepCache.ts` | timestep window, load/prefetch, memory state |

## API와 Infrastructure modules

| Path | 소유 계약 |
| --- | --- |
| `lib/apiClient.ts` | base URL, auth fetch, refresh, common errors/retry |
| `lib/auth.ts`, `lib/authTokenStorage.ts` | auth DTO/use case와 token storage adapter |
| `lib/api/http.ts` | query/path encoding, binary download, WebSocket URL |
| `lib/api/admin.ts` | admin/system/account/user aggregate adapter |
| `lib/api/chatSessions.ts` | chat session/message/feedback adapter |
| `lib/api/cms.ts` | public/admin CMS page, record, asset adapter |
| `lib/api/feedbackForms.ts` | feedback form/column/row adapter |
| `lib/api/jobs.ts` | Job submit/read/cancel/events adapter |
| `lib/api/simulations.ts` | simulation/template/dictionary/TDB adapter |
| `lib/api/results.ts` | result/field/timestep/file adapter |
| `lib/api/resultDerivedOutputs.ts` | Dohyen derived output adapter |
| `lib/api/visualizations.ts` | visualization session/control/export adapter |
| `lib/api/nodeMonitoring.ts` | node count/CPU DTO adapter |
| `lib/api/phaseCalculator.ts` | frontend phase calculator DTO/ordering |
| `lib/api/health.ts` | Lab health response validator |
| `lib/api/legacyAiChat.ts` | `/api/chat` 레거시 adapter |
| `lib/api/legacySimulation.ts` | direct legacy simulation adapter, 신규 사용 금지 |
| `lib/permissions/labServerAccess.ts` | Lab workspace visibility predicate |
| `lib/server/phaseCalculatorProcess.ts` | Node child process adapter |

## Python phase calculator

| Path | 책임 |
| --- | --- |
| `phase-calculator/cli.py` | stdin JSON → 계산 → stdout JSON CLI |
| `phase-calculator/phase_equilibrium.py` | 입력 validation, TDB normalization, PyCalphad equilibrium |
| `phase-calculator/data/` | 독립 계산기 sample/reference TDB |
| `phase-calculator/setup.py` | Python environment setup |
| `phase-calculator/test_phase_equilibrium.py` | 계산기 단위 테스트 |
| `phase-calculator/README.md` | standalone 실행 설명 |

실제 `/simulation2` 가능한 상 계산은 backend TDB capabilities/preview를 입력으로 받아야 하며, `phase-calculator/data/`를 frontend API의 source of truth로 사용하지 않는다.

## Tooling과 검증

| Path | 책임 |
| --- | --- |
| `scripts/check-pfm-api-boundaries.mjs` | PFM API 호출 계층 검사 |
| `scripts/check-circular-imports.mjs` | 순환 import 검사 |
| `scripts/check-refactoring-change-groups.mjs` | 관련 변경 묶음 검사 |
| `scripts/check-strict-scope-coverage.mjs` | strict TypeScript 대상 coverage |
| `scripts/check-local-route-smoke.mjs` | 로컬 route smoke |
| `scripts/check-w12-guards.mjs` | W12 guard/static gate |
| `scripts/check-w12-full-regression.mjs` | 통합 정적/회귀 gate |
| `scripts/run-claude-browser-qa.mjs` | Claude 기반 localhost browser QA runner |
| `tsconfig.strict-scope.json` | 단계적 strict TypeScript 범위 |

## 파일 추가/이동 시 갱신 규칙

- route를 추가/삭제하면 이 문서의 route 표와 API 문서를 함께 갱신한다.
- `lib/api/*` 모듈을 추가하면 owner와 endpoint mapping을 기록한다.
- 새 persisted store를 추가하면 [상태 문서](state.md)와 [DB/저장소 문서](../database/schema.md)를 함께 갱신한다.
- 빈 디렉토리나 생성 예정 파일을 구현된 구조처럼 기록하지 않는다.
