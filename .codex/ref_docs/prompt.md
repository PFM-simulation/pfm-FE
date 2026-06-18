현재 PFM 시뮬레이션 페이지의 UI/UX를 재설계한다.

목표:
기존 CMSL 연구실 사이트의 밝은 배경, 흰색 카드, 연한 회색 라인, 파란색 포인트 색상은 유지하되, 현재처럼 카드가 세로로 나열되는 페이지형 UI가 아니라 연구자가 실험을 다루는 “워크벤치/툴” 느낌의 레이아웃으로 변경한다.

주의: 기능 재작성보다 레이아웃 리팩터링이 목적이다. 기존 API, 기존 데이터 흐름, 기존 시뮬레이션 실행 로직은 최대한 유지하고, 화면 배치와 컴포넌트 구조만 변경한다.

주의:
- 완전한 VSCode 클론처럼 만들지 않는다.
- 다크 테마로 바꾸지 않는다.
- 하단 상태줄, UTF-8, branch 표시 같은 어설픈 IDE 흉내 요소는 만들지 않는다.
- 하단 패널/터미널/상태바는 제거한다.
- 기존 CMSL 사이트 헤더, 상단 네비게이션, 밝은 색감, CMSL blue 계열 포인트는 유지한다.
- 기존 API 호출, 시뮬레이션 실행, 결과 조회, VTK.js 시각화 기능은 깨뜨리지 않는다.
- 우선 구조와 UI 리팩터링 중심으로 진행하고, 데이터가 부족한 부분은 기존 응답 구조를 최대한 활용하거나 안전한 fallback/mock 상태를 둔다.

원하는 최종 레이아웃:
화면은 크게 3영역으로 구성한다.

1. 좌측 사이드 패널
2. 중앙 핵심 작업 패널
3. 우측 컨텍스트 보조 패널

상단:
- 기존 CMSL 헤더/네비게이션은 유지한다.
- 헤더 아래에 워크벤치 툴바를 둔다.
- 툴바에는 현재 워크스페이스명, 새로고침, 버그 리포트, 실행 버튼 정도만 둔다.
- 너무 복잡한 메뉴바나 VSCode식 Activity Bar는 만들지 않는다.

좌측 사이드 패널 요구사항:
- 좌측 패널은 “채팅 세션과 시뮬레이션 리스트를 보는 사이드 패널” 역할을 한다.
- 데이터 구조는 다음 계층을 가진다.

  Chat Session
    └ Simulation
        ├ Job 1
        ├ Job 2
        └ Job 3 ...

- 채팅 1개는 정확히 1개의 simulation을 가진다는 전제로 UI를 설계한다.
- 하나의 simulation은 여러 개의 job을 가질 수 있다.
- 이 구조를 폴더 트리처럼 접었다 펼칠 수 있게 만든다.
- 각 row에는 아이콘, 이름, 상태 badge, 시간/짧은 메타정보를 보여준다.
- 상태 예시:
  - chat: 최근 대화 시간
  - simulation: 완료 / 실행중 / 실패 / 대기
  - job: queued / running / done / failed
- 현재 선택된 채팅/시뮬레이션/job은 파란색 연한 배경으로 highlight한다.
- 좌측에는 검색 input도 둔다.
- 기존 시뮬레이션 목록이 있다면 그것을 이 트리 구조로 매핑한다.
- 아직 job 목록 API가 불완전하면 UI 구조는 만들어두고, 가능한 데이터만 보여주며 없는 값은 안전하게 빈 배열 처리한다.

중앙 핵심 작업 패널 요구사항:
중앙은 탭 기반으로 만든다. 탭은 딱 3개만 둔다.

1. 채팅창
2. 시각화
3. Result Explorer

각 탭은 같은 중앙 영역 안에서 전환된다.
현재 선택된 탭에 따라 우측 컨텍스트 패널 내용도 바뀌어야 한다.

중앙 - 채팅창 탭:
- 기존 시뮬레이션 요청 채팅 UI를 이 탭 안으로 옮긴다.
- 채팅 메시지는 기존 기능을 유지한다.
- 상단에는 현재 chat/session 요약을 작게 보여준다.
  예:
  - 연결된 simulation id
  - job 개수
  - 현재 상태
  - input file 존재 여부
- 하단에는 입력창과 전송 버튼을 둔다.
- 채팅 탭에서 시뮬레이션 실행, 파라미터 보완, 결과 생성 이후 시각화 탭으로 이동할 수 있어야 한다.

중앙 - 시각화 탭:
- 기존 VTK.js 시각화 영역을 이 탭 안으로 옮긴다.
- 시각화 영역은 가능한 한 중앙에서 넓게 보여준다.
- 기존 필드 선택, 타임스텝 이동, 재생/정지, 카메라/fit/capture 류 기능이 있다면 유지한다.
- 시각화 탭 자체에는 핵심 viewer와 최소한의 상단 viewer toolbar만 둔다.
- 컬러맵, range, probe, profile, graph, export 같은 상세 도구는 우측 컨텍스트 패널로 이동한다.

중앙 - Result Explorer 탭:
- 기존 Result Explorer 기능을 이 탭 안으로 옮긴다.
- result summary, field catalog, 파일 조회, timestep 필터, field 필터, page/size 필터 등을 제공한다.
- 결과 파일 테이블을 보여준다.
- 선택한 결과 파일을 시각화 탭으로 열 수 있어야 한다.
- 필드 카탈로그 조회 기능이 있으면 유지한다.

우측 컨텍스트 보조 패널 요구사항:
우측 패널은 중앙에서 선택된 탭에 따라 내용이 바뀌는 기능 보조 패널이다.

