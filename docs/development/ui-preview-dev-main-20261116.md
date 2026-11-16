# UI thumbnail and Lab Meeting release — 2026-11-16

## Authorization and merge scope

The user explicitly approved sequential dev then main merges after all local work was committed.
The three local feature commits are `1b679e83`, `2c56f58a`, and `de62e248`.
Their base is current main `676d40c6ed6b97819b3402cc8ad6e57beaba3127`.
Integration branch `integration/ui-preview-dev-main-20261116` preserves them and merges existing
dev `c247ac5919aef019693523a96ffea9cc2104d33d`, including its already merged research workflow.

Existing dev is version 0.8.0. This compatible UI release uses **0.8.1**, above both dev and main.
Application and test source merged without conflicts. Five architecture documents had independent
introductory additions; both sections were retained. The sixth conflict was the version file.
Incoming research application source is unchanged relative to dev.

## Included UI behavior

- Public pages use generated responsive thumbnails while preserving original CMS/edit/download identities.
- Lab Meeting PDF/PPTX presentation opens in a separate authenticated browser window/tab on PC and mobile.
- Existing slide navigation, private PDF lifecycle, keyboard and swipe behavior remain available.
- Existing dev research import, frozen draft review and literature comparison are retained.

## Principle review records

The two local UI review receipts were not on dev. Their exact bytes from `de62e248` are archived under
`docs/development/reviews/ui-preview-20261116/` with SHA-256 sums. The new dev-relative review is
`policies/assessments/ui-preview-dev-release-20261116.json`. Assessments already present on dev remain
unchanged. The checker and policy are unchanged.

## Verification

- Integrated full suite: **1,083 tests / 130 files passed**.
- Production Next build passed, including type validation and 29 static pages; the independent preview route is dynamic.
- ESLint for all dev-relative changed TypeScript/JavaScript files passed without warnings or errors.
- Earlier UI checks: 16 public routes at 390px and 1440px, plus introduction canvas rendering.
- Earlier Lab Meeting browser checks: actual Next pages with synthetic authenticated API and two-page PDF,
  at 390px and 1440px; session inheritance, independent preview, reload, close, keyboard/swipe and anonymous redirect passed.
- Browser checks use fixtures or public reads. They do not claim authenticated production-content validation.

Actual push, PR merge and deployment status is determined from the remote PR/check/deployment records.

## Main promotion

Dev PR [#522](https://github.com/PFM-simulation/pfm-FE/pull/522) passed Vercel and merged at
`8cead7b08e2bd52eae1a29956003162211d2eecf`. Main promotion branch
`release/ui-preview-main-20261116` starts from that exact dev commit. It preserves all runtime
source, tests, assets and version 0.8.1 without modification. Only review records and their
documentation differ from dev, allowing a new review of the entire main-relative change.
The two dev-stage receipts are preserved byte-for-byte under `reviews/main-promotion-20261116/`.
No historical receipt already on main, policy or checker is changed. Main PR checks and the
post-merge deployment are verified separately from the earlier dev preview deployment.
