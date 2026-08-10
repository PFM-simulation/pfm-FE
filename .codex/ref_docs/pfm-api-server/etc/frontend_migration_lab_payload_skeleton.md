# 프론트엔드 마이그레이션 가이드: 랩서버 재사용 payload 계약 변경 + 파라미터 스켈레톤 전환

## 문서 목적

랩서버 `input-payload` 계약 변경과 API 서버의 파라미터 baseline 전환(템플릿 기본값 → dictionary 스켈레톤)으로 프론트엔드가 수정해야 하는 항목만 모은 실행 가이드다.

정확한 endpoint schema의 단일 출처는 [`../api/specification.md`](../api/specification.md)이고, 화면 상태·WebSocket·오류 UX 전반은 [`../api/lab_runtime_frontend_development_guide.md`](../api/lab_runtime_frontend_development_guide.md)를 따른다. 이 문서는 **이번 패치에서 달라진 부분만** 다룬다.

## 요약

- 엔드포인트 URL·메서드는 **추가·삭제·변경 없음**. `endpoints.md` 목록 자체는 그대로다.
- 수정이 필요한 지점은 4곳이다.

| # | 대상 | 종류 | 위험도 |
| --- | --- | --- | --- |
| 1 | `PUT /api/v1/simulations/{simulationId}/parameters` | 스키마 동일, **저장 의미 변경** | 높음 (조용한 데이터 덮어쓰기) |
| 2 | `GET /api/v1/jobs/{jobId}/input-payload` | 응답 필드 변경 | 중간 (파싱 오류) |
| 3 | 에러 코드 추가·삭제 | 오류 UX | 중간 |
| 4 | 레거시 이관된 시뮬레이션의 값 표시 | 응답 값 변경 | 낮음 (표시만) |

---

## 1. PUT parameters — 값 병합 의미 변경

### 무엇이 바뀌었나

Request body 스키마는 그대로다. **값의 우선순위 규칙만 바뀌었다.**

| | 이전 | 이후 |
| --- | --- | --- |
| 우선순위 | `template 기본값 < 저장된 legacy 값 < 기본값과 다른 요청값` | `null < 저장된 legacy 값 < non-null 요청값` |
| "이 행은 건드리지 않음" 표현 | template detail 기본값을 그대로 복사 | **`value: null`** |

API 서버는 이제 마이그레이션 baseline으로 template detail의 기본값 배열이 아니라 `GET /api/v1/simulation-parameter-dictionary`가 내려주는 전체 `value: null` 스켈레톤을 사용한다. 따라서 "요청값이 template 기본값과 같은가"를 더 이상 비교하지 않는다.

### 왜 프론트가 깨지나

레거시 파라미터가 남아 있는 시뮬레이션에서 프론트가 지금처럼 template detail `requestPayload.parameters`를 통째로 복사해 PUT하면, **복사한 기본값이 사용자의 기존 legacy 값을 덮어쓴다.** 이전에는 "기본값과 같으니 사용자가 안 바꾼 행"으로 해석해 legacy 값을 살렸다.

예시 — 저장된 legacy 값이 `coolingRate: 10`(→ `COOLRATE = "-10"`)인 시뮬레이션에 template 기본값 `"-5"`를 그대로 복사해 보낸 경우:

```jsonc
// 요청 body의 해당 행
{ "parameterName": "Cooling rate", "occurrence": 1, "value": "-5" }
```

| | 저장 결과 |
| --- | --- |
| 이전 | `"-10"` (legacy 보존) |
| 이후 | `"-5"` (요청값이 legacy를 덮어씀) |

스키마가 동일해서 타입 검사·컴파일로 잡히지 않는다. 반드시 별도로 확인해야 한다.

### 조치

레거시 이관 대상 화면에서는 **편집 초기값을 template detail이 아니라 dictionary 스켈레톤으로 둔다.**

```jsonc
// 편집 state 초기화: GET /api/v1/simulation-parameter-dictionary
// requestPayload.parameters 를 그대로 복사 (전부 value: null)
[
  { "parameterName": "Number of alloy elements", "occurrence": 1, "value": null },
  { "parameterName": "Alloy element", "occurrence": 1, "value": null }
]
```

- 사용자가 실제로 입력한 행만 문자열 값을 채우고, 나머지는 `null`로 남긴 채 PUT한다.
- template detail은 "이 case의 기본값이 무엇인지 사용자에게 보여주기" 용도로 계속 유효하다. 다만 **화면 표시(placeholder/힌트)** 와 **전송 payload** 를 분리해야 한다.
- 텍스트 입력을 비우는 동작은 `""`가 아니라 `null`로 되돌리는 명시적 UI를 유지한다. `null`이 "선택 case 원문 값 유지"라는 의미는 이전과 동일하다.

### 영향 범위

- **신규 시뮬레이션(레거시 값 없음)**: 영향 없음. 병합할 과거 값이 없어 요청값이 그대로 저장된다.
- **이미 최신 계약(`contract: "lab_parameter_dictionary_v1"`)으로 저장된 시뮬레이션**: 영향 없음. 기존처럼 요청 snapshot 전체 교체다.
- **레거시 typed/raw 값이 남은 시뮬레이션**: 위 조치 필요.

