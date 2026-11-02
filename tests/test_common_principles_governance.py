"""Portable stdlib tests for the shared development policy gate."""
from __future__ import annotations

from copy import deepcopy
from datetime import date, timedelta
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from scripts import check_common_principles as gate

ROOT = Path(__file__).resolve().parents[1]


class CommonPrinciplesGovernanceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for relative in (gate.POLICY_PATH, gate.LOCK_PATH):
            target = self.root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / relative, target)
        (self.root / "source.py").write_text("value = 1\n", encoding="utf-8")
        (self.root / "evidence.md").write_text("Behavior verified by focused regression review.\n", encoding="utf-8")
        self.git("init", "-q")
        self.git("config", "user.name", "Policy Test")
        self.git("config", "user.email", "policy@example.invalid")
        self.git("add", ".")
        self.git("commit", "-qm", "baseline")
        self.base = self.git("rev-parse", "HEAD")
        self.assessment = gate.new_assessment(self.root, "current-task", self.base, ["source.py", "evidence.md"])
        self.path = self.root / gate.ASSESSMENTS / "current-task.json"

    def git(self, *args: str) -> str:
        return subprocess.run(["git", *args], cwd=self.root, text=True, capture_output=True, check=True).stdout.strip()

    def complete(self) -> dict:
        assessment = deepcopy(self.assessment)
        for rule in assessment["rules"]:
            rule.update(status="compliant", rationale=f"{rule['id']} reviewed for this bounded source change.", evidence=["evidence.md"])
        return assessment

    def save(self, assessment: dict | None = None) -> None:
        gate.write_json(self.path, assessment or self.complete())

    def test_repository_policy_matches_pin(self) -> None:
        self.assertEqual(gate.check_policy(ROOT), [])

    def test_new_task_starts_pending_and_cannot_claim_compliance(self) -> None:
        self.assertEqual({r["status"] for r in self.assessment["rules"]}, {"pending"})
        self.assertTrue(any("unresolved" in e for e in gate.check_assessment(self.root, self.assessment)))

    def test_rule_omission_and_duplicate_are_rejected(self) -> None:
        for rules in (self.complete()["rules"][:-1], self.complete()["rules"] + [self.complete()["rules"][0]]):
            assessment = self.complete()
            assessment["rules"] = rules
            self.assertTrue(any("exactly once" in e for e in gate.check_assessment(self.root, assessment)))

    def test_policy_version_and_hash_drift_are_rejected(self) -> None:
        for key in ("version", "sha256", "policy_id"):
            assessment = self.complete()
            assessment["policy"][key] = "stale"
            self.assertTrue(gate.check_assessment(self.root, assessment))
        path = self.root / gate.POLICY_PATH
        path.write_text(path.read_text() + "\n")
        self.assertTrue(any("lock" in e for e in gate.check_policy(self.root)))

    def test_missing_policy_is_blocking(self) -> None:
        (self.root / gate.POLICY_PATH).unlink()
        self.assertTrue(gate.check_policy(self.root))

    def test_not_applicable_requires_reason_and_evidence(self) -> None:
        assessment = self.complete()
        rule = assessment["rules"][0]
        rule.update(status="not_applicable", rationale="N/A", evidence=[])
        self.assertGreaterEqual(len(gate.check_assessment(self.root, assessment)), 2)
        rule.update(rationale="Documentation-only change leaves scientific values untouched.", evidence=["source.py"])
        self.assertEqual(gate.check_assessment(self.root, assessment), [])

    def test_missing_or_outside_evidence_is_rejected(self) -> None:
        for reference in ("missing.md", "../outside.md", "/etc/passwd", None):
            assessment = self.complete()
            assessment["rules"][0]["evidence"] = [reference]
            self.assertTrue(gate.check_assessment(self.root, assessment))

    def exception(self) -> dict:
        return {"reason": "Diagnostic output requires exact raw syntax.",
                "alternatives": "Readable summary accompanies requested raw syntax.",
                "impact": "Only the explicit diagnostic response contains raw values.",
                "scope": "Explicit diagnostic requests in this task only.",
                "expires_on": str(date.today() + timedelta(days=7)),
                "approval": {"status": "approved", "reviewer": "requesting-user", "reference": "evidence.md"}}

    def test_hard_principles_reject_even_complete_approved_exception(self) -> None:
        for rule_id in ("CP01", "CP02", "CP05"):
            assessment = self.complete()
            rule = next(r for r in assessment["rules"] if r["id"] == rule_id)
            rule.update(status="exception", exception=self.exception())
            self.assertTrue(any("prohibited" in e for e in gate.check_assessment(self.root, assessment)))

    def test_soft_exception_requires_all_fields_and_recorded_approval(self) -> None:
        assessment = self.complete()
        rule = assessment["rules"][5]
        rule.update(status="exception", exception=self.exception())
        self.assertEqual(gate.check_assessment(self.root, assessment), [])
        for field in ("reason", "alternatives", "impact", "scope", "expires_on", "approval"):
            broken = deepcopy(assessment)
            del broken["rules"][5]["exception"][field]
            self.assertTrue(gate.check_assessment(self.root, broken), field)
        rule["exception"]["approval"]["status"] = "pending"
        self.assertTrue(gate.check_assessment(self.root, assessment))

    def test_expired_exception_is_blocking(self) -> None:
        assessment = self.complete()
        assessment["rules"][5].update(status="exception", exception=self.exception())
        assessment["rules"][5]["exception"]["expires_on"] = "2000-01-01"
        self.assertTrue(any("expired" in e for e in gate.check_assessment(self.root, assessment)))

    def test_seal_does_not_complete_pending_review(self) -> None:
        self.save(self.assessment)
        with self.assertRaisesRegex(ValueError, "unresolved"):
            gate.seal_assessment(self.root, self.path)

    def test_current_diff_requires_current_assessment(self) -> None:
        (self.root / "source.py").write_text("value = 2\n")
        self.assertTrue(any("no principle assessment" in e for e in gate.check_changes(self.root, self.base)))
        self.save()
        self.assertTrue(any("sealed" in e for e in gate.check_changes(self.root, self.base)))
        gate.seal_assessment(self.root, self.path)
        self.assertEqual(gate.check_changes(self.root, self.base), [])

    def test_source_edit_after_seal_requires_new_review(self) -> None:
        (self.root / "source.py").write_text("value = 2\n")
        self.save()
        gate.seal_assessment(self.root, self.path)
        (self.root / "source.py").write_text("value = 3\n")
        self.assertTrue(any("changed after" in e for e in gate.check_changes(self.root, self.base)))

    def test_unreviewed_added_file_and_removed_file_are_detected(self) -> None:
        self.save()
        gate.seal_assessment(self.root, self.path)
        (self.root / "new.py").write_text("unreviewed = True\n")
        (self.root / "source.py").unlink()
        errors = gate.check_changes(self.root, self.base)
        self.assertTrue(any("new.py" in e for e in errors))
        self.assertTrue(any("source.py" in e for e in errors))

    def test_changed_scope_cannot_cover_unapproved_file(self) -> None:
        self.save()
        assessment = gate.seal_assessment(self.root, self.path)
        assessment["reviewed_files"] = {"evidence.md": gate.digest(self.root / "evidence.md")}
        assessment["allowed_paths"] = ["source.py"]
        gate.write_json(self.path, assessment)
        self.assertTrue(any("outside declared scope" in e for e in gate.check_changes(self.root, self.base)))

    def test_historical_completed_assessment_does_not_cover_future_source(self) -> None:
        self.save()
        gate.seal_assessment(self.root, self.path)
        self.git("add", ".")
        self.git("commit", "-qm", "old completed task")
        base = self.git("rev-parse", "HEAD")
        (self.root / "source.py").write_text("value = 2\n")
        self.assertTrue(any("historical" in e for e in gate.check_changes(self.root, base)))

    def test_historical_assessment_cannot_be_deleted_or_rewritten(self) -> None:
        self.save()
        gate.seal_assessment(self.root, self.path)
        self.git("add", ".")
        self.git("commit", "-qm", "completed review")
        base = self.git("rev-parse", "HEAD")
        self.path.write_text(self.path.read_text() + "\n")
        self.assertTrue(any("immutable" in e for e in gate.check_changes(self.root, base)))
        self.path.unlink()
        self.assertTrue(gate.check_changes(self.root, base))

    def test_explicit_head_must_match_checked_out_commit(self) -> None:
        self.git("commit", "--allow-empty", "-qm", "new head")
        self.assertTrue(any("checked-out" in e for e in gate.check_changes(self.root, self.base, self.base)))

    def test_explicit_head_rejects_uncommitted_source(self) -> None:
        (self.root / "source.py").write_text("value = 2\n")
        self.assertTrue(any("clean checked-out" in e for e in gate.check_changes(self.root, self.base, self.base)))

    def test_task_packet_omission_cannot_use_completed_legacy_status(self) -> None:
        self.assertTrue(gate.task_errors(self.root, {"task_id": "old-task", "status": "completed"}))

    def test_changed_task_packet_requires_its_current_assessment(self) -> None:
        self.save()
        gate.seal_assessment(self.root, self.path)
        gate.write_json(self.root / ".ai-harness/tasks/legacy.json", {"task_id": "legacy", "status": "completed"})
        self.assertTrue(any("changed task" in e for e in gate.check_changes(self.root, self.base)))

    def test_policy_change_requires_version_update_even_with_new_lock(self) -> None:
        policy = self.root / gate.POLICY_PATH
        policy.write_text(policy.read_text() + "\n")
        lock = gate.read_json(self.root / gate.LOCK_PATH)
        lock["policy"] = gate.policy_identity(self.root)
        gate.write_json(self.root / gate.LOCK_PATH, lock)
        assessment = self.complete()
        assessment["policy"] = gate.policy_identity(self.root)
        assessment["allowed_paths"] += ["policies/**"]
        self.save(assessment)
        gate.seal_assessment(self.root, self.path)
        self.assertTrue(any("version update" in e for e in gate.check_changes(self.root, self.base)))

    def test_custom_task_checks_cannot_omit_mandatory_checks(self) -> None:
        for task in ({}, {"required_checks": []}, {"required_checks": ["one-check"]}):
            self.assertTrue(set(gate.MANDATORY_CHECKS).issubset(gate.effective_checks(task)))


if __name__ == "__main__":
    unittest.main()
