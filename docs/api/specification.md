# pfm-FE API 명세

## 범위와 source of truth

이 문서는 `pfm-FE`가 직접 구현하는 Next.js/Vercel HTTP endpoint의 계약서다. `/api/v1/{path}`가 전달하는 PFM backend endpoint별 body/status/error는 이 저장소의 소유 계약이 아니며 [외부 API 서버 명세](../../.codex/ref_docs/api-server-api-specification.md)를 따른다.

[엔드포인트 목록](endpoints.md)의 “pfm-FE가 직접 소유하는 HTTP endpoint”와 이 문서의 endpoint set은 동일해야 한다.

## 공통 규칙

- JSON request/response의 `Content-Type`은 `application/json`이다.
- 오류를 pfm-FE가 생성할 때는 아래 envelope를 사용한다.
- datetime은 frontend-owned API가 새로 생성하지 않는다. Upstream timestamp는 변환 없이 전달한다.
- frontend-owned calculator와 legacy chat endpoint에는 자체 session/auth 검사가 없다.
- `/api/v1/{path}` proxy는 인증을 해석하지 않고 request의 `Authorization` header를 upstream으로 전달한다.
- token, password, API key, cookie 값은 error body나 예시에 포함하지 않는다.

### 공통 오류 envelope

| Field | Type | Required | Nullable | 의미 |
| --- | --- | --- | --- | --- |
| `error` | object | 예 | 아니오 | 오류 root |
| `error.code` | string | 예 | 아니오 | 안정적인 machine-readable code |
| `error.message` | string | 예 | 아니오 | 사용자/운영자용 설명 |
| `error.details` | object | 아니오 | 아니오 | 안전하게 공개 가능한 부가정보 |

```json
{
  "error": {
    "code": "UPSTREAM_REQUEST_ERROR",
    "message": "PFM API request failed.",
    "details": {
      "retryable": true
    }
  }
}
```

## GET /api/health

- 설명: configured Lab health URL을 server에서 조회하고 JSON object를 same-origin으로 반환한다.
- 인증: public
- Cache: request/response 모두 `no-store`
- Timeout: 5,000 ms
- Upstream: `PFM_HEALTH_CHECK_URL`, 미설정 시 `https://lab.cmsl-kookmin.com/health`

### Path params

없음.

### Query params

없음.

### Request body

없음.

### Response body: 200

Upstream JSON object를 field 변환 없이 반환한다. Route 자체는 object 여부만 검증한다. 현재 frontend consumer `lib/api/health.ts`는 아래 field를 사용한다.

| Field | Type | Required | Nullable | 의미 |
| --- | --- | --- | --- | --- |
| `status` | string | consumer에서 예 | 아니오 | health 상태 |
| `service` | string | 아니오 | 아니오 | service 이름 |
| `version` | string | 아니오 | 아니오 | service version |
| `environment` | string | 아니오 | 아니오 | 배포 환경 |
| `timestamp` | string 또는 number | 아니오 | 아니오 | upstream 확인 시각 |
| 그 외 field | unknown | 아니오 | upstream 계약 | 확장 field를 그대로 보존 |

### Status codes

| Status | 조건 |
| --- | --- |
| 200 | upstream이 2xx와 JSON object 반환 |
| 502 | upstream non-2xx, timeout/network/JSON parse 실패, JSON object가 아닌 응답 |

### Error cases

| Code | Message | 발생 조건 |
| --- | --- | --- |
| `HEALTH_CHECK_FAILED` | 실패 원인별 고정 영문 메시지 | upstream 응답/형식 실패 |

## GET /api/phase-calculator/config

- 설명: phase calculator UI가 사용할 정적 capability, 범위와 예시를 반환한다.
- 인증: public
- Rendering: `force-static`

### Path/Query params와 Request body

없음.

### Response body: 200

모든 아래 field는 required, non-null이다.

