# 시각화 분석 workspace

## 컬러바 테두리와 너비 (2026-11-30)

PC 세로형·모바일 가로형 컬러바의 기본 너비를 이전 크기의 66%로 표시한다. PC는
기존 72~112px 대응 폭을 47.52~73.92px로 조정하고 오른쪽 끝 위치를 유지한다.
모바일은 기존 100~260px 대응 폭을 66~171.6px로 조정하고 왼쪽 기준 위치를
유지한다. VTK 컬러바 본체와 조작 프레임에 동일한 layout을 적용하며, 색이
표시되는 막대에만 1px 검정 테두리를 표시한다(2026-12-08 변경). 막대 위치는
`vtkScalarBarLayout.ts`가 VTK의 막대 계산(박스에서 눈금 폭과 제목 높이를 뺀
영역)과 같은 식으로 viewport 비율을 보고한다. VTK가 막대 양 끝에 비워 두는
`segSpace`(세로 1%, 가로 2%)도 빼서 색이 칠해진 구간에만 테두리를 맞추고, 위아래(가로형은
좌우) 흰 여백이 테두리 안에 남지 않게 한다. 제목·눈금 글자는 테두리 밖에
둔다. 테두리는 UI 숨김 상태에서도 유지한다.
컬러맵, 눈금 값, 글자 설정과 범위 계산은 변경하지 않는다.

## 2026-11-24 화면 피드백

분석 카드의 제목·도움말·전원·표시·삭제는 좁은 패널에서도 한 줄로 배치한다. 시간축은 최소 폭을 확보하고 주변 입력 컨트롤이 다음 줄로 이동할 수 있다. 프로파일 바로가기는 동일 분석을 켜고 끄며 좌표와 표시 설정을 유지한다. 화살표는 시작점→끝점의 샘플링 방향이며 농도 기울기를 의미하지 않는다.

물리 길이 스케일바는 마우스·터치·방향키로 이동하며 Home으로 초기화한다. 현재 뷰어의 상대 위치만 보존하고 서버에 저장하지 않는다. PNG도 이동한 표시 위치를 사용하며 단위·카메라 배율에 따른 실제 길이 계산은 유지한다. 세로 컬러바의 눈금은 화면 왼쪽 배치 시 왼쪽, 오른쪽 배치 시 오른쪽에 둔다. 모바일 가로 컬러바는 기존 눈금 배치를 사용한다. 상세 범위·검증은 [피드백 반영 기록](../development/visualization-ui-feedback-20261124.md)을 따른다.

## 범위와 UI

모든 분석 카드 제목 줄에 도움말 아이콘을 제공한다. 역할은 registry 설명, 도구별 사용 순서는 `analysisHelp.ts`를 참조한다. 기존 `VtkToolHelpPreview`로 hover/키보드 focus 시 카드를 열고 body 또는 fullscreen portal로 렌더링하여 사이드바 overflow에 잘리지 않게 한다. 뷰포트 너비·높이에 맞춰 배치하고 긴 내용은 내부 스크롤을 사용한다.

컬러바 제목 배치는 `vtkScalarBarLayout.ts`에서 VTK setter만 사용한다. 읽기 전용 helper의 메서드를 교체하지 않는다. horizontal title 배치와 하단 여백 계산 후 제목 offset만 조정하며, frozen helper 회귀 테스트와 실제 VTK 컬러바 브라우저 fixture로 최초 렌더 오류를 검증한다.

컬러바 설정 버튼은 기본적으로 컬러바 우측 중앙에 배치하여 이동·크기 변경을 따라간다. Desktop 우측 조작 아이콘과 겹치는 배치에서는 컬러바 왼쪽에 표시한다. 필드 제목은 VTK scalar-bar 하단에 회전 없이 가로로 렌더링하며 제목 공간을 확보한다. HTML 제목을 중복 표시하지 않아 UI 숨김과 PNG에서도 VTK 제목이 유지된다.

모든 registry 도구를 최초 표시와 Result 변경 시 각각 한 장씩 기본 배치한다. 카드는 접힌 상태이며 컬러맵·범위만 기본 활성화한다. 다른 도구는 사용자가 활성화해야 계산하므로 초기 추출 결과 중첩과 불필요한 계산/시간 조회를 방지한다. 추가 메뉴는 현재 없는 유형의 분석만 추가하며 이미 있는 유형은 `추가됨`으로 표시하고 비활성화한다. 삭제한 유형은 다시 추가할 수 있다. 본문·입력은 최소 14px, 설명·표는 최소 13px이며 시뮬레이션 글꼴/크기 토큰을 따른다. 네이티브 입력 스타일은 신규 분석 컨트롤에 한정하여 기존 컬러 입력·슬라이더·공용 버튼을 덮어쓰지 않는다.

