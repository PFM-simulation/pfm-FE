# integrated_data.csv timestep 범위 다운로드 API 수정 제안서

- 수신 대상: PFM API 서버 및 Lab 서버 개발 담당자
- 작성일: 2026-09-11
- 상태: **최초 제안 보존본**. 2026-09-12 PFM 계약 확정 및 FE 연동 반영. 실제 동작은 [확정 연동 계약](integrated-data.md)을 따른다. 아래 본문은 당시 제안이며 현재 명세로 사용하지 않는다.
- 관련 기능: [시각화 우측 사이드바 범위 다운로드 계획](../architecture/sidebar-download-plan.md)
- 현재 계약 기준: [backend 참고 명세](../../.codex/ref_docs/specification.md)의 `GET /api/v1/jobs/{jobId}/integrated-data/download`

## 1. 요청 요약

시각화 탭의 우측 사이드바에서 사용자가 `시작 timestep`과 `종료 timestep`을 선택해 `integrated_data.csv`의 해당 범위를 다운로드할 수 있도록 API 확장을 요청합니다. Desktop과 반응형 Mobile UI에서 같은 기능을 제공합니다.

다음 세 가지를 요청합니다.

1. 실제 CSV 헤더와 timestep 값의 의미를 API 명세에 명시해 주세요.
2. CSV 전체를 받지 않고 실제 timestep 목록을 조회하는 API를 제공해 주세요.
3. 기존 다운로드 API에 양 끝을 포함하는 timestep 범위 필터와 목록/다운로드 간 snapshot 일관성을 지원해 주세요.

기존 query 없는 전체 다운로드는 그대로 유지하는 하위 호환 확장안입니다. 아래 경로·필드·오류 코드·제한값은 제안이며 현재 지원되는 API로 간주하지 않습니다.

## 2. 현재 계약과 문제

현재 API는 다음과 같습니다.

```http
GET /api/v1/jobs/{jobId}/integrated-data/download
Authorization: Bearer <accessToken>
```

응답은 Lab의 `outputs/integrated_data.csv`를 마지막 완성 행까지 고정한 CSV binary입니다. Query/body가 없고 파일명은 `integrated_data.csv`입니다. 원본 열 순서·숫자 정밀도·BOM·줄바꿈을 보존하며 실행 중이거나 Result가 아직 없어도 요청할 수 있습니다.

현재 명세에는 다음 정보가 없습니다.

- 정확한 timestep 열 이름, 자료형, 값의 의미.
- 해당 값과 VTK output timestep label의 대응 관계.
- 실제 timestep 목록과 시작·종료 범위 query.

현재 계약만 사용하면 프론트는 드롭다운 목록을 만들기 위해서도 CSV 전체를 다운로드하고 파싱해야 합니다. 사용자가 작은 범위를 선택해도 전체 네트워크 전송과 브라우저 메모리 비용이 발생합니다. 모바일에서 이 비용이 크며, 파일 전체 크기 제한 때문에 범위 다운로드까지 불가능해질 수 있습니다.

또한 파일 행 번호·solver step·VTK output label·물리시간을 임의로 같은 값으로 해석할 수 없습니다. 예를 들어 실제 label이 `10000, 20000, 50000`이라면 화면의 세 번째 항목은 label `50000`이며 요청값 `2` 또는 `3`이 아닙니다.

## 3. 우선 확정이 필요한 CSV 데이터 계약

실제 파일의 **원본 헤더와 연속된 완성 record 3~5개**를 예제로 제공하고 다음 항목을 문서화해 주세요. 아래 항목은 아직 확인된 사실이 아닙니다.

| 확인 항목 | 명세에 필요한 내용 |
| --- | --- |
| timestep 열 | 정확한 헤더 문자열, 대소문자/공백, 타입, null 허용 여부 |
| 값의 의미 | solver step인지 실제 output label인지, 시작값·간격·비연속 값 허용 여부 |
| VTK 관계 | VTK field files의 `items[].timestep`과 같은 label인지. 다르다면 대응 근거와 지원 범위 |
| 물리시간 | 해당 열이 있으면 정확한 헤더, 타입, 단위, timestep과의 관계 |
| 중복 timestep | 동일 timestep의 여러 record가 가능한지와 각 record의 의미 |
| 정렬/재시작 | 기록 순서, solver 재시작으로 값이 감소하거나 중복될 때의 처리 |
| CSV 형식 | charset, BOM, 구분자, quoting/escape, 개행, 마지막 미완성 record 처리 |
| 다른 데이터 열 | 실제 컬럼명, 수치 의미·단위, optional/null 및 case별 동적 컬럼 규칙 |