| Field | Type | 값/의미 |
| --- | --- | --- |
| `engine` | string enum | `pycalphad` |
| `metadata_source` | string enum | `backend_tdb_json` |
| `automatic_components` | string[] | `VA`, `/-` |
| `composition_bases` | object[] | 지원 조성 기준 |
| `composition_bases[].id` | string enum | `weight_percent`, `mole_percent` |
| `composition_bases[].label` | string | `wt%`, `at%` |
| `temperature.unit` | string enum | `degC` |
| `temperature.default` | number | `25` |
| `temperature.minimum` | number | `25` |
| `temperature.maximum` | number | `2000` |
| `possible_phase_scan.unit` | string enum | `degC` |
| `possible_phase_scan.requested_minimum` | number | `300` |
| `possible_phase_scan.requested_maximum` | number | `3000` |
| `possible_phase_scan.step` | number | `25` |
| `possible_phase_scan.extrapolate_tdb_models` | boolean | 항상 `false` |
| `possible_phase_scan.validity_policy` | string enum | `common_candidate_phase_interval` |
| `pressure_pa` | number | `101325` |
| `examples` | object[] | UI 예시 입력 |
| `examples[].label` | string | 표시 이름 |
| `examples[].alloy_system` | string | 예: `Al-Si` |
| `examples[].composition` | string | 예: `Si 7` |
| `examples[].composition_basis` | string enum | 현재 예시는 `weight_percent` |
| `examples[].temperature_c` | number | 예시 온도 |

### Status codes와 Error cases

- 200: 정적 config 반환
- 구현이 별도 오류 envelope를 생성하지 않는다. Framework-level 오류는 Next.js 기본 처리다.

## POST /api/phase-calculator/possible-phases

- 설명: PFM backend에서 얻은 TDB capabilities/preview와 합금 조성을 이용해 가능한 상을 계산한다.
- 인증: public. 단, 필요한 TDB 입력을 조회하는 PFM endpoint는 PFM auth가 필요하다.
- Runtime: Node.js, `force-dynamic`, 최대 route duration 60초 설정
- Local calculation process timeout: 120초
- Request 최대: 512 KiB boundary
- TDB content 최대: UTF-8 384 KiB

### Path/Query params

없음.

### Request body

| Field | Type | Required | Nullable | 의미/제약 |
| --- | --- | --- | --- | --- |
| `database` | string | 예 | 아니오 | basename만 허용되는 `.tdb` 또는 `.txt` 파일명 |
| `phase_catalog` | string[] | 예 | 아니오 | capabilities가 반환한 non-empty phase 이름; 정규화 중복 금지 |
| `alloy_system` | string | 예 | 아니오 | 원소 기호와 `, ; / + -`/공백 구분자, 최소 2개 원소 |
| `composition` | object<string, number> | 예 | 아니오 | 원소별 양수 percentage; balance 원소는 첫 원소이며 생략 가능 |
| `composition_basis` | string enum | 예 | 아니오 | `weight_percent` 또는 `mole_percent`; 현재 UI는 weight percent 사용 |
| `database_content` | string | 예 | 아니오 | TDB preview 원문, UTF-8 384 KiB 이하 |

Validation 상세:

- 합금 원소는 TDB supported element여야 한다.
- 첫 원소 외 모든 solute는 composition에 있어야 한다.
- balance 원소를 포함하면 합계가 100%(`0.01` tolerance), 생략하면 solute 합이 100% 미만이어야 한다.
- 각 composition 값은 `0 < value <= 100`인 유한수다.
- `phase_catalog`, TDB `PHASE` 선언과 PyCalphad phase 목록이 일치해야 한다.
- 계산 후보에 정확히 하나의 `LIQUID:L`이 있어야 한다.
- scan은 300~3000 °C, 25 °C 간격이며 candidate model의 공통 TDB 유효 범위만 사용한다.

### Response body: 200

모든 field는 required다. nullable로 표시한 field만 null일 수 있다.

