from __future__ import annotations

import json
import sys
from typing import Any

from phase_equilibrium import PhaseCalculationError, calculate_possible_phases
from quality_reference import calculate_quality_reference


def _write(payload: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    sys.stdout.write("\n")


def main() -> int:
    try:
        payload = json.load(sys.stdin)
        if not isinstance(payload, dict):
            raise PhaseCalculationError("요청 본문은 JSON 객체여야 합니다.")
        _write({"ok": True, "data": (calculate_quality_reference(payload) if payload.get('mode') == 'quality_reference' else calculate_possible_phases(payload))})
        return 0
    except PhaseCalculationError as exc:
        _write({"ok": False, "error": {"code": "INVALID_PHASE_CALCULATION", "message": str(exc)}})
        return 2
    except Exception as exc:  # pragma: no cover - runtime/dependency failure
        _write(
            {
                "ok": False,
                "error": {
                    "code": "PHASE_CALCULATION_UNAVAILABLE",
                    "message": f"{type(exc).__name__}: {exc}",
                },
            }
        )
        return 3


if __name__ == "__main__":
    raise SystemExit(main())
