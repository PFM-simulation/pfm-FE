# Trame Visualization Service 명세서 (port 8003)

PFM 시뮬레이션 출력(PVTR)을 VTK 오프스크린 렌더링으로 시각화하는 세션 기반 서비스.

**Base URL:** `http://localhost:8003`

---

## 개요

- 세션 기반: 시뮬레이션당 시각화 세션 생성 → 필드/타임스텝/카메라 조작 → 스크린샷 캡처
- VTK 오프스크린 렌더링 (GPU 불필요)
- Live 모드: 실행 중인 시뮬레이션의 새 출력 자동 감지
- 지원 컬러맵: coolwarm, viridis, jet, grayscale
- 기본 렌더링 해상도: 800x800

---

## 헬스체크

### GET /health

**Response** `200 OK`
```json
{
  "status": "healthy",
  "service": "Trame Visualization Service",
  "version": "2.0.0",
  "vtk_available": true,
  "active_sessions": 3
}
```

### GET /

**Response** `200 OK`
```json
{
  "service": "Trame Visualization Service",
  "version": "2.0.0",
  "endpoints": {
    "health": "/health",
    "sessions": "/api/v1/sessions",
    "viewer": "/viewer/{session_id}"
  }
}
```

---

## 세션 관리

### POST /api/v1/sessions

시각화 세션 생성. VTK 렌더링 파이프라인을 초기화하고 PVTR 파일을 로드.

**Request Body:**
```json
{
  "simulation_id": "AlMg_test01",
  "config": {
    "field": "iP1",
    "colormap": "coolwarm",
    "view_angle": "xy"
  },
  "live": false
}
```

| 필드 | 타입 | 필수 | 기본값 | 설명 |
|------|------|------|--------|------|
| simulation_id | string | O | - | 시뮬레이션 이름 또는 ID |
| config | object | X | {} | 초기 시각화 설정 |
| config.field | string | X | "iP1" | 초기 표시 필드 |
| config.colormap | string | X | "coolwarm" | 컬러맵 |
| config.view_angle | string | X | "xy" | 뷰 앵글 |
| live | bool | X | false | 라이브 모드 (새 출력 대기) |

**데이터 탐색 경로 (우선순위):**
1. Gateway API를 통해 시뮬레이션의 `app_directory` 조회
2. `{PFM_BASE_DIR}/{simulation_id}/outputs/`
3. `{PFM_BASE_DIR}/{simulation_id}/`

**Response** `200 OK`
```json
{
  "session_id": "viz_a1b2c3d4",
  "simulation_id": "AlMg_test01",
  "status": "ready",
  "live": false,
  "websocket_path": "/ws/viz_a1b2c3d4",
  "fields_available": ["iP1", "MG", "SI", "TEMP"],
  "current_timestep": 0,
  "total_timesteps": 50
}
```

| status 값 | 설명 |
|-----------|------|
| ready | 데이터 로드 완료, 렌더링 가능 |
| waiting | live 모드에서 데이터 대기 중 |
| error | 데이터 로드 실패 |
| initializing | 초기화 중 |

**Response** `400 Bad Request` (live=false이고 데이터 없을 때)
```json
{ "detail": "No PVTR output files found for simulation 'xxx'" }
```

### GET /api/v1/sessions

전체 세션 목록.

**Response** `200 OK`
```json
[
  {
    "session_id": "viz_a1b2c3d4",
    "simulation_id": "AlMg_test01",
    "status": "ready",
    "created_at": "2026-03-10T12:00:00",
    "field": "iP1",
    "colormap": "coolwarm",
    "timestep": 25,
    "fields_available": ["iP1", "MG", "TEMP"],
    "total_timesteps": 50,
    "error": null,
    "live": false,
    "websocket_path": "/ws/viz_a1b2c3d4"
  }
]
```

### GET /api/v1/sessions/{session_id}

세션 상세 정보.

**Response** `200 OK` — 위와 동일한 세션 객체

**Response** `404 Not Found`
```json
{ "detail": "Session not found" }
```

### POST /api/v1/sessions/{session_id}/refresh

데이터 새로고침. 새로운 PVTR 파일 탐지 (live 모드에서 유용).

**Response** `200 OK`
```json
{
  "session_id": "viz_a1b2c3d4",
  "status": "ready",
  "new_files": true,
  "total_timesteps": 55,
  "fields": ["iP1", "MG", "TEMP"]
}
```

### DELETE /api/v1/sessions/{session_id}

세션 삭제 및 리소스 해제.

**Response** `200 OK`
```json
{
  "message": "Session closed",
  "session_id": "viz_a1b2c3d4"
}
```

---

## 시각화 제어

### POST /api/v1/sessions/{session_id}/field

표시 필드 변경.

**Request Body:**
```json
{ "field": "TEMP" }
```

**Response** `200 OK`
```json
{ "field": "TEMP" }
```

### POST /api/v1/sessions/{session_id}/timestep

타임스텝 변경.

**Request Body:**
```json
{ "timestep": 25 }
```

**Response** `200 OK`
```json
{ "timestep": 25 }
```
- 0 이하 → 0으로 클램핑
- total_timesteps 초과 → total_timesteps로 클램핑

### POST /api/v1/sessions/{session_id}/colormap

컬러맵 변경.

**Request Body:**
```json
{ "colormap": "viridis" }
```

**Response** `200 OK`
```json
{ "colormap": "viridis" }
```

지원 컬러맵: `coolwarm`, `viridis`, `jet`, `grayscale`

### POST /api/v1/sessions/{session_id}/view

뷰 앵글 변경.

**Request Body:**
```json
{ "view": "xz" }
```

**Response** `200 OK`
```json
{ "view": "xz" }
```

### POST /api/v1/sessions/{session_id}/control

