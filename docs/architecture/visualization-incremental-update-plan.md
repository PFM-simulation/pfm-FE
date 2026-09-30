# 시각화 증분 갱신과 background 다운로드 수정 계획

## 전체 타임스텝 자동 캐싱 복구 (2026-09-30)

현재 Result·선택 field의 전체 catalog를 설정된 next-first / previous-first / alternating 순서로
자동 순회한다. 현재 스텝 로딩 후 시작하며, 기존 4개 제한은 근접 window에만 남고
영속 background warming의 전체 범위를 제한하지 않는다. 모바일·데스크톱 공통이다.
자동 content transport는 탭당 1개를 유지하고, 한 content의 chunk는 최대 8개 병렬로 받는다.
캐시 hit는 재다운로드하지 않으며 설정된 IndexedDB 용량·브라우저 가용 공간을 초과해
모든 데이터를 무조건 보관하는 것은 아니다. 용량/쓰기 실패·서버 오류·인증 오류 시 중단하고
화면 이동·숨김·unmount로 취소된 스텝은 이후 순회에서 다시 시도할 수 있다.
아래 2026-09-20 기록의 ‘전체 순회 제거/4개 이웃만 로딩’ 정책은 이 변경으로 대체한다.

작성·구현: 2026-09-20. 상태: 구현 완료, 격리 테스트 검증. 운영 HAR·실기기 검증은 미수행. 대상: PC·모바일 공통 요청 계층. 기존 Desktop 물리시간 축을 Mobile에 새로 추가하지 않는다.

## 목적과 범위

**시간정보가 갱신되면 프론트가 반영하는 기존 목적을 유지한다.** 시간정보를 최초 값으로 고정하거나 업데이트 이벤트를 무시하지 않는다. 줄일 대상은 변경되지 않은 정보를 지우고 다시 조회하는 동작, 같은 이벤트에 대한 중복 갱신, 필요하지 않은 전체 파일 선행 다운로드다.

이번 계획은 아래 세 안건만 다룬다. 새 API 신설, 인증·다운로드 방식 변경, 서버 캐시 도입, 물리시간 축 제거는 포함하지 않는다. 전역·아키텍처·서비스·외부 연동·문서화 규칙을 적용하며 요청 조합과 정책은 hook/service에, HTTP와 WebSocket 계약 검증은 adapter에, 표시는 UI에 둔다.

## 1. 기존 시간 정보를 보존하고 신규 timestep만 조회

### 변경 지점과 상태 소유권

- `useVtkPhysicalTimeCatalog.ts`의 effect마다 생성하는 `physicalTimes` Map을 세션·Result·field 단위로 유지하는 전용 `physicalTimeCatalogStore.ts`(신규 예정)로 옮긴다.
- 저장 key는 `[authSessionEpoch, resultId, fieldName, timestep]`다. 사용자 토큰 원문을 key에 넣지 않는다. provider가 같은 Result를 표시하는 viewer 간 store를 공유한다.
- entry는 `rawPhysicalTime`, `unit`, `normalizedSeconds`, `status`, `invalidationGeneration`, `lastAcceptedGeneration`, `error`를 가진다. 여기서 generation은 FE 작업 순서이며 서버 content revision인 것처럼 해석하지 않는다.
- 상태는 `missing`, `loading`, `ready`, `stale`, `error`로 구분한다. 기존 성공값이 있는 재검증 실패는 값을 지우지 않고 stale/error 정보와 함께 유지한다. null physicalTime이나 알 수 없는 unit은 성공적으로 확인된 ‘사용 불가’로 저장하여 render마다 다시 요청하지 않는다.
- 작은 시간 metadata만 저장한다. 전체 XML payload나 chunk를 새 store에 복제하지 않는다. active field는 완성 timestep 목록 크기로 제한하고 비활성 field는 최근 8개까지 메모리 LRU로 유지한다. 퇴출 후 재방문은 cold load이며 기존 항목이 영구 보존된다고 약속하지 않는다.

### 요청 대상 결정

