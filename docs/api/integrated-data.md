# Integrated CSV 프론트 연동 계약

## CSV-INTERVAL-v1 (2026-09-21 복구)

사용자가 서버 지원을 확인했으며 FE는 범위 GET에 optional `timestepInterval`을 전달한다.
명시적 값은 null·bool·문자열·소수가 아닌 1..2147483647 정수이며 snapshotId와 양 경계가
필수다(명시적 1도 동일). 생략 시 기존 전체/범위 요청을 유지한다. 목록 API는 변경하지 않는다.
선택은 `from <= t <= to && (t - from) % interval === 0`이며 양 경계는 실제 목록에 있어야 한다.
종료값이 간격에 맞지 않으면 제외하고 누락 label은 보간하지 않는다. 동일 경계는 하나를 선택한다.
예: `[1,3,11,21,31,36]`의 1..36/10은 `[1,11,21,31]`, 3..31/10은 `[3]`이다.

간격 >1의 기대 파일명은 `integrated_data_{from}_{to}_interval_{interval}.csv`, 생략/1은
기존 파일명이다. Blob과 순차 writer 모두 `consumeIntegratedData`의 정수·조합·파일명·snapshot
검증을 공유한다. 원본 CSV를 FE에서 파싱하거나 다시 직렬화하지 않으며 실패 시 전체 다운로드로
대체하지 않는다. 프록시는 원래 query를 보존하므로 별도 선택 로직을 추가하지 않는다.

PC·모바일 UI는 빌드 환경변수 `NEXT_PUBLIC_CSV_TIMESTEP_INTERVAL_ENABLED=true`일 때 표시한다.
미설정/다른 값은 숨기고 query도 생략한다. 활성 상태는 기본 1을 명시적으로 전송한다.
Vercel 설정은 이전 작업에서 true로 저장했으나 이 복구 코드의 배포 완료를 의미하지 않는다.
서버 지원 확인은 사용자 제공 정보이며 이번 복구에서 API→Lab 통합 QA를 실행하지 않았다.

2026-09-17 서버 dev 문서 대조에서도 두 공개 endpoint와 snapshot/범위 계약을 확인했다.
[서버 재구현 기록](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/architecture/integrated_data_range_implementation.md)의
`http.client`/AnyIO, 최대 64 KiB 청크와 연결 자원 정리는 서버 구현이다. FE의 브라우저 수신
예산·proxy 정책과 구분하며 서버 문서의 테스트/배포 이력을 이번 FE 검증 결과로 사용하지 않는다.

2026-09-12에 반영된 [PFM 참고 명세](../../.codex/ref_docs/specification.md)의 Git 변경사항을 기준으로 구현했다. 계약 owner는 PFM API 서버이며, FE는 `lib/api/integratedData.ts` → `lib/api/downloadTransport.ts` → `authFetch` → same-origin proxy를 사용한다. 브라우저에서 Lab API key나 Lab namespace를 구성하지 않는다.

## 목록: GET /api/v1/jobs/{jobId}/integrated-data/timesteps

- 인증: PFM JWT. 소유자/관리자 권한 검사는 PFM 서버가 수행한다.
- Path: `jobId` string, 필수/non-null, API 서버 Job UUID.
- Body: 없음. 성공: `200 application/json`, `Cache-Control: private, no-store`.
- Query는 camelCase로만 URL 인코딩한다. `NNNN`은 solver step이며 VTK 출력 번호·물리시간·목록 순번과 혼용하지 않는다.

| Query | Type | 필수 / null | 의미 |
| --- | --- | --- | --- |
| `limit` | integer 1..1000 | 선택 / 불가 | 서버 기본 500, FE 순회 1000 |
| `snapshotId` | string | 선택 / 불가 | 최초 생략, 후속 페이지는 최초 응답 ID |
| `cursor` | string | 선택 / 불가 | 이전 nextCursor. 지정 시 snapshotId 필수 |

Token은 1..1024개의 printable ASCII `!`..`~`이며 공백/제어문자/빈 문자열을 허용하지 않는다.

