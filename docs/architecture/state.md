# pfm-FE 상태 모델과 전이

## 상태 분류

| 상태 종류 | Owner | Source of truth | Persisted | 예시 |
| --- | --- | --- | --- | --- |
| PFM server state | PFM API server | API response | backend DB | user, simulation, job, result, CMS, feedback |
| Query cache | TanStack Query | 마지막 성공 API response | 아니오 | admin, experiments, node monitoring |
| Feature read snapshot | `/simulation2` page/feature hook | resource key별 마지막 성공 API response | 아니오 | session/simulation 목록, message history, Job/Result 목록과 선택 Result detail |
| Workflow view state | `Simulation2Page`/feature hook | 현재 UI orchestration | 일부 draft만 | selection, progress, stage, error |
| Form state | 각 form/component | 사용자 입력 | 기능별 | login, CMS edit, run review |
| Auth token state | `authTokenStorage` | `sessionStorage` | 탭 session | access/refresh token |
| Recoverable draft | Zustand stores | browser storage | 예 | chat/parameter draft, uncertain create marker |
| Feedback prompt deferral | `feedbackPromptDeferralStorage` | `localStorage` + auth-session marker | 로그인 세션 동안 | `나중에`를 선택한 terminal Job ID |
| In-flight chat operation | `useChatMessageOperations` session-keyed registry | browser memory | 아니오 | client message identity, pending/uncertain phase, known server IDs, authoritative pending session IDs |
| Viewer hot cache | VTK hooks/providers | browser memory | 아니오 | timestep XML, parsed model, load status |
| Viewer persistent cache | `VtkIndexedDbCache` | IndexedDB | 예 | 한번 내려받은 timestep XML |
| User preference | provider/hook | `localStorage` | 예 | language |

UI는 backend resource status를 임의로 확정하지 않는다. create/update response 또는 후속 조회가 성공했을 때만 server state를 갱신한다. Simulation inventory의 mutable offset pagination은 ID 중복/`total` 변화를 검사하고 최대 3회 전체 pass를 다시 읽으며, 완전한 단일 pass가 아니면 기존 snapshot을 교체하지 않는다.

URL session 복원은 server state hydration이며 mutation이 아니므로 session/simulation 목록 refresh를 발생시키지 않는다. 복원과 workbench refresh는 session generation, refresh sequence와 session별 message mutation revision을 모두 확인해 가장 최신 snapshot만 게시한다. Stale message transport callback의 POST response와 reconciliation read는 operation/draft만 수렴시키며 화면 snapshot을 직접 게시하지 않고, 현재 session restore가 끝난 뒤 sequence-guarded fresh refresh를 사용한다. Session detail과 messages는 독립 resource이므로 한쪽 실패가 다른 쪽의 성공 snapshot, 특히 pending indicator를 폐기하지 않는다. 수락된 AI message는 session 정렬 metadata가 바뀌므로 session 목록을 한 번 갱신하고, `draftUpdateAllowed=true`이거나 연결 simulation identity/status가 실제로 바뀐 경우에만 simulation 목록을 한 번 갱신한다. Create/update/delete와 terminal Job 확인도 영향받은 resource의 단일 owner에 한 번만 refresh를 요청한다. 같은 event에서 parent callback, child hook과 workflow status effect가 각각 같은 resource를 갱신하지 않는다. Job/Result 목록의 mutation 후 refresh는 mutation 전에 시작한 in-flight GET의 응답을 최신 결과로 채택하지 않고, 그 요청이 끝난 뒤 fresh read를 한 번 실행한다. 동일 terminal/cancel transition key로 동시 진입한 consumer는 그 fresh read를 공유한다. Result availability와 최신 completed Result는 공유 Result 목록 snapshot에서 파생하며, terminal 전이는 현재 Job ID와 일치하는 Result만 사용한다.

## Backend 계약 enum

### 계정과 인증

| Enum | 값 | 의미 | Terminal/비고 |
| --- | --- | --- | --- |
| Account request | `pending` | 관리자 검토 전 | 비종료 |
|  | `approved` | 계정 승인 | 종료 |
|  | `rejected` | 요청 거절 | 종료 |
| User role | `user` | 일반 PFM 사용자 | role |
|  | `admin` | 전체 관리자 | role |
|  | `kmu_cmsl` | node monitoring/feedback 권한이 추가된 특수 사용자 | role |
| User status | `active` | 로그인/보호 기능 사용 가능 | 활성 |
|  | `inactive` | 보호 기능 차단 | 비활성 |