| 계기 | 유지/갱신 규칙 |
| --- | --- |
| 최초 완성 목록 | cache에 없는 timestep만 요청 |
| 동일 내용의 배열 재전달 | 요청 없음 |
| 목록 증가 | 신규 timestep만 먼저 요청. 기존 항목의 변경 여부 처리는 2번의 이벤트 분류를 별도로 적용 |
| 일시 enabled=false→true, metadata loading | 진행 중 구독은 정리하되 성공값 보존. 복귀 시 missing/stale 대상만 이어서 처리 |
| 기존 항목 변경이 확인됨 | 해당 key를 stale로 표시하고 새 시간정보 조회·반영 |
| 변경 범위 불명확한 updated 이벤트 | 해당 field를 제한적으로 재검증. ‘기존 값 존재’를 갱신 생략 근거로 삼지 않음 |
| 완성 목록에서 삭제 확인 | 해당 key와 시간축 항목 제거. 부분 page에서 빠졌다는 이유로 삭제하지 않음 |
| 현재 frame content 수신 | 그 응답의 physical_time·unit을 store에 반영하여 별도 manifest 요청 재사용 |
| 수동 새로고침 | 대상 field의 시간정보를 stale로 만들고 재검증. 값은 성공 응답까지 유지 |
| 인증 세션 변경 | 구독·요청·시간정보 전체 정리. 이전 세션 응답 적용 금지 |

전체 목록의 증분 처리와 기존 항목의 시간 수정은 별개다. 서버 갱신 신호가 없는 단순 UI 재활성화는 cache를 사용하지만, 갱신 신호를 받은 기존 항목은 다시 확인한다.

### 갱신·취소·화면 반영

1. `useVtkTimestepCache.ts`에서 files page별 결과는 수집 중 임시 목록에 저장한다. 검증된 전체 목록이 완성된 뒤 한 번에 committed catalog를 갱신한다. 실패하면 직전 완성 목록을 유지한다.
2. store는 새 committed catalog와 기존 key의 차이를 계산하여 missing과 stale 작업만 예약한다. current frame을 우선하고 선택되지 않은 시간정보는 low priority 단일 worker로 조회한다.
3. 일반 content 수신 경로도 같은 store에 시간을 전달한다. 이미 시작된 동일 manifest는 기존 스케줄러에서 공유하며 불필요한 후속 시간 조회는 취소한다.
4. 작업 시작 때 key의 generation을 캡처한다. 완료 시 세션·리소스·generation이 모두 현재와 같을 때만 적용한다. 무효화 전에 시작된 content 응답도 새 generation의 시간정보를 덮어쓰지 못하게 한다.
5. 재검증 중에는 직전 값으로 축을 유지하고 갱신 상태를 표시한다. 성공 시 시간축을 다시 계산하되 선택 identity는 timestep으로 유지한다. 시간 순서가 달라졌다는 이유로 선택 timestep을 임의 변경하지 않는다.
6. 주기적인 refresh timer는 추가하지 않는다. stale 재검증은 이벤트·명시적 재접속 대조·수동 요청에서만 생성한다.

### 합격 기준

- 순수 catalog 입력 `[0,160]` → `[0,160,320]` → 일시 비활성/복귀: manifest 호출 누계 `2→3→3`, 160은 1회. ‘갱신 범위 불명확’ 이벤트가 별도로 온 경우의 재검증은 이 수치와 구분한다.
- 160 시간값이 실제 변경되어 재검증하면 축과 current 시간 표시가 새 값으로 갱신된다.
- 새 응답 뒤에 오래된 응답이 도착해도 시간정보가 되돌아가지 않는다.
- 중간 files page 때문에 완성 목록·시간축이 축소되거나 기존 160을 missing으로 재생성하지 않는다.

## 2. 기존 WebSocket 이벤트를 병합하고 변경 항목만 갱신

### 확인된 계약과 정확성 조건

`lib/api/resourceEvents.ts`의 Result outputs 이벤트는 `snapshot|updated`, `sequence`, `occurredAt`, `data.result`, `data.fields`, `data.filesByField`를 제공한다. 각 filesByField 값은 pagination 응답이다. file 항목은 `fileId/name/type/fieldName/timestep/sizeBytes`이며 **physicalTime 또는 timestep별 content revision은 없다.** 별도 Job monitor의 added/removed 타입을 Result 이벤트에 있다고 가정하지 않는다.

