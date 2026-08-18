# Query Policy - pfm-FE

> Date: 2026-06-13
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
| Polling | Polling queries must be single-flight, scoped by query key, and stopped for inactive resources. Job detail/list polling must preserve `{ sync: false }`. The unique active Job monitor immediately calls event polling with `{ sync: true }`, then reads detail with `{ sync: false }`, and repeats synchronously until terminal status. Terminal Job history remains independently visible in the simulation Job list. |
| Retry | Use backend `details.retryable` when available. Do not retry validation, auth, permission, conflict, caller abort, or non-idempotent mutation failures by default. Simulation job, visualization session, and future export create requests must never be blindly resent after timeout/network/502 ambiguity. |
| Mutation side effects | Mutations own invalidation/update behavior. Presenters should receive intent callbacks and must not perform cache fan-out directly. |
| Binary data | Do not keep blobs, screenshots, or downloaded file contents in React Query cache. Cache metadata only. |
| Client draft and safety-marker persistence | Recoverable user drafts and conservative create-ambiguity markers may use the dedicated PFM Zustand `sessionStorage` store. Recent file text is capped by a store-safe content limit; oversized files keep metadata only. Uncertainty markers are keyed only by backend simulation/result ids and contain no URL, token, credential, or upstream payload. They prevent duplicate POSTs across same-tab reloads but do not replace backend source-of-truth reconciliation. |

## Domain Policy

### PFM Simulation

| Resource | Freshness | Retry | Notes |
|---|---|---|---|
| Current job status/events | Live while the unique job is active | Explicit retry only for transient read errors | The monitor uses synchronous HTTP polling only: `listJobEvents(jobId, { sync: true })` before `getJob(jobId, { sync: false })`. The next submission is disabled until this Job is terminal. The cycle also refreshes result availability and parent simulation detail, preserves terminal status against stale non-terminal responses, and keeps a `stop_pending` cancellation transient until terminal confirmation. |
| Job create ambiguity | Persist marker immediately, then reconcile after timeout/network/502, including HTTP 408/504 | Never retry create automatically | POST 직전 `listSimulationJobs(simulationId, { sync: false })`의 job ID 기준선을 marker에 기록한다. 오류 뒤 기준선에 없던 새 attempt만 방금 제출한 Job으로 재조정한다. 새 `pending`/`running` attempt가 확인되면 marker를 지우고 monitor하며, `submitted`, 새 attempt 부재 또는 read 실패에서는 “제출 결과 불확실” lock을 같은 탭 reload 뒤에도 유지한다. 기존 active Job은 새 attempt로 간주하지 않는다. |
| Visualization create ambiguity | Persist marker immediately, then re-read result detail after timeout/network/502 | No resend without explicit confirmation | result별 marker를 먼저 기록한다. 기존 session/mapping을 확인할 수 없으면 “결과 불확실” 상태를 유지한다. 다음 create intent는 중복 생성 위험을 설명하는 confirmation dialog를 먼저 통과해야 하며 성공 후 marker를 지운다. |
| Job/result lists | Refresh on job submit/cancel/terminal status and explicit list refresh | Explicit retry for retryable read errors | Query keys must include `simulationId` and the cache/sync policy. A simulation may contain multiple historical Jobs but at most one `submitted`/`pending`/`running` Job. List state retains every `jobId` independently. |
| Result detail/basic files | Detail can load on selection; basic file downloads are user-triggered | Explicit retry for retryable read errors | User Result Explorer does not expose field catalog or field file lookup/download. Field candidates come from result detail and direct VTK metadata/content APIs handle visualization loading. |
| PFM draft and create-guard UX state | Version-3 dynamic manual drafts persist in `localStorage`; other UX/safety state is tab-session scoped | No API retry; local recovery and duplicate-create guard only | `usePfmParameterDraftStore` persists each edit as template/dictionary metadata plus ordered public `(parameterName, occurrence)` identities and exact `string|null` literals. A stale static raw-key or typed draft that does not satisfy this shape is discarded during hydration. Unsent chat input, the most recent small text bundle, and two id-only create uncertainty maps remain in `usePfmDraftStore` `sessionStorage`. Already-sent chat messages are not restored as drafts after downstream UI refresh failures. Cross-device correctness still requires backend durable reconciliation. |
| Direct VTK timestep metadata | Poll while VTK viewer is open | Explicit retry for retryable read errors | `listResultFieldTimesteps` supplies only the count hint. `listResultFieldTimestepLabels` uses `size=100`, `refresh=false` actual `items[].timestep` labels and never creates `0..N-1`. The first completed page publishes partial labels so current content can start before the full catalog; a later-page failure retains partial progress for the next refresh. An unchanged complete count reuses labels and a growing count resumes at the last incomplete page. Polling is skipped while hidden. |
| Direct VTK timestep content | User-configured symmetric positional window plus byte-budgeted shared warm cache | Manifest와 각 binary chunk의 retryable read를 최대 3회 재시도 | Current, buffer, supplemental-field, and Dohyen-derived loads first fetch a manifest without `includePieces`, then read `1..totalChunks` binary chunks sequentially. The adapter validates snapshot/header/range continuity, reconstructs PVTR/VTR from file byte ranges, and only then publishes the existing viewer DTO. `VtkRequestCache` keeps the whole manifest/chunk assembly under one in-flight entry so concurrent consumers do not multiply chunk chains. Each manifest/chunk request retries only errors accepted by `shouldRetryApiRequest` with 250/500/1000 ms backoff; auth, permission, validation, not-found, range, explicit non-retryable, and caller abort fail immediately. A chunk snapshot `409` discards accumulated bytes and restarts from a fresh manifest once; a Dohyen manifest `409` remains the separate lifecycle readiness contract. Browser-local window and shared byte LRU policies are unchanged and count reconstructed root/piece `size_bytes`. After final failure the selected label stays, stale scene is cleared, and there is no automatic timestep fallback. Demand navigation and background prefetch hit/miss remain separate. |
| Legacy/backend visualization metadata | Admin/legacy metadata only | Read retry only; no blind create retry | `/simulation2` default viewer does not create visualization sessions. Admin may inspect detail through API server helpers. Only `created`/`active` enables control/screenshot/close; `closing`/`closed`/`failed` is detail-only. Explicit null update is invalid. The browser must not open `viewerUrl`, create visualization WebSockets, or call Lab Server URLs directly. |

