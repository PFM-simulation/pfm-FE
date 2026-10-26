# Simulation terminology

The service calls computational runs **시뮬레이션 / simulation** in workbench navigation, comparison controls and accessible names, run metadata guidance, parameter help, historical-input import, dashboard labels, CSV headings, and built-in chat examples. Korean and English labels describe the same operation on PC and mobile.

This is a presentation change, not a data migration. Stored session/Job titles, chat history, source documents, and API-authored diagnostic messages are displayed verbatim. Existing `Experiment*` identifiers, `/simulation2/experiments`, API contracts, DOM identifiers, and `pfm-experiments-*.csv` filenames remain compatible. CSV column order and values are unchanged; only its two human-readable run headings change. Dashboard annotation lookup accepts both old `실험 목적 / experiment purpose` and new `시뮬레이션 목적 / simulation purpose` column names without rewriting columns or content.

The remaining visible uses have different meanings and are intentional:

- Analysis evidence: **실험 근거** means physical experimental validation, distinct from a VTK file-format specification.
- Public introduction: **실험 폐기물** means waste from physical experiments.
- WebGPU settings: **실험적 / experimental** describes the maturity of the rendering backend.

There is no global replacement of arbitrary server text or user input. Future built-in computational labels should follow this terminology at their source.

Validation covers comparison accessibility names and saved-title preservation, Korean/English historical-import and diagnostic fallback labels, legacy/new annotation lookup, CSV column compatibility, and PC/mobile comparison/evidence browser interactions. Existing tests retaining user-authored “실험” strings remain unchanged.
