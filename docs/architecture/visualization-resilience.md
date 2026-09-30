# 시각화 요청 조절과 다운로드 오류 처리

## 전체 타임스텝 자동 캐싱 복구 (2026-09-30)

현재 Result·선택 field의 전체 catalog를 설정된 next-first / previous-first / alternating 순서로
자동 순회한다. 현재 스텝 로딩 후 시작하며, 기존 4개 제한은 근접 window에만 남고
영속 background warming의 전체 범위를 제한하지 않는다. 모바일·데스크톱 공통이다.
자동 content transport는 탭당 1개를 유지하고, 한 content의 chunk는 최대 8개 병렬로 받는다.
캐시 hit는 재다운로드하지 않으며 설정된 IndexedDB 용량·브라우저 가용 공간을 초과해
모든 데이터를 무조건 보관하는 것은 아니다. 용량/쓰기 실패·서버 오류·인증 오류 시 중단하고
화면 이동·숨김·unmount로 취소된 스텝은 이후 순회에서 다시 시도할 수 있다.
아래 2026-09-20 기록의 ‘전체 순회 제거/4개 이웃만 로딩’ 정책은 이 변경으로 대체한다.

## 범위와 계약 기준

2026-09-19 사용자 전달안과 모바일 적용 요청을 반영한다. PC와 모바일은 같은 요청 정책과 오류 영역의 수동 재시도 버튼을 사용한다. 서버 배포, 운영 Lab 호출, 사용자 데이터 삭제는 수행하지 않는다. 새 manifest 오류 코드 `MANIFEST_CAPACITY_EXCEEDED`, `MANIFEST_DEADLINE_EXCEEDED`는 사용자 전달안을 기준으로 처리하며 현재 `.codex/ref_docs/specification.md`에는 아직 없다. 서버 장애 해결이나 운영 다운로드 성공을 의미하지 않는다.

## 실제 요청 계층과 제한

- TanStack Query v5의 전역 설정은 `staleTime: 30000`, `refetchOnWindowFocus: false`, `retry: shouldRetryApiRequest`(기본 추가 2회)다. VTK content는 이 query 계층을 사용하지 않고 `VtkRequestCache`와 API adapter로 요청하므로 query retry를 추가하지 않는다. HTTP 인증 refresh는 기존 단일 flight·한 번의 재인증 정책을 유지한다.
- `VtkRequestCache`의 content 동시 실행은 8개에서 2개로 낮추고 대기는 4개로 제한한다. 현재 선택을 우선하며 초과 시 오래된 window/background 대기를 먼저 제거한다. 제거/포화는 오류로 종료하여 hook이 자동 재생성하지 않는다. 실행 중 prefetch를 현재 요청 때문에 강제로 선점 취소하던 동작을 제거했다.
- 모든 일반/파생 content manifest는 `lib/api/visualizationManifestRequests.ts`의 모듈 단위 스케줄러를 통과한다. 탭 전체 동시 2개, 낮은 우선순위는 최대 1개, 대기 최대 4개다. 여러 탭·사용자는 이 제한을 공유하지 않는다. 서버 quota 보장이 아니다.
- 공유 key는 `[authSessionEpoch, encoded content path]`다. path에 result·field·timestep·일반/파생 resource kind가 포함된다. 완료 응답 TTL cache는 이 계층에 추가하지 않는다. 기존 VTK content cache는 유지한다. 더 이상 의미가 없는 includePieces 차이로 전체 파일 요청을 중복하지 않는다.
- 구독자 취소는 해당 구독자만 종료하고 마지막 구독자가 취소하면 transport를 취소한다. 동일 key의 마지막 취소 후 2초간 새 요청은 혼잡 오류로 종료한다(최대 256개 최근 key, 세션 변경 시 폐기). API/Lab의 실제 작업 종료를 가정하지 않는다.
- 503 capacity 응답 후 해당 탭은 세션 변경까지 보수적으로 동시 1개와 prefetch 중단을 유지한다. 기존 낮은 우선순위 대기는 오류로 종료하고 진행 중인 요청은 끝나도록 둔다. 현재 선택과 수동 재시도는 가능하다. 자동 복구 probe는 추가하지 않았다. 운영 결과에 따라 복구 기준을 조정할 수 있다.
- 인증 epoch 변경 시 manifest 공유·대기·취소 억제 상태를 비우고 transport를 취소한다. VTK provider도 메모리/영속 cache를 비우며 `getContent`가 epoch 변경을 재확인한다. 토큰 원문을 key나 관측 로그에 넣지 않는다.
- `useVtkPhysicalTimeCatalog.ts`는 기존 4–16 worker를 단일 low-priority worker로 낮춘다. 동일 내용의 timestep 배열은 effect를 다시 시작하지 않으며 첫 요청 실패에서 남은 pass를 종료한다. 이 경로는 기존 Desktop 물리시간 축에만 존재하고 Mobile에 새 축을 추가하지 않는다.