파일 ID·이름·크기 차이는 변경의 근거가 될 수 있지만, 동일하다는 사실이 시간정보 불변을 증명하지는 않는다. 같은 크기의 파일/PVD 시간만 수정될 수 있기 때문이다. 그러므로 현재 계약으로 ‘모든 시간 수정 반영’과 ‘항상 정확히 변경된 key만 조회’를 동시에 보장할 수는 없다. 본 계획은 **변경 범위가 확인되면 key 단위, 불명확하면 field 단위의 제한된 재검증**을 선택한다. 시간정보 갱신 누락을 허용하는 최적화는 하지 않는다.

### 이벤트 병합 service

- 신규 예정 `resultOutputUpdateCoordinator.ts`가 `[session, resultId, subscribedField]` 단위로 이벤트 누적과 refresh 수명을 소유한다. 같은 Result를 표시하는 여러 pane은 같은 coordinator를 공유한다.
- 기존 Result subscription을 재사용하고 event DTO 파싱은 `resourceEvents.ts`에 둔다. coordinator는 parser를 우회하지 않는다.
- 첫 이벤트에서 250ms 고정 병합 창을 연다. 후속 이벤트로 창을 계속 뒤로 미루지 않는다. 마지막 payload만 저장하는 방식 대신 dirty key/field를 합집합으로 누적하여 중간 변경 신호를 잃지 않는다.
- metadata 재조회는 scope당 한 번만 실행한다. 진행 중 이벤트는 dirty 집합에 합치고 완료 후 후속 flush 한 번만 예약한다. scope당 flush 시작 간격은 최소 1초다. 이는 초기 FE 조절값이며 서버 quota가 아니다.
- timer는 밀린 이벤트 처리에만 사용하고 dirty 집합이 비면 종료한다. 이벤트가 없어도 호출하는 polling은 만들지 않는다.
- heartbeat는 조회를 만들지 않는다. error 이벤트는 기존 오류 상태에 반영하되 content 조회를 추가하지 않는다.
- sequence는 동일 연결 내 중복 식별에만 사용한다. sequence 연속성·재접속 간 단조 증가를 미확인 상태에서 가정하지 않는다. 연결 세대가 바뀌면 중복 판정 기준을 초기화하고 완성 목록 대조를 한 번 수행한다.

### 변경 범위 판정과 실행

1. field별 마지막 committed catalog와 새 payload를 비교한다. 정렬 순서 변화는 변경으로 보지 않는다. 비교용 fingerprint는 file의 ID·이름·type·field·timestep·size를 안정적으로 정렬하여 생성하며 content revision이라고 부르지 않는다.
2. page가 일부이면 포함된 항목의 추가/수정 후보만 모은다. 누락 항목은 삭제로 판정하지 않는다. 필요한 나머지 page를 기존 adapter로 읽고 전체 대조를 끝낸 뒤 삭제를 확정한다.
3. 확인된 신규 key는 1번 store의 missing 작업, 수정 key는 stale 작업, 삭제 key는 제거로 연결한다. 무관한 field는 갱신하지 않는다.
4. updated가 왔는데 기존 항목의 시간 변경 범위를 판별할 수 없으면 그 이벤트 scope의 field를 dirty로 남긴다. 신규 항목만 달라 보이더라도 ‘append-only 이벤트’라는 계약이 없으면 기존 항목 불변을 추정하지 않는다.
5. 불명확 dirty field는 한 번의 재검증 pass로 합친다. 같은 pass 중 이벤트가 추가되면 매번 첫 timestep부터 재시작하지 않는다. 처리한 이후 새 무효화를 받은 key만 다음 pass에 넘긴다. current key를 먼저 처리하고 기존 값은 계속 표시한다.
6. 재접속 snapshot에서도 목록 fingerprint가 같다는 이유만으로 시간 불변을 확정하지 않는다. 필요한 field 재검증을 한 번 예약하고 이후 조용한 상태에서는 추가 요청하지 않는다.
7. 현재 항목의 시간 변경이 확인되면 관련 시간 metadata를 반영하고, content 자체가 변경되었음이 확인된 경우에만 해당 content cache를 무효화한다. time-only 변경을 이유로 모든 chunk를 다시 다운로드하지 않는다. 판별 불가능한 경우에는 current 표시의 정확성을 위한 재조회 범위를 명시한다.

### 합격 기준

