# W12 Lint Carry-Forward Ledger (2026-06-13)

> Scope: RF-TASK-083 / RF-TASK-084 / RF-TASK-089 carry-forward evidence.
> Latest command: `npm.cmd run lint` (rerun after the W12 build/coverage/route-smoke refresh).
> Result: failed with 112 problems: 72 errors and 40 warnings.
> Guard command: `npm.cmd run test:lint-carry-forward` passed. It verifies that the 112 remaining lint problems stay within the approved carry-forward paths/rules, do not exceed the recorded per-file rule counts, and do not exceed the recorded baseline totals.
> The remaining failures are unchanged in approval-gated or product-confirmation areas; no CMS/board/Contact/legacy code was modified for lint cleanup.

## Why This Is Carried Forward

The remaining lint failures are not treated as free cleanup because they sit in one of these gated areas:

- CMS/board/Supabase-backed pages and editors.
- Contact/EmailJS env usage that is explicitly split by W1 approval rules.
- Legacy simulation/admin/login surfaces whose product access path is not reconfirmed.
- Public CMS image rendering paths where `next/image` conversion depends on layout, remote-domain, and visual smoke confirmation.

Per the approved plan, these files should not be edited simply to make global lint green until the related approval or product evidence exists.

## Automated Guard

`scripts/check-lint-carry-forward.mjs` runs ESLint in JSON mode and fails if:

- a lint problem appears outside the approved carry-forward file list,
- a carry-forward file reports a rule outside the recorded rule set, or
- a carry-forward file reports more issues for a recorded rule than the per-file rule baseline, or
- the total count exceeds 112 problems, 72 errors, or 40 warnings.

This does not make global lint complete. It only prevents new non-gated lint regressions from hiding behind the documented carry-forward bucket.

## Current Failure Buckets

| Bucket | Files | Count from latest lint | Gate |
|---|---|---:|---|
| Legacy CMS admin editors | `AdminPage.tsx`, `AdminPage2.tsx` | 11 issues | Legacy `/cmsl2004` and `/cmsl20042` admin scope, Supabase mutation/storage policy. |
| Contact external integration | `ContactPage.tsx` | 1 warning | W1 RF-TASK-006 split: Contact usage replacement waits for CMS/Contact approval and deployed env confirmation. |
| CMS edit forms | `EditAlumniPage.tsx`, `EditGalleryPage.tsx`, `EditHomePageForm.tsx`, `EditIntroductionPageForm.tsx`, `EditMemberPage.tsx`, `EditNoticePage.tsx`, `EditPageContentForm.tsx`, `EditPopupPage.tsx`, `EditProjectPage.tsx`, `EditPublicationPage.tsx` | 52 issues | CMS/board approval, RLS/storage path, backup/restore path, test data, visual checks. |
| CMS board/list/public data surfaces | `GalleryBoardPage.tsx`, `GalleryListPage.tsx`, `HomePage.tsx`, `MembersPage.tsx`, `NewsPage.tsx`, `NoticeBoardPage.tsx`, `ResearchPageTemplate.tsx`, `AlumniPage.tsx`, `IntroductionPage.tsx`, `ProfessorPage.tsx`, `ProjectsPage.tsx`, `PublicationsPage.tsx` | 39 issues | CMS data shape, board route/session policy, remote image domain/layout confirmation. |
| Legacy auth/simulation surfaces | `LegacyLoginPage.tsx`, `PFMSimulationPage.tsx`, `SimulationPage.tsx` | 9 issues | Legacy product access path reconfirmation before behavior or UI cleanup. |

Total: 112 issues.

## Exact File Snapshot