| Field | Type | Nullable | 의미 |
| --- | --- | --- | --- |
| `engine` | string enum `pycalphad` | 아니오 | 계산 engine |
| `database` | string | 아니오 | 선택 TDB filename |
| `alloy_system` | string | 아니오 | 정규화된 합금계 |
| `components` | string[] | 아니오 | 정규화된 원소 순서 |
| `balance_component` | string | 아니오 | 첫/balance 원소 |
| `composition_basis` | string enum | 아니오 | 정규화된 기준 |
| `composition_percent` | object<string, number> | 아니오 | balance를 포함한 100% 조성 |
| `possible_phases` | object[] | 아니오 | 안정 phase 목록, `LIQUID:L` 첫 번째 |
| `possible_phases[].name` | string | 아니오 | TDB 선언 이름 |
| `possible_phases[].display_name` | string | 아니오 | 현재 name과 동일 |
| `temperature_range.requested_minimum_c` | number | 아니오 | `300` |
| `temperature_range.requested_maximum_c` | number | 아니오 | `3000` |
| `temperature_range.calculated_minimum_c` | number | 아니오 | 실제 첫 계산점 |
| `temperature_range.calculated_maximum_c` | number | 아니오 | 실제 마지막 계산점 |
| `temperature_range.step_c` | number | 아니오 | `25` |
| `temperature_range.tdb_valid_minimum_c` | number | 예 | 제한이 없으면 null |
| `temperature_range.tdb_valid_maximum_c_exclusive` | number | 예 | 상한이 없으면 null; 값이 있으면 exclusive |
| `temperature_range.limited_by_tdb` | boolean | 아니오 | 요청 scan이 TDB 범위로 축소됐는지 |
| `database_repairs` | string[] | 아니오 | 적용된 안전 normalization 목록 |
| `calculation_ms` | number | 아니오 | equilibrium 계산 시간(ms) |

`database_repairs` 값은 현재 `missing_command_terminators`, `legacy_reference_annotations`, `missing_ghser_operator` 중 적용된 항목이다.

### Status codes

| Status | 조건 |
| --- | --- |
| 200 | 계산 성공 |
| 400 | JSON/입력/TDB/phase/composition validation 실패 |
| 413 | request boundary 초과 |
| 502 | child output이 너무 크거나 JSON으로 해석 불가 |
| 503 | Python/PyCalphad runtime 시작 또는 계산 불가 |
| 504 | child process 120초 timeout |

### Error cases

| Code | Message | 발생 조건 |
| --- | --- | --- |
| `INVALID_JSON` | 올바른 JSON 요청이 아님 | JSON parse 실패 |
| `REQUEST_TOO_LARGE` | 허용 크기 초과 | request > 512 KiB |
| `INVALID_PHASE_CALCULATION` | 사용자 수정 가능한 한국어 원인 | 입력/TDB validation 실패 |
| `PHASE_CALCULATION_UNAVAILABLE` | 계산 실행 불가 | Python/runtime/general failure |
| `PHASE_CALCULATION_TIMEOUT` | 계산 시간 초과 | 120초 process timeout |
| `PHASE_CALCULATION_OUTPUT_TOO_LARGE` | 응답 크기 초과 | stdout > 2 MiB |
| `PHASE_CALCULATION_INVALID_RESPONSE` | 응답 해석 불가 | child stdout JSON 오류 |

### Vercel forwarding

`VERCEL=1` 또는 `VERCEL_ENV`가 있으면 이 route는 같은 origin의 `POST /api/phase_calculator`로 raw JSON을 전달하고 status/body를 보존한다. 이 내부 forward도 `Cache-Control: no-store`다.

## POST /api/phase_calculator

- 설명: Vercel Python runtime에서 가능한 상 계산을 실행하는 internal adapter다.
- 인증: 구현상 없음; `POST /api/phase-calculator/possible-phases`가 호출한다.
- Cache: `no-store`
- Request 최대: `Content-Length` 512 KiB

### Request body

`POST /api/phase-calculator/possible-phases`와 동일한 JSON object다.

### Response body

- 200: 가능한 상 response와 동일
- 오류: 공통 error envelope

### Status codes와 Error cases