- 같은 scope 이벤트 20개가 250ms 안에 도착하면 metadata refresh 1회. 진행 중 추가 burst는 후속 dirty flush 1개로 합쳐진다.
- 무관한 field 이벤트는 SI/160 manifest를 요청하지 않는다. 단, 같은 field의 불명확 updated는 재검증 대상으로 남는다.
- 첫 이벤트의 key A, 마지막 이벤트의 key B를 모두 처리하며 마지막 payload만 처리해 A를 누락하지 않는다.
- 같은 크기·같은 fileId에서 physicalTime만 바뀐 fixture도 갱신 후 반영된다.
- page 누락을 삭제로 오판하지 않으며 재접속·out-of-order 응답·세션 변경에서도 이전 상태가 최신 상태를 덮어쓰지 않는다.

## 3. 전체 background 다운로드를 제한하고 실패 항목 반복 방지

### 자동 선행 다운로드 범위

- `useVtkTimestepCache.ts`의 `warmCatalogTimesteps`가 전체 catalog를 순회하는 동작을 제거하고 **current 기준 최대 4개 이웃 timestep**만 자동 후보로 삼는다. 거리는 숫자 차이가 아닌 실제 catalog index로 계산한다.
- `next-first`, `previous-first`, `alternating` 설정은 후보의 선택 순서로 유지한다. 기존 설명의 ‘전체 catalog 캐싱’ 의미는 변경된 한정 범위에 맞춰 수정한다. 새 전체 다운로드 버튼은 이번 범위에 추가하지 않는다.
- 현재 표시, 명시적인 재생 준비, 분석/내보내기의 demand 작업은 자동 background 예산과 분리한다. 다만 같은 네트워크 스케줄러의 전체 동시성 제한은 모두 지킨다. 자동 선행 로딩은 이 작업들이 기다릴 때 신규 요청을 시작하지 않는다.
- 일반 이웃 prefetch와 persistent warming이 별도 경로에서 같은 범위를 중복 예약하지 않도록 신규 예정 `vtkBackgroundLoadPolicy.ts`에서 후보·실패·진행 중 key를 함께 관리한다.
- 탭 전체 자동 content 선행 작업은 실행 1개·대기 4개 이하로 제한한다. 여러 pane이 각각 4개를 무제한 합산하지 않도록 provider의 공통 큐에서 처리한다. 기존 manifest 총 동시 2개·대기 4개 제한은 유지한다.
- current가 바뀌면 남은 대기는 새 범위와 교집합만 유지하고 밖의 대기는 제거한다. 실행 중 작업은 다른 consumer가 필요하면 유지하며 마지막 consumer가 없어질 때만 취소한다.
- hidden document, metadata 미확정, 인증 전환, 캐시 저장 불가/용량 부족, 수동 demand 대기 중에는 신규 자동 작업을 시작하지 않는다.
- IndexedDB eviction 또는 put 실패만으로 완료 key를 같은 세션에서 계속 자동 재다운로드하지 않는다. 자동 다운로드 시도 이력과 실제 payload 보유 여부를 구분한다. 필요해진 current는 demand로 읽을 수 있다.

### 실패 이력과 재시도 규칙

key는 `[session, resultId, field, timestep, resourceKind]`다. 시도 이력은 current 선택·visibility·일반 React render로 지우지 않는다. `attempted`, `inFlight`, `succeeded`, `failed`, `cancelled`와 실패 code/status, 무효화 generation을 저장한다. 이력은 active catalog에 대해 유지하고 비활성 resource 8개 LRU로 제한한다.

| 결과 | 자동 background 정책 | 다시 허용되는 계기 |
| --- | --- | --- |
| 성공 | 동일 key 자동 재요청 생략. 캐시 eviction도 새 자동 cycle을 만들지 않음 | 검증된 해당 key 갱신, 명시적 demand |
| 502/503·network/timeout | 해당 field의 자동 pass를 중단하고 실패 이력 유지. 자동 backoff retry는 0회 | 관련 갱신 뒤 current demand 성공, 사용자 명시적 재시도, 새 세션 |
| MANIFEST_CAPACITY_EXCEEDED | 기존 탭 혼잡 제한을 따르고 모든 자동 선행 시작 중단 | 기존 혼잡 정책의 세션 reset. 이번 계획에서 자동 probe는 추가하지 않음 |
| 401/403 | 자동 요청 전체 정지, 기존 인증 오류 경계로 전달 | 유효한 새 인증/권한 상태 |
| 404 | 부재 key 자동 반복 금지 | 해당 항목 생성/변경을 알리는 유효 이벤트 또는 명시적 demand |
| 416/422·계약 오류 | 동일 요청 반복 금지, 원인 기록 | 입력/계약 수정 또는 사용자 재시도 |
| chunk 409 | 기존 한 번의 manifest 재조회·버전 재조립만 허용 | 다시 실패하면 error로 고정 |
| 선택 변경/unmount로 취소 | 오류로 표시하지 않지만 취소 직후 같은 key 자동 재생성 금지 | 현재 선택 demand 또는 다음 유효 scope 변경. 기존 취소 억제 시간 준수 |

