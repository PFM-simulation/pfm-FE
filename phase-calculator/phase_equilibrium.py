from __future__ import annotations

import json
import re
import threading
import time
from functools import lru_cache
from pathlib import Path
from typing import Any, Mapping


ROOT = Path(__file__).resolve().parent
DATABASE_CATALOG_PATH = ROOT / "data" / "thermodynamic-databases.json"
ATOMIC_WEIGHTS = {
    "AL": 26.982,
    "B": 10.811,
    "CU": 63.546,
    "FE": 55.847,
    "MG": 24.305,
    "MN": 54.938,
    "ND": 144.242,
    "NI": 58.690,
    "SI": 28.085,
    "ZN": 65.380,
}
DEFAULT_TEMPERATURE_C = 25.0
DEFAULT_PRESSURE_PA = 101_325.0
_CALCULATION_LOCK = threading.Lock()


class PhaseCalculationError(ValueError):
    """A user-correctable possible-phase request error."""


@lru_cache(maxsize=1)
def _load_database_catalog() -> dict[str, Any]:
    with DATABASE_CATALOG_PATH.open(encoding="utf-8") as catalog_file:
        catalog = json.load(catalog_file)
    if catalog.get("schema_version") != "pfm.phase_calculator_databases.v1":
        raise RuntimeError("지원하지 않는 phase calculator TDB catalog 형식입니다.")

    databases = catalog.get("thermodynamic_databases")
    if not isinstance(databases, list) or not databases:
        raise RuntimeError("phase calculator TDB catalog가 비어 있습니다.")
    for database in databases:
        database_id = str(database.get("database_id") or "")
        if not database_id or Path(database_id).name != database_id:
            raise RuntimeError("TDB catalog에 안전하지 않은 database_id가 있습니다.")
        if not (ROOT / "data" / database_id).is_file():
            raise RuntimeError(f"TDB 데이터 파일을 찾을 수 없습니다: {database_id}")
    return catalog


def _database_definition(database_id: str) -> dict[str, Any]:
    catalog = _load_database_catalog()
    requested_id = database_id.strip() or str(catalog["default_database_id"])
    for database in catalog["thermodynamic_databases"]:
        if str(database["database_id"]).casefold() == requested_id.casefold():
            return database
    supported = ", ".join(
        str(database["database_id"])
        for database in catalog["thermodynamic_databases"]
    )
    raise PhaseCalculationError(
        f"선택한 TDB는 자체 PyCalphad 계산에서 지원하지 않습니다: {requested_id}. "
        f"지원 TDB: {supported}"
    )


