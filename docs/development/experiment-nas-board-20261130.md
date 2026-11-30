# 실험 저장과 공동 게시판

## 사용자 동작

1. 실행을 일시 정지하거나 종료한 후 결과 뷰어의 **실험 저장**을 누른다. PC와 모바일 모두 같은 기능을 사용한다.
2. 공동 공개 안내, 제목과 캡처 화면을 확인하고 **공동 게시판에 저장**을 누른다.
3. 서버가 요청을 접수하면 브라우저를 닫아도 NAS 저장이 계속된다. 게시판에서 대기·저장 중·완료·실패를 확인한다.
4. PFM AI CHAT 상단의 **피드백 오른쪽 실험 게시판**을 눌러 작성자, 실행 당시 파라미터, 화면 이미지, 뷰어 설정과 파일을 확인한다. 모바일 보조 메뉴에서는 피드백 다음 항목이다. 작업 화면을 유지하는 창으로 열리며 모든 로그인 사용자가 열람한다. 기존 `/experiment-board` 직접 주소도 지원한다.
5. 전체 ZIP은 **전체 파일 다운로드 준비 → ZIP 다운로드 시작**으로 내려받는다. 대용량 ZIP을 브라우저 Blob으로 적재하지 않는다. 발급 권한은 2분 동안만 유효하다.

기존 개인 **작업 저장**은 이어서 작업하기 위한 계정 상태 저장이다. 새 **실험 저장**은 현재 실행의 전체 공개 output·추가 분석·CSV·실행 입력·화면·설정을 NAS에 보관하는 공동 게시 기능이다.

## 구조

- `app/experiment-board/page.tsx`: 기존 로그인 보호 경계와 페이지 조합.
- `components/pages/experiment-board/`: 목록·상세·진행률·스크린샷 수명·다운로드 준비.
- `components/simulation/viewer/ExperimentSaveAction.tsx`: PC/모바일 공통 저장 대화상자.
- `components/simulation/workbench/state/useExperimentSave.ts`: 현재 화면 고정, PNG 크기 조정, 동일 UUID 재전송, 인증 세션 변경 차단.
- `lib/api/experiments.ts`: API DTO와 기존 apiClient를 이용한 전송.

뷰어는 화면 캡처 동안 계정·프레임·카메라·표시 설정이 바뀌면 다시 캡처하도록 한다. 실행 입력은 클라이언트 초안 대신 API가 실행 당시 snapshot을 읽는다. PNG는 비율을 유지하여 1600×1200, 1 MiB 이하로 조정한다.

카메라·ROI·분석 도구 외에도 렌더 모드, 배경색, 색상표·사용자 색상, 범위, 범례, 프로브/프로파일/시계열 표시 설정을 보관한다. 실제 수치 계산을 다시 수행하거나 결과를 과학적 성공으로 판정하지 않는다.

로그아웃/계정 변경 시 이전 요청 응답과 이미지 URL을 폐기한다. 화면과 파라미터를 localStorage에 복제하지 않는다. 다운로드 토큰은 인증 후 받아 메모리와 form 본문에서만 사용하며 URL에는 넣지 않는다.

다운로드 form도 same-origin 경로를 사용한다. `next.config.ts`의 외부 rewrite가 API로 스트리밍하여 브라우저에 내부 backend DNS를 요구하지 않고 Function 응답 크기·실행 시간 제한을 피한다.

## 배포 의존성과 범위

- API의 `/api/v1/experiment-saves` 기능을 먼저 배포해야 한다.
- API는 기존 Lab meeting NAS 루트의 `Experiments` 폴더를 시작 시 생성한다. FE가 NAS 주소나 인증 정보를 받지 않는다.
- Lab 공개 manifest의 익명화된 파일 식별명과 원본 바이트·파일 범위를 보관한다. 원래 Lab 경로를 복원한 ZIP이나 기존 서명 보관 파일의 재업로드 형식과 혼동하지 않는다.
- 파일/원본 서버/NAS 장애는 저장 실패로 표시하고 소유자에게 재시도를 제공한다. 부분 전송을 완료로 표시하지 않는다.
- 운영 반영과 실제 NAS 검증은 수행하지 않았다. dev PR → 개발 배포 → 사용자 검증 → dev에서 main으로 승격하는 순서를 따른다.

## 검증 근거

- `tests/ExperimentBoard.test.tsx`: 공동 상세, 원본 입력 표시, 대용량 POST 다운로드 권한, 실패 재시도, 계정 전환, 동일 UUID 재전송.
- `tests/browser/experiment-board.cjs`: 실제 제품 컴포넌트와 API 어댑터를 로컬 HTTP fixture에서 실행한다. 1366×900, 390×844, 320×700, 844×390에서 저장 접수·상세·이미지·파라미터와 가로 넘침을 확인한다.
- `docs/development/reviews/experiment-nas-board-20261130/`: 브라우저 검증 이미지. **실제 실험 결과나 운영/NAS 검증 자료가 아닌 UI fixture**다.
- 최종 검사 결과와 배포 상태는 같은 디렉터리의 `verification.md`에 기록한다.
