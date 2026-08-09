from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from api.phase_calculator import calculate_payload
from phase_equilibrium import (
    PhaseCalculationError,
    calculate_possible_phases,
    normalize_phase_request,
    phase_calculator_config,
)


class PossiblePhaseCalculatorTest(unittest.TestCase):
    @staticmethod
    def database_content(filename: str) -> str:
        return (Path(__file__).resolve().parent / "data" / filename).read_text(encoding="utf-8")

    def test_vercel_python_function_uses_the_same_calculator(self) -> None:
        status, result = calculate_payload(
            {
                "database": "Al2022_GIGA_pycalphad.TXT",
                "database_content": self.database_content("Al2022_GIGA_pycalphad.TXT"),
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

    def test_config_declares_backend_json_as_the_metadata_source(self) -> None:
        config = phase_calculator_config()
        self.assertEqual(config["metadata_source"], "backend_tdb_json")
        self.assertEqual(config["automatic_components"], ["VA", "/-"])
        self.assertEqual(
            [basis["id"] for basis in config["composition_bases"]],
            ["weight_percent", "mole_percent"],
        )
        self.assertEqual(len(config["examples"]), 2)
        self.assertNotIn("databases", config)
        self.assertNotIn("supported_elements", config)

    def test_balance_and_weight_percent_are_normalized(self) -> None:
        request = normalize_phase_request(
            {
                "database": "Al2022_GIGA_pycalphad.TXT",
                "database_content": self.database_content("Al2022_GIGA_pycalphad.TXT"),
                "alloy_system": "Al-Si",
                "composition": {"SI": 7},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(request["balance_component"], "AL")
        self.assertEqual(request["composition_percent"], {"AL": 93.0, "SI": 7.0})

    def test_rejects_elements_outside_the_backend_tdb_content(self) -> None:
        with self.assertRaisesRegex(PhaseCalculationError, "지원하지 않는 원소"):
            normalize_phase_request(
                {
                    "database": "Al2022_GIGA_pycalphad.TXT",
                    "database_content": self.database_content("Al2022_GIGA_pycalphad.TXT"),
                    "alloy_system": "Al-Ti",
                    "composition": {"TI": 1},
                    "composition_basis": "weight_percent",
                }
            )

    def test_returns_only_possible_phase_names_for_al_si(self) -> None:
        from pycalphad import equilibrium, variables as v

        with patch("pycalphad.equilibrium", wraps=equilibrium) as equilibrium_mock:
            result = calculate_possible_phases(
                {
                    "database": "Al2022_GIGA_pycalphad.TXT",
                    "database_content": self.database_content("Al2022_GIGA_pycalphad.TXT"),
                    "alloy_system": "Al-Si",
                    "composition": {"SI": 7},
                    "composition_basis": "weight_percent",
                }
            )
        conditions = equilibrium_mock.call_args.args[3]
        self.assertEqual(conditions[v.T], (573.15, 3273.15, 25.0))
        self.assertEqual(
            {phase["name"] for phase in result["possible_phases"]},
            {"DIAMOND_A4", "FCC_A1", "LIQUID"},
        )
        self.assertEqual(result["database"], "Al2022_GIGA_pycalphad.TXT")
        self.assertNotIn("stable_phases", result)

    def test_ndfeb_database_uses_its_elements_aliases_and_phase_catalog(self) -> None:
        result = calculate_possible_phases(
            {
                "database": "NDFEB_minimal.TDB",
                "database_content": self.database_content("NDFEB_minimal.TDB"),
                "alloy_system": "FE-ND-BB",
                "composition": {"ND": 30, "BB": 0.93},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(result["components"], ["FE", "ND", "B"])
        self.assertEqual(result["database"], "NDFEB_minimal.TDB")
        self.assertEqual(
            {phase["name"] for phase in result["possible_phases"]},
            {"BCC_A2", "DHCP", "FCC_A1", "FE14ND2B", "LIQUID"},
        )

    def test_rejects_a_calculation_without_backend_preview_content(self) -> None:
        with self.assertRaisesRegex(PhaseCalculationError, "preview JSON"):
            calculate_possible_phases(
                {
                    "database": "NDFEB_minimal.TDB",
                    "alloy_system": "FE-ND",
                    "composition": {"ND": 30},
                    "composition_basis": "weight_percent",
                }
            )

    def test_calculates_from_backend_preview_content_without_local_catalog_lookup(self) -> None:
        result = calculate_possible_phases(
            {
                "database": "runtime-name-not-in-local-catalog.TDB",
                "database_content": self.database_content("NDFEB_minimal.TDB"),
                "alloy_system": "FE-ND-B",
                "composition": {"ND": 30, "B": 0.93},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(result["database"], "runtime-name-not-in-local-catalog.TDB")
        self.assertEqual(result["components"], ["FE", "ND", "B"])
        self.assertIn("LIQUID", {phase["name"] for phase in result["possible_phases"]})

    def test_normalizes_crlf_from_backend_preview_json_before_pycalphad_parsing(self) -> None:
        backend_content = "\ufeff\r\n" + self.database_content("NDFEB_minimal.TDB").replace(
            "\n",
            "\r\n",
        )
        result = calculate_possible_phases(
            {
                "database": "NDFEB_minimal.TDB",
                "database_content": backend_content,
                "alloy_system": "FE-ND-B",
                "composition": {"ND": 30, "B": 0.93},
                "composition_basis": "weight_percent",
            }
        )
        self.assertIn("FE14ND2B", {phase["name"] for phase in result["possible_phases"]})


if __name__ == "__main__":
    unittest.main()
