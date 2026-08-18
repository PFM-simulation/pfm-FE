# Lab Runtime Frontend Development Guide

## 문서 목적과 기준

이 문서는 최신 Lab Server runtime 계약을 사용하는 프론트엔드 개발자를 위한 소비자 가이드다. 정확한 endpoint request/response schema의 단일 출처는 [`specification.md`](./specification.md)이며, 이 문서는 화면 상태, WebSocket, 오류 UX와 마이그레이션 방법만 보충한다.

현재 검증 기준은 `external-runtime/dukim2024`의 `master` revision `b91a1a26a4e417b3736efd7163c0cb2cd51b619a`다.

## 보안 경계

- 브라우저는 API 서버의 `/api/v1` endpoint와 API 서버 WebSocket만 호출한다.
- Lab Gateway base URL, `X-API-Key`, Gateway bearer token, Cloudflare Access JWT/service token을 프론트 bundle, 환경변수, local storage, 로그에 넣지 않는다.
- HTTP에는 API 서버 JWT access token을 사용한다. WebSocket은 API 서버가 허용한 `accessToken` query를 사용하되 Inspector나 화면에는 마스킹해서 표시한다.
- response에 포함된 `labJobId`는 상태 표시와 진단용 식별자다. 이를 이용해 브라우저가 Lab Gateway를 직접 호출하지 않는다.

## 변경 요약

| 영역 | 프론트 적용 사항 |
| --- | --- |
| chat 귀속 | `POST /simulations`에서 `chatSessionId`를 생략해도 backend가 메시지 없는 세션을 자동 생성한다. 수동 흐름은 chat message API를 호출하지 않는다. |
| template source | `GET /simulation-input-templates`로 승인된 case를 받고, 선택한 case의 상세 GET을 권위 있는 default-filled 편집 초기값으로 사용한다. |
| empty form | case 기본값을 채우지 않은 빈 양식이 필요할 때만 `GET /simulation-parameter-dictionary`의 전체 `value:null` 골격을 사용한다. |
| public identity | `(parameterName, occurrence)`를 유일 key로 사용한다. `inputName`은 추적용이며 저장 요청에 보내지 않는다. |
| manual save | 기존 PATCH typed payload 대신 `PUT /simulations/{simulationId}/parameters`로 dictionary/template version이 포함된 snapshot을 전체 교체한다. |
| legacy saved data | 상세/preview 조회, legacy PATCH·채팅·실행 제출 등 실제 사용 시 backend가 현재 dictionary skeleton exact identity로 자동 이관하고 DB 저장 후 canonical 응답을 반환한다. 저장된 공식 case가 있으면 해당 template을 사용하고, 없거나 알 수 없는 case이면 유사도 추측 없이 고정 reference template `alsi_dendritic`을 뼈대로 사용한다. 별도 startup/backfill/schema migration은 없다. |
| runtime literal | 입력 state를 `string|null`로 유지한다. 숫자·boolean·원소·phase 별칭으로 변환하지 않는다. |
| old fields | `elements`, `composition`, `phases`, 구 typed 물리 필드와 `inputName`은 신규 PUT body/Lab payload에서 계속 금지된다. backend의 저장 데이터 호환 변환과 request 계약을 혼용하지 않는다. |
| preview | 최신 dictionary version, 선택적 template version과 `parameters[]`를 포함한 `lab-simulation-request.json` outbound snapshot으로 표시한다. 실제 `AA_PFM_input.TXT`라고 표현하지 않는다. |
| local preprocessor | 수동 경로는 기존 phase/composition/grid preprocessor를 우회하므로 자동 보정 UX를 기대하지 않는다. |
| template availability | dictionary와 input template list/detail은 API 서버가 공개 Lab Gateway에서 live 조회한다. 세 GET이 성공하고 응답 계약 검증을 통과한 뒤 편집 화면을 초기화한다. |
| TDB selection | `GET /thermodynamic-databases`의 exact 파일명 목록을 실행 옵션으로 제공한다. template/family로 선택지를 제한하지 않으며 미선택 시 Lab template 기본 TDB를 사용한다. |
| submit | API 서버가 외부 호출 전에 `submitted` attempt를 만든다. Lab `accepted`는 등록 수락이며 terminal 상태까지 추적한다. |
| submit ambiguity | create `502` 뒤에도 로컬 `submitted` job이 남을 수 있다. 목록을 다시 조회하고 자동 재제출하지 않는다. |
| terminal sync | terminal job은 stale non-terminal 응답으로 회귀하지 않는다. Lab에서 서로 다른 terminal 상태가 확인되면 job과 최신 부모 상태가 교정되고 MPI 정보도 보강될 수 있다. |
| cancel identity | 성공/409 terminal 응답은 backend가 user/job identity를 검증한다. 불일치 `502`에서는 기존 화면 상태를 유지한다. |
| monitor WS | open 직후 10초 안에 `subscribe`, server `ping`에는 `pong`을 보낸다. 수신 ID는 backend `jobId`/`simulationId`만 사용한다. |
| timestep | count로 label을 생성하지 않고 files 응답의 `items[].timestep`을 사용한다. |
| result content | `user_uuid`, Lab `simulation_id`는 응답에서 제거된다. 공개 PVTR/VTR 필드만 사용한다. |
| result summary | `summary.appDirectory`를 기대하지 않는다. `totalFiles`는 Lab `fields` 통계의 `vtr_files + pvtr_files` 합계다. |
| visualization | `closing`, `closed`, `failed`는 제어 불가다. 상세의 `errorMessage`와 nullable `websocketUrl`을 처리한다. |
| Trame 단일 제어 | field/timestep/colormap/view/preset은 생략 가능하지만 명시적 `null`은 `422`다. |
| export | public JSON에는 `session_id`, `user_uuid`, `simulation_id`, `environment`가 없다. |
| 오류 | 422는 필드 오류, 502와 수락 후 failed는 운영/runtime 오류로 구분한다. |
| create retry | simulation job, visualization session, export create를 timeout 후 자동 재전송하지 않는다. |

## 수동 parameter dictionary 편집

기존 typed form을 그대로 PATCH하는 프론트는 최신 Lab 실행 계약으로 정상 실행할 수 없다. 프론트 변경이 필요하며, 최소 호출 순서는 다음과 같다.