모든 성공 응답 필드는 필수다.

| Response field | Type | null | 의미 |
| --- | --- | --- | --- |
| `jobId` | string | 불가 | 요청 Job과 일치 |
| `filename` | literal string | 불가 | `integrated_data.csv` |
| `snapshotId` | opaque string | 불가 | 지정했다면 요청 ID와 일치 |
| `snapshotExpiresAt` | datetime string | 불가 | offset 포함. Lab 발행 후 고정 600초 |
| `timestepColumn` | object | 불가 | name/valueType/meaning의 고정 metadata |
| `timestepColumn.name` | literal string | 불가 | `NNNN` |
| `timestepColumn.valueType` | literal string | 불가 | `integer` |
| `timestepColumn.meaning` | literal string | 불가 | `solver-step` |
| `vtkTimestepRelation` | enum string | 불가 | `same-label`, `different-label`, `unverified` |
| `totalTimesteps` | integer ≥0 | 불가 | 전체 unique step 수 |
| `minTimestep`, `maxTimestep` | integer 0..2147483647 | 허용 | 빈 목록이면 null |
| `timesteps` | integer[] | 불가 | 현재 페이지의 unique 오름차순 step |
| `nextCursor` | string | 허용 | 마지막 페이지면 null |

FE는 JSON 최대 256 KiB와 타입/enum/순서/통계를 검증한다. 같은 snapshot의 모든 페이지를 순회하며 페이지 간 범위·개수·만료 시각·관계 metadata가 바뀌거나 cursor가 반복되면 실패한다. 완료 시 총 step 개수를 다시 확인한다. 헤더만 있으면 빈 목록과 다운로드 비활성을 표시한다. 같은 창에서 파일 유형을 바꿨다가 돌아오면 유효한 기존 목록을 재사용한다.

## 다운로드: GET /api/v1/jobs/{jobId}/integrated-data/download

인증/Path는 목록과 같고 Body는 없다. 성공은 `200` CSV binary이며 206 byte range를 사용하지 않는다.

| Query | Type | 필수 / null | 의미 |
| --- | --- | --- | --- |
| `fromTimestep` | integer 0..2147483647 | 범위 요청 시 필수 / 불가 | 시작 NNNN 포함 |
| `toTimestep` | integer 0..2147483647 | 범위 요청 시 필수 / 불가 | 종료 NNNN 포함 |
| `snapshotId` | opaque string | 범위 요청 시 필수 / 불가 | 목록과 같은 ID |

Adapter는 query 없음(최신 전체), snapshotId만 있음(고정 전체), 세 필드가 모두 있음(범위)을 지원한다. 실제 범위 UI는 두 경계와 snapshotId를 보낸다. 양 경계는 목록에 존재해야 하며 시작≤종료다. 같은 값도 허용한다. 없는 step을 채우거나 CSV를 정렬하지 않는다.

| Header | Type / 필수 / null | 처리 |
| --- | --- | --- |
| `Content-Type` | string / 필수 / 불가 | `text/csv`와 원본 charset |
| `Content-Disposition` | string / 필수 / 불가 | 전체 `integrated_data.csv`, 범위 `integrated_data_{from}_{to}.csv` |
| `Content-Length` | 양수 integer / API 원본 필수, 브라우저 수신 선택 / 불가 | 미압축 응답에서만 BOM·헤더 포함 실제 결과 byte 수와 비교 |
| `X-Integrated-Data-Snapshot` | string / 필수 / 불가 | 실제 ID, 요청 snapshot과 일치 |
| `Cache-Control` | string / 필수 / 불가 | `private, no-store` |

프록시는 해당 CSV 요청에 `Accept-Encoding: identity`를 사용하고 성공 CSV의 Content-Length를 보존한다. FE 응답에는 `Cache-Control: private, no-store, no-transform`을 지정하고 Content-Disposition·snapshot·갱신 token 헤더도 전달한다. 프록시가 API로부터 직접 받은 압축 성공 응답은 거부한다. 다만 이 설정만으로 브라우저까지의 전체 전달 구간에서 재압축이나 길이 헤더 제거가 없음을 보장하지 않는다. 다른 일반 endpoint의 length/encoding 제거 정책은 유지한다.