| Status | Code | 조건 |
| --- | --- | --- |
| 200 | 없음 | 계산 성공 |
| 400 | `INVALID_JSON` | body 없음/JSON parse 실패 |
| 400 | `INVALID_PHASE_CALCULATION` | 입력/TDB validation 실패 |
| 413 | `REQUEST_TOO_LARGE` | Content-Length > 512 KiB |
| 503 | `PHASE_CALCULATION_UNAVAILABLE` | runtime/general failure |

Node route와 달리 Python adapter 자체에는 별도 child process, 120초 timer, 2 MiB stdout 제한이 없다. 배포 platform timeout은 Vercel 설정을 따른다.

## POST /api/chat

- 설명: 자연어를 Gemini `gemini-2.5-flash-lite`에 전달하여 레거시 simulation parameter JSON을 생성한다.
- 인증: public
- Server secret: `GEMINI_API_KEY`
- Client timeout: `lib/api/legacyAiChat.ts`에서 10분

### Path/Query params

없음.

### Request body

| Field | Type | Required | Nullable | 의미/제약 |
| --- | --- | --- | --- | --- |
| `message` | string | 예 | 아니오 | trim 후 non-empty 자연어 요청 |

### Response body: 200

Gemini의 JSON object를 변환 없이 반환한다. System prompt가 요구하는 대표 shape는 다음과 같다.

| Field | Type | Required | Nullable | 의미 |
| --- | --- | --- | --- | --- |
| `simulation_type` | string | model contract상 예 | 아니오 | 예: `grain_shrinkage`, `dendrite_growth` |
| `params` | object | model contract상 예 | 아니오 | simulation별 parameter map |
| `reasoning` | string | model contract상 예 | 아니오 | parameter 선택 설명 |
| 그 외 field | unknown | 아니오 | model 출력에 따름 | legacy consumer가 보존 |

이 endpoint는 model JSON을 별도 schema로 재검증하지 않고 `JSON.parse`만 한다. 신규 PFM chat workflow는 이 endpoint가 아니라 `/api/v1/chat-sessions/**`를 사용한다.

### Status codes

| Status | 조건 |
| --- | --- |
| 200 | Gemini 응답이 JSON으로 parse됨 |
| 400 | message가 non-empty string이 아님 |
| 405 | POST 이외 method |
| 500 | API key 누락, Gemini 호출 실패, model JSON parse 실패 |

### Error cases

| Code | Message | Details | 발생 조건 |
| --- | --- | --- | --- |
| `METHOD_NOT_ALLOWED` | `Method not allowed` | 없음 | non-POST |
| `VALIDATION_ERROR` | `Message must be a non-empty string.` | `field=message`, `reason=required_string` | body validation 실패 |
| `CONFIGURATION_ERROR` | `Server configuration error.` | 없음 | `GEMINI_API_KEY` 누락 |
| `UPSTREAM_REQUEST_ERROR` | `AI processing failed.` | `source=gemini`, safe error message | Gemini/JSON 처리 실패 |

## GET /api/v1/{path}

- 설명: PFM upstream의 동일 path/query로 GET request를 전달한다.
- 인증: pass-through. Public/protected 여부는 target endpoint 계약이 결정한다.

### Path params

| Field | Type | Required | Nullable | 의미 |
| --- | --- | --- | --- | --- |
| `path` | string segments | 예 | 아니오 | `/api/v1/` 뒤의 catch-all 경로 |

### Query params

임의 query를 순서/값 변환 없이 upstream target URL에 보존한다.

### Request body

없음.

### Response body/status

Upstream body, status, status text, 허용 response header를 streaming한다. JSON, text, binary 모두 가능하다.

## HEAD /api/v1/{path}

- 설명: PFM upstream HEAD를 전달한다.
- 인증/Path/Query: GET proxy와 동일
- Request body: 없음
- Response: upstream status/header, body 없음

## POST /api/v1/{path}

- 설명: PFM upstream POST를 opaque body로 전달한다.
- 인증/Path/Query: GET proxy와 동일
- Request body: JSON, multipart, binary 등 request body bytes와 content type을 보존
- Response: upstream body/status/header streaming

## PATCH /api/v1/{path}

- 설명: PFM upstream PATCH를 opaque body로 전달한다.
- 인증/Path/Query/Body/Response: POST proxy와 동일

