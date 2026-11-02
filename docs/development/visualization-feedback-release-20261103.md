# 시각화 바로가기·피드백 모달 통합 검증

## 범위

- 최신 `origin/main`의 `90a413dc`에서 `release/visualization-feedback-20261103`을 생성했다.
- 기존 `origin/dev`의 `20c8e573`까지의 커밋 이력을 유지한다. 앞서 dev에 반영된 파라미터 근거 표시와 상별 기본값 변경도 이번 main 승격 범위에 포함된다.
- PC·모바일 시각화 화면에 라인 프로파일 바로가기를 추가한다. 기존 인스펙터와 프로파일 설정을 재사용하고, 클릭하면 해당 카드를 활성화·펼침·표시한 뒤 화면 안으로 이동한다.
- 워크벤치와 실험 상세의 피드백 진입을 현재 페이지의 모달로 통일한다. 기존 게시판·댓글·첨부·권한 검사를 유지하며, 모달 내 이동은 부모 페이지의 URL·방문 기록을 변경하지 않는다. 닫으면 기존 작업과 포커스로 돌아간다.
- 두 기능은 사용자가 승인한 PC·모바일 범위에 함께 적용된다. API, Lab, solver 변경은 없다.
- 원래 FE checkout의 별도 수정과 두 기능의 기존 작업 폴더는 보존했다.

## 통합 처리

dev에서 추가된 파라미터 근거 Provider와 피드백 모달이 같은 `Simulation2Page` 조립 부분에 위치한다. 기존 Provider·모바일 근거 패널을 유지하고 피드백 모달을 함께 배치했다. 다른 피드백 파일과 라인 프로파일 변경은 기존 검증본을 그대로 적용했다.

FE에 없던 루트 버전 파일을 기존 package 버전과 동일한 `0.1.0`으로 도입한다. 공유 공통 원칙 manifest·lock·검사기·회귀 테스트와 버전 검사기는 API 저장소의 기존 도구를 재사용한다. 공개 endpoint나 원격 보호 설정은 변경하지 않는다. 실제 PR·병합 상태는 원격 기록을 기준으로 확인한다.

## 검증 기록

- 관련 Vitest 13개 파일, 147개 테스트 통과: 피드백 모달·게시판·댓글, 워크벤치 바로가기·레이아웃, 분석 workspace·컬러바·imported 결과, 기존 dev 파라미터 근거·상별 입력·연구 수치 표시.
- `tsc --noEmit --incremental false` 통과.
- 변경 TypeScript 37개 파일 ESLint 통과.
- 공통 원칙 검사기 회귀 23개 통과.
- `node tests/browser/feedback-modal.cjs`: 320·390·1440px에서 열기·목록·상세·글쓰기·중첩 모달·닫기·부모 상태·방문 기록·포커스 검증.
- `node tests/browser/line-profile-shortcut.cjs`: 1366×768, 390×844에서 기존 프로파일 재사용·설정 보존·인스펙터 표시·모바일 안내·화면 내 카드 위치 검증.
- `node tests/browser/parameter-evidence.cjs`: 기존 dev 기능을 1440·390·320px에서 검증. 103개 근거 행과 출처 매핑, 이후 일반 채팅, 상태·오류·입력 영역을 확인했다.
- `git diff --check` 통과. `ver.txt`가 ignore되지 않고, 기존 `.env.local`이 ignore되는 것을 확인했다.
- Windows CRLF와 Git blob의 LF 차이를 확인해 텍스트 checkout을 LF로 고정하고, 실제 커밋될 파일과 검토표의 SHA-256을 대조했다. 계산 데이터 TXT의 기존 binary 속성은 유지했다.
- 브라우저는 실제 컴포넌트와 로컬 API fixture를 사용했다. 운영 계정의 글 작성이나 실제 solver 계산을 수행하지 않았다.
- 브라우저 fixture의 IIFE 번들에는 기존 Worker `import.meta` 경고가 남는다. 검증한 경로의 실행 오류는 없었다.

최초 production build는 별도 작업 폴더에 `NEXT_PUBLIC_EMAILJS_SERVICE_ID` 등 연락처 설정이 없어 prerender 단계에서 중단됐다. 기존 ignored `.env.local`을 값 출력 없이 재사용한 최종 `npm run build`는 컴파일·타입 검사·29개 정적 페이지 생성·빌드 추적을 모두 통과했다. 환경설정 파일은 커밋 대상이 아니다. 버전·공통 원칙 검사 결과는 릴리스 검토표 및 PR에 기록한다.
