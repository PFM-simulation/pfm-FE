# VTK/PVTK·VTR/PVTR 결과 열기와 저장

모바일 하단 메뉴는 업로드를 포함한 탭 수에 맞춰 한 줄로 배치하며 플로팅 채팅 버튼은 메뉴 위에 둔다.

PC와 모바일의 simulation2 `VTK 업로드` 탭에서 완료된 결과를 열고 물리량·성분·프레임을 선택한다. 파일 선택은 로컬 미리보기다. XML VTR/PVTR는 사용자가 `저장하고 분석하기`를 누르면 계정에 원본을 저장하고 기존 결과 뷰어로 연결한다. 시뮬레이션을 제출하거나 기존 파라미터를 수정하지 않는다. 레거시 VTK/PVTK는 로컬 보기로 유지한다.

## 입력과 표시 계약

- 레거시 `.vtk` ASCII 또는 big-endian BINARY. POLYDATA, UNSTRUCTURED_GRID(셀 타입 1–14), STRUCTURED_POINTS, STRUCTURED_GRID, RECTILINEAR_GRID. XML `.vtr/.pvtr`는 별도 rectilinear parser가 ASCII 배열을 지원한다. `.vtu/.pvd`, appended·압축 XML과 archive는 로컬 미리보기 지원 형식에 포함하지 않는다.
- 레거시 `.pvtk`의 `File version="pvtk-..." / Piece fileName` 구조. 상대 경로와 대소문자를 구분하고, 선택한 로컬 파일로만 해석한다. 조각 누락·중복·외부 URL·경로 이탈·DOCTYPE/ENTITY는 실패로 처리한다. flat 파일 선택에서는 유일한 파일명만 fallback으로 허용한다.
- 파일명 자연 순서로 프레임을 구성한다. PVTK 하나가 병렬 조각을 포함한 한 프레임이다. 메타 파일 없는 VTK 여러 개는 기본적으로 파일별 프레임이며 사용자가 `한 프레임의 조각으로 합치기`를 선택할 수 있다. 파일명 숫자는 물리적 시간으로 간주하지 않는다.
- point/cell SCALARS, VECTORS, NORMALS, TENSORS, TEXTURE_COORDINATES, COLOR_SCALARS와 tuple 수가 일치하는 FIELD 배열을 읽는다. 모든 조각에 association·이름·성분 수가 같은 필드만 선택할 수 있고 제외된 필드는 안내한다. 성분은 원본 순서 1부터 표기하며 단위/성분 이름을 추정하지 않는다.
- 내부 배열은 Float64로 유지한다. BINARY는 float/double과 8/16/32-bit signed/unsigned integer를 지원한다. ASCII 정수는 JavaScript의 정확한 정수 범위를 넘으면 실패한다. 지원하지 않는 자료형/구문, nonfinite 값, 잘못된 tuple/셀/좌표 개수는 부분 성공으로 처리하지 않는다.
- cell field는 원래 셀 ID를 렌더링 면/선/점에 대응시킨다. point field로 보간하지 않는다. 표시 범위는 렌더링하는 성분과 표면 셀의 범위이며 전체 부피 통계나 상분율로 해석하지 않는다.
- 물리적 시간은 association 앞 dataset FIELD의 TIME/TimeValue 단일 숫자가 모든 조각에서 일치할 때만 원본 값으로 표시한다. 시간 단위는 지정하지 않으며 누락·불일치를 구분한다.
- XZ/YZ/XY 격자, 1D 선 및 3D 경계 면을 지원한다. 이 뷰는 표면 geometry 표시이며 volume rendering이나 내부 단면 분석이 아니다.

## 자원·상태 수명

선택은 최대 2048개 파일, 메타 파일 1 MiB, 한 프레임 128 MiB, 총 200만 점·1600만 필드 값으로 제한한다. 실제 기기 메모리에 따라 작은 프레임이 필요할 수 있다. 전체 series를 미리 해석하지 않고 선택 프레임만 Worker에서 해석한다. 새로운 선택·unmount 시 Worker를 종료하고 60초 제한을 적용한다. Worker를 제공하지 않는 환경에서는 같은 parser로 처리한다.

프레임 해석 실패 시 이전 geometry/index/필드를 보존한다. 재생은 렌더링 완료 후 700 ms 간격으로 다음 프레임을 읽으며 숨김·오류·끝에서 멈춘다. 동일 series에서 카메라와 유효한 성분 선택을 보존한다. 저장 전 파일은 현재 화면 메모리에만 있다. 명시적으로 서버 저장한 XML 결과는 소유권이 확인된 기존 결과 목록·분석·비교·저장 상태를 통해 다시 연다. 업로드는 `imported` Job과 `sourceType=uploaded`로 구분하며 실제 실행 시각·입력 파라미터·단위·상 의미를 만들어내지 않는다.

## 검증

`npm test -- tests/LocalVtkFiles.test.tsx tests/LocalVtkSeries.test.tsx tests/LocalVtkUploadState.test.tsx tests/WorkbenchVtkUploadTab.test.tsx`

