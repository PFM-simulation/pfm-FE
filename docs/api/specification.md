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
- 보호 API는 `Authorization: Bearer {accessToken}` header를 사용한다.
- 보호 HTTP 응답은 `X-New-Access-Token` header로 새 access token을 반환할 수 있으며, `lib/apiClient.ts`가 이 값을 token storage에 반영한다.
- `accessToken`은 `/api/v1/auth/login` 응답에서 저장하고, `refreshToken`은 `/api/v1/auth/refresh`에서 rotation된다.
- `emailVerified=false` 계정은 로그인 응답 token으로 이메일 인증 코드 발송/확인 API만 진행한 뒤, 인증 완료 전에는 `/simulation2` 보호 화면으로 진입하지 않는다.

## 외부 API 매핑
- upstream 계약이 확인된 경우에만 내부 endpoint와 upstream 호출 관계를 기록한다.

## PFM Backend Auth 계약
### POST /api/v1/auth/login
- 설명: 승인된 계정으로 로그인하고 email verification 상태를 확인한다.
- 인증: public
- Path params: 없음
- Query params: 없음
- Request body:
  - `userId`: string, required, 로그인 아이디.
  - `password`: string, required, 평문 비밀번호.
- Response body:
  - `accessToken`: string, required, 보호 API 인증에 사용할 JWT.
  - `refreshToken`: string, required, access token 재발급에 사용할 opaque token.
  - `tokenType`: string, required, 현재 예상값 `Bearer`.
  - `expiresIn`: number, required, access token 만료 초.
  - `user`: object, required, 로그인 사용자.
  - `user.userId`: string, required, 사용자 UUID.
  - `user.loginId`: string, required, 로그인 아이디.
  - `user.email`: string | null, required, 인증된 이메일 주소.
  - `user.emailVerified`: boolean, required, 이메일 인증 완료 여부.
  - `user.emailVerifiedAt`: string | null, required, 이메일 인증 완료 시각.
  - `user.name`: string, required, 사용자 이름.
  - `user.organization`: string | null, optional, 소속 기관.
  - `user.role`: string, required, 사용자 역할.
  - `user.status`: string, required, 사용자 상태.
- Status codes:
  - `200 OK`: 로그인 성공.
  - `401`: 로그인 아이디 또는 비밀번호 오류.
  - `403`: 비활성 계정.
  - `422`: 요청 본문 형식 오류.
- Error cases:
  - `UNAUTHORIZED`: 자격 증명 불일치.
  - `FORBIDDEN`: 비활성 계정.
  - `VALIDATION_ERROR`: 요청 본문 형식 오류.

### GET /api/v1/auth/me
- 설명: 저장된 token의 유효성과 현재 사용자 email verification 상태를 확인한다.
- 인증: authenticated
- Path params: 없음
- Query params: 없음
- Request body: 없음
- Response body:
  - `userId`: string, required, 사용자 UUID.
  - `loginId`: string, required, 로그인 아이디.
  - `email`: string | null, required, 인증된 이메일 주소.
  - `emailVerified`: boolean, required, 이메일 인증 완료 여부.
  - `emailVerifiedAt`: string | null, required, 이메일 인증 완료 시각.
  - `name`: string, required, 사용자 이름.
  - `organization`: string | null, optional, 소속 기관.
  - `role`: string, required, 사용자 역할.
  - `status`: string, required, 사용자 상태.
- Status codes:
  - `200 OK`: 조회 성공.
  - `401`: 인증 실패.
  - `403`: 비활성 계정.
- Error cases:
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: 비활성 계정.

### POST /api/v1/auth/email-verifications
- 설명: 로그인은 성공했지만 이메일 인증이 완료되지 않은 계정의 이메일 주소로 6자리 인증 코드를 발송한다.
- 인증: authenticated
- Path params: 없음
- Query params: 없음
- Request body:
  - `email`: string, required, 인증할 이메일 주소.
- Response body:
  - `email`: string, required, 인증 코드가 발송된 이메일 주소.
  - `expiresAt`: string, required, 인증 코드 만료 시각.
  - `message`: string, required, 처리 결과 메시지.
