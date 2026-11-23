# 결과 뷰어 비교 버튼 제거 — 2026-11-24

## 요청과 범위

사용자는 시뮬레이션 비교·문헌 이미지 비교 버튼 삭제와 dev·main 반영을 요청하고 PC·모바일 모두 삭제한다고 확인했다. 최신 `origin/dev`에서 분리한 `fix/remove-comparison-buttons-20261124` 브랜치에서 작업한다. 버전은 0.16.3이다.

## 변경

- `ResultWorkspace`에서 시뮬레이션 비교 dialog와 비교 시작값 연결을 제거한다.
- `VtkResultViewer`에서 문헌 이미지 비교 dialog와 해당 기능만 쓰는 캡처 연결 코드를 제거한다.
- 공용 도구 모음을 사용하는 PC·모바일, 단일·분할 화면에 동일하게 적용한다.
- 작업 저장·스냅샷·대표 결과 아카이브·재생과 일반 이미지 내보내기는 유지한다. 비교 API·저장 데이터·독립 비교 모듈은 변경하지 않는다.

## 검증 및 반영

- TypeScript `--noEmit --incremental false`와 변경 TSX 두 파일 ESLint를 통과했다.
- 기존 ViewerSnapshots·ViewerWorkspaceRestoreAction·ExperimentComparison·LiteratureComparisonState 회귀검사 44개를 통과했다. 저장/복원 및 보존된 비교 모듈 동작을 확인하며 배포된 화면 검증을 대신하지 않는다.
- 브랜치 흐름 테스트 9개와 `git diff --check`를 통과했다. 최초 브랜치 검사는 샌드박스의 `.git/objects` 쓰기 제한으로 실패했으며 실제 충돌은 없고 정상 권한 재검사는 통과했다.
- dev 배포 기능 확인 이후 실제 dev 브랜치를 main으로 승격한다. 로컬 검사·병합·배포·기능 확인은 구분해 기록한다.
