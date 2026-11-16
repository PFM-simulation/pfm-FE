# Stage C frontend handoff — 2026-11-16

Goal: save and restore a source-attributed comparison between a real simulation appearance and an unchanged literature image, while presenting server-verified weighted phase means and dominant-phase occupancy as separate measurements. This branch builds on Stage B commit `1809e5a9` / PR #517. No paper-analysis repository changes.

Implementation includes actual VTK toolbar capture, exact base/rP2 pins, bounded PNG appearance, immutable literature upload, safe source links, authenticated/hash-checked image loading, original-coordinate crop/rotation/zoom, revisioned alignment, current/stale states and account/close/result fences. PC/mobile use the same controls and state. Scientific labels distinguish iPH1 occupancy, phase-field mean, equilibrium fractions and display-only rP2 masks.

Current checks:

- 1,060 tests in 126 files passed; full lint has zero errors and two unchanged baseline warnings.
- Production build and TypeScript passed.
- Component browser cases passed at 1366, 390 and 320 px: original upload/capture metadata, rotation/drag and numeric crop/zoom/save, exact reopen restoration, revision conflict retaining edits, stale-source notice and access-revoked image removal. Real production components/hooks/adapters with synthetic HTTP transport and image fixture. Evidence `/tmp/pfm-literature-comparison/report.json` and screenshots. No scientific source/result validity is inferred from this fixture.
- Full built `/simulation2` actual API/MySQL/VTK browser gate is in progress. Initial discovery loaded the actual bounded two-growth-step result. The final comparison gate below passed.

Actual numerical examples and server phase-registry verification are coordinated by the parent domain/transport gate. No solver Job is submitted by literature upload or comparison. FE merge/deployment follows normal repository review and existing Vercel permissions; do not claim a deployed-site test from local FE routing.

Actual browser gate: built `/simulation2` connected to the full authenticated isolated API on localhost:18075, MySQL, and the existing bounded Lab result `8a7c5ebb-3dbd-4831-91b7-f080cec13611`. PC selected iPH1 plus the rP2 display mask and captured the real renderer at output 1 (raw physical time 0.6000000001), with both immutable content hashes and camera. The PNG was 1016×710 and 26,171 bytes. It then uploaded an explicitly labelled synthetic literature-image fixture; this is functional evidence, not a scientific comparison to a publication. Source bytes/hash were preserved.

The API stored 90° rotation, crop x/y=0.1 and width/height=0.8, zoom 1.5 and an explicit cross-condition note. PC reopen and mobile 390/320 px restored the same original pair and alignment. The three runs made 186 actual HTTP calls with no failed statuses. There were two explicit image POSTs and one comparison PUT on PC; mobile made no comparison writes. Existing input-preview POSTs and viewed-preview PUTs occurred as normal viewer behavior. No input application, thermodynamic review, execution preparation or Job request was sent. Browser routing changes only HTTP/WebSocket addresses; authentication, endpoints, ownership, storage and VTK rendering are real. Evidence: parent `evidence/fe-stage-c-api-browser/comparison-final/`.

The server quantitative gate is independent. FE accepts the shared weighted and occupancy contract fixtures, preserves old weighted responses and rejects incomplete new source proofs, rP2 substitution and unlike-basis deltas. Client tests do not independently certify numerical physics.

Version 0.8.0; stack on Stage B #517, then retarget dev after the dependencies merge. FE deployment remains subject to the existing normal approval/Vercel permissions.
