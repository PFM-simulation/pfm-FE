# Research input API contract

All routes require the current PFM bearer authentication and session ownership, use `cache: no-store`, accept AbortSignal and use the standard API client's 60-second timeout. Path IDs are encoded. Session/message access uses the API's standard ownership behavior. The frontend stores no source documents in persistent browser storage.

## Import, list and detail

`POST /api/v1/chat-sessions/{sessionId}/research-inputs` takes an `application/json` package, at most 128 KiB. Path `sessionId` is required; no query parameters. The body has these required fields, with no null fields:

| Field | Type / limits | Meaning |
| --- | --- | --- |
| `schema_version` | literal `pfm.research_evidence.v1` | Input schema |
| `analysis_id`, `analysis_version` | nonempty strings ≤128 | Immutable analysis identity/version |
| `sources` | 1–32 source objects | Original source identities |
| `cases` | 1–32 case objects | Separate material/process conditions |
| `claims` | 1–256 claim objects | Extracted literal values and locations |

Source: required `source_id` (string ≤128), `title` (≤512); optional `doi` (≤256), `url` (HTTP(S), no credentials, ≤2048), `document_sha256` (64 lowercase hex). At least one DOI/URL/document hash is required by the server. Case: required `case_id` (≤128), `material_system` (≤64), `phenomenon` (≤128), `label` (≤512), `condition_summary` (≤2048). IDs must be unique; claims must reference existing sources and cases.

Claim: required `claim_id`, `source_id`, `case_id`, `parameter_id` (strings ≤128), `raw_value` (string ≤256), `raw_unit` (string ≤64), `evidence`, `extraction_status` (`extracted|imported|manual`), `review_status` (`unreviewed|user_reviewed`), and `value_kind` (`reported|assumption`). Optional `component` (≤4), `normalized_value` (finite number or bounded string), `normalized_unit` (≤64) are imported hints; FE does not treat them as validated conversions. Evidence requires `quote` (≤4096) and integer `page` (1–100000); optional strings `section` (≤512), `table`, `figure`, `span_id` (≤128). Unknown keys and explicit null fields are rejected by the API.

201 returns a summary, including identical idempotent imports:

```json
{"analysisId":"analysis-1","contentSha256":"<64 lowercase hex>","analysisVersion":"1","sourcesCount":1,"casesCount":1,"claimsCount":2,"createdAt":"2026-11-15T01:00:00Z"}
```

All summary fields are required. Counts are positive integers bounded by the package limits; `createdAt` is an ISO timestamp. The API computes the immutable content hash, not the browser.

`GET /api/v1/chat-sessions/{sessionId}/research-inputs` has no body/query and returns 200 `{items: Summary[]}`, at most 32 packages per session. `GET /api/v1/chat-sessions/{sessionId}/research-inputs/{analysisId}` returns 200 `{summary: Summary, package: originalPackage}`. Detail identity/version/counts must match the summary. Accessing a package through another session does not expose it.

## Selecting sources for chat

Existing `POST /api/v1/chat-sessions/{sessionId}/messages` gains optional `researchSelection`:

```json
{"content":"Complete a simulation draft from these selected values.","researchSelection":{"analysisId":"analysis-1","contentSha256":"<64 lowercase hex>","caseId":"case-1","claimIds":["composition"]}}
```

All four selection fields are required; IDs are strings ≤128, hash is lowercase SHA-256 and `claimIds` is a nonempty unique list up to 256. Every claim belongs to the selected case and immutable imported package. `researchSelection`, `referenceSelection` and `resultContext` are mutually exclusive. Before submission FE GETs package detail to verify capability and identity; failure uses the existing not-submitted path. API resolves the frozen selection at acceptance. Ordinary requests stay `{content}`. No package or scientific rule is reconstructed from the user's prose.

## Message-bound review

Only a completed assistant message can carry optional `researchEvidence: {status: "recorded"}`. Unknown/absent receipts leave ordinary answer text unchanged. `GET /api/v1/chat-sessions/{sessionId}/messages/{messageId}/research-evidence` has no body/query and returns `{status, review}`. Status is `available|not_available|stale`. `review` is null for `not_available`, and a structured historical record for the other states.

Review required fields: `schema_version`=`pfm.research_evidence_review.v1`, `analysis_id`, `content_sha256`, `selected_case_id`, unique `selected_claim_ids`, `status`=`ready|needs_review|invalid`, `sources`, `case`, `claims`, `parameters`, `limitations` (string array). `ready` describes draft mapping, not scientific verification or solver readiness. Optional `generated_input_sha256` and `parameter_snapshot_sha256` bind the generated input and final projected snapshot. Source/case/claim data retain package shape; review claims are limited to the selected case. Each claim also has `status`=`proposed|needs_review|not_selected`, `reason` (string), `worker_eligible` (boolean), and optional nullable `canonical_spec_path`. Normalized value/unit are omitted when unavailable.

Each parameter has required `input_name`, `value` (literal string), `provenance_kind`=`imported_claim|user_fixed|ontology|template|tdb|assumption`, `source_tag`, `claim_ids`, `source_ids`, `unit` (string or null), and `mapping_note`. IDs reference the receipt's source/claim records. Parameter arrays may be empty for a review needing more information. Imported/user-reviewed claims are not promoted to reviewed-paper facts. The review entry has no mutation or execution action.

## Errors

| HTTP | Code | Condition |
| --- | --- | --- |
| 413 | `RESEARCH_INPUT_TOO_LARGE` | Body exceeds 128 KiB |
| 415 | `RESEARCH_INPUT_MEDIA_TYPE` | Import media type is not JSON |
| 422 | `RESEARCH_INPUT_INVALID` | Malformed/extra/null fields, duplicate IDs or missing references |
| 409 | `RESEARCH_INPUT_CONFLICT` | Existing analysis ID has different content |
| 409 | `RESEARCH_INPUT_LIMIT` | More than 32 imports in the session |
| 404 | `RESEARCH_INPUT_NOT_FOUND` | Missing package or another session's package |
| 409 | `RESEARCH_INPUT_STALE` | Selection content hash differs |
| 422 | `RESEARCH_INPUT_SELECTION_INVALID` | Selected claim/case membership differs |
| 404 | `RESEARCH_EVIDENCE_NOT_FOUND` | Message absent or belongs to another session |

Standard authentication/session-access errors apply first: another owner's session returns 403 and a missing session returns 404. A damaged review binding returns `not_available` with null contents. UI preserves the current chat and offers another source/access/connection check; it does not claim a failed import, validation or model call succeeded.
