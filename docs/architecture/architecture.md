# 아키텍처 문서 - pfm-FE

## 요약
cmsl 웹사이트의 pfm simulation page의 프론트엔드

## 기본 정보
- 스택: Next.js
- 데이터베이스: frontend 소유 DB/migration 없음. 확인된 CMS persistence는 backend 소유 MySQL이며, 그 외 backend 저장 엔진은 frontend 명세 범위 밖이다.
- 인증 사용: 사용
- 외부 API 연동: 사용
- 흐름 문서에 언급된 backend table 이름은 구현 설명을 위한 비규범 참고이며, frontend가 소유하는 계약은 확인된 API DTO와 endpoint다.

## 계층 방향
- 이 프로젝트가 실제로 사용하는 의존성 방향을 기록한다.
- 각 계층이 import할 수 있는 대상과 금지 대상을 설명한다.

## 프로필별 아키텍처 메모

### Next.js
- app 디렉토리는 라우트, 레이아웃, 서버 데이터 로딩의 기준 위치로 사용한다.
- Server Component는 데이터 조회와 정적/서버 렌더링 책임을 담당한다.
- Client Component는 브라우저 상태, 이벤트, 인터랙션이 필요한 경우에만 사용한다.
- route handler는 API boundary이며 복잡한 비즈니스 로직은 service 계층으로 분리한다.
- 권장 흐름: Route/Page -> Server Action or Service -> Repository/External API.

## 흐름 메모
- 데이터 흐름:
- 인증 흐름:
- API 흐름: UI client component는 backend endpoint 문자열을 직접 조립하지 않고 `lib/api/*` 리소스 helper를 호출한다. JSON 요청은 `lib/apiClient.ts`의 `apiRequest`, binary 다운로드와 WebSocket URL/keepalive 보조 처리는 `lib/api/http.ts`를 경유한다. CMS public/admin 화면은 `lib/api/cms.ts`를 통해 `/api/v1/cms`와 `/api/v1/admin/cms`만 호출한다.
- 저장 흐름:
- 외부 연동 흐름: `lib/apiClient.ts`는 PFM backend base URL, 인증 header, access token refresh, JSON error normalization을 담당한다. `lib/api/chatSessions.ts`, `simulations.ts`, `jobs.ts`, `results.ts`, `visualizations.ts`, `admin.ts`, `cms.ts`, `nodeMonitoring.ts`, `feedbackForms.ts`는 각 backend contract에 맞는 DTO와 호출 함수만 제공한다. LLM 응답 생성을 포함하는 chat message 요청은 backend 처리 시간을 고려해 helper 경계에서 10분 transport timeout을 적용한다. CMS 화면은 API 서버의 MySQL 기반 CMS contract만 사용한다. 새 파일은 CMS asset upload/select를 거치며 구조화된 media field는 asset ID를 저장한다. Rich text와 page JSON은 확인된 CMS asset content path를 저장할 수 있고, 기존 외부 URL 문자열은 읽기 fallback으로만 유지한다. `data:`/`blob:`/외부 storage URL은 신규 파일 저장 경로로 사용하지 않는다. Node monitoring과 feedback 화면은 각각 전용 API helper를 사용하고 UI에서 endpoint를 조립하지 않는다.
- job monitoring 흐름: `Simulation2Page`는 job monitor WebSocket과 polling fallback을 orchestration하지만, URL 생성과 DTO는 `lib/api/jobs.ts`에 둔다. 자동 job detail/list 조회는 Lab sync 비용을 피하기 위해 `sync=false`를 명시한다. 현재 실행 중인 job의 event polling은 사용자 실시간 상태 표시를 위해 `sync=true`로 호출하고, WebSocket message는 상태 변경 힌트로만 처리한다.
- result/visualization 흐름: result 목록/상세/field/file/download/direct VTK timestep/content API는 `lib/api/results.ts`를 경유한다. `/simulation2` 기본 viewer는 backend visualization session을 생성하지 않고 API 서버 proxy가 반환한 VTK XML content를 VTK.js로 직접 렌더링한다. render mode(points/surface/wireframe), viewer background color, 현재 timestep 물리 시간 표시, color map template, 의미 이름/위치/적용 scalar 값을 함께 보여주는 사용자 팔레트 stop, scalar legend, scalar range, coordinate-based point probe display, coordinate-based line profile selection display, profile line overlay color/style, histogram, ROI 통계, cached phase fraction/mass check, hover 가능한 분석 그래프와 x/y 값 표 표시, 도구별 도움말 dialog는 브라우저 VTK view model 상태로만 관리한다. 브라우저에서 Lab Server/Gateway URL을 생성하거나 iframe/open으로 여는 코드는 두지 않는다.

