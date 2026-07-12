# Backend Contract Coverage Audit — 2026-07-11

> 비규범 스냅샷. 이 문서는 프로젝트 API 계약을 새로 정의하지 않는다. 사용자 관리 참고자료인 `.codex/ref_docs/backend_api.md`의 기존 86개 endpoint와 2026-07-11 사용자가 직접 제공한 최신 명세의 Feedback Form 12개를 합친 98개 endpoint를 현재 pfm-FE 구현·라우트 도달성과 대조한 감사 기록이다. 공개 계약의 기준은 `docs/api/endpoints.md`와 `docs/api/specification.md`다.

## 판정 기준

- 감사 기준 집합: `.codex/ref_docs/backend_api.md`의 86개와 2026-07-11 사용자 제공 첨부 명세에서 추가된 Feedback Form 12개를 합친 HTTP/WS endpoint 98개. 기존 86개 method/path는 첨부와 모두 동일하다.
- 구현 검색 범위: `lib/api/*`, `lib/auth.ts`, `lib/apiClient.ts`, `lib/api/http.ts`, `app/api/v1/[...path]/route.ts`, 앱 라우트가 렌더링하는 화면·hook, 테스트, legacy helper.
- `Active routed UI`는 endpoint 전용 helper가 실제 App Router 화면에서 호출되는 경우다. export 또는 테스트만 존재하는 경우는 `Helper only`로 구분했다.
- `app/api/v1/[...path]/route.ts`는 GET/HEAD/POST/PATCH/PUT/DELETE를 전달하는 범용 transport다. endpoint 전용 소비 증거로 세지 않았고 WebSocket upgrade도 제공하지 않는다. 현재 `lib/apiClient.ts`가 same-origin proxy를 선택하는 범위는 CMS 경로다.
- `Confidence`는 **프론트 구현·도달성 판정에 대한 신뢰도**다. 사용자가 제공한 최신 명세로 payload/status/side effect가 명시된 항목은 이번 작업의 계약 근거로 사용했다. 명세 자체에서 상충하는 항목은 별도 확인 대상으로 남긴다.
- `Canonical docs coverage`의 `Both`는 두 canonical 문서에 method+normalized path가 모두 있다는 뜻이고, `None`은 어느 쪽에도 없다는 뜻이다. 검사 시점에 두 문서는 각각 중복 없는 동일한 28개 집합이었다.

## 요약

- 실제 라우트 화면에서 확인된 소비 영역은 account/auth, chat, simulation, jobs, results, 일부 관리자 visualization, CMS, admin, node monitoring이다.
- advanced visualization control/export family는 대부분 참고자료에만 있고 endpoint 전용 helper나 제품 화면 소비가 없다.
- canonical 28개에는 실제 소비 중인 chat/simulation/job/admin endpoint 다수가 없고, 반대로 `/health`와 CMS asset metadata처럼 현재 제품 소비가 확인되지 않은 endpoint도 포함돼 있다. 이 감사표 자체로 canonical 집합을 확대하거나 축소하지 않는다.
- 사용자 제공 명세로 cancel union, auth error code, FastAPI 422 형식, CMS status/body, `/health` liveness 의미는 확정했다. Job list/events의 `Request Query: 없음`과 `sync=true/false` 설명, timestep index 지시와 solver-step 예시, 공통 UUID/KST 규칙과 endpoint별 예외처럼 명세 내부에서 상충하는 항목만 확인 대상으로 남는다.

