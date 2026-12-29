# 계면 두께 분석 API 계약

Lab prefix `L = /api/v1/pfm/users/{user_uuid}/simulations/{simulation_id}/derived-outputs/interface-thickness`.
Lab은 같은 controller의 hidden direct alias `/users/{user_uuid}/simulations/{simulation_id}/derived-outputs/interface-thickness`도 제공한다. Lab은 기존 API Key 인증을 요구한다. user_uuid는 UUID이며 simulation_id는 job의 안전한 경로 segment다.

Backend prefix `B = /api/v1/results/{result_id}/derived-outputs/interface-thickness`.
Backend는 기존 Bearer 인증과 결과 접근 권한을 요구한다. result_id는 API 결과 ID이며 내부 매핑으로 Lab namespace를 찾는다. 업로드 결과는 409다. Body와 query는 세 endpoint 모두 없다.

| Method | Lab | Backend | 성공 | 의미 |
| --- | --- | --- | --- | --- |
| POST | L | B | 202 JSON | running은 요청 시점에 저장된 프레임, completed/stopped는 전체 프레임 분석 접수. 실행 중 중복 요청은 같은 상태 반환. 종료 후 새 요청은 새 실행 |
| GET | L | B | 200 JSON | 최신 분석의 상태·진행률·요약만 조회 |
| GET | L/files/{filename} | B/files/{filename} | 200 binary | 완료 실행 산출물 다운로드 |

## 상태 응답

Lab은 snake_case, Backend는 표의 camelCase 필드명을 사용한다. JSON 객체의 필드는 모두 응답에 포함하며 선택 필드의 기본값은 null이다.

| Lab / Backend | 타입 | 필수·null | 의미 |
| --- | --- | --- | --- |
| status / status | string | 필수, null 불가 | queued, running, completed, failed |
| created_at / createdAt | string | 필수, null 불가 | UTC ISO 생성 시각 |
| updated_at / updatedAt | string | 필수, null 불가 | UTC ISO 최근 상태 또는 진행률 시각 |
| done / done | integer ≥ 0 | 필수, null 불가 | 처리한 프레임 수 |
| total / total | integer ≥ 0 | 필수, null 불가 | 이번 분석 대상 프레임 수. 인덱스 생성 전 0 |
| frame / frame | integer ≥ 0 | 선택, null 허용 | 마지막 처리 프레임 label |
| frame_status / frameStatus | string | 선택, null 허용 | 마지막 프레임의 측정·미측정 상태 |
| error_code / errorCode | string | 선택, null 허용 | UNSUPPORTED_INPUT, DEPENDENCIES_UNAVAILABLE, ANALYSIS_FAILED, ANALYSIS_TIMEOUT, ANALYSIS_INTERRUPTED |
| error_message / errorMessage | string | 선택, null 허용 | 입력·실행 실패의 안전한 설명. 내부 경로·traceback 없음 |
| summary / summary | object | 선택, null 허용 | completed의 아래 요약. 그 외 null |

진행 중인 실험에서도 같은 POST를 사용한다. 요청 시각까지 rP2와 iPH1의 PVTR 및 참조 VTR 조각을 모두 저장한 타임스탭만 계산한다. 대기 중이거나 분석 중에 새로 저장한 타임스탭은 현재 분석에 추가하지 않는다. 분석 종료 후 다시 POST하면 최신 범위를 계산한다. total은 인덱싱한 후보 쌍의 수에서 저장이 덜 된 조각을 제외하면서 줄어들 수 있다. 기준 시각 이후 덮어쓴 파일도 제외한다. 접수 전에 완전한 쌍을 찾지 못하면 409를 반환하고 이전 분석 기록은 유지한다. 접수한 뒤 원본 변경으로 대상이 모두 사라지면 `failed`와 `NO_COMPLETE_FRAMES`를 반환한다. 이 상태는 시뮬레이션을 중지하지 않는다.