1. `POST /api/v1/simulations`에 제목만 보내 초안을 만든다. `chatSessionId`는 생략할 수 있고 응답의 자동 생성 `chatSessionId`만 필요하면 보관한다.
2. `GET /api/v1/simulation-input-templates`로 Lab이 승인하고 원본을 검증한 7개 case를 조회한다.
3. 사용자가 case를 선택하면 `GET /api/v1/simulation-input-templates/{inputTemplate}`로 현재 기본값을 조회한다.
4. 상세 응답의 `requestPayload.parameters`를 `string|null` 편집 state로 복사하고 사용자가 필요한 값을 수정한다.
5. 상세 `requestPayload`에서 `alloyType`, `inputTemplate`, `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters` 다섯 필드만 골라 `PUT /api/v1/simulations/{simulationId}/parameters`로 저장한다.
6. `GET /api/v1/thermodynamic-databases`로 현재 선택 가능한 TDB exact 파일명을 조회하고, 사용자가 선택하지 않으면 선택 상태를 `null`로 둔다.
7. 필요하면 input preview를 확인한 뒤 사용자 식별용 실행 제목·설명과 선택적 `tdbFile`을 `POST /api/v1/simulations/{simulationId}/jobs`로 보내 실행한다.
8. 과거 실행을 재사용할 때는 `GET /api/v1/job-inputs?page=1&pageSize=20&title={검색어}`의 페이지 목록에서 Job UUID·제목으로 대상을 선택하고 `/jobs/{jobId}/input` 원문·제목·설명과 `/input-payload`를 확인한 뒤 `POST /api/v1/simulations`의 `sourceJobId`로 새 세션에 불러온다. `/input-payload`의 `inputTemplateVersion`은 최상위와 `requestPayload`에서 항상 `null`이고, 두 위치의 같은 `tdbFile`은 원본 실행이 사용한 TDB이므로 재실행 시 `tdbFile` 기본 선택값으로 쓸 수 있다. 저장 case가 현재 catalog에 없으면 `409 HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED`이므로 템플릿 목록에서 case를 다시 고르게 한다.

템플릿 목록 응답:

```json
{
  "templateCount": 7,
  "templates": [
    {
      "inputTemplate": "alsi_dendritic",
      "alloyType": "aluminum"
    },
    {
      "inputTemplate": "surface_nucleation",
      "alloyType": "ndfeb"
    }
  ]
}
```

실제 응답에는 aluminum 4개와 ndfeb 3개가 모두 포함된다. 프론트는 이 목록을 하드코딩된 filesystem 탐색 결과로 대체하지 않는다.

템플릿 상세 응답의 핵심 구조:

```json
{
  "inputTemplate": "alsi_dendritic",
  "alloyType": "aluminum",
  "dictionaryVersion": "77419e3db93efc6ca997d8d364008e7c82afb1080c305547cf5a0f60a45f733d",
  "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
  "tdbFile": "Al2022_GIGA_pycalphad.TXT",
  "parameterCount": 143,
  "requestPayload": {
    "simulationName": null,
    "alloyType": "aluminum",
    "inputTemplate": "alsi_dendritic",
    "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
    "tdbFile": "Al2022_GIGA_pycalphad.TXT",
    "parameterDictionaryVersion": "77419e3db93efc6ca997d8d364008e7c82afb1080c305547cf5a0f60a45f733d",
    "parameters": [
      {
        "parameterName": "Number of alloy elements",
        "occurrence": 1,
        "value": "2"
      },
      {
        "parameterName": "Alloy element",
        "occurrence": 1,
        "value": "AL"
      },
      {
        "parameterName": "Alloy element",
        "occurrence": 5,
        "value": null
      }
    ],
    "mpiNodes": []
  },
  "unmappedInputNames": [
    "LATENT_HEAR_FACTOR"
  ]
}
```

실제 상세 응답은 `parameterCount == requestPayload.parameters.length`, 두 version·family/case·`tdbFile`의 top-level·payload 일치, `simulationName=null`, `mpiNodes=[]`를 만족한다. `tdbFile`은 선택 case의 권위 있는 기본 TDB exact 파일명이며 경로로 해석하거나 정규화하지 않는다. 현재 운영 개수는 `143`이지만 클라이언트와 API 서버는 이 값을 계약 상수로 고정하지 않는다.

프론트 state 규칙:

- `.codex/ref_docs/lab_server/inputfilemakergui.py`는 탭·입력 상호작용을 React로 옮길 때의 UX 참고 자료일 뿐 API 데이터 계약이 아니다.
- 선택 case의 현재 기본값은 template detail만 권위 있게 제공한다. Python GUI 값이나 과거 공통값을 하드코딩하지 않는다.
- detail의 non-null `value`는 active assignment의 exact runtime literal string이고, inactive/absent 또는 disabled-placeholder-only identity는 `null`이다. JSON number/boolean으로 변환하지 않는다.
- detail은 type, unit, group metadata를 제공하지 않으므로 입력 control은 generic text/null 편집기로 구성한다.
- 배열 순서는 서버 응답을 유지하고 React key는 단순 label이 아니라 `${parameterName}\u0000${occurrence}` 같은 composite identity로 만든다.
- dictionary를 별도로 조회한 경우 `inputName`은 Python GUI와 runtime을 대조하는 개발자 표시용으로만 사용할 수 있다. PUT body에는 넣지 않는다.
- text input을 비우는 동작은 `""` 저장이 아니라 “선택 case 원문 값 유지”로 해석해 `null`로 되돌리는 명시적 UI를 제공한다.
- 입력 중 값은 number로 parse하지 않는다. `"2"`, `"1.0D-3"`, `".TRUE."`, `"'LIQUID:L'"`, `"BB"`를 원문 그대로 유지한다.
- NdFeB에서 사용자가 `"B"`를 입력해도 backend가 `"BB"`로 바꾸지 않는다. runtime이 요구하는 literal을 사용자가 정확히 선택해야 한다.
- 양끝 공백, 공백만 있는 값, CR/LF, `!`, 따옴표 없는 내부 공백/`=`, 닫히지 않은 따옴표는 저장 전에 안내하고 최종 `422`를 처리한다. 따옴표 내부 공백은 허용된다.
- `unmappedInputNames`는 자동 입력 control로 추정 생성하지 않는다.
- detail은 기본 literal을 제공하지만 rendered `AA_PFM_input.TXT` 전체를 제공하지 않으므로 exact solver input 미리보기를 프론트에서 합성하지 않는다.
- 상세의 `requestPayload`를 PUT body로 통째로 보내지 않는다. `simulationName`과 `mpiNodes`는 strict parameter PUT 계약에 없는 필드라서 포함하면 `422`다.

공식 case는 다음 7개 중 하나다.

| Lab family | 허용 값 |
| --- | --- |
| `aluminum` | `alfemnsi_recycle`, `alsi_dendritic`, `alsi_eutectic`, `benchmark_5comp` |
| `ndfeb` | `3d_surface_nucleation`, `spot_nucleation`, `surface_nucleation` |

