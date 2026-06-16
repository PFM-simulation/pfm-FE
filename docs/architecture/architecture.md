# 아키텍처 문서 - pfm-FE

## 요약
cmsl 웹사이트의 pfm simulation page의 프론트엔드

## 기본 정보
- 스택: Next.js
- 데이터베이스: 미지정
- 인증 사용: 사용
- 외부 API 연동: 사용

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
- API 흐름: UI client component는 backend endpoint 문자열을 직접 조립하지 않고 `lib/api/*` 리소스 helper를 호출한다. JSON 요청은 `lib/apiClient.ts`의 `apiRequest`, binary 다운로드와 WebSocket URL/keepalive 보조 처리는 `lib/api/http.ts`를 경유한다.
- 저장 흐름:
- 외부 연동 흐름: `lib/apiClient.ts`는 PFM backend base URL, 인증 header, access token refresh, JSON error normalization을 담당한다. `lib/api/chatSessions.ts`, `simulations.ts`, `jobs.ts`, `results.ts`, `visualizations.ts`, `admin.ts`는 각 backend contract에 맞는 DTO와 호출 함수만 제공한다. LLM 응답 생성을 포함하는 chat message 요청은 backend 처리 시간을 고려해 helper 경계에서 10분 transport timeout을 적용한다.
- job monitoring 흐름: `Simulation2Page`는 job monitor WebSocket과 polling fallback을 orchestration하지만, URL 생성과 DTO는 `lib/api/jobs.ts`에 둔다. 자동 job detail/list 조회는 Lab sync 비용을 피하기 위해 `sync=false`를 명시한다. 현재 실행 중인 job의 event polling은 사용자 실시간 상태 표시를 위해 `sync=true`로 호출하고, WebSocket message는 상태 변경 힌트로만 처리한다.
- result/visualization 흐름: result 목록/상세/field/file/download API는 `lib/api/results.ts`, visualization 생성/조회/수정/삭제/screenshot/WS URL은 `lib/api/visualizations.ts`를 경유한다. 결과 선택은 `ResultExplorerPanel`의 상세 탐색 상태만 바꾸며, 새 visualization 생성은 사용자의 명시 액션에서만 수행한다.

## 아키텍처 결정
| Date | Decision | Reason | Impact |
| --- | --- | --- | --- |
| 2026-06-08 | PFM backend API 호출을 리소스별 `lib/api/*` helper로 분리한다. | `Simulation2Page`와 UI 카드에서 직접 `/api/v1` URL, body 직렬화, WebSocket URL을 조립하면 backend contract 변경 영향이 presentation 계층까지 번진다. | UI는 상태 전이와 사용자 interaction에 집중하고, endpoint/path/query/download/WS URL 처리는 API adapter 계층에서 관리한다. |
| 2026-06-08 | 사용자 job monitoring은 WS 우선, job detail/list는 `sync=false` polling fallback으로 관리한다. | 자동 job detail/list sync는 Lab Gateway 장애와 비용이 사용자 화면에 반복 전파될 수 있고, backend job monitor WS는 raw upstream message를 릴레이한다. | job monitor WS와 visualization WS는 별도 ref/lifecycle을 사용하며, 확정 job 상태는 `getJob(jobId, { sync: false })`로 갱신한다. |
| 2026-06-16 | 현재 실행 중인 사용자 job event polling은 `sync=true`로 호출한다. | `GET /jobs/{jobId}/events?sync=true`가 응답 전에 Lab 상태 상세를 동기화하고 상태/진행 변화 이벤트를 생성하므로, 사용자가 실행 중인 시뮬레이션 진행 상태를 실시간에 가깝게 확인할 수 있다. | `useJobMonitorSession`은 event sync를 먼저 수행한 뒤 cache-only `getJob`을 조회한다. job list/detail과 admin passive polling의 `sync=false` 정책은 유지한다. |
| 2026-06-08 | Result 선택과 visualization 생성을 분리한다. | result 목록 조회나 row 선택만으로 Trame 세션을 만들면 Lab 자원 비용과 사용자 의도를 혼동한다. | row 선택은 `selectedResultSummary`와 `ResultExplorerPanel` 상세 탐색만 갱신하고, `POST /results/{id}/visualizations`는 `시각화 열기` 버튼에서만 호출한다. 생성 field는 `getResult(resultId)`의 실제 field 후보에서 결정한다. |
| 2026-06-08 | 기본 visualization control은 backend API helper를 통해 수행하고 Advanced Trame 직접 연동과 분리한다. | backend visualization API와 Lab Server Gateway 직접 API는 인증/계약 경계가 다르다. | `VisualizationControlBar`는 callback만 내보내고 `Simulation2Page`가 `updateVisualization`, `downloadVisualizationScreenshot`, `getVisualization` helper로 제어한다. `AdvancedTramePanel`은 Lab Server 직결 고급 기능으로 유지한다. |
| 2026-06-08 | Phase 7 회귀 보호를 API helper contract test와 정적 경계 체크로 고정한다. | frontend page가 다시 endpoint 문자열이나 raw API 호출을 조립하면 backend contract drift가 UI 계층으로 번진다. | `lib/api/*.test.ts`, `components/simulation/*test.tsx`, `components/pages/Simulation2Page.test.tsx`, `npm run test:boundaries`를 Phase 7 검증 축으로 사용하고, helper-to-endpoint 정책은 `docs/api/frontend-backend-api-map.md`에 기록한다. |
| 2026-06-09 | Backend error envelope 표시를 `lib/api/errors.ts`와 `components/common/ApiError*`로 공통화한다. | 관리자 화면 내부 error panel에만 details parsing이 있으면 사용자 화면에서 validation/upstream diagnostics가 유실된다. | UI는 normalized error view model을 표시만 하며, 422 validation은 draft/editing context와 invalid field 표시로 연결하고 raw details는 redaction된 값만 노출한다. |
| 2026-06-09 | Backend DTO drift는 API helper에서 흡수하고 PFM page 직접 호출을 금지한다. | backend simulation composition 예시와 canonical shape가 배포별로 다를 수 있고, legacy page의 자체 fetch는 token refresh와 `sync=false` 정책을 우회할 수 있다. | `lib/api/simulations.ts`가 flat/canonical composition을 정규화하고 PATCH warnings를 보존한다. FastAPI 기본 422는 `lib/apiClient.ts`에서 `VALIDATION_ERROR`로 변환하며, boundary check는 legacy `PFMSimulationPage`의 raw fetch/API 호출도 막는다. |