`emailVerified`는 별도 boolean이다. `/simulation2` guard는 token뿐 아니라 `emailVerified=true`도 요구한다.

### Chat

| Enum | 값 | 의미 | Terminal |
| --- | --- | --- | --- |
| Chat session status | `active` | 메시지/연결 simulation 작업 가능 | 아니오 |
|  | `closed` | 닫힌 세션 | 예 |
| Message role | `user` | 사용자 메시지 | 해당 없음 |
|  | `assistant` | LLM 응답 | 해당 없음 |
|  | `system` | 시스템 메시지 | 해당 없음 |
| Message processing status | `pending` | LLM 응답 처리 중 | 아니오 |
|  | `completed` | LLM 응답 처리 완료 | 예 |
|  | `failed` | LLM 응답 처리 실패 | 예 |
| Message feedback | `LIKE` | 긍정 평가 | 해당 없음 |
|  | `DISLIKE` | 부정 평가 | 해당 없음 |

Chat message의 UI-only `deliveryStatus`는 `sending`, `sent`, `failed`이며 API DTO에 저장되는 field가 아니다. 서버 user message의 `status=pending`은 session을 다시 열거나 client-side timeout이 경과해도 UI `deliveryStatus=sending`과 assistant 응답 대기 UI를 복원하는 기준이다. 응답 대기 UI는 별도 boolean에 복제하지 않고 현재 session의 server pending message 또는 local sending operation에서 파생한다. 서버 status가 `completed` 또는 `failed`인 terminal message만 `sent`로 표시한다. Pending이 message 생성 시각부터 message request timeout인 10분 이상 유지되면 `processingTimedOut=true`인 회복 가능 상태로 파생해 준비 문구와 `sending`은 유지하고 composer 잠금만 해제한다. 이는 server status를 terminal로 저장했다고 추측하는 것이 아니라, 다음 POST가 stale pending을 정리할 수 있게 하는 UI recovery boundary다. 기존 session은 현재 session ID와 일치하는 첫 authoritative message snapshot이 성공해야 history-ready가 되며, 그 전에는 composer를 잠근다. 새로 생성되어 비어 있음이 확정된 session은 즉시 history-ready다. 이 정보는 `pfm-new-empty-chat-session-v1` one-shot marker로 URL hydration까지만 전달하며 60초 뒤에는 신뢰하지 않는다. `status=failed`에는 처리 실패 안내를, terminal `completed`인데 usable assistant message가 없는 경우에는 응답 부재 안내를 표시한다. 둘 다 전달 성공과 별도이며, 전달 여부가 불확실한 UI-only `deliveryStatus=failed`와 혼용하지 않는다. Local 전송 작업은 session/client message identity로 소유권을 확인한 뒤에만 갱신·삭제하므로 오래된 callback이 같은 session의 새 작업을 지울 수 없다. `uncertain` 작업은 성공한 authoritative message 조회에서 새 저장 row가 3회 연속 없을 때만 `failed`로 수렴한다. GET 오류는 negative evidence가 아니므로 횟수와 관계없이 `uncertain`을 유지한다. Authoritative GET에서 확인한 session별 pending 여부는 다른 session을 선택한 뒤에도 유지해 해당 session의 rename/delete를 잠그며, session 선택 자체는 허용한다. 이 상태는 Job monitor loading과 별도로 관리하며, active Job 자체는 Chat composer를 잠그지 않는다.

### Simulation

| 값 | 의미 | 수동 parameter 저장 | Terminal |
| --- | --- | --- | --- |
| `draft` | 입력이 불완전하거나 검토 중 | 허용 | 아니오 |
| `ready` | 실행 가능한 입력 완성 | 허용 | 아니오 |
| `queued` | 실행 요청이 대기 중 | 원 simulation 직접 저장 금지; UI 편집 후 새 simulation으로 저장 | 아니오 |
| `running` | 실행 중 | 원 simulation 직접 저장 금지; UI 편집 후 새 simulation으로 저장 | 아니오 |
| `completed` | 실행 흐름 완료 | 원 simulation 직접 저장 금지; UI 편집 후 새 simulation으로 복제 | 예 |
| `failed` | 실행 흐름 실패 | 원 simulation 직접 저장 금지; UI 편집 후 새 simulation으로 복제 | 예 |

