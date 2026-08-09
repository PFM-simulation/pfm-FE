# Standalone PyCalphad phase calculator

This directory is the frontend project's self-contained PyCalphad execution runtime. It does not call the Lab server, port 8721, or any existing simulation API itself. The browser obtains the selected TDB as backend JSON before invoking this runtime.

Local Next.js development uses the isolated virtual environment below. On Vercel, the public Next.js endpoint forwards to the project-internal `api/phase_calculator.py` Python Function, where Vercel installs the root `requirements.txt` into its Python 3.12 runtime. The browser always calls `/api/phase-calculator/possible-phases`.

## Setup

From the project root, create the isolated Python environment once:

```bash
npm run setup:phase-calculator
```

The command installs PyCalphad into `.phase-calculator-venv`. TDB selection and source data are not read from this directory.

## Runtime flow

1. The frontend reads the selected TDB's `capabilities` JSON and uses its elements and phases to build the editor.
2. When calculation is requested, the frontend reads that TDB's `preview` JSON.
3. The browser sends the preview `content`, capabilities phase catalog, alloy system, and solute weight percentages to `POST /api/phase-calculator/possible-phases`.
4. The Next.js route starts `phase-calculator/cli.py` as a local child process.
5. The runtime restores a fully delimiter-free transport artifact only when top-level TDB command boundaries can be identified, removes unsupported legacy bibliography annotations, and validates the parsed phase set against capabilities and the original `PHASE` declarations.
6. PyCalphad requests 300–3000 °C in 25 °C steps at 101325 Pa without model extrapolation. The actual grid is limited to the common temperature-valid interval of all candidate phase models and is returned as response metadata.
7. PyCalphad phase keys are mapped back to exact source declarations such as `LIQUID` to `LIQUID:L` and `MG2ZN3` to `Mg2Zn3`.
8. The UI displays the exact TDB phase names, applied temperature range, and any validated transport repairs, then writes the phase names into the existing `Phase` parameter occurrences.

Supported elements and candidate phases come only from the selected TDB JSON. `VA` is added automatically for calculation.

## Test

```bash
npm run test:phase-calculator
```

`PFM_PHASE_CALCULATOR_PYTHON` may point to another Python executable with the requirements installed when the local virtual environment is not used.