## 재시도와 화면

`visualizationContentRetry.ts`에서 한 content 작업의 manifest와 모든 chunk가 추가 2회 예산을 공유한다. 기본 2초, 4초에 0–500ms jitter를 더하며 실제 유효한 Retry-After가 있으면 더 긴 값을 사용한다. prefetch는 자동 재시도하지 않는다. status 401/403/404/409/416/422와 취소는 서버 retryable flag보다 우선하여 반복하지 않는다. 502/503 등 일시 실패는 기존 오류 판정에 따르되 위 예산을 넘지 않는다. 타이머는 caller abort로 정리한다.

chunk 409는 기존과 같이 manifest를 최대 한 번 새로 받아 전체 표시 작업을 재조립하며 버전·범위·전체 byte 검증을 유지한다. 416/422는 즉시 종료한다. 재조회 후에도 같은 재시도 예산을 사용한다. 선택 변경과 unmount는 기존 hook의 AbortController와 resource/selection generation으로 처리한다. 오류 entry는 수동 재시도 전까지 유지되므로 같은 선택에서 새로운 자동 retry cycle을 시작하지 않는다.

PC·모바일 공통 오류 영역과 최소 높이 44px의 `다시 시도` 버튼을 사용한다. Result/field/timestep 선택이 바뀌면 이전 actor를 분리해 새 선택의 결과로 보이지 않게 한다. 같은 선택의 metadata 갱신 실패는 기존 유효 화면을 유지하지만, content 실패로 버전의 유효성을 확인할 수 없으면 기존대로 표시를 비운다. Content 재시도 버튼은 현재 content와 supplemental field만 다시 시도한다. 목록 오류에는 별도 `목록 다시 확인` 버튼을 제공한다.

## Lab 일시 장애 보완 (2026-09-21)

일반/파생 VTK content는 FE 기본 전체 deadline 180초를 사용한다. 기존 transport에 전체 deadline이
없어 초기 UX 정책으로 추가했으며 서버 timeout은 변경하지 않았다. Cache 소비자는 대기열 진입부터
180초에 해제되고 다른 소비자는 유지된다. API logical load의 manifest·모든 chunk·409 재조립·retry
대기는 같은 deadlineAt을 공유한다. 각 단계가 제한 시간을 새로 시작하지 않는다. 만료는 TimeoutError로
종료하고 자동으로 새 logical load를 만들지 않는다. 인증 변경·취소는 대기 timer와 해당 소비자를 정리한다.

Retry-After는 초 또는 HTTP-date를 재개 시각으로 정규화한다. 과거 날짜는 0, 잘못된 값은 미제공이다.
대기는 `max(2초/4초 backoff, 서버 대기 잔여시간) + 0~500ms jitter`다. 같은 content path의 수동
재시도도 서버 대기를 준수하며 대기가 deadline 안에 끝나지 않으면 추가 요청 없이 종료한다.
상태/CSV에는 이 시각화 대기를 전파하지 않는다. prefetch 재시도 0회와 capacity 제한은 유지하며
자동 warming 복구 probe는 추가하지 않는다. 서버의 실제 전송 억제 범위를 FE가 추정하지 않는다.

중복 클릭은 같은 오류 entry의 재시도를 한 번만 수락한다. 실패한 content 재시도는 다른 소비자의
공유 요청을 invalidate/abort하지 않는다. 새 실패 entry에서는 다시 수동 요청할 수 있다.