## PUT /api/v1/{path}

- 설명: PFM upstream PUT을 opaque body로 전달한다.
- 인증/Path/Query/Body/Response: POST proxy와 동일

## DELETE /api/v1/{path}

- 설명: PFM upstream DELETE를 전달한다. body가 있으면 bytes를 보존한다.
- 인증/Path/Query/Body/Response: POST proxy와 동일

## `/api/v1/{path}` 공통 proxy 계약

### Upstream URL

1. `NEXT_PUBLIC_PFM_API_URL`
2. 비어 있으면 `NEXT_PUBLIC_PFM_API_BASE_URL`
3. 둘 다 비면 upstream을 호출하지 않고 500

설정 값의 trailing slash와 trailing `/api/v1`을 제거한 뒤 original pathname과 search를 붙인다.

### Request header

원 request header를 복사하되 다음 hop-by-hop header를 제거한다.

- `connection`
- `content-length`
- `host`
- `keep-alive`
- `proxy-authenticate`
- `proxy-authorization`
- `te`
- `trailer`
- `transfer-encoding`
- `upgrade`

`Authorization`, `Content-Type`, conditional/content-version header는 제거 목록에 없으므로 전달된다.

### Response header

Upstream header를 복사하되 다음은 제거한다.

- `content-encoding`
- `content-length`
- `transfer-encoding`

이는 Next response streaming/재압축 후 잘못된 byte metadata가 전달되는 것을 막는다. `Content-Range`, `X-Content-Version`, `X-Chunk-Number`, `X-Total-Chunks`, `X-New-Access-Token`, `Content-Disposition` 등은 보존된다.

### Redirect

Upstream fetch는 `redirect: manual`이다. 3xx와 `Location`을 frontend가 자동 추적하지 않고 caller에 반환한다.

### Proxy-generated status와 error

| Status | Code | Message | Details | 조건 |
| --- | --- | --- | --- | --- |
| 500 | `CONFIGURATION_ERROR` | PFM API base URL 설정 안내 | 없음 | base URL 두 변수 모두 비어 있음 |
| 502 | `UPSTREAM_REQUEST_ERROR` | `PFM API request failed.` | `retryable: true` | upstream network/fetch exception |
| 504 | `UPSTREAM_REQUEST_ERROR` | `PFM visualization refresh timed out.` | `retryable: true` | visualization refresh upstream fetch가 30초 초과 |

그 외 status/error body는 upstream response다. Proxy는 upstream 4xx/5xx를 자체 오류로 다시 쓰지 않는다.

## Client-side 인증/오류 adapter 계약

이 절은 HTTP endpoint가 아니라 `lib/apiClient.ts`가 위 endpoint를 소비하는 규칙이다.

### 인증

- browser의 상대 `/api/v1/*`는 same-origin 그대로 사용한다.
- access token이 있으면 bearer header를 첨부한다.
- `X-New-Access-Token` response header가 있으면 현재 access token을 교체한다.
- 401은 login/refresh endpoint를 제외하고 refresh 후 원 요청 1회 재시도한다.
- public request는 token과 refresh pipeline을 사용하지 않는다.

### Response decode

- 204 또는 empty body는 `undefined`다.
- 성공 body는 JSON으로 parse한다. Binary는 `downloadBinary`가 별도 처리한다.
- 표준 error envelope는 `ApiError`로 변환한다.
- FastAPI 422 `detail[]`은 `VALIDATION_ERROR`와 `invalidFields`, `validationErrors`로 변환한다.
- 비표준 오류는 `UNKNOWN_ERROR`와 HTTP status를 사용한다.

### Lab parameter dictionary와 수동 parameter adapter

`lib/api/simulations.ts`의 수동 parameter 연동은 API 서버의
`lab_parameter_dictionary_v2` 공개 저장 계약을 사용한다.

- `GET /api/v1/simulation-parameter-dictionary`는 `sourceFile`, `schemaVersion`,
  생성기/runtime metadata, ordered `parameters[]`, `arrayGroups`, `unresolvedLabels`,
  `summary.parameter_count`와 PUT용 `requestPayload`를 반환한다. Dictionary definition의
  `actualInputName`은 nullable이고 copy-ready `requestPayload.parameters[]`에서는 필수다.
