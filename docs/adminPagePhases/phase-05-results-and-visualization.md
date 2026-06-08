# Phase 05: Results and Visualization

## 목표

관리자가 선택한 시뮬레이션의 결과 메타데이터, 출력 필드, 파일 목록, 다운로드, Trame visualization session을 운영 화면에서 확인하고 제어할 수 있게 한다.

결과 상세 조회와 field/file catalog 조회는 비용이 다르므로 UI에서 명확히 분리한다.

## 구현 범위

- Simulation detail 내부에 `Results` 영역을 추가한다.
- result 목록과 선택 result detail을 제공한다.
- 선택한 result는 URL `resultId`와 동기화한다.
- field 목록과 field file 목록은 자동 호출하지 않고 버튼 기반 수동 조회로 둔다.
- result file download helper를 제공한다.
- Result detail 내부에 `Visualization` 영역을 추가한다.
- visualization 생성, 조회, 제어, screenshot, 종료를 HTTP API로 구현한다.
- visualization WebSocket 직접 프록시 UI는 v1에서 제외한다.

## 사용할 API

- `GET /api/v1/simulations/{simulationId}/results`
- `GET /api/v1/results/{resultId}`
- `GET /api/v1/results/{resultId}/fields`
- `GET /api/v1/results/{resultId}/fields/{fieldName}/files`
- `GET /api/v1/results/{resultId}/files/{fileId}/download`
- `POST /api/v1/results/{resultId}/visualizations`
- `GET /api/v1/visualizations/{visualizationId}`
- `PATCH /api/v1/visualizations/{visualizationId}`
- `DELETE /api/v1/visualizations/{visualizationId}`
- `GET /api/v1/visualizations/{visualizationId}/screenshot`

## Results UI

- result 목록:
  - `resultId`
  - `jobId`
  - `status`
  - `createdAt`
- result detail:
  - `completedAt`
  - 기본 files
  - `summary.upstreamState`
  - `summary.jobStatus`
  - `summary.simulationStatus`
  - `summary.appDirectory`
  - `summary.trameSessionId`
  - `summary.fields`
  - `summary.totalFiles`
  - `summary.totalSizeBytes`
  - `summary.currentTimestep`
  - `summary.currentTemperature`
  - `summary.solidFraction`
  - `summary.walltime`
- `logExcerpt`와 `basicExcerpt`는 접을 수 있는 panel로 표시한다.
- result status가 `completed`여도 cancel 이후 partial result일 수 있으므로 `summary.jobStatus`를 함께 표시한다.

## Field/File UI

- field list:
  - "필드 목록 불러오기" 버튼을 누를 때 `GET /fields`를 호출한다.
  - `fieldName`
  - `cachedFileCount`
  - `firstTimestep`
  - `lastTimestep`
  - `totalSizeBytes`
  - `catalogStatus`
- field file list:
  - field 선택 후 사용자가 버튼을 눌렀을 때 호출한다.
  - 필터: `page`, `size`, `timestep`, `fromTimestep`, `toTimestep`
  - `fileId`
  - `name`
  - `timestep`
  - `sizeBytes`
  - download 버튼
- fieldName과 fileId path segment는 반드시 `encodeURIComponent`를 적용한다.
- `fromTimestep > toTimestep`이면 요청 전 클라이언트에서 막고, 서버 `400 VALIDATION_ERROR`도 표시한다.

## Download Helper

- download는 `apiRequest`가 아니라 `authFetch` 기반 blob helper를 사용한다.
- 응답 `Blob`, `filename`, `contentType`을 반환한다.
- filename 우선순위:
  - `Content-Disposition` filename
  - field file list의 `name`
  - fileId fallback
- content type은 응답 header를 보존한다.
- 브라우저 다운로드용 object URL은 클릭 후 revoke한다.

## Visualization UI

- 생성 form:
  - `field`
  - `colormap`
  - `viewAngle`
- 생성 후 표시:
  - `visualizationId`
  - `status`
  - `viewerUrl`
  - `websocketUrl`
  - `fieldsAvailable`
  - `currentTimestep`
  - `totalTimesteps`
- 제어 form:
  - `field`
  - `colormap`
  - `viewAngle`
  - `timestep`
  - `deltaAzimuth`
  - `deltaElevation`
  - `zoom`
  - `panX`
  - `panY`
  - `reset`
  - 값이 있는 필드만 PATCH body에 포함한다.
- screenshot:
  - `format=png`만 사용한다.
  - `width`, `height`는 선택 입력으로 둔다.
  - `Content-Disposition` filename이 없으면 `visualization-{visualizationId}.png`를 fallback으로 사용한다.
- close 버튼:
  - active session 종료를 명시적으로 제공한다.

## Viewer 정책

- `viewerUrl`이 `http` 또는 `https`가 아니면 iframe을 렌더링하지 않는다.
- iframe이 CSP 또는 `X-Frame-Options`로 막히면 "새 창 열기" fallback을 제공한다.
- active visualization이 있으면 result detail 상단에 session banner를 표시한다.
- detail 닫기 또는 탭 이동 전 active session이 있으면 close 안내를 표시한다.
- navigation 시점의 async DELETE는 신뢰하지 않고, 화면 안의 close 버튼을 기본 종료 경로로 둔다.

## 상태와 에러 처리

- result 목록과 result detail은 Lab 동기화를 유발할 수 있으므로 loading 상태를 명확히 표시한다.
- field list와 file list는 자동 polling하지 않는다.
- field/file 호출 실패의 `UPSTREAM_REQUEST_ERROR`는 진단 패널로 표시한다.
- visualization 생성, 제어, 종료, screenshot 실패의 `UPSTREAM_LAB_ERROR`는 Phase 04와 같은 진단 패널을 사용한다.
- `resultId` 또는 `visualizationId`가 `404 NOT_FOUND`이면 URL query에서 제거하고 toast를 표시한다.

## 완료 조건

- result 목록과 result detail summary를 조회할 수 있다.
- partial result 판단을 위해 `summary.jobStatus`를 함께 표시한다.
- field list와 field file list가 수동 액션으로만 호출된다.
- field file pagination과 timestep 필터가 동작한다.
- 결과 파일 다운로드가 filename과 content type을 보존한다.
- visualization session 생성, 조회, 제어, screenshot, 종료가 가능하다.
- viewerUrl 안전성 검사와 새 창 fallback이 동작한다.
- active visualization close UX가 제공된다.