무관한 outputs 이벤트나 신규 다른 timestep이 실패한 160의 재시도 예산을 초기화하지 않는다. 변경 범위 불명확 이벤트는 시간 metadata의 재검증 근거가 될 수 있지만 **실패한 전체 XML background 다운로드를 일괄 재시작하는 근거로 사용하지 않는다.**

failure는 기존 화면의 유효 데이터를 지우지 않는다. current demand는 기존 추가 2회 retry 예산과 수동 재시도를 사용하며 자동 background 실패가 영구적으로 현재 화면 접근을 막지 않게 한다.

### 합격 기준

- 1000개 catalog에서 현재 선택을 유지하면 자동 전체 content 다운로드 대상은 최대 4개이며 시간이 흘러도 나머지 996개로 진행하지 않는다.
- foreground·재생·export 등 명시적 작업을 제외한 탭 전체 background 실행은 1개, 대기는 4개 이하이다.
- 실패 key 160 이후 render 100회, visibility 복귀, 무관한 신규 timestep 이벤트가 있어도 160의 background 재요청은 0회다.
- 동일 key의 명시적 current 선택은 실패 이력과 별개로 제한된 demand 복구를 허용한다.
- 캐시 쓰기 실패/eviction으로 자동 다운로드 순환이 발생하지 않는다.
- PC·모바일 모두 같은 제한을 지키고 재생·분석·내보내기 기능은 유지된다.

## 파일별 작업과 구현 순서

| 순서 | 수정/신규 예정 파일 | 작업 |
| --- | --- | --- |
| 1 | `tests/ManifestPollingDiagnosis.test.tsx`, `tests/VtkPhysicalTimeRequests.test.tsx` | 현재 재현을 목표 동작 검증으로 전환. 기존 시간 변경·stale 응답·enabled 복귀 추가 |
| 2 | 신규 `components/simulation/viewer/physicalTimeCatalogStore.ts` | 시간 metadata 보존·generation·구독·범위별 정리 |
| 3 | `useVtkPhysicalTimeCatalog.ts`, `VtkRequestCache.tsx`, `VtkResultViewer.tsx` | store 연결, content 시간 공유, 선택 유지와 갱신 표시 |
| 4 | 신규 `components/simulation/viewer/resultOutputUpdateCoordinator.ts` | 이벤트 병합·dirty key/field·single-flight 후속 flush |
| 5 | `useVtkTimestepCache.ts`, 필요 시 `lib/api/resourceEvents.ts` | 기존 subscription 연결, 부분/완성 catalog 분리. adapter에 새 wire 필드 가정 금지 |
| 6 | 신규 `components/simulation/viewer/vtkBackgroundLoadPolicy.ts`, `useVtkTimestepCache.ts`, `VtkRequestCache.tsx` | 선행 범위·공통 예산·실패 이력 적용 |
| 7 | `vtkCachePreferences.ts`, `VtkOptimizationSettingsFields.tsx`, 관련 번역 | 기존 전략의 의미를 이웃 우선순위로 명시. 범위 외 새 기능/설정 추가 금지 |
| 8 | 신규 coordinator/policy 테스트, 기존 playback/analysis/export 테스트 | burst·시간 수정·오류·취소·수요 요청 분리 회귀 |
| 9 | `docs/architecture/architecture.md`, `directory.md`, `component.md`, `state.md`, `flow.md`, `responsive-ui.md`, `visualization-resilience.md` | 실제 구현 완료 후 책임·수치·상태 전이 동기화 |

실행 순서는 시간 store → 이벤트 coordinator → background 정책이다. 각 단계의 fixture가 통과한 뒤 다음 단계로 진행한다. 타입 검사·변경 파일 lint·관련 회귀 테스트를 수행하고, 마지막에 전체 테스트를 제한 병렬로 실행한다.

