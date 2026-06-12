# W12 Open Gates Decision Packet (2026-06-13)

> Scope: RF-TASK-084 through RF-TASK-089 closure preparation.
> Purpose: list the external approvals, runtime evidence, and product decisions required before this refactoring cycle can be fully closed.
> This document does not approve any gated work by itself.
> No application code, runtime configuration, API contract, database behavior, or CMS/board behavior changed in this pass.

## Current Closure State

| Area | Current state | Blocking gate |
|---|---|---|
| PFM/Admin/Q implementation | Implemented through the approved non-CMS waves with tests and scripted W12 route smoke recorded. | Backend-authenticated browser regression still required for full confidence. |
| CMS/board Track C | Not implemented. `npm.cmd run test:approval-gates` now guards approval-gated CMS/board/Contact/legacy component paths and App Router route wrappers against accidental staged/unstaged content diffs or untracked gated files before approval. | Explicit user approval, Supabase RLS/storage policy, backup/restore path, and test data. |
| Contact/env P0 follow-up | Helper/inventory decision recorded; Contact usage replacement not implemented. | Contact/CMS approval and deployed env name confirmation. |
| Legacy surfaces | Preserved/isolated. | Product decision: keep, archive, or remove legacy simulation/admin/login surfaces. |
| Circular import final check | Complete with local equivalent: `npm.cmd run test:circular` passed with 278 source files, 757 internal dependency edges, and 0 circular dependencies. | None. |
| Global lint/strict closure | Measured and partially cleaned. `npm.cmd run test:strict-scope` and `npm.cmd run test:strict-scope-coverage` pass for selected helpers/scripts, route smoke, approval-gated diff check, lint carry-forward guard, refactoring change group check, W12 aggregate guard, W12 full regression script, AdminPage3 container/presenter/mutation helpers, Simulation2 container/workflow/lifecycle/presenter/list/session/result files, ResultExplorer display/data helpers, PFM API adapter/client files, PFM login/reset-password and AI assistant surfaces, common error/visual UI/hooks, app chrome/root shell, Footer/language/scroll/idle helpers, introduction visual sections, config/type files, the viewer route/page, UI primitives, and the server Supabase SSR helper. W12 gate correction reverted attempted Supabase-backed public CMS cleanups, so global lint now fails 72 errors / 40 warnings in gated/product-confirmation areas, guarded by `npm.cmd run test:lint-carry-forward`. | Gated file decisions plus continued scoped strict/unused expansion. |
| Final cycle closure | Not declared. `w12-completion-audit.md` records the active-goal evidence matrix, and `w12-commit-boundary-plan.md` records a proposed split matrix. | RF-TASK-084/086/088 and the plan v2 one-task/one-commit evidence need completion or explicit deferral decisions. |

## Decisions And Gate Outcomes