- API DTO의 유일한 parameter identity는 대문자 `inputName`이다.
  nullable `parameterLabel`은 표시 metadata이며 identity 비교에 사용하지 않는다.
- `actualInputName`은 identity나 React key가 아니라 current dictionary가 제공하는 exact
  Lab runtime 철자다. 저장 snapshot, preview, PUT과 Job input payload에서 변형 없이 보존한다.
- template 상세, input payload 변환, input preview, simulation parameter PUT과
  historical input payload는 endpoint별 계약에 따라 runtime 철자 유무가 다르다. Dictionary,
  template, preview, PUT과 historical payload는
  `{ inputName, actualInputName, parameterLabel, value }`를 사용하고, raw input 변환 응답은
  `{ inputName, parameterLabel, value }`만 반환한다.
- 편집 UI는 DTO를 직접 사용하지 않고 adapter에서 별도 view model로 변환한다.
  반복 표시용 이름과 순번은 nullable label, 알려진 indexed Lab identity family,
  응답 순서로 파생한다. API identity는 계속 `inputName`만 사용한다.
- Parameters UI의 12개 카테고리는 label/순서만 가진 `Map`이며 고정 field inventory를
  보유하지 않는다. 매 응답의 ordered `parameters[]` 전체를 canonical `inputName` family와
  nullable label fallback으로 새 category Map에 삽입한다. 추가·삭제된 항목은 다음 응답에서
  자동 반영하고 알려지지 않은 family도 미분류 그룹에 보존해 렌더링한다.
- 사용자 표시 이름은 API의 non-null `parameterLabel`을 우선하고, label이 없으면 별도의
  canonical `inputName -> friendly name` Map과 indexed family 규칙을 사용한다. 이 Map은
  표시 전용이며 API identity, field inventory, PUT payload에는 사용하지 않는다.

### AA_PFM_input.txt 변환 adapter

`lib/api/simulations.ts`의 `convertSimulationInputPayload`는 보호된 upstream
`POST /api/v1/simulation-input-payloads`에 UTF-8 파일 전체 원문을
`{ "content": string }`으로 전송한다. 전체 upstream field/status/error 계약은
[외부 API 서버 명세](../../.codex/ref_docs/api-server-api-specification.md)의 해당 절을 따른다.

- 성공 응답의 `requestPayload.parameterDictionaryVersion`과 ordered
  `parameters[]`를 수동 파라미터 draft로 변환한다.
- `parameters[].inputName`은 identity로 보존하고 nullable `parameterLabel`은
  표시 metadata로만 유지한다.
- 변환 응답에는 `actualInputName`이 없으므로 선택 template이 있으면 template detail,
  없으면 같은 version의 live dictionary `requestPayload`와 identity/order를 대조해 exact
  runtime 철자를 결합한다. 값이 일치하지 않으면 임의 추론하지 않고 import를 중단한다.
- `parameters[].value`의 exact runtime literal과 `null`을 그대로 보존한다.
- `unmappedInputNames`는 사용자 확인 정보이며 parameter key로 전송하지 않는다.
- 파일만으로 input template, alloy family, TDB 또는 MPI 값을 추정하지 않는다.
- 원본 `content`는 API 요청 후 browser storage, workflow state 또는 로그에 저장하지 않는다.
- `401`, `422`, `502`, `503`과 upstream error envelope는 공통 `ApiError`로 정규화한다.

### AA_PFM_input.TXT 미리보기 adapter

`lib/api/simulations.ts`의 `previewSimulationInput`은 보호된 upstream
`POST /api/v1/simulation-input-previews`에 저장된 canonical parameter snapshot과
현재 실행 옵션을 전송하고 `{ "preview": string }`의 UTF-8 `AA_PFM_input.TXT`
원문을 받는다. 전체 upstream field/status/error 계약은
[외부 API 서버 명세](../../.codex/ref_docs/api-server-api-specification.md)의 해당 절을 따른다.

