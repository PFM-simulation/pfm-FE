# pfm-FE 주요 기능 흐름

## Solver 입력과 결과 코드 버전 흐름 — 2026-12-15

PC·모바일은 동일한 dictionary/template DTO로 RNG 필드를 표시하고 null·literal을 저장/preview에 그대로 전달한다. 새 실험 게시글은 기존 코드 버전 칸을 필수로 확인한다. 버전 파일 선택 → 로컬 파싱 → 내용 확인 → 적용 → 기존 values API 저장 → 상세 코드 버전 탭 표시 순서다. 폴더 선택은 버전 기록을 첨부에서 제외하고 빈 칸에만 반영한다. 읽기 중 저장·닫기를 막고 오류·기존 값 충돌 시 초안을 보존한다. 일반 피드백·기존 글 수정의 필수 조건은 유지한다. [상세](../operations/solver-contract-20261215.md).

## 자동 입력 미리보기의 결정적 실패

PC·모바일 공용 `Simulation2Page`의 자동 미리보기 → `lib/api/simulations.ts` → `requestAutomaticInputPreview` → 기존 인증 API client 순서다. 같은 요청이 진행 중이면 공유하고 422는 입력 수정 또는 명시적 refresh revision 변경 전까지 재전송하지 않는다. 원래 ApiError의 필드별 안내는 유지한다. 인증 session 변경 시 보관 요청을 제거하고 SSR·일시 장애·정상 응답은 cache하지 않는다. 명시적인 저장/실행 준비 경로의 preview는 options 없이 호출해 기존 검증을 유지한다.

## 수동 실험 게시판 흐름

실험 게시판 열기 → 별도 실험 목록 조회 → 새 이슈 → 서버 표준 필드 준비 → 제목·내용·선택 파일 등록 → 모달 안에서 상세·댓글 확인 순서다. 등록 이후 페이지를 이동하지 않는다. 파일은 사용자가 선택할 때만 업로드한다. 오류는 기존 ApiErrorNotice와 편집 상태 유지 규칙을 따른다.

## Paper-Collecting-AI 메뉴 이동 (2026-11-20)

PC에서는 PFM Tools 드롭다운, 모바일에서는 탐색 메뉴의 PFM Tools를 펼친 뒤
Lab 다음의 `Paper-Collecting-AI` 버튼을 선택한다. 메뉴를 닫고 현재 탭에서
`https://paper-collecting-ai-nine.vercel.app/`로 이동한다. 로그인 여부와 표시 언어에
관계없이 동일하게 제공하며, 외부 사이트 로딩과 오류 표시는 브라우저가 처리한다.

## 사이트 공통 이미지 (0.6.3)

공개 CMS 원본을 개발 도구로 조회 → 표시 크기별 WebP와 원본별 manifest 생성 → FE와 함께 배포 →
공통 이미지 컴포넌트/본문 reader/canvas에서 검증된 후보 선택 → 오류 시 원본 복귀.
CMS 저장·원본 다운로드는 파생 경로를 사용하지 않는다. 사용자 비공개 첨부와 실시간 렌더 결과는
정적 자산 생성 대상에 포함하지 않는다. [상세 계약](public-image-thumbnails.md)을 따른다.

## 홈 논문 이미지 로드 (2026-11-16)

CMS 응답 → 기존 이미지 URL 해석 → 전체 origin/asset URL의 정적 manifest 매칭 → 브라우저의
srcset/sizes 선택 → public WebP 표시. 미등록 이미지는 원래 CMS 경로를 사용한다.
정적 이미지 로딩 실패 시 hook이 srcset을 제거하고 원본을 사용한다. 팝업의 현재 이미지는 우선 로드하고
본문 이미지는 lazy 로드한다. 관리자 저장 계약과 논문 선택·링크·닫기 상태는 기존 흐름을 따른다.

## 논문 분석 자료 → 채팅 입력 검토 (2026-11-15)

기존 시뮬레이션 채팅에서 기준 자료를 펼치면 세션 자료를 조회한다. JSON 가져오기 → 원문 수치·단위·위치 검토 → 조건 하나와 사용할 값 명시 선택 → 다음 메시지 전송 순서다. 전송 직전 상세 조회로 해시/조건/claim 연결을 확인하고, 실패하면 채팅 POST를 보내지 않는다. 접수 후 선택은 해제되고 후속 상분율 질문은 일반 채팅으로 전송한다. 답변의 `researchEvidence` receipt가 있을 때만 읽기 전용 근거 조회 항목을 표시한다. [상세 흐름·오류·복원](research-inputs.md).

## PC·모바일 로컬 VTK 열기 (2026-10-18)

1. `VTK 업로드` 탭에서 파일·폴더를 선택한다. PVTK가 있으면 메타 파일별로 프레임을 만들고 경로·조각 수·누락·중복을 검증한다. raw VTK는 기본적으로 파일별 프레임이며 사용자가 명시하면 한 프레임의 조각으로 결합한다.
2. 선택한 프레임의 조각만 Worker에서 순서대로 읽는다. 새로운 선택은 이전 Worker를 종료한다. 읽기에 실패하면 이전 geometry와 프레임 정보가 유지된다.
3. 모든 조각에 공통인 point/cell 필드와 성분을 선택한다. cell 값은 원래 셀 ID를 통해 표시 면에 대응시키며 point 값으로 변환하지 않는다. 빠진 필드는 안내한다. 시간은 dataset FIELD의 TIME/TimeValue가 모든 조각에서 일치할 때만 표시한다.
4. 이전/다음·슬라이더·재생을 제공한다. 재생은 렌더링 완료 후 다음 프레임으로 이동하며 탭을 떠나면 멈춘다. 같은 series에서는 카메라와 가능한 벡터 성분을 유지한다.
5. 탭을 떠나면 GPU 장면을 해제한다. 파일/geometry는 열린 화면 메모리에서만 보존하며 새로고침 후에는 다시 선택한다. XML은 명시적 `저장하고 분석하기`로 원본 저장 후 세션을 다시 읽어 기존 결과·분석·비교 화면으로 이동한다. 빈 대화는 파라미터 없는 Draft 컨테이너만 생성한다. 파일 선택·저장으로 솔버를 실행하지 않는다. [상세 계약](local-vtk-import.md)을 참조한다.

## Lab Meeting 폴더와 파일 (2026-10-12)

PC(768px 이상)에서는 OS 파일 탐색기의 파일 한 개를 현재 열린 폴더의 파일 목록 영역에 끌어 놓아 업로드할 수 있다. 안내에 대상 폴더 이름을 표시하며 드래그 진입 시 영역을 강조한다. 하위 폴더 카드 위에 놓아도 대상은 안내된 현재 폴더다. 최상위 폴더 목록·영역 밖·작업 진행 중 드롭은 업로드하지 않으며 로컬 파일로 브라우저가 이동하는 기본 동작을 막는다. 폴더 자체 또는 여러 파일은 전체를 거절하고 한 파일씩 놓도록 안내한다. 빈 파일 검증과 서버 오류 처리는 파일 선택 업로드와 같고 FE의 파일 크기 상한은 없다. 실패 시 자동 재업로드하지 않는다. 업로드 중 폴더를 바꾸면 업로드 대상은 최초 폴더로 유지하고 완료 후 다른 폴더의 목록을 덮어쓰지 않는다. 모바일은 기존 파일 선택 업로드를 사용한다.

- Actor: 이메일 인증을 마친 PFM 사용자. Entry point: PC·모바일 PFM Tools 메뉴의 Lab 또는 `/lab-meeting` 직접 진입.
- Lab 메뉴는 로그인 전에도 표시된다. 메뉴 선택이나 직접 진입 시 인증되지 않은 사용자는 기존 `ProtectedPfmRoute`가 로그인으로 돌려보낸다. 권한과 파일 접근은 API 서버가 다시 검증한다.
1. FE가 빈 폴더를 포함한 폴더 페이지를 조회한다. 사용자는 이름만 입력해 폴더를 생성한다. 성공하면 생성된 폴더 내부로 진입한다.
2. 선택한 폴더의 `폴더 삭제`와 `파일 업로드` 사이에 있는 `현재 디렉토리에 폴더 추가`를 누르면 기존 폴더 생성 대화상자가 열린다. 생성 시 해당 폴더의 `folderId`를 `parentFolderId`로 보내고 새 폴더 내부로 진입한다. 폴더 안에서는 하위 폴더를 보여 주고 `folder_id`로 파일 전체 페이지를 조회한다. 파일이 없으면 빈 상태를 표시한다. PC·모바일 모두 확장자 제한 없이 원본을 선택하며 FE는 빈 파일을 전송 전에 거절하고 파일 크기 상한은 두지 않는다. 서버·인프라에서 반환한 실패는 기존 오류 처리로 알린다. PDF·PPTX·HWP·HWPX의 미리보기는 서버 previewAvailable에 따라 제공하며 미지원·변환 실패 파일은 다운로드만 제공한다. 업로드 성공 후 목록을 다시 읽는다.
3. `새 창에서 보기`는 PC·모바일 모두 별도 창/탭의 `/lab-meeting/preview/{fileId}`를 연다. 같은 origin의 초기 빈 창은 브라우저의 기존 세션 복사 동작을 사용하고, opener를 분리한 뒤 보호된 페이지로 이동한다. 팝업 차단은 목록에서 안내한다. 새 페이지는 인증된 `/preview`에서 PDF Blob을 받아 PDF.js로 한 페이지씩 화면에 맞춘다. 네 방향키와 PageUp/PageDown/Home/End, 모바일 좌우 스와이프를 유지한다. 헤더는 자동으로 숨고 마우스 이동·터치·키보드 포커스로 다시 나타난다. 브라우저 전체 화면은 새 창의 `전체 화면` 버튼으로 진입한다. 닫기는 새 창만 닫고 직접 진입하여 닫을 수 없는 탭은 폴더 화면으로 이동한다. 원래 목록의 폴더 선택·스크롤은 유지된다. 각 미리보기는 별도 Blob을 소유하며 페이지 종료·파일/계정 전환 시 폐기하고 늦은 응답은 버린다. 다운로드는 기존 인증된 `/content` 원본을 사용한다. 상세: [별도 발표 창](lab-meeting-preview-window.md).
4. 목록·업로드·미리보기·다운로드 실패는 해당 화면에 표시한다. 자동 재업로드는 하지 않는다. 로그아웃 시 보호 화면은 사라지고 인증된 요청은 기존 API client의 세션 경계를 따른다.
5. `/api/v1/auth/me`의 `role`이 `admin`인 관리자는 PC·모바일에서 파일 또는 폴더 삭제를 선택하고 영구 삭제 경고를 확인한다. 파일 삭제 성공 후 파일 목록을 다시 읽는다. 폴더 삭제 성공 후 선택을 해제하고 폴더 목록에서 제거한다. 실패 시 대화상자를 유지하고 서버 오류를 표시한다. 폴더 삭제는 내부 파일 전체를 포함한다. API 서버는 별도로 관리자 권한을 검증한다.
6. 파일의 이동 손잡이를 PC에서는 마우스, 모바일에서는 터치로 끌면 사용 가능한 폴더 목록이 열린다. 기존 폴더 카드 또는 목록의 다른 폴더 위에서 놓으면 `PATCH /api/v1/lab-meetings/files/{fileId}`로 대상 `folderId`를 한 번 보낸다. 이동 손잡이를 키보드로 활성화하면 같은 대상 목록에서 폴더를 선택할 수 있다. 폴더 외부에서 놓거나 포인터가 취소되면 저장하지 않는다. 진행 중에는 중복 이동을 막고 성공 후 현재 보이는 원본 또는 대상 폴더 목록을 다시 읽는다. 실패하면 현재 목록을 유지하고 오류를 표시한다. 원본·미리보기·파일 ID는 유지된다.
- Persistence: 폴더와 파일은 PFM API 서버 MySQL이 소유한다. FE는 현재 화면 선택과 PDF Blob만 메모리에 둔다. 모바일에서는 폴더 카드를 한 열로 배치하고 파일 작업 버튼을 줄바꿈하여 동일 기능을 제공한다.

## 피드백 이슈 탐색 (2026-10-12)

연구자/관리자는 Workbench·실험 대시보드의 피드백 action이나 기존 route에서 안내 modal 없이 이슈 화면에
진입한다. PC·모바일의 피드백 action은 현재 화면 안의 게시판 모달을 연다. 닫으면 기존 작업 화면을 유지한다. PC·모바일 모두 접근 가능한 form과 row의 전체 페이지를 읽어 한 이슈 목록을 연다.
Open/Closed 버튼은 서버 row의 `status`에 따라 목록을 전환한다. `emergency_error`는 Open에 속하며 모든 일반 글보다 먼저 붉게 표시한다. 새 글에서 긴급 버튼을 선택하면 POST 성공 후 생성된 row의 상태를 PATCH하고, PATCH가 실패하면 같은 글의 상태만 다시 시도한다. 관리자·연구자의 종료·재개 동작은
`PATCH /feedback-forms/{formId}/rows/{rowId}/status`에 저장하고 목록을 다시 조회한다. 새 이슈 동작에서 공통 `연구 피드백` form이
없으면 기존 `POST /feedback-forms`로 만든다. 기존 글의 수정·삭제·댓글·첨부에는 원래
form ID와 서버 권한을 사용한다. 폴더·게시판 관리 UI와 자동 Job 종료 안내는 제거한다. [상세 계약](../api/feedback-forms.md).
목록에서 상세를 열면 같은 URL의 브라우저 방문 기록을 한 단계 추가한다. 브라우저 뒤로가기와
상세의 상단 뒤로가기와 `목록으로` 버튼은 현재 Open/Closed 목록으로 돌아가며, 앞으로가기는 상세를 다시 연다.
목록의 상단 뒤로가기는 기존 워크스페이스 이동을 유지한다.
상태 변경 버튼은 목록 행과 상세 제목 오른쪽에 있고 모바일에서도 버튼 문구를 표시한다.

## 시각화 수동 갱신 (2026-09-30)

사이트 상단 새로고침과 viewer의 메타데이터 새로고침은 `visualizationRefresh.ts`를 통해
현재 Result의 필드 discovery와 모든 mounted pane의 timestep catalog를 함께 갱신한다.
중복 클릭은 진행 중 작업을 공유하며 다른 Result에는 전달하지 않는다. HTTP는 기존 adapter를 사용한다.
필드는 기존 summary가 있어도 live `/fields`를 읽고, timestep은 기존 개수와 같거나 0이어도
파일 목록을 끝까지 재조회한다. 명시적 갱신은 이전 진행 중 조회가 끝난 뒤 fresh read를 수행한다.
완전한 파일 목록을 얻은 후에만 label 목록·개수를 확정하며, 실패하면 기존 화면을 유지하고
각 owner의 오류 상태를 표시한다. 유효한 선택 field·timestep은 보존한다.
탭 복귀도 실제 label을 재확인한다. 모바일·데스크톱 공통이며 브라우저 페이지 reload는 필요 없다.
이 변경은 모든 정상 content를 무조건 다시 다운로드하는 기능은 아니다.

검증: `VisualizationRefresh`, `VisualizationCatalogRefresh`, `VtkIncrementalCatalog`,
`DirectVisualizationPreparation`, `FailedResultVisualization` 회귀 테스트와
`node tests/browser/visualization-refresh.cjs` 로컬 HTTP/실제 viewer 버튼 검증.

## Lab 일시 장애의 갱신 흐름 (2026-09-21)

상태 WS 신호 → 기존 single-flight 병합 → Job 전용 cooldown 확인 → events(sync:true) →
detail(sync:false) 순서로 읽는다. 실패 후 5초/Retry-After 대기 중 신호는 한 번으로 모으며,
복구도 실패하면 자동 HTTP 갱신을 멈추고 상태 다시 확인 버튼을 제공한다. 정상 WS와 CSV 등
다른 기능은 유지한다. 조회 성공 시각·갱신 오류는 실행 상태와 분리된다.
시각화 content는 소비자 대기와 manifest/chunk의 전체 180초 제한을 적용한다. 재시도/409 재조립은
제한 시간을 초기화하지 않는다. 결과·field·timestep 변경 시 이전 actor를 분리한다.
상세 정책은 [시각화 복원력](visualization-resilience.md)을 따른다.

## CSV timestep 간격 (2026-09-21)

활성 빌드 플래그가 있는 PC·모바일 창에서 hook이 그룹별 간격 문자열·검증·선택 수를 관리한다.
요청 시 설정을 고정하고 picker 전에 전체 파일을 검증한다. CSV만 실제 label 조건으로 선택하며
Integrated는 단일 범위 GET, 분석 CSV는 선택 frame 조회·Worker 계산으로 이어진다. Blob·순차
writer·ZIP의 선택과 파일명은 동일하다. 비CSV는 원래 범위를 사용한다. 실패 시 간격 1이나
전체 범위로 재시도하지 않는다. [상세 흐름](sidebar-download-plan.md)을 따른다.

## PC Job 호버 시각화 미리보기

워크스페이스 Job 행에 마우스를 300ms 올리면 해당 Job의 DB 저장 PNG 한 장은
`GET /jobs/{jobId}/visualization-preview`, 실제 구조화 입력 파라미터는
`GET /jobs/{jobId}/input-payload`로 병렬 조회한다.
가장 최근에 사용자가 본 프레임을 표시하며 최대 timestep 탐색이나 VTK 원본 다운로드는 하지 않는다.
파라미터 panel은 historical input을 current dictionary identity로 변환한 non-null 실제 값과 alloy,
TDB, dictionary version, 미매핑 이름을 표시하고 시각화 응답의 `temporary_static` 템플릿은 사용하지 않는다.
PC 팝업은 화면 안에서 높이를 고정하고 왼쪽 PNG 전체를 가용 영역에 맞춘다. 파라미터가 많으면 오른쪽 목록만
독립적으로 스크롤하며 이미지와 팝업 우측 상단의 복사 버튼은 제자리에 둔다.
이미지와 파라미터의 loading·empty·error는 독립적이므로 한쪽 실패가 다른 쪽 성공 결과를 숨기지 않는다.
미리보기는 body 또는 fullscreen element에 portal로 렌더링한다. Job 행과 portal 사이의 좁은 이동 영역 및 portal 안에서 값을 선택·복사할 때 유지한다. 두 영역을 모두 벗어난 뒤 450ms, Job 행 선택·Escape·전체 화면 전환·인증 변경 시
두 요청을 취소하고 늦은 응답을 폐기한다. 모바일에서는 호버를 열지 않는다.
실제 뷰어의 표시 이미지 저장은 모바일·데스크톱에 모두 적용한다. 자세한 흐름은 아래 마지막 표시 PNG 절을 따른다.

## 실행 Job 입력 원문 미리보기

### 워크스페이스에서 Job 열기

- Desktop·Mobile 모두 Job 클릭 즉시 실행 탭으로 전환하고 workspace overlay/drawer를 닫는다. 같은 session의 Job을 다시 클릭해도 전환·닫기가 동작한다.
- 다른 session의 Job이면 기존 session 복원 흐름을 먼저 수행한다. `useWorkspaceJobNavigation`은 요청 session·Simulation과 일치하는 Job snapshot이 준비된 뒤 해당 Job을 공통 실행 selector에 전달한다. 연속 클릭 시 마지막 요청만 적용하며, 그 전에는 기본 Job의 결과를 자동으로 열지 않는다.
- 선택 후 기존 실행 탭 로더가 해당 Job의 최신 Result를 연다. Result가 아직 없으면 선택을 버리지 않고 대기 화면을 표시한다. authoritative 목록에 Job이 없으면 사용자에게 알리고 임의의 Job으로 요청을 대체하지 않는다.
- 실행에서 열어 둔 Job은 기존 파란 행 디자인으로 표시하고 다른 탭에서도 표시를 유지한다. 최초 기본·모니터링 Job은 열기 전까지 강조하지 않으며 열린 Job이 없거나 session이 변경되면 강조를 제거한다.
- 검증: `tests/WorkspaceJobNavigation.test.tsx`, `node tests/browser/responsive-workbench.cjs all workspace-jobs`. Browser harness는 실제 tree·layout·tab·선택 hook과 fixture Job stage를 사용한다.

### 입력 원문 조회

1. Desktop 실행 우측 sidebar는 진행과정 → Job 선택 → 독립 `AA_PFM_Input Preview` → 뷰어 도구 순서다. Mobile은 기존 상단 Job 선택 Sheet를 유지하며, 같은 선택을 사용하는 미리보기 section을 우측 drawer의 진행과정 다음·뷰어 도구 이전에 둔다.
2. 열린 미리보기는 Result 유무와 무관하게 선택 Job의 준비 상태를 확인한다. 현재 화면의 신규 제출은 개별 제출 시도의 201과 동일 Job의 비어 있지 않은 `labJobId`를 기다린다. 기존 Job은 현재 WS snapshot 또는 `GET /api/v1/jobs/{jobId}?sync=false`로 식별자를 확인한다. 그 뒤 공개 Job ID로 `/input`을 조회하며 실행 상태만으로 차단하지 않는다. 파라미터 preview, JSON `inputFile`, `/input-payload`로 실제 파일을 대체하지 않는다.
3. 식별자 없음과 `/input`의 `409 LAB_JOB_ID_REQUIRED`는 준비 안내로 표시한다. 기존 WS 갱신을 우선 사용하고 상세 조회를 1·2·4·8·8초 간격, 최대 5회 재시도한다. 진행 중 요청을 포함한 총 한도는 30초이며 이벤트·반복 409로 초기화하지 않는다. 종료 Job에 식별자가 없거나 한도가 끝나면 자동 요청을 중단한다. 다른 409, 파일 없음 404, 권한·인증·통신 오류는 각각 구분한다. 수동 `다시 확인`은 조회만 재시작하고 생성 POST는 재전송하지 않는다.
4. Desktop은 파일명과 최대 320px 코드 본문, Mobile은 간결한 metadata·아이콘 action 및 `min(28dvh,12rem)` 이내의 코드 본문을 제공한다. 긴 줄은 화면에서만 줄바꿈하고 원문은 보존하며, 전체 화면 미리보기와 복사는 같은 원문을 재사용한다. 좁은 320px modal도 제목·본문의 min-content 폭이 화면을 확장하지 않도록 제한한다.
5. Desktop·Mobile 모두 다운로드 아이콘으로 조회된 원문을 서버가 제공한 파일명(`AA_PFM_input.TXT`)의 UTF-8 TXT로 저장한다. 추가 API 호출이나 JSON 직렬화 없이 한글·공백·원래 줄바꿈을 보존한다. 빈 파일도 다운로드하며 미선택·조회 중·실패 상태에서는 버튼을 비활성화한다.
6. Job 변경, 미리보기 접기, 우측 panel/drawer 닫기, 다른 탭 전환, 인증 교체 시 해당 소비자의 요청·타이머·원문·확대 modal을 정리한다. 같은 계정·Job·저장 파일의 활성 소비자는 요청 하나를 공유하며 마지막 소비자가 닫히면 취소한다. 늦은 성공·오류는 새 화면에 적용하지 않는다. 명시적 다운로드 이외에 원문을 영속 저장하거나 로그에 남기지 않는다.

검증: `tests/JobInputPreview.test.tsx`, `tests/JobInputPreviewRace.test.tsx`, `node tests/browser/responsive-workbench.cjs all job-input`. 요청 순서와 인수 결과는 [경합 수정 기록](job-input-preview-race.md)을 따른다. Browser harness는 실제 workbench/sidebar/mobile selector와 preview를 사용하고 외부 API만 로컬 fixture로 대체한다.

전체 화면 미리보기는 `data-ui-dialog-layout="fullscreen"`을 사용해 일반 modal의 추가 padding/scroll 규칙을 제외한다. 좁은 화면에서도 제목과 닫기 버튼은 고정된 header 안에 남고 파일 본문만 스크롤한다.

## 문서 사용법

각 흐름은 actor, 진입점, 사전조건, 단계, validation, empty/error/permission/retry, side effect와 관련 API를 함께 기록한다. Backend DB table은 이 저장소가 소유하지 않으므로 PFM API가 영속성을 담당한다고만 표시한다.

## 1. 애플리케이션 bootstrap과 공개 CMS 조회