수동 `PUT /simulations/{id}/parameters`는 `draft`/`ready`에서만 허용한다. UI는 active Job(`submitted|pending|running`) 중에도 parameter 입력을 허용하지만 원 simulation에 PUT하지 않고 새 simulation/session을 생성해 편집 snapshot을 저장한다. 기존 Job과 제출 snapshot은 변경하지 않으며 새 Job 실행은 terminal 상태까지 계속 차단한다. Terminal Job(`completed|failed|cancelled`)의 parameter 저장도 같은 replacement 흐름으로 원 history를 보존한다. Job 제출 결과가 불확실한 reconciliation 구간만 입력과 저장을 잠근다.

Run request는 첫 click 시 ref 기반 동기 lock과 UI pending state를 함께 설정한다. 실행 전 검토와 Job create 중에는 모든 Run 진입점을 비활성화하고, create 성공 후에는 active Job 상태가 lock을 이어받아 terminal 상태를 확인할 때까지 중복 제출을 막는다.

### Job

| 값 | 의미 | Active | 취소 가능 | Terminal |
| --- | --- | --- | --- | --- |
| `submitted` | API 서버에 등록됨 | 예 | 예 | 아니오 |
| `pending` | Lab 실행 대기 | 예 | 예 | 아니오 |
| `running` | Lab 실행 중 | 예 | 예 | 아니오 |
| `completed` | 정상 완료 | 아니오 | 아니오 | 예 |
| `failed` | 실패 완료 | 아니오 | 아니오 | 예 |
| `cancelled` | 취소 완료 | 아니오 | 아니오 | 예 |

취소 endpoint는 즉시 종료된 경우 `cancelled`, upstream 정지가 아직 완료되지 않은 경우 응답 전용 상태 `stop_pending`을 반환할 수 있다. UI는 취소 요청 중을 `cancelRequested=true` transient flag로 별도 관리하며 backend Job enum에 `stop_pending`을 섞지 않는다.

Terminal status를 관찰한 뒤 늦게 도착한 non-terminal snapshot은 무시해 상태가 되돌아가지 않게 한다.

### Result와 파일

| Enum | 값 | 의미 | Terminal |
| --- | --- | --- | --- |
| Result status | `completed` | 결과 사용 가능 | 예 |
|  | `failed` | 결과 생성 실패 | 예 |
| Frontend Result file type | `input` | 입력 snapshot | 해당 없음 |
|  | `output` | 시뮬레이션 출력 | 해당 없음 |
|  | `log` | 실행 로그 | 해당 없음 |
|  | `metadata` | 메타데이터 | 해당 없음 |

외부 API 참고 명세에는 file type `image`, `other`도 정의되어 있으나 현재 `lib/api/sharedTypes.ts`의 frontend union에는 포함되지 않는다. 해당 값의 UI 지원을 추가할 때 type, 표시, 다운로드 동작과 문서를 함께 갱신해야 한다.

### Visualization

| 값 | 의미 | Control 가능 | Terminal |
| --- | --- | --- | --- |
| `created` | session resource 생성됨 | 예 | 아니오 |
| `active` | viewer/session 활성 | 예 | 아니오 |
| `closing` | frontend가 모델링하는 종료 진행 상태 | 아니오 | 아니오 |
| `closed` | 종료됨 | 아니오 | 예 |
| `failed` | 생성/실행 실패 | 아니오 | 예 |

| 제어 enum | 전체 값 |
| --- | --- |
| View angle | `xy`, `xz`, `yz`, `iso`, `top`, `front`, `default` |
| Representation | `surface`, `surface_with_edges`, `wireframe`, `points`, `volume` |
| Scalar range mode | `global`, `current_timestep`, `custom` |
| Camera preset | `xy`, `front`, `default`, `top`, `xz`, `yz`, `iso` |
| Time action | `first`, `previous`, `next`, `last`, `set` |
| Export type | `screenshot`, `animation`, `data`, `scene`, `state`, `extractor` |
| Export status | `queued`, `running`, `completed`, `failed`, `cancelled`, `expired` |