---

## 2. GET /api/v1/jobs/{jobId}/input-payload — 응답 필드 변경

랩서버가 이 응답을 만들 때 template 파일을 더 이상 읽지 않고 current parameter dictionary 단일 계약만 사용하도록 바뀌었다.

### 응답 diff

```diff
  {
    "jobId": "job-uuid",
    "title": "냉각 속도 비교 실험",
    "description": "냉각 속도 -10 조건",
    "inputTemplate": "alsi_dendritic",
    "alloyType": "aluminum",
    "dictionaryVersion": "dddddddd...",
-   "inputTemplateVersion": "eeeeeeee...",
+   "inputTemplateVersion": null,
+   "tdbFile": "Al2022_GIGA_pycalphad.TXT",
    "parameterCount": 143,
    "requestPayload": {
      "simulationName": null,
      "alloyType": "aluminum",
      "inputTemplate": "alsi_dendritic",
-     "inputTemplateVersion": "eeeeeeee...",
+     "inputTemplateVersion": null,
+     "tdbFile": "Al2022_GIGA_pycalphad.TXT",
      "parameterDictionaryVersion": "dddddddd...",
      "parameters": [ ... ],
      "mpiNodes": []
    },
    "unmappedInputNames": []
  }
```

### 조치

| 필드 | 변경 | 프론트 조치 |
| --- | --- | --- |
| `inputTemplateVersion` | 64자리 SHA-256 → **항상 `null`** (top-level·`requestPayload` 양쪽) | non-null 전제 파싱·표시 제거. 타입을 `string \| null`로 완화 |
| `tdbFile` | 최상위·`requestPayload` 양쪽의 **신규 필수 필드** (non-null, 두 값 동일) | 재실행 시 `POST /api/v1/simulations/{simulationId}/jobs`의 `tdbFile` 기본 선택값으로 사용 |
| `inputTemplate` | string enum → **enum 보장 없는 문자열** | 7개 case 목록으로 라벨을 찾는 코드에 fallback 추가 |
| `alloyType` | `aluminum`/`ndfeb` enum → **enum 보장 없는 문자열** | 동일하게 fallback 추가 |
| `unmappedInputNames` | 정렬 보장 명시 | 변경 없음 |

`inputTemplate`/`alloyType`이 현재 승인 catalog에 없는 과거 case 이름일 수 있다. 랩서버가 원본 job에 저장된 값을 검증 없이 그대로 돌려주기 때문이다. **조회는 `200`으로 성공한다.**

---

## 3. 에러 코드 변경

에러 응답 봉투는 기존과 동일하다.

```json
{
  "error": {
    "code": "HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED",
    "message": "과거 실행의 계산 case를 현재 지원 목록에서 다시 선택해야 합니다.",
    "details": {}
  }
}
```

### 3.1 추가된 코드

#### `HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED` (409)

`POST /api/v1/simulations`에 `sourceJobId`를 지정했는데 원본 job의 계산 case가 현재 승인 catalog에 없을 때 발생한다.

```json
{
  "error": {
    "code": "HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED",
    "message": "과거 실행의 계산 case를 현재 지원 목록에서 다시 선택해야 합니다.",
    "details": {
      "inputTemplate": "retired_case_v0",
      "alloyType": "aluminum",
      "supportedInputTemplates": [
        "alfemnsi_recycle", "alsi_dendritic", "alsi_eutectic", "benchmark_5comp",
        "3d_surface_nucleation", "spot_nucleation", "surface_nucleation"
      ]
    }
  }
}
```

`/input-payload` 조회는 `200`인데 불러오기만 막히는 조합이라 안내 문구가 따로 필요하다. `details.supportedInputTemplates`로 선택 UI를 구성하고, 사용자가 case를 고른 뒤 수동 PUT 경로로 이어지게 한다.

#### `matrix_phase_context_unresolved` (422 validation reason)