PUT 요청 예시:

```json
{
  "alloyType": "aluminum",
  "inputTemplate": "alsi_dendritic",
  "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
  "parameterDictionaryVersion": "77419e3db93efc6ca997d8d364008e7c82afb1080c305547cf5a0f60a45f733d",
  "parameters": [
    {
      "parameterName": "Number of alloy elements",
      "occurrence": 1,
      "value": "2"
    },
    {
      "parameterName": "Alloy element",
      "occurrence": 1,
      "value": "AL"
    },
    {
      "parameterName": "Alloy element",
      "occurrence": 2,
      "value": null
    }
  ]
}
```

성공 응답의 `parameters`에는 저장 계약 식별자인 `contract="lab_parameter_dictionary_v1"`가 추가된다. 일반 전체 교체에서는 `inputTemplateVersion`을 요청에서 생략하거나 `null`로 보내면 canonical 응답에 `null`로 존재한다. 기존 저장값의 lazy migration이 실행되면 현재 조회한 template version을 저장한다. 응답을 다음 편집의 server cache로 사용할 수 있지만 case를 다시 선택하거나 stale version 오류를 받으면 상세를 다시 조회해 state를 구성한다.

### 기존 저장 snapshot의 lazy migration

프론트 API 호출 순서와 PUT body는 바뀌지 않는다. 별도 migration endpoint나 DB 일괄 변환은 없고, backend가 실제 legacy 값을 읽는 시점에 자동 이관한다.

- `GET /simulations/{simulationId}`는 저장된 구 typed/raw/alias 값을 발견하면 현재 dictionary와 선택된 reference template으로 변환해 DB·preview를 저장한 뒤 `lab_parameter_dictionary_v1` 응답을 반환한다. 성공 응답 전체를 편집용 server cache로 교체한다.
- `GET /simulations/{simulationId}/input-preview`, legacy PATCH, 채팅의 연결 초안 사용, Worker legacy 응답 저장과 job 생성도 같은 자동 이관 경계를 사용한다.
- 이미 canonical이면 외부 조회와 write가 없고, 초기 snapshot에서 `inputTemplateVersion` 키만 없으면 backend가 Lab 조회 없이 `null`로 보완한다.
- 저장된 `parameters`/`finalParameters` current와 final 값이 다르면 각각 보존된다. 프론트가 final을 별도로 합성할 필요는 없다.
- 저장된 `inputTemplate`/`input_template` 또는 과거 exact case 컬럼이 현재 공식 case이면 해당 template을 사용한다. case가 없거나 알 수 없는 값이면 backend는 alloy family·제목·값 모양으로 비슷한 template을 찾지 않고 고정 reference `alsi_dendritic`을 로드해 legacy 값만 덮어쓴다.
- 자동 이관은 기존 status와 `isExecutable`을 구조 변환만으로 새로 판단하지 않는다. 상세 응답의 실제 값을 그대로 따른다.
- `queued`/`running` row는 `LEGACY_PARAMETER_MIGRATION_BLOCKED`, 동시 변경은 `LEGACY_PARAMETER_MIGRATION_CONFLICT`가 될 수 있다. 최신 상세를 다시 읽되 활성 작업이 끝나기 전 무한 재시도하지 않는다.
- 프론트는 현재와 같이 선택 case 상세의 전체 `requestPayload.parameters`를 복사하고, 사용자가 편집한 뒤 기존 PUT을 호출할 수 있다.
- 저장 snapshot이 이미 최신 수동 계약이면 backend는 migration용 dictionary 조회 없이 일반 전체 교체를 수행한다.
- 저장 파라미터가 비어 있음/전체 null이고 별도 `composition_json`에도 non-null 값이 없으면 옮길 값이 없으므로 일반 전체 교체를 수행한다. 파라미터가 비어 있어도 구 조성 값이 남아 있으면 migration 대상이다.
- 저장된 `inputTemplate`이 선택한 case와 다르면 case 변경 의도를 우선한다. 과거 case 값은 carry하지 않고 PUT request로 전체 교체한다.
- 저장된 `inputTemplate`이 없거나 같은 case이고 non-null 구 파라미터 또는 조성 값이 있으면 backend가 현재 dictionary의 exact `inputName -> (parameterName, occurrence)`와 선택 template 상세를 조회해 지연 이관한다.
- 최종 값 우선순위는 `skeleton의 null < 저장된 legacy 값 < non-null PUT 값`이다. 따라서 `null`로 남긴 행은 기존 값 보존 신호로 해석되고, 사용자가 실제로 채운 행은 기존 값보다 우선한다. template detail 기본값을 그대로 복사해 보내면 그 값이 legacy 값을 덮으므로, 기존 값을 유지하려는 행은 `null`로 두어야 한다.
- backend는 구 `composition_json`의 solvent/solutes를 `nABT`, `AB1..ABn`, `WF2..WFn`으로 옮기고 원소 기호의 대소문자를 의미상 같게 처리한다. 서로 다른 원본 solute key가 공백 제거·대문자 변환 후 같아지면 조성 유실을 막기 위해 `422 duplicate_normalized_symbol`로 거부한다. 같은 `ABn`의 대소문자 차이와 같은 `WFn`의 동등한 finite 숫자 표기는 충돌이 아니지만 실제 값이 다르면 `422`다.
- 구 raw `WFi`는 exact current `WFi`가 없을 때 별도 `composition_json`에서 유도한 `nABT` 또는 구 raw `nABT`/연속 `AB1`, `AB2`로 binary 조성이 확정되는 경우에만 `WF2`로 옮긴다. 조성의 `WF2`와 수치상 같으면 같은 값이고 다르면 충돌 `422`다. 다성분 또는 원소 수 불명은 `422 ambiguous_legacy_weight_fraction`이므로 프론트가 임의 용질에 배정하지 않는다.
- 구 typed `coolingRate`의 양수 크기는 migration 중 과거 raw `COOLRATE` 계약의 음수 literal로 변환된다. 신규 PUT의 runtime literal은 여전히 프론트가 받은 문자열 그대로 유지한다.
- 구 typed/raw phase는 현재 TDB allowlist로 검증한다. 병합 결과의 `PH1..PHn`은 `nPHAT` 범위 안에서 모두 값이 있고 서로 달라야 하며 `Matrix`도 그중 실제 `PHn`을 참조해야 한다. 누락·중복·범위 밖 참조와 `LIQUID:S` 같은 모호한 별칭은 `422`이고 일부 값만 저장하지 않는다.
- 성공 응답의 `parameters[]`는 선택 template의 전체 순서와 개수를 사용한다. 프론트는 자신의 이전 배열 순서로 다시 정렬하지 않고 성공 응답을 새 server cache로 교체한다.
- unknown actual name, 구/현 필드 충돌, 안전하지 않은 구 literal, stale dictionary version 또는 identity 불일치는 `422`다. 일부 값만 저장되지 않으며 현재 편집 state와 기존 server cache를 유지한 뒤 최신 상세를 다시 조회한다.
- 변환 중 제목·상태·파라미터·조성·preview·시각 등 persisted snapshot의 어떤 값이든 다른 writer가 바꾸거나 활성 job을 만들면 full-snapshot compare-and-swap이 `409`를 반환한다. 낙관적으로 저장 성공 처리하지 말고 시뮬레이션 상세를 다시 읽는다.
- 동일한 migration PUT을 순차 또는 동시에 재전송한 경우 backend는 내부 요청 fingerprint로 같은 성공 상태에 수렴해 `200`을 반환할 수 있다. `_legacyMigrationRequestFingerprint`는 DB 내부 metadata이며 simulation 응답, preview, Lab payload와 job snapshot에 나타나지 않으므로 프론트 모델에 추가하지 않는다.
- lazy migration 대상인데 dictionary adapter가 아직 사용 불가하면 `503`이며 기존 snapshot은 유지된다.
- 실행 가능한 구 snapshot에 남은 과거 preview cache는 최신 preview로 재사용하지 않고 자동 이관 결과로 교체한다. 이관 실패 시 과거 cache를 성공 응답처럼 표시하지 않는다.