Job 상태 갱신은 실행 상태와 분리된 피드백을 제공한다. 상태 조회 성공 시각을 보관하고 일시 오류 시
마지막 성공 상태를 유지한다. 기존 진행 중 1개·후행 1개 병합에 실패 후 최소 5초 및 Retry-After
cooldown을 추가했다. 대기 중 신호는 후행 recovery timer 하나로 합친다. 연속 실패 뒤 자동 회복은
최대 한 번이며 다시 실패하거나 영구 오류이면 수동 재시도 전까지 HTTP 자동 갱신을 중지한다.
수동 요청도 유효한 서버 대기를 준수한다. 정상 WS는 HTTP 실패로 끊지 않는다. terminal 수렴 자체의
기존 bounded budget과 sync:false detail / sync:true events 의미는 유지한다.

위 변경의 브라우저·회귀 QA는 개발자가 수행한다. 이번 작업의 정적 검사는 런타임 수용 시험이나
API PR #208의 전체 replica 배포 확인을 대신하지 않는다.

## CSV 목록과 저장

목록 순회 중 공개 409 SNAPSHOT_CHANGED/EXPIRED이면 snapshot·cursor·누적 목록을 모두 버리고 token 없는 첫 페이지부터 최대 한 번 재시작한다. cursor invalid 422의 기존 한 번 재시작과 예산을 공유한다. NOT_READY나 다른 409는 snapshot 변경으로 해석하지 않는다.

다운로드 중 409 SNAPSHOT_CHANGED/EXPIRED이면 기존처럼 새 목록을 가져오고 범위를 다시 확인하게 한다. 자동으로 파일을 재다운로드하지 않는다. charts도 status 409와 code를 함께 확인한다. 401/403, 404, NOT_READY, 422, 502/503은 복구 방법을 구분한 안전한 안내를 제공하며 자동 다운로드 retry는 없다. 413은 기존 한도·범위 축소 안내를 유지한다.

`readDownloadBytes`는 전체 body·취소·idle timeout·byte 예산을 검사한다. Content-Length는 identity 전송에만 비교한다. 본문 오류 처리 시 원래 HTTP 헤더도 보존한다. Blob 준비 후 브라우저 저장을 시작하며 기존 문구 `파일 저장을 시작했습니다.`를 유지한다. 브라우저 디스크 저장 완료는 확인하지 못한다.

## 격리 검증과 전후 관측

기준 commit: `75b113ac2072e21efb32904aa5044b81c440dde6`. 기준의 VtkRequestCache·retry 모듈을 임시 복사해 같은 fixture를 실행한 뒤 복사본은 제거했다. 결과는 [fixture JSON](visualization-resilience-fixture-20260919.json)에 보존한다.

| 가상 workload | 변경 전 | 변경 후 |
| --- | --- | --- |
| 서로 다른 8 frame 동시 demand, 각 100ms: source 호출 | 8 | 6 (2개는 대기 포화 오류) |
| 최대 source 동시 실행 | 8 | 2 |
| 첫 데이터 응답 | 100ms | 100ms |
| 허용된 요청 완료 | 100ms | 300ms |
| 위 workload 중복률 / 503 비율 | 0% / 0% | 0% / 0% |
| 항상 503인 단일 작업 요청 수 | 4 | 3 |
| 항상 503인 작업의 503 비율 | 100% | 100% |
| 최종 오류까지 가상 대기(jitter=0) | 1750ms | 6000ms |

위 수치는 화면 렌더 완료나 실제 네트워크 지연이 아니다. 과부하 억제를 위해 처리량을 줄인 결과이며 서버 성공률 개선을 증명하지 않는다. 새 회귀 fixture는 동일 key 공유·구독자 취소·대기 우선순위·혼잡·사용자 전환·타이머 취소·총 retry 예산·chunk 409/416/422·CSV snapshot 갱신 상한·부분 body를 검증한다.

운영 HAR/콘솔 기록은 제공되지 않았고 운영 Lab에 부하를 주지 않았다. 실제 PC/모바일에서 빠른 timestep 이동, field 전환, 다중 탭의 첫 표시/저장 지연과 503 비율은 아직 측정하지 않았다. 기존 선택 세대 처리와 공통 오류 UI는 코드/격리 테스트로 검토했으며 실제 브라우저 시각 검증과 인증 화면 이동 시나리오는 남아 있다. 무한 루프 원인이나 운영 장애 해소를 확정하지 않는다.