1. 중앙 탭이 “채팅창”일 때:
- 현재 생성된 파라미터 요약을 보여준다.
  예:
  - material.base
  - solute
  - cooling_rate
  - grid
  - spacing
  - mpi
  - interface_width
- 시뮬레이션에 사용된 input file 값을 보여준다.
- 버튼:
  - 시뮬레이션 실행
  - 파라미터 수정
  - input 파일 다운로드/복사
  - 시각화 탭으로 이동
  - Result Explorer 탭으로 이동

2. 중앙 탭이 “시각화”일 때:
- field 선택
- colormap 선택
- min/max range 조정
- current/global/applied range 표시
- probe/profile/stats/graph/export 같은 분석 도구
- 간단한 그래프 영역 또는 placeholder
- 현재 timestep, point count, loaded cache 정보

3. 중앙 탭이 “Result Explorer”일 때:
- result summary
- field catalog
- selected file details
- result actions
  - 선택 파일 열기
  - 시각화로 전달
  - 결과 패키지 다운로드
  - catalog 새로고침

디자인 방향:
- 밝은 배경 유지.
- 색상은 white, #f7f9fc 계열, 연한 border, CMSL blue 계열 포인트를 사용한다.
- 좌측/우측 패널은 너무 카드처럼 둥둥 뜨게 하지 말고, 툴 패널처럼 화면에 붙은 느낌으로 만든다.
- 중앙 작업 영역은 탭 기반으로 명확하게 구분한다.
- 카드형 요소는 내부 정보 묶음에만 제한적으로 사용한다.
- 전체적으로 “연구실 웹사이트 안에 들어간 시뮬레이션 IDE/분석툴” 느낌을 목표로 한다.

구현 방식:
- 현재 프로젝트 구조를 먼저 파악한다.
- 기존 simulation 관련 페이지, ResultWorkspace, VtkResultViewer, Result Explorer 관련 컴포넌트를 찾아서 재사용 가능한 부분은 재사용한다.
- 큰 컴포넌트 하나에 모든 코드를 몰아넣지 말고 다음 정도로 분리한다.

  components/simulation/workbench/PfmWorkbenchLayout.tsx
  components/simulation/workbench/SimulationTreeSidebar.tsx
  components/simulation/workbench/WorkbenchTabs.tsx
  components/simulation/workbench/ChatWorkbenchView.tsx
  components/simulation/workbench/VisualizationWorkbenchView.tsx
  components/simulation/workbench/ResultExplorerWorkbenchView.tsx
  components/simulation/workbench/ContextPanel.tsx
  components/simulation/workbench/ChatContextPanel.tsx
  components/simulation/workbench/VisualizationContextPanel.tsx
  components/simulation/workbench/ResultContextPanel.tsx

- 실제 프로젝트의 기존 네이밍/폴더 구조가 다르면 그 구조에 맞춰 자연스럽게 배치한다.
- 상태 관리는 우선 React state로 충분하면 React state를 사용한다.
- activeTab 상태는 "chat" | "visualization" | "resultExplorer" 정도로 관리한다.
- activeTab에 따라 중앙 view와 우측 context panel이 함께 바뀌게 한다.
- 선택된 chat/session/simulation/job 상태도 관리한다.
- 기존 API data shape가 불확실하면 안전한 adapter 함수를 만들어 UI tree model로 변환한다.

권장 타입:
- ChatSessionNode
  - id
  - title
  - updatedAt
  - simulation

- SimulationNode
  - id
  - title
  - status
  - jobs

- JobNode
  - id
  - title
  - status
  - createdAt / updatedAt
  - resultId optional

- WorkbenchTab
  - "chat"
  - "visualization"
  - "resultExplorer"

반응형:
- 화면 폭이 좁으면 우측 context panel은 접을 수 있어야 한다.
- 좌측 sidebar도 접을 수 있어야 한다.
- 모바일 완전 대응까지는 필요 없지만, 최소한 레이아웃이 깨지지 않게 한다.

접근성/사용성:
- 클릭 가능한 트리 row는 button 또는 role/button에 준하게 처리한다.
- active tab은 시각적으로 명확해야 한다.
- 상태 badge는 색상만으로 의미를 전달하지 말고 텍스트도 포함한다.
- 긴 simulation 이름, job 이름은 ellipsis 처리한다.

삭제/정리할 것:
- 기존 페이지에서 아래로 길게 이어지는 카드형 결과 영역은 제거하거나 새 레이아웃 안으로 흡수한다.
- 하단 Output/Problems/Terminal/Loki Logs 패널은 만들지 않는다.
- VSCode식 상태줄은 만들지 않는다.
- UTF-8, branch, line/column 같은 IDE 흉내 요소는 넣지 않는다.
- 다크 테마 스타일은 사용하지 않는다.

완료 기준:
1. PFM 페이지가 좌측 세션 트리 / 중앙 3탭 / 우측 컨텍스트 패널 구조로 바뀐다.
2. 중앙 탭 3개가 정상 전환된다.
3. 중앙 탭 전환 시 우측 패널 내용도 함께 바뀐다.
4. 좌측 트리는 chat → simulation → jobs 구조로 접기/펼치기가 된다.
5. 기존 채팅, 시뮬레이션 실행, 결과 조회, VTK 시각화 기능이 깨지지 않는다.
6. 기존 CMSL 사이트의 밝은 색감과 파란 포인트가 유지된다.
7. 하단 상태줄/하단 패널은 존재하지 않는다.
8. TypeScript 에러, lint 에러, build 에러가 없도록 정리한다.

작업 후:
- 변경한 파일 목록을 요약한다.
- 기존 기능을 어떻게 새 레이아웃에 매핑했는지 설명한다.
- API 데이터가 부족해서 fallback 처리한 부분이 있으면 명시한다.
- 실행/검증한 명령어와 결과를 적는다.