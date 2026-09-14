# Integrated CSV 범위·열 그래프

## 도트 표시

Desktop·Mobile의 그래프와 확대창에 `도트 표시: 켜짐/꺼짐` 버튼을 제공한다. 기본값은 켜짐이며 두 화면은 `AnalysisChartFrame`의 같은 비영속 표시 상태를 사용한다. 끄면 일반 데이터점·단독점·hover 원형 표시를 숨기고 선·툴팁·배율·이동·원본 데이터는 유지한다. PNG도 현재 선택을 반영한다. 켜짐 상태의 기존 표시점 수 제한(100개 이하 또는 단독점)은 유지하며 추가 CSV 조회나 Worker 재계산을 요청하지 않는다.

2026-09-12. 시각화 우측 도구의 **Integrated CSV 그래프**에서 `integrated_data.csv`의 timestep 범위와 X/Y열을 선택한다. Desktop과 반응형 Mobile에 동일한 기능을 제공한다. 기존 [CSV API 계약](../api/integrated-data.md)을 사용하며 새 서버 endpoint는 추가하지 않는다.

## 사용자 흐름

1. 선택한 Job의 그래프 창을 연다. Job만 있으면 사용할 수 있으며 VTK Result/렌더링 완료를 기다리지 않는다. 첫 진입은 목록 API의 실제 timestep을 조회하고 같은 snapshot으로 모든 페이지를 읽는다. 다시 열 때 현재 범위의 완료 캐시가 있으면 목록·CSV 조회 없이 축 선택과 그래프를 즉시 복원한다.
2. 시작·종료 timestep을 선택한다. 첫 진입의 기본값은 첫 항목~마지막 항목이며 양 끝을 포함한다. 동일 timestep도 허용한다. API label을 그대로 사용하며 VTK output label이나 물리시간으로 변환하지 않는다.
3. **데이터 불러오기**는 동일 snapshot·양 경계의 완료 캐시를 먼저 확인한다. 캐시가 없으면 선택 범위의 실제 timestep마다 기존 다운로드 API에 `fromTimestep=toTimestep=해당 값`과 동일 snapshotId를 보낸다. 예를 들어 `[100,200,500]` 중 `200~500`은 `200~200`, `500~500` 두 요청이다. 정상 완료된 응답마다 요청 timestep을 별도 metadata로 붙여 Worker에 누적하고, 모든 timestep의 수신·파싱이 완료되어야 캐시에 넣는다. CSV 전체 선다운로드나 브라우저 파일 저장은 실행하지 않는다.
4. X축 드롭다운은 **기준 축 → 타임스탭**과 **CSV 열 → 실제 원본 헤더**를 구분한다. 기본 X는 가상 타임스탭, 기본 Y는 첫 번째 수치 CSV 열이다. Y축 목록에는 실제 CSV 열만 제공한다. 수치가 없는 CSV 열은 `수치 없음`으로 비활성화한다. 가상 축 선택 또는 이전 CSV 열 이름이 새 데이터에도 유효하면 선택을 복원한다.
5. X는 가상 타임스탭 또는 CSV 열 하나, Y는 최대 12개 열을 선택한다. **선택한 Y열을 하나의 그래프에 여러 선으로 겹쳐 표시**하고 모든 선이 같은 X·Y축 값과 범위를 공유한다. Y열을 추가하면 선과 범례가 추가되고 해제하면 해당 선과 범례만 제거된다. 색상은 원본 CSV 열 index를 기준으로 정하므로 다른 열을 추가·해제해도 유지된다. Y를 모두 해제하면 그래프를 지우고 선택 안내를 표시한다.
6. 축 선택만 바꾸면 이미 읽은 Worker 데이터를 다시 사용한다. CSV를 재요청하지 않는다. timestep 범위를 바꾸면 이전 그래프와 열 선택 UI를 즉시 지우고 새 범위를 명시적으로 불러오게 한다. 완료된 이전 범위의 수치 데이터는 캐시 예산 안에서 유지한다.
7. 그래프 선에 마우스를 올리거나 터치하면 해당 선의 열 이름·X/Y값·원본/선형 보간 구분을 가까운 툴팁으로 표시한다. 좌우 방향키로는 보이는 원본 표시점을 탐색한다. 기존 `AnalysisChartFrame`의 전체 화면 확대·PNG 저장을 재사용하며 모든 선택 선과 범례를 함께 포함한다. VTK 화면 timestep, playback, Probe와 분석 카드 설정은 바뀌지 않는다.
8. 그래프 안의 X축·Y축 배율을 각각 0.5×~1000× 슬라이더로 조절하거나 확대·축소 버튼으로 두 축을 함께 조절한다. Space를 누른 채 왼쪽 버튼으로 드래그하면 그래프가 포인터를 따라 이동한다. 모바일은 그래프를 손가락으로 드래그한다. 일반 휠은 Y축, Shift+휠은 X축을 이동한다. **보기 초기화**는 두 축을 전체 범위의 1×로 되돌린다.