남은 서버 인계: API 참고 명세에 새 manifest 오류 코드·실제 Retry-After 제공 여부를 갱신하고, 대표 다중 사용자 workload로 동시성/복구 기준을 합의해야 한다. Authorization·쿠키·CSV 원문은 관측 자료에 포함하지 않는다.

## 검증 결과와 수정 파일

- 전체 Vitest: 48개 파일, 389개 테스트 통과(`--maxWorkers=2`). 기본 병렬 실행에서 AnalysisWorkspace 테스트 하나가 5초를 넘었으나 단독과 제한 병렬 전체 실행에서는 통과했다.
- 이후 물리시간 수집 변경은 관련 2개 파일 17개 테스트 통과(기존 resilience 15개 + 새 물리시간 테스트 2개).
- TypeScript no-emit 검사와 변경 TypeScript 파일 ESLint 통과. 실제 브라우저 렌더/운영 HAR 측정은 위 한계를 따른다.

| 수정 파일 | 책임 |
| --- | --- |
| `lib/api/visualizationManifestRequests.ts` | 탭 단위 요청 공유·제한·세션 정리 |
| `lib/api/visualizationContentRetry.ts` | 공유 재시도 예산과 backoff |
| `lib/api/visualizationContentChunks.ts` | chunk에 같은 예산 전달 |
| `lib/api/results.ts` | 일반 manifest 스케줄러 연결 |
| `lib/api/resultDerivedOutputs.ts` | 파생 manifest 스케줄러 연결 |
| `lib/apiClient.ts` | 실제 Retry-After 보존 |
| `lib/api/downloadTransport.ts` | 오류 response 헤더 보존 |
| `components/simulation/viewer/VtkRequestCache.tsx` | content 대기열 제한·세션 경계 |
| `components/simulation/viewer/VtkResultViewer.tsx` | PC·모바일 오류 안내·수동 재시도 |
| `components/simulation/viewer/useVtkPhysicalTimeCatalog.ts` | 선택과 무관한 전체 manifest 재수집 방지 |
| `components/simulation/viewer/downloads/integratedDataSource.ts` | snapshot/cursor 복구 상한 |
| `components/simulation/viewer/downloads/useSidebarDownload.ts` | status/code별 안내와 재확인 |
| `components/simulation/viewer/integrated/useIntegratedCharts.ts` | snapshot status/code 검사 |
| `tests/VisualizationResilience.test.tsx` | scheduler/retry/chunk fixture |
| `tests/VtkPhysicalTimeRequests.test.tsx` | 동일 목록 재조회 방지·오류 종료 |
| `tests/IntegratedDataDownload.test.tsx` | snapshot 재시작·복구 상한 |
| `docs/architecture/visualization-resilience.md` | 정책·검증·인계 기록 |
| `docs/architecture/visualization-resilience-fixture-20260919.json` | 전후 가상 workload 수치 |
| `docs/architecture/architecture.md`, `docs/architecture/directory.md`, `docs/architecture/component.md`, `docs/architecture/state.md`, `docs/architecture/flow.md`, `docs/architecture/responsive-ui.md` | 관련 정책과 소유 경계 갱신 |
| `docs/api/specification.md`, `docs/api/integrated-data.md` | 소비 계약·복구 정책 갱신 |


## 시각화 증분 갱신 적용 (2026-09-20)

전체 자동 catalog 순회는 제거했다. 자동 content는 현재 기준 이웃 최대 4개, 탭 실행 1개·대기 최대 4개다. 실패/취소/성공 이력은 payload eviction과 분리해 자동 반복을 막는다. 명시적 재생은 demand로 처리하고 worker 2개를 사용한다.

기존 전체 catalog 자동 캐싱·24개 선행 로딩 설명은 현재 기준 최대 4개 이웃 정책으로 대체한다. 24개 window는 보존 범위다. 상세 계약 한계와 검증은 [구현 결과](visualization-incremental-update-plan.md#구현-결과-2026-09-20)를 따른다.
