# Solver 입력 수정 릴리스 — 2026-11-04

사용자는 최신 main 기준 새 브랜치에서 작업해 dev, main 순서로 병합하고 Lab 서버를 재배포하도록 승인했다. 기존 작업 트리는 보존하고 별도 worktree의 `release/solver-input-contract-main-20261104`에 입력 계약 수정만 이식했다. 원격 main과 dev의 파일 트리는 동일했고 main에는 직전 승격 merge commit만 추가돼 있었다. 현재 요청은 기본 dev 분기 정책과 이전 커밋 금지보다 우선한다.

이전 구현 기록의 미배포/미커밋 설명은 최초 검증 당시 상태다. 이번 작업에서는 검증 후 커밋·푸시·dev PR·main 승격 PR을 순서대로 진행한다. PR 상태와 실제 Lab 배포 결과는 저장소 원격 기록 및 Lab 운영 문서에 남긴다.

입력 계약 수정은 기존 검증된 소스와 동일하다. 파라미터 수나 기본값을 고정하지 않고 이전 release snapshot과 사용자 literal/null을 보존한다. Lab source hash/사전 불일치 해결에는 Lab 코드와 새 사전의 동시 반영이 필요하다. Solver 원본 수정·GitLab fetch·계산 생성/중지/삭제는 범위에 포함하지 않는다.

FE 입력 관련 6개 파일 67개·공통 원칙 23개 회귀를 새 main 기반 트리에서 통과했다. 이전 동일 소스의 Chromium 375px/1440px 14개 시나리오 결과도 보존한다. 버전은 0.4.2다. 공통 원칙 seal/check, 버전 검사 및 git diff --check를 병합 전 확인한다.

첫 릴리스 commit은 공유 서버의 전역 Git 작성자 Sharon77770을 상속해 Vercel 권한 검사에서 거부됐다. 현재 인증된 GitHub 계정 youngwooke의 검증 가능한 noreply identity로 main 기준 새 브랜치를 생성한다. 원격 force-push나 Vercel 실패 우회는 하지 않는다.
