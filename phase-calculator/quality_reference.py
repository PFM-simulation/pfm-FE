"""실제 실행 입력으로 평형 상과 Scheil 응고 경로를 계산한다."""

from __future__ import annotations

import hashlib
import contextlib
import os
import math
import re
from typing import Any, Mapping

from phase_equilibrium import (
    PhaseCalculationError, _CALCULATION_LOCK, _database_resources, _declared_phase_name,
    _pycalphad_phase_name, _temperature_scan, _to_mole_fractions,
    calculate_possible_phases, normalize_phase_request,
)


def input_composition(text: str) -> dict[str, Any]:
    """명시된 NABT/ABn/WFn만 읽는다. 조성 기준은 solver의 질량분율이다."""
    if not isinstance(text, str) or not text or len(text.encode()) > 128 * 1024:
        raise PhaseCalculationError("실행 당시 AA_PFM_input.TXT를 확인해 주세요.")
    # 따옴표 안 주석 구분자는 보존하고 중복·다중 assignment를 묵인하지 않는다.
    rows: dict[str, str] = {}
    for line in text.splitlines():
        clean = re.split(r"!(?=(?:[^'\"]|'[^']*'|\"[^\"]*\")*$)", line, maxsplit=1)[0].strip()
        match = re.fullmatch(r"([A-Za-z][A-Za-z0-9_]*)\s*=\s*([^=]+)", clean)
        if not match:
            if re.match(r"(?i)(?:NABT|AB\d+|WF\d+)\s*=", clean):
                raise PhaseCalculationError("조성 assignment 형식을 확인해 주세요.")
            continue
        name, value = match[1].upper(), match[2].strip().strip("'\"")
        if not re.fullmatch(r"NABT|AB\d+|WF\d+", name):
            continue
        if name in rows:
            raise PhaseCalculationError(f"실행 입력에 중복 {name} 값이 있습니다.")
        rows[name] = value
    try:
        count = int(rows['NABT'])
        if not 2 <= count <= 8:
            raise ValueError()
        elements = [rows[f'AB{i}'].upper() for i in range(1, count + 1)]
        elements = [{'BB': 'B', 'CC': 'C', 'NN': 'N'}.get(item, item) for item in elements]
        if len(set(elements)) != count or any(not re.fullmatch(r'[A-Z]{1,2}', item) for item in elements):
            raise ValueError()
        composition = {}
        for i, element in enumerate(elements[1:], 2):
            raw = rows[f'WF{i}']
            if not re.fullmatch(r'[+]?\d*(?:\.\d*)?(?:[dDeE][+-]?\d+)?', raw):
                raise ValueError()
            amount = float(raw.replace('D', 'e').replace('d', 'e'))
            if not math.isfinite(amount) or not 0 < amount < 1:
                raise ValueError()
            composition[element] = amount * 100
        if sum(composition.values()) >= 100 or 'WF1' in rows:
            raise ValueError()
    except (KeyError, ValueError):
        raise PhaseCalculationError("실행 입력의 NABT·ABn·WFn 질량분율을 확인해 주세요. 누락·0 조성은 추정하지 않습니다.") from None
    return {'alloy_system': '-'.join(elements), 'composition': composition, 'composition_basis': 'weight_percent'}