API는 완료 시 `analyzedThroughTimestep`을 제공하며 이 값은 Lab의 마지막 `frame`과 같다. 완료 시 `frame`은 분석한 마지막 출력 타임스탭 번호이며 `total`은 프레임 개수다. 출력 번호는 0부터 시작하거나 불연속일 수 있다.

계산기 1.2.0부터 iPH1에 양의 32비트 정수 결정립 번호를 허용한다. 한 프레임에 세 종류 이상이 있으면 측정점 주변에서 두 결정립의 내부가 모두 확인되는 계면만 집계한다. 삼중점 등 구분이 어려운 곳은 제외한다. `no_bulk_pair`는 내부 영역을 갖는 결정립이 둘 미만인 경우이며 `no_isolated_pair`는 주변에서 한 쌍을 구분할 수 없는 경우다. 원본 summary.json의 `parameters.excluded_multigrain_band_nodes`는 이웃 검사에서 제외된 계면 띠 격자점 수다. 측정점 수와 다르다.

프레임 상태는 `ok`, `no_interface`, `no_bulk_grain_<번호>`, `no_bulk_pair`, `no_isolated_pair`, `no_ridge_points`, `missing_rP2_or_iPH1`, `rP2_iPH1_grid_mismatch`다. 미측정은 처리 실패와 구분하며 모든 프레임이 미측정이어도 completed일 수 있다.

## summary 객체

| Lab / Backend | 타입 | 필수·null | 의미 |
| --- | --- | --- | --- |
| version / version | string | 필수, null 불가 | 계산 모듈 버전 |
| n_frames / nFrames | integer ≥ 0 | 필수, null 불가 | 전체 프레임 수 |
| n_frames_measured / nFramesMeasured | integer ≥ 0 | 필수, null 불가 | 측정된 프레임 수 |
| n_points / nPoints | integer ≥ 0 | 필수, null 불가 | 전체 측정점 수 |
| widthint / widthint | number > 0 | 필수, null 불가 | 입력 계면 반폭 grid |
| dxl_m / dxlM | number > 0 | 필수, null 불가 | 입력 격자 간격 m |
| bctype / bctype | string | 필수, null 불가 | `PERIODIC`, `ADIABATIC`, `ADIABATIC_X` |
| periodic_x / periodicX | boolean | 필수, null 불가 | x축 주기 조건 여부 |
| periodic_z / periodicZ | boolean | 필수, null 불가 | z축 주기 조건 여부 |
| grid_spacing_um / gridSpacingUm | number > 0 | 필수, null 불가 | 격자 간격 μm |
| reference_thickness_grid / referenceThicknessGrid | number > 0 | 필수, null 불가 | 2 × WIDTHINT |
| reference_thickness_um / referenceThicknessUm | number > 0 | 필수, null 불가 | 기준 두께 μm |
| frames_not_measured / framesNotMeasured | object<string,string> | 필수, null 불가 | 프레임 label별 위 미측정 상태, 없으면 {} |
| mean_thickness_grid / meanThicknessGrid | number | 선택, null 허용 | 전체 평균 두께 grid |
| mean_thickness_um / meanThicknessUm | number | 선택, null 허용 | 전체 평균 두께 μm |
| mean_abs_dev_grid / meanAbsDevGrid | number | 선택, null 허용 | 기준 대비 평균 절대편차 grid |
| mean_abs_dev_um / meanAbsDevUm | number | 선택, null 허용 | 평균 절대편차 μm |
| mean_abs_dev_pct / meanAbsDevPct | number | 선택, null 허용 | 평균 절대편차 % |
| min_thickness_grid / minThicknessGrid | number | 선택, null 허용 | 전체 최소 두께 grid |
| max_thickness_grid / maxThicknessGrid | number | 선택, null 허용 | 전체 최대 두께 grid |

X·Z 순서로 주기 여부는 `PERIODIC`에서 (true, true), `ADIABATIC`에서 (false, false), `ADIABATIC_X`에서 (false, true)다. `ADIABATIC_X`는 X축 단열, Z축 주기다. Lab 계산기의 배열 순서는 (Z, X)이므로 계산 입력은 (true, false)다. API와 FE는 경계 이름과 축 정보가 일치하는 요약만 허용한다. `ADIABATIC_XY` 등 다른 경계는 지원하지 않는다.

