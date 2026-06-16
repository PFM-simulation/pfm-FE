# Frontend Backend API Map

이 문서는 pfm-FE 프론트엔드가 PFM backend API를 어떤 helper 경계로 호출하는지 기록한다.
상세 backend 계약서는 `docs/api/specification.md`와 backend 명세를 기준으로 하며, 이 문서는 프론트 사용 맵과 회귀 테스트 기준만 둔다.

## 검증 명령

필수 회귀 검증:

```bash
npm run test:run
npx tsc --noEmit --pretty false
```

Phase 7 경계 검증:

```bash
npm run test:boundaries
```

`test:boundaries`는 `components/pages/Simulation2Page.tsx`가 job/result/visualization/simulation endpoint를 직접 조립하거나 `apiRequest`/`authFetch`를 직접 호출하는 회귀를 막는다.

## 공통 Helper

| Helper | Responsibility | Test |
| --- | --- | --- |
| `lib/api/http.ts` | path segment encoding, query serialization, binary download, backend WebSocket URL, keepalive request | `lib/api/http.test.ts` |
| `lib/apiClient.ts` | JSON request, auth header, token refresh, `X-New-Access-Token`, API base URL validation | `lib/apiClient.test.ts` |
| `lib/api/errors.ts` | backend error envelope, `ApiError`, unknown error를 user/admin 표시용 normalized model로 변환하고 details redaction 수행 | `lib/api/errors.test.ts`, `components/common/ApiErrorDetailsPanel.test.tsx` |

원칙:

- UI 파일은 endpoint 문자열, query string, binary download 처리, WebSocket URL을 직접 만들지 않는다.
- path segment는 helper 내부에서 `encodePathSegment`로 encode한다.
- binary download는 `downloadBinary`를 사용해 filename/content type/error envelope을 보존한다.
- WebSocket은 backend proxy URL helper를 사용한다.
- error details는 UI에서 직접 파싱하지 않고 `normalizeApiError`와 `ApiErrorNotice`/`ApiErrorDetailsPanel`로 표시한다.
- FastAPI 기본 422 `{ detail: [...] }` 응답은 `lib/apiClient.ts`에서 `VALIDATION_ERROR` envelope로 변환해 `invalidFields`와 `validationErrors`를 보존한다.

## Resource Helper Map

| Frontend helper | Backend endpoint family | Query/body policy | Test |
| --- | --- | --- | --- |
| `lib/api/chatSessions.ts` | `/api/v1/chat-sessions` | title/status/page/size query와 message DTO를 helper에서 만든다. LLM 응답 생성을 포함하는 `POST /chat-sessions/{id}/messages` 호출은 10분 transport timeout을 적용한다. | `lib/api/chatSessions.test.ts` |
| `lib/api/simulations.ts` | `/api/v1/simulations` | simulation create/update/input-preview DTO를 helper에서 만든다. job/result wrapper는 호환용이며 전용 helper에 위임한다. `composition`은 backend canonical `{ solvent, solutes }`와 flat element map 모두를 normalized UI composition으로 변환할 수 있고, PATCH 응답 `warnings`를 DTO에 보존한다. | `lib/api/simulations.test.ts` |
| `lib/api/jobs.ts` | `/api/v1/simulations/{simulationId}/jobs`, `/api/v1/jobs/{jobId}` | 자동 job list/detail 호출은 `{ sync: false }`를 명시한다. 현재 실행 중인 사용자 job event polling은 `{ sync: true }`를 명시하고, submit body에는 `autoVisualization`을 명시한다. | `lib/api/jobs.test.ts`, `components/pages/Simulation2Page.test.tsx` |
| `lib/api/results.ts` | `/api/v1/simulations/{simulationId}/results`, `/api/v1/results/{resultId}` | result list/detail/fields에는 명세 외 `sync` query를 붙이지 않는다. field catalog는 사용자 액션 전 자동 호출하지 않고, field file list에서 `timestep`이 있으면 range query를 생략한다. | `lib/api/results.test.ts`, `components/simulation/JobResultListCard.test.tsx`, `components/simulation/ResultExplorerPanel.test.tsx` |
| `lib/api/visualizations.ts` | `/api/v1/results/{resultId}/visualizations`, `/api/v1/visualizations/{visualizationId}` | create body는 `field`, `colormap`, `viewAngle`만 보낸다. PATCH는 빈 값 제거 후 non-empty body만 호출한다. screenshot은 PNG binary helper를 사용한다. | `lib/api/visualizations.test.ts`, `components/simulation/VisualizationControlBar.test.tsx`, `components/pages/Simulation2Page.test.tsx` |
| `lib/api/admin.ts` | admin endpoint family and common visualization/result helpers | 관리자 화면은 공용 result/visualization helper를 재사용하고 admin-specific DTO만 유지한다. | `lib/api/admin.test.ts` |

## 사용자 화면 경계

`components/pages/Simulation2Page.tsx`는 화면 상태와 사용자 intent orchestration만 담당한다.

- job monitor URL: `createJobMonitorWebSocketUrl`
- job polling fallback: `listJobEvents(jobId, { sync: true })`, `getJob(jobId, { sync: false })`
- result list/detail: `listSimulationResults`, `getResult`
- visualization create/detail/control/screenshot/ws: `createVisualization`, `getVisualization`, `updateVisualization`, `downloadVisualizationScreenshot`, `createVisualizationWebSocketUrl`
- unload cleanup: `deleteVisualizationKeepalive`

## 회귀 보호 범위

Phase 7에서 고정하는 주요 회귀:

- result row 선택은 visualization 생성 API를 호출하지 않는다.
- Result Explorer는 result detail은 선택 시 조회하되 field catalog와 field file/download API를 영역별 사용자 액션으로 분리한다.
- visualization 생성은 사용자 명시 액션에서만 수행한다.
- visualization field는 Result Explorer의 selected field를 우선하고, 실제 result field 후보에 포함될 때만 사용한다. 없으면 `phase` 또는 첫 field fallback을 적용한다.
- control/screenshot 실패는 viewer 세션을 닫지 않는다.
- 422 validation details는 draft/editing context와 invalid field 표시로 연결된다.
- cancel 실패는 local job 상태를 거짓 `cancelled`로 바꾸지 않고 inline diagnostics로 남긴다.
- WS `1013` 최대 재시도 실패는 viewer 사용 가능 안내로 표시된다.
- job list/detail polling은 cache-only 성격의 `sync=false`를 유지하고, 현재 실행 중 job event polling은 Lab 상태 동기화를 위해 `sync=true`를 유지한다.
- result/visualization 계열에는 job 전용 `sync` query를 붙이지 않는다.
- UI에서 raw `/api/v1` resource endpoint를 조립하지 않는다.
- `components/pages/PFMSimulationPage.tsx` legacy workbench도 PFM backend 호출은 `lib/api/*` helper를 사용한다. 화면에 endpoint 문자열을 안내 목적으로 표시할 수는 있지만 raw `fetch`/`apiRequest`로 호출하지 않는다.
