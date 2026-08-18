# 디렉토리 문서 - pfm-FE

## 2026-08-10 Codex Project Tooling and Browser QA

| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `.codex/config.toml` | file | 프로젝트 Codex hook, multi-agent, Playwright/Chrome DevTools MCP 활성화 | Development Tooling | trusted project의 새 Codex 세션에서 hook과 `claude_browser_qa` 역할 및 direct browser fallback을 함께 로드한다. MCP package 버전과 localhost host 범위는 저장소 설정에 고정하며 actual dev-server port는 제한하지 않는다. sandbox child Codex의 격리된 `CODEX_HOME` 진단 결과가 아니라 host-level config load를 기준으로 확인한다. |
| `.codex/agents/claude-browser-qa.toml` | file | 외부 Claude Code Opus 브라우저 실행기를 호출하는 Codex 사용자 정의 하위 에이전트 | Development QA Orchestrator | Claude 자체를 Codex 네이티브 모델로 가장하지 않고 `npm.cmd run qa:claude-browser`를 호출한다. 실행 실패 시 stable error와 project-level MCP fallback 경로를 parent에 반환한다. |
| `.codex/hooks.json` | file | 버전 관리되는 프로젝트 `UserPromptSubmit` hook 등록 | Development Tooling | trusted project-local canonical 등록이며 인접한 `.codex/config.toml`의 `features.hooks = true`와 함께 새 세션에서 로드된다. 사용자 전역 hook 복제에 의존하지 않는다. |
| `.codex/hooks/project-prompt-engineer.mjs` | file | 원본 의도를 보존한 pfm-FE 작업 문맥, 규칙, 검증 조건 생성 | Development Tooling | 개선본을 model `additionalContext`로 주입하고 같은 내용을 chat-visible `systemMessage`로 표시한다. Codex 현재 hook 계약상 원본 prompt 자체는 교체하지 않는다. slash command와 pfm-FE 밖의 `cwd`는 건드리지 않으며 출력에 포함되는 일반적인 secret 형태를 redaction한다. 현재 사용자의 전역 entry는 trusted 상태이며, hook command가 변경되면 Codex의 신뢰 해시를 다시 검토해야 한다. |
| `.codex/hooks/project-prompt-engineer.test.mjs` | file | prompt 분류, context/UI 출력, secret redaction, bypass 조건 회귀 테스트 | Test | Node.js 내장 test runner로 외부 API나 추가 model 호출 없이 검증한다. |

## 2026-07-28 Historical Experiment Import

- `components/pages/simulation/simulation2/HistoricalExperimentImportDialog.tsx`: 과거 Job 선택, actual Lab input file 미리보기, canonical payload import modal.
- `components/pages/simulation/simulation2/HistoricalExperimentImportDialog.test.tsx`: Job 목록/input file preview/import와 frontend compatibility gate 부재 회귀 테스트.
- `lib/api/jobs.ts`: historical Job input list/payload adapter와 strict Job submit title contract.

## 2026-07-27 Simulation Parameter Categories
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/pages/simulation/simulation2/parameterCategories.ts` | file | Approved twelve-category map plus repeated-public-name grouping | Presentation / UI Model | Groups repeated names for one comma-separated control; unknown future names remain visible in a conditional fallback group. |
| `components/pages/simulation/simulation2/parameterCategories.test.ts` | file | Category/name grouping, identity-index preservation, and fallback regression tests | Test | Verifies stable category order, repeated-name grouping, and unmapped-name visibility. |
| `components/pages/simulation/simulation2/ParameterPanel.tsx` | file | Categorized manual parameter editor with comma-separated repeated values | Presentation / UI | Renders one input per public name and delegates comma-split values; no list-valued API field is created. |

## 2026-07-25 Lab Simulation Dynamic Parameter Contract
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `lib/api/simulations.ts` | file | Dynamic dictionary/template GET, simulation create/detail, legacy PATCH, manual parameter snapshot PUT, and preview adapter | Client / API Adapter | Public wire identity is `(parameterName, occurrence)`; adapter preserves template/runtime literals and manual snapshots without raw-key conversion. |
| `components/pages/simulation/simulation2/simulationParameterMappers.ts` | file | Dynamic API DTO and editable parameter view-model mapping | UI View Model Mapper | Copies only permitted template `requestPayload` fields to the manual PUT DTO and preserves identity order plus exact `string|null` values. |
| `components/pages/simulation/simulation2/simulationParameterMappers.test.ts` | file | Dynamic dictionary/template/manual PUT view-model mapper regression tests | Test | Verifies identity preservation, allowed template-field copy, and no legacy raw-key transport shape. |
| `docs/api/simulation-parameter-catalog.md` | file | `/simulation2` dynamic parameter dictionary/template and category presentation boundary | Project Specification | Documents public identity, template copy, null literals, the twelve UI-only categories, and backend-owned legacy migration; it is not a raw-key catalog. |

## 2026-07-11 PFM Simulation Adaptive Redesign Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/simulation/results/ResultPresentation.tsx` | file | Result/Node presentation에서 공유하는 status pill, metric tile, semantic surface primitive | Presentation / UI | API DTO를 생성하거나 상태 임계값을 추론하지 않는다. |
| `components/simulation/workbench/WorkbenchSecondaryActions.tsx` | file | compact 화면에서 refresh와 bug report를 하나의 44px overflow menu로 표현 | Presentation / UI | 기존 callback과 외부 link intent만 전달한다. |
| `components/simulation/workbench/WorkbenchTabs.module.css` | file | phone portrait 하단 tabs, 짧은 landscape 좌측 rail, tablet 상단 segmented tabs 배치 | Presentation CSS | active tab state와 role gate는 소유하지 않는다. |
| `components/simulation/workbench/WorkbenchView.module.css` | file | Chat/Visualization/Result 중앙 view의 공통 surface와 scroll frame | Presentation CSS | API 또는 workflow 상태를 소유하지 않는다. |
| `components/simulation/workbench/bugReportLink.ts` | file | 기존 승인된 bug report form URL 상수 | Presentation Link Boundary | backend API나 인증 값을 포함하지 않는다. |
| `docs/pfm-simulation-adaptive-redesign-implementation-2026-07-11.md` | file | Calm Scientific Workbench 구현 범위, viewport 측정, 검증 결과, 의도적 제약 기록 | Project Specification / Verification | 이전 DevTools 감사 문서의 중간 정책을 supersede한다. |

