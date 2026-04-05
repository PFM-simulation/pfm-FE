# PFM Simulation Service 명세서 (port 8001)

PFM 시뮬레이션의 생성, 빌드, 실행, 모니터링, 출력 관리를 담당하는 백엔드 서비스.

**Base URL:** `http://localhost:8001`
**Prefix:** `/simulations`

---

## 데이터 모델

### SimulationRequest (생성 요청)

```json
{
  "simulation_name": "AlMg_test01",
  "alloy_type": "aluminum",
  "elements": ["AL", "MG", "SI"],
  "composition": { "MG": 0.05, "SI": 0.01 },
  "phases": [
    { "name": "LIQUID:L", "num_grains": 1, "cycle": 1, "nfold": 0 },
    { "name": "FCC_A1", "num_grains": 30, "cycle": 1, "nfold": 4 }
  ],
  "matrix_phase_index": 1,
  "grid_size": [100, 1, 100],
  "grid_spacing": 5e-8,
  "mpi_partition": [1, 1, 5],
  "cooling_rate": -10.0,
  "temperature_gradient": 0.0,
  "initial_undercooling": 1.0,
  "nucleation_threshold": 5.7e6,
  "nucleation_check_interval": 5000,
  "nucleus_radius": 1,
  "interface_width": 3.0,
  "interface_energy": 0.17,
  "grain_boundary_energy": 0.30,
  "anisotropy_strength": 0.015,
  "output_interval": 10000,
  "output_vtk": true,
  "output_raw": false,
  "temperature_range": [400, 1500],
  "thermo_calc_interval": 300,
  "mpi_nodes": []
}
```

#### 필드 상세

| 필드 | 타입 | 필수 | 기본값 | 검증 | 설명 |
|------|------|------|--------|------|------|
| simulation_name | string | O | - | 1~50자, `^[a-zA-Z][a-zA-Z0-9_]*$` | 고유 시뮬레이션 이름 |
| alloy_type | enum | X | "aluminum" | "aluminum" \| "ndfeb" | 합금 시스템 |
| elements | string[] | O | - | 2~8개 | 원소 목록 (자동 대문자) |
| composition | object | O | - | - | 용질 무게분율 (예: {"MG": 0.05}) |
| phases | PhaseConfig[] | O | - | 2~10개 | 상 설정 |
| matrix_phase_index | int | X | 1 | ≥1 | 매트릭스 상 인덱스 (1-based) |
| grid_size | [int,int,int] | X | [100,1,100] | - | 그리드 크기 (x,y,z). y=1이면 2D |
| grid_spacing | float | X | 5.0e-8 | >0 | 그리드 간격 (m) |
| mpi_partition | [int,int,int] | X | [1,1,5] | y=1이면 NPY=1 | MPI 분할 |
| cooling_rate | float | X | -10.0 | - | 냉각 속도 (K/s, 음수=냉각) |
| temperature_gradient | float | X | 0.0 | ≥0 | 온도 구배 (K/m) |
| initial_undercooling | float | X | 1.0 | ≥0 | 초기 과냉각 (K) |
| nucleation_threshold | float | X | 5.7e6 | >0 | 핵생성 임계 구동력 (J/m³) |
| nucleation_check_interval | int | X | 5000 | ≥100 | 핵생성 체크 주기 (timestep) |
| nucleus_radius | int | X | 1 | ≥1 | 핵 반지름 (그리드 단위) |
| interface_width | float | X | 3.0 | >0 | 반계면 폭 (그리드 단위) |
| interface_energy | float | X | 0.17 | >0 | S/L 계면 에너지 (J/m²) |
| grain_boundary_energy | float | X | 0.30 | >0 | 결정립계 에너지 (J/m²) |
| anisotropy_strength | float | X | 0.015 | ≥0 | 4-fold 이방성 강도 |
| output_interval | int | X | 10000 | ≥100 | VTK 출력 주기 (timestep) |
| output_vtk | bool | X | true | - | VTK 출력 여부 |
| output_raw | bool | X | false | - | RAW 출력 여부 |
| temperature_range | [int,int] | X | [400,1500] | - | TDB 온도 범위 (K) |
| thermo_calc_interval | int | X | 300 | ≥10 | 열역학 계산 주기 |
| mpi_nodes | string[] | X | [] | - | MPI 노드. 빈 배열=자동 선택 |