## Account와 Auth

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `POST /api/v1/account-requests` | Active routed UI | Account request | High | None | `lib/auth.ts#createAccountRequest`; `components/pages/auth/LoginPage.tsx`; auth tests |
| `GET /api/v1/account-requests/me` | Active routed UI; helper adds `userId` query | Account request | High | None | `lib/auth.ts#getMyAccountRequestStatus`; `components/pages/auth/LoginPage.tsx`; auth tests |
| `POST /api/v1/auth/login` | Active routed UI | Auth | High | Both | `lib/auth.ts#login`; `/pfm_chat/login`; auth/login-page tests |
| `POST /api/v1/auth/refresh` | Active internal transport on refresh paths, not a screen action | Auth transport | High | None | `lib/apiClient.ts#refreshAccessToken`; api-client tests |
| `POST /api/v1/auth/password-reset-codes` | Active routed UI | Auth | High | Both | `lib/auth.ts#requestPasswordResetCode`; `LoginPage.tsx`; auth/login-page tests |
| `POST /api/v1/auth/password-resets` | Active routed UI | Auth | High | Both | `lib/auth.ts#resetPassword`; `LoginPage.tsx`; auth/login-page tests |
| `POST /api/v1/auth/logout` | Active routed UI; best-effort server call before local cleanup | Auth | High | None | `lib/auth.ts#logout`; `components/layout/Header.tsx`; auth tests |
| `GET /api/v1/auth/me` | Active routed UI in auth, workbench, CMS admin, and admin guard | Auth/authorization | High | Both | `lib/auth.ts`; `lib/api/admin.ts`; `hooks/useCmsAdminUser.ts`; routed page tests |
| `POST /api/v1/auth/email-verifications` | Active routed UI | Auth | High | Both | `lib/auth.ts#requestEmailVerification`; `LoginPage.tsx`; auth/login-page tests |
| `POST /api/v1/auth/email-verifications/confirm` | Active routed UI | Auth | High | Both | `lib/auth.ts#confirmEmailVerification`; `LoginPage.tsx`; auth/login-page tests |

## Admin account

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `GET /api/v1/admin/account-requests` | Active routed admin UI | Admin/account | High | None | `lib/api/admin.ts#listAdminAccountRequests`; `/cmsl20043`; admin panel tests |
| `PATCH /api/v1/admin/account-requests/{requestId}` | Active routed admin UI | Admin/account | High | None | `lib/api/admin.ts#reviewAccountRequest`; `AdminPage3.tsx`; admin tests |
| `GET /api/v1/admin/users` | Active routed admin UI | Admin/users | High | None | `lib/api/admin.ts#listAdminUsers`; `AdminPage3.tsx`; admin tests |
| `PATCH /api/v1/admin/users/{userId}` | Active routed admin UI | Admin/users | High | None | `lib/api/admin.ts#updateAdminUser`; `AdminPage3.tsx`; admin tests |
| `GET /api/v1/admin/simulations` | Active routed admin UI | Admin/simulations | High | None | `lib/api/admin.ts#listAdminSimulations`; `AdminPage3.tsx`; admin tests |

## Chat sessions

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `POST /api/v1/chat-sessions` | Active routed workbench UI | Chat | High | None | `lib/api/chatSessions.ts#createChatSession`; `Simulation2Page.tsx`; helper/page tests |
| `GET /api/v1/chat-sessions` | Active routed workbench UI | Chat | High | None | `lib/api/chatSessions.ts#listChatSessions`; `useChatSessions.ts`; helper tests |
| `GET /api/v1/chat-sessions/{sessionId}` | Active routed workbench initialization | Chat | High | None | `lib/api/chatSessions.ts#getChatSession`; `Simulation2Page.tsx`; helper/page tests |
| `PATCH /api/v1/chat-sessions/{sessionId}` | Active routed workbench UI | Chat | High | None | `lib/api/chatSessions.ts#updateChatSession`; `useChatSessions.ts`/`ChatPanel.tsx`; tests |
| `DELETE /api/v1/chat-sessions/{sessionId}` | Active routed workbench UI | Chat | High | None | `lib/api/chatSessions.ts#deleteChatSession`; `useChatSessions.ts`/`ChatPanel.tsx`; tests |
| `GET /api/v1/chat-sessions/{sessionId}/messages` | Active routed workbench initialization | Chat | High | None | `lib/api/chatSessions.ts#getChatSessionMessages`; `Simulation2Page.tsx`; tests |
| `POST /api/v1/chat-sessions/{sessionId}/messages` | Active routed workbench UI | Chat/LLM | High | None | `lib/api/chatSessions.ts#sendChatSessionMessage`; `Simulation2Page.tsx`; timeout/helper tests |

