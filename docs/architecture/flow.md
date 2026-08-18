# pfm-FE 주요 흐름

## PFM 인증 진입

1. 보호 route가 현재 PFM auth 상태를 확인한다.
2. 인증되지 않았으면 login으로 이동하고 원래 same-origin 경로를 보존한다.
3. 로그인 후 허용된 return path로 복귀한다.
4. 401은 refresh 경계를 거치며 403 권한 부족과 구분한다.

CMS route와 PFM simulation route의 인증 상태를 서로 대체하거나 공유한다고 가정하지 않는다.

## Session과 Simulation 진입

1. 사용자가 기존 chat session을 선택하거나 새 session을 만든다.
2. Session에 연결된 simulation을 조회한다.
3. Simulation detail의 canonical parameter snapshot을 화면 workflow로 변환한다.
4. 좌측 tree는 session 아래 Job 이력을 cache-only `sync=false`로 읽는다.
5. 선택한 session/simulation/job 식별자는 각각의 query와 UI 상태에 따로 유지한다.

## Parameter 편집과 저장

1. Dictionary와 template detail에서 순서, label, version, literal을 읽는다.
2. UI는 local draft를 편집하지만 raw key나 required rule을 추정하지 않는다.
3. Save 시 helper가 draft를 canonical snapshot PUT DTO로 변환한다.
4. Backend 422 field error는 연결 가능한 입력과 details panel에 표시하고 draft를 유지한다.
5. Active Job이 있으면 parameter mutation을 차단한다.

## Chat/LLM parameter 반영

1. UI는 `lib/api/chatSessions.ts`를 통해 메시지를 전송한다.
2. 성공 응답 뒤 backend가 저장한 simulation detail을 다시 읽는다.
3. `draftUpdateAllowed=true`인 canonical 변경만 local draft와 preview를 갱신한다.
4. Downgrade/no-op 응답은 메시지 성공과 simulation zero-write를 구분한다.

## Job 제출

1. 현재 canonical snapshot이 실행 가능한지 확인한다.
2. Run review 전과 POST 직전에 `listSimulationJobs(simulationId, { sync: false })`로 active Job을 확인한다.
3. `submitted`/`pending`/`running`이 하나라도 있으면 새 제출을 막는다.
4. Active Job이 없으면 terminal simulation 상태와 관계없이 같은 `simulationId`로 다음 Job을 제출할 수 있다.
5. 성공하면 새 `jobId`를 monitor 대상으로 설정하고 이전 Job의 progress/event/result/viewer 상태를 승계하지 않는다.
6. Timeout/network/502로 제출 결과가 불확실하면 POST 직전 Job ID 기준선 이후 새 attempt만 reconciliation하고 blind retry하지 않는다.

## Job monitor와 취소

1. Monitor는 `listJobEvents(jobId, { sync: true })`로 upstream 동기화를 요청한다.
2. 이어서 `getJob(jobId, { sync: false })`로 detail을 읽는다.
3. `completed`/`failed`/`cancelled`가 되면 polling을 종료하고 stale non-terminal 응답으로 되돌리지 않는다.
4. Cancel 응답 `cancelled`는 terminal이지만 `stop_pending`은 종료 확인 대기이므로 polling을 유지한다.
5. 모든 상태는 현재 `jobId`에 귀속한다.

## Result와 VTK viewer

1. Terminal Job의 result 목록과 detail을 `lib/api/results.ts`로 읽는다.
2. Field file pagination에서 실제 timestep label을 수집한다.
3. 사용자가 시각화 열기를 선택하면 backend visualization session 없이 result content API를 통해 VTK XML을 요청한다.
4. Viewer는 current timestep을 우선 로드하고 사용자 설정 window를 prefetch한다.
5. Cache는 browser-local이며 backend DTO나 credential을 저장하지 않는다.
6. Color map, scalar range, probe/profile, screenshot/CSV export는 기존 viewer와 local 분석 경계에서 처리한다.

## CMS 흐름

- Public/admin CMS 화면은 `lib/api/cms.ts`와 CMS asset content path만 사용한다.
- `/simulation2` 상태, PFM token namespace, Lab runtime을 CMS 화면에 전파하지 않는다.
- 별도 요청이 없으면 CMS 기능과 인증 흐름을 수정하지 않는다.

## 오류 처리

- 401, 403, 409, 422, configuration error, upstream/network error를 구분한다.
- 성공한 새 action은 같은 화면에 남은 이전 오류를 정리한다.
- Retry는 operation의 idempotency와 backend 상태를 확인한 경우에만 수행한다.
- Credential, Cookie, Authorization header, token은 로그·문서·screenshot 이름에 기록하지 않는다.

## 검증 흐름

- Pure helper/adapter: 관련 unit test.
- API/proxy 경계: 관련 route/boundary test와 필요 시 type/lint.
- UI/route/auth/반응형/접근성/motion: dev server 확인 후 localhost browser QA.
- 문서/Codex 설정만 변경: 선택 문서 marker/경로, hook test, Markdown 구조, `git diff --check`; browser QA는 하지 않는다.