Export terminal 상태는 `completed`, `failed`, `cancelled`, `expired`다.

### Derived output와 Feedback

| Enum | 값 | 의미 |
| --- | --- | --- |
| 전기화학 전위 분석 상태 | `queued`, `running`, `completed`, `failed` | `dohyen` wire contract를 사용하는 파생 결과 lifecycle |
| Feedback role | `admin`, `kmu_cmsl` | form 관리/row 작성 가능 role |
| Feedback column type | `text`, `number`, `boolean`, `datetime`, `json` | 표시/해석 metadata; cell은 문자열 저장 |

### UI/Local enum

| Enum | 전체 값 | Owner |
| --- | --- | --- |
| Workflow stage | `idle`, `chatting`, `draft`, `submitting`, `queued`, `running`, `completed`, `visualizing`, `ready`, `failed`, `cancelled` | `workflowTypes.ts` |
| Visualization preparation phase | `idle`, `creating`, `initializing`, `retrying`, `ready`, `uncertain`, `failed`, `cancelled` | `useVisualizationSession`의 UI-only state |
| Visualization availability | `checking`, `available`, `unavailable`, `error` | Simulation workflow |
| Backend action | `cancel-job`, `open-viz`, `close-viz`, `resync-viz` | Simulation UI intent |
| CMS admin access | `loading`, `anonymous`, `forbidden`, `authorized`, `error` | `useCmsAdminUser` |
| Lab health | `unchecked`, `healthy`, `needs-attention` | `useLabHealthCheck` |
| VTK cache entry | `loading`, `ready`, `error` | `useVtkTimestepCache` |
| Language | `en`, `ko` | `LanguageProvider` |
| Manual alloy type | `aluminum`, `ndfeb` | simulation adapter |
| CMS resource | `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups` | CMS adapter |

## 상태 전이

### 인증 session

| From | To | Trigger | Validator | Side effect |
| --- | --- | --- | --- | --- |
| anonymous | authenticated | login 200 | access/refresh/user 응답 | token 저장, refresh timer 예약 |
| authenticated | refreshed | proactive timer, 401, WS policy close | refresh token 유효 | token pair rotation |
| authenticated | anonymous | logout | 안전한 현재 내부 URL | 진행 중 refresh generation 무효화/abort, server revoke best-effort, local token/auth session flag와 사용자 귀속 query/draft 제거, public CMS query 보존, 보호 route guard가 현재 path/query/hash를 `next`로 가진 login 이동 |
| authenticated | anonymous | refresh 거부 | refresh가 400/401/403 반환 또는 refresh 뒤 원 요청이 다시 401 | 진행 중 refresh generation 무효화, token 제거, 중앙 auth-loss 전파 |
| authenticated | anonymous | 접근 권한 회수 | focus/수동 `GET /auth/me`가 403 반환 | token, 사용자 귀속 query/draft 제거; 보호 route만 guard가 login 이동, 공개 CMS는 익명 상태 유지 |
| authenticated | authenticated | refresh 일시 실패 | network/timeout/408/425/429/5xx | token과 현재 user를 유지하고 30초 뒤 또는 다음 보호 요청에서 재시도 |
| authenticated | authenticated | focus/visibility `GET /auth/me` 일시 실패 | retryable 오류 | 현재 user를 유지하고 중앙 provider에서 재시도 |
| token present | route allowed | `GET /auth/me` | active/verified/role 조건 | protected child render |
| token present | denied | `GET /auth/me` 실패/조건 불충족 | route별 guard | redirect 또는 403/error UI |

### Simulation과 Job

```text
Simulation: draft <-> ready -> queued -> running -> completed
                                 \-> failed

Job: submitted -> pending -> running -> completed
          |          |          \-> failed
          |          \------------> cancelled
          \------------------------> cancelled
```

Backend가 정확한 transition을 소유한다. UI mapping은 다음과 같다.