## Simulations와 jobs

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `POST /api/v1/simulations` | Active routed workbench UI | Simulation | High | None | `lib/api/simulations.ts#createSimulation`; `Simulation2Page.tsx`; tests |
| `GET /api/v1/simulations` | Active routed workbench UI | Simulation | High | None | `lib/api/simulations.ts#listSimulations`; `useSimulationList.ts`; tests |
| `GET /api/v1/simulations/{simulationId}` | Active routed user and admin UI | Simulation | High | None | `lib/api/simulations.ts#getSimulation`; admin wrapper; page/admin tests |
| `PATCH /api/v1/simulations/{simulationId}` | Active routed workbench UI | Simulation | High | None | `lib/api/simulations.ts#updateSimulation`; `Simulation2Page.tsx`; tests |
| `GET /api/v1/simulations/{simulationId}/input-preview` | Active routed user and admin UI | Simulation | High | None | `lib/api/simulations.ts#getSimulationInputPreview`; admin wrapper; tests |
| `POST /api/v1/simulations/{simulationId}/jobs` | Active routed workbench UI | Job | High | None | `lib/api/jobs.ts#submitSimulationJob`; `Simulation2Page.tsx`; tests |
| `GET /api/v1/simulations/{simulationId}/jobs` | Active routed user and admin UI | Job | High | None | `lib/api/jobs.ts#listSimulationJobs`; admin wrapper; page/admin tests |
| `GET /api/v1/jobs/{jobId}` | Active routed user polling and admin UI | Job | High | None | `lib/api/jobs.ts#getJob`; `useJobMonitorSession.ts`; admin wrapper/tests |
| `POST /api/v1/jobs/{jobId}/cancel` | Active routed user and admin UI; frontend handles both immediate and pending cancellation responses | Job | High | Both | `lib/api/jobs.ts#cancelJob`; `lib/api/admin.ts#cancelJob`; canonical docs; page/admin tests. Deployment contract verification remains external. |
| `WS /api/v1/jobs/{jobId}/monitor/ws` | Active direct backend WebSocket from routed workbench | Job/WS | High | None | `lib/api/jobs.ts#createJobMonitorWebSocketUrl`; `useJobMonitorSession.ts`; monitor tests |
| `GET /api/v1/jobs/{jobId}/events` | Active routed polling fallback and admin UI; frontend always sends explicit `sync=true/false` because the supplied spec describes both behaviors but omits the query/default in its Request Query section | Job | High | None | `lib/api/jobs.ts#listJobEvents`; `useJobMonitorSession.ts`; admin wrapper/tests |

## Results

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `GET /api/v1/simulations/{simulationId}/results` | Active routed user and admin UI | Result | High | None | `lib/api/results.ts#listSimulationResults`; workbench/admin consumers; tests |
| `GET /api/v1/results/{resultId}` | Active routed user and admin UI | Result | High | None | `lib/api/results.ts#getResult`; result explorer/admin consumers; tests |
| `GET /api/v1/results/{resultId}/fields` | Active admin/compatibility UI; default user explorer does not call it | Result/admin | High | None | `lib/api/results.ts#listResultFields`; `AdminPage3.tsx`; result/admin tests |
| `GET /api/v1/results/{resultId}/fields/{fieldName}/files` | Active admin/compatibility UI; default user explorer does not call it | Result/admin | High | None | `lib/api/results.ts#listResultFieldFiles`; `AdminPage3.tsx`; tests |
| `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps` | Active routed direct VTK viewer; supplied spec directs the client to construct `0..total_timesteps-1`, while solver-step examples elsewhere remain contradictory | Result/viewer | High | Both | `lib/api/results.ts#listResultFieldTimesteps`; `useVtkTimestepCache.ts`; viewer tests |
| `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content` | Active routed direct VTK viewer | Result/viewer | High | Both | `lib/api/results.ts#getResultFieldTimestepContent`; VTK cache hooks; viewer tests |
| `GET /api/v1/results/{resultId}/files/{fileId}/download` | Active routed admin/compatibility UI | Result/admin | High | None | `lib/api/results.ts#downloadResultFile`; admin wrapper/`AdminPage3.tsx`; tests |

