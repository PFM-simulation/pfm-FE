# Standalone PyCalphad phase calculator

This directory is the frontend project's self-contained possible-phase calculation runtime. It does not call the Lab server, port 8721, or any existing simulation API.

Local Next.js development uses the isolated virtual environment below. On Vercel, the public Next.js endpoint forwards to the project-internal `api/phase_calculator.py` Python Function, where Vercel installs the root `requirements.txt` into its Python 3.12 runtime. The browser always calls `/api/phase-calculator/possible-phases`.

## Setup

From the project root, create the isolated Python environment once:

```bash
npm run setup:phase-calculator
```

The command installs PyCalphad into `.phase-calculator-venv`. The TDB is committed at `phase-calculator/data/Al2022_GIGA_pycalphad.TXT`.

## Runtime flow

1. The periodic-table editor selects 2–8 supported elements. The first is the balance component.
2. The browser sends solute compositions as weight percent to `POST /api/phase-calculator/possible-phases`.
3. The Next.js route starts `phase-calculator/cli.py` as a local child process.
4. PyCalphad scans 25–2000 °C in 25 °C steps at 101325 Pa using the bundled TDB.
5. The UI displays the returned phase names and writes the canonical names into the existing `Phase` parameter occurrences.

Supported elements are Al, Cu, Fe, Mg, Mn, Ni, Si, and Zn. `VA` is added automatically.

## Test

```bash
npm run test:phase-calculator
```

`PFM_PHASE_CALCULATOR_PYTHON` may point to another Python executable with the requirements installed when the local virtual environment is not used.
