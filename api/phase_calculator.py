from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any


PROJECT_ROOT = Path(__file__).resolve().parents[1]
PHASE_CALCULATOR_ROOT = PROJECT_ROOT / "phase-calculator"
sys.path.insert(0, str(PHASE_CALCULATOR_ROOT))

from phase_equilibrium import (  # noqa: E402
    PhaseCalculationError,
    calculate_possible_phases,
)


from quality_reference import calculate_quality_reference

MAX_REQUEST_BYTES = 512 * 1024


def calculate_payload(payload: Any) -> tuple[int, dict[str, Any]]:
    if not isinstance(payload, dict):
        return 400, {
            "error": {
                "code": "INVALID_PHASE_CALCULATION",
                "message": "요청 본문은 JSON 객체여야 합니다.",
            }
        }
    try:
        return 200, (calculate_quality_reference(payload) if payload.get('mode') == 'quality_reference' else calculate_possible_phases(payload))
    except PhaseCalculationError as exc:
        return 400, {
            "error": {
                "code": "INVALID_PHASE_CALCULATION",
                "message": str(exc),
            }
        }
    except Exception:
        return 503, {
            "error": {
                "code": "PHASE_CALCULATION_UNAVAILABLE",
                "message": "가능한 상 계산을 실행할 수 없습니다.",
            }
        }


class handler(BaseHTTPRequestHandler):
    def _write_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            content_length = 0
        if content_length <= 0:
            self._write_json(
                400,
                {"error": {"code": "INVALID_JSON", "message": "요청 본문이 비어 있습니다."}},
            )
            return
        if content_length > MAX_REQUEST_BYTES:
            self._write_json(
                413,
                {
                    "error": {
                        "code": "REQUEST_TOO_LARGE",
                        "message": "계산 요청이 허용 크기를 초과했습니다.",
                    }
                },
            )
            return

        try:
            payload = json.loads(self.rfile.read(content_length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._write_json(
                400,
                {"error": {"code": "INVALID_JSON", "message": "올바른 JSON 요청이 아닙니다."}},
            )
            return

        status, result = calculate_payload(payload)
        self._write_json(status, result)
