# Selected-frame numerical assessment in evidence

## Problem and behavior

API `quality.assessment` already carried a bounded numerical status, but the evidence panel displayed only the older observations. The panel now shows numerical pass/failure/abstention, physical abstention, and a bounded next-check list on PC and mobile. It never labels the simulation physically successful or supplies a causal diagnosis.

`lib/api/resultQuality.ts` validates the optional display schema, scope, status fields and exact recommendation sequence against the independently checked parent coverage/completeness. Invalid assessment data is removed from the display value without mutating the source or removing otherwise valid occupancy/interface observations. Old reports remain unchanged. Calculations and API schemas are unchanged.

The initial independent regression suite reproduced the missing display and unvalidated optional fields: 21 failures, 2 passes. The completed suite has 24 assessment cases, covering finite whole-domain checks, ROI/hidden/missing support, nonfinite values, false physical success, conflicting statuses, unknown/duplicate recommendations, malformed payloads, legacy omission, unchanged source objects and retained interface widths. The earlier independent quality/scale suite remains intact.

## Existing test correction

The first full run found one unrelated stale expectation in `ResultArchiveRouting.test.tsx`: it required the shared Next buffer to remain below the archive-specific 128 MiB plus overhead. Existing Lab upload commit `b75a3f1d` had already increased that shared buffer. No production proxy setting was changed here.

The corrected test requires sufficient capacity for a legal archive and its 64 KiB multipart allowance. Archive policy remains in the archive adapter and API. `ResultArchiveIndependent.test.tsx` independently verifies that 128 MiB file metadata is accepted and 128 MiB + 1 byte or an empty archive is rejected before any transport call. Existing download-length and total archive budget tests remain. These metadata checks avoid allocating a large synthetic upload and do not replace deployed API byte-stream validation. Large Lab upload buffering/memory remains an operational follow-up.

## Verification

- Full Vitest: **151 files, 1,327 tests passed**.
- TypeScript `tsc --noEmit`: passed.
- Repository ESLint: zero errors, seven pre-existing warnings. Changed-file lint: passed.
- Next production build: passed with non-secret build-only EmailJS configuration. A first attempt without the existing required EmailJS variables failed at `/contact` prerender; no production environment configuration was modified.
- Production component/CSS in Chromium: **15 scenarios passed**, widths 1440, 390 and 320 px, with success/failure/abstain/legacy/invalid assessment at every width. Checks include status scope, physical abstention, bounded list size, original occupancy retention, absence of mutation controls, raw limitation expansion and horizontal overflow. The 390 px screenshot was visually reviewed.
- The adapter also accepted the previously captured deployed API response's numerical success, physical abstention and 0.6 diagnostic sample fraction.
- Branch-flow self-tests (9), branch-direction check and version check passed. Compatibility fix version: `0.17.3`.

Browser scenarios use synthetic source records and the actual component/CSS, without service calls or a new solver run. They are local component validation, not a deployment claim. The parent integration task owns real development-site validation and publication. No commit, push or deployment was performed by this implementation task. Logs and screenshots are outside Git under the parent integration evidence directory; no account data, credentials or original simulation bytes are included in the patch.