#### PhaseConfig

| 필드 | 타입 | 필수 | 기본값 | 검증 | 설명 |
|------|------|------|--------|------|------|
| name | string | O | - | - | TDB 상 이름 (예: "LIQUID:L", "FCC_A1") |
| num_grains | int | X | 1 | ≥1 | 그레인 수 |
| cycle | int | X | 1 | ≥1 | 핵생성 사이클 |
| nfold | int | X | 0 | 0~6 | 결정 대칭 (0=등방, 4=정방, 6=육방) |

### SimulationState (상태 enum)

| 값 | 설명 |
|----|------|
| pending | 대기 중 |
| building | 빌드/배포 중 |
| running | 실행 중 |
| completed | 완료 |
| failed | 실패 |
| stopped | 사용자에 의해 중지 |

### SimulationStatus (상태 응답)

```json
{
  "simulation_id": "uuid-string",
  "simulation_name": "AlMg_test01",
  "state": "running",
  "created_at": "2026-03-10T12:00:00Z",
  "started_at": "2026-03-10T12:01:00Z",
  "completed_at": null,
  "progress": {
    "current_timestep": 50000,
    "current_time": 0.005,
    "current_temperature": 920.5,
    "solid_fraction": 0.35,
    "walltime": 3600.0,
    "output_count": 5
  },
  "error_message": null,
  "mpi_processes": 5,
  "app_directory": "/home/intelligent/dukim2024/aluminum2024/AlMg_test01",
  "trame_session_id": "viz_a1b2c3d4"
}
```

### SimulationListItem (목록 항목)

```json
{
  "simulation_id": "uuid-string",
  "simulation_name": "AlMg_test01",
  "state": "running",
  "created_at": "2026-03-10T12:00:00Z",
  "mpi_processes": 5,
  "grid_size": [100, 1, 100],
  "output_count": 15
}
```

### OutputFile (출력 파일)

```json
{
  "field": "iP1",
  "timestep": 10000,
  "filename": "iP1_00001.pvtr",
  "filepath": "/home/intelligent/dukim2024/aluminum2024/AlMg_test01/outputs/iP1/iP1_00001.pvtr",
  "size_bytes": 524288
}
```

---

## API 엔드포인트

### 헬스체크

#### GET /health

**Response** `200 OK`
```json
{
  "status": "healthy",
  "service": "PFM Simulation Service",
  "version": "1.0.0",
  "base_directory": "/home/intelligent/dukim2024/aluminum2024"
}
```

#### GET /

**Response** `200 OK`
```json
{
  "service": "PFM Simulation Service",
  "version": "1.0.0",
  "docs": "/docs",
  "endpoints": {
    "simulations": "/simulations",
    "health": "/health"
  }
}
```

---

### 시뮬레이션 CRUD

#### POST /simulations

새 PFM 시뮬레이션 생성. 빌드 및 실행은 백그라운드에서 수행.

**Request Body:** `SimulationRequest` (위 모델 참조)

**Response** `200 OK` — `SimulationResponse`
```json
{
  "status": "accepted",
  "simulation_id": "uuid-string",
  "simulation_name": "AlMg_test01",
  "message": "Simulation queued for execution",
  "app_directory": "/home/intelligent/dukim2024/aluminum2024/AlMg_test01"
}
```

**Response** `409 Conflict`
```json
{ "detail": "Simulation 'AlMg_test01' already exists" }
```

**백그라운드 동작 순서:**
1. 상태 → `building`: 인풋 파일 생성 → Fortran 빌드 → 앱 배포
2. 상태 → `running`: MPI 시뮬레이션 시작
3. 첫 VTK 출력 감지 시 Trame 세션 자동 생성 (최대 2시간 대기, 15초 간격 폴링)
4. 상태 → `completed` | `failed`

