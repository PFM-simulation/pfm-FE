# Stage B frontend handoff — 2026-11-16

Goal: explicitly apply one immutable source-linked draft, inspect its original-composition/TDB thermodynamic review, then use existing execution preparation and a separate Start action. Stage A PR #516 remains frozen; this branch builds on its `3d3afc2` commit. Paper-analysis code and production data are outside this change.

Implemented message-bound apply status/action, lost-response/read reconciliation, source-envelope refresh on current-state changes, canonical editor adoption, stale overwrite blocking, distinct preparation/Start, optional historical equilibrium-review chat descriptor, preserved HTTP/WebSocket/history review receipts and source-bound result details. Review conditions are explicit adjustable assumptions. No source claim is promoted to scientific verification and no apply/review action automatically starts a simulation.

Frontend checks and actual integration gates:

- Full Vitest suite: 121 files, 1017 tests passed, including reopened-panel recovery, stale/account/state fences and valid prepared idempotent responses.
- Production build and TypeScript passed; targeted ESLint zero errors.
- Built `/simulation2` browser matrix at 1366×900, 390×900 and 320×900: fifteen cases passed across normal flow, stale historical review, close-during-apply recovery, prior TDB override reset and failed review preflight with exact descriptor restoration. Actual page/hooks/adapters; only HTTP/WebSocket transport uses synthetic fixtures. Exact draft apply updates the visible editor, double-click sends one application, equilibrium request preserves original hash/explicit conditions, reload restores reviews, preparation creates zero Jobs, and only explicit Start creates one fixture Job. Stale drafts allow historical review while preserving changed input and creating zero applications/preparations/Jobs. Open evidence refreshes after authoritative changes. Closing and reopening during a committed apply recovers the exact saved values by GET with no duplicate POST.
- Artifact folders: `/tmp/pfm-fe-research-draft`, `/tmp/pfm-fe-research-tdb-reset`, `/tmp/pfm-fe-research-retry`; runner `tests/browser/research-draft.cjs`.
- The real Agent result at parent `evidence/stage-b-alfe-agent-result.json` passed the FE parser: completed original-draft review, 9 real thermodynamic records, 4 findings, correct mass composition and PH identities. This parser check does not independently validate numerical physics.

The page browser gate is not a deployed account test or a solver run. Real API/MySQL/consumer transport and numerical engine checks are coordinated by the parent integration gate. FE commit/PR and deployment status must be recorded separately; no automatic FE merge or production deployment is performed.

Reproduce the built-page browser check after `npm run build` and starting localhost with `next start`:

```sh
PFM_FE_URL=http://127.0.0.1:39336 \
PLAYWRIGHT_MODULE=/tmp/pfm-csv-browser-deps/node_modules/playwright \
CHROMIUM_PATH=/home/joonsimjoon/.cache/ms-playwright/chromium-1228/chrome-linux/chrome \
node tests/browser/research-draft.cjs
```

Actual local integration findings:

- Built FE connected to the actual isolated API on localhost:18075, real MySQL `research_stage_a_deploy`, durable consumer, Worker/Proxy/Agent and pinned Lab TDB. HTTP/WebSocket address routing is the only browser transport adaptation; auth, catalogs, source data and mutations are not canned responses. The isolated bootstrap account was provisioned with its email-verification timestamp for the existing frontend auth gate. Actual login-issued credentials were reused. The imported paper package is an explicitly labelled synthetic test fixture, not a claim of published scientific provenance. The API processing, saved inputs, Lab preflight and numerical calculation are real. No production account or database was modified.
- Actual application populated 111 values within 714 canonical dictionary fields, retained 13 explicit review-required suggestions, and kept `isExecutable=false` / preparation unprepared. The UI showed the values in the parameter editor. Original-draft review rendered the real nine-point equilibrium result and authenticated PNG, Al/Fe bulk mass fractions 0.984/0.016, saved PH identities and pinned TDB.
- Explicit preparation reached the real Lab and returned 422 because the pinned solver revision required compatibility review. The UI preserved the unprepared state. Sanitized request/response and screenshot are in parent `evidence/fe-stage-b-api-browser/preflight-rejection.json` and `pc-real-failure.png`. This initial failure is retained as evidence of the technical gate; the successful rerun is recorded below.
- Subsequent actual PC/mobile saved-state and historical-review display completed, but the strict integration run found intermittent API 500 responses under concurrent initial reads. Parent investigation identified immediate MySQL pool exhaustion at 10 connections; the parent API applied a bounded acquisition-wait fix, and then completed the verified Lab compatibility update. Artifacts retain the failures under `evidence/fe-stage-b-api-browser/restoration/`.
- No solver Job was submitted. The real browser harness rejects Job POSTs. Deployment and actual solver execution are separate from these local integration checks.

After the API pool acquisition fix, the actual authenticated restoration gate passed at 1366, 390 and 320 px. Each viewport made 62 actual HTTP requests (186 total), with zero server 500 responses and zero mutation calls. Saved canonical parameters, source evidence, existing thermodynamic results and reload restoration all remained consistent. Report and screenshots: parent `evidence/fe-stage-b-api-browser/restoration-pool-fix/`. The initial failure artifacts are retained separately. No solver submission is inferred from these successful read/display checks.

After the verified Lab compatibility update, a preparation-only browser rerun passed against the same original applied draft. One explicit execution-preparation POST returned HTTP 200, `state=prepared`, `isExecutable=true`, the unchanged saved snapshot fingerprint, and `Al2022_GIGA_pycalphad.TXT`. Reload continued to identify the exact original source draft as applied. The run made 76 real HTTP requests with no failed status, including two input-preview POSTs, and made no application, equilibrium-review or Job request. Report, response and screenshots: parent `evidence/fe-stage-b-api-browser/preparation-final/`. This validates technical preparation, not a physical result or a solver run.

Frontend version 0.7.0. The Stage B PR is stacked on Stage A #516; merge Stage A first and retarget Stage B to `dev`. FE deployment awaits normal repository review/merge and Vercel permissions. No automatic merge or deployed-website validation is claimed.