| Decision ID | Needed decision | Recommended default | Unlocks | Why it matters |
|---|---|---|---|---|
| DG-001 | Approve or defer CMS/board Track C implementation. | Defer until Supabase RLS/storage/test data are available. | RF-TASK-005, 019, 020, 021, 060, 063, 064, 065, 066, 077, 086 and lint buckets for CMS edit/list/public pages. | These files touch live CMS/board data, storage delete/upload, permissions, and visual content. |
| DG-002 | Confirm Supabase storage path parsing plus backup/restore procedure for attachment rollback. | Defer code change until backup/restore path and test data are confirmed. | RF-TASK-005, RF-FINDING-036, RF-FINDING-050. | Attachment rollback can create or prevent file/DB mismatches; wrong storage path handling can affect real data. |
| DG-003 | Confirm Contact/EmailJS env names and whether Contact is part of the CMS approval gate. | Keep Contact usage replacement deferred. | RF-TASK-006, RF-FINDING-031, RF-FINDING-051. | Env helper changes should match deployed variable names and user-visible contact behavior. |
| DG-004 | Decide legacy simulation/admin/login scope: keep, archive, or remove. | Preserve/isolated until usage is confirmed. | RF-TASK-029, 080 and legacy lint buckets for `PFMSimulationPage`, `SimulationPage`, `LegacyLoginPage`, `AdminPage`, `AdminPage2`. | Broad cleanup here may be wasted if removed, or risky if still used. |
| DG-005 | Provide backend/session/browser conditions for full Playwright regression. | Run when a real backend and test account are available. | RF-TASK-084 manual gate, Simulation2 job flow, WS fallback, Admin authenticated operations, strict console/resource review, screenshot/visual checks. | Current local smoke proves route status/body, uncaught page-error absence, expected sandbox resource classification, and unexpected console/resource failure only; it does not prove authenticated workflows, backend job behavior, strict console/resource cleanliness against real external resources, or visual output. |
| DG-006 | Resolved in this pass: use a local TypeScript AST circular-import checker instead of installing `madge`. | No further user decision needed unless the project specifically requires `madge` parity. | RF-TASK-085 final W12 remeasure, RF-FINDING-060 closure. | `npm.cmd run test:circular` now checks source imports without network access and passed with 0 cycles. |
| DG-007 | Decide whether remaining lint in gated areas should be fixed now, deferred, or explicitly waived. | Defer until DG-001/DG-004 decisions; do not add broad disables. | RF-TASK-083 completion, RF-TASK-084 lint baseline, RF-TASK-089 final closure. | The remaining 112 lint issues are classified in `w12-lint-carry-forward.md` and are concentrated in gated areas. |
| DG-008 | Decide strict/unused tightening policy after latest measurement. | Continue expanding `test:strict-scope`; do not enable global strict/unused in one step. | RF-TASK-088 and RF-FINDING-038. | Latest global measurement still has 20 unused-pair diagnostics and 38 effective strict+unused diagnostics, while the expanded scoped strict gate passes. |
| DG-009 | Confirm actual external image domains before tightening `next.config` `remotePatterns`. | Keep current config until domains and visual smoke are available. | RF-TASK-081, RF-FINDING-053, public CMS image lint. | Domain allowlist changes can break CMS/public images if the real host list is incomplete. |
| DG-010 | Decide whether a global `error.tsx` / middleware guard strategy is desired. | Keep current route/page guard behavior until UX/logging policy is decided. | RF-FINDING-007, NC-006, NC-008. | Adding global route behavior can change error/fallback UX across the app. |

## Evidence Already Available