## 2026-07-11 Security / API Contract Governance Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `scripts/check-plaintext-credentials.mjs` | file | tracked repository text의 private key, known token, credential literal 재유입 검사 | Security Verification | 값은 출력하지 않고 `file:line:rule`만 보고한다. `--include-untracked`는 로컬 산출물까지 포함한 별도 감사 모드다. |
| `scripts/check-api-docs-consistency.mjs` | file | `docs/api/endpoints.md`와 `docs/api/specification.md`의 method/path 집합·중복·양방향 누락 검사 | API Documentation Verification | `npm run test:api-docs`로 실행하며 두 canonical 문서의 endpoint set을 동일하게 유지한다. |
| `docs/api/backend-contract-coverage-audit-2026-07-11.md` | file | 기존 backend 참고 계약 86개와 사용자 제공 Feedback Form 12개를 합친 98개 계약의 frontend 구현·도달성·canonical coverage 대조 | Non-normative API Audit | 프로젝트 계약을 정의하지 않으며 확정 계약은 `endpoints.md`와 `specification.md`를 따른다. |
| `components/pages/public/HomePage.test.tsx` | file | Home public CMS read 실패의 error/retry 종료 회귀 테스트 | Presentation Contract Test | API rejection이 uncaught page error나 영구 loading으로 남지 않고 사용자 retry intent로 재호출되는지 검증한다. |

## 2026-07-10 Frontend MCP / Serena Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `.serena/project.yml` | file | pfm-FE TypeScript symbol 분석과 Serena project activation 설정 | Development Tooling | LSP backend를 사용하며 프로젝트 활성화 시 `.codex` 규칙과 `docs/` 명세를 먼저 따르도록 안내한다. |
| `.serena/.gitignore` | file | Serena local cache와 machine-local override 제외 | Development Tooling | `/cache`, `/project.local.yml`을 버전 관리에서 제외한다. |

## 2026-07-06 Node Monitoring Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `lib/api/nodeMonitoring.ts` | file | node count와 node CPU usage backend helper | Client / API Adapter | `/api/v1/admin/nodes/count`, `/api/v1/admin/nodes/cpu-usage`만 호출하고 Lab Gateway URL을 직접 만들지 않는다. |
| `hooks/useNodeMonitoringQueries.ts` | file | node monitoring React Query hook | UI State Hook | 활성 화면에서만 count와 CPU usage를 조회하고 15초 refetch interval을 적용한다. |
| `components/node-monitoring/NodeMonitoringPanel.tsx` | file | node monitoring summary card와 CPU usage table | Presentation / UI | API 호출을 직접 수행하지 않고 read state와 refresh intent만 받는다. |
| `components/node-monitoring/NodeMonitoringQueryPanel.tsx` | file | node monitoring query hook과 panel 연결 | Presentation / Query Boundary | Simulation tab처럼 필요한 화면 안에서만 query hook을 실행한다. |

## 2026-07-06 CMS Asset Manager Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/pages/admin/AdminCmsAssetsPanel.tsx` | file | `/cmsl20043?tab=cms-assets` 관리자 CMS 자산 관리 탭 content | Presentation / Admin Page Boundary | `CmsAssetBrowser`를 관리 모드로 렌더링하며 API endpoint 문자열을 직접 만들지 않는다. |
| `components/pages/cms/CmsAssetBrowser.tsx` | file | CMS asset 폴더 탐색, 저장 폴더 선택 후 업로드, 가져오기, 이름 변경, 폴더 이동, 삭제, 미리보기, 선택 UI | Presentation / CMS Admin UI | `lib/api/cms.ts` asset helper만 호출한다. `sourceRelativePath`에서 폴더 트리를 계산하며 upload는 선택 폴더와 파일명으로 만든 `sourceRelativePath`를 사용하고 rename/move는 `PATCH /api/v1/admin/cms/assets/{assetId}` helper를 통해 수행한다. |
| `components/pages/cms/CmsAssetPickerDialog.tsx` | file | 게시글/콘텐츠 편집 중 CMS asset 선택 팝업 | Presentation / CMS UI Boundary | 로컬 파일 drag/drop과 업로드를 팝업 내부로 제한하고, 업로드 전 저장 폴더를 선택한 뒤 선택된 asset을 상위 편집 화면에 전달한다. |
| `lib/api/cms.ts` | file | CMS page/resource/asset API helper | Client / API Adapter | `listCmsAssets`, `collectAllCmsAssets`, `uploadCmsAsset`, `deleteCmsAsset`가 추가되어 CMS asset 목록/업로드/삭제 경계를 제공한다. |

## 2026-06-29 Admin Console Consolidation
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `app/cmsl20043/page.tsx` | file | 통합 관리자 콘솔 진입점 | Presentation / Route | `AdminPage3`를 렌더링하며 관리자 인증/권한 확인은 `lib/api/admin.ts`의 `/api/v1/auth/me` helper 경계를 사용한다. CMS 자산 관리는 `cms-assets` 탭에서 수행한다. |
| `app/cmsl2004/page.tsx` | file | 기존 게시물 관리자 URL 호환 리다이렉트 | Presentation / Route | 독립 관리자 로그인/가드를 렌더링하지 않고 `/cmsl20043?tab=cms-posts`로 이동한다. |
| `app/cmsl20042/page.tsx` | file | 기존 콘텐츠 관리자 URL 호환 리다이렉트 | Presentation / Route | 독립 관리자 로그인/가드를 렌더링하지 않고 `/cmsl20043?tab=cms-content`로 이동한다. |
| `app/forgot-password/page.tsx` | file | 기존 비밀번호 찾기 URL 호환 리다이렉트 | Presentation / Route | 별도 auth page component를 렌더링하지 않고 `/pfm_chat/login`의 `LoginPage` password reset dialog로 이동한다. |
| `app/reset-password/page.tsx` | file | 기존 비밀번호 재설정 URL 호환 리다이렉트 | Presentation / Route | 별도 auth page component를 렌더링하지 않고 `/pfm_chat/login`으로 이동한다. |
| `components/pages/admin/AdminPage3.tsx` | file | System, Requests, Users, Simulations, CMS Posts, CMS Content, CMS Assets, Feedback Sheets 탭을 소유하는 단일 관리자 shell | Presentation / Page Boundary | System 탭은 `AdminOverviewPanel`을 통해 node monitoring 상태만 표시한다. CMS 게시물/콘텐츠 탭은 기존 `AdminPage`와 `AdminPage2`를 embedded mode로 렌더링하고, CMS 자산 탭은 `AdminCmsAssetsPanel`을 렌더링한다. Feedback Sheets 탭은 `FeedbackSheetPage`를 embedded mode로 렌더링한다. |
| `components/pages/admin/AdminPage.tsx` | file | CMS 게시물 생성/목록/편집/삭제 탭 | Presentation / Page Boundary | 파일 입력 intent는 `CmsAssetPickerDialog`로 열고, 선택된 CMS asset ID를 `attachment_asset_ids`, `thumbnail_asset_id`, `image_asset_id`로 저장한다. 게시물 목록/삭제는 `lib/api/cms.ts` helper를 사용하고 편집은 기존 게시물 edit form을 탭 내부에서 재사용한다. |
| `components/pages/admin/AdminPage2.tsx` | file | CMS 페이지/멤버/졸업생/팝업 관리 탭 | Presentation / Page Boundary | `lib/api/cms.ts` helper만 호출하며 통합 shell 안에서는 탭 이동 callback만 받는다. |
| `components/pages/auth/LoginPage.tsx` | file | 유일한 인증 화면 component | Presentation / Auth Page Boundary | 로그인, 회원가입 신청, 이메일 인증, 비밀번호 재설정 dialog를 한 화면에서 소유한다. `LegacyLoginPage`, `ForgotPasswordPage`, `ResetPasswordPage`는 유지하지 않는다. |