## Visualizations

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `POST /api/v1/results/{resultId}/visualizations` | Active routed admin/compatibility UI; default `/simulation2` viewer does not call it | Visualization/admin | High | None | `lib/api/visualizations.ts#createVisualization`; admin wrapper/`AdminPage3.tsx`; tests |
| `GET /api/v1/visualizations/{visualizationId}` | Active routed admin/compatibility UI | Visualization/admin | High | None | `lib/api/visualizations.ts#getVisualization`; admin wrapper/`AdminPage3.tsx`; tests |
| `PATCH /api/v1/visualizations/{visualizationId}` | Active routed admin/compatibility UI | Visualization/admin | High | None | `lib/api/visualizations.ts#updateVisualization`; admin wrapper/`AdminPage3.tsx`; tests |
| `DELETE /api/v1/visualizations/{visualizationId}` | Active routed admin/compatibility UI; keepalive helper also exists | Visualization/admin | High | None | `lib/api/visualizations.ts#deleteVisualization`; admin wrapper/`AdminPage3.tsx`; tests |
| `GET /api/v1/visualizations/{visualizationId}/screenshot` | Active routed admin/compatibility download | Visualization/admin | High | None | `lib/api/visualizations.ts#downloadVisualizationScreenshot`; `AdminPage3.tsx`; tests |
| `POST /api/v1/visualizations/{visualizationId}/refresh` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan; `app/api/v1/[...path]/route.ts` is transport-only |
| `GET /api/v1/visualizations/{visualizationId}/latest` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan; transport-only proxy |
| `POST /api/v1/visualizations/{visualizationId}/field` | No endpoint-specific helper; admin UI currently uses generic PATCH | Visualization/reference | Low | None | `lib/api/visualizations.ts#updateVisualization`; no `/field` caller |
| `POST /api/v1/visualizations/{visualizationId}/timestep` | No endpoint-specific helper; admin UI currently uses generic PATCH | Visualization/reference | Low | None | `lib/api/visualizations.ts#updateVisualization`; no `/timestep` caller |
| `POST /api/v1/visualizations/{visualizationId}/colormap` | No endpoint-specific helper; admin UI currently uses generic PATCH | Visualization/reference | Low | None | `lib/api/visualizations.ts#updateVisualization`; no `/colormap` caller |
| `POST /api/v1/visualizations/{visualizationId}/view` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan |
| `POST /api/v1/visualizations/{visualizationId}/camera-preset` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan |
| `POST /api/v1/visualizations/{visualizationId}/representation` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan |
| `GET /api/v1/visualizations/{visualizationId}/view-state` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan |
| `GET /api/v1/visualizations/{visualizationId}/time` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan |
| `POST /api/v1/visualizations/{visualizationId}/time/control` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan |
| `POST /api/v1/visualizations/{visualizationId}/animation` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan |
| `POST /api/v1/visualizations/{visualizationId}/composite` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/reference | Low | None | Repository endpoint scan |
| `POST /api/v1/visualizations/{visualizationId}/exports` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/export reference | Low | None | Repository endpoint scan |
| `GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/export reference | Low | None | Repository endpoint scan |
| `GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/manifest` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/export reference | Low | None | Repository endpoint scan |
| `POST /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/cancel` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/export reference | Low | None | Repository endpoint scan |
| `GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/download` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/export reference | Low | None | Repository endpoint scan |
| `GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/files/{relativePath}` | No endpoint-specific helper or production consumer; generic HTTP proxy only | Visualization/export reference | Low | None | Repository endpoint scan |
| `WS /api/v1/visualizations/{visualizationId}/ws` | Helper and tests exist, but no production importer; catch-all HTTP proxy does not upgrade WS | Visualization/WS compatibility | Medium | None | `lib/api/visualizations.ts#createVisualizationWebSocketUrl`; helper tests; production reference scan |

