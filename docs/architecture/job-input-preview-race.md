# AA_PFM_input.TXT 조회 경합 수정 기록

- 작업 유형: 서비스 로직·UI 경계·외부 연동·문서화
- 적용: pfm-FE / Next.js, Desktop·Mobile 공통
- 기준: `.codex/ai_rule_developer/GLOBAL_RULES.md`, 계층·외부 연동·API·문서 규칙, 사용자 제공 2026-09-18 수정 요구서 FE-01~04 / T01~T10
- 범위: 프론트엔드 조회 흐름과 검증. 백엔드·DB·공개 API 계약 변경 없음.

## 확인한 조기 호출 경로

`VisualizationContextPanel`의 `JobInputPreview`는 선택 Job을 `useJobInputPreview(jobId)`에 전달했다. 기존 hook의 effect는 Job ID가 생기면 즉시 `getHistoricalJobInputFile`을 호출했으며 제출 응답과 Lab 식별자 준비 여부를 확인하지 않았다. 따라서 `Simulation2Page.submitJob`의 생성 POST가 진행 중이어도 기존 `useSimulationJobResults` WebSocket snapshot/updated가 목록과 선택에 먼저 반영되면 `/input` 조회가 먼저 시작될 수 있었다.

닫힌 disclosure·숨긴 탭·우측 panel도 기존에는 mount를 유지했다. 이 때문에 단순 unmount cleanup만으로는 패널 닫기에 따른 취소를 보장할 수 없었다.

## 리팩토링 결과

초기 구현의 중복 저장소·이벤트 전달 계층을 제거했다. 준비 metadata와 활성 요청은 `jobInputPreviewRequest.ts`의 Job별 entry 하나가 소유한다. 별도 준비 상태 Map·revision·listener 집합·완료 제출 ID 집합을 없애고, 상세/입력 HTTP 요청의 timeout·취소·늦은 응답 처리를 공통 read 경로로 합쳤다. 진행 중 제출 시도의 baseline만 유지하며 201로 확인된 Job은 다른 시도의 baseline에 추가한다.

별도 활성 상태 Provider 파일은 제거하고 기존 `ContextPanel`이 context를 직접 소유하도록 했다. 실제 미리보기는 선택 Simulation의 기존 이벤트와 상세 조회를 사용하므로 비활성 목록의 `SimulationTreeSidebar` 연결도 원복했다. 원래 버그 수정 전체의 변경 파일은 **23 → 20개**, 제품 코드 파일은 **13 → 10개**로 줄었다. API adapter·UI·hook의 책임 분리는 유지한다.

