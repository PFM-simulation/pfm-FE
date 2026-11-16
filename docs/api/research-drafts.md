# Source draft application and thermodynamic review

These optional routes extend Stage A source import. Ordinary chat, legacy reviewed references and existing execution preparation remain compatible. Deploy the API/Agent/Worker/Proxy Stage B support before exposing these controls.

| Route | Purpose |
| --- | --- |
| `GET /api/v1/chat-sessions/{sessionId}/messages/{messageId}/research-draft` | Read the immutable proposal’s relation to the current saved input. |
| `POST .../research-draft/application` | Apply the selected stored proposal; never prepare execution or submit a Job. |
| `POST /api/v1/chat-sessions/{sessionId}/messages` with `researchDraftReview` | Request asynchronous read-only equilibrium review of that original proposal. |
| `GET .../messages/{reviewMessageId}/research-draft-review` | Read the bound thermodynamic result accompanying an assistant response. |

Draft GET returns `status: available | stale | applied | not_available` and optional nullable `simulationId`, `parameterSnapshotSha256`, `expectedStateSha256`, `runtimeReleaseId`, `appliedSnapshotFingerprint`, `inputTemplate`, `inputTemplateVersion`, `parameterDictionaryVersion`, `tdbFile`. `available` requires a source snapshot, expected state and runtime binding. `applied` requires an exact server application marker and current execution snapshot fingerprint. A refreshed stale state never authorizes overwriting it. Legacy unpinned drafts are unavailable for application.

Application body has exactly `parameterSnapshotSha256` and `expectedStateSha256`. Values are not reconstructed from assistant text or resent from the editor. The response is the existing `SimulationResponseDto`: a fresh apply is unprepared and requires the separate execution-preparation workflow. An idempotent repeat after later preparation or a Job may legitimately return prepared/executable/running/completed state; the UI never interprets that as proof that no previous run occurred. HTTP 409 preserves the current input. Unknown/lost write responses are reconciled by GET; the client never automatically repeats POST.

`researchDraftReview` contains `messageId`, `parameterSnapshotSha256`, `temperatureMinK`, `temperatureMaxK`, `temperaturePoints` (integer 2–121), optional `pressurePa`. Temperature must be an increasing positive range up to 20000 K; pressure must be positive and at most 1e11 Pa. This descriptor is mutually exclusive with `resultContext`, `referenceSelection` and `researchSelection`. Before submitting, FE reads the draft route to verify capability and exact identity, so older APIs cannot silently route the request as ordinary generation. A stale proposal may be reviewed as a historical original; it remains unavailable for apply.

Assistant metadata optionally includes `researchDraftReview: {status: "recorded"}`. History, POST and WebSocket adapters preserve it only on completed assistant messages. Review detail returns `{status: "available" | "not_available", review: result | null}`. Result schema `pfm.research_draft_review_result.v1` binds session, original message, simulation, source package/content hash, parameter snapshot and runtime release. It includes status, `read_only: true`, runtime identities, input summary, findings, exact numeric thermodynamic report/hash and limitations. Chart PNGs use existing authenticated chat-image delivery. FE does not recalculate scientific fractions or infer provenance from prose.

The result distinguishes input bulk mass fractions from equilibrium molar phase fractions. Cooling rate, spatial gradient and mesh values describe the frozen simulation draft; the equilibrium scan does not establish kinetics, growth direction, nucleation or morphology. UI range/point/pressure defaults are explicitly adjustable review assumptions, never labelled paper values.
