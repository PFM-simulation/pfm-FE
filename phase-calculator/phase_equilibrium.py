from __future__ import annotations

import re
import threading
import time
from functools import lru_cache
from pathlib import Path
from typing import Any, Mapping


DEFAULT_TEMPERATURE_C = 25.0
DEFAULT_PRESSURE_PA = 101_325.0
CELSIUS_TO_KELVIN = 273.15
POSSIBLE_PHASE_MIN_TEMPERATURE_C = 300.0
POSSIBLE_PHASE_MAX_TEMPERATURE_C = 3000.0
POSSIBLE_PHASE_TEMPERATURE_STEP_C = 25.0
_CALCULATION_LOCK = threading.Lock()


class PhaseCalculationError(ValueError):
    """A user-correctable possible-phase request error."""


def phase_calculator_config() -> dict[str, Any]:
    return {
        "engine": "pycalphad",
        "metadata_source": "backend_tdb_json",
        "automatic_components": ["VA", "/-"],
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
        "possible_phase_scan": {
            "unit": "degC",
            "requested_minimum": POSSIBLE_PHASE_MIN_TEMPERATURE_C,
            "requested_maximum": POSSIBLE_PHASE_MAX_TEMPERATURE_C,
            "step": POSSIBLE_PHASE_TEMPERATURE_STEP_C,
            "extrapolate_tdb_models": False,
            "validity_policy": "common_candidate_phase_interval",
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


def normalize_phase_request(
    payload: Mapping[str, Any],
    database_definition: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    database = (
        dict(database_definition)
        if database_definition is not None
        else _database_resources(payload)[0]
    )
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
    """Return phases stable in the requested range supported by the selected TDB."""

    database_definition, database = _database_resources(payload)
    request = normalize_phase_request(payload, database_definition)
    started = time.perf_counter()
    try:
        from pycalphad import Model, equilibrium, variables as v
        from pycalphad.core.utils import filter_phases
    except ImportError as exc:  # pragma: no cover - deployment configuration
        raise RuntimeError("pycalphad가 서버 환경에 설치되어 있지 않습니다.") from exc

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
        request["composition_percent"], request["composition_basis"], database
    )
    temperature_points_k, phase_models, temperature_range = _temperature_scan(
        database,
        components,
        candidate_phases,
        Model,
        v,
    )
    conditions: dict[Any, Any] = {
        v.P: request["pressure_pa"],
        v.T: temperature_points_k,
        v.N: 1,
    }
    for component in request["components"][1:]:
        conditions[v.X(component)] = calculation_mole_fraction[component]

    try:
        with _CALCULATION_LOCK:
            result = equilibrium(
                database,
                components,
                candidate_phases,
                conditions,
                model=phase_models,
            )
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
    declared_phase_names = _order_declared_phases_for_liquid_matrix(
        pycalphad_phase_names,
        database_definition["phase_catalog"],
    )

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
                "name": name,
                "display_name": name,
            }
            for name in declared_phase_names
        ],
        "temperature_range": temperature_range,
        "database_repairs": database_definition["database_repairs"],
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


def _order_declared_phases_for_liquid_matrix(
    pycalphad_phase_names: list[str],
    phase_catalog: list[str],
) -> list[str]:
    declared_phase_names = [
        _declared_phase_name(name, phase_catalog)
        for name in pycalphad_phase_names
    ]
    liquid_phase_names = [
        name
        for name in declared_phase_names
        if _pycalphad_phase_name(name) == "LIQUID"
    ]
    if len(liquid_phase_names) != 1:
        raise PhaseCalculationError(
            "시뮬레이션의 초기 matrix 상으로 사용할 LIQUID:L 상을 정확히 하나 찾을 수 있어야 합니다."
        )

    liquid_phase_name = liquid_phase_names[0]
    if liquid_phase_name.strip().upper() != "LIQUID:L":
        raise PhaseCalculationError(
            "선택한 TDB의 liquid 상 이름이 시뮬레이터가 요구하는 LIQUID:L 형식이 아닙니다."
        )
    return [
        liquid_phase_name,
        *(name for name in declared_phase_names if name != liquid_phase_name),
    ]