기본값 없는 empty-form이 필요한 경우:

1. `GET /api/v1/simulation-parameter-dictionary`를 호출한다.
2. `requestPayload.parameters`의 전체 `value=null` 골격을 복사한다.
3. 사용자가 별도로 선택한 목록 API의 `alloyType`과 `inputTemplate`을 합친다.
4. `inputTemplateVersion`은 `null`, `parameterDictionaryVersion`은 dictionary 응답 값을 사용한다.

Dictionary empty-form은 public identity와 추적용 mapping을 제공하지만 선택 case의 기본값은 제공하지 않는다.

현재 live 연동:

- API 서버의 공개 dictionary/list/detail 라우트는 URL path factory, 비민감 로그 정의, facade와 REST adapter를 거쳐 Lab Gateway에 실제 GET 요청을 보낸다.
- 세 조회는 공통 API key 헤더, 고정 30초 timeout과 읽기 재시도 정책을 사용하고, Lab snake_case 응답을 검증한 뒤 공개 camelCase DTO로 반환한다.
- Dictionary/list/detail 호출이 `503`이면 빈 목록이나 빈 파라미터로 바꾸지 말고 일시적인 입력 계약 조회 실패 상태로 차단한다.
- 같은/미지정 case의 non-null 구 파라미터 또는 조성 값이 있어 lazy migration 분기로 들어간 PUT도 live dictionary/detail에 의존한다. 최신/빈·전체 null(구 조성 값도 없음) snapshot 또는 다른 case 전체 교체 PUT은 migration 목적으로 외부 조회하지 않는다.
- Lazy migration 시 stale `inputTemplateVersion`/`parameterDictionaryVersion` 또는 알 수 없는 identity는 PUT에서 `422`가 된다. 일반 수동 snapshot도 job 제출 시 Lab이 다시 검증하므로 해당 case 상세를 다시 불러오고 사용자가 값을 재확인하도록 한다.

## 입력 preview 표시

`GET /api/v1/simulations/{simulationId}/input-preview` 응답은 API 서버가 Lab으로 보낼 request snapshot이다.

- filename은 `lab-simulation-request.json`으로 표시한다.
- content는 `simulation_name`, `alloy_type`, `input_template`, 선택적 `input_template_version`, `parameter_dictionary_version`, `parameters[]`를 가진 개발자 확인용 JSON text로 렌더링한다.
- `parameters[].value`는 저장한 문자열 또는 `null`과 같아야 한다. 프론트에서 preview를 다시 파싱해 숫자/boolean control state로 덮어쓰지 않는다.
- summary의 `suppliedValueCount`는 non-null 값 개수이며 사용자 override 개수가 아니다. template detail에서 가져온 기본값도 포함한다.
- 화면 설명은 “Lab 제출 요청 미리보기”를 사용한다.
- 실제 `AA_PFM_input.TXT`와 runtime package materialization은 Lab Server 책임임을 함께 표시한다. 일반 preview에는 아직 job 실행 옵션인 `tdb_file`이 없고, 실제 제출 snapshot에는 사용자가 선택한 경우에만 포함된다.
- preview와 실제 runtime input이 byte-for-byte 동일하다고 안내하지 않는다.
- `elements`, `composition`, `phases`, raw `input_name` 또는 구 typed 물리 field가 최신 preview에 있으면 정상 수동 계약으로 취급하지 않는다.

## 실행 lifecycle

Job create 응답의 `status="submitted"`와 Lab create의 `accepted`는 background materialization/build/run 성공을 보장하지 않는다. 프론트는 다음 public 상태만 화면 상태 기준으로 사용한다.

TDB 선택 목록 응답:

```json
{
  "databaseCount": 2,
  "tdbFiles": [
    "Al2022_GIGA_pycalphad.TXT",
    "NDFEB_minimal.TDB"
  ]
}
```

- 선택값은 반드시 `tdbFiles`의 exact 문자열이어야 한다. 대소문자, 확장자 또는 파일명을 정규화하거나 template/alloy family로 필터링하지 않는다.
- 선택하지 않았으면 `tdbFile`을 생략하거나 `null`로 보내며, 이 경우 Lab이 선택 template의 기본 TDB를 사용한다.
- 목록 조회 `503`은 일시 장애로 처리하고 임의 파일명을 만들지 않는다. 목록에 없는 값의 job create `422`는 목록을 다시 조회한 뒤 사용자가 재선택하도록 한다.

| Lab raw state | API 서버 public job status | 화면 의미 |
| --- | --- | --- |
| `pending` | `pending` | 실행 대기 |
| `building` | `running` | 입력 materialization/build 진행 |
| `running` | `running` | solver 실행 중 |
| `stopping` | `running` | 취소 진행 중 |
| `completed` | `completed` | 정상 terminal |
| `failed` | `failed` | 실패 terminal |
| `stopped` | `cancelled` | 취소 terminal |