#### GET /simulations

전체 시뮬레이션 목록.

**Response** `200 OK` — `SimulationListItem[]`
```json
[
  {
    "simulation_id": "uuid-string",
    "simulation_name": "AlMg_test01",
    "state": "running",
    "created_at": "2026-03-10T12:00:00Z",
    "mpi_processes": 5,
    "grid_size": [100, 1, 100],
    "output_count": 15
  }
]
```

#### GET /simulations/discover

기존 시뮬레이션 디렉토리 탐색 및 등록.

**Response** `200 OK`
```json
{
  "message": "Discovery complete",
  "simulations": 12
}
```

#### GET /simulations/{simulation_id}

시뮬레이션 상태 및 진행률.

**Path Parameters:**
| 파라미터 | 타입 | 설명 |
|----------|------|------|
| simulation_id | string | 시뮬레이션 UUID |

**Response** `200 OK` — `SimulationStatus` (위 모델 참조)

**Response** `404 Not Found`
```json
{ "detail": "Simulation not found" }
```

#### DELETE /simulations/{simulation_id}

실행 중인 시뮬레이션 중지.

**Response** `200 OK`
```json
{
  "message": "Simulation stopped",
  "output": "kill signal sent"
}
```

**Response** `400 Bad Request`
```json
{ "detail": "Simulation is not running (state: completed)" }
```

**Response** `404 Not Found`
```json
{ "detail": "Simulation not found" }
```

#### POST /simulations/{simulation_id}/stop

시뮬레이션 중지 (POST 방식). MPI 프로세스 kill + 상태 변경 + WebSocket 통지.

**Request Body (optional):**
```json
{ "reason": "파라미터 재설정 필요" }
```

**Response** `200 OK`
```json
{
  "simulation_id": "uuid-string",
  "status": "cancelled",
  "message": "Simulation stopped successfully",
  "stopped_at": "2026-03-10T12:30:00Z"
}
```

**Response** `404 Not Found`
```json
{
  "error": "Simulation not found",
  "simulation_id": "uuid-string"
}
```

**Response** `409 Conflict`
```json
{
  "error": "Simulation already completed",
  "simulation_id": "uuid-string",
  "current_status": "completed"
}
```

**Response** `500 Internal Server Error`
```json
{ "detail": "Failed to stop simulation: <error message>" }
```

---

### 출력 데이터

#### GET /simulations/{simulation_id}/outputs

시뮬레이션 출력 요약.

**Response** `200 OK`
```json
{
  "fields": ["iP1", "MG", "TEMP"],
  "total_files": 45,
  "total_size_bytes": 15728640
}
```

#### GET /simulations/{simulation_id}/outputs/fields

가용 출력 필드 목록.

**Response** `200 OK`
```json
["iP1", "MG", "SI", "TEMP", "CL_MG", "CL_SI"]
```

#### GET /simulations/{simulation_id}/outputs/{field}

특정 필드의 출력 파일 목록.

**Path Parameters:**
| 파라미터 | 타입 | 설명 |
|----------|------|------|
| field | string | 필드명 (예: "iP1", "TEMP") |

**Query Parameters:**
| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| timestep | int | X | 특정 타임스텝만 필터링 |

**Response** `200 OK` — `OutputFile[]`
```json
[
  {
    "field": "iP1",
    "timestep": 10000,
    "filename": "iP1_00001.pvtr",
    "filepath": "/path/to/iP1_00001.pvtr",
    "size_bytes": 524288
  }
]
```

**Response** `404 Not Found`
```json
{ "detail": "No outputs found for field 'UNKNOWN'" }
```

#### GET /simulations/{simulation_id}/outputs/{field}/{timestep}/download

PVTR 출력 파일 다운로드.

**Response** `200 OK`
- Content-Type: `application/xml`
- Body: PVTR 파일 바이너리

**Response** `404 Not Found`
```json
{ "detail": "Output not found: iP1 timestep 99999" }
```

---

### 로그 및 데이터

