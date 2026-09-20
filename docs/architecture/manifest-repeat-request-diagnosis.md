# 동일 content manifest 반복 요청 원인 조사

2026-09-20, 조사 기준 commit `0aad082`. 대상은 `/api/v1/results/{resultId}/fields/SI/timesteps/160/content`다. 운영 URL은 재호출하지 않았고 사용자 요청의 실제 Network/HAR와 배포 commit은 확인하지 못했다. 아래는 로컬 코드와 격리 재현 결과이며 운영의 단일 원인을 확정한 것은 아니다.

## 결론

해당 URL은 VTK 파일 전송 전에 읽는 **manifest**다. 직접 호출 경로에 주기적인 setInterval polling은 발견하지 못했다. 대신 물리시간 축의 전체 manifest 수집이 목록 변경·재활성화 때 다시 실행되는 경로를 재현했다. 활성 Job의 output 이벤트가 규칙적으로 들어오면 이 재수집이 polling처럼 보일 수 있다.

앞선 요청 조절 변경은 동시성·retry 상한·같은 내용의 배열 교체를 막았지만 **목록 증가와 enabled 전환에 따른 전체 재조회**는 해결하지 않았다. 스케줄러는 in-flight만 공유하며 완료 manifest를 보관하지 않아 순차적인 중복 요청은 그대로 API에 도달한다.

## 확인한 호출 연결

1. `VtkResultViewer.tsx:2991`이 Desktop 물리시간 축을 위해 `useVtkPhysicalTimeCatalog`를 실행한다. 활성 조건은 `showViewerChrome && isMobilePresentation === false && !cache.metadataPending`이다.
2. `useVtkTimestepCache.ts:561`은 활성 Job에서 이미 Result의 `outputs` WebSocket을 구독한다. heartbeat를 제외한 outputs 이벤트는 `forceLabelRefresh: true`로 metadata를 다시 읽는다.
3. `useVtkTimestepCache.ts:534`는 files 페이지의 부분 목록도 state에 반영한다. 완성 목록과 부분 목록이 다르면 수집 중 목록이 축소·확대될 수 있다. 같은 최종 목록이어도 중간 상태 때문에 effect가 재시작할 가능성이 있다. 이 부분은 코드상 가능성이며 이번 fixture는 전체 WebSocket/pages 연계를 재현하지 않았다.
4. `useVtkPhysicalTimeCatalog.ts:49,72,148`은 timestep 목록 내용이나 enabled가 바뀔 때 새 Map을 만들고 전체 목록의 첫 timestep부터 조회한다. 기존에 얻은 160의 physicalTime도 버린다.
5. `getResultFieldTimestepContentManifest`를 직접 호출하므로 `VtkRequestCache`의 완료 content 메모리/IndexedDB 캐시를 확인하지 않는다. 별도 소비자가 동시에 요청하면 manifest 스케줄러에서 공유되지만, 먼저 끝난 요청은 공유되지 않는다.
6. metadataPending으로 enabled가 false→true로 바뀌거나 viewer가 재마운트되어도 같은 수집이 다시 시작된다. silent metadata 갱신은 자체적으로 pending을 true로 만들지 않으므로 모든 이벤트가 enabled를 토글한다고 단정하지 않는다.