## 완료 판정과 검증 범위

운영 Lab 대신 지연/오류 fixture로 초기 로드, 신규 timestep, 기존 시간 수정, 이벤트 burst, page 순회, 재접속, 503 연속, 빠른 field 전환을 검증한다. 이후 동일 workload로 PC·모바일의 요청 수·key별 중복·첫 표시 지연과 시간 변경 반영 지연을 측정한다. 개인정보·토큰·CSV/XML 원문은 기록하지 않는다.

시간 변경 반영 지연은 일반적으로 병합 대기 250ms + 스케줄러/네트워크 시간이다. 1초 최소 flush 간격 또는 진행 중 요청 때문에 추가 대기가 발생할 수 있으며 이를 숨기지 않는다. ‘부하 감소’를 위해 시간정보 갱신이 무기한 밀리거나 누락되면 불합격이다.

현재 계약에서 변경 key를 식별할 수 없는 갱신은 field 재검증 비용이 남는다. 이 한계를 보고서에 별도로 집계하고 신규 timestep 증분 조회 효과와 섞지 않는다. 세 안건 구현만으로 모든 manifest 호출이 사라진다고 주장하지 않는다.

## 구현 결과 (2026-09-20)

위 내용은 최초 설계이며 실제 상태와 조절값은 아래 기록을 따른다. 세 안건의 production 코드와 회귀 테스트를 수정했다. 서버 wire 계약·배포·CSV 저장 방식은 변경하지 않았다.

### 1. 시간정보 보존

- `physicalTimeCatalogStore.ts`가 인증 epoch·Result·field별 값, 단위, 초 단위 값, 재검증 필요 여부, 오류와 구독을 소유한다. 비활성 store는 8개까지 보존한다. null/단위 없음도 확인된 결과로 저장한다.
- generation은 entry별 별도 객체 대신 **field store 단위**로 관리한다. 직접 무효화 이전 응답은 새 generation에 반영하지 않는다. 이벤트가 진행 중 pass에 도착하면 현재 pass를 끝낸 뒤 다음 pass 하나로 합쳐 느린 요청이 계속 폐기되는 현상을 방지한다. 새로운 이벤트가 없는 상태에서는 반복하지 않는다.
- 완성 catalog만 hook에 적용하며, `catalogReady=false`인 임시 빈 목록은 기존 store를 정리하지 않는다. 새 항목만 추가하고 완성 목록에서 사라진 key만 제거한다. network content의 시간도 같은 store에 반영한다. 영속 XML의 오래된 시간이 갱신된 시간을 덮어쓰지 않도록 cache hit로는 시간을 덮어쓰지 않는다.
- 갱신 중 Desktop 축과 현재 값을 유지한다. PC·모바일 현재 시간 표시는 새 metadata를 반영하며 stale이면 `*`와 설명을 제공한다. 모바일은 현재 timestep 시간만 조회하고 별도 물리시간 축을 추가하지 않는다. 실패 pass는 자동 재활성화로 재시작하지 않는다.

### 2. 이벤트와 목록 대조

- `resultOutputUpdateCoordinator.ts`는 인증 epoch·Result·field별 socket, 250ms 고정 병합 창, 1초 최소 시작 간격, 진행 중 dirty 후속 flush 하나를 소유한다. 연결 open에서도 한 번 대조를 예약한다. heartbeat·무관 field·중복 sequence는 조회를 만들지 않는다.
- 같은 provider의 pane은 기존 `VtkRequestCache` metadata single-flight를 공유한다. provider가 서로 다른 경우 metadata HTTP 요청도 각각 발생할 수 있다. manifest 제한과 자동 content 실행·대기는 탭 전체에서 공유한다.
- 부분 이벤트의 알려진 file 변경을 모으되 누락은 삭제로 판단하지 않는다. 초기/강제 files 대조는 기존 endpoint의 마지막 page까지 읽고 완성 fingerprint를 만든다. fingerprint는 FE 내부 값이며 서버 revision이 아니다. 모든 page가 성공한 뒤 비교하여 수정·삭제 content만 무효화한다. 일반 목록 증가에서는 기존 label 재사용 경로를 유지한다.
- 현재 Result 이벤트는 time/revision을 제공하지 않으므로 같은 크기·같은 ID에서도 해당 field 시간 재검증을 유지한다. 이 비용은 신규 timestep만 읽는 순수 목록 증가와 구분한다. 시간만 불명확하게 바뀌었다는 이유로 전체 XML을 무효화하지 않는다.

