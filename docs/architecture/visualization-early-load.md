# 선택 출력의 catalog 독립 로딩

구현·검증: 2026-09-21. 서비스 로직·외부 연동·UI 경계 리팩토링.
PC와 모바일이 같은 준비 hook·VTK cache를 사용하며 모바일 화면 재설계는 포함하지 않는다.

## 동작과 책임

- `useDirectVisualizationPreparation.ts`: 기존 Result/field 또는 상세 응답의 field를 먼저 게시해 viewer를 활성화한다. `failed` 결과도 같은 경로를 사용하며, 실패 결과의 live fields 대조는 계속 수행한다. 상세/fields 재조회 오류는 준비 오류로 표시하고 이미 활성화한 Result, field, pane별 timestep과 파생 선택을 유지한다. 성공한 빈 fields 응답은 출력 없음으로 처리한다. 선택 generation 또는 session/Simulation이 바뀌면 늦은 응답을 폐기한다.
- `useResultTabResultSync.ts`: Result 탭 진입 시 기존 fresh read를 유지하되 현재 Simulation의 성공 snapshot에 Result가 있으면 재조회 완료를 viewer 진입 조건으로 요구하지 않는다. snapshot이 없으면 실제 응답을 기다린다. 다른 Simulation의 snapshot을 재사용하지 않는다.
- `useSimulationJobResults.ts`: 기존 성공 jobs/results snapshot은 ordinary·mutation refresh 실패 시 유지한다. `Simulation2Page.tsx`도 results 실패를 삭제 증거로 해석하지 않고 기존 `visualizableResultId`와 가용성을 유지한다. 선택 변경·명시적인 빈 성공 응답과 조회 실패는 구별한다.
- `useVtkTimestepCache.ts`: 확인된 초기 timestep은 count/files 조회와 독립적으로 current demand를 시작한다. 미확인 timestep은 `total_timesteps`로 생성하지 않고 files의 실제 label을 기다린다. 첫 부분 응답에서 확인된 label을 선택하고 곧바로 manifest/chunk를 읽는다. 전체 목록에서 더 작은 label이 뒤늦게 발견되어도 현재 선택이 존재하면 유지한다.
- 부분 discovery 목록은 `catalogReady=false`다. 완성 catalog의 삭제/변경 판정, 시간축 catalog 조회, 자동 이웃 prefetch는 전체 목록 확정과 구분한다. 재조회 중 부분 page는 기존 committed catalog를 교체하거나 항목을 삭제하지 않는다. 후속 page 오류에도 확인된 선택과 렌더 content를 보존한다.
- `VtkRequestCache.tsx`: 같은 진행 중 discovery에 합류한 consumer도 이미 수신한 부분 label을 전달받는다. `VtkResultViewer.tsx`는 이미 catalog에 있는 명시적 requested timestep 이동을 metadata pending 때문에 미루지 않는다.

API endpoint나 wire field를 추가하지 않았다. `GET .../timesteps`는 개수,
`GET .../files`는 실제 label, `GET .../timesteps/{label}/content`는 manifest,
그 하위 chunk API는 동일 `content_version`의 byte를 반환하는 기존 계약을 따른다.

## 검증과 측정

`node tests/browser/visualization-early-load.cjs`는 production Result adapter, request cache,
VTK/WebGL renderer와 PC/모바일 presentation을 사용한다. 서버 응답만 로컬 HTTP fixture다.
각 case는 별도 browser context여서 IndexedDB가 비어 있고 Job status는 `failed`다.
선택 출력 검증을 위해 자동 content 이웃 로딩을 끈다. UI chrome은 활성화한다.

시간 원점은 fixture mount 직전 `performance.now()`다. files/manifest는 실제 fetch dispatch,
첫 렌더는 `renderActiveVtkScene` 성공 후 `onCurrentTimestepRendered` callback으로 기록한다.
GPU 화면 표시 완료 시각이나 운영 서버 지연을 측정한 값은 아니다.
files 첫 페이지에는 인위적으로 250ms를 지연하고 실제 불연속 label `160`을 반환한다.
알려진 timestep case는 count 응답을 첫 렌더 이후에 해제한다. page 2는 첫 렌더 이후 502로 실패시킨다.