React effect가 의존성 변경 시 정리 후 재실행되는 것은 정상 동작이며, 유지해야 할 데이터와 수집 수명을 effect의 새 Map에 함께 묶은 것이 문제다. [React 공식 문서](https://react.dev/reference/react/useEffect).

## 격리 재현

`tests/ManifestPollingDiagnosis.test.tsx`는 실제 hook을 실행하고 API adapter만 성공 응답 fixture로 교체한다. 결과는 1개 테스트 통과다.

| 조작 | 전체 manifest 호출 누계 | timestep 160 호출 누계 |
| --- | --- | --- |
| 최초 `[0,160]` 목록 | 2 | 1 |
| 신규 320 추가: `[0,160,320]` | 5 | 2 |
| 같은 목록에서 enabled false→true | 8 | 3 |

200 성공만 있어도 동일 160 요청이 반복된다. retry나 실제 서버 장애 없이 재현했다. 증분 캐시를 적용하면 동일 시나리오의 목표는 전체 `2→3→3`, 160은 `1→1→1`이다. 이는 미구현 목표이며 실제 개선 결과가 아니다.

모든 증가 단계에서 전체 수집을 끝낸다고 가정하면 N개 output을 하나씩 발견할 때 1+2+…+N번 manifest 조회가 발생할 수 있다. 예를 들어 N=100이면 5050회 대 신규 항목만 조회하는 100회다. 운영 관측치가 아닌 최악 누적 패턴의 계산이며 도중 취소·오류가 있으면 달라진다.

## 다른 반복 후보

| 경로 | 판단 |
| --- | --- |
| 현재 frame 표시·이웃 prefetch | content 캐시 miss 때 manifest 필요. 정상 캐시 hit에서는 네트워크 생략 |
| `useVtkTimestepCache.ts:976` 전체 catalog background warming | 선택·목록·visibility 등 의존성 변화 때 재실행. 실패는 continue하고 실패 timestep을 기억하지 않아 다음 pass에서 재시도 가능. 저장 실패·LRU eviction도 cache miss를 만들 수 있음 |
| `visualizationContentRetry.ts` | demand의 일시 오류에 2초·4초+jitter로 추가 최대 2회. low-priority는 retry 없음. 한 작업에서 무제한 polling하는 구조는 아님 |
| chunk 409 복구 | manifest를 최대 한 번 새로 읽는 정상 복구 경로 |
| viewer 재마운트·복수 pane·재생·수동 새로고침 | 별도 요청을 발생시킬 수 있으나 사용자 당시 화면/Initiator 없이는 어느 경로인지 확정 불가 |

현재 물리시간 축은 Desktop 전용이다. **모바일에서도 같은 반복이 관측된다면 이 경로만으로 설명할 수 없으며 background warming·cache miss·재생·재마운트를 우선 확인해야 한다.** 공통 요청 정책 개선은 PC·모바일 모두에 적용하는 방향이다.

## 권장 개선 순서

### 1. FE에서 전체 재수집 제거

- 사용자 세션·Result·field 범위의 물리시간 metadata 캐시를 두고 목록 증가 시 누락 timestep만 조회한다. 일시 enabled=false는 요청만 취소하고 성공한 값을 지우지 않는다. Result/field 또는 인증 세션 변경은 분리/폐기한다.
- 표시 경로가 이미 받은 content의 physical_time과 unit도 같은 metadata 캐시에 제공한다. 작은 시간 정보 때문에 전체 XML payload를 IndexedDB에서 읽거나 재다운로드하지 않는다.
- 부분 files 페이지는 수집 내부 상태에 보관하고 기존 완성 목록을 축소 교체하지 않는다. 검증된 완성 목록 또는 명확한 delta만 physical-time 소비자에게 전달한다.
- 실패 항목과 수집 pass의 종료 상태를 기억한다. 일반 render/visibility 변화가 새 자동 retry 예산을 만들지 않도록 한다. 혼잡이면 background pass 자체를 멈추고 현재 선택만 허용한다.
- 전체 catalog 선행 content 다운로드는 현재 선택 주변의 작은 범위로 제한하거나 명시적 사전 로딩으로 전환하는 방안을 제안한다. 기존 UI 설정과 캐시 전략 의미가 바뀌므로 구현 시 문서·설정을 함께 조정한다. 동시성을 낮추는 것만으로 총 요청 수가 줄지는 않는다.

### 2. 기존 WebSocket을 증분 갱신 신호로 사용

WebSocket을 새로 추가하는 것보다 이미 있는 outputs 구독의 후속 동작을 고친다. 짧은 이벤트 burst는 하나의 metadata 갱신으로 병합하고 진행 중에는 후속 갱신 한 번만 예약한다. 변경되지 않은 field와 기존 timestep까지 content를 다시 읽지 않는다.

현재 Result 이벤트 계약에서 실제 전달하는 정보만 사용한다. 별도 Job monitor의 added/removed DTO를 Result 이벤트에도 있다고 가정하지 않는다. 재접속 시 목록을 한 번 대조하고, 기존 항목의 수정/삭제 의미와 revision이 부족하면 API 계약 확장을 요청한다.

### 3. API에 경량 물리시간 목록 요청

현재 참고 계약의 timestep metadata는 개수만 제공하고 physical_time은 content manifest에서 얻는다. PVD의 작은 시간 정보 때문에 파일 manifest를 N번 생성하는 구조를 없애는 것이 서버 비용 절감에 가장 직접적이다.

새 계약 제안: field 단위로 실제 timestep label·physicalTime·unit·revision을 페이지 또는 delta로 제공한다. API/Lab은 PVD를 한 번 읽거나 검증된 metadata 캐시에서 응답하고, FE는 시각화할 timestep의 manifest/chunk만 읽는다. 미확정 endpoint를 구현하지 않는다. 시간 단위를 추정하거나 없는 시간을 보간하지 않는다.

### 4. manifest 캐시는 버전 무효화와 함께

완료 manifest를 세션별 제한 용량 cache로 공유하는 것도 후보지만, content_version 변경 시 잘못된 chunk 조합을 막아야 한다. outputs 수정/삭제·revision·chunk 409·수동 새로고침에 대한 무효화를 정의한다. terminal Job도 파일 불변 계약이 확인되지 않았다면 무기한 캐시하지 않는다.

서버가 ETag/If-None-Match를 지원하면 304로 재전송을 줄일 수 있다. 다만 ETag를 만들 때마다 Lab에서 동일 파일을 읽고 hash를 계산한다면 I/O 비용은 줄지 않는다. 서버 metadata revision/cache로 조건을 저렴하게 판정할 수 있을 때 적용한다. [HTTP 조건부 요청](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Conditional_requests).

## 운영 확정과 검증 기준

- Network에서 Initiator, priority, 시간 간격, status/code, 앞뒤 `/content/{chunk}` 요청, outputs 이벤트·목록 갱신과의 시각을 비교한다. 토큰·쿠키·응답 원문은 남기지 않는다.
- manifest만 같은 prefix로 반복하고 chunk가 없으면 물리시간 수집 후보가 강하다. chunk가 동반되면 표시/cache miss/export 경로를 확인한다. 2초·4초 간격 오류 burst이면 retry 후보이며 장기 반복은 새로운 작업을 누가 생성하는지 확인한다.
- 조작 없는 완료 Job, 실행 Job 신규 output 추가, 파일 목록 여러 page, field 왕복, viewer 재마운트, visibility 복귀, 다중 pane, PC·모바일을 각각 검사한다.
- 동일 목록/일시 비활성에서 기존 160 추가 조회 0회, 신규 output 1개당 신규 시간 metadata만 조회, 실제 수정 시 해당 key만 무효화하는 것을 목표로 한다.
- 수정 후 요청 수뿐 아니라 API→Lab 물리 호출 수·파일 I/O·첫 표시 지연을 같은 workload로 측정한다. 서버 호출을 다른 endpoint에 그대로 옮긴 것은 부하 감소로 평가하지 않는다.

이 문서는 수정 전 조사 기록이다. 후속 [증분 갱신 계획의 구현 결과](visualization-incremental-update-plan.md#구현-결과-2026-09-20)에 따라 production 코드를 수정했고 재현 테스트는 목표 동작 검증으로 전환했다. 운영 배포 버전과 사용자 당시 요청 원인은 여전히 HAR로 추가 확인해야 한다.
