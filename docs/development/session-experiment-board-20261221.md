# 세션과 실험 게시글 연결

사용자는 이번 범위를 FE와 게시글 연결까지로 확정했다. 자동 품질 평가·결과 게시 정책 변경은 포함하지 않는다. PC·모바일 범위와 dev → main 순차 병합 승인을 재사용한다. 최신 origin/main `df18b200859966e99f84563217662660820c8ce7`에서 `feat/session-experiment-board-20261221`을 만들었고 기존 작업 폴더의 미커밋 변경은 보존했다. 릴리스 버전은 1.20.0이다.

## 변경 경계

- `components/simulation/sessions/CreateChatSessionDialog.tsx`: 기본 체크, 공유 안내, 중복 제출 차단, 작은 가로 화면의 내부 스크롤.
- `components/simulation/sessions/sessionCreationService.ts`: 세션 생성 후 선택적으로 기존 실험 API에 글을 게시한다. 게시 실패로 세션을 다시 만들지 않으며 계정·화면 문맥이 바뀌면 후속 쓰기를 멈춘다.
- `ChatSessionEntryGate.tsx`, `Simulation2Page.tsx`: 두 명명 모달 진입점에서 공통 서비스를 호출하고 부분 성공을 안내한다.
- `components/pages/simulation/feedback/`: experiment는 실험 문구와 단일 목록을 사용한다. 기존 closed 글을 숨기지 않으며 해결·다시 열기 동작을 제거한다. feedback의 이슈 상태 흐름과 기존 데이터는 보존한다.
- 공개 API 추가, LAB 재시작, 실행 생성, 기존 글·상태 일괄 변경은 없다. 연동은 기존 웹사이트 주소에 저장한 세션 링크이며 서버의 새 외래키 관계나 양방향 동기화가 아니다.

계약과 실패 동작은 [실험 게시글 API](../api/experiment-posts.md)에 기록했다. 코드 버전과 과학적 결과는 아직 없는 값을 만들어 넣지 않는다. 서버에 정의된 필수 항목을 채울 수 없는 경우 게시만 실패하며 이미 만든 세션은 유지된다.

## 검증

- Vitest 관련 7파일 75개 통과: 체크·해제·재개방, 중복 제출, 실제 adapter body, 생성 실패, 게시 응답 실패, 필드 누락/중복/사용자 정의 필수 필드, 문맥·계정 변경, 과거 closed 글 표시, 실험 상태 변경 요청 차단, 기존 연구자 이슈 흐름.
- TypeScript noEmit 통과. 변경 파일 ESLint 오류 0개. Simulation2Page에 기존 불필요한 hook dependency 경고 4개가 있으며 이번 변경 위치의 경고는 없다.
- `tests/browser/session-experiment.cjs`: 실제 FE 구성요소·서비스·API adapter를 Chromium에서 실행하고 HTTP만 메모리 fixture로 대체했다. 320×900, 375×900, 844×390, 1440×900에서 기본 체크·게시 연결·해제·부분 실패·기존 완료 글·해결 버튼 제거를 확인했다. 운영 게시글·세션을 만들지 않았다.
- 브랜치 흐름 단위 검사 9개 및 dev 대상 흐름 검사 통과. 버전 검사와 CP01~CP08 seal/check를 커밋·PR 전에 수행한다.

로컬 화면 검증은 운영 API 저장 검증과 다르다. dev 배포 소스 SHA, 불변 배포 URL, 설정·상위 API 버전, 실제 dev 화면 검사, rollback 식별자와 main 승격 결과는 릴리스 PR에 기록한다. Vercel은 컨테이너 image digest 대신 배포 URL로 식별한다. 배포 검증에서도 실사용자 데이터 쓰기는 하지 않는다.