- 실행 요청 body는 required `title`, optional `description`, required `autoVisualization`, optional `mpiNodes`, optional nullable `tdbFile`의 exact shape다. 제목은 trim 후 1~200자여야 하고, `mpiNodes=[]`이면 Lab이 live worker 상태로 자동 배정하며 명시하면 문자열 literal 목록을 그대로 전달한다.
- Job 제목 변경은 `PATCH /api/v1/jobs/{jobId}`에 required `title`만 보내며, 성공 응답의 `jobId`, `title`, nullable `description`으로 화면 state를 갱신한다. 이 호출은 Lab 상태나 입력 파일을 바꾸지 않는다.
- `GET /api/v1/simulations/{simulationId}/jobs`와 `GET /api/v1/job-inputs`는 optional `title`로 제목 부분 검색한다. 검색어의 `%`, `_`도 literal로 취급되며 공백뿐이면 전체 목록 조건으로 처리된다.
- 상세 응답의 `parameters.contract`가 `lab_parameter_dictionary_v1`인지 확인하지 않고 실행 버튼을 활성화하지 않는다. 구 PATCH typed 초안은 `ready`로 보일 수 있어도 최신 job API에서 `422`로 거부된다.
- 수동 dictionary 실행은 기존 preprocessor를 거치지 않으므로 create 응답의 `warnings`는 빈 배열이고 `expectedProcessCount`는 `null`이다. 최종 자원은 `mpiNodes`/`mpiProcesses` 동기화 값을 사용한다.
- public terminal 상태는 `completed`, `failed`, `cancelled`다.
- cancel 응답에 `stop_pending` 또는 `stopping` 의미가 보이면 terminal로 간주하지 않고 polling을 계속한다.
- `failed`에서는 job detail의 `errorMessage`를 우선 표시한다. create가 수락된 뒤 발생한 case/TDB/dependency/build/run 실패가 여기에 나타날 수 있다.
- `expectedProcessCount`는 nullable이다. 최종 MPI 배정은 job detail의 `mpiProcesses`, `mpiNodes`를 사용한다.
- API 서버는 Lab 호출 전에 local `submitted` attempt를 원자적으로 저장한다. 따라서 create HTTP 응답을 받지 못했거나 `502`여도 같은 simulation의 jobs 목록에 `submitted`가 생겼을 수 있다.
- job detail의 `errorMessage="랩서버 제출 응답 확인이 필요합니다."`는 원격 생성 성공 여부가 아직 불명확하다는 뜻이다. 이 상태는 활성 작업이므로 실행 버튼을 비활성화하고 자동 재제출하지 않는다.
- 재조정은 Lab 작업 목록에서 저장된 `simulation_name`을 exact match한다. 한 건이면 기존 attempt에 연결하고, 정상 목록에서 미발견이면 실패로 종결한다. 중복·malformed·일시 장애이면 확인 대기 상태를 유지한다.
- `inputFile.path`는 안전한 `generated/...` 상대 경로 또는 `[REDACTED_PATH]`일 수 있다. 절대 경로가 반드시 온다고 가정하거나 다운로드 URL로 사용하지 않는다.
- 이미 terminal인 job에 stale `pending`/`running` 응답이 와도 backend는 기존 status, progress, current step, error와 terminal 시각을 보존한다. 반면 Lab이 서로 다른 terminal 상태를 반환하면 backend가 job과 최신 부모 시뮬레이션 상태를 교정한다. 프론트는 sync 응답의 최신 terminal 상태를 사용하고 화면을 진행 상태로 되돌리지 않는다.
- cancel 성공이나 `409` terminal reconciliation은 backend가 Lab 사용자 UUID와 작업 ID를 모두 현재 job과 대조한다. 식별자 누락·불일치 응답은 `502`이며 로컬 job 상태가 바뀌지 않으므로, 프론트도 낙관적으로 `cancelled` 처리하지 말고 기존 상태를 유지한 채 detail을 다시 조회한다.

권장 polling:

1. create 성공 후 `GET /api/v1/jobs/{jobId}`를 polling한다.
2. 부분 결과 화면에서는 결과 API와 field files API를 별도 polling한다.
3. public job status가 terminal이 되면 job polling을 중지한다.
4. `cancelled`이어도 이미 생성된 부분 결과는 유지한다.

## Job monitor WebSocket

연결 직후 첫 client message로 다음 subscribe를 10초 안에 보낸다.

```json
{
  "type": "subscribe",
  "channels": ["status", "scalars"],
  "image_fields": []
}
```

이미지 또는 로그가 필요한 화면만 `images`, `log` channel을 추가한다. server가 다음 application-level ping을 보내면 즉시 pong으로 응답한다.

```json
{ "type": "ping" }
```

```json
{ "type": "pong" }
```

초기 scalar snapshot의 `data`는 배열이고 이후 update의 `data`는 단일 객체일 수 있다. 렌더링 전에 둘 다 배열로 정규화한다.

```javascript
const rows = Array.isArray(message.data) ? message.data : [message.data];
```

JWT가 만료되면 API 서버 refresh endpoint로 새 access token을 받은 뒤 WebSocket을 재연결한다. protocol timeout을 무한 재연결하지 말고 subscribe 송신 여부를 먼저 확인한다.

서버에서 오는 공개 메시지는 raw Lab payload가 아니다. 모든 정상 JSON에는 다음 세 필드가 기준이 된다.

- `type`: 공개 event type
- `jobId`: API 서버 public job UUID
- `simulationId`: API 서버 public simulation UUID

type별 추가 허용 필드는 다음과 같다.

| type | 추가 필드 |
| --- | --- |
| `status` | `state`, `message`, `mpi_nodes` |
| `scalar_data` | `data`, `is_initial` |
| `log` | `lines`, `total_lines`, `is_initial` |
| `image` | `field`, `timestep`, `image_data`, `image_format`, `width`, `height`, `scalar_range`, `colormap`, `is_initial` |
| `error` | `code`, `message`, `detail` |
| `subscribed`, `channels_updated` | `channels`, `image_fields` |
| `ping`, `pong` | 추가 필드 없음 |

Lab `user_uuid`, Lab `simulation_id`, `simulation_name`과 임의 upstream key는 제거된다. binary/비 JSON/JSON object가 아닌 upstream 메시지는 `code="UPSTREAM_MESSAGE_FORMAT_ERROR"`인 공개 error로 바뀌므로 raw bytes 처리 분기를 만들지 않는다.

## Timestep label과 index

Lab output timestep label과 Trame field file index는 다른 값이다.

- `GET /results/{resultId}/fields/{fieldName}/timesteps`의 `total_timesteps`는 개수다.
- 실제 Lab output label은 `GET /results/{resultId}/fields/{fieldName}/files`의 `items[].timestep`에서 읽는다.
- content endpoint의 `{timestep}`에는 위 실제 label을 그대로 넣는다.
- label이 `10000`, `20000`이라면 `0`, `1`을 만들어 대신 호출하지 않는다.
- Trame session의 timestep control은 field file 배열의 0-based index다. Lab output label을 Trame index로 직접 보내지 않는다.

