"""실행 조성·출현 순서·미수렴에 대한 독립적인 참조 계산 검증."""

from types import SimpleNamespace
import pytest
from quality_reference import input_composition, summarize_scheil
from phase_equilibrium import PhaseCalculationError


def test_explicit_solver_weight_fractions_and_fortran_exponents():
    assert input_composition('NABT=3\nAB1=AL ! solvent\nAB2=SI\nAB3=MG\nWF2=7D-2\nWF3=0.003\n') == {
        'alloy_system': 'AL-SI-MG', 'composition': {'SI': 7.000000000000001, 'MG': .3}, 'composition_basis': 'weight_percent'}


@pytest.mark.parametrize('extra', ['AB2=FE', 'WF2=0', 'WF2=NaN', 'WF2=1.2', 'WF1=0.9', 'WF2=0.2 WF3=0.3'])
def test_ambiguous_or_invalid_input_is_never_replaced_by_defaults(extra):
    with pytest.raises(PhaseCalculationError):
        input_composition('NABT=2\nAB1=AL\nAB2=SI\nWF2=0.07\n' + extra)


def result(amounts, converged=True):
    return SimpleNamespace(temperatures=[1000, 900, 800], cum_phase_amounts=amounts, converged=converged)


def test_strict_onsets_and_simultaneous_phase_groups():
    catalog = ['LIQUID:L', 'FCC_A1:A', 'DIAMOND_A4:A']
    strict = summarize_scheil(result({'FCC_A1': [0, .1, .8], 'DIAMOND_A4': [0, 0, .2]}), catalog, 700, 1000)
    assert strict['phaseOrder'] == catalog
    tied = summarize_scheil(result({'FCC_A1': [0, .1, .8], 'DIAMOND_A4': [0, .01, .2]}), catalog, 700, 1000)
    assert tied['phaseOrder'] is None
    assert tied['onsetGroups'] == [{'temperatureK': 900., 'phases': ['DIAMOND_A4:A', 'FCC_A1:A']}]


def test_non_convergence_keeps_targets_empty_and_invalid_support_is_rejected():
    partial = summarize_scheil(result({}, converged=False), ['LIQUID:L'], 700, 1000)
    assert partial['expectedPhases'] == []
    assert partial['phaseOrder'] is None
    assert partial['converged'] is False
    with pytest.raises(PhaseCalculationError):
        summarize_scheil(result({'FCC_A1': [.1]}), ['LIQUID:L', 'FCC_A1:A'], 700, 1000)
    with pytest.raises(PhaseCalculationError):
        summarize_scheil(result({}), ['LIQUID:L'], 850, 1000)


def test_different_rows_at_the_same_temperature_do_not_establish_a_strict_order():
    path = result({'FCC_A1': [0, .1, .8], 'DIAMOND_A4': [0, 0, .2]})
    path.temperatures = [1000, 900, 900]
    summary = summarize_scheil(path, ['LIQUID:L', 'FCC_A1', 'DIAMOND_A4'], 700, 1000)
    assert summary['phaseOrder'] is None
    assert summary['onsetGroups'] == [{'temperatureK': 900, 'phases': ['DIAMOND_A4', 'FCC_A1']}]
