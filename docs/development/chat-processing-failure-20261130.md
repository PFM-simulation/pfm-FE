# Accepted chat requests with failed processing

## Reproduced issue and correction

An actual development-site request was accepted and persisted with `status=failed` after an upstream input validation error. The message API and UI adapter preserved that status, but `ChatPanel` displayed only the transport acknowledgement, `전송됨`. The user saw neither a reply nor a processing failure.

The rendering now uses the existing `processingStatus=failed` to show **답변 처리 실패 / Response failed** and the existing localized explanation that the message was delivered but reply generation failed. The view model retains `deliveryStatus=sent`: changing that to a transport failure would misrepresent the persisted request. No DTO fields, endpoint behavior or processing hooks change.

No retry/apply/execute action is introduced. The UI does not infer whether a simulation changed, why the backend failed, or whether a job ran from message status alone. Pending requests keep the existing composer lock; authoritative terminal messages release the operation through the existing hook.

## Independent validation

- An independent UI regression failed on the previous implementation because the failed-processing label was absent (1 failure, 4 passes before the patch).
- Six added tests cover explicit failure display, pending/completed behavior, a single row across pending → failed → completed, REST/WebSocket status preservation, operation reconciliation and pending-lock release. Existing transport-preflight and image-response tests remain.
- Full suite: **152 files, 1,333 tests passed**.
- Chromium with the actual ChatPanel, translations and CSS: **6 scenarios passed**, Korean/English at 1440, 390 and 320 px. Checks include failure alert visibility, pending composer lock, terminal unlock, no duplicate row, no automatic send, and no horizontal overflow. The 390 px Korean screenshot was visually reviewed.
- Production Next build passed with the existing non-secret build-only EmailJS configuration. TypeScript and changed-file ESLint passed after the build. An initial TypeScript invocation overlapped Next's `.next/types` regeneration and reported missing generated files; the sequential rerun passed without code changes.
- `ver.txt` remains **0.17.3** as a further integration fix in the same unmerged release PR.

The browser tests use synthetic status rows and local callbacks. They do not claim a deployed API flow or a new solver run. Root integration owns preview-site validation, commits and publication. Logs and screenshots are stored outside Git in the integration evidence directory, without credentials or copied user messages.

The previous quality assessment, archive-boundary tests and source checks remain part of the same release. The new principle review imports the immutable previous review commit and seals the combined PR diff because the shared API documentation changed again.
