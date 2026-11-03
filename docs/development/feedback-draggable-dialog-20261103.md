# 피드백 모달 크기·이동 수정 검증

## 요청과 범위

- 사용자가 큰 고정 모달과 배경 음영을 지적해 크기 50% 축소와 이동을 요청했다. 기존 PC·모바일 적용 승인과 최신 main 기반 브랜치 → dev → main 순차 병합 지시를 이어 적용한다.
- 기준은 main `0918933907e51893ca85b7ead775cf14ddc1b068`이다. 기존 피드백 모달의 UI 사용성 수정이므로 PATCH `0.1.0` → `0.1.1`로 갱신한다.
- 최대 폭 72rem → 36rem, 최대 높이 `(보이는 화면 높이 - 32px) / 2`로 줄인다. 모바일은 글을 읽을 수 있도록 좌우 12px를 제외한 폭을 사용한다. 본문은 내부 스크롤한다.
- 게시판의 어두운 overlay를 제거하고 마우스·터치·키보드 이동을 제공한다. 외부 클릭 방지, 모달 포커스, 기존 게시판/API/권한, 부모 작업 상태와 방문 기록은 유지한다.

## 구현 검토

- `FeedbackBoardDialog`는 작은 모달 표현과 이동 손잡이를 조립한다. `useFeedbackDialogPosition`이 좌표·캡처·취소·화면 크기 보정을 소유한다.
- 공통 `DialogContent.showOverlay`는 기본 true다. 피드백 게시판에서만 false를 지정한다. 다른 모달의 동작을 일괄 변경하지 않는다.
- 공통 200ms 전환 효과가 좌표 변경을 지연시키는 것을 브라우저에서 확인해 피드백 창의 위치 전환을 비활성화했다.
- 모바일 UI 환경설정의 터치 확장 영역이 창 전체를 덮지 않도록 게시판 안 버튼의 위치 기준을 각 버튼으로 제한했다.
- 이 태스크의 CP01~CP08은 새 init 검토표에 사전 근거를 기록했다. 과거 검토표는 복제하거나 수정하지 않았다.

## 검증

- `node tests/browser/feedback-modal.cjs`: 실제 컴포넌트·UI 환경설정 CSS·로컬 fixture API로 320/390/1440px 통과. 마우스 이동, 모바일 touchStart/Move/End·Cancel, 방향키/Home, 크기·경계·화면 resize, 재진입 중앙 배치와 배경 음영 부재를 검증했다.
- 같은 브라우저 검사에서 상세 탐색, 새 이슈 1회 저장, 중첩 편집기 Escape, 상위 실험 모달 보존, 원래 작업 입력·URL·방문 기록과 포커스 복귀를 확인했다. 원격 서비스에는 쓰지 않았다.
- 320/390/1440px 스크린샷을 확인했다. 본문 가로 넘침 없이 표시되고 배경 화면을 어둡게 가리지 않는다.
- `npm exec -- vitest run tests/FeedbackBoardDialog.test.tsx tests/FeedbackBoard.test.tsx tests/FeedbackPostComments.test.tsx tests/WorkbenchShortcuts.test.tsx`: 4개 파일, 44개 검사 통과.
- 변경한 UI·hook·브라우저 검사 스크립트의 ESLint 통과.
- `npm run build`: Next.js production 빌드, lint·타입 검사, 29개 페이지 생성 통과.
- 릴리스 게이트: 현재 검토표의 `seal`·`check`, staged 버전 검사와 각 대상 브랜치 대비 버전 증가 검사를 커밋·푸시·PR·병합 전에 실행한다. 결과는 해당 실행 출력과 PR 검사에서 확인한다.

실제 휴대전화 하드웨어·OS 키보드 조합은 검증하지 않았다. 모바일 터치는 Chromium의 터치 입력과 visual viewport 기반 구현으로 검증한다. 릴리스 상태는 실제 PR·검사·병합 결과와 별도로 보고한다.
