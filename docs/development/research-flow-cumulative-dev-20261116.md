# Research flow cumulative integration — 2026-11-16

This PR collects the source-import, original-draft review/application and literature-comparison work from #516, #517 and #518 into one branch targeting `dev`. It supersedes those three PRs. Existing published branches were not rebased or force-pushed.

## Merge and preservation

- Research head: `e8882cc421493a24879ebc411d430173649a4bf6` (Stage C, includes A/B).
- Incoming dev: `998a33205e2283362972b99bf3075bbdd8953ffd` (#519 feedback user tags and email notification workflow; implementation `6596a817`, source-hash correction `490e340d`).
- Application and test code merged without conflicts. Six append-only documentation conflicts in API endpoints/specification and architecture component/directory/flow/state retain both research and feedback sections.
- `ver.txt` stays `0.8.0`, preserving the already-reviewed research release above dev `0.6.1`. The release rule does not require another bump for branch synchronization without a new feature. Version checks use the actual PR base `origin/dev`.
- The unmerged A/B/C principle receipts are archived byte-for-byte under `docs/development/reviews/research-stages-abc/`, with original commit identities and SHA-256 sums. A new cumulative assessment covers the entire dev-relative diff; the checker and policy are unchanged. Assessments already on dev remain untouched.
- Incoming feedback components, adapter and tests are byte-identical to the incoming dev versions. Research application/test source remains byte-identical to Stage C. The integration adds no UI behavior or API contract.

## Features in the cumulative diff

1. Import immutable external paper-analysis JSON, review sources/cases/claims, select values and send a source-aware draft request. Imported user review remains distinct from scientific verification.
2. Review the exact frozen draft with its pinned TDB, explicitly apply that draft without running, and use existing preparation/run gates separately. Current and historic source identities are preserved.
3. Store original literature PNGs and captured VTK appearance with source metadata, field/version/camera pins, display-only crop/rotation/zoom and conflict-safe reopening. Images and rP2 masks remain distinct from quantitative measurements.
4. Display source-verified phase-field lattice means separately from dominant-phase label occupancy, including raw numerical values and original evidence identities.
5. Existing normal result chat can display the Stage D backend's bounded Al–Fe candidate proposal and its evidence, restore it and explicitly apply one candidate. This needed no further FE implementation.

## Validation

- Full suite: **1,068 tests / 127 files passed**, including incoming feedback mention tests.
- Production build and TypeScript validation passed. ESLint: zero errors, two pre-existing warnings in `tests/browser/runtime-input-preview.cjs`.
- Incoming feedback board browser suite passed at **320, 390, 768, 1440 and 1920 px** using actual components/adapters with in-memory HTTP fixtures. No notification email was sent.
- Actual cumulative-build smoke uses PC **1366 px** and mobile **390/320 px**, local production FE routed to the real authenticated isolated API/MySQL on port 18075. It restores the latest Al–Fe candidate table and source evidence, verifies the editor's `Cooling rate: -7.5D+00`, and restores the saved literature image pair with 90° rotation and 1.5 zoom. All 158 actual HTTP calls succeeded. It sends no LLM, application, preparation, image mutation or Job request. Ordinary view-state persistence is retained.
- Earlier end-to-end Stage D validation generated the candidate from the real original iPH1 final output 2 at `0.600003698975775 s`. The backend used verified lattice mean `0.0155407578125` for FCC_A1, target `0.03` and gap `0.0144592421875`. Two bounded COOLRATE candidates remained explicitly unverified sensitivity proposals. Explicit candidate 1 application restored `-7.5D+00` idempotently because the API integration test had already applied it. The old Job object, Job list and original results were unchanged.
- Source-stage test scopes and earlier real Lab/120B validations remain documented in the A/B/C handoffs. The tiny solver case verifies service behavior and provenance, not independent material-model accuracy. Local routing is not a claim of production-account or deployed-site testing.

A first cumulative smoke attempt encountered an expired isolated credential after browser token rotation; the harness's separate API reader retained the old token. Fresh isolated login and propagation of subsequent refresh results corrected the harness. This did not change FE source or bypass authentication.

Evidence under the shared work root `evidence/`: `fe-integration-test.log`, `fe-integration-build.log`, `fe-integration-lint.log`, `fe-integration-feedback-browser.log`, `fe-cumulative-api-browser/final/report.json`, and `fe-stage-d-live-browser/report.json` plus its editor screenshots. Tokens remain only in owner-readable runtime files and are not committed.

## Dependencies and delivery

- API [#307](https://github.com/PFM-simulation/pfm-api-server/pull/307), cumulative A–D including incoming feedback support.
- Agent [#80](https://github.com/PFM-simulation/pfm-agent/pull/80).
- Worker [#142](https://github.com/PFM-simulation/pfm-llm-worker/pull/142).
- Proxy [#16](https://github.com/PFM-simulation/pfm-llm-proxy/pull/16).
- Lab [#23](https://github.com/PFM-simulation/pfm-lab-server/pull/23).

The cumulative FE PR targets dev. No automatic merge, main promotion or production deployment is performed; FE review/deployment approval remains with the team.