## 그래프 배율과 이동

- 배율은 표시 범위 확대율이다. X·Y 각각 **0.5×~1000×의 연속 선형 슬라이더**를 사용하고 현재 배율과 양 끝값을 표시한다. Native range의 `step="any"`로 임의 소수 배율을 허용하며 접근성 이름·현재 배율 안내를 제공한다. 1×는 전체 데이터 범위, 2×는 그 절반, 0.5×는 두 배의 범위다. 확대·축소 버튼은 현재 중심을 유지하고 두 축 배율을 각각 두 배·절반으로 조절하며 같은 상·하한을 적용한다.
- 그래프 위에서 일반 휠을 아래로 굴리면 Y값이 감소하는 범위로, Shift+휠을 아래로 굴리면 X값이 증가하는 범위로 이동한다. 반대 방향은 반대로 이동한다. 휠은 배율을 바꾸지 않는다. 픽셀·줄·페이지 delta를 실제 plot 크기로 정규화하고 한 이벤트의 이동은 보이는 범위의 25% 이내로 제한한다.
- 방향 이동 버튼은 제공하지 않는다. **Space+왼쪽 버튼 드래그** 또는 **한 손가락 터치 드래그**로 이동한다. 실제 plot 크기에 대한 포인터 이동 비율을 현재 배율에 적용해 두 축을 한 번에 갱신하므로 데이터가 포인터 이동 방향·거리대로 따라온다. Space 없이 마우스로 드래그하면 이동하지 않으며 기존 값 탐색을 유지한다. 터치 탭으로도 값을 확인할 수 있다.
- Space를 누르면 잡기 커서, 드래그 중에는 잡은 손 커서를 표시한다. Pointer capture로 SVG 밖까지 이어지는 드래그를 처리한다. Space 해제, 포인터 버튼 해제·취소·capture 상실, 포커스 이탈, 페이지 숨김, unmount 시 드래그를 종료하고 자원을 해제한다. 입력·슬라이더·버튼의 Space 기본 동작은 가로채지 않는다. 확대창 뒤에서 숨겨진 원본 plot은 키 입력에 반응하지 않는다.
- 축의 중심은 원래 데이터 최솟값~최댓값 안에 유지하며 경계에서 추가 이동을 제한한다. 1×에서도 중심 이동은 가능하다. 수치 범위가 JavaScript 유한수 표현을 넘거나 양 경계가 같은 값으로 반올림되면 기존 보기를 유지한다.
- 일반/Shift 휠은 SVG에 등록한 `passive: false` listener에서 처리하여 그래프 위에서 dialog나 페이지가 함께 스크롤되지 않게 한다. SVG의 `touch-action: none`으로 터치 드래그 중에도 같은 동작을 보장한다. SVG 밖은 기존 스크롤을 유지하고 Ctrl/Meta+휠은 브라우저에 맡긴다. 모바일은 높이 44px 슬라이더·확대/축소 버튼과 터치 드래그로 조작한다.
- 이동·배율 변경은 축 눈금과 모든 선을 같은 좌표계로 재투영한다. Plot 내부에 SVG clip을 적용하여 선이 축·범례를 침범하지 않게 한다. 포인터는 보이는 선·점에서, 키보드는 보이는 원본 표시점에서 값을 탐색한다. 결측 구간의 segment ID를 유지하여 확대 중에도 끊어진 선을 연결하지 않는다.
- 기존 Worker가 만든 **Y열당 최대 2,000개 표시점**을 재사용한다. 확대·이동으로 추가 CSV 요청이나 Worker 재계산을 하지 않으며, 확대 시 더 세밀한 원본 점을 다시 추출하는 기능은 포함하지 않는다. 원본 데이터와 유효/제외 record 통계는 변하지 않는다.
- 원래 그래프와 확대창은 같은 viewport 상태를 공유한다. 확대창에서 변경한 배율·위치는 닫은 뒤에도 유지된다. PNG는 현재 표시 범위의 축·잘린 선·범례를 저장하며 조작 버튼과 hover 가이드를 제외한다. 각 SVG의 clip ID와 wheel listener는 별도로 생성하고 unmount 시 listener를 제거한다.
- X/Y열 선택·데이터 범위·Job 변경으로 새 그래프 모델이 만들어지면 viewport를 초기화한다. 보기 초기화도 두 축의 중심·배율을 되돌린다. viewport는 비영속 UI 상태다.

