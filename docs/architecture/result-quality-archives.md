# Result quality, representative archives and physical scale

The result evidence panel adds descriptive numerical observations from the API's signed source record. The client checks optional quality against parent sample counts, geometry, units and measurement limitations before rendering it. Old records remain readable. Numerical 0.1–0.9 occupancy is not a chemical phase fraction, a defect score or a solver-success verdict. Apparent axis intercept widths require declared phase-fraction semantics, complete point support and a scalar target; legacy renderer component 0 is not silently promoted to scalar.

## User flow

- As of 2026-11-24, the **결과 보관** toolbar entry is removed from the PC/mobile result viewer. The retained archive dialog/API implements selected-output ZIP download, keeping first, last and displayed outputs plus intermediate label-index coverage. This retained module has no current toolbar entry; it does not detect phase-transition milestones or equal physical-time intervals. Existing archives and the restore flow below are unchanged.
- In **VTK 업로드 → 보관 결과 복원**, choose the signed ZIP and restore into a new owned session. Retry reuses the import ID and target session. Closing/account changes cancel pending client work. Restore never submits a solver job.
- Ask the chat to analyze the displayed original, then open **분석 근거 보기**. The quality section shows sample coverage, numerical diagnostic occupancy, and only supported interface-width observations. The recorded numerical source remains separate from the LLM prose.
- A physical scale bar is shown only for declared supported coordinate units and parallel camera projection. Unknown units and perspective views have no inferred physical scale. The scale updates with zoom and pane resize. PNG export paints the scale from a fresh camera/viewport snapshot and rejects camera/frame/account/viewport changes during capture.

## Boundaries

The API owns archive signing, owner checks, source versions and restore identity. The Agent owns numerical calculations; the Worker formats observations. The FE reads bounded metadata before export, caps downloads at 128 MiB, and does not parse or trust archive JSON as authorization. Both archive upload and ZIP export use direct external rewrites to avoid function body limits.

At most 16 frames, 32 MiB per frame and 128 MiB total are supported. Output discovery is capped at 1,024 labels in the UI. Individual original files and MPI manifests are retained verbatim by the API. Original inputs and source revisions stay historical provenance, never executable imported-job parameters. Archive keys must persist across deployments and are separate for production and development.

Temporal persistence/recovery summaries are explicitly unavailable pending the separate private series contract. Liquid-fraction 50/70/90 milestones need verified chemical phase identities and a trustworthy integrated time series. Columnar spacing, failure causes and physical-validity pass/fail labels are not inferred from appearance or field names.

## Validation

Independent analytical tests cover numerical source binding, malformed optional reports, units, sparse output selection, streaming length/budget limits, account cancellation, retry idempotency and stale reviews. Scale tests compare physical length to VTK's orthographic projection, including pane resize, unit-equivalent scenes and PNG pixel scaling. Browser checks use existing stored simulation results and new imported test sessions, with no solver execution. Deployment and exact browser evidence are recorded in the release report outside Git; no authentication material or real simulation bytes are committed.

Browser validation exposed Next 15 truncating a 15 MB multipart rewrite at its default 10 MB buffer. The installed Next 15 `experimental.middlewareClientMaxBodySize` is set to the API archive body budget (128 MiB + 64 KiB multipart overhead). The API still streams, authenticates and enforces its independent byte cap. See [Next 15 configuration](https://nextjs.org/docs/15/pages/api-reference/config/next-config-js/middlewareClientMaxBodySize).

Release checks (2026-11-19): 1,192 frontend tests passed, including 69 independently authored checks. Production Next build and TypeScript passed. Real API-backed browser tests cover desktop archive download and persisted chat evidence, 390 px touch-device evidence and 15 MB archive restoration, unknown-unit scale suppression, and a known-unit Al–Fe pane resize. No new solver run was submitted. The 10 MB truncation was reproduced before the buffer configuration fix and the same restore attempt succeeded after it. Desktop PNG capture is available alongside the mobile action.
