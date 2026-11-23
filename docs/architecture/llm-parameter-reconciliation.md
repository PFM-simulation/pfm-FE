# LLM 적용 파라미터 표시 검증

## 적용 완료 후 이전 오류 정리 (2026-11-24)

PC·모바일에서 새 canonical 입력의 적용이 확인되면 이전 입력의 저장·검토 오류와 실행 전 검증 오류를 정리한다. 즉시 완료 응답과 WebSocket 이후 상세 재조회 경로에 같은 처리를 적용한다. 일반 조회 응답이나 중복 완료 영수증은 새로 발생한 오류를 지우지 않는다. 공유 workflow의 오류는 해당 저장·검토 오류 객체와 일치할 때만 정리하므로 별도 Job·통신 오류와 제출 결과 불확실 상태를 유지한다. 오류 표시 정리는 실행 승인이나 자동 재시도를 의미하지 않는다. [재현 및 검증 기록](../development/llm-parameter-error-reconciliation-20261124.md).

## 저장 버전으로 입력 미리보기 연결 (2026-10-26)

동기화된 사전과 Lab의 live 사전은 동일한 항목을 가져도 수집 출처가 달라 hash가 다를 수 있다.
이를 같은 버전으로 간주하지 않는다. 저장된 입력의 상세 조회에는 `simulationId`를 전달하고,
API가 소유권을 확인한 뒤 저장 pin의 정확한 template/dictionary를 반환한다. 미리보기 POST도
같은 ID와 저장값을 전달한다. 버전 ID는 브라우저에 복원하거나 사용자 입력으로 받지 않는다.

템플릿 요청의 중복 제거 키에는 case·simulation ID와 기대 dictionary/template 버전을 함께 사용한다. 저장 입력의 값 편집은
같은 계약을 사용하고 새 template 선택·파일 import는 live 계약을 사용한다. 현재 상세와 저장된
dictionary/template hash·ordered identity의 엄격한 비교, 실제 reader 철자 보강, 저장 후 미리보기,
stale 응답 폐기, 실행 직전 서버 snapshot 재확인은 유지한다. Desktop/Mobile 공용 흐름에 적용한다.

회귀 테스트는 조회·미리보기 transport의 simulation ID, 위조 release 필드 제외, live/저장 계약
분리와 수동 값 편집의 계약 유지를 검증한다. API는 별도로 소유권·값 불일치·렌더 중 변경을 검증한다.
`tests/browser/runtime-input-preview.cjs`는 local production build에서 HTTP/WebSocket만 fixture로 대체해
PC 1366px·모바일 390px의 버전 경합, legacy 초안 보존, nullable 버전 복원을 검증한다.
동일 6개 시나리오는 수정 전 4개 실패, 수정 후 6개 통과했으며 실제 원격 Lab 검증과 구분한다.
미검증 로컬 초안은 저장값과 별도로 보존하고, 서버값이 보인다는 이유로 삭제하거나 template 기본값으로 대체하지 않는다.

실제 웹 검증에서 완성된 최신 초안은 `isExecutable=false`, `missingFields=["llmValidation"]`로 저장됨을 확인했다.
입력 파일 검토와 실행 승인을 분리하여, canonical 저장값이 있고 실제 필수값 누락·INVALID 진단이 없는 초안은
AA 미리보기를 요청한다. `llmValidation`은 실행 준비 표시이며 이 표시만으로 파일 검토를 차단하지 않는다.
서버의 소유권·저장 snapshot·reader 검증은 그대로 적용된다. 빈 skeleton, 미저장 편집, 실제 누락/오류가 있는
입력은 미리보기를 요청하지 않으며 이전 파일과 다운로드도 비운다. 이 동작은 `isExecutable`이나 Job 실행 권한을 변경하지 않는다.
추가 PC/모바일 회귀는 실행 미승인 초안의 파일 표시와 이후 입력 누락 이벤트에 따른 파일 제거를 확인한다.

## 변경 전 검증·정리 계획 (2026-10-12)

- 범위는 기존 Desktop/Mobile 공용 파라미터 editor와 chat 완료 후 canonical snapshot 반영이다. 새 파라미터나 솔버의 공간 조건 해석은 추가하지 않는다.
- Simulation WebSocket이 chat 완료보다 먼저 도착한 경우와 반대 순서, 저장값을 변경하지 않은 채팅, 혼합 대소문자 runtime identity를 회귀 검증한다. 먼저 실패를 기록한 뒤 상태 반영 조건을 수정한다.
- 반복 field에서 LLM 응답으로 채워진 행이 늘어난 뒤 추가 버튼, 비어 있는 오류 행, 상 개수로 제한되는 행을 검증한다.
- 기존 입력 미리보기 테스트의 중복 저장 snapshot/편집 fixture는 하나의 canonical fixture로 합친다. 서로 다른 계약 차단, 현재 값 갱신, exact runtime spelling 검증은 유지한다. 별개 UI/실행 테스트는 제거하지 않는다.
- 저장 계약과 request payload는 유지하며 컴포넌트 검증, 파라미터 관련 기존 테스트, 전체 테스트와 TypeScript/빌드로 확인한다.

