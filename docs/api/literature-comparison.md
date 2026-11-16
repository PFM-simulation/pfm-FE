# Literature images and saved comparison

All routes use existing bearer authentication and result ownership. Source URLs are stored as attribution and are never fetched by the browser/API on upload. Original image content is served through an authenticated fixed API path; the client rejects redirects and unrelated content paths, bounds downloads and verifies SHA-256 before display. No endpoint changes simulation inputs or submits a Job.

| Method and route | Request / response |
| --- | --- |
| `GET /api/v1/results/{resultId}/comparison-images` | `{items: ComparisonImage[]}`, at most 16 immutable assets for this result. |
| `POST /api/v1/results/{resultId}/comparison-images` | JSON `{kind, imageDataUrl, source? , capture?}` → `ComparisonImage`. Exactly source for literature or capture for simulation. |
| `GET /api/v1/comparison-images/{assetId}/content` | Original PNG bytes after current ownership verification. |
| `GET /api/v1/results/{resultId}/literature-comparison` | Current saved workspace and source validity. |
| `PUT /api/v1/results/{resultId}/literature-comparison` | `{expectedRevision, selection}` → saved workspace. Revision conflicts preserve local edits. |

Image upload supports PNG up to 1 MiB and 1600×1200 pixels. Literature files are not converted, resized or cropped before upload. A simulation screenshot is explicitly bounded to this display resolution while preserving aspect ratio and camera. Its saved bytes then remain immutable. It is client-rendered appearance, never an independently verified numerical measurement. Duplicate identical bytes and metadata reuse the existing asset.

`ComparisonImage` contains `assetId`, `resultId`, `kind: literature | simulation`, `contentUrl`, `sha256`, `byteSize`, `width`, `height`, `createdAt`, nullable `source` and `capture`. Source has required `title` (500 characters) and optional nullable `url` (2048), `doi` (255), `figure` (200), `conditions` (2000), `scaleBar: {length, unit: m | mm | um | nm, pixels?}`. Scale values are positive user-supplied metadata; they do not automatically calibrate the simulation/image pair.

Capture has `frame` using the existing comparison-frame request, with required `expectedContentVersion` and explicitly present `expectedPhysicalTime` (nullable). Optional `overlay: {fieldName: rP2, contentVersion, threshold}` fixes a separate original rP2 source. The supported viewer mask uses a point-associated scalar iP1/iPH1 field and threshold 0–0.5; API validates its broader contract bound 0–1 and verifies matching frame/time. Optional nullable `camera` uses the existing viewer camera DTO. Other custom formulas are not captured as original fields.

Selection has `simulationImageId`, `literatureImageId`, `simulationView`, `literatureView`, optional nullable `conditionNote` (2000 characters). Each view contains integer `rotation: 0 | 90 | 180 | 270`, normalized original-image `crop: {x,y,width,height}`, and display `zoom` 1–4. Cropping precedes rotation; positive crops must remain inside the original image. Zoom changes presentation only.

Workspace has `schemaVersion: pfm.literature_comparison.v1`, nonnegative `revision`, nullable `updatedAt`, `status: empty | current | stale | unavailable`, nullable `selection`, `simulationImage`, `literatureImage` and `message`. The server revalidates both original output pins when saving/reading. Stale comparison images remain historical display evidence; they do not gain current-source authority by reopening. Writes are explicit and are never automatically repeated after an unknown outcome. Reload obtains authoritative state.

Success is HTTP 200 for reads, updates and idempotent image creation. Errors include 401 authentication, 403 ownership, 404 missing result/image, 409 revision or source-version conflict/quota, 413 oversized body/image, 415 unsupported format and 422 invalid metadata/image/selection. Preserve the API error message and existing request/refresh behavior; never retry another endpoint as a fallback.

# Quantitative evidence compatibility

The optional `pfm.research_metrics.v1` contract retains its phase-row shape. `basis: solver_lattice_phase_fraction` remains the mean of phase-field lattice values. New `basis: dominant_phase_label_occupancy` counts dominant-phase labels in iPH1; all rows reference iPH1 and exactly one original iPH1 data source. UI labels, formulas, column names and deltas distinguish these measurements from each other and from equilibrium molar/mass fractions.

New source profiles include `quantitative_review_sha256`, `registry_sha256` (nullable only for occupancy) and `time_basis: pvd_absolute_simulation_time`. New weighted evidence requires a registry hash. Legacy sources with the previous six fields remain valid under the previous weighted contract. A missing/unavailable report is never rendered as zero. Available comparisons across unlike bases are rejected rather than subtracting unlike quantities. The FE displays server results and source identities; it does not infer chemical phases from raw pfrac filenames or rP2 masks.