새 페이지 없이 기존 우측 뷰어 도구 영역을 사용한다. 단일 도구를 교체하던 select/tab 대신 `+ 분석 추가`, 검색 가능한 카테고리 메뉴, 독립된 분석 카드 목록을 표시한다. 메뉴는 `min(340px, 40dvh)` 내부 스크롤을 사용하며 페이지 전체 스크롤을 만들지 않는다. 기존 색상 토큰, dark/light 테마, 그래프 확대 Dialog와 PNG 기능을 재사용한다.

뷰어 내부 분석 카드의 메뉴와 캔버스 바로가기는 `analysisRegistry.ts` 한 곳의 이름·아이콘·카테고리·설명·기본 설정을 참조한다. 카테고리는 표현/표시, 공간 분석, 정량 분석, 필드 연산, 구조 분석, 시간 분석, 출력이다. 최근 사용은 현재 viewer 메모리에 최대 5개 유지하며 추가 메뉴와 같은 중복 제한을 적용한다. PC에서 접히는 분석 바로가기에는 프로브·Slice·Threshold·Contour와 계면 두께 분석을 표시하고, 프로파일은 카메라 조작 버튼 옆에 별도 진입점 하나만 표시한다. 분석 바로가기는 이미 있는 유형은 `열기`, 없는 유형은 `추가`로 안내한다. 기존 카드는 설정을 보존한 채 활성화하고 펼쳐 포커스하며, 없는 카드만 새로 만든다. `pfm-open-analysis` 이벤트는 해당 workbench 안에서만 우측 패널을 연다. 기존 분석 단축키에도 같은 유일성 규칙을 적용하며 통계/시간 기본 단축키는 새 Statistics/Time Plot을 사용한다. 나머지 도구는 캔버스 바로가기에 표시하지 않고 사이드바에서 접근한다.

카드 제목은 아이콘·도구명만 표시하며 field는 제목에서 제외한다. 펼침/접힘, 활성화, 표시/숨김, 초기화, 삭제를 제공한다. 숨김은 결과 표시만 억제하고 활성 해제는 새 계산을 중지한다. 펼침 상태는 계산 여부와 무관하다. 삭제 아이콘은 hover/focus 시 강조하며 touch에서는 항상 표시한다. 설명은 메뉴 title·설명과 카드 안내로 제공한다. 현재 포인터 입력을 받을 카드만 `focusedId`로 구별한다.

## 계면 두께 분석 바로가기

PC에서는 렌치 메뉴의 Contour 다음에 두 평행선 사이의 양방향 화살표 아이콘을 표시한다. 마우스를 올리거나 키보드로 포커스하면 공통 툴팁이 버튼의 오른쪽 끝에 맞춰 `계면 두께 분석`을 표시한다. `data-ui-tooltip-align="end"`가 있는 버튼에서만 이 정렬을 사용하며 기존 툴팁 설정과 지연 시간을 따른다. 모바일은 같은 도구 모음에 44×44px 두께 아이콘만 표시하며 한 번 탭하면 열린다. 모바일 동작은 PC의 접힘 설정과 독립적이다.

결과 전체를 대상으로 하는 이 도구는 분석 카드 목록에 추가하지 않는다. 현재 결과 ID로 [서버 분석](../api/interface-thickness.md) 창을 열고 사용자가 분석 시작 또는 다시 분석을 눌러야 계산한다. 업로드 결과, 재생 전용 뷰어 및 뷰어 UI 숨김 상태에서는 바로가기를 표시하지 않는다.

## 책임 분리

캔버스의 `pfm-open-analysis` 요청은 같은 워크벤치의 우측 패널과 접혀 있던 뷰어 도구 section을 함께 연다. 펼쳐진 다음 포커스된 카드가 보이도록 스크롤하며, 이미 선택된 카드를 다시 여는 경우에도 적용한다. 다른 워크벤치의 disclosure에는 영향을 주지 않는다.

우측 캔버스 아이콘을 표시하는 Desktop에서는 오른쪽 절반에 놓인 컬러바의 설정 버튼을 컬러바 왼쪽에 배치해 추가 아이콘과 겹치지 않게 한다. 컬러바를 왼쪽으로 옮기면 설정 버튼은 오른쪽에 표시하며 컬러바의 값·크기·위치는 유지한다.

