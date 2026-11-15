# Historical research-stage reviews

These A/B/C review receipts were introduced only on unmerged research branches and are absent from integration base `998a33205e2283362972b99bf3075bbdd8953ffd` (dev). They are preserved byte-for-byte from their original reviewed commits, rather than resealed against later source. `SHA256SUMS` records their original bytes.

| Stage | Original commit | Archived receipt |
| --- | --- | --- |
| A | `3d3afc23513bdf9e1fa159f1da0cc85b3006c6ec` | [research-input-stage-a-20261115.json](research-input-stage-a-20261115.json) |
| B | `1809e5a91bbbb7a9131c6b93e0752d609ca9b1d1` | [research-draft-stage-b-20261116.json](research-draft-stage-b-20261116.json) |
| C | `e8882cc421493a24879ebc411d430173649a4bf6` | [literature-comparison-stage-c-20261116.json](literature-comparison-stage-c-20261116.json) |

Their recorded hashes describe the source at those original commits, not the cumulative merge. The current review is `policies/assessments/research-flow-cumulative-dev-20261116.json`; it freshly covers the full dev-relative diff, including these archives. The common-principles policy and checker are unchanged. Assessments already present on dev were not moved or modified. The original PRs and branches preserve their historical locations.