| Evidence | Current result |
|---|---|
| Typecheck | `npx.cmd tsc --noEmit` passed in W12. |
| Unit tests | `npm.cmd run test:run` passed: 41 files / 232 tests. |
| Coverage | `npm.cmd run test:coverage` passed: statements 64.71%, branches 57.94%, functions 60.52%, lines 68.07%. |
| Boundary test | `npm.cmd run test:boundaries` passed. |
| Approval-gated diff check | `npm.cmd run test:approval-gates` passed; its path-pattern self-test succeeded, and no staged/unstaged content diffs or untracked gated files were found in the approval-gated CMS/board/Contact/legacy component paths or App Router route wrappers checked by `scripts/check-approval-gated-diffs.mjs`. |
| Lint carry-forward guard | `npm.cmd run test:lint-carry-forward` passed; 112 lint problems remain within approved carry-forward paths/rules, per-file rule counts, and baseline totals. |
| Change group check | `npm.cmd run test:change-groups` passed; classifier self-test succeeded, git-add command quoting/chunking self-test succeeded, generated command chunks cover grouped paths exactly, unapproved overlapping group ownership is 0, and 181 staged/unstaged changed or untracked paths are assigned to the W12 split matrix groups. `npm.cmd run test:change-groups:list` prints the exact current manifest for review, `npm.cmd run test:change-groups:checklist` prints pre-review verification commands for each active group, `npm.cmd run test:change-groups:commands` prints reviewable PowerShell-safe `git add -- ...` pathspec chunks per group without staging anything, and `npm.cmd run test:change-groups:json` emits the same manifest/checklist data plus git-add command chunks as machine-readable JSON. |
| Circular import check | `npm.cmd run test:circular` passed: 278 source files / 757 internal dependency edges / 0 cycles. |
| Scoped strict check | `npm.cmd run test:strict-scope` passed, including the local route smoke script, approval-gated diff script, lint carry-forward script, refactoring change group script, W12 aggregate guard script, W12 full regression script, selected AdminPage3 container/presenter helpers, Simulation2 container/list/session/result helpers, ResultExplorer helpers, PFM API adapter/client files, PFM login/reset-password and AI assistant surfaces, common error UI, mobile/toast/idle hooks, `MemberDetailModal`, `ImageCarousel`, `ResearchHighlightsSlider`, `ProjectCard`, `ScrollAnimation`, `ScrollingFocusSection`, introduction visual sections, app chrome/root shell, Footer/language/scroll helpers, config/type files, viewer route/page, selected UI primitives, and the server Supabase SSR helper. |
| Strict-scope coverage check | `npm.cmd run test:strict-scope-coverage` passed; 141 changed non-gated code/config paths were verified inside the 231-file scoped strict TypeScript program while approval-gated paths stayed excluded. |
| W12 full regression bundle | `npm.cmd run test:w12-full` passed; root typecheck, full vitest, coverage, PFM boundary check, production build with dummy public Supabase env fallbacks, and W12 guards, including the change-group checklist, git-add command manifest, JSON manifest, diff hygiene, and strict-scope coverage guards, all completed. |
| Build | `npm.cmd run build` passed with temporary local public Supabase env values. |
| Local route smoke | `npm.cmd run test:route-smoke` passed for core public/PFM/Admin route status/body checks, Admin NaN-safe URL, uncaught page-error detection, expected sandbox resource classifier self-test, expected sandbox resource classification, and unexpected console/resource failure listed in `w12-convergence-log.md`. Recent local runs recorded 0 uncaught page errors, 0 unexpected console/resource issues, 29-30 expected resource-load console messages, and 29-30 expected sandbox resource issues. |
| Diff hygiene check | `npm.cmd run test:diff-check` passed; `git diff --check` is now part of the scripted W12 aggregate guard instead of a manual-only final checklist item. |
| W12 aggregate guard | `npm.cmd run test:w12-guards` passed; it runs approval gates, lint carry-forward, change groups, change-group checklist, change-group JSON manifest, change-group git-add command manifest, diff hygiene, circular import, strict scope, strict-scope coverage, and route smoke in sequence. |
| Lint | `npm.cmd run lint` failed: 72 errors / 40 warnings; classified in `w12-lint-carry-forward.md`. |
| RF-FINDING disposition | RF-FINDING-001 through 061 snapshot exists in `w12-disposition-snapshot.md`. |
| Needs-confirmation disposition | NC-001 through NC-030 snapshot exists in `w12-needs-confirmation-snapshot.md`. |
| Active-goal completion audit | Requirement-by-requirement matrix exists in `w12-completion-audit.md`; conclusion remains not complete. |

## Recommended Next Move

For the safest continuation, resolve decisions in this order:

1. DG-005: run backend-authenticated browser regression when credentials/environment are available.
2. DG-001/DG-002/DG-003: decide whether CMS/board/Contact work is in scope.
3. DG-004: decide legacy keep/archive/remove.
4. DG-007/DG-008/DG-009/DG-010: close lint, strict, image-domain, and route fallback policy.

Until those decisions are made and the commit-boundary requirement is either evidenced or explicitly waived, final cycle closure should remain open and the goal should not be marked complete.

The current commit split reference is `w12-commit-boundary-plan.md`; it is a planning artifact only, not proof that the existing working tree already satisfies one-task/one-commit rollback boundaries. Use `npm.cmd run test:change-groups:list` to inspect the current file-level split manifest, `npm.cmd run test:change-groups:checklist` to inspect the per-group verification commands, `npm.cmd run test:change-groups:commands` to print reviewable `git add -- ...` chunks for manual commit slicing, and `npm.cmd run test:change-groups:json` when tooling or review capture needs the same paths, checklists, and git-add command chunks in machine-readable form before review or manual commit slicing.