CSV에 물리시간만 존재한다면 timestep 열이 있다고 가정하지 않고, backend에서 실제 timestep을 확인할 수 있는 대응 방안을 먼저 제시해 주세요. 프론트는 `time`, `step`, `timestep`이라는 이름을 추측하거나 임의 배율로 변환하지 않습니다.

## 4. 제안 A: timestep 목록 API 추가

```http
GET /api/v1/jobs/{jobId}/integrated-data/timesteps
Authorization: Bearer <accessToken>
```

역할: 접근 가능한 CSV의 완성 snapshot을 식별하고, 두 드롭다운에 사용할 **정렬·중복 제거된 실제 timestep 목록**과 그 의미를 반환합니다. CSV 본문은 반환하지 않습니다.

인증과 권한은 기존 다운로드와 동일하게 Job 소유자 또는 관리자에게 허용합니다. `jobId`는 API 서버 Job UUID이며, Lab namespace는 저장된 소유자 정보로 결정합니다. Request body는 없습니다.

### Query 제안

| Field | Type | 필수 | null 허용 | 기본값 / 의미 |
| --- | --- | --- | --- | --- |
| `limit` | integer | 아니오 | 아니오 | 기본 500, 1~1000. 페이지 크기 제안값 |
| `snapshotId` | string | 조건부 | 아니오 | 최초 생략 시 최신 완성 snapshot 확보. 이후 페이지에서는 응답받은 값을 그대로 사용 |
| `cursor` | string | 아니오 | 아니오 | 이전 응답의 `nextCursor`. 지정하면 `snapshotId`도 필수. 생략하면 첫 페이지 |

Cursor는 Job/snapshot에 귀속하며 다른 Job 또는 snapshot의 cursor를 재사용하면 거절합니다. `snapshotId`만 지정하면 같은 snapshot의 첫 페이지를 다시 조회할 수 있습니다. 페이지 크기는 backend 처리 예산에 맞춰 조정할 수 있습니다.

### 성공 응답 예시

아래 데이터는 **제안 shape를 설명하는 예시**입니다. `timestepColumn.name`의 실제 이름과 `meaning`은 3절의 계약 확인 후 확정해야 합니다.

```json
{
  "jobId": "11111111-1111-4111-8111-111111111111",
  "filename": "integrated_data.csv",
  "snapshotId": "opaque-snapshot-token",
  "snapshotExpiresAt": "2026-09-11T12:10:00+09:00",
  "timestepColumn": {
    "name": "<실제 timestep 헤더>",
    "valueType": "integer",
    "meaning": "solver-step"
  },
  "vtkTimestepRelation": "unverified",
  "totalTimesteps": 3,
  "minTimestep": 10000,
  "maxTimestep": 50000,
  "timesteps": [10000, 20000, 50000],
  "nextCursor": null
}
```

| Response field | Type | 필수 | null 허용 | 의미 / enum |
| --- | --- | --- | --- | --- |
| `jobId` | string(UUID) | 예 | 아니오 | 요청한 API 서버 Job |
| `filename` | string | 예 | 아니오 | `integrated_data.csv` |
| `snapshotId` | string | 예 | 아니오 | 불투명한 snapshot 식별자. 클라이언트가 해석하거나 생성하지 않음 |
| `snapshotExpiresAt` | string(datetime) | 예 | 아니오 | snapshot 사용 기한. 프로젝트 시간 규칙에 따라 offset 포함 |
| `timestepColumn` | object | 예 | 아니오 | 실제 CSV timestep 계약 |
| `timestepColumn.name` | string | 예 | 아니오 | 실제 CSV 헤더의 정확한 이름 |
| `timestepColumn.valueType` | string enum | 예 | 아니오 | 제안 계약은 `integer`. 실제 원본이 다르면 계약 재검토 필요 |
| `timestepColumn.meaning` | string enum | 예 | 아니오 | `solver-step` 또는 `output-label`. 행 번호나 물리시간을 대신 넣지 않음 |
| `vtkTimestepRelation` | string enum | 예 | 아니오 | `same-label`, `different-label`, `unverified`. 동일성이 확인된 경우에만 `same-label` |
| `totalTimesteps` | integer | 예 | 아니오 | snapshot 전체의 서로 다른 timestep 개수. CSV record 개수와 다를 수 있음 |
| `minTimestep` | integer | 예 | 예 | 전체 목록 최솟값. 비어 있으면 null |
| `maxTimestep` | integer | 예 | 예 | 전체 목록 최댓값. 비어 있으면 null |
| `timesteps` | integer[] | 예 | 아니오 | 현재 페이지의 오름차순 unique label. 없으면 빈 배열 |
| `nextCursor` | string | 예 | 예 | 다음 페이지 cursor. 마지막이면 null |