## Hover 값 툴팁

- 포인터에 가장 가까운 **보이는 선 또는 점**을 탐색하여 열 이름·색상·X축 이름·X/Y값을 툴팁으로 표시한다. 포인터 허용 거리는 실제 화면 기준 12px, 터치는 20px이며, 선에서 멀어진 빈 영역에는 값을 표시하지 않는다. 여러 선이 겹치면 최근접 계열 하나를 표시한다.
- 데이터점 근처는 해당 원본 표시점의 값과 `원본 데이터 · record N`을 표시한다. 점 사이의 선은 화면에 그려진 직선 구간에서 X/Y를 선형 보간하고 **`선형 보간 · record N–M`**으로 구별한다. 보간 결과는 별도의 hover view model이며 CSV record로 저장하거나 다운로드하지 않는다. 숫자는 JavaScript 배정밀도에서 최대 10자리 유효숫자로 표시한다.
- 확대·이동 후 양 끝의 원본 표시점이 모두 화면 밖이어도 plot 내부를 지나는 선을 탐색한다. 원래 선분의 parameter를 clip한 뒤 보간하므로 잘린 선 끝을 원본 record로 오인하지 않는다. 수직선과 반복 X값도 지원하며 결측 segment 사이에는 값을 생성하지 않는다.
- 탐색 기준은 기존 Worker의 Y열당 최대 2,000개 표시점과 그 사이 선이다. 보간 값은 표시선의 값이며 추가 원본 sample 조회나 더 촘촘한 CSV 복원 결과가 아니다.
- `IntegratedChartTooltip`은 측정한 plot/툴팁 크기로 위치를 뒤집거나 제한해 Desktop·Mobile·확대창 안에 배치한다. `pointer-events: none`으로 hover·wheel·드래그를 가로채지 않는다. 원본 점·현재 선 위치의 가이드를 표시하며 SVG의 `aria-describedby`와 기존 하단 안내로 접근성을 유지한다.
- 마우스 이탈·빈 영역·축/범위 데이터 변경·포커스 이탈 시 이전 값을 지운다. Space 이동 준비/드래그 중에는 숨기며 터치 탭의 값은 손가락을 떼도 유지하고 다음 드래그에서 지운다. 키보드는 보이는 원본 표시점 값을 같은 툴팁으로 표시한다. PNG에는 HTML 툴팁과 임시 SVG 가이드를 포함하지 않는다.

## CSV와 그래프의 의미

