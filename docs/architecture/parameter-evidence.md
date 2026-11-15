# Parameter generation evidence

The optional chat reference control selects a reviewed catalog entry explicitly. The first entry is Al–1.6 wt%Fe: DOI `10.11279/jfes.91.730` plus an archived input identified by SHA-256. This is a curated reference selection, not automatic literature discovery. Agent owns the source values and their eligibility; FE sends only the catalog identity, paper DOI and input hash.

`useReviewedReferenceSelection` scopes selection to the current account/session and normal chat composer. It clears on an accepted message, session/account change, dismissal or entering result analysis. `Simulation2Page` freezes selection before sending, forwards it through the chat adapter, and preserves local failed-send context for explicit draft restoration. A later phase-fraction question therefore uses normal chat unless the user selects the reference again. A result frame and a reviewed reference cannot be submitted together.

Completed assistant messages may contain `parameterEvidence: {status: "recorded"}`. HTTP history, immediate responses and WebSocket snapshots/updates preserve this optional receipt. Only that receipt produces the Parameter Evidence entry; citations are not inferred from answer text. The detail adapter reads owner-scoped metadata through the existing auth-aware API client and validates identity, bounds, values, source references and HTTP(S) publication URLs.

`useParameterEvidence` owns loading, retry, cancellation and request identity. Account/session changes, closing the panel and another message invalidate older reads. Reopening always rereads the server's binding. The PC panel occupies the existing parameter pane without unmounting the editor; mobile uses the existing bottom-sheet pattern. Result-analysis evidence and parameter-generation evidence are mutually exclusive. Closing restores focus. Language comes from the existing simulation language preference.

The panel separates reviewed publications from archived input sources, displays exact input literals and mapping notes, and offers name/value/source search. The displayed count is evidence coverage, not a claim that every value came from literature. In this profile only WF2's composition is adopted from the paper; cooling, grid, phases and remaining conditions come from the archived input. It does not describe the old solver run as completed or reproduced.

States are server-owned: `current` means the saved editor state matches, `stale` retains historical evidence after changes, `unavailable` hides sources and values, and `legacy` does not reconstruct missing provenance. `draft` and `saved` describe input-draft persistence, not execution or scientific validation. The panel has no apply, model-call, download or execution action.

The separate parameter-review card uses “Review the source” / “근거를 확인하세요” when its diagnostic source is `UNKNOWN`. Missing review metadata does not establish that parameter-generation evidence is absent. This neutral prompt does not infer source identity or current/stale evidence status from a chat receipt.

## Verification

`ParameterEvidenceAdapter.test.tsx` validates exact 103-value transport, source separation, authenticated read paths, unsafe URLs, malformed metadata, optional receipt handling across HTTP/WS and normal chat request compatibility. `ParameterEvidence.test.tsx` covers PC/mobile views, search and mapping, retry, stale/unavailable/legacy, editor preservation, account/session/late-response fences and explicit selection lifecycle.

`tests/browser/parameter-evidence.cjs` bundles the actual ChatPanel, source control, hooks, API adapters and evidence hosts. Playwright mocks HTTP only, verifies the first selected request and the ordinary graph follow-up, opens all 103 source-linked rows, checks WF2 mapping and stale/error/unavailable states, and captures desktop and 390/320px mobile layouts. This fixture is separate from deployed-site verification and does not call a live LLM or launch a simulation.

Mobile browser validation found that the shared touch-target pseudo-element needs a positioned button container. New evidence/source-control buttons are explicitly relative so their extended touch area stays around the button instead of covering the Sheet. The browser fixture waits for entrance animation completion, records the Sheet/composer rectangles and checks real pointer hits with no forced clicks.

Local verification on 2026-10-26: full Vitest 914/914 (109 files); final focused tests 29/29; TypeScript and production build passed using existing ignored environment configuration. Lint has no errors and two unchanged warnings in `tests/browser/runtime-input-preview.cjs`. Browser fixtures passed at 1440×1000, 390×844 and 320×740 with no horizontal overflow, visible/hittable composer controls, 103 source rows, and no reference selection on the next graph request. These are local mocked-HTTP browser checks, not a deployed-site result.

## Imported analyses

The same source control now lists session-owned imported analyses in addition to the original reviewed Al–Fe entry. Imported packages use their own `researchSelection` identity and `researchEvidence` receipt, without supplying an invented archived-input hash or claiming a reviewed-paper status. The original v1 parameter-evidence envelope and 103-row fixture remain unchanged. See [research input flow](research-inputs.md).