브라우저 adapter는 `Content-Encoding`이 없거나 `identity`인 응답에 Content-Length가 있을 때 양의 safe integer 형식·사전 크기 제한·최종 길이 일치를 검사한다. 이 경우 잘못된 길이 헤더는 생략으로 간주하지 않고 계약 오류로 처리한다. 길이가 없거나 `br`·`gzip` 등 압축 인코딩이 있으면 브라우저가 압축 해제한 본문을 읽고, 압축 전송 길이를 원본 CSV 길이와 비교하지 않는다. 매 청크의 실제 수신량으로 소비자별 한도를 검사하며 초과 시 즉시 중단한다. 별도 압축 해제나 CSV 재인코딩은 수행하지 않는다.

파일 다운로드 경로는 CSV를 수치로 재파싱하거나 재직렬화하지 않는다. BOM·공백·지수 표기·quoted newline·중복 record를 원본 bytes 그대로 저장한다. 파일명·MIME·snapshot 및 적용 가능한 길이를 검증하고 비어 있지 않은 본문 수신이 정상 완료된 경우에만 저장을 완료한다. 지원 브라우저의 사이드바는 같은 인증 GET 응답을 파일 writer에 최대 64 KiB씩 기록하고 완료 후 close한다. 미지원 브라우저 및 기존 Blob 소비자는 전체 수신 후 Blob 다운로드를 시작한다. 새 endpoint·ticket·retry는 추가하지 않는다. 원본 길이를 알 수 없는 응답은 선언 크기와의 일치 검사를 할 수 없으며, 스트림의 정상 종료와 실제 수신량 제한으로 확인 범위가 제한된다. 별도의 그래프 기능은 같은 범위 CSV를 Worker에서 읽어 수치 view model을 만들며 원본 파일을 재작성하지 않는다.

## 오류와 수명

서버 서비스 오류는 `error.code` string, `error.message` string, optional non-null `error.details` object다. Query 검증의 FastAPI `detail[]`는 공통 ApiError 정규화를 사용한다. 오류 본문 최대 16 KiB.

| Status / code | 메시지 / FE 처리 |
| --- | --- |
| 401 인증 코드 | 공통 authFetch의 token refresh와 세션 상실 처리 |
| 403 `FORBIDDEN` | 권한 없음 메시지, 자동 재시도 없음 |
| 404 `NOT_FOUND`, `INTEGRATED_DATA_NOT_FOUND` | Job/파일 없음 메시지 |
| 409 `LAB_JOB_NOT_READY`, `INTEGRATED_DATA_NOT_READY` | 실행 번호·완성 CSV 준비되지 않음. 명시적 목록 새로고침 |
| 409 `INTEGRATED_DATA_SNAPSHOT_EXPIRED`, `INTEGRATED_DATA_SNAPSHOT_CHANGED` | 기존 snapshot/cursor 폐기, 새 목록 재조회. 유지 가능한 경계만 복원하고 재확인 후 사용자가 다운로드 |
| 413 `INTEGRATED_DATA_TOO_LARGE` | 서버 메시지와 제공된 `limitKind` 표시. source/index 제한에 범위 축소가 반드시 해결책이라고 안내하지 않음 |
| 422 `INTEGRATED_DATA_CURSOR_INVALID` | 같은 snapshot에서 cursor 없이 한 번 재순회. 반복 실패는 표시 |
| 422 `INTEGRATED_DATA_RANGE_INVALID`, `VALIDATION_ERROR` | 선택 범위/요청 오류. 전체 CSV로 대체하지 않음 |
| 502 `INTEGRATED_DATA_SCHEMA_INVALID`, `INTEGRATED_DATA_UPSTREAM_ERROR` | 원본/응답 계약 오류 메시지 |
| 503 `INTEGRATED_DATA_UPSTREAM_UNAVAILABLE` | 일시 장애 메시지, 명시적으로 재시도 |
| FE 502 `DOWNLOAD_CONTRACT_ERROR` | `다운로드 응답을 확인할 수 없습니다. 다시 시도해 주세요.` 타입·길이·MIME·snapshot·목록 일관성 오류 |
| FE 413 `DOWNLOAD_TOO_LARGE` | `브라우저 저장 한도를 초과했습니다. 더 작은 범위를 선택해 주세요.` 256 MiB 출력 예산 |