| Backend state | Workflow stage |
| --- | --- |
| Simulation `draft`, `ready` | `draft` |
| Simulation `queued` | `queued` |
| Simulation `running` | `running` |
| Simulation `completed` | `completed` |
| Simulation `failed` | `failed` |
| Job `submitted`, `pending` | `queued` |
| Job `running` | `running` |
| Job `completed` | `completed` |
| Job `failed` | `failed` |
| Job `cancelled` | `cancelled` |

`visualizing`과 `ready`는 backend Job 상태가 아니라 viewer 준비/사용 가능을 표현하는 UI stage다.

### Job monitor session

| From | To | Trigger | Validator | Side effect |
| --- | --- | --- | --- | --- |
| stopped | connecting | Job 선택/제출 | monitor token generation 일치 | 즉시 HTTP snapshot + WebSocket 연결, 연결 전 3초 fallback |
| connecting/fallback | streaming | WebSocket open + subscribe 전송 | socket/Job/simulation identity 일치 | 30초 HTTP safety timer |
| streaming | fallback | WebSocket close/error | monitor token generation 일치 | 즉시 snapshot + 3초 timer, 지수 재연결 |
| streaming/fallback | stopped | terminal + result 확인 | terminal status 안정화 | socket/timer/token cleanup |
| any active | replaced | 다른 Job monitor 시작 | generation 증가 | 이전 응답 무시, 이전 socket/timer 정리 |

WebSocket은 현재 UI가 소비하는 `status` channel만 구독한다. Parser는 모든 공개 message의 non-empty `jobId`/`simulationId`를 검증한다. `status`/`error`는 갱신 신호이며 backend 상태 문자열이나 public error payload를 UI enum/오류 DTO로 직접 변환하지 않는다. Canonical snapshot은 Job events `sync=true` → Job detail `sync=false` 순서로 갱신하고, in-flight 중 추가 trigger는 같은 generation의 trailing snapshot 한 번으로 coalesce한다. `ping`에는 `pong`으로 응답한다. Close `1008`의 token refresh는 identity가 검증된 정상 application message 사이에서 한 번뿐이며 정상 message 없이 반복되는 `1008`과 protocol timeout `4000`은 WebSocket 재연결을 멈추고 HTTP fallback을 유지한다. 정상 message를 받으면 장기 Job의 다음 token 만료를 위해 refresh allowance와 backoff를 초기화하되 public `error` message는 초기화 근거로 쓰지 않는다. Active simulation 선택 시 Job 목록 owner만 실행하고 초기 Result 목록은 생략하며, session 복원은 별도 Job 목록 요청 대신 현재 simulation과 generation이 일치하는 Job snapshot을 기다려 active/uncertain Job을 판정한다. Job이 terminal일 때 공유 Job/Result 목록 owner를 갱신하고, visualization availability는 같은 Result snapshot 중 현재 `jobId`에 속한 completed Result에서 파생한다. Active 상태에서는 불필요한 Result 목록과 최종 simulation status 조회를 생략한다. 모든 terminal 상태는 events → pre-Result Job detail → Result domain → post-Result Job detail → parent Simulation → exact current Job list의 ordered convergence가 성공할 때까지 3초부터 최대 30초 backoff로 최대 8회 또는 180초까지 순차 재확인한다. Job list가 실패하거나 해당 row가 아직 active/다른 terminal status이면 완료 key를 기록하지 않고 다음 fresh read를 허용한다. `completed`는 현재 Job의 Result record materialization도 성공 조건에 포함한다. Sidebar의 현재 Simulation은 list replica보다 canonical detail snapshot을 우선한다. 펼친 비현재 Simulation은 Job 목록을 `sync=true`로 읽은 뒤 exact Simulation detail까지 성공해야 자식/부모 snapshot을 함께 게시하고, 더 최신 inventory보다 늦은 detail은 버린다. Active일 때 요청 완료 5초 뒤 다음 조회를 예약한다. Terminal 보정 오류도 최대 8회까지 재시도하며 성공한 terminal/collapse/unmount에서 중단하고 re-expand/visible focus에서 새 확인 구간을 연다. 상한 뒤에는 timer를 정리하고 workbench 새로고침/visible focus가 새 GET-only 확인 구간을 연다. 불확실 Job create reconciliation도 같은 상한과 재개 규칙을 사용한다. Active Job HTTP snapshot 오류는 3회 연속 실패 후 사용자에게 표시하되 monitor fallback을 유지한다. Scalar UI가 도입되기 전에는 `scalar_data`를 수신하지 않는다.