#### GET /simulations/{simulation_id}/log

시뮬레이션 로그의 최근 N줄.

**Query Parameters:**
| 파라미터 | 타입 | 필수 | 기본값 | 설명 |
|----------|------|------|--------|------|
| lines | int | X | 100 | 가져올 줄 수 |

**Response** `200 OK`
```json
{
  "log": "timestep 50000, T=920.5K, fs=0.35\ntimestep 51000, T=920.0K, fs=0.36",
  "total_lines": 5000
}
```

로그 파일 없을 시:
```json
{ "log": "", "message": "No log file found" }
```

#### GET /simulations/{simulation_id}/basic

BASIC.DAT 데이터의 최근 N줄.

**Query Parameters:**
| 파라미터 | 타입 | 필수 | 기본값 | 설명 |
|----------|------|------|--------|------|
| lines | int | X | 50 | 가져올 줄 수 |

**Response** `200 OK`
```json
{
  "data": "50000  0.005000  920.500  0.350  3600.0\n51000  0.005100  920.000  0.360  3650.0",
  "total_lines": 500
}
```

BASIC.DAT 없을 시:
```json
{ "data": "", "message": "BASIC.DAT not found" }
```

---

## WebSocket

### WS /ws/simulations/{simulation_id}/monitor

실시간 시뮬레이션 모니터링.

**연결 흐름:**

1. 클라이언트 연결
2. 서버 accept + 현재 상태 전송
3. 클라이언트 subscribe 메시지 전송 (10초 타임아웃)
4. 서버 초기 데이터 스냅샷 전송 (`is_initial=true`)
5. 서버 실시간 데이터 push
6. 60초 무응답 시 서버 ping 전송

**Subscribe 메시지 (클라이언트 → 서버):**
```json
{
  "type": "subscribe",
  "channels": ["scalars", "images", "status"],
  "image_fields": ["iP1", "TEMP"]
}
```

| 채널 | 설명 |
|------|------|
| scalars | BASIC.DAT의 스칼라 데이터 (timestep, 온도, 고상분율 등) |
| images | VTK 렌더링 이미지 (지정된 필드) |
| status | 시뮬레이션 상태 변경 알림 |

**서버 → 클라이언트 메시지:**

상태 메시지:
```json
{
  "type": "status",
  "simulation_id": "AlMg_test01",
  "state": "running"
}
```

에러 메시지:
```json
{
  "type": "error",
  "code": "NOT_FOUND",
  "message": "Simulation 'xxx' not found"
}
```

**Ping/Pong (Keep-alive):**

클라이언트 → 서버:
```json
{ "type": "ping" }
```

서버 → 클라이언트:
```json
{ "type": "pong" }
```

**채널 업데이트 (클라이언트 → 서버):**
```json
{
  "type": "update_channels",
  "channels": ["scalars", "status"],
  "image_fields": ["TEMP"]
}
```

**WebSocket 종료 코드:**
| 코드 | 설명 |
|------|------|
| 4000 | 프로토콜 에러 (subscribe 메시지 미전송) |
| 4004 | 시뮬레이션 not found |

---

## 환경 변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| PFM_SERVICE_PORT | 8001 | 서비스 포트 |
| PFM_SERVICE_HOST | 0.0.0.0 | 바인드 호스트 |

## 설정 상수 (config.py)

| 상수 | 값 | 설명 |
|------|-----|------|
| PFM_BASE_DIR | ~/dukim2024/aluminum2024 | 시뮬레이션 기본 디렉토리 |
| CONDA_ENV | icapepfm | conda 환경 이름 |
| DEFAULT_TDB | Al2022.TDB | Al 합금용 TDB 파일 |
| NDFEB_TDB | NDFEB_minimal.TDB | Nd-Fe-B용 TDB 파일 |
| SUPPORTED_AL_ELEMENTS | AL,CU,FE,MG,MN,NI,SI,ZN | 지원 Al 합금 원소 |
| SUPPORTED_NDFEB_ELEMENTS | FE,ND,B | 지원 Nd-Fe-B 원소 |