동작 정책은 [입력 원문 조회 흐름](flow.md#입력-원문-조회)과 [저장 입력 API 소비 규칙](../api/specification.md)에 유지한다. 201·식별자 확인, 최대 5회 상세 재조회·30초 전체 한도, 오류 분류·취소·인증 격리·원문 보존은 바뀌지 않는다.

리팩토링 후 검증: 전체 45개 파일 **362개 테스트**, TypeScript 검사, 변경 TS/TSX ESLint, Desktop·Mobile **11개 viewport**의 브라우저 회귀 검증 통과. 동시 제출 해제 범위와 실제 ContextPanel의 탭/닫기 취소를 추가 검증했다. 실제 API 검증은 아래 리팩토링 전 기록이며, 이번 내부 구조 변경에서는 원격 Job을 추가 생성하지 않았다.

## 변경 파일

| 파일 | 변경 이유 |
| --- | --- |
| `components/simulation/workbench/jobInputPreviewRequest.ts` | 준비 metadata·제출 시도·단일 요청·재조회·취소의 공통 경로 |
| `components/simulation/workbench/useJobInputPreview.ts` | coordinator 구독과 현재 원문 다운로드 |
| `components/simulation/workbench/JobInputPreview.tsx` | 준비·조회 불가·오류별 안내와 수동 확인 |
| `components/simulation/workbench/ContextPanelSection.tsx` | 입력 section에 한해 접기 시 unmount 지원 |
| `components/simulation/workbench/ContextPanel.tsx` | 탭 전환 시 입력 조회 비활성화 |
| `components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout.tsx` | Desktop sidebar·Mobile drawer 닫기 연결 |
| `components/pages/simulation/Simulation2Page.tsx` | 기존 생성 POST를 제출 시도 추적에 연결 |
| `components/simulation/sessions/useSimulationJobResults.ts` | 기존 현재 Simulation WS에서 준비 metadata 전달 |
| `components/providers/LanguageProvider.tsx` | 한국어·영어 안내 |
| `lib/api/jobs.ts` | 상세 read adapter의 `cache: no-store` 옵션 허용 |
| `tests/JobInputPreview.test.tsx` | 기존 원문·다운로드 테스트에 준비 조건 반영 |
| `tests/JobInputPreviewRace.test.tsx` | 지연 응답·가상 타이머로 T01~T10 검증 |
| `tests/browser/responsive-workbench.cjs` | 실제 UI의 상세 조회 fixture 및 허용 경로 갱신 |
| `docs/api/specification.md` | 입력 조회 소비 정책·오류·한도 반영 |
| `docs/architecture/{architecture,flow,state,component,directory}.md` | 실제 흐름·상태·모듈 책임 갱신 |
| `docs/architecture/job-input-preview-race.md` | 구현·검증·실제 API 요청 순서 기록 |

## 로컬 인수 결과

`tests/JobInputPreviewRace.test.tsx`는 API adapter 응답을 제어하고 실제 coordinator/hook/presentation을 실행한다. UI 테스트에서 API만 대체하며 실제 연동 결과는 다음 절에 별도로 기록한다.

| 인수 | 검증 결과 |
| --- | --- |
| T01 | 지연된 생성 응답 전 입력 호출 0회, 201 후 1회. 같은 Simulation의 기존 Job 조회 가능. 두 제출이 겹쳐도 먼저 201을 받은 Job만 해제 |
| T02 | 식별자 누락 409 → 준비 안내 → `sync=false` 상세 → 파일 200. 생성 재호출 없음 |
| T03 | null 식별자 201 이후 WS 갱신으로 조회. 중복 상세 요청 없음 |
| T04 | 이전 생성 응답 없이 상세 확인. submitted·completed·failed·cancelled 중 식별자가 있는 Job 조회 |
| T05 | 상세 재조회 시각 1/3/7/15/23초, 최대 5회. 무응답 상세와 뒤늦게 시작한 입력 조회 모두 최초 30초 deadline에서 취소. 반복 이벤트·409에도 한도 유지 |
| T06 | 식별자 없는 종료 3상태, 409 2종·404 2종·401·403·502·503·네트워크·취소 구분 |
| T07 | 선택·닫기·계정 변경 시 취소. mount를 유지한 실제 ContextPanel의 탭/외부 panel 전환에서도 타이머 종료 |
| T08 | 생성·WS·선택이 겹쳐도 입력 동시 요청 1개. 두 소비자 중 하나만 닫아도 남은 요청 유지 |
| T09 | WS 성공 이후 늦은 상세 오류 무시. 409 복구 중 닫았다 다시 연 동일 Job의 성공을 이전 입력 오류가 덮어쓰지 못함 |
| T10 | 렌더링 `preview`와 저장 파일 `content` 분리 유지 |

지연 생성 시험의 순서는 다음과 같다. 이 순서는 가상 시간과 제어한 응답으로 반복 검증했으며 서버가 이 지연 시간을 보장한다는 의미가 아니다.

| 순서 | 관측 | 입력 호출 수 |
| --- | --- | --- |
| 1 | 생성 POST 시작, 시도 baseline 등록 | 0 |
| 2 | 목록/WS에 새 Job 노출, UI 선택 | 0 |
| 3 | WS가 유효 식별자를 먼저 전달하더라도 해당 생성 응답 대기 | 0 |
| 4 | 동일 Job의 201 수신, 식별자 확인 | 1 |
| 5 | 추가 WS/선택 갱신, 파일 200 | 1 |

리팩토링 전 실행 결과(아래 실제 API 검증과 같은 구현):

- `npm test -- --reporter=dot --maxWorkers=2`: 45개 파일, 360개 테스트 통과.
- `npx tsc --noEmit --incremental false`: 통과.
- 변경 TS/TSX 파일 ESLint: 통과.
- `git diff --check`: 통과.
- `node tests/browser/responsive-workbench.cjs all job-input`: 320/360/375/390/412/430/768/1024/1280/1366/1920px의 11개 viewport 통과. 원문 줄바꿈·내부 스크롤·전체보기·다운로드·선택 전환·파일 없음 후 수동 복구 검증. 390px/1366px 스크린샷도 확인했다.
- 최초 전체 병렬 테스트에서 기존 `AnalysisWorkspace` 테스트 1건이 5초 제한으로 실패했다. 동시성을 2로 낮춘 전체 재실행 2회는 모두 통과했다. 브라우저 fixture 번들의 기존 Worker `import.meta` 경고는 이번 입력 조회 경로에서 실행되지 않았으며 페이지 오류는 없었다.

## 실제 API 연동 결과 — 2026-09-18 KST

사용자가 지정한 `https://cmsl.kookmin.ac.kr/`의 동일 출처 `/api/v1` 프록시로 검증했다. 리팩토링 전 조회·준비 상태 모듈과 `lib/api/jobs`, 공통 인증 client를 번들해 실제 API에 연결했다. 인증은 테스트 프로세스 메모리에만 유지했다. 이 검증은 수정 모듈과 실제 API의 연동이며 배포된 웹 UI가 수정되었다는 의미는 아니다. 브라우저 UI 검증은 위의 로컬 fixture로 별도 수행했다.

| KST | 공개 Job ID / 작업 | 상태·request ID |
| --- | --- | --- |
| 21:30:23.990 | `c9864789-f2a1-4c75-a7d0-b13f09167501` 상세 확인 | 200 / `ef3ad301-e907-4b3f-9766-fa188791922c` |
| 21:30:24.280 | 동일 완료 Job 입력 조회 | 200 / `8a244606-d269-4c06-942d-c87361556c5f` |
| 21:30:24.980 | `738f79be-59ac-422f-92f3-d4d1277f5b72` 취소 Job 입력 조회 | 200 / `6d701a94-8b9c-4e71-84f1-996d65782db0` |
| 21:30:25.588 | `71eeca58-0c03-49cb-b3a7-94b097ef864f` 실패 Job 입력 조회 | 200 / `b6c128ea-344f-4b41-85ad-5cd465738ecd` |
| 21:30:25.920 | 완료 Job 구독을 즉시 해제하고 취소 Job으로 전환 | 새 대상 입력 200 / `be5f8c2c-abbe-4058-9741-72b5bae871ab`. 이전 대상 ready 게시 0회 |
| 21:31:43.225 | 신규 테스트 Job `809bef7e-7e0b-40bd-b618-bc48cbd17145` 생성 완료 | 201 / `3816d7f7-614d-4c54-b492-b756df38a3ed` |
| 21:31:43.226 | 해당 201의 식별자 확인 후 입력 조회 시작 | `waiting → loading`, 생성 응답 이전 입력 요청 없음 |
| 21:31:43.625 | 동일 신규 Job 입력 조회 완료 | 200 / `4e5759fd-a7bc-4b85-b56d-18612cc00839`. 입력 조회 1회, 자동 재조회 0회 |

실제 환경에서 일시 409를 강제로 발생시키거나 생성 응답을 지연시키지는 않았다. 그 경합은 T01~T10의 제어된 응답으로 검증했다. 요청 진단에는 공개 식별자·시각·상태·오류 코드·request ID만 기록하며 토큰·인증 헤더·입력 원문·파라미터 값은 기록하지 않았다.

검증용 신규 Job만 정리했다. 21:34:04.506의 `/cancel` 응답은 502였으나, 21:37:55.091에 `GET /jobs/809bef7e-7e0b-40bd-b618-bc48cbd17145?sync=true`가 200을 반환했고 최신 상태 `cancelled`를 확인했다(request ID `3b338a88-533f-42fe-8ebb-110e2d2c627a`). 취소 POST는 재전송하지 않았다. 이 명시적 정리 확인의 `sync=true`는 미리보기의 `sync=false` 자동 재조회와 별개다. 생성 기록은 삭제하지 않았다.

배포·커밋·원격 PR 작성은 수행하지 않았다. 위 변경 파일·호출 조건·인수 결과를 PR 본문에 사용할 수 있다.