### Visualization과 export

| From | To | Trigger | Validator | Side effect |
| --- | --- | --- | --- | --- |
| none | `created`/`active` | result visualization POST | completed/visualizable result | public ID를 runtime session handle로 보관 |
| `created`/`active` | 동일 상태 유지 | session 생성 후 3초 refresh readiness polling | Trame status `initializing` | 출력 탐색과 새 field/timestep을 detail cache에 반영 |
| `created` | `active` | upstream viewer 준비 | server response | controls 활성화 |
| controllable | updated | generic PATCH, time/camera/representation control | typed form + backend validation | view state refresh |
| controllable | 동일 상태 유지 | 사용자 latest/time read | visualization ID 일치 | PNG/metadata 또는 inline error 표시 |
| controllable | 동일 상태 유지 | animation/composite action | visualization ID 일치와 HTTP 성공; payload 최종 검증은 backend | 생성 요약 표시 또는 PNG 다운로드 |
| `created`/`active` | `closing`/`closed` | DELETE | current session | viewer cleanup |
| any non-terminal | `failed` | upstream error | server response | error 표시 |
| export `queued` | `running` | worker 시작 | server response | progress 갱신 |
| export `running` | terminal | 완료/실패/취소/만료 | server response | manifest 확인 후 download 또는 error UI |

Visualization readiness polling은 session 생성 응답의 public `visualizationId`를 target으로 삼는다. `/simulation2`는 좌측 Simulation을 선택하면 최신 completed Result를, 좌측 Job을 선택하면 해당 Job의 completed Result를 대상으로 Result 탭 진입을 기다리지 않고 readiness lifecycle을 시작한다. Result 탭 진입도 현재 선택된 completed Result 또는 최신 visualizable Result의 준비를 시작한다. Simulation/Job 클릭은 준비 중 여부나 같은 target 여부와 관계없이 매번 독립된 사용자 요청 generation을 만든다. 새 lifecycle은 이전 시각화 create/refresh/polling을 abort·cleanup하거나 기존 runtime session을 교체하지 않는다. `useVisualizationSession`은 요청별 `{resultId, visualizationId}`와 AbortController를 비영속 registry로 추적하고 UI preparation state만 마지막 클릭 operation에서 갱신한다. 준비 중인 시각화 버튼은 원래 icon/text를 낮은 opacity로 유지하고, 별도 overlay layer에서 회전 icon과 `시각화 요청 중` 문구를 표시한다. Public `visualizationId`를 `WorkflowState`, Zustand 또는 browser storage에 복제하지 않는다. 첫 refresh는 create 직후 즉시 호출하며, 각 lifecycle 안에서 identity가 무효화된 늦은 응답만 폐기한다. 로그아웃은 registry의 모든 visualization 요청을 abort하고 확인된 모든 visualization session을 DELETE한 뒤 token을 폐기하되 실행 중인 Simulation/Job에는 취소 요청을 보내지 않는다. Create/delete/refresh client timeout은 각각 30/10/15초이고 refresh proxy timeout은 30초다. Admin은 생성 또는 기존 매핑 재사용 응답마다 새 query generation을 열어 같은 `visualizationId`의 이전 `ready` cache가 첫 refresh 요청을 생략하지 못하게 하며 background tab에서도 readiness interval을 유지한다. Trame refresh status가 `initializing`이면 3초 후 다시 호출하고 `ready|error`, session close, 또는 `400|401|403|404|409|422` 응답에서 중단한다. `502|503|504` 등 일시적 upstream 오류는 UI phase를 `retrying`으로 표시하고 다음 3초 주기에 다시 시도하되 중첩 요청을 만들지 않는다. `/simulation2`는 마지막으로 선택한 대상의 `ready`를 받은 뒤에만 workflow visualization을 `active`로 바꾸며, 자동 준비는 Result Explorer를 강제로 Visualization 하위 탭으로 전환하지 않는다.