Desktop 시각화 캔버스 우측의 회전·화면 이동 등 카메라 조작 버튼 바로 옆에 라인 프로파일 아이콘을 표시한다. 접히는 분석 바로가기의 프로파일 항목은 제거해 같은 진입점이 두 번 보이지 않게 한다. 분석 바로가기를 접어도 프로파일 아이콘은 유지하며 viewer UI 숨김과 `showAnalysisShortcuts=false`에서는 함께 숨긴다. 클릭하면 기존 프로파일 카드를 활성화·표시·펼침 상태로 바꾸고 같은 인스펙터를 연다. 선택 좌표와 해상도, 선분 설정은 보존하며 삭제한 카드만 다시 생성한다. 아이콘은 접근 가능한 이름, 활성 상태, 키보드 포커스와 시작점 `1`·끝점 `2` 사용 안내를 제공한다. 기존 인스펙터와 나머지 분석 아이콘 4개는 유지한다.

Mobile에서도 우측 카메라 조작 버튼 옆에 같은 라인 프로파일 진입점을 제공하며 터치 영역은 44×44px이다. 모바일의 접히는 분석 바로가기 숨김은 유지한다. 선택하면 같은 우측 drawer의 프로파일을 열고, 기존 두 번 탭 방식으로 시작점·끝점을 지정한다는 안내를 표시한다. PC·모바일 모두 별도 분석 인스턴스나 계산 코드를 만들지 않는다.

2026-11-15 검증: `AnalysisWorkspace.test.tsx`의 14개 테스트에서 프로파일 진입점 1개, 접히는 분석 버튼 4개, 기존 카드 열기를 확인했다. 변경 파일 ESLint와 전체 TypeScript 검사도 통과했다. 실제 PC·모바일 브라우저 화면 검증은 수행하지 않았다.

추가된 카드 목록도 registry의 카테고리 순서(표현/표시, 공간 분석, 정량 분석, 필드 연산, 구조 분석, 시간 분석, 출력)로 그룹화한다. 각 그룹에는 이름과 도구 개수를 표시하고 빈 그룹은 생략한다. 같은 그룹 안에서는 인스턴스 순서를 유지하며 그룹화가 개별 설정·접힘·표시 상태를 변경하지 않는다.

카드별 접기/펼치기·결과 표시/숨김과 별도로 목록 상단에서 모두 펼치기·모두 접기·모두 표시·모두 숨기기를 제공한다. 일괄 표시 조작은 collapsed/visible만 변경하며 활성화 여부·설정·결과는 보존한다. 활성 상태는 제목 줄의 전원 토글(aria-pressed, 상태 툴팁), 표시 상태는 눈 토글로 표현한다. 별도 상태 행과 본문의 중복 활성화 체크박스는 두지 않는다.

- `analysisTypes.ts`: `AnalysisType`, `AnalysisInstance`, `AnalysisConfig`, `AnalysisSource`, `AnalysisResult`, geometry/outcome 계약.
- `analysisRegistry.ts`: 도구 catalog와 기본값. 새 도구의 메뉴/검색/바로가기 노출은 여기서 관리한다. 실제 계산과 설정 UI 추가는 각각 compute/controls 모듈에서 구현한다.
- `useAnalysisWorkspace.ts`: 인스턴스 추가/수정/삭제/초기화, 입력 포커스, Worker lifecycle, timestep 결과 식별, Time Plot 기록.
- `AnalysisWorkspace.tsx`, `AnalysisControls.tsx`, `AnalysisResults.tsx`, CSS Module: 공통 카드/메뉴/입력/결과 표현.
- `analysis.worker.ts`, `analysisCompute.ts`: 로드된 field 데이터의 계산과 제한된 결과 cache. API/인증/렌더러를 참조하지 않는다.
- `analysisTopology.ts`, `analysisContour.ts`: 실제 격자 인덱스·좌표 기반 공간 계산.
- `useAnalysisActors.ts`: 카드별 VTK actor/mapper/polydata/lookup table의 생성·해제. 기본 renderer의 lookup table은 공유하거나 삭제하지 않는다.
- `analysisExport.ts`: 브라우저 CSV/JSON 저장, spreadsheet formula prefix 방어. 그래프 PNG/확대는 기존 `AnalysisChartFrame`을 사용한다.
- `VtkResultViewer`: 기존 로딩·카메라·필드·타임라인을 유지하고 분석 controller, actor hook과 기존 도구 UI slot을 조립한다.