- request는 `simulationName`, `alloyType`, `inputTemplate`, nullable
  `inputTemplateVersion`, nullable `tdbFile`, `parameterDictionaryVersion`, ordered
  `parameters[]`, `mpiNodes[]`를 명시한다.
- `parameters[].inputName`, required exact `actualInputName`, nullable `parameterLabel`,
  exact `string|null` value와 순서를 canonical snapshot 그대로 보존한다.
- 수동 Parameters 화면은 저장된 parameter와 현재 TDB 선택으로 미리보기를 만들고,
  실행 확인 시에는 사용자가 확정한 TDB와 MPI node까지 포함해 다시 렌더링한다.
- 성공 응답의 `preview`는 JSON으로 재해석하지 않고 text preview와
  `AA_PFM_input.TXT` 다운로드 원문으로 사용한다.
- 이 요청은 읽기 전용이며 Job, staging directory 또는 server file을 생성하지 않는다.
- 편집 시작 또는 TDB 변경 시 이전 원문을 폐기하며, 렌더링 결과만 recent generated
  file로 저장할 수 있다. request/response 원문을 로그에 남기지 않는다.
- `401`, `422`, `502`, `503`과 upstream error envelope는 공통 `ApiError`로 정규화한다.
- 기존 `GET /simulations/{simulationId}/input-preview`의
  `lab-simulation-request.json`은 관리자용 outbound snapshot 계약이며 이 화면에
  혼용하지 않는다.

### Visualization readiness adapter

`/simulation2`는 결과 VTK payload를 읽기 전에 `lib/api/visualizations.ts`의 보호된
visualization session API로 backend 준비 상태를 확인한다. 전체 upstream field/status/error
계약은 [외부 API 서버 명세](../../.codex/ref_docs/api-server-api-specification.md)를 따른다.

- Result 탭이 활성화되고 준비된 viewer가 없으면 선택한 completed Result를, 선택이 없으면 최신
  visualizable Result를 대상으로 field와 현재 기본값 `colormap=viridis`, `viewAngle=xz`로
  `POST /api/v1/results/{resultId}/visualizations`를 호출한다. 같은 탭 체류 중 result별 create는
  한 번만 시작하며 Result Explorer를 Visualization 하위 탭으로 강제 전환하지 않는다. 다른
  Result를 선택하면 이전 준비 lifecycle을 cleanup하고 새 completed Result를 target으로 사용한다.
- 성공 응답의 public `visualizationId`로
  `POST /api/v1/visualizations/{visualizationId}/refresh`를 즉시 한 번 호출한다.
- 요청 `resultId`와 응답 `visualizationId`는 `useVisualizationSession`의 단일 runtime
  handle로만 보관한다. Public session ID는 workflow state, Zustand, `sessionStorage` 또는
  `localStorage`에 복제하지 않는다.
- status가 `initializing`이면 완료된 요청 뒤 3초 후 다음 refresh를 시작한다. 요청을
  중첩하지 않으며 Result 탭 하위 mode와 무관하게 `ready|error`에서 중단한다.
- Client request timeout은 visualization create 30초, refresh 15초, delete 10초다.
  lifecycle 취소와 화면 전환의 AbortSignal은 실제 HTTP request까지 전달하며 same-origin
  proxy도 client abort를 upstream fetch에 전달한다. Refresh proxy는 30초에 504를 반환한다.
- HTTP `400|401|403|404|409|422`는 terminal failure로 중단하고, 일시적 upstream 오류는
  `retrying` UI 상태와 최근 안전 오류를 표시한 뒤 다음 3초 주기에 재시도한다.
- `ready` 전에는 workflow visualization을 `active`로 표시하거나 direct result VTK renderer를
  열지 않는다. `fields`와 `total_timesteps`는 workflow view state에만 반영한다.
- 사용자가 viewer를 닫으면 DELETE를 기다리고, session 전환·새 Job 제출·unmount cleanup은
  keepalive DELETE를 best-effort로 보낸다.