검증 대상은 알려진 scalar/vector/cell 값, tetrahedron→4면의 cell ID 대응, XY/XZ/YZ, 혼합 polydata 셀 순서, 원본 시간·double 정밀도, malformed 데이터, PVTK 경로 정합성, 프레임 정렬/명시적 결합, 실패 복구, stale 취소와 렌더 완료 기반 재생이다. 실제 browser 검증은 Worker와 WebGL을 사용하는 PC·모바일 작업 화면에서 수행한다.

형식 근거: [VTK legacy specification](https://docs.vtk.org/en/latest/vtk_file_formats/vtk_legacy_file_format.html), [VTK XML specification](https://docs.vtk.org/en/latest/vtk_file_formats/vtkxml_file_format.html). XML의 PVTU/PVTR 계약을 legacy PVTK로 혼용하지 않는다.

브라우저 재현: `tests/browser/local-vtk-upload.cjs`를 Playwright·Sharp가 있는 Node 환경에서 실행한다. `PFM_TEST_ORIGIN`, `PFM_TEST_AUTH_FILE`(Git 외부 private username/password JSON), `PFM_TEST_ARTIFACTS`, 필요하면 `PFM_BROWSER_EXECUTABLE`을 지정한다. 1440×1000, 390×844, 320×640에서 로그인→업로드, 원본 값, XZ 유색 픽셀, point/cell/벡터 선택, 프레임·재생, PVTK 누락 복구/병렬 조각, 모바일 탭 배치와 채팅 버튼 겹침을 검증한다. 파일 자체는 API로 전송하지 않는다.

## XML 원본 영구 저장 (2026-10-20)

`localVtkXml.ts`는 WholeExtent/PieceExtent·nonuniform 좌표·point/cell·성분·튜플을 검증한다. `xmlbuilder2`의 Worker용 DOM으로 외부 선언/AppendedData 및 8192개 초과 구조 항목을 읽기 전에 거절한다. PVTR의 참조·Extent와 실제 VTR 조각의 이름·위치·성분·자료형이 일치해야 한다. Float64를 유지하며 물리 단위는 추정하지 않는다.

`localVtkImport.ts`가 저장 목록을 구성하고 `useResultImport`가 명시적 저장과 인증 세대·재시도를 소유한다. flat picker로 고른 `part.vtr`의 PVTR 참조가 `parts/part.vtr`이면 multipart filename만 참조 경로에 맞추고 XML 원본 바이트는 그대로 전송한다. 서버 저장 이름은 API와 동일한 영문·숫자·밑줄·마침표·하이픈 상대 경로(총240자, 경로요소200자 이하, 상위 이동 없음)이다. 출력 번호는 프레임 순번이며 초를 뜻하지 않는다.

저장 한도는64프레임, 프레임당32MiB·128파일, 전체256MiB·512파일이다. 계정 보관 한도는 API가2GiB·200결과로 검증한다. 저장에 필요한 대화/빈 Draft Simulation은 기존 생성 API로 연결하며 파라미터를 만들거나 Job 실행 API를 호출하지 않는다. 동일 선택의 재시도는 같은 importId를 사용한다. 계정·세션·파일 선택이 바뀌면 요청을 취소하고 늦은 응답을 버린다.

`lib/api/resultImports.ts`가 인증 multipart를 전송한다. Next beforeFiles rewrite가 기존 대용량 파일 업로드와 같이 multipart 경로를 API로 전달한다. 저장 후 `Simulation2Page`는 세션 연결 정보를 새로 읽어 일반 Job 선택 흐름으로 이동한다. 단독 VTR manifest는 단일 `vtr_piece`를 root로 읽고 합성 PVTR를 만들지 않는다. 여러 VTR이 root 없이 오면 모호한 계약으로 거절한다. `imported`는 terminal이며 Lab 실행·결과 변경 websocket을 시작하지 않는다.

추가 검증: `LocalVtkXml`, `ResultImport`, `StandaloneVtrContent` 테스트와 실제 개발 API를 연결한 PC/모바일 브라우저 검증. 알려진 수치와 참조·인증 경계·재시도·자동 실행 없는 저장을 확인한다. API의 inline binary 수용 범위와 로컬 ASCII 미리보기 범위는 구분한다.

정상 Result 뷰어도 요청된 field 이름을 각 조각에서 정확히 선택한다. point/cell에 같은 이름이 함께 있거나 조각별 association이 달라지면 다른 배열로 대체하지 않고 오류를 표시한다. API의 명시적 physical_time:null은 원본 FieldData로 덮어쓰지 않는다. nonzero/malformed vtkGhostType은 현재 topology 필터가 없는 표시 경로에서 거절하고, zero ghost 배열만 원본처럼 처리한다.

필드 변경 과정에서 마지막 구독자가 manifest 요청을 취소한 직후 같은 경로를 다시 선택할 수 있다. `visualizationManifestRequests`는 중단된 요청을 다시 공유하지 않고 새 foreground 요청을 허용한다. 취소된 background prefetch의 2초 대기와 기존 동시 요청·큐 한도는 유지한다. 이 전환을 `VisualizationResilience` 회귀 테스트로 검증한다.
