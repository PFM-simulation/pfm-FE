from __future__ import annotations

import subprocess
import sys
import venv
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
VENV_DIR = ROOT / ".phase-calculator-venv"
PYTHON = VENV_DIR / "bin" / "python"


def main() -> None:
    if not PYTHON.exists():
        venv.EnvBuilder(with_pip=True).create(VENV_DIR)
    subprocess.run(
        [str(PYTHON), "-m", "pip", "install", "-r", str(ROOT / "phase-calculator" / "requirements.txt")],
        check=True,
    )


if __name__ == "__main__":
    main()