- create timeout/network failure로 생성 여부가 불확실하면 result별 uncertain marker를 남기고
  같은 Result 탭 체류 중에는 create POST를 반복하지 않는다. 이후 재연결 action 또는 Result 탭
  재진입은 backend의 기존 매핑 재사용 계약을 통해 새 lifecycle로 확인한다.
- 생성 응답 전에 사용자가 준비를 취소하거나 로그아웃·세션 전환으로 request가 중단돼도 결과를
  확정할 수 없으므로 같은 uncertain marker를 남긴다. 생성된 public session을 이미 받은 뒤의
  취소는 DELETE를 호출한다.

Visualization export manifest adapter의 `manifest_version`은 API 계약의 exact
문자열 리터럴 `"1"`로 취급한다. 다른 version을 현재 client shape로 가정하지 않는다.

수동 parameter PUT과 historical Job input payload도 canonical `inputName`과 별도로
required `actualInputName`을 보존한다. `actualInputName.toUpperCase()`는 `inputName`과
같아야 하지만 대소문자를 canonical 값으로 덮어쓰거나 label에서 추론하지 않는다.

### Job log adapter

`lib/api/jobs.ts`의 `getJobLog`는 보호된 upstream
`GET /api/v1/jobs/{jobId}/log`를 same-origin proxy로 호출한다. 전체 upstream
field/status/error 계약은
[외부 API 서버 명세](../../.codex/ref_docs/api-server-api-specification.md)의 해당 절을 따른다.

- client는 public API Job UUID와 `lines` query만 전송한다. Lab 사용자 UUID와
  Lab simulation ID는 backend adapter가 소유하며 browser에 전달하지 않는다.
- `/simulation2` 결과 탭 우측 sidebar의 마지막 `JobLogContextPanel`은 선택된 Result의
  Job을 우선한다. Result가 없으면 현재 workflow Job, terminal simulation 복원처럼
  workflow Job ID도 없으면 현재 simulation의 최신 Job을 대상으로 최근 100줄을 조회한다.
- 결과 개요 sidebar가 활성화된 동안 각 요청이 끝난 시점부터 5초 뒤 다음 요청을 보내
  느린 요청을 중첩하지 않는다. 탭을 벗어나면 polling을 중단한다.
- 정상 응답의 `log`는 재해석하거나 가공하지 않고 monospace 원문으로 표시하며
  `totalLines`는 전체 로그 줄 수 요약에만 사용한다.
- HTTP 200의 `message`(로그 파일 없음)와 `error`(Lab 파일 읽기 실패)는 정상 로그와
  구분해 안내/오류 상태로 표시한다. HTTP 401/403/404/409/422/502/503은 공통
  `ApiError` 경계로 전달한다.
- Result, Job 또는 탭이 바뀌면 진행 중 요청을 abort하고 늦은 응답이 새 Job 화면을 덮지 않게 한다.
- 로그 조회는 read-only이며 frontend store나 browser storage에 원문을 저장하지 않는다.

### Retry classification

| 입력 | Retryable |
| --- | --- |
| `details.retryable` boolean | 해당 값 우선 |
| `AbortError` | 아니오 |
| `TimeoutError` | 예 |
| network `TypeError` | 예 |
| HTTP `408,425,429,500,502,503,504` | 예 |
| HTTP `400,401,403,404,409,422` | 아니오 |
| 그 외/unknown | 아니오 |

## PFM upstream mapping 원칙

- endpoint index와 현재 사용 범위는 [endpoints.md](endpoints.md)에 있다.
- request/response의 모든 upstream field, nullability, enum, status, error code는 [외부 API 서버 명세](../../.codex/ref_docs/api-server-api-specification.md)를 따른다.
- frontend `lib/api/*` DTO가 외부 명세와 다르면 adapter를 수정한 뒤 이 문서를 갱신한다.
- WebSocket은 HTTP catch-all proxy를 통과하지 않고 configured PFM origin으로 직접 연결한다.
- 외부 명세에만 있고 `lib/api/*`에서 사용하지 않는 endpoint를 frontend 지원 기능으로 간주하지 않는다.
