# Phase 04: Admin Polling Consolidation

## 작업 유형

- 문서화
- 후속 구현 유형: 리팩토링, 서비스 로직 작성

## 문제 정의

PFM admin 화면은 active job을 볼 때 jobs list, selected job detail, job events query가 각각 10초 refetch interval을 가진다. 이 구조는 구현은 단순하지만 같은 job 상태를 확인하기 위해 여러 query가 동시에 반복 호출될 수 있다.

admin 화면은 운영/관리 목적이므로 polling 정확도와 backend 부하 사이의 균형이 중요하다. active job 판단과 query invalidation 기준을 한곳에 모아야 이후 수정이 안전해진다.

## 코드 근거

- `components/pages/AdminPage3.tsx:598-606`: jobs list query가 active job이 있으면 10초마다 refetch한다.
- `components/pages/AdminPage3.tsx:608-616`: selected job detail query가 active status이면 10초마다 refetch한다.
- `components/pages/AdminPage3.tsx:618-623`: job events query가 selected job active status이면 10초마다 refetch한다.
- `components/pages/AdminPage3.tsx:667-696`: lab sync mutation이 job detail/events를 함께 가져오고 query cache를 갱신한다.
- `components/pages/AdminPage3.tsx:698-728`: cancel mutation 후 jobs/detail/events/simulation/results query를 invalidate한다.

## 목표

- admin active job polling 정책을 한곳에서 읽히게 한다.
- 불필요한 중복 refetch를 줄이되, admin 화면의 상태 신선도를 유지한다.
- React Query cache key와 invalidation 정책을 보존한다.

## 비목표

- admin 화면 UI 개편
- job WebSocket 도입
- backend admin endpoint 추가
- React Query 제거

## 해결 계획

1. polling 정책 helper를 도입한다.
   - 기본값: `getAdminJobRefetchInterval(statusOrJobs): 10000 | false`.
   - active status 판단은 기존 `isActiveJobStatus`를 그대로 사용한다.
   - helper는 `AdminPage3` 내부 private helper 또는 `lib/api/admin.ts`가 아닌 admin UI 전용 util에 둔다.

2. selected job이 있는 경우 polling 우선순위를 정한다.
   - 기본값: selected job detail과 job events는 유지한다.
   - jobs list polling은 selected job이 active일 때도 유지하되, 추후 부하 문제가 확인되면 selected job detail invalidation으로 대체할 수 있게 문서화한다.
   - 현재 단계에서는 동작 변경을 최소화하고 정책 집중화만 수행한다.

3. manual refresh와 mutation invalidation은 그대로 유지한다.
   - `components/pages/AdminPage3.tsx:1190-1212`의 수동 refetch 동작은 변경하지 않는다.
   - cancel/sync mutation 후 invalidation 범위는 기존과 동일하게 유지한다.

4. query option 중복을 줄인다.
   - 각 query의 `refetchInterval` inline 함수를 공통 helper 호출로 바꾼다.
   - active 판단에 필요한 data shape만 명확히 한다.

## 리뷰 보완 사항

- 기존 계획은 중복 polling 완화를 목표로 했지만, 즉시 polling 개수를 줄이면 admin 화면의 신선도 회귀가 생길 수 있다.
- 1차 구현 기본값은 polling 동작을 바꾸지 않고, refetch interval 결정 로직을 한곳에 모으는 것이다.
- 실제 부하 감소는 query 호출량을 측정한 뒤 2차 변경으로 진행한다.

## 상세 구현 단계

1. helper를 먼저 추가한다.
   - 기본 이름: `getAdminActiveJobRefetchInterval`.
   - 입력 후보:
     - `JobSummary[] | undefined`
     - `JobStatus | null | undefined`
   - 반환값:
     - active 상태가 있으면 `10_000`
     - active 상태가 없으면 `false`

2. helper 위치를 정한다.
   - 기본값: `components/pages/AdminPage3.tsx` 내부 pure helper로 시작한다.
   - admin 화면 외부에서 재사용이 필요해질 때만 별도 util로 이동한다.
   - `lib/api/admin.ts`는 API wrapper와 query key에 집중시키고 UI polling 정책은 넣지 않는다.

3. 세 query에 helper를 적용한다.
   - jobs list query: `query.state.data?.items`를 helper에 전달한다.
   - selected job query: `query.state.data?.status`를 helper에 전달한다.
   - job events query: `selectedJobQuery.data?.status`를 helper에 전달한다.

4. invalidate 정책을 그대로 둔다.
   - sync job mutation 후 job detail, job events, jobs list, simulation detail invalidation 유지
   - cancel job mutation 후 jobs/detail/events/simulation/results invalidation 유지
   - manual refresh 버튼의 직접 `refetch()` 호출 유지

5. 2차 최적화 후보를 문서에 남긴다.
   - selected job detail이 active인 동안 jobs list polling을 끄고 mutation/terminal 시 invalidate하는 방식
   - job events polling을 detail polling에 맞춰 invalidate하는 방식
   - admin 화면에 WebSocket을 도입하는 방식

## 정책 기본값

- polling interval 값은 기존과 동일하게 `10_000`을 유지한다.
- `submitted`, `pending`, `running`만 active로 본다.
- `completed`, `failed`, `cancelled`는 terminal로 보고 polling을 중단한다.
- admin 화면의 query cache key 형태는 변경하지 않는다.

## 회귀 방지 포인트

- selected job이 active이면 event log가 계속 갱신되어야 한다.
- selected job이 terminal이 되면 detail/events polling이 중단되어야 한다.
- simulation list filtering, selected resource 404 cleanup, manual refresh는 영향을 받지 않아야 한다.
- cancel mutation 직후 results list 갱신은 유지되어야 한다.

## 테스트 및 검증

- `lib/api/admin.test.ts` 또는 admin page 테스트에 helper 단위 테스트를 추가한다.
  - active job 목록이 있으면 `10000`을 반환한다.
  - 모든 job이 terminal이면 `false`를 반환한다.
  - selected job status가 active이면 `10000`, terminal이면 `false`를 반환한다.
- admin page integration 테스트가 있다면 다음을 확인한다.
  - active job 선택 시 job detail/events query가 polling 대상이다.
  - terminal status 후 polling이 중단된다.
  - cancel mutation 후 기존 invalidate 범위가 유지된다.

## 완료 기준

- admin polling interval 결정 로직이 inline으로 흩어져 있지 않다.
- active status 판단은 기존 enum/helper와 일관된다.
- 기존 admin 기능과 manual refresh, mutation invalidation이 유지된다.
- 테스트가 active/terminal polling 조건을 검증한다.

## 관련 문서/후속 업데이트

- admin polling 정책을 공식 운영 flow로 기록하려면 `docs/architecture/flow.md` 업데이트가 필요할 수 있다.
- endpoint 또는 DTO 변경은 없으므로 `docs/api/*` 업데이트는 필요 없다.
- 이 문서는 `.codex/ref_docs/refactoring` 아래의 사용자 요청 기반 참고 계획서이며 공식 프로젝트 명세가 아니다.