`PUT .../parameters`에서 phase 집합 없이 과거 `Matrix` phase 이름만 있어 `PHn` 참조로 확정할 수 없을 때 발생한다.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "구 시뮬레이션 파라미터 마이그레이션에 실패했습니다.",
    "details": {
      "invalidFields": ["parameters.matrixPhase"],
      "validationErrors": [
        {
          "field": "parameters.matrixPhase",
          "reason": "matrix_phase_context_unresolved",
          "message": "구 Matrix를 PHn 참조로 바꾸려면 phase 집합을 함께 지정해야 합니다."
        }
      ]
    }
  }
}
```

사용자가 phase 목록(`Number of phases`, `Phase` occurrence 1..n)과 matrix phase를 함께 지정하도록 유도한다.

### 3.2 삭제된 코드 — 핸들러가 있으면 dead code

| 코드 / reason | 상태 |
| --- | --- |
| `LAB_SIMULATION_PARAMETER_CONTRACT_UNAVAILABLE` (503) | **완전 삭제.** dictionary 하나만 조회하므로 dictionary/template 사이의 version race가 존재하지 않는다 |
| `LAB_SIMULATION_INPUT_TEMPLATE_UNAVAILABLE` (503) | PUT parameters, 시뮬레이션 상세 GET, preview GET, 채팅, 실행 제출 경로에서 **삭제**. `GET /simulation-input-templates`와 `/{inputTemplate}` 두 엔드포인트에는 **그대로 존재**하므로 핸들러를 전부 지우면 안 된다 |
| reason `stale_input_template_version` | 삭제 (§3.3 참고) |
| reason `template_context_mismatch` | 삭제 |
| reason `template_dictionary_version_mismatch` | 삭제 |
| reason `missing_legacy_phase` | 삭제 |

### 3.3 `inputTemplateVersion` stale 검증 시점 이동

| | 이전 | 이후 |
| --- | --- | --- |
| 검증 주체 | API 서버가 PUT 시점에 template detail과 비교 | API 서버는 검증하지 않고 그대로 전달 |
| stale일 때 | `PUT .../parameters` → `422 stale_input_template_version` | 저장은 **성공**, 랩서버가 job 생성 시점에 `422` |
| 사용자가 보는 화면 | 파라미터 편집 화면 | **실행 제출 화면** |

오류 표면이 뒤로 밀렸다. 실행 제출 실패 처리에서 template version staleness도 원인 후보로 다뤄야 한다. 애초에 non-null `inputTemplateVersion`은 선택 precondition이므로, 확실하지 않으면 `null`로 보내는 편이 안전하다.

---

## 4. 레거시 이관된 시뮬레이션의 값 표시

스키마는 동일하고 **값만 달라진다.** 레거시 파라미터가 저장돼 있던 시뮬레이션에만 해당한다.

### 4.1 `GET /api/v1/simulations/{simulationId}`

- `parameters.parameters[].value`: legacy에 없던 항목이 이전에는 template 기본값으로 채워졌으나 이제 **`null`** 이다.
- `parameters.inputTemplateVersion`: 자동 이관 결과는 항상 **`null`** 이다.

**실행 결과는 동일하다.** `null`은 "선택 case의 값을 유지"라는 뜻이고, 랩서버가 job 생성 시 case 원문 값을 그대로 사용한다. 오히려 stale해진 template 기본값이 DB snapshot에 고정되지 않는다는 점이 이번 전환의 목적이다.

다만 화면상 빈칸이 늘어난 것처럼 보이므로, **"값 없음"과 "case 기본값 사용"을 구분해 표시할지** 결정이 필요하다. 권장은 `null` 행에 template detail의 기본값을 회색 placeholder로 보여주고 "case 기본값"이라고 라벨링하는 방식이다.

### 4.2 `GET /api/v1/simulations/{simulationId}/input-preview`

- `summary`의 `suppliedValueCount`가 감소한다. non-null 값 개수이므로 사용자 override 개수가 아니라는 점은 이전과 동일하다.
- `summary`의 `inputTemplateVersion`이 `None`으로 표기된다.
- `content` JSON에서 `input_template_version` 키가 **아예 사라진다.** null이면 payload에 포함하지 않는 기존 규칙 때문이다.

---

## 변경 없는 영역

아래는 이번 패치의 영향을 받지 않는다.

- 엔드포인트 목록 자체(추가·삭제·URL·메서드)
- `GET /api/v1/simulation-input-templates`, `GET /api/v1/simulation-input-templates/{inputTemplate}`
- `GET /api/v1/simulation-parameter-dictionary`
- `GET /api/v1/thermodynamic-databases`
- `GET /api/v1/jobs/{jobId}/input` (입력 원문 조회)
- 실행 제출·상태 조회·취소·결과 조회·파일 다운로드
- 시각화 세션·export·WebSocket monitor
- 인증·CMS·피드백 도메인 전체

---

## 프론트 체크리스트

- [ ] 레거시 이관 대상 PUT에서 template detail 기본값 통째 복사를 중단하고, 미수정 행을 `null`로 전송한다
- [ ] 파라미터 편집 초기값을 dictionary 스켈레톤(`value: null`)으로 전환하고, template detail 기본값은 표시 전용으로 분리한다
- [ ] `/input-payload`의 `inputTemplateVersion` 타입을 `string | null`로 완화한다
- [ ] `/input-payload`의 `tdbFile`을 재실행 `tdbFile` 기본 선택값으로 연결한다
- [ ] `/input-payload`의 `inputTemplate`·`alloyType`에 enum 미보장 fallback을 추가한다
- [ ] `HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED` 안내 UI와 case 재선택 흐름을 추가한다
- [ ] `matrix_phase_context_unresolved` 안내 문구를 추가한다
- [ ] `LAB_SIMULATION_PARAMETER_CONTRACT_UNAVAILABLE` 핸들러를 제거한다
- [ ] `LAB_SIMULATION_INPUT_TEMPLATE_UNAVAILABLE` 핸들러를 템플릿 목록·상세 GET 전용으로 축소한다
- [ ] 실행 제출 실패 처리에 template version staleness 원인을 추가한다
- [ ] 이관된 시뮬레이션의 `value: null` 표시 정책을 결정한다
