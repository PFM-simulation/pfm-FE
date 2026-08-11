from __future__ import annotations

import re
import sys
import unittest
from pathlib import Path
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from api.phase_calculator import calculate_payload
from phase_equilibrium import (
    PhaseCalculationError,
    _extract_declared_phase_catalog,
    _order_declared_phases_for_liquid_matrix,
    calculate_possible_phases,
    normalize_phase_request,
    phase_calculator_config,
)


class PossiblePhaseCalculatorTest(unittest.TestCase):
    @staticmethod
    def database_content(filename: str) -> str:
        return (Path(__file__).resolve().parent / "data" / filename).read_text(encoding="utf-8")

    @classmethod
    def phase_catalog(cls, filename: str) -> list[str]:
        return [
            name.split(":", 1)[0]
            for name in re.findall(
                r"(?im)^\s*PHASE\s+([^\s!]+)",
                cls.database_content(filename),
            )
        ]

    def test_vercel_python_function_uses_the_same_calculator(self) -> None:
        status, result = calculate_payload(
            {
                "database": "Al2022_GIGA_pycalphad.TXT",
                "database_content": self.database_content("Al2022_GIGA_pycalphad.TXT"),
                "phase_catalog": self.phase_catalog("Al2022_GIGA_pycalphad.TXT"),
                "alloy_system": "Al-Si",
                "composition": {"SI": 7},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(status, 200)
        self.assertEqual(
            {phase["name"] for phase in result["possible_phases"]},
            {"DIAMOND_A4", "FCC_A1", "LIQUID:L"},
        )
        self.assertEqual(result["possible_phases"][0]["name"], "LIQUID:L")

    def test_config_declares_backend_json_as_the_metadata_source(self) -> None:
        config = phase_calculator_config()
        self.assertEqual(config["metadata_source"], "backend_tdb_json")
        self.assertEqual(config["automatic_components"], ["VA", "/-"])
        self.assertEqual(
            [basis["id"] for basis in config["composition_bases"]],
            ["weight_percent", "mole_percent"],
        )
        self.assertEqual(len(config["examples"]), 2)
        self.assertEqual(
            config["possible_phase_scan"],
            {
                "unit": "degC",
                "requested_minimum": 300.0,
                "requested_maximum": 3000.0,
                "step": 25.0,
                "extrapolate_tdb_models": False,
                "validity_policy": "common_candidate_phase_interval",
            },
        )
        self.assertNotIn("databases", config)
        self.assertNotIn("supported_elements", config)

    def test_balance_and_weight_percent_are_normalized(self) -> None:
        request = normalize_phase_request(
            {
                "database": "Al2022_GIGA_pycalphad.TXT",
                "database_content": self.database_content("Al2022_GIGA_pycalphad.TXT"),
                "phase_catalog": self.phase_catalog("Al2022_GIGA_pycalphad.TXT"),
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
                    "phase_catalog": self.phase_catalog("Al2022_GIGA_pycalphad.TXT"),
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
                    "phase_catalog": self.phase_catalog("Al2022_GIGA_pycalphad.TXT"),
                    "alloy_system": "Al-Si",
                    "composition": {"SI": 7},
                    "composition_basis": "weight_percent",
                }
            )
        conditions = equilibrium_mock.call_args.args[3]
        self.assertEqual(conditions[v.T][0], 573.15)
        self.assertEqual(conditions[v.T][-1], 2898.15)
        self.assertTrue(
            all(
                model.extrapolate_temperature_bounds is False
                for model in equilibrium_mock.call_args.kwargs["model"].values()
            )
        )
        self.assertEqual(
            {phase["name"] for phase in result["possible_phases"]},
            {"DIAMOND_A4", "FCC_A1", "LIQUID:L"},
        )
        self.assertEqual(result["possible_phases"][0]["name"], "LIQUID:L")
        self.assertEqual(result["temperature_range"]["requested_maximum_c"], 3000.0)
        self.assertEqual(result["temperature_range"]["calculated_maximum_c"], 2625.0)
        self.assertTrue(result["temperature_range"]["limited_by_tdb"])
        self.assertEqual(result["database_repairs"], [])
        self.assertEqual(result["database"], "Al2022_GIGA_pycalphad.TXT")
        self.assertNotIn("stable_phases", result)

    def test_preserves_exact_phase_names_from_the_tdb_declarations(self) -> None:
        phase_catalog = _extract_declared_phase_catalog(
            self.database_content("Al2022_GIGA_pycalphad.TXT")
        )
        self.assertIn("LIQUID:L", phase_catalog)
        self.assertIn("Mg2Zn3", phase_catalog)
        self.assertIn("MgZn", phase_catalog)
        self.assertIn("Mg7Zn3", phase_catalog)

    def test_ndfeb_database_uses_its_elements_aliases_and_phase_catalog(self) -> None:
        result = calculate_possible_phases(
            {
                "database": "NDFEB_minimal.TDB",
                "database_content": self.database_content("NDFEB_minimal.TDB"),
                "phase_catalog": self.phase_catalog("NDFEB_minimal.TDB"),
                "alloy_system": "FE-ND-BB",
                "composition": {"ND": 30, "BB": 0.93},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(result["components"], ["FE", "ND", "B"])
        self.assertEqual(result["database"], "NDFEB_minimal.TDB")
        self.assertEqual(
            {phase["name"] for phase in result["possible_phases"]},
            {"BCC_A2", "DHCP", "FCC_A1", "FE14ND2B", "LIQUID:L"},
        )
        self.assertEqual(result["possible_phases"][0]["name"], "LIQUID:L")

    def test_rejects_phase_results_without_the_exact_liquid_matrix_name(self) -> None:
        with self.assertRaisesRegex(PhaseCalculationError, "LIQUID:L"):
            _order_declared_phases_for_liquid_matrix(
                ["FCC_A1", "LIQUID"],
                ["FCC_A1", "LIQUID"],
            )

    def test_rejects_phase_results_without_a_liquid_phase(self) -> None:
        with self.assertRaisesRegex(PhaseCalculationError, "LIQUID:L"):
            _order_declared_phases_for_liquid_matrix(
                ["FCC_A1", "DIAMOND_A4"],
                ["FCC_A1", "DIAMOND_A4", "LIQUID:L"],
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
                "phase_catalog": self.phase_catalog("NDFEB_minimal.TDB"),
                "alloy_system": "FE-ND-B",
                "composition": {"ND": 30, "B": 0.93},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(result["database"], "runtime-name-not-in-local-catalog.TDB")
        self.assertEqual(result["components"], ["FE", "ND", "B"])
        self.assertIn("LIQUID:L", {phase["name"] for phase in result["possible_phases"]})

    def test_normalizes_crlf_from_backend_preview_json_before_pycalphad_parsing(self) -> None:
        backend_content = "\ufeff\r\n" + self.database_content("NDFEB_minimal.TDB").replace(
            "\n",
            "\r\n",
        )
        result = calculate_possible_phases(
            {
                "database": "NDFEB_minimal.TDB",
                "database_content": backend_content,
                "phase_catalog": self.phase_catalog("NDFEB_minimal.TDB"),
                "alloy_system": "FE-ND-B",
                "composition": {"ND": 30, "B": 0.93},
                "composition_basis": "weight_percent",
            }
        )
        self.assertIn("FE14ND2B", {phase["name"] for phase in result["possible_phases"]})

    def test_repairs_a_backend_preview_that_lost_all_command_terminators(self) -> None:
        backend_content = self.database_content("NDFEB_minimal.TDB").replace("!", "")
        result = calculate_possible_phases(
            {
                "database": "NDFEB_minimal.TDB",
                "database_content": backend_content,
                "phase_catalog": self.phase_catalog("NDFEB_minimal.TDB"),
                "alloy_system": "FE-ND-B",
                "composition": {"ND": 30, "B": 0.93},
                "composition_basis": "weight_percent",
            }
        )
        self.assertIn("LIQUID:L", {phase["name"] for phase in result["possible_phases"]})
        self.assertIn("missing_command_terminators", result["database_repairs"])

    def test_repairs_the_combined_legacy_al_preview_transport_damage(self) -> None:
        backend_content, operator_count = re.subn(
            r"(?<=T)\s+\+(?=\.6612\*GHSERAL)",
            "\n     ",
            self.database_content("Al2022_GIGA_pycalphad.TXT"),
            count=1,
        )
        backend_content, reference_count = re.subn(
            r"\bN\s*!",
            "N REF: TEST_SOURCE !",
            backend_content,
            count=1,
        )
        self.assertEqual((operator_count, reference_count), (1, 1))
        backend_content = backend_content.replace("!", "")

        result = calculate_possible_phases(
            {
                "database": "Al2022_GIGA_pycalphad_pycalphad.TXT",
                "database_content": backend_content,
                "phase_catalog": self.phase_catalog("Al2022_GIGA_pycalphad.TXT"),
                "alloy_system": "Al-Si",
                "composition": {"SI": 7},
                "composition_basis": "weight_percent",
            }
        )
        self.assertEqual(
            result["database_repairs"],
            [
                "missing_command_terminators",
                "legacy_reference_annotations",
                "missing_ghser_operator",
            ],
        )
        self.assertIn("LIQUID:L", {phase["name"] for phase in result["possible_phases"]})

    def test_rejects_phase_capabilities_that_do_not_match_the_preview(self) -> None:
        with self.assertRaisesRegex(PhaseCalculationError, "phase 목록이 일치하지 않습니다"):
            calculate_possible_phases(
                {
                    "database": "NDFEB_minimal.TDB",
                    "database_content": self.database_content("NDFEB_minimal.TDB"),
                    "phase_catalog": ["LIQUID", "FCC_A1"],
                    "alloy_system": "FE-ND-B",
                    "composition": {"ND": 30, "B": 0.93},
                    "composition_basis": "weight_percent",
                }
            )

    def test_ignores_legacy_tdb_reference_annotations(self) -> None:
        backend_content, replacement_count = re.subn(
            r"\bN\s*!",
            "N REF: TEST_SOURCE !",
            self.database_content("NDFEB_minimal.TDB"),
            count=1,
        )
        self.assertEqual(replacement_count, 1)
        result = calculate_possible_phases(
            {
                "database": "NDFEB_minimal.TDB",
                "database_content": backend_content,
                "phase_catalog": self.phase_catalog("NDFEB_minimal.TDB"),
                "alloy_system": "FE-ND-B",
                "composition": {"ND": 30, "B": 0.93},
                "composition_basis": "weight_percent",
            }
        )
        self.assertIn("legacy_reference_annotations", result["database_repairs"])

    def test_repairs_legacy_wrapped_ghser_term_without_an_operator(self) -> None:
        backend_content, replacement_count = re.subn(
            r"(?<=T)\s+\+(?=\.6612\*GHSERAL)",
            "\n     ",
            self.database_content("Al2022_GIGA_pycalphad.TXT"),
            count=1,
        )
        self.assertEqual(replacement_count, 1)
        result = calculate_possible_phases(
            {
                "database": "Al2022_GIGA_pycalphad.TXT",
                "database_content": backend_content,
                "phase_catalog": self.phase_catalog("Al2022_GIGA_pycalphad.TXT"),
                "alloy_system": "Al-Si",
                "composition": {"SI": 7},
                "composition_basis": "weight_percent",
            }
        )
        self.assertIn("missing_ghser_operator", result["database_repairs"])


if __name__ == "__main__":
    unittest.main()