## 아키텍처 결정
| Date | Decision | Reason | Impact |
| --- | --- | --- | --- |
| 2026-07-11 | `/simulation2`의 Presentation을 `Calm Scientific Workbench` semantic token과 화면 비율별 navigation으로 통일한다. | 동일 기능을 단순 축소하면 phone portrait의 세로 공간, 짧은 landscape의 명령 가시성, tablet의 비교 밀도가 서로 충돌했다. | PFM route에만 `--pfm-*` token과 compact header를 적용한다. Phone portrait는 하단 tab bar, 짧은 landscape는 좌측 rail, tablet/desktop은 상단 segmented tabs를 사용한다. Result/Node는 phone card와 tablet table을 분리하지만 API DTO, callback, workflow 및 VTK cache 계약은 그대로 유지한다. |
| 2026-07-11 | `admin`과 `kmu_cmsl` 역할에 assistant message feedback과 job Feedback Sheet 화면을 제공한다. | Backend가 message feedback 및 form/column/row 계약을 확정했고 종료 job과 기존 job에서 동일한 sheet 진입이 필요하다. | `lib/api/chatSessions.ts`와 `lib/api/feedbackForms.ts`가 계약을 소유한다. `/simulation2`는 role-gated chat/job 진입점을 제공하고, `/simulation2/feedback-sheet`와 Admin의 `feedback-sheets` 탭이 같은 `FeedbackSheetPage`를 재사용한다. 일반 사용자는 관련 control을 보지 못하며 backend 권한 검증이 최종 경계다. |
| 2026-06-29 | 관리자 화면을 `/cmsl20043`의 `AdminPage3` tab shell로 통합한다. | `adminpage`, `adminpage2`, `adminpage3`가 별도 라우트와 로그인 흐름을 유지하면 인증 UI와 CMS 관리 경계가 중복된다. | `/cmsl2004`와 `/cmsl20042`는 새 tab URL로 리다이렉트하고, CMS 게시물/콘텐츠 화면은 `AdminPage3` 안에서 embedded component로 재사용한다. 인증 화면은 `LoginPage.tsx` 하나만 유지한다. |
| 2026-07-06 | System 탭과 권한형 Simulation node 탭은 node monitoring 전용으로 사용한다. | Backend가 Lab Gateway node monitoring proxy를 제공하고 health check 화면은 더 이상 운영 요구사항이 아니다. `kmu_cmsl`은 관리자 권한 없이 node 상태만 볼 수 있어야 한다. | Admin System 탭은 `/api/v1/system/health`/`ready`를 호출하지 않고 node count/cpu usage만 표시한다. `/simulation2`는 `admin` 또는 `kmu_cmsl` 역할일 때만 `Nodes` 탭을 보여준다. |
| 2026-06-29 | `pages/_document.tsx`를 Next production build 호환용 기본 document로 둔다. | App Router가 런타임 라우트를 소유하더라도 Next production build의 page data 수집 단계가 Pages Router `/_document` 모듈을 로드할 수 있다. | 실제 화면 라우팅과 `/simulation2` 워크벤치 구조는 `app` 디렉토리에 유지하고, `pages/_document.tsx`는 기본 `Html`, `Head`, `Main`, `NextScript`만 렌더링한다. |
| 2026-07-06 | CMS 파일 사용은 관리자 CMS asset picker와 asset ID 참조로 일원화한다. | CMS가 자체 백엔드 기반 클라우드 저장소 역할을 하므로 게시판/멤버/영상/팝업 콘텐츠가 브라우저 `data:` URL이나 Supabase Storage 직접 URL을 저장하면 자산 권한과 재사용 경계가 깨진다. | `/cmsl20043`에 `cms-assets` 탭을 추가하고, 파일 입력/붙여넣기/에디터 업로드 흐름은 `CmsAssetPickerDialog`를 통해 upload/select 후 `*_asset_id`, `attachment_asset_ids`, 또는 asset content path를 저장한다. CMS asset 파일명 변경과 폴더 이동은 `PATCH /api/v1/admin/cms/assets/{assetId}` helper로 처리한다. |
| 2026-06-29 | CMS public/admin 데이터 접근을 API 서버 CMS helper와 MySQL asset id 렌더링으로 일원화한다. | CMS backend가 MySQL 기반 `/api/v1/cms`, `/api/v1/admin/cms`, `/api/v1/cms/assets/{assetId}/content` contract를 제공하므로 프론트가 Supabase DB/Auth/Storage 클라이언트에 직접 의존하면 backend contract와 인증 경계가 이중화된다. | `lib/api/cms.ts`와 `useCmsAdminUser`가 CMS endpoint와 admin role 확인을 담당한다. Public/admin/board/CMS form 컴포넌트는 CMS helper만 호출한다. CMS renderer는 MySQL CMS 데이터의 asset id를 public content URL로 변환하고 legacy URL 문자열은 fallback으로 보존한다. |
| 2026-06-08 | PFM backend API 호출을 리소스별 `lib/api/*` helper로 분리한다. | `Simulation2Page`와 UI 카드에서 직접 `/api/v1` URL, body 직렬화, WebSocket URL을 조립하면 backend contract 변경 영향이 presentation 계층까지 번진다. | UI는 상태 전이와 사용자 interaction에 집중하고, endpoint/path/query/download/WS URL 처리는 API adapter 계층에서 관리한다. |
| 2026-06-08 | 사용자 job monitoring은 WS 우선, job detail/list는 `sync=false` polling fallback으로 관리한다. | 자동 job detail/list sync는 Lab Gateway 장애와 비용이 사용자 화면에 반복 전파될 수 있고, backend job monitor WS는 raw upstream message를 릴레이한다. | job monitor WS는 direct VTK viewer cache lifecycle과 분리하며, 확정 job 상태는 `getJob(jobId, { sync: false })`로 갱신한다. |
| 2026-06-16 | 현재 실행 중인 사용자 job event polling은 `sync=true`로 호출한다. | `GET /jobs/{jobId}/events?sync=true`가 응답 전에 Lab 상태 상세를 동기화하고 상태/진행 변화 이벤트를 생성하므로, 사용자가 실행 중인 시뮬레이션 진행 상태를 실시간에 가깝게 확인할 수 있다. | `useJobMonitorSession`은 event sync를 먼저 수행한 뒤 cache-only `getJob`을 조회한다. job list/detail과 admin passive polling의 `sync=false` 정책은 유지한다. |
| 2026-06-08 | Result 선택과 visualization 표시를 분리한다. | result 목록 조회나 row 선택만으로 고비용 시각화 데이터를 요청하면 사용자 의도와 backend 자원 비용을 혼동한다. | row 선택은 `selectedResultSummary`와 `ResultExplorerPanel` 상세 탐색만 갱신하고, VTK viewer 표시는 `시각화 열기` 버튼에서만 시작한다. 표시 field는 `getResult(resultId)`의 실제 field 후보에서 결정한다. |
| 2026-06-16 | `/simulation2` 기본 결과 viewer를 backend visualization session에서 direct VTK.js 렌더링으로 전환한다. | API 서버가 권한 검증 후 VTK XML root/piece content를 proxy하는 endpoint를 제공하므로, 브라우저가 Lab Server/Trame 세션을 직접 호출하거나 유지할 필요가 없다. | `Simulation2Page`는 result id와 field만 열림 상태로 관리한다. `VtkResultViewer`와 `useVtkTimestepCache`가 timestep metadata polling, ±5 sliding-window content cache, VTK.js scene 렌더링을 담당한다. |
| 2026-06-17 | direct VTK viewer의 color map과 scalar legend는 프론트 렌더링 상태로 처리한다. | color map 선택과 사용자 팔레트 stop 조작은 이미 받은 scalar 값을 색으로 매핑하는 표현 방식이며 backend cache/content 요청을 늘릴 이유가 없다. | `vtkColorMaps.ts`가 template/stop 검증/legend row 계산을 맡고, `VtkResultViewer`가 VTK.js `ColorTransferFunction` lookup table만 갱신한다. 사용자 팔레트 stop은 의미 이름, 위치 의미, 적용 scalar 값 미리보기를 UI에서 함께 표시한다. |
| 2026-06-17 | direct VTK viewer의 초기/리셋 camera는 x,z 평면을 기준으로 맞춘다. | 2D PFM simulation grid는 `x,y,1`이 아니라 `x,1,z` 형태라 기본 x,y view는 연구자가 기대하는 평면을 정면으로 보여주지 못한다. | `VtkResultViewer`는 camera를 y축 방향에서 바라보게 하고 view-up을 z축으로 설정한 뒤 visible bounds에 fit한다. |
| 2026-06-17 | 브라우저 Lab Server/Gateway 직접 연동 코드를 제거한다. | 시각화는 API 서버 result endpoint와 VTK.js 렌더러로 대체되었고, 프론트가 Lab Server URL을 만들거나 여는 경로는 인증/계약 경계를 흐린다. | `lib/api/labserver*`, `components/simulation/trame/*`, Lab Server 직결 문서 예제를 제거한다. admin 화면도 `viewerUrl`을 iframe 또는 새 창으로 열지 않고 진단용 값으로만 표시한다. |
| 2026-06-17 | direct VTK viewer의 후처리 분석은 cached timestep content 기준으로 프론트에서 계산한다. | phase fraction, mass check, histogram, ROI, line profile은 API 서버가 별도 분석 endpoint를 제공하지 않아도 현재 VTK XML content에서 계산 가능하다. 전체 timestep/field를 강제 로딩하면 backend cache 부담이 커지므로 현재 ±5 sliding window cache 안에서만 계산한다. | `useVtkTimestepCache`는 ready cached content를 노출하고, `vtkAnalysis.ts`가 순수 계산을 담당한다. Contour overlay처럼 point cloud topology만으로 안정 구현하기 어려운 기능은 별도 backend/structured-grid 계약 전에는 제공하지 않는다. |
| 2026-06-17 | `/simulation2` 화면을 좌측 트리, 중앙 3탭, 우측 컨텍스트 패널 워크벤치로 재배치한다. | 카드가 세로로 누적되는 페이지형 UI는 연구자가 채팅, result 탐색, VTK viewer를 오가며 쓰기에 탐색 비용이 크다. API 호출과 workflow orchestration은 유지하고 presentation 배치만 바꾼다. | `components/simulation/workbench/*`가 레이아웃, 세션 트리, 중앙 탭, 탭별 context panel을 담당한다. `Simulation2Page`는 기존 API helper와 workflow handler를 그대로 조립하며, result 선택은 Result Explorer 탭으로, 시각화 열기는 Visualization 탭으로 전환한다. |
| 2026-06-18 | `/simulation2` 시각화 상세 도구는 우측 context panel에 배치한다. | 중앙 Visualization 탭은 핵심 VTK canvas와 최소 viewer toolbar에 집중해야 하며, color map, scalar range, probe/profile/stats/time/export는 보조 조작 패널 성격이다. | `VtkResultViewer`는 분석 계산과 다운로드 handler를 계속 소유하지만, 워크벤치에서는 해당 도구 UI를 `VisualizationContextPanel` host로 portal 렌더링한다. |
| 2026-06-18 | direct VTK viewer의 실제 물리 시간 표시는 확인된 메타데이터가 있을 때만 제공한다. | timestep index와 실제 시뮬레이션 시간 간격을 프론트가 임의 변환하면 잘못된 물리 시간을 표시할 수 있다. | `vtkRectilinearPointCloud.ts`가 backend timestep content 응답의 `physical_time`을 우선 사용하고, 없으면 VTK FieldData/TimeValue 계열 값을 fallback으로 파싱한다. `VtkResultViewer`는 확인된 값을 ns/us/ms/s/m 단위로 보기 좋게 환산한다. 메타데이터가 없으면 `메타데이터 없음`을 표시한다. |
| 2026-06-20 | `/simulation2`의 복구 가능한 사용자 draft 상태만 Zustand `sessionStorage` store에 둔다. | 채팅 입력값, 편집 중 파라미터, 최근 텍스트성 파일 열람 상태는 새로고침이나 실수 이동 후 복구될 때 UX 이득이 크지만, backend 확정 상태와 VTK content cache까지 전역 store에 넣으면 stale state와 저장 비용이 커진다. | `components/simulation/sessions/usePfmDraftStore.ts`가 unsent chat input, editable parameter draft, raw extra parameter input, 최근 1개 text file bundle만 저장한다. Workflow/job/result/VTK content/auth 상태는 기존 page state, hooks, API helper, React Query 정책을 유지한다. |
| 2026-06-22 | 사용자 지정 VTK field는 frontend 합성 scalar로 처리한다. | Backend가 수식 field contract를 제공하지 않은 상태에서 새 endpoint나 fake upstream field를 만들면 API 경계를 흐린다. 기존 direct VTK content 계약으로 source field를 읽고 브라우저 view model에서 수식을 계산하는 것이 가장 좁은 변경이다. | `CustomFieldSelector`가 수식을 검증하고, `VtkResultViewer`가 source field content를 기존 helper로 로드해 custom scalar를 계산한다. 두 개 이상의 source field를 참조하면 분석 그래프는 source field와 formula series를 함께 표시하며 색상은 viewer-local state로만 관리한다. |
| 2026-06-08 | Phase 7 회귀 보호를 API helper contract test와 정적 경계 체크로 고정한다. | frontend page가 다시 endpoint 문자열이나 raw API 호출을 조립하면 backend contract drift가 UI 계층으로 번진다. | `lib/api/*.test.ts`, `components/simulation/*test.tsx`, `components/pages/simulation/Simulation2Page.test.tsx`, `npm run test:boundaries`를 Phase 7 검증 축으로 사용하고, helper-to-endpoint 정책은 `docs/api/frontend-backend-api-map.md`에 기록한다. |
| 2026-06-09 | Backend error envelope 표시를 `lib/api/errors.ts`와 `components/common/ApiError*`로 공통화한다. | 관리자 화면 내부 error panel에만 details parsing이 있으면 사용자 화면에서 validation/upstream diagnostics가 유실된다. | UI는 normalized error view model을 표시만 하며, 422 validation은 draft/editing context와 invalid field 표시로 연결하고 raw details는 redaction된 값만 노출한다. |
| 2026-06-09 | Backend DTO drift는 API helper에서 흡수하고 PFM page 직접 호출을 금지한다. | backend simulation composition 예시와 canonical shape가 배포별로 다를 수 있고, legacy page의 자체 fetch는 token refresh와 `sync=false` 정책을 우회할 수 있다. | `lib/api/simulations.ts`가 flat/canonical composition을 정규화하고 PATCH warnings를 보존한다. FastAPI 기본 422는 `lib/apiClient.ts`에서 `VALIDATION_ERROR`로 변환하며, boundary check는 legacy `PFMSimulationPage`의 raw fetch/API 호출도 막는다. |