def summarize_scheil(result: Any, phase_catalog: list[str], minimum_k: float, maximum_k: float) -> dict[str, Any]:
    """미수렴·유효 범위 이탈·동시 출현을 엄격한 생성 순서로 바꾸지 않는다."""
    temperatures = [float(value) for value in result.temperatures]
    if (not temperatures or len(temperatures) > 10000
            or any(not math.isfinite(t) or t < minimum_k or t > maximum_k for t in temperatures)
            or any(a < b for a, b in zip(temperatures, temperatures[1:]))):
        raise PhaseCalculationError("Scheil 계산이 TDB 유효 온도 안에서 수렴하지 않았습니다. 자동 목표를 적용하지 않았습니다.")
    if not result.converged:
        return {'expectedPhases': [], 'phaseOrder': None, 'onsetGroups': [], 'converged': False,
                'reason': 'SCHEIL_STOP_NOT_CONVERGED', 'adaptive': True, 'stepK': 5.0, 'liquidStopFraction': 0.0001,
                'phaseDetectionFraction': 1e-6, 'startTemperatureK': temperatures[0], 'endTemperatureK': temperatures[-1]}
    onsets: dict[float, list[str]] = {}
    for name, values in result.cum_phase_amounts.items():
        amounts = [float(value) for value in values]
        if len(amounts) != len(temperatures) or any(not math.isfinite(value) or value < -1e-8 or value > 1 + 1e-8 for value in amounts):
            raise PhaseCalculationError("Scheil 상분율 응답을 확인해 주세요.")
        first = next((i for i, amount in enumerate(amounts) if amount > 1e-6), None)
        if first is not None:
            onsets.setdefault(temperatures[first], []).append(_declared_phase_name(name, phase_catalog))
    liquid = _declared_phase_name('LIQUID', phase_catalog)
    groups = [{'temperatureK': temperature, 'phases': sorted(names)} for temperature, names in sorted(onsets.items(), reverse=True)]
    expected = [liquid, *(name for group in groups for name in group['phases'])]
    if not groups or len(expected) > 8 or len(set(expected)) != len(expected):
        raise PhaseCalculationError("평가 계약에서 지원하는 1–8개의 서로 다른 예상 상을 확인해 주세요.")
    ordered = [liquid, *(group['phases'][0] for group in groups)] if all(len(group['phases']) == 1 for group in groups) else None
    return {'expectedPhases': expected, 'phaseOrder': ordered, 'onsetGroups': groups,
            'converged': True, 'adaptive': True, 'stepK': 5.0, 'liquidStopFraction': 0.0001, 'phaseDetectionFraction': 1e-6,
            'startTemperatureK': temperatures[0], 'endTemperatureK': temperatures[-1]}


def calculate_quality_reference(payload: Mapping[str, Any]) -> dict[str, Any]:
    """평형 및 Scheil을 함께 실행한다. 미수렴 경로는 명시적으로 보고하고 A2/A4 자동 목표를 비워 둔다."""
    from pycalphad import Model, equilibrium, variables as v
    from pycalphad.core.utils import filter_phases
    from scheil import simulate_scheil_solidification

    composition = input_composition(payload.get('solver_input'))
    request_payload = {**payload, **composition}
    equilibrium_result = calculate_possible_phases(request_payload)
    definition, database = _database_resources(request_payload)
    request = normalize_phase_request(request_payload, definition)
    components = [*request['components'], 'VA']
    declared = {_pycalphad_phase_name(name) for name in definition['phase_catalog']}
    phases = [name for name in filter_phases(database, components) if name in declared]
    if 'LIQUID' not in phases:
        raise PhaseCalculationError("Scheil 계산에 LIQUID 상이 필요합니다.")
    points, models, bounds = _temperature_scan(database, components, phases, Model, v)
    fractions = _to_mole_fractions(request['composition_percent'], request['composition_basis'], database)
    conditions = {v.X(element): fractions[element] for element in request['components'][1:]}
    with _CALCULATION_LOCK:
        initial = equilibrium(database, components, phases, {**conditions, v.T: points[-1], v.P: request['pressure_pa'], v.N: 1}, model=models)
        entries = [(str(name), float(amount)) for name, amount in zip(initial.Phase.values.ravel(), initial.NP.values.ravel()) if math.isfinite(float(amount)) and float(amount) > 1e-8]
        if not entries or any(name != 'LIQUID' for name, _ in entries) or abs(sum(amount for _, amount in entries) - 1) > 1e-6:
            raise PhaseCalculationError("TDB 유효 상한에서 단일 액상을 확인하지 못했습니다. Scheil 시작 조건을 확인해 주세요.")
        # Scheil 0.2 prints debug phase names even with verbose=False; keep the JSON transport clean.
        with open(os.devnull, 'w') as sink, contextlib.redirect_stdout(sink):
            result = simulate_scheil_solidification(database, components, phases, conditions, points[-1],
                step_temperature=5.0, stop=0.0001, eq_kwargs={'model': models}, verbose=False)
    scheil = summarize_scheil(result, definition['phase_catalog'], points[0], points[-1])
    return {'engine': 'pycalphad+scheil', 'database': request['database'],
            'inputSha256': hashlib.sha256(payload['solver_input'].encode()).hexdigest(),
            'tdbSha256': hashlib.sha256(payload['database_content'].encode()).hexdigest(),
            'compositionPercent': request['composition_percent'], 'compositionBasis': 'weight_percent',
            'equilibriumPhases': [row['name'] for row in equilibrium_result['possible_phases']],
            'temperatureRange': bounds, 'databaseRepairs': definition['database_repairs'], 'scheil': scheil}
