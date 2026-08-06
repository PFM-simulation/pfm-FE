from __future__ import annotations

import re
import threading
import time
from functools import lru_cache
from pathlib import Path
from typing import Any, Mapping


ROOT = Path(__file__).resolve().parent
DEFAULT_TDB_PATH = ROOT / "data" / "Al2022_GIGA_pycalphad.TXT"
SUPPORTED_ELEMENTS = ("AL", "CU", "FE", "MG", "MN", "NI", "SI", "ZN")
ATOMIC_WEIGHTS = {
    "AL": 26.982,
    "CU": 63.546,
    "FE": 55.847,
    "MG": 24.305,
    "MN": 54.938,
    "NI": 58.690,
    "SI": 28.085,
    "ZN": 65.380,
}
DEFAULT_TEMPERATURE_C = 25.0
DEFAULT_PRESSURE_PA = 101_325.0
_CALCULATION_LOCK = threading.Lock()


class PhaseCalculationError(ValueError):
    """A user-correctable possible-phase request error."""


def phase_calculator_config() -> dict[str, Any]:
    return {
        "engine": "pycalphad",
        "database": DEFAULT_TDB_PATH.name,
        "supported_elements": list(SUPPORTED_ELEMENTS),
        "automatic_components": ["VA"],
        "composition_bases": [
            {"id": "weight_percent", "label": "wt%"},
            {"id": "mole_percent", "label": "at%"},
        ],
        "temperature": {
            "unit": "degC",
            "default": DEFAULT_TEMPERATURE_C,
            "minimum": 25.0,
            "maximum": 2000.0,
        },
        "pressure_pa": DEFAULT_PRESSURE_PA,
        "examples": [
            {
                "label": "Al-7Si · 600 °C",
                "alloy_system": "Al-Si",
                "composition": "Si 7",
                "composition_basis": "weight_percent",
                "temperature_c": 600,
            },
            {
                "label": "Al-4.5Cu-1.5Mg · 500 °C",
                "alloy_system": "Al-Cu-Mg",
                "composition": "Cu 4.5, Mg 1.5",
                "composition_basis": "weight_percent",
                "temperature_c": 500,
            },
        ],
    }


def normalize_phase_request(payload: Mapping[str, Any]) -> dict[str, Any]:
    components = _parse_alloy_system(str(payload.get("alloy_system") or ""))
    basis = str(payload.get("composition_basis") or "weight_percent").strip().lower()
    basis_aliases = {
        "weight_percent": "weight_percent",
        "weight": "weight_percent",
        "wt": "weight_percent",
        "wt%": "weight_percent",
        "mole_percent": "mole_percent",
        "mole": "mole_percent",
        "at": "mole_percent",
        "at%": "mole_percent",
    }
    if basis not in basis_aliases:
        raise PhaseCalculationError("조성 기준은 wt% 또는 at%만 지원합니다.")
    basis = basis_aliases[basis]

    composition = _parse_composition(payload.get("composition"))
    unknown = sorted(set(composition) - set(components))
    if unknown:
        raise PhaseCalculationError(
            f"합금계에 없는 원소가 조성에 포함됐습니다: {', '.join(unknown)}"
        )

    balance_component = components[0]
    missing_solutes = [component for component in components[1:] if component not in composition]
    if missing_solutes:
        raise PhaseCalculationError(
            "첫 원소는 balance로 생략할 수 있지만 나머지 원소 조성은 모두 입력해야 합니다: "
            + ", ".join(missing_solutes)
        )

    provided_total = sum(composition.values())
    if balance_component in composition:
        if abs(provided_total - 100.0) > 0.01:
            raise PhaseCalculationError("모든 원소를 입력한 경우 조성 합계가 100%여야 합니다.")
    else:
        if provided_total >= 100.0:
            raise PhaseCalculationError("용질 조성 합계는 100%보다 작아야 합니다.")
        composition[balance_component] = 100.0 - provided_total

    temperature_c = _finite_float(payload.get("temperature_c", DEFAULT_TEMPERATURE_C), "온도")
    if temperature_c < 25.0 or temperature_c > 2000.0:
        raise PhaseCalculationError("온도는 25–2000 °C 범위로 입력해 주세요.")
    pressure_pa = _finite_float(payload.get("pressure_pa", DEFAULT_PRESSURE_PA), "압력")
    if pressure_pa <= 0 or pressure_pa > 1_000_000_000:
        raise PhaseCalculationError("압력은 0보다 크고 1 GPa 이하여야 합니다.")

    ordered_composition = {component: composition[component] for component in components}
    return {
        "alloy_system": "-".join(component.title() for component in components),
        "components": components,
        "balance_component": balance_component,
        "composition_basis": basis,
        "composition_percent": ordered_composition,
        "temperature_c": temperature_c,
        "temperature_k": temperature_c + 273.15,
        "pressure_pa": pressure_pa,
    }