def _temperature_scan(
    database: Any,
    components: list[str],
    candidate_phases: list[str],
    model_type: Any,
    variables: Any,
) -> tuple[list[float], dict[str, Any], dict[str, Any]]:
    try:
        from pycalphad.io.tdb import to_interval
        from symengine import Piecewise, S
    except ImportError as exc:  # pragma: no cover - deployment configuration
        raise RuntimeError("PyCalphad 온도 범위 분석 모듈을 불러올 수 없습니다.") from exc

    class TdbBoundedModel(model_type):
        extrapolate_temperature_bounds = False

    phase_models: dict[str, Any] = {}
    lower_bounds_k: list[float] = []
    upper_bounds_k: list[float] = []
    for phase in candidate_phases:
        model = TdbBoundedModel(database, components, phase)
        phase_models[phase] = model
        lower_k, upper_k = _model_temperature_bounds(
            model,
            variables.T,
            Piecewise,
            S,
            to_interval,
        )
        if lower_k != float("-inf"):
            lower_bounds_k.append(lower_k)
        if upper_k != float("inf"):
            upper_bounds_k.append(upper_k)

    tdb_lower_k = max(lower_bounds_k, default=float("-inf"))
    tdb_upper_k = min(upper_bounds_k, default=float("inf"))
    point_count = int(
        round(
            (POSSIBLE_PHASE_MAX_TEMPERATURE_C - POSSIBLE_PHASE_MIN_TEMPERATURE_C)
            / POSSIBLE_PHASE_TEMPERATURE_STEP_C
        )
    ) + 1
    requested_points_k = [
        POSSIBLE_PHASE_MIN_TEMPERATURE_C
        + CELSIUS_TO_KELVIN
        + index * POSSIBLE_PHASE_TEMPERATURE_STEP_C
        for index in range(point_count)
    ]
    tolerance = 1e-9
    temperature_points_k = [
        temperature_k
        for temperature_k in requested_points_k
        if temperature_k + tolerance >= tdb_lower_k
        and temperature_k < tdb_upper_k - tolerance
    ]
    if not temperature_points_k:
        raise PhaseCalculationError(
            "선택한 TDB의 유효 온도 범위가 가능한 상 탐색 범위(300–3000 °C)와 겹치지 않습니다."
        )

    def kelvin_to_celsius(value: float) -> float | None:
        if value in {float("-inf"), float("inf")}:
            return None
        return round(value - CELSIUS_TO_KELVIN, 8)

    temperature_range = {
        "requested_minimum_c": POSSIBLE_PHASE_MIN_TEMPERATURE_C,
        "requested_maximum_c": POSSIBLE_PHASE_MAX_TEMPERATURE_C,
        "calculated_minimum_c": round(
            temperature_points_k[0] - CELSIUS_TO_KELVIN,
            8,
        ),
        "calculated_maximum_c": round(
            temperature_points_k[-1] - CELSIUS_TO_KELVIN,
            8,
        ),
        "step_c": POSSIBLE_PHASE_TEMPERATURE_STEP_C,
        "tdb_valid_minimum_c": kelvin_to_celsius(tdb_lower_k),
        "tdb_valid_maximum_c_exclusive": kelvin_to_celsius(tdb_upper_k),
        "limited_by_tdb": len(temperature_points_k) != len(requested_points_k),
    }
    return temperature_points_k, phase_models, temperature_range


