# RP2 interface overlay

The result viewer can overlay black interfaces on the categorical iP1 or iPH1 field. Select either field, enable **Black rP2 interfaces**, and apply an rP2 threshold between 0 and 0.5. The default display threshold is 0.1; it is not a calibrated material parameter. Only values strictly greater than the threshold are black. Other pixels retain the ID color. The controls are available on desktop and mobile; the existing playback player remains desktop only.

## Scientific meaning and integrity

The solver output routine M800_outputs.for labels rP2 as `Interface` and writes the second-ranked phase-field value. It is not a chemical phase-2 fraction or an intermetallic phase mask. iP1 identifies the dominant grain/phase field, while iPH1 identifies the dominant chemical phase. This view labels IDs, not assumed phase names. It uses stable categorical colors across frames and a separate interface legend.

The compositor leaves source scalar arrays, values, ranges and coordinates unchanged. RGBA is presentation data only. It rejects mismatched coordinates, sample indices, point/cell association, physical time and invalid values. Missing rP2 data cannot be replaced with a prior frame. Original downloads and numerical analysis retain source values. With the interface display selected, the desktop/mobile Profile CSV includes the numerical `rP2` series. The desktop **RP2 계면 원본 VTK 다운로드** button and the mobile **데이터 다운로드** menu provide the original VTK ZIP with both the ID field and `rP2` in separate field directories for each timestep, preserving their original bytes; a missing source fails the download rather than producing an incomplete archive. The desktop button appears only while the interface display is selected.

When the desktop field selector is set directly to `rP2`, **rP2 값 CSV 다운로드** opens the data download dialog with Scalar / point data CSV selected. PC and mobile show one timestep selector for this CSV and save only that timestep. In a mixed-file selection, this CSV uses the start timestep while other files keep their range. The CSV contains numeric `rP2` values and point coordinates for the viewer sample, with `sampled`, `pointCount`, and `sourcePointCount` on each row. The Job-level Integrated CSV button is a separate download and does not export these field values. Mobile retains its existing scalar CSV choice in the data download menu.

For the single raw `rP2` field, desktop and mobile Scalar CSV now writes one row per sampled point with the timestep, physical time, coordinates, grid indices, numerical value and sample/source counts. This avoids repeating each coordinate and index in separate long-form rows, which exceeded the 256 MiB browser output budget for three selected timesteps. Other fields retain the existing long-form Scalar CSV and JSON contracts. The browser output budget and sampled-data meaning remain unchanged.

## Integration

The existing custom-field selection encodes `interface(iPH1,rP2,0.1)` or its iP1 equivalent. A constrained parser resolves this into the two real source fields; it does not evaluate arbitrary code. The existing authenticated cache and supplemental-data path compose them. Playback prefetch resolves both source fields rather than sending the display expression as a server field name, with the existing maximum of two network workers. No API, Worker, solver, input or LLM contract changes are required.

## Validation

- Full Vitest suite: 115 files / 957 tests passed.
- TypeScript, changed-file ESLint and production build passed.
- Real archived Al-Fe result `017468ed-fe5c-4af0-aa4e-c34145050868`: iPH1 + rP2 shown at step 92; threshold 0.5 produces an empty mask, 0.1 restores the interfaces; playback 0–10 reaches the end with both source fields.
- Browser validation: 1920-pixel desktop and 390-pixel mobile, iP1/iPH1 switching and threshold apply; no horizontal overflow or JavaScript page errors. Archived input/job writes were blocked during verification.
- A baseline feedback-menu test was already failing on main because it asserted synchronously before the menu restored focus. Its assertion now waits for the existing asynchronous callback; feedback behavior is unchanged.

The video comparison uses archived output, not a newly submitted solver run. rP2 highlighting supports visual inspection, not phase-fraction quantification or proof that a different-scale literature experiment was reproduced.
