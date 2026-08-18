# pfm-FE 상태 모델

## 상태 소유권

| 상태 | 소유자 | 지속성 | 원칙 |
| --- | --- | --- | --- |
| Auth/session | auth context와 공통 client | token lifecycle에 따름 | CMS와 PFM route의 권한 경계를 섞지 않는다. |
| Server data | TanStack Query 또는 화면 orchestration | query cache | response를 별도 UI store에 이유 없이 복제하지 않는다. |
| Simulation workflow | `Simulation2Page`와 simulation2 helper/hook | page lifecycle | session/simulation/job/result id를 분리한다. |
| Parameter draft | 기존 PFM Zustand draft store | browser-local | canonical snapshot과 별도이며 Save 시 변환한다. |
| Form/UI interaction | component local state | 없음 | dialog, focus, selection, pending/error만 소유한다. |
| VTK request cache | viewer provider/hook | memory + preference만 localStorage | result/field/timestep key로 격리한다. |

## 핵심 Enum

| Enum | 값 | 의미 | Terminal |
| --- | --- | --- | --- |
| `SimulationStatus` | `draft` | 입력 초안 | No |
| `SimulationStatus` | `ready` | 실행 가능한 snapshot 저장 | No |
| `SimulationStatus` | `queued`, `running` | 현재 active Job과 연결된 실행 상태 | No |
| `SimulationStatus` | `completed`, `failed` | simulation의 terminal 실행 상태 | Yes |
| `JobStatus` | `submitted` | 제출됨 | No |
| `JobStatus` | `pending` | 실행 대기 | No |
| `JobStatus` | `running` | 실행 중 | No |
| `JobStatus` | `completed` | 실행 완료 | Yes |
| `JobStatus` | `failed` | 실행 실패 | Yes |
| `JobStatus` | `cancelled` | 취소 완료 | Yes |
| `CancelJobResponse.status` | `stop_pending` | upstream 종료 확인 대기 | No |
| `VisualizationStatus` | `created`, `active` | backend visualization 제어 가능 | No |
| `VisualizationStatus` | `closing` | 종료 중 | No |
| `VisualizationStatus` | `closed`, `failed` | 제어 불가 | Yes |

실제 enum 추가·삭제 시 `lib/api/sharedTypes.ts`를 먼저 갱신하고 이 표와 관련 mapper test를 동기화한다.

## Simulation과 Job 전이

| From | Trigger | To / Side effect |
| --- | --- | --- |
| 실행 가능한 snapshot + active Job 없음 | submit 성공 | 같은 simulation에 새 Job을 만들고 해당 `jobId`만 monitor한다. |
| terminal simulation + active Job 없음 | follow-up submit 성공 | session/simulation을 유지하고 새 Job 상태로 전환한다. |
| active Job 존재 | save 또는 submit intent | mutation을 차단하고 현재 Job을 유지한다. |
| create 결과 불확실 | cache-only reconciliation | 새 attempt가 하나면 연결하고, 아니면 blind retry하지 않는다. |
| active Job | `cancelled` 응답 | local terminal 반영 후 polling 정리. |
| active Job | `stop_pending` 응답 | active 상태와 polling 유지. |
| active Job | terminal detail | result availability 확인 후 polling 종료. |
| terminal Job | stale non-terminal response | terminal 상태 유지. |

## Result와 Viewer 상태

- Result 선택, field 선택, timestep 선택은 서로 다른 상태다.
- Timestep은 배열 index가 아니라 backend의 실제 label을 저장한다.
- Result/field가 바뀌면 해당 viewer demand state를 초기화한다.
- Viewer scene에 적용된 label과 요청 중인 current label이 다르면 loading overlay를 유지한다.
- Cache preference의 multiplier 상한은 100이다. 자동 warm 목표는 200 MiB, LRU cleanup trigger는 250 MiB이며 200 MiB 이하로 정리한다.
- Derived Electric Potential override는 pane/result/field/timestep에 귀속하고 원본 field 복귀 시 shared content cache를 재사용한다.

## 오류와 Pending 상태

- Pending state는 action 단위로 소유하고 서로 다른 요청을 하나의 boolean으로 합치지 않는다.
- 422 validation details는 draft와 함께 유지한다.
- Cancel/submit 실패가 backend 상태를 거짓 terminal/success로 바꾸지 않는다.
- 새로 성공한 action은 같은 surface의 이전 error state를 정리한다.
