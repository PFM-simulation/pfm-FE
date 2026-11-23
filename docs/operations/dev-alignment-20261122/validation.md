# Development alignment validation — 2026-11-22

## Scope and authorization

The user approved the reviewed synchronization plan, development deployment/verification and branch rules. Paper-analysis is excluded. This work preserves approved application changes from main and existing development changes. It does not authorize simulation execution or change the scientific model. Original main SHA: `be1ee8bc6e89509d42e10b549762c08aea482aae`. Original dev SHA: `aaba935b972de6fd48b0a73b7b07c3ce103c296d`.

## Changes

Synchronize approved main history into the development PR where needed. Use development-first feature PRs and promote the actual dev branch. Compare a virtual merge tree so release merge commits alone do not count as missing functionality. Preserve shared branch history and runtime data. API/FE patch versions describe these governance-only additions.

This repository receives the branch-flow guard and development-first instructions. Shared scientific-policy import handling applies only to API, Worker and Proxy.

## Verification

No UI or runtime behavior change. Nine temporary-Git branch-flow regressions passed.

Nine branch-flow tests cover missing hotfixes, independent development, merge-only differences, conflicts, direct-main PRs, stale promotions, missing refs and checkout preservation. Existing integration checks are retained. GitHub check conclusions, merge status and runtime verification must be recorded from actual observations rather than inferred from local tests.

## Deployment boundaries

Development API, Proxy, Worker and Agent have separate runtime configuration and storage. Record exact source/image identities and rollback configuration before updates. Do not use the destructive Worker/Proxy deploy scripts for this alignment. Model weights, DFlash serving and production services are outside this deployment change. Main promotion of these new governance changes is a later action after development verification.