측정점이 없으면 통계는 null이며 0으로 대체하지 않는다. 모든 수치는 finite이어야 한다. 상태 summary에는 sim_input 경로와 raw parameters를 넣지 않는다.

## 다운로드

filename은 `summary.json`, `frames.csv`, `points.csv`, `thickness_vs_frame.png` 중 하나다. MIME은 각각 application/json, text/csv, text/csv, image/png이며 `Content-Disposition: attachment; filename="..."`, `Cache-Control: private, no-store`를 사용한다. 파일 크기 상한 없이 원본 길이를 Content-Length로 알리고 청크 단위로 전송한다. 파일은 원본 연구 패키지 형식 그대로이며 raw summary의 sim_input은 경로 없는 AA_PFM_input.TXT다. JSON/CSV 열과 PNG 설명은 연구 패키지 README의 출력 명세를 따른다.

Lab은 완료된 실행의 파일을 한 번 열고 같은 파일에서 최대 256 KiB씩 읽는다. API는 MIME과 길이를 확인하고 최대 64 KiB씩 중계한다. 전송 도중 원본이 변경되거나 연결이 끊기면 전송을 중단한다. 이미 응답을 시작한 경우에는 오류 JSON을 덧붙이지 않는다.

FE 1.23.0부터 두 결과 화면은 요약 JSON, **측정점별 계면 두께 CSV**, 계면 두께 그래프 PNG를 제공한다. 측정점별 파일은 원본 `points.csv`의 프레임별 개별 측정값이다. 세션 이름이 있으면 각각 `세션명_summary.json`, `세션명_interface_thickness_by_point.csv`, `세션명_thickness_vs_frame.png`로 저장한다. 경로 문자와 제어 문자를 치환하고 전체 이름은 UTF-8 기준 최대 255바이트로 제한한다. 빈 응답은 오류로 처리한다.

직접 저장을 지원하는 브라우저는 디스크에 순차적으로 쓰고 완료 후 저장을 확정한다. 그 외 환경은 기존 Blob 다운로드를 사용하므로 브라우저와 기기의 저장 한도가 적용될 수 있다.

## 실패와 재시도

### 2D 격자 지원 범위 안내 (FE 1.22.2)

A1 계면 두께 계산은 **y축 격자가 1개인 2D x-z 출력**만 지원한다. 3D 계산을
추가하지 않으며, 원본 출력의 일부 층을 자동 추출해 전체 계면 품질로 판정하지 않는다.
`status=failed`, `errorCode=UNSUPPORTED_INPUT`과 아래 확인된 메시지가 함께 오면
FE는 실행 보고서·계면 두께 분석 창·실험 게시판에 한국어 미지원 사유를 표시한다.

- `Only 2D x-z grids with one y layer are supported`
- `<output>: expected a 2D x-z grid (one y layer), got ny = <integer>`

실행 목록은 `평가 불가 · 2D 전용`으로 표시한다. 상세에서는 같은 출력의 재분석으로
지원 범위가 바뀌지 않으며 2D x-z 출력이 필요함을 안내한다. 격자 제한 실패에서는
미측정 값을 정상으로 오해하지 않도록 시간·공간 비율과 그래프의 산출 불가를 명시한다.
저장된 A2·A5 응고 관측은 계속 표시한다. 원본 상태·보고서·다운로드 JSON은 바꾸지 않는다.

첫 메시지는 잘못된 extent에서도 발생할 수 있으므로 이 메시지만으로 실제 격자 크기나
3D 여부를 추정하지 않는다. 다른 `UNSUPPORTED_INPUT` 및 HTTP 404/409/502는
기존 실패 안내를 유지한다. 조회·오류 안내는 분석 POST를 추가하지 않으며 사용자가
명시적으로 누르는 `다시 분석`의 기존 동작은 유지한다.

