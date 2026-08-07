# Lab Simulation Parameter Dictionary

## Purpose and contract boundary

This document describes the dynamic Lab parameter dictionary used by the `/simulation2` manual parameter editor. The canonical wire contract is [API Specification](./specification.md); this document records the frontend consumption boundary and deliberately does not duplicate a generated list of parameter names.

- The frontend obtains the current dictionary from `GET /api/v1/simulation-parameter-dictionary`. The returned `parameterCount`, order, and identities are authoritative; the current published dictionary contains 143 identities, but the frontend does not hard-code that count.
- A parameter's public wire identity is the ordered pair `(parameterName, occurrence)`. `parameterName` is the user-facing label, and `occurrence` is the 1-based backend disambiguator when the same label appears more than once. Most repeated identities use one comma-separated editor value. `Alloy element` is the intentional exception: the editor presents a periodic-table selector and aligns each selected element with the same-occurrence `Weight fraction of alloy element` composition input.
- `mappings[].inputName` is Lab runtime tracing metadata only. It is never displayed as the editable parameter identity and is never included in a manual save request or Lab submission payload.
- The dictionary endpoint supplies no category metadata. For presentation only, the parameter editor groups the current public `parameterName` values into the twelve user-approved scientific categories listed below. This grouping never changes the server-owned parameter order inside a category, public identity, literal value, or save payload.
- The presentation grouping is independent of the retired raw-key catalog: it does not expose or send `inputName`, and it does not infer types, units, defaults, requiredness, enums, or ranges. A future public name that is absent from the approved mapping remains visible in a conditional `Uncategorized` group instead of being dropped.
- The empty dictionary form is `requestPayload.parameters`, where every `value` is `null`. A null value means that a selected template's baseline remains in effect; it is not an omitted parameter and is not an outer `parameters: null` payload.
- An official input template is selected only from `GET /api/v1/simulation-input-templates`. The frontend then obtains its current defaults from `GET /api/v1/simulation-input-templates/{inputTemplate}` and copies only `alloyType`, `inputTemplate`, `inputTemplateVersion`, `parameterDictionaryVersion`, and the complete `parameters` array from `requestPayload` into the manual editable model.
- The template detail's `tdbFile` is the displayed case default only; it is not part of the editable parameter snapshot or manual PUT. The run-review dialog loads the current arbitrary-choice catalog from `GET /api/v1/thermodynamic-databases`, and a non-default selection is sent only as the optional `tdbFile` job control in `POST /api/v1/simulations/{simulationId}/jobs`.
- Non-null parameter values are exact strings except for two explicit alloy-editor boundaries. `Weight fraction of alloy element` accepts decimal fraction, E/D scientific notation, or an explicit `%` suffix and is normalized to canonical Lab D-notation immediately before the manual PUT. The TDB JSON may also declare a periodic-symbol/runtime-symbol pair; for NdFeB, an existing `BB` parameter is displayed and calculated as periodic-table `B`, while a user selection is emitted back as runtime `BB`. Other general numeric, boolean, element, phase, whitespace, alias, and scientific-notation literals are not normalized.
- The parameter-only browser `localStorage` store saves the complete current manual editable model on every input change. A locally persisted draft whose dynamic dictionary/template contract cannot be verified is discarded instead of being converted through the retired raw-key catalog.
- A selected-template draft is restored only after its `alloyType`, template slug/version, dictionary version, and ordered identities match the current template-detail payload. A stale draft is replaced with that current payload before it can be saved.
- In a new session, selecting a template first asks whether to load a matching historical experiment or create a new draft. `Create new` preserves the template identity/version and complete ordered identities but replaces every editable `value` with `null`.
- Historical import previews the selected Job's actual solver input through `GET /api/v1/jobs/{jobId}/input`, then reads `GET /api/v1/jobs/{jobId}/input-payload` only when the user confirms import and creates the new simulation with `sourceJobId`. The frontend does not merge raw input names or locally convert the historical payload.

## Parameter editor categories

The category order follows the approved Lab parameter reference:

1. Elements & Composition
2. Phases
3. Grains
4. Nucleation
5. Process Conditions
6. Domain & Grid
7. Phase-Field Parameters
8. Anisotropy
9. Thermodynamics
10. Diffusion
11. Molar Volumes
12. Output Configuration

`parameterCategories.ts` owns the exact public-name-to-category presentation map. Category IDs and numbers are UI-only metadata and are not API fields or persisted draft state.

## Manual save payload

`PUT /api/v1/simulations/{simulationId}/parameters` replaces the complete manual snapshot. The frontend sends this exact shape after a template has supplied the current dictionary identities:

```json
{
  "alloyType": "aluminum",
  "inputTemplate": "alsi_dendritic",
  "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
  "parameterDictionaryVersion": "77419e3db93efc6ca997d8d364008e7c82afb1080c305547cf5a0f60a45f733d",
  "parameters": [
    {
      "parameterName": "Number of alloy elements",
      "occurrence": 1,
      "value": "2"
    },
    {
      "parameterName": "Alloy element",
      "occurrence": 5,
      "value": null
    }
  ]
}
```

