# 로컬 VTK/PVTK 결과 열기

모바일 하단 메뉴는 업로드를 포함한 탭 수에 맞춰 한 줄로 배치하며 플로팅 채팅 버튼은 메뉴 위에 둔다.

PC와 모바일의 simulation2 `VTK 업로드` 탭에서 완료된 결과를 열고 물리량·성분·프레임을 선택한다. 시뮬레이션 제출이나 API 파일 전송은 하지 않는다. 이 단계의 업로드는 브라우저 로컬 열기이며 원본 저장·복원과 분석 API 연결은 별도 기능이다.

## 입력과 표시 계약

- 레거시 `.vtk` ASCII 또는 big-endian BINARY. POLYDATA, UNSTRUCTURED_GRID(셀 타입 1–14), STRUCTURED_POINTS, STRUCTURED_GRID, RECTILINEAR_GRID. XML `.vtr/.pvtr/.vtu/.pvd`나 압축 archive는 이 경로의 지원 형식이 아니다.
- 레거시 `.pvtk`의 `File version="pvtk-..." / Piece fileName` 구조. 상대 경로와 대소문자를 구분하고, 선택한 로컬 파일로만 해석한다. 조각 누락·중복·외부 URL·경로 이탈·DOCTYPE/ENTITY는 실패로 처리한다. flat 파일 선택에서는 유일한 파일명만 fallback으로 허용한다.
- 파일명 자연 순서로 프레임을 구성한다. PVTK 하나가 병렬 조각을 포함한 한 프레임이다. 메타 파일 없는 VTK 여러 개는 기본적으로 파일별 프레임이며 사용자가 `한 프레임의 조각으로 합치기`를 선택할 수 있다. 파일명 숫자는 물리적 시간으로 간주하지 않는다.
- point/cell SCALARS, VECTORS, NORMALS, TENSORS, TEXTURE_COORDINATES, COLOR_SCALARS와 tuple 수가 일치하는 FIELD 배열을 읽는다. 모든 조각에 association·이름·성분 수가 같은 필드만 선택할 수 있고 제외된 필드는 안내한다. 성분은 원본 순서 1부터 표기하며 단위/성분 이름을 추정하지 않는다.
- 내부 배열은 Float64로 유지한다. BINARY는 float/double과 8/16/32-bit signed/unsigned integer를 지원한다. ASCII 정수는 JavaScript의 정확한 정수 범위를 넘으면 실패한다. 지원하지 않는 자료형/구문, nonfinite 값, 잘못된 tuple/셀/좌표 개수는 부분 성공으로 처리하지 않는다.
- cell field는 원래 셀 ID를 렌더링 면/선/점에 대응시킨다. point field로 보간하지 않는다. 표시 범위는 렌더링하는 성분과 표면 셀의 범위이며 전체 부피 통계나 상분율로 해석하지 않는다.
- 물리적 시간은 association 앞 dataset FIELD의 TIME/TimeValue 단일 숫자가 모든 조각에서 일치할 때만 원본 값으로 표시한다. 시간 단위는 지정하지 않으며 누락·불일치를 구분한다.
- XZ/YZ/XY 격자, 1D 선 및 3D 경계 면을 지원한다. 이 뷰는 표면 geometry 표시이며 volume rendering이나 내부 단면 분석이 아니다.

## 자원·상태 수명

선택은 최대 2048개 파일, 메타 파일 1 MiB, 한 프레임 128 MiB, 총 200만 점·1600만 필드 값으로 제한한다. 실제 기기 메모리에 따라 작은 프레임이 필요할 수 있다. 전체 series를 미리 해석하지 않고 선택 프레임만 Worker에서 해석한다. 새로운 선택·unmount 시 Worker를 종료하고 60초 제한을 적용한다. Worker를 제공하지 않는 환경에서는 같은 parser로 처리한다.

프레임 해석 실패 시 이전 geometry/index/필드를 보존한다. 재생은 렌더링 완료 후 700 ms 간격으로 다음 프레임을 읽으며 숨김·오류·끝에서 멈춘다. 동일 series에서 카메라와 유효한 성분 선택을 보존한다. 파일은 현재 열린 화면의 메모리에만 있고 새로고침·로그아웃 시 다시 선택해야 한다.

## 검증

`npm test -- tests/LocalVtkFiles.test.tsx tests/LocalVtkSeries.test.tsx tests/LocalVtkUploadState.test.tsx tests/WorkbenchVtkUploadTab.test.tsx`

검증 대상은 알려진 scalar/vector/cell 값, tetrahedron→4면의 cell ID 대응, XY/XZ/YZ, 혼합 polydata 셀 순서, 원본 시간·double 정밀도, malformed 데이터, PVTK 경로 정합성, 프레임 정렬/명시적 결합, 실패 복구, stale 취소와 렌더 완료 기반 재생이다. 실제 browser 검증은 Worker와 WebGL을 사용하는 PC·모바일 작업 화면에서 수행한다.

형식 근거: [VTK legacy specification](https://docs.vtk.org/en/latest/vtk_file_formats/vtk_legacy_file_format.html), [VTK XML specification](https://docs.vtk.org/en/latest/vtk_file_formats/vtkxml_file_format.html). XML의 PVTU/PVTR 계약을 legacy PVTK로 혼용하지 않는다.

브라우저 재현: `tests/browser/local-vtk-upload.cjs`를 Playwright·Sharp가 있는 Node 환경에서 실행한다. `PFM_TEST_ORIGIN`, `PFM_TEST_AUTH_FILE`(Git 외부 private username/password JSON), `PFM_TEST_ARTIFACTS`, 필요하면 `PFM_BROWSER_EXECUTABLE`을 지정한다. 1440×1000, 390×844, 320×640에서 로그인→업로드, 원본 값, XZ 유색 픽셀, point/cell/벡터 선택, 프레임·재생, PVTK 누락 복구/병렬 조각, 모바일 탭 배치와 채팅 버튼 겹침을 검증한다. 파일 자체는 API로 전송하지 않는다.