### 3. 자동 다운로드 제한

- 기본/window와 영속 warming은 동일한 최대 4개 이웃 후보와 `vtkBackgroundLoadPolicy.ts` 시도 이력을 사용한다. 실제 catalog index와 기존 전략으로 순서를 정한다. 24개 raw cache window는 보존 가능 범위이며 24개 자동 다운로드를 뜻하지 않는다.
- provider 큐 진입부터 자동 요청 수를 탭 전체에서 예약한다. 실행 1개·대기 최대 4개이며, 아직 실행 슬롯이 없는 순간에는 총 예약을 4개로 보수적으로 제한한다. transport gate와 provider 내부 queue를 함께 세므로 pane별 대기를 무제한 합산하지 않는다.
- 성공·실패·취소 이력은 payload eviction과 분리한다. 동일 항목을 자동 반복하지 않는다. 실패하면 해당 field를 중지하고 401/403이면 새 인증 epoch까지 모든 자동 field를 중지한다. 불명확한 이벤트는 실패한 XML 이력을 초기화하지 않는다.
- 이력은 시도 결과만 보존하고 상세 오류는 기존 hook 오류 state에 둔다. 관련 key 변경은 그 key 이력만 삭제한다. 일시 오류로 중지한 field는 명시적 demand network 성공 후 재개할 수 있지만 실패 key 자체는 변경/수동 demand 전까지 자동 재시도하지 않는다.
- hidden·미완성 metadata·영속 저장 불가/용량 초과에서는 새 자동 작업을 시작하지 않는다. 현재 선택 변경으로 범위를 벗어난 자동 구독은 취소한다. 취소는 마지막 consumer일 때만 transport에 전파된다.
- supplemental field는 현재 timestep demand만 조회한다. 재생은 명시적 demand로 구분하고 준비 worker는 2개다. 분석·내보내기는 기존 demand 경로를 유지한다.

### 검증과 한계

- `tests/ManifestPollingDiagnosis.test.tsx`: 순수 목록 증가·재활성화 manifest 누계 **2→3→3**, timestep 160 **1회**.
- `tests/VisualizationIncrementalUpdate.test.tsx`: null 보존, 기존 시간 수정, 오래된 generation 차단, 실패 후 재활성화 억제, 모바일 현재값 조회, 느린 pass의 후속 이벤트 병합, 인증 격리, 20개 이벤트 burst, 부분 page, 다른 field, 재접속, 전역 실행/대기/취소 제한.
- `tests/VtkIncrementalCatalog.test.tsx`: 1,000개 catalog에서 현재 1개+이웃 4개, 100회 render 후 호출 증가 없음, 실패 항목 명시적 선택 복구, 부분 목록 보존과 변경 content 무효화, 여러 provider 자동 admission 제한.
- `tests/VtkTimestepTimeline.test.tsx`: 시간 재검증 중 이전 범위와 선택 유지.
- 운영 Lab 호출·배포는 하지 않았다. 실제 PC/모바일 브라우저의 첫 표시 지연, WS 빈도, 503 비율과 다중 사용자 부하는 별도 측정이 필요하다. 서버 장애 해결이나 운영 요청 감소율을 이 fixture만으로 확정하지 않는다.

실행 결과: 전체 Vitest **52개 파일·410개 테스트 통과**(`--maxWorkers=2`). 이후 StrictMode 재구독 및 이전 인증 세션의 늦은 content 응답에 대한 보완·테스트 2개를 추가하고 관련 **4개 파일·36개 테스트**를 다시 실행하여 통과했다. 최종 `tsc --noEmit`, 변경 TypeScript 파일 ESLint, `git diff --check`도 통과했다. 운영 응답 시간/503 비율은 측정하지 않았다.

추가 수정 파일: `useVtkSupplementalFieldCache.ts`(현재 frame demand), `useVtkPlaybackBuffer.ts`(명시적 재생 demand·worker 2개), `vtkResultDataSource.ts`와 `lib/api/results.ts`(완성 files 목록 callback), `LanguageProvider.tsx`(이웃 제한·시간 갱신 안내). 구현 세부와 API 소비 계약은 root `docs/architecture/` 및 `docs/api/specification.md`에 동기화했다.
