# Phase 05: Results and Visualization

## 목표

관리자가 시뮬레이션 결과를 검증하고, field/file catalog를 확인하며, 필요한 파일 다운로드와 Trame 시각화 세션 관리를 수행할 수 있게 한다.

## 구현 범위

- 시뮬레이션 상세 안에 결과 목록과 결과 상세 영역을 추가한다.
- 결과 상세에서 output summary, log excerpt, BASIC excerpt를 확인한다.
- field 목록과 field별 파일 목록을 사용자의 명시적 액션으로 조회한다.
- 파일 다운로드를 제공한다.
- 결과 기반 visualization session 생성, 조회, 제어, 종료, screenshot 요청을 제공한다.

## 사용할 API

- `GET /api/v1/simulations/{simulationId}/results`
- `GET /api/v1/results/{resultId}`
- `GET /api/v1/results/{resultId}/fields`
- `GET /api/v1/results/{resultId}/fields/{fieldName}/files?page={page}&size={size}&timestep={timestep}&fromTimestep={fromTimestep}&toTimestep={toTimestep}`
- `GET /api/v1/results/{resultId}/files/{fileId}/download`
- `POST /api/v1/results/{resultId}/visualizations`
- `GET /api/v1/visualizations/{visualizationId}`
- `PATCH /api/v1/visualizations/{visualizationId}`
- `DELETE /api/v1/visualizations/{visualizationId}`
- `GET /api/v1/visualizations/{visualizationId}/screenshot`

## UI 구성

- 결과 목록:
  - resultId, jobId, status, createdAt 표시
  - completed와 failed를 구분하되, 부분 결과가 completed로 분류될 수 있음을 summary.jobStatus와 함께 표시한다.
- 결과 상세:
  - completedAt, files, summary fields, totalFiles, totalSizeBytes 표시
  - currentTimestep, currentTemperature, solidFraction, walltime 표시
  - logExcerpt, basicExcerpt는 접이식 패널로 표시
- field catalog:
  - "필드 목록 불러오기" 버튼으로 `GET /fields` 호출
  - fieldName, cachedFileCount, firstTimestep, lastTimestep, totalSizeBytes 표시
  - field별 파일 목록은 field 선택 후 호출
- 파일 목록:
  - page, size, timestep, from/to timestep 필터 제공
  - fileId, name, timestep, sizeBytes 표시
  - download 버튼 제공
- visualization:
  - field, colormap, viewAngle로 세션 생성
  - viewerUrl 열기 또는 iframe 표시
  - field, colormap, viewAngle, timestep 제어
  - screenshot 요청
  - close 버튼 제공

## 상태와 에러 처리

- 결과 목록과 결과 상세는 Lab 동기화를 유발할 수 있으므로 로딩 상태를 명확히 표시한다.
- `GET /fields`와 field file list는 비용이 큰 API이므로 자동 반복 polling을 하지 않는다.
- field file list에서 `400 VALIDATION_ERROR`가 오면 timestep 범위 오류로 표시한다.
- 다운로드는 JSON이 아닌 attachment 응답이므로 `authFetch` 기반 helper를 사용한다.
- visualization 생성/제어/종료 실패의 `UPSTREAM_LAB_ERROR`는 phase 04와 같은 진단 패널로 표시한다.
- screenshot은 `format=png`만 허용한다.

## 완료 기준

- 관리자가 결과 목록과 결과 상세 summary를 확인할 수 있다.
- field 목록과 field별 파일 목록을 필요할 때만 불러올 수 있다.
- 결과 파일 다운로드가 동작한다.
- Trame visualization session을 생성, 조회, 제어, 종료할 수 있다.
- visualization screenshot 요청 실패와 upstream 실패가 화면에 명확히 표시된다.

