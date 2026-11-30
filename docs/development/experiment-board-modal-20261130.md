# 실험 저장 후 게시판 모달 전환

## 요청과 범위

- 요청: 실험을 저장한 뒤 게시판으로 페이지 이동하던 경로를 모달로 변경한다. PC와 모바일에 동일하게 적용한다.
- 기준: dev `950a1e4886a57bacc7dde5c3acc6b6cd1c165d03`에서 시작하여 동시 반영된 `734afc6b24193d316f5525524f57a3543b6aaf76`을 fast-forward로 합쳤다. 브랜치 `fix/experiment-board-modal-20261130`.
- FE 버전: 0.18.3 → 0.18.4. API·DB·NAS 계약 변경 없음.
- 피드백 옆 게시판은 이미 모달이다. 남아 있던 `ExperimentSaveAction`의 상세 링크를 버튼으로 바꿨다.
- 저장 창이 닫힌 뒤 같은 게시판 모달에 저장 응답의 ID를 전달한다. 상세를 바로 표시하며 목록 전환도 가능하다.
- 모달 닫기/Escape 후 기존 실험 저장 버튼에 포커스를 돌려준다. URL, 시뮬레이션 작업과 입력은 유지한다.
- 계정 변경은 열린 창과 대기 중인 모달 전환을 초기화한다. 인증 및 데이터 수명은 기존 hook/API adapter를 사용한다.
- 기존 `/experiment-board?save=<saveId>` 직접 주소는 유지한다. 모달은 전달된 선택 ID를 사용하고 작업 화면의 URL을 읽거나 변경하지 않는다.

## 검증

- TypeScript `tsc --noEmit --incremental false`: 통과.
- 기존 ExperimentBoard / WorkbenchSecondaryActions / LabMeetingNavigation: 3개 파일, 9개 통과.
- 변경한 제품 파일 4개의 lint: 오류·경고 없음.
- 기존 브라우저 검증 도구를 새 모달 흐름에 맞춰 갱신했다. 실제 제품 UI와 API adapter를 로컬 HTTP fixture에서 실행했다.
- 1366×900, 390×844, 320×700, 844×390에서 저장 접수 → 모달 상세 → 목록 → Escape 닫기, 입력·URL 보존, 포커스 복귀, 가로 넘침 없음, 직접 상세 주소를 확인했다. 4종 통과, 브라우저 JavaScript 오류 없음.
- 화면 기록: `docs/development/reviews/experiment-board-modal-20261130/`. 실제 실험 결과나 NAS 저장 증거가 아닌 UI fixture다.
- 최초 브라우저 실행은 샌드박스의 공유 node_modules 경로 접근 제한으로 중단됐다. 권한을 받은 로컬 실행에서 전체 검증이 통과했다.
- 브랜치 흐름 회귀 9개 통과. dev 동기화 후 TypeScript, 가상 병합과 0.18.4 버전 검사도 통과했다. 모달 제품 코드와 브라우저 검증 파일은 동기화 전후 바이트가 동일함을 확인했다. 가상 병합은 Git 객체 쓰기 권한을 부여한 실행에서 확인했다.

## 반영과 한계

새 CP01~CP08 검토표를 init했으며 실제 검증 근거를 기록해 seal/check한다. 버전과 dev 브랜치 흐름도 커밋·PR 전에 검사한다. 기존 dev 반영 승인에 따라 dev 대상 PR로 제출하며 원격 검사 후 병합한다. 실제 PR·병합·배포 상태는 GitHub 기록으로 보고한다. 이 UI 검증은 실제 NAS 저장이나 개발 환경의 사용자 검증을 대신하지 않는다.