정수 label은 프론트에서 정확하게 표현할 수 있는 범위를 계약으로 확인해야 합니다. `Number.MAX_SAFE_INTEGER`를 초과할 수 있다면 배포 전에 목록과 범위 query 모두 십진 문자열 기반으로 통일하는 수정이 필요합니다.

완성 헤더만 있고 데이터가 없으면 `200`, `totalTimesteps=0`, `timesteps=[]`, min/max/nextCursor=null을 제안합니다. 헤더조차 완성되지 않은 경우는 기존 `INTEGRATED_DATA_NOT_READY` 정책을 따릅니다. 성공 응답은 `application/json`, `Cache-Control: private, no-store`로 제공합니다.

## 5. 제안 B: 기존 다운로드 API에 범위 query 추가

```http
GET /api/v1/jobs/{jobId}/integrated-data/download?fromTimestep=10000&toTimestep=50000&snapshotId=opaque-snapshot-token
Authorization: Bearer <accessToken>
```

인증·Path·body 없음 규칙은 기존과 같습니다.

| Query field | Type | 필수 | null 허용 | 의미 |
| --- | --- | --- | --- | --- |
| `fromTimestep` | integer | 범위 요청 시 예 | 아니오 | 시작 실제 timestep. 포함 경계 |
| `toTimestep` | integer | 범위 요청 시 예 | 아니오 | 종료 실제 timestep. 포함 경계 |
| `snapshotId` | string | 범위 요청 시 예 | 아니오 | 목록 API가 반환한 snapshot 식별자 |

### 범위 규칙과 호환성

- Query를 모두 생략하면 현재처럼 최신 전체 snapshot을 다운로드합니다.
- `snapshotId`만 지정하면 그 snapshot 전체를 다운로드합니다.
- 범위를 사용하면 시작·종료·snapshotId 세 값이 모두 있어야 합니다. 한쪽 경계만 지정하는 의미를 임의로 추가하지 않습니다.
- 양 경계는 해당 snapshot의 목록에 존재해야 하며 `fromTimestep <= toTimestep`이어야 합니다.
- 두 값이 같으면 그 timestep에 속한 모든 record를 반환합니다.
- 조건은 `fromTimestep <= row.timestep <= toTimestep`입니다. 양 끝과 범위 안의 모든 실제 timestep을 포함합니다.
- 목록이 `[10000, 20000, 50000]`인 경우 `10000~50000` 요청은 세 timestep의 record를 반환합니다. 사이의 없는 label을 생성하지 않습니다.
- 동일 timestep의 여러 record는 모두 포함하고 원본 파일 순서를 보존합니다. 정렬은 목록 API에만 적용하고 다운로드 CSV를 재정렬하지 않습니다.
- 새 데이터가 추가되더라도 요청 snapshot 밖의 record는 포함하지 않습니다.

### 성공 응답과 파일 보존

- Status: `200 OK`. 행 필터링된 별도 attachment이며 HTTP byte-range 요청이 아니므로 `206`을 사용하지 않습니다.
- `Content-Type`: 원본 charset을 보존한 `text/csv`.
- `Content-Disposition`: 전체는 기존 `integrated_data.csv`, 부분 범위는 `integrated_data_{fromTimestep}_{toTimestep}.csv`.
- `Content-Length`: 원본 전체 길이가 아닌 **실제 반환하는 CSV bytes 길이**. 먼저 선택 record 범위/길이를 계산한 뒤 streaming하는 방식을 제안합니다.
- `Cache-Control: private, no-store`.
- `X-Integrated-Data-Snapshot`: 실제 사용한 snapshotId. 신규 응답 헤더 제안이며 `Content-Disposition`과 함께 CORS expose 대상에 추가합니다.
- 기존 인증 token 갱신 헤더 정책은 유지합니다.
- 원본 헤더, BOM, 열 순서, 숫자 문자열의 정밀도, 인용부호·개행 형식을 보존합니다. 숫자로 파싱 후 다시 CSV 문자열로 직렬화하지 않습니다.
- 마지막 미완성 record는 snapshot에 포함하지 않습니다. 따옴표 안 개행을 단순 줄 분리로 오인하지 않습니다.
- 실제 전체 timestep을 포함하는 범위 요청은 원본 전체 다운로드와 같은 record 집합을 보존해야 합니다.

