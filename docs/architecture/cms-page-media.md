# CMS page-media contract and migration

## Contract

Public images use read-time derivatives, described in `public-image-thumbnails.md`.
CMS records still store asset IDs. Readers and asset previews may serve verified,
origin-specific derivatives from `public/images/thumbnails/` (with the older home
manifest as fallback). These paths are never saved into CMS page JSON or editor HTML.

Page JSON must refer to CMS-managed images and videos with a positive CMS asset
ID. It must not retain a static `/images/**` or `/videos/**` path, or a legacy
Supabase Storage URL, after an editor saves the document.

| Page content | CMS field | Public reader |
| --- | --- | --- |
| Home capability and research-topic backgrounds | `bgImage_asset_id` | `HomePage` via `getCmsMediaUrl` |
| Home research-highlight image | `image_asset_id` | `ResearchHighlightsSlider` via `getCmsMediaUrl` |
| Introduction research-area image | `image_asset_id` | `Section3_ResearchAreas` via `getCmsMediaUrl` |
| Introduction demo video | `video_asset_id` | `IntroductionPage` via `getCmsMediaUrl` |
| Research representative and carousel media | `asset_id` | `ResearchPageTemplate` via `getCmsMediaUrl` |

`CmsAssetPickerDialog` is the only page-content selection UI. Its result is
normalized by `lib/cmsPageAssetReferences.ts`: it writes the CMS asset ID and
removes the corresponding legacy URL field before the existing page update
adapter sends the page document.

## Legacy local-reference migration

The migration covered `home`, `introduction`, `research-biodegradable`,
`research-casting`, and `research-films` on both the development and production
CMS environments. Existing files were uploaded to the CMS `page-content/images`
or `page-content/videos` folder and page JSON was changed to the fields in the
table above. Seven source videos over the CMS upload limit were compressed for
their CMS copies; original files in `public/` were not changed.

| Page | Local references moved to CMS |
| --- | --- |
| Home | `pfm.png`, `cal1.png`, `hdc1.png`, `ai.png`, `rt1.png`, `rt2.png`, `rt3.png`, `inorg_chem.jpeg`, `hzo.png`, `acs_anm.jpg`, `Biodegad.png` |
| Introduction | `demo2.mp4`, `p2.mp4`, `p3.mp4`, `ra1.png` through `ra9.png` |
| Biodegradable research | `bgg.png`, `bgg1.png`, `bgg3.png`, `demo2.mp4` |
| Casting research | `ca10.png`, `ca11.png`, `p1.mp4` through `p9.mp4`, `p1.png`, `p2.png`, `p3.png` |
| Thin-films research | `ff1.mp4`, `ff2.mp4`, `ff3.mp4`, `ff4.mp4`, `ff5.png`, `ff6.mp4`, `ff7.mp4` |

Two stale home fields pointed to files absent from the repository:
`/videos/bg1.mp4` and `/images/dynamic_background_1.gif`. Neither is read by
the public home page, which uses its defined optimized hero video and poster.
They were removed from both CMS page documents instead of creating unrelated
replacement assets.

The production home document also retained three old
`publication-images/public/**` paths for research-highlight thumbnails. Their
CMS asset records and binary content were already present, so the page was
repaired by setting the matching `image_asset_id` values and removing only the
legacy path fields. The paper title, authors, description, and the image files
were preserved.

## Verification

After migration, both environments must have no direct image or video path in
the migrated page media fields, including `/images/**`, `/videos/**`,
`publication-images/**`, and Supabase Storage URLs. Every referenced CMS asset
ID must resolve through `GET /api/v1/cms/assets/{assetId}/content`. Run the
authenticated page read survey after any manual CMS migration and before
declaring the migration complete.

## Public research destinations

Home research-topic links and Introduction Learn More links use the public
routes `/research/pfm`, `/research/films`, and `/research/biodegradable`.
`research-casting` remains the CMS document key; it is not a public route.
On 2026-09-17, each environment's home topic and five Introduction items were
changed from `/research/casting` to `/research/pfm` (six links per environment).
UTF-8 snapshots and a full JSON comparison verified that only those link values
changed. The shared `lib/publicResearchLinks.ts` resolver handles old cached CMS
values in both screens, and `next.config.ts` redirects direct legacy requests
to `/research/pfm` with HTTP 308. The code redirect takes effect after deployment.

Verification: all three destination pages returned HTTP 200 on the public site.
The local production build passed desktop (1440px) and mobile (390px) browser
navigation checks for Home cards, canvas Learn More, and the nine-item research
directory using pre-repair CMS snapshots. Direct legacy requests returned 308
followed by 200, including trailing-slash and query-string cases.
`tests/PublicResearchLinks.test.tsx` covers route mapping, real page entry points,
and the legacy redirect configuration.

## Encoding-safe administrative migration

Administrative migration scripts must read CMS JSON response bytes as UTF-8 and
send `PATCH /api/v1/admin/cms/pages/{pageKey}` request bodies as explicit
UTF-8 bytes with `Content-Type: application/json; charset=utf-8`. Do not use a
shell's implicit response-text encoding as a page-content source.

The 2026-09 page-media migration introduced a reversible double-decoding error
for Korean and other non-ASCII text. The affected text values on both CMS
environments were restored from the stored UTF-8 representation. Verification
uses raw response bytes: every migrated page now has Korean text and zero
remaining double-encoded strings.
