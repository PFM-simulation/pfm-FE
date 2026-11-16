# Stage A frontend handoff — 2026-11-15

Goal: import external structured paper-analysis results into a simulation chat, review their exact values and sources, and explicitly use selected conditions for a source-linked input draft. Work is confined to Stage A. The external paper-analysis project is unchanged.

Implemented session-owned JSON import/list/detail, explicit condition/claim selection, normal-chat `researchSelection` transport, capability/hash/membership preflight, local failed-send context and a separate message-bound source review. Legacy reviewed Al–Fe selection and its existing parameter-evidence envelope are preserved. User acknowledgement/import status is not promoted to independent scientific verification. No frontend action automatically applies parameters or submits a solver job.

Validation on the implementation:

- Vitest: 118 files, 986 tests passed (after synchronizing upstream main `b35a8aa9`), including package structure, two material fixtures, source/selection identity, preflight failures, late account/session responses, review provenance and existing chat/evidence regressions.
- TypeScript: `tsc --noEmit --pretty false` passed.
- ESLint: zero errors; the two existing unused-variable warnings in `tests/browser/runtime-input-preview.cjs` remain.
- Next production build passed using the existing ignored environment configuration and Node 24.12.0.
- Actual component browser checks: `research-inputs.cjs` and legacy `parameter-evidence.cjs` passed at 1440×1000, 390×844 and 320×740. New checks import Al–Fe and Al–Si synthetic packages, inspect source quotes, select/send a claim, open its review, send an ordinary follow-up without inherited selection and reload the saved catalog. Legacy checks retain all 103 source-linked rows. Pointer hits and horizontal overflow passed.
- `git diff --check` passed. Common-principles and version checks are recorded with the commit gate.

Browser artifacts are `/tmp/pfm-research-inputs-browser` and `/tmp/pfm-parameter-evidence-browser`. The runners use actual components/hooks/adapters and mock only authenticated HTTP. They do not prove a deployed-site run, scientific result or solver execution. Shared API→Proxy→Worker→Agent verification and deployment belong to the parent Stage A integration gate.

An additional browser gate used actual HTTP handlers (`ChatSessionController`), `ResearchInputService`, `MysqlResearchInputRepository` and the isolated `research_stage_a` MySQL database on loopback. It passed at all three viewport sizes: Al–Fe/Al–Si imports, identical import idempotency, conflicting content rejection (409), preservation of original values and reload restoration. A direct database query confirmed exactly two immutable source rows. The 30 browser HTTP requests were not canned import responses. Artifacts: `/home/joonsimjoon/pfm-research-flow-20261115/evidence/fe-api-browser/report.json`, `mysql-rows.json` and viewport screenshots.

This extra harness uses a fresh session and the existing synthetic test account, protected by a random local bearer. Browser routing injects that test bearer and forwards to the real loopback API. It checks fixture authentication (401) and wrong-session denial (404), not production login or production ownership enforcement. No chat generation or simulation execution is exercised in this source-persistence gate. Harness code lives under the parent work area's `.runtime` and does not modify the API repository.

Frontend version: `0.6.0`. Existing public chat requests remain unchanged without a selected imported package. Deploy backend support before exposing this frontend change; the detail preflight blocks source-dependent submission to an older API instead of silently dropping the source.

Reproduce browser checks with the repository's external test dependencies:

```sh
ESBUILD_MODULE=/tmp/pfm-research-browser-deps/node_modules/esbuild \
PLAYWRIGHT_MODULE=/tmp/pfm-csv-browser-deps/node_modules/playwright \
CHROMIUM_PATH=/home/joonsimjoon/.cache/ms-playwright/chromium-1228/chrome-linux/chrome \
node tests/browser/research-inputs.cjs
```

Review found and addressed stale claim activation after changing checkboxes, nested disclosure events reloading the entire review, old-API source omission and immediate account/session visibility. The UI lists sources from the current API session and displays internal ontology IDs only inside detailed provenance; scientific conversions stay server-owned.
