# Refactoring Gate Decisions (2026-06-13)

> Document status: Historical W12 decision record. CMS/board 순증 변경 gate는 별도의 superseding approval이 기록되기 전까지 현재 정책과 정적 guard에서 계속 적용된다.

This note records project-level decisions and implementation boundaries from the W12 refactoring follow-up.

## User Decisions

| Area | Decision | Project rule |
|---|---|---|
| CMS/board Track C | Approve notice domain first only. | Do not expand changes to other CMS domains without a new explicit approval. |
| Notice attachments | Approved. | `EditNoticePage` manages attachment URL metadata through the CMS API payload. |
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
- `EditNoticePage` now updates attachment metadata only through the documented CMS API payload; file transfer remains outside the frontend contract until an upload endpoint is documented.

## Narrow Maintenance Decision (2026-07-11)

- 현재 사용자의 API 명세 기반 실패 수정 요청은 기존 Home public CMS read의 rejection을 화면 error/retry 상태로 종료하고, backend가 없는 local route smoke에서 명세 형태의 read-only fixture를 사용하며, 기존 CMS adapter의 timestamp 필수성과 양의 정수 ID path 검증을 확정 계약대로 좁히는 범위로 승인한다.
- 이 결정은 2026-06-13 CMS/board 순증 gate를 supersede하지 않는다. Feedback Form UI, 새 CMS endpoint/helper/query/mutation, request payload, media 저장 정책 변경은 승인 범위 밖이다.
- `scripts/check-approval-gated-diffs.mjs`는 승인된 `HomePage.tsx`, `HomePage.test.tsx`, `lib/api/cms.ts`, `lib/api/cms.test.ts`의 SHA-256만 일회성으로 허용한다. 해당 변경이 commit되면 후속 Home/CMS 변경은 기존 gate에 다시 걸린다.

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
