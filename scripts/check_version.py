import argparse
from pathlib import Path
import re
import subprocess


class VersionCheck:
    """커밋·푸시·PR 전 버전 파일 형식과 기준 커밋 대비 증가를 검증한다."""

    def run(self) -> None:
        """기준 Git ref와 작업 파일 또는 index의 버전을 비교한다."""
        parser: argparse.ArgumentParser = argparse.ArgumentParser()
        parser.add_argument("--base", required=True)
        parser.add_argument("--staged", action="store_true")
        arguments: argparse.Namespace = parser.parse_args()
        root: Path = Path(__file__).resolve().parents[1]
        subprocess.run(["git", "rev-parse", "--verify", arguments.base + "^{commit}"], cwd=root, check=True, capture_output=True)
        files: str = subprocess.check_output(["git", "ls-tree", "--name-only", arguments.base, "--", "ver.txt"], cwd=root, text=True).strip()
        current: str = (subprocess.check_output(["git", "show", ":ver.txt"], cwd=root, text=True)
                        if arguments.staged else (root / "ver.txt").read_text(encoding="utf-8")).strip()
        current_parts: tuple[int, ...] = self.parse(current)
        if files:
            previous: str = subprocess.check_output(["git", "show", arguments.base + ":ver.txt"], cwd=root, text=True).strip()
            if current_parts <= self.parse(previous):
                raise SystemExit("ver.txt must increase from " + previous + " before committing or publishing changes")
        elif current != "0.1.0":
            raise SystemExit("Initial version must be 0.1.0")
        print("Version check passed: " + current)





    def parse(self, value: str) -> tuple[int, ...]:
        """내부 메서드: 접두사·접미사·선행 0 없는 세 자리 SemVer를 검증한다."""
        if re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", value) is None:
            raise SystemExit("Invalid version code: expected MAJOR.MINOR.PATCH")
        return tuple(int(part) for part in value.split("."))


if __name__ == "__main__":
    VersionCheck().run()