## 2026-06-29 CMS API Migration Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `app/api/v1/[...path]/route.ts` | file | Browser-origin `/api/v1/*` requests를 PFM backend API로 전달하는 Next route proxy | Route / External API Boundary | PFM auth/simulation/CMS 요청의 path와 query를 보존한다. Backend base URL은 `NEXT_PUBLIC_PFM_API_URL`, `NEXT_PUBLIC_PFM_API_BASE_URL`만 사용하고 `/api/v1` suffix는 중복 제거한다. LLM worker URL은 fallback하지 않는다. Upstream network failure는 URL/원본 예외를 노출하지 않는 retryable `UPSTREAM_REQUEST_ERROR`로 변환한다. |
| `app/api/v1/[...path]/route.test.ts` | file | same-origin proxy의 실행 path/origin/error envelope 회귀 테스트 | Route Contract Test | simulation Job POST의 exact upstream URL, LLM fallback 금지, `502 UPSTREAM_REQUEST_ERROR`와 `details.retryable=true`를 검증한다. |
| `lib/api/cms.ts` | file | CMS page/resource public/admin API helper와 wrapper DTO flattening | Client / API Adapter | CMS UI는 이 helper로 `/api/v1/cms`와 `/api/v1/admin/cms`만 사용한다. media asset id와 legacy URL field는 API 응답 `data` 안에 보존한다. |
| `lib/api/cms.test.ts` | file | CMS API helper URL, query, `{ content }`, `{ data }` payload contract 회귀 테스트 | Test | resource wrapper flattening과 path segment encoding을 검증한다. |
| `hooks/useCmsAdminUser.ts` | file | CMS admin 화면의 현재 admin 사용자 조회 hook | UI Auth Boundary | `lib/auth.ts`의 token과 `/auth/me` 응답 `role === "admin"`을 사용한다. |
| `components/pages/public` | directory | CMS public page/resource rendering containers | Presentation / Page Boundary | `getCmsPageContent`, `listCmsRecords`, `collectAllCmsRecords`를 사용하고 endpoint 문자열을 만들지 않는다. |
| `components/pages/board` | directory | CMS notice/gallery board pages and edit pages | Presentation / Page Boundary | board 조회/수정/삭제는 CMS helper를 사용하고, gallery thumbnail은 `thumbnail_asset_id`를 `/api/v1/cms/assets/{assetId}/content` URL로 변환해 표시한다. |
| `components/pages/cms` | directory | CMS page/resource edit forms | Presentation / Page Boundary | form state를 CMS helper에 넘기며 admin resource 저장 payload shape은 helper가 담당한다. |

## 2026-06-28 Components Structure Cleanup
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/ui` | directory | shadcn primitives and low-level shared UI | Presentation / UI Primitive | Keep primitive components free of domain workflow logic. |
| `components/layout` | directory | global header, footer, navigation, scroll, and language toggle components | Presentation / Layout | Used by App Router layout and public navigation entry points. |
| `components/providers` | directory | client-side app providers | Presentation / Provider Boundary | `LanguageProvider` stays separate from layout and page components and owns only UI language/translation/locale presentation state. |
| `components/public-site` | directory | reusable public-site presentation components | Presentation / Public UI | Cards, carousels, research page templates, public animations, and media key helpers live here. |
| `components/cms` | directory | CMS/public rendering helpers and popup components | Presentation / CMS UI | CMS image and popup rendering stay outside page orchestration. |
| `components/pages/admin` | directory | admin page containers and admin-only helper modules | Presentation / Page Boundary | App Router admin routes import from this folder. |
| `components/pages/auth` | directory | login page component and login tests | Presentation / Page Boundary | Auth API calls remain behind `lib/auth.ts`; standalone legacy/admin/forgot/reset page components are not kept. |
| `components/pages/board` | directory | notice, gallery, news, and board edit pages | Presentation / Page Boundary | Board pages keep route-facing orchestration separate from CMS edit forms. |
| `components/pages/cms` | directory | CMS edit page forms | Presentation / Page Boundary | CMS form components are grouped separately from public route pages. |
| `components/pages/public` | directory | public route page containers and introduction subcomponents | Presentation / Page Boundary | Public App Router pages import from this folder. |
| `components/pages/simulation` | directory | simulation route page containers and Simulation2 page helpers | Presentation / Page Boundary | `simulation2` workflow helpers stay under `components/pages/simulation/simulation2`. |
| `components/simulation/workbench` | directory | PFM workbench shell, tab layout, context panels, and bug report button | Presentation / UI | Owns layout state only, not API contracts or VTK parsing. |
| `components/simulation/viewer` | directory | VTK viewer, visualization control, viewer cache, and VTK pure helpers | Presentation / UI Utility | Direct VTK parsing, cache, and viewer-only helpers live here. |
| `components/simulation/results` | directory | result explorer, job result list, workspace tabs, and result data hook | Presentation / UI | Result display uses `lib/api/results.ts` helpers rather than constructing endpoints. |
| `components/simulation/sessions` | directory | chat/session/simulation list UI and related hooks/store | Presentation / UI State | Session and simulation list state stays separate from workbench layout and VTK viewer logic. |

## 2026-06-28 Component CSS Module Layout
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/**/Foo/Foo.tsx` | file | Component implementation when the component owns extracted static CSS | Presentation / UI | Keep behavior unchanged during folderization. Cross-folder imports should use `@/...`; same-folder CSS/tests may use relative imports. |
| `components/**/Foo/Foo.module.css` | file | Static component styles extracted from TSX inline style props | Presentation / Styling | Use CSS Modules for fixed CSS such as dimensions, positioning, transforms, shadows, scrollbar styling, and static grid placement. |
| `components/**/Foo/index.ts` | file | Stable re-export for the folderized component | Presentation / Import Boundary | Preserve existing import paths when callers import the component folder. |

