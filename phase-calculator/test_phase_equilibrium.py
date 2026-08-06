from __future__ import annotations

import sys
import unittest
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from api.phase_calculator import calculate_payload
from phase_equilibrium import (
    PhaseCalculationError,
    calculate_possible_phases,
    normalize_phase_request,
    phase_calculator_config,
)


class PossiblePhaseCalculatorTest(unittest.TestCase):
    def test_vercel_python_function_uses_the_same_calculator(self) -> None:
        status, result = calculate_payload(
            {
                "alloy_system": "Al-Si",
                "composition": {"SI": 7},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(status, 200)
        self.assertEqual(
            {phase["name"] for phase in result["possible_phases"]},
            {"DIAMOND_A4", "FCC_A1", "LIQUID"},
        )

    def test_config_matches_the_embedded_calculator_contract(self) -> None:
        config = phase_calculator_config()
        self.assertEqual(
            config["supported_elements"],
            ["AL", "CU", "FE", "MG", "MN", "NI", "SI", "ZN"],
        )
        self.assertEqual(config["automatic_components"], ["VA"])
        self.assertEqual(
            [basis["id"] for basis in config["composition_bases"]],
            ["weight_percent", "mole_percent"],
        )
        self.assertEqual(len(config["examples"]), 2)

    def test_balance_and_weight_percent_are_normalized(self) -> None:
        request = normalize_phase_request(
            {
                "alloy_system": "Al-Si",
                "composition": {"SI": 7},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(request["balance_component"], "AL")
        self.assertEqual(request["composition_percent"], {"AL": 93.0, "SI": 7.0})

    def test_rejects_elements_outside_the_bundled_tdb(self) -> None:
        with self.assertRaisesRegex(PhaseCalculationError, "지원하지 않는 원소"):
            normalize_phase_request(
                {
                    "alloy_system": "Al-Ti",
                    "composition": {"TI": 1},
                    "composition_basis": "weight_percent",
                }
            )

    def test_returns_only_possible_phase_names_for_al_si(self) -> None:
        result = calculate_possible_phases(
            {
                "alloy_system": "Al-Si",
                "composition": {"SI": 7},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(
            {phase["name"] for phase in result["possible_phases"]},
            {"DIAMOND_A4", "FCC_A1", "LIQUID"},
        )
        self.assertNotIn("database", result)
        self.assertNotIn("stable_phases", result)


if __name__ == "__main__":
    unittest.main()
