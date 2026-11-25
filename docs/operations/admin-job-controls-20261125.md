# 관리자 MPI와 실험 제어

최신 origin/dev `07f6727d`에서 별도 feature worktree를 만들고 fetch 및 `pull --ff-only origin dev`를 완료했다. 기존 미커밋 변경을 보존했다. 사용자 지시에 따라 PC·모바일 모두 적용하며 버전은 0.16.9 → 0.17.0이다.

Simulations의 MPI 열은 저장된 전체 Job 배정의 노드 이름을 표시한다. View Details → Jobs에서 Job을 선택하면 Stop Job과 일시중지/재개를 사용할 수 있다. 기존 실험 입력, MPI 분할, 출력 파일은 변경하지 않는다. 체크포인트 단계와 되감기/보관 안내를 확인한 뒤 제어한다. 일시중지·전환 상태의 중지 제한과 미지원 체크포인트의 거절 사유를 유지한다.

CP01–CP08 검토는 저장 배정과 현재 점유 구분, 관리자 권한의 API 위임, 실패/대기와 완료 구분, 공용 PC·모바일 제어 및 기존 adapter 재사용을 근거로 한다. 검토표는 `policies/assessments/admin-job-controls-20261125.json`이다. 실제 클러스터 실험 제어, 커밋, 푸시와 배포는 실행하지 않았다.

## 최종 검증

- 관리자 MPI·권한에 맞는 제어·캐시 갱신 및 공용 체크포인트/모바일 회귀: 20 tests 통과.
- TypeScript 전체 검사와 변경 TypeScript/TSX 파일 ESLint 통과.
- Chromium 로컬 API fixture에서 1440px, 390px, 320px 검증: MPI 표시, View Details → Jobs, 체크포인트 조회 후 pause/resume, paused 상태 중지 비활성화, 재개 후 중지 확인 진입, 가로 넘침 없음과 pageerror 없음. 실제 Mac 기기·운영 API·MPI 프로세스를 사용한 검증은 아니다.
- 브라우저 스크립트: `tests/browser/admin-job-controls.cjs`. Node 24, esbuild, Playwright, 프로젝트 의존성을 사용한다. 설치 Chromium 경로는 `PFM_TEST_CHROME`으로 지정할 수 있다. 스크린샷 6장은 `/tmp/pfm-admin-job-controls-8VLiYa`에 보관했다.
- 버전 검사, dev 대상 branch-flow 검사와 9개 branch-flow 테스트, `git diff --check`, 공통 원칙 seal/check 통과. 기존 원칙 예외 없음.

## dev 반영 승인

구현·로컬 검증 후 사용자가 2026-11-25에 “dev까지 올려”라고 지시했다. 이에 따라 기존 `feat/admin-job-controls-20261125` 변경의 커밋·푸시·dev PR 병합을 진행한다. 위의 미커밋 기록은 승인 전 구현 단계의 상태다. 이번 승인은 main 승격, 운영 설정 변경 또는 실제 실험 실행을 포함하지 않는다. 같은 기능 변경의 게시이므로 기존 기능 버전을 유지한다. 최신 원격 dev가 구현 기준과 동일함을 fetch로 확인했고 기존 검토표·버전·branch-flow 검사를 다시 통과했다. PR 번호, 원격 검사 및 실제 병합 결과는 PR과 최종 작업 보고에서 확인한다.