## 2026-06-22 Login Email Verification Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/pages/auth/LoginPage.tsx` | file | PFM login form, account request dialog, unverified account email verification modal, password reset dialog | Presentation / UI | Login response `emailVerified=false`이면 email/code modal을 열고 인증 완료 전 `/simulation2` 이동을 막는다. 회원가입 요청 박스 하단에서 `내 비밀번호 찾기` dialog를 제공한다. Endpoint 문자열과 auth header는 직접 만들지 않는다. |
| `components/pages/simulation/simulation2/pfmAuthGate.tsx` | file | PFM protected route and login redirect guard | Presentation / Auth Boundary | `GET /auth/me` 응답의 `emailVerified=true`만 인증 완료 상태로 취급한다. |
| `lib/auth.ts` | file | PFM auth/account request/email verification/password reset API helper | Client / API Adapter | `/auth/email-verifications`, `/auth/email-verifications/confirm`, `/auth/password-reset-codes`, `/auth/password-resets` helper를 제공하고 token storage/public request 경계를 유지한다. |
| `lib/apiClient.ts` | file | same-origin PFM API request, authenticated/public request, token refresh, error normalization | Client / API Adapter | Browser의 relative `/api/v1/*`는 항상 Next proxy로 보낸다. `publicApiRequest`는 password reset처럼 auth header가 없는 public endpoint 호출에 사용하며 PFM backend origin resolver는 LLM URL을 소비하지 않는다. |

## 2026-06-22 VTK Custom Field Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/simulation/viewer/vtkCustomField.ts` | file | 사용자 지정 VTK field 수식 파싱, 검증, 합성 scalar view model 생성 | UI View Model Utility | 선택 가능한 field만 참조하도록 검증하고, `Mn+2Si` 같은 암시적 곱셈 수식을 브라우저 계산용 AST로 변환한다. Backend endpoint 문자열을 만들지 않는다. |
| `components/simulation/viewer/vtkCustomField.test.ts` | file | 사용자 지정 field parser와 합성 scalar 회귀 테스트 | Test | 없는 field 참조 거부, custom selection encoding, 합성 scalar range를 검증한다. |
| `components/simulation/viewer/CustomFieldSelector.tsx` | file | 기본 field 선택과 사용자 지정 field 수식 입력 UI | Presentation / UI | 수식이 유효할 때만 encoded custom field selection을 상위 intent로 전달한다. |
| `components/simulation/viewer/useVtkSupplementalFieldCache.ts` | file | 사용자 지정 field 수식에 필요한 추가 field timestep content cache | UI State Hook | `lib/api/results.ts`의 direct VTK content helper만 호출하며, 현재 cache window 안에서 source field content를 보조 로드한다. |

## 2026-06-20 PFM Draft Store Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/simulation/sessions/usePfmDraftStore.ts` | file | Zustand persisted session store for short-lived `/simulation2` UX state and create-ambiguity safety markers | UI State Hook | Stores unsent chat input, one recent text-based simulation file bundle, simulation job-create uncertainty markers, and visualization-create uncertainty markers in `sessionStorage`. Parameter drafts are owned by the separate local store. |
| `components/simulation/sessions/usePfmParameterDraftStore.ts` | file | Zustand version-3 local store for recoverable dynamic manual parameter drafts | UI State Hook | Stores template/dictionary metadata, ordered public identities, and exact `string|null` input in `localStorage` on every edit. Invalid static/typed persisted drafts are discarded; backend workflow state, files, tokens, credentials, and URLs are excluded. |