- CSV에 timestep 열이 있다고 가정하지 않는다. `NNNN` 헤더의 존재를 요구하던 이전 구현을 제거했다. 원본 헤더·열 순서를 사용하며 실제 CSV 열을 생성하거나 덮어쓰지 않는다. 헤더가 비었거나 중복되면 축을 구별할 수 없으므로 오류를 표시한다. timestep별 응답의 헤더도 서로 같아야 한다.
- `Content-Type`의 charset으로 decode하며 생략된 경우 UTF-8을 사용한다. BOM, CRLF/LF/CR, 인용된 comma/newline, 두 개의 따옴표 escape를 처리한다. 잘못된 인용부호나 record의 열 개수 불일치는 거절한다.
- 가상 timestep은 단일 timestep 요청이 반환한 모든 record에 요청값을 부여한다. 해당 응답에 record가 없으면 실패한다. 행 번호, 행 수와 unique timestep 수의 일치, `Time(s)` 배율 또는 컬럼명으로 대응을 추정하지 않는다. 한 timestep의 여러 record와 동일한 값의 중복 record도 모두 보존한다.
- 그래프 데이터는 API timestep의 오름차순으로 묶이고 같은 timestep 안에서는 응답의 record 순서를 유지한다. 이는 여러 단일 timestep 응답을 결합한 순서이며 전체 CSV의 서로 다른 timestep 사이 기록 순서를 복원한 것으로 간주하지 않는다. 기존 범위 CSV 파일 다운로드는 원본 순서를 계속 보존한다.
- 내부 X 선택은 `'timestep' | number`이며 문자열은 가상 축, 숫자는 CSV 열 index다. 실제 열 이름이 `timestep` 또는 `NNNN`이어도 가상 축과 섞이지 않는다. 가상 축은 Y열 목록이나 원본 CSV에 추가하지 않는다.
- 수치는 부호·소수·E/e 지수 표기의 유한한 십진수다. 빈 값, 문자열, NaN/Infinity와 유효하지 않은 수치는 내부적으로 NaN을 사용한다. 0으로 대체하지 않으며 해당 X/Y 쌍에서 선을 끊는다. 한 개의 유효점도 표시한다.
- 공통 X 범위는 API timestep metadata 또는 선택한 CSV X열의 전체 유한 값에서 계산한다. 공통 Y 범위는 선택한 모든 Y열의 유효 X/Y 쌍을 합쳐 계산하며 선별로 정규화하지 않는다. 같은 Y값은 같은 높이에 표시되고 열 선택을 바꾸면 공통 범위를 다시 계산한다. 상수·음수·매우 큰 수에서도 표시 가능한 축 범위를 만든다.
- 시각화 숫자는 JavaScript 배정밀도로 표현한다. 이 모델에서 원본 CSV를 다시 만들지 않으며 기존 다운로드는 원본 bytes를 계속 보존한다. 상분율을 백분율로 변환하지 않는다.
- Y열당 유효점이 2,000개를 넘으면 record 순서의 bucket별 첫 점·마지막 점·Y 최솟값·최댓값을 남긴다. 전체 데이터에서 계산한 공통 축 범위는 유지하며, 각 선에서 결측 구간을 가로질러 잇지 않는다. 유효/제외 record 수와 표시점 축약 여부·개수를 그래프 아래에 Y열별로 명시한다. 축을 바꾸면 Worker의 전체 수치 데이터에서 다시 계산한다.

## 책임과 데이터 모델

| 경로 | 책임 |
| --- | --- |
| `IntegratedChartsButton.tsx`, `IntegratedChartsDialog.tsx` | Job 진입점, 범위/축 선택과 상태 표현, responsive dialog |
| `useIntegratedCharts.ts` | 목록·범위·축 선택, 캐시 복원·무효화, snapshot 복구, 요청/Worker 수명, 늦은 결과 폐기 |
| `IntegratedChartCache.ts` | 완료 범위별 Worker·헤더 통계·마지막 그래프 모델 소유, LRU 용량 제한과 자원 해제 |
| `IntegratedChartSession.ts` | Worker 메시지 request ID, 응답 Promise, timeout·dispose |
| `integratedChart.worker.ts` | CSV 읽기와 전체 수치 데이터 소유, 그래프 모델 계산 |
| `parseIntegratedCsv.ts` | CSV record/헤더 검증, 요청 timestep metadata 부착과 여러 응답 누적 |
| `integratedChartModel.ts` | 공통 X·Y축 범위, 열별 색상·결측 구간, 표시점 축약과 SVG 좌표 계산 |
| `IntegratedLineChart.tsx` | viewport 상태, 범례·컨트롤·plot과 기존 chart frame 조립 |
| `IntegratedChartControls.tsx` | 축별 배율 슬라이더와 현재값, 확대·축소·보기 초기화 UI |
| `IntegratedChartPlot.tsx` | 단일 SVG의 여러 선·clip·축·커서 표시, 선/점 hover와 키보드 탐색·툴팁 조립 |
| `integratedChartHover.ts` | 최근접 선/점 탐색·clip·원본/보간 hover view model과 수치 표시 |
| `IntegratedChartTooltip.tsx` | 계열별 X/Y값 카드·원본/보간 구분, plot 내부 툴팁 배치 |
| `useIntegratedPlotNavigation.ts` | wheel·Space modifier·pointer capture·터치/마우스 드래그와 종료·listener 수명 |
| `useIntegratedChartViewport.ts` | 원본/확대창의 배율·중심 공유와 그래프 교체 시 초기화 |
| `integratedChartViewport.ts` | 배율·이동 제약, 표시점 재투영, 축 눈금·가시성·wheel/drag delta 계산 |
| `IntegratedChartTypes.ts` | 내부 데이터·view model과 작업 예산 |

