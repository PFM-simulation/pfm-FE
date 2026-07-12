# Query Policy - pfm-FE

> Established: 2026-06-13
> Last reviewed: 2026-07-11
> Status: Current. CMS/board 순증 변경 gate는 명시적 superseding approval과 정적 guard 갱신 전까지 유지한다.
> Scope: React Query and server-state policy for PFM simulation, Admin, and CMS/board areas.

## Baseline

`app/providers.tsx` currently creates one `QueryClient` with these global query defaults:

| Option | Current value | Policy |
|---|---:|---|
| `staleTime` | `30_000` | Keep as the global default. Override per query when freshness is domain-specific. |
| `refetchOnWindowFocus` | `false` | Keep globally disabled. Enable per query only with a documented product reason. |
| `retry` | TanStack default | Do not change globally during refactoring. Use explicit per-query retry policy for sensitive API calls. |
| `gcTime` | TanStack default | Do not change globally during refactoring. Use per-query values only when cache lifetime is part of the domain behavior. |

Global defaults must not be changed as a side effect of a feature refactor. Any global change requires a dedicated task, regression notes, and approval from both the PFM/Admin and CMS/board tracks.

## General Rules

| Area | Rule |
|---|---|
| Query keys | Build keys through a feature helper. Do not mix literal keys and helper keys for the same resource family. Include every request-affecting parameter in the key. |
| API boundaries | UI code calls `lib/api/*` helpers. UI code must not assemble backend endpoint strings. |
| DTO boundaries | Query data keeps API DTO/wire shape at the API boundary. View models are derived in hooks or presenter mappers, not mixed into DTO types. |
| `enabled` | Queries that require IDs, auth, active tabs, or explicit user actions must be disabled until those conditions are true. |
| Polling | Polling queries must be single-flight, scoped by query key, and stopped for inactive resources. Job detail/list polling must preserve `{ sync: false }`. Current user job event polling uses `{ sync: true }` so the backend can synchronize Lab status before returning events. |
| Retry | Use backend `details.retryable` when available. Do not retry validation, auth, permission, conflict, caller abort, or non-idempotent mutation failures by default. |
| Mutation side effects | Mutations own invalidation/update behavior. Presenters should receive intent callbacks and must not perform cache fan-out directly. |
| Binary data | Do not keep blobs, screenshots, or downloaded file contents in React Query cache. Cache metadata only. |
| Client draft persistence | Recoverable user drafts may use the dedicated PFM Zustand `sessionStorage` store. Recent file text is capped by a store-safe content limit; oversized files keep metadata only. Do not move backend source-of-truth state, query cache data, auth tokens, direct VTK content, or binary files into Zustand. |

## Domain Policy

### PFM Simulation

| Resource | Freshness | Retry | Notes |
|---|---|---|---|
| Active job status/events | Live while job is active | Explicit retry only for transient network/5xx/timeout errors | Prefer job monitor WebSocket. Polling fallback calls `listJobEvents(jobId, { sync: true })` before `getJob(jobId, { sync: false })` so Lab status changes are synchronized before the cache-only detail read. Both requests use a per-request transport timeout so single-flight polling cannot remain blocked indefinitely. Consecutive `getJob` failures show an inline retry notice after 3 failures. |
| Job/result lists | Refresh on job submit/cancel/terminal status and explicit list refresh | Explicit retry for retryable read errors | Query keys must include `simulationId` and the cache/sync policy. |
| Result detail/basic files | Detail can load on selection; basic file downloads are user-triggered | Explicit retry for retryable read errors | User Result Explorer does not expose field catalog or field file lookup/download. Field candidates come from result detail and direct VTK metadata/content APIs handle visualization loading. |
| PFM draft UX state | Session-scoped while the browser tab/session is alive | No API retry; local recovery only | Unsent chat input, editable parameter drafts, raw extra parameter inputs, and the most recent small text-based simulation file bundle are persisted through `usePfmDraftStore`. Already-sent chat messages are not restored as drafts after downstream UI refresh failures. This store is not a replacement for backend state or React Query server-state policy. |
| Direct VTK timestep metadata | Poll while VTK viewer is open | Explicit retry for retryable read errors | `listResultFieldTimesteps(resultId, fieldName)` is polled about every 10 seconds and skipped while the tab is hidden. Periodic polling is a silent background refresh and must not show the VTK loading overlay. It is the only periodic visualization request. |
| Direct VTK timestep content | Sliding window around current timestep | Do not immediately loop retry failed content | `getResultFieldTimestepContent(..., { includePieces: true })` loads uncached current-window timesteps with current content first. When the user changes timestep, new buffer prefetch pauses, previous current in-flight requests are demoted to buffer priority, an existing in-flight request for the selected timestep is reused as current, and buffer requests are aborted only when the current request needs an in-flight slot. Completed buffer responses may be retained while they fit the current window or retained cache budget. Surrounding buffer timesteps are requested only after `VtkResultViewer` has rendered the current content. Slider drag commits are debounced so intermediate values do not all hit the backend. |
| Legacy/backend visualization metadata | Admin/legacy metadata only | Explicit retry for retryable read errors | `/simulation2` default viewer does not create visualization sessions. Admin may inspect visualization metadata through API server helpers, but the browser must not open `viewerUrl`, create visualization WebSockets, or call Lab Server URLs directly. |

