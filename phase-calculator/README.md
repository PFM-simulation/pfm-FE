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
3. The browser sends the preview `content`, the capabilities phase catalog, alloy system, and solute weight percentages to `POST /api/phase-calculator/possible-phases`.
4. The Next.js route starts `phase-calculator/cli.py` as a local child process.
5. The runtime removes unsupported legacy bibliography annotations (`REF:`/`R...`) without changing thermodynamic commands, then PyCalphad parses the TDB content and scans 25–2000 °C in 25 °C steps at 101325 Pa.
6. PyCalphad phase keys are mapped back to the exact capabilities phase names, such as `LIQUID` to `LIQUID:L`.
7. The UI displays the returned TDB phase names and writes them into the existing `Phase` parameter occurrences.

Supported elements and candidate phases come only from the selected TDB JSON. `VA` is added automatically for calculation.

## Test

```bash
npm run test:phase-calculator
```

`PFM_PHASE_CALCULATOR_PYTHON` may point to another Python executable with the requirements installed when the local virtual environment is not used.