## 6. snapshot 일관성과 서버 처리 요청

목록을 읽은 시점과 저장 버튼을 누른 시점 사이에 시뮬레이션이 계속 실행될 수 있으므로 동일 snapshot을 기준으로 선택·다운로드해야 합니다.

1. Snapshot은 Job/소유자, 파일 identity, 스키마와 마지막 완성 record 경계를 식별해야 합니다. 식별자는 권한을 대신하지 않으며 매 요청마다 접근 권한을 검사합니다.
2. Append 이후에도 원래 완성 prefix를 그대로 읽을 수 있으면 같은 snapshot을 사용할 수 있습니다. 파일 교체·truncate·기존 내용 변경으로 같은 bytes를 보장할 수 없으면 명시적인 `409`를 반환합니다.
3. 목록 pagination과 다운로드는 같은 snapshot을 사용합니다. 만료/변경된 snapshot을 자동으로 최신 파일로 치환하지 않습니다.
4. TTL과 서버별 snapshot/동시 작업 예산을 명세에 기재해 주세요. 초기 TTL은 **10분을 협의안**으로 제안합니다. 유효기간 안에 시작한 전송은 파일 자원을 확보해 전송 중 TTL 경과만으로 끊지 않습니다.
5. API 서버는 기존 전용 client/adapter와 streaming 경계를 유지합니다. CSV 해석·인덱싱·범위 추출은 파일을 소유하는 Lab 계층에서 처리하는 방식을 권장합니다. 범위 필터를 API 서버의 전체 파일 메모리/디스크 적재로 구현하지 않도록 요청합니다.
6. 원본 전체 크기 제한과 범위 결과 크기 제한, snapshot 스캔 시간/용량 제한을 구별해 주세요. 큰 원본의 작은 범위도 원본 전체 제한 때문에 항상 거절되지 않도록 처리 가능 범위를 명시해 주세요.
7. 읽기 재시도는 응답 본문 전송 전까지만 적용하고 전송 중에는 이어 붙여 재시도하지 않습니다. 중간 실패는 stream 실패로 전달하며, 클라이언트 취소 시 upstream 응답·파일 자원도 정리합니다.
8. 기존 실행 상태·Result 유무와 무관한 접근 정책을 유지합니다. 관리자도 Job 소유자의 Lab namespace로 조회하며 새로운 파일 경로·Lab 사용자 ID 입력은 추가하지 않습니다.

기존 Lab 내부 경로를 공개 요청에 노출하지 않습니다. Lab 쪽 목록/범위 계약이 확정되면 PFM API 전용 adapter에서 public DTO로 변환하고 관련 문서를 함께 갱신해 주세요.

## 7. 오류 응답 제안

기존 401/403 인증·권한, 404 Job/파일 없음, `LAB_JOB_NOT_READY`, `INTEGRATED_DATA_NOT_READY`, `INTEGRATED_DATA_TOO_LARGE`, upstream 502/503 오류 계약을 유지합니다. 목록 API도 동일한 인증/파일 오류 정책을 사용합니다. 추가 조건은 아래와 같습니다.

| Status | 제안 error code | message | 발생 조건 / 프론트 처리 |
| --- | --- | --- | --- |
| 422 | `VALIDATION_ERROR` 또는 기존 request validation 응답 | 프레임워크의 필드별 검증 메시지 | 정수가 아닌 범위, 잘못된 limit, 필수 query 조합 누락 등. 기존 Pydantic `detail` 형식과 서비스 오류 envelope를 구별 |
| 422 | `INTEGRATED_DATA_RANGE_INVALID` | 선택한 timestep 범위가 올바르지 않습니다. | 시작>종료 또는 경계가 snapshot 목록에 없음. 범위 재선택 |
| 422 | `INTEGRATED_DATA_CURSOR_INVALID` | timestep 목록의 조회 위치가 올바르지 않습니다. | cursor 형식 오류 또는 요청 snapshot과 불일치. 첫 페이지 재조회 |
| 409 | `INTEGRATED_DATA_SNAPSHOT_EXPIRED` | 다운로드 목록의 유효기간이 지났습니다. 목록을 다시 불러와 주세요. | 만료되거나 이미 회수된 snapshot. 목록 재조회 후 사용자 선택 재검증 |
| 409 | `INTEGRATED_DATA_SNAPSHOT_CHANGED` | 원본 파일이 변경되었습니다. 목록을 다시 불러와 주세요. | 파일 교체/내용 변경으로 원래 snapshot 보장 불가. 최신 데이터로 조용히 대체하지 않음 |
| 502 | `INTEGRATED_DATA_SCHEMA_INVALID` | 통합 CSV의 timestep 형식을 확인할 수 없습니다. | 확정된 timestep 스키마와 실제 파일이 불일치. `details.retryable=false`, 파일 계약 점검 |

