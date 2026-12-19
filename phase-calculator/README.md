# Standalone PyCalphad phase calculator

This directory is the frontend project's self-contained PyCalphad execution runtime. It does not call the Lab server, port 8721, or any existing simulation API itself. The browser obtains the selected TDB as backend JSON before invoking this runtime.

Local Next.js development uses the isolated virtual environment below. On Vercel, the public Next.js endpoint forwards to the project-internal `api/phase_calculator.py` Python Function, where Vercel installs the root `requirements.txt` into its Python 3.12 runtime. The browser always calls `/api/phase-calculator/possible-phases`.

## Setup

From the project root, create the isolated Python environment once:

```bash
npm run setup:phase-calculator
```

The command installs PyCalphad into `.phase-calculator-venv`. TDB selection and source data are not read from this directory.
The target interpreter must be Python 3.12. The setup and runtime resolve
Windows `Scripts/python.exe`, POSIX `bin/python`, and a Conda prefix
`python.exe`. On Windows without a Python 3.12 command, create the local prefix
first with `conda create --prefix ./.phase-calculator-venv python=3.12 pip -y`,
then run the setup command.

## Runtime flow

1. The frontend reads the selected TDB's `capabilities` JSON and uses its elements and phases to build the editor.
2. When calculation is requested, the frontend reads that TDB's `preview` JSON.
3. The browser sends the preview `content`, alloy system, and solute weight percentages to `POST /api/phase-calculator/possible-phases`.
4. The Next.js route starts `phase-calculator/cli.py` as a local child process.
5. PyCalphad parses the received TDB content and requests a 300–3000 °C scan in 25 °C steps at 101325 Pa. The calculation is clipped to the common validity interval of the candidate phase models and never extrapolates a TDB model beyond that interval.
6. PyCalphad phase identifiers are mapped back to the exact names declared by the received TDB. A calculation is accepted only when that mapping contains exactly one `LIQUID:L` phase.
7. The UI writes `LIQUID:L` first (`PH1`), writes the remaining phases after it, and sets `Initial matrix phase` to `PH1`.
8. Before a job is submitted, the rendered input is checked again for `PH1=LIQUID:L` and `Matrix=PH1`.

Supported elements and candidate phases come only from the selected TDB JSON. `VA` is added automatically for calculation.

`PFM_PHASE_CALCULATOR_PYTHON` may point to another Python executable with the requirements installed when the local virtual environment is not used.

## Run quality reference (1.17.0)

`mode=quality_reference` dispatches to `quality_reference.py` in both the local CLI and the existing Vercel Python handler. It reads the owned run's actual NABT/ABn/WFn input and the currently available selected TDB, calculates equilibrium phases and a Scheil path with `scheil==0.2.0`, and returns the exact input/TDB hashes. A non-converged Scheil path withholds A2/A4 targets; simultaneous onsets have no invented strict order. Reference pressure is 101325 Pa, initial Scheil step 5 K with adaptive steps, liquid stopping fraction 0.0001. The reference is separate from PFM physical validity. See [the complete contract](../docs/api/quality-thermodynamics.md).