Content endpoint는 파일 본문이 아니라 다음 청크 manifest를 반환한다.

```json
{
  "field": "TEMP",
  "timestep": 10000,
  "physical_time": 0.444,
  "content_version": "9c4b2f...",
  "chunk_size_bytes": 262144,
  "total_size_bytes": 12288,
  "total_chunks": 1,
  "total_files": 2,
  "files": [
    {
      "file_role": "pvtr",
      "filename": "TEMP_00010000.pvtr",
      "offset_bytes": 0,
      "size_bytes": 4096,
      "content_encoding": "utf-8",
      "media_type": "application/xml"
    },
    {
      "file_role": "vtr_piece",
      "filename": "TEMP_00010000_0000.vtr",
      "offset_bytes": 4096,
      "size_bytes": 8192,
      "content_encoding": "utf-8",
      "media_type": "application/xml"
    }
  ]
}
```

`user_uuid`와 Lab `simulation_id`는 public manifest에 없다. API 서버는 요청 identity, finite `physical_time`, 파일 범위와 `total_files` 일치를 검증하지만 파일 본문을 가져오거나 조합하지 않는다.

프론트는 다음 순서로 청크를 직접 소비한다.

1. manifest의 `content_version`, `total_chunks`, `files`를 보관한다.
2. `chunkNumber=1..total_chunks` 순서로 `GET /results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}?content_version={content_version}`를 호출한다.
3. 각 응답을 JSON 또는 문자열이 아닌 `ArrayBuffer`로 읽고 순서대로 연결한다.
4. 응답 헤더 `X-Content-Version`, `X-Chunk-Number`, `X-Total-Chunks`, `Content-Range`가 manifest와 현재 요청에 맞는지 확인한다.
5. 완성된 논리 byte 배열에서 각 `files[].offset_bytes`부터 `size_bytes`만큼 잘라 UTF-8 XML 파일로 복원한다.
6. `file_role=pvtr` 파일과 `file_role=vtr_piece` 파일을 vtk.js 입력으로 전달한다.

청크 요청이 `409`이면 Lab snapshot이 변경된 것이므로 지금까지 받은 모든 청크를 폐기하고 manifest부터 다시 조회한다. `416`이면 잘못된 청크 번호를 사용한 것이므로 `1..total_chunks` 반복 범위를 확인한다. API 서버는 청크를 합치지 않으며 브라우저가 읽어야 하는 네 응답 헤더를 CORS에 노출한다.

## Dohyen 시각화 청크

Dohyen 상태가 `completed`이면 `GET /results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content`를 호출한다. 이 응답은 XML 본문이 아니라 `tool="dohyen"`, `sourceTimestep`, `field="ElectricPotential_V"`, `contentVersion`, `chunkSizeBytes`, `totalSizeBytes`, `totalChunks`, `totalFiles`, `files`를 가진 Dohyen 전용 manifest다. `include_pieces`와 `includePieces` query는 더 이상 사용하지 않는다.

프론트는 `chunkNumber=1..totalChunks` 순서로 `GET /results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content/{chunkNumber}?content_version={contentVersion}`를 호출하고 응답을 `ArrayBuffer`로 읽는다. 일반 output과 동일하게 네 응답 헤더를 확인하고 청크를 연결하되, 파일 분리는 Dohyen manifest의 `files[].offsetBytes/sizeBytes`를 사용한다. API 서버는 Dohyen 청크도 조합하지 않는다.

Dohyen 청크가 `409`이면 분석 미완료 여부를 상태 API로 확인한다. 이미 완료된 snapshot의 version 변경이면 받은 모든 bytes를 폐기하고 Dohyen manifest부터 다시 조회한다. `416`이면 `1..totalChunks` 범위를 다시 확인한다.

## 시각화 lifecycle과 단일 제어

시각화 public 상태는 `created`, `active`, `closing`, `closed`, `failed`다.

- 제어 가능한 상태는 `created`, `active`뿐이다.
- `closing`, `closed`, `failed`에서 PATCH, screenshot/latest/refresh, field/timestep/colormap/view/preset/representation/time, composite/export, WebSocket을 호출하면 `409`다. 버튼과 자동 polling action을 비활성화한다.
- 제어 불가 상태도 상세 조회는 가능하지만 `websocketUrl`은 `null`이다. `failed`에서는 `errorMessage`를 표시한다.
- stale upstream session이 재생성되어도 public `visualizationId`는 유지된다. 프론트는 internal session 교체를 추적하지 않고 상세를 다시 읽는다.
- create는 PFM 상태에 이미 있는 Trame session/local mapping을 재사용할 수 있으므로 매번 새 `visualizationId`가 나온다고 가정하지 않는다.

단일 제어 endpoint의 request 규칙:

| endpoint | 생략 시 upstream 기본값 | 명시적 null |
| --- | --- | --- |
| `/field` | `field=""` (가용 field가 아니면 no-op) | `422` |
| `/timestep` | `timestep=0` | `422` |
| `/colormap` | `colormap="coolwarm"` | `422` |
| `/view` | `view="xy"` | `422` |
| `/camera-preset` | `preset="xy"`, `resetClippingRange=true` | `422` |

기본값을 적용하려는 경우 `{}`를 보내고, “변경하지 않음” 의미로 `null`을 보내지 않는다. 특히 `/colormap`이나 `/view`에 `{}`를 보내면 실제 기본값으로 변경될 수 있으므로 사용자의 의도 없이 빈 body를 호출하지 않는다.

## Trame composite와 export

API 서버 public request는 camelCase를 사용한다. composite panel의 다른 session을 지정할 때는 nested `sessionId`를 사용하며, API 서버가 upstream `session_id`로 변환한다.

시각화 생성·상세 응답은 기존 camelCase 도메인 DTO를 사용하지만, refresh/latest/field/timestep/colormap/view/preset/representation/time/animation/export 같은 Trame proxy JSON 응답은 API 명세 예시의 snake_case 고정 계약을 사용한다. 프론트는 동일 필드의 camelCase fallback을 만들거나 두 표기를 섞지 않는다.

```json
{
  "panels": [
    {
      "sessionId": "viz_other",
      "field": "TEMP",
      "timestep": 0
    }
  ]
}
```

Data export의 `timeRange`는 배열이 아니라 object다.

```json
{
  "type": "data",
  "format": "pvd",
  "timePolicy": "range",
  "timeRange": {
    "start": 0,
    "end": 20
  }
}
```

Extractor의 `trigger`도 문자열이 아니라 object다.