| 화면 | 초기 timestep | 첫 files (ms) | 첫 manifest (ms) | 첫 렌더 (ms) | files 요청 | manifest 요청 | chunk 요청 | 렌더 callback |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| PC 1366×768 | 확인됨: 160 | 678 | 309 | 636 | 2 | 1 | 1 | 1 |
| PC 1366×768 | 미확인 | 217 | 495 | 546 | 2 | 1 | 1 | 1 |
| Mobile 390×844 | 확인됨: 160 | 271 | 184 | 230 | 2 | 1 | 1 | 1 |
| Mobile 390×844 | 미확인 | 187 | 467 | 523 | 2 | 1 | 1 | 1 |

요청 횟수는 후속 page 실패 확인까지의 누계다. count 요청은 case당 1회이며,
preview 저장 등의 부가 요청은 위 시각화 조회 횟수와 별도다.
확인된 timestep의 첫 렌더 시 files 요청은 0회다. 미확인 case는 page 2가 진행 중인 상태에서
렌더되며, 4개 case 모두 전체 catalog가 미완성이고 page 실패 후에도 timestep 160의 canvas가 유지됐다.
숫자는 1회 fixture 실행값이므로 PC/모바일 속도 비교나 성능 개선율로 해석하지 않는다.
원본: [측정 JSON](visualization-early-load-measurements.json).

회귀 테스트는 확인된 선택의 count 독립 로딩, 희소 label 발견, 완료 시 선택 유지,
후속 page 실패, 오래된 Result page 응답 폐기, 기존 committed 목록 유지,
jobs/results ordinary·mutation 갱신 실패, failed Result의 조기 field 게시,
fields/detail 실패 시 split pane·timestep 보존과 selection generation 차단을 확인한다.
관련 파일: `VtkIncrementalCatalog`, `VisualizationRefreshRetention`, `DirectVisualizationPreparation`,
`FailedResultVisualization` 테스트. 기존 증분 갱신·물리시간·재생·요청 복구 테스트도 함께 실행한다.

최종 검사(2026-09-22): 관련 10개 파일 72개 테스트 통과 뒤, discovery 중 사용자가 바꾼 선택을
복원값으로 되돌리지 않는 case를 추가하여 관련 검증은 총 73개 통과했다. TypeScript
`--noEmit --incremental false`, 변경 TS/TSX 파일 ESLint와 `git diff --check`도 통과했다.
전체 suite 실행 시 59개 파일, 468개 테스트 중 465개 통과·3개 실패였다(마지막 추가 case 이전).
실패 중 ZIP 독립 reader case는 Windows Python stdout 인코딩 문제로,
`PYTHONIOENCODING=utf-8`을 지정한 후 해당 파일 11개가 모두 통과했다.
나머지 `JobVisualizationPreview.test.tsx`의 2개 case는 변경하지 않은 jobs mock에 `getJob` export가
없어 실패했다. 이번 범위 밖의 테스트/production 코드는 수정하지 않았다.
따라서 전체 suite가 모두 통과했다고 보고하지 않는다.

## 남아 있는 백엔드 의존성

1. **전체 순회 없이 실제 timestep label을 발견하는 계약.** 현재 `/files?page=1&size=100`도
   API 서버가 Lab `/outputs/{field}` page를 최대 500개씩 끝까지 조회·검증한 후 FE page를 자른다.
   `refresh=false`는 이 동작을 바꾸지 않는다. FE가 첫 반환 label로 렌더해도 첫 files 응답 이전의
   전체 순회 비용은 그대로다. `total_timesteps`는 label이 아니며 미존재 latest/cursor API를 가정하지 않았다.
2. **results 목록·상세의 저장 데이터 조회와 Lab 동기화 분리.** 현재 목록/상세 read는 Lab 동기화와
   결합되어 있다. FE는 이미 확인한 snapshot의 사용과 조회 실패 보존을 개선했지만, 최초 진입의 서버
   동기화 비용을 제거하지 않았다. results API에 미문서화 `sync=false` query를 추가하지 않았다.
3. **선택 timestep manifest 생성 비용 확인.** 이번 fixture는 실제 Lab의 파일 수, manifest 생성,
   권한 조회, queue 대기와 content version 계산 비용을 재현하지 않는다. 선택 timestep 단건 요청이
   서버에서 어떤 범위를 탐색하는지와 생성 시간을 별도로 측정해야 한다.

따라서 이번 결과는 **FE의 전체 catalog 완료 대기 제거와 오류 시 화면 보존**이다.
첫 files가 여전히 전체 조회를 수행하므로 **대량 출력 문제 전체가 해결된 것은 아니다.**
