# 품질 평가의 평형·Scheil 참조 계산

FE 1.17.0. 기존 API의 결과·세션·실행 입력·TDB 조회 및 품질 평가 저장 계약을 재사용한다. API Server와 Lab의 endpoint/DB는 변경하지 않는다.

## POST /api/phase-calculator/quality-reference

Next Node route이며 Vercel에서는 기존 Python `/api/phase_calculator`로 전달한다. 자체 인증은 기존 가능한 상 계산과 같이 없다. 이 endpoint는 서버의 개인 자료·파일을 조회하지 않고 전달받은 내용만 계산한다. 브라우저는 먼저 기존 Bearer 인증 API로 본인 세션→실험→결과→실행 연결, 실제 `AA_PFM_input.TXT`와 실행 스냅샷의 `tdbFile`을 확인한다. 편집 중인 입력이나 현재 사전의 projection으로 대체하지 않는다.

본문 JSON은 다음 필드가 모두 필요하다.

| 필드 | 형식 | 의미 |
| --- | --- | --- |
| mode | literal `quality_reference` | 평형과 Scheil을 함께 실행 |
| database | string | 실행 스냅샷에 저장된 TDB basename |
| database_content | string | 해당 TDB preview 원문, UTF-8 최대 384 KiB |
| phase_catalog | string[] | 같은 TDB capabilities의 상 이름 전체 |
| solver_input | string | 실제 실행 입력, UTF-8 최대 128 KiB |

전체 요청은 UTF-8 512 KiB 이하이며 각 한도와 JSON overhead를 합쳐 적용한다. 본문/쿼리로 서버 파일 경로나 URL을 받지 않는다. NABT, AB1…ABn, WF2…WFn을 엄격히 읽고 solver 질량분율을 wt%로 환산한다. 중복 assignment·누락·모호한 조성·비양수 용질 조성은 추정하지 않고 거절한다. BB/CC/NN의 solver 원소 표기는 B/C/N으로 연결한다. 현재 지원은 2~8개의 양수 조성 원소다.

선택한 TDB의 **현재 원문**으로 별도 참조 계산을 수행한다. 실행 당시 TDB 원문과 같다는 보장은 하지 않는다. 기존 가능한 상 계산처럼 300~3000 °C/25 °C scan을 후보 상 모델의 공통 유효 구간에 제한한다. 압력은 참조 기본값 101325 Pa다. Scheil은 그 범위의 최고 온도에서 단일 LIQUID를 먼저 확인하고 초기 ΔT=5 K, 적응형 step, 액상 정지 기준 0.0001로 계산한다. 모델 온도 외삽은 끈다. PyCalphad 0.11.2와 `scheil==0.2.0`을 고정한다.

200 응답:

| 필드 | 형식 | 의미 |
| --- | --- | --- |
| engine | literal `pycalphad+scheil` | 수행한 계산 |
| database | string | 요청 TDB 이름 |
| inputSha256 / tdbSha256 | string, hex 64 | 전달 원문 각각의 UTF-8 SHA-256 |
| compositionBasis | literal `weight_percent` | 조성 기준 |
| compositionPercent | object, 원소→finite number | solvent balance를 포함한 wt% |
| equilibriumPhases | string[] | scan에서 실제 계산된 안정 상의 TDB 이름 |
| temperatureRange | object | 기존 가능한 상 응답의 `temperature_range`와 동일한 전체 필드 |
| databaseRepairs | string[] | 기존 TDB reader가 적용한 명시적 구문 보정 |
| scheil | object | 아래 경로 결과 |

`temperatureRange`의 필드는 `requested_minimum_c`, `requested_maximum_c`, `calculated_minimum_c`, `calculated_maximum_c`, `step_c`(finite number), `tdb_valid_minimum_c`, `tdb_valid_maximum_c_exclusive`(number/null), `limited_by_tdb`(boolean)다.

`scheil` 필드:

| 필드 | 형식 | 의미 |
| --- | --- | --- |
| converged | boolean | 라이브러리의 액상 정지 기준 충족 여부 |
| reason | optional literal `SCHEIL_STOP_NOT_CONVERGED` | 미수렴 시 필수 |
| adaptive | literal true | 실제 step은 적응형으로 줄어들 수 있음 |
| stepK | literal 5.0 | 초기 온도 step |
| liquidStopFraction | literal 0.0001 | 액상 정지 기준 |
| phaseDetectionFraction | literal 0.000001 | 누적 고상 출현 판독 threshold |
| startTemperatureK / endTemperatureK | finite number | 기록된 경로 양끝 |
| expectedPhases | string[] | 수렴 시 LIQUID와 생성된 고상의 원문 이름, 최대 8개. 미수렴 시 `[]` |
| phaseOrder | string[] / null | 순차 출현을 입증한 경우만 엄격한 순서. 동시 출현·미수렴은 null |
| onsetGroups | `{temperatureK:number, phases:string[]}[]` | 동일 온도 단계의 출현 상 그룹. 미수렴 시 `[]` |

Scheil 라이브러리는 정지 기준 미충족 후 마지막 고상량을 구성할 수도 있으므로 마지막 고상분율 1만 보고 수렴으로 바꾸지 않는다. 미수렴이면 A2/A4 자동 목표를 비워 두고 나머지 수동 목표의 평가를 계속한다. 평형 상 목록을 Scheil의 미수렴 결과 대신 자동 목표로 사용하지 않는다. 같은 단계의 여러 상에도 임의 순서를 주지 않는다.

브라우저는 입력·TDB 원문 지문, 응답 식별자, 수렴·순서·step과 조성 단위를 검증한다. A2는 수렴한 Scheil 예상 상, A4는 유일한 순서가 있는 경우만 기존 `criteria.expected_phases`/`criteria.phase_order`로 전달한다. 응답과 지문은 열린 평가창에서 보여 주며 별도 열역학 원문을 기존 평가 이력에 저장하는 새 API는 추가하지 않는다. 서버 이력에는 기존 계약의 확정 목표와 원본 결과 판정이 보존된다. 참조 계산은 PFM의 물리적 정상 여부를 보증하지 않는다.

오류는 `{error:{code,message}}`다. 잘못된 JSON/입력/단일 액상 미확인은 400, 큰 본문은 413, 실행 환경 부재는 503, 로컬 child timeout은 504, 출력 제한·JSON 손상은 502다. 로컬 child는 120초/출력 2 MiB 제한, Vercel 함수는 기존 60초 제한을 적용한다. 오류 시 자동 목표로 평가 POST를 보내지 않는다. 서버 timeout 후 브라우저에서 임의 재시도하지 않는다. 수동 목표 모드는 별도로 사용할 수 있다.

공식 계약: [Scheil API](https://scheil.readthedocs.io/en/stable/api/scheil.html), [Scheil 프로젝트](https://github.com/pycalphad/scheil). 공개 라이브러리의 가정은 액상 완전 혼합, 고액 계면 국소 평형, 고상 확산 없음이다.
