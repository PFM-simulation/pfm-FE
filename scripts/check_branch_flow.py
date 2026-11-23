"""개발 브랜치의 운영 변경 누락과 승격 경로를 읽기 전용으로 검사한다."""

import argparse
import subprocess
from pathlib import Path


class BranchFlowGuard:
    """커밋 개수 대신 가상 병합 결과로 실제 반영 여부를 확인한다."""

    def __init__(self, repository):
        self.repository = Path(repository)

    def git(self, *arguments):
        return subprocess.run(
            ["git", "-C", str(self.repository), *arguments],
            capture_output=True, text=True, check=False,
        )

    def commit(self, reference):
        result = self.git("rev-parse", "--verify", "--end-of-options", reference + "^{commit}")
        if result.returncode:
            raise ValueError("Required Git reference is unavailable: " + reference)
        return result.stdout.strip()

    def check(self, target, head_branch, head, main, dev):
        """main 승격은 실제 dev HEAD만 허용하고 dev의 main 누락을 거부한다."""
        head_sha = self.commit(head)
        main_sha = self.commit(main)
        if target == "main":
            if head_branch != "dev" or head_sha != self.commit(dev):
                raise ValueError("Promote the current dev branch to main after development validation.")
        elif target != "dev":
            raise ValueError("Only dev and main are supported targets.")

        if self.git("merge-base", "--is-ancestor", main_sha, head_sha).returncode == 0:
            return "PASS: the candidate includes main history."

        # 이 명령은 임시 Git 객체만 만들며 branch/index/working tree를 바꾸지 않는다.
        merged = self.git("merge-tree", "--write-tree", main_sha, head_sha)
        if merged.returncode:
            raise ValueError("Main cannot merge cleanly into the candidate. Synchronize main into dev first.")
        merged_tree = merged.stdout.splitlines()[0]
        head_tree = self.git("rev-parse", head_sha + "^{tree}").stdout.strip()
        if merged_tree != head_tree:
            raise ValueError("Main contains file changes missing from the candidate. Synchronize main into dev first.")
        return "PASS: main adds no file changes (merge-only history differences are allowed)."


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository", default=".")
    parser.add_argument("--target-branch", required=True, choices=["dev", "main"])
    parser.add_argument("--head-branch", required=True)
    parser.add_argument("--head", default="HEAD")
    parser.add_argument("--main", default="origin/main")
    parser.add_argument("--dev", default="origin/dev")
    args = parser.parse_args()
    try:
        message = BranchFlowGuard(args.repository).check(
            args.target_branch, args.head_branch, args.head, args.main, args.dev,
        )
    except ValueError as error:
        print("FAIL: " + str(error))
        return 1
    print(message)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
