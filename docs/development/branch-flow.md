# Development, promotion and deployment provenance

## Branch and deployment workflow

- Start feature/fix branches from the current `origin/dev` and submit their PRs to `dev`.
- Validate the deployed development environment before promoting the actual `dev` branch to `main`. A successful build or Git merge alone is not functional validation.
- When an explicitly authorized production fix lands in `main` first, synchronize `main` back into `dev` before further development. Preserve shared history; do not reset, force-push, squash, or rebase the shared branches.
- `main` may contain an extra release merge commit while files already match `dev`. Compare the virtual merge result, not commit counts. Run `python3 scripts/test_branch_flow.py` and `python3 scripts/check_branch_flow.py --target-branch dev --head-branch <work-branch>`.
- Main promotion PRs must originate from this repository's current `dev`. Keep one promotion PR rather than separate feature PRs against both branches.
- Branch flow CI checks history/content and PR direction. It does not prove scientific correctness, authorize execution, or replace application/contract tests. GitHub branch protection must separately require checks where the account plan permits it.
- Record source commit, image digest, configuration identity (no secrets), upstream versions, verification outcome, and rollback image for each environment. Never equate a branch name, a healthy container, and a validated feature.
- Keep development and production state, data volumes, credentials, and upstream routing isolated. Synchronizing source is not permission to overwrite live deployment settings or start simulation jobs.