서버의 optional `limitKind` string, `maxBytes`/`maxCount` integer, `retryable` boolean은 ApiError.details에 보존한다. Byte 진행 상태를 표시하고 근거 없는 완료 백분율을 만들지 않는다. 헤더 대기/본문 read idle은 각각 60초, 전체 요청은 1800초다. 사용자 취소·Job/pane/field 전환·세션 교체·unmount는 요청과 계산 Worker를 취소한다. 프록시의 client abort listener는 응답 헤더 뒤에도 유지되어 본문 완료/취소/오류 때 해제된다. 전송 중 이어붙이기 재시도는 없다.

실제 작업 흐름과 파일 종류는 [사이드바 다운로드 구현](../architecture/sidebar-download-plan.md)에 기록한다.

## 그래프 소비자 (2026-09-12)

`useIntegratedCharts`는 같은 목록·범위 endpoint와 snapshot/오류 계약을 사용한다. CSV에 timestep 열이 있다는 가정을 하지 않는다. 선택한 실제 timestep마다 `fromTimestep=toTimestep`으로 조회해 응답 record 모두에 해당 요청 timestep을 metadata로 부여한다. 모든 요청은 같은 snapshotId를 사용하며, 실제 헤더가 응답 간 동일한지 검증한다. 열 목록용 서버 API는 추가하지 않는다. X축의 가상 `타임스탭`은 이 metadata를 사용하고 X/Y 선택 변경만으로 서버 요청을 반복하지 않는다.

FE `downloadIntegratedData`의 마지막 optional `maxBytes` argument는 양의 safe integer이며 기본값은 256 MiB, 최대 256 MiB다. HTTP query로 전송하지 않는 소비자별 byte 예산이다. 그래프는 합산 64 MiB에서 이전 timestep까지 받은 bytes를 뺀 남은 예산을 전달한다. Content-Length가 작은 소비자 예산을 넘으면 본문 수신 전 `413 DOWNLOAD_TOO_LARGE`, `데이터 크기 한도를 초과했습니다. 더 작은 timestep 범위를 선택해 주세요.`, details의 실제 `maxBytes`와 `limitKind=browser`를 반환한다. 기본 예산의 기존 다운로드 오류는 유지한다. 공개 목록 DTO의 `timestepColumn` wire 필드는 기존 서버 계약대로 검증하지만, 그래프 CSV 헤더의 존재 조건으로 사용하지 않는다. [그래프 데이터 의미·수명](../architecture/integrated-data-charts.md)을 따른다.

위 사전 예산 검사는 미압축 응답의 유효한 Content-Length에만 적용한다. 길이를 모르거나 압축된 응답도 실제 수신량이 예산을 초과하면 같은 `413 DOWNLOAD_TOO_LARGE`와 실제 소비자 한도를 반환한다. 이는 프론트 메모리 보호 오류이며 서버 처리 자원 부족을 의미하지 않는다. 목록 JSON의 256 KiB 및 오류 JSON의 16 KiB 초과는 기존 `502 DOWNLOAD_CONTRACT_ERROR`를 유지한다.


## 시각화 요청 조절과 다운로드 오류 처리 (2026-09-19)

PC·모바일 공통 manifest 공유·동시성·대기열·재시도 예산, CSV snapshot 복구와 검증 한계는 [요청 조절 명세](../architecture/visualization-resilience.md)를 따른다. `lib/api/visualizationManifestRequests.ts`가 탭 단위 manifest 요청과 세션별 구독을 소유하고 기존 UI hook은 선택과 표시 상태를 소유한다.