## CMS

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `GET /api/v1/cms/pages` | Active routed admin CMS UI | CMS/public read | High | Both | `lib/api/cms.ts#listCmsPages`; `AdminPage2.tsx`; CMS tests |
| `GET /api/v1/cms/pages/{pageKey}` | Active routed public and admin CMS UI | CMS/public read | High | Both | `lib/api/cms.ts#getCmsPageContent`; public/edit pages; CMS tests |
| `PATCH /api/v1/admin/cms/pages/{pageKey}` | Active routed admin CMS UI | CMS/admin | High | Both | `lib/api/cms.ts#updateCmsPageContent`; CMS edit forms; tests |
| `GET /api/v1/cms/assets/{assetId}` | No endpoint-specific helper or production consumer; canonical contract only | CMS/public metadata | Low | Both | No matching helper/caller in repository scan |
| `GET /api/v1/cms/assets/{assetId}/content` | Active indirect browser resource URL, not JSON helper | CMS/public binary | High | Both | `lib/cmsUtils.ts#resolveCmsAssetContentUrl`; public/CMS renderers; tests |
| `GET /api/v1/cms/{resourceName}` | Active routed public and admin CMS UI | CMS/public read | High | Both | `lib/api/cms.ts#listCmsResources`; public/admin consumers; CMS tests |
| `GET /api/v1/cms/{resourceName}/{contentId}` | Active routed public and admin CMS UI | CMS/public read | High | Both | `lib/api/cms.ts#getCmsRecord`; board/edit consumers; CMS tests |
| `GET /api/v1/admin/cms/assets` | Active routed CMS asset browser | CMS/admin asset | High | Both | `lib/api/cms.ts#listCmsAssets`; `CmsAssetBrowser.tsx`; tests |
| `POST /api/v1/admin/cms/assets/uploads` | Active routed CMS asset picker/browser and edit forms | CMS/admin asset | High | Both | `lib/api/cms.ts#uploadCmsAsset`; CMS components; tests |
| `POST /api/v1/admin/cms/assets` | Active routed CMS asset browser import | CMS/admin asset | High | Both | `lib/api/cms.ts#importCmsAsset`; `CmsAssetBrowser.tsx`; tests |
| `POST /api/v1/admin/cms/assets/batch` | Helper and tests exist, but no production importer | CMS/admin asset | Medium | Both | `lib/api/cms.ts#importCmsAssetsBatch`; CMS tests; production reference scan |
| `PATCH /api/v1/admin/cms/assets/{assetId}` | Active routed CMS asset browser | CMS/admin asset | High | Both | `lib/api/cms.ts#updateCmsAsset`; `CmsAssetBrowser.tsx`; tests |
| `DELETE /api/v1/admin/cms/assets/{assetId}` | Active routed CMS asset browser | CMS/admin asset | High | Both | `lib/api/cms.ts#deleteCmsAsset`; `CmsAssetBrowser.tsx`; tests |
| `POST /api/v1/admin/cms/{resourceName}` | Active routed CMS edit UI | CMS/admin resource | High | Both | `lib/api/cms.ts#createCmsRecord`; admin/CMS edit consumers; tests |
| `PATCH /api/v1/admin/cms/{resourceName}/{contentId}` | Active routed CMS edit UI | CMS/admin resource | High | Both | `lib/api/cms.ts#updateCmsRecord`; admin/CMS edit consumers; tests |
| `DELETE /api/v1/admin/cms/{resourceName}/{contentId}` | Active routed CMS/admin and admin-capable public UI | CMS/admin resource | High | Both | `lib/api/cms.ts#deleteCmsRecord`; board/public/admin consumers; tests |

CMS HTTP 요청은 브라우저에서 same-origin `/api/v1/...`를 사용하며 `app/api/v1/[...path]/route.ts`가 backend로 전달한다. 이 transport 동작은 위 helper의 소비 증거와 함께 있을 때만 `Active`로 판정했다. 사용자 제공 명세에 따라 resource 생성은 `201` JSON, 수정·삭제는 `200` JSON, public resource pagination은 `page=1`, `size=20`, 최대 `100`, admin asset pagination은 `page=1`, `size=100`, 최대 `500`으로 확정했다. CMS `contentId`/`assetId`는 공통 UUID 문구보다 endpoint별 integer 계약을 우선한다.

