# API 명세 - pfm-FE

정확한 API 계약을 이 문서에 기록한다.

## 엔드포인트
### GET /health
- 설명: 서비스 상태를 확인한다.
- 인증: public
- Path params: 없음
- Query params: 없음
- Request body: 없음
- Response body:
  - `status`: string, required, 서비스 상태. 정상 응답에서는 `healthy` 또는 이에 준하는 상태 문자열을 반환한다.
- Status codes:
  - `200 OK`: 서비스가 요청을 처리할 수 있다.
  - `5xx`: 서비스 또는 upstream 의존성이 요청을 처리할 수 없다.
- Error cases:
  - 장애 세부 형식은 health endpoint 구현체의 operational response를 따른다.

## 인증 계약
- token/session 형식, refresh 규칙, 만료, 필수 header는 인증 API가 public contract로 확정될 때 기록한다.

## 외부 API 매핑
- upstream 계약이 확인된 경우에만 내부 endpoint와 upstream 호출 관계를 기록한다.

## PFM Backend Direct VTK 계약
### GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps
- 설명: 인증된 사용자가 접근 가능한 result field의 timestep 목록을 조회한다.
- 인증: authenticated
- Path params:
  - `resultId`: string, required, result UUID.
  - `fieldName`: string, required, Lab output field name.
- Query params: 없음
- Request body: 없음
- Response body:
  - `user_uuid`: string, required, Lab user namespace.
  - `simulation_id`: string, required, Lab job id.
  - `field`: string, required, 조회한 field 이름.
  - `total_timesteps`: number, required, timestep 개수.
  - `timesteps`: number[], required, 사용 가능한 timestep 목록.
  - `first_timestep`: number | null, required, 가장 작은 timestep.
  - `last_timestep`: number | null, required, 가장 큰 timestep.
- Status codes:
  - `200 OK`: 조회 성공.
  - `400`: backend/Lab 요청 형식 오류.
  - `401`: 인증 실패.
  - `403`: 접근 권한 없음.
  - `404`: result, Lab job, field, output 정보 없음.
  - `502`: Lab 연동 실패.
- Error cases:
  - `VALIDATION_ERROR`: Lab 요청 형식 오류.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: 접근 권한 없음.
  - `NOT_FOUND`: 조회 대상 없음.
  - `UPSTREAM_REQUEST_ERROR`: 처리되지 않은 Lab 연동 실패.

### GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content
- 설명: 인증된 사용자가 접근 가능한 result field의 특정 timestep VTK XML content를 조회한다.
- 인증: authenticated
- Path params:
  - `resultId`: string, required, result UUID.
  - `fieldName`: string, required, Lab output field name.
  - `timestep`: number, required, 조회할 timestep.
- Query params:
  - `includePieces`: boolean, optional, VTR piece 파일 본문 포함 여부. 프론트 helper는 `true`로 호출한다.
- Request body: 없음
- Response body:
  - `user_uuid`: string, required, Lab user namespace.
  - `simulation_id`: string, required, Lab job id.
  - `field`: string, required, 조회한 field 이름.
  - `timestep`: number, required, 조회한 timestep.
  - `physical_time`: number | null, required, `outputs/{field}.pvd`의 `DataSet timestep` attribute에서 읽은 실제 물리 경과 시간. PVD 파일 또는 해당 항목이 없으면 `null`.
  - `filename`: string, required, root PVTR/VTR 파일명.
  - `content`: string, required, root XML 본문.
  - `content_encoding`: string, required, 현재 예상값 `utf-8`.
  - `media_type`: string, required, 현재 예상값 `application/xml`.
  - `size_bytes`: number, required, root 파일 크기.
  - `piece_files`: array, required, VTR piece 파일 목록. `includePieces=false`이면 빈 배열일 수 있다.
  - `piece_files[].file_role`: string, required, piece 파일 역할.
  - `piece_files[].filename`: string, required, piece 파일명.
  - `piece_files[].content`: string, required, piece XML 본문.
  - `piece_files[].content_encoding`: string, required, 현재 예상값 `utf-8`.
  - `piece_files[].media_type`: string, required, 현재 예상값 `application/xml`.
  - `piece_files[].size_bytes`: number, required, piece 파일 크기.
  - `total_piece_files`: number, required, piece 파일 수.
- Status codes:
  - `200 OK`: 조회 성공.
  - `400`: backend/Lab 요청 형식 오류.
  - `401`: 인증 실패.
  - `403`: 접근 권한 없음.
  - `404`: result, Lab job, field, timestep content 없음.
  - `502`: Lab 연동 실패.
- Error cases:
  - `VALIDATION_ERROR`: Lab 요청 형식 오류.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: 접근 권한 없음.
  - `NOT_FOUND`: 조회 대상 없음.
  - `UPSTREAM_REQUEST_ERROR`: 처리되지 않은 Lab 연동 실패.