| HTTP | Lab detail / Backend error.code | 발생 조건 |
| --- | --- | --- |
| 401 | 기존 인증 오류 / UNAUTHORIZED | 인증 누락·실패 |
| 403 | 기존 인증 오류 / FORBIDDEN | Backend 결과 접근 권한 없음 |
| 404 | Simulation not found 또는 분석·파일 부재 / NOT_FOUND | 존재하지 않는 대상 또는 아직 요청하지 않은 분석 |
| 409 | 실행 상태·storage·artifact 오류 / CONFLICT 또는 IMPORTED_RESULT_NO_EXECUTION | running/completed/stopped 이외의 상태, 저장된 출력 쌍 없음, 미완료 파일, 유효하지 않은 파일 또는 업로드 결과 |
| 422 | FastAPI validation detail / VALIDATION_ERROR | UUID 또는 filename 계약 위반 |
| 503 | Analysis capacity is exhausted 또는 기존 Nfs admission 오류 / SERVICE_UNAVAILABLE | 대기·실행 상한 또는 종료 중 |
| 500/502 | 기존 Lab 내부 오류 / UPSTREAM_LAB_ERROR(502) | 연결 실패·비정상 upstream JSON·분류되지 않은 내부 실패 |

FE는 상태 GET이 HTTP 404, `error.code=NOT_FOUND`, `error.details.upstreamStatus=404`를 함께 반환할 때 이전 분석이 없는 것으로 처리한다. API가 Lab의 실행 부재와 이력 부재를 같은 응답으로 전달하므로 GET만으로 실행 존재를 확정할 수 없다. POST의 404는 항상 접수 실패다. 결과나 실행 매핑이 없을 때의 API 오류 메시지를 유지하고, 구조화된 오류 코드 없이 `{"detail":"Not Found"}`가 수신되면 분석 경로의 배포 상태를 확인하도록 안내한다. 상태 GET·POST의 이런 실패는 시작 버튼을 비활성화한다. 상태 다시 확인은 GET만 호출한다. 다운로드 오류는 별도로 처리한다.

상태 GET 또는 실행 POST가 502이면 게이트웨이가 원래 오류를 대체했을 수 있다. FE는 접수 여부를 추정하지 않고 시작 버튼을 비활성화한다. 사용자는 상태를 다시 조회할 수 있으며 POST는 자동 재전송되지 않는다.

계산 중 발견한 지원하지 않는 BCTYPE·binary VTK·잘못된 결정립 번호·격자 불일치는 HTTP 202 이후 status=failed와 errorCode/errorMessage로 보고한다. 새 실행에 대한 자동 평가는 API의 완료 확인 큐에서 처리한다. 화면에서 사용자가 요청하는 재분석은 명시적인 POST로 접수한다. Backend upstream 호출은 기존 인증 header와 timeout을 사용하고 POST 자동 retry는 0회다. 상태 요청에는 10초와 1 MiB 상한이 있다. 파일 전송 중에는 연결과 개별 읽기 대기 시간을 제한하며 전체 전송 시간과 용량을 제한하지 않는다. PC와 모바일 보고서 및 목록 배지는 queued·running 동안 5초 간격으로 상태를 조회한다. 보고서는 오류·종료·닫기에서 조회를 멈춘다. 목록 배지는 미평가·종료 후 자동 조회를 멈추고 창 포커스 복귀·평가 갱신 이벤트·다시 열기에서 갱신한다. 목록 조회 오류는 30초 뒤 다시 확인한다. Lab 계산은 경과 시간으로 중단하지 않는다. 서버를 종료하면 진행 중인 계산은 중단된다.


## 요청 기반 실행 품질 평가 (2026-12-21)

완료 후 자동 평가와 수동 평가의 A1 판정, 실행 라벨, A2·A5 응고 결과, 케이스별 기준과 다운로드 계약은 [실행 품질 평가 명세](automatic-run-quality.md)를 따른다. 기존 수동 품질 팝업은 통합 보고서로 교체한다.
