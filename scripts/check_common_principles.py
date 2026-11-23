#!/usr/bin/env python3
"""Offline, shared development gate for PFM common principles (stdlib only)."""
from __future__ import annotations

import argparse
from datetime import date, datetime, timezone
import fnmatch
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from typing import Any

POLICY_PATH = "policies/common_principles.json"
LOCK_PATH = "policies/common_principles.lock.json"
ASSESSMENTS = "policies/assessments"
MANDATORY_CHECKS = ("common-principles", "principle-regressions")


def read_json(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"expected object: {path}")
    return value


def write_json(path: Path, value: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def digest(path: Path) -> str | None:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def git(root: Path, *args: str) -> str:
    result = subprocess.run(["git", *args], cwd=root, text=True, capture_output=True, check=False)
    if result.returncode:
        raise ValueError(f"git inspection failed: {result.stderr.strip()}")
    return result.stdout.strip()


def local_path(root: Path, value: str) -> Path:
    if not isinstance(value, str) or not value or Path(value).is_absolute():
        raise ValueError("expected repository-relative path")
    path = (root / value).resolve()
    if not path.is_relative_to(root.resolve()):
        raise ValueError("path leaves repository")
    return path


def policy_identity(root: Path) -> dict[str, str]:
    policy = read_json(root / POLICY_PATH)
    return {"policy_id": policy["policy_id"], "version": policy["version"], "sha256": digest(root / POLICY_PATH)}


def check_policy(root: Path) -> list[str]:
    try:
        policy = read_json(root / POLICY_PATH)
        lock = read_json(root / LOCK_PATH)
        errors = []
        if policy.get("schema_version") != 1 or policy.get("policy_id") != "pfm.common-principles":
            errors.append("unsupported common principle policy")
        if not re.fullmatch(r"\d+\.\d+\.\d+", str(policy.get("version", ""))):
            errors.append("policy requires semantic version")
        rules = policy.get("rules", [])
        ids = [rule.get("id") for rule in rules]
        if len(ids) != len(set(ids)) or set(ids) != {f"CP{i:02d}" for i in range(1, 9)}:
            errors.append("policy must contain each CP01..CP08 exactly once")
        for rule in rules:
            if not isinstance(rule.get("exceptions_allowed"), bool):
                errors.append(f"{rule.get('id')}: explicit exception policy required")
            if rule.get("id") in {"CP01", "CP02", "CP05"} and rule.get("exceptions_allowed") is not False:
                errors.append(f"{rule.get('id')}: invariant does not permit task exceptions")
        if lock.get("policy") != policy_identity(root):
            errors.append("common principle policy version/hash differs from lock")
        return errors
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        return [f"common principle policy unavailable: {exc}"]


def new_assessment(root: Path, task_id: str, base: str, allowed_paths: list[str]) -> dict[str, Any]:
    errors = check_policy(root)
    if errors:
        raise ValueError("; ".join(errors))
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{1,79}", task_id):
        raise ValueError("invalid task id")
    return {
        "schema_version": 1, "task_id": task_id, "policy": policy_identity(root),
        "base_commit": git(root, "rev-parse", "--verify", f"{base}^{{commit}}"),
        "allowed_paths": allowed_paths,
        "rules": [{"id": rule["id"], "status": "pending", "rationale": "", "evidence": []}
                  for rule in read_json(root / POLICY_PATH)["rules"]],
        "reviewed_files": {}, "reviewed_at": None,
    }


def _substantive(value: Any) -> bool:
    return isinstance(value, str) and len(value.strip()) >= 12 and value.strip().lower() not in {
        "not applicable", "to be completed", "pending review", "no changes made"}


def _evidence_errors(root: Path, evidence: Any, label: str) -> list[str]:
    if not isinstance(evidence, list) or not evidence:
        return [f"{label}: repository evidence reference required"]
    errors = []
    for reference in evidence:
        try:
            path = local_path(root, reference.split("#", 1)[0].split("::", 1)[0])
            if not path.is_file():
                errors.append(f"{label}: evidence file missing: {reference}")
        except (ValueError, AttributeError):
            errors.append(f"{label}: invalid evidence reference")
    return errors


def check_assessment(root: Path, assessment: dict[str, Any], *, require_sealed: bool = False) -> list[str]:
    errors = check_policy(root)
    if errors:
        return errors
    if assessment.get("schema_version") != 1 or assessment.get("policy") != policy_identity(root):
        errors.append("assessment policy id/version/hash does not match current policy")
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{1,79}", str(assessment.get("task_id", ""))):
        errors.append("assessment task id required")
    if not re.fullmatch(r"[0-9a-f]{40,64}", str(assessment.get("base_commit", ""))):
        errors.append("assessment base commit required")
    scope = assessment.get("allowed_paths")
    if not isinstance(scope, list) or not scope or any(not isinstance(p, str) or not p or p.startswith("/") or ".." in Path(p).parts for p in scope):
        errors.append("assessment bounded repository scope required")
    rules = assessment.get("rules", [])
    if not isinstance(rules, list) or any(not isinstance(r, dict) for r in rules):
        return errors + ["assessment rule list required"]
    expected = {rule["id"]: rule for rule in read_json(root / POLICY_PATH)["rules"]}
    ids = [rule.get("id") for rule in rules]
    if len(ids) != len(set(ids)) or set(ids) != set(expected):
        errors.append("assessment must review each principle exactly once")
    for rule in rules:
        label = str(rule.get("id"))
        status = rule.get("status")
        if status not in {"compliant", "not_applicable", "exception"}:
            errors.append(f"{label}: unresolved principle review ({status})")
        if not _substantive(rule.get("rationale")):
            errors.append(f"{label}: specific rationale required")
        errors.extend(_evidence_errors(root, rule.get("evidence"), label))
        if status == "exception":
            if not expected.get(label, {}).get("exceptions_allowed", False):
                errors.append(f"{label}: task exceptions prohibited")
            exception = rule.get("exception")
            if not isinstance(exception, dict):
                errors.append(f"{label}: exception record required")
                continue
            for field in ("reason", "alternatives", "impact", "scope"):
                if not _substantive(exception.get(field)):
                    errors.append(f"{label}: exception {field} required")
            approval = exception.get("approval", {})
            if not isinstance(approval, dict) or approval.get("status") != "approved" or not approval.get("reviewer"):
                errors.append(f"{label}: explicit exception approval required")
            else:
                errors.extend(_evidence_errors(root, [approval.get("reference")], f"{label} approval"))
            try:
                if date.fromisoformat(exception["expires_on"]) < date.today():
                    errors.append(f"{label}: exception expired")
            except (KeyError, ValueError, TypeError):
                errors.append(f"{label}: exception expiry date required")
    if require_sealed and (not isinstance(assessment.get("reviewed_files"), dict) or not assessment.get("reviewed_at")):
        errors.append("assessment requires sealed source review")
    return errors


def review_artifact(path: str) -> bool:
    return path.startswith(ASSESSMENTS + "/") or any(path.startswith(prefix) for prefix in (
        ".ai-harness/tasks/", ".ai-harness/reviews/", ".ai-harness/handoffs/", ".ai-harness/runs/"))


def changed_paths(root: Path, base: str, head: str | None = None) -> list[str]:
    args = ["diff", "--name-only", "--no-renames", base]
    if head:
        args.append(head)
    paths = set(git(root, *args).splitlines())
    if head is None:
        paths.update(git(root, "ls-files", "--others", "--exclude-standard").splitlines())
    return sorted(paths)


def seal_assessment(root: Path, path: Path) -> dict[str, Any]:
    assessment = read_json(path)
    errors = check_assessment(root, assessment)
    if errors:
        raise ValueError("; ".join(errors))
    paths = changed_paths(root, assessment["base_commit"])
    scope = assessment["allowed_paths"]
    assessment["reviewed_files"] = {
        name: digest(root / name) for name in paths if not review_artifact(name)
        and any(fnmatch.fnmatchcase(name, pattern) for pattern in scope)
    }
    assessment["reviewed_at"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    write_json(path, assessment)
    return assessment


def historical_imports(root: Path, candidates: list[str]) -> tuple[set[str], list[str]]:
    """Import exact ancestor review bytes without treating them as current source coverage."""
    commits: set[str] = set()
    errors: list[str] = []
    for path in candidates:
        try:
            assessment = read_json(root / path)
            declared = assessment.get("historical_import_commits", [])
            if not declared:
                continue
            if check_assessment(root, assessment, require_sealed=True):
                errors.append(f"{path}: historical imports require a completed, sealed current assessment")
                continue
            if not isinstance(declared, list) or len(declared) > 16:
                errors.append(f"{path}: expected at most 16 historical commit identifiers")
                continue
            for commit in declared:
                if not isinstance(commit, str) or not re.fullmatch(r"[0-9a-f]{40}", commit):
                    errors.append(f"{path}: historical import requires a full commit identifier")
                    continue
                try:
                    git(root, "merge-base", "--is-ancestor", commit, "HEAD")
                except ValueError:
                    errors.append(f"{path}: historical import commit is not an ancestor of HEAD")
                    continue
                commits.add(commit)
        except (OSError, ValueError, TypeError, AttributeError):
            continue  # The normal assessment validation reports malformed candidates.
    return commits, errors


def unchanged_historical_review(root: Path, path: str, commits: set[str]) -> bool:
    """Only byte-identical review/task artifacts are historical; source files never are."""
    if not (path.endswith(".json") and (
        path.startswith(ASSESSMENTS + "/") or path.startswith(".ai-harness/tasks/")
    )):
        return False
    file = local_path(root, path)
    if not file.is_file():
        return False
    current_blob = git(root, "hash-object", "--", path)
    for commit in commits:
        try:
            if git(root, "rev-parse", "--verify", f"{commit}:{path}") == current_blob:
                return True
        except ValueError:
            continue
    return False


def check_changes(root: Path, base: str, head: str | None = None) -> list[str]:
    errors = check_policy(root)
    if errors:
        return errors
    if head and git(root, "rev-parse", head) != git(root, "rev-parse", "HEAD"):
        return ["--head must be the checked-out commit being reviewed"]
    if head and git(root, "status", "--porcelain"):
        return ["--head requires a clean checked-out tree; use --base alone for local work"]
    paths = changed_paths(root, base, head)
    for path in paths:
        if path.startswith(ASSESSMENTS + "/") and path.endswith(".json"):
            try:
                git(root, "show", f"{base}:{path}")
            except ValueError:
                continue
            errors.append(f"historical assessment is immutable; create a new task assessment: {path}")
    candidates = [path for path in paths if path.startswith(ASSESSMENTS + "/") and path.endswith(".json") and (root / path).is_file()]
    if not candidates and paths:
        return ["current change has no principle assessment; historical completed tasks do not cover new work"]
    imports, import_errors = historical_imports(root, candidates)
    errors.extend(import_errors)
    covered: set[str] = set()
    for path in candidates:
        try:
            if unchanged_historical_review(root, path, imports):
                continue  # Historical evidence grants no current source coverage.
            assessment = read_json(root / path)
            failures = check_assessment(root, assessment, require_sealed=True)
            errors.extend(f"{path}: {failure}" for failure in failures)
            if failures:
                continue
            for name, expected in assessment["reviewed_files"].items():
                local_path(root, name)
                if not any(fnmatch.fnmatchcase(name, pattern) for pattern in assessment["allowed_paths"]):
                    errors.append(f"{path}: reviewed file outside declared scope: {name}")
                elif digest(root / name) != expected:
                    errors.append(f"{path}: source changed after principle review: {name}")
                else:
                    covered.add(name)
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
            errors.append(f"invalid principle assessment {path}: {exc}")
    for path in paths:
        if not review_artifact(path) and path not in covered:
            errors.append(f"change has no current principle review: {path}")
        if path.startswith(".ai-harness/tasks/") and path.endswith(".json") and (root / path).is_file():
            if unchanged_historical_review(root, path, imports):
                continue
            try:
                task = read_json(root / path)
                if task.get("principle_assessment") not in candidates:
                    errors.append(f"changed task lacks current principle assessment: {path}")
            except (OSError, ValueError) as exc:
                errors.append(str(exc))
    try:
        prior = json.loads(git(root, "show", f"{base}:{POLICY_PATH}"))
    except ValueError:
        prior = None  # Initial adoption has no prior policy; all new files are still reviewed.
    if prior and POLICY_PATH in paths and prior.get("version") == read_json(root / POLICY_PATH).get("version"):
        errors.append("policy content changed without a version update")
    return errors


def task_errors(root: Path, task: dict[str, Any]) -> list[str]:
    reference = task.get("principle_assessment")
    expected = f"{ASSESSMENTS}/{task.get('task_id')}.json"
    if reference != expected:
        return ["task requires its own common principle assessment"]
    try:
        assessment = read_json(local_path(root, reference))
        errors = check_assessment(root, assessment)
        if assessment.get("task_id") != task.get("task_id"):
            errors.append("principle assessment task identity mismatch")
        return errors
    except (OSError, ValueError, TypeError, KeyError) as exc:
        return [f"principle assessment unavailable: {exc}"]


def effective_checks(task: dict[str, Any]) -> list[str]:
    return list(dict.fromkeys([*(task.get("required_checks") or []), *MANDATORY_CHECKS]))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("init", "check", "seal"):
        command = commands.add_parser(name)
        command.add_argument("--root", type=Path, default=Path.cwd())
        if name in {"check", "seal"}:
            command.add_argument("--assessment", required=name == "seal")
        if name in {"init", "check"}:
            command.add_argument("--base", default="HEAD" if name == "init" else None)
        if name == "check":
            command.add_argument("--head")
        if name == "init":
            command.add_argument("--task-id", required=True)
            command.add_argument("--allowed-path", action="append", required=True)
    args = parser.parse_args(argv)
    root = args.root.resolve()
    try:
        if args.command == "init":
            path = root / ASSESSMENTS / f"{args.task_id}.json"
            assessment = new_assessment(root, args.task_id, args.base, args.allowed_path)
            if path.exists():
                raise ValueError("assessment already exists; preserve its review history")
            write_json(path, assessment)
            result = {"passed": True, "assessment": str(path.relative_to(root)), "status": "pending"}
        elif args.command == "seal":
            seal_assessment(root, local_path(root, args.assessment))
            result = {"passed": True, "assessment": args.assessment}
        else:
            errors = check_policy(root)
            if args.assessment:
                errors.extend(check_assessment(root, read_json(local_path(root, args.assessment))))
            if args.base:
                errors.extend(check_changes(root, args.base, args.head))
            result = {"passed": not errors, "errors": list(dict.fromkeys(errors))}
    except (OSError, ValueError, KeyError, TypeError) as exc:
        result = {"passed": False, "errors": [str(exc)]}
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