Rules:

- `alloyType` is `aluminum` or `ndfeb`, and must match the selected official template.
- `inputTemplateVersion` is optional and nullable. When the template-detail response supplies it, the frontend copies the exact value as the stale-template precondition.
- `parameterDictionaryVersion` comes from the current dictionary/template response and is required.
- The `parameters` array is complete and ordered as returned by the selected template. It may contain `null` values and may be empty only when the backend accepts that exact empty snapshot.
- Each `(parameterName, occurrence)` is unique. The frontend neither creates a raw-key object nor adds a `values` wrapper.
- A repeated-name comma list is presentation-only. When rendering, `null` occurrence values are omitted completely so they do not create leading, middle, or trailing comma placeholders. On every edit, the frontend splits on commas without trimming or coercing each literal, assigns sequential 1-based occurrences, and replaces that name's entries in place. An empty input retains one `{ occurrence: 1, value: null }` entry so the control does not disappear. The paired alloy editor applies the same sequential occurrence rule without exposing comma-delimited text: periodic-table selection updates `Alloy element`, the first selected element is the implicit balance/base and receives no weight-fraction input, each subsequent element aligns with one `Weight fraction of alloy element`, and `Number of alloy elements` is synchronized to the selection count. Composition drafts accept values such as `0.005`, `5e-3`, `5.0D-03`, or `0.5%`; the outbound manual PUT sends all of them as `5.0D-03`. No comma-delimited string or `values` wrapper is sent to the API.
- Empty strings are not converted into an omitted entry. The editor represents a cleared value as `null` and leaves literal validation to the backend.
- `simulationName`, `mpiNodes`, `inputName`, static category IDs, and old typed fields are not PUT fields.
- `tdbFile` is not a manual parameter PUT field. `null`/empty selection means the selected template's default TDB remains in effect; an exact catalog filename is a job-level override.

## Legacy and run boundary

- `PATCH /api/v1/simulations/{simulationId}` remains a legacy chat/LLM title or typed-parameter merge endpoint. It is not a manual save or pre-run synchronization endpoint.
- The frontend does not convert stored legacy values to a raw-key dictionary, does not send `parameters: null` to clear them, and does not fabricate a replacement when the dynamic dictionary is unavailable.
- If an existing simulation contains legacy data, the backend performs the documented atomic lazy migration only while handling a valid manual PUT. A failed migration leaves the stored row unchanged and is surfaced as the backend validation/upstream error.
- A successful manual PUT or validated LLM response can store `parameters.contract = "lab_parameter_dictionary_v1"`, mark the simulation ready/executable, and produce the request preview. `POST /api/v1/simulations/{simulationId}/jobs` sends job controls only; it never embeds parameters.
- The frontend enables job submission only for a backend-confirmed executable canonical snapshot with `parameters.contract = "lab_parameter_dictionary_v1"`, and repeats that contract check after the pre-run detail refresh without distinguishing manual and LLM sources. A legacy typed snapshot is directed back to the manual save flow instead of submitting a job that would fail with `legacy_contract_not_supported`.
- The editor may retain incomplete values locally and the user can request Save or Run, but job submission remains backend-authoritative: only a successfully saved current canonical snapshot can execute. A chat response with `draftUpdateAllowed=false`, including `canonical_contract_downgrade` or `unchanged_parameter_echo`, must not clear the unsaved editor draft because the backend performed no parameter write.

## Availability and error handling

- The dictionary and template endpoints can return `503` while their Lab adapter boundary is intentionally unimplemented or temporarily unavailable. The UI must show that upstream availability error and must not fall back to static parameter keys or guessed templates.
- The thermodynamic database catalog can return `502`/`503`; the editor keeps the template default available and must not invent filenames or block default execution solely because the optional catalog read failed.
- `422` responses for stale `parameterDictionaryVersion` or `inputTemplateVersion` are attached to the corresponding top-level manual controls. `inputName` is never a user-editable validation field.
- `parameters.contract` is a server snapshot marker, not a manual form control. A legacy-contract rejection is handled by refreshing/creating a current dynamic manual snapshot, not by rendering a retired typed parameter editor.

## Related frontend boundaries

- `lib/api/simulations.ts` owns the dictionary/template reads and manual snapshot PUT adapter functions.
- `simulationParameterMappers.ts` owns validation and conversion between the source-independent canonical API snapshot and the editable manual view model without changing literal values or identities.
- `parameterCategories.ts` groups approved public names into the twelve presentation categories, then marks repeated public names for a multi-value control. Unknown future names use the conditional fallback group.
- `ParameterPanel` is presentation-only: its template dropdown renders `Lab server templates`, `Blank template`, and `Past experiment records` as optgroups and emits a template/action intent, a scalar identity/value intent, a periodic-table alloy/composition selection, or a comma-split repeated-name value list to its parent. `PreRunReviewDialog` owns the separate optional TDB job-control selector.
- `Simulation2Page` orchestrates local draft restoration, simulation creation, manual snapshot replacement, preview, and job submission through API helpers. It does not assemble endpoint URLs or raw Lab payloads.