def calculate_possible_phases(payload: Mapping[str, Any]) -> dict[str, Any]:
    """Return phases stable anywhere from 25 to 2000 °C at the selected composition."""

    request = normalize_phase_request(payload)
    started = time.perf_counter()
    try:
        from pycalphad import equilibrium, variables as v
        from pycalphad.core.utils import filter_phases
    except ImportError as exc:  # pragma: no cover - deployment configuration
        raise RuntimeError("pycalphad가 서버 환경에 설치되어 있지 않습니다.") from exc

    database = _load_database(str(DEFAULT_TDB_PATH))
    components = [*request["components"], "VA"]
    candidate_phases = filter_phases(database, components)
    if not candidate_phases:
        raise PhaseCalculationError("이 합금계에 사용할 수 있는 상이 TDB에 없습니다.")

    calculation_mole_fraction = _to_mole_fractions(
        request["composition_percent"], request["composition_basis"]
    )
    conditions: dict[Any, Any] = {
        v.P: request["pressure_pa"],
        v.T: (DEFAULT_TEMPERATURE_C + 273.15, 2000.0 + 273.15, 25.0),
        v.N: 1,
    }
    for component in request["components"][1:]:
        conditions[v.X(component)] = calculation_mole_fraction[component]

    try:
        with _CALCULATION_LOCK:
            result = equilibrium(database, components, candidate_phases, conditions)
    except Exception as exc:
        raise PhaseCalculationError(
            f"가능한 상 조회에 실패했습니다: {type(exc).__name__}: {exc}"
        ) from exc

    phase_names = sorted(
        {
            str(phase_name).strip()
            for phase_name in result.Phase.values.ravel()
            if str(phase_name).strip() not in {"", "nan"}
        }
    )
    if not phase_names:
        raise PhaseCalculationError("가능한 상을 찾지 못했습니다. 합금계와 조성을 확인해 주세요.")

    return {
        "engine": "pycalphad",
        "alloy_system": request["alloy_system"],
        "components": request["components"],
        "balance_component": request["balance_component"],
        "composition_basis": request["composition_basis"],
        "composition_percent": request["composition_percent"],
        "possible_phases": [
            {"name": name, "display_name": _phase_display_name(name, request["components"])}
            for name in phase_names
        ],
        "calculation_ms": round((time.perf_counter() - started) * 1000, 1),
    }


def _phase_display_name(name: str, components: list[str]) -> str:
    if name == "LIQUID":
        return "Liquid"
    if name == "FCC_A1" and "AL" in components:
        return "α-Al"
    if name == "DIAMOND_A4" and "SI" in components:
        return "Si"
    return name


def _parse_alloy_system(raw: str) -> list[str]:
    compact = raw.strip()
    if not compact:
        raise PhaseCalculationError("합금계를 입력해 주세요. 예: Al-Si")
    if re.search(r"[^A-Za-z,;/+\-\s]", compact):
        raise PhaseCalculationError("합금계에는 원소 기호와 구분자만 입력해 주세요. 예: Al-Si-Mg")
    tokens = [token.upper() for token in re.findall(r"[A-Za-z]{1,2}", compact)]
    components = list(dict.fromkeys(tokens))
    if len(components) < 2:
        raise PhaseCalculationError("합금계는 두 개 이상의 원소가 필요합니다. 예: Al-Si")
    if len(components) > 8:
        raise PhaseCalculationError("한 번에 최대 8개 원소까지 계산할 수 있습니다.")
    unsupported = [component for component in components if component not in SUPPORTED_ELEMENTS]
    if unsupported:
        raise PhaseCalculationError(
            f"현재 TDB가 지원하지 않는 원소입니다: {', '.join(unsupported)}. "
            f"지원 원소: {', '.join(SUPPORTED_ELEMENTS)}"
        )
    return components


def _parse_composition(raw: Any) -> dict[str, float]:
    if isinstance(raw, Mapping):
        pairs = [(str(key), value) for key, value in raw.items()]
    else:
        text = str(raw or "").strip()
        if not text:
            raise PhaseCalculationError("조성을 입력해 주세요. 예: Si 7, Mg 0.3")
        chunks = [chunk.strip() for chunk in re.split(r"[,;\n]+", text) if chunk.strip()]
        pairs = []
        for chunk in chunks:
            match = re.fullmatch(
                r"([A-Za-z]{1,2})\s*(?:[:=]|\s)\s*([+]?(?:\d+(?:\.\d*)?|\.\d+))\s*(?:wt|at|mol)?\s*%?",
                chunk,
                flags=re.IGNORECASE,
            )
            if not match:
                raise PhaseCalculationError(
                    f"조성 형식을 확인해 주세요: '{chunk}' (예: Si 7, Mg 0.3)"
                )
            pairs.append((match.group(1), match.group(2)))

    composition: dict[str, float] = {}
    for raw_element, raw_value in pairs:
        element = raw_element.strip().upper()
        if element in composition:
            raise PhaseCalculationError(f"중복 입력된 원소가 있습니다: {element}")
        value = _finite_float(raw_value, f"{element} 조성")
        if value <= 0 or value > 100:
            raise PhaseCalculationError(f"{element} 조성은 0보다 크고 100 이하여야 합니다.")
        composition[element] = value
    return composition


def _finite_float(raw: Any, label: str) -> float:
    try:
        value = float(raw)
    except (TypeError, ValueError) as exc:
        raise PhaseCalculationError(f"{label}에 숫자를 입력해 주세요.") from exc
    if value != value or value in {float("inf"), float("-inf")}:
        raise PhaseCalculationError(f"{label}에 유한한 숫자를 입력해 주세요.")
    return value


def _to_mole_fractions(composition_percent: Mapping[str, float], basis: str) -> dict[str, float]:
    if basis == "mole_percent":
        return {component: percent / 100.0 for component, percent in composition_percent.items()}
    mole_amounts = {
        component: percent / ATOMIC_WEIGHTS[component]
        for component, percent in composition_percent.items()
    }
    total_moles = sum(mole_amounts.values())
    return {component: amount / total_moles for component, amount in mole_amounts.items()}


@lru_cache(maxsize=1)
def _load_database(path: str) -> Any:
    try:
        from pycalphad import Database
    except ImportError as exc:  # pragma: no cover - deployment configuration
        raise RuntimeError("pycalphad가 서버 환경에 설치되어 있지 않습니다.") from exc
    return Database(path)