def _model_temperature_bounds(
    model: Any,
    temperature_variable: Any,
    piecewise_type: Any,
    symengine_values: Any,
    to_interval: Any,
) -> tuple[float, float]:
    lower_bounds: list[float] = []
    upper_bounds: list[float] = []
    for piecewise in model.ast.atoms(piecewise_type):
        branches = list(zip(*[iter(piecewise.args)] * 2))
        active_branches = [
            (expression, condition)
            for expression, condition in branches
            if not (
                condition == symengine_values.true
                and expression == symengine_values.Zero
            )
        ]
        if not active_branches or not all(
            condition.free_symbols == {temperature_variable}
            for _, condition in active_branches
        ):
            continue
        intervals = [to_interval(condition) for _, condition in active_branches]
        lower_bounds.append(min(float(interval.args[0]) for interval in intervals))
        upper_bounds.append(max(float(interval.args[1]) for interval in intervals))

    return (
        max(lower_bounds, default=float("-inf")),
        min(upper_bounds, default=float("inf")),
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


def _to_mole_fractions(
    composition_percent: Mapping[str, float],
    basis: str,
    database: Any,
) -> dict[str, float]:
    if basis == "mole_percent":
        return {component: percent / 100.0 for component, percent in composition_percent.items()}
    atomic_weights: dict[str, float] = {}
    for component in composition_percent:
        refstate = database.refstates.get(component) or {}
        try:
            atomic_weight = float(refstate["mass"])
        except (KeyError, TypeError, ValueError) as exc:
            raise PhaseCalculationError(
                f"선택한 TDB에서 {component} 원자량을 확인할 수 없습니다."
            ) from exc
        if atomic_weight <= 0:
            raise PhaseCalculationError(
                f"선택한 TDB의 {component} 원자량이 올바르지 않습니다."
            )
        atomic_weights[component] = atomic_weight
    mole_amounts = {
        component: percent / atomic_weights[component]
        for component, percent in composition_percent.items()
    }
    total_moles = sum(mole_amounts.values())
    return {component: amount / total_moles for component, amount in mole_amounts.items()}


_TDB_COMMAND_LINE = re.compile(
    r"(?i)^\s*(?:"
    r"ADD_REFERENCES|ASSESSED_SYSTEMS|CONSTITUENT|DATABASE_INFO|"
    r"DEFAULT_COMMAND|DEFINE_SYSTEM_DEFAULT|DIFFUSION|ELEMENT|"
    r"FUNC(?:TION)?|LIST_OF_REFERENCES|PAR(?:A(?:METER)?)?|PHASE|"
    r"REFERENCE_FILE|SPECIES|TEMPERATURE_LIMITS|TYPE_DEFINITION|"
    r"VERSION_DATE|ZEROVOLUME_SPECIES"
    r")\b"
)


def _restore_missing_command_terminators(content: str) -> tuple[str, bool]:
    if "!" in content:
        return content, False

    lines = content.splitlines()
    command_starts = [
        index for index, line in enumerate(lines) if _TDB_COMMAND_LINE.match(line)
    ]
    if len(command_starts) < 2:
        return content, False

    restored_lines: list[str] = []
    command_seen = False
    for line in lines:
        if _TDB_COMMAND_LINE.match(line):
            if command_seen:
                restored_lines.append("!")
            command_seen = True
        restored_lines.append(line)
    if command_seen:
        restored_lines.append("!")
    return "\n".join(restored_lines), True


def _prepare_database_content(content: str) -> tuple[str, tuple[str, ...]]:
    normalized_content = (
        content.removeprefix("\ufeff")
        .replace("\r\n", "\n")
        .replace("\r", "\n")
    )
    repairs: list[str] = []
    normalized_content, restored_terminators = _restore_missing_command_terminators(
        normalized_content
    )
    if restored_terminators:
        repairs.append("missing_command_terminators")

    reference_suffix = r"(?=\s*$)" if restored_terminators else r"(?=\s*!)"
    reference_normalized = re.sub(
        rf"(?im)\s+REF\s*:\s*[^!\n]*{reference_suffix}",
        "",
        normalized_content,
    )
    reference_normalized = re.sub(
        rf"(?im)(?<=\bN)\s+R[A-Z0-9_]+{reference_suffix}",
        "",
        reference_normalized,
    )
    if reference_normalized != normalized_content:
        repairs.append("legacy_reference_annotations")
        normalized_content = reference_normalized

    operator_normalized = re.sub(
        r"(?<=T)\s+(?=\.\d+\*GHSER)",
        "+",
        normalized_content,
    )
    if operator_normalized != normalized_content:
        repairs.append("missing_ghser_operator")
        normalized_content = operator_normalized

    return normalized_content, tuple(repairs)


def _extract_declared_phase_catalog(content: str) -> list[str]:
    declared_phases = re.findall(r"(?im)^\s*PHASE\s+([^\s!]+)", content)
    if not declared_phases:
        raise PhaseCalculationError("백엔드 TDB 원문에 PHASE 선언이 없습니다.")

    phase_catalog: list[str] = []
    normalized_names: set[str] = set()
    for declared_name in declared_phases:
        normalized_name = _pycalphad_phase_name(declared_name)
        if normalized_name in normalized_names:
            raise PhaseCalculationError(
                "백엔드 TDB 원문에 정규화 이름이 중복되는 PHASE 선언이 있습니다."
            )
        normalized_names.add(normalized_name)
        phase_catalog.append(declared_name)
    return phase_catalog


def _validate_phase_catalogs(
    payload: Mapping[str, Any],
    database: Any,
    declared_phase_catalog: list[str],
) -> None:
    raw_capability_catalog = payload.get("phase_catalog")
    if not isinstance(raw_capability_catalog, list) or not raw_capability_catalog:
        raise PhaseCalculationError(
            "백엔드 TDB capabilities JSON의 phases가 필요합니다."
        )

    capability_names: set[str] = set()
    for raw_name in raw_capability_catalog:
        if not isinstance(raw_name, str) or not raw_name.strip():
            raise PhaseCalculationError(
                "백엔드 TDB capabilities JSON의 phase 이름이 올바르지 않습니다."
            )
        normalized_name = _pycalphad_phase_name(raw_name)
        if normalized_name in capability_names:
            raise PhaseCalculationError(
                "백엔드 TDB capabilities JSON에 중복 phase 이름이 있습니다."
            )
        capability_names.add(normalized_name)

    declared_names = {
        _pycalphad_phase_name(name) for name in declared_phase_catalog
    }
    pycalphad_names = {
        _pycalphad_phase_name(str(name)) for name in database.phases
    }
    if capability_names != declared_names or declared_names != pycalphad_names:
        raise PhaseCalculationError(
            "백엔드 TDB capabilities JSON, preview PHASE 선언과 PyCalphad phase 목록이 일치하지 않습니다."
        )


def _parse_error_summary(exc: Exception) -> str:
    detail_lines = [line.strip() for line in str(exc).splitlines() if line.strip()]
    detail = detail_lines[-1] if detail_lines else type(exc).__name__
    return detail[:500]


@lru_cache(maxsize=4)
def _load_database_content(
    database_id: str,
    content: str,
) -> tuple[Any, str, tuple[str, ...]]:
    try:
        from pycalphad import Database
    except ImportError as exc:  # pragma: no cover - deployment configuration
        raise RuntimeError("pycalphad가 서버 환경에 설치되어 있지 않습니다.") from exc
    try:
        normalized_content, repairs = _prepare_database_content(content)
        return Database(normalized_content), normalized_content, repairs
    except Exception as exc:
        raise PhaseCalculationError(
            f"백엔드에서 받은 TDB 원문을 해석할 수 없습니다: {database_id}: "
            f"{type(exc).__name__}: {_parse_error_summary(exc)}"
        ) from exc


def _database_resources(payload: Mapping[str, Any]) -> tuple[dict[str, Any], Any]:
    content = payload.get("database_content")
    if not isinstance(content, str) or not content.strip():
        raise PhaseCalculationError(
            "백엔드 TDB preview JSON의 content가 필요합니다."
        )
    if len(content.encode("utf-8")) > 384 * 1024:
        raise PhaseCalculationError("백엔드 TDB 원문이 허용 크기를 초과했습니다.")

    database_id = str(payload.get("database") or "").strip()
    if (
        not database_id
        or Path(database_id).name != database_id
        or Path(database_id).suffix.casefold() not in {".tdb", ".txt"}
    ):
        raise PhaseCalculationError("선택한 TDB 파일명이 올바르지 않습니다.")

    database, normalized_content, database_repairs = _load_database_content(
        database_id,
        content,
    )
    supported_elements = sorted(
        str(element).upper()
        for element in database.elements
        if str(element).upper() not in {"VA", "/-"}
    )
    if len(supported_elements) < 2:
        raise PhaseCalculationError("선택한 TDB에 계산 가능한 원소가 부족합니다.")
    if not database.phases:
        raise PhaseCalculationError("선택한 TDB에 계산 가능한 상이 없습니다.")
    phase_catalog = _extract_declared_phase_catalog(normalized_content)
    _validate_phase_catalogs(payload, database, phase_catalog)

    return {
        "database_id": database_id,
        "minimum_components": 2,
        "maximum_components": len(supported_elements),
        "required_elements": [],
        "supported_elements": supported_elements,
        "phase_catalog": phase_catalog,
        "database_repairs": list(database_repairs),
        "parameter_element_symbols": {"B": "BB"} if "B" in supported_elements else {},
    }, database