통합 컨트롤. 여러 설정을 한 번에 변경.

**Request Body:** (모든 필드 optional)
```json
{
  "field": "iP1",
  "timestep": 30,
  "colormap": "viridis"
}
```

| 필드 | 타입 | 설명 |
|------|------|------|
| field | string | 표시 필드 |
| timestep | int | 타임스텝 |
| colormap | string | 컬러맵 (`color_map`도 허용) |

**Response** `200 OK`
```json
{
  "status": "ok",
  "field": "iP1",
  "timestep": 30
}
```

### POST /api/v1/sessions/{session_id}/camera

카메라 조작. 증분(incremental) 방식.

**Request Body:** (모든 필드 optional)
```json
{
  "delta_azimuth": 10.0,
  "delta_elevation": -5.0,
  "zoom": 1.2,
  "pan_x": 0.05,
  "pan_y": -0.03,
  "reset": false
}
```

| 필드 | 타입 | 기본값 | 설명 |
|------|------|--------|------|
| delta_azimuth | float | 0.0 | 수평 회전 (도) |
| delta_elevation | float | 0.0 | 수직 회전 (도) |
| zoom | float | 1.0 | 줌 배율 (>1 확대, <1 축소) |
| pan_x | float | 0.0 | 수평 패닝 (정규화 좌표, -1~1) |
| pan_y | float | 0.0 | 수직 패닝 (정규화 좌표, -1~1) |
| reset | bool | false | true면 카메라를 초기 위치로 리셋 |

**Response** `200 OK`
```json
{ "status": "ok" }
```

---

## 스크린샷

### GET /api/v1/sessions/{session_id}/screenshot

현재 뷰의 PNG 스크린샷.

**Query Parameters:**
| 파라미터 | 타입 | 기본값 | 설명 |
|----------|------|--------|------|
| width | int | 800 | 이미지 폭 (px) |
| height | int | 800 | 이미지 높이 (px) |

**Response** `200 OK`
- Content-Type: `image/png`
- Body: PNG 바이너리

**Response** `503 Service Unavailable`
```json
{ "detail": "VTK not available" }
```

### GET /api/v1/sessions/{session_id}/latest

데이터 새로고침 + 최신 타임스텝으로 이동 + 스크린샷을 base64로 반환. 프론트엔드 라이브 뷰에 적합.

**Query Parameters:**
| 파라미터 | 타입 | 기본값 | 설명 |
|----------|------|--------|------|
| width | int | 800 | 이미지 폭 (px) |
| height | int | 800 | 이미지 높이 (px) |

**Response** `200 OK` (데이터 있을 때)
```json
{
  "session_id": "viz_a1b2c3d4",
  "status": "ready",
  "timestep": 50,
  "total_timesteps": 50,
  "field": "iP1",
  "fields_available": ["iP1", "MG", "TEMP"],
  "frame_base64": "iVBORw0KGgoAAAANSUhEUgAA...",
  "new_files": true
}
```

**Response** `200 OK` (데이터 아직 없을 때)
```json
{
  "session_id": "viz_a1b2c3d4",
  "status": "waiting",
  "total_timesteps": 0,
  "message": "No output files yet"
}
```

### POST /api/v1/sessions/{session_id}/animation

애니메이션 정보 조회.

**Response** `200 OK`
```json
{
  "session_id": "viz_a1b2c3d4",
  "total_frames": 51,
  "fields": ["iP1", "MG", "TEMP"],
  "message": "Use screenshot endpoint with different timesteps"
}
```

---

## 내장 뷰어

### GET /viewer/{session_id}

브라우저 내장 HTML 뷰어. iframe으로 임베딩 가능.

**Query Parameters:**
| 파라미터 | 타입 | 기본값 | 설명 |
|----------|------|--------|------|
| mode | string | "embed" | 표시 모드 |

**Response** `200 OK`
- Content-Type: `text/html`
- 인터랙티브 뷰어: 필드/컬러맵 선택, 타임스텝 슬라이더, 마우스 카메라 조작

**뷰어 조작법:**
| 조작 | 동작 |
|------|------|
| 좌클릭 드래그 | 회전 (azimuth/elevation) |
| 우클릭 드래그 | 패닝 |
| 마우스 휠 | 줌 |
| 더블 클릭 | 카메라 리셋 |
| 터치 1손가락 | 회전 |
| 터치 2손가락 핀치 | 줌 |

---

## 시뮬레이션 탐색

### GET /simulations

PVTR 출력이 있는 시뮬레이션 목록. 세션 생성 전 확인용.

**Response** `200 OK`
```json
[
  {
    "name": "AlMg_test01",
    "fields": ["iP1", "MG", "SI", "TEMP"]
  },
  {
    "name": "AlZn_run02",
    "fields": ["iP1", "ZN", "TEMP"]
  }
]
```

---

## 에러 응답 (공통)

| 코드 | 설명 |
|------|------|
| 400 | 잘못된 요청 (데이터 없는 비-live 세션 생성 등) |
| 404 | 세션 not found |
| 500 | 스크린샷 캡처 실패 |
| 503 | VTK 미설치 |

---

## 렌더링 파이프라인

```
PVTR 파일 → vtkXMLPRectilinearGridReader
           → vtkRectilinearGridGeometryFilter (2D 슬라이싱)
           → vtkPolyDataMapper + vtkLookupTable (컬러맵)
           → vtkRenderer (오프스크린)
           → vtkWindowToImageFilter → PNG
```

- 2D 슬라이싱: Y축 중간 평면 자동 선택 (y 범위 > 0일 때)
- 스칼라 범위: 첫/중간/마지막 파일에서 샘플링하여 전역 범위 캐싱
- 카메라: 2D 데이터(y=0)일 때 정사영(parallel projection) 자동 적용
