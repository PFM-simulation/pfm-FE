"""실제 임시 Git 이력으로 누락·충돌·승격 정책을 검증한다."""

import subprocess
import tempfile
import unittest
from pathlib import Path

from check_branch_flow import BranchFlowGuard


class BranchFlowTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.git("init", "-b", "main")
        self.git("config", "user.name", "Branch guard test")
        self.git("config", "user.email", "branch-test@example.invalid")
        self.commit("base.txt", "base")
        self.git("branch", "dev")
        self.guard = BranchFlowGuard(self.root)

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.root), *args], stderr=subprocess.DEVNULL, text=True).strip()

    def commit(self, name, value):
        (self.root / name).write_text(value)
        self.git("add", name)
        self.git("commit", "-qm", value)

    def check(self, target="dev", branch="feature", head="dev"):
        return self.guard.check(target, branch, head, "main", "dev")

    def test_equal_branches_pass(self):
        self.assertIn("PASS", self.check())

    def test_missing_main_change_fails_without_touching_checkout(self):
        self.commit("hotfix.txt", "production fix")
        before = (self.git("rev-parse", "HEAD"), self.git("status", "--porcelain"))
        with self.assertRaisesRegex(ValueError, "missing"):
            self.check()
        self.assertEqual(before, (self.git("rev-parse", "HEAD"), self.git("status", "--porcelain")))

    def test_dev_feature_and_missing_hotfix_fail(self):
        self.commit("hotfix.txt", "production fix")
        self.git("switch", "dev")
        self.commit("feature.txt", "new feature")
        with self.assertRaisesRegex(ValueError, "missing"):
            self.check()

    def test_merge_commit_only_difference_passes_with_new_dev_work(self):
        self.git("switch", "dev")
        self.commit("feature.txt", "released feature")
        self.git("switch", "main")
        self.git("merge", "--no-ff", "-m", "release", "dev")
        self.git("switch", "dev")
        self.commit("next.txt", "next feature")
        self.assertIn("PASS", self.check())

    def test_conflict_is_reported(self):
        self.commit("base.txt", "production change")
        self.git("switch", "dev")
        self.commit("base.txt", "different development change")
        with self.assertRaisesRegex(ValueError, "cleanly"):
            self.check()

    def test_feature_cannot_promote_directly_to_main(self):
        with self.assertRaisesRegex(ValueError, "current dev"):
            self.check("main", "feature")

    def test_stale_dev_head_cannot_promote(self):
        old = self.git("rev-parse", "dev")
        self.git("switch", "dev")
        self.commit("next.txt", "next feature")
        with self.assertRaisesRegex(ValueError, "current dev"):
            self.check("main", "dev", old)

    def test_current_dev_promotion_passes(self):
        self.git("switch", "dev")
        self.commit("next.txt", "next feature")
        self.assertIn("PASS", self.check("main", "dev"))

    def test_missing_ref_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "unavailable"):
            self.check(head="missing-reference")


if __name__ == "__main__":
    unittest.main()