## 2026-06-19 Visualization Split View Additions
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/simulation/viewer/visualizationSplitLayout.ts` | file | Split view options, pane labels, pane index clamping, and split percentage clamping | UI View Model Utility | Pure helper used by Simulation2 page/workbench components. It does not import React, VTK.js, or API helpers. |
| `components/simulation/viewer/visualizationSplitLayout.test.ts` | file | Split view helper tests | Test | Covers pane counts, visual labels, selected pane clamping, and split handle percentage clamping. |
| `components/pages/simulation/simulation2/ResultWorkspace.tsx` | file | Result explorer and direct VTK viewer workspace layout | Presentation / UI | Now also owns the split pane grid and drag handles while keeping VTK scene/cache logic inside `VtkResultViewer`. |

이 파일은 현재 프로젝트 구조를 설명하는 기준 문서다.

## 필수 작성 항목
- 디렉토리 경로
- 주요 파일 경로
- 책임
- 담당 계층 또는 기능
- 중요한 의존성 메모

## 현재 구조
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `app` | directory | Next.js App Router 라우트, 레이아웃, 페이지 진입점 | Presentation / Route | `/simulation2` 진입 게이트와 `/pfm_chat/login` 로그인 페이지를 포함한다. |
| `pages/_document.tsx` | file | Next production build가 요구하는 Pages Router 기본 document 호환 파일 | Build Compatibility / Presentation Shell | 런타임 라우트는 `app`이 소유하며, 이 파일은 `Html`, `Head`, `Main`, `NextScript`만 렌더링한다. |
| `components` | directory | 재사용 UI 컴포넌트와 페이지 단위 client component | Presentation / UI | `components/pages/simulation/Simulation2Page.tsx`는 PFM simulation 화면 조립과 브라우저 상호작용을 담당한다. |
| `components/layout/MobileNavigation.tsx` | file | 모바일/태블릿 전역 navigation drawer | Presentation / UI | desktop navigation과 같은 `PFM Simulation` 하위 항목을 제공하며 우측 메뉴 버튼과 일관되게 우측 drawer로 열린다. |
| `components/pages/simulation/PFMSimulationPage.tsx` | file | legacy PFM workbench 화면 | Presentation / UI | 현재 App Router 진입점에서는 사용하지 않지만, 남아 있는 PFM backend 호출은 `lib/api/*` helper 경계를 통해 수행한다. |
| `components/simulation/sessions/ChatSessionEntryGate.tsx` | file | session query 없는 `/simulation2`의 최신 session 복원과 first-session empty state | Controller / UI Boundary | session 목록·생성 helper를 오케스트레이션하고 성공 시 URL session query로 전환한다. |
| `components/simulation/sessions/CreateChatSessionDialog.tsx` | file | 새 chat session 제목 설정 dialog | Presentation / UI | 제목 검증, pending/error 표시, keyboard focus만 담당하고 API를 호출하지 않는다. |
| `components/simulation/workbench` | directory | `/simulation2` 워크벤치 레이아웃, 세션 트리, 중앙 탭, 우측 context panel | Presentation / UI | API endpoint 문자열을 직접 조립하지 않고 `Simulation2Page`에서 전달한 상태와 intent callback을 표시한다. |
| `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx` | file | toolbar, 좌측 sidebar, 중앙 workspace, 우측 context panel shell | Presentation / UI | panel collapse, 데스크톱 좌/우 panel 폭과 전체 workbench 높이 조절, compact drawer open/body scroll lock, viewport 기반 compact 높이 상태만 소유한다. |
| `components/simulation/workbench/SimulationTreeSidebar.tsx` | file | session expander 아래 linked simulation의 jobs를 직접 표시하는 `session > job` 트리 | Presentation / UI | linked simulation id는 조회·cache key로만 유지하고 simulation 행은 숨긴다. job별 추가 folder expander 없이 `useChatSessions`, `useSimulationList`, `useSimulationJobResults`를 사용하며 전체 simulation별 job 반복 조회는 하지 않는다. |
| `components/simulation/workbench/WorkbenchTabs.tsx` | file | 기본 중앙 3탭(`chat`, `visualization`, `resultExplorer`)과 권한형 네 번째 `nodeMonitoring` 탭 전환 | Presentation / UI | active tab 상태는 `Simulation2Page`가 소유한다. `nodeMonitoring` 탭은 `admin` 또는 `kmu_cmsl` 역할일 때만 렌더링한다. |
| `components/simulation/workbench/ContextPanel.tsx` | file | active tab에 맞는 우측 context panel 선택 | Presentation / UI | 탭별 panel은 요약과 intent button만 담당하며 node monitoring context는 API 호출을 직접 수행하지 않는다. |
| `components/common` | directory | 앱 전역에서 재사용하는 조합형 UI 컴포넌트 | Presentation / UI | shadcn primitive보다 높은 수준의 공통 표시 컴포넌트를 둔다. |
| `components/common/ApiErrorDetailsPanel.tsx` | file | backend error envelope details를 user/admin audience별로 표시 | Presentation / UI | `lib/api/errors.ts`의 normalized view model만 사용하며 raw details는 redaction된 값만 표시한다. |
| `components/common/ApiErrorNotice.tsx` | file | API 오류를 Alert 형태로 표시하고 필요 시 details panel을 포함 | Presentation / UI | Simulation2 workflow, visualization action, admin mutation/query 오류 표시에서 재사용한다. |
| `components/common/ApiErrorDetailsPanel.test.tsx` | file | 공통 error panel의 user/admin 표시와 redaction 회귀 테스트 | Test | validation 안내와 admin diagnostics/raw details 표시를 검증한다. |
| `lib` | directory | API client, 인증 helper, 외부 API wrapper, 공통 utility | Client / Adapter / Utility | `lib/auth.ts`, `lib/apiClient.ts`, `lib/api/*`가 backend 호출 경계를 제공한다. |
| `lib/api/http.ts` | file | API helper 공통 query/path/download/keepalive utility | Client / Adapter Utility | 인증/refresh는 `lib/apiClient.ts`에 남기고 리소스 helper가 공유하는 보조 처리만 담당한다. `/simulation2` job monitor는 이 WebSocket utility를 사용하지 않는다. |
| `lib/api/errors.ts` | file | `ApiError`/unknown error를 화면용 normalized error model로 변환하고 details redaction 수행 | Client / View Model Utility | React 의존성 없이 code/category/validation/upstream diagnostics를 추출한다. |
| `lib/api/errors.test.ts` | file | error normalizer의 code mapping, validation extraction, upstream diagnostics, redaction 회귀 테스트 | Test | Phase 6 error experience 계약을 보호한다. |
| `lib/api/chatSessions.ts` | file | chat session 생성, 조회, 수정, 삭제, 메시지 송신 helper와 DTO 타입 | Client / API Adapter | UI는 chat session endpoint 문자열과 request body 직렬화를 직접 만들지 않는다. |
| `lib/api/simulations.ts` | file | simulation 목록/상세/생성/legacy 수정/manual PUT/input-preview 및 dynamic dictionary/template helper | Client / API Adapter | `lab-simulation-request.json` preview filename을 소유한다. Job/result wrapper는 전용 모듈에 위임하고 manual snapshot identity/literal 보존과 legacy PATCH 경계 분리를 담당한다. |
| `lib/api/jobs.ts` | file | simulation Job submit, 목록, 상세, 취소, 이벤트, monitor WebSocket URL과 status utility | Client / API Adapter | Job/simulation id는 helper 내부에서 path segment encoding 한다. list/detail 자동 조회는 `sync=false`, active Job fallback event polling은 `sync=true`를 명시한다. Monitor URL은 JWT query와 explicit `sync`를 adapter에서 조립한다. 저장된 canonical snapshot이 실행 가능하고 active Job이 없으면 terminal 이력이 있어도 같은 `simulationId`로 다음 Job을 제출한다. |
| `lib/api/results.ts` | file | simulation result 목록/상세/field/file/download/direct VTK timestep helper | Client / API Adapter | paginated field files에서 실제 timestep label을 수집하고 content path에 그대로 전달한다. Direct content manifest를 검증하고 공통 chunk loader가 복원한 root/piece만 public DTO로 내보내며 private upstream identity를 제거한다. |
| `lib/api/resultDerivedOutputs.ts` | file | Dohyen derived-output 생성/lifecycle/content helper | Client / API Adapter | canonical camelCase content manifest와 요청 identity를 검증하고 공통 chunk loader가 복원한 `ElectricPotential_V` root/piece를 기존 viewer DTO로 변환한다. |
| `lib/api/visualizationContentChunks.ts` | file | VTK content manifest 정규화와 binary chunk 조립 | Client / API Adapter Utility | snake_case direct/camelCase Dohyen manifest를 각각 검증하고 numbered chunk를 순서대로 읽어 header/range/snapshot continuity를 확인한 뒤 file byte range로 PVTR/VTR XML을 UTF-8 복원한다. Chunk snapshot `409`는 누적 byte를 폐기하고 manifest부터 한 번 재시작한다. |
| `lib/api/visualizations.ts` | file | visualization 생성/조회/수정/삭제, screenshot download, WebSocket URL helper | Client / API Adapter | 관리자/legacy backend visualization session helper다. `created`/`active` controllability, `closing`/`closed`/`failed`, nullable URL/error와 explicit-null update 거부를 소유한다. `/simulation2` 기본 viewer는 호출하지 않는다. |
| `lib/api/nodeMonitoring.ts` | file | node monitoring count/cpu usage helper와 역할 판정 helper | Client / API Adapter | `admin` 또는 `kmu_cmsl` 역할만 node monitoring 탭을 볼 수 있으며 helper는 API 서버 node monitoring proxy만 호출한다. |
| `components/simulation/results/ResultExplorerPanel.tsx` | file | 선택 result의 상세, 기본 파일, 로그/BASIC excerpt, 시각화 field 후보 선택 UI | Presentation / UI | Field catalog 조회와 field file/download UI를 제공하지 않는다. API URL을 직접 조립하지 않고 `lib/api/results.ts` helper만 사용한다. visualization 생성은 callback으로만 요청한다. |
| `components/simulation/results/ResultExplorerPanel.test.tsx` | file | result explorer의 상세 표시, field catalog/file API 미호출, 기본 파일 다운로드 오류 격리 회귀 테스트 | Test | Result Explorer가 field catalog 또는 field file 조회 API를 호출하지 않고, 기본 파일 download 실패가 panel 전체 실패로 번지지 않음을 검증한다. |
| `components/simulation/viewer/VisualizationControlBar.tsx` | file | backend visualization API 기반 field/colormap/timestep/camera/screenshot control UI | Presentation / UI | legacy callback-only control로 남아 있지만 `/simulation2` direct VTK viewer 경로에서는 사용하지 않는다. Lab Server URL을 만들거나 열지 않는다. |
| `components/simulation/viewer/VisualizationControlBar.test.tsx` | file | visualization control UI intent, validation, disabled/error 상태 회귀 테스트 | Test | control bar가 API를 직접 호출하지 않고 callback만 호출하는 presentation 경계를 고정한다. Lab Server iframe/control 회귀 테스트는 제거되었다. |
| `components/simulation/viewer/VtkResultViewer.tsx` | file | API 서버 VTK XML content를 VTK.js 장면으로 렌더링하고 후처리 분석 UI를 표시 | Presentation / UI | field selector, render mode, viewer background, debounced actual-label timeline, label 배열 위치 기반 step control, 물리 시간, mobile gesture, color map 편집, 우측 세로 `ScalarBarActor`, 분석과 browser-local CSV/PNG export를 담당한다. scalar bar는 0.1 정규화 간격의 실제 scalar tick을 표시하며 선택 content 실패 시 숨긴다. Lab Server URL을 직접 호출하지 않는다. |
| `components/simulation/viewer/useVtkTimestepLoadFailureNotification.ts` | file | 선택 timestep content 실패의 단일 알림 lifecycle | UI State Hook | 실패한 timestep 선택을 변경하지 않고 동일 실패를 한 번 알리며 retry 뒤 재실패는 다시 알린다. |
| `components/simulation/viewer/useVtkTimestepLoadFailureNotification.test.ts` | file | timestep 실패 알림과 선택 유지 회귀 테스트 | Test | 실패 timestep을 그대로 보고하고 중복 알림을 막으며 retry 뒤 재실패를 다시 알리는 계약을 검증한다. |
| `components/simulation/viewer/VtkTimestepLoadingOverlay.tsx` | file | 선택 timestep의 demand load와 scene render 전환을 덮는 viewer-local loading overlay | Presentation / UI State | current label과 scene에 마지막 적용된 label이 다르면 cache hit여도 blocking `role=status` overlay를 유지한다. background prefetch와 silent metadata polling은 표시 조건에 포함하지 않는다. |
| `components/simulation/viewer/VtkTimestepLoadingOverlay.test.tsx` | file | timestep loading 판정과 overlay 접근성 회귀 테스트 | Test | current content/supplemental loading, cached timestep render gap, error/ready 해제, `role=status`와 pointer blocking을 검증한다. |
| `components/simulation/viewer/TimestepCacheSavingControls.tsx` | file | 우측 context panel의 timestep cache 간격/배수 입력 UI | Presentation / UI | input draft, blur/Enter commit, validation과 browser cache 최대 배수 제한만 담당하고 cache 요청은 hook에 위임한다. |
| `components/simulation/viewer/TimestepCacheSavingControls.test.tsx` | file | cache 입력 commit, 상한 clamp, 오류 접근성 회귀 테스트 | Test | 간격/배수 독립 변경, 배수 100 상한과 200 MiB 자동 warm 안내를 검증한다. |
| `components/simulation/viewer/vtkCachePreferences.ts` | file | direct VTK cache preference 기본값, 배수/byte 안전 상한, 저장 contract 정규화 | UI State Utility | 간격/배수 계약, 최대 배수 100, 200 MiB 자동 warm 목표와 250 MiB LRU 정리 trigger, legacy 이전/이후 설정 이관과 `localStorage` JSON 직렬화를 담당한다. VTK content나 backend DTO는 저장하지 않는다. |
| `components/simulation/viewer/useVtkCachePreferences.ts` | file | 브라우저별 direct VTK cache preference lifecycle | UI State Hook | 기본 간격 1/배수 5를 사용하고 `localStorage` 복구/저장과 다른 browser context의 storage event 동기화를 담당한다. |
| `components/simulation/viewer/VtkRequestCache.tsx` | file | shared direct VTK metadata/content request cache | Client Cache / Provider | count metadata와 paginated field-file actual label 목록을 하나의 catalog로 결합하고 동일 content 요청을 공유한다. |
| `components/simulation/viewer/useVtkTimestepCache.ts` | file | direct VTK timestep metadata polling과 사용자 설정 sliding-window content cache | UI State Hook | viewer open 상태에서 actual label catalog를 주기 갱신하고 current label의 배열 위치 기준 `±간격×배수` 대칭 window만 유지한다. 설정 밖 in-flight buffer는 abort하며 분석 기능은 ready cached content만 사용한다. |
| `components/simulation/viewer/vtkMobileGestureController.ts` | file | VTK interactor 모바일 touch gesture 매핑 | UI Interaction Adapter | 한 손가락은 기존 trackball 회전을 유지하고, 두 손가락은 Pinch, 세 손가락은 Pan event로 고정한다. Gesture 전환과 scene cleanup 시 진행 상태를 종료한다. |
| `components/simulation/viewer/vtkAnalysis.ts` | file | VTK point cloud 기반 후처리 계산과 CSV 직렬화 | UI View Model Utility | scalar range 병합, nearest point probe, histogram, ROI 통계, line profile, cached phase fraction, cached mass check, scalar point CSV 생성을 순수 함수로 처리한다. backend나 VTK.js 런타임을 import하지 않는다. |
| `components/simulation/viewer/vtkAnalysis.test.ts` | file | VTK 후처리 계산 helper 회귀 테스트 | Test | 통계, nearest point, histogram/ROI, line profile, cached time-series 계산을 검증한다. |
| `components/simulation/viewer/vtkRectilinearPointCloud.ts` | file | API 서버 timestep content와 PVTR/VTR XML 문자열을 VTK.js PolyData points/surface cells와 분석용 view model로 변환 | UI View Model Utility | content 응답의 `physical_time`을 우선 물리 시간으로 사용하고, 없으면 DOMParser로 API 서버 응답 XML을 해석해 point 좌표, grid index, surface quad cell, bounds, scalar 배열 목록, FieldData/TimeValue 기반 물리 시간 메타데이터를 UI 컴포넌트 밖에서 만든다. |
| `components/simulation/viewer/vtkRectilinearPointCloud.test.ts` | file | VTR parser의 분석용 view model 회귀 테스트 | Test | scalar 배열 목록, bounds, grid index 보존을 검증한다. |
| `components/simulation/viewer/vtkColorMaps.ts` | file | direct VTK color map template, 사용자 팔레트 stop 검증, scalar-bar tick 계산 | UI View Model Utility | VTK.js lookup table 입력과 정규화 위치 0.1 간격의 실제 scalar tick을 순수 함수로 만들며 사용자 stop label을 편집 의미로 보존한다. API 서버 호출이나 Lab Server 호출을 수행하지 않는다. |
| `components/simulation/viewer/vtkCameraAxes.ts` | file | VTK camera 기준 X/Y/Z 축 overlay vector 계산 | UI View Model Utility | camera position/focal point/view-up만 입력받아 좌측 상단 SVG overlay가 사용할 화면 방향과 depth 값을 만든다. VTK.js runtime과 backend API를 import하지 않는다. |
| `components/simulation/viewer/vtkTimestepInput.ts` | file | direct VTK viewer의 timestep 직접 입력 검증 helper | UI View Model Utility | non-negative integer draft를 검증하고, 실제 이동은 `VtkResultViewer`가 field-files에서 수집한 label catalog의 가장 가까운 label로 보정해 기존 commit/cache 경계로 위임한다. |
| `scripts/check-pfm-api-boundaries.mjs` | file | PFM page의 직접 API 호출과 resource endpoint 문자열 조립 회귀 점검 | Static Boundary Test | `npm run test:boundaries`로 실행하며 `Simulation2Page`와 legacy `PFMSimulationPage`의 API helper 계층 우회를 막는다. |
| `scripts/check-circular-imports.mjs` | file | source file import graph를 구성해 circular import 회귀 점검 | Static Architecture Test | `npm run test:circular`로 실행하며 로컬 TypeScript AST parser를 사용해 `app`, `components`, `hooks`, `lib`, `api`, `scripts`의 내부 dependency cycle을 검사한다. |
| `scripts/check-local-route-smoke.mjs` | file | local Next.js route status/body와 public CMS read 오류 경계 smoke 검증 | Browser Smoke Test | `npm run test:route-smoke`로 실행한다. 실제 API URL이 없을 때는 명세 형태의 CMS page/list read fixture를 사용하고, 실제 URL이 있으면 proxy/backend 경로를 그대로 검증한다. |
| `scripts/run-claude-browser-qa.mjs` | file | Claude Opus 기반 localhost 독립 브라우저 QA 실행과 인증 bootstrap | Development QA Tool | local server/route를 제한하고 project-only Claude settings와 strict MCP config를 사용한다. `.env.local` credential은 local login에만 쓰며 Claude에 파일 읽기 도구를 주지 않는다. |
| `scripts/run-claude-browser-qa.test.mjs` | file | Claude browser runner의 target, CLI isolation, credential bootstrap 경계 회귀 테스트 | Test | 외부 URL 거부, prompt 인자 순서, project-only settings, built-in tool 차단, access-token-only init script를 검증한다. |
| `.codex/claude-browser-mcp.json` | file | 저장소 전용 Claude browser MCP server 고정 구성 | Development QA Config | Playwright와 Chrome DevTools MCP 버전을 고정하고 headless/isolated mode로 실행한다. 실행기는 Windows `.cmd` spawn을 피하도록 native Node와 `npx-cli.js`, 검증된 localhost origin과 임시 auth init 경로를 전용 임시 config에 해석하며, Playwright는 localhost host/origin만 허용한다. |
| `tsconfig.strict-scope.json` | file | selected refactored helpers/scripts에 strict + unused TypeScript checks 적용 | Static Type Safety Test | `npm run test:strict-scope`로 실행한다. 전역 strict 전환 전 단계 검증이며, CMS/legacy/gated 파일은 포함하지 않는다. |
| `api` | directory | Vercel/legacy API 함수 | API Boundary | `api/chat.js`가 legacy chat endpoint 역할을 담당한다. |
| `docs` | directory | 프로젝트 아키텍처, API, DB, phase 명세 | Documentation | 프로젝트 명세는 이 디렉토리 아래에 유지한다. |
| `docs/api/frontend-backend-api-map.md` | file | 프론트 API helper와 backend endpoint family 매핑, query/body/binary 회귀 기준 | Documentation | backend 상세 계약을 중복하지 않고 프론트 사용 경계와 검증 명령만 기록한다. |
| `.codex` | directory | Codex 작업 규칙과 사용자 참고자료 | Agent Rules / Reference | `.codex/ai_rule_developer`는 저장소 작업 규칙, `.codex/ref_docs`는 사용자 관리 참고자료 공간이다. |
| `public` | directory | 정적 asset | Static Assets | Next.js public asset 경로로 노출된다. |
| `hooks` | directory | React hook 공통 모듈 | UI Utility | toast 등 client component 보조 hook을 둔다. |
| `utils` | directory | standalone script 또는 보조 utility | Utility | 앱 계층에 직접 묶이지 않는 보조 코드가 위치한다. |
## 2026-07-11 Feedback Feature Additions

| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `app/simulation2/feedback-sheet/page.tsx` | route | Experimenter feedback sheet entry for terminal simulation jobs | Presentation / Route | Reads `jobId` from the URL, uses `ProtectedPfmRoute`, and delegates to `FeedbackSheetPage` `experimenter` mode. |
| `components/pages/simulation/feedback/FeedbackSheetPage.tsx` | file | Role-gated feedback sheet UI for forms, fixed columns, and rows | Presentation / UI | Separates `experimenter` form selection/read-only job context from `manager` form metadata management. All backend calls go through `lib/api/feedbackForms.ts`; row edit/delete controls remain limited to rows authored by the current user. |
| `components/pages/admin/AdminPage3.tsx` | file | Admin feedback sheet tab host | Presentation / Page Boundary | Adds the `feedback-sheets` tab and embeds `FeedbackSheetPage` in `manager` mode so admins can create sheets and manage fixed-column row feedback from `/cmsl20043`. |
| `components/pages/admin/adminUrlState.ts` | file | Admin tab URL state | UI View Model Utility | `overview`와 `feedback-sheets`를 포함한 현재 tab query 값을 검증하며, 잘못된 값은 `overview`로 정규화한다. |
| `components/simulation/results/JobResultListCard.tsx` | file | Job Explorer list, result actions, and terminal job sheet entry | Presentation / UI | Lists jobs and results, delegates cancel/result/visualization/sheet intents to parent callbacks, and renders sheet navigation only when a terminal job and eligible role flag are present. |
| `lib/api/feedbackForms.ts` | file | Feedback sheet form, column, and row API helper family | Client / API Adapter | Encodes path segments, builds query strings, exports feedback DTO types, and owns `canUseFeedbackFeature(role)`. |
| `lib/api/feedbackForms.test.ts` | file | Feedback sheet API helper contract tests | Test | Verifies role gate helper, path encoding, query construction, and row value body shape. |
| `components/pages/simulation/simulation2/ChatPanel.tsx` | file | Chat timeline and assistant message feedback controls | Presentation / UI | Renders Like/Dislike under assistant messages only when a backend message id and eligible role are available; calls `saveChatMessageFeedback` instead of constructing URLs. |

## 2026-06-11 Structure Additions

| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `components/pages/public/RealScalePfmResearchPage.tsx` | file | `/research/pfm` Real Scale PFM research page content wrapper | Presentation / UI | Route path and navigation label stay as Real Scale PFM while the rendered component name reflects the page purpose. |
| `components/pages/simulation/simulation2` | directory | Simulation2 workflow view-model types and pure mapper helpers | Presentation / UI Utility | `Simulation2Page` uses this boundary for workflow state types and job/simulation status mapping before deeper hook extraction. |
| `lib/api/legacySimulation.ts` | file | Legacy simulation run request and status WebSocket URL adapter | Client / API Adapter | `SimulationPage` no longer constructs legacy backend fetch URLs or status WebSocket URLs inline. |
| `lib/api/legacyAiChat.ts` | file | Legacy `/api/chat` client wrapper for `AIChatAssistant` | Client / API Adapter | The component calls a typed adapter instead of raw fetch while the serverless Gemini handler remains unchanged. |

## 2026-06-13 Refactoring Gate Follow-Up

| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `lib/env.ts` | file | Required public env validation helper | Client-safe config utility | Use only for public `NEXT_PUBLIC_*` values; server secrets stay out of client code. |
| `lib/cmsUtils.ts` | file | CMS/public-page unknown error, record, localized field, array, and media asset helpers | UI integration utility | CMS payload narrowing, localized fields, legacy URL 보정, `cms_assets` id -> public content URL 변환을 UI 컴포넌트 밖에서 처리한다. |
| `components/cms/CmsImage.tsx` | file | CMS/public image rendering wrapper around `next/image` | Presentation / UI utility | Uses `unoptimized` and does not change `next.config` remote image domain policy. |
| `lib/legacySimulationParams.ts` | file | Legacy simulation parameter and request body boundary | UI adapter utility | Preserves existing legacy backend wire shape while avoiding `any` in `SimulationPage`. |
| `docs/architecture/refactoring-gate-decisions-2026-06-13.md` | file | Project-level record of user approvals and skipped gates | Documentation | Records notice-only Track C approval, Contact/env approval, legacy keep, lint cleanup, and skipped image/error policy changes. |
| `docs/architecture/refactoring-helper-boundaries.md` | file | Project-level helper boundary notes | Documentation | Documents how the new helpers should and should not be used. |

## Backend 참고 문서 자동 생성 경계

| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `.codex/ref_docs/pfm-api-server` | generated directory | `PFM-simulation/pfm-api-server/docs` 전체 스냅샷 | External Reference Mirror | backend `main-clone` workflow만 소유하며 source 상대 경로와 삭제를 반영한다. frontend 프로젝트 명세는 계속 루트 `docs/`가 소유한다. |
| `.codex/ref_docs/architecture.md`, `.codex/ref_docs/flow.md`, `.codex/ref_docs/backend_api.md`, `.codex/ref_docs/lab_runtime_frontend_development_guide.md` | generated compatibility files | 기존 backend 참고 문서 경로 유지 | External Reference Alias | 각각 backend architecture, flow, API specification, Lab Runtime frontend guide의 exact copy이며 수동 편집하지 않는다. |