Introduction demo는 Desktop/Mobile 모두 음소거 자동 반복 재생한다. 스크롤은 항상 독립적으로
동작하며 카드 간격은 50dvh다. [영상 재생 흐름](public-motion.md#introduction-시뮬레이션-영상의-자동-반복-재생).

Introduction 연구 영역의 CMS 링크 `/research/casting`은 `lib/introductionResearchLinks.ts`에서
실제 공개 route `/research/pfm`으로 보정한다. query/hash는 보존하며 Desktop/Mobile 캔버스의
Learn More와 접근 가능한 연구 목록에 같은 결과를 전달한다. PFM 페이지가 읽는 CMS page key
`research-casting`과 저장된 CMS 콘텐츠는 변경하지 않는다. 다른 연구/외부 링크는 유지한다.

- Actor: 익명 또는 인증 사용자
- Entry point: `/`, `/introduction`, `/people/**`, `/publications`, `/research/**`, `/board/**`
- Preconditions: 없음

### Steps

1. `app/layout.tsx`가 공통 metadata, route-aware Header/Footer와 provider shell을 렌더한다. 로그인 화면과 정확한 `/simulation2` workbench에서는 Header/Footer를 생략한다.
2. `QueryClientProvider`, `AuthSessionProvider`, `LanguageProvider`, `Toaster`가 client context를 제공한다. 사이트 전체의 언어 초기값은 한국어(`ko`)이며 client mount 뒤 유효한 `app-language` 저장값이 있으면 복원한다. 저장값이 없거나 잘못됐거나 storage 접근에 실패하면 한국어를 유지한다. Provider 밖의 선택적 언어 hook도 한국어를 기본값으로 사용한다.
3. route page가 `components/pages/public/**` 또는 `components/pages/board/**`를 조립한다.
4. 동적 CMS 데이터가 필요한 화면은 canonical CMS query key와 `hooks/useCmsQueries.ts`를 통해 `lib/api/cms.ts`의 public helper를 호출한다.
5. browser request는 same-origin `/api/v1/cms/**`로 전송되고 catch-all proxy가 PFM API로 전달한다.
6. 전체 CMS record/asset 목록이 필요한 query는 `cmsStableTraversal.ts`를 통해 모든 page의 `page/size/total`, page별 item 수와 ID 중복을 검증하고 첫 page를 다시 확인한다. 순회 중 목록이 바뀌면 전체 순회를 한 번만 다시 시작하며, 두 번째에도 일관된 snapshot을 만들지 못하면 부분 배열을 게시하지 않는다.
7. CMS record의 generic `data`를 page 경계에서 표시용 model로 좁힌다.
8. `/people/professor`는 `professor` page의 단일 profile을 공통 교수 표현에 전달한다. `/people/emeritus`는 `emeritus.content.profiles[]`를 배열 순서대로 명예교수 전용 wrapper에 전달하며, 교수 항목 중 `experience` 경력만 제외한다.
9. Members는 `position=Researcher`를 Postdoctoral Researcher 다음 group으로 분류하고, Alumni는 `degree=Research Professor` → `Ph.D.` → `M.S.` 순서로 비어 있지 않은 group만 표시한다. `Research Professor`의 한국어 tab/group label은 `연구교수`다.
10. Alumni의 `image_asset_ids[0]`이 있으면 대표 사진을 표시하고, 없으면 별도 빈 이미지 영역 없이 text card를 표시한다.
11. `/`에서 Desktop/Mobile 모두 `active=true` popups 전체 snapshot을 조회한다. 활성 상태·제목·이미지·HTTP(S) 링크가 유효한 record를 생성 시각·ID 역순으로 정렬한다. 기존 publications 목록의 단일 링크/제목 일치 항목이 있으면 저널·연도·초록을 보완한다.
12. 활성 목록을 하나의 [Latest Research 카드](home-research-card.md)로 표시한다. Desktop은 460×540px의 draggable card(가용 높이 안으로 제한), Mobile은 헤더 아래 상단 72px에서 시작하는 별도 layout이다. 이전/다음은 수동 순환하며 이미지/CTA는 기존 링크를 새 탭에서 연다. 일반 닫기는 현재 carousel 목록 ID를 현재 mount에서 숨긴다. 관리자 240px 미리보기는 기존 동작을 유지한다.
13. 숨김 기간 선택은 현재 보이는 목록의 popup ID·revision·만료 시각을 v3 localStorage에 저장한다. 오늘은 다음 로컬 자정, 7일은 7일 뒤 로컬 자정에 만료한다. 새 ID/수정 버전은 숨김과 별개로 노출하며 기존 v1/v2 오늘 숨김도 읽는다.
14. `/`의 hero 배경은 CMS URL을 요청하지 않고 `public/videos/bg1-optimized.mp4`를 Desktop·Mobile 공통 source로 사용한다. route 응답은 73,108-byte WebP poster를 high-priority preload하고 video가 decode되기 전까지 표시한다. MP4는 1280×720 H.264, 30fps, 5초 무음 loop이며 원본 동작을 2배속으로 인코딩한 1,620,105-byte 파일이다.
15. 홈 카드 요약은 CMS HTML을 active document에 삽입하지 않고 `lib/cmsUtils.ts`의 inert `DOMParser`로 text만 추출한다. 따라서 요약에 포함된 `<img>` 원본 asset은 카드 text 계산만으로 요청하지 않는다. Core Capabilities의 화면 밖 이미지는 lazy decode한다.

- Validation: CMS asset URL은 `lib/cmsUtils.ts`가 허용 경계로 정규화한다. CMS HTML text 추출은 active document mutation 없이 동작해야 한다. 전체 목록 수집은 page metadata, exact item 수, 양의 safe-integer unique ID와 confirmation page가 모두 일치하고 100-page client safety cap 안에 있어야 성공한다.
- Empty state: 목록/페이지 데이터가 없으면 각 공개 화면의 empty/fallback content를 표시한다. 명예교수 목록이 비었거나 Member/Alumni에 표시 가능한 canonical record가 없으면 localized empty 안내를 표시하고, 개별 빈 category는 숨긴다.
- Error state: 조회 실패를 loading과 구분하고 기존 static shell을 유지한다. People 화면은 localized 독립 오류 상태를 표시한다. 홈 논문 팝업 조회 실패나 유효 record 부재는 홈 본문을 차단하지 않고 팝업만 생략한다.
- Permission: public CMS read에는 bearer token을 보내지 않는다.
- Retry/recovery: mutable CMS query는 stale time 0과 window-focus revalidation을 사용한다. Pagination consistency mismatch는 adapter 내부에서 한 번만 전체 재순회하고, `CMS_PAGINATION_INCOMPLETE` 뒤에는 bounded 전체 목록 query의 focus/reconnect/remount 자동 순회를 중단해 기존 snapshot을 유지한 채 오류 화면의 명시적 재조회만 제공한다.
- Side effects: website language control 또는 Desktop modal/Mobile 설정 page의 language 선택은 `app-language` localStorage와 `<html lang>`에 즉시 반영한다. 홈 연구 카드의 숨김은 popup ID·revision·만료 시각을 저장하고 Desktop 위치는 별도 key에 저장한다.
- Related API: `GET /api/v1/cms/{resourceName}`, `GET /api/v1/cms/{resourceName}/{contentId}`, `GET /api/v1/cms/pages`, `GET /api/v1/cms/pages/{pageKey}`, CMS asset content
- Persistence: PFM API DB

## 2. 로그인, token refresh, logout

- Actor: PFM 사용자
- Entry point: `/pfm_chat/login`
- Preconditions: 승인된 계정; 보호 기능은 이메일 인증 완료 필요

### Steps

1. 사용자가 login ID와 password를 제출한다. Component는 API dispatch 전에 ref operation을 확보해 같은 render tick의 중복 로그인을 차단한다.
2. `lib/auth.ts`가 `POST /api/v1/auth/login`을 호출한다.
3. 성공 응답의 access/refresh token을 현재 탭 `sessionStorage`에 저장한다.
4. JWT `exp`가 있으면 만료 60초 전 refresh timer를 예약한다.
5. `lib/authRedirect.ts`가 `next` query를 검증해 안전한 내부 경로이면 그 경로로, 아니면 `/simulation2`로 이동한다.
6. 보호 요청은 bearer token을 첨부하고 `X-New-Access-Token`을 수신하면 access token을 교체한다.
7. 401이면 refresh를 single-flight로 실행한 뒤 원 요청을 한 번 재시도한다.
8. `useEmailVerificationFlow`는 이메일 미인증 계정의 코드 발송/확인을 하나의 ref 기반 operation으로 직렬화한다. Dialog를 닫거나 다른 미인증 계정으로 로그인하면 generation과 계정/email identity를 무효화해 이전 success/error/focus/redirect callback이 새 dialog에 반영되지 않게 한다.
9. Logout은 `/simulation2` workbench 상단 명령 영역 또는 session 진입 상태의 logout action에서 시작한다. 진행 중인 인증·HTTP 요청과 WebSocket을 정리하고 refresh token 폐기를 best-effort로 요청한다. 실행 중인 Simulation/Job에는 취소 요청을 보내지 않는다. 인증 요청 성공 여부와 무관하게 local token/refresh timer를 제거한다. 현재 내부 path/query/hash가 안전하면 login `next`에 보존해 재로그인 후 같은 session으로 돌아오고, active Job snapshot이 있으면 새 access token으로 Job monitor를 다시 연결한다.

- Validation: 빈 credential과 form mode별 필수 field는 Login page가 먼저 확인하고 서버가 최종 검증한다.
- Empty state: token이 없으면 login form을 그대로 표시한다.
- Error state: 401 credential 오류, 403 inactive, email verification 필요 등을 구분해 표시한다.
- Permission: refresh/login은 public; logout/me는 bearer 인증.
- Retry/recovery: refresh timeout은 10초, logout revoke는 3초다. 확정된 인증 거부/권한 회수 뒤 보호 route는 guard가 login으로 이동하지만 공개 CMS route는 현재 화면을 유지하고 익명 query로 재검증한다. 일시적 전송/서버 오류는 token을 지우지 않고 30초 간격으로 재시도한다. 이메일 인증 dialog를 닫은 뒤 완료된 이전 요청은 사용자 상태나 이동을 재개하지 않는다.
- Side effects: token pair rotation, timer 예약/해제, 사용자 귀속 Query cache와 draft 정리, 보호 route guard의 이동.
- Related API: login, refresh, logout, me, email verification, password reset, account request
- Persistence: token은 `sessionStorage`; 계정/session은 PFM API DB

## 3. 보호 route와 권한 판정

- Actor: PFM 사용자 또는 관리자
- Entry point: `/simulation2/**`, board edit route, `/cmsl20043`
- Preconditions: route별 조건

### Steps

1. `AuthSessionProvider`가 access token 존재를 확인한다.
2. token이 있으면 공유 `GET /api/v1/auth/me` 요청으로 현재 계정을 확인하고, 성공한 user ID로 두 Zustand draft store의 owner를 활성화한다.
3. simulation guard는 `emailVerified=true`, admin guard는 `role=admin`과 active status를 공유 session snapshot에서 검사한다.
4. 확인 중에는 protected child 대신 loading fallback을 렌더한다.
5. anonymous이거나 email verification이 필요해 기본 login 경로로 이동할 때는 현재의 안전한 내부 `pathname + search + hash`를 `next`로 보존한다.
6. 조건을 만족할 때만 child에 typed `AuthUser`를 전달한다.

- Validation: UI 조건은 visibility용이며 API 서버 권한 검사가 최종이다.
- Error state: anonymous redirect, forbidden UI, 전송 오류와 재시도 UI를 구분한다.
- Retry/recovery: `/auth/me`는 10초 timeout과 자동/수동 재시도, window focus revalidation을 사용한다. 일시적 오류는 기존 인증 snapshot을 제거하지 않는다.
- Side effects: 확정된 auth session 상실 시 token, Query cache와 사용자 귀속 draft를 원자적으로 정리한다.
- Related API: `GET /api/v1/auth/me`

## 4. Chat session 생성과 메시지 기반 simulation draft

### 공통 AI 응답 대기 표현

`isAwaitingAssistantResponse`가 true인 동안 기존 AI 말풍선에서 `요청을 확인하고 있습니다`로 시작한다. 이후 `내용을 살펴보고 있습니다` → `관련 정보를 확인하고 있습니다` → `필요한 내용을 정리하고 있습니다` → `내용을 검토하고 있습니다` → `조금 더 확인하고 있습니다` → `요청에 맞게 내용을 구성하고 있습니다` → `답변에 필요한 내용을 준비하고 있습니다` → `응답을 구성하고 있습니다` → `답변을 준비하고 있습니다`를 4초마다 순서대로 순환하고 처음으로 돌아간다. 직전 문구는 연속 반복하지 않는다. 영어 UI에는 같은 의미의 중립적인 영어 문구를 사용한다.

점은 문구와 독립적으로 450ms마다 `.` → `..` → `...`를 순환한다. 고정 폭과 짧은 문구 fade만 사용하여 기존 반응형 말풍선/아바타 배치를 유지한다. 응답 완료 등으로 pending이 해제되거나 세션이 바뀌면 이전 컴포넌트와 타이머를 정리하며 새 대기는 첫 문구부터 시작한다. 회전 문구는 backend 진행률이나 특정 분석/파라미터 생성 단계가 아니다. 기존 POST/WebSocket 상태 판정은 변경하지 않는다.

검증: `tests/AssistantPendingText.test.tsx` 7개 테스트로 첫 문구·전체 순환·독립 점 타이밍·timer cleanup·StrictMode·접근성·영어 전환을 확인했다. `node tests/browser/responsive-workbench.cjs 320 pending` 및 `1366 pending`으로 실제 말풍선의 점 너비/텍스트 위치 고정, 긴 문구 줄바꿈, fade/reduced-motion과 대기 종료/재시작을 확인했다. 로컬 fixture 검증이며 서버 메시지 이벤트 계약은 수정하지 않았다.

### 세션과 메시지 흐름

- Actor: verified PFM 사용자
- Entry point: `/simulation2?session={sessionId}` 또는 새 session dialog
- Preconditions: 보호 route 통과
- Status presentation: 선택된 linked Simulation의 API status snapshot은 Sidebar session 행과 Results 최상위 tab label 옆의 동일한 색상 dot에 함께 반영하며, 별도 status 요청이나 추론 상태를 만들지 않는다.

### Steps

1. URL에 session이 없으면 `ChatSessionEntryGate`가 저장된 작업과 최근 세션을 확인한다. 조회와 이동 중에는 별도 대기 화면을 표시하지 않는다. 저장된 작업의 세션을 우선 열고 없으면 최근 세션을 연다. 세션이 없으면 새 세션 만들기 버튼을, 조회 실패 시에는 재시도 버튼을 표시한다.
2. 사용자가 title을 입력하면 `POST /chat-sessions`로 session을 생성한다.
3. URL의 `session` query와 현재 selection을 새 session ID로 맞춘다.
4. Session 선택 시 session detail, messages와 linked Simulation을 fresh HTTP request로 조회한다. 복원 generation과 session별 message mutation revision이 모두 최신인 응답만 게시하며 detail과 messages는 독립 resource로 적용한다. 기존 session의 composer는 첫 authoritative message snapshot 전까지 잠그고, 새로 생성되어 비어 있음이 확정된 session만 60초 one-shot marker로 history-ready를 전달한다. History-ready 뒤에는 현재 session의 `/chat-sessions/{sessionId}/events/ws`를 열고 `data.items` 전체 snapshot을 message identity로 병합한다. Pending을 관찰한 뒤 terminal snapshot이 오면 session과 linked Simulation을 한 번 재검증하며 복원 중이면 완료 직후로 넘긴다. 3초 message GET timer는 없다. 10분 이상 pending은 server status를 바꾸지 않고 composer 잠금만 해제하는 recovery UI다. Session 변경은 이전 socket generation을 정리한다. Simulation inventory의 mutable offset page는 ID/`total` 일관성이 있는 pass만 게시하고 status dropdown은 같은 API filter를 모든 page에 적용한다. Job 복원은 같은 Simulation event/HTTP snapshot owner를 기다리며 별도 Job 목록 요청을 만들지 않는다.

   Linked Simulation의 identity와 parameter snapshot은 Job 목록 조회를 시작하기 위해 먼저 내부 workflow에 연결하지만, 실행 `stage`와 오류는 이 중간 Simulation snapshot에서 사용자에게 확정해 보이지 않는다. `useSimulationJobResults`의 같은 Simulation Job snapshot이 준비되면 active Job을 우선하고, active Job이 없으면 최신 terminal Job을 기준으로 `jobId`, `jobStatus`, `stage`, `currentStep`, 오류를 한 번에 반영한다. Job이 하나도 없을 때만 Simulation status를 fallback으로 사용한다. Job 목록 조회가 실패하면 Simulation status로 실행 결과를 추측하지 않고 workflow snapshot 복원 오류를 표시하며, 실행·파라미터 mutation은 명시적 새로고침으로 Job snapshot이 확인될 때까지 차단한다.
5. chat input은 session별 `sessionStorage` draft로 저장한다.
   전송 전 결과 컨텍스트 확인 실패는 즉시 `failed`와 UI-only
   `deliveryFailureKind=not_submitted`로 표시한다. 원인과 초안 복원 안내를 보여 주고
   대기 잠금을 해제한다. 아직 메시지를 POST하지 않은 경우에는 접수 여부 대조를
   시작하거나 기존 실험·Job을 실패로 바꾸지 않는다. 실제 POST 이후의 불확실 오류는
   기존 중복 방지용 이력 대조 정책을 유지한다.
6. 메시지 전송은 ref lock으로 같은 render tick의 중복 진입을 막고 optimistic message를 `sending`으로 표시한 뒤 `POST /messages`의 `202 Accepted`를 최대 30초 기다린다. Worker 완료는 POST를 유지하지 않고 이미 열린 message event WebSocket으로 관찰한다. 작업은 `{sessionId, clientMessageId}`와 `sending|pending|uncertain|failed` phase로 추적하고 session 이동 뒤에도 원 session의 draft/operation 소유권을 유지한다.
7. `202` response를 server ID/시간에 맞춰 원자적으로 병합하고 session 목록을 한 번 갱신한다. 이후 `snapshot|updated`의 strict `pending|completed|failed`를 적용하며 content가 아니라 server/client message ID로 optimistic row를 조정한다. Timeout된 pending 정리 POST와 전송 결과가 불확실한 경우에만 message HTTP를 명시적으로 fresh 조회한다. 성공 fresh read에서 새 row가 3회 연속 없을 때만 local delivery를 `failed`로 수렴하고 GET 오류는 negative evidence로 쓰지 않는다.
8. `simulationDraft.draftUpdateAllowed=true`인 terminal POST 응답 또는 message WebSocket에서 pending 뒤 terminal 전환을 확인하면 linked simulation을 다시 조회해 parameter/executable/missing-field 상태를 반영한다. Fresh Simulation의 parameter item마다 서버가 제공한 required `generationStatus`를 검증하고, optional `diagnostic`이 있으면 값이 있는 `REVIEW_REQUIRED`인 canonical `inputName`을 검토 대상으로 파생한다. 진단이 없는 legacy 항목만 값이 있는 `AI_GENERATED|REVIEW_REQUIRED`로 판단한다. Message 전후 값을 browser에서 비교해 AI 출처를 추정하거나 별도 baseline을 저장하지 않는다. 서버의 canonical snapshot이 실제로 바뀌었으면 이전 local parameter draft와 편집 상태를 폐기하고 input preview refresh key를 증가시킨다. `status=ready`, `isExecutable=true`인 canonical LLM snapshot은 수동 PUT을 다시 요구하지 않고 즉시 실행 가능 상태가 된다. 실행 중인 기존 Job이 있어도 Job stage는 유지하되 부모 Simulation의 새 canonical parameter는 editor와 다음 Job 실행 조건에 반영한다. 이 canonical draft 변경 또는 연결 simulation identity/status의 실제 변경이 있을 때만 simulation 목록을 한 번 갱신한다. 최신 canonical parameter 반영과 같은 렌더에서 `POST /simulation-input-previews`를 다시 호출해 `AA_PFM_input.TXT` 원문을 교체한다. 이 draft 반영 단계에서는 아직 결과가 필요하지 않으므로 simulation result 목록을 조회하지 않는다.
9. 전송 성공 시 해당 session chat input draft를 지운다.
10. Desktop의 Chat / Parameters 통합 탭은 main stage를 기본 좌우 50:50으로 나누고 Chat panel을 왼쪽, parameter 검토·수정 화면을 오른쪽에 동시에 표시한다. 가운데 resize handle은 mouse pointer와 keyboard focus의 좌우 방향키 또는 Home/End 입력으로 허용 범위 안에서 비율을 조절한다. Mobile에서는 Chat과 Parameters를 각각 전체 main-stage를 사용하는 별도 탭과 별도 bottom-navigation item으로 제공하며 split handle을 표시하지 않는다. 방문한 mobile tab은 mount 상태를 유지하고 동일한 workflow와 parameter draft를 공유하며, Desktop으로 복귀하면 Parameters 선택을 통합 탭으로 정규화한다. Desktop의 각 열은 독립적인 overflow 경계를 가지며 현재 main-stage 폭에서 양쪽 최소 사용 폭을 보장한다. 분할 비율은 Workbench instance에만 유지하고 browser storage나 API에는 기록하지 않는다. 서버 진단과 값으로 확인 가능한 검토 대상 field는 grid 전체 배경이나 badge 대신 실제 input/select/checkbox control의 굵은 PFM primary 테두리와 인접 체크 버튼으로 표시하고, 해당 field가 있는 Desktop category rail과 Mobile section selector에도 검토 marker를 제공한다. 개별 체크·전체 파라미터 컨펌·섹션 컨펌은 exact canonical identity 배열 `{ inputNames }`으로 review-confirmation PUT을 한 번만 전송한다. 전체는 current 검토 대상, 섹션은 현재 분류의 검토 대상(조건부 비노출 포함)만 선택한다. 유효한 진단이 REVIEW_REQUIRED이고 값이 있으면 generationStatus가 UNCHANGED여도 대상이며, 진단 없는 legacy UNCHANGED는 보내지 않는다. 진행 중에는 동일 mutation lock으로 중복 호출을 막고 오류 시 부분 성공을 추정하지 않는다. 성공 응답의 전체 Simulation snapshot으로 workflow metadata를 교체하면서 로컬 미저장 편집값은 유지하고, 응답의 진단/생성 상태를 다시 판정해 확인 대상에서 제외되면 해당 강조와 버튼을 제거한다. Chat panel은 사용자가 보낸 message, API 서버가 반환한 assistant message와 assistant 응답 대기만 표시하고 Workflow 오류·완료·parameter 검토 안내를 assistant message로 합성하지 않는다. 새 simulation 실행은 1차 tab navigation의 우측 action과 Parameters 작업면에서 제공한다. 별도 session 제목 command bar는 표시하지 않으며 집 아이콘과 `Workspace` 라벨을 결합한 Workspace 버튼은 tab navigation 왼쪽, 새로고침·실험·Sheet·Context panel action은 tablist 오른쪽에 둔다. Desktop·Mobile 모두 Chat/Parameters에서는 우측 sidebar와 여는 버튼을 숨겨 main stage를 확보한다. AA_Input은 Parameters의 기본 Profile section에서 Markdown과 전환하며 simulation 진행 상태는 실행 탭 우측 `RunProgressSection`으로 옮긴다. 중앙·좌측 제어와 중복되는 결과 실행 작업은 표시하지 않는다. Simulation/Job UUID는 기본 비노출이며 비버튼 `i` 아이콘에 pointer를 올리거나 keyboard focus를 둔 동안 간단한 미리보기 tooltip으로 표시한다. Section을 닫아도 내부 상태는 mount 상태로 유지되고 API 동작은 발생하지 않는다.
11. Job이 `submitted|pending|running`인 동안에도 Chat composer와 예시 prompt를 사용할 수 있다. 빈 채팅 화면의 예시 prompt 버튼은 `… 실험 준비해줘.` 형태의 문구를 표시하며, 클릭하면 표시된 문자열 전체를 그대로 user message로 전송한다. Chat 입력은 현재 LLM message 요청이 처리 중일 때만 잠기며 Job monitor의 loading 상태는 채팅을 비활성화하지 않는다. LLM 응답이 `draftUpdateAllowed=false`인 경우 active Job의 stage, current step과 error 상태를 유지한다.
12. session 삭제 dialog는 기본 `soft` 표시 삭제와 `hard` 영구 삭제의 영향을 분리해 보여준다. `soft`는 별도 문구 없이 확인하고, 하위 DB/Lab 데이터를 지우는 `hard`는 exact `영구 삭제` 입력 뒤에만 활성화한다. 복구/휴지통 API가 없으므로 표시 삭제 뒤 복구 기능은 노출하지 않는다.
13. 삭제를 확인하면 dialog를 즉시 닫고 현재 목록의 session과 total을 먼저 제거한 뒤 `DELETE /chat-sessions/{sessionId}?deletionType={soft|hard}`를 백그라운드에서 수행한다. Frontend는 upstream 기본값 `hard`에 의존하지 않고 query를 항상 명시하며 요청 방식과 응답 `soft_deleted|deleted`가 일치하지 않으면 계약 오류로 처리한다.
14. 삭제 성공 시 현재 page를 서버 목록과 재동기화하고 active session이면 workflow와 URL을 초기화한다. 두 방식 모두 일반 API에서 세션을 다시 읽을 수 없으므로 client message operation과 browser draft를 정리한다. 하위 Simulation/Job 목록은 실제 삭제 건수가 있는 `hard` 성공에서만 갱신한다. 실패나 timeout이면 목록을 다시 조회해 실제 server 상태를 확인하고, 남아 있는 session을 복구한 뒤 오류를 표시한다.
15. 좌측 sidebar의 `한번에 삭제하기`는 sidebar 검색/page와 분리된 modal 전용 session page를 연다. 사용자는 checkbox로 여러 page의 session을 선택할 수 있고 진행 중인 message 요청 또는 URL session 복원으로 잠긴 session은 선택할 수 없다. 외부 변경으로 요청 page가 사라진 경우 응답의 `total`을 기준으로 실제 마지막 page를 다시 읽고, 실패한 page 조회의 retry는 마지막으로 요청한 page를 유지한다.
16. 첫 modal에서 삭제 후보를 확정하면 두 번째 확인 modal이 선택한 session 제목과 짧은 UUID를 다시 표시하고 선택 집합 전체에 적용할 `soft|hard` 방식을 고른다. `soft`는 일반 확인으로 실행하고 `hard`만 exact `영구 삭제` 입력을 요구한다. 한 번의 실행에서 session별 삭제 방식을 섞지 않는다.
17. Bulk application hook은 별도 bulk endpoint를 추측하지 않고 확인된 단건 `DELETE /chat-sessions/{sessionId}`를 선택 session마다 한 번씩 순차 호출하며 동일한 `deletionType`을 항상 전달한다. 병렬 호출과 자동 retry를 하지 않으며, 현재 선택 session은 목록의 마지막에 처리한다.
18. 모든 호출이 끝나면 삭제 방식과 session별 성공·정규화된 실패를 집계한다. 성공 session의 message operation, chat draft와 알려진 linked simulation의 parameter/recent-file/uncertain-create 상태를 정리하고 session 목록은 한 번, `hard` 응답에 삭제된 simulation이 있으면 simulation 목록도 한 번만 갱신한다. 현재 session은 실제 삭제 성공 목록에 있을 때만 workflow와 URL을 초기화한다.
19. 일부 session이 `hard`의 `409`, upstream 오류 또는 다른 이유로 실패해도 다른 선택 session의 처리를 되돌리지 않는다. 성공한 항목은 선택에서 제거하고 실패한 session과 사유 및 삭제 방식을 확인 modal에 유지한다. 사용자가 방식을 바꾸거나 실패 항목을 다시 요청하려면 명시적으로 다시 확인해야 한다.
20. Assistant message의 LIKE/DISLIKE는 `{sessionId, messageId}`별 ref operation을 먼저 확보한 뒤 PUT한다. 같은 render tick의 반복 조작을 한 요청으로 제한하고, message/session identity가 바뀐 뒤 도착한 응답은 현재 선택을 덮지 않는다.

- Validation: message content는 non-empty이고 message `status`는 `pending|completed|failed` 중 하나여야 한다. stale outgoing sequence/selection/refresh 응답은 현재 화면을 덮지 않는다.
- Empty state: message가 없으면 example prompt와 안내를 표시한다.
- Error state: 전달 여부를 authoritative history로 확인하지 못한 local message는 제한된 재확인 뒤 `failed`와 오류 내용을 보존하여 재입력 가능하게 한다. 서버에 저장된 `status=failed`는 전달 성공(`sent`)과 별도의 챗봇 처리 실패 안내로 표시한다. 단건 삭제 실패는 낙관적으로 숨긴 session을 server 목록 조회로 reconciliation한다. 다중 삭제는 삭제 방식과 성공·실패를 session별로 분리하고 실패 목록을 modal에 유지한다.
- Permission: session owner 또는 admin의 backend 규칙을 따른다.
- Retry/recovery: 전송 timeout/network 오류는 즉시 성공·실패로 추측하지 않고 session history와 조정한다. linked simulation 조회 404는 session 관계를 한 번 다시 읽어 전환 중인 새 link이면 fresh restore를 수행한다. 확정 실패 message는 draft로 복원해 사용자가 재전송할 수 있다. Session DELETE는 `soft`의 멱등성 여부와 관계없이 자동 retry하지 않으며 다중 삭제 실패 항목도 사용자의 모드 확인 없이는 다시 호출하지 않는다.
- Side effects: 수락된 AI message는 session 목록을 한 번 갱신하고, 실제 simulation 변경이 있으면 simulation 목록도 한 번 갱신한다. Create/rename/delete mutation owner도 영향받은 목록을 각각 한 번만 갱신하며 낙관적 session 목록과 URL selection을 반영한다. 다중 삭제도 성공 건수와 무관하게 각 영향 목록을 aggregate 완료 시 한 번만 갱신한다. 초기 hydration은 목록 refresh side effect가 아니다.
- Related API: chat session CRUD, messages, message feedback, simulation detail
- Persistence: PFM API DB + browser chat draft

## 5. 수동 simulation parameter 작성과 저장

- Actor: verified PFM 사용자
- Entry point: `/simulation2` Desktop Chat / Parameters 통합 탭의 오른쪽 영역 또는 Mobile Parameters 탭
- Preconditions: 편집 가능한 parameter dictionary와 input template이 준비되어 있음. Parent Simulation status와 전체·선택 Job status 및 과거 Job 이력은 parameter 편집·저장 조건이 아님

### Steps

1. Parameter dictionary와 input template 목록을 병렬 조회하고 catalog event WebSocket을 유지한다.
   Opaque `catalogVersion`의 `updated` 또는 재연결 snapshot의 version 변경이 확인되면 사용자 draft/선택값은 보존한 채 server-owned template,
   TDB 목록과 capabilities cache만 무효화해 현재 화면의 기존 HTTP effect가 다시 읽게 한다.
2. 저장된 parameter draft가 dictionary version, canonical `inputName` identity 순서,
   template과 호환되는지 확인한다. nullable `parameterLabel`은 표시 metadata로만
   사용한다. 사용자가 template을 선택하면 template 상세의 ordered parameter와
   runtime literal을 변경 없이 editable input value로 복사하며, 원본 응답을 기본 TDB와
   nullable canonical value의 안내에도 재사용해 effect에서 중복 조회하지 않는다.
3. 호환되면 복원하고, 아니면 stale draft를 폐기하고 dictionary/template baseline으로 시작한다.
   새 수동 초안과 template 선택으로 초기화하는 초안은 Desktop·Mobile 모두 현재 API가
   제공한 nullable 값과 exact runtime literal을 그대로 사용한다. 프런트엔드 고정 초기값은
   적용하지 않는다. 호환 draft/서버값 복원, 파일·과거 실험 가져오기와 명시적 빈 입력도
   각 source의 값을 보존하며 기존 null의 case 기본값 사용 의미를 유지한다.
   Phase 목록 편집과 가능한 상 결과 반영에서도 두 번째 상 이름을 강제하지 않는다.
   `NG1…N`(상별 결정립 방향 수)와 `CYCLE1…N`(상별 핵생성 주기 수)은 `NPHAT`에
   맞춰 빈 값도 입력 행으로 표시한다. 이 두 묶음은 별도 추가·삭제 버튼을 제공하지 않는다.
   상 개수가 줄면 범위 밖 행을 숨기고 값을 보존하므로 다시 늘릴 때 복원한다.
   행은 API가 제공한 canonical identity 범위에서 표시하며 새 runtime 철자를 추정하지 않는다.
4. 사용자는 값을 직접 편집하거나 UTF-8 PFM 입력 파일 전체를 선택한다. Desktop·Mobile 모두 파일명·확장자 필터 없이 선택하며 `AA_PFM_input.txt`라는 이름을 요구하지 않는다. UTF-8 디코딩과 서버의 입력 내용 검증은 유지한다.
5. 파일을 선택하면 서버 초안을 먼저 확보하고 같은 `simulationId`를 포함하여 `POST /simulation-input-payloads`로 원문을 전송한다. 성공 응답의
   고정 dictionary ordered `inputName`, required exact `actualInputName`, nullable label과
   exact runtime literal을 직접 보존한다. 같은 초안의 template 또는 같은 version의 고정 dictionary와
   version·순서·canonical/runtime identity를 대조하되 runtime 철자를 재생성하지 않으며,
   하나라도 다르면 import를 중단한다. 원본 파일 content는 browser storage나 workflow state에
   저장하지 않는다.
6. 파일 변환은 template, alloy family, TDB, MPI를 추정하지 않는다. 사용자는 저장 전에 지원되는 input template을 선택하며, UI는 `unmappedInputNames`를 별도로 표시하고 parameter key로 사용하지 않는다.
7. 사용자가 alloy type, template와 parameter 값을 검토·편집한다. Parameters 화면은 외곽 card와 고정 max-width 없이 main stage 전체 폭을 사용하며, Profile을 첫 항목이자 기본 선택으로, Input setup을 두 번째로, 이후 category를 배치한다. Desktop은 메인 Parameters content 왼쪽 navigation rail과 오른쪽 선택 section을 사용하고 Mobile은 같은 순서와 상태의 section selector를 사용한다. Rail은 Map/DOM 순서를 유지한 한 열의 작은 항목으로 배치하고 이름을 표시하는 9rem 기본 상태와 아이콘만 표시하는 3.75rem 축약 상태를 아이콘 버튼으로 전환한다. 이 표시 상태는 `parameters.navigation` disclosure로 저장·복원하며 튜토리얼에서는 저장하지 않는다. 탭 항목에는 아이콘과 이름만 노출하고 parameter 개수나 입력 설정 세부 정보는 표시하지 않는다. Rail 높이가 부족하면 rail 내부만 세로로 scroll해 인접 trigger나 오른쪽 content를 침범하지 않는다. Mobile selector도 같은 Profile section과 선택 state를 사용한다. Profile 안에는 `Markdown`과 `AA_Input` 두 미리보기 탭을 두고 선택한 형식 하나만 표시하며, 기본 형식은 Markdown이다. 별도 AA_Input section을 만들지 않는다. Profile은 현재 editable 값을 우선하고 빈 값은 선택 template 기본값으로 보완해 값이 있는 parameter를 기존 category 순서로 묶은 Markdown 원문을 파생한다. 화면은 이 원문을 GFM으로 렌더링하고 복사 action은 Markdown 원문을 그대로 제공하며 API 요청, 저장 또는 draft 변경을 발생시키지 않는다.
   UI는 field 목록을 고정하지 않고 API ordered `parameters[]` 전체로 12-category Map을 매번 다시 만든다. 비어 있지 않은 category는 Map 순서로 놓고 초기 선택은 Profile로 유지한다. 각 category 본문에서는 mockup과 canonical inputName 관계에 따라 phase 목록/역할, 결정립/주기, 핵생성 제어/상별 재정의/위치/이종 핵생성, 온도/프로파일/잠열, 격자 크기/간격/MPI/경계 조건, 계면/이방성/확산/출력 설정 등의 소구역을 순서대로 표시한다. 매칭되지 않은 새 API field는 누락하지 않고 기타 설정에 원래 상대 순서로 표시한다. 일반 parameter는 기존 label과 canonical identity를 유지하며 32px 높이와 값 성격별 `76|96|150|220px` 최소 폭을 사용한다. 표시 이름의 glyph 길이가 최소 폭보다 길면 field 전체를 이름 길이에 맞춰 확장하고 label과 괄호로 감싼 canonical identity를 한 줄로 유지한다. 같은 행에 들어갈 공간이 없으면 field 자체를 다음 줄로 보내 좌우 input 시작 높이를 맞추며, 좁은 container에서는 field 하나가 전체 폭을 사용한다. Mockup에서 option이 확인된 profile format/unit, boundary condition, orientation notation, heterogeneous plane, diagonal mode, slowdown mode, phase symmetry, VTK/RAW/PPM data와 unit, performance field는 select로 표시한다. 현재/default literal이 option 밖이면 coercion하지 않고 해당 literal을 option으로 추가하며 single-quote runtime 형식도 유지한다. 같은 parameter name이 반복되는 값은 comma-delimited text로 합치거나 UI에서 직접 파싱하지 않고, API가 제공한 canonical row마다 독립 입력을 표시한다. `+`는 준비된 다음 row를 노출하고 삭제는 뒤 값을 앞으로 이동시켜 마지막 row를 비우며 dictionary에 없는 identity를 만들지 않는다. 실제값 또는 기본값이 명시적 `ON`/`OFF`인 항목은 단일값과 반복값 모두 checkbox로 편집한다. 반복 입력 묶음은 form 전체 행을 사용하되 각 행의 label·input·action은 같은 label 확장 규칙으로 배치하며 AA_Input mapping은 달라지지 않는다.
   `HETERO_NUCL_SPOT_SWITCH`의 effective 값이 `OFF`이거나 `OUTPUT_VTK`, `OUTPUT_RAW`, `OUTPUT_PPM_IMAGE`의 effective 값이 `0`이면 mockup에서 연결된 해당 controller의 종속 field만 숨긴다. 출력 switch는 화면에서 ON/OFF checkbox로 표시하되 저장할 때 확인된 `1|0` runtime literal을 유지한다. Effective 값은 사용자 입력을 우선하고 값이 `null`이면 선택 case 기본값을 사용한다. Controller가 없거나 값이 해당 toggle 계약으로 확정되지 않으면 종속 field를 숨기지 않는다. 숨김은 presentation 파생값일 뿐 canonical parameter와 저장 payload에서 항목이나 기존 값을 제거하지 않으며, 숨김 대상에 backend validation 오류가 있으면 사용자가 수정할 수 있도록 해당 field를 다시 표시한다.
   탭 전환은 편집값을 유지하고 API side effect를 만들지 않으며, 선택 category가 template/API 갱신으로 사라지면 Profile로 전환한다. Backend validation field가 있는 category는 해당 탭에 검토 표시를 제공한다. 가능한 상 계산을 시작한 category에 사용자가 계속 머물러 있으면 완료 후 Phase 탭으로 전환해 결과를 표시하고, 계산 버튼이 focus를 소유했다면 Phase 탭 trigger로 focus를 이어간다. 백엔드에서 항목이 추가·삭제되면 category navigation과 입력 UI가 함께 갱신되며, 새 family는 미분류에서도 누락 없이 표시한다. Phase family의 `NPHAT`는 canonical editor state와 요청에만 유지하고 입력 UI에서는 숨긴다. 개별 `PH*` 입력 중 공백이 아닌 값은 current dictionary가 제공한 ordered Phase 행에만 순서대로 반영하고 그 개수를 `NPHAT`에 자동 반영한다. Dictionary에 없는 `PH*` identity나 `actualInputName`은 동적으로 생성하지 않는다. `MATRIX`와 `PRIMARY`는 Phase 카테고리에 계속 표시한다. Job status는 parameter control의 잠금 조건이 아니므로 `running` Job이 있어도 입력·파일 가져오기·재계산·저장을 허용한다. 파라미터 저장 버튼은 scrollable editor 본문이 아니라 고정 하단 action bar에 배치하며, 저장 validation과 in-flight 사유도 같은 bar에서 연결한다.
   신규 템플릿 상세는 Lab의 현재 기본값과 `null`을 그대로 제공한다. 사전·템플릿 목록·상세 GET은 `cache: no-store`로 조회하고 기존 catalog 변경 이벤트는 진행 중 응답과 화면 기본값을 무효화해 다시 조회한다. Desktop과 Mobile의 같은 parameter editor는 활성 `NPHAT` 개수만큼 `NPERIOD_PHn`과 `NFOLD_PHn` 행을 표시한다. 새 Phase 행을 늘려도 미정 핵생성 주기를 `1000`으로 채우지 않고 API 값과 기존 사용자 입력을 보존한다. 비활성 상의 값은 보존하되 화면에서 숨기고 Lab 입력 생성 시 서버의 상 개수 규칙을 따른다. 이미 저장한 Simulation·Job의 값은 이 조회로 자동 교체하지 않는다.
8. 편집값은 simulation ID 또는 new-manual key로 현재 탭의 `sessionStorage`에 저장한다.
9. 저장 시 값 형식, weight fraction, LIQUID matrix 조건, canonical `inputName`과 exact
   runtime `actualInputName`을 포함한 request body를 검증한다.
10. 저장 owner는 request dispatch 전에 in-flight token을 확보하고 현재 token이 있는 동안 후속 저장 action을 무시한다. 이 lock은 render state 반영 전의 빠른 반복 입력도 막는다. Template runtime metadata의 성공과 오류도 시작 session generation이 현재 owner일 때만 게시한다.
11. simulation이 없으면 먼저 `POST /simulations`로 생성한 뒤 `PUT /simulations/{id}/parameters`를 호출한다.
12. 성공 response의 canonical snapshot으로 applied state를 교체하고 draft/recent file을 정리한다. 완료 시 자신이 현재 token owner일 때만 lock을 해제한다.
13. `409`는 canonical/snapshot precondition 실패로만 처리한다. 현재 Simulation detail과 canonical parameter를 다시 읽어 사용자 draft와 조정할 기회를 제공하며 기존 active Job의 존재나 status에 원인을 귀속하지 않는다.
14. 모든 Job status와 과거 Job 이력은 parameter 변경을 막지 않는다. 저장은 Simulation의 canonical parameter만 교체하므로 기존·실행 중 Job의 immutable parameter snapshot은 유지되고, 이후 Job은 저장된 새 canonical snapshot으로 생성된다. Chat session과 Simulation의 1:1 연결은 유지하며 후속 실행은 같은 Simulation 아래에 Job만 추가한다.
15. 저장 성공 후 canonical parameter와 선택 case의 최신 상세가 family, dictionary/template version 및 ordered identity 전체에서 일치할 때만 현재 TDB와 함께 `POST /simulation-input-previews`에 보내 실제 `AA_PFM_input.TXT`를 렌더링한다. 일치하지 않으면 이전 TXT를 숨기고 템플릿 재선택과 값 확인을 안내한다. Profile의 AA_Input 형식에서만 원문과 전체보기·복사·download action을 표시한다. 미저장 변경이 있으면 이전 파일을 숨기고 저장 안내를 표시하며, 로딩·오류·미리보기 없음은 각각 별도 상태로 표시한다. 이때 오래된 파일의 전체보기·복사·download는 비활성화한다. Markdown은 현재 editable 값을 즉시 반영한다. 전체보기는 같은 원문을 별도 API 호출 없이 viewport 크기의 읽기 전용 modal로 확대하고, focus trap·Escape/overlay 닫기·trigger focus 복귀를 제공한다. Profile과 modal은 accessibility tree와 복사 action에 포함되지 않는 줄 번호 gutter 및 구문 강조를 공유한다. 원본 개행과 공백은 두 영역에서 유지하고 긴 한 줄은 각 표시 영역 폭 안에서 자동 개행해 가로 스크롤 없이 읽을 수 있게 한다. 복사와 다운로드는 server renderer가 반환한 원문만 사용하며 줄 번호나 구문 표시 metadata를 포함하지 않는다. Endpoint·staging 같은 구현 안내는 노출하지 않는다. Canonical parameter, simulation title, TDB 또는 executable 조건이 바뀔 때만 다시 렌더링하며, 전역 loading이나 Simulation 실행 status 변화만으로 같은 요청을 반복하지 않는다.
16. 미리보기는 Job, staging directory 또는 server file을 만들지 않는다. 편집이나 TDB 변경 즉시 이전 원문을 무효화한다. `useHistoricalJobInputSelection`은 대화상자의 한 open generation에 Job 목록·선택·미리보기·import를 함께 귀속해 닫힌·재조회 후 도착한 stale completion을 폐기한다. 선택한 Job의 `/jobs/{jobId}/input` payload도 현재 import operation과 open generation이 모두 일치할 때만 반영하며 Import 중에는 선택 Job과 control을 잠근다. Historical `/jobs/{jobId}/input`은 Result Overview와 관리자 Job 상세의 실행 입력 미리보기에도 사용한다. 기존 `/simulations/{id}/input-preview` JSON snapshot은 관리자 화면에서도 조회·표시하지 않는다.

- Validation: UTF-8 content, parameter identity/version, numeric literal, template version, backend validation. 업로드 파일명·확장자는 검증 조건이 아니다.
- 파라미터 편집기는 Desktop·Mobile 모두 `저장 전 확인이 필요한 항목` 제목 아래 `parameters.N.value` 같은 내부 누락 필드 경로를 나열하는 요약 상자를 표시하지 않는다. 개별 입력의 validation 오류·category 검토 표시와 고정 하단 action bar의 저장/실행 제한 안내는 유지하며 실제 검증이나 누락 필드 상태를 제거하지 않는다.
- 대신 서버가 제공한 per-item `diagnostic`을 `파라미터 상태` 영역에 표시한다. 전체 항목/값 설정 수를 분리하고 `추가 입력 필요`, `값 검토 필요`, `수정 필요` 그룹에서 해당 항목의 표시명·값·출처·설명을 제공한다. 전체 파라미터 편집기는 그대로 유지한다. 비활성 항목과 비워 둘 수 있는 선택 항목은 오류나 추가 입력 대상으로 나열하지 않는다. Metadata가 없거나 해석되지 않는 항목은 누락으로 추정하지 않으며 기존 응답의 값이 있는 검토 대상만 호환 표시한다. 상태 요약은 저장된 snapshot에서 파생하므로 미저장 값과 혼합하지 않는다. 미저장 편집 중에는 개별/섹션/전체 확인 요청만 잠그고 저장 후 최신 상태를 검토하도록 안내한다. `SET`이나 확인 action만으로 실행 준비 완료를 선언하지 않는다.
- Empty state: template 미선택 또는 blank template은 저장 가능한 필드가 준비될 때까지 실행을 차단한다.
- Error state: 파일 변환·미리보기 422/502/503과 미매핑 입력명을 각 영역에 표시하고, 저장 validation은 field details, conflict는 dialog와 current server snapshot을 표시한다. 파라미터 저장 click, request-body 생성, simulation 확보, PUT dispatch/response 단계는 runtime literal을 기록하지 않는 `ParameterSave` console 진단과 구체적인 error code를 남기며 `Unknown error`를 사용자 오류 원인으로 사용하지 않는다. 저장·실행을 포함한 workbench action 오류는 우측 ContextPanel 내부에 중복 표시하지 않고 viewport 우측 하단의 닫을 수 있는 독립 팝업으로 표시한다. 팝업은 최대 `min(26rem, 50dvh)` 높이를 사용하고 제목·닫기 action을 노출한 채 긴 메시지와 상세 정보만 내부에서 scroll한다.
- Permission: resource owner/admin backend 규칙.
- Retry/recovery: direct PUT의 `409`는 blind retry하지 않고 현재 Simulation과 canonical parameter를 다시 조회한다. `409` 자체를 기존 active Job 때문이라고 해석하거나 Job status를 편집 잠금 조건으로 사용하지 않는다. 같은 Simulation에서 draft를 유지해 사용자가 fresh canonical snapshot과 조정한 뒤 다시 저장할 수 있게 하며 새 Simulation/session을 자동 생성하지 않는다.
- Side effects: draft move/clear, 공통 workflow transition effect의 session/simulation 목록 1회 refresh, generated input invalidation.
- Related API: dictionary, input payload conversion/preview, templates, TDB 목록, simulation create/detail/parameters/review-confirmation
- Persistence: PFM API DB + local parameter draft

## 6. TDB 가능한 상 계산

- Actor: 수동 parameter 편집 사용자
- Entry point: Parameter panel의 명시적 “가능한 상 찾기” 버튼
- Preconditions: TDB 선택, alloy system/composition 준비

### Steps

1. 기존 서버 phase 값은 계산 여부와 무관하게 Phase 카테고리에 표시한다. PyCalphad 계산은 화면 진입이나 canonical parameter hydration으로 자동 실행하지 않는다.
2. 사용자가 재계산이 필요하다고 판단해 “가능한 상 찾기” 버튼을 누르면 PFM API에서 TDB 목록을 조회한다.
3. 선택한 파일의 capabilities와 preview 원문을 조회한다.
4. capabilities를 local calculator database model로 변환한다.
5. `database`, `phase_catalog`, `alloy_system`, `composition`, `composition_basis`, `database_content`를 same-origin calculator endpoint로 보낸다.
6. 로컬 개발에서는 Node route가 Python CLI child process를 실행한다.
7. Vercel에서는 Node route가 `/api/phase_calculator` Python function으로 전달한다.
8. Python은 preview/capabilities/PyCalphad phase catalog 일치, 원소/조성/TDB/온도 범위를 검증한다.
9. 300~3000 °C, 25 °C step과 TDB 공통 유효 범위에서 equilibrium을 계산한다.
10. `LIQUID:L`을 첫 matrix phase로 정렬해 Phase 파라미터를 교체하고 계산 결과 상태를 보조 정보로 표시한다.

`가능한 상 찾기`는 Phase 입력을 돕는 선택적 계산 기능이다. 이 계산을 실행하지 않아도 유효한 canonical parameter snapshot을 저장하고 Job을 실행할 수 있으며, 계산 성공 상태를 실행 필요조건으로 사용하지 않는다.

- Validation: request 512 KiB 제한, TDB content 384 KiB 제한, 최소 2원소, 조성 합계/지원 원소, phase catalog 일치.
- Empty state: 가능한 phase 없음은 사용자 수정 가능한 400 오류다.
- Error state: invalid JSON/계산 입력은 400, runtime 없음 503, timeout 504, invalid/large output 502.
- Permission: frontend-owned calculator endpoint는 별도 인증 없음. 입력 TDB를 얻는 PFM endpoint는 인증 필요.
- Retry/recovery: 입력 오류는 수정 후 재요청; runtime/timeout은 환경 확인 후 재시도.
- Side effects: Python process와 in-process TDB cache; PFM DB 변경 없음.
- Related API: TDB capabilities/preview, `/api/phase-calculator/possible-phases`

## 7. 실행 전 검토와 Job 제출

- Actor: verified PFM 사용자
- Entry point: Run footer의 자동 실행 본문과 실행 방식 화살표 dropdown
- Preconditions: canonical parameters, executable Simulation, generated input, 다른 Run create request가 진행 중이지 않음

### Steps

1. Run 본문을 누르면 `실행(자동)`을 즉시 시작한다. 별개의 위쪽 화살표를 누르면 `실행(자동)`과 `실행(MPI 노드 수동 설정)` dropdown을 제공한다. 사용자가 실행 방식을 선택하면 활성 조건을 다시 확인하고 같은 event loop에서 공용 Run request lock을 획득해 모든 Run 진입점을 즉시 비활성화한다.
2. `실행(자동)`은 dialog를 열지 않고 `autoSubmit=true`를 선택해 Job `title`을 전송하지 않는다. 서버가 canonical parameter로 현재 Job의 제목을 생성하며 description과 MPI node는 생략해 Lab 자동 node 배정을 사용한다. Parameters 화면에서 선택한 TDB가 있으면 두 방식 모두 같은 제출 옵션으로 유지한다.
3. `실행(MPI 노드 수동 설정)`은 MPI node dropdown과 slot 입력만 있는 dialog를 연다. 첫 node/slot 행은 즉시 표시하며 필요하면 중복되지 않는 node 행을 추가할 수 있다. 기존 title, description, TDB, parameter count, input preview와 warning 설정은 이 dialog에 표시하지 않는다.
   Desktop/Mobile 모두 선택된 node와 dropdown의 각 선택지에 CPU 사용률과 수동 배정 가능 슬롯 수를 두 줄로 표시한다. 수동 배정 가능 수는 모니터링의 `availableCpuSlots`에서 `max(2 - reservedCpus, 0)`을 더 빼서 노드마다 최소 2개를 남긴다. 0은 `0`, 로딩 중은 `…`, 해당 node나 유효한 용량이 없으면 `—`로 표시한다. 유효한 수동 배정 가능 수를 slot 입력 상한으로 사용한다. 입력이나 갱신으로 상한을 초과하면 입력과 실행 불가 alert를 빨간색으로 표시한다. 모니터링이 실패하거나 해당 node·용량 값이 없으면 수동 실행을 막는다. 확인을 누른 뒤 Job 생성 직전에 CPU 사용량 API를 다시 조회해 모든 선택 노드를 검증하며, 실패·용량 감소 시 Job을 제출하지 않고 선택창을 유지한다. 이 값은 조회 시점 추정치이므로 서버의 원자적 자원 예약을 대신하지 않는다.
4. 현재 Simulation Job snapshot을 확인해 known Job identity를 보존한다. 기존
   `submitted|pending|running` Job은 새 독립 Job 제출을 차단하지 않는다.
5. server의 최신 simulation detail과 canonical parameter snapshot을 조회하고 canonical parameter contract와 `isExecutable`을 다시 확인한다.
6. server의 최신 canonical snapshot과 선택 case의 최신 상세가 family, dictionary/template version 및 ordered identity 전체에서 일치하는지 확인한다. 다르면 Job을 만들지 않고 템플릿 재선택과 값 확인을 안내한다. 일치하면 현재 TDB와 선택 방식에 따른 MPI node를 포함해 `POST /simulation-input-previews`로 실제 `AA_PFM_input.TXT`를 다시 렌더링한다. 선택 case의 baseline을 유지하는 `null` Phase 값은 정상 canonical 계약이므로, 미리보기에 `PH1`/`MATRIX` 할당이 명시적으로 있는지를 프런트엔드 실행 필요조건으로 삼지 않는다.
7. 제출 직전 현재 server snapshot이 실행 선택 시점의 snapshot과 같은지 다시 비교한다. 비교 대상은 Simulation ID, 저장된 입력 identity·값, 실행 가능 여부, 누락 필드와 실행 준비 receipt·옵션이다. 표시 전용 진단과 생성 상태는 비교하지 않으며 준비 불필요(`not_required`)와 준비 metadata 부재는 동일하게 취급한다. 확인 중 Simulation Job 이벤트가 도착하면 상세·session 조회를 최대 3회 다시 시도하며, 이벤트 자체만으로 입력 변경을 판정하지 않는다. 안정된 조회를 얻지 못하면 제출하지 않고 갱신 후 재시도를 안내한다. 실제 입력 또는 준비 상태가 달라졌으면 최신 server 상태를 반영하고 다시 검토하게 한다.
8. Job 목록을 다시 조회하고 request 전 known Job IDs를 기록한다.
9. 현재 chat session의 `linkedSimulationId`와 실행 대상 simulation ID가 같은지 확인한다.
10. 자동은 `POST /simulations/{id}/jobs?autoSubmit=true`를 title 없이 호출하고, 수동 MPI는 기존 `POST /simulations/{id}/jobs`에 Simulation title과 확정한 MPI nodes를 전송한다. 두 모드의 description은 생략하고 optional TDB override는 유지하며, 새 chat session이나 simulation은 생성하지 않는다.
11. 성공 시 새 Job ID/status를 해당 Job workflow에 반영하고 monitor를 시작한다. 부모 Simulation에 `queued`를 합성하지 않으며, 부모 상태는 authoritative Simulation event/detail의 전체 자식 aggregate에서만 갱신한다. 제출 직후에는 결과 목록을 조회하지 않고 Simulation event의 `resultReadyJobIds`가 새 ID를 알릴 때 결과 owner가 한 번 조회한다. 현재 create request lock은 해제하며 기존 active Job lifecycle과 후속 독립 제출을 분리한다.

- Validation: 수동 Job title 1~200자, canonical contract, 선택/submit snapshot CAS 일치, 수동 MPI slot은 1 이상의 정수이며 해당 노드의 최소 2개 예약분을 뺀 추정 용량 이하여야 한다. 용량을 확인할 수 없으면 수동 제출을 차단한다. 자동 모드의 title은 서버 생성 계약이며 클라이언트가 Simulation title을 fallback으로 전송하지 않는다. 선택 TDB/MPI는 제출 시점 옵션이며 동시성 경계는 현재 request single-flight와 이 snapshot CAS뿐이다. active Job 존재 여부는 validation이 아니다.
- Empty state: input preview나 simulation ID가 없으면 review/submit을 차단한다.
- Error state: `409`는 canonical/prepared snapshot precondition 실패로 처리해 Simulation detail, canonical parameter와 전체 Job snapshot을 다시 읽는다. 기존 active Job이 원인이라고 귀속하거나 POST를 blind retry하지 않는다. 422의 원본 위치가 `body.parameters` 하위인 경우에만 parameter 편집 상태로 돌아가며, 그 밖의 Job body 형식 오류는 실행 요청 실패로 표시한다.
- Permission: owner/admin backend 규칙.
- Retry/recovery: 408/502/504, upstream/unknown network 오류는 create 결과가 불확실하므로 자동 POST 재시도 금지. 단 `LLM_JOB_TITLE_GENERATION_FAILED|LLM_JOB_TITLE_UNAVAILABLE`은 Job attempt가 생기기 전의 실패이므로 uncertain marker와 GET reconciliation에서 제외하고, 사용자가 명시적으로 다시 실행하게 한다.
- Side effects: Run request lock, uncertain marker, result/viewer selection reset, list refresh.
- Related API: simulation detail, simulation input preview, jobs list, Job submit
- Persistence: Job과 parameter snapshot은 PFM API DB

### 불확실한 create reconciliation

1. submit 전 Job IDs와 함께 `uncertainJobSubmissions[simulationId]`를 session storage에 기록한다.
2. Job 목록을 조회해 이전에 없던 새 Job을 찾는다.
3. 새 Job이 있으면 그 Job을 표시/monitor한다.
4. 찾지 못해도 원 POST를 자동 반복하지 않고 사용자에게 불확실 상태를 표시하며, Job 목록 GET만 3초부터 최대 30초 backoff로 순차 재확인한다.
5. GET 재확인은 최대 8회 또는 180초에서 중단하고 marker를 유지한다. 사용자의 workbench 새로고침 또는 visible focus가 한 번의 새 확인 구간을 연다.
6. 후속 목록에서 새 attempt가 확인되거나 상태가 진행되면 marker를 제거한다.

## 8. Job WebSocket monitor와 HTTP convergence

- Actor: simulation 사용자/admin
- Entry point: Job 제출 성공 또는 active Job 선택
- Preconditions: Job ID, Simulation ID, 인증된 PFM session

### Steps

1. 새 generation token을 만들어 이전 monitor socket과 HTTP 응답을 무효화한다.
2. `/jobs/{jobId}/monitor/ws?sync=true`를 열고 즉시 `status,outputs` subscribe message를 보낸다. Application-level `ping`은 같은 JSON으로 회신한다.
3. 연결 open 시 최초 `GET /jobs/{jobId}/events?sync=true` → `GET /jobs/{jobId}?sync=false`를 순차 실행한다. 이후 `status|outputs_snapshot|output_changed` event마다 같은 canonical snapshot을 한 번 읽는다. 진행 중 추가 event는 trailing refresh 한 번으로 합치며 고정 interval은 없다.
4. `/simulations/{simulationId}/events/ws`의 전체 `data.jobs`는 복수 active Job과 parent Simulation aggregate를 같은 snapshot으로 게시한다. 새 `resultReadyJobIds`가 나타난 경우에만 Result 목록 owner를 한 번 갱신한다.
5. Event와 HTTP 응답을 반영하기 직전 generation과 Job/Simulation identity가 현재 값인지 확인하며 이전 Job 응답은 같은 Simulation의 새 선택 상태도 덮지 못한다.
6. 모든 terminal Job은 events `sync=true` → Job detail `sync=false` → Result domain → Job detail 재확인 → parent simulation → 현재 simulation의 Job 목록 순서의 최종 수렴을 완료할 때까지 3초부터 최대 30초까지 backoff하며 순차 확인한다. Job 목록은 exact `jobId`가 같은 terminal status로 반영된 경우에만 성공 처리하며 실패하거나 아직 active snapshot이면 다음 bounded retry에서 fresh read한다. `completed`는 여기에 현재 Job의 Result record materialization까지 성공 조건으로 요구한다. 중첩 요청은 만들지 않고 최대 8회 또는 180초에서 자동 확인을 중단하며, workbench 새로고침/visible focus에서 GET-only 확인 구간을 다시 연다. Sidebar의 현재 Simulation summary는 목록 replica보다 canonical detail status/title을 우선한다.
7. 최종 수렴이 성공하면 terminal correction과 Result/Simulation 목록을 함께 반영한다. `failed|cancelled`도 Result domain 또는 parent Simulation 갱신이 실패한 채 monitor를 종료하지 않는다.
8. 종료 조건 충족 시 socket, convergence timer와 monitor token을 정리한다.
9. Canonical snapshot의 현재 status와 최근 event는 chat message stream이 아니라 실행 탭 우측 `RunProgressSection`의 진행 disclosure에 표시한다. 각 event의 canonical `createdAt`은 현재 표시 언어와 browser 시간대의 날짜·초 단위 시각으로 message 아래에 함께 표시한다. Job/Simulation이 terminal `failed`면 upstream 실패 로그 상세를 노출하지 않고 요약만 표시한다. Disclosure가 접혀도 monitor와 workflow 상태는 유지한다.
10. Workbench가 visible focus를 되찾으면 1.5초 중복 방지 구간 안에서 session/Simulation 목록, 현재 session detail/messages와 연결 Job/Result를 HTTP로 한 번 재검증한다. Session page를 유지하고 닫힌 Job log panel을 자동으로 열지 않는다.
11. Sidebar에서 펼친 비현재 소유 Simulation은 각 `/simulations/{simulationId}/events/ws`를 구독해 전체 Job/parent snapshot을 적용한다. Collapse/unmount는 socket을 닫고 re-expand/visible focus는 fresh HTTP read와 새 subscription generation을 연다.
12. Toolbar의 `피드백` action은 Job 상태와 관계없이 PC·Mobile 모두 연구자 게시판 모달을 연다. Mobile 더보기 메뉴는 실행 버튼으로 포커스를 복원한 다음 모달을 열어 닫기 시 해당 버튼으로 돌아오도록 한다. terminal Job의 자동 피드백 안내는 열지 않는다.

실행 종료의 권위 값은 canonical Job status 또는 Result `summary.jobStatus`다. `Result.status=completed`는
부분 artifact가 있다는 뜻일 수 있다. Parent Simulation status는 모든 자식 중 `running` 존재 여부와
`isExecutable`로 `running|ready|draft`를 집계하며 특정 Job/Result terminal 상태로 덮어쓰지 않는다.

- Validation: terminal 상태 역행 차단, current generation과 Job/Simulation identity 일치.
- Empty state: event 목록이 없어도 Job detail을 상태 source로 사용한다.
- Error state: Stream/application/HTTP 오류는 terminal `failed` 실행 결과와 분리하고 마지막 snapshot을 유지한다. 비정상 close는 transport의 bounded reconnect를 사용하며 contract 오류는 명시적 HTTP recovery로 수렴한다.
- Permission: HTTP는 same-origin bearer proxy, WebSocket은 direct PFM URL의 access-token query를 사용한다. Credential URL은 로그나 오류 UI에 남기지 않는다.
- Retry/recovery: Active 상태는 WebSocket reconnect와 event-driven fresh read를 사용한다. Terminal materialization과 불확실 create만 bounded HTTP backoff를 유지한다.
- Side effects: workflow progress/status/events/result와 list refresh.
- Related API: Job events/detail, simulation results/detail

## 9. Job 취소

- Actor: owner/admin
- Entry point: sidebar/admin cancel action
- Preconditions: Job status `submitted|pending|running`, 다른 backend action 없음

### Steps

1. UI가 cancellable status와 action lock을 확인한다.
2. `POST /jobs/{jobId}/cancel`을 호출한다.
3. `cancelled`이면 terminal 상태로 반영한다.
4. `stop_pending`이면 `cancelRequested=true`를 유지하고 monitor가 최종 상태를 확인한다.
5. terminal에 도달하면 flag와 monitor resource를 정리한다.

- Error state: API error를 표시하되 기존 Job monitor를 유지한다.
- Retry/recovery: 사용자가 server 상태를 새로고침; terminal Job에 취소를 반복하지 않는다.
- Side effects: Lab stop 요청.

체크포인트 일시중지·재개는 Job 취소와 별개다. Desktop·Mobile의 Results 공용 footer에서 현재 실행 Job의 제어 버튼을 빨간 중단 버튼 바로 왼쪽에 표시한다. 우측 inspector의 진행 영역과 Job 목록에는 제어 버튼을 두지 않는다. 버튼을 누르면 기존 체크포인트 조회와 확인 대화상자를 거쳐 일시중지 또는 재개를 요청한다.

## 10. Result 탐색과 VTK 렌더링

- Actor: simulation 사용자/admin
- Entry point: Result Explorer 또는 completed Job의 Visualization 하위 탭
- Preconditions: completed result와 field catalog
- Navigation: 개요/시각화 2차 tablist는 최상위 inset rail보다 한 단계 밝은 surface에 올라가며, 활성 1차 탭은 이 2차 rail로 이어지고 활성 2차 탭은 흰 하위 Result page와 같은 surface와 곡면으로 연결된다.
- PC 관리자에게는 우측 시각화 제목 옆 정보 버튼의 hover/focus에서 현재 Simulation의 `runningNodes`를 조회해 보여준다. 소유자와 `status=running`으로 관리자 목록을 페이지별 검색하며 배정이 없거나 비실행이면 빈 상태를, 조회 실패면 오류를 표시한다. Simulation 변경·화면 이탈 시 요청을 취소한다. 모바일과 비관리자는 조회하지 않는다.
- PC 일반 사용자도 같은 정보 버튼에서 기존 Simulation Job 목록의 `status=running` Job에 확정된 `mpiNodes`를 노드 이름으로 확인한다. hover/focus에서 `sync=true`로 Job 목록을 갱신한다. 실행 노드는 팝업의 Result 요약 카드에서 Job Status와 함께 표시한다. 중복 노드와 슬롯 수는 표시하지 않으며 Job 목록이 준비되지 않았으면 로딩·오류를 구분한다. 모바일에는 노드 영역을 추가하지 않는다.

### Steps

1. 공유 simulation Job 목록 snapshot에서 Result 유무와 관계없이 Job option을 구성한다. Visualization selector는 사용자가 명시적으로 고른 Job을 유지하고, 명시 선택이 없으면 제출 시각이 가장 최신인 active(`submitted|pending|running`) Job을 우선하며 active Job이 없을 때 전체 최신 Job을 기본값으로 정한다. 자동으로 Result를 여는 과정은 이 기본 선택을 사용자 선택으로 고정하지 않으므로 새 active Job이 나타나면 기본 대상도 갱신된다. Desktop 선택란 아래와 Mobile Job 선택 Sheet에는 별도의 Viewing 배지를 표시하지 않는다. Dropdown 변경 즉시 기존 viewer source를 가리고 선택 Job의 최신 Result를 연다. 별도 열기·닫기 action은 제공하지 않으며 Result Explorer 선택은 변경하지 않는다. 선택 Job에 Result가 없으면 Desktop과 Mobile 모두 중앙에 옅은 회색 VTK.js 대기 장면을 열어 파란 CMSL object와 결과 생성 대기 안내를 표시하고, 선택 Simulation의 event WebSocket을 유지한다. `resultReadyJobIds`에서 해당 Job을 확인하면 공유 Result 목록을 fresh read하고 새 Result를 자동으로 열어 대기 장면을 교체한다.
2. `resultId`별 Result detail은 page의 같은 in-flight request 또는 이미 선택된 detail snapshot을 Result Explorer와 Visualization 진입 경로가 재사용한다. 선택 session/simulation/result가 바뀌면 이전 응답은 렌더링하거나 새 workflow에 반영하지 않는다. Desktop·Mobile 모두 최신 Result 후보와 Job별 Result 연결에서 `status=failed`를 제외하지 않는다. 실행 성공 여부와 출력 존재 여부는 별개이며 실제 필드·콘텐츠가 있는 실패 결과도 기존 시각화 화면으로 연다. 출력이 없으면 기존 빈 상태/조회 오류를 유지한다. 관리자 시각화도 같은 원칙을 적용하고 viewer에 실제 `summary.jobStatus`(없으면 Result status)를 전달한다.
3. Result detail의 field 후보와 `GET /results/{resultId}/fields`, `GET /results/{resultId}/fields/{fieldName}/files`, `GET /results/{resultId}/fields/{fieldName}/timesteps`를 함께 사용해 field/timestep catalog를 만든다. 경량 detail의 `summary.fields`와 `summary.fieldSummaries`가 모두 비어 있으면 viewer 진입 전에 전용 adapter로 `/fields`를 한 번 조회한다. 이 목록까지 비어 있을 때만 필드 없음으로 처리하고 조회 오류는 준비 실패로 전달한다. 조회 도중 선택이 바뀌면 기존 generation/identity 검증으로 응답을 버린다. Desktop·Mobile에 동일하게 적용하고 반복 polling은 추가하지 않는다. 실제 timestep label은 files 응답을 우선하고 timesteps count와 함께 검증한다.
4. Owning Job이 `submitted|pending|running`이면 `/results/{resultId}/events/ws`의 `outputs` 채널과 현재 field를 구독한다. `snapshot|updated`가 오면 metadata HTTP를 fresh read하고, 최초 mount·visible focus·사용자 새로고침도 한 번 읽는다. 10초 metadata timer는 없다.
5. Current timestep의 root/piece 전체 manifest를 `GET /results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content`로 요청한다.
6. 응답의 root content와 `piece_files`, `total_piece_files`, encoding/media metadata를 검증한다. Chunk는 한 manifest snapshot에서 worker 최대 8개로 읽고 chunk 번호별 byte range 순서로만 조립한다.
7. Root `.pvtr`와 포함된 piece `.vtr` content를 browser의 VTK.js model로 변환한다. Content가 아직 준비되지 않았으면 로딩 상태를, 모델·PolyData·canvas render가 끝나지 않았으면 렌더링 상태를 유지한다. XML 파싱·모델 준비는 단일 Worker로 옮기고 완료 후에도 현재 선택과 활성 scene을 확인한다. vtk.js render 성공 뒤에만 rendered timestep을 갱신한다. 첫 frame은 작은 로딩 문구를 즉시 표시하고 이후에는 마지막 정상 장면을 유지하며 150ms 이상 대기할 때 같은 진행 문구를 보여준다. 전체 영역 배경·흐림·스피너는 사용하지 않는다.
8. 모든 VTK content load는 shared request cache의 단일 우선순위 queue를 통과한다. 현재 화면 요청, 일반 demand, 현재 주변의 strategy-window prefetch, 이웃 background 순으로 처리하고 같은 priority는 등록 순서를 유지한다. 사용자가 timestep을 옮기면 새 current 요청을 최상위로 승격하고 실행 중인 낮은 우선순위 요청도 중단해 즉시 로드를 시작한다. 현재값과 strategy 순서의 이웃 5개를 높은 우선순위 window로 먼저 준비한다. `next-first`는 가까운 미래 전체 뒤 가까운 과거 순서, `previous-first`는 가까운 과거 전체 뒤 가까운 미래 순서, `alternating`은 가까운 과거와 미래를 한 개씩 교차하며, 같은 순서로 나머지 전체 catalog를 계속 자동 저장한다. 기본값은 `next-first`다. Current 또는 strategy 변경 시 이전 window 밖의 buffer 요청과 background 순회를 취소하고 새 기준으로 다시 시작하며, 개별 background 실패는 건너뛰고 다음 timestep을 시도한다.
   - 시간 분석은 사용자가 지정한 시작·종료 timestep을 실제 catalog label로 검증하고, graph interval `N`에 따라 catalog 순서의 매 N번째 timestep과 범위 종료점을 sample로 선택한다. 선택 sample은 분석 tab이 열린 동안 오름차순 `demand` 요청하며 custom field의 참조 field도 timestep별로 함께 읽는다. 현재 화면 frame 요청이 이를 선점하면 같은 분석 sample을 다시 queue에 넣는다. Content는 shared byte-LRU/IndexedDB cache에만 저장하고 playback forward window에는 삽입하지 않으며, 분석 hook state에는 계산을 마친 경량 통계 sample만 남긴다. Phase fraction과 Mass check는 로드된 sample을 점진적으로 표시하되 CSV는 전체 선택 sample 로드가 끝난 뒤 활성화한다. Mass check는 적용 범위의 첫 sample을 기준값으로 사용하고 마지막 sample의 오차를 상태로 판단한다. 이 interval은 그래프 sampling 전용이며 viewer의 이전·다음 이동 동작에는 영향을 주지 않는다.
9. 명시적인 시각화 열기 전에는 vtk.js renderer나 Grid preview를 생성하지 않고 빈 안내 surface만 표시한다. 시각화를 연 뒤 Viewer가 field, timestep, colormap, camera, representation과 분석 도구를 vtk.js renderer 위에 렌더한다. Renderer 배경은 불투명 흰색이 기본이며 사용자가 toolbar의 색상 선택기로 변경하면 canvas, scalar bar 대비색과 PNG 캡처에 즉시 반영한다. Renderer shadow pass와 Main·Ground Plane·profile actor의 lighting은 비활성화하되 ambient/diffuse는 vtk.js 기본값을 유지한다. WebGPU에서는 전용 unlit mapper adapter가 lighting이 꺼진 actor의 normal input을 pipeline hash 전에 제거하여 카메라·표면 방향과 무관한 scalar 색상을 출력한다. 공용 render pass가 0-byte light buffer로 무효화되지 않도록 renderer automatic headlight는 유지하되 unlit actor 색상에는 관여하지 않으며, scalar 색상과 컬러바가 backend 양쪽에서 보존되어야 한다. 최초 WebGPU 데이터 pipeline은 즉시 render 뒤 다음 browser paint 직전에 활성 scene을 확인하고 한 번 더 render해 사용자 상호작용 없이 첫 scalar frame을 표시한다. Scalar bar는 CSS viewport 기준 47.52~73.92px 폭과 framebuffer pixel ratio를 반영한 font 크기를 사용하며 PC·모바일 모두 1px 검정 테두리를 표시한다. Job 실행 후 첫 실제 catalog timestep이 준비되기 전에는 활성 viewer 안에서 시뮬레이션 Grid의 물리 extent와 분리된 단일 quad의 반투명 정사각형 XZ Ground Plane을 vtk.js `PlaneSource`로 표시하며 polygon edge는 그리지 않는다. Files catalog의 중간 page는 실제 첫 label을 보장하지 않으므로 partial catalog만으로 current timestep을 자동 선택하지 않는다. 전체 label 수집이 완료된 뒤 정렬된 실제 최솟값을 첫 frame으로 선택해 timestep `0`이 존재하면 Ground Plane 다음에 반드시 `0`을 표시한다. 임시 Ground Plane은 timestep catalog에 포함되지 않는 pre-timestep 상태이며 자체 bounds와 canvas 종횡비로 표시하되 실제 Result의 초기 카메라 fit 완료 상태로 기록하지 않는다. 첫 실제 model을 actor에 연결하면 VTR model bounds의 각 축 중앙 좌표를 계산해 camera focal point와 position을 Grid 중앙에 맞추고, 해당 bounds와 실제 canvas 종횡비로 `parallelScale`을 다시 계산해 2% 여백 안에서 실험 Grid 전체가 화면을 채우게 하며, Result 전환 시 초기 fit 상태를 재설정한다. Timestep label 값과 무관하게 첫 실제 frame 렌더가 성공한 같은 scene update에서 임시 Ground Plane actor와 source를 제거하고 성공한 `resultId`를 viewer 수명 동안 보존한다. 같은 Result에서는 후속 effect가 실행되거나 Result가 재선택되거나 추가 frame이 렌더되어도 Ground Plane 제거 상태를 재확정하며, 아직 렌더 성공 이력이 없는 다른 Result를 열 때만 그 Result의 첫 frame 성공 전까지 Ground Plane을 허용한다. 기본 `surface`와 `wireframe`은 rectilinear polygon cell만 활성화하고, `points`는 vertex cell만 활성화해 선택 즉시 mapper topology와 actor representation을 함께 바꾼다. 대용량 격자는 축별 stride와 끝점을 보존한 구조적 샘플링으로 surface quad를 유지하며 실제 polygon을 만들 수 없는 데이터만 points로 폴백한다. PNG와 CSV 생성도 browser 기능을 사용한다. Desktop 시각화 상단 toolbar는 선택 pane의 재생 버튼과 `1|2|4분할` dropdown을 제공한다. 재생 설정 modal에서 실제 label 기준 시작·종료와 `pivot >= 1`을 선택하면 별도 player modal을 열고, 현재 frame과 뒤 7개를 rolling window로 shared VTK cache에서 읽고 모델까지 미리 준비한다. Pivot 1은 모든 label, 2는 한 label씩 건너뛰며 종료 label은 항상 포함한다. Player는 실제 frame 렌더 완료와 다음 frame의 모델 준비를 확인하고 마지막 렌더 완료부터 경과한 시간을 제외한 재생 간격으로 진행하며, 준비되지 않은 경우 현재 정상 frame을 유지한 채 buffering한다. 일시정지·처음부터·이전/다음·timeline 이동·`0.1~3배` 소수 직접 입력 배속(기본 1배 = 초당 2개)·반복·실패 frame 재시도를 제공하며 원래 pane의 selection은 바꾸지 않는다. Mobile presentation에서도 재생 버튼과 두 modal을 제공하며 조작 영역을 내부 scroll로 유지한다. Desktop 우측 Visualization sidebar는 자주 사용하는 핵심 workflow를 위에 두어 실험 진행과정·Job 선택·독립 AA_PFM_Input Preview·뷰어 도구 순으로 평면 disclosure를 배치한다. Mobile도 실행 탭의 우측 drawer에서 같은 진행과정을 표시하며 Job 선택은 기존 상단 toolbar를 사용한다. Mobile Job 선택은 시각화 상단 toolbar의 아이콘 버튼으로 진입하며 일반 dropdown 대신 하단 Sheet에서 Job을 선택하고 즉시 해당 Job의 최신 Result를 표시한다. 화면 분할은 우측 sidebar에 표시하지 않고 Desktop 시각화 상단 toolbar의 단일 dropdown에서 `1|2|4분할`을 선택하며, 현재 viewer 크기로 지원할 수 없는 mode는 기존 capability 판정에 따라 비활성화한다. 분할 viewer에서는 선택 pane의 공용 toolbar에 같은 dropdown을 유지한다. Mobile presentation에서는 화면 분할 control을 렌더링하지 않고 유효 mode를 `single`로 제한해 하나의 viewer만 표시한다. 뷰어 도구 disclosure는 필드 선택·기존 VTK 분석 도구·전기화학 전위 분석을 하나의 복합 영역으로 조립하되, 필드 선택과 전기화학 전위 분석을 기존 7개 분석 도구 navigation 항목으로 추가하지 않는다. 타임스텝 이동 간격 section은 제공하지 않으며 기본 이전·다음 이동, slider, 전체 timestep 레이블 개수와 직접 입력은 viewer toolbar가 소유한다. Slider의 전체 길이와 `max`는 캐시 완료 개수가 아니라 authoritative catalog의 마지막 실제 timestep을 사용하고, 마우스·터치 drag 중 thumb draft는 즉시 갱신하며 첫 이동과 이후 최대 100ms 간격으로 최신 위치에 가까운 실제 label을 선택해 화면을 갱신한다. 중간 위치는 하나의 pending 값으로 합치고 release에서는 최종 위치를 즉시 선택한다. Pointer cancel은 대기 중 이동만 버리고 마지막 preview를 유지한다. Keyboard 이동은 즉시 적용한다. Mobile에도 timestep slider를 표시하며 물리 시간 slider는 desktop에 유지한다. Catalog에 `0` 하나만 있으면 thumb를 표현 좌표 `1`의 최우측에 두며 다음 label이 발견되면 `0` thumb를 즉시 좌측으로 복귀시킨다. 현재 model의 물리 시간은 시각화 canvas 좌측 상단의 카메라 축 오버레이 오른쪽에 표시한다. Visualization 최하단의 24px 상태줄은 로딩·실패·취소, 선택 viewer의 현재 timestep과 짧은 Result 식별자, 현재 Result/field에서 완료된 timestep 수/전체 catalog 수의 `n/k` 숫자, IndexedDB의 현재 사용 byte 대비 browser 적용 한도 progress, 렌더/원본 point 수와 실제 렌더 방식을 가로 한 줄에 표시한다. IndexedDB 초기화 중과 사용할 수 없는 환경도 별도 문구로 표시하고, 좁은 폭에서는 상태줄 내부 가로 scroll로 보존한다. Job selector는 선택 변경 자체가 시각화 전환 action이며 별도의 열기·닫기·불러오기 취소 button을 제공하지 않는다. 전체 화면 action은 우측 sidebar가 아닌 열린 메인 시각화 영역 우측 상단에 둔다. 전체 화면 진입 시 main stage와 우측 Visualization sidebar를 함께 Fullscreen API 영역에 포함하고 우측 sidebar를 열며, 전체 화면 안에서도 기존 버튼으로 sidebar를 접고 펼치거나 폭을 조절할 수 있다. 열린 direct viewer는 다른 Job 선택 또는 session·Simulation 전환으로 교체·정리한다. Disclosure를 닫아도 custom field draft, 전기화학 전위 요청과 VTK tool portal target을 unmount하지 않는다.
- 카메라 축 오버레이는 vtk.js view matrix와 같은 오른쪽 기저인 `cross(viewDirection, viewUp)`으로 실제 월드 좌표의 양의 X/Y/Z를 화면에 투영하고 시각화 좌측 상단에 `X+|Y+|Z+` 부호와 함께 표시한다. 화면 법선 축의 부호는 화면 안쪽을 향하는 view direction이 아니라 focal point에서 camera 쪽을 향하는 방향으로 판정한다. `3D 회전|화면 이동|오브젝트 회전` 토글은 Desktop 우측 상단에 독립 배치하고 modifier 없이 왼쪽 drag를 각각 기본 drag, Shift+drag, Control+drag로 전달한다. 실제 Shift 또는 Control 입력은 선택 토글보다 우선해 기존 조작을 유지한다. 2D lock을 켜면 기본 drag와 Shift+drag를 화면 이동으로 사용하고 3D 회전 토글을 비활성화하며, Control+drag와 오브젝트 회전 토글은 현재 화면 평면 안의 회전을 유지한다. 2D lock을 끄면 기본 mode를 3D 회전으로 복원한다. 3D 회전 뒤 2D lock을 다시 켜는 전이는 진행 중인 pointer interaction을 종료한 뒤 camera를 선택 평면의 유한 focal point와 normal 축으로 재고정하고 렌더링을 계속한다. Mobile에서는 이 토글을 렌더링하지 않는다. 기본 XY/XZ/YZ camera는 각각 `+Z/-Y/+X` normal 쪽에 두어 양의 가로축이 화면 오른쪽, 양의 세로축이 위쪽에 오도록 한다. XZ의 `-Y` 방향은 PC·모바일의 초기 fit, Reset, 2D lock 재고정에 공통으로 적용한다. SVG의 아래쪽 양수 Y 좌표만 표시 시 반전한다.
- 전체 화면 표시 경계: Workbench 상단 navigation과 그 안의 Workspace·page action·logout, Results 실행 footer, 하단 Job log는 숨긴다. 기존 VTK viewer instance, 시각화 toolbar·상태줄과 우측 Visualization context panel은 유지해 시각화와 분석 작업만 제공한다. 상단 navigation의 Context action을 대신하는 전용 경계 toggle로 분석 panel을 접고 다시 펼칠 수 있다.
- 분석 도구 navigation: 단일 select/tab 대신 검색 가능한 카테고리별 `+ 분석 추가` 메뉴를 사용한다. 캔버스의 5개 바로가기는 카드 생성·펼침과 우측 패널 열기를 수행한다. 복수 카드의 설정·표시/활성·삭제는 독립적이며 [분석 workspace](analysis-workspace.md)를 따른다.
- 시각화 상단 toolbar는 두 행으로 나눈다. 첫 행에는 시간 탐색을 제외한 기존 field·표현·배경·카메라·refresh·2D lock·PNG control을 유지하고, 바로 아래 둘째 행에는 timestep/물리시간 slider, timestep 개수, 직접 timestep 입력/이동과 이전/다음을 모은다. Desktop의 이중 slider는 둘째 행에서 보조 control을 제외한 나머지 가로 폭을 모두 사용한다. 위 slider는 authoritative catalog의 최대 timestep을 `max`로 유지하면서 배열 index를 전체 범위에 정규화해 timestep 눈금을 동일 간격으로 표시하고, 아래 slider는 모든 content manifest의 `physical_time` 최솟값~최댓값을 기준으로 눈금·핸들을 실제 시간 차이에 비례해 배치한다. 어느 slider를 움직여도 가장 가까운 entry의 timestep 하나를 current state로 갱신하므로 두 핸들이 동시에 이동한다. 물리시간 manifest는 payload chunk를 받지 않고 장치 logical processor 수를 반영한 최대 16개 worker로 수집하며, 범위 확정 전에는 하단 slider만 비활성화한다. `physical_time`이 없는 entry는 보간하지 않는다. Mobile에서는 두 slider를 mount하지 않고 이 manifest 수집도 시작하지 않으며, 둘째 행에는 현재 timestep과 직접 입력/이동·이전/다음만 표시한다.
- 각 분석 카드에서 설정·결과·초기화·삭제를 제공한다. 설명은 메뉴와 카드에 표시하며 기존 도구의 anchored help preview와 그래프 확대/PNG도 유지한다. 새 계산은 현재 로드 모델만 Worker에서 분석하고 field/timestep 변경 시 이전 결과를 무효화한다. 상세 도구 범위와 제한은 [분석 workspace](analysis-workspace.md)를 따른다.
- Desktop에서 Probe 카드를 선택하면 crosshair와 hover 값 안내를 제공한다. 클릭은 해당 Probe 인스턴스에만 물리 좌표를 확정하고 각 카드에서 좌표·grid index·선택 field 값을 확인/내보낸다. 여러 Probe를 유지할 수 있고 Mobile에서는 tap으로 지정한다.
- Range 도구는 scalar 범위 설정과 범위 비교만 담당한다. Camera 2D lock은 viewer toolbar의 단일 control에서 변경하며 Range content와 Range 도움말에는 중복 control이나 설명을 표시하지 않는다.
- Profile 도구를 열면 별도 mode toggle 없이 입력을 활성화하고, idle callback을 지원하는 browser에서는 충분한 유휴 시간에 현재 model의 최근접 점 조회 구조를 미리 준비한다. Desktop pointer가 viewer 안에 있고 drag 중이 아닐 때 최근접 model point를 frame당 한 번 계산하며, 시작점이 없으면 포인터 안내가 `1`을, 시작점만 있으면 `2`를 제시한다. 키 입력과 아직 실행되지 않은 frame이 겹치면 최신 pointer를 동기 계산한 뒤 확정한다. `1`은 현재 후보를 시작점으로 확정하고 기존 끝점을 비우며, 이후 동일 profile actor가 포인터 후보까지의 선분을 실시간 preview한다. `2`는 시작점과 다른 후보만 끝점으로 확정해 선을 고정하고 profile sample·graph·CSV를 갱신하며, 동일점 또는 view 밖 후보는 이전 preview를 제거한 뒤 선택 대기 상태를 유지한다. 완료 뒤에는 `2`를 무시하고 `1`만 새 선분 선택을 시작한다. Camera drag 시작 시 오래된 후보와 preview를 비우고 pointer up 위치를 새 view 기준으로 다시 계산하며 wheel zoom 뒤에도 현재 포인터를 다시 투영한다. Pointer가 viewer를 벗어나거나 Profile에서 이탈하면 guide와 preview를 제거하되 확정 선분은 Profile 안에서 유지한다. Mobile 및 touch/pen 입력에서는 남아 있던 mouse hover 상태를 정리하고 guide와 keyboard listener 없이 Profile 활성 상태의 첫 번째·두 번째 tap을 시작점·끝점으로 사용한다.
10. Memory hot set이 250 MiB에 도달하면 LRU를 200 MiB까지 정리한다. Persistent cache는 사용자가 선택한 `1|2|4|8 GiB` 상한과 browser origin 가용 quota 중 작은 값을 실제 IndexedDB 한도로 사용한다. 한도를 넘기 전이나 설정 상한이 줄어들면 접근 시각이 가장 오래된 IndexedDB entry를 제거하고 새 timestep을 저장한다. Memory hit와 IndexedDB read는 해당 entry의 최근 접근 시각을 갱신한다.
11. 결과 Overview 중앙에는 선택 Result의 `ResultExplorerPanel`만 표시한다. Job/Result 목록은 같은 공유 snapshot과 선택 callback을 유지한 채 우측 `ResultContextPanel`의 결과 목록 disclosure로 이동하며, 좁은 panel에서는 wide table 대신 Job 제목·상태·상대 시각, Result 상태·짧은 ID와 필요한 icon action만 있는 세로형 compact row를 사용해 가로 overflow를 만들지 않는다. 실행 및 결과 관련 우측 panel에는 중앙 화면·상위 tab·좌측 sidebar의 기존 제어와 중복되는 별도 결과 작업 disclosure를 두지 않는다. Result 세부 카드는 Result ID·상태·완료 시각과 Job 상태·온도만 표시하며 직접 시각화를 여는 action은 제공하지 않는다. 별도의 시각화 field 선택 section, 파일 개수·Simulation 상태·전체 크기·현재 timestep·solid fraction·walltime, 기본 파일 목록, BASIC excerpt와 owning Job의 `AA_PFM_input.TXT` 미리보기도 표시하지 않는다. Visualization 하위 탭의 selector는 Job 선택과 해당 Job의 최신 Result 자동 표시만 담당한다. Result 파일 다운로드 action도 제공하지 않으며 Job 로그 조회는 하단 `JobLogConsolePanel`이 전담한다.
12. Job 로그는 Results 탭이 활성화된 동안에만 별도 `JobLogConsolePanel`에 표시한다. Desktop은 Visualization 하위 탭 로딩 시 panel을 접어 상단 resize 경계를 main stage의 가능한 최하단에 배치하고, 사용자가 이후 panel을 다시 펼치고 높이를 조절하게 한다. Mobile은 시각화 영역 바로 아래에 전체 폭 작업 로그 버튼을 배치하고, 버튼을 누르면 dim backdrop 위로 화면 하단 modal sheet를 slide-in한다. Sheet의 닫기 action, `Escape` 또는 backdrop 선택으로 로그를 닫으며 Mobile presentation 진입 시에는 닫힌 상태로 시작한다. 두 presentation의 Selector는 현재 Simulation의 공유 Job snapshot을 사용하고 선택 변경은 Result/Job workflow를 바꾸지 않는다. Active 대상은 REST bootstrap과 함께 `/jobs/{jobId}/monitor/ws`의 `log` 채널을 구독하고 terminal 대상은 fresh REST snapshot 뒤 정지한다.
13. Panel을 열면 `/log/sections` → `section=total_sections-1` → `/log/sections` 순으로 bootstrap하고 두 count가 같은 snapshot만 ready로 게시한다. `total_sections=0`이면 section endpoint를 호출하지 않고 recent-lines 또는 0줄 normal empty를 표시한다. 초기 화면은 최신 section부터 API `total_lines` 합계 50줄까지 과거 방향으로 조립한다. `409 LAB_JOB_ID_REQUIRED`도 normal empty이며 active log stream은 유지한다.
14. WebSocket `log_section|log_updates`를 순서대로 적용한다. Append content의 선행 newline을 보존하고 `has_more=true`는 non-null cursor의 HTTP backlog를 즉시 drain한다. `reset`, non-append/completion, identity/revision 단절은 count-stable strict REST snapshot으로 복구한다. 최신 index gap은 마지막 표시 다음부터 오름차순으로 읽고 target 도달 전에는 cursor update를 적용하지 않는다.
15. 로그 section 사이에는 번호나 별도 section UI 대신 `--------------------------------`를 넣는다. 사용자가 맨 위까지 스크롤하면 loading 상태를 표시하면서 현재 최소 section보다 하나 작은 번호부터 합계 50줄이 될 때까지 순차 요청한다. Window 전체 응답을 모아두지 않고 section 하나가 도착할 때마다 즉시 화면 위에 prepend하며, 매번 직전 높이와의 차이를 누적 보정해 읽던 위치를 유지한다. `section=0`에 도달하면 과거 조회를 종료한다.
16. 조회한 모든 section은 Job UUID별 탭 memory cache에 남긴다. Stable `section_id`별 본문/cursor/revision, 오래된 `0`부터 최신 방향으로 증가하는 stable index Map과 snapshot ready 여부를 분리하고 낮은 revision은 무시한다. Snapshot 조회 중 count가 변하면 cache를 ready로 게시하지 않고 최대 두 번 다시 읽는다. Count-stable한 최신 section이 검증되면 즉시 ready로 게시하며, 초기 50줄 과거 보강이 실패해도 최신 원문과 그때까지 연속으로 조립된 원문은 유지하고 과거 로드 재시도 상태만 표시한다. Panel을 닫거나 다른 Job을 본 뒤 돌아와도 같은 탭에서는 ready cache를 먼저 표시하지만 browser storage에는 저장하지 않는다.

- Selection: pane별 timestep은 page state에 반영하며, 동일 result viewer 재마운트나 metadata 갱신은 catalog에 남아 있는 사용자 선택을 첫 timestep으로 덮어쓰지 않는다.

- Validation: field/timestep/path encoding, content shape, `total_piece_files`, piece file 역할.
- Empty state: result/field/timestep 없음은 각 단계의 empty UI로 표시한다. Job이 없거나 첫 Lab log section 생성 전이면 하단 로그 영역에서 각각의 안내 상태를 표시한다.
- Error state: Metadata 또는 content load 실패는 해당 단계의 안전 오류와 retry를 표시한다. Viewer load 실패 시 마지막 정상 model을 유지한다. Job 목록 오류는 기존 option snapshot을 보존한다. 아직 생성되지 않은 Lab ID/section은 empty이고, 그 밖의 log HTTP/stream 오류는 마지막 cache와 수동 refresh를 유지한다. Contract/reset은 strict snapshot, transport 단절은 bounded reconnect로 복구하며 과거 50줄 오류는 별도 overlay로 다시 요청한다.
- Permission: result owner/admin backend 규칙.
- Retry/recovery: VTK content는 manifest/chunk 전체에서 추가 2회 예산과 2초·4초+jitter backoff를 공유한다. Prefetch는 재시도하지 않는다. Chunk `409`는 manifest를 한 번만 다시 받는다. Viewer는 오류 영역의 수동 재시도도 제공한다. Job 로그는 stream reconnect와 수동/strict REST recovery를 사용하고 cursor backlog는 API의 opaque 값만 사용한다.
- Side effects: server viewer/session resource를 만들지 않는다. VTK payload와 fetched Job 로그 section은 browser memory에서만 유지하며 로그 cache는 browser storage에 저장하지 않는다.
- Related API: Result detail/fields/files/timesteps/content, Job log

- Scalar bar 하단 설정 button과 비모달 설정 panel은 이동 frame의 자식으로 배치되어 drag·keyboard 이동과 resize를 따라간다. Panel은 컬러바 중심의 반대쪽에 붙이고 세로 위치에 따라 위·아래 끝을 맞추며, 전체 화면 backdrop이나 focus trap 없이 외부 pointer·닫기 action·`Escape`로 닫는다. Panel에서 field name과 tick value의 CSS 기준 폰트 크기와 색상을 각각 변경한다. 색상별 자동 모드는 현재 viewer 배경의 명도 대비색을 사용하고 사용자 지정 색상은 배경 변경 뒤에도 유지한다. 같은 설정 UI는 Desktop과 Mobile viewer에 적용한다.

- 시각화 toolbar 첫 행에서 `UI 끄기`를 누르면 모든 pane의 관찰용 표시를 함께 전환한다. 컬러바 본체와 좌표축·현재 물리시간은 남고 canvas 보조 UI, 분석 선분/입력, 분할 표시/handle, 전체 화면 버튼과 상태줄은 숨겨진다. 상단 toolbar와 외부 sidebar는 유지하므로 timestep 탐색과 `UI 켜기`를 계속 사용할 수 있다. 전환은 표시 상태만 바꾸며 renderer, 결과 로딩/캐시, 카메라, 컬러바 설정과 확정 분석값을 초기화하지 않는다. `UI 켜기`는 숨긴 UI를 복원한다. Desktop·Mobile의 기본값은 켜짐이며 browser storage에 저장하지 않는다.
- Range의 `manual` ↔ `auto-current`/`cached-global` 전환과 컬러맵·timestep 변경은 scene의 기존 color transfer function에 새 stop/범위를 적용한다. 변경 직후에도 컬러바 내부 mapper가 이전 참조로 build pass를 수행할 수 있으므로 객체를 교체·삭제하지 않는다. Scalar가 없는 frame은 색상 표시만 끄고, 색상표 삭제는 scene 종료의 renderer/mapper 정리 뒤에 수행한다.
- Sidebar 폭을 조절하면 단일·다중 계열 분석 그래프의 SVG 높이도 원본 `320:156` 비율에 맞춰 함께 변한다. 점·선·축 글자는 동일 비율로 확대/축소하고, hover 좌표와 안내 위치는 실제 SVG 영역을 기준으로 유지한다. 세로 공간이 부족하면 기존 sidebar scroll을 사용하며 그래프 card 자체를 눌러 맞추지 않는다.

- 분석 그래프의 `전체 화면` action은 선택한 그래프를 viewport 크기 modal로 연다. 현재 데이터·계열 색상·축·범례·hover를 유지하며 원래 그래프와 VTK renderer를 초기화하지 않는다. 현재 fullscreen root가 있으면 그 안에 portal하고, 닫기 또는 Escape로 닫으면 진입 버튼에 focus를 돌려준다. Desktop·Mobile에서 동일하게 동작한다. 그래프 또는 확대창의 `PNG` action은 클릭 시점 SVG를 snapshot하고 제목·축 설명·계열 범례를 추가해 흰 배경의 1600px 폭 PNG를 로컬 다운로드한다. Hover 안내/가이드와 action 버튼은 이미지에서 제외하고, 생성 중 중복 다운로드는 차단한다. 실패 시 해당 그래프에 오류 안내를 표시하고 같은 버튼으로 재시도할 수 있다. 기존 CSV 출력은 유지한다.

Probe 확정 결과는 기존 좌표·field 값 아래에 상별 분율 영역을 표시한다. 확인된 source가 있는 경우 Worker가 같은 격자 위치의 분율과 상별 상태를 생성하고 기존 카드 및 CSV/JSON에 전달한다. 모바일도 같은 표현을 사용하며 백분율은 제공하지 않는다. 현재 운영 viewer의 backend source 연결은 미완료이므로 분율 확인 불가 안내를 표시한다. 새 HTTP 요청이나 hover 기반 조회는 추가하지 않았다. 상세 계약과 검증 범위는 [분석 workspace](analysis-workspace.md)를 따른다.

## 11. 전기화학 전위 파생 분석

전위 필드 활성화와 원래 필드 복귀 시 `vtkFieldTransition`은 기존 actor 제거 전에 진행 중 입력을 종료한다. 변환·캐시 읽기 완료 시점과 이전 drag 종료가 겹쳐도 새 Grid는 이전 camera gesture를 이어받지 않는다. Desktop·Mobile 모두 2D lock 중 단일 mouse/touch/pen drag는 pan으로 동작한다. 브라우저가 pointer capture를 해제하거나 창이 focus를 잃으면 입력을 초기화하고 다음 drag를 허용한다. 두 손가락 확대·축소 후 한 손가락으로 돌아와도 현재 lock에 맞춰 pan/rotate를 다시 선택한다.

- Actor: result viewer 사용자
- Entry point: viewer의 전기화학 전위 분석 control
- Preconditions: source result/timestep, 필요한 source field

### Steps

1. 사용자 action은 source Result/timestep identity의 single-flight token을 먼저 확보한 뒤 완료 content cache를 비동기로 확인한다. useElectricPotentialConversion이 첫 await 전에 ref 잠금과 isRunning을 설정하므로 cache lookup 중에도 spinner와 disabled를 표시하고 같은 control의 중복 action을 받지 않는다. 캐시 조회가 실패하면 기존 서버 상태 조회/생성 경로로 진행한다. 각 await 뒤에 resultId·paneIndex·timestep과 작업 소유권을 확인하고, 선택 변경·unmount에서는 진행 중 분석을 abort하며 늦은 캐시 결과는 무시한다. 이전 작업의 finally는 새 작업의 잠금을 해제하지 않는다.
2. Cache에 완료 content가 있으면 POST 없이 선택 pane에 활성화하고, 없으면 `POST /results/{resultId}/derived-outputs/dohyen`으로 output timestep 생성을 요청한다.
3. Status가 `queued|running`이면 `/results/{resultId}/events/ws`의 `derived_outputs` 채널을
   선택한 실제 `outputTimesteps` label로 구독해 terminal lifecycle를 기다린다.
4. `completed` event가 오면 root/piece content manifest와 chunk를 조회한다. Lifecycle/content
   readiness GET polling은 사용하지 않는다.
5. field가 `ElectricPotential_V`, source timestep이 요청과 같은지 검증한다.
6. 기존 VTK content pipeline으로 조립하고 현재 operation token과 일치할 때만 선택 pane에 활성화한다.

- Error state: failed lifecycle의 error code/message 또는 content 형식 오류를 표시한다.
- Retry/recovery: 사용자 action 시작 시 기존 lifecycle을 HTTP로 한 번 복원하고, create 결과가 불확실할 때만 같은 lifecycle을 GET으로 한 번 확인한다. `queued|running` 대기는 Result WebSocket의 reconnect 정책을 따르며 주기 GET을 만들지 않는다. Completed 뒤 content `409`는 readiness polling으로 반복하지 않고 현재 operation을 오류로 끝내 수동 refresh에서 다시 확인한다. 이미 완료된 cache가 있으면 재생성 대신 activate-cached/restore 경로를 사용한다.
- Side effects: viewer pane의 derived source와 operation state.

## 12. 관리자 Result 탐색과 direct VTK

- Actor: admin
- Entry point: `/cmsl20043`의 Simulation/Result 관리 화면
- Preconditions: 선택한 Simulation 또는 Result, Result 읽기 권한

### Steps

1. 선택한 Simulation의 Result 목록을 읽고 Result detail metadata를 표시한다.
2. Result를 선택하면 `GET /results/{resultId}/fields`를 자동 조회해 authoritative field catalog를 구성한다. 조회 전에는 Result detail의 `summary.fields`만 임시 후보로 유지하고, 성공한 catalog가 도착하면 stale summary field를 교체한다. 파일 page는 사용자가 field를 선택할 때만 읽는다.
3. 파일 목록은 읽기 전용 metadata로만 표시하며 Result artifact 다운로드 action은 제공하지 않는다.
4. 사용자가 `Results & Visualization`의 선택 Result에서 `Visualization` 하위 tab을 열면 `/simulation2` 실행 탭과 동일한 `VisualizationWorkbenchView → ResultWorkspace → VtkResultViewer` 조립, Result adapter와 Result별 `VtkRequestCacheProvider` scope를 사용해 선택 timestep content를 직접 렌더링한다. `Summary`와 `Fields & Files`는 별도 하위 tab이다. Admin adapter는 Result/Job/field와 fullscreen 상태만 전달하며, Viewer의 toolbar·상태 bar·canvas 높이 계약은 실행 탭과 공유한다.
5. Field/timestep/colormap/camera/representation/background color는 browser viewer state로만 갱신하며 server viewer session을 만들지 않는다. VTK renderer 배경은 불투명 흰색이 기본이며 사용자가 변경할 수 있다. Desktop viewer는 공용 `rotate|pan|spin` 마우스 mode와 Shift/Control modifier 우선 규칙을 사용하고 Mobile에서는 mode 토글을 표시하지 않는다.
6. PNG와 CSV는 browser viewer 기능으로 생성한다.
7. Admin에서 다른 Result를 선택하면 generation과 Result ID를 확인해 늦은 metadata/content 응답이 새 선택을 덮지 못하게 한다.

Admin의 분석 도구는 실행 탭처럼 `visualizationToolsPortalElement`로 canvas 외부에 렌더한다. Desktop은 오른쪽 sidebar만 독립적으로 스크롤하며, 1024px 미만에서는 toolbar의 도구 버튼으로 같은 panel을 열고 닫는다. Panel을 닫아도 portal과 viewer를 unmount하지 않아 현재 field/timestep과 분석 상태를 유지한다. Canvas 높이를 도구 콘텐츠와 공유하는 inline 배치는 사용하지 않는다.

- Validation: Result/field/timestep identity, file path와 content manifest/chunk shape.
- Empty state: Result, field, timestep 또는 file이 없으면 해당 단계의 empty UI를 표시한다.
- Error state: Metadata/file/content 오류는 해당 panel 또는 viewer에 표시하고 마지막 정상 frame은 유지한다.
- Retry/recovery: direct VTK content는 일반 Result viewer와 같은 bounded retry/cache 규칙을 사용한다.
- Side effects: Result metadata와 VTK payload를 browser cache에 반영할 뿐 server visualization/export resource를 만들지 않는다.

확인된 HTTP 대체 계약이 없는 server animation, composite와 export는 Admin에서도 지원하지 않는다. Result 원본 파일 다운로드도 제공하지 않으며 browser viewer의 PNG/CSV 기능만 유지한다.

## 13. Feedback sheet

**2026-09-17 호환성 상태:** 아래 Steps는 현재 FE의 기존 Job 연결 구현이다. 최신 서버는
row의 최상위 `jobId`와 Job 목록 필터를 제거했다. 따라서 Steps 3·5·10의 Job 기반 요청과
실험 대시보드의 Job별 피드백 연결은 이관이 필요하며 서버 호환 완료 동작으로 읽으면 안 된다.
새로운 allowedRoles·코멘트·첨부는 FE 미구현이다. [최신 계약과 이관 범위](../api/feedback-forms.md).
서버는 모든 하위 리소스에 form 접근 역할을 검사하므로 목록에서 사라짐/404는 삭제 외에
접근 권한 변경일 수 있다. 기존 UI의 삭제 안내와 이 구분도 후속 구현 대상이다.

- Actor: 읽기는 인증 사용자, 관리는 `admin|kmu_cmsl`
- Entry point: `/simulation2/feedback-sheet` 또는 admin tab
- Preconditions: protected route, mutation은 권한 role

기존 시트 화면은 모든 접근 가능 form의 이슈를 모은 목록과 이슈별 댓글 화면으로 교체한다. 기능 전체는 `kmu_cmsl|admin`으로 제한한다. 새 이슈 동작에서만 공통 `연구 피드백` form이 없으면 생성하며 Job 연결은 자동 생성하지 않는다. 이슈 작성·수정 의도에서는 기존 서버 컬럼 계약으로 제목·내용 필수 항목과 누락된 선택적 첨부파일 항목을 준비한다. 사진·파일 UUID는 file 컬럼의 JSON 배열 문자열로 연결하며 예전 글에 제목이 없으면 내용을 제목으로 대체하지 않는다. 상세한 흐름, 파일 정리, 권한 경계와 검증은 [연구자 피드백 게시판](research-feedback-board.md)을 따른다.

### Experiment dashboard enrichment

`/simulation2/experiments`의 `useExperimentDashboardData`는 최상위 Simulation query와 현재 page의 detail, Job, Feedback annotation query를 조립하고 `useExperimentSimulationEvents`는 page-scoped 구독 집합을 소유한다. 초기 실패와 마지막 성공 snapshot을 유지한 재조회 실패를 구분하고 각 source를 `loading|error|complete`로 보존하며, 확인되지 않은 Job을 미실행·실패로, Feedback을 미작성으로 추측하지 않는다. Outcome 집계는 Job enrichment가 `complete`인 row만 사용하고 불완전 row를 `unknown`으로 구분한다. Page는 반환된 row의 필터·표현·CSV intent를 담당하며, 필터된 row가 있고 최상위 목록에 오류가 없고 모든 enrichment가 `complete`이며 관련 query가 refetch 중이 아닐 때만 CSV 내보내기를 허용한다. Simulation/Job의 초기·명시적·focus snapshot은 HTTP가 담당하고, 현재 page에서 Job 목록이 아직 없거나 active Job이 있는 Simulation은 `pollIntervalSeconds=5`인 event WebSocket의 전체 snapshot을 적용한다. Terminal·page 변경·unmount는 해당 구독과 과거 stream 오류를 정리하고, active subscription의 stream 오류는 row의 Job enrichment 오류로 표시한다.

## 14. 통합 관리자

모바일 관리자 목록은 카드 대신 항목 하단 수평선으로 구분하고 14px 제목과 상태만 먼저 렌더한다. CMS 자산을 제외한 icon-only 더보기를 선택하면 원본 항목 바로 아래에 결합된 detail/action card를 열며, CMS 자산은 inline detail을 유지한다. 관리자 overview의 모바일 노드 조회·health check 새로고침은 상단 header control만 사용하고 본문 텍스트 새로고침은 표시하지 않는다. 이 표현 상태는 API DTO, URL selection, query와 mutation lifecycle을 바꾸지 않는다. Simulation·Job·Result의 선택, account approval, CMS 편집/삭제, asset 선택, feedback sheet 선택은 기존 handler를 펼친 영역의 action에 연결한다.

- Actor: active admin
- Entry point: `/cmsl20043?tab=...`
- Preconditions: `GET /auth/me`가 active admin

### Steps

1. URL query를 tab/filter/page/selection state로 parse한다.
2. active tab에 필요한 TanStack Query만 enable한다. 특히 계정 요청 목록과 사용자 목록은 각각 해당 tab이 활성화될 때만 조회한다.
3. Overview는 system 상태를 HTTP로 조회하고 node count/CPU는 최초 HTTP snapshot 뒤 node monitor WebSocket으로 Query cache를 갱신한다. Requests/users/simulations 탭은 각 resource를 조회한다.
4. Simulations tab은 `simulationId`가 없을 때 filter·페이지네이션과 Simulation 요약 목록만 전체 폭으로 표시한다.
5. 목록의 상세 보기 action은 `simulationId`를 URL에 기록하면서 이전 `jobId`/`resultId`를 지우고, 선택 Simulation의 metadata·Jobs·Results를 읽기 전용 모달에서 표시한다. 모달은 `Overview | Jobs | Results & Visualization` tab으로 영역을 분리하고 조성/파라미터는 접이식 Markdown 프로필로 제공한다. Mobile/Tablet도 동일 기능과 가로 스크롤 tab navigation을 사용한다. `simulationId`가 포함된 직접 URL 진입도 같은 모달을 연다.
6. 상세 모달을 닫거나 선택 Simulation이 404이면 `simulationId`/`jobId`/`resultId`를 한 번에 지워 selection-scoped query와 WebSocket 구독을 중단한다. 별도의 modal-open boolean은 두지 않는다.
7. mutation 성공 시 canonical parent ID로 관련 query key를 invalidate/refetch한다. URL의 Job/Result가 선택된 상위 Simulation과 실제로 연결되지 않으면 선택을 지우고 read/write를 차단한다.
8. 선택 Simulation의 초기 Job 목록 `sync=true`, 선택 Job detail/events `sync=false` snapshot을 읽은 뒤, Admin은 `pollIntervalSeconds=10`인 Simulation event WebSocket의 전체 Simulation/Job snapshot을 Query cache에 적용한다. 선택 Job 상태가 바뀌면 persisted events를 HTTP로 한 번 재조회하고 새 `resultReadyJobIds`는 Result 목록을 한 번 갱신한다. 수동 refresh와 visible/focus 복귀는 single-flight HTTP snapshot을 한 번 읽는다. Simulation/Job 선택 변경, terminal snapshot과 unmount는 구독을 정리한다. Terminal Job은 전용 async recovery가 events → pre-Result Job detail → Result domain → post-Result Job detail → parent Simulation → exact Job 목록을 await 순서로 수렴시킨다. Result가 아직 생성되지 않았으면 abort 가능한 3~30초 delay를 사이에 두되 요청을 겹치지 않고 최대 8회 또는 180초에서 종료한다.
9. CMS/feedback tab은 기존 feature page를 embedded mode로 재사용한다.
10. CMS members/alumni/pages/popups 목록은 초기 조회 실패와 기존 snapshot을 유지한 재조회 실패를 구분하고 수동 재시도를 제공한다. `useCmsRecordDelete`는 resource별 exact row의 pending ID와 ref lock을 소유해 반복 삭제와 편집·추가를 잠그고, 실패는 목록을 비우지 않고 별도 오류로 표시한다.
11. 현재 설정 프로필은 실행 가능 여부와 무관하게 저장된 값을 표시한다. Job 상세의 제출/최종 프로필은 각 Job snapshot을 사용하며 현재 Simulation 값으로 대체하지 않는다. 실제 실행 입력은 `JobInputPreview`의 기존 공유 요청·취소·재시도 흐름으로 `GET /jobs/{jobId}/input`에서 읽는다. 파일이 없거나 준비 중이면 해당 상태를 표시하고 JSON이나 현재 설정으로 대체하지 않는다. 관리자 UI에서 `GET /simulations/{id}/input-preview`와 `JobDetail.inputFile`의 내부 제출 요청 JSON 표시는 제거했다.
12. `useCmsAssetDelete`는 CMS asset hard delete의 고정 target과 ref lock을 소유한다. 화면은 파일명, 전체 경로와 Asset ID 확인 dialog를 표시하고 confirm에서만 dispatch한다. 실패 시 target과 선택을 유지해 취소 또는 명시적 재시도를 허용하며 `409 CONFLICT`는 참조 중인 자산 안내로 표시한다.
13. CMS content 화면의 명예교수 하위 탭은 `GET /api/v1/cms/pages/emeritus`로 page document를 불러와 `profiles[]`를 공개 순서대로 목록에 표시한다. startup bootstrap 직전의 `404 NOT_FOUND`만 optional CMS adapter가 빈 page state로 좁혀 최초 등록 진입을 허용하며, 그 밖의 조회 오류는 오류·재시도 상태로 보존한다.
14. 명예교수 등록·수정 form은 교수 profile 항목 중 `experience` 경력만 제외하는 전용 editor를 사용한다. 신규 등록은 `profiles[]` 끝에 추가하고, 수정은 선택한 배열 항목만 교체하며, 삭제·순서 변경을 포함한 모든 mutation은 `PATCH /api/v1/admin/cms/pages/emeritus`로 ordered array 전체를 저장한다.
15. faculty page 저장은 원본 page/profile JSON object에 알려진 field만 반영해 편집기가 알지 못하는 field를 보존한다. 프로필 이미지는 먼저 CMS asset을 선택한 뒤 `profile_image_asset_id`로 연결하고, 제거 시 기존 asset ID와 URL field를 함께 제거한다.
16. Member 편집은 canonical `position=Researcher` 선택지를 제공한다. Alumni 편집은 기존 `degree` 값을 보존하면서 `Research Professor`를 선택할 수 있고, 대표 사진 교체는 `image_asset_ids=[assetId]`, 제거는 `image_asset_ids=[]`로 저장한다.
17. CMS content 목록과 수정 form의 label, loading/error/empty/success 상태는 `LanguageProvider`의 EN/KO 상태를 사용한다. 인물 입력값 자체는 언어별로 복제하지 않는다.
18. `/cmsl20043?tab=publication-popups`는 Desktop과 Mobile 모두에서 PDF와 HTTP(S) 링크를 입력받는다. Mobile top-level navigation은 별도 icon button으로 열리는 modal에서 모든 `AdminTab`을 제공하되 동일 URL state와 query enable 조건을 사용한다. tab 선택 뒤에는 modal을 닫고 선택한 화면을 표시한다. `pdfFirstPageImage.ts`가 PDF page 1을 최대 1200×1697px JPEG로 browser-local 변환하고, `EditPopupPage`는 생성된 JPEG만 `POST /api/v1/admin/cms/assets/uploads`로 업로드한 뒤 기존 `popups.image_asset_id`, `title`, `link_url`, `is_active`를 저장한다. 선택한 PDF 원본 bytes는 CMS/API로 전송하지 않는다.

- Validation: query의 허용 enum/page/size를 `adminUrlState.ts`가 정규화한다.
- Empty state: 각 panel이 성공한 빈 snapshot일 때만 독립 empty state를 표시한다.
- Error state: auth, 초기 query, snapshot을 유지한 재조회, mutation 오류를 panel/guard 수준에서 구분한다. 명예교수 저장에서 page `404`가 반환되면 API server의 bootstrap 미적용 상태임을 EN/KO로 안내하며 입력값을 유지한다.
- Permission: UI와 backend 모두 admin 검사; node/feedback의 `kmu_cmsl` 권한이 admin 전체 권한으로 확대되지 않는다.
- Retry/recovery: 수동 refresh, Admin/Experiment Simulation WebSocket의 bounded reconnect, event-triggered one-shot HTTP 보강, terminal Result materialization의 bounded async recovery, mutation별 재시도.
- Side effects: URL replace, query invalidation, PFM resource mutation.

## 15. 문의 폼과 외부 EmailJS

- Actor: 공개 사이트 방문자
- Entry point: `/contact`
- Preconditions: 3개 `NEXT_PUBLIC_EMAILJS_*` 값 설정

### Steps

1. name, email, subject, message를 browser에서 검증한다.
2. 첫 오류 field에 focus를 이동하고 오류 summary를 표시한다.
3. 통과하면 `lib/contactEmailClient.ts`가 환경 설정과 EmailJS browser SDK `sendForm` 호출을 소유한다. Component의 ref lock은 같은 render tick의 중복 발송을 차단한다.
4. 성공 시 form을 reset하고 localized success message를 표시한다.
5. 실패 시 provider error text를 노출하지 않고, 입력 보존과 재시도 방법을 포함한 localized error message를 표시한다.

- Validation: required field와 email 형식.
- Empty state: 초기 빈 form.
- Error state: build 시 env 누락은 client module 설정 오류; runtime 전송 실패는 SDK 원문을 숨긴 form alert.
- Permission: public.
- Retry/recovery: 사용자가 내용을 유지한 채 다시 제출.
- Side effects: EmailJS 외부 전송. PFM DB 변경 없음.

EmailJS 설정·SDK 호출·provider 실패 매핑은 전용 client 경계에 두고, 공개 page component는 form state와 사용자 피드백만 소유한다.

## 16. Workbench disclosure와 Workspace overlay

공개 홈으로 돌아갈 때는 Desktop toolbar의 로그아웃 왼쪽 또는 Mobile 더보기의 로그아웃 앞 `홈 페이지로 이동` 텍스트 링크를 선택한다. 영어 설정에서는 `Go to home page`다. 두 경로 모두 `https://cmsl.kookmin.ac.kr/`으로 이동하며 인증 세션을 종료하지 않는다.
검증: 두 표시 경로는 동일한 `Simulation2Page`의 링크를 사용한다. 링크는 저장·API 요청이 없어 부분 성공 상태가 없고, 목적지 연결 실패는 브라우저의 일반 탐색 실패로 남는다. 기존 세션 문맥은 로그아웃 action과 분리되어 있다. ESLint, TypeScript, Vitest(130개 파일·1091개 테스트), Next.js production build가 통과했으며 브라우저 클릭 검증은 수행하지 않았다.

- Actor: `/simulation2` workbench 사용자
- Entry point: workbench 재접속, Workspace 채팅 세션 아이콘/edge hover 또는 context section/Job log panel toggle

### Steps

1. Client hydration 뒤 `pfm-workbench-preferences-v1`의 version과 boolean disclosure 값을 검증한다.
2. 저장값이 있으면 desktop 우측 Context, 우측 section과 하단 Job log panel의 open 상태를 복원하고, 없거나 유효하지 않으면 component 기본값을 사용한다.
3. 좌측 Workspace는 저장값과 무관하게 `/simulation2` 진입 시 닫힌 상태로 시작한다. Chat / Parameters 탭에서는 채팅 세션 아이콘 click 또는 hover와 fine pointer를 지원하는 환경의 왼쪽 12px edge로 mouse pointer가 진입하면 main stage보다 높은 z-index에서 열리고, main stage의 위치와 폭을 변경하지 않은 채 그 위를 동적으로 덮는다. 1280px 이상에서는 두 방식 모두 Workspace 외부 grid에 blur 없는 16% dim backdrop을 표시한다. 1280px 미만의 hover preview는 grid 안에서 열리며 modal backdrop, 본문 inert, 스크롤 잠금과 자동 focus 이동을 적용하지 않는다. Edge hover로 열리는 동안에는 12px 감지 영역을 Workspace 폭까지 임시 확장하고 backdrop은 pointer event를 받지 않아, slide-in 애니메이션보다 빠른 pointer 이동이나 backdrop hit-test가 열기 상태를 즉시 닫지 않게 한다. Pointer가 실제 Workspace 폭 밖의 main stage로 이동하거나 session을 선택하면 자동으로 닫는다. 아이콘으로 수동 연 경우에는 backdrop이 pointer event를 받고 command 아이콘이 hover style을 유지하며, 아이콘 재클릭, `Escape` 또는 backdrop click은 Workspace를 닫고 command 아이콘으로 focus를 복귀시킨다.
4. Workspace open/close와 폭 조절은 중앙 main grid track, 우측 Context panel, API와 workflow state를 변경하지 않는다. 좌측 sidebar에는 그림자를 적용하지 않는다.
5. 사용자가 영속 구조 disclosure를 접거나 펼치면 해당 stable key만 갱신하고 다른 preference는 유지한다.
6. 1280px 미만의 버튼으로 연 좌·우 drawer는 modal overlay이며 layout mode 진입 시 Desktop/compact별 마지막 명시적 open 상태를 복원한다. Edge hover 가능 여부는 viewport 폭이 아니라 `(any-hover: hover) and (any-pointer: fine)`으로 판단하고 실제 mouse pointer의 버튼이 눌리지 않은 진입만 허용한다. Modal drawer나 main-stage snap이 활성 상태일 때는 hover로 열지 않는다. Hover 기능이 비활성화되거나 현재 입력 capability를 잃으면 자동 preview만 닫는다. 터치에서는 기존 버튼 drawer를 유지하며 prefers-reduced-motion 설정은 그대로 존중한다.
7. 저장 실패는 영속 UI toggle을 막지 않으며 현재 component state로 계속 동작한다.

- Validation: schema version 1, stable key 조회 시 boolean 여부.
- Side effects: browser `localStorage` 갱신만 수행하며 API 호출과 workflow/server state 전이는 없음.
- Persistence: browser profile 범위. Workspace 명시적 open과 panel 크기는 browser-local로 저장한다. 활성 navigation, 일반 modal/form state와 resource identity는 저장하지 않음.

## 17. Workbench browser-local 설정

마지막 UI layout 복원: sidebar와 로그·분석 바로가기의 펼침 상태, sidebar 폭, 채팅/파라미터·시각화 분할 비율, 로그·채팅 popup 크기를 browser-local로 복원한다. 전체 작업영역은 viewport 높이에 고정하며 하단 높이 조절 handle과 저장된 작업영역 높이는 사용하지 않는다. 로그는 실행 탭 재진입 시 강제로 닫지 않는다. Hover·일시적 fullscreen 전환·viewport clamp는 저장 의도를 바꾸지 않으며 일반 modal/실험 데이터와 선택 ID는 저장하지 않는다. 자세한 key와 범위는 [layout 저장 모델](../database/schema.md#localstorage-pfm-workbench-layout-v1)을 따른다.

설정은 `/simulation2`에만 적용한다. 공개 페이지로 이동하면 DOM 토큰·개인화 속성을 복원하고 모션·알림은 기본 동작으로 돌아간다. 재진입 시 저장값을 복원하며 언어 변경·import·reset은 IDE 전용 `pfm-simulation-language`만 갱신해 공개 `app-language`를 보존한다.

편의 단축키의 기본값과 실행 범위는 [UI Preferences](ui-preferences.md#편의-단축키)를 따른다.
공유 Provider의 binding에 대해 활성 owner의 handler만 등록한다. 페이지는 탭·채팅·로그·UI 표시를,
선택된 viewer는 분석 도구와 바로가기 펼침 상태를 갱신하며 숨겨진 pane은 반응하지 않는다.
입력·조합·반복·메뉴·modal·튜토리얼 중에는 실행하지 않는다(API 호출 추가 없음).

- Actor: `/simulation2` workbench 사용자
- Entry point: Desktop 최상단 navigation의 설정 icon, Mobile bottom navigation의 설정 탭 또는 열린 시각화 toolbar 1열의 톱니바퀴 `뷰어 설정`

### Steps

1. Client hydration 뒤 `pfm-workbench-settings-v1`의 version, shortcut binding, GPU renderer, geometry detail, render resolution, IndexedDB cache 상한, 서버 전송 `vtkTransferGzip` boolean, background strategy와 Result retention enum을 검증한다. Version 1~8은 기존 UI·단축키·렌더러·용량 설정을 보존하고 로컬 압축 설정을 제거하며 서버 gzip을 기본 활성화한다. 다음 저장은 version 9다. Version 4의 memory cache 값은 의미가 다른 IndexedDB 상한으로 이관하지 않고 기본 4 GiB를 사용한다.
2. Page mount에서 detached canvas의 WebGL context와 secure context의 `navigator.gpu` high-performance adapter/device 생성을 비동기로 확인한다. 검사 중에는 명시 backend option을, 검사 뒤 지원되지 않는 WebGL/WebGPU option을 시각화 toolbar의 뷰어 설정 panel에서 비활성화한다.
3. Desktop 환경설정은 viewport 높이를 제한한 2-pane Settings Modal, Mobile 설정은 기존 전체 작업영역 page로 표시한다. 두 presentation은 언어, UI 개인화, 탭·창·분석 도구 shortcut과 UI import/export/reset을 공유한다. 상세 흐름은 [UI Preferences](ui-preferences.md)를 따른다. 실제 시각화가 열리면 toolbar 1열의 톱니바퀴 `뷰어 설정` button이 viewport portal의 비모달 panel을 열고 `자동(WebGPU 우선)|WebGL|WebGPU`, 구조 보존 point budget `7.5만|20만|50만|원본`, framebuffer scale `50|75|100%`, IndexedDB 상한 `1|2|4|8 GiB`, 전송 `gzip 다운로드 (기본)|원본 다운로드 (느림)`과 원본 선택 경고, `다음 스탭 우선|이전 스탭 우선|앞뒤 교차 우선` strategy와 `결과 간 캐시 유지|이전 캐시 초기화` policy를 모두 표시한다. Desktop trigger는 icon과 이름, Mobile은 같은 첫 행의 icon-only trigger를 사용한다.
4. `auto`는 확인된 WebGPU를 우선하고 지원되지 않는 명시 선택은 사용 가능한 backend로 fallback한다. Renderer 변경은 모든 pane의 vtk scene을 정리한 뒤 선택 backend로 재생성한다. WebGPU는 device initialized event 뒤에만 scene을 ready로 게시한다.
5. Geometry detail 변경은 현재 content를 선택한 point budget으로 다시 구조적 샘플링한다. Resolution 변경은 CSS viewport를 유지한 채 `devicePixelRatio × scale`로 framebuffer를 즉시 resize해 GPU pixel fill 비용을 조절한다.
6. 사용자가 shortcut 키를 변경할 때 기존 action과 충돌하면 form에서 오류를 표시하고 변경을 거절한다. 사용 가능한 키는 기존 binding action에 전달한다. 입력 control, contenteditable, dialog/alertdialog 안에서는 global shortcut을 처리하지 않으며 Node Monitoring 권한이 없으면 해당 binding을 실행하지 않는다.
7. VTK cache strategy를 변경하면 모든 viewer pane이 새 값을 받아 현재 timestep 기준 background 순회를 취소하고 다시 계산한다. `next-first`는 가까운 다음부터 먼 다음, 가까운 이전부터 먼 이전 순서이고, `previous-first`는 그 반대이며, `alternating`은 가까운 이전과 다음을 한 개씩 교차한다. 현재 timestep demand는 항상 이 background 순서보다 우선한다.
8. IndexedDB cache 상한을 변경하면 `VtkRequestCacheProvider`가 새 byte ceiling을 persistent adapter에 전달한다. Adapter는 browser가 허용한 origin quota에서 다른 app storage 사용량을 제외한 가용 용량과 사용자 상한 중 작은 값을 실제 한도로 정한다. 한도가 감소해 현재 영속 사용량을 초과하면 직렬 write queue에서 기존 access LRU 순서대로 과거 entry를 제거한다. 새 entry는 identity로 저장하고 기존 gzip-json entry는 해제해 읽는다. 서버 전송 gzip 설정은 다음 다운로드부터 적용하며 기존 cache를 삭제하지 않는다. Memory hot set은 설정과 무관하게 250/200 MiB로 유지한다.
9. Retention이 `retain-across-results`이면 Result를 바꿔도 shared memory와 IndexedDB content cache를 유지한다. `clear-on-result-change`이면 마지막으로 열었던 non-null Result ID와 새 Result ID가 다를 때 진행 중 요청과 memory cache를 비우고 IndexedDB 직렬 queue에서 content와 통계를 초기화한다. Viewer를 닫아 scope가 null이 된 구간은 마지막 Result ID를 유지한다.
10. 각 변경은 현재 탭에 즉시 반영하고 전체 settings payload를 `localStorage`에 저장한다. 저장 실패 시 in-memory 설정은 유지한다.

- Validation: schema version 9의 uiPreferences는 [UI 모델](ui-preferences.md)을 따르며, shortcut은 중복 없는 `1..9|Shift+1..9|A|C|L|U|null`, renderer는 `auto|webgl|webgpu`, geometry는 `performance|balanced|quality|original`, resolution은 `0.5|0.75|1`, IndexedDB cache size는 `1|2|4|8 GiB`, `vtkTransferGzip`은 boolean(기본 true), strategy는 `next-first|previous-first|alternating`, retention은 `retain-across-results|clear-on-result-change`.
- Side effects: browser `localStorage`, IndexedDB byte ceiling·새 entry storage encoding, cache request 순서와 Result 전환 시 선택적 memory/IndexedDB clear만 갱신하며 설정 변경 자체의 API 호출과 workflow/server state 전이는 없음.
- Persistence: 현재 머신의 browser profile 범위이며 사용자 계정이나 다른 browser로 동기화하지 않음.

## 18. Workbench 도움말과 mock 튜토리얼

- Actor: `/simulation2` workbench 사용자
- Entry point: Desktop Workbench 상단의 도움말 메뉴
- Preconditions: 없음. 실제 PFM resource 선택과 무관하게 연습 가능

### Steps

1. 워크벤치에 진입하면 튜토리얼을 자동으로 열거나 참여 여부를 묻지 않는다.
2. 데스크톱 도움말에서 `체험형 튜토리얼`을 선택하면 전체 화면 연습을 시작한다.
3. `기능 설명`은 파라미터, 실행, 결과 분석과 시각화 캐시의 개념을 읽기 전용으로 표시한다.
4. 튜토리얼을 열면 여백·최대폭·모서리가 없는 100vw × 100dvh Dialog surface를 만들고 실제 workbench와 분리된 mock 상태를 초기화한다. 별도 mock layout을 렌더링하지 않고 production의 `PfmWorkbenchLayout`, primary tab, chat, parameter, result viewer, context panel과 Job log presentation component를 동일한 트리로 조립한다.
5. 사용자는 집 아이콘과 `Workspace` 라벨이 결합된 production 버튼으로 고정 overlay를 열고 mock session row를 선택한 뒤 panel 내부의 production 닫기 버튼으로 작업 영역에 복귀한다. 이어서 실제 `ChatPanel` composer의 전송 action으로 정적인 LLM 응답을 만들며 chat message 또는 LLM 요청은 전송하지 않는다.
6. Chat / Parameters 통합 작업면의 오른쪽 `ParameterSectionTabs`에서 production parameter field CSS를 사용하는 option을 선택한다. Option을 켜면 같은 form layout에 종속 magnitude field가 나타나며 tutorial-local 값만 변경하고 Simulation parameter를 저장하지 않는다.
7. production Results 탭으로 이동한 뒤 footer의 split Run 본문을 누르면 자동 실행을 모의 수행한다. 분리된 위쪽 화살표는 실제 화면과 같은 자동/MPI 수동 실행 option을 보여준다. 모의 실행 완료 뒤 Job 기준 selector의 현재 Job 시각화가 별도 열기 action 없이 자동으로 표시되며 Job 생성이나 Result 조회는 수행하지 않는다.
8. `VisualizationWorkbenchView`와 `VtkViewerToolbar`, 우측 Viewer tools, 하단 status bar 및 Job log panel 조합이 표시되면 toolbar 둘째 줄의 긴 timestep control을 옮기고 우측 분석 action을 선택해 연습을 완료한다. VTK content request, IndexedDB cache read/write와 분석 API는 수행하지 않는다.
9. 진행 중에는 target DOM bounds를 전체 화면 Dialog 내부 tutorial 작업영역에 clamp한 네 방향 dim layer와 focus frame을 표시하고 현재 target만 pointer 입력을 받는다. 안내 카드는 target 반대 영역에 배치하며 단계별 목적, 실제 동작과 주의점을 함께 설명한다. 카드 폭은 기존의 1.4배인 기본 546px·720px 이하 490px을 상한으로 사용하고, 높이는 콘텐츠에 따른 자동 높이를 사용한다. 화면보다 커지면 viewport 여백 안으로 제한하고 내부 스크롤한다. 본문·상세·주의·클릭 안내는 각각 14px·13px·12px·13px이며 회색 설명은 진한 회색으로 표시한다.
10. 사용자는 헤더의 `튜토리얼 종료`, Dialog close 또는 완료 화면의 `마치기`로 언제든 닫을 수 있다. 다시 열거나 `다시 연습`을 선택하면 단계와 모든 mock 상태를 처음부터 초기화한다. `prefers-reduced-motion` 환경에서는 spotlight와 안내 진입 애니메이션을 제거한다.

반응형 회귀 보완: fullscreen marker로 공통 Dialog의 최대 높이/여백 규칙을 제외하고 visual viewport 전체를 사용한다. 안내 카드의 최대 높이는 target 반대편의 실제 공간만 사용한다. Mock surface도 실제 mobile tab presentation을 전달받으며 해당 presentation에서는 옵션 단계가 파라미터 탭으로 전환된다. Timeline 연습 후에는 mock 작업영역에만 `pfm-open-analysis`를 전달하여 compact 서랍 안의 분석 버튼을 드러낸다. 저장된 패널 상태와 모바일 도움말 메뉴의 기존 진입 정책은 변경하지 않는다.

- Validation: 현재 단계 target과 click target의 일치 여부를 component에서 확인하고, spotlight 측정 결과는 전체 화면 Dialog 내부 tutorial 작업영역의 padding 안으로 제한한다.
- Empty/error state: 외부 데이터가 없으므로 별도 loading/error state가 없다.
- Side effects: 연습 상태는 열린 창 안에서만 관리한다. 실제 실험과 서버 데이터를 변경하지 않는다.
- Persistence: 튜토리얼 방문 여부와 연습 진행 상태를 저장하지 않는다.

## 19. Results 플로팅 채팅 최초 안내

Mobile에서도 Chat 이외의 탭에서 floating trigger/popup을 제공하며, 하단 Chat 탭도 유지한다. 최초 spotlight 안내는 Desktop에서만 표시한다.
Desktop popup이 열린 상태에서 Mobile로 전환하면 기존 popup의 visibility cleanup으로 닫는다.

- Actor: `/simulation2` Results 탭을 처음 사용하는 사용자
- Entry point: 실제 Workbench의 Results 탭
- Preconditions: Desktop presentation에서 플로팅 채팅 trigger가 mount되어 있고 최초 튜토리얼 prompt 및 전체 화면 튜토리얼이 닫혀 있음

### Steps

1. Results 탭에 진입하면 `pfm-floating-chat-first-use-v1`을 검증한다. 값이 없거나 schema가 유효하지 않으면 `pending`을 저장한다.
2. 도움말 메뉴가 준비되기 전이거나 전체 화면 튜토리얼이 열려 있으면 채팅 안내를 시작하지 않는다. 닫은 뒤에도 Results 탭에 있을 때만 이어서 표시한다.
3. `FloatingChatPopup`이 전달한 실제 trigger element의 viewport bounds를 따라 네 방향 dim layer와 원형 focus frame을 표시한다. Button drag, viewport resize와 fullscreen portal 변경에도 위치를 다시 측정하며 강조 구멍만 pointer 입력을 받는다.
4. 사용자가 강조된 실제 플로팅 채팅 버튼을 누르면 기존 compact chat popup을 열고 상태를 `handled`로 저장한 뒤 spotlight를 즉시 제거한다. 안내 전용 복제 버튼이나 별도 닫기 action은 만들지 않는다.
5. Button을 열기 전에 다른 탭으로 이동하면 spotlight만 숨기고 `pending`을 유지한다. 다음 Results 진입에서 다시 표시하며, `handled` 뒤에는 같은 browser profile에서 다시 표시하지 않는다.

- Validation: 실제 탭은 `results`, tutorial 상태는 `ready && !blocking`, target element는 mount된 실제 플로팅 채팅 trigger여야 한다.
- Side effects: versioned browser `localStorage` marker와 popup/spotlight React state만 변경한다. API, 채팅 메시지, workflow와 server resource는 변경하지 않는다.
- Persistence: 현재 browser profile 범위의 `pending|handled`만 유지하며 사용자 또는 resource ID를 저장하지 않는다.

### 실행 버튼과 플로팅 버튼 숨김 (2026-09-18)

- Desktop/Mobile 공통으로 시작 요청 직후, 실행 검토 창이 열린 동안, 제출 상태 확인 중, 활성 Job(`submitted|pending|running`)과 취소 요청 처리 중에는 시작 버튼과 실행 방식 메뉴를 렌더링하지 않는다. 기존 `isWorkflowJobActive` 판정과 제출 불확실 상태를 실행 가능 조건에도 반영한다.
- 완료·실패·취소가 확인되거나 시작 요청이 실패/취소되면 시작 버튼을 다시 표시하며, 기존 파라미터 검증에 따라 활성화한다. 중단 버튼과 모바일 로그 버튼은 기존 조건을 유지한다.
- 플로팅 버튼을 마우스 또는 터치로 4px 넘게 드래그하면 가시 화면 하단 중앙에 휴지통을 표시한다. 버튼 중심이 휴지통 안에 있는 상태에서 놓으면 열린 채팅창을 닫고 버튼을 숨긴다. 화면 safe area를 반영한다.
- 휴지통 밖 드롭, pointer 취소, capture 손실은 삭제하지 않는다. 드래그 직후 발생하는 click은 채팅을 열지 않는다.
- 숨김은 현재 페이지 컴포넌트 수명 동안 유지한다. 탭 전환이나 화면 폭 변경으로 복원하지 않으며 페이지 재진입/새로고침으로 초기화된다. 채팅 데이터와 서버 리소스는 삭제하지 않는다.

### 플로팅 채팅창 크기 조절

- 플로팅 채팅 trigger는 Desktop·Mobile과 UI 배율/밀도 설정에 관계없이 72×72px 정원(반경 50%)이며 내부 아이콘은 32×32px이다. 공통 버튼의 auto height·padding·icon size보다 우선하는 전용 치수를 사용하고 동일한 72px 상수를 trigger 이동 제한과 popup 배치에 적용한다. 최초 안내 spotlight는 실제 trigger bounds를 추적한다.
- 채팅창을 연 뒤 trigger에서 먼 모서리의 resize handle을 드래그하면 가로·세로 크기가 함께 바뀐다. Handle focus 상태에서는 방향키로 16px씩, Shift+방향키로 32px씩 조절하며 방향은 해당 모서리를 움직이는 방향을 따른다. Trigger의 기존 위치 이동과 채팅 입력·메시지 상태는 유지한다.
- 크기는 기본 440×620px, 최소 320×320px이며 실제 가용 공간이 더 작으면 viewport 경계를 우선한다. Trigger에 인접한 변을 고정한 채 위/아래·좌/우 중 여유 있는 방향으로 확장한다. 화면 크기·방향·visual viewport가 바뀌면 여백 안에 다시 배치하고, document/fullscreen portal 양쪽에서 동일하게 조작한다. Mobile은 같은 handle을 44px touch target으로 제공한다.
- Popup 닫기와 재열기는 현재 page 수명의 선호 크기를 유지한다. 공간 부족으로 줄어든 표시 크기는 선호 크기를 덮어쓰지 않으며 공간이 다시 확보되면 복원한다. Resize 중 close·viewport/anchor 변경·pointercancel·capture 상실·blur·unmount가 발생하면 진행 중 gesture를 해제한다.
- 크기 조절은 채팅 content를 재마운트하지 않고 API·메시지·최초 tutorial/spotlight marker를 변경하지 않는다. 사용자가 조절한 크기는 `pfm-workbench-layout-v1`에 저장·복원하며 viewport 제약은 저장 크기를 덮어쓰지 않는다.

## 20. Mobile Workbench presentation

- Actor: phone portrait 또는 낮은 phone landscape의 `/simulation2` 사용자
- Preconditions: Desktop과 동일한 인증·workflow state. 별도 API 계약이나 mobile 전용 server state 없음

1. Desktop top tab은 simulation 이름·현재 화면·Workspace·Context·More로 구성한 compact top bar와 safe-area 반영 bottom navigation으로 바뀐다. Bottom navigation은 Chat·Parameters·실행·컴퓨팅 자원과 설정을 각각 독립 item으로 표시하며, 설정은 primary workflow tab을 변경하지 않는 별도 작업영역 page다. Mobile More sheet에는 설정 action과 `시트` 진입을 중복 표시하지 않고 `새로고침`과 권한이 있는 사용자의 `피드백` 보조 action만 제공한다.
2. Workspace와 현재 탭의 우측 Context는 같은 content instance를 유지한 채 bottom sheet로 열리고 backdrop 또는 닫기 action으로 접힌다.
3. Chat과 Parameters는 Mobile에서 각각 전체 main stage를 사용하는 별도 탭이다. Parameters 탭은 현재 section button과 section 목록 bottom sheet를 사용하며 form은 전체 가용 폭 안에서 한 열로 흐른다. 두 탭은 같은 workflow와 parameter draft를 공유하고 방문 뒤 mount 상태를 유지하며, Desktop으로 복귀하면 Parameters 선택은 Chat / Parameters 통합 탭으로 전환된다.
4. Run viewer의 두 compact 행 toolbar는 첫 행에 재생·설정·field·refresh와 More를 노출하고 둘째 행에 현재 timestep, 직접 timestep 숫자 입력/이동과 이전/다음을 표시한다. Fit/reset과 표현·배경·2D lock·PNG는 More를 펼쳤을 때 첫 행의 가로 control group에 표시한다. Mobile에서는 본문 timestep/물리시간 slider와 fullscreen action 대신 직접 이동을 사용한다. 재생 모달은 Mobile에서도 제공하며 제한된 높이의 controls와 가변 timeline, 남은 canvas 영역을 사용한다.
5. Node Monitoring의 wide CPU table은 동일 DTO를 사용하는 node list로 바뀌며 CPU progress, available/usable core와 load average를 표시한다. Desktop과 Mobile 모두 목록은 최상위 탭 본문 안에서 스크롤하며 navigation 위치는 바뀌지 않는다. 다른 탭을 방문하고 돌아와도 기존 목록 scroll 위치를 유지한다.
6. Mobile Help는 기능 설명만 렌더링한다. Desktop tutorial component와 state는 mobile tree에서 생성하지 않는다.

- Validation: [반응형 UI 명세](responsive-ui.md)의 320px~1920px 11개 viewport에서 실제 component/VTK fixture를 검증한다. Bottom navigation의 icon/label은 서로 겹치지 않는 동일 기준선을 사용하며, 실행 상태 점만 독립 위치에 둔다. 공개 페이지/서버 계약은 변경하지 않는다.
- Side effects: media query에 따른 presentation 교체만 수행하며 API, workflow, cache와 browser setting 값을 변경하지 않는다.
- Persistence: 없음.

## 공통 실패 처리 원칙

- destructive Error Alert는 page/panel 레이아웃에 인라인으로 삽입하지 않고 `ErrorModalProvider`의 우측 하단 비차단 모달로 표시한다. 동일 오류는 정규화 key로 합치며 사용자가 닫을 수 있다. Mobile에서도 하단 safe-area와 navigation을 침범하지 않는 가변 폭을 사용한다.
- 필드별 validation 문구, permission 안내, warning/info와 terminal domain status는 오류 모달로 승격하지 않고 해당 입력·화면 문맥에 유지한다.
- validation, auth, permission, conflict, upstream, unknown 오류를 동일 메시지로 뭉개지 않는다.
- TanStack Query의 공통 기본값은 `shouldRetryApiRequest`가 retryable로 분류한 오류만 최대 2회 재시도하며, 기능별 query는 필요할 때 자신의 `retry`로 공통 기본값을 대체한다.
- create timeout은 중복 resource 위험 때문에 read/update와 같은 자동 retry 정책을 쓰지 않는다.
- UI guard는 서버 authorization을 대체하지 않는다.
- stale async response는 selection/generation ID가 다르면 폐기한다.
- terminal backend status는 늦은 snapshot으로 non-terminal로 되돌리지 않는다.
- 외부 계약이 없는 기능은 TODO/mock 경계를 표시하고 실제 성공처럼 문서화하지 않는다.

## 채팅 원본 이미지 표시 흐름 (2026-09-10)

Desktop/Mobile 모두 메모리 miss 시 로그인 세션의 IndexedDB를 먼저 조회한다. 저장된 원본은 HEAD 검증 후 표시하고 miss 시 아래 GET 흐름으로 다운로드·저장한다. 유휴 시간 만료는 없다. [세션 캐시 흐름](chat-image-cache.md)을 따른다.

1. 기존 메시지 POST를 수락한 뒤 GET 또는 WS snapshot의 `images`를 같은 parser로 확인한다.
2. Message view model에 metadata를 보존하고 본문 없이 이미지만 있어도 assistant 응답으로 판정한다.
3. 이미지 영역이 화면에 가까워지면 기존 authFetch로 configured API origin의 UUID 고정 원본 경로를 읽는다.
4. MIME와 정확한 크기를 확인한 동일 Blob/object URL을 말풍선·확대 Dialog·원본 다운로드에서 재사용한다.
5. 실패하면 대체 문구와 수동 다시 불러오기를 표시한다. 다른 사용자/다른 origin URL로 fallback하지 않는다.
6. 참조·deadline·메모리 한도에 따라 요청을 취소하거나 유휴 원본을 폐기한다. 로그아웃/로그인 교체/세션 삭제는 즉시 폐기하며 늦은 응답이 다시 캐시에 들어오지 못한다.

## 시각화 데이터 범위 다운로드 (2026-09-12)

Integrated CSV 그래프 진입점도 같은 목록/범위 계약을 사용한다. `범위 선택 → 같은 snapshot의 단일 timestep별 CSV 조회 → 가상 timestep 또는 실제 X열 한 개/Y열 여러 개 선택 → 공통 X·Y축의 한 그래프에 선택한 열의 선을 겹쳐 표시` 흐름이다. 단일 timestep 요청값을 모든 응답 record의 metadata로 보존하며 CSV에 timestep 열을 요구하지 않는다. 범위 변경은 이전 그래프를 지우고 축 변경은 추가 CSV 요청 없이 계산한다. Y열 추가·해제는 해당 선과 범례를 갱신하며 다른 열의 색상을 유지한다. [실패·취소·snapshot 복구](integrated-data-charts.md).

그래프 재열기는 현재 snapshot·양 경계의 완료 캐시를 확인해 이전 축·그래프를 즉시 복원한다. 이전 범위를 다시 불러올 때도 API/파싱을 생략하며 축이 다를 때만 기존 Worker로 계산한다. 캐시 미적중에서만 단일 timestep별 조회를 실행하고 전체 범위의 수신·파싱 완료 후 캐시에 등록한다. 닫기·취소는 미완료 작업만 폐기하고 완료 데이터는 남긴다. 최신 데이터가 필요하면 목록 새로고침으로 캐시를 지우고 목록 확인 후 데이터를 다시 불러온다. Job/owner/로그인 세션 변경과 unmount에서도 모든 자원을 해제한다.

기본 그리드에서 CSV를 불러오는 도중 실제 Result/시각화 파일이 준비되어도 우측 `VisualizationContextPanel`의 Job 그래프는 mount 상태를 유지한다. 다운로드 보조 버튼과 VTK 도구 portal만 갱신하고 CSV 요청은 이어서 완료한다. 같은 Job의 Result·필드·pane 변경도 동일하며, 선택 Job 자체를 바꾸거나 해제하면 요청/Worker를 취소한다.

그래프 표시 후 X·Y 배율을 0.5~1000배 슬라이더로 독립 조절하거나 확대·축소로 함께 변경한다. Space+왼쪽 버튼 드래그 또는 모바일 터치 드래그로 두 축을 이동하며 일반 휠은 Y축, Shift+휠은 X축을 이동한다. 방향 버튼은 제공하지 않는다. 키 해제·pointer 종료·포커스 이탈에서 이동을 멈춘다. 현재 범위의 눈금과 모든 선을 재투영하고 SVG 안에서만 휠/터치의 기본 스크롤을 취소한다. 원본/확대창 상태를 공유하며 PNG는 현재 범위를 저장한다. 보기 초기화 또는 새 데이터·열 선택은 전체 범위 1×로 되돌린다. 배율·이동은 추가 CSV 요청을 발생시키지 않는다.

선에 hover하거나 터치하면 현재 viewport의 최근접 선/점을 탐색해 계열 이름·X/Y값 툴팁을 표시한다. 원본 점 근처는 record 값, 점 사이는 표시선의 선형 보간 값으로 구별한다. 확대 후 원본 점이 화면 밖이어도 보이는 선을 탐색하며 결측 구간에는 값을 만들지 않는다. 빈 영역·이탈·모델 변경에서 지우고 드래그 중에는 숨긴다. Tooltip과 임시 가이드는 PNG에서 제외한다.

1. 현재 선택한 Job 또는 viewer pane에서 다운로드 창을 열어 설정 snapshot을 만든다.
2. 파일 드롭다운의 체크박스/전체 선택으로 대상 파일들을 선택한다. Integrated는 실제 NNNN 목록을 같은 snapshot으로 순회하고, VTK는 field files의 실제 output label 목록을 읽는다. 서로 다른 기준은 별도 범위를 사용한다.
3. 기준별 시작·종료를 실제 label로 검증한다. 파일 미선택/빈 목록/역전/없는 경계는 실행하지 않는다.
4. Integrated는 서버 범위 CSV를 그대로 받고 VTK는 demand queue와 별도 Worker로 각 선택 timestep을 다시 계산한다. 원본 ZIP은 PVTR의 모든 piece를 검증한다. Field PNG는 별도 renderer에서 생성한다.
5. 선택 파일을 순차 준비한다. 오류·취소·길이 불일치·합산 출력 예산 초과는 저장을 막는다. 한 파일은 그대로, 여러 파일은 전부 성공한 경우에만 하나의 ZIP으로 게시한다.
6. Snapshot expired/changed는 새 목록에서 경계를 재확인하게 하고, cursor invalid는 같은 snapshot으로 한 번 재순회한다. 사용자 재시도 없이 전체 파일/최신 snapshot으로 대체하지 않는다.

다운로드 창은 현재 로드된 field 이름과 분석 설정을 함께 고정한다. 입력 field 미선택·미로딩, 준비되지 않은 파생 field 입력, 프로브 위치·프로파일 양 끝·ROI 미설정, 빈 계산식은 `vtkExportReadiness.ts`에서 I/O 없이 검사한다. 준비되지 않은 항목도 선택 불가 이유와 함께 표시하며, 체크박스와 직접 toggle을 막고 전체 선택에는 준비된 파일만 포함한다. 입력을 준비한 뒤 창을 다시 열면 최신 설정으로 재검사한다. 열린 창의 설정을 뒤늦은 모델 응답으로 바꾸지는 않는다. `downloadSelection`은 모든 선택의 준비 상태를 첫 파일 읽기 전에 검사하고 개별 VTK adapter도 Worker 생성 전에 검사한다. 실제 timestep의 데이터 누락·계산 실패는 기존 실행 중 오류로 처리하며 부분 ZIP을 게시하지 않는다. 분석의 enabled/visible 상태만으로 유효한 명시적 내보내기를 막지는 않는다.

CSV/JSON export Worker는 인증·HTTP transport를 import하지 않는다. `lib/downloadLimits.ts`의 순수 용량 제한과 `lib/downloads/chunks.ts`의 UTF-8 청크 인코더를 공유한다. Desktop/Mobile 공통 `VtkExportWorkerClient`는 생성 직후 error/messageerror를 구독해 모델 조회 도중 발생한 초기화 실패도 기억하고 계산 시 거절한다. 계산 도중 오류·취소·postMessage 실패는 pending 작업을 종료하고, 다운로드 종료 시 Worker와 이벤트 구독을 해제한다. 따라서 Worker 초기화 실패가 계속 “계산 중”으로 남거나 부분 ZIP을 저장하지 않는다.

지원 브라우저는 다운로드 클릭에서 저장 위치를 먼저 선택하고 CSV를 최대 64 KiB UTF-8 bytes씩 기록한다. Worker는 현재 청크의 쓰기가 끝나야 다음 청크를 보내며, 여러 파일은 본문을 모으지 않는 ZIP으로 순차 기록한다. 미지원 브라우저와 단일 비CSV는 기존 Blob 저장을 유지한다. 전체 출력 256 MiB 한도와 기존 API 계약은 유지한다. 취소·쓰기 실패 시 임시 쓰기를 abort하고 완료된 결과만 close한다. [순차 저장·호환성·검증](csv-sequential-save.md).

[파일/정확도/반응형/검증](sidebar-download-plan.md), [API 계약](../api/integrated-data.md).

## Job 호버: 마지막으로 본 PNG와 실제 입력 파라미터

데스크톱 300ms hover/focus 이후 `GET /jobs/{jobId}/visualization-preview`로 DB PNG를 읽고
`GET /jobs/{jobId}/input-payload`로 같은 공개 Job ID의 historical input을 current dictionary 기반
구조화 파라미터로 읽는다. 파라미터 adapter는 응답 Job ID, exact root/nested shape, dictionary version,
case/alloy/TDB 일치, parameter count, identity·runtime spelling·nullable value와 빈 MPI 배열을 검증한다.
UI는 non-null 값만 alloy, TDB, 전체/설정 개수, 미매핑 이름과 함께 표시한다. 시각화 응답에 남아 있는
`inputParameters.valueSource=temporary_static` 템플릿은 실제 Job 값이 아니므로 표시하지 않는다.
데스크톱 portal은 viewport 안에서 최대 960×640px로 제한하고 시각화를 왼쪽, 실제 파라미터를 오른쪽에
두 열로 배치한다. PC fine-pointer는 Job 행에서 portal로 이어지는 좁은 이동 영역과 portal 내부에서 파라미터를 선택·복사하는 동안 미리보기를 유지한다. 두 영역을 모두 벗어나면 450ms 뒤 닫는다. 팝업 우측 상단의 복사 버튼은 표시된 비-null 입력 파라미터를 `inputName = value` 줄 단위로 복사하며 Job 선택을 일으키지 않는다. 이미지와 파라미터 요청은 독립적으로 성공·실패하며 한쪽 실패를 다른 쪽 값으로 대체하지 않는다.
기존 결과/필드/timestep 목록, raw `GET /jobs/{jobId}/input`, 별도 VTK viewer는 생성하지 않는다.
응답은 browser storage나 공유 cache에 저장하지 않는다. 두 호버 영역을 벗어나거나 선택·전체화면 변경·로그인 변경 시
두 요청을 취소하고 portal을 닫는다.
모바일에는 호버나 별도 진입점을 만들지 않는다.

실제 VtkResultViewer의 성공 렌더 이후 두 animation frame으로 paint 기회를 준 뒤 화면 이미지를 캡처한다.
숨겨진 탭·화면 밖/크기 0인 canvas·실패 렌더·prefetch는 저장 후보를 만들지 않는다. 기존 scene에서
현재 카메라를 유지한 채 PNG를 얻고 480×320 이내로 축소한다. 연속 프레임은 마지막 이미지 저장으로 합친다.
데스크톱과 모바일 뷰어 모두 저장한다. 마지막의 의미는 최대 timestep이 아니라 마지막으로 본 viewedAt이다.

API 서버가 최초 이미지 접근 시 Lazy Migration으로 테이블을 준비한다. 과거 출력 자동 캡처/backfill은 없다.
API 서버 PR을 적용한 뒤 프론트 PR을 적용해야 하며, API 미지원 오류도 원본 조회로 우회하지 않는다.


## 채팅 이미지 응답 연결 (2026-09-16)

메시지 POST 응답에서 assistant 본문이 비어 있어도 메시지를 보존한다. GET 이력과 WS 전체 snapshot도
같은 이미지 parser를 사용하고, 이미지 단독 완료 응답을 답변 누락으로 판단하지 않는다.
원본 PNG는 인증 fetch → Blob → object URL로 렌더링하며 기존 반응형 표시·확대·다운로드를 사용한다.
새 명세의 PNG/180,000 bytes/1600×1200/최대 4개 제한과 필수 non-null altText를 검사한다.
이전 텍스트 응답의 images 생략만 빈 배열로 정규화한다. 이미지 조회 실패 시 텍스트는 유지하고
기존 다시 불러오기 UI를 표시한다. 실제 API 계정에 대한 검증과 별개로 mock 계약·렌더링 회귀 테스트를 수행한다.

게시글별 댓글은 `FeedbackComments.tsx` / `useFeedbackComments.ts`가 공용 댓글과 분리된 계정·form·row query 및 페이지/편집 상태를 소유한다. 게시글 전환 시 local 상태를 초기화하고 scope가 다른 응답·변경을 거부한다. 자세한 경로와 오류 동작은 [게시글별 댓글](research-feedback-board.md#게시글별-댓글)을 따른다.

## 시각화 요청 조절과 다운로드 오류 처리 (2026-09-19)

PC·모바일 공통 manifest 공유·동시성·대기열·재시도 예산, CSV snapshot 복구와 검증 한계는 [요청 조절 명세](visualization-resilience.md)를 따른다. `lib/api/visualizationManifestRequests.ts`가 탭 단위 manifest 요청과 세션별 구독을 소유하고 기존 UI hook은 선택과 표시 상태를 소유한다.


## 시각화 증분 갱신 적용 (2026-09-20)

완성 목록 증가 → 신규 시간만 조회. outputs/open → 250ms 병합·최소 1초 간격의 목록 대조 → 확인된 content key만 무효화, 시간 변경 범위가 불명확하면 field 시간을 재검증한다. 진행 중 시간 pass는 완료 후 후속 pass 하나로 합친다. 조용한 상태에서는 timer 조회가 없다.

기존 전체 catalog 자동 캐싱·24개 선행 로딩 설명은 현재 기준 최대 4개 이웃 정책으로 대체한다. 24개 window는 보존 범위다. 상세 계약 한계와 검증은 [구현 결과](visualization-incremental-update-plan.md#구현-결과-2026-09-20)를 따른다.

## 실패 실험의 부분 출력 (2026-09-20)

Desktop/Mobile 공통으로 실패 Result도 선택 후보에 유지한다. `resolveResultVisualizationFields`는 실패 Result의 summary.fields가 비어 있지 않더라도 실제 API fields를 조회한다. 실패 직전에 기록된 출력이 DB 요약에 없거나 삭제된 field가 남은 경우에도 live catalog가 우선한다. 다른 Job이나 이전 성공 결과로 대체하지 않으며 Job/Result status와 error는 그대로 유지한다. field/files/manifest 오류는 빈 출력으로 숨기지 않는다. 계획 timestep이 아닌 실제 files label만 탐색하고 실패·불완전 프레임의 오류와 앞선 정상 프레임 접근을 분리한다.

## 전체 catalog 완료 전 선택 출력 로딩 (2026-09-21)

확인된 Result snapshot → field 조기 게시 → 알려진 timestep demand 또는 첫 files 응답의 실제 label 선택 → manifest/chunk → VTK render 순으로 진행한다. 전체 files 순회는 별도로 완료하고, 더 이른 label 발견만으로 현재 선택을 바꾸지 않는다. Jobs/results/fields 갱신 오류와 후속 files page 오류는 기존 선택·화면을 보존한다. Failed Result도 접근하며 삭제/빈 결과는 성공 응답으로 확인한다. PC·모바일 공통 적용이며 [첫 요청·첫 렌더 측정 및 백엔드 잔여 작업](visualization-early-load.md)을 따른다. 이 절은 초기 선택을 전체 catalog 완료까지 미루던 이전 흐름을 대체한다.

## 서버 gzip 선택과 다운로드

PC·모바일 설정에서 gzip(기본)/원본 선택 → 원본 경고 표시 → browser profile 저장 및 runtime 반영 → 다음 content 작업 시작 시 선택 고정 → 모든 청크에 같은 gzip query 전송 → 프록시가 서버 압축 body 보존 → Fetch 자동 해제 → 논리 byte 검증·조립 → identity cache 저장. 기존 다운로드와 cache는 유지한다. [전송 계약과 실패 흐름](visualization-transfer.md).


## 실험 간 비교 (2026-10-18)

결과 뷰어의 실험 비교 → A/B 실행·필드·실제 출력 선택 → 읽기 전용 계산 → 원본 통계·비교 조건·실행 입력 차이 표시. PC·모바일 모두 지원한다. [상세 명세](experiment-comparison.md).


## 작업 상태 저장·복원

작업 저장 → 렌더 완료 frame 및 도구 입력/ROI → API 원본 검증/CAS. 재방문 → 저장 상태 GET → 기존 session 복원 → 선택 result/field/label → 실제 렌더 source 재확인 → 도구 복원. PC의 `저장한 작업 열기`는 클릭 즉시 기존 재조회·복원을 실행하고 진행/오류 문구를 별도 모달에 표시한다. 모바일은 기존 버튼과 문구를 사용한다. 비교 완료 → 서버 보고서 저장 → 재오픈 권한/원본 GET → 같은 보고서 표시. 권한·원본 오류는 재확인 안내 및 기존 저장 보존.

카메라·줌과 이름 있는 최대20개 결과 보기 저장은 [저장한 보기 계약](viewer-snapshots.md)을 따른다. 기존 마지막 작업 저장은 유지하고, 원본 hash·선택·소유권을 검증한 뒤 동일 source의 카메라를 복원한다. `state/useViewerSnapshots.ts`가 CAS·인증 세대·실패 보존을, `ViewerSnapshotsDialog.tsx`가 PC·모바일 UI를 소유한다.


## 저장된 입력의 실행 준비 (2026-10-26)

PC·모바일의 `실행 준비` → 최신 SimulationDetail 조회 → 현재 화면의 저장값·입력 identity와
일치 확인 → 필수 검토값·TDB·MPI 표시 → 사용자의 명시적 승인 → 서버 snapshot/검토 목록
재조회 → 준비 POST → 동일 snapshot·옵션의 receipt 확인 → 실행 가능 상태 갱신 순서다.
준비는 Job을 만들지 않는다. 별도 `실행`에서 최신 서버 상태와 준비 receipt를 다시 확인하고
Job을 제출한다. 이전 수동 READY 입력과 준비 metadata가 없는 서버는 기존 실행을 유지한다.

미저장 편집, 대기 채팅, 활성 Job 및 복원/실행 중에는 준비를 잠근다. 세션·저장값·TDB가
바뀌거나 사용자가 취소하면 이전 응답은 적용하지 않는다. 오류는 검토창/실행 영역에서
표시하고 저장값을 보존한다. 검토값을 재조회해 확인한 뒤 사용자가 다시 준비할 수 있다.
TDB·MPI 변경은 기존 receipt를 재사용하지 않으며 명시적으로 다시 준비한다.
준비 완료는 입력·실행 자산의 기술적 확인이고 물리적 타당성 보증은 아니다. 실제 실행의
build/노드 가용성 검사는 실행 시 다시 수행한다.

## 피드백 모달 진입

1. PC·모바일의 Workbench 피드백 action 또는 실험 상세의 연구자 게시판 버튼으로 같은 화면의 `FeedbackBoardDialog`를 연다.
   창은 기본 최대 36rem 폭과 보이는 화면 절반 높이로 중앙에 열리며 배경 음영을 표시하지 않는다. 상단을 마우스·터치로 끌거나 방향키로 이동하고 Home으로 중앙 배치한다. 오른쪽 아래 손잡이의 드래그·방향키는 크기를 조절하고 Home은 기본 크기도 복원한다. 수동 크기는 기존 기본 크기보다 크게 늘릴 수 있으며 최소 크기와 화면 여백으로 제한한다. 화면이 작아지면 크기와 위치를 경계 안으로 보정하고 닫은 후 다시 열면 초기 크기를 사용한다.
2. 기존 역할 검사 후 게시판 목록을 조회한다. 모달을 열지 않은 동안 피드백 query는 mount하지 않는다.
3. 목록·상세와 글·댓글·첨부 기능은 기존 게시판을 사용한다. 목록·상세 이동은 모달 로컬 상태로 처리해 부모 화면 URL과 방문 기록을 유지한다.
4. 글·댓글 편집기의 저장·취소와 첨부 정리를 마친 뒤 기존 게시판으로 돌아온다. 게시판의 닫기 또는 Escape는 모달을 닫고 현재 작업 화면을 유지한다. 바깥 클릭은 모달을 닫지 않는다.

### 2026-11-03 Lab 파라미터 반영 검증

사전·템플릿 조회의 `cache: no-store`, 최신 값·null·새 identity의 draft/저장/미리보기 전달, 상을 추가할 때 Lab 값과 null 보존을 검증했다. `LiveSolverParameters.test.tsx`, `ParameterPanelValidation.test.tsx`, `ParameterInputPreviewRefresh.test.tsx`의 32개 테스트와 변경 파일 ESLint, 공통 원칙 회귀 23개, 최초 로컬 `ver.txt` 0.1.1 버전 검사를 통과했다. Desktop·Mobile은 같은 adapter와 mapper를 사용한다. API에서는 개발 서버의 502개 사전과 7개 상세 응답을 확보하고 전체 3,514개 항목의 DTO 변환 보존을 확인했다. 이 결과는 공개 입력 계약 검증이며 solver 실행 검증이 아니다. 최초 로컬 검증 이후 사용자가 커밋·푸시와 dev → main 순차 병합을 승인했다. 최신 원격 기준 릴리스 버전은 0.4.1이며 병합 상태는 PR과 최종 작업 보고로 확인한다.

최신 원격 main 기준 릴리스 작업 트리에서 위 32개 테스트, 변경 파일 ESLint, 공통 원칙 회귀 23개 및 dev·main 대비 버전 0.4.1 검사를 다시 통과했다.

### 상 ID 타임스텝 색상 흐름 (2026-11-15)

`iPH1` 또는 `iP1` 프레임을 선택하면 VTR scalar 값은 그대로 파싱하고 현재 데이터 범위를 확인한다. 표시 범위는 ID 1을 포함하도록 잡지만 ID별 RGB anchor는 기존 계면 오버레이의 고정 팔레트에서 선택한다. 다음 타임스텝에서 최솟값이 달라지더라도 같은 정수 ID에는 같은 RGB를 적용한다. 컬러바에는 0.2 간격의 눈금을 사용하며 범위가 큰 경우 눈금 수를 제한한다. Desktop·Mobile은 같은 매핑을 사용한다. 다른 연속 field는 기존 범위 모드를 따른다. 원본 데이터·분석 결과·다운로드 값은 바꾸지 않는다.

계면 표시 버튼으로 `rP2` 임계값 오버레이를 켜면 격자에는 직접 RGBA 색상을 적용해 임계값 초과 부분만 검게 그린다. 동시에 컬러바에는 원본 `iPH1` 또는 `iP1`의 고정 ID 색상표를 연결해 기존 ID 눈금을 계속 표시한다. 계면 조건을 설명하는 legend와 컬러바 조작 UI도 유지하고, 버튼을 끄면 일반 ID 색상 렌더링으로 돌아간다.


## Source draft review and application (Stage B)

Research flow: source draft → optional original-draft equilibrium review → explicit parameter application → existing execution preparation → separate Start. Stale historic drafts remain read-only for review. See [research drafts](research-drafts.md).


## Stage C literature comparison

See [literature comparison](literature-comparison.md) for original-preserving image alignment, per-result CAS restoration, protected image lifecycle and quantitative-basis separation.

### Feedback tagging

Search eligible users -> select tags -> save existing content API -> retain target ID -> PUT target mentions -> API validates recipients, saves tags and sends individual SMTP messages -> refresh. On tag/mail failure, retain the saved content identity and selected recipients and offer explicit retry. Initial stored-tag read failures block saving. PC, mobile and PPT comments follow this same flow. See [API details](../api/feedback-mentions.md).

### 실행 중 Job 로그와 일시 중지 오류

PC·모바일 공용 로그 화면은 패널 열기·Job 변경·실행 중 상태에서 로그를 자동 조회하거나 `log` WebSocket을 구독하지 않는다. 사용자가 로그 새로고침을 누르면 REST snapshot을 읽고, 이전 로그 불러오기를 누르면 과거 section을 조회한다. 스크롤로 과거 로그를 자동 조회하지 않는다. 탭 메모리에 있던 snapshot은 다시 표시할 수 있지만 새 로그를 보려면 새로고침해야 한다. 별도 Job `status,outputs` monitor는 실행 상태와 시각화 갱신을 위해 유지한다. WebSocket 메시지 파싱 오류 시 browser가 허용하는 종료 코드로 닫는 공통 전송 처리는 계속 적용된다.

일시 중지 모달은 별도 checkpoint GET 응답의 `canPause`가 확인된 뒤에만 최종 요청을 허용한다. GET 404라면 오류를 보여주고 최종 버튼을 비활성화하며 POST를 보내지 않는다. [운영 연결 확인](../operations/checkpoint-pause-20261121.md)을 참고한다.

## 새 입력의 실행 버전 연결 (0.12.0)

수동 초안·빈 입력·첫 템플릿 선택 → 동일 세션의 서버 초안 생성/재사용 → 반환된 ID로 사전/template 조회 → 편집. 파일 가져오기도 같은 ID로 변환한다. 생성 중 같은 세션의 중복 요청은 한 Promise를 재사용한다. 선택이 바뀐 뒤 도착한 결과는 기존 세션 generation 검사로 폐기한다. 생성 실패는 잠금을 해제해 사용자가 재시도할 수 있다. 실행 버전은 서버에서 소유하고 PC·모바일 공용 흐름에 별도 선택 UI를 추가하지 않는다. [검증 및 배포 조건](../operations/required-runtime-release-20261122.md).

Lab Meeting 제목 → 공유 게시판 카드 → API가 구분한 Proposals folderId 선택 → 기존 인증된 파일 목록 → 미리보기/다운로드/업로드 흐름을 사용한다. 일반 폴더 목록에서는 공유 게시판을 중복 표시하지 않는다. 게시판의 하위 폴더 탐색과 파일 이동 대상은 기존 동작을 유지한다.

## 계면 두께 분석 (2026-12-16)

실행 탭에서 시각화 캔버스 우측 분석 도구의 계면 두께 아이콘을 클릭하거나 탭하면 창이 열리고 GET으로 기존 분석을 복원한다. 결과 요약에서는 조회하지 않는다. 분석 경로가 없으면 창 안에 안내를 표시하고 상태 다시 확인으로 조회가 복구될 때까지 시작을 막는다. 분석 시작 또는 다시 분석을 누를 때만 POST한다. 완료 후 요약과 인증 Blob PNG를 표시하고 파일 버튼에서만 CSV/JSON/PNG를 내려받는다. 결과 선택 변경 시 요청을 abort하고 timer·Blob URL을 해제한다. 업로드 결과는 이 분석을 노출하지 않는다. PC·모바일 모두 줄바꿈·단일/두 열 통계 배치를 사용한다. [계약](../api/interface-thickness.md).

### 작업 저장·품질 평가 (1.17.0)

작업 저장 클릭 → 준비된 세션·실험/완료 frame 선택 → viewer CAS → named snapshot → experiment 게시글. 단계별 실패는 이전 성공과 구분한다. 목록/게시글 링크 → 현재 권한·원본 확인 → 세션 준비 → 정확한 frame·도구·ROI·카메라 복원이다.

Run 또는 실험 게시판 품질 평가 → 현재/선택 세션과 결과 → 이력 GET → 명시적 새 평가 저장 → 실행 AA·선택 TDB의 현재 원문 조회 → 평형+Scheil → 수렴/동시 출현에 따른 A2/A4 목표 또는 보류 → 기존 품질 평가 POST다. 원문·연결 검증과 계산 실패 때 임의 목표로 대체하지 않는다. 계정/대상/창 종료는 client 대기를 취소한다. [상세](../api/quality-thermodynamics.md).
