# 실험 게시판 진입 위치 이동

- 요청: PFM AI CHAT 시뮬레이션 화면의 피드백 버튼 오른쪽에 실험 게시판 배치.
- 기준: `origin/dev`의 `b537416918193f8225652bacf523ab3c725abda5`, 작업 브랜치 `fix/experiment-board-navigation-20261130`.
- 버전: 0.18.1 → 0.18.2. UI 위치 수정이며 API·DB·NAS 계약 변경은 없다.
- PC: 기존 PFM Tools 메뉴 항목을 제거하고 워크벤치 피드백 오른쪽에 버튼을 표시한다. 기존 UI 설정의 1600px 미만 보조 메뉴 압축 규칙을 유지하며 이 경우 메뉴에서 피드백 다음에 표시한다.
- 모바일/좁은 가로 화면: 공통 탐색 메뉴 항목을 제거하고 워크벤치 보조 메뉴에서 피드백 다음에 표시한다.
- 기존 게시판을 창으로 조합하여 시뮬레이션 화면·URL을 유지한다. 닫기 후 호출 버튼에 포커스를 돌려준다.
- 피드백의 제한된 역할 조건은 실험 게시판에 적용하지 않는다. 로그인 사용자 전체의 열람 범위를 유지한다.
- 기존 직접 주소와 저장 후 상세 링크는 유지한다. 공통 메뉴에서 제거하는 것은 접근 권한 제거가 아니다.

## 검증

- TypeScript `tsc --noEmit --incremental false`: 통과.
- 기존 WorkbenchSecondaryActions, LabMeetingNavigation, ExperimentBoard 회귀: 3개 파일, **9개 통과**.
- 수정 파일 lint: 오류 없음. Simulation2Page의 기존 hook dependency 경고 4개 유지.
- 실제 WorkbenchLayout/Tabs/SecondaryActions/게시판 컴포넌트와 API 어댑터를 로컬 HTTP fixture에서 확인했다. 1920×1080, 1366×900, 390×844, 320×700, 844×390 **5종 통과**.
- 확인 항목: 피드백 오른쪽 또는 메뉴 다음 순서, 창의 화면 범위, 상세 파라미터/이미지, URL·작성 중 입력 유지, Escape 닫기와 포커스 복귀, 피드백 권한 없는 사용자의 게시판 진입.
- 브라우저 스크립트는 기존 검증 도구를 임시로 조합했다. 최초 실행의 글꼴 로더 누락과 튜토리얼/모바일 보조 창 뒤 입력의 검사 방법을 보정했다. 제품 오류를 숨기거나 코드를 우회한 검사는 아니다.
- 화면 기록: `docs/development/reviews/experiment-board-navigation-20261130/`. 실제 실험·NAS 데이터가 아닌 로컬 UI fixture다.
- branch-flow 회귀 9개, dev 대상 가상 병합 검사, 버전 0.18.2 검사 통과.
- 현재 태스크에서 새 CP01~CP08 검토표를 init했다. 커밋 전 seal/check와 Git blob 바이트 해시 일치를 확인한다.

## 반영 상태

구현과 로컬 확인을 완료했다. dev PR로 제출하며 실제 PR·병합·배포 상태는 GitHub 기록을 따른다. 기존 기능의 NAS 배포와 실제 저장 검증은 이 UI 확인으로 대체하지 않는다. main 승격과 운영 설정 변경은 수행하지 않는다.