## Feedback Forms

최신 첨부 명세에 추가된 아래 12개 endpoint는 모두 현재 pfm-FE에 DTO, endpoint helper, hook, UI, 테스트가 없다. HTTP catch-all proxy가 전송할 수 있다는 사실만으로 제품 소비로 판정하지 않으며, 요청에 없는 Feedback 기능을 새로 구현하지 않는다. `kmu_cmsl`의 권한은 node monitoring 전용이 아니라 Feedback Form 작성·관리까지 포함하지만, row 수정·삭제는 역할과 무관하게 작성자 본인에게만 허용된다.

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `GET /api/v1/feedback-forms` | Reference only; no frontend helper or routed consumer | Feedback | High | None | Repository endpoint/DTO scan |
| `POST /api/v1/feedback-forms` | Reference only; `admin` 또는 `kmu_cmsl` contract | Feedback | High | None | User-supplied API specification |
| `GET /api/v1/feedback-forms/{formId}` | Reference only; no frontend helper or routed consumer | Feedback | High | None | Repository endpoint/DTO scan |
| `PATCH /api/v1/feedback-forms/{formId}` | Reference only; `admin` 또는 `kmu_cmsl` contract | Feedback | High | None | User-supplied API specification |
| `DELETE /api/v1/feedback-forms/{formId}` | Reference only; soft delete with JSON `200` response | Feedback | High | None | User-supplied API specification |
| `POST /api/v1/feedback-forms/{formId}/columns` | Reference only; no frontend helper or routed consumer | Feedback/column | High | None | Repository endpoint/DTO scan |
| `PATCH /api/v1/feedback-forms/{formId}/columns/{columnId}` | Reference only; no frontend helper or routed consumer | Feedback/column | High | None | Repository endpoint/DTO scan |
| `DELETE /api/v1/feedback-forms/{formId}/columns/{columnId}` | Reference only; soft delete | Feedback/column | High | None | User-supplied API specification |
| `GET /api/v1/feedback-forms/{formId}/rows` | Reference only; no frontend helper or routed consumer | Feedback/row | High | None | Repository endpoint/DTO scan |
| `POST /api/v1/feedback-forms/{formId}/rows` | Reference only; `admin` 또는 `kmu_cmsl` contract | Feedback/row | High | None | User-supplied API specification |
| `PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}` | Reference only; author-only mutation | Feedback/row | High | None | User-supplied API specification |
| `DELETE /api/v1/feedback-forms/{formId}/rows/{rowId}` | Reference only; author-only soft delete | Feedback/row | High | None | User-supplied API specification |

## Operational과 node monitoring

| Endpoint | Implementation/reachability | Surface | Confidence | Canonical docs coverage | Evidence |
| --- | --- | --- | --- | --- | --- |
| `GET /health` | Canonical docs only; no frontend helper, caller, or local `/health` route. Supplied contract defines public API-process liveness with `status=ok`, `services.api=up`, and `200` only | Operations | High | Both | User-supplied specification; app route inventory and endpoint scan |
| `GET /api/v1/system/health` | No endpoint-specific helper or current consumer; generic HTTP proxy only | Operations/reference | High | None | `frontend-backend-api-map.md` records removal from System tab; repository scan |
| `GET /api/v1/system/ready` | No endpoint-specific helper or current consumer; generic HTTP proxy only | Operations/reference | High | None | `frontend-backend-api-map.md` records removal from System tab; repository scan |
| `GET /api/v1/admin/nodes/count` | Active routed admin and authorized workbench UI | Node monitoring | High | Both | `lib/api/nodeMonitoring.ts`; `useNodeMonitoringQueries.ts`; node/admin tests |
| `GET /api/v1/admin/nodes/cpu-usage` | Active routed admin and authorized workbench UI | Node monitoring | High | Both | `lib/api/nodeMonitoring.ts`; `useNodeMonitoringQueries.ts`; node/admin tests |

