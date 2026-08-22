from __future__ import annotations

import subprocess
import sys
import venv
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
VENV_DIR = ROOT / ".phase-calculator-venv"
SUPPORTED_PYTHON_VERSION = (3, 12)
VENV_PYTHON_CANDIDATES = (
    VENV_DIR / "Scripts" / "python.exe",
    VENV_DIR / "bin" / "python",
    VENV_DIR / "python.exe",
)


def find_venv_python() -> Path | None:
    """Return a standard Windows/POSIX venv or Conda-prefix interpreter."""
    return next((candidate for candidate in VENV_PYTHON_CANDIDATES if candidate.exists()), None)


def ensure_python_312(python: Path) -> None:
    """Fail before dependency installation when the target runtime is not Python 3.12."""
    result = subprocess.run(
        [str(python), "-c", "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"],
        check=True,
        capture_output=True,
        text=True,
    )
    if result.stdout.strip() != "3.12":
        raise SystemExit(
            f"PyCalphad requires Python 3.12; target interpreter is {result.stdout.strip()}."
        )


def main() -> None:
    python = find_venv_python()
    if python is None:
        if sys.version_info[:2] != SUPPORTED_PYTHON_VERSION:
            raise SystemExit(
                "Python 3.12 is required to create .phase-calculator-venv. "
                "Install Python 3.12 or create a Python 3.12 Conda prefix at that path first."
            )
        venv.EnvBuilder(with_pip=True).create(VENV_DIR)
        python = find_venv_python()
    if python is None:
        raise SystemExit("The phase calculator Python executable was not created.")

    ensure_python_312(python)
    subprocess.run(
        [str(python), "-m", "pip", "install", "-r", str(ROOT / "phase-calculator" / "requirements.txt")],
        check=True,
    )


if __name__ == "__main__":
    main()