POST create가 timeout/network failure 또는 생성 응답 전 사용자 취소·로그아웃·세션 전환으로 끝나 resource 생성 여부를 모르면 `uncertainVisualizationCreations[resultId]`를 기록한다. 같은 Result 탭 체류 중에는 성공이나 실패로 단정하거나 자동 POST를 반복하지 않는다. 사용자가 재연결 action을 누르거나 Result 탭을 다시 진입하면 backend의 기존 mapping 확인/재사용 계약으로 새 lifecycle을 시작한다.

### Result/Visualization identity 소유권

| Identity | Backend source | Frontend owner | 저장 방식 |
| --- | --- | --- | --- |
| 열 수 있는 Result | Result 목록의 `resultId` | `WorkflowState.visualizableResultId` | page `useState`, 비영속 |
| 현재 viewer source Result | 사용자가 연 Result의 `resultId` | `WorkflowState.visualizationResultId` | page `useState`, 비영속 |
| Result Explorer 선택 | `ResultSummary.resultId` | `selectedResultSummary`와 일치하는 detail snapshot | page `useState`, 비영속 |
| 활성 server visualization | create 응답의 `visualizationId`와 요청 `resultId` | `useVisualizationSession` | operation별 runtime registry, 비영속; UI는 마지막 operation만 전경 표시 |
| create 결과 불확실 marker | 요청 `resultId` | `usePfmDraftStore.uncertainVisualizationCreations` | Zustand `sessionStorage`; 활성 ID가 아닌 복구 marker |

Job polling은 Job detail의 `resultId`를 viewer identity에 직접 쓰지 않는다. Terminal Result availability는 공유 Result 목록 snapshot으로 확인하고 `visualizableResultId`만 갱신한다. 사용자가 viewer 준비를 시작할 때만 `visualizationResultId`를 설정하며 close/error/session 전환에서 비운다.

### Feedback edit snapshot

Query 함수는 form/column/row GET만 수행한다. Default column 생성은 명시적인 새 form 생성 흐름에만 속한다. Dirty form/column/row는 편집 시작 snapshot을 baseline으로 유지하고, write 직전 fresh GET이 baseline과 다르면 mutation을 차단한다. 성공 mutation response와 delete tombstone은 exact query cache에 즉시 반영한다. Backend 계약에 version/ETag 기반 조건부 write가 없으므로 preflight GET 이후 mutation 전까지의 경쟁은 frontend만으로 원자적으로 차단할 수 없다.

## Draft와 browser persistence lifecycle

### `pfm-draft-store-v1` (`sessionStorage`, version 8)

- chat input: session ID별 저장, 새 session은 `__new-chat-session__`
- recent simulation file: `POST /simulation-input-previews`가 렌더링한
  `AA_PFM_input.TXT` generated input 또는 result excerpt
- recent content: 길이 1 MiB 이하만 원문 저장, 초과하면 metadata/길이만 저장
- uncertain Job submission: simulation ID와 요청 전 known Job IDs
- uncertain visualization create: result ID
- uncertain visualization export create: visualization ID
- tracked visualization export Job reference: visualization ID → export Job ID
- TTL: chat input/recent file만 12시간; 불확실 marker와 export reference는 시간으로 결과를 확정하지 않고 reconciliation/사용자 확인/terminal release/reset에서 제거
- persisted payload는 `ownerUserId`에 귀속된다. 인증 bootstrap에서 owner가 바뀌면 모든 draft/marker/reference를 비우며, owner가 없던 version 7 이하 payload는 migration에서 폐기한다.

수동 parameter의 `inputFileContent`는 저장된 canonical snapshot과 현재 TDB에서
렌더링한 transient `AA_PFM_input.TXT` 원문이다. 편집 또는 TDB 변경 시 즉시
무효화하고 POST renderer 성공 후 교체한다. 이 값은 Simulation/Job entity가 아니며,
renderer 요청은 Job, staging directory 또는 server file lifecycle을 만들지 않는다.
AI chat 응답이 canonical draft를 갱신한 경우 `Simulation2Page`의 transient preview
refresh key를 증가시켜 최신 Simulation 상세 반영과 함께 renderer를 다시 호출한다.

### `pfm-parameter-draft-store-v1` (`sessionStorage`, version 7)

