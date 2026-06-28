# Refactoring Gate Decisions (2026-06-13)

This note records project-level decisions and implementation boundaries from the W12 refactoring follow-up.

## User Decisions

| Area | Decision | Project rule |
|---|---|---|
| CMS/board Track C | Approve notice domain first only. | Do not expand changes to other CMS domains without a new explicit approval. |
| Notice attachments | Approved. | `EditNoticePage` may implement upload rollback and deleted-file cleanup using Supabase storage paths. |
| Contact/env | Approved. | Public env reads may use `getRequiredPublicEnv`; secrets remain server-only. |
| Backend/session browser checks | Approved. | Run when a usable backend, session, and test account are available. |
| Legacy simulation/admin/login | Keep. | Preserve behavior and access paths while fixing lint/type issues. |
| Lint debt | Fix all. | Global lint must remain clean; no carry-forward lint bucket remains. |
| Image domain tightening | Skip. | Do not narrow `next.config` `remotePatterns` in this pass. |
| Global error/middleware policy | Skip. | Do not add global route fallback behavior in this pass. |

## Implemented Boundaries

- `lib/env.ts` centralizes required public env validation for client-safe `NEXT_PUBLIC_*` values.
- `lib/cmsUtils.ts` centralizes CMS-facing unknown-error and record helpers used by CMS/public pages.
- `components/cms/CmsImage.tsx` wraps `next/image` with `unoptimized` for existing CMS/public image URLs without changing remote domain policy.
- `lib/legacySimulationParams.ts` defines legacy simulation view/request parameter parsing so `SimulationPage` does not spread `any` payloads.
- `EditNoticePage` now rolls back newly uploaded attachments if the notice update fails, and deletes removed existing files only after a successful database update.

## Verification Baseline

The following checks were run after implementation:

- `npm.cmd run lint`
- `npx.cmd tsc --noEmit`
- `npm.cmd run build` with temporary local public env values and network access for `next/font`
- `npm.cmd run test:run`
- `npm.cmd run test:coverage`
- `npm.cmd run test:boundaries`
- `npm.cmd run test:circular`
- `npm.cmd run test:diff-check`

Backend-authenticated Playwright verification remains runtime-dependent because credentials/backend session conditions were not available in this workspace turn.