## 인스턴스 상태와 갱신

인스턴스는 `id`, `type`, `field`, `enabled`, `visible`, `collapsed`, `source`, `config`를 보유한다. 결과/error는 id별 `AnalysisOutcomes`로 분리한다. 모든 분석은 viewer별 `type`을 유일성 기준으로 삼는다. field·설정·활성화·표시 여부가 달라도 같은 유형을 중복 생성하지 않는다. `useAnalysisWorkspace.add`의 함수형 상태 갱신에서도 현재 목록을 검사하여 연속 호출에 의한 중복을 차단한다. 이 규칙은 Desktop·Mobile 공통이며 삭제 후 재추가와 서로 다른 유형의 동시 사용은 허용한다.

`source`는 `{kind: original}` 또는 `{kind: analysis, instanceId}`를 표현한다. 현재 실행은 original만 허용하고 결과 연결 입력은 명시적으로 거절한다. node graph UI는 없다. Calculator/Gradient 결과는 이름 있는 field로 같은 worker batch의 후속 분석에서 사용할 수 있다. 생산자는 원본 field만 입력받아 순환 참조를 차단한다. 출력 이름 중복, 없는 field, 잘못된 범위·수식은 카드 안에 오류로 표시하고 이전 결과를 남기지 않는다.

Result identity 변경 시 기본 카드 목록을 복원하고 결과·Time Plot 기록을 비운다. timestep/model 변경 시 설정과 프로브의 물리 좌표를 유지하고 새 모델에 대해 계산한다. 원본 field 선택을 바꾸어 기존 카드의 field가 로드되지 않았다면 자동으로 다른 field로 바꾸지 않고 재선택 안내를 표시한다. 데이터 로드 전에 만든 카드의 빈 field만 최초 로드된 기본 field로 초기화한다. 분석 데이터/설정은 localStorage나 서버에 저장하지 않는다.

## 구현된 도구

| 도구 | 동작 / 정확도 범위 |
| --- | --- |
| 컬러맵 / 범위 | 기존 팔레트·전달함수·auto/current/cached/manual 범위를 재사용. 기본 화면에 하나씩 적용하는 공용 singleton. 숨김/비활성 시 기본 팔레트/자동 범위로 표시하고 설정은 보존 |
| 프로브 | 복수 좌표 보관. 포커스한 카드에 캔버스 클릭 좌표를 저장하고 timestep마다 가장 가까운 로드 포인트/셀 중심 값 표시. 기존 커서·hover preview 유지 |
| Slice | X/Y/Z와 숫자·slider 좌표. 가장 가까운 격자층을 포인트로 추출. 단일층 축은 제한. 연속 평면 보간 단면은 아님 |
| Threshold | 선택 field의 inclusive min/max로 포인트/셀 중심 추출. 숫자·slider와 현재 field 범위 제공 |
| Contour / Iso-surface | 최대 8개 등치값. 2D marching triangles, 3D marching tetrahedra 선형 보간. cell 데이터는 셀 중심 사이 보간이며 정확한 원본 cell face 경계는 아님 |
| Histogram | 1~256 bins, inclusive min/max filter, count, SVG hover bin range/count, CSV/JSON 및 그래프 확대/PNG |
| Statistics | finite count/invalid count, min/max/mean/median, 모집단 표준편차·분산, 선형 보간 25/75 percentile, sum |
| Integrate | 전체 로드 domain의 sum/average와 물리 좌표 가중 integral을 구분. cell: 실제 경계폭의 곱, point: tensor-product 사다리꼴 구적. 단위는 field × 좌표단위^차원. 샘플링·누락·무효값이 있으면 integral 미제공 |
| Calculator | 기존 제한형 AST parser 재사용. `+ - * /`, 괄호, `sqrt/abs/log/exp`, 최대 512자. `eval`/`Function`/JS 실행 없음. 출력 이름 지정 및 다른 새 분석에서 field로 선택 |
| Gradient | 실제 좌표 간 차분. 내부 중앙차분, 경계 단측차분. 크기 또는 X/Y/Z 성분을 파생 field로 제공. 단일층 축 성분은 0 |
| Connectivity | threshold 범위 안의 face-adjacent 연결 영역. id/count·크기순 목록과 region ID 선택 강조. 대각선 연결 없음. 샘플링 격자는 거절 |
| Time Plot | 활성 카드가 있는 동안 방문한 최근 100개 timestep의 mean/min/max. 추가 I/O 없음. 임의 probe의 시계열과 미방문 캐시 탐색은 미지원 |
| Export | 새 카드별 의미 있는 표의 CSV/JSON. type/field/timestep/config/source 등 JSON metadata 포함. 기존 PNG·scalar/probe/profile CSV 유지 |