- simulation ID별 `EditableSimulationParameters`
- 새 manual simulation key: `__new-manual-simulation__`
- TTL: 12시간
- temporary key의 draft를 생성된 simulation ID로 이동 가능
- persisted payload는 `ownerUserId`에 귀속된다. owner가 바뀌면 draft를 비우며 owner가 없던 version 6 이하 payload는 migration에서 폐기한다.
- `AA_PFM_input.txt`를 불러온 경우 원본 content는 저장하지 않고, API가 변환한
  current dictionary `inputName`에 선택 template 또는 live dictionary의 exact
  `actualInputName`을 결합한 뒤 nullable `parameterLabel`/`value`와 UI 파생 표시
  metadata만 parameter draft에 저장
- 파일명, 미매핑 입력명과 import 성공/오류 상태는 현재 화면의 transient view state이며 저장하지 않음

### Feedback prompt `나중에` (`localStorage`, version 1)

- `나중에`를 누른 terminal Job ID만 현재 로그인 세션별 목록에 기록한다.
- 팝업을 열기 전에 현재 로그인 세션 목록에서 exact `jobId`를 확인하며, 있으면 다시 열지 않는다.
- `Sheet 열기`와 팝업의 다른 닫힘 경로는 억제 기록을 만들지 않는다.
- 로그인 세션 식별자는 `pfm_auth_session:` prefix의 `sessionStorage` marker이므로
  새 로그인 시작, logout 또는 auth-loss에서 token과 함께 제거된다. 이전 로그인 세션의
  `localStorage` bucket은 새 marker와 일치하지 않아 적용되지 않는다.
- 최근 로그인 세션 bucket은 최대 8개만 유지하며 token, 사용자 정보 또는 Job 응답은 저장하지 않는다.

### VTK cache

- pane별 현재 timestep은 `Simulation2Page`가 소유하며, 동일 result viewer가 재마운트되면 저장된 값을 초기 선택으로 복원한다.
- field 변경과 metadata polling 중에도 현재 값이 catalog에 있으면 유지하고, 새 result이거나 값이 유효하지 않을 때만 첫 timestep을 선택한다.
- owning Job이 `submitted|pending|running`이면 metadata를 10초마다 조회한다. Terminal 전환 또는 terminal viewer mount에서는 진행 중 조회가 끝난 뒤 한 번 더 강제 fresh read하고 interval을 중단한다. Visible focus는 terminal/active 모두 fresh read한다.
- preference key: `pfm.vtk.cache-preferences.v2`
- legacy key `v1`을 읽어 `previousSteps`/`nextSteps`를 multiplier로 변환
- interval: 정수 1 이상
- multiplier: 정수 0~100, 기본 5
- window capacity: `multiplier * 2 + 1`
- request payload cache: memory only, 250 MiB에서 cleanup, 200 MiB까지 축소
- viewer cache entry와 retry identity는 `resultId + field + timestep`을 exact identity로 사용하고, 공유 content request는 여기에 `includePieces`를 포함한다. `interval`은 prefetch window 선택값일 뿐 content identity에는 들어가지 않는다. 현재 identity가 바뀌거나 viewer가 unmount되면 epoch/abort로 늦은 응답의 state/cache 재진입을 막는다.
- failed current timestep은 이전 정상 frame을 유지하며 현재 exact entry만 `error`로 기록하고, retry도 그 entry만 다시 요청한다.

## Validation 책임

| Validation | 책임 위치 |
| --- | --- |
| HTTP shape와 upstream auth/permission | PFM API server |
| DTO path/query/body serialization | `lib/api/*` |
| 공통 error/422 normalization | `lib/apiClient.ts` |
| manual parameter 저장 가능 status | `workflowHelpers.ts` + backend 409 |
| Job terminal 상태 역행 차단 | `workflowMappers.ts`, monitor hook |
| WS message identity | `lib/api/jobs.ts` + `useJobMonitorSession.ts` |
| phase request/TDB consistency | Python `phase_equilibrium.py` |
| route visibility | auth/permission guard |
| form required field/focus | 해당 form component |

## 문서 갱신 조건

새 status/role/enum 값, transition, persisted key/version/TTL, retry 또는 terminal 판정이 바뀌면 이 문서와 관련 [기능 흐름](flow.md), [저장소 문서](../database/schema.md)를 함께 갱신한다.