위 파일은 `components/simulation/viewer/integrated/`에 있다. Workbench의 `VisualizationContextPanel`이 `resultSelectorProps.selectedJobId`를 기준으로 그래프 진입점을 한 번만 소유한다. Result 유무·기본 그리드·실제 VTK 렌더 상태와 관계없이 같은 위치에서 mount를 유지한다. `Simulation2Page`의 Result 대기용 다운로드 영역에는 그래프를 넣지 않는다. 외부 도구 레이아웃을 쓰는 `VtkResultViewer`도 그래프를 중복 생성하지 않으며, 독립적인 inline viewer에서만 Job 기준 진입점을 제공한다. UI에서 endpoint/token/CSV 해석을 직접 다루지 않는다.

`IntegratedColumn`은 index, 원본 name, numericCount와 missingCount를 가진다. Worker의 `IntegratedTable`은 열별 숫자 배열, rowCount와 **record별 timesteps 배열**을 별도로 보유하고 main thread에는 헤더 통계와 Y열당 최대 2,000개 표시점을 가진 계열 view model만 보낸다. `IntegratedChartSession.append`는 단일 timestep CSV와 요청 timestep을 전달한다. View model은 X/Y label·domain·tick, 색, record index와 segment ID가 있는 표시점, 결측 구간을 구별한 SVG path, 유효/제외 개수와 축약 여부를 가진다. 동일 계산에서 반환된 모든 계열은 같은 X/Y domain·tick을 공유한다. PFM 공개 DTO와 혼용하지 않는다.

## 상태와 복구

| 상태 | 의미 |
| --- | --- |
| `idle` | 창을 열기 전/닫힌 상태 |
| `loadingCatalog` | 실제 timestep/snapshot 목록 조회 |
| `ready` | 범위를 선택해 CSV를 불러올 수 있음 |
| `loadingData` | 선택한 timestep별 CSV 순차 수신·Worker 누적 |
| `plotting` | 선택 축의 그래프 계산 |
| `shown` | 그래프 표시 또는 Y열 미선택 안내 |
| `error` | API·CSV·계산 실패, 명시적인 재시도 가능 |
| `cancelled` | 사용자 취소로 진행 요청·미완료 수치 데이터와 표시 중인 그래프 해제. 완료 캐시는 유지 |

선택 Job 변경·선택 해제, 로그아웃/세션 변경과 그래프 소유 컴포넌트 unmount는 요청을 abort하고 완료 캐시를 포함한 모든 Worker를 종료한다. Workbench 그래프의 ownerKey는 Job ID이며 VTK Result·field·pane·timestep·렌더 상태를 포함하지 않는다. 같은 Job의 첫 Result 도착, 기본 그리드에서 실제 파일로 전환, Result 갱신·필드/선택 pane 변경은 열린 창·진행 요청·Worker·캐시를 유지한다. 창 닫기·범위 변경·취소는 화면의 이전 그래프와 미완료 요청/Worker를 폐기하되 완료 캐시는 유지한다. 빠른 축 변경이나 닫기 전 계산의 늦은 결과는 request generation으로 무시한다. 상태와 데이터는 브라우저 저장소나 서버에 영속하지 않는다.

Snapshot expired/changed는 누적 중인 데이터를 폐기하고 해당 목록을 다시 조회한 뒤 남아 있는 양 경계를 복원한다. 범위를 확인한 뒤 사용자가 데이터를 다시 불러와야 하며 새 snapshot의 CSV를 자동으로 가져오지 않는다. 빈 목록은 범위 실행을 비활성화한다. 어느 timestep에서든 CSV 오류·범위 오류·부분 수신·파싱 실패가 나면 나머지 조회를 중단하고 부분 그래프를 생성하지 않는다. 전체 다운로드나 추정 열 이름으로 우회하지 않는다.

## 완료 범위 메모리 캐시