기존 프로파일(해상도·선분 스타일·다중 계열), ROI/다중 계열 통계, 시간/질량 분석, Export는 `AnalysisLegacyContent` slot으로 보존한다. 기존 state가 기본 viewer에 연결된 도구는 singleton이다. 프로파일은 다른 카드를 선택해도 확정 선분을 유지하고 입력만 포커스한 카드에서 받는다. 기존 고급 시간 분석은 명시적인 범위 로딩 기능을 그대로 유지하므로 새 Time Plot의 무-I/O 계약과 구분한다.

## 렌더와 색상

도트가 있는 그래프는 공통 `AnalysisChartFrame`에서 `도트 표시: 켜짐/꺼짐` 버튼을 제공한다. 기본은 켜짐이며 프로파일·단일/다중 계열·시간/질량·Time Plot·Integrated CSV 그래프에 적용한다. 각 그래프의 비영속 UI 상태로 관리하며 원래 그래프와 확대창이 값을 공유하고 PNG에도 현재 표시를 반영한다. 끄면 데이터점과 hover 원형 표시를 숨기며 선·값·기존 툴팁 계산은 유지한다. 점이 하나뿐인 계열은 끄면 선이 없으므로 점도 보이지 않는다. 막대형 Histogram에는 도트 버튼을 제공하지 않는다. Desktop·Mobile에 같은 기능을 제공하며 터치 버튼은 최소 44px 높이, 확대창 헤더는 줄바꿈을 지원한다.

새 공간 결과는 독립 actor로 동시에 렌더한다. 활성·표시 중인 Slice/Threshold/Connectivity/Calculator/Gradient 결과가 있으면 기본 원본 actor를 숨겨 추출 범위 밖 데이터가 보이지 않게 한다. 모든 추출 결과를 숨기거나 삭제하면 원본 actor가 복귀한다. Contour/Probe는 기본 화면 위에 겹친다. 빈 정상 추출 결과와 오류는 구분한다.

각 actor는 자신의 field 범위를 사용하며 기본 field에 대한 분석은 기본 화면의 표시 범위도 따른다. 컬러바는 여전히 기본 화면 field를 나타낸다. 서로 다른 field의 actor를 함께 볼 때 공통 컬러바로 모두 해석하지 않도록 패널에 안내한다. Calculator/Gradient는 분석 actor와 분석 field 목록에 추가되며 서버 field 목록/기본 viewer field 선택지를 변경하지 않는다.

## 성능과 제한

새 무거운 계산은 전용 Web Worker에서 실행한다. 모델당 복사본을 한 번 전달하며 원본 ArrayBuffer는 detach하지 않는다. 활성 계산이 없으면 worker를 만들지 않는다. 모델 변경/분석 비활성화 시 worker를 종료하고 request identity로 지연 응답을 버린다. 입력 변경은 120ms debounce하고 펼침·표시 변경은 계산 signature에 포함하지 않는다. worker cache는 현재 모델에서 type/field/config/파생 입력 key 기준이며 개수를 활성 분석 수에 비례해 제한한다.

모든 새 분석은 현재 `VtkRectilinearPointCloud` 기준이다. geometry optimization으로 줄인 모델이면 샘플/원본 개수와 근사임을 표시한다. Gradient/Contour도 이 격자 기준이다. 원본 전체 정확도가 필요하면 뷰어 설정에서 원본 해상도를 사용해야 한다. Connectivity와 Integral은 샘플링 결과를 정확한 원본 값으로 제시하지 않는다. 여러 대형 actor/파생 배열, CSV/JSON 직렬화에는 여전히 메모리 비용이 있다. 이 단계는 전체 raw payload의 독립 분석 저장소나 서버 계산을 도입하지 않는다.

후속 개선은 결과-source 연결, cell surface 기반 Threshold, 보간 Slice, 프로브 Time Plot·캐시 이력 조회, actor별 컬러바, legacy singleton state의 추가 분리, 대용량 결과의 transferable/budget 기반 cache를 우선한다.