서비스 예외는 기존 `{"error":{"code":"...","message":"...","details":{}}}` envelope를 따릅니다. snapshot 식별자·cursor로 다른 Job의 자료에 접근하는 요청은 권한 우회를 허용하지 않으며 기존 접근 거절 정책을 적용합니다. stream 시작 이후 오류는 JSON으로 변환할 수 없으므로 정상 파일로 완료되지 않도록 연결 실패를 유지합니다.

## 8. 프론트 연동 순서

1. 사용자가 시각화 우측 사이드바에서 Integrated data 다운로드를 선택합니다.
2. 목록 API로 실제 label과 snapshot을 확보합니다. 필요하면 같은 snapshot으로 다음 페이지를 조회합니다.
3. 시작·종료 드롭다운에 순서와 실제 label을 함께 표시합니다. 두 드롭다운은 모바일에서 1열로 배치합니다.
4. 사용자가 확정한 경계와 snapshotId로 범위 다운로드 API를 호출합니다.
5. 반환된 CSV를 다시 수치 파싱/변환하지 않고 파일로 저장합니다. 취소·stream 실패·409·413 등의 상태를 구분합니다.

이 흐름으로 전체 CSV를 받아야만 드롭다운을 만들 수 있는 현재 문제를 해결합니다. 다른 사이드바 분석의 CSV/JSON 생성과 이번 서버 원본 CSV의 범위 추출은 각각의 데이터 소유 경계를 유지합니다.

## 9. 완료 기준과 요청 산출물

### 수용 테스트

- Query 없는 기존 전체 다운로드의 파일명·본문·권한·상태 정책이 유지된다.
- 실제 timestep 헤더와 solver/VTK 의미를 명세와 실제 파일 예제로 검증할 수 있다.
- `[10000, 20000, 50000]`의 목록과 `20000~50000`, `20000~20000` 범위가 정확하다. 중복 timestep record도 빠짐없이 포함된다.
- 헤더만 있는 파일, 없는 파일, 미완성 tail, 잘못된 범위, CSV 스키마 불일치를 구별한다.
- BOM/CRLF, quoted comma/newline, 고정밀·지수 표기 숫자를 원본과 byte 수준으로 대조한다.
- 실행 중 append와 목록 pagination에도 같은 snapshot이 유지되고, 교체·truncate·만료는 정해진 오류로 처리된다.
- Job 소유자/관리자/비소유자, Result 생성 전, 실행 중 상태에서 권한·사용 가능 여부가 기존과 일치한다.
- 큰 파일, 작은 선택 범위, 동시 요청, stream 취소/오류에서 서버 메모리와 파일 자원이 관리된다.
- 반환 범위의 Content-Length, Content-Disposition, snapshot 헤더와 CORS 노출을 검증한다.

### 백엔드에 요청하는 회신/산출물

1. 실제 CSV 헤더·샘플과 timestep/물리시간/VTK 관계의 확정 설명.
2. 목록 API와 범위 query의 수용 여부 및 최종 path/DTO/오류 계약. 대안을 제시할 경우에도 전체 CSV 선다운로드 없이 목록·범위를 선택할 수 있어야 합니다.
3. Snapshot 유효기간, 목록 페이지 크기, 파일/범위 크기 및 처리 시간·동시성 제한.
4. 기존 무쿼리 다운로드의 회귀 테스트와 신규 목록/범위 테스트 결과.
5. PFM API 및 Lab 연동 명세 업데이트와 프론트가 검증할 수 있는 테스트 Job/파일.

권장 진행 순서는 **CSV 의미 확정 → Lab 목록/범위 snapshot 지원 → PFM API adapter·공개 계약 → 프론트 연동 검증**입니다. 문서 제공만으로 클라이언트 필터링을 임시 구현할 수는 있으나, 이번 제안의 목표인 전체 선다운로드 없는 모바일 범위 선택·다운로드는 목록 API와 서버 필터링이 함께 제공되어야 충족됩니다.
