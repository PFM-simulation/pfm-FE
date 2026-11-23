"""Historical imports preserve evidence without covering any current source change."""

from copy import deepcopy
import importlib.util
from pathlib import Path
import unittest

from scripts import check_common_principles as gate

spec = importlib.util.spec_from_file_location("governance_fixtures", Path(__file__).with_name("test_common_principles_governance.py"))
fixtures = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixtures)


class HistoricalImportTests(unittest.TestCase):
    setUp = fixtures.CommonPrinciplesGovernanceTests.setUp
    git = fixtures.CommonPrinciplesGovernanceTests.git
    complete = fixtures.CommonPrinciplesGovernanceTests.complete
    save = fixtures.CommonPrinciplesGovernanceTests.save

    def prepare_import(self, scope=None):
        (self.root / "source.py").write_text("value = 2\n")
        self.save()
        gate.seal_assessment(self.root, self.path)
        self.git("add", ".")
        self.git("commit", "-qm", "historical reviewed change")
        historical = self.git("rev-parse", "HEAD")
        (self.root / "source.py").write_text("value = 3\n")
        receipt = gate.new_assessment(self.root, "integration", self.base, scope or ["source.py", "evidence.md"])
        for rule in receipt["rules"]:
            rule.update(status="compliant", rationale="Review current integration separately from immutable imported history.", evidence=["evidence.md"])
        receipt["historical_import_commits"] = [historical]
        path = self.root / gate.ASSESSMENTS / "integration.json"
        gate.write_json(path, receipt)
        gate.seal_assessment(self.root, path)
        return path, historical

    def test_imported_history_and_new_current_review_pass(self):
        self.prepare_import()
        self.assertEqual([], gate.check_changes(self.root, self.base))

    def test_imported_history_grants_no_source_coverage(self):
        self.prepare_import(scope=["evidence.md"])
        self.assertTrue(any("source.py" in e and "no current" in e for e in gate.check_changes(self.root, self.base)))

    def test_modified_historical_record_is_not_an_import(self):
        self.prepare_import()
        old = gate.read_json(self.path)
        old["rules"][0]["rationale"] = "Changed historical explanation must not be ignored."
        gate.write_json(self.path, old)
        self.assertTrue(any("source changed" in e for e in gate.check_changes(self.root, self.base)))

    def test_unsealed_receipt_cannot_authorize_import(self):
        path, _ = self.prepare_import()
        receipt = gate.read_json(path)
        receipt["reviewed_at"] = None
        gate.write_json(path, receipt)
        self.assertTrue(any("sealed current" in e for e in gate.check_changes(self.root, self.base)))

    def test_nonancestor_import_is_rejected(self):
        path, _ = self.prepare_import()
        receipt = gate.read_json(path)
        receipt["historical_import_commits"] = ["f" * 40]
        gate.write_json(path, receipt)
        self.assertTrue(any("not an ancestor" in e for e in gate.check_changes(self.root, self.base)))

    def test_existing_base_assessment_is_still_immutable(self):
        path, historical = self.prepare_import()
        old = gate.read_json(self.path)
        old["rules"][0]["rationale"] = "A base assessment may not be rewritten during synchronization."
        gate.write_json(self.path, old)
        self.assertTrue(any("immutable" in e for e in gate.check_changes(self.root, historical)))

    def test_source_mutation_after_current_seal_still_fails(self):
        self.prepare_import()
        (self.root / "source.py").write_text("value = 4\n")
        self.assertTrue(any("source changed" in e for e in gate.check_changes(self.root, self.base)))


if __name__ == "__main__":
    unittest.main()