def phase_calculator_config() -> dict[str, Any]:
    catalog = _load_database_catalog()
    default_database = _database_definition(catalog["default_database_id"])
    return {
        "engine": "pycalphad",
        "default_database": catalog["default_database_id"],
        "databases": catalog["thermodynamic_databases"],
        # Backward-compatible default fields for older config consumers.
        "database": default_database["database_id"],
        "supported_elements": default_database["supported_elements"],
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
    database = _database_definition(str(payload.get("database") or ""))
    components = _parse_alloy_system(
        str(payload.get("alloy_system") or ""),
        database,
    )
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

    composition = _parse_composition(payload.get("composition"), database)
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
        "database": database["database_id"],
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

    database_definition = _database_definition(request["database"])
    database = _load_database(str(ROOT / "data" / database_definition["database_id"]))
    components = [*request["components"], "VA"]
    declared_phase_names = {
        _pycalphad_phase_name(name)
        for name in database_definition["phase_catalog"]
    }
    candidate_phases = [
        name
        for name in filter_phases(database, components)
        if name in declared_phase_names
    ]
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

    pycalphad_phase_names = sorted(
        {
            str(phase_name).strip()
            for phase_name in result.Phase.values.ravel()
            if str(phase_name).strip() not in {"", "nan"}
        }
    )
    if not pycalphad_phase_names:
        raise PhaseCalculationError("가능한 상을 찾지 못했습니다. 합금계와 조성을 확인해 주세요.")

    return {
        "engine": "pycalphad",
        "database": database_definition["database_id"],
        "alloy_system": request["alloy_system"],
        "components": request["components"],
        "balance_component": request["balance_component"],
        "composition_basis": request["composition_basis"],
        "composition_percent": request["composition_percent"],
        "possible_phases": [
            {
                "name": _declared_phase_name(name, database_definition["phase_catalog"]),
                "display_name": _declared_phase_name(
                    name,
                    database_definition["phase_catalog"],
                ),
            }
            for name in pycalphad_phase_names
        ],
        "calculation_ms": round((time.perf_counter() - started) * 1000, 1),
    }


def _pycalphad_phase_name(name: str) -> str:
    return name.strip().upper().split(":", 1)[0]


def _declared_phase_name(name: str, phase_catalog: list[str]) -> str:
    normalized = _pycalphad_phase_name(name)
    return next(
        declared
        for declared in phase_catalog
        if _pycalphad_phase_name(declared) == normalized
    )


def _parse_alloy_system(raw: str, database: Mapping[str, Any]) -> list[str]:
    compact = raw.strip()
    if not compact:
        raise PhaseCalculationError("합금계를 입력해 주세요. 예: Al-Si")
    if re.search(r"[^A-Za-z,;/+\-\s]", compact):
        raise PhaseCalculationError("합금계에는 원소 기호와 구분자만 입력해 주세요. 예: Al-Si-Mg")
    tokens = [
        _normalize_element(token, database)
        for token in re.findall(r"[A-Za-z]{1,2}", compact)
    ]
    components = list(dict.fromkeys(tokens))
    minimum_components = int(database["minimum_components"])
    maximum_components = int(database["maximum_components"])
    if len(components) < minimum_components:
        raise PhaseCalculationError(
            f"이 TDB의 합금계는 {minimum_components}개 이상의 원소가 필요합니다."
        )
    if len(components) > maximum_components:
        raise PhaseCalculationError(
            f"이 TDB는 한 번에 최대 {maximum_components}개 원소까지 계산할 수 있습니다."
        )
    supported_elements = database["supported_elements"]
    unsupported = [component for component in components if component not in supported_elements]
    if unsupported:
        raise PhaseCalculationError(
            f"현재 TDB가 지원하지 않는 원소입니다: {', '.join(unsupported)}. "
            f"지원 원소: {', '.join(supported_elements)}"
        )
    missing_required = [
        element
        for element in database["required_elements"]
        if element not in components
    ]
    if missing_required:
        raise PhaseCalculationError(
            f"현재 TDB의 필수 원소가 빠졌습니다: {', '.join(missing_required)}"
        )
    return components


def _parse_composition(raw: Any, database: Mapping[str, Any]) -> dict[str, float]:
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
        element = _normalize_element(raw_element, database)
        if element in composition:
            raise PhaseCalculationError(f"중복 입력된 원소가 있습니다: {element}")
        value = _finite_float(raw_value, f"{element} 조성")
        if value <= 0 or value > 100:
            raise PhaseCalculationError(f"{element} 조성은 0보다 크고 100 이하여야 합니다.")
        composition[element] = value
    return composition


def _normalize_element(raw_element: str, database: Mapping[str, Any]) -> str:
    element = raw_element.strip().upper()
    parameter_symbols = database.get("parameter_element_symbols") or {}
    for canonical, parameter_symbol in parameter_symbols.items():
        if element == str(parameter_symbol).strip().upper():
            return str(canonical).strip().upper()
    return element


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


@lru_cache(maxsize=None)
def _load_database(path: str) -> Any:
    try:
        from pycalphad import Database
    except ImportError as exc:  # pragma: no cover - deployment configuration
        raise RuntimeError("pycalphad가 서버 환경에 설치되어 있지 않습니다.") from exc
    return Database(path)