```json
{
  "type": "extractor",
  "kind": "image",
  "trigger": {
    "start": 0,
    "end": 20,
    "frequency": 2
  },
  "filenamePattern": "frame_{timestep}.png"
}
```

`timeRange.start/end`는 0 이상 integer다. `trigger.start/end`는 nullable이고 `frequency`는 1 이상 integer다.

Composite 기본값은 `columns=2`, `width=1200`, `height=800`, `transparent=false`이고 panel의 `timestep=0`, `sessionId/colormap/representation=null`이다.

Export에서 자주 사용하는 정확한 기본값은 다음과 같다.

- screenshot: `format="png"`, `timestep=null`, `filename=null`
- animation: `format="png_sequence"`, `playMode="snap_to_timesteps"`, `stride=1`, `frameRate=24`, `filenamePattern="frame_{frame:06d}.png"`; 시작/종료 timestep, frame 수, duration, filename은 `null`
- data: `format="csv"`, `timePolicy="current"`, `timeRange=null`; `all/range` 정책은 `pvd`를 사용하고 `range`는 `timeRange`가 필수
- state: `mode="save"`, `format="pvsm"`; load는 `sourceJobId`와 `sourceFile`이 필수
- extractor: `kind="image"`, `trigger=null`; trigger를 보내면 `frequency` 기본값은 `1`