## 수정한 동작

- chat 완료 시 workflow와 응답의 비교뿐 아니라 마지막 editor 반영값을 비교한다. WebSocket 선도착으로 저장값은 최신인데 미저장 editor가 과거 값에 남는 경로를 닫는다. 표시 label과 runtime 철자 보강은 이 비교에서 저장값 변경으로 취급하지 않는다.
- API의 완료 assistant에 있는 선택적 `simulationDraft` 성공 영수증으로 동일값 재적용도 반영한다. 현재 session·Simulation에 속한 `messageId`를 기준으로 중복을 제외하며, 최신 영수증은 `createdAt`과 같은 시각의 서버 목록 순서로 고른다. 편집 draft의 `appliedChatMessageId` baseline과 비교해 적용 이후의 수동 편집은 재접속 후에도 유지하고, offline 동안 새 적용이 끝났으면 이전 draft를 정리한다. marker 없는 기존 draft는 보존한다.
- 반복 field의 추가/삭제는 실제 보이는 행 수를 기준으로 한다. 비어 있어도 오류/검토 대상인 행은 표시한다. NG/CYCLE의 활성 상 개수 제한과 숨겨진 값의 보존은 유지한다.
- Profile에 저장된 PRIMARY, IWALL/JWALL/KWALL, INUCL/JNUCL/KNUCL 값을 표시한다. 숫자를 특정 면이나 보장된 성장 방향으로 해석하지 않는다. NG는 결정방향 수, CYCLE은 배향 반복 수로 표현한다.
- 채팅 renderer는 HTML comment를 숨긴다. 후보 fingerprint/context는 원본 메시지에 그대로 남으므로 Worker의 후속 적용 식별 계약은 바뀌지 않는다. `\[0,1\]` 같은 표 안의 구간과 code 안의 구분자는 수식으로 바꾸지 않으며, 독립된 display LaTeX와 inline LaTeX는 유지한다.
- 2개 저장/편집 fixture를 canonical snapshot fixture 하나로 합쳐 기존 저장 후 미리보기 테스트의 중복을 줄였다. 계약 불일치 차단과 최신 값 반영 검증은 유지한다.

## 검증

수정 전 반복 field 2개, Markdown 3개, 한국어/영어 Profile 2개의 실패를 재현했다.
회귀 검증은 chat/Simulation 이벤트의 양쪽 순서, 조회 전용 채팅, exact runtime 이름,
canonical 공간 입력의 editor·경계조건 selector·저장 body 보존을 포함한다.
실제 공간 조건의 과학적 타당성과 solver 실행 성공 여부는 이 FE 검증의 결론에 포함하지 않는다.

`tests/browser/llm-parameter-reconciliation.cjs`는 실제 로컬 production build를 사용한다.
HTTP와 WebSocket transport만 가짜 응답으로 대체하고 인증 gate, parser, Simulation2Page,
editor와 sessionStorage를 실제로 실행한다. 원격 API write와 Job 실행은 만들지 않는다.
로컬 `npm run build`/`npm run start -- -H 127.0.0.1 -p 39317` 이후 실행한다:

```sh
PFM_FE_URL=http://127.0.0.1:39317 node tests/browser/llm-parameter-reconciliation.cjs
```

기존 검증 환경의 Playwright/Chromium 위치는 `PFM_PLAYWRIGHT_MODULE`과
`PFM_CHROMIUM_PATH`, 출력 위치는 `PFM_FE_ARTIFACTS`로 지정할 수 있다.
production 주소에서는 실행을 거부한다.

2026-10-12 검증 결과: Vitest 74개 파일의 569개 테스트, TypeScript 검사,
변경 파일 ESLint와 production build를 통과했다. 실제 페이지 browser 검증은
1366px와 390px에서 각 4개 시나리오를 통과했다. 각 화면에서 두 이벤트 순서,
동일값 재적용, 조회 전용 답변을 확인했으며, 동일값 시나리오는 중복 영수증,
적용 이후 수동 편집의 reload 보존, offline 신규 적용 후 reload 반영까지 검증했다.
browser의 API 응답은 fixture이며 실제 배포 서버나 solver 검증 결과를 뜻하지 않는다.