## Probe 상별 국소 분율 — 데이터 연결 대기

Probe 결과 모델·Worker 계산·Desktop/Mobile 공통 표현과 CSV/JSON 직렬화는 상별 국소 분율을 지원한다. `useAnalysisWorkspace`의 네 번째 인자는 확인된 `ProbePhaseSource[]`이며, `phaseId`, `phaseName`, exact `fieldName`/`arrayName` 대응과 ready 모델 또는 조회 상태를 전달한다. 이 계약은 프론트 내부 분석 입력이며 새 backend DTO가 아니다.

현재 `VtkResultViewer`는 이 인자를 공급하지 않는다. 저장소의 backend 참고 명세는 필드 목록/VTK 전송을 정의하지만 상별 국소 분율 배열과 상 이름의 대응을 정의하지 않는다. 따라서 운영 연결과 추가 field 조회는 미완료이며, 현재 Probe에는 `상별 분율을 확인할 수 없습니다.`를 표시한다. 합성 fixture의 LIQUID/FCC 매핑은 제품의 필드 매핑으로 사용하지 않는다. 실제 배열/성분 의미가 확인되어야 전용 hook/adapter의 데이터 연결을 완료할 수 있다. 현재 API 호출, 캐시, VTK 파서는 변경하지 않았다.

확인된 source가 전달되면 기존 Probe의 최근접 포인트/셀 중심 위치에 대해 원본 grid index와 물리 좌표가 일치하는 tuple을 찾는다. 배열 순서가 다른 piece는 위치로 대응하고 PointData/CellData를 혼용하지 않는다. 각 상은 원본 유한 숫자를 분율로 표시하며 백분율, 공간 평균, 합계 정규화 또는 임의 phase 추론은 적용하지 않는다. 0~1 밖 유한 값은 원값과 범위 안내를 함께 표시하고 비유한 값은 null이다. 기본 Probe 좌표/field 값과 geometry는 유지한다.

`AnalysisResult.phaseFractions`는 Probe에만 존재하는 optional 목록이다. 각 행은 식별/출처, nullable `value`, `ready|loading|error|unavailable|missing-array|incompatible-grid|invalid-value` 상태를 가진다. CSV는 기존 열 뒤에 `phase.{phaseId}.name/fraction/status`를 추가하며 JSON은 같은 typed 목록을 보존한다. source 갱신은 기본 model Worker를 재생성하지 않고 Probe cache revision을 변경한다. 결과 게시 시 model·계산 signature·source identity를 함께 검사하며 source 제거 시 이전 값을 폐기한다.

`tests/ProbePhaseFractions.test.tsx`는 2/3상, 위치별 0/1, 누락·비정상값, piece 순서 변경, 데이터 위치 불일치, 백분율 없는 표시와 export, 늦은 Worker 응답 및 source 제거를 검증한다. 브라우저 fixture는 실제 Worker와 공통 Probe 카드의 합성 상분율을 1366×768 및 390×700에서 검증한다. 실제 서버 데이터/상 이름 매핑과 운영 모바일 canvas tap부터 API 조회까지의 통합 검증은 아직 수행하지 않았다.

## 검증

기존 `tests/AnalysisWorkspace.test.tsx`와 `tests/browser/analysis-workspace.cjs`에는 수치 fixture, 검색, field/timestep, Worker/VTK actor와 카드 조작 시나리오가 있다. 2026-09-14 도트 토글·유형별 유일성 변경에서 테스트와 브라우저 자동화는 실행하거나 수정하지 않았다. 기존 중복 생성 기대값의 조정과 Desktop·Mobile의 도트 토글·확대창·PNG·삭제 후 재추가 확인은 개발자 QA 범위다.

## 범위 파일 저장 (2026-09-12)

Production 카드의 CSV/JSON은 공통 범위 다운로드 창으로 연결한다. 다운로드 계산은 기존 방문 기록과 화면 Worker를 변경하지 않는 별도 Worker에서 수행하며, 미방문 timestep도 실제 catalog에서 읽는다. 새 JSON serializer는 기존 단일 결과 serializer가 생략하던 geometry/derived typed arrays를 명시적인 배열로 보존한다. CSV는 가변 길이 구조를 series/path/value로 담는다. 고정된 Probe 좌표, Profile 양끝, ROI/config와 정확도 제한은 [다운로드 문서](sidebar-download-plan.md)를 따른다. 상별 분율의 미확정 production source 연결은 이 변경에 포함되지 않는다.