명세에 없는 top-level/nested key는 `422`이므로 camelCase와 snake_case 별칭을 중복하거나 임의 key를 pass-through하지 않는다. 전체 type별 null 규칙은 [API 명세](./specification.md#post-apiv1visualizationsvisualizationidexports)를 따른다.

Export create 성공 응답은 `job_id`, `type`, `status`, finite `progress`, 0 이상 `planned_frames`, non-empty `created_at`을 모두 가진다. 이후 status/cancel은 progress/planned frames/partial/files/lifecycle timestamp shape, manifest는 version/request/files/logs/timestamp/null shape까지 backend 검증을 통과한 공개 DTO다. manifest의 `request`도 최초 요청과 같은 type별 exact DTO로 재검증되므로 미정의 top-level key와 `time_range`/`trigger`의 미정의 nested key는 `502`가 된다. 내부 `session_id`, `user_uuid`, Lab `simulation_id`, renderer `environment`와 미정의 nested key는 포함되지 않는다. source session은 백엔드가 실제 생성 성공 응답의 snapshot으로 검증하므로 프론트가 session ID를 보관하거나 현재 시각화 session과 비교하지 않는다. malformed upstream 응답은 `502`이므로 직전 정상 export 상태를 유지하고 polling 오류로 표시한다.

개별 export 파일은 manifest의 `files[].relative_path` 값을 그대로 path parameter로 사용한다. 임의로 파일명을 조합하거나 manifest에 없는 경로를 호출하지 않는다. 백엔드는 traversal을 거부하고 같은 export job의 검증된 manifest 항목과 exact match한 경우에만 파일 Gateway를 호출한다. 단일 파일은 manifest의 MIME type, byte size, optional SHA-256와 대조되며, 여러 artifact의 전체 다운로드는 ZIP만 허용된다. 빈 body, manifest와 불일치하는 JSON/HTML 오류 문서 또는 다른 metadata 불일치는 `502`이므로 다운로드 성공으로 저장하지 않는다. manifest가 JSON artifact를 선언한 정상 JSON은 다운로드할 수 있다.

## 오류 UX

### 422 validation

- `error.details.invalidFields`의 camelCase 이름으로 해당 폼 control을 강조한다.
- `validationErrors[].message`를 field 인접 위치에 표시한다.
- `sourceField`는 진단용 upstream snake_case이므로 사용자 label 대신 쓰지 않는다.
- 수동 PUT의 local 오류 field는 `parameters.parameters.{index}.value`, `parameters.inputTemplate`, `parameters.inputTemplateVersion`, `parameters.parameterDictionaryVersion`처럼 응답될 수 있다. 첫 `parameters`는 시뮬레이션 응답의 parameter snapshot을 뜻하므로 index를 추출해 해당 행에 연결한다.
- Lab job 제출의 `input_template_version`은 `inputTemplateVersion`, `parameter_dictionary_version`은 `parameterDictionaryVersion`, `input_template`은 `inputTemplate` control에 연결한다.
- `LEGACY_PARAMETER_MIGRATION_BLOCKED`와 `LEGACY_PARAMETER_MIGRATION_CONFLICT`는 field 오류가 아니다. 활성 작업 종료 또는 최신 상세 재조회가 필요한 상태로 표시한다.
- `legacy_contract_not_supported`가 남는 경우는 옮길 runtime 값이 없는 빈 legacy row 등 자동 이관 대상이 아니면서 job 제출을 시도한 경우다. 현재 dictionary skeleton 기반 PUT으로 canonical snapshot을 먼저 저장한다.
- 사용자가 보낸 stale dictionary version, unknown identity 또는 legacy 값의 안전한 mapping 실패는 `422`다. 최신 dictionary를 다시 조회하고, 이전 값을 자동으로 이름 추정 병합하지 말고 사용자에게 재확인을 요구한다.
- `matrix_phase_context_unresolved`는 phase 집합을 지정하지 않아 과거 `Matrix` 이름을 `PHn`으로 확정할 수 없는 경우다. 사용자가 phase 목록과 matrix phase를 함께 지정하도록 유도한다.
- Trame 오류의 `upstreamDetail`은 배열·문자열·객체 원형일 수 있는 진단 정보다. 화면에 그대로 출력하지 말고 상태별 사용자 메시지와 필요한 필드만 선택한다.
- 같은 요청을 자동 재시도하지 않고 사용자가 값을 수정하게 한다.

### 503 parameter dictionary unavailable

- `LAB_PARAMETER_DICTIONARY_UNAVAILABLE`이면 parameter editor와 저장/실행 action을 비활성화한다.
- Lab 연결 실패·timeout·Lab `503`에서 같은 오류 코드가 발생할 수 있다. 짧은 간격으로 자동 polling하거나 fallback 이름 목록을 bundle에 넣지 않는다.
- lazy migration은 dictionary 하나만 조회하므로 dictionary/template 사이의 version race가 없다. dictionary 재조회 후 form을 재구성하고 사용자가 다시 저장하도록 한다.
- 응답의 `retryable`과 제품 재시도 정책에 따라 사용자가 다시 조회할 수 있게 한다.

### 502 및 수락 후 failed

- 502는 Lab 연결, credential, baseline/dependency/runtime 계층 오류로 취급한다.
- lazy migration의 `UPSTREAM_LAB_CONTRACT_ERROR`는 dictionary 응답 자체의 version, 개수, 순서, identity 또는 skeleton null 계약이 모순된 경우다. 사용자 입력 행을 수정해 해결할 수 있는 `422`로 표시하지 않는다.
- field control 전체를 오류로 표시하지 않는다.
- 안전한 `error.message`, `retryable`, 운영용 correlation 정보만 표시하고 credential/header detail은 화면이나 로그에 노출하지 않는다.
- job이 이미 생성된 뒤 `failed`가 되면 create form 오류가 아니라 job lifecycle 오류로 표시하고 `errorMessage`를 제공한다.

## Create 요청 재시도

다음 작업은 새 upstream resource를 만들므로 timeout 후 blind retry하지 않는다.

- simulation job create
- visualization session create
- visualization export create

응답이 유실되면 먼저 로컬 목록/detail과 저장된 upstream mapping을 다시 조회한다. 중복 생성 가능성을 해소할 수 없으면 “결과 불확실” 상태를 표시하고 사용자의 명시적 재시도 확인을 받는다.

simulation job create는 사용자 확인만으로 즉시 다시 보내도 안 된다. 기존 jobs 목록에 `submitted`/`pending`/`running` attempt가 없고 backend가 재조정 완료를 명확히 표시한 뒤에만 새 실행을 허용한다. 중복 일치나 Lab 목록 일시 장애로 불명확 attempt가 남아 있으면 운영 확인이 필요하다.

## Frontend MVP 마이그레이션 체크리스트

- [ ] simulation 생성 시 chat message API를 호출하지 않고, `chatSessionId` 생략 응답의 자동 귀속 세션을 수용한다.
- [ ] template list와 선택 case detail GET 성공 전에는 default-filled parameter form과 실행 action을 활성화하지 않는다.
- [ ] template detail `requestPayload.parameters` 전체를 편집 초기값으로 사용하고 이름이나 기본값을 하드코딩하지 않는다.
- [ ] 빈 양식 UX가 필요할 때만 dictionary `requestPayload.parameters`의 전체 `value:null` 골격을 사용한다.
- [ ] `(parameterName, occurrence)`를 row identity로 사용하며 `inputName`을 PUT body에 넣지 않는다.
- [ ] `inputTemplate` select에 7개 case와 `alloyType` family grouping이 있다.
- [ ] parameter `value`를 `string|null`로 유지하고 `null`과 빈 문자열을 구분한다.
- [ ] PUT 저장 payload가 `alloyType`, `inputTemplate`, optional nullable `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters[]` exact shape다.
- [ ] `elements`, `composition`, `phases`, 구 typed field를 신규 PUT/job payload에 넣지 않는다.
- [ ] PUT 저장 응답의 `parameters.contract="lab_parameter_dictionary_v1"`를 확인하고, 상세 조회에서 가져온 두 version과 value를 편집 state에 복원한다.
- [ ] runtime literal에 숫자/boolean/원소/phase alias 자동 변환을 적용하지 않는다.
- [ ] dictionary/template/TDB catalog `503`은 일시적인 입력 계약 조회 실패 상태로 차단하고 임의 fallback case, parameter, TDB 또는 기본값을 만들지 않는다.
- [ ] preview를 dictionary version, 선택적 template version과 `parameters[]`가 포함된 `lab-simulation-request.json`으로 표시한다.
- [ ] TDB select는 catalog의 exact 파일명 전체를 사용하며 template/family로 임의 제한하지 않는다.
- [ ] job create에 required `title`, optional `description`, required `autoVisualization`, 선택적 `mpiNodes`와 선택적 nullable `tdbFile`만 보낸다.
- [ ] 과거 실행 목록은 `page`·`pageSize`로 페이지 처리하고 optional `title` 검색을 전달하며, 빈 legacy 제목은 응답의 Job UUID 표시를 그대로 사용한다.
- [ ] Job 이름 변경은 `PATCH /jobs/{jobId}`에 비어 있지 않은 `title`만 보내고 성공 응답으로 목록 state를 갱신한다.
- [ ] 미리보기의 Job 제목·설명과 input 원문, 재사용 payload를 구분해 표시한다.
- [ ] 새 세션 불러오기는 `sourceJobId`를 사용하며 `unmappedInputNames` 충돌을 사용자에게 안내한다.
- [ ] 수동 job의 `warnings=[]`, `expectedProcessCount=null`을 정상 응답으로 처리한다.
- [ ] Job monitor open 직후 subscribe를 보낸다.
- [ ] server ping에 pong을 보낸다.
- [ ] monitor는 backend `jobId`/`simulationId`와 type별 allowlist만 읽고 Lab ID를 state에 저장하지 않는다.
- [ ] terminal 상태와 cancel 진행 상태를 구분한다.
- [ ] terminal job을 stale non-terminal polling 결과로 화면상 회귀시키지 않고, 서로 다른 최신 terminal 상태와 MPI 보강은 sync 응답대로 반영한다.
- [ ] cancel `502`에서 낙관적 terminal 전이를 하지 않고 기존 상태를 유지한다.
- [ ] timestep label을 files `items[].timestep`에서 읽는다.
- [ ] content 응답에서 `user_uuid`/Lab `simulation_id`를 기대하지 않는다.
- [ ] 결과 summary에서 `appDirectory`를 기대하지 않고 `totalFiles`를 출력 통계 합계로 취급한다.
- [ ] `closing`/`closed`/`failed` 시각화 action을 비활성화하고 nullable `websocketUrl`, `errorMessage`를 처리한다.
- [ ] field/timestep/colormap/view/preset 생략과 explicit null의 의미를 구분한다.
- [ ] Trame proxy JSON 응답은 명세의 snake_case를 사용하고 도메인 DTO camelCase와 혼용하지 않는다.
- [ ] export 응답에서 private session/user/simulation/environment 필드를 기대하지 않는다.
- [ ] export status/cancel/manifest `502`에서 마지막 정상 DTO를 유지하고 malformed payload를 부분 렌더링하지 않는다.
- [ ] manifest `request`를 신뢰해 임의 key를 사용하지 않고 최초 export type별 공개 필드만 읽는다.
- [ ] 개별 export 파일 경로는 manifest `files[].relative_path`를 그대로 사용하고 임의 경로를 만들지 않는다.
- [ ] export 다운로드 `502`를 파일로 저장하지 않고 MIME/크기/checksum 검증 실패로 안내한다.
- [ ] 422 invalidFields를 form control에 연결하고 502와 구분한다.
- [ ] create timeout을 자동 재전송하지 않는다.
- [ ] Lab URL과 API key가 browser bundle, local storage, Inspector에 없다.