| File | Errors | Warnings | Dominant rules | Disposition |
|---|---:|---:|---|---|
| `components/pages/AdminPage.tsx` | 6 | 0 | `no-explicit-any`, `prefer-const` | Legacy CMS admin, gated. |
| `components/pages/AdminPage2.tsx` | 4 | 1 | `no-explicit-any`, `no-unused-vars` | Legacy CMS admin, gated. |
| `components/ResearchPageTemplate.tsx` | 1 | 2 | `no-explicit-any`, `react-hooks/exhaustive-deps`, `no-img-element` | Supabase-backed public CMS template, gated. |
| `components/pages/ContactPage.tsx` | 0 | 1 | `no-unused-vars` | Contact/EmailJS env approval gate. |
| `components/pages/EditAlumniPage.tsx` | 1 | 0 | `no-explicit-any` | CMS edit form, gated. |
| `components/pages/EditGalleryPage.tsx` | 2 | 3 | `no-explicit-any`, `no-unused-vars`, `no-img-element` | CMS edit/storage/image scope, gated. |
| `components/pages/EditHomePageForm.tsx` | 6 | 0 | `no-explicit-any` | CMS form model/data-shape gate. |
| `components/pages/EditIntroductionPageForm.tsx` | 7 | 0 | `no-explicit-any` | CMS form model/data-shape gate. |
| `components/pages/EditMemberPage.tsx` | 1 | 1 | `no-explicit-any`, `no-img-element` | CMS storage/image scope, gated. |
| `components/pages/EditNoticePage.tsx` | 3 | 2 | `no-explicit-any`, `no-unused-vars`, `prefer-const` | RF-TASK-005 attachment rollback/storage gate. |
| `components/pages/EditPageContentForm.tsx` | 13 | 5 | `no-explicit-any`, `no-unused-vars`, `prefer-const`, `react/no-unescaped-entities` | CMS page-content form model gate. |
| `components/pages/EditPopupPage.tsx` | 4 | 0 | `no-explicit-any`, `react/no-unescaped-entities` | CMS edit form gate. |
| `components/pages/EditProjectPage.tsx` | 1 | 1 | `no-explicit-any`, `no-img-element` | CMS edit/image scope, gated. |
| `components/pages/EditPublicationPage.tsx` | 1 | 1 | `no-explicit-any`, `no-img-element` | CMS edit/image scope, gated. |
| `components/pages/GalleryBoardPage.tsx` | 1 | 0 | `no-explicit-any` | CMS board service/query gate. |
| `components/pages/GalleryListPage.tsx` | 1 | 3 | `prefer-const`, `no-unused-vars`, `no-img-element` | CMS board/list visual gate. |
| `components/pages/HomePage.tsx` | 7 | 6 | `no-explicit-any`, `no-unused-vars`, `no-img-element` | CMS home data-shape/image gate. |
| `components/pages/AlumniPage.tsx` | 3 | 1 | `no-explicit-any`, `no-unused-vars`, `react/no-unescaped-entities` | Public CMS data/layout gate. |
| `components/pages/IntroductionPage.tsx` | 2 | 0 | `no-explicit-any` | Supabase-backed public CMS page, gated. |
| `components/pages/LegacyLoginPage.tsx` | 0 | 1 | `no-unused-vars` | Legacy admin login scope gate. |
| `components/pages/MembersPage.tsx` | 0 | 2 | `no-unused-vars`, `no-img-element` | Public CMS image/layout gate. |
| `components/pages/NewsPage.tsx` | 1 | 2 | `prefer-const`, `no-unused-expressions` | Board presenter/action scope gate. |
| `components/pages/NoticeBoardPage.tsx` | 1 | 1 | `no-explicit-any`, `react-hooks/exhaustive-deps` | CMS board query/session gate. |
| `components/pages/PFMSimulationPage.tsx` | 2 | 1 | `no-explicit-any`, `no-unused-vars` | Legacy simulation gate. |
| `components/pages/ProfessorPage.tsx` | 1 | 1 | `react/no-unescaped-entities`, `no-img-element` | Public CMS image/layout gate. |
| `components/pages/ProjectsPage.tsx` | 0 | 1 | `no-img-element` | Public CMS image/layout gate. |
| `components/pages/PublicationsPage.tsx` | 0 | 2 | `no-unused-vars`, `no-img-element` | Public CMS image/layout gate. |
| `components/pages/SimulationPage.tsx` | 3 | 2 | `no-explicit-any`, `no-unused-vars`, `no-img-element` | Legacy simulation gate. |

## Next Action When Gates Open

1. CMS/board approval opens:
   - Start with DTO/view model shape work before removing `any`.
   - Keep Supabase storage upload/delete changes behind tests and backup/restore evidence.
   - Convert public CMS images only after domain allowlist and visual smoke are available.

2. Legacy product decision opens:
   - Decide keep, archive, or remove for `PFMSimulationPage`, `SimulationPage`, `LegacyLoginPage`, `AdminPage`, and `AdminPage2`.
   - If kept, add narrow parser/DTO/helpers and focused tests before broad lint cleanup.

3. Contact/env approval opens:
   - Apply `getRequiredPublicEnv` / integration config only after deployed env names are confirmed.
   - Verify submit success/failure with a test contact path.

4. Before claiming RF-TASK-083 complete:
   - Re-run `npm.cmd run lint`.
   - Re-run `npm.cmd run test:lint-carry-forward` if any lint carry-forward file or rule changes.
   - Record whether the remaining global lint count is zero or explicitly waived by an approved gate decision.