PFM hook extraction must preserve stale response guards, `sync: false` job detail/list behavior, `sync: true` active event polling behavior, and direct VTK sliding-window cache semantics.

Parameter saves that interrupt an active job must continue only after cancellation is confirmed with `status=cancelled`. A `stop_pending` response keeps monitoring active and blocks the parameter mutation until a terminal job state is observed. Do not use fixed sleeps to bridge cancel/update sequencing; propagate cancellation failure and keep the existing workflow state visible.

### Admin

| Resource | Freshness | Retry | Notes |
|---|---|---|---|
| `authMe` | Global default | No retry for auth/permission errors | Used as an authorization gate. Do not hide unauthorized states behind retries. |
| `nodeMonitoring` | `15_000` stale/refetch interval while active | Retry only if explicitly classified retryable | Admin System 탭과 `/simulation2` 권한형 Nodes 탭이 활성일 때만 node count와 CPU usage를 조회한다. Health/ready polling은 Admin System 탭에서 사용하지 않는다. |
| Account requests/users | Global default, invalidate after review/user mutations | No automatic retry for mutations | Query keys include list params. Review/user mutations invalidate the affected list and current account when needed. |
| Simulations/jobs/results/visualizations | Active tab and selected IDs gate queries | Read queries may use retryable policy; mutations invalidate exact affected keys | Active job queries use `getAdminActiveJobRefetchInterval`. Keep admin polling interval unchanged unless a dedicated task changes policy. |
| Result field files | User-triggered or enabled by an explicit selection | Read retry only | Avoid local copies that drift from query cache; future refactor should use enabled queries and helper keys. |

Admin refactors must introduce `buildAdminQueryKeys` before moving queries/mutations into hooks, so invalidation remains centralized.

### CMS / Board

CMS/board implementation expansion is approval-gated. Before adding React Query, adding an endpoint/helper, changing request payloads, or changing CMS cache/mutation behavior:

이 gate는 기존에 구현된 CMS 동작을 소급해 제거하기 위한 규칙이 아니라 새로운 CMS/board 변경을 통제하기 위한 규칙이다. 이후 확장 구현이 공식 승인된 것으로 확인되면 새 날짜의 결정 기록, 이 문서, `scripts/check-approval-gated-diffs.mjs`를 같은 변경에서 갱신한다.

2026-07-11 사용자의 API 명세 기반 실패 수정 요청은 `HomePage`의 기존 public CMS read에 오류/재시도 상태와 회귀 테스트를 추가하고, local route smoke에 contract-shaped read fixture를 두며, 기존 `lib/api/cms.ts` DTO의 timestamp 필수성과 CMS 양의 정수 ID 검증을 명세대로 좁히는 유지보수 범위로 승인되었다. 새 CMS endpoint, query, mutation, payload field, 저장 정책은 추가하지 않는다. 정적 guard는 승인된 `HomePage`, Home 회귀 테스트, CMS adapter, CMS contract test만 SHA-256 fingerprint로 일회성 허용하며 commit 뒤의 후속 변경은 다시 차단한다.

| Requirement | Policy |
|---|---|
| Permission | Confirm CMS API auth requirements and expected admin permissions before changing fetch/mutation behavior. |
| Service boundary | Define CMS service/hook boundary before adding cache invalidation rules. |
| Media URL mutation | Attachment and image URL changes must be verified against the documented CMS API payload and test data. |
| Query freshness | Public content may use global defaults at first. Admin/editor mutations must invalidate only the affected page/list keys. |
| Retry | Do not retry non-idempotent CMS mutations automatically. |

CMS/board 순증 또는 API 접근 변경은 refactoring log에 명시적 승인이 기록되지 않으면 수행하지 않는다. 기존 접근의 오류 경계·테스트 fixture 같은 유지보수 예외도 날짜, 범위, 정적 guard의 일회성 허용 근거를 함께 기록해야 한다.

## Future Hook Defaults

When a hook is introduced, set policy at the hook boundary:

| Hook family | Required policy fields |
|---|---|
| `useSimulationJobResults` | `queryKey`, `enabled`, `sync: false`, active job refetch interval, stale response protection. |
| `useResultDetail` | `queryKey`, `enabled`, selected result id, explicit retry policy. |
| `useChatSessions` | search/page params in key, mutation-specific invalidation, action-specific pending state. |
| Admin query hooks | `buildAdminQueryKeys` only, `enabled` by auth/tab/selection, exact invalidation after mutations. |

## Verification

- `npm run test:run` must pass after query/hook changes.
- `npm run test:coverage` must not regress for guard/parser coverage gates.
- `npm run test:boundaries` must keep UI-to-API boundaries intact.
- Playwright/browser checks are required for workflows involving polling, WebSocket fallback, admin deep links, or CMS media URL mutations.