## 98개 집합 밖에서 발견한 legacy network boundary

이 항목들은 최신 98개 backend 계약 집합 또는 canonical PFM API 집합에 포함하지 않는다.

| Boundary | 2026-07-11 reachability | Evidence |
| --- | --- | --- |
| `POST /api/chat` | `legacyAiChat.ts` helper는 있으나 이를 사용하는 `SimulationPage`가 App Router에서 import되지 않고 로컬 `/api/chat` route도 없다. 현재 제품 route에서는 도달 불가로 판정한다. | `lib/api/legacyAiChat.ts`; `components/pages/simulation/SimulationPage.tsx`; app route inventory |
| `POST {NEXT_PUBLIC_BACKEND_URL}/api/run-simulation` | legacy helper와 orphaned page component만 있다. 현재 App Router에서 도달 불가로 판정한다. | `lib/api/legacySimulation.ts`; `SimulationPage.tsx`; app route inventory |
| `WS {NEXT_PUBLIC_BACKEND_URL}/api/ws/status/{taskId}` | 위 legacy simulation 흐름과 동일하게 현재 App Router에서 도달 불가다. | `lib/api/legacySimulation.ts`; `SimulationPage.tsx`; app route inventory |
| PFM helper calls in `PFMSimulationPage.tsx` | component가 App Router에서 import되지 않는다. 같은 helper가 `/simulation2` 또는 `/cmsl20043`에서 사용되는 경우에만 위 표의 active 판정 근거로 삼았다. | `components/pages/simulation/PFMSimulationPage.tsx`; app route inventory |

## 최신 명세 안에서도 남은 확인 항목

- Job list/events는 `Request Query: 없음`이라고 쓰면서 아래 구현 규칙에서 `sync=true/false`를 설명하고 기본값을 명시하지 않는다. Frontend는 모든 실제 호출에서 sync 정책을 명시해 배포별 기본값에 의존하지 않는다.
- VTK timesteps 계약은 `0..total_timesteps-1` index 생성을 지시하지만 content/file 예시는 `timestep=10000` solver step을 사용한다. Frontend는 요청 index를 cache key로 유지하며 response timestep 의미를 임의 변환하지 않는다.
- 기본 환경변수 관리자만 이메일 미인증 상태로 보호 API를 사용할 수 있다고 명시하지만 login/me DTO에는 일반 미인증 admin과 구분할 필드가 없다. `role=admin` 전체를 frontend에서 우회시키지 않으며, backend가 논리적 `emailVerified=true`를 반환하거나 별도 exemption field를 제공하는지 확인이 필요하다.
- 보호 응답의 `X-New-Access-Token` 교체 규칙은 확인됐지만 cross-origin browser가 해당 header를 읽기 위한 `Access-Control-Expose-Headers` 설정은 명세에 없다. Frontend 저장 로직은 유지하되 배포 CORS 검증이 필요하다.
- 전역 KST 규칙과 일부 `Z` datetime 예시는 서로 다르다. Frontend는 datetime을 opaque ISO string으로 보존하고 임의 timezone 변환을 추가하지 않는다. CMS처럼 endpoint별 `+09:00` 계약이 명시된 영역만 fixture/documentation에 반영한다.

## 후속 사용 규칙

- endpoint를 canonical 계약으로 공개하거나 제거할 때는 `docs/api/endpoints.md`와 `docs/api/specification.md`를 같은 변경에서 수정하고 `node scripts/check-api-docs-consistency.mjs`를 실행한다.
- 이 감사 문서는 frontend 소비·도달성의 확인 대상 목록이다. 이번 사용자 제공 명세에서 명확히 확인된 계약은 canonical 문서와 frontend 경계에 반영했고, 명세 내부 상충이나 CORS/runtime 배포 조건은 실행 가능한 contract test 또는 backend 소유자 확인 전까지 추정 구현하지 않는다.
- `.codex/ref_docs/backend_api.md`는 사용자 관리 참고자료이므로 이 감사 과정에서 수정하지 않았다.