PFM hook extraction must preserve stale response guards, `sync: false` job detail/list behavior, `sync: true` active event polling behavior, and direct VTK sliding-window cache semantics.

Parameter saves never interrupt an active job. Cancellation does not imply that the parent simulation immediately returns to a writable status, so the UI must wait for an authoritative `draft`/`ready` detail before enabling a later save; it must not chain cancel and PUT or bridge them with fixed sleeps.

Lab composite and visualization export do not have a query/retry policy in this repository because their external canonical `specification.md` was not supplied and no frontend adapter exists. Do not infer endpoint keys, DTOs, or polling behavior.

### Admin

| Resource | Freshness | Retry | Notes |
|---|---|---|---|
| `authMe` | Global default | No retry for auth/permission errors | Used as an authorization gate. Do not hide unauthorized states behind retries. |
| `nodeMonitoring` | `15_000` stale/refetch interval while active | Retry only if explicitly classified retryable | `/cmsl20043` System 탭 또는 `/simulation2` 권한형 Nodes 탭이 활성일 때만 node count와 CPU usage를 조회한다. System health/readiness adapter는 UI에서 호출하지 않는다. |
| Account requests/users | Global default, invalidate after review/user mutations | No automatic retry for mutations | Query keys include list params. Review/user mutations invalidate the affected list and current account when needed. |
| Simulations/jobs/results/visualizations | Active tab and selected IDs gate queries | Read queries may use retryable policy; mutations invalidate exact affected keys | Active job queries use `getAdminActiveJobRefetchInterval`. Keep admin polling interval unchanged unless a dedicated task changes policy. |
| Result field files | User-triggered or enabled by an explicit selection | Read retry only | Avoid local copies that drift from query cache; future refactor should use enabled queries and helper keys. |

Admin refactors must introduce `buildAdminQueryKeys` before moving queries/mutations into hooks, so invalidation remains centralized.

### CMS / Board

CMS/board implementation is approval-gated. Before adding React Query or changing CMS API access:

| Requirement | Policy |
|---|---|
| Permission | Confirm CMS API auth requirements and expected admin permissions before changing fetch/mutation behavior. |
| Service boundary | Define CMS service/hook boundary before adding cache invalidation rules. |
| Media URL mutation | Attachment and image URL changes must be verified against the documented CMS API payload and test data. |
| Query freshness | Public content may use global defaults at first. Admin/editor mutations must invalidate only the affected page/list keys. |
| Retry | Do not retry non-idempotent CMS mutations automatically. |

No CMS/board file should be changed under this policy without the explicit approval gate recorded in the refactoring logs.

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
- Playwright/browser checks are required for workflows involving polling, admin deep links, or CMS media URL mutations.