- Status codes:
  - `202 Accepted`: 인증 코드 발송 요청 성공.
  - `400`: 이메일 형식 오류.
  - `401`: 인증 실패.
  - `403`: 비활성 또는 승인되지 않은 계정.
  - `409`: 이미 인증된 계정, 기본 관리자 계정, 또는 이미 다른 계정에서 인증한 이메일.
  - `500`: SMTP 설정 누락 또는 오류.
  - `502`: SMTP 인증 실패 또는 발송 실패.
  - `422`: 요청 본문 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 이메일 형식 오류.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: 비활성 또는 승인되지 않은 계정.
  - `EMAIL_ALREADY_USED`: 이미 다른 계정에서 인증한 이메일.
  - `EMAIL_SMTP_CONFIGURATION_INVALID`: SMTP 설정 누락 또는 오류.
  - `EMAIL_SMTP_AUTH_FAILED`: SMTP 인증 실패.
  - `EMAIL_SMTP_DELIVERY_FAILED`: SMTP 발송 실패.

### POST /api/v1/auth/email-verifications/confirm
- 설명: 이메일로 받은 6자리 인증 코드를 확인하고 로그인 계정의 이메일 인증 상태를 완료 처리한다.
- 인증: authenticated
- Path params: 없음
- Query params: 없음
- Request body:
  - `email`: string, required, 인증 코드 발송 시 사용한 이메일 주소.
  - `code`: string, required, 6자리 숫자 인증 코드.
- Response body:
  - `email`: string, required, 인증 완료된 이메일 주소.
  - `emailVerified`: boolean, required, 이메일 인증 완료 여부.
  - `emailVerifiedAt`: string, required, 이메일 인증 완료 시각.
  - `message`: string, required, 처리 결과 메시지.
- Status codes:
  - `200 OK`: 이메일 인증 완료.
  - `400`: 이메일 형식 오류, 코드 형식 오류, 코드 불일치 또는 만료.
  - `401`: 인증 실패.
  - `403`: 비활성 또는 승인되지 않은 계정.
  - `409`: 이미 인증된 계정, 기본 관리자 계정, 또는 이미 다른 계정에서 인증한 이메일.
  - `422`: 요청 본문 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 이메일 또는 코드 형식 오류.
  - `EMAIL_VERIFICATION_CODE_INVALID`: 코드 불일치 또는 만료.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: 비활성 또는 승인되지 않은 계정.
  - `EMAIL_ALREADY_USED`: 이미 다른 계정에서 인증한 이메일.

### POST /api/v1/auth/password-reset-codes
- 설명: 로그인 아이디와 인증 완료된 이메일 주소를 받아 비밀번호 재설정 코드 발송을 요청한다. 계정 존재 여부를 노출하지 않기 위해 일치하는 계정이 없어도 동일한 수락 응답을 반환할 수 있다.
- 인증: public
- Path params: 없음
- Query params: 없음
- Request body:
  - `userId`: string, required, 로그인 아이디.
  - `email`: string, required, 계정에 인증 완료된 이메일 주소.
- Response body:
  - `accepted`: boolean, required, 비밀번호 재설정 코드 발송 요청 수락 여부.
  - `message`: string, required, 계정 존재 여부를 노출하지 않는 처리 결과 메시지.
- Status codes:
  - `202 Accepted`: 요청 수락 완료.
  - `400`: 이메일 형식 오류.
  - `500`: SMTP 설정 누락 또는 오류.
  - `502`: SMTP 인증 실패 또는 발송 실패.
  - `422`: 요청 본문 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 이메일 형식 오류.
  - `EMAIL_SMTP_CONFIGURATION_INVALID`: SMTP 설정 누락 또는 오류.
  - `EMAIL_SMTP_AUTH_FAILED`: SMTP 인증 실패.
  - `EMAIL_SMTP_DELIVERY_FAILED`: SMTP 발송 실패.

### POST /api/v1/auth/password-resets
- 설명: 비밀번호 재설정 인증 코드를 확인하고 새 비밀번호를 저장한다.
- 인증: public
- Path params: 없음
- Query params: 없음
- Request body:
  - `userId`: string, required, 로그인 아이디.
  - `email`: string, required, 계정에 인증 완료된 이메일 주소.
  - `code`: string, required, 이메일로 전달된 6자리 비밀번호 재설정 인증 코드.
  - `newPassword`: string, required, 새 평문 비밀번호. 8~100자.
- Response body:
  - `passwordReset`: boolean, required, 비밀번호 재설정 완료 여부.
  - `message`: string, required, 처리 결과 메시지.
- Status codes:
  - `200 OK`: 비밀번호 재설정 성공.
  - `400`: 이메일 형식 오류, 코드 형식 오류, 코드 불일치 또는 만료.
  - `422`: 요청 본문 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 이메일 또는 코드 형식 오류.
  - `PASSWORD_RESET_CODE_INVALID`: 계정 정보 불일치, 코드 불일치 또는 만료.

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