- 캐시는 `useIntegratedCharts` 인스턴스의 현재 Job·로그인 세션에 귀속한다. 호출부는 기본 ownerKey인 Job ID를 사용한다. 키는 `snapshotId + from + to`이며 양 경계가 정확히 일치해야 한다. 다른 범위를 부분 추출하거나 서로 다른 snapshot의 timestep 데이터를 합치지 않는다.
- 항목은 전체 범위가 파싱된 Worker, `IntegratedTableInfo`, 수신 byte 합계와 마지막 X/Y 선택의 그래프 view model이다. CSV Blob을 별도로 보관하지 않으며 수치 원본은 기존 Worker에 둔다. 다시 열 때 마지막 범위와 X/Y 선택을 복원한다. Y열 전체 해제도 유지한다.
- 같은 범위·축의 재열기는 목록 API, CSV API, Worker 생성·파싱·그래프 재계산을 모두 생략한다. 이미 불러온 범위를 다시 선택한 뒤 **데이터 불러오기**를 눌러도 캐시를 사용한다. 축이 달라졌다면 보관된 전체 수치 데이터로 그래프만 다시 계산한다.
- 캐시는 최대 **3개 범위**, 합산 **64 MiB 수신 bytes**, **2,000,000 CSV data cell**로 제한한다. 최근 사용한 범위를 우선 보관하고 초과 시 가장 오래 사용하지 않은 항목의 Worker와 모델을 해제한다. 이는 실제 JS heap bytes의 상한이 아니며 record별 timestep metadata·표시점·Worker 런타임 비용은 별도로 존재한다. 캐시 미적중 시 새 범위를 처리하는 Worker 하나가 일시적으로 추가될 수 있고 기존 단일 작업 예산을 적용한다.
- **목록 새로고침**은 완료 캐시를 전부 해제하고 최신 목록/snapshot을 조회한다. 서버가 같은 snapshotId를 반환해도 이전 범위를 재사용하지 않는다. 범위 확인 후 데이터 불러오기를 눌러야 새 CSV를 읽는다. 창 안에 재사용 및 최신 데이터 갱신 방법을 안내한다.
- 서버 snapshot TTL은 새 CSV 요청의 유효기간이다. 이미 완전히 내려받은 범위는 TTL 이후에도 같은 과거 데이터로 복원하며 최신 값으로 간주하지 않는다. 미보관 범위를 만료 snapshot으로 읽으려 하면 기존 목록 갱신·사용자 재확인 절차를 따른다. 서버에서 snapshot expired/changed 오류를 수신하면 캐시도 비운다.
- 실패·취소·부분 수신 데이터는 저장하지 않는다. 현재 그래프 계산에 실패한 Worker는 캐시에서도 해제하고 재다운로드할 수 있게 한다. 인증 세션 교체·삭제 시 닫힌 창의 캐시까지 즉시 지우며 늦은 응답이 다시 저장되지 못한다. 정상 access token 갱신은 기존 auth epoch 정책을 따른다.
- Desktop·Mobile에 같은 캐시 정책을 적용한다. 그래프 창을 닫았다 다시 여는 동안 유지하며 페이지 새로고침·화면 컴포넌트 unmount에는 유지하지 않는다. IndexedDB/localStorage/HTTP 응답 캐시를 추가하지 않고 기존 `private, no-store` 전송 계약을 유지한다. 배율·이동·hover는 캐시 대상이 아니며 창을 다시 열면 기본 보기로 시작한다.

## 예산과 반응형

- 그래프 CSV **누적 수신 한도**는 64 MiB다. 요청마다 남은 예산을 API adapter에 전달해 Content-Length를 본문 수신 전에 검사한다. 반복 헤더 bytes도 예산에 포함한다. 기존 파일 다운로드 기본 한도는 256 MiB다.
- Worker는 최대 512열, 200,000 record, 총 2,000,000 data cell을 읽는다. 초과하면 작은 timestep 범위를 요청하는 오류를 표시한다.
- 파싱/그래프 Worker 요청은 최대 60초이며 timeout/취소 시 Worker와 대기 Promise를 정리한다. HTTP의 기존 헤더/본문 idle/전체 timeout 계약은 유지한다.
- 캐시가 없는 범위는 선택한 실제 timestep 개수만큼 CSV 요청이 발생한다. 순차 조회와 진행 상황/취소를 제공하며 축 변경은 추가 요청 없이 누적 데이터를 재사용한다. Snapshot TTL은 연장하지 않으며 만료 후 최신 snapshot을 섞지 않는다.
- Dialog는 최대 폭 960px, viewport 각 방향 24px 여유와 내부 본문 스크롤을 사용한다. 640px 미만에서 범위/축 컨트롤을 1열로 배치하고 44px 터치 높이를 유지한다. 겹쳐 그린 그래프는 화면 폭에 맞추고 범례는 자동 줄바꿈한다. Y열 메뉴와 확대 창은 fullscreen viewer의 root에 portal된다.
