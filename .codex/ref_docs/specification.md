# API Specification

## 공통 규칙

- 모든 REST API 기본 경로는 `/api/v1` 이다.
- JSON 요청과 응답 필드명은 camelCase를 사용한다.
- 외부에 노출되는 식별자는 모두 UUID 문자열이다.
- 날짜/시간 필드는 대한민국 표준시(KST, UTC+09:00)를 기준으로 생성·저장·응답한다. timezone 이 포함된 응답은 `+09:00` 오프셋을 포함한 FastAPI/Pydantic 기본 `datetime` 직렬화 문자열로 반환된다.
- 보호된 엔드포인트는 `Authorization: Bearer {accessToken}` 헤더가 필요하다.
- `accessToken` 은 HS256 JWT 이며 서버는 DB token_hash 조회 없이 서명, 만료, `sub` 클레임, 사용자 활성 상태를 검증한다.
- 보호된 HTTP 엔드포인트 응답에는 새 JWT가 `X-New-Access-Token` 헤더로 포함될 수 있다. 클라이언트는 이 헤더가 있으면 저장된 access token을 교체해야 한다.
- `refreshToken` 은 JWT가 아닌 opaque random 문자열이며 서버는 원문을 저장하지 않고 SHA-256 해시만 `user_refresh_tokens.token_hash` 에 저장한다.
- FastAPI Swagger UI(`/docs`), ReDoc(`/redoc`), OpenAPI JSON(`/openapi.json`)은 운영 노이즈를 줄이기 위해 비활성화한다.
- 인증 계정 정보는 `AuthenticationDependency`가 검증 후 `request.state.authenticated_account_dto`에 저장한다.
- 이메일 인증이 완료되지 않은 계정은 로그인, refresh, logout, 내 프로필 조회, 이메일 인증 코드 발송/확인 API만 사용할 수 있다. 비밀번호 재설정 API는 인증된 이메일을 가진 계정만 공개 경로에서 사용할 수 있다. 워크벤치, 관리자, 시스템 보호 API와 WebSocket은 `EMAIL_VERIFICATION_REQUIRED` 로 차단된다.
- `PFM_ADMIN_LOGIN_ID` 환경변수로 생성된 기본 관리자 계정은 이메일 인증 없이 보호 API를 사용할 수 있는 유일한 예외다.
- 워크벤치 리소스는 본인 소유자 또는 관리자만 접근할 수 있다.
- 관리자 API와 시스템 API는 인증 후 서비스 계층에서 관리자 권한을 추가 검증한다. 단, 노드 상태 열람 API와 피드백 form 작성/관리 API는 `admin` 또는 `kmu_cmsl` 역할만 허용한다.
- 본문과 쿼리의 기본 타입 검증은 FastAPI/Pydantic이 수행하며, 형식 오류는 기본적으로 `422 Unprocessable Entity`를 반환한다.
- 업스트림에서 HTML 오류 페이지를 반환하더라도 API 서버는 그대로 전달하지 않고 항상 JSON 오류 응답으로 변환한다.

## 공통 에러 응답

애플리케이션 예외는 아래 JSON 구조로 응답한다.

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "사용자 메시지",
    "details": {}
  }
}
```

- `error.code`: 애플리케이션 에러 코드
- `error.message`: 사용자에게 전달할 메시지
- `error.details`: 부가 정보 객체, 없으면 빈 객체

FastAPI/Pydantic가 Controller 호출 전에 판별하는 body/path/query 형식 오류는 위 애플리케이션 예외 envelope이 아니라 OpenAPI의 `HTTPValidationError` 형식인 `{"detail": [...]}`로 `422`를 반환한다. 각 항목의 `loc`은 `body`, `parameters`, 배열 index, `actualInputName`처럼 실패 위치를 나타내고, `type`과 `msg`가 누락·타입·pattern 위반 원인을 나타낸다. 서비스 계층까지 진입한 뒤 발생하는 비즈니스 검증 오류만 위 `error.code="VALIDATION_ERROR"` envelope을 사용한다.

## 공통 에러 코드

- `UNAUTHORIZED`: Authorization 헤더 누락, Bearer 형식 오류, JWT 검증 실패, refresh token 검증 실패, 로그인 실패
- `FORBIDDEN`: 비활성 계정 또는 권한 부족
- `EMAIL_VERIFICATION_REQUIRED`: 이메일 인증이 완료되지 않은 계정의 보호 기능 접근
- `EMAIL_ALREADY_USED`: 이미 다른 계정에서 인증한 이메일 사용 시도
- `EMAIL_VERIFICATION_CODE_INVALID`: 이메일 인증 코드 불일치 또는 만료
- `PASSWORD_RESET_CODE_INVALID`: 비밀번호 재설정 인증 코드 불일치 또는 만료
- `EMAIL_VERIFICATION_NOT_REQUIRED`: 환경변수 기반 관리자 계정처럼 이메일 인증이 필요하지 않은 계정의 인증 요청
- `EMAIL_ALREADY_VERIFIED`: 이미 이메일 인증이 완료된 계정의 인증 요청
- `EMAIL_SMTP_CONFIGURATION_INVALID`: SMTP 이메일 발송 설정 누락 또는 오류
- `EMAIL_SMTP_AUTH_FAILED`: SMTP 인증 실패
- `EMAIL_SMTP_DELIVERY_FAILED`: SMTP 발송 실패
- `NOT_FOUND`: 조회 대상 리소스 없음
- `VALIDATION_ERROR`: 서비스 계층 비즈니스 검증 실패
- `CONFLICT`: 현재 상태에서 허용되지 않는 요청
- `SUPABASE_STORAGE_URL_FORBIDDEN`: CMS 콘텐츠 또는 페이지 JSON에 Supabase Storage URL 포함
- `PAYLOAD_TOO_LARGE`: CMS multipart 업로드 파일 크기 초과
- `LAB_IDENTIFIER_MISSING`: 시각화 연동에 필요한 실행 작업의 `labJobId` 누락
- `UPSTREAM_LAB_ERROR`: Lab Server 또는 시각화 업스트림 호출 실패
- `UPSTREAM_REQUEST_ERROR`: 처리되지 않은 업스트림 예외의 공통 JSON 응답
- `AUTHENTICATED_ACCOUNT_NOT_IN_REQUEST_CONTEXT`: 인증 컨텍스트 누락
- `INTERNAL_SERVER_ERROR`: 처리되지 않은 서버 내부 예외

## Enum 값

- 계정 요청 상태: `pending`, `approved`, `rejected`
- 사용자 역할: `user`, `admin`, `kmu_cmsl`
  - `kmu_cmsl`: 일반 사용자 권한에 노드 상태 열람 API와 피드백 form 작성/관리 권한이 추가된 특수 역할이며, 사용자/시뮬레이션/CMS/시스템 관리자 권한은 없다.
- 사용자 상태: `active`, `inactive`
- 대화 세션 상태: `active`, `closed`
- 메시지 역할: `user`, `assistant`, `system`
- 메시지 처리 상태: `pending`, `completed`, `failed`
- 시뮬레이션 상태: `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- 실행 작업 상태: `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`
- 결과 상태: `completed`, `failed`
- 결과 파일 타입: `input`, `output`, `log`, `metadata`, `image`, `other`
- 시각화 상태: `created`, `active`, `closing`, `closed`, `failed`
- CMS 리소스 이름: `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups`
- 피드백 form 질문 컬럼 데이터 타입: `text`, `number`, `boolean`, `datetime`, `json`

## POST /api/v1/account-requests

설명:
공개 사용자가 관리자 승인형 계정 생성 요청을 등록한다. 계정 요청 저장에 성공하면 기존 SMTP 설정으로 관리자 알림 메일 발송을 시도한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `name` (`string`, required, 2~100자): 신청자 이름
- `userId` (`string`, required, 4~50자): 로그인 아이디
- `password` (`string`, required, 8~100자): 평문 비밀번호
- `organization` (`string`, optional, 최대 150자): 소속 기관
- `purpose` (`string`, required, 2자 이상): 사용 목적

Response `201 Created`:

```json
{
  "requestId": "uuid",
  "name": "홍길동",
  "userId": "hong-user",
  "organization": "Kookmin University",
  "purpose": "PFM simulation study",
  "status": "pending",
  "requestedAt": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `requestId`: 계정 요청 UUID
- `name`: 신청자 이름
- `userId`: 요청한 로그인 아이디
- `organization`: 소속 기관
- `purpose`: 사용 목적
- `status`: 계정 요청 상태
- `requestedAt`: 요청 생성 시각

Status Code:
- `201`: 계정 요청 생성 성공
- `409`: 이미 동일 로그인 아이디 계정이 있거나 같은 로그인 아이디의 `pending` 요청이 존재함
- `422`: 요청 본문 형식 오류

Error:
- `CONFLICT`: 중복 로그인 아이디 또는 처리 중인 계정 요청 존재

구현 규칙:
- 계정 요청 저장 성공 후 `SmtpVerificationMailGateway` 가 `PFM_ACCOUNT_REQUEST_NOTIFICATION_RECIPIENT_EMAIL` 로 관리자 알림을 발송한다.
- `PFM_ACCOUNT_REQUEST_NOTIFICATION_RECIPIENT_EMAIL` 이 비어 있으면 `PFM_EMAIL_FROM_ADDRESS` 또는 `PFM_EMAIL_SMTP_USERNAME` 으로 결정되는 SMTP 발신 주소로 알림을 보낸다.
- 알림 제목은 `PFM_ACCOUNT_REQUEST_NOTIFICATION_SUBJECT` 환경변수로 설정하며 기본값은 `[PFM Lab] 신규 계정 승인 요청` 이다.
- 알림 본문에는 요청 ID, 로그인 아이디, 이름, 소속, 사용 목적, 요청 시각을 포함하며 평문 비밀번호는 포함하지 않는다.
- 알림 발송 실패는 계정 요청 생성 결과를 실패로 바꾸지 않고 `account request notification email failed` 에러 로그로 기록한다.

## GET /api/v1/account-requests/me

설명:
로그인 아이디 기준으로 가장 최근 계정 요청 상태를 조회한다.

Request Path:
- 없음

Request Query:
- `userId` (`string`, required): 조회 대상 로그인 아이디

Request Body:
- 없음

Response `200 OK`:

```json
{
  "requestId": "uuid",
  "userId": "hong-user",
  "status": "approved",
  "requestedAt": "2026-04-01T00:00:00Z",
  "reviewedAt": "2026-04-02T00:00:00Z"
}
```

Response Fields:
- `requestId`: 계정 요청 UUID
- `userId`: 요청한 로그인 아이디
- `status`: 최신 요청 상태
- `requestedAt`: 요청 생성 시각
- `reviewedAt`: 관리자 검토 시각, 미검토면 `null`

Status Code:
- `200`: 조회 성공
- `404`: 해당 로그인 아이디의 요청 이력이 없음
- `422`: 쿼리 파라미터 형식 오류

Error:
- `NOT_FOUND`: 계정 요청 정보 없음

## POST /api/v1/auth/login

설명:
승인된 계정으로 로그인하고 JWT access token과 opaque refresh token을 발급한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `userId` (`string`, required, 4~50자): 로그인 아이디
- `password` (`string`, required, 8~100자): 평문 비밀번호

Response `200 OK`:

```json
{
  "accessToken": "jwt-access-token",
  "refreshToken": "opaque-refresh-token",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "userId": "account-uuid",
    "loginId": "hong-user",
    "email": null,
    "emailVerified": false,
    "emailVerifiedAt": null,
    "name": "홍길동",
    "organization": "Kookmin University",
    "role": "user",
    "status": "active"
  }
}
```

Response Fields:
- `accessToken`: 보호 API 인증 헤더에 사용하는 HS256 JWT. payload에는 `sub`, `loginId`, `role`, `status`, `iat`, `exp`, `jti` 가 포함된다.
- `refreshToken`: access token 재발급에 사용하는 opaque token. DB에는 SHA-256 해시만 저장되며 access token과 다른 값이다.
- `tokenType`: 항상 `Bearer`
- `expiresIn`: access token 만료 초 단위, 기본 `3600`
- `user.userId`: 사용자 계정 UUID
- `user.loginId`: 로그인 아이디
- `user.email`: 인증된 이메일 주소. 이메일 인증 전이면 `null`
- `user.emailVerified`: 이메일 인증 완료 여부
- `user.emailVerifiedAt`: 이메일 인증 완료 시각. 이메일 인증 전이면 `null`
- `user.name`: 사용자 이름
- `user.organization`: 소속 기관
- `user.role`: 사용자 역할. 값은 `user`, `admin`, `kmu_cmsl` 중 하나다.
- `user.status`: 사용자 상태

Status Code:
- `200`: 로그인 성공
- `401`: 로그인 아이디 또는 비밀번호 오류
- `403`: 비활성 계정
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 자격 증명 불일치
- `FORBIDDEN`: 비활성 계정

구현 규칙:
- JWT secret은 `JWT_SECRET` 또는 `ACCESS_TOKEN_SECRET` 환경변수에서 읽는다.
- 개발 모드(`DEV=true`)에서 secret이 없으면 fallback secret을 사용하지만 운영 모드에서는 secret 설정이 필수다.
- 비밀번호는 현재 SHA-256 해시를 사용한다. 운영 보안 강화를 위해 추후 bcrypt 또는 argon2 전환이 필요하다.

## POST /api/v1/auth/refresh

설명:
opaque refresh token을 검증하고 refresh token rotation 후 새 JWT access token과 새 refresh token을 발급한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `refreshToken` (`string`, required): 로그인 또는 직전 refresh 응답에서 받은 opaque refresh token

Response `200 OK`:

```json
{
  "accessToken": "new-jwt-access-token",
  "refreshToken": "new-opaque-refresh-token",
  "tokenType": "Bearer",
  "expiresIn": 3600
}
```

Response Fields:
- `accessToken`: 새 HS256 JWT access token
- `refreshToken`: 새 opaque refresh token. 기존 refresh token은 `revoked_at` 이 설정되어 재사용할 수 없다.
- `tokenType`: 항상 `Bearer`
- `expiresIn`: access token 만료 초 단위

Status Code:
- `200`: 재발급 성공
- `401`: refresh token 누락, 만료, 폐기, 위조, DB 조회 실패 또는 이전 refresh token 재사용
- `403`: 비활성 계정
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: refresh token 검증 실패
- `FORBIDDEN`: 비활성 계정

구현 규칙:
- refresh token 원문은 DB나 로그에 저장하지 않는다.
- 이미 `revoked_at` 이 설정된 refresh token으로 재발급을 요청하면 `401` 을 반환하고, 해당 사용자의 활성 refresh token을 모두 폐기한다.
- 만료된 refresh token 또는 DB에 없는 refresh token은 `401` 을 반환한다.

## POST /api/v1/auth/password-reset-codes

설명:
로그인 아이디와 인증 완료된 이메일 주소를 입력받아, 일치하는 활성 계정이 있으면 6자리 비밀번호 재설정 인증 코드를 발송한다. 계정 존재 여부를 노출하지 않기 위해 대상 계정이 없거나 이메일이 일치하지 않아도 동일한 `202 Accepted` 응답을 반환한다.

Request Header:
- 없음

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `userId` (`string`, required, 4~50자): 로그인 아이디
- `email` (`string`, required, 5~320자): 계정에 인증 완료된 이메일 주소

Response `202 Accepted`:

```json
{
  "accepted": true,
  "message": "입력한 정보와 일치하는 인증된 계정이 있으면 비밀번호 재설정 코드가 발송됩니다."
}
```

Response Fields:
- `accepted`: 비밀번호 재설정 코드 발송 요청 수락 여부
- `message`: 계정 존재 여부를 노출하지 않는 처리 결과 메시지

Status Code:
- `202`: 요청 수락 완료
- `400`: 이메일 형식 오류
- `500`: SMTP 설정 누락 또는 오류
- `502`: SMTP 인증 실패 또는 발송 실패
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: 이메일 형식 오류
- `EMAIL_SMTP_CONFIGURATION_INVALID`: SMTP 설정 누락 또는 오류
- `EMAIL_SMTP_AUTH_FAILED`: SMTP 인증 실패
- `EMAIL_SMTP_DELIVERY_FAILED`: SMTP 발송 실패

구현 규칙:
- 대상 계정은 `users.status = active`, `users.email_verified_at IS NOT NULL`, 정규화된 `users.email` 과 요청 `email` 이 일치해야 한다.
- 대상 계정이 없으면 인증 코드 저장과 SMTP 발송을 수행하지 않고 동일한 수락 응답만 반환한다.
- 인증 코드는 6자리 숫자로 생성하고 SHA-256 해시만 `account_email_verifications.code_hash` 에 저장한다.
- 인증 코드 만료 시간은 `PFM_PASSWORD_RESET_CODE_EXPIRE_SECONDS` 환경변수로 설정하며 기본값은 `PFM_EMAIL_VERIFICATION_CODE_EXPIRE_SECONDS`, 그 값도 없으면 `600` 초다.
- 메일 발송은 기존 `SmtpVerificationMailGateway` 가 담당한다.

## POST /api/v1/auth/password-resets

설명:
비밀번호 재설정 인증 코드를 확인하고 새 비밀번호를 저장한다. 성공 시 사용한 인증 코드를 소비 처리하고 해당 사용자의 기존 refresh token을 모두 폐기한다.

Request Header:
- 없음

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `userId` (`string`, required, 4~50자): 로그인 아이디
- `email` (`string`, required, 5~320자): 계정에 인증 완료된 이메일 주소
- `code` (`string`, required, 6자리 숫자): 이메일로 전달된 비밀번호 재설정 인증 코드
- `newPassword` (`string`, required, 8~100자): 새 평문 비밀번호

Response `200 OK`:

```json
{
  "passwordReset": true,
  "message": "비밀번호가 재설정되었습니다. 새 비밀번호로 다시 로그인해 주세요."
}
```

Response Fields:
- `passwordReset`: 비밀번호 재설정 완료 여부
- `message`: 처리 결과 메시지

Status Code:
- `200`: 비밀번호 재설정 성공
- `400`: 이메일 형식 오류, 코드 형식 오류, 코드 불일치 또는 만료
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: 이메일 또는 코드 형식 오류
- `PASSWORD_RESET_CODE_INVALID`: 계정 정보 불일치, 코드 불일치 또는 만료

구현 규칙:
- 최신 미사용/미만료 인증 코드의 SHA-256 해시와 입력 코드를 비교한다.
- 인증 성공 시 `users.password_hash` 를 새 비밀번호의 SHA-256 해시로 갱신한다. 운영 보안 강화를 위해 추후 bcrypt 또는 argon2 전환이 필요하다.
- 인증 성공 시 `account_email_verifications.consumed_at` 을 저장하고, `user_refresh_tokens` 의 해당 사용자 활성 refresh token을 모두 폐기한다.
- 인증 실패 시 계정 존재 여부와 이메일 일치 여부를 구분하지 않고 `PASSWORD_RESET_CODE_INVALID` 를 반환한다.

## POST /api/v1/auth/logout

설명:
현재 인증된 사용자의 클라이언트 로그아웃을 처리하고 전달된 refresh token을 폐기한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `refreshToken` (`string`, optional): 폐기할 opaque refresh token

Response `200 OK`:

```json
{
  "loggedOut": true,
  "userId": "account-uuid"
}
```

Response Fields:
- `loggedOut`: 클라이언트 로그아웃 처리 여부
- `userId`: 인증된 사용자 계정 UUID

Status Code:
- `200`: 로그아웃 처리 성공
- `401`: access token 인증 실패
- `403`: 비활성 계정
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 인증 헤더 또는 JWT 검증 실패
- `FORBIDDEN`: 비활성 계정
- FastAPI/Pydantic validation detail: `refreshToken` 필드 타입 오류. 애플리케이션 `error.code`가 아니라 프레임워크 `detail` 배열 형식이다.

구현 규칙:
- refresh token이 전달되면 해당 token 해시의 `revoked_at` 을 설정한다.
- access token은 JWT라 서버가 즉시 폐기하지 않으며 짧은 만료 시간과 클라이언트 삭제로 처리한다.

## GET /api/v1/auth/me

설명:
현재 인증된 계정의 프로필을 조회한다.

응답 헤더:
- `X-New-Access-Token` (`string`, optional): 요청 시점 기준으로 만료 시간이 연장된 새 JWT access token

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "userId": "account-uuid",
  "loginId": "hong-user",
  "email": null,
  "emailVerified": false,
  "emailVerifiedAt": null,
  "name": "홍길동",
  "organization": "Kookmin University",
  "role": "user",
  "status": "active"
}
```

Response Fields:
- `userId`: 사용자 계정 UUID
- `loginId`: 로그인 아이디
- `email`: 인증된 이메일 주소. 이메일 인증 전이면 `null`
- `emailVerified`: 이메일 인증 완료 여부
- `emailVerifiedAt`: 이메일 인증 완료 시각. 이메일 인증 전이면 `null`
- `name`: 사용자 이름
- `organization`: 소속 기관
- `role`: 사용자 역할
- `status`: 사용자 상태

Status Code:
- `200`: 조회 성공
- `401`: 인증 헤더 또는 JWT 검증 실패
- `403`: 비활성 계정

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 계정

## POST /api/v1/auth/email-verifications

설명:
현재 인증된 승인 계정의 이메일 주소로 6자리 인증 코드를 발송한다. 이메일 인증 전 사용자도 이 API는 호출할 수 있다. `PFM_ADMIN_LOGIN_ID` 환경변수로 생성된 기본 관리자 계정은 이메일 인증 대상이 아니므로 호출하면 `409` 를 반환한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `email` (`string`, required, 5~320자): 인증할 이메일 주소. 저장과 비교에는 소문자 정규화 값이 사용된다.

Response `202 Accepted`:

```json
{
  "email": "researcher@example.com",
  "expiresAt": "2026-06-22T01:10:00Z",
  "message": "이메일 인증 코드가 발송되었습니다."
}
```

Response Fields:
- `email`: 인증 코드가 발송된 이메일 주소
- `expiresAt`: 인증 코드 만료 시각
- `message`: 처리 결과 메시지

Status Code:
- `202`: 인증 코드 생성 및 발송 요청 성공
- `400`: 이메일 형식 오류
- `401`: 인증 실패
- `403`: 비활성 또는 승인되지 않은 계정
- `409`: 이미 인증된 계정, 기본 관리자 계정, 또는 이미 다른 계정에서 인증한 이메일
- `500`: SMTP 설정 누락 또는 오류
- `502`: SMTP 인증 실패 또는 발송 실패
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: 이메일 형식 오류
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 또는 승인되지 않은 계정
- `EMAIL_VERIFICATION_NOT_REQUIRED`: 기본 관리자 계정은 이메일 인증이 필요하지 않음
- `EMAIL_ALREADY_VERIFIED`: 이미 이메일 인증 완료
- `EMAIL_ALREADY_USED`: 이미 다른 계정에서 인증한 이메일
- `EMAIL_SMTP_CONFIGURATION_INVALID`: SMTP 설정 누락 또는 오류
- `EMAIL_SMTP_AUTH_FAILED`: SMTP 인증 실패
- `EMAIL_SMTP_DELIVERY_FAILED`: SMTP 발송 실패

구현 규칙:
- 인증 코드는 6자리 숫자로 생성하고 SHA-256 해시만 `account_email_verifications.code_hash` 에 저장한다.
- 인증 코드 만료 시간은 `PFM_EMAIL_VERIFICATION_CODE_EXPIRE_SECONDS` 환경변수로 설정하며 기본값은 `600` 초다.
- 메일 발송은 SMTP Gateway가 담당한다. 기본 예시는 Gmail SMTP(`smtp.gmail.com:587`, STARTTLS)이지만, `PFM_EMAIL_SMTP_HOST`, `PFM_EMAIL_SMTP_PORT`, `PFM_EMAIL_SMTP_USE_TLS`, `PFM_EMAIL_SMTP_USE_SSL`, `PFM_EMAIL_SMTP_USERNAME`, `PFM_EMAIL_SMTP_AUTH_TOKEN`, `PFM_EMAIL_FROM_ADDRESS` 로 범용 SMTP 서버를 설정할 수 있다.
- `PFM_EMAIL_SMTP_USERNAME` 이 비어 있으면 SMTP 인증 없이 relay로 발송을 시도한다. 값이 있으면 `PFM_EMAIL_SMTP_AUTH_TOKEN` 으로 SMTP 로그인을 수행한다.

## POST /api/v1/auth/email-verifications/confirm

설명:
사용자가 이메일로 받은 6자리 인증 코드를 확인하고 계정의 이메일 인증 상태를 완료 처리한다. 이메일 인증 전 사용자도 이 API는 호출할 수 있다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `email` (`string`, required, 5~320자): 인증 코드 발송 시 사용한 이메일 주소
- `code` (`string`, required, 6자리 숫자): 이메일로 전달된 인증 코드

Response `200 OK`:

```json
{
  "email": "researcher@example.com",
  "emailVerified": true,
  "emailVerifiedAt": "2026-06-22T01:03:00Z",
  "message": "이메일 인증이 완료되었습니다."
}
```

Response Fields:
- `email`: 인증 완료된 이메일 주소
- `emailVerified`: 이메일 인증 완료 여부
- `emailVerifiedAt`: 이메일 인증 완료 시각
- `message`: 처리 결과 메시지

Status Code:
- `200`: 이메일 인증 완료
- `400`: 이메일 형식 오류, 코드 형식 오류, 코드 불일치 또는 만료
- `401`: 인증 실패
- `403`: 비활성 또는 승인되지 않은 계정
- `409`: 이미 인증된 계정, 기본 관리자 계정, 또는 이미 다른 계정에서 인증한 이메일
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: 이메일 또는 코드 형식 오류
- `EMAIL_VERIFICATION_CODE_INVALID`: 코드 불일치 또는 만료
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 또는 승인되지 않은 계정
- `EMAIL_VERIFICATION_NOT_REQUIRED`: 기본 관리자 계정은 이메일 인증이 필요하지 않음
- `EMAIL_ALREADY_VERIFIED`: 이미 이메일 인증 완료
- `EMAIL_ALREADY_USED`: 이미 다른 계정에서 인증한 이메일

구현 규칙:
- 인증 성공 시 `users.email` 에 정규화된 이메일 주소를 저장하고 `users.email_verified_at` 을 현재 시각으로 설정한다.
- `users.email` 은 unique 인덱스로 보호되며, 하나의 이메일은 하나의 계정에만 인증될 수 있다.

## GET /api/v1/admin/account-requests

설명:
관리자가 계정 요청 목록을 조회한다.

Request Path:
- 없음

Request Query:
- `status` (`string`, optional): `pending`, `approved`, `rejected` 중 하나
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "requestId": "uuid",
      "name": "홍길동",
      "userId": "hong-user",
      "organization": "Kookmin University",
      "purpose": "PFM simulation study",
      "status": "pending",
      "requestedAt": "2026-04-01T00:00:00Z"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

Response Fields:
- `items[].requestId`: 계정 요청 UUID
- `items[].name`: 신청자 이름
- `items[].userId`: 요청한 로그인 아이디
- `items[].organization`: 소속 기관
- `items[].purpose`: 사용 목적
- `items[].status`: 계정 요청 상태
- `items[].requestedAt`: 요청 생성 시각
- `page`: 현재 페이지
- `size`: 페이지 크기
- `total`: 전체 요청 수

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 비활성 계정
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 계정
- `FORBIDDEN`: 관리자 권한 없음

## POST /api/v1/chat-sessions

설명:
인증된 사용자가 새로운 대화 세션을 생성한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `title` (`string`, required, 1~200자): 세션 제목

Response `201 Created`:

```json
{
  "sessionId": "session-uuid",
  "title": "Al-Si planning",
  "status": "active",
  "linkedSimulationId": null,
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `sessionId`: 대화 세션 UUID
- `title`: 세션 제목
- `status`: 세션 상태
- `linkedSimulationId`: 연결된 시뮬레이션 UUID, 없으면 `null`
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

Status Code:
- `201`: 생성 성공
- `401`: 인증 실패
- `403`: 비활성 계정
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 계정

## GET /api/v1/chat-sessions

설명:
현재 사용자의 대화 세션 목록을 title 검색 조건과 page 기반으로 조회한다.

Request Path:
- 없음

Request Query:
- `title` (`string`, optional): 제목 부분 검색어. 값이 있으면 title 에 해당 문자열이 포함된 세션만 조회한다.
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "sessionId": "session-uuid",
      "title": "Al-Si planning",
      "status": "active",
      "linkedSimulationId": "simulation-uuid",
      "createdAt": "2026-04-01T00:00:00Z",
      "updatedAt": "2026-04-01T00:10:00Z"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

Response Fields:
- `items[].sessionId`: 대화 세션 UUID
- `items[].title`: 세션 제목
- `items[].status`: 세션 상태
- `items[].linkedSimulationId`: 연결된 시뮬레이션 UUID, 없으면 `null`
- `items[].createdAt`: 생성 시각
- `items[].updatedAt`: 마지막 수정 시각
- `page`: 현재 페이지
- `size`: 페이지 크기
- `total`: 전체 대화 세션 수

현재 구현 규칙:
- `title` 검색어는 앞뒤 공백을 제거한 뒤 `chat_sessions.title LIKE %검색어%` 조건으로 조회한다.
- 검색 조건에 맞는 세션이 없으면 오류가 아니라 `items: []`, `total: 0` 을 반환한다.
- 응답 정렬은 `updatedAt DESC`, `createdAt DESC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 비활성 계정
- `422`: 쿼리 파라미터 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 계정

## GET /api/v1/chat-sessions/{sessionId}

설명:
대화 세션 상세 정보를 조회한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "sessionId": "session-uuid",
  "title": "Al-Si planning",
  "status": "active",
  "linkedSimulationId": "simulation-uuid",
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `sessionId`: 대화 세션 UUID
- `title`: 세션 제목
- `status`: 세션 상태
- `linkedSimulationId`: 연결된 시뮬레이션 UUID, 없으면 `null`
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 소유자 또는 관리자 아님
- `404`: 세션 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음

## PATCH /api/v1/chat-sessions/{sessionId}

설명:
대화 세션 제목을 변경하고, 세션에 연결된 시뮬레이션 제목도 같은 값으로 함께 변경한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID

Request Query:
- 없음

Request Body:
- `title` (`string`, required, 1~200자): 변경할 세션 제목

Response `200 OK`:

```json
{
  "sessionId": "session-uuid",
  "title": "Renamed Al-Si planning",
  "status": "active",
  "linkedSimulationId": "simulation-uuid",
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `sessionId`: 대화 세션 UUID
- `title`: 변경 후 세션 제목
- `status`: 세션 상태
- `linkedSimulationId`: 연결된 시뮬레이션 UUID, 없으면 `null`
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

현재 구현 규칙:
- 대화 세션 제목이 변경되면 `linkedSimulationId` 로 연결된 시뮬레이션 제목도 같은 값으로 수정한다.
- `linkedSimulationId` 가 없거나 연결된 시뮬레이션을 찾을 수 없으면 `chatSessionId` 기준으로 세션 하위 시뮬레이션을 찾아 제목을 수정한다.
- 연결된 시뮬레이션이 없으면 대화 세션 제목만 변경한다.

Status Code:
- `200`: 수정 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 세션 없음
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음

## DELETE /api/v1/chat-sessions/{sessionId}

설명:
쿼리의 삭제 방식에 따라 대화 세션을 표시 삭제하거나 물리 삭제한다. `soft`는 DB의 세션 삭제 여부만 갱신하고 하위 로컬 데이터와 랩서버 데이터를 모두 보존한다. `hard`는 기존 동작대로 세션에 종속된 로컬 레코드를 물리 삭제하고, 그 전에 각 실행 작업의 랩서버 결과 삭제 API를 호출해 실제 output/result 파일을 정리한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID

Request Query:
- `deletionType` (`string`, optional, enum `soft|hard`, default `hard`): `soft`는 표시 삭제, `hard`는 영구 삭제

Request Body:
- 없음

Response `200 OK`:

```json
{
  "sessionId": "session-uuid",
  "status": "deleted",
  "deletedSessionCount": 1,
  "deletedMessageCount": 4,
  "deletedMessageFeedbackCount": 2,
  "deletedSimulationCount": 1,
  "deletedJobCount": 1,
  "deletedJobEventCount": 2,
  "deletedResultCount": 1,
  "deletedVisualizationCount": 1,
  "labResultDeletions": [
    {
      "jobId": "job-uuid",
      "labJobId": "lab-job-id",
      "status": "deleted",
      "deleted": true,
      "deletedFileCount": 42,
      "deletedBytes": 1048576,
      "message": "Simulation outputs deleted"
    }
  ]
}
```

`deletionType=soft` 응답 예시:

```json
{
  "sessionId": "session-uuid",
  "status": "soft_deleted",
  "deletedSessionCount": 0,
  "deletedMessageCount": 0,
  "deletedMessageFeedbackCount": 0,
  "deletedSimulationCount": 0,
  "deletedJobCount": 0,
  "deletedJobEventCount": 0,
  "deletedResultCount": 0,
  "deletedVisualizationCount": 0,
  "labResultDeletions": []
}
```

Response Fields:
- `sessionId`: 삭제 요청 대상 대화 세션 UUID
- `status`: 삭제 처리 상태. 표시 삭제는 `soft_deleted`, 물리 삭제는 `deleted`
- `deletedSessionCount`: 삭제된 `chat_sessions` 건수
- `deletedMessageCount`: 삭제된 `chat_messages` 건수
- `deletedMessageFeedbackCount`: 삭제된 `chat_message_feedbacks` 건수
- `deletedSimulationCount`: 삭제된 `simulations` 건수
- `deletedJobCount`: 삭제된 `simulation_jobs` 건수
- `deletedJobEventCount`: 삭제된 `simulation_job_events` 건수
- `deletedResultCount`: 삭제된 `simulation_results` 건수
- `deletedVisualizationCount`: 삭제된 `visualizations` 건수
- `labResultDeletions[].jobId`: 로컬 실행 작업 UUID
- `labResultDeletions[].labJobId`: 랩서버 작업 ID, 없으면 `null`
- `labResultDeletions[].status`: 랩서버 결과 삭제 상태. `deleted`, `no_outputs`, `not_found`, `no_lab_job` 중 하나. 로컬 활성 Job의 랩서버 Simulation이 이미 없어서 고아로 판정된 경우에도 `not_found`
- `labResultDeletions[].deleted`: 랩서버에서 실제 output 디렉터리를 삭제했는지 여부
- `labResultDeletions[].deletedFileCount`: 랩서버가 보고한 삭제 파일 수
- `labResultDeletions[].deletedBytes`: 랩서버가 보고한 삭제 바이트 수
- `labResultDeletions[].message`: 랩서버 또는 API 서버의 결과 삭제 메시지

현재 구현 규칙:
- 삭제 대상 세션은 기존 워크벤치 접근 검증을 통과해야 한다.
- `deletionType`을 생략하면 기존 호출과 동일하게 `hard`로 처리한다.
- `soft`는 `chat_sessions.is_deleted=true`와 `updated_at`만 갱신한다. 하위 행 삭제, 활성 Job 상태 조회, 랩서버 HTTP 호출을 수행하지 않으며 모든 삭제 건수는 `0`, `labResultDeletions`는 빈 배열이다.
- 표시 삭제된 세션은 일반 세션 목록·상세·메시지 및 새 메시지/시뮬레이션 연결 대상에서 제외된다. 같은 `soft` 요청은 멱등 성공하며, 이후 `hard` 요청으로 영구 삭제할 수 있다.
- 아래 활성 Job 및 랩서버 삭제 규칙은 `hard`에만 적용한다.
- `hard`에서 세션에 종속된 `submitted`, `pending`, `running` Job은 저장된 `labJobId`로 랩서버 상태를 먼저 조회한다. 랩서버가 `404`를 반환하면 DB에만 남은 고아 Job으로 판정해 세션 삭제를 차단하지 않는다.
- `hard`에서 활성 Job의 랩서버 Simulation이 존재하거나 `labJobId`가 없어 원격 부재를 확인할 수 없으면 `409`를 반환한다. 상태 조회의 연결 실패·timeout·malformed 응답도 고아로 추정하지 않고 로컬 데이터를 보존한다.
- `hard`의 랩서버 결과 삭제는 로컬 DB 삭제보다 먼저 수행한다.
- 랩서버 결과 삭제 경로는 최신 Lab Server 계약에 따라 `DELETE /api/v1/users/{userUuid}/simulations/{labJobId}/outputs` 를 우선 사용한다. 배포 차이가 있으면 `DELETE /api/v1/users/{userUuid}/simulations/{labJobId}/results`, `DELETE /api/v1/pfm/users/{userUuid}/simulations/{labJobId}/outputs`, `DELETE /api/v1/pfm/users/{userUuid}/simulations/{labJobId}/results` 를 순서대로 후보로 사용한다.
- 활성 Job 상태 조회에서 랩서버 작업이 이미 없다는 `404`가 확인되면 해당 Job의 결과 DELETE를 생략하고 `status=not_found`로 기록한 뒤 로컬 삭제를 계속한다. 터미널 Job의 결과 DELETE가 `404`인 경우에도 같은 no-op 규칙을 적용한다.
- 랩서버가 `409` 를 반환하면 로컬 삭제를 수행하지 않고 `409` 를 반환한다.
- 로컬 DB 삭제는 `visualizations -> simulation_results -> simulation_job_events -> simulation_jobs -> simulations -> chat_message_feedbacks -> chat_messages -> chat_sessions` 순서로 한 트랜잭션에서 수행한다.
- 삭제 범위는 `simulations.chat_session_id` 로 대상 세션에 종속된 시뮬레이션이며, 다른 세션이 소유한 재사용 시뮬레이션은 삭제하지 않는다.

Status Code:
- `200`: 삭제 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 세션 없음
- `409`: `hard` 요청에서 랩서버에 존재하는 활성 작업, 원격 부재를 확인할 수 없는 `labJobId` 없는 활성 작업, 또는 랩서버 결과 삭제가 불가능한 상태
- `422`: `deletionType` 값 오류
- `502`: `hard` 요청의 랩서버 활성 작업 존재 확인 또는 결과 삭제 호출 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음
- `CONFLICT`: 랩서버에 존재하거나 원격 부재를 확인할 수 없는 활성 작업 또는 삭제할 수 없는 실행 작업 상태
- `UPSTREAM_LAB_ERROR`: 랩서버 활성 작업 존재 확인 또는 결과 삭제 호출 실패

## GET /api/v1/chat-sessions/{sessionId}/messages

공통 FastAPI/OpenAPI schema는 `ChatMessageItemResponseDto`이며 생성된 전체 계약은 `docs/api/openapi.json`에서 확인한다.

설명:
대화 세션 메시지 목록을 조회한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "messageId": "message-uuid",
      "role": "user",
      "content": "cooling rate is 100",
      "status": "pending",
      "createdAt": "2026-04-01T00:00:00Z"
    }
  ]
}
```

Response Fields:
- `items[].messageId`: 메시지 UUID
- `items[].role`: 메시지 역할
- `items[].content`: 메시지 본문
- `items[].status`: 필수 메시지 처리 상태. `pending`, `completed`, `failed` 중 하나이며 `null`, 빈 문자열과 그 외 값은 허용하지 않는다.
- `items[].createdAt`: 메시지 생성 시각

현재 구현 규칙:
- 응답 정렬은 `messageOrder ASC`, `createdAt ASC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 세션 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음

## POST /api/v1/chat-sessions/{sessionId}/messages

설명:
사용자 메시지와 내구성 있는 처리 작업을 저장하고 즉시 수락 응답을 반환한다. LLM 보조 응답과 시뮬레이션 초안 갱신은 별도 chat worker가 처리한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID

Request Query:
- 없음

Request Body:
- `content` (`string`, required, 1자 이상): 사용자 메시지 본문

Response `202 Accepted`:

```json
{
  "userMessage": {
    "messageId": "user-message-uuid",
    "role": "user",
    "content": "cooling rate is 100",
    "status": "pending",
    "createdAt": "2026-04-01T00:00:00Z"
  },
  "assistantMessage": null,
  "simulationDraft": null
}
```

같은 `clientMessageId`의 이미 완료된 요청을 다시 조회한 멱등 응답 예시:

```json
{
  "userMessage": {
    "messageId": "user-message-uuid",
    "role": "user",
    "content": "cooling rate is 100",
    "status": "completed",
    "createdAt": "2026-04-01T00:00:00Z"
  },
  "assistantMessage": {
    "messageId": "assistant-message-uuid",
    "role": "assistant",
    "content": "파라미터 생성 결과를 시뮬레이션 초안에 반영하지 못했습니다. 응답에 저장 가능한 파라미터 값이 없어 아직 시뮬레이션은 준비되지 않았습니다. 합금 조성, 상, 격자, 냉각 속도 정보를 다시 확인해주세요.",
    "status": "completed",
    "createdAt": "2026-04-01T00:00:01Z"
  },
  "simulationDraft": {
    "simulationId": "simulation-uuid",
    "status": "draft",
    "requiresUserConfirmation": null,
    "backendAction": null,
    "duplicateDecision": null,
    "duplicateSignature": null,
    "draftUpdateAllowed": false,
    "draftUpdateFailureReason": "empty_current_param"
  }
}
```

Response Fields:
- `userMessage.messageId`: 저장된 사용자 메시지 UUID
- `userMessage.role`: 항상 `user`
- `userMessage.content`: 사용자 메시지 본문
- `userMessage.status`: 필수 처리 상태. 신규 수락 응답은 `pending`, 종결된 멱등 응답은 `completed` 또는 `failed`
- `userMessage.createdAt`: 저장 시각
- `assistantMessage`: 필수이지만 nullable인 `ChatMessage | null`. 필드 자체를 생략하지 않는다.
- `assistantMessage.messageId`: 보조 응답 메시지 UUID
- `assistantMessage.role`: 항상 `assistant`
- `assistantMessage.content`: 보조 응답 본문
- `assistantMessage.status`: 객체인 경우 필수이며 정상 저장된 응답은 `completed`
- `assistantMessage.createdAt`: 보조 응답 저장 시각
- `simulationDraft.simulationId`: 세션에 연결된 시뮬레이션 UUID
- `simulationDraft.status`: 연결된 시뮬레이션 상태
- `simulationDraft.requiresUserConfirmation`: 레거시 duplicate workflow 호환 필드. 최신 worker public 응답에서는 항상 `null` 이다.
- `simulationDraft.backendAction`: 레거시 worker metadata 호환 필드. 최신 worker public 응답에서는 항상 `null` 이다.
- `simulationDraft.duplicateDecision`: 레거시 duplicate 후속 선택 호환 필드. 최신 worker public 응답에서는 항상 `null` 이다.
- `simulationDraft.duplicateSignature`: 레거시 중복 실험 signature 호환 필드. 최신 worker public 응답에서는 항상 `null` 이다.
- `simulationDraft.duplicateCandidateCount`: 레거시 중복 후보 개수 호환 필드. 최신 worker public 응답에서는 항상 `null` 이다.
- `simulationDraft.matchedSimulationIds`: 레거시 중복 후보 식별자 호환 필드. 최신 worker public 응답에서는 항상 `null` 이다.
- `simulationDraft.existingExperiment`: 레거시 기존 실험 metadata 호환 필드. 최신 worker public 응답에서는 항상 `null` 이다.
- `simulationDraft.draftUpdateAllowed`: 이번 LLM 응답의 `parameter` 를 시뮬레이션 초안에 반영했거나 반영 가능한지 여부. assistant 응답이 없으면 `null`
- `simulationDraft.draftUpdateFailureReason`: 초안 반영이 차단되거나 write가 불필요한 경우의 사유. 예: `missing_current_param`, `empty_current_param`, `simulation_not_editable`, `canonical_contract_downgrade`, `unchanged_parameter_echo`

현재 구현 규칙:
- API 요청 트랜잭션은 같은 세션 행을 잠근 뒤 사용자 메시지를 `pending`으로 저장하고 `chat_message_processing_jobs` outbox 작업을 함께 저장한다. 둘 중 하나라도 실패하면 모두 rollback한다.
- 신규 POST는 LLM proxy를 호출하지 않고 `userMessage.status=pending`, `assistantMessage=null`, `simulationDraft=null`을 즉시 반환한다.
- 별도 chat worker는 `FOR UPDATE SKIP LOCKED`로 outbox 작업을 점유하고 LLM proxy `/llm-api/v1/check-param`을 호출한다. 프로세스가 중단되면 lease가 만료된 작업을 다른 worker가 재점유한다.
- assistant 메시지 저장과 같은 user message row의 `completed` 전환은 한 DB 트랜잭션에서 수행한다. 새 user message row를 만들지 않는다.
- LLM 처리 또는 최종 저장이 실패하고 재시도 한도를 소진하면 같은 user message row와 outbox 작업을 한 트랜잭션에서 `failed`로 종결한다.
- `pending -> completed|failed`만 허용하며 terminal message를 다시 pending으로 되돌리지 않는다.
- 프런트엔드는 `GET /api/v1/chat-sessions/{sessionId}/messages`에서 DB에 저장된 상태를 조회하며 LLM proxy나 worker를 직접 폴링하지 않는다.
- 같은 세션에 LLM 응답 처리 중인 사용자 메시지가 있으면 새 LLM 요청을 시작하지 않고 `409 CONFLICT` 를 반환한다. 단, 처리 중 상태가 10분 이상 지속된 메시지는 실패 상태로 정리하고 다음 요청을 허용한다.
- 먼저 사용자 메시지를 저장한 뒤 LLM 응답 생성을 시도한다. assistant 응답 본문이 비어 있거나 응답 저장에 실패한 메시지는 이후 LLM 대화 이력에서 제외한다.
- 세션에 연결된 시뮬레이션이 없으면 세션 제목 기준 `draft` 시뮬레이션을 생성한다.
- 세션에 연결된 기존 시뮬레이션에 legacy typed/raw 파라미터가 있으면 LLM 요청 payload를 만들기 전에 현재 dictionary skeleton으로 자동 이관해 simulation row를 저장한다. 저장된 공식 case가 없거나 알 수 없으면 유사도 추측 없이 고정 reference `alsi_dendritic`을 사용한다. 값이 충돌하면 legacy payload를 Worker에 임의 전송하지 않고 요청 처리를 실패시키며, 이미 저장한 사용자 메시지는 pending으로 남기지 않고 failed로 종결한다.
- 연결된 시뮬레이션의 현재 파라미터와 최신 사용자 메시지를 LLM proxy `/llm-api/v1/check-param` 으로 전달한다. API 서버는 pfm-llm-worker 를 직접 호출하거나 proxy의 raw `/llm-api/v1/chat/completions` 를 사용하지 않는다.
- Proxy inbound 계약은 호환용 `userId`, `organizationId`를 선택적으로 허용하지만 API 서버는 identity-free subset인 `param`, `msg`, `conversationHistory`, `sessionId`, `chatSessionUuid`, `chatSessionTitle`, `duplicatePendingState` 일곱 필드만 전송한다. Proxy는 두 identity를 Worker에 전달하지 않으며 Worker check-param은 이 정확한 일곱 필드만 허용한다. `WorkbenchChatMessageService`는 `LlmProxyCheckParamRequestDto`로 요청을 생성하고 `AiChatGateway`는 외부 연동 직전 같은 DTO로 다시 투영한다. 내부 payload에 `userId`, `organizationId` 또는 다른 subset 외 필드가 섞이면 값은 폐기하고 필드명만 경고 로그로 남긴다.
- 최신 사용자 메시지는 `msg`, 대화 세션은 `sessionId` 와 `chatSessionUuid` 로 전달하며, 대화 세션 제목은 worker 로깅용 `chatSessionTitle` 로 전달한다. `conversationHistory` 에는 최신 사용자 메시지를 제외한 과거 USER/ASSISTANT 메시지 중 `completed` 상태만 최근 5턴(최대 10개)까지 시간순으로 전달한다.
- 현재 inbound 요청의 `X-Request-ID` 는 같은 값으로 LLM proxy에 전달한다. API 요청 컨텍스트에 요청 ID가 없는 내부 호출이면 API 서버가 별도 값을 만들지 않고 proxy가 계약대로 생성하게 둔다.
- API DB는 `lab_parameter_dictionary_v2` persistence 계약을 유지하지만 Worker 요청 `param`은 수정된 wire 계약인 `lab_parameter_dictionary_v1`을 사용한다. 실제 legacy v1 저장값은 먼저 승인 artifact로 v2에 이관하며, 송신 adapter가 storage-only `_migrationAudit`을 제거하고 `contract`, `alloyType`, `inputTemplate`, `inputTemplateVersion`, `tdbFile`, `parameterDictionaryVersion`, `parameters`의 exact 7-field Worker DTO로 변환한다. 저장 snapshot에 `tdbFile`이 없으면 기존 Lab template-detail 연동으로 선택 template의 검증된 exact TDB 파일명을 조회한다. Lab dictionary/template 응답에서 optional `parameter_label`이 생략되면 API 서버는 표시 metadata만 `null`로 정규화해 Worker item의 필수 `parameterLabel` 필드를 명시한다. 항목은 `inputName`, nullable `parameterLabel`, `value`만 전달하고 배열 순서와 `string|null` literal을 보존한다.
- 세션에 레거시 `DUPLICATE_CONFIRMATION` pending action 이 있으면 저장된 원본 JSON 을 다음 proxy 요청 body 의 `duplicatePendingState` 필드로 첨부할 수 있다. 최신 worker public 응답은 새 duplicate pending state 를 반환하지 않는다.
- LLM proxy/worker 최신 public 정상 응답은 `canRun:boolean`, `parameter:object|null`, `missingFields:array<string>`, `llmResponse:string` 네 필드로 고정된다. 필드 누락·추가 또는 타입 오류가 있는 HTTP 200 응답은 값을 보정하지 않고 `invalid_response_contract` 외부 연동 실패로 격리해 시뮬레이션 초안을 갱신하지 않는다.
- `llmResponse` 는 assistant 메시지 본문으로 저장한다. 신규 외부 응답에서는 `llm_msg`, `message`, `response` 같은 제거된 메시지 필드를 읽지 않는다.
- `parameter` 는 시뮬레이션 parameter cache 저장 대상이다. `parameter` 가 `null` 이거나 빈 객체이면 초안을 덮어쓰지 않는다.
- `parameter.contract="lab_parameter_dictionary_v1"`인 Worker canonical 응답은 위 exact 7-field wire snapshot이며, API adapter는 item/value를 바꾸지 않고 contract만 storage `lab_parameter_dictionary_v2`로 변환해 저장한다. Worker가 반환한 안전한 `tdbFile`도 v2 snapshot에 보존하며 이후 Lab preview/실행 payload의 기본 `tdb_file`로 사용한다. 실행 요청이 별도 `tdbFile`을 지정하면 해당 값이 우선한다.
- canonical 후보는 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED`와 무관하게 root/item shape, family/case, SHA-256 형식, 안전한 `tdbFile`, identity 중복, runtime literal 안전성을 검증한다. 내부 `_legacyMigrationRequestFingerprint`, `_migrationAudit`, unknown contract, canonical·legacy 혼합은 `422 VALIDATION_ERROR`이며 zero-write다. API 서버는 current identity 개수나 최신 Lab version을 하드코딩하지 않으며 Lab 제출 경계가 최종 검증한다.
- canonical 응답은 `canRun=true`이고 `missingFields=[]`일 때만 `ready`, `isExecutable=true`로 parameter/final snapshot과 preview를 함께 저장한다. false이거나 누락 목록이 있으면 `draft`, `isExecutable=false`로 저장하고 final/preview를 제거하며 `missingFields`를 영속화한다. false인데 목록이 비면 내부 `llmValidation`을 사용한다.
- Worker wire를 v2 persistence 형태로 정규화한 뒤 저장된 공개 canonical snapshot과 동일한 `parameter`를 `canRun=false`, `missingFields=[]`로 echo하면 `unchanged_parameter_echo` no-op으로 기존 ready/final/preview를 유지한다. 이 no-op은 canonical에만 적용하며 구 `parameterName+occurrence` 응답은 저장하지 않는다.
- legacy `SimulationParameter` flat shape는 먼저 nested typed 구조로 정규화하고 로컬 typed missing 계산과 설정된 `SimulationPayloadPreprocessor`를 적용한다. 명시적 `alloySystem`이 없어 composition에서 표시값을 만들 때는 solvent와 모든 solute 원소 identifier를 저장 순서와 표기 그대로 연결하며 앞의 두 원소만 남기거나 Title Case로 축약하지 않는다. 이어 현재 dictionary와 선택된 reference template으로 canonical snapshot을 만든 뒤, LLM 결과와 함께 최초 row 기준 full-snapshot CAS 한 번으로 저장한다. 저장된 case가 없거나 알 수 없으면 고정 reference `alsi_dendritic`을 사용한다. 변환 실패 시 simulation row는 갱신하지 않는다.
- 최신 worker 응답에서는 `task_type`, `validation_status`, `backend_action`, `duplicate_pending_state` 를 public JSON 으로 받지 않는다. API 서버는 신규 LLM proxy 응답에서 제거된 metadata 를 해석하거나 새 pending action 으로 복원하지 않는다.
- proxy가 HTTP `200`으로 반환하는 worker 연결 실패 fallback(`canRun=false`, `parameter=<요청 param>`, `missingFields=[]`, `llmResponse="worker 서버 연결 실패"`)은 정상 파라미터 응답과 분리한다. 이 응답의 `parameter` 는 시뮬레이션 cache 저장 후보로 사용하지 않으며 기존 초안, 실행 가능 상태와 status를 유지한다.
- worker의 `WorkerErrorResponse` 또는 proxy 자체 `ProxyErrorResponse`가 4xx/5xx로 반환되면 정상 네 필드 DTO로 해석하지 않는다. body에 제공된 `requestId`, `errorCode`, 세부 오류 개수와 field만 구조화 로그에 남기고 기존 LLM 실패 fallback 정책을 적용한다. body에 `requestId`가 없는 proxy 자체 오류는 현재 요청의 공통 `request_id`와 upstream 응답 header 로그로 추적한다.
- LLM proxy 호출 실패 시에는 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED=true` 일 때 로컬 검증 메시지와 로컬 `missingFields` 를 보조 응답으로 만들며 초안 갱신은 수행하지 않는다. `false` 이면 로컬 `canRun` 은 `null`, `missingFields` 는 빈 목록으로 반환하고 요청 파라미터를 그대로 보조 응답에 포함하되 내부 실패 모델로 표시해 초안 갱신을 차단한다.

Status Code:
- `202`: 메시지와 비동기 처리 작업 저장 성공. 같은 `clientMessageId`의 terminal 멱등 응답도 같은 status code를 사용한다.
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 세션 없음
- `409`: 같은 세션의 이전 사용자 메시지가 아직 LLM 응답 처리 중이거나 시뮬레이션 full-snapshot CAS/활성 job 조건이 충돌함
- `422`: 요청 본문, Worker canonical 계약 또는 legacy 자동 이관 검증 실패
- `502`: 자동 이관 또는 Worker `tdbFile` 보강에 사용한 Lab dictionary/template 응답 계약 오류
- `503`: 자동 이관 또는 Worker 요청에 필요한 Lab dictionary/template 조회 일시 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음
- `CONFLICT`: 이전 사용자 메시지의 LLM 응답 처리가 아직 진행 중임
- `LEGACY_PARAMETER_MIGRATION_CONFLICT`: 동시 변경 또는 활성 job으로 simulation row 저장 실패

## PUT /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback

설명:
ADMIN 또는 KMU_CMSL 사용자가 AI assistant 메시지에 좋아요/싫어요 피드백을 저장한다. 사용자가 피드백을 누르지 않는 경우에는 DB row를 만들지 않으며, 같은 사용자가 같은 메시지에 다시 피드백을 보내면 기존 row를 갱신한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID
- `messageId` (`string`, required): AI assistant 메시지 UUID

Request Query:
- 없음

Request Body:
- `feedbackType` (`string`, required): 피드백 유형. 값은 `LIKE`, `DISLIKE`

Response `200 OK`:

```json
{
  "feedbackId": "feedback-uuid",
  "messageId": "assistant-message-uuid",
  "raterAccountId": "account-uuid",
  "feedbackType": "LIKE",
  "createdAt": "2026-07-11T12:30:00Z",
  "updatedAt": "2026-07-11T12:30:00Z"
}
```

Response Fields:
- `feedbackId`: AI 채팅 메시지 피드백 UUID
- `messageId`: 평가 대상 assistant 메시지 UUID
- `raterAccountId`: 피드백을 남긴 사용자 UUID
- `feedbackType`: 저장된 피드백 유형
- `createdAt`: 피드백 최초 생성 시각
- `updatedAt`: 피드백 최종 갱신 시각

현재 구현 규칙:
- 이 API는 AI 학습용 원천 데이터를 DB에 남기기 위한 기능이며, 현재 사용자 화면용 집계 응답은 제공하지 않는다.
- 피드백은 assistant 메시지에만 남길 수 있다. user 또는 system 메시지에 대한 요청은 `400 VALIDATION_ERROR`로 거부한다.
- 기능 사용 권한은 `ADMIN`, `KMU_CMSL` 역할에만 있다.
- 대화 세션 접근 권한은 기존 워크벤치 접근 규칙을 따른다. ADMIN은 전체 세션에 접근할 수 있고, KMU_CMSL 사용자는 본인이 접근 가능한 세션에 대해서만 피드백을 남길 수 있다.
- 같은 사용자와 같은 assistant 메시지 조합은 하나의 피드백 row만 유지한다.

Status Code:
- `200`: 피드백 저장 또는 갱신 성공
- `400`: assistant 메시지가 아닌 대상에 피드백 요청
- `401`: 인증 실패
- `403`: 기능 사용 권한 없음 또는 세션 접근 권한 없음
- `404`: 세션 또는 메시지 없음
- `422`: 요청 본문 검증 실패

Error:
- `VALIDATION_ERROR`: assistant 메시지가 아닌 대상 또는 요청 본문 검증 실패
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 기능 사용 권한 없음 또는 세션 접근 권한 없음
- `NOT_FOUND`: 세션 또는 메시지 없음

## GET /api/v1/simulation-parameter-dictionary

설명:
Lab Server의 최신 parameter dictionary를 조회해 수동 편집 화면에 camelCase 계약으로 반환한다. 이 API는 case 기본값이 없는 `value=null` empty-form 골격을 제공하며 실행 작업이나 입력 파일을 만들지 않는다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, optional): JWT 로그인 인증. `X-API-Key`가 유효하지 않으면 필수다.
- `X-API-Key: {apiKey}` (`string`, optional): `API_SERVER_API_KEY`와 일치하는 고정 API Key. 설정값이 비어 있으면 비활성화되며 JWT 로그인이 필수다.

Response Header:
- `X-New-Access-Token` (`string`, optional): Bearer JWT로 인증한 경우에만 갱신된 access token을 반환한다. API Key 인증에는 발급하지 않는다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "dictionaryVersion": "<current-dictionary-version>",
  "sourceFile": "AA_PFM_input_dictionary.json",
  "schemaVersion": "1.0",
  "generatedBy": {"name": "json_maker.py", "version": "1.5.0"},
  "runtimeContract": {"analysis_mode": "embedded_baseline"},
  "sources": [],
  "parameters": [
    {
      "inputName": "COOLRATE",
      "actualInputName": "COOLRATE",
      "parameterLabel": null,
      "readerContract": {"recognized": true, "kind": "scalar"},
      "observations": []
    }
  ],
  "arrayGroups": [],
  "unresolvedLabels": ["COOLRATE"],
  "summary": {"parameter_count": 260},
  "requestPayload": {
    "parameterDictionaryVersion": "<current-dictionary-version>",
    "parameters": [
      {
        "inputName": "COOLRATE",
        "actualInputName": "COOLRATE",
        "parameterLabel": null,
        "value": null
      }
    ]
  }
}
```

Response Fields:
- `dictionaryVersion`: current canonical JSON raw bytes의 64자리 lowercase SHA-256 버전
- `sourceFile`: `AA_PFM_input_dictionary.json`
- `schemaVersion`: 현재 `1.0`
- `parameters[].inputName`: 대문자 canonical identity
- `parameters[].actualInputName`: 최신 maker 분석 source에서 보존한 실제 대소문자 철자. create/update identity가 아니다.
- `parameters[].parameterLabel`: nullable 표시 metadata. identity가 아니다.
- `parameters[].readerContract`, `observations`: Lab reader metadata. 자유 형식 nested metadata key는 Lab snake_case를 보존하므로 observation에는 maker 1.3.0의 `effective_input_name`과 occurrence별 optional `source_input_name`이 포함될 수 있다.
- `unresolvedLabels`: `parameterLabel=null`인 canonical identity 목록
- `summary.parameter_count`: `parameters`와 `requestPayload.parameters`의 항목 수. 예시 source에서는 `260`이지만 source assignment와 길이 제어값에 따라 달라지며 계약 상수가 아니다.
- `requestPayload.parameterDictionaryVersion`: 최상위 `dictionaryVersion`과 같은 값
- `requestPayload.parameters[]`: PUT 요청으로 복사할 `inputName`, required exact `actualInputName`, nullable `parameterLabel`, `value=null` empty-form

현재 구현 규칙:
- `inputName`이 프론트, API 저장과 Lab outbound의 유일한 identity다. `parameterName+occurrence`는 legacy migration artifact 내부에서만 사용한다.
- API 서버는 root와 필수 nested field, version, count, uppercase identity 중복, `actual_input_name.upper() == input_name`, nullable label과 초기 `value=null` 불변식을 검증한다. Dictionary definition의 `actual_input_name`은 nullable이고 request skeleton의 `actual_input_name`은 필수이며, definition에 값이 있으면 exact 철자도 같아야 한다. definition과 request skeleton의 optional `parameter_label`은 생략할 수 있지만 그 밖의 미정의 field는 허용하지 않는다.
- 생략된 `parameter_label`은 `null`로 정규화한다. `summary.parameter_count == parameters.length == requestPayload.parameters.length`이고 두 parameter 배열의 inputName과 정규화된 label 순서가 같아야 한다.
- Indexed `readerContract`는 내부 `runtime_family`, `index`, `length_parameter`, `minimum_index`, `storage_maximum`, `parser_index_maximum`의 family 일관성을 검증한다. `AB`/`WF`의 유효 길이는 `NABT`, phase 계열 family의 유효 길이는 `NPHAT`가 결정하며 현재 parameter 개수나 관측된 최대 suffix를 고정하지 않는다.
- 신규 PUT과 실행 직전 stale-version 조정은 exact skeleton identity 외에도 live indexed reader family가 허용하고 같은 snapshot의 길이 제어값 안에 있는 identity를 받는다. 동적 identity의 `parameterLabel`은 과거 이름이나 인접 label에서 추정하지 않고 `null`로 둔다.
- Lab snake_case 응답은 API 서버 응답에서 camelCase로 변환된다. `actualInputName`은 React key가 아닌 runtime 철자 metadata지만 copy-ready 응답, 수동 PUT, 저장 snapshot과 Lab simulation 생성 payload에서는 반드시 보존한다. 기존 저장 snapshot과 Worker 응답에 필드가 없으면 실행 직전 current dictionary reconcile이 exact 값을 보강하고 Worker wire payload에서는 제외한다.
- API 서버는 `LabRequestPathFactory`, `LabRequestLogDefinitionFactory`, `LabServerRestGateway`, `LabServerGateway`를 거쳐 공개 Lab Gateway의 동일 경로를 API key와 고정 30초 timeout으로 호출한다. 읽기 재시도 정책을 적용하고 parameter value를 제외한 dictionary version과 count만 운영 로그 요약에 남긴다.

Status Code:
- `200`: 조회 및 upstream 계약 검증 성공
- `401`: 인증 실패
- `502`: Lab 호출 실패 또는 dictionary 응답 계약 불일치
- `503`: Lab 일시 연결 불가, timeout 또는 Lab `503`

Error:
- `UNAUTHORIZED`: 인증 실패
- `LAB_PARAMETER_DICTIONARY_UNAVAILABLE`: Lab을 일시적으로 조회할 수 없거나 adapter 응답 객체를 확인할 수 없음
- `UPSTREAM_LAB_ERROR`: Lab dictionary 조회 실패
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab dictionary 응답 shape 또는 identity 불변식 위반

## GET /api/v1/simulation-input-templates

설명:
Lab Server가 simulation create에 승인한 공식 입력 템플릿 목록을 camelCase 계약으로 반환한다. 목록은 filesystem 자동 탐색 결과가 아니라 원본 `AA_PFM_input.TXT`를 읽어 유효성을 확인한 7개 allowlist다. 이 API는 실행 작업, staging 파일 또는 lifecycle 상태를 만들지 않는다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, optional): JWT 로그인 인증. `X-API-Key`가 유효하지 않으면 필수다.
- `X-API-Key: {apiKey}` (`string`, optional): `API_SERVER_API_KEY`와 일치하는 고정 API Key. 설정값이 비어 있으면 비활성화되며 JWT 로그인이 필수다.

Response Header:
- `X-New-Access-Token` (`string`, optional): Bearer JWT로 인증한 경우에만 갱신된 access token을 반환한다. API Key 인증에는 발급하지 않는다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "templateCount": 7,
  "templates": [
    {
      "inputTemplate": "alfemnsi_recycle",
      "alloyType": "aluminum"
    },
    {
      "inputTemplate": "alsi_dendritic",
      "alloyType": "aluminum"
    },
    {
      "inputTemplate": "alsi_eutectic",
      "alloyType": "aluminum"
    },
    {
      "inputTemplate": "benchmark_5comp",
      "alloyType": "aluminum"
    },
    {
      "inputTemplate": "3d_surface_nucleation",
      "alloyType": "ndfeb"
    },
    {
      "inputTemplate": "spot_nucleation",
      "alloyType": "ndfeb"
    },
    {
      "inputTemplate": "surface_nucleation",
      "alloyType": "ndfeb"
    }
  ]
}
```

Response Fields:
- `templateCount`: `templates` 길이. 현재 `7`
- `templates[].inputTemplate`: Lab simulation create에 허용된 exact case slug
- `templates[].alloyType`: 해당 case의 family. `aluminum` 또는 `ndfeb`

현재 구현 규칙:
- API 서버는 `templateCount == templates.length`, exact nested shape, slug 중복 금지, 공식 7개 case와 family 대응을 검증한다.
- 배열 순서는 Lab 응답을 보존한다. 프론트는 filesystem 이름을 추정하거나 목록 밖의 case를 추가하지 않는다.
- Lab snake_case `template_count`, `input_template`, `alloy_type`은 공개 응답에서 camelCase로 변환된다.
- API 서버는 path factory, 비민감 로그 정의, REST gateway와 facade를 거쳐 공개 Lab Gateway의 목록 경로를 API key와 고정 30초 timeout으로 호출한다. 읽기 재시도 정책을 적용하고 운영 로그 응답 요약에는 `template_count`만 남긴다.

Status Code:
- `200`: 조회 및 upstream 계약 검증 성공
- `401`: 인증 실패
- `502`: Lab 호출 실패 또는 목록 응답 계약 불일치
- `503`: Lab 일시 연결 불가, timeout 또는 Lab `503`

Error:
- `UNAUTHORIZED`: 인증 실패
- `LAB_SIMULATION_INPUT_TEMPLATE_UNAVAILABLE`: Lab을 일시적으로 조회할 수 없거나 adapter 응답 객체를 확인할 수 없음
- `UPSTREAM_LAB_ERROR`: Lab 입력 템플릿 목록 조회 실패
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab 목록 응답 shape, allowlist 또는 family 불변식 위반

## GET /api/v1/simulation-input-templates/{inputTemplate}

설명:
선택한 공식 case의 현재 active assignment를 public parameter identity로 변환한 default-filled 상세 정보를 반환한다. `requestPayload.parameters[].value`는 원본 템플릿의 현재 runtime literal 또는 `null`이며, 프론트가 편집을 시작하는 권위 있는 기본값이다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, optional): JWT 로그인 인증. `X-API-Key`가 유효하지 않으면 필수다.
- `X-API-Key: {apiKey}` (`string`, optional): `API_SERVER_API_KEY`와 일치하는 고정 API Key. 설정값이 비어 있으면 비활성화되며 JWT 로그인이 필수다.

Response Header:
- `X-New-Access-Token` (`string`, optional): Bearer JWT로 인증한 경우에만 갱신된 access token을 반환한다. API Key 인증에는 발급하지 않는다.

Request Path:
- `inputTemplate` (`string`, required): 목록 API가 반환한 exact slug 중 하나. 대소문자를 정규화하지 않는다.

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "inputTemplate": "alsi_dendritic",
  "alloyType": "aluminum",
  "dictionaryVersion": "<current-dictionary-version>",
  "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
  "tdbFile": "Al2022_GIGA_pycalphad.TXT",
  "parameterCount": 120,
  "requestPayload": {
    "simulationName": null,
    "alloyType": "aluminum",
    "inputTemplate": "alsi_dendritic",
    "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
    "tdbFile": "Al2022_GIGA_pycalphad.TXT",
    "parameterDictionaryVersion": "<current-dictionary-version>",
    "parameters": [
      {
        "inputName": "NABT",
        "actualInputName": "nABT",
        "parameterLabel": "Number of alloy elements",
        "value": "2"
      },
      {
        "inputName": "AB1",
        "actualInputName": "AB1",
        "parameterLabel": "Alloy element",
        "value": "AL"
      },
      {
        "inputName": "COOLRATE",
        "actualInputName": "COOLRATE",
        "parameterLabel": null,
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

Response Fields:
- `inputTemplate`: 요청한 exact case slug
- `alloyType`: 선택 case의 family
- `dictionaryVersion`: 현재 public parameter mapping의 64자리 lowercase SHA-256
- `inputTemplateVersion`: 선택한 `AA_PFM_input.TXT` raw bytes의 64자리 lowercase SHA-256 precondition token
- `tdbFile`: 선택 case에 연결된 기본 TDB의 안전한 exact 파일명
- `parameterCount`: `requestPayload.parameters` 길이. 현재 `120`
- `requestPayload.simulationName`: 조회 응답에서 항상 `null`. API 서버의 수동 parameter PUT 값이 아니다.
- `requestPayload.alloyType`: 최상위 `alloyType`과 같은 값
- `requestPayload.inputTemplate`: 최상위 `inputTemplate`과 같은 값
- `requestPayload.inputTemplateVersion`: 최상위 `inputTemplateVersion`과 같은 값
- `requestPayload.tdbFile`: 최상위 `tdbFile`과 같은 선택 case 기본 TDB 파일명
- `requestPayload.parameterDictionaryVersion`: 최상위 `dictionaryVersion`과 같은 값
- `requestPayload.parameters[]`: 전체 public identity와 선택 case의 현재 기본 runtime literal. inactive, absent 또는 disabled-placeholder-only identity는 `null`
- `requestPayload.mpiNodes`: 초기 빈 배열. 수동 parameter PUT이 아니라 실행 작업 생성 시 사용할 선택 자원 값
- `unmappedInputNames`: 선택 case의 active assignment 중 public identity가 없는 실제 이름. PUT 또는 Lab create key가 아니다.

항상 다음 관계가 성립한다.

```text
parameterCount == requestPayload.parameters.length
requestPayload.inputTemplate == inputTemplate
requestPayload.alloyType == alloyType
requestPayload.inputTemplateVersion == inputTemplateVersion
requestPayload.tdbFile == tdbFile
requestPayload.parameterDictionaryVersion == dictionaryVersion
requestPayload.simulationName == null
requestPayload.mpiNodes == []
```

현재 구현 규칙:
- non-null 기본값은 JSON number/boolean으로 변환하지 않은 exact string이다. API 서버도 타입·기호·alias를 변환하지 않는다.
- 기본 literal은 양끝 공백, 공백만 있는 값, CR/LF, `!`, 따옴표 없는 내부 공백/`=`, 닫히지 않은 따옴표를 허용하지 않는다. 같은 따옴표로 닫힌 literal의 내부 공백은 허용한다.
- 같은 uppercase `inputName`을 중복할 수 없고 `parameterLabel`은 nullable 표시 metadata다.
- API 서버는 현재 운영 개수 `120`을 계약 상수로 고정하지 않고 live 상세 응답의 양수 `parameterCount`와 `requestPayload.parameters.length` 일치 여부를 검증한다.
- API 서버는 최상위와 `requestPayload`의 `tdbFile`이 같고 내부 경로가 아닌 안전한 exact 파일명인지 검증한 뒤 변환 없이 보존한다.
- 선택 case에 실제 assignment가 없거나 disabled placeholder만 있으면 `value=null`이다. API 서버는 숨겨진 기본값을 추정하지 않는다.
- 응답에는 rendered input, line number, filesystem path 또는 parser 내부 상태를 포함하지 않는다.
- 프론트가 수동 PUT을 만들 때는 `requestPayload`에서 `alloyType`, `inputTemplate`, `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters`만 복사한다. `simulationName`과 `mpiNodes`는 PUT 필드가 아니다.
- API 서버는 exact slug를 안전한 단일 path segment로 검증하고 공개 Lab Gateway의 상세 경로를 API key와 고정 30초 timeout으로 호출한다. 읽기 재시도 정책을 적용하며 운영 로그에는 slug, family, 두 version과 parameter count만 남기고 parameter value는 제외한다.

Status Code:
- `200`: 조회 및 upstream 계약 검증 성공
- `401`: 인증 실패
- `404`: 안전하지 않거나 승인되지 않은 exact template slug
- `502`: Lab 호출 실패 또는 상세 응답 계약 불일치
- `503`: Lab 일시 연결 불가, timeout 또는 Lab `503`

Error:
- `UNAUTHORIZED`: 인증 실패
- `SIMULATION_INPUT_TEMPLATE_NOT_FOUND`: 안전하지 않거나 승인되지 않은 template slug 또는 Lab 상세 `404`
- `LAB_SIMULATION_INPUT_TEMPLATE_UNAVAILABLE`: Lab을 일시적으로 조회할 수 없거나 adapter 응답 객체를 확인할 수 없음
- `UPSTREAM_LAB_ERROR`: Lab 입력 템플릿 상세 조회 실패
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab 상세 응답 shape, identity 또는 버전 불변식 위반

## POST /api/v1/simulation-input-previews

설명:
Lab simulation create와 동일한 JSON 계약을 공개 Lab Gateway에 전달하고, 실제 생성될 UTF-8 `AA_PFM_input.TXT` 전체 원문을 미리보기한다. Job, staging directory, input file, build process 또는 lifecycle 상태를 생성하거나 저장하지 않는다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, optional): JWT 로그인 인증. `X-API-Key`가 유효하지 않으면 필수다.
- `X-API-Key: {apiKey}` (`string`, optional): `API_SERVER_API_KEY`와 일치하는 고정 API Key. 설정값이 비어 있으면 비활성화되며 JWT 로그인이 필수다.

Response Header:
- `X-New-Access-Token` (`string`, optional): Bearer JWT로 인증한 경우에만 갱신된 access token을 반환한다. API Key 인증에는 발급하지 않는다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:

```json
{
  "simulationName": "AlSi_preview01",
  "alloyType": "aluminum",
  "inputTemplate": "alsi_dendritic",
  "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
  "tdbFile": "Al2022_GIGA_pycalphad.TXT",
  "parameterDictionaryVersion": "<current-dictionary-version>",
  "parameters": [
    {
      "inputName": "COOLRATE",
      "actualInputName": "COOLRATE",
      "parameterLabel": null,
      "value": "-20.0D0"
    }
  ],
  "mpiNodes": []
}
```

Request Fields:
- `simulationName` (`string`, required): `^[A-Za-z][A-Za-z0-9_]*$`, 1~50자. 미리보기는 이름 중복을 조회하거나 예약하지 않는다.
- `alloyType` (`string`, optional, default `aluminum`): `aluminum` 또는 `ndfeb`.
- `inputTemplate` (`string`, required): 공식 7개 case 중 하나이며 `alloyType`과 일치해야 한다.
- `inputTemplateVersion` (`string|null`, optional, default `null`): 제공 시 선택 template raw bytes의 64자리 lowercase SHA-256 precondition token.
- `tdbFile` (`string|null`, optional, default `null`): current Lab TDB catalog의 exact 파일명. `null`이면 template 기본 TDB를 사용한다.
- `parameterDictionaryVersion` (`string`, required): current Lab dictionary의 64자리 lowercase SHA-256.
- `parameters` (`array`, required, 최대 1000개): 일부 또는 전체 public parameter identity. 빈 배열도 허용한다.
- `parameters[].inputName` (`string`, required): dictionary가 반환한 uppercase canonical identity.
- `parameters[].actualInputName` (`string`, required): dictionary가 반환한 exact runtime 철자. `inputName`과 대소문자 비민감으로 같고 current dictionary 값과 정확히 일치해야 한다.
- `parameters[].parameterLabel` (`string|null`, optional): nullable 표시 metadata이며 identity가 아니다.
- `parameters[].value` (`string|null`, required): `null`이면 template 값을 유지하고, non-null이면 변환하지 않은 runtime literal을 overlay한다.
- `mpiNodes` (`array<string>`, optional, default `[]`): 비어 있으면 Lab의 live worker 자동 선택을 사용한다.

Response `200 OK`:

```json
{
  "preview": "! rendered AA_PFM_input.TXT\nCOOLRATE=-20.0D0\n"
}
```

Response Fields:
- `preview`: 요청이 생성할 UTF-8 `AA_PFM_input.TXT` 전체 문자열. 선택 template, non-null parameter overlay/append와 provenance comment를 포함한다.

현재 구현 규칙:
- Controller는 인증과 DTO 전달만 처리하고 `WorkbenchSimulationInputConversionService`가 공개 DTO를 Lab snake_case `SimulationRequest`로 변환한다.
- `LabServerGateway`는 공개 Lab Gateway `POST /api/v1/simulation-input-previews`에 Gateway API Key를 포함해 실제 호출한다. Timeout은 30초다.
- 이 Lab endpoint는 DB·파일·작업 상태를 변경하지 않는 read-only rendering이므로 설정된 안전한 조회 재시도 정책을 사용한다. Preview 성공 후 실제 create는 source와 validation을 다시 수행한다.
- `preview` 원문과 `parameters[].value`는 운영 로그 request/response summary에 남기지 않는다. 로그에는 case/family/version, parameter 개수, non-null 값 개수와 MPI node 개수만 기록한다.
- API 서버는 Lab 성공 응답이 정확히 `preview:string` 한 필드인지 검증한다.

Status Code:
- `200`: Lab 렌더링 및 응답 계약 검증 성공
- `401`: API 서버 인증 실패
- `422`: 공개 DTO 검증 실패 또는 Lab의 template/version/identity/literal/runtime 검증 실패
- `502`: Lab 호출 실패 또는 미리보기 성공 응답 계약 불일치
- `503`: Lab 연결 실패, timeout 또는 Lab `503`

Error:
- `UNAUTHORIZED`: API 서버 인증 실패
- `SIMULATION_INPUT_VALIDATION_ERROR`: Lab이 요청 내용을 `422`로 거부
- `LAB_SIMULATION_INPUT_CONVERSION_UNAVAILABLE`: Lab 입력 변환 기능에 일시적으로 연결할 수 없음
- `UPSTREAM_LAB_ERROR`: 그 밖의 Lab 미리보기 호출 실패
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab 성공 응답이 exact 미리보기 계약과 다름

## POST /api/v1/simulation-input-payloads

설명:
UTF-8 `AA_PFM_input.TXT` 전체 원문을 current Lab parameter dictionary의 public identity 배열로 변환한다. 파일만으로 확정할 수 없는 simulation 이름, template, alloy family, TDB 또는 MPI metadata는 추정하지 않는다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, optional): JWT 로그인 인증. `X-API-Key`가 유효하지 않으면 필수다.
- `X-API-Key: {apiKey}` (`string`, optional): `API_SERVER_API_KEY`와 일치하는 고정 API Key. 설정값이 비어 있으면 비활성화되며 JWT 로그인이 필수다.

Response Header:
- `X-New-Access-Token` (`string`, optional): Bearer JWT로 인증한 경우에만 갱신된 access token을 반환한다. API Key 인증에는 발급하지 않는다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:

```json
{
  "content": "! AA_PFM_input.TXT\nCOOLRATE=-20.0D0\n"
}
```

Request Fields:
- `content` (`string`, required): 변환할 UTF-8 `AA_PFM_input.TXT` 전체 문자열. `null`과 미정의 추가 top-level field는 허용하지 않는다.

Response `200 OK`:

```json
{
  "dictionaryVersion": "<current-dictionary-version>",
  "parameterCount": 120,
  "requestPayload": {
    "parameterDictionaryVersion": "<current-dictionary-version>",
    "parameters": [
      {
        "inputName": "COOLRATE",
        "actualInputName": "COOLRATE",
        "parameterLabel": null,
        "value": "-20.0D0"
      },
      {
        "inputName": "AB1",
        "actualInputName": "AB1",
        "parameterLabel": "Alloy element",
        "value": null
      }
    ]
  },
  "unmappedInputNames": [
    "LATENT_HEAR_FACTOR"
  ]
}
```

Response Fields:
- `dictionaryVersion`: 변환 시점 current dictionary의 64자리 lowercase SHA-256.
- `parameterCount`: current dictionary 전체 identity 개수이며 `requestPayload.parameters.length`와 같다.
- `requestPayload.parameterDictionaryVersion`: 최상위 `dictionaryVersion`과 같은 값.
- `requestPayload.parameters`: current dictionary 전체 ordered identity 배열. 입력의 active last assignment는 exact runtime literal이고 파일에 없는 identity는 `null`이다.
- `requestPayload.parameters[].inputName`: current dictionary의 uppercase canonical identity.
- `requestPayload.parameters[].actualInputName`: current dictionary가 반환한 exact runtime 철자. 수동 PUT에 변경 없이 포함해야 한다.
- `requestPayload.parameters[].parameterLabel`: nullable 표시 metadata이며 identity가 아니다.
- `requestPayload.parameters[].value`: 변환한 exact runtime literal 또는 `null`.
- `unmappedInputNames`: current dictionary에 없는 active actual input 이름 목록. Create body에 직접 넣을 수 있는 key가 아니다.

현재 구현 규칙:
- `WorkbenchSimulationInputConversionService`는 Lab snake_case 응답을 camelCase 공개 DTO로 변환하면서 exact root/nested shape, 두 dictionary version 일치, 양수 count와 배열 길이 일치, identity 중복, runtime literal, 미매핑 이름 목록을 검증한다.
- 배열 순서, `inputName` identity, nullable label과 `string|null` 값은 Lab 응답 그대로 보존한다. API 서버는 label 유사도나 alias로 identity를 추정하지 않는다.
- `LabServerGateway`는 공개 Lab Gateway `POST /api/v1/simulation-input-payloads`에 Gateway API Key를 포함해 실제 호출한다. Timeout은 30초다.
- 이 변환은 DB·파일·작업 상태를 변경하지 않으므로 설정된 안전한 조회 재시도 정책을 사용한다.
- 요청 `content`, 변환된 parameter 값, `unmappedInputNames`는 운영 로그 summary에 남기지 않는다. 로그에는 입력 UTF-8 byte 크기와 응답 dictionary version/count만 기록한다.

Status Code:
- `200`: Lab 변환 및 응답 계약 검증 성공
- `401`: API 서버 인증 실패
- `422`: 공개 DTO 검증 실패 또는 Lab의 assignment/literal 해석 실패
- `502`: Lab 호출 실패 또는 변환 성공 응답 계약 불일치
- `503`: Lab 연결 실패, timeout 또는 Lab `503`

Error:
- `UNAUTHORIZED`: API 서버 인증 실패
- `SIMULATION_INPUT_VALIDATION_ERROR`: Lab이 입력 원문을 `422`로 거부
- `LAB_SIMULATION_INPUT_CONVERSION_UNAVAILABLE`: Lab 입력 변환 기능에 일시적으로 연결할 수 없음
- `UPSTREAM_LAB_ERROR`: 그 밖의 Lab 역변환 호출 실패
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab 성공 응답의 version/count/identity/literal 계약이 올바르지 않음

## GET /api/v1/thermodynamic-databases

설명:
실행 작업 생성 시 임의로 선택할 수 있는 현재 Lab 열역학 데이터베이스 파일 목록을 camelCase 계약으로 반환한다. 이 목록은 template 또는 alloy family와 결합된 allowlist가 아니며, 클라이언트는 반환된 exact 파일명 중 하나를 실행 요청의 `tdbFile`로 선택할 수 있다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, optional): JWT 로그인 인증. `X-API-Key`가 유효하지 않으면 필수다.
- `X-API-Key: {apiKey}` (`string`, optional): `API_SERVER_API_KEY`와 일치하는 고정 API Key. 설정값이 비어 있으면 비활성화되며 JWT 로그인이 필수다.

Response Header:
- `X-New-Access-Token` (`string`, optional): Bearer JWT로 인증한 경우에만 갱신된 access token을 반환한다. API Key 인증에는 발급하지 않는다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "databaseCount": 2,
  "tdbFiles": [
    "Al2022_GIGA_pycalphad.TXT",
    "NDFEB_minimal.TDB"
  ]
}
```

Response Fields:
- `databaseCount`: `tdbFiles` 길이
- `tdbFiles`: 최소 한 개이며 대소문자 비구분 파일명 순으로 정렬되고 중복이 없는 안전한 exact `.TDB`/`.TXT` 파일명 목록. 내부 디렉터리 또는 절대 경로는 포함하지 않는다.

현재 구현 규칙:
- API 서버는 공개 Lab Gateway `GET /api/v1/thermodynamic-databases`를 API key, 고정 30초 timeout과 조회 재시도 정책으로 호출한다.
- Lab snake_case `database_count`, `tdb_files`는 공개 응답에서 `databaseCount`, `tdbFiles`로 변환된다.
- API 서버는 exact root shape, count, 정렬, 중복 금지와 경로 구분자 없는 파일명 안전성을 검증한다.
- 목록은 DB에 별도 catalog table이나 simulation parameter로 저장하지 않는다. 실행 요청에서 선택한 값만 제출 snapshot의 선택적 `tdb_file`로 보존한다.
- 특정 template/family에 대응하는 TDB를 API 서버가 추론하거나 제한하지 않는다. 현재 목록에 존재하는 exact 파일명이면 어떤 공식 template 실행에서도 전달한다.

Status Code:
- `200`: 조회 및 upstream 계약 검증 성공
- `401`: 인증 실패
- `502`: Lab catalog source 실패 또는 응답 계약 불일치
- `503`: Lab Gateway 연결 실패, timeout 또는 Lab `503`

Error:
- `UNAUTHORIZED`: 인증 실패
- `LAB_THERMODYNAMIC_DATABASE_UNAVAILABLE`: Lab catalog를 일시적으로 조회할 수 없거나 adapter 응답 객체를 확인할 수 없음
- `UPSTREAM_LAB_ERROR`: Lab catalog source 조회 실패
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab catalog 응답 shape, count, 정렬 또는 파일명 불변식 위반

## GET /api/v1/thermodynamic-databases/{tdbFile}/preview

설명:
현재 Lab catalog에 있는 선택 TDB 파일의 원문을 UTF-8 text와 원본 metadata로 반환한다. 이 API는 TDB 파일을 DB에 저장하거나 수정하지 않는 read-only proxy이며, 실행 template·alloy family와의 과학적 호환성을 추론하지 않는다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, optional): JWT 로그인 인증. `X-API-Key`가 유효하지 않으면 필수다.
- `X-API-Key: {apiKey}` (`string`, optional): `API_SERVER_API_KEY`와 일치하는 고정 API Key. 설정값이 비어 있으면 비활성화되며 JWT 로그인이 필수다.

Response Header:
- `X-New-Access-Token` (`string`, optional): Bearer JWT로 인증한 경우에만 갱신된 access token을 반환한다. API Key 인증에는 발급하지 않는다.

Request Path:
- `tdbFile` (`string`, required): 목록 API가 반환한 exact `.TDB` 또는 `.TXT` 파일명. 경로 구분자, 줄바꿈, 앞뒤 공백을 포함한 값은 Lab 호출 전에 찾을 수 없음으로 처리한다.

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "tdbFile": "Al2022_GIGA_pycalphad.TXT",
  "content": "ELEMENT AL ...",
  "contentEncoding": "utf-8",
  "mediaType": "text/plain",
  "sizeBytes": 1048576
}
```

Response Fields:
- `tdbFile`: 요청한 exact TDB 파일명
- `content`: source bytes를 변형 없이 UTF-8로 decode한 전체 TDB text
- `contentEncoding`: 항상 `utf-8`
- `mediaType`: 항상 `text/plain`
- `sizeBytes`: 원본 TDB 파일의 byte 크기

현재 구현 규칙:
- API 서버는 공개 Lab Gateway `GET /api/v1/thermodynamic-databases/{tdb_file}/preview`를 API key, 고정 30초 timeout과 조회 재시도 정책으로 호출한다.
- 외부 요청 path의 파일명은 단일 path segment인지 검증한 뒤 URL encoding하며, Lab response의 `tdb_file`이 요청값과 정확히 같아야 한다.
- Lab snake_case field를 공개 camelCase DTO로 변환하고, `contentEncoding`, `mediaType`, `sizeBytes == len(content UTF-8 bytes)`를 포함한 exact response shape를 검증한다.
- 운영 로그에는 `tdb_file`, `size_bytes`만 기록하며 TDB 원문은 기록하지 않는다.

Status Code:
- `200`: 조회 및 upstream 계약 검증 성공
- `401`: 인증 실패
- `404`: 안전하지 않거나 현재 Lab catalog에 없는 TDB 파일
- `502`: Lab source 실패 또는 응답 계약 불일치
- `503`: Lab Gateway 연결 실패, timeout, Lab `503` 또는 adapter 응답 부재

Error:
- `UNAUTHORIZED`: 인증 실패
- `THERMODYNAMIC_DATABASE_NOT_FOUND`: 안전하지 않은 파일명 또는 Lab preview `404`
- `LAB_THERMODYNAMIC_DATABASE_UNAVAILABLE`: Lab TDB 상세 정보를 일시적으로 조회할 수 없거나 adapter 응답 객체를 확인할 수 없음
- `UPSTREAM_LAB_ERROR`: Lab TDB preview source 조회 실패
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab preview의 root shape, 파일명, encoding, media type 또는 byte 크기 불변식 위반

## GET /api/v1/thermodynamic-databases/{tdbFile}/capabilities

설명:
선택 TDB가 선언한 전체 원소와 상, 그리고 각 상이 허용하는 원소 목록을 반환한다. 응답은 TDB 선언의 read-only view이며, 특정 simulation template 또는 alloy가 과학적으로 호환되는지 보증하지 않는다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, optional): JWT 로그인 인증. `X-API-Key`가 유효하지 않으면 필수다.
- `X-API-Key: {apiKey}` (`string`, optional): `API_SERVER_API_KEY`와 일치하는 고정 API Key. 설정값이 비어 있으면 비활성화되며 JWT 로그인이 필수다.

Response Header:
- `X-New-Access-Token` (`string`, optional): Bearer JWT로 인증한 경우에만 갱신된 access token을 반환한다. API Key 인증에는 발급하지 않는다.

Request Path:
- `tdbFile` (`string`, required): 목록 API가 반환한 exact `.TDB` 또는 `.TXT` 파일명. preview와 같은 안전한 단일 path segment 조건을 적용한다.

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "tdbFile": "Al2022_GIGA_pycalphad.TXT",
  "elementCount": 3,
  "elements": ["AL", "SI", "MG"],
  "phaseCount": 2,
  "phases": ["LIQUID:L", "FCC_A1"],
  "phaseCapabilities": [
    {
      "phase": "LIQUID:L",
      "elementCount": 3,
      "elements": ["AL", "SI", "MG"]
    },
    {
      "phase": "FCC_A1",
      "elementCount": 2,
      "elements": ["AL", "SI"]
    }
  ]
}
```

Response Fields:
- `tdbFile`: 요청한 exact TDB 파일명
- `elementCount`: `elements` 길이
- `elements`: TDB `ELEMENT` 선언 순서의 unique 원소 identifier 목록. `VA`, `/-`는 포함하지 않으며 API 서버는 대소문자나 별칭을 변환하지 않는다.
- `phaseCount`: `phases` 길이
- `phases`: TDB `PHASE` 선언 순서의 unique phase identifier 목록. `LIQUID:L` 같은 optional `:type` suffix를 포함한 TDB 원문 token을 그대로 유지한다.
- `phaseCapabilities`: `phases`와 같은 순서의 상별 capability 목록
- `phaseCapabilities[].phase`: 대응하는 상의 원문 identifier. `phases`의 같은 위치 값과 정확히 일치하며 type suffix를 제거하지 않는다.
- `phaseCapabilities[].elementCount`: 해당 상 `elements` 길이
- `phaseCapabilities[].elements`: 해당 상이 `CONSTITUENT` 또는 `CONST` 선언에서 허용하는 TDB 전체 원소의 unique 목록. root `elements`의 원문 identifier를 그대로 참조한다.

현재 구현 규칙:
- API 서버는 공개 Lab Gateway `GET /api/v1/thermodynamic-databases/{tdb_file}/capabilities`를 API key, 고정 30초 timeout과 조회 재시도 정책으로 호출한다.
- Lab snake_case field를 공개 camelCase DTO로 변환하되 원소와 phase identifier 값은 대소문자·별칭 정규화나 type suffix 제거 없이 보존한다. root·상 capability의 exact field set, count/array 길이, unique identifier, `phaseCapabilities`와 `phases`의 순서·값 일치, 상별 원소의 전체 `elements`에 대한 exact identifier 포함 관계를 검증한다.
- 운영 로그에는 TDB 파일명과 원소·상 count만 기록하며 원소/상 전체 목록은 기록하지 않는다.

Status Code:
- `200`: 조회 및 upstream 계약 검증 성공
- `401`: 인증 실패
- `404`: 안전하지 않거나 현재 Lab catalog에 없는 TDB 파일
- `502`: Lab source 실패 또는 응답 계약 불일치
- `503`: Lab Gateway 연결 실패, timeout, Lab `503` 또는 adapter 응답 부재

Error:
- `UNAUTHORIZED`: 인증 실패
- `THERMODYNAMIC_DATABASE_NOT_FOUND`: 안전하지 않은 파일명 또는 Lab capabilities `404`
- `LAB_THERMODYNAMIC_DATABASE_UNAVAILABLE`: Lab TDB 상세 정보를 일시적으로 조회할 수 없거나 adapter 응답 객체를 확인할 수 없음
- `UPSTREAM_LAB_ERROR`: Lab TDB capabilities source 조회 실패
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab capabilities의 root shape, count, 순서, 상별 원소 참조 불변식 위반

## POST /api/v1/simulations

설명:
사용자가 시뮬레이션 초안을 생성한다. 시뮬레이션은 채팅 메시지를 전혀 사용하지 않는 수동 흐름에서도 반드시 대화 세션에 귀속된다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `title` (`string`, required, 1~200자): 시뮬레이션 제목
- `chatSessionId` (`string`, optional): 연결할 대화 세션 UUID
- `sourceJobId` (`string`, optional): 새 수동 시뮬레이션으로 불러올 본인 소유의 과거 실행 작업 UUID

Response `201 Created`:

```json
{
  "simulationId": "simulation-uuid",
  "title": "Al-Si solidification",
  "status": "draft",
  "chatSessionId": "session-uuid",
  "simulationType": null,
  "alloySystem": null,
  "composition": null,
  "parameters": {},
  "isExecutable": false,
  "missingFields": [
    "inputTemplate",
    "simulationType",
    "alloySystem",
    "composition.solvent",
    "composition.solutes",
    "dimension",
    "phases"
  ],
  "warnings": [],
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `simulationId`: 시뮬레이션 UUID
- `title`: 시뮬레이션 제목
- `status`: 시뮬레이션 상태
- `chatSessionId`: 명시했거나 자동 생성된 연결 대화 세션 UUID
- `simulationType`: 시뮬레이션 타입
- `alloySystem`: 합금계
- `composition`: 조성 정보 객체
- `parameters`: 세부 파라미터 객체
- `isExecutable`: 실행 가능 여부
- `missingFields`: 실행을 위해 누락된 필드 이름 목록
- `warnings`: 생성 직후 빈 배열
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

현재 구현 규칙:
- 연결할 세션이 이미 다른 시뮬레이션과 연결돼 있으면 생성할 수 없다.
- `chatSessionId`를 생략하거나 `null`로 보내면 API 서버가 현재 소유자와 시뮬레이션 제목을 사용한 새 빈 `active` 대화 세션을 먼저 생성하고 시뮬레이션을 양방향으로 연결한다.
- 자동 생성된 세션에는 채팅 메시지를 만들지 않으며 `lastMessageAt`은 `null`이다. 프론트는 수동 실행을 위해 chat message API를 호출할 필요가 없다.
- `chatSessionId`를 명시하면 접근 가능한 기존 세션을 사용하고, 기존과 동일하게 세션 하나에는 시뮬레이션 하나만 연결한다.
- 생성 응답의 `chatSessionId`는 자동 생성 또는 명시한 귀속 세션 UUID다.
- `sourceJobId`가 없으면 새 시뮬레이션은 `draft` 상태로 시작한다.
- `sourceJobId`가 있으면 먼저 원본 Job의 소유권과 `labJobId`를 검증하고 Lab `GET /api/v1/users/{userUuid}/simulations/{labJobId}/input-payload` 응답의 current dictionary version, `null` template version, `tdbFile`과 ordered public identity를 exact shape로 검증한다.
- 과거 input 재사용 payload는 current dictionary의 `inputName` 기반 `lab_parameter_dictionary_v2` canonical snapshot으로 저장하며 `inputTemplateVersion`은 `null`이다. `unmappedInputNames`가 비어 있으면 새 시뮬레이션은 `ready`, `isExecutable=true`로 생성되고 동일 snapshot 기반 `lab-simulation-request.json` 미리보기를 함께 저장한다.
- `unmappedInputNames`가 있으면 의미를 추정하거나 raw input name을 추가하지 않고 `409 HISTORICAL_INPUT_MAPPING_REQUIRED`로 생성하지 않는다.
- 원본 job에 저장된 `inputTemplate`이 현재 승인 catalog에 없으면 case를 추측하지 않고 `409 HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED`로 생성하지 않는다. `details.supportedInputTemplates`로 현재 선택 가능한 case를 제공한다.
- 원본 Job, 기존 시뮬레이션과 Lab 작업은 수정하지 않는다.
- `LabServerGateway.fetch_simulation_job_input_payload()`은 공개 Lab Gateway에 API Key를 포함한 실제 GET 요청을 보내며 30초 timeout과 읽기 재시도 정책을 적용한다. Ordered parameter 값과 unmapped input 이름은 운영 로그 요약에 기록하지 않는다.

Status Code:
- `201`: 생성 성공
- `401`: 인증 실패
- `403`: 세션 접근 권한 없음
- `404`: 연결 대상 세션 없음
- `409`: 세션에 이미 연결된 시뮬레이션이 있음
- `422`: 요청 본문 형식 오류
- `502`: Lab 과거 입력 응답 계약 불일치 또는 비재시도 업스트림 실패
- `503`: 재시도 가능한 Lab 연결/timeout 실패 또는 과거 입력 서비스 조립 불가

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음
- `CONFLICT`: 이미 연결된 시뮬레이션 존재
- `HISTORICAL_INPUT_MAPPING_REQUIRED`: 현재 dictionary로 표현할 수 없는 과거 active assignment 존재
- `HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED`: 원본 job의 계산 case가 현재 승인 catalog에 없음
- `HISTORICAL_INPUT_UPSTREAM_ERROR`: Lab 과거 입력 조회 실패
- `INVALID_HISTORICAL_INPUT_RESPONSE`: Lab 과거 입력 payload 계약 불일치
- `HISTORICAL_INPUT_UNAVAILABLE`: 과거 입력 서비스 조립 불가 또는 비정상 무응답

## GET /api/v1/simulations

설명:
현재 사용자의 시뮬레이션 목록을 조회한다.

Request Path:
- 없음

Request Query:
- `status` (`string`, optional): `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "simulationId": "simulation-uuid",
      "title": "Al-Si solidification",
      "status": "ready",
      "createdAt": "2026-04-01T00:00:00Z",
      "updatedAt": "2026-04-01T00:10:00Z",
      "lastExecutedAt": null
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

Response Fields:
- `items[].simulationId`: 시뮬레이션 UUID
- `items[].title`: 시뮬레이션 제목
- `items[].status`: 시뮬레이션 상태
- `items[].createdAt`: 생성 시각
- `items[].updatedAt`: 마지막 수정 시각
- `items[].lastExecutedAt`: 마지막 실행 시각, 없으면 `null`
- `page`: 현재 페이지
- `size`: 페이지 크기
- `total`: 전체 시뮬레이션 수

현재 구현 규칙:
- 응답 정렬은 `updatedAt DESC`, `createdAt DESC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `422`: `page` 또는 `size` 쿼리 형식·범위 오류

Error:
- `UNAUTHORIZED`: 인증 실패

## GET /api/v1/simulations/{simulationId}

설명:
시뮬레이션 상세 정보를 조회한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "simulationId": "simulation-uuid",
  "title": "Manual Al-Si solidification",
  "status": "ready",
  "chatSessionId": "session-uuid",
  "simulationType": null,
  "alloySystem": "aluminum",
  "composition": null,
  "parameters": {
    "contract": "lab_parameter_dictionary_v2",
    "alloyType": "aluminum",
    "inputTemplate": "alsi_dendritic",
    "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
    "parameterDictionaryVersion": "<current-dictionary-version>",
    "parameters": [
      {
        "inputName": "AB1",
        "actualInputName": "AB1",
        "parameterLabel": "Alloy element",
        "value": "AL"
      },
      {
        "inputName": "AB2",
        "actualInputName": "AB2",
        "parameterLabel": "Alloy element",
        "value": null
      }
    ]
  },
  "isExecutable": true,
  "missingFields": [],
  "warnings": [],
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `simulationId`: 시뮬레이션 UUID
- `title`: 시뮬레이션 제목
- `status`: 시뮬레이션 상태
- `chatSessionId`: 연결된 대화 세션 UUID, 없으면 `null`
- `simulationType`: 시뮬레이션 타입
- `alloySystem`: 합금계. canonical dictionary 저장에서는 `aluminum` 또는 `ndfeb`
- `composition`: 조성 정보 객체
- `parameters`: 세부 파라미터 객체. 수동 PUT 또는 검증된 LLM 응답의 canonical 저장에서는 `contract`, `alloyType`, `inputTemplate`, nullable `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters[]` snapshot
- `parameters.parameters[]`: canonical 항목 목록. 신규 수동 PUT으로 저장한 항목은 required `inputName`, required exact `actualInputName`, required nullable `parameterLabel`, required nullable `value` 네 필드를 포함한다. 과거 Worker/legacy snapshot에서 `actualInputName`이 없으면 수동 PUT 전에 current dictionary 응답으로 보강해야 하며 `inputName`에서 임의 생성하지 않는다.
- `isExecutable`: 실행 가능 여부
- `missingFields`: 누락 필드 목록
- `warnings`: 레거시 typed 파라미터 전처리 경고 목록. canonical dictionary 계약에서는 빈 배열
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

현재 구현 규칙:
- 상세 GET은 저장된 legacy typed/raw/alias snapshot을 발견하면 access-triggered lazy migration을 실행한다. 현재 dictionary skeleton을 조회해 `parameters_json`, 필요한 `final_parameters_json`, preview를 full-snapshot CAS로 함께 저장한 뒤 canonical 응답을 반환한다.
- 이미 최신 canonical snapshot이면 외부 조회와 DB write를 수행하지 않는다. 초기 canonical revision에 `inputTemplateVersion` 키만 없으면 외부 조회 없이 `null`을 보완해 저장한다.
- `parameters_json` 또는 `final_parameters_json`의 `inputTemplate`/`input_template`, 또는 과거 `simulation_type`/`alloy_system` 값이 현재 공식 case이면 해당 template을 사용한다. case가 없거나 알 수 없으면 제목, alloy family 또는 값 모양으로 비슷한 case를 찾지 않고 고정 reference `alsi_dendritic`을 사용한다.
- `queued`/`running` row이면 실행 snapshot 보호를 위해 `409 LEGACY_PARAMETER_MIGRATION_BLOCKED`이며 zero-write다.
- 동시 변경은 full-snapshot CAS로 보호한다. 다른 요청이 canonical row를 먼저 저장했으면 최신 row로 수렴하고, 여전히 migration이 필요한 다른 revision이면 `409 LEGACY_PARAMETER_MIGRATION_CONFLICT`다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 실행 중 row 또는 동시 변경으로 자동 이관 불가
- `422`: legacy 값 mapping·조성·phase·literal 검증 실패
- `502`: Lab dictionary 응답 계약 오류
- `503`: 자동 이관에 필요한 Lab dictionary 조회 일시 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `LEGACY_PARAMETER_MIGRATION_BLOCKED`: `queued`/`running` snapshot 변경 차단
- `LEGACY_PARAMETER_MIGRATION_CONFLICT`: 동시 writer와의 full-snapshot CAS 충돌

## PUT /api/v1/simulations/{simulationId}/parameters

설명:
Lab parameter dictionary에서 가져와 사용자가 수정한 수동 파라미터 집합을 시뮬레이션에 전체 교체 저장한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): 로그인 access token. 이메일 인증이 완료된 계정이어야 한다.

Response Header:
- `X-New-Access-Token` (`string`, optional): 인증 의존성이 갱신한 access token. 성공 응답에서 제공될 수 있다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:

```json
{
  "alloyType": "aluminum",
  "inputTemplate": "alsi_dendritic",
  "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
  "parameterDictionaryVersion": "<current-dictionary-version>",
  "parameters": [
    {
      "inputName": "NABT",
      "actualInputName": "nABT",
      "parameterLabel": "Number of alloy elements",
      "value": "2"
    },
    {
      "inputName": "AB1",
      "actualInputName": "AB1",
      "parameterLabel": "Alloy element",
      "value": "AL"
    },
    {
      "inputName": "AB2",
      "actualInputName": "AB2",
      "parameterLabel": "Alloy element",
      "value": null
    }
  ]
}
```

Request Fields:
- `alloyType` (`string`, required): `aluminum` 또는 `ndfeb`
- `inputTemplate` (`string`, required): 아래 family에 속하는 공식 case
- `inputTemplateVersion` (`string|null`, optional, 기본값 `null`): 템플릿 상세 응답의 64자리 lowercase SHA-256 precondition token. dictionary empty-form 또는 기존 client는 생략하거나 `null`을 보낼 수 있다.
- `parameterDictionaryVersion` (`string`, required): dictionary 조회 응답의 64자리 lowercase SHA-256
- `parameters` (`array`, required, 최대 1000개): 빈 배열도 허용되는 public parameter 값 목록
- `parameters[].inputName` (`string`, required): current dictionary가 반환한 uppercase canonical identity. `^[A-Z_][A-Z0-9_]*$` 형식이며 배열 안에서 유일해야 한다.
- `parameters[].actualInputName` (`string`, required): current dictionary/template/conversion/reuse 응답이 제공한 exact runtime 철자. `^[A-Za-z_][A-Za-z0-9_]*$` 형식이고 대소문자를 무시하면 같은 항목의 `inputName`과 같아야 하며, PUT 시점의 current dictionary가 가진 철자와도 정확히 일치해야 한다.
- `parameters[].parameterLabel` (`string|null`, optional, 기본값 `null`): nullable 표시 metadata이며 identity가 아니다. non-null이면 빈 문자열일 수 없다. 서버는 저장 시 current dictionary 기준 label을 다시 결정하므로 요청 label을 식별자나 사용자 변경값으로 사용하지 않는다.
- `parameters[].value` (`string|null`, required): `null`이면 case baseline 유지, 문자열이면 변환 없이 전달할 Lab runtime literal

클라이언트 작성 규칙:
- `GET /api/v1/simulation-input-templates/{inputTemplate}`, `GET /api/v1/simulation-parameter-dictionary`, `POST /api/v1/simulation-input-payloads` 또는 `GET /api/v1/jobs/{jobId}/input-payload` 재사용 응답에서 받은 각 항목의 `inputName`, `actualInputName`, `parameterLabel`을 편집 state에 함께 보존한다.
- 사용자가 수정하는 필드는 `value`다. `inputName`은 React row key로 사용할 canonical identity이고 `actualInputName`은 Lab runtime 대입용 exact 철자이므로 둘 중 하나를 다른 하나로 재생성하거나 대소문자를 정규화하지 않는다.
- 요청 최상위와 각 `parameters[]` 항목은 strict/exact shape다. 위에 정의되지 않은 필드를 추가하면 `422`다.
- DB의 과거 v2 snapshot에서 `actualInputName`이 없을 수 있다는 하위 호환 규칙은 저장 데이터 migration에만 적용된다. 신규 수동 PUT request에서 `actualInputName`은 항상 필수다.

공식 case:

| `alloyType` | 허용 `inputTemplate` |
| --- | --- |
| `aluminum` | `alfemnsi_recycle`, `alsi_dendritic`, `alsi_eutectic`, `benchmark_5comp` |
| `ndfeb` | `3d_surface_nucleation`, `spot_nucleation`, `surface_nucleation` |

현재 구현 규칙:
- 이 API는 부분 PATCH가 아니라 수동 파라미터 snapshot 전체를 v2로 저장하는 경계다. 기존 v1 row는 먼저 승인 artifact 기반 lazy migration을 수행한다.
- 요청 DTO는 strict/exact shape다. top-level의 `elements`, `composition`, `phases`, 구 typed 물리 필드와 항목별 `parameterName`/`occurrence`를 포함한 미정의 필드는 `422`다.
- `inputTemplateVersion`을 생략하거나 명시적 `null`로 보내면 canonical snapshot에 `inputTemplateVersion:null`을 저장한다. non-null이면 lowercase SHA-256 형식만 검사하고 그대로 저장한다. lazy migration 경로도 template detail을 조회하지 않으므로 요청 값을 그대로 보존하며, 실제 staleness는 Lab이 job 생성 시점에 검증한다.
- 같은 uppercase `inputName`을 요청 안에서 중복할 수 없다.
- `value=null`은 선택 case 값을 유지한다. non-null 문자열은 숫자, boolean, 원소, phase alias로 파싱·정규화·변환하지 않고 byte 의미를 보존해 저장 및 제출한다.
- 공백 제거 뒤 빈 문자열, CR/LF, `!`가 포함된 문자열은 금지한다. 따옴표가 없는 literal에는 공백과 `=`를 사용할 수 없고, 따옴표로 시작하면 같은 종류의 따옴표로 끝나야 한다.
- 예를 들어 `BB`, `1.0D-3`, `.TRUE.`, `'LIQUID:L'`은 프론트가 runtime이 요구하는 형태 그대로 문자열로 보낸다. API 서버는 `B`를 `BB`로 바꾸지 않는다.
- 일반 전체 교체도 저장 전에 current Lab parameter dictionary를 조회한다. 요청의 `parameterDictionaryVersion`, 모든 `inputName`과 각 `actualInputName`의 exact runtime 철자를 current 응답과 대조하며 stale version, unknown identity 또는 actual 철자 불일치는 `422`다. 이 조회는 legacy lazy migration이 있을 때만 수행되는 것이 아니다.
- `parameterLabel`은 표시 metadata이므로 요청 값을 identity로 신뢰하지 않는다. 저장 및 성공 응답에는 current dictionary와 indexed identity 규칙으로 다시 결정한 label을 넣는다.
- 로컬에서는 두 version의 SHA-256 형식, case family, 중복 identity와 literal 안전성도 검사한다. Lab은 이후 job 생성 요청마다 canonical JSON dictionary/template를 다시 읽어 실행 시점 계약을 최종 검증한다.
- 유효한 저장은 기존 부모 상태가 `completed` 또는 `failed`여도 `parameters.contract="lab_parameter_dictionary_v2"`, `status="ready"`, `isExecutable=true`, `missingFields=[]`로 갱신하고 같은 내용의 Lab request preview를 저장한다. 이후 생성하는 Job은 이 새 parameter revision을 자신의 불변 `parameterSnapshot`/`finalParameterSnapshot`과 Lab 제출 payload에 사용한다.
- 수동 시뮬레이션은 대화 세션 귀속이 필수다. 정상적인 `POST /simulations` 생성 경로는 `chatSessionId`가 없어도 빈 세션을 자동 생성한다.
- 신규 수동 요청과 canonical snapshot은 `SimulationPayloadPreprocessor`를 호출하지 않는다. 따라서 요청의 runtime literal과 identity는 자동 보정되지 않고 `warnings`는 빈 배열이다. 단, 아래 lazy migration은 저장된 구 phase 별칭과 typed 필드를 명시된 호환 규칙으로만 변환한다.
- 부모 Simulation 상태만으로 저장을 제한하지 않는다. 같은 Simulation의 하위 Job 중 `running` 상태가 하나라도 있을 때만 저장을 차단한다. `submitted`, `pending`, `completed`, `failed`, `cancelled` Job은 수동 파라미터 수정 차단 조건이 아니며, 기존 Job의 제출 시점 snapshot은 변경하지 않는다.
- 구조화 HTTP/업스트림 오류 로그에는 `parameters[].value`, input preview 원문과 Lab 검증 오류의 `input`/`actual` runtime literal을 기록하지 않는다.

### 저장 legacy 파라미터의 access-triggered lazy migration

별도 DB bulk update, startup backfill, 스키마 migration 또는 migration endpoint는 만들지 않는다. `lab_parameter_dictionary_v1` 저장 envelope만 승인된 143개 exact `(parameterName, occurrence) -> inputName` artifact로 `lab_parameter_dictionary_v2`에 변환한다. 일반 조회는 Lab을 호출하지 않으며, 실행 직전에만 current dictionary version과 identity를 재확인한다. 저장 JSON, omission, transaction, 실패와 rollback의 권위 있는 명세는 [Simulation parameter lazy migration](../database/simulation_parameter_lazy_migration.md)이다.

다음 API/내부 사용 경계가 실제 legacy 파라미터를 읽으려 할 때 현재 계약으로 변환하고 같은 `simulations` row에 먼저 저장한다.

- `GET /api/v1/simulations/{simulationId}` 상세 조회
- `GET /api/v1/simulations/{simulationId}/input-preview`
- `PATCH /api/v1/simulations/{simulationId}`의 기존 row와 legacy `parameters` 요청
- `POST /api/v1/chat-sessions/{sessionId}/messages`에서 연결 초안을 LLM 요청에 사용하거나 legacy Worker 응답을 저장하는 시점
- `POST /api/v1/simulations/{simulationId}/jobs`에서 부모 snapshot을 검증·제출하는 시점
- duplicate 기존 실험 재사용처럼 내부 서비스가 파라미터 포함 시뮬레이션 엔터티를 가져오는 시점

파라미터를 응답하거나 새 실행에 사용하지 않는 simulation list/admin list와 job status/result 동기화, 과거 실행의 불변 감사 snapshot인 `simulation_jobs.parameter_snapshot_json`/`final_parameter_snapshot_json`은 이 migration 경계가 아니다. 과거 실행 revision은 latest template로 다시 쓰지 않는다.

#### 이전 typed/raw migration 설계 기록

아래 typed/raw, composition 추론과 request-aware merge 설명은 v1 dictionary envelope 확정 전의 보존 기록이며 현재 lazy migration 구현에 적용하지 않는다. 현재 구현은 label, 배열 순서, typed alias, composition 또는 현재 dictionary label로 `inputName`을 추정하지 않는다.

대표적인 과거 DB 형식은 다음처럼 정해진 public identity 배열이 아니라 typed camelCase 필드, Solver actual assignment key, 별도 조성 JSON과 metadata가 섞인 객체였다.

```json
{
  "parameters_json": {
    "inputTemplate": "alsi_dendritic",
    "coolingRate": 10.0,
    "gridSize": {"x": 200, "y": 1, "z": 200},
    "mpiPartition": {"x": 2, "y": 1, "z": 2},
    "phases": ["LIQUID", "ALPHA", "SI"]
  },
  "composition_json": {
    "solvent": "AL",
    "solutes": {"SI": 0.07}
  }
}
```

실제 DB에는 다음처럼 raw actual-name 또는 과거 snake_case metadata가 함께 존재할 수 있다.

```json
{
  "input_template": "alsi_dendritic",
  "COOLRATE": "-10.0",
  "IMORI": "200",
  "JMORI": "1",
  "KMORI": "200",
  "nPHAT": "3",
  "PH1": "'LIQUID:L'",
  "PH2": "'FCC_A1'",
  "PH3": "'DIAMOND_A4'",
  "Matrix": "1"
}
```

자동 이관 후 `parameters_json`과 필요한 `final_parameters_json`은 아래 공개 canonical shape로 수렴한다. 다음 배열은 설명을 위한 축약 예시이며 실제 성공 snapshot은 Lab parameter dictionary skeleton의 전체 parameter 순서와 개수를 가진다. 자동 이관은 template 조회를 하지 않으므로 `inputTemplateVersion`은 항상 `null`이다.

```json
{
  "contract": "lab_parameter_dictionary_v1",
  "alloyType": "aluminum",
  "inputTemplate": "alsi_dendritic",
  "inputTemplateVersion": null,
  "parameterDictionaryVersion": "77419e3db93efc6ca997d8d364008e7c82afb1080c305547cf5a0f60a45f733d",
  "parameters": [
    {
      "parameterName": "Cooling rate",
      "occurrence": 1,
      "value": "-10.0"
    }
  ]
}
```

자동 이관 규칙:

1. 저장된 `inputTemplate`/`input_template`, final snapshot의 같은 metadata, 또는 과거 별도 컬럼의 값이 현재 공식 case이면 해당 template을 사용한다. case가 없거나 알 수 없는 값이면 문자열 유사도·alloy family·제목·값 모양을 기준으로 다른 template을 찾지 않고 고정 reference `alsi_dendritic`을 사용한다.
2. 현재 parameter dictionary만 조회하고, dictionary의 exact `inputName -> (parameterName, occurrence)` mapping과 `requestPayload`의 전체 `value:null` skeleton을 join한다. template detail은 조회하지 않는다.
3. skeleton baseline 위에 저장된 typed/raw/composition 값을 올린다. 값을 지정하지 않은 identity는 `null`로 남아 Lab 제출 시 선택 case의 값이 유지된다. 문자열 유사도나 표시 이름 추측은 사용하지 않는다.
4. `parameters_json`과 `final_parameters_json`에 서로 다른 runtime 값이 있으면 같은 dictionary skeleton에서 각각 독립 변환한다. 실행 가능한 과거 row에서 final이 `null` 또는 빈 객체면 변환한 current snapshot을 복사해 값 유실을 막는다.
5. `simulation_type`과 `composition_json`은 canonical snapshot에 통합되므로 `NULL`, `alloy_system`은 `aluminum` 또는 `ndfeb` family로 저장한다. 기존 status와 `is_executable`은 구조 변환만으로 새로 추론하지 않고 보존하며, 실행 불가능 row의 과거 preview cache는 제거한다.
6. 변환 결과와 preview는 최초 조회 snapshot을 기대값으로 하는 full-snapshot CAS 한 번으로 저장한다. 일부 값만 옮기는 부분 성공은 없다.
7. 이미 최신이면 외부 조회와 write가 없다. 초기 canonical revision에서 nullable `inputTemplateVersion` 키가 누락되었거나 canonical 본문 옆에 `simulation_type`/`composition_json`/과거 alloy 표기가 남은 경우, 실행 가능한 row의 final만 누락된 경우에는 Lab 조회 없이 최신 컬럼 상태로 정리한다.
8. `queued`/`running` row는 job revision 보호를 위해 외부 조회 전 `409 LEGACY_PARAMETER_MIGRATION_BLOCKED`로 차단한다. 활성 job, 동시 변경 또는 CAS 충돌도 원본을 덮어쓰지 않는다.
9. dictionary 조회 실패, 응답 계약 오류, unknown non-null legacy 필드, identity/alias/phase/composition/literal 충돌은 모두 zero-write다. HTTP 오류는 원인에 따라 `422`, `502`, `503`을 유지한다.

### 이전 PUT request-aware migration 설계 기록

이 절은 현재 미적용인 typed/raw merge 기록이다. 현재 PUT은 기존 v1 row의 승인 artifact migration을 먼저 수행한 후, current dictionary version과 `inputName`을 검증한 v2 요청으로 전체 교체한다. `null` 요청을 legacy 값과 병합하거나 typed/composition 값을 추론하지 않는다.

과거 설계에서 PUT은 위 access-triggered 경계와 달리 사용자가 보낸 전체 교체 snapshot도 함께 병합 판단에 사용했다.

- 기존 `parameters_json`이 이미 `contract="lab_parameter_dictionary_v1"`이면 외부 dictionary 조회 없이 요청 snapshot으로 전체 교체한다.
- 기존 값이 없거나 `{}`이거나, metadata를 제외한 모든 값이 `null`이고 `composition_json`에도 non-null 조성 값이 없으면 옮길 값이 없으므로 외부 조회 없이 전체 교체한다.
- 기존 `inputTemplate`이 non-empty이고 요청 `inputTemplate`과 다르면 사용자가 다른 case를 선택한 것으로 본다. 과거 case 값은 하나도 carry하지 않고 요청 snapshot으로 전체 교체한다.
- 기존 `inputTemplate`이 없거나 `null`/빈 문자열이거나 요청 case와 같고, metadata를 제외한 non-null 레거시 값 또는 `composition_json`의 non-null 조성 값이 하나 이상이면 lazy migration 대상이다.
- `dimension`, 기존 `inputTemplate`, 기존 `inputTemplateVersion`, 기존 `parameterDictionaryVersion`은 migration 대상 runtime 값이 아니라 판별/메타데이터다. 현재 요청 및 현재 Lab 응답으로 대체한다.

대상 row의 변환 순서:

1. 현재 parameter dictionary만 조회한다. template detail은 조회하지 않는다.
2. dictionary의 exact `inputName -> (parameterName, occurrence)` mapping과 `requestPayload`의 전체 `value:null` skeleton identity를 join한다. 문자열 유사도, 표시 이름 추측 또는 과거 이름 fallback은 사용하지 않는다.
3. 저장된 raw actual-name key는 dictionary의 `inputName`과 exact match할 때만 옮긴다. 저장된 typed key는 아래 명시적 runtime assignment 규칙만 사용한다.
4. 각 identity의 값은 `skeleton null baseline < legacy value < non-null PUT request value` 순서로 결정한다. 프론트가 skeleton을 그대로 복사해 `null`로 남긴 행은 legacy 값을 지우지 않고, 사용자가 실제로 채운 행은 legacy 값보다 우선한다.
5. 성공 결과는 dictionary skeleton의 전체 parameter 순서와 개수를 그대로 가진 canonical `parameters[]`다. lazy migration은 현재 조회한 dictionary version과 요청이 보낸 nullable `inputTemplateVersion`을 snapshot에 저장한다.
6. 모든 non-null 레거시 runtime 값이 안전하게 변환되고 현재 identity에 연결된 경우에만 `parameters_json`, `final_parameters_json`, preview와 상태를 함께 저장한다. 일부 값만 옮기는 부분 성공은 없다.
7. 구 `composition_json`은 `solvent`, nested `solutes` 또는 legacy flat solute key를 읽어 원소 기호를 대문자로 정규화하고 `nABT`, `AB1..ABn`, `WF2..WFn`으로 변환한다. 같은 `ABn`으로 모인 원소 literal은 대소문자만 다르면 같은 값으로 보고, 같은 `WFn`으로 모인 finite 숫자 literal은 `D`/`E` 표기를 포함해 Decimal 수치가 같으면 같은 값으로 본다. 각 fraction은 `0 <= value < 1`, 전체 solute 합은 Decimal 기준 정확히 `1` 미만이어야 하며 그 밖의 충돌은 `422`다.
8. 구 raw placeholder `WFi`는 현재 dictionary에 exact `WFi`가 있으면 그 identity를 사용한다. exact `WFi`가 없을 때는 별도 `composition_json`에서 유도한 `nABT` 또는 구 raw `nABT`/연속 `AB1`, `AB2`로 binary 조성을 확정할 수 있고 current `WF2`가 있을 때만 `WF2`로 옮긴다. 이 fallback 값도 finite한 `0 <= value < 1`이어야 한다. 조성에서 먼저 만든 `WF2`와 `WFi`가 수치상 같으면 같은 값으로 보고 다르면 충돌 `422`, 다성분이거나 원소 수를 확정할 수 없으면 `422 ambiguous_legacy_weight_fraction`이다.

지원하는 typed 저장 필드의 명시적 runtime assignment:

| 기존 typed 필드 | 현재 actual input name |
| --- | --- |
| `boundaryCondition` | `BCTYPE` |
| `concentrationNoise` | `CNOISE1` |
| `coolingRate` | `COOLRATE`; 구 typed 양수 크기는 과거 raw 계약의 음수 literal로 변환 |
| `criticalDrivingForce` | `CRITDF` |
| `gridSpacing` | `DXL` |
| `interfaceWidth` | `WIDTHINT` |
| `memoryInterval` | `M_MEMORY` |
| `nucleationCheckInterval` | `NPERIOD` |
| `nucleationUndercooling` | `TUNDER` |
| `outputInterval` | `M_GRAPHIC` |
| `sigmaSl`, `sigmaSs` | `SIGMASL`, `SIGMASS` |
| `tempMin`, `tempMax` | `ITMIN`, `ITMAX` |
| `thermoCalcInterval` | `NSPA`, `LSTAR` |
| `tifactor` | `TIFACTOR` |
| `gridSize` | `IMORI`, `JMORI`, `KMORI` |
| `mpiPartition` | `NPX`, `NPY`, `NPZ`; 문자열 `"auto"`는 legacy override를 만들지 않음 |
| `phases` | `nPHAT`, `PH1..PHn`; 알려진 phase 별칭은 canonical TDB phase로 변환 |
| `matrixPhase` | `Matrix`; `PHn` 또는 `phases` 안의 canonical phase index |
| `temperatureGradient` | `TEMGRADX`와 0인 `TEMGRADY`/`TEMGRADZ` |
| `temperatureGradientXyz` | `TEMGRADX`, `TEMGRADY`, `TEMGRADZ` |

저장 전에 `checkPeriod -> nucleationCheckInterval`, `calcInterval -> thermoCalcInterval`, `graphicInterval -> outputInterval` 별칭을 적용한다. 구 이름과 현재 이름이 동시에 non-null이고 literal이 다르거나, 여러 구 값이 같은 current identity에 서로 다른 값으로 모이면 `422`다.

다음 경우에는 `422 VALIDATION_ERROR`이고 DB와 preview를 전혀 갱신하지 않는다.

- non-null 저장 필드를 위 규칙 또는 현재 dictionary exact `inputName`으로 매핑할 수 없음
- legacy alias/actual-name/current identity 값 충돌
- legacy 배열/phase/matrix/literal을 안전하게 변환할 수 없음. 구 typed/raw phase는 현재 TDB allowlist로 검증하며, 병합 후 확정된 `PH1..PHn`은 유효하고 중복이 없어야 하고 `Matrix`는 `nPHAT` 범위 안의 `PHn`을 가리켜야 한다. baseline이 Lab payload skeleton이므로 legacy와 요청이 값을 지정하지 않은 `PHn`은 선택 case 값 유지를 뜻하는 `null`이며 로컬 검증 대상에서 제외한다. phase 이름 형태의 `matrixPhase`/`Matrix`는 legacy·요청으로 확정된 phase 집합에서만 `PHn`을 찾으며, phase 집합을 확정할 수 없으면 값을 추측하지 않고 `matrix_phase_context_unresolved`로 중단한다. 범위 밖 `PHn`, 중복 phase, 모호한 별칭과 잘못된 `Matrix` 참조는 모두 이 범주다.
- 요청 identity가 현재 Lab parameter dictionary skeleton에 없음
- 요청 dictionary version이 현재 응답과 다름

요청이 보낸 dictionary version이 현재 응답과 다른 것은 사용자의 stale precondition이므로 `422`다. 요청의 optional `inputTemplateVersion`은 template detail을 조회하지 않으므로 API 서버가 비교하지 않고 Lab 제출 시점의 precondition token으로 그대로 전달한다. Lab dictionary 자체 응답의 version, 개수, 순서 또는 identity shape가 모순되거나 skeleton 값이 `null`이 아니면 사용자 오류로 분류하지 않고 `502 UPSTREAM_LAB_CONTRACT_ERROR`다.

Lazy migration에 필요한 live dictionary 조회가 일시적으로 실패하면 `503 LAB_PARAMETER_DICTIONARY_UNAVAILABLE`이며 기존 row를 유지한다. 조회가 성공하면 dictionary의 전체 `value:null` skeleton을 baseline으로 삼아 migration을 계속한다. template detail은 이 경로에서 호출하지 않는다.

lazy migration 성공 snapshot에는 요청의 의미상 내용을 SHA-256으로 만든 optional 내부 metadata `_legacyMigrationRequestFingerprint`가 두 JSON 컬럼에 저장될 수 있다. 동일 PUT을 순차 재시도하면 외부 재조회와 DB write 없이 기존 성공 응답을 반환하고, 동시에 들어온 동일 PUT은 한 요청의 CAS가 성공한 뒤 다른 요청이 최신 row의 fingerprint를 확인해 같은 성공으로 수렴한다. 이 metadata는 구현 세부사항이므로 simulation API 응답, preview/Lab payload와 `simulation_jobs`의 parameter/final snapshot에는 노출하거나 복사하지 않는다.

수동 PUT, 레거시 PATCH와 LLM 반영처럼 시뮬레이션 전체를 다시 쓰는 경로는 서비스가 읽은 수정 가능한 전체 persisted snapshot을 기대값으로 전달한다. Repository는 부모 row를 `FOR UPDATE`로 다시 읽어 제목, 상태, typed/composition/parameter/final/missing/executable 값, preview, 실행 시각과 생성·수정 시각, 귀속 세션을 포함한 persisted 상태가 모두 같은지 확인한다. 수동 PUT은 부모 상태와 무관하게 하위 `running` Job이 없을 때만 허용하고, 기존 레거시/LLM/title PATCH writer는 기존 계약대로 `queued`/`running` 부모 상태와 `submitted`/`pending`/`running` 활성 Job을 금지한다. 하나라도 조건이 바뀌면 `409 CONFLICT`이며 계산된 값을 덮어쓰지 않는다. MySQL이 동일 값 UPDATE를 `rowcount=0`으로 보고해도 잠근 snapshot과 조건이 이미 일치했다면 정상 no-op 성공으로 처리한다. 대화 세션 제목 동기화와 preview 저장은 담당 컬럼만 갱신하는 partial writer를 사용하고, preview partial writer는 같은 전체 snapshot precondition을 적용한다.

Response `200 OK`:

```json
{
  "simulationId": "simulation-uuid",
  "title": "Manual Al-Si solidification",
  "status": "ready",
  "chatSessionId": "session-uuid",
  "simulationType": null,
  "alloySystem": "aluminum",
  "composition": null,
  "parameters": {
    "contract": "lab_parameter_dictionary_v2",
    "alloyType": "aluminum",
    "inputTemplate": "alsi_dendritic",
    "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
    "parameterDictionaryVersion": "<current-dictionary-version>",
    "parameters": [
      {
        "inputName": "NABT",
        "actualInputName": "nABT",
        "parameterLabel": "Number of alloy elements",
        "value": "2"
      },
      {
        "inputName": "AB1",
        "actualInputName": "AB1",
        "parameterLabel": "Alloy element",
        "value": "AL"
      },
      {
        "inputName": "AB2",
        "actualInputName": "AB2",
        "parameterLabel": "Alloy element",
        "value": null
      }
    ]
  },
  "isExecutable": true,
  "missingFields": [],
  "warnings": [],
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `simulationId` (`string`, required): 시뮬레이션 UUID
- `title` (`string`, required): 시뮬레이션 제목
- `status` (`string`, required): 유효한 수동 snapshot 저장 후 `ready`
- `chatSessionId` (`string`, required): 귀속 대화 세션 UUID. 귀속 세션이 없으면 성공하지 않고 `409 CHAT_SESSION_REQUIRED`다.
- `simulationType` (`null`, required): 수동 dictionary 흐름에서는 `null`
- `alloySystem` (`string`, required): 저장한 `alloyType`과 같은 `aluminum` 또는 `ndfeb`
- `composition` (`null`, required): 수동 dictionary 흐름에서는 `null`
- `parameters` (`object`, required): 저장된 canonical 수동 파라미터 snapshot
- `parameters.contract` (`string`, required): 수동 저장 계약 식별자 `lab_parameter_dictionary_v2`
- `parameters.alloyType` (`string`, required): 저장한 Lab family
- `parameters.inputTemplate` (`string`, required): 저장한 공식 case
- `parameters.inputTemplateVersion` (`string|null`, required): 저장한 template precondition token. 요청에서 생략하거나 `null`이면 `null`
- `parameters.parameterDictionaryVersion` (`string`, required): 저장한 current dictionary version
- `parameters.parameters` (`array`, required): 저장한 canonical 항목 목록. 요청의 순서를 보존한다.
- `parameters.parameters[].inputName` (`string`, required): 요청에서 보낸 uppercase canonical identity
- `parameters.parameters[].actualInputName` (`string`, required): 저장 시 current dictionary로 확인한 exact runtime 철자
- `parameters.parameters[].parameterLabel` (`string|null`, required): current dictionary와 indexed identity 규칙으로 다시 결정한 nullable 표시 metadata
- `parameters.parameters[].value` (`string|null`, required): 요청에서 보낸 exact runtime literal 또는 `null`
- `isExecutable` (`boolean`, required): 유효한 수동 snapshot 저장 후 `true`
- `missingFields` (`array<string>`, required): 유효한 수동 snapshot 저장 후 빈 배열
- `warnings` (`array<object>`, required): 수동 경로는 자동 보정하지 않으므로 빈 배열
- `createdAt` (`string<date-time>`, required): 생성 시각
- `updatedAt` (`string<date-time>`, required): 교체 저장 시각

Status Code:
- `200`: 파라미터 집합 교체 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 하위 `running` Job 존재, 동시 상태·snapshot 변경 또는 대화 세션 귀속 없음
- `422`: strict DTO, case family, 두 version 형식, identity 중복, 필수 `actualInputName` 누락·형식·current 철자 불일치, stale dictionary version, unknown identity, runtime literal 안전성 또는 lazy migration 전체 검증 실패
- `502`: PUT 사전 검증 또는 lazy migration을 위한 Lab dictionary가 `503` 이외의 HTTP 오류를 반환했거나, 응답 자체의 version, 개수, 순서, identity 또는 skeleton null 계약이 모순됨
- `503`: PUT 사전 검증 또는 lazy migration에 필요한 Lab dictionary 연결 실패, timeout 또는 upstream `503`

`422` 응답 구분:
- `actualInputName` 누락, `null`, 잘못된 타입·pattern, `inputName`과의 대소문자 무관 identity 불일치처럼 request DTO 구성 자체가 잘못된 경우에는 FastAPI `HTTPValidationError`의 `detail[].loc`이 `body.parameters.{index}.actualInputName`을 가리킨다.
- DTO 검증 후 current dictionary version이 stale이거나 `inputName`이 없거나 exact `actualInputName` 철자가 current 응답과 다른 경우에는 공통 애플리케이션 오류 envelope의 `error.code="VALIDATION_ERROR"`, `error.details.field`, `error.details.reason`을 반환한다.

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `EMAIL_VERIFICATION_REQUIRED`: 이메일 인증을 완료하지 않은 계정의 보호 API 호출
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: 하위 `running` Job이 있거나 동시 상태·snapshot 변경 중 수정 시도
- `CHAT_SESSION_REQUIRED`: 대화 세션에 귀속되지 않은 과거 시뮬레이션에 수동 파라미터 저장 시도
- `VALIDATION_ERROR`: 수동 파라미터 계약 또는 lazy migration 검증 실패. `details.field`와 `details.reason`은 stale dictionary, unknown `inputName`, `actual_input_name_mismatch` 같은 단일 사전 대조 오류를 나타낼 수 있고, 전체 검증은 `details.validationErrors[]`에 원인을 포함한다.
- `LEGACY_PARAMETER_MIGRATION_BLOCKED`: `queued` 또는 `running`인 legacy snapshot의 자동 형식 변경 차단
- `LEGACY_PARAMETER_MIGRATION_FAILED`: 과거 metadata 충돌 등 legacy snapshot을 안전하게 변환할 수 없음
- `UPSTREAM_LAB_ERROR`: Lab dictionary가 `503` 이외의 upstream HTTP 오류를 반환함
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab dictionary 응답 자체가 malformed 또는 mapping과 payload skeleton이 내부적으로 불일치
- `LAB_PARAMETER_DICTIONARY_UNAVAILABLE`: PUT 사전 검증 또는 lazy migration에 필요한 현재 dictionary의 연결 실패, timeout 또는 upstream `503`

## PATCH /api/v1/simulations/{simulationId}

설명:
시뮬레이션 제목 또는 legacy typed 파라미터를 부분 수정한다. legacy 파라미터를 사용한 결과는 같은 요청에서 최신 canonical 계약으로 자동 이관한다. 이미 최신인 Lab dictionary 기반 실행 파라미터의 값 교체는 이 API가 아니라 `PUT /api/v1/simulations/{simulationId}/parameters`로 수행한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- `title` (`string`, optional): 시뮬레이션 제목
- `parameters` (`object`, optional): 레거시 typed 초안에 merge할 파라미터 맵
- `parameters.inputTemplate` (`string`, optional): 레거시 초안이 참조하는 공식 계산 case

`inputTemplate` family 조합:

| Lab family | 허용 `parameters.inputTemplate` |
| --- | --- |
| `aluminum` | `alfemnsi_recycle`, `alsi_dendritic`, `alsi_eutectic`, `benchmark_5comp` |
| `ndfeb` | `3d_surface_nucleation`, `spot_nucleation`, `surface_nucleation` |

현재 구현 규칙:
- `parameters` 에 들어온 값은 기존 파라미터와 merge 된다.
- `parameters.simulationType`, `parameters.alloySystem`, `parameters.composition` 은 응답의 최상위 필드로 분리되어 저장된다.
- merge 결과에 legacy runtime 값이 있으면 현재 dictionary와 선택된 reference template을 조회해 canonical snapshot으로 변환하고, PATCH의 제목 변경과 함께 최초 row 기준 full-snapshot CAS 한 번으로 저장한다.
- 제목만 수정한 기존 legacy row는 먼저 자동 이관을 저장한 뒤 최신 canonical row에 제목 변경을 적용한다. 이미 canonical인 row에서 `parameters`를 보내면 전용 PUT 사용을 요구하는 `422`다.
- legacy Worker/typed 요청의 `inputTemplate`/`input_template` 또는 저장값이 현재 공식 case이면 해당 template을 사용한다. case가 없거나 알 수 없으면 유사도 추측 없이 고정 reference `alsi_dendritic`을 사용한다.
- 레거시 `isExecutable` cache 계산에 사용하는 필수 항목은 `simulationType`, `alloySystem`, `inputTemplate`, `composition` 과 현재 로컬 검증 필드다.
- `inputTemplate` 은 빈 문자열이나 암묵적 기본값을 허용하지 않는다. 선택한 case family와 `composition.solvent`/`composition.solutes`가 일치하지 않으면 레거시 `ready` 저장 검증에서 `422 VALIDATION_ERROR` 로 거부한다. aluminum은 solvent `AL`, NdFeB는 solvent `FE`와 solute `ND`, `B` 조합을 사용한다.
- `composition.solutes` 값은 percent가 아닌 weight fraction이다. 각 값은 유한한 `0` 이상 `1` 미만이고 합은 `1` 미만이어야 하며, API 서버는 `7`을 `0.07`로 추정 변환하지 않는다.
- `coolingRate`, `gridSize`, `mpiPartition`, phase별 제어값 등 Lab optional override를 생략하거나 `null` 로 유지하면 API 서버는 오래된 공통 기본값을 채우지 않고 선택한 case baseline을 보존한다.
- `coolingRate`를 실제 값으로 제공하면 local validation flag와 무관하게 boolean/NaN/Infinity가 아닌 finite 양수여야 한다. `0` 이하 또는 비정상 숫자는 PATCH 처리에서 `422`다.
- 누락 필드가 없으면 legacy 수정 결과의 `status`는 `ready`, 하나라도 있으면 `draft`다. 자동 이관은 이 계산 결과를 보존하면서 저장 형식만 canonical로 바꾼다.
- 최신 Lab job 생성은 생성 출처와 무관하게 `parameters.contract="lab_parameter_dictionary_v2"`인 canonical snapshot만 허용한다. PATCH 성공 결과도 이 계약이므로 실행 가능하면 그대로 제출 경계로 진행할 수 있다.
- `queued`, `running` 상태에서는 수정할 수 없다.
- `completed`, `failed` 수정 가능성은 기존 PATCH 계약대로 유지한다. 저장소는 서비스가 읽은 full persisted snapshot을 부모 row 잠금 아래 비교하므로 동시 writer가 먼저 바꾼 경우 `409`이며, 수동 PUT 전용 `draft`/`ready` 제한을 이 PATCH에 잘못 적용하지 않는다.

Response `200 OK`:

```json
{
  "simulationId": "simulation-uuid",
  "title": "Al-Si solidification 2D",
  "status": "ready",
  "chatSessionId": "session-uuid",
  "simulationType": null,
  "alloySystem": "aluminum",
  "composition": null,
  "parameters": {
    "contract": "lab_parameter_dictionary_v2",
    "alloyType": "aluminum",
    "inputTemplate": "alsi_dendritic",
    "inputTemplateVersion": "b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91",
    "parameterDictionaryVersion": "<current-dictionary-version>",
    "parameters": [
      {
        "inputName": "COOLRATE",
        "actualInputName": "COOLRATE",
        "parameterLabel": null,
        "value": "-100"
      }
    ]
  },
  "isExecutable": true,
  "missingFields": [],
  "warnings": [],
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `simulationId`: 시뮬레이션 UUID
- `title`: 수정 후 제목
- `status`: 수정 후 상태
- `chatSessionId`: 연결된 대화 세션 UUID
- `simulationType`: 최상위 시뮬레이션 타입
- `alloySystem`: 최상위 합금계
- `composition`: 최상위 조성 정보
- `parameters`: 나머지 세부 파라미터
- `isExecutable`: 실행 가능 여부
- `missingFields`: 누락 필드 목록
- `warnings`: canonical 자동 이관 경로에서는 빈 배열. migration 대상이 아닌 legacy fallback 경로에서는 PFM payload 전처리 경고가 포함될 수 있다.
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

현재 구현 규칙 (migration 대상이 아닌 레거시 typed 초안 fallback용 PFM payload preprocessor):
- `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED=true` 이고 상태가 `ready` 가 되는 시점에 `SimulationPayloadPreprocessor` 가 phase alias / composition 원소 기호 정규화 / gridSize-mpiPartition / outputGa / liquidus / 일반 sanity 를 검증하고 자동 보정한다.
- `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED=false` 이면 LLM proxy 의 `canRun=true` 로 `ready` 가 된 파라미터를 신뢰하며 이 전처리 보정과 422 거부를 수행하지 않는다.
- 초안 저장 단계에서 `inputTemplate`의 `aluminum`/`ndfeb` family와 원소·조성·phase 조합을 레거시 규칙으로 검증한다.
- optional override가 생략되거나 `null` 이면 선택 case의 baseline을 유지하며, API 서버가 과거 전역 default로 값을 합성하지 않는다.
- 자동 보정된 값은 `parameters` / `composition` 응답에 그대로 반영되고 `warnings` 에 어떤 보정이 일어났는지 기록된다.
- 보정 불가능한 위반(예: `LIQUID:S` 입력, `gridSize % mpiPartition != 0`, `interfaceWidth` 가 2~6 밖, 개별 solute가 finite `[0,1)` 또는 합 `<1` 계약을 위반, 서로 다른 solute key가 공백 제거·대문자 변환 후 같은 기호로 충돌)은 `422 VALIDATION_ERROR` 로 거부한다. 정규화 충돌의 `details.reason`은 `duplicate_normalized_symbol`이며 `normalizedSymbol`, `conflictingSymbols`를 함께 반환한다.

Status Code:
- `200`: 수정 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 수정 불가 상태
- `422`: 자동 이관 문맥/값 검증 또는 레거시 PFM payload 전처리 실패
- `502`: 자동 이관 중 Lab dictionary 응답 계약 오류
- `503`: 자동 이관에 필요한 Lab dictionary 조회 일시 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: `queued` 또는 `running` 상태 시뮬레이션 수정 시도
- `VALIDATION_ERROR`: legacy-to-canonical 또는 fallback PFM payload 검증 실패
- `LEGACY_PARAMETER_MIGRATION_CONFLICT`: 동시 변경 또는 활성 job으로 자동 이관 CAS 실패

## GET /api/v1/simulations/{simulationId}/input-preview

설명:
Lab Server로 보낼 시뮬레이션 생성 요청의 outbound snapshot을 조회한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "simulationId": "simulation-uuid",
  "filename": "lab-simulation-request.json",
  "content": "{\n  \"simulation_name\": \"Manual_AlSi_12345678\",\n  \"alloy_type\": \"aluminum\",\n  \"input_template\": \"alsi_dendritic\",\n  \"input_template_version\": \"b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91\",\n  \"parameter_dictionary_version\": \"<current-dictionary-version>\",\n  \"parameters\": [\n    {\n      \"input_name\": \"AB1\",\n      \"parameter_label\": \"Alloy element\",\n      \"value\": \"AL\"\n    },\n    {\n      \"input_name\": \"AB2\",\n      \"parameter_label\": \"Alloy element\",\n      \"value\": null\n    }\n  ]\n}",
  "summary": "inputTemplate=alsi_dendritic, alloyType=aluminum, inputTemplateVersion=b74186a21a2c9db540af653b3e77ccf7758a8d92a90350435df6434193c74d91, dictionaryVersion=77419e3db93efc6ca997d8d364008e7c82afb1080c305547cf5a0f60a45f733d, parameterCount=2, suppliedValueCount=1",
  "generatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `simulationId`: 시뮬레이션 UUID
- `filename`: 항상 `lab-simulation-request.json`
- `content`: API 서버 public DTO를 Lab `SimulationRequest` snake_case 계약으로 변환한 JSON 문자열
- `summary`: 입력 요약 문자열
- `generatedAt`: 응답 생성 기준 시각

현재 구현 규칙:
- 먼저 상세 조회와 같은 access-triggered lazy migration을 실행한다. 실행 가능한 legacy row는 canonical parameter/final snapshot과 최신 preview를 full-snapshot CAS로 저장한 뒤 응답한다.
- 자동 이관 후에도 `isExecutable`이 `false`면 조회할 수 없다. 구조 변환 자체는 기존 실행 가능성/status를 새로 추론하지 않는다.
- legacy 값 충돌 또는 외부 계약 실패 시 과거 파일명/content/summary cache를 최신 Lab request로 노출하지 않고 zero-write 오류를 반환한다.
- 미리보기가 비어 있으면 현재 시뮬레이션에서 outbound snapshot을 생성해 저장한다.
- 최신 preview는 `simulation_name`, `alloy_type`, `input_template`, 선택적 `input_template_version`, `parameter_dictionary_version`, `parameters`를 포함한다. 저장된 `inputTemplateVersion`이 `null`이거나 기존 snapshot에 키가 없으면 optional outbound 필드를 생략한다. 실행 요청에서 `mpiNodes` 또는 `tdbFile`을 명시한 경우 실제 제출 snapshot에만 각각 `mpi_nodes`, `tdb_file`이 추가될 수 있다.
- `parameters[].value`의 문자열 또는 `null`은 저장된 canonical snapshot과 같은 의미로 직렬화한다. 숫자·boolean·원소·phase alias 변환을 하지 않는다.
- summary의 `suppliedValueCount`는 non-null `value` 개수다. 템플릿 상세의 기본값도 non-null일 수 있으므로 이를 사용자 override 개수로 해석하지 않는다.
- `elements`, `composition`, `phases`, 구 typed 물리 필드와 raw `input_name`은 preview 또는 실제 최신 Lab 제출 payload에 포함하지 않는다.
- DB 내부의 optional `_legacyMigrationRequestFingerprint`는 preview `content`/`summary`와 Lab 제출 payload에 포함하지 않는다.
- 이 응답은 API 서버가 제출할 `SimulationRequest`를 확인하기 위한 비권위 preview다. 일반 조회 시에는 아직 job별 TDB 선택이 없으며, 실제 `AA_PFM_input.TXT` materialization, case baseline 적용, dictionary freshness/identity와 TDB/runtime 최종 검증은 Lab Server가 담당한다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 아직 실행 가능한 상태가 아니거나 실행 중/동시 변경으로 자동 이관 불가
- `422`: legacy-to-canonical 전체 검증 실패
- `502`: 자동 이관 중 Lab dictionary 응답 계약 오류
- `503`: 자동 이관에 필요한 Lab dictionary 조회 일시 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: 입력 파일 생성 불가 상태
- `VALIDATION_ERROR`: legacy-to-canonical 변환 또는 canonical preview 검증 실패

## POST /api/v1/simulations/{simulationId}/jobs

설명:
시뮬레이션 실행 작업 생성을 시도한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- `title` (`string`, required, 1~200자): 시뮬레이션 공간 안에서 실행을 구분할 제목. 가장자리 공백 제거 후 빈 문자열일 수 없다.
- `description` (`string`, optional, 최대 2000자): 실행 조건, 목적 또는 비교 기준 설명. 빈 문자열은 저장 시 `null`로 정규화한다.
- `autoVisualization` (`boolean`, required): 자동 시각화 요청 여부
- `mpiNodes` (`string[]`, optional, 기본값 `[]`): Lab에 전달할 MPI 노드/슬롯 목록. 빈 배열이면 payload에서 생략해 Lab의 live 자동 배정을 사용한다.
- `tdbFile` (`string`, optional, 최대 255자): TDB 목록 API가 반환한 exact 파일명. 생략하거나 `null`이면 payload에서 생략해 선택 template의 기본 TDB를 유지한다.

요청 본문은 strict/exact shape이며 그 밖의 필드는 `422`다.

```json
{
  "title": "냉각 속도 비교 실험",
  "description": "NDFEB TDB 적용",
  "autoVisualization": false,
  "mpiNodes": [],
  "tdbFile": "NDFEB_minimal.TDB"
}
```

Response `201 Created`:

```json
{
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "title": "냉각 속도 비교 실험",
  "description": "냉각 속도 -10 조건",
  "status": "submitted",
  "submittedAt": "2026-04-01T00:20:00Z",
  "labJobId": "LAB-001",
  "warnings": [],
  "expectedProcessCount": null
}
```

Response Fields:
- `jobId`: 실행 작업 UUID
- `simulationId`: 대상 시뮬레이션 UUID
- `title`: 실행 작업 제목
- `description`: 실행 작업 설명, 없으면 `null`
- `status`: 생성 직후 작업 상태
- `submittedAt`: 제출 시각
- `labJobId`: 외부 랩서버 작업 식별자, 없으면 `null`
- `warnings`: 최신 canonical dictionary 경로에서는 자동 보정하지 않으므로 빈 배열
- `expectedProcessCount`: 수동 runtime literal에서 API 서버가 MPI partition을 해석하지 않으므로 `null`. 권위 있는 최종 값은 이후 작업 상세의 `mpiProcesses`

현재 구현 규칙:
- 부모 row의 legacy 파라미터를 실제 제출 검증에 사용하기 전에 access-triggered lazy migration을 실행한다. 변환이 성공하면 canonical snapshot과 preview를 DB에 먼저 저장한 뒤 같은 최신 엔터티로 제출을 계속한다.
- 수동 PUT, 검증된 LLM 응답 또는 자동 이관으로 `parameters.contract="lab_parameter_dictionary_v2"` snapshot을 저장해 실행 가능해진 시뮬레이션만 제출할 수 있다.
- 같은 시뮬레이션에 `submitted`, `pending`, `running` 작업이 이미 있으면 새 작업을 만들 수 없다.
- 이전 작업이 `completed`, `failed`, `cancelled`이면 활성 작업으로 보지 않는다. 부모 시뮬레이션이 최신 종료 작업을 따라 `completed` 또는 `failed`여도 canonical 실행 계약, `isExecutable=true`, 잠금 전후 parameter snapshot 일치와 활성 작업 부재를 만족하면 동일 시뮬레이션에 후속 작업을 만들 수 있다.
- 사용자 제목과 설명은 Lab payload와 분리해 `simulation_jobs`에 저장한다. 신규 Job 제목은 필수이며 가장자리 공백을 제거해 저장한다.
- 공식 case가 없는 구 typed/raw snapshot은 고정 reference `alsi_dendritic`을 뼈대로 자동 변환한다. unknown 값이나 충돌이 있는 snapshot은 전체 변환 실패로 원본을 유지한다.
- 제출 직전에 case family, 두 version 형식, identity 중복과 runtime literal 안전성을 다시 검사한다. 기존 snapshot의 `inputTemplateVersion` 키 누락은 optional precondition 미사용으로 호환한다.
- canonical 경로는 생성 출처와 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED` 값에 무관하게 `SimulationPayloadPreprocessor`를 우회한다. `value`의 `string|null`을 숫자·boolean·원소·phase alias로 바꾸거나 MPI 값을 추론하지 않는다.
- Lab payload는 `simulation_name`, `alloy_type`, `input_template`, 선택적 `input_template_version`, `parameter_dictionary_version`, `parameters`, 선택적 `mpi_nodes`와 선택적 `tdb_file`만 포함한다. `parameters[]`는 `input_name`, required exact `actual_input_name`, nullable `parameter_label`, `value` exact shape다. persistence `contract`와 `_migrationAudit`은 포함하지 않는다.
- 저장된 `inputTemplateVersion`이 non-null이면 같은 문자열을 `input_template_version`으로 전달한다. `null`이거나 기존 snapshot에 키가 없으면 해당 optional 필드를 생략한다.
- `mpiNodes`가 비어 있으면 `mpi_nodes`를 생략하고, 값이 있으면 문자열 배열을 순서대로 전달한다.
- non-null `tdbFile`은 활성 작업 중복 검사를 통과한 뒤 현재 TDB catalog에서 exact membership을 확인한다. template/family 기반 대응 규칙은 적용하지 않으며, 목록에 없는 값은 로컬 attempt와 Lab 제출을 만들기 전에 `422`다.
- `tdbFile`이 생략되거나 `null`이면 catalog를 조회하지 않고 `tdb_file`도 보내지 않아 선택 template의 기본 TDB를 유지한다.
- 제출 전에 정확한 `lab-simulation-request.json` outbound snapshot을 보장한다. 기본 preview에는 실행 옵션이 없으므로 `tdb_file`이 없고, 실제 제출 snapshot에는 사용자가 선택한 경우에만 exact `tdb_file`이 포함된다. 실제 `AA_PFM_input.TXT`, 최신 dictionary version/identity, 제공된 template version과 현재 raw file 일치, case baseline, TDB/runtime dependency는 Lab Server가 job 생성 요청에서 최종 검증한다.
- 랩서버 명세의 `user_uuid` 는 별도 랩서버 계정 식별자가 아니라 API 서버에서 사용하는 사용자 UUID를 의미한다. 제출 시에는 인증 사용자 UUID를 사용하고, 기존 랩 작업 조회/취소/결과 조회 시에는 해당 작업 소유자 UUID를 사용한다.
- 랩 Gateway로 실행 제출 요청을 보낸다. `lab_server_api_docs.md` 기준 `POST /api/v1/users/{userUuid}/simulations`만 사용하고 PFM 8001 포트를 직접 호출하지 않는다. `parameters[]`에는 uppercase `input_name`, current dictionary exact `actual_input_name`, nullable `parameter_label`, `string|null` `value`를 보내며 구 `parameter_name`/`occurrence`, typed field와 top-level raw assignment key는 보내지 않는다.
- 제출 timeout은 60초이며 원격 resource 중복을 막기 위해 자동 재시도하지 않는다. 업스트림 성공 응답은 `status="accepted"`, 8자리 영숫자 `simulation_id`, 요청과 같은 `user_uuid`/`simulation_name`, non-empty `message`, nullable `app_directory` 계약을 모두 검증한다.
- Lab/Trame 공통 헤더는 API key 인증을 포함하고 현재 API 요청 ID가 `[A-Za-z0-9._:-]{1,128}`이면 `X-Request-ID`로 전달한다. 부적합한 요청 ID는 전달하지 않으며 credential과 runtime literal은 로그에 기록하지 않는다.
- 실행 취소는 Gateway 모드에서 `lab_server_api_docs.md` 기준 경로인 `POST /api/v1/users/{userUuid}/simulations/{labJobId}/stop` 을 사용한다.
- 상태 상세 GET은 30초, 중지 POST는 60초 timeout을 사용한다. 상태 응답의 identity/lifecycle/progress/MPI shape와 중지 응답의 non-empty `message`, terminal `stopped_at`, `stop_result.status` 조합이 맞는 경우에만 로컬 상태를 변경한다.
- API 서버는 외부 호출 전에 새 UUID를 생성하고, 그 값을 public `jobId`와 Lab 제출 이름 suffix에 함께 사용한다. Lab `simulation_name`은 정규화한 시뮬레이션 제목과 UUID 앞 8자리로 결정되며, 동일 로컬 attempt의 제출 snapshot 안에서 바뀌지 않는다.
- `MysqlSimulationJobRepository.save_if_no_active_job()`은 부모 `simulations` 행을 `FOR UPDATE`로 잠근 트랜잭션에서 현재 내부 `parameters_json`과 제출 준비 시 읽은 내부 기대 snapshot의 exact 일치, 활성 작업 부재 확인과 `SUBMITTED` attempt INSERT를 함께 수행한다. 부모 `status`는 종료된 최신 작업의 이력 상태일 수 있으므로 이 트랜잭션의 제출 precondition으로 사용하지 않는다. 내부 parameter precondition에는 optional migration fingerprint가 유지되지만, job의 공개 `parameterSnapshot`/`finalParameterSnapshot`을 만들 때는 제거한다. 따라서 동시에 들어온 제출 요청 중 하나만 외부 호출 단계로 진행하며, 동시 수동 PUT이 먼저 저장됐으면 과거 snapshot 제출은 `409`로 중단한다.
- 외부 호출 전 attempt에는 `labJobId=null`, 제출할 정확한 payload와 입력 snapshot, `latestProgressData.submissionState="awaiting_upstream_response"`를 저장한다. 이 `submitted` 행도 활성 작업이므로 응답 결과를 확정하기 전 동일 시뮬레이션 재제출을 막는다.
- 업스트림의 `accepted`는 job 등록 수락일 뿐 background materialization/build/run 성공을 뜻하지 않는다. 정확히 일치하는 `user_uuid`, 저장한 `simulation_name`, 비어 있지 않은 `simulation_id`가 확인되면 기존 attempt에 `labJobId`를 연결하고 `submissionState="accepted"`, 시뮬레이션 `queued`를 저장한 뒤 HTTP polling 또는 WebSocket으로 terminal 상태까지 동기화한다.
- 제출 성공으로 인정하려면 upstream 응답의 `status`가 정확히 `accepted`이고 `simulation_id`가 비어 있지 않으며 `user_uuid`와 `simulation_name`이 요청 값과 정확히 일치해야 한다. HTTP `200`이어도 하나라도 만족하지 않으면 malformed upstream 응답으로 분류해 accepted로 연결하지 않고 `502 UPSTREAM_LAB_ERROR`를 반환한다.
- Lab raw state는 `pending -> pending`, `building/running/stopping -> running`, `completed -> completed`, `failed -> failed`, `stopped -> cancelled` 로 public job 상태에 매핑한다.
- 내부 검증 또는 사용자 요청 값에 대한 업스트림 `422`는 `422 VALIDATION_ERROR` 로 변환한다. 공식 case baseline, TDB, runtime dependency 또는 build/run 계층 실패는 필드 입력 오류로 꾸미지 않고 `502 UPSTREAM_LAB_ERROR` 또는 수락 후 job `failed`와 `errorMessage`로 노출한다.
- timeout, connection reset, malformed accepted 응답, `409`, `502`/`503`/`504`/`530`처럼 원격 생성 여부가 불명확한 실패에서는 attempt를 `submitted`로 유지하고 `submissionState="reconciliation_required"`로 표시한다. 시뮬레이션은 `queued`로 유지하며 동일 요청을 blind retry하지 않는다.
- 작업 조회·상태 동기화는 API key, 고정 30초 timeout과 읽기 재시도 정책으로 `GET /api/v1/users/{userUuid}/simulations`를 호출해 저장된 `simulation_name`으로 Lab 작업 목록을 재조정한다. Exact match가 한 건이면 그 `simulation_id`를 기존 attempt에 연결하고, 정상 목록에서 미생성이 확정되면 attempt를 `failed`로 끝낸 뒤 제출 전 시뮬레이션 상태를 복원한다. 둘 이상 일치하거나 목록 계약이 malformed이거나 호출이 실패하면 `not_found`로 강등하지 않고 불명확 attempt를 `submitted`로 유지한다.
- 부모 시뮬레이션 status partial writer는 해당 job이 여전히 최신이고 기대 job status와 일치하는지뿐 아니라, 현재 내부 parameter/final snapshot에서 fingerprint를 제거한 공개 revision이 job의 공개 snapshot과 같은지 먼저 확인한다. DB UPDATE도 내부 `parameters_json`/`final_parameters_json` exact precondition을 사용하므로, 제출 후 파라미터 revision이 달라진 job의 polling이나 취소 결과가 부모 status를 덮어쓰지 않는다. 과거 job의 공개 snapshot 두 컬럼이 모두 `NULL`인 경우에는 배포 전부터 실행 중이던 non-manual typed/raw 부모가 아직 `queued`/`running`일 때만 종료 상태 동기화를 허용한다. lazy migration된 수동 부모 또는 `draft`/`ready` 부모는 job 자체만 동기화하고 부모 status는 갱신하지 않는다.

Status Code:
- `201`: 제출 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 실행 가능한 canonical snapshot이 아니거나, 제출 준비 이후 parameter snapshot이 변경됐거나, 진행 중 작업이 존재함
- `422`: 요청 본문 형식 오류, 현재 catalog에 없는 `tdbFile` 또는 시뮬레이션 파라미터 검증 실패
- `502`: 업스트림 랩서버 연동 실패
- `503`: 자동 이관에 필요한 Lab dictionary 또는 선택 TDB 검증에 필요한 catalog 조회 일시 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: 실행 가능한 canonical snapshot 미충족, 잠금 전후 parameter snapshot 불일치 또는 활성 작업 존재
- `VALIDATION_ERROR`: 수동 snapshot 계약 위반, stale dictionary version, 현재 catalog에 없는 `tdbFile`, 알 수 없거나 중복된 public identity 또는 안전하지 않은 runtime literal
- `LEGACY_PARAMETER_MIGRATION_CONFLICT`: 동시 변경 또는 활성 job으로 부모 snapshot 저장 실패
- `legacy_contract_not_supported`: 옮길 runtime 값도 공식 case도 없는 빈 legacy row를 canonical PUT 없이 제출하려는 경우의 validation reason
- `UPSTREAM_LAB_ERROR`: 랩서버 제출 실패

Response `422 Unprocessable Entity`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "시뮬레이션 파라미터가 랩서버 검증을 통과하지 못했습니다.",
    "details": {
      "source": "lab-server",
      "upstreamStatus": 422,
      "upstreamErrorType": "http_4xx_response",
      "upstreamDetail": [
        {
          "loc": ["body", "parameter_dictionary_version"],
          "type": "value_error",
          "msg": "parameter_dictionary_version is stale",
          "input": "77419e3db93efc6ca997d8d364008e7c82afb1080c305547cf5a0f60a45f733d"
        }
      ],
      "invalidFields": [
        "parameterDictionaryVersion"
      ],
      "validationErrors": [
        {
          "field": "parameterDictionaryVersion",
          "sourceField": "parameter_dictionary_version",
          "reason": "value_error",
          "message": "parameter_dictionary_version is stale",
          "actual": "77419e3db93efc6ca997d8d364008e7c82afb1080c305547cf5a0f60a45f733d"
        }
      ]
    }
  }
}
```

Validation Details Fields:
- `source`: 검증 오류를 반환한 시스템, 현재는 `lab-server`
- `upstreamStatus`: 업스트림 HTTP 상태 코드
- `upstreamErrorType`: 내부 업스트림 실패 분류값
- `upstreamDetail`: Lab 422 응답의 `detail`. endpoint에 따라 배열, 문자열 또는 객체일 수 있으며 컨테이너 형태는 보존한다. 다만 credential, canonical parameter runtime literal, 내부 경로·URL, 비공개 Trame session ID는 응답 전에 정제한다.
- `invalidFields`: 프론트에서 강조 표시할 필드 이름 목록
- `validationErrors[]`: 필드별 상세 검증 오류 목록
- `validationErrors[].field`: 내부 camelCase 기준 필드 이름
- `validationErrors[].sourceField`: 업스트림 원본 snake_case 필드 이름
- `validationErrors[].reason`: 업스트림 검증 타입
- `validationErrors[].message`: 업스트림 검증 메시지
- `validationErrors[].actual`: 실제 전송된 값
- `validationErrors[].minimum` / `maximum`: 업스트림이 제공한 제약값
- `validationErrors[].upstreamDetail`: FastAPI 표준 `loc/msg/type` 형태가 아닌 문자열·객체 detail을 정규화할 때 함께 보존하는 정제된 upstream 값
- Lab의 `input_template_version` 오류 위치는 공개 `inputTemplateVersion` 필드로, `parameter_dictionary_version`은 `parameterDictionaryVersion`으로, `tdb_file`은 `tdbFile`로 매핑한다.

Response `502 Bad Gateway`:

```json
{
  "error": {
    "code": "UPSTREAM_LAB_ERROR",
    "message": "랩서버 실행 작업 제출에 실패했습니다.",
    "details": {
      "operation": "submit",
      "upstreamStatus": 403,
      "upstreamErrorType": "http_4xx_response",
      "retryable": false,
      "configuredLabServerMode": "lab-gateway-proxy",
      "labApiKeyConfigured": true,
      "cloudflareAccessJwtConfigured": false,
      "cloudflareServiceTokenConfigured": false,
      "browserHeaderBundleConfigured": true,
      "failureCategory": "cloudflare_browser_signature_block",
      "actionGuide": "https://lab.cmsl-kookmin.com 보호 API 호출에 필요한 Gateway API Key와 필요한 경우 Cloudflare/브라우저 호환 헤더를 설정하세요."
    }
  }
}
```

Error Details Fields:
- `operation`: 실패한 랩 연동 작업 종류, `submit`
- `upstreamStatus`: 업스트림 HTTP 상태 코드, 없으면 `null`
- `upstreamErrorType`: 내부 업스트림 실패 분류값
- `retryable`: 재시도 가능 여부
- `configuredLabServerMode`: 현재 항상 `lab-gateway-proxy`
- `labApiKeyConfigured`: 랩 Gateway API Key 헤더 설정 여부. `PFM_LAB_SERVER_API_KEY` 를 우선 사용하고, 값이 없으면 `GATEWAY_API_KEY` 를 호환 별칭으로 사용한다.
- `cloudflareAccessJwtConfigured`: Cloudflare Access JWT 헤더 설정 여부
- `cloudflareServiceTokenConfigured`: Cloudflare 서비스 토큰 헤더 설정 여부
- `browserHeaderBundleConfigured`: submit/cancel 공통 브라우저 헤더 JSON 묶음 설정 여부
- `failureCategory`: 운영 판단용 상위 실패 분류값
- `actionGuide`: 운영자가 바로 확인할 권장 조치
- `retryable=true` 여도 create 요청을 같은 body로 자동 재전송한다는 뜻은 아니다. create timeout은 중복 원격 job 가능성을 먼저 확인하고 사용자의 명시적 재시도만 허용한다.

## GET /api/v1/simulations/{simulationId}/jobs

설명:
시뮬레이션에 연결된 실행 작업 목록을 조회한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- `sync` (`boolean`, optional, 기본값 `true`): `true`이면 목록 응답 전에 각 실행의 랩서버 상태를 동기화하고, `false`이면 DB 캐시만 조회한다.
- `title` (`string`, optional, 1~200자): 실행 작업 제목 부분 검색어

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "jobId": "job-uuid",
      "title": "냉각 속도 비교 실험",
      "description": "냉각 속도 -10 조건",
      "status": "submitted",
      "mpiNodes": [],
      "mpiProcesses": null,
      "submittedAt": "2026-04-01T00:20:00Z",
      "startedAt": null,
      "finishedAt": null
    }
  ]
}
```

Response Fields:
- `items[].jobId`: 실행 작업 UUID
- `items[].title`: 시뮬레이션 공간 안에서 실행을 구분할 제목
- `items[].description`: 실행 조건·목적 설명, 없으면 `null`
- `items[].status`: 작업 상태
- `items[].mpiNodes`: 랩서버 MPI 노드 배정 목록. 예: `["i003:5"]` 는 `i003` 노드에서 MPI 프로세스/CPU 슬롯 5개 사용
- `items[].mpiProcesses`: 랩서버 MPI 프로세스/CPU 슬롯 총 개수, 없으면 `null`
- `items[].submittedAt`: 제출 시각
- `items[].startedAt`: 시작 시각, 없으면 `null`
- `items[].finishedAt`: 종료 시각, 없으면 `null`

현재 구현 규칙:
- `sync=true` 이면 시뮬레이션에 연결된 각 `labJobId` 기준으로 랩서버 HTTP 상태 상세(Gateway `GET /api/v1/users/{userUuid}/simulations/{labJobId}`)를 조회해 실행 상태와 MPI 자원 정보를 동기화한다. 랩서버 응답이 `response`/`data` 로 감싸진 경우 상위 `status` 보다 내부 `state` 를 실제 실행 상태로 우선한다.
- 로컬 job이 이미 `completed` 또는 `failed`이고 MPI snapshot이 있어도 `sync=true`는 상태 상세를 다시 조회한다. Lab이 서로 다른 terminal 상태를 반환하면 job, 최신 실행의 부모 시뮬레이션, job event를 함께 교정한다. stale non-terminal 응답은 기존 terminal snapshot을 되돌리지 않는다.
- `sync=false` 이면 랩서버를 호출하지 않고 `simulation_jobs` 캐시만 반환한다.
- 직전 랩서버 상태 상세 동기화에서 `502`, `503`, `504`, `530` 같은 일시 업스트림 실패가 발생한 `jobId` 는 짧은 메모리 쿨다운 동안 재동기화를 건너뛰고 DB 캐시를 반환할 수 있다.
- 결과 메타데이터(output summary/fields/log/basic) 동기화는 비싼 작업이므로 본 엔드포인트에서는 수행하지 않으며, 결과 도메인 엔드포인트(`GET /simulations/{id}/results` 등)에서만 발생한다. 결과 도메인 동기화도 이미 가져온 랩서버 status 가 `running`/`pending` 이면 active job 과 부모 시뮬레이션 상태를 함께 보정한다.
- 부모 시뮬레이션 상태는 최신 실행 작업만 대표한다. 과거 job 동기화는 해당 job 캐시만 갱신하고 최신 실행에서 결정된 시뮬레이션 상태를 덮어쓰지 않는다.
- `title` 검색어는 앞뒤 공백을 제거한 뒤 literal 부분 일치로 적용한다. `%`, `_`는 wildcard가 아닌 일반 문자로 검색하며, 공백뿐이면 필터를 적용하지 않는다.
- 느린 마이그레이션 중 제목이 비어 있는 기존 행은 `jobId`를 표시 제목과 검색 대상으로 사용한다.
- 응답 정렬은 `submittedAt DESC`, `createdAt DESC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음

## GET /api/v1/job-inputs

설명:
현재 사용자가 소유한 Job 중 Lab 입력 파일 조회에 사용할 수 있는 실행 작업을 최신순 페이지로 조회한다.

Request Path:
- 없음

Request Query:
- `page` (`integer`, optional, 기본값 `1`, 최소 `1`): 조회할 페이지 번호
- `pageSize` (`integer`, optional, 기본값 `20`, 최소 `1`, 최대 `100`): 한 페이지의 항목 수
- `title` (`string`, optional, 1~200자): 실행 작업 제목 부분 검색어

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "jobId": "job-uuid",
      "title": "냉각 속도 비교 실험"
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1
}
```

Response Fields:
- `items[].jobId`: API 서버 실행 작업 UUID
- `items[].title`: 실행 작업 제목. 기존 데이터의 제목이 `null`, 빈 문자열 또는 공백뿐이면 `jobId`와 같은 값을 반환한다.
- `page`: 현재 페이지 번호
- `pageSize`: 요청에 적용된 페이지 크기
- `total`: 현재 사용자와 적용된 `title` 검색 조건에 해당하는 전체 과거 입력 Job 개수

현재 구현 규칙:
- 인증 계정 UUID와 `simulation_jobs.user_id`를 조인해 본인 소유 Job만 조회한다.
- 실제 Lab 입력 조회 경계가 없는 제출 실패 attempt를 제외하기 위해 `labJobId`가 비어 있지 않은 Job만 포함한다.
- `title` 검색어는 앞뒤 공백을 제거하고 literal 부분 일치로 적용한다. `%`, `_`는 wildcard가 아닌 일반 문자로 검색하며, 공백뿐이면 필터를 적용하지 않는다.
- 느린 마이그레이션 중 제목이 비어 있는 기존 행은 `jobId`를 표시 제목과 검색 대상으로 사용한다.
- 응답은 `submittedAt DESC`, `createdAt DESC`, 내부 PK DESC 순서로 정렬한다.
- 목록 조회는 Lab Server를 호출하지 않는다. 사용자가 항목을 선택하면 `GET /api/v1/jobs/{jobId}/input` 또는 `/input-payload`로 실제 원문·재사용 payload를 조회한다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `422`: `page`, `pageSize` 또는 `title` 길이 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- FastAPI 기본 validation 응답: `page`, `pageSize` 또는 `title`이 허용 범위를 벗어남

## GET /api/v1/jobs/{jobId}

설명:
개별 실행 작업 상세를 조회한다.

Request Path:
- `jobId` (`string`, required): 실행 작업 UUID

Request Query:
- `sync` (`boolean`, optional, default `true`): `true` 이면 응답 전 랩서버 HTTP 상태 상세를 조회해 실행 상태와 MPI 자원 캐시를 갱신한다. `false` 이면 외부 호출 없이 DB 캐시만 반환한다.

Request Body:
- 없음

Response `200 OK`:

```json
{
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "title": "냉각 속도 비교 실험",
  "description": "냉각 속도 -10 조건",
  "resultId": "result-uuid",
  "labJobId": "LAB-001",
  "status": "running",
  "progress": 42.5,
  "currentStep": "meshing",
  "mpiNodes": ["i003:5"],
  "mpiProcesses": 5,
  "parameterSnapshot": {
    "gridSize": [100, 1, 100],
    "coolingRate": 10.0
  },
  "finalParameterSnapshot": {
    "gridSize": [100, 1, 100],
    "mpiPartition": [1, 1, 5],
    "coolingRate": 10.0
  },
  "inputFile": {
    "filename": "lab-simulation-request.json",
    "path": "generated/simulation-uuid/lab-simulation-request.json",
    "content": "{\"input_template\":\"alsi_dendritic\"}",
    "summary": "Lab simulation request snapshot"
  },
  "submittedAt": "2026-04-01T00:20:00Z",
  "startedAt": "2026-04-01T00:21:00Z",
  "finishedAt": null,
  "errorMessage": null
}
```

Response Fields:
- `jobId`: 실행 작업 UUID
- `simulationId`: 대상 시뮬레이션 UUID
- `title`: 시뮬레이션 공간 안에서 실행을 구분할 제목
- `description`: 실행 조건·목적 설명, 없으면 `null`
- `resultId`: 동기화된 결과 UUID, 결과 레코드가 아직 만들어지지 않았으면 `null`
- `labJobId`: 외부 랩서버 작업 식별자
- `status`: 작업 상태
- `progress`: 진행률 퍼센트, 없으면 `null`
- `currentStep`: 현재 단계 설명, 없으면 `null`
- `mpiNodes`: 랩서버 MPI 노드 배정 목록. 예: `["i003:5"]` 는 `i003` 노드에서 MPI 프로세스/CPU 슬롯 5개 사용
- `mpiProcesses`: 랩서버 MPI 프로세스/CPU 슬롯 총 개수, 없으면 `null`
- `parameterSnapshot`: job 제출 시점 공개 시뮬레이션 파라미터 snapshot. DB 내부 `_legacyMigrationRequestFingerprint`는 제거하며 기존 데이터나 저장값이 없으면 `null`
- `finalParameterSnapshot`: job 제출 직전 전처리/정규화까지 반영된 최종 공개 파라미터 snapshot. DB 내부 fingerprint는 제거하며 기존 데이터나 저장값이 없으면 `null`
- `inputFile`: job 제출 시점 Lab outbound request snapshot, 기존 데이터나 저장값이 없으면 `null`. 필드명은 호환성을 위해 유지하지만 실제 Lab-generated solver input을 뜻하지 않는다.
- `inputFile.filename`: request snapshot 파일명. 신규 데이터는 `lab-simulation-request.json`
- `inputFile.path`: request snapshot 내부 경로, 없으면 `null`. `generated/...` 같은 안전한 상대 경로는 그대로 반환하고 Windows/POSIX 절대 경로는 `[REDACTED_PATH]`로 마스킹한다.
- `inputFile.content`: Lab `SimulationRequest` JSON 본문 snapshot, 없으면 `null`
- `inputFile.summary`: request 요약 snapshot, 없으면 `null`
- `submittedAt`: 제출 시각
- `startedAt`: 시작 시각, 없으면 `null`
- `finishedAt`: 종료 시각, 없으면 `null`
- `errorMessage`: 실패 메시지, 없으면 `null`

현재 구현 규칙:
- `sync=true` 이면 대상 `labJobId` 기준으로 랩서버 HTTP 상태 상세(Gateway `GET /api/v1/users/{userUuid}/simulations/{labJobId}`)를 조회해 실행 상태와 MPI 자원 정보를 동기화한다. 랩서버 응답이 `response`/`data` 로 감싸진 경우 상위 `status` 보다 내부 `state` 를 실제 실행 상태로 우선한다.
- `sync=false` 이면 랩서버를 호출하지 않고 `simulation_jobs` 캐시만 반환한다.
- `parameterSnapshot`, `finalParameterSnapshot`, `inputFile` 은 `simulation_jobs` 에 저장된 제출 시점 snapshot 을 반환한다. `inputFile`은 outbound request이며 실제 `AA_PFM_input.TXT`는 Lab Server가 생성한다. 마이그레이션 이전 job은 snapshot 컬럼이 `NULL`일 수 있으므로 해당 필드는 `null`일 수 있다.
- `title`, `description`은 Lab 상태와 독립적인 API 서버 Job metadata다. 기존 행의 제목이 비어 있으면 조회 응답에서 `jobId`를 제목으로 사용한다.
- 직전 랩서버 상태 상세 동기화에서 `502`, `503`, `504`, `530` 같은 일시 업스트림 실패가 발생한 `jobId` 는 짧은 메모리 쿨다운 동안 재동기화를 건너뛰고 DB 캐시를 반환할 수 있다.
- 로컬 job이 이미 `completed` 또는 `failed`이고 MPI snapshot이 있어도 `sync=true`는 상태 상세를 다시 조회한다. Lab이 서로 다른 terminal 상태를 반환하면 Lab 값을 기준으로 job 상태와 snapshot을 교정하고, 해당 job이 최신 실행이면 부모 시뮬레이션 상태도 조건부 갱신 규칙으로 보정하며 job event를 남긴다. stale `pending`/`building`/`running`/`stopping` 응답은 기존 terminal `status`, `progress`, `currentStep`, `errorMessage`, lifecycle 시각과 `latestProgressData`를 보존하고, 타입과 값이 검증된 `mpiNodes`/`mpiProcesses`만 보강한다. 로컬 `cancelled`는 사용자 취소 상태 보호를 위해 상태 상세 재조회 대상에서 제외한다.
- 결과 메타데이터(output summary/fields/log/basic) 동기화는 본 엔드포인트에서 수행하지 않는다. 결과는 사용자가 결과 도메인 엔드포인트(`GET /results/{resultId}` 등)를 조회할 때 동기화된다.
- `resultId` 는 응답 시점에 `simulation_results` 테이블에서 `job_id` 로 조회한 값이다. 결과 레코드가 아직 만들어지지 않았으면 `null` 이며, 이 경우 클라이언트는 `GET /api/v1/simulations/{simulationId}/results` 또는 `GET /api/v1/results/{resultId}` 호출로 결과 생성을 트리거하고 후속 폴링으로 기다린다.
- 부모 시뮬레이션 상태는 최신 실행 작업만 대표한다. 과거 job 상세 동기화는 해당 job 캐시만 갱신하고 최신 실행에서 결정된 시뮬레이션 상태를 덮어쓰지 않는다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 실행 작업 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 실행 작업 없음

## PATCH /api/v1/jobs/{jobId}

설명:
본인이 소유한 실행 작업의 제목을 변경한다.

Request Path:
- `jobId` (`string`, required): 실행 작업 UUID

Request Query:
- 없음

Request Body:

```json
{
  "title": "수정된 냉각 속도 비교 실험"
}
```

Request Fields:
- `title` (`string`, required, 1~200자): 변경할 실행 작업 제목. 앞뒤 공백 제거 후 빈 문자열일 수 없다.

Response `200 OK`:

```json
{
  "jobId": "job-uuid",
  "title": "수정된 냉각 속도 비교 실험",
  "description": "냉각 속도 -10 조건"
}
```

Response Fields:
- `jobId`: 실행 작업 UUID
- `title`: 변경 후 실행 작업 제목
- `description`: 기존 실행 작업 설명, 없으면 `null`

현재 구현 규칙:
- 인증 사용자가 접근할 수 있는 실행 작업인지 먼저 검증하고 본인 소유 Job의 `title`, `updatedAt`만 partial update한다.
- 정규화한 새 제목이 기존 제목과 같으면 DB 쓰기 없이 정상 no-op 응답을 반환한다.
- 제목은 API 서버 로컬 메타데이터이므로 Lab Server 상태나 입력 파일을 수정하거나 외부 HTTP 호출을 수행하지 않는다.
- 기존 제목이 비어 있어 조회에서 Job UUID를 fallback으로 표시하던 행도 명시적으로 새 제목을 저장할 수 있다.

Status Code:
- `200`: 제목 변경 성공 또는 동일 제목 no-op
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 실행 작업 없음
- `409`: 접근 확인 뒤 실행 작업이 변경되거나 사라져 partial update 실패
- `422`: 요청 본문 형식 또는 제목 길이 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 실행 작업 없음
- `CONFLICT`: 제목 변경 시점의 작업 정보 충돌
- FastAPI 기본 validation 응답: `title`이 없거나 문자열이 아니거나 허용 길이를 벗어남

## GET /api/v1/jobs/{jobId}/input

설명:
본인이 소유한 과거 실행의 실제 Lab `AA_PFM_input.TXT` 원문을 작업 제목·설명과 함께 조회한다.

Request Path:
- `jobId` (`string`, required): API 서버 실행 작업 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "jobId": "job-uuid",
  "title": "냉각 속도 비교 실험",
  "description": "냉각 속도 -10 조건",
  "filename": "AA_PFM_input.TXT",
  "content": "IMORI=100\nJMORI=1\nKMORI=100",
  "contentEncoding": "utf-8",
  "mediaType": "text/plain",
  "sizeBytes": 31
}
```

Response Fields:
- `jobId`: API 서버 실행 작업 UUID
- `title`: 실행 작업 제목
- `description`: 실행 작업 설명, 없으면 `null`
- `filename`: Lab이 반환한 입력 파일명
- `content`: 실제 저장된 Lab 입력 파일 UTF-8 원문
- `contentEncoding`: 항상 `utf-8`
- `mediaType`: 항상 `text/plain`
- `sizeBytes`: 원본 입력 파일 byte 크기

현재 구현 규칙:
- API 서버 Job 소유권을 먼저 검증하고 저장된 `ownerAccountId`와 `labJobId`만 Lab path에 사용한다. 클라이언트가 Lab 사용자 또는 작업 식별자를 전달할 수 없다.
- 미리보기는 Job의 `title`, nullable `description`을 항상 함께 반환하며, 기존 빈 제목은 `jobId`로 대체한다.
- Lab `user_uuid`, `simulation_id`, `simulation_name`이 저장된 Job 매핑과 일치하고 exact response shape가 유효할 때만 공개 DTO로 변환한다.
- Lab 내부 절대 경로, 사용자 namespace와 Lab 작업 식별자는 응답에 포함하지 않는다.
- 기존 job 상세의 `inputFile`은 제출 당시 API 서버 outbound JSON snapshot이고, 이 endpoint의 `content`는 Lab이 보관한 실제 solver input 원문이므로 의미가 다르다.
- `LabServerGateway.fetch_simulation_job_input_preview()`은 공개 Lab Gateway의 `/input` 경로에 API Key를 포함한 실제 GET 요청을 보내며 30초 timeout과 읽기 재시도 정책을 적용한다. 입력 파일 `content`는 운영 로그 응답 요약에서 제외한다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 실행 작업 접근 권한 없음
- `404`: API 서버 Job 또는 Lab 입력 파일 없음
- `409`: Job에 `labJobId`가 없거나 Lab 입력 조회 충돌
- `502`: Lab 응답 계약 불일치 또는 비재시도 업스트림 실패
- `503`: 재시도 가능한 Lab 연결/timeout 실패 또는 과거 입력 서비스 조립 불가

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: API 서버 실행 작업 없음
- `LAB_JOB_ID_REQUIRED`: Lab 작업 식별자 없음
- `HISTORICAL_INPUT_NOT_FOUND`: Lab 입력 파일 없음
- `HISTORICAL_INPUT_CONFLICT`: Lab 입력 조회 충돌
- `HISTORICAL_INPUT_UPSTREAM_ERROR`: Lab 과거 입력 조회 실패
- `INVALID_HISTORICAL_INPUT_RESPONSE`: Lab 입력 원문 응답 계약 불일치
- `HISTORICAL_INPUT_UNAVAILABLE`: 과거 입력 서비스 조립 불가 또는 비정상 무응답

## GET /api/v1/jobs/{jobId}/input-payload

설명:
본인이 소유한 과거 실행을 새 수동 시뮬레이션으로 불러올 수 있도록 current parameter dictionary 기반 재사용 payload를 작업 제목·설명과 함께 조회한다. Lab Server는 이 응답을 만들 때 어떤 template 파일도 읽지 않고 current dictionary 단일 계약만 사용한다.

Request Path:
- `jobId` (`string`, required): API 서버 실행 작업 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "jobId": "job-uuid",
  "title": "냉각 속도 비교 실험",
  "description": "냉각 속도 -10 조건",
  "inputTemplate": "alsi_dendritic",
  "alloyType": "aluminum",
  "dictionaryVersion": "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
  "inputTemplateVersion": null,
  "tdbFile": "Al2022_GIGA_pycalphad.TXT",
  "parameterCount": 2,
  "requestPayload": {
    "simulationName": null,
    "alloyType": "aluminum",
    "inputTemplate": "alsi_dendritic",
    "inputTemplateVersion": null,
    "tdbFile": "Al2022_GIGA_pycalphad.TXT",
    "parameterDictionaryVersion": "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    "parameters": [
      {
        "inputName": "AB1",
        "actualInputName": "AB1",
        "parameterLabel": "Alloy element",
        "value": "AL"
      },
      {
        "inputName": "AB2",
        "actualInputName": "AB2",
        "parameterLabel": "Alloy element",
        "value": "SI"
      }
    ],
    "mpiNodes": []
  },
  "unmappedInputNames": []
}
```

Response Fields:
- `jobId`: API 서버 실행 작업 UUID
- `title`: 실행 작업 제목
- `description`: 실행 작업 설명, 없으면 `null`
- `inputTemplate`: 원본 job에 저장된 calculation case 이름 문자열. 현재 승인 catalog의 enum 값이 아닐 수 있다.
- `alloyType`: 원본 job에 저장된 alloy family 문자열. 현재 승인 값이 아닐 수 있다.
- `dictionaryVersion`: 응답 시점 current parameter dictionary SHA-256. 이 payload의 유일한 계약 version이다.
- `inputTemplateVersion`: 항상 `null`. 재사용 payload는 template 파일 hash precondition을 포함하지 않는다.
- `tdbFile`: 원본 job이 사용한 exact TDB 파일명. 없으면 저장 `alloyType`의 생성 기본 TDB다.
- `parameterCount`: `requestPayload.parameters` 개수
- `requestPayload.simulationName`: 항상 `null`; 새 시뮬레이션 생성 시 API 서버가 새 이름을 관리한다.
- `requestPayload.alloyType`: 최상위 `alloyType`과 같은 값
- `requestPayload.inputTemplate`: 최상위 `inputTemplate`과 같은 값
- `requestPayload.inputTemplateVersion`: 항상 `null`
- `requestPayload.tdbFile`: 최상위 `tdbFile`과 같은 원본 실행 TDB 파일명
- `requestPayload.parameterDictionaryVersion`: 최상위 `dictionaryVersion`과 같은 값
- `requestPayload.parameters[]`: ordered public parameter identity와 저장 input의 exact `string|null` literal
- `requestPayload.mpiNodes`: 항상 빈 배열; 새 실행의 MPI 선택을 과거 job에서 자동 복사하지 않는다.
- `unmappedInputNames`: current dictionary로 표현할 수 없는 active input 이름의 정렬 목록

현재 구현 규칙:
- Job 소유권, `(ownerAccountId, labJobId)`, 저장된 `labSimulationName`과 Lab 응답 식별자를 exact 비교한다.
- 기존 Job 제목이 비어 있으면 `jobId`를 제목으로 반환하고 설명은 저장된 nullable 값을 유지한다.
- `dictionaryVersion` SHA-256, `inputTemplateVersion`이 두 위치 모두 `null`인지, 경로 구분자가 없는 안전한 `tdbFile` 파일명이 최상위와 `requestPayload`에서 같은지, parameter count, 중복 없는 uppercase `inputName`, 같은 identity의 exact `actualInputName`, nullable label, `string|null` value와 배열 순서를 검증한다.
- `inputTemplate`과 `alloyType`은 줄바꿈 없는 비어 있지 않은 문자열인지만 확인하고 현재 catalog 소속을 조회 단계에서 강제하지 않는다. Lab 계약상 registry에 없는 과거 case 이름도 `200`으로 그대로 반환된다.
- GET은 `unmappedInputNames`를 그대로 제공하지만 raw input name을 `parameters`에 합치거나 의미를 추정하지 않는다.
- 이 응답을 새 세션으로 직접 불러오려면 `POST /api/v1/simulations`에 `sourceJobId=jobId`를 지정한다. `unmappedInputNames`가 있으면 자동 불러오기는 `409`로 중단된다. 저장 case가 현재 승인 catalog에 없으면 자동 불러오기는 `409 HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED`로 중단되며, 사용자가 `GET /api/v1/simulation-input-templates`에서 지원 case를 다시 선택해야 한다.
- `LabServerGateway.fetch_simulation_job_input_payload()`은 공개 Lab Gateway의 `/input-payload` 경로에 API Key를 포함한 실제 GET 요청을 보내며 30초 timeout과 읽기 재시도 정책을 적용한다. `requestPayload`, ordered parameter 값과 `unmappedInputNames`는 운영 로그 응답 요약에서 제외한다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 실행 작업 접근 권한 없음
- `404`: API 서버 Job 또는 Lab 저장 input 없음
- `409`: Job에 `labJobId`가 없거나 Lab current payload 구성 충돌
- `502`: Lab 응답 계약 불일치 또는 비재시도 업스트림 실패
- `503`: 재시도 가능한 Lab 연결/timeout 실패 또는 과거 입력 서비스 조립 불가

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: API 서버 실행 작업 없음
- `LAB_JOB_ID_REQUIRED`: Lab 작업 식별자 없음
- `HISTORICAL_INPUT_NOT_FOUND`: Lab 저장 input 없음
- `HISTORICAL_INPUT_CONFLICT`: current payload 구성 충돌
- `HISTORICAL_INPUT_UPSTREAM_ERROR`: Lab 과거 입력 조회 실패
- `INVALID_HISTORICAL_INPUT_RESPONSE`: Lab 재사용 payload 계약 불일치
- `HISTORICAL_INPUT_UNAVAILABLE`: 과거 입력 서비스 조립 불가 또는 비정상 무응답

## GET /api/v1/jobs/{jobId}/log

설명:
본인이 소유한 실행 작업의 public Job UUID를 저장된 `(ownerAccountId, labJobId)`에 매핑하고, Lab `simulation.log`의 최근 줄과 시간순 section 조회 기능을 그대로 프록시한다. 클라이언트는 Lab 사용자 UUID와 Lab `simulation_id`를 알 필요가 없지만 Lab 계약과 같은 `lines`, `section` 또는 opaque `cursor` query를 직접 관리한다. API 서버는 최근 줄, 로그 snapshot, cursor와 event 적용 결과를 저장하지 않으며 background polling을 수행하지 않는다.

Request Path:
- `jobId` (`string`, required): API 서버 실행 작업 UUID

Request Query:
- `lines` (`integer`, optional, `1..1000`): 표시용 구분선을 제외하고 조회할 최근 줄 수. 모든 query를 생략하면 Lab 기본값 `100`
- `section` (`integer`, optional, `0..`): 파일 기록 순서로 고정된 시간순 section 번호. `0`은 가장 과거 section이며 최신 section은 `/log/sections` 응답의 `total_sections - 1`
- `cursor` (`string`, optional, 길이 `1..256`): 직전 section/update 응답에서 받은 opaque cursor
- Lab 계약상 `lines`, `section`, `cursor` 중 최대 하나만 전달한다. 둘 이상 전달하면 Lab의 `422` 응답을 그대로 반환한다. Integer query 파싱 실패는 FastAPI 경계에서 Lab 호출 전에 로컬 `422`가 반환될 수 있다.

Request Body:
- 없음

Response `200 OK` - `lines` query 또는 query 생략의 최근 줄:

```json
{
  "log": "preamble\nalpha\nbeta\ngamma",
  "total_lines": 4
}
```

Response `200 OK` - `section` query의 section snapshot:

```json
{
  "section_id": "byte-1280",
  "section": 124,
  "log": "iteration 41\niteration 42",
  "total_lines": 2,
  "complete": false,
  "revision": 1328,
  "cursor": "opaque-cursor",
  "has_more": false
}
```

Response `200 OK` - `cursor` query의 update batch:

```json
{
  "events": [
    {
      "type": "append",
      "section_id": "byte-1280",
      "content": "\niteration 43",
      "total_lines": 3,
      "complete": false,
      "revision": 1341
    }
  ],
  "next_cursor": "opaque-next-cursor",
  "reset": false,
  "has_more": false
}
```

Response Fields:
- 최근 줄 응답은 `log`, `total_lines`를 Lab snake_case 그대로 반환한다. 로그가 없거나 비어 있으면 `{"log":"","total_lines":0}`이다.
- 최근 줄 계산에서 공백을 제외하고 동일한 `=`, `-`, `*` 문자가 6개 이상 반복된 표시용 구분선은 줄 수에서 제외한다. Text가 섞인 줄과 일반 빈 줄은 보존하며 `total_lines`는 파일 전체가 아니라 실제 반환 줄 수다.
- section snapshot은 `section_id`, `section`, `log`, `total_lines`, `complete`, `revision`, `cursor`, `has_more`를 Lab snake_case 그대로 반환한다.
- section 번호는 append 후에도 바뀌지 않는다. 예를 들어 `total_sections=125`이면 가장 과거 section은 `0`, 응답 snapshot 시점의 최신 section은 `124`다.
- update batch는 `events`, nullable `next_cursor`, `reset`, `has_more`를 Lab snake_case 그대로 반환한다.
- event type은 `append`, `complete`, `section`이다. 클라이언트는 `events` 배열 순서를 보존해 현재 화면 상태에 적용해야 한다.
- `append.content`의 선행 newline을 제거하거나 재생성하지 않는다. `section` event는 snapshot 교체, `reset=true`는 기존 client cache 초기화를 의미한다.
- `has_more=true`이면 클라이언트가 `next_cursor`로 즉시 다음 batch를 요청할 수 있다. `next_cursor=null`이면 `/log/sections`를 다시 조회하고 `total_sections > 0`일 때 `section=total_sections-1`로 최신 snapshot을 다시 bootstrap한다.

현재 구현 규칙:
- `WorkbenchAccessService`로 Job 존재와 소유권을 먼저 검증하고 저장된 `ownerAccountId`를 Lab `user_uuid`, `labJobId`를 Lab `simulation_id`로 사용한다.
- 각 요청은 `GET https://lab.cmsl-kookmin.com/api/v1/users/{ownerAccountId}/simulations/{labJobId}/log`에 받은 `lines`, `section` 또는 `cursor` query를 그대로 전달한다. Query를 생략하면 query 없이 호출한다. Gateway API Key와 `X-Request-ID`를 포함하며 timeout은 30초다.
- API 서버는 section 번호를 역순으로 변환하지 않는다. 최신 section bootstrap은 클라이언트가 `/log/sections`를 먼저 조회한 뒤 `total_sections - 1`을 `section` query로 전달한다.
- 정상 응답은 Lab recent-lines/section/update exact DTO로 검증하고 snake_case를 유지한 채 반환한다. API 서버용 `jobId`, polling metadata 또는 camelCase 변환 필드를 추가하지 않는다.
- Lab이 JSON 오류를 반환하면 HTTP 상태와 JSON 본문을 그대로 전달한다. 연결 실패, timeout, 비 JSON 오류 본문, HTTP 2xx의 malformed 정상 계약은 `502 SIMULATION_LOG_UPSTREAM_ERROR`로 변환한다.
- API 서버는 최근 줄·section/cursor DB row, in-memory cache, event 적용, backlog drain, polling interval/backoff, singleflight, MySQL advisory lock과 background scheduler를 사용하지 않는다. 공통 HTTP transport의 안전한 GET 재시도 정책은 적용될 수 있다.
- cursor는 프록시 응답에 포함하지만 운영 로그에는 원문을 기록하지 않는다. 이 기능은 실행 상태·결과 metadata·Lab 파일을 변경하지 않는다.

Status Code:
- `200`: Lab 최근 줄, section snapshot 또는 cursor update batch 조회 성공
- `401`: 인증 실패
- `403`: 실행 작업 접근 권한 없음
- `404`: API 서버 Job이 없거나 Lab이 반환한 not found
- `409`: Job에 `labJobId`가 없음
- `422`: FastAPI query 형식 오류 또는 Lab이 반환한 query 조합·범위·cursor 계약 오류
- `5xx`: Lab이 반환한 JSON 오류의 원본 상태 또는 로컬 프록시 조립 실패 `502`

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: API 서버 실행 작업 없음
- `LAB_JOB_ID_REQUIRED`: Lab 작업 식별자 없음
- `SIMULATION_LOG_UPSTREAM_ERROR`: Lab 연결 실패·timeout·비 JSON 오류 또는 정상 응답 계약 불일치
- Lab JSON 오류 본문은 로컬 `code` 형식으로 재작성하지 않고 status/body 그대로 전달한다.

## GET /api/v1/jobs/{jobId}/log/sections

설명:
본인이 소유한 실행 작업에 연결된 Lab `simulation.log`의 전체 완결 section 개수를 직접 프록시한다. Public Job UUID를 저장된 `(ownerAccountId, labJobId)`에 매핑하며, API 서버는 조회 결과를 DB 또는 메모리에 캐싱하지 않는다. 실행 중에는 Lab 파일에 새 완결 section이 생길 때마다 반환 값이 증가할 수 있다.

Request Path:
- `jobId` (`string`, required): API 서버 실행 작업 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "total_sections": 125
}
```

Response Fields:
- `total_sections` (`integer`, required, `0..`): 응답 snapshot 시점에 Lab이 계산한 전체 완결 dash section 수
- 로그가 아직 없거나 비어 있으면 `0`이다.

현재 구현 규칙:
- `WorkbenchAccessService`로 Job 존재와 소유권을 먼저 검증하고 저장된 `ownerAccountId`를 Lab `user_uuid`, `labJobId`를 Lab `simulation_id`로 사용한다.
- 매 요청마다 `GET https://lab.cmsl-kookmin.com/api/v1/users/{ownerAccountId}/simulations/{labJobId}/log/sections`를 query 없이 호출한다. Gateway API Key와 `X-Request-ID`를 포함하며 timeout은 30초다.
- 정상 응답은 `total_sections` 하나만 가진 strict snake_case DTO로 검증하고 그대로 반환한다.
- Lab JSON 오류는 HTTP 상태와 JSON 본문을 그대로 반환한다. 연결 실패, timeout, 비 JSON 오류 또는 malformed `200` 응답은 `502 SIMULATION_LOG_UPSTREAM_ERROR`로 변환한다.
- API 서버는 section 개수를 DB·메모리에 저장하지 않으며 polling scheduler, singleflight 또는 MySQL advisory lock을 사용하지 않는다.

Status Code:
- `200`: 전체 완결 section 개수 조회 성공
- `401`: 인증 실패 또는 Lab이 반환한 API Key 오류
- `403`: 실행 작업 접근 권한 없음
- `404`: API 서버 Job이 없거나 Lab이 반환한 simulation not found
- `409`: Job에 `labJobId`가 없음
- `5xx`: Lab이 반환한 JSON 오류의 원본 상태 또는 로컬 프록시 조립 실패 `502`

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: API 서버 실행 작업 없음
- `LAB_JOB_ID_REQUIRED`: Lab 작업 식별자 없음
- `SIMULATION_LOG_UPSTREAM_ERROR`: Lab 연결 실패·timeout·비 JSON 오류 또는 정상 응답 계약 불일치
- Lab JSON 오류 본문은 로컬 `code` 형식으로 재작성하지 않고 status/body 그대로 전달한다.

## POST /api/v1/jobs/{jobId}/cancel

설명:
실행 작업 취소를 시도한다.

Request Path:
- `jobId` (`string`, required): 실행 작업 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK` - 종료 완료:

```json
{
  "jobId": "job-uuid",
  "status": "cancelled",
  "cancelledAt": "2026-04-01T00:25:00Z"
}
```

Response `200 OK` - 종료 확인 대기:

```json
{
  "jobId": "job-uuid",
  "status": "stop_pending",
  "cancelledAt": null
}
```

Response Fields:
- `jobId`: 실행 작업 UUID
- `status`: 취소 후 상태. 값은 `cancelled` 또는 `stop_pending`
- `cancelledAt`: 취소 완료 시각. Lab Server 가 `stop_pending`/`stopping` 을 반환하면 아직 종료 확정 전이므로 `null`

현재 구현 규칙:
- `completed`, `failed`, `cancelled` 상태는 취소할 수 없다.
- `labJobId` 가 없으면 취소를 시도하지 않는다.
- 랩 Gateway의 `POST /api/v1/users/{userUuid}/simulations/{labJobId}/stop` 경로로 취소 요청을 보낸다.
- 취소 요청도 실행 제출과 동일한 Gateway API Key, 브라우저 헤더, Cloudflare Access 헤더 구성을 사용한다.
- Lab Server 가 `status=cancelled`, `state=stopped` 계열의 종료 완료 응답을 반환하면 로컬 실행 작업을 `CANCELLED` 로 저장하고 `JOB_CANCELLED` 이벤트를 기록한다. 단, Gateway wrapper의 `labJobId`와 raw 응답의 `user_uuid`, `simulation_id`가 요청한 작업 소유자/`labJobId`와 정확히 일치하고 `stop_result.status=stopped` 조합까지 맞아야 한다.
- 종료 완료 취소가 성공하면 lab 결과 메타데이터를 1회 동기화한다. 취소는 사용자 적극 행동이라 폴링 경로가 아니므로 호출당 1회 sync 비용은 허용한다. 부분 결과(부분 timestep 출력, 로그, BASIC.DAT 등)가 lab 에 이미 존재하는 경우를 정확히 감지하기 위함이다.
- 부모 시뮬레이션 상태는 결과 동기화 결과로 만들어진 결과 레코드 기준으로 재계산한다. 결과 레코드가 `completed` 면 시뮬레이션을 `completed`, 그 외(레코드 없음 또는 `failed`)이면 `failed` 로 갱신한다. "취소 ≠ 실패" 의미를 정확히 표현하기 위함이다. 시뮬레이션 상태가 이미 `completed` 또는 `failed` 면 덮어쓰지 않는다.
- Lab Server 가 `202 stop_pending` 또는 `state=stopping` 계열 응답을 반환하면 로컬 실행 작업은 `RUNNING` 으로 유지하고 `latestProgressData` 에 upstream 응답을 저장하며 `JOB_CANCEL_REQUESTED` 이벤트를 기록한다. 이 응답도 같은 wrapper/raw 사용자·작업 identity와 `status=stop_pending`, `state=stopping`, `stop_result.status=stop_pending` 조합을 모두 만족해야 한다. 이 경우 `cancelledAt` 은 `null` 이고 결과 동기화와 부모 시뮬레이션 terminal 상태 후처리는 실행하지 않는다.
- 식별자나 상태 조합이 맞지 않는 성공 응답은 다른 작업의 결과로 간주할 수 있으므로 로컬 상태를 바꾸지 않고 `502 UPSTREAM_LAB_ERROR`로 처리한다.
- 업스트림 취소가 실패하면 `502 UPSTREAM_LAB_ERROR` 와 함께 운영용 진단 정보가 `details` 에 포함된다. 랩서버 `409` 등 오류 본문의 root 또는 `detail` 객체에 terminal `current_status`/`state`/`status`가 있어도, 같은 객체의 `user_uuid`/`userUuid`와 `simulation_id`/`simulationId`가 현재 작업 소유자와 `labJobId`에 모두 정확히 일치할 때만 예외 반환 전에 로컬 terminal 상태로 재조정한다. 식별자가 없거나 하나라도 다르면 generic terminal 문구를 신뢰하지 않고 로컬 상태를 그대로 둔다.

Status Code:
- `200`: 취소 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 실행 작업 없음
- `409`: 취소 불가 상태 또는 랩서버 작업 번호 없음
- `502`: 업스트림 랩서버 취소 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 실행 작업 없음
- `CONFLICT`: 이미 종료된 작업 또는 `labJobId` 없음
- `UPSTREAM_LAB_ERROR`: 랩서버 취소 실패

Response `502 Bad Gateway`:

```json
{
  "error": {
    "code": "UPSTREAM_LAB_ERROR",
    "message": "랩서버 실행 취소에 실패했습니다.",
    "details": {
      "operation": "cancel",
      "upstreamStatus": 403,
      "upstreamErrorType": "http_4xx_response",
      "retryable": false,
      "configuredLabServerMode": "lab-gateway-proxy",
      "labApiKeyConfigured": true,
      "cloudflareAccessJwtConfigured": false,
      "cloudflareServiceTokenConfigured": false,
      "browserHeaderBundleConfigured": true,
      "failureCategory": "cloudflare_browser_signature_block",
      "actionGuide": "https://lab.cmsl-kookmin.com 보호 API 호출에 필요한 Gateway API Key와 필요한 경우 Cloudflare/브라우저 호환 헤더를 설정하세요."
    }
  }
}
```

Error Details Fields:
- `operation`: 실패한 랩 연동 작업 종류, `cancel`
- 나머지 `details` 필드는 `POST /api/v1/simulations/{simulationId}/jobs` 와 동일하다.

## WS /api/v1/jobs/{jobId}/monitor/ws

설명:
실행 작업에 연결된 랩서버 모니터링 WebSocket을 프록시한다.

인증:
- 브라우저 제약을 고려해 `Authorization: Bearer <accessToken>` 헤더 또는 `accessToken` 쿼리 파라미터를 허용한다.
- `accessToken` 은 JWT access token이며 refresh token은 WebSocket 인증에 사용할 수 없다.

Request Path:
- `jobId` (`string`, required): 실행 작업 UUID

Request Query:
- `accessToken` (`string`, optional): WebSocket 인증용 JWT access token
- `sync` (`boolean`, optional, default `true`): `true` 이면 연결 직전 랩서버 HTTP 상태 상세로 실행 상태와 MPI 자원 캐시를 1회 동기화한다. `false` 이면 사전 동기화 없이 저장된 연결 정보로 프록시를 시작한다.

현재 구현 규칙:
- 연결 직전 `sync=true` 이면 대상 `labJobId` 의 실행 상태와 MPI 자원 정보를 랩서버 HTTP 상태 상세로 1회 동기화한다. 결과 메타데이터는 별도 동기화하지 않는다.
- 직전 랩서버 상태 상세 동기화에서 `502`, `503`, `504`, `530` 같은 일시 업스트림 실패가 발생한 `jobId` 는 짧은 메모리 쿨다운 동안 연결 전 재동기화를 건너뛸 수 있다.
- 연결 시 실행 작업 접근 권한과 `labJobId` 존재 여부를 먼저 검증한다.
- WebSocket은 HTTP 응답 헤더로 access token을 갱신하지 않는다. JWT가 만료되면 클라이언트가 `/auth/refresh` 로 새 access token을 받은 뒤 재연결해야 한다.
- 업스트림 랩 모니터링 WebSocket handshake 에는 실행 제출/취소와 동일한 Gateway API Key 헤더 묶음을 전달한다. API Key 는 `X-API-Key: <gateway-api-key>` 와 `Authorization: Bearer <gateway-api-key>` 형식을 함께 지원하며, 필요한 경우 브라우저 호환 헤더와 Cloudflare Access 헤더도 같이 전달한다.
- 인증과 접근 권한 검증이 끝나면 클라이언트 WebSocket을 먼저 `accept` 한 뒤 업스트림 연결을 시도한다. 업스트림 실패 시 에러 JSON 을 보낸 후 `1013` 으로 닫는다.
- 클라이언트에서 업스트림으로 보내는 subscribe/ping/control 메시지는 가공하지 않는다. 클라이언트는 연결 직후 초기 `status`를 받을 수 있지만, 연결 후 10초 안에 반드시 첫 송신 메시지로 `subscribe`를 보내야 한다. 그렇지 않으면 업스트림 protocol timeout 또는 close code `4000`으로 종료될 수 있다.
- 최소 구독 예시는 `{"type":"subscribe","channels":["status","scalars"],"image_fields":[]}` 다. `channels`는 필요에 따라 `images`, `log`를 추가하고 image 구독 시 `image_fields`를 함께 지정한다.
- 업스트림이 application-level `{"type":"ping"}`을 보내면 클라이언트는 같은 연결에서 `{"type":"pong"}`을 보낸다. 브라우저 WebSocket 자체 ping frame과 혼용하지 않는다.
- 업스트림 초기 메시지가 `NOT_FOUND` 이거나 첫 메시지 전 조기 종료되면 `.env` 의 `PFM_LAB_MONITOR_WS_MAX_RETRIES`, `PFM_LAB_MONITOR_WS_RETRY_BACKOFF_MS` 설정값 기준으로 재시도한다.
- 업스트림에서 클라이언트로 오는 메시지는 raw relay하지 않는다. JSON object만 허용하며 모든 공개 메시지에 API 서버의 `jobId`, `simulationId`를 넣고 Lab `user_uuid`, Lab `simulation_id`, `simulation_name`과 그 밖의 미정의 필드를 제거한다.
- type별 허용 필드는 `status: state/message/mpi_nodes`, `scalar_data: data/is_initial`, `log: lines/total_lines/is_initial`, `image: field/timestep/image_data/image_format/width/height/scalar_range/colormap/is_initial`, `error: code/message/detail`, `subscribed`·`channels_updated`: `channels/image_fields`다. `ping`과 `pong`은 추가 payload가 없다. 허용된 문자열·중첩 객체도 credential, 내부 경로/URL, Trame session ID를 재귀 정제한다.
- binary, JSON이 아닌 text, JSON object가 아닌 메시지는 원문 대신 `type="error"`, `code="UPSTREAM_MESSAGE_FORMAT_ERROR"`인 공개 JSON으로 변환한다.
- 초기 scalar snapshot의 `data`는 배열일 수 있고 이후 delta의 `data`는 단일 객체일 수 있으므로 프론트는 두 shape를 모두 처리한다.

Response Messages:
- 서버에서 전달하는 모든 정상·오류 메시지는 JSON object다.
- 공개 메시지의 공통 식별자는 `jobId`, `simulationId`이며, 나머지 허용 필드는 위 type별 계약을 따른다.
- 클라이언트가 보내는 subscribe/ping/control JSON은 API 서버가 응답 DTO로 변환하지 않고 업스트림으로 전달한다.

Handshake Failure:
- `1008`: 인증 실패, 접근 권한 없음, 실행 작업 없음, `labJobId` 없음
- `1013`: 업스트림 랩 모니터링 WebSocket 연결 실패

Status Code:
- `101`: 인증·접근 권한·실행 연결 정보 검증을 통과해 WebSocket handshake를 수락함

Error:
- `UNAUTHORIZED`: JWT access token 인증 실패. close code `1008`
- `FORBIDDEN`: 실행 작업 접근 권한 없음. close code `1008`
- `NOT_FOUND`: 실행 작업 없음. close code `1008`
- `CONFLICT`: 연결할 `labJobId` 없음. close code `1008`
- `UPSTREAM_NOT_FOUND`: 업스트림 handshake가 `404`를 반환함. 공개 error JSON 전송 후 close code `1013`
- `UPSTREAM_EARLY_CLOSE`: 업스트림이 정상 relay 시작 전에 연결을 종료함. 공개 error JSON 전송 후 close code `1013`
- `UPSTREAM_UNAVAILABLE`: 모니터 URL 누락 또는 그 밖의 업스트림 연결 실패·재시도 소진. 공개 error JSON 전송 후 close code `1013`

업스트림 실패 메시지 예시:

```json
{
  "type": "error",
  "code": "UPSTREAM_NOT_FOUND",
  "message": "Simulation monitor upstream is unavailable.",
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid"
}
```

업스트림 상태 메시지 예시:

```json
{
  "type": "status",
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "state": "running",
  "mpi_nodes": ["i003:5"]
}
```

위 `simulationId`는 API 서버의 public simulation UUID다. Lab 작업 ID와 Lab 응답의 `simulation_id`는 모니터 공개 payload에 포함되지 않는다.

## GET /api/v1/jobs/{jobId}/events

설명:
실행 작업 이벤트 목록을 조회한다.

Request Path:
- `jobId` (`string`, required): 실행 작업 UUID

Request Query:
- `sync` (`boolean`, optional, default `true`): `true`이면 응답 전에 랩서버 HTTP 상태 상세를 조회해 상태·진행 정보·MPI 자원과 파생 이벤트를 동기화하고, `false`이면 저장된 이벤트만 조회한다.

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "eventId": "event-uuid",
      "type": "JOB_SUBMITTED",
      "message": "랩서버에 실행 요청이 제출되었습니다.",
      "createdAt": "2026-04-01T00:20:00Z"
    }
  ]
}
```

Response Fields:
- `items[].eventId`: 이벤트 UUID
- `items[].type`: 이벤트 타입 문자열
- `items[].message`: 이벤트 메시지
- `items[].createdAt`: 이벤트 생성 시각

현재 구현 규칙:
- `sync=true` 이고 `labJobId` 가 있으면, 응답 전에 랩서버 HTTP 상태 상세를 조회한다.
- 랩서버 상태와 로컬 상태가 다르면 실행 작업 상태, 최신 진행 payload, MPI 자원 정보, 부모 시뮬레이션 상태를 DB에 반영한다.
- `sync=false` 이면 상태 동기화와 이벤트 생성 없이 기존 이벤트만 조회한다.
- 직전 랩서버 상태 상세 동기화에서 `502`, `503`, `504`, `530` 같은 일시 업스트림 실패가 발생한 `jobId` 는 짧은 메모리 쿨다운 동안 재동기화를 건너뛰므로 새 sync 이벤트가 생성되지 않을 수 있다.
- 결과 메타데이터(output summary/fields/log/basic) 동기화는 본 엔드포인트에서 수행하지 않는다.
- 상태 또는 진행 정보가 바뀌면 동기화 결과를 새 이벤트로 저장한 뒤 목록에 포함한다.
- 응답 정렬은 `createdAt ASC`, `id ASC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 실행 작업 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 실행 작업 없음

## GET /api/v1/simulations/{simulationId}/results

설명:
시뮬레이션 결과 목록을 조회한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "resultId": "result-uuid",
      "jobId": "job-uuid",
      "status": "completed",
      "createdAt": "2026-04-01T00:30:00Z"
    }
  ]
}
```

Response Fields:
- `items[].resultId`: 결과 UUID
- `items[].jobId`: 생성 원인 실행 작업 UUID
- `items[].status`: 결과 상태
- `items[].createdAt`: 결과 생성 시각

현재 구현 규칙:
- 응답 전에 시뮬레이션에 연결된 모든 `labJobId` 기준으로 랩서버 상태, 출력 요약, 출력 필드만 읽어 `simulation_results` 를 갱신한다. Lab Gateway 가 `502`, `503`, `504`, `530` 같은 일시 장애를 반환하면 기존 `simulation_results` 캐시를 유지하고 현재 동기화만 건너뛸 수 있다.
- 랩서버 작업이 아직 종료되지 않았더라도 출력 파일이나 로그/BASIC 아티팩트가 발견되면 결과 레코드를 먼저 생성할 수 있다.
- 전체 출력 파일 카탈로그는 결과 목록 조회에서 동기화하지 않는다.
- 응답 정렬은 `createdAt DESC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `502`: 랩서버 결과 동기화 실패. 단, 일시 업스트림 장애는 기존 결과 캐시가 있으면 캐시 응답으로 흡수될 수 있다.

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `UPSTREAM_REQUEST_ERROR`: 랩서버 결과 동기화 실패

## GET /api/v1/results/{resultId}

설명:
결과 상세 메타데이터와 출력 요약을 경량 조회한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "resultId": "result-uuid",
  "simulationId": "simulation-uuid",
  "jobId": "job-uuid",
  "status": "completed",
  "completedAt": "2026-04-01T00:30:00Z",
  "files": [
    {
      "fileId": "file-uuid",
      "name": "lab-simulation-request.json",
      "type": "input"
    }
  ],
  "summary": {
    "upstreamState": "running",
    "fields": ["FE", "NI", "TEMP", "iP1"],
    "totalFiles": 21800,
    "totalSizeBytes": 3221225472,
    "currentTimestep": 12000,
    "currentTemperature": 875.4,
    "solidFraction": 0.42,
    "walltime": 1830.5,
    "logExcerpt": "...",
    "logTotalLines": 1280,
    "basicExcerpt": "...",
    "basicTotalLines": 460,
    "fileCatalogMode": "live",
    "jobStatus": "completed",
    "simulationStatus": "completed",
    "fieldSummaries": [
      {
        "fieldName": "FE",
        "cachedFileCount": 0,
        "firstTimestep": null,
        "lastTimestep": null,
        "totalSizeBytes": null,
        "catalogStatus": "not_loaded"
      }
    ]
  }
}
```

Response Fields:
- `resultId`: 결과 UUID
- `simulationId`: 대상 시뮬레이션 UUID
- `jobId`: 생성 원인 실행 작업 UUID
- `status`: 결과 상태값(`completed`, `failed`). 출력 파일 또는 로그/BASIC 아티팩트가 하나라도 있으면 `completed` 로 분류되며, 사용자가 cancel 한 실행이라도 부분 결과가 있으면 `completed` 로 표시된다. 실행 종료 여부는 `summary.jobStatus` 로 판단해야 한다.
- `completedAt`: 결과 레코드의 완료 시각. 부분 결과 단계에서는 `null`.
- `files[].fileId`: 결과 파일 식별 토큰. (파일 유형, 필드명, 타임스텝, 파일명) 을 base64url 로 인코딩한 무상태 문자열이며, 다운로드 엔드포인트에서 디코딩되어 사용된다. DB 에 저장되지 않는다. 기본 상세에서는 전체 output 파일을 포함하지 않고 input/log/metadata 같은 비출력 파일만 포함한다.
- `files[].name`: 결과 파일명
- `files[].type`: 결과 파일 타입
- `summary.upstreamState`: 랩서버가 보고한 원시 상태 문자열(`pending`, `building`, `running`, `stopping`, `completed`, `failed`, `stopped`). 정규화되지 않은 값이며 일관된 종료 판단은 `summary.jobStatus`로 한다.
- `summary.fields`: 랩서버 출력 필드 목록.
- `summary.totalFiles`: 최신 랩서버 출력 요약의 각 `fields.*.vtr_files + fields.*.pvtr_files` 합계, 없으면 `null`. 랩서버 내부 작업 경로나 제거된 `total_files` 필드에 의존하지 않는다.
- `summary.totalSizeBytes`: 랩서버 출력 요약의 전체 파일 크기(바이트), 없으면 `null`.
- `summary.currentTimestep`: 실행 중 진행 중인 현재 타임스텝, 없으면 `null`.
- `summary.currentTemperature`: 실행 중 현재 온도, 없으면 `null`.
- `summary.solidFraction`: 실행 중 고상 비율, 없으면 `null`.
- `summary.walltime`: 실행이 사용한 누적 wallclock 초, 없으면 `null`.
- `summary.logExcerpt`: 조회 시점의 현재 `simulation.log` section snapshot(최대 512 KiB 원본 분할), 없으면 `null`.
- `summary.logTotalLines`: 위 현재 section의 라인 수, 없으면 `null`.
- `summary.basicExcerpt`: BASIC.DAT tail 텍스트, 없으면 `null`.
- `summary.basicTotalLines`: BASIC.DAT 전체 라인 수, 없으면 `null`.
- `summary.fileCatalogMode`: 파일 카탈로그 노출 모드. 현재 항상 `live` 이며, 이는 결과 detail 응답에서는 출력 파일 목록을 같이 내려주지 않고 필드 파일 목록 API 호출 시점에 lab 서버에서 라이브로 가져온다는 의미다. (백엔드는 출력 파일 메타데이터를 DB 에 보관하지 않는다.)
- `summary.jobStatus`: 실행 작업 상태(`submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`). 실제 실행이 끝났는지 판단할 때 가장 신뢰할 수 있는 필드다. 결과 동기화에서 랩서버 상태가 종료 상태로 확인되면 active 실행 작업의 `summary.jobStatus` 도 `completed`, `failed`, `cancelled` 중 하나로 갱신된다. `completed`, `failed`, 취소 후 결과 상태처럼 부모 상태를 계산할 수 있으면 시뮬레이션 상태도 함께 보정된다.
- `summary.simulationStatus`: 부모 시뮬레이션 상태(`draft`, `ready`, `queued`, `running`, `completed`, `failed`). 실행 작업이 `running`, `completed`, `failed` 로 확인되면 `queued` 로 남기지 않고 대응되는 상태로 전파한다.
- `summary.fieldSummaries[].fieldName`: 출력 필드명.
- `summary.fieldSummaries[].cachedFileCount`: 결과 상세 응답에서는 항상 `0` 이다. 라이브 집계는 `GET /results/{resultId}/fields` 또는 필드 파일 목록 호출 시점에 lab 서버에서 합성된다.
- `summary.fieldSummaries[].firstTimestep`: 로컬 DB에 캐시된 해당 필드 첫 타임스텝, 없으면 `null`.
- `summary.fieldSummaries[].lastTimestep`: 로컬 DB에 캐시된 해당 필드 마지막 타임스텝, 없으면 `null`.
- `summary.fieldSummaries[].totalSizeBytes`: 로컬 DB에 캐시된 해당 필드 파일 크기 합계, 없으면 `null`.
- `summary.fieldSummaries[].catalogStatus`: 필드별 카탈로그 상태. 결과 상세 응답에서는 항상 `not_loaded` 이며, 사용자가 필드 목록 또는 필드 파일 목록 엔드포인트를 호출하면 `live` 로 갱신된 응답을 받는다.

현재 구현 규칙:
- 응답 전에 대상 결과에 연결된 `labJobId` 기준으로 랩서버 상태, 출력 요약, 출력 필드, 로그/BASIC 요약만 다시 읽어 `simulation_results` 를 갱신한다. Lab Gateway 가 일시 장애를 반환하면 기존 결과 캐시를 보존하고 캐시 기준 상세를 반환할 수 있다.
- 최신 랩서버 outputs 요약은 top-level `fields` object, `total_fields`, `total_size_bytes`를 가져야 한다. 각 `fields.{fieldName}`은 `timesteps`, `first_timestep`, `last_timestep`, `vtr_files`, `pvtr_files`, `size_bytes`의 non-negative integer 통계를 가지며, `total_fields`는 실제 field key 수와 같아야 한다. shape 또는 타입이 다르면 캐시에 반영하지 않고 upstream 계약 오류로 처리한다.
- 기본 상세 조회는 `/outputs/{field}` 를 호출하지 않으며 전체 output 파일 카탈로그를 동기화하지 않는다.
- `files` 배열에는 전체 output 파일 목록을 포함하지 않는다. output 파일 목록은 `GET /api/v1/results/{resultId}/fields/{fieldName}/files` 에서 lazy 조회한다.
- `files` 배열의 input 항목은 연결된 `simulation_jobs`의 제출 시점 Lab request snapshot을 우선 사용한다. 마이그레이션 이전 job처럼 snapshot이 없으면 `simulations.latest_input_*` 값을 legacy fallback으로 사용한다. 이 항목은 실제 Lab-generated `AA_PFM_input.TXT` 다운로드가 아니다.
- 로컬 DB에 이미 캐시된 output 파일이 있으면 `summary.fieldSummaries` 에 캐시된 개수와 first/last timestep 만 집계해서 포함한다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음
- `502`: 랩서버 결과 동기화 실패. 단, 일시 업스트림 장애는 기존 결과 캐시가 있으면 캐시 응답으로 흡수될 수 있다.

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과 없음
- `UPSTREAM_REQUEST_ERROR`: 랩서버 결과 동기화 실패

## GET /api/v1/results/{resultId}/fields

설명:
결과 출력 필드 목록과 로컬 DB에 캐시된 필드별 파일 집계를 조회한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "resultId": "result-uuid",
  "fields": ["FE", "NI", "TEMP", "iP1"],
  "items": [
    {
      "fieldName": "FE",
      "cachedFileCount": 0,
      "firstTimestep": null,
      "lastTimestep": null,
      "totalSizeBytes": null,
      "catalogStatus": "not_loaded"
    }
  ],
  "totalFiles": 21800,
  "totalSizeBytes": 3221225472,
  "catalogStatus": "live"
}
```

Response Fields:
- `resultId`: 결과 UUID
- `fields[]`: 출력 필드명 목록
- `items[].fieldName`: 출력 필드명
- `items[].cachedFileCount`: 해당 필드의 lab 라이브 파일 수. lab 호출이 비어 있으면 `0`.
- `items[].firstTimestep`: 해당 필드의 첫 타임스텝, 파일이 없으면 `null`
- `items[].lastTimestep`: 해당 필드의 마지막 타임스텝, 파일이 없으면 `null`
- `items[].totalSizeBytes`: 해당 필드 파일 크기 합계, 정보가 없으면 `null`
- `items[].catalogStatus`: 필드별 카탈로그 상태. 파일이 있으면 `live`, lab 응답이 비면 `not_loaded`.
- `totalFiles`: 최신 랩서버 출력 요약의 각 `fields.*.vtr_files + fields.*.pvtr_files` 합계
- `totalSizeBytes`: 랩서버 출력 요약의 전체 파일 크기
- `catalogStatus`: 응답 전체의 카탈로그 노출 모드. 현재 항상 `live` 이며, 본 엔드포인트는 출력 필드별 파일 목록을 lab 서버에서 라이브로 가져와 집계한다는 의미다. 결과 파일 메타데이터는 DB 에 보관되지 않는다.

현재 구현 규칙:
- 출력 필드별 집계(파일 수, 첫/마지막 타임스텝, 총 크기) 는 매 호출마다 lab 서버에서 라이브로 합산한다. 비용이 큰 작업이므로 호출자는 결과 화면 진입 시 1 회만 호출하는 것을 권장한다. Lab Gateway 일시 장애 시 필드별 라이브 파일 목록은 빈 목록으로 대체될 수 있다.
- 결과 상태/요약/필드 목록 동기화는 simulation_results 테이블에 저장한다(완료/실패 분류 목적).
- output 파일 메타데이터는 DB 에 저장하지 않는다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음
- `502`: 랩서버 결과 동기화 실패. 단, 일시 업스트림 장애는 기존 결과 캐시가 있으면 캐시 응답으로 흡수될 수 있다.

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과 없음
- `UPSTREAM_REQUEST_ERROR`: 랩서버 결과 동기화 실패

## GET /api/v1/results/{resultId}/fields/{fieldName}/files

설명:
특정 출력 필드의 파일 목록만 페이지 단위로 조회한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `fieldName` (`string`, required): 출력 필드명

Request Query:
- `page` (`integer`, optional, 기본값 `1`, 1 이상): 페이지 번호
- `size` (`integer`, optional, 기본값 `100`, 1~100): 페이지 크기
- `timestep` (`integer`, optional): 특정 타임스텝만 조회
- `from_timestep` 또는 `fromTimestep` (`integer`, optional): 조회 시작 타임스텝
- `to_timestep` 또는 `toTimestep` (`integer`, optional): 조회 종료 타임스텝
- `refresh` (`boolean`, optional, 기본값 `false`): 캐시가 있어도 해당 필드 파일 목록을 다시 동기화할지 여부

Request Body:
- 없음

Response `200 OK`:

```json
{
  "resultId": "result-uuid",
  "fieldName": "FE",
  "items": [
    {
      "fileId": "T1VUUFVUfEZFfDEwMDAwfEZFXzAwMDAxLnB2dHI",
      "name": "FE_00001.pvtr",
      "type": "output",
      "fieldName": "FE",
      "timestep": 10000,
      "sizeBytes": 524288
    }
  ],
  "page": 1,
  "size": 100,
  "total": 5450,
  "hasNext": true,
  "catalogStatus": "live"
}
```

Response Fields:
- `resultId`: 결과 UUID
- `fieldName`: 출력 필드명
- `items[].fileId`: 결과 파일 식별 토큰. (`OUTPUT`, 필드명, 타임스텝, 파일명) 을 base64url 로 인코딩한 무상태 문자열이다. DB 에 저장되지 않으며 다운로드 엔드포인트에서 그대로 디코딩된다.
- `items[].name`: 출력 파일명
- `items[].type`: 항상 `output`
- `items[].fieldName`: 출력 필드명
- `items[].timestep`: Lab output 파일명에서 확인한 실제 timestep label. 연속 index라고 가정하지 않는다.
- `items[].sizeBytes`: 출력 파일 크기, 없으면 `null`
- `page`: 현재 페이지
- `size`: 페이지 크기
- `total`: 조건(필드, 타임스텝 범위)에 맞는 lab 라이브 출력 파일 수.
- `hasNext`: 다음 페이지 존재 여부 `(page * size) < total`.
- `catalogStatus`: 응답 카탈로그 모드. 현재 항상 `live` 이며, 본 엔드포인트는 매 호출마다 lab 서버에서 파일 목록을 가져온다.

현재 구현 규칙:
- lab-server 명세는 `/outputs/{field}` 에서 `page/size` pagination 을 지원하지 않고 `timestep` 단건 필터만 지원한다.
- 본 엔드포인트는 호출될 때마다 lab 에서 해당 필드의 파일 목록을 1 회 받아와 from/to 타임스텝 필터를 적용하고 메모리에서 page/size 슬라이스를 반환한다.
- 결과 파일 메타데이터는 DB 에 저장하지 않으므로 lab 응답이 곧 응답 데이터의 단일 출처이다. Lab Gateway 일시 장애 시 현재 호출의 파일 목록은 빈 목록으로 응답될 수 있으며, 다음 호출에서 다시 라이브 조회한다.
- 호환성을 위해 `refresh` 쿼리 파라미터는 유지되지만, 캐시가 없으므로 `true`/`false` 어떤 값이든 동작 차이는 없다.
- `size` 는 최대 `100` 으로 제한한다.

Status Code:
- `200`: 조회 성공
- `400`: 타임스텝 범위 오류
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음 또는 출력 필드 없음
- `502`: 랩서버 결과 동기화 실패. 단, 일시 업스트림 장애는 기존 결과 캐시가 있으면 캐시 응답으로 흡수될 수 있다.

Error:
- `VALIDATION_ERROR`: `from_timestep` 이 `to_timestep` 보다 큰 경우
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과 또는 출력 필드 없음
- `UPSTREAM_REQUEST_ERROR`: 랩서버 파일 목록 동기화 실패

## GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps

설명:
결과 field 의 timestep 총 개수를 조회한다. API 서버는 먼저 JWT 인증과 `resultId` 접근 권한을 검증한 뒤, 결과에 연결된 `labJobId` 와 소유자 계정 UUID를 사용해 Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{simulation_id}/outputs/{field}/timesteps` 로 프록시 요청한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `fieldName` (`string`, required): 랩서버 출력 field 이름

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "total_timesteps": 2
}
```

Response Fields:
- `total_timesteps`: 해당 field 에서 발견된 timestep의 개수. 실제 timestep label 목록이나 최댓값이 아니며 `0..total_timesteps-1`을 Lab output label로 구성해서는 안 된다.

현재 구현 규칙:
- 본 엔드포인트는 vtk.js 직접 렌더링을 위한 보안 프록시다.
- API 서버는 응답 payload 를 DB에 저장하지 않는다.
- 응답 JSON 필드명은 Lab Server 명세를 그대로 따라 `snake_case` 로 반환하며, 최신 계약상 `total_timesteps` 단일 필드만 노출한다.
- 결과 상태/출력 파일 카탈로그 동기화를 수행하지 않고, 접근 권한 검증과 랩서버 요청만 수행한다.
- 프론트는 실제 label을 `GET /api/v1/results/{resultId}/fields/{fieldName}/files`의 `items[].timestep`에서 읽고, 선택한 값을 content 경로의 `{timestep}`에 그대로 사용한다. Trame 세션 제어의 timestep은 별도의 0-based field file index이므로 두 값을 혼용하지 않는다.

Status Code:
- `200`: 조회 성공
- `400`: 랩서버가 요청 형식 오류를 반환한 경우
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과, 연결된 랩서버 작업, field 또는 랩서버 출력 정보 없음
- `502`: 랩서버 연동 실패

Error:
- `VALIDATION_ERROR`: 랩서버가 요청 형식 오류를 반환한 경우
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과, 연결된 랩서버 작업, field 또는 랩서버 출력 정보 없음
- `UPSTREAM_REQUEST_ERROR`: 처리되지 않은 랩서버 연동 실패

## GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content

설명:
결과 field 의 특정 timestep 시각화 파일 청크 manifest를 조회한다. API 서버는 인증과 결과 접근 권한을 검증한 뒤, Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{simulation_id}/outputs/{field}/{timestep}/content` 로 요청한다. 이 단계에서는 PVTR/VTR 파일 본문을 조회하거나 조합하지 않는다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `fieldName` (`string`, required): 랩서버 출력 field 이름
- `timestep` (`integer`, required): 조회할 timestep

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "field": "FE",
  "timestep": 10000,
  "physical_time": 0.444458924107473,
  "content_version": "9c4b2f...",
  "chunk_size_bytes": 262144,
  "total_size_bytes": 12288,
  "total_chunks": 1,
  "total_files": 2,
  "files": [
    {
      "file_role": "pvtr",
      "filename": "FE_00010000.pvtr",
      "offset_bytes": 0,
      "size_bytes": 4096,
      "content_encoding": "utf-8",
      "media_type": "application/xml"
    },
    {
      "file_role": "vtr_piece",
      "filename": "FE_00010000_0000.vtr",
      "offset_bytes": 4096,
      "size_bytes": 8192,
      "content_encoding": "utf-8",
      "media_type": "application/xml"
    }
  ]
}
```

Response Fields:
- `field`: 조회한 출력 field 이름
- `timestep`: 조회한 timestep
- `physical_time`: `outputs/{field}.pvd` 의 `DataSet timestep` attribute 에서 읽은 실제 물리 경과 시간. PVD 파일 또는 해당 항목이 없으면 `null`
- `content_version`: 파일 snapshot 식별자. 모든 chunk 요청의 `content_version` query에 그대로 사용한다.
- `chunk_size_bytes`: 랩서버가 정한 청크 최대 크기
- `total_size_bytes`: root PVTR과 VTR piece를 연결한 논리 바이트 스트림의 전체 크기
- `total_chunks`: 1부터 시작하는 전체 청크 개수
- `total_files`: `files` 개수
- `files`: 논리 바이트 스트림에 포함된 root PVTR과 VTR piece 파일 범위 목록
- `files[].file_role`: `pvtr` 또는 `vtr_piece` 파일 역할
- `files[].filename`: 파일명
- `files[].offset_bytes`: 논리 바이트 스트림의 파일 시작 offset
- `files[].size_bytes`: 파일 바이트 크기
- `files[].content_encoding`: `utf-8`
- `files[].media_type`: `application/xml`

현재 구현 규칙:
- 본 엔드포인트는 프론트의 vtk.js 렌더링을 위한 보안 프록시다.
- API 서버는 manifest와 PVTR/VTR 청크를 DB에 저장하지 않으며 여러 청크를 조합하지 않는다.
- Gateway 응답을 public DTO로 변환하며 `user_uuid`, `simulation_id`와 미정의 필드는 반환하지 않는다. 공개 필드명은 위 예시처럼 `snake_case`를 유지한다.
- 공개 변환 전에 upstream `user_uuid`, `simulation_id`, `field`, `timestep`이 요청 경로와 정확히 일치하는지 확인한다. finite `physical_time`, 양수 chunk size/count, 파일 offset/size와 `total_files == files.length`도 검증하며 하나라도 다르면 `502 UPSTREAM_REQUEST_ERROR`로 처리한다.
- 결과 상태/출력 파일 카탈로그 동기화를 수행하지 않고, 접근 권한 검증과 랩서버 요청만 수행한다.

Status Code:
- `200`: 조회 성공
- `400`: 랩서버가 요청 형식 오류를 반환한 경우
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과, 연결된 랩서버 작업, field, timestep 또는 시각화 파일 없음
- `409`: manifest 구성 중 Lab 파일 snapshot이 변경됨
- `422`: path/query 파라미터 형식 오류
- `502`: 랩서버 연동 실패

Error:
- `VALIDATION_ERROR`: 랩서버가 요청 형식 오류를 반환한 경우
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과, 연결된 랩서버 작업, field, timestep 또는 시각화 파일 없음
- `UPSTREAM_REQUEST_ERROR`: 처리되지 않은 랩서버 연동 실패

## GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}

설명:
직전 manifest가 가리키는 논리 바이트 스트림의 1-based 바이너리 청크 하나를 조회한다. API 서버는 Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{simulation_id}/outputs/{field}/{timestep}/content/{chunk_number}`에 같은 `content_version`을 전달하고, 청크를 조합하거나 변환하지 않은 채 프론트에 반환한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `fieldName` (`string`, required): 랩서버 출력 field 이름
- `timestep` (`integer`, required): 실제 output timestep label
- `chunkNumber` (`integer`, required, minimum `1`): manifest의 `1..total_chunks` 범위 청크 번호

Request Query:
- `content_version` (`string`, required): 직전 manifest의 `content_version`

Request Body:
- 없음

Response `200 OK`:
- `Content-Type: application/octet-stream`
- Body: 랩서버가 반환한 청크 원본 bytes

Response Headers:
- `Content-Range`: 전체 논리 스트림에서 현재 청크의 바이트 범위
- `X-Content-Version`: 요청한 snapshot 식별자
- `X-Chunk-Number`: 현재 1-based 청크 번호
- `X-Total-Chunks`: 전체 청크 개수
- `X-New-Access-Token` (`string`, optional): Bearer JWT 인증 시 갱신된 access token

현재 구현 규칙:
- API 서버는 각 프론트 요청마다 대응하는 Lab 청크 하나만 조회하고 반환한다.
- 같은 사용자·Lab job·일반 output field·timestep의 Lab 청크 요청은 API 프로세스당 최대 2개, 모든 일반/Dohyen 청크 합계는 프로세스당 최대 8개만 동시에 실행한다. 대기 중인 API 요청은 아직 Lab/Cloudflare 요청을 만들지 않는다.
- permit은 한 청크의 내부 HTTP 재시도와 backoff가 모두 끝날 때까지 유지된다. 제한은 process-local이므로 여러 worker/pod에서는 `설정값 × worker 수 × pod 수`로 실제 상한이 증가한다.
- 청크 본문을 UTF-8로 decode하거나 PVTR/VTR 파일로 분리하지 않으며, 다른 청크와 합치지 않는다.
- `application/octet-stream`, non-empty body, `X-Content-Version`, `X-Chunk-Number`, `X-Total-Chunks`, `Content-Range`를 검증한 뒤 원본 상태와 메타데이터를 전달한다.
- manifest 이후 파일이 변경되어 Lab이 `409`를 반환하면 프론트는 기존 청크를 폐기하고 manifest부터 다시 조회한다.
- CORS 응답에서 위 네 청크 헤더를 모두 expose하므로 브라우저가 직접 읽을 수 있다.

Status Code:
- `200`: 청크 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과, 연결된 랩서버 작업 또는 output 없음
- `409`: manifest 이후 파일 변경 또는 `content_version` 불일치
- `416`: `chunkNumber`가 전체 청크 범위를 벗어남
- `422`: path/query 파라미터 형식 오류
- `502`: 랩서버 전송 또는 응답 계약 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과, 연결된 랩서버 작업 또는 output 없음
- `CONFLICT`: Lab snapshot이 변경됨
- `RANGE_NOT_SATISFIABLE`: 요청한 청크 범위를 사용할 수 없음
- `VALIDATION_ERROR`: 요청 파라미터 또는 Lab 요청 검증 실패
- `UPSTREAM_REQUEST_ERROR`: 처리되지 않은 랩서버 연동 실패

## POST /api/v1/results/{resultId}/derived-outputs/dohyen

설명:
terminal 상태(`completed` 또는 `stopped`)인 일반 시뮬레이션 결과에서 사용자가 선택한 실제 output timestep 하나를 Dohyen 심화 분석 도구에 비동기로 요청한다. `stopped` 작업은 선택 timestep의 입력 artifact 검증을 통과해야 한다. 이 요청은 기존 simulation, job, result 레코드와 일반 시각화 세션을 수정하거나 취소하지 않는다.

Request Path:
- `resultId` (`string`, required): 결과 UUID

Request Query:
- 없음

Request Body:

```json
{
  "outputTimestep": 10000
}
```

- `outputTimestep` (`integer`, required, `>= 0`): 분석할 원본 결과의 실제 output timestep label. 배열 index나 물리 시간이 아니다.

Response `202 Accepted`:

```json
{
  "outputTimestep": 10000,
  "physicalTime": 0.444458924107473,
  "status": "queued",
  "createdAt": "2026-08-04T00:00:00Z",
  "updatedAt": "2026-08-04T00:00:00Z",
  "startedAt": null,
  "completedAt": null,
  "errorCode": null,
  "errorMessage": null
}
```

Response Fields:
- `outputTimestep`: 요청한 원본 output timestep label
- `physicalTime`: 원본 output의 물리 경과 시간. Lab 응답에 없으면 `null`
- `status`: `queued`, `running`, `completed`, `failed` 중 하나
- `createdAt`, `updatedAt`: Lab이 제공한 필수 분석 lifecycle 시각
- `startedAt`, `completedAt`: Lab이 제공한 선택 분석 lifecycle 시각. 값이 없으면 `null`
- `errorCode`, `errorMessage`: `failed` 상태에서 Lab이 제공한 오류 정보. 내부 경로·자격 증명·비공개 식별자는 제거한다.

현재 구현 규칙:
- 결과 접근 권한과 결과에 연결된 Lab 실행 작업 식별자를 먼저 검증한다.
- API 서버는 Lab Gateway `POST /api/v1/pfm/users/{user_uuid}/simulations/{lab_job_id}/derived-outputs/dohyen`에 `{ "output_timestep": <outputTimestep> }`만 전송한다.
- Lab Server가 원본 작업의 terminal 상태와, `stopped` 작업의 선택 timestep 입력 artifact를 검증한다. API 서버는 로컬 완료 상태만으로 요청을 차단하지 않는다.
- 원격 분석 작업 생성은 자동 재시도하지 않는다. timeout 또는 응답 유실 시 새 분석을 추정해 재요청하지 않고 오류로 반환한다.
- Lab의 `simulation_id`, `tool`, source timestep, status/content URL, provenance는 요청 대상과 계약이 일치하는지 검증에만 사용하며 공개 응답에는 포함하지 않는다.
- lifecycle 상태는 DB에 저장하지 않는다. 이후 상태·본문 조회는 같은 `resultId`와 `outputTimestep`으로 Lab을 다시 호출한다.

Status Code:
- `202`: 분석 요청 수락
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과, 연결된 Lab 작업 또는 선택 timestep 없음
- `409`: 원본 simulation이 `completed` 또는 `stopped` 상태가 아니거나, `stopped` 작업의 선택 timestep artifact 검증에 실패함
- `422`: 요청 본문 형식 오류
- `502`: Lab 분석 요청 또는 응답 계약 검증 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과, Lab 작업 또는 timestep 없음
- `CONFLICT`: 원본 결과가 분석 가능한 상태가 아님
- `UPSTREAM_LAB_ERROR`: Lab 분석 요청 실패

## GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}

설명:
선택한 원본 output timestep의 Dohyen 심화 분석 lifecycle 상태를 조회한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `outputTimestep` (`integer`, required, `>= 0`): 원본 결과의 실제 output timestep label

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:
- `POST /api/v1/results/{resultId}/derived-outputs/dohyen`의 lifecycle 응답과 동일한 JSON 구조를 반환한다.

현재 구현 규칙:
- API 서버는 결과 소유권을 확인한 뒤 Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{lab_job_id}/derived-outputs/dohyen/{output_timestep}`를 호출한다.
- upstream `simulation_id`, `tool=dohyen`, source timestep, status/content URL, provenance와 nullable lifecycle/error field의 타입을 검증한 뒤 공개 allowlist만 camelCase DTO로 변환한다.
- 이 조회는 일반 simulation, 실행 작업, 결과 파일 카탈로그와 DB 상태를 변경하지 않는다.

Status Code:
- `200`: 상태 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과, 연결된 Lab 작업 또는 Dohyen 분석 요청 없음
- `502`: Lab 상태 조회 또는 응답 계약 검증 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과, Lab 작업 또는 Dohyen 분석 없음
- `UPSTREAM_LAB_ERROR`: Lab 분석 상태 조회 실패

## GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content

설명:
완료된 Dohyen 분석의 전용 PVTR/VTR 논리 바이트 스트림 manifest를 조회한다. 파일 본문은 포함하지 않으며 일반 결과 output manifest와 별도인 Dohyen DTO로 `tool`과 `sourceTimestep`을 보존한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `outputTimestep` (`integer`, required, `>= 0`): 분석에 사용한 원본 결과의 실제 output timestep label

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "tool": "dohyen",
  "sourceTimestep": 10000,
  "physicalTime": 0.444458924107473,
  "field": "ElectricPotential_V",
  "contentVersion": "e14a6b...",
  "chunkSizeBytes": 262144,
  "totalSizeBytes": 1564639,
  "totalChunks": 6,
  "totalFiles": 2,
  "files": [
    {
      "fileRole": "pvtr",
      "filename": "ElectricPotential_V_00010000.pvtr",
      "offsetBytes": 0,
      "sizeBytes": 766,
      "contentEncoding": "utf-8",
      "mediaType": "application/xml"
    },
    {
      "fileRole": "vtr_piece",
      "filename": "ElectricPotential_V_00010000_0000.vtr",
      "offsetBytes": 766,
      "sizeBytes": 1563873,
      "contentEncoding": "utf-8",
      "mediaType": "application/xml"
    }
  ]
}
```

Response Fields:
- `tool`: 항상 `dohyen`인 파생 분석 결과 식별자다.
- `sourceTimestep`: 원본 `iP1`의 실제 output timestep label이다.
- `physicalTime`: 원본 PVD에서 읽은 물리 시간이며 없으면 `null`이다.
- `field`: Dohyen 계약에 따라 항상 `ElectricPotential_V`다.
- `contentVersion`: manifest snapshot 식별자이며 모든 청크 요청에 그대로 사용한다.
- `chunkSizeBytes`: Lab Server가 정한 개별 청크 body 상한이다.
- `totalSizeBytes`: root PVTR와 VTR piece를 연결한 논리 스트림의 전체 byte 크기다.
- `totalChunks`: 1부터 시작하는 전체 청크 개수다.
- `totalFiles`: `files` 항목 개수다.
- `files`: 파일별 `fileRole`, `filename`, `offsetBytes`, `sizeBytes`, `contentEncoding`, `mediaType` 범위 목록이다.

현재 구현 규칙:
- API 서버는 Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{lab_job_id}/derived-outputs/dohyen/{output_timestep}/content`를 query 없이 호출한다.
- Lab 응답의 작업, `tool=dohyen`, `source_timestep`, `ElectricPotential_V`, snapshot과 파일 범위를 Dohyen 전용 DTO로 검증한다. `user_uuid`는 Dohyen content 계약에 없으므로 요청 컨텍스트의 소유권 검증에만 사용하며, `simulation_id`와 Lab 내부 경로·URL은 공개하지 않는다.
- API 서버는 manifest나 청크를 DB에 저장하지 않고 여러 청크를 조합하거나 XML로 변환하지 않는다.

Status Code:
- `200`: 시각화 청크 manifest 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과, Lab 작업 또는 분석 결과 없음
- `409`: 분석이 아직 완료되지 않았거나 실패함
- `422`: path 파라미터 형식 오류
- `502`: Lab manifest 조회 또는 응답 계약 검증 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과, Lab 작업 또는 분석 결과 없음
- `CONFLICT`: 분석 결과가 아직 조회 가능한 상태가 아님
- `UPSTREAM_LAB_ERROR`: Lab 분석 manifest 조회 실패

## GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content/{chunkNumber}

설명:
직전 Dohyen manifest가 가리키는 논리 바이트 스트림의 1-based 바이너리 청크 하나를 조회한다. API 서버는 같은 `content_version`으로 Lab 청크 endpoint를 호출하고, 본문을 다른 청크와 결합하거나 변환하지 않은 채 프론트에 반환한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `outputTimestep` (`integer`, required, `>= 0`): 분석에 사용한 원본 결과의 실제 output timestep label
- `chunkNumber` (`integer`, required, minimum `1`): manifest의 `1..totalChunks` 범위 청크 번호

Request Query:
- `content_version` (`string`, required, minimum length `1`): 직전 Dohyen manifest의 `contentVersion`

Request Body:
- 없음

Response `200 OK`:
- `Content-Type: application/octet-stream`
- Body: Lab Server가 반환한 현재 청크 원본 bytes

Response Headers:
- `Content-Range`: 전체 Dohyen 논리 스트림에서 현재 청크의 바이트 범위
- `X-Content-Version`: 요청한 snapshot version
- `X-Chunk-Number`: 현재 1-based 청크 번호
- `X-Total-Chunks`: 전체 청크 개수

현재 구현 규칙:
- API 서버는 Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{lab_job_id}/derived-outputs/dohyen/{output_timestep}/content/{chunk_number}?content_version={content_version}`를 호출한다.
- 각 프론트 요청마다 대응하는 Lab 청크 하나만 조회하고 원본 bytes와 필수 네 응답 헤더를 전달한다.
- 같은 사용자·Lab job·Dohyen output timestep의 Lab 청크 요청은 API 프로세스당 최대 2개다. 일반 output 청크와 함께 프로세스 전체 최대 8개 제한을 공유하며, permit 대기 중에는 Lab/Cloudflare 요청을 만들지 않는다.
- permit은 해당 청크의 내부 HTTP 재시도와 backoff까지 포함한다. 제한은 process-local이므로 다중 worker/pod의 전역 상한을 보장하지 않는다.
- 프론트가 같은 version의 청크를 순서대로 연결하고 manifest의 `files[].offsetBytes/sizeBytes` 범위로 PVTR/VTR을 복원한다.
- Lab이 snapshot 변경 `409`를 반환하면 프론트는 기존 청크를 폐기하고 Dohyen manifest부터 다시 조회한다.
- 네 청크 헤더는 CORS 응답에 expose된다.

Status Code:
- `200`: 청크 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과, Lab 작업 또는 Dohyen 분석 없음
- `409`: 분석이 미완료이거나 content version이 변경됨
- `416`: `chunkNumber`가 전체 청크 범위를 벗어남
- `422`: path/query 파라미터 형식 오류
- `502`: Lab 청크 조회 또는 응답 계약 검증 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과, Lab 작업 또는 Dohyen 분석 없음
- `CONFLICT`: 분석이 미완료이거나 snapshot이 변경됨
- `RANGE_NOT_SATISFIABLE`: 요청한 Dohyen 청크 범위를 사용할 수 없음
- `VALIDATION_ERROR`: 청크 번호 또는 content version이 올바르지 않음
- `UPSTREAM_LAB_ERROR`: Lab 청크 조회 실패

## GET /api/v1/results/{resultId}/files/{fileId}/download

설명:
결과 파일 다운로드 응답을 반환한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `fileId` (`string`, required): 결과 파일 식별 토큰. 결과 상세/필드 파일 목록 응답의 `fileId` 값을 그대로 전달한다.

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:
- JSON 본문이 아니라 attachment 응답으로 반환한다.
- 응답 파일명은 `fileId` 토큰에 인코딩된 파일명을 사용한다.
- 응답 미디어 타입은 파일 유형에 따라 결정된다 (output: lab 응답 Content-Type 또는 `application/xml`, log/BASIC: `text/plain; charset=utf-8`, input: `text/plain` 또는 `application/octet-stream`).
- 응답 본문은 파일 바이너리다.

현재 구현 규칙:
- 먼저 결과 리소스 접근 권한을 검증한다.
- `fileId` 를 디코딩해 (`INPUT`/`OUTPUT`/`LOG`/`METADATA`, 필드명, 타임스텝, 파일명) 을 복원한다. 디코딩에 실패하면 404 를 반환한다.
- INPUT 타입은 연결된 `simulation_jobs`의 제출 시점 Lab request snapshot(`input_content` 또는 `input_path`)을 우선 응답한다. 마이그레이션 이전 job처럼 snapshot이 없으면 시뮬레이션 엔터티의 `input_preview_content` 또는 `latest_input_path`를 legacy fallback으로 응답한다. 신규 응답은 `lab-simulation-request.json`이며 실제 solver input 원문이 아니다.
- OUTPUT 파일은 lab 서버의 download 엔드포인트를 프록시해 응답한다.
- LOG 파일은 Lab `/log/sections`에서 전체 개수를 조회한 뒤 `/log?section={total_sections-1}`의 최신 section snapshot을 `simulation.log` attachment로 프록시한다. section이 아직 없으면 기존과 같이 Lab의 section not found 응답을 따른다. 과거 전체 section을 재조립한 파일이 아니다.
- BASIC.DAT 는 lab 서버 텍스트 엔드포인트(`/basic`) 를 프록시한다.
- 결과 파일 메타데이터를 DB 에 보관하지 않으므로 본 엔드포인트는 lab 서버 sync 를 수행하지 않는다.

Status Code:
- `200`: 파일 다운로드 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음, 파일 메타데이터 없음, 또는 실제 파일 경로 없음
- `502`: 랩서버 결과 동기화 또는 원격 다운로드 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과 또는 파일 없음
- `UPSTREAM_REQUEST_ERROR`: 랩서버 결과 동기화 또는 원격 다운로드 실패

## 시각화 API 공통 업스트림 오류 계약

아래 시각화 API가 Trame Gateway를 호출하다 받은 구조화 오류는 각 endpoint의 로컬 인증·접근 오류에 더해 다음 규칙으로 응답한다. 이 표는 아래 개별 Status Code 목록을 보완한다.

- upstream `400` → public `400 VALIDATION_ERROR`
- upstream `404` → public `404 NOT_FOUND`
- upstream `409` → public `409 CONFLICT`
- upstream `422` → public `422 VALIDATION_ERROR`
- upstream `503` → public `503 UPSTREAM_LAB_ERROR`
- upstream `504` → public `504 UPSTREAM_LAB_ERROR`
- 그 밖의 upstream 상태, 전송 실패, 필수 응답 필드가 없는 malformed 응답 → public `502 UPSTREAM_LAB_ERROR`

구조화 upstream 오류의 `error.details` 필드는 다음과 같다.

- `source`: 항상 `trame-gateway`
- `upstreamStatus`: upstream HTTP 상태 코드. 전송 실패나 malformed 응답이면 `null`
- `upstreamErrorType`: HTTP client가 분류한 오류 유형
- `retryable`: 자동 재시도 가능 여부
- `upstreamDetail`: upstream JSON의 `detail` 형태(배열·문자열·객체)는 보존하되 credential, 내부 경로/URL, Trame `session_id` 같은 비공개 값은 정제한다. `detail` key가 없는 JSON이면 정제한 JSON 전체, JSON이 아니면 정제한 문자열이며 응답 본문이 없으면 생략한다.

public 시각화 request DTO에 정의되지 않은 top-level key와 `timeRange`, `trigger`, `panels[]` 내부의 미정의 key는 `422`로 거부한다. 같은 의미의 camelCase와 snake_case key를 한 요청에 중복해서 보내지 않는다.
세부 제어 endpoint는 내부적으로 하나의 범용 request DTO를 공유하지만, 실제 허용 body는 각 endpoint의 `Request Body`에 적힌 필드 조합뿐이다. DTO에 존재하더라도 다른 제어 endpoint용 필드를 함께 보내면 `unsupportedFields`에 포함된 `422 VALIDATION_ERROR`가 발생하며, 필수 필드 누락과 명시적 `null`도 각각 `missingFields`, `explicitNullFields`로 구분한다.

시각화 생성·상세 같은 API 서버 도메인 DTO는 기존 camelCase 규칙을 사용한다. 반면 아래 Trame proxy JSON endpoint의 refresh/latest/control/time/animation/export 공개 응답은 명세 예시 그대로 snake_case 고정 계약이다. 프론트는 이를 camelCase로 추정 변환하거나 양쪽 키를 동시에 기대하지 않는다.

시각화 식별자 공개 경계는 다음과 같다.

- 공개 API의 `visualizationId`와 모든 `{visualizationId}` path 값은 API 서버가 생성한 `visualizations.visualization_uuid`다.
- Trame가 생성한 `session_id`는 내부 `visualizations.trame_session_id`에만 저장한다. 공개 request에서 받거나 public response, 로그, viewer/WebSocket URL에 포함하지 않는다.
- 서비스는 인증 사용자 소유권을 `visualizationId`로 확인한 뒤 저장된 `trame_session_id`를 조회해 Gateway path와 upstream body에만 사용한다. composite의 `panels[].sessionId`도 public 시각화 UUID로 해석한 뒤 같은 방식으로 변환한다.
- Trame 응답 JSON에 `session_id`가 있어도 public 응답에서는 제거하고, 식별자가 필요한 응답에는 로컬 `visualizationId`만 사용한다.
- 직접 Trame viewer URL은 제공하지 않는다. 인증된 백엔드 viewer relay가 별도로 구현되기 전까지 `viewerUrl`은 `null`이며, WebSocket은 API 서버의 `/api/v1/visualizations/{visualizationId}/ws`를 통해서만 연결한다.
- 시각화의 운용 가능 상태는 `created`, `active`뿐이다. `closing`, `closed`, `failed` 상태에서 PATCH, screenshot/latest/refresh, field/timestep/colormap/view/camera/representation/time, animation/composite/export 생성, WebSocket 연결을 요청하면 upstream 호출이나 stale 재생성 없이 `409 CONFLICT`를 반환한다.
- 운용 가능 세션의 upstream 조회·지원 제어가 `404`를 반환하면 같은 public `visualizationId`와 저장된 설정을 유지한 채 새 Trame 세션을 만들 수 있다. 내부 `trame_session_id` 교체는 이전 ID가 여전히 일치할 때만 수행하는 compare-and-swap이며, 동시 재생성에서 진 쪽은 자신이 만든 중복 세션을 닫고 현재 승자 매핑을 반환한다.

## POST /api/v1/results/{resultId}/visualizations

설명:
결과 기반 시각화 세션 생성을 시도한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID

Request Query:
- 없음

Request Body:
- `field` (`string`, required, 1~100자): 초기 시각화 필드명
- `colormap` (`string`, required, 1~50자): 컬러맵 이름
- `viewAngle` (`string`, required, 1~20자): 시점 이름

Response `201 Created`:

```json
{
  "visualizationId": "visualization-uuid",
  "resultId": "result-uuid",
  "status": "created",
  "viewerUrl": null,
  "websocketUrl": "wss://api.example.com/api/v1/visualizations/visualization-uuid/ws",
  "createdAt": "2026-04-01T00:40:00Z"
}
```

Response Fields:
- `visualizationId`: 시각화 UUID
- `resultId`: 대상 결과 UUID
- `status`: 생성 직후 시각화 상태. 새 세션은 일반적으로 `created`이며, PFM 세션/기존 로컬 매핑 재사용 시 `active`, 업스트림이 유효한 `error` 상태를 반환하면 `failed`일 수 있다.
- `viewerUrl`: 인증된 백엔드 viewer relay URL. 현재 relay가 없으므로 `null`이며 직접 Trame URL은 반환하지 않는다.
- `websocketUrl`: API 서버가 소유한 인증 WebSocket relay URL, 없으면 `null`. URL에는 public `visualizationId`만 포함한다.
- `createdAt`: 생성 시각

현재 구현 규칙:
- 먼저 결과 접근 권한을 검증한다.
- 결과에 연결된 실행 작업의 `labJobId` 가 없으면 Trame 세션을 만들 수 없으므로 `409 LAB_IDENTIFIER_MISSING` 을 반환한다.
- Trame Service 세션 생성 API를 호출할 때 결과 소유자 UUID를 `user_uuid` body 필드로 전달한다.
- Trame Service 세션 생성 body 의 `simulation_id` 는 API 서버 시뮬레이션 UUID나 `lab_simulation_name` 이 아니라 실행 작업의 `labJobId` 를 전달한다.
- Trame Service 세션 생성 body 는 `user_uuid`, `simulation_id`, `config.field`, `config.colormap`, `config.view_angle` 만 포함하며, Lab Server 최신 계약에 따라 `live` 필드는 전달하지 않는다.
- 먼저 실행 작업의 마지막 PFM 상태 snapshot에 `trame_session_id`/`trameSessionId`가 있으면 해당 세션을 조회해 재사용 가능성을 검증한다. 이미 로컬 매핑이 있으면 같은 결과·소유자이고 상태가 `created` 또는 `active`인 경우에만 재사용하며, 다른 결과·소유자 매핑은 `409`다.
- PFM 세션이 유효하면 이번 요청의 field/colormap/view 설정을 적용한다. 기존 로컬 매핑이 있으면 동일 public `visualizationId`를 반환하고, 매핑이 없으면 해당 upstream 세션에 새 public UUID 매핑만 만든다. 이 경로에서는 중복 Trame session POST를 보내지 않는다.
- PFM 세션 조회가 `404`이거나 upstream 상태가 `error`이면 기존 매핑을 `failed`와 안전한 `errorMessage`로 갱신한 뒤 새 세션 생성을 시도한다.
- 새 세션 또는 재사용 세션의 upstream `session_id`는 내부 `trame_session_id`로 저장하고, 이 값과 별개인 public `visualizationId` UUID를 생성한다. 필드 목록과 타임스텝 정보를 저장하며 Trame 상세 조회 응답의 `timestep` 필드는 내부 응답의 `currentTimestep` 으로 변환한다.
- 세션 응답의 `session_id`가 비어 있거나 `status`가 `initializing`, `ready`, `error` 중 하나가 아니면 malformed upstream 응답으로 처리해 로컬 시각화 엔터티를 저장하지 않고 `502 UPSTREAM_LAB_ERROR`를 반환한다.
- 생성 응답에는 내부 `session_id`를 포함하지 않는다. 직접 Trame viewer/WebSocket URL도 저장·반환하지 않고, 공개 WebSocket relay URL은 생성한 public `visualizationId`를 사용한다.
- 시각화 세션 생성도 새 원격 resource를 만들므로 timeout 또는 응답 유실 후 blind retry하지 않는다. 먼저 기존 local/upstream session mapping을 확인한다.
- 동일 upstream 세션의 로컬 매핑 저장이 동시에 충돌하면 같은 결과·소유자의 기존 매핑을 승자로 반환한다. API 서버가 이번 요청에서 새로 POST한 orphan 세션만 정리하며, PFM에서 재사용한 공유 세션은 로컬 저장 실패만으로 닫지 않는다.

Status Code:
- `201`: 생성 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음
- `409`: 결과에 연결된 실행 작업의 `labJobId` 누락
- `422`: 요청 본문 형식 오류
- `502`: 업스트림 시각화 생성 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과 없음
- `LAB_IDENTIFIER_MISSING`: 시각화 생성에 필요한 랩서버 시뮬레이션 식별자 없음
- `UPSTREAM_LAB_ERROR`: 시각화 생성 실패

## GET /api/v1/visualizations/{visualizationId}

설명:
시각화 세션 상세를 조회한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "visualizationId": "visualization-uuid",
  "resultId": "result-uuid",
  "status": "active",
  "viewerUrl": null,
  "websocketUrl": "wss://api.example.com/api/v1/visualizations/visualization-uuid/ws",
  "fieldsAvailable": ["phase", "temperature"],
  "currentTimestep": 12,
  "totalTimesteps": 200,
  "errorMessage": null
}
```

Response Fields:
- `visualizationId`: 시각화 UUID
- `resultId`: 대상 결과 UUID
- `status`: 시각화 상태
- `viewerUrl`: 인증된 백엔드 viewer relay URL. 현재 relay가 없으면 `null`
- `websocketUrl`: API 서버 인증 WebSocket relay URL. 내부 Trame 세션 ID를 포함하지 않는다.
- `fieldsAvailable`: 사용 가능한 필드명 목록
- `currentTimestep`: 현재 타임스텝, 없으면 `null`
- `totalTimesteps`: 전체 타임스텝, 없으면 `null`
- `errorMessage`: upstream 세션이 `error` 상태일 때 저장한 안전한 실패 메시지, 없으면 `null`

현재 구현 규칙:
- 먼저 시각화 접근 권한과 연결된 결과 접근 권한을 검증한다.
- 조회 시점에 저장된 `trame_session_id`로 업스트림 Trame 세션 상태를 다시 읽을 수 있으면 필드 목록과 타임스텝 메타데이터를 로컬 DB에 갱신한 뒤 응답한다. 이때 시각화에 사용하는 `simulation_id` 컨텍스트는 결과에 연결된 실행 작업의 `labJobId` 다. upstream `session_id`와 이를 포함한 직접 URL은 public 응답에 포함하지 않는다.
- upstream 상태가 `error`면 로컬 상태를 `failed`로 동기화하고 upstream `error`를 내부 식별자·경로가 제거된 `errorMessage`로 저장한다. 정상 상태로 돌아오면 이전 오류는 지운다.
- `created`/`active` 세션 조회가 upstream `404`이면 같은 public ID로 stale 세션 재생성을 시도하고 compare-and-swap으로 내부 매핑을 교체한다.
- 로컬 상태가 `closing`이면 새 세션을 만들지 않고 기존 Trame 종료를 다시 확인한다. 종료 성공 또는 upstream `404`는 `closed`로 종결한다. 이미 `closed`, `failed`이면 업스트림 재동기화 없이 저장된 메타데이터를 반환한다.
- `closing`, `closed`, `failed` 응답의 `websocketUrl`은 `null`이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음

## PATCH /api/v1/visualizations/{visualizationId}

설명:
시각화 세션 제어를 요청한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `field` (`string`, optional): 변경할 필드명
- `colormap` (`string`, optional): 변경할 컬러맵
- `viewAngle` (`string`, optional): 변경할 시점
- `timestep` (`integer`, optional): 변경할 타임스텝
- `deltaAzimuth` (`number`, optional): 카메라 azimuth 변경량
- `deltaElevation` (`number`, optional): 카메라 elevation 변경량
- `zoom` (`number`, optional): 카메라 zoom 배율
- `panX` (`number`, optional): 카메라 x축 pan 변경량
- `panY` (`number`, optional): 카메라 y축 pan 변경량
- `reset` (`boolean`, optional): 카메라 초기화 여부

Response `200 OK`:

```json
{
  "visualizationId": "visualization-uuid",
  "status": "active",
  "updated": {
    "field": "temperature",
    "colormap": "viridis",
    "viewAngle": "xz",
    "timestep": 120
  }
}
```

Response Fields:
- `visualizationId`: 시각화 UUID
- `status`: 업데이트 후 시각화 상태, 성공 시 `active`
- `updated`: 업스트림에 전달한 변경 payload

현재 구현 규칙:
- 요청 본문에서 값이 존재하는 필드만 `updated` 와 업스트림 payload 에 포함된다.
- `field`, `colormap`, `timestep` 은 Trame 통합 control 엔드포인트로 전달한다.
- Trame 통합 control 계약상 사용 가능한 목록에 없는 `field` 는 오류가 아니라 no-op이다. 이 경우 기존 field를 유지하며, 후속 로컬 메타데이터도 요청값이 아닌 업스트림이 반환한 유효 field를 기준으로 유지한다.
- `timestep` 은 현재 active field의 `0..len(files)-1` 범위로 clamp된다. 응답과 로컬 메타데이터에는 요청 원본이 아니라 업스트림이 실제 적용한 timestep을 반영한다.
- `deltaAzimuth`, `deltaElevation`, `zoom`, `panX`, `panY`, `reset` 은 Trame camera 엔드포인트로 전달한다.
- `viewAngle` 은 생성 시 config로 전달되며, `PATCH`에서도 별도 upstream `/view` 호출로 적용한다. 전용 `POST /api/v1/visualizations/{visualizationId}/view`도 동일한 변경에 사용할 수 있다.
- 성공 시 저장된 시각화 메타데이터도 함께 갱신한다.

Status Code:
- `200`: 제어 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 없음
- `409`: 시각화가 `closing`, `closed`, `failed` 상태라 제어할 수 없음
- `502`: 업스트림 시각화 제어 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: 시각화 제어 실패

## DELETE /api/v1/visualizations/{visualizationId}

설명:
시각화 세션 종료를 요청한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "visualizationId": "visualization-uuid",
  "status": "closed",
  "closedAt": "2026-04-01T00:50:00Z"
}
```

Response Fields:
- `visualizationId`: 시각화 UUID
- `status`: 종료 후 상태
- `closedAt`: 종료 시각

현재 구현 규칙:
- 이미 `closed`이면 upstream을 다시 호출하지 않고 기존 종료 응답을 반환한다.
- 그 밖의 상태는 외부 DELETE 전에 먼저 `closing`으로 저장해 종료 의도를 남기고 Trame Service 세션 종료 API를 호출한다.
- 종료 성공 또는 upstream `404`는 이미 세션이 없어진 것으로 보고 `closed`와 `closedAt`을 저장한다.
- timeout, 전송 결과 불명확, upstream `5xx`에서는 `closing`을 유지하고 오류를 반환한다. 이후 상세 조회 또는 종료 재요청이 같은 internal session 종료를 다시 확인한다.
- 결과가 명확한 non-404 `4xx`에서는 종료 전 상태를 복원하고 오류를 반환한다.

Status Code:
- `200`: 종료 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 없음
- `502`: 업스트림 시각화 종료 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: 시각화 종료 실패

## GET /api/v1/visualizations/{visualizationId}/screenshot

설명:
시각화 스크린샷 생성을 시도한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- `width` (`integer`, optional): 요청 너비
- `height` (`integer`, optional): 요청 높이
- `format` (`string`, optional): 요청 포맷. 현재 `png` 만 허용
- `transparent` (`boolean`, optional): PNG 투명 배경 여부

Request Body:
- 없음

Response `200 OK`:
- JSON 본문이 아니라 PNG 바이너리 응답으로 반환한다.
- 응답 `Content-Type` 은 업스트림 시각화 서버가 반환한 값을 그대로 사용한다.

Response Fields:
- 바이너리 응답이므로 JSON 필드 없음

현재 구현 규칙:
- 먼저 시각화 접근 가능 여부를 검증한다.
- `width`, `height`, `transparent` 는 Trame 스크린샷 API로 그대로 전달한다.
- `format` 은 현재 `png` 만 허용한다.
- 업스트림 시각화 서버가 PNG 바이너리를 반환하면 그대로 응답한다.

Status Code:
- `200`: 스크린샷 생성 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 없음
- `422`: 지원하지 않는 스크린샷 포맷
- `502`: 스크린샷 생성 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `VALIDATION_ERROR`: `format` 이 `png` 가 아님
- `UPSTREAM_LAB_ERROR`: 스크린샷 생성 실패

## POST /api/v1/visualizations/{visualizationId}/refresh

설명:
시각화 세션 refresh 요청을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "status": "ready",
  "new_files": true,
  "total_timesteps": 11,
  "fields": ["iP1", "MG", "TEMP"]
}
```

Response Fields:
- `status`: refresh 이후 Trame 세션 상태
- `new_files`: 새 출력 파일 감지 여부
- `total_timesteps`: refresh 이후 전체 타임스텝 수
- `fields`: 사용 가능한 필드명 목록

현재 구현 규칙:
- 먼저 시각화 접근 권한과 연결된 결과 접근 권한을 검증한다.
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/refresh` 다.
- upstream 응답 필드 중 공개 계약에 포함된 상태·필드·타임스텝 정보만 반환하고 `session_id`는 제거한다.

Status Code:
- `200`: refresh 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## GET /api/v1/visualizations/{visualizationId}/latest

설명:
시각화 세션의 최신 frame 정보를 조회한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "status": "ready",
  "timestep": 10,
  "total_timesteps": 10,
  "field": "iP1",
  "fields_available": ["iP1", "MG", "TEMP"],
  "frame_base64": "iVBORw0KGgo...",
  "new_files": true,
  "message": null
}
```

`status="error"`이면 같은 DTO의 ready 전용 필드는 `null`이고 `message`가 non-empty 문자열이다.

```json
{
  "status": "error",
  "timestep": null,
  "total_timesteps": null,
  "field": null,
  "fields_available": null,
  "frame_base64": null,
  "new_files": null,
  "message": "No output frames are available."
}
```

Response Fields:
- `status`: 최신 frame 조회 상태(`ready` 또는 `error`)
- `timestep`: ready일 때 현재 타임스텝, error이면 `null`
- `total_timesteps`: ready일 때 전체 타임스텝 수, error이면 `null`
- `field`: ready일 때 현재 필드명, error이면 `null`
- `fields_available`: ready일 때 사용 가능한 필드명 목록, error이면 `null`
- `frame_base64`: ready일 때 최신 PNG frame base64 문자열, error이면 `null`
- `new_files`: ready일 때 새 출력 파일 감지 여부, error이면 `null`
- `message`: error일 때 non-empty 오류 메시지, ready이면 `null`

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/latest` 다.
- upstream 응답 필드 중 공개 계약에 포함된 frame·상태·필드·타임스텝 정보만 반환하고 `session_id`는 제거한다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/field

설명:
시각화 field 변경을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `field` (`string`, optional, non-null, 기본값 `""`): 변경할 필드명. body에서 생략할 수 있지만 명시적 `null`은 `422`다.

Response `200 OK`:

```json
{
  "field": "TEMP"
}
```

Response Fields:
- `field`: 변경된 필드명

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/field` 다.
- 요청 본문은 `VisualizationProxyRequestDto`로 수신하고 snake_case JSON으로 변환해 전달한다.
- `{}`를 보내면 upstream 기본값 `field=""`가 적용되며, Trame 계약상 가용 목록 밖의 빈 field는 기존 field를 유지하는 no-op이다.

Status Code:
- `200`: field 변경 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `409`: 시각화가 운용 가능 상태가 아님
- `422`: `field=null` 또는 endpoint에 허용되지 않은 필드가 포함됨
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/timestep

설명:
시각화 timestep 변경을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `timestep` (`integer`, optional, non-null, 기본값 `0`): 변경할 0-based 타임스텝 index. body에서 생략할 수 있지만 명시적 `null` 또는 음수는 `422`다.

Response `200 OK`:

```json
{
  "timestep": 3
}
```

Response Fields:
- `timestep`: 변경된 타임스텝

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/timestep` 다.
- upstream 응답에서 내부 `session_id`는 제거한 뒤 공개 계약 필드만 반환한다.
- `{}`를 보내면 upstream 기본값 `timestep=0`이 적용된다. 범위를 넘는 값은 Trame가 active field 범위로 clamp한다.

Status Code:
- `200`: timestep 변경 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `409`: 시각화가 운용 가능 상태가 아님
- `422`: `timestep=null`, 음수 또는 endpoint에 허용되지 않은 필드가 포함됨
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/colormap

설명:
시각화 colormap 변경을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `colormap` (`string`, optional, non-null, 기본값 `coolwarm`): 변경할 컬러맵. 주요 값은 `viridis`, `jet`, `grayscale`, `coolwarm`이며 명시적 `null`은 `422`다.

Response `200 OK`:

```json
{
  "colormap": "viridis"
}
```

Response Fields:
- `colormap`: 변경된 컬러맵

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/colormap` 다.
- upstream 응답에서 내부 `session_id`는 제거한 뒤 공개 계약 필드만 반환한다.
- `{}`를 보내면 upstream 기본값 `coolwarm`이 적용된다.

Status Code:
- `200`: colormap 변경 성공
- `400`: 지원하지 않는 colormap
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `409`: 시각화가 운용 가능 상태가 아님
- `422`: `colormap=null` 또는 endpoint에 허용되지 않은 필드가 포함됨
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/view

설명:
시각화 view 변경을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `view` (`string`, optional, non-null, 기본값 `xy`): 변경할 view. 주요 값은 `xy`, `xz`, `yz`, `iso`, `top`, `front`, `default`이며 명시적 `null`은 `422`다.

Response `200 OK`:

```json
{
  "view": "xy"
}
```

Response Fields:
- `view`: 변경된 view 이름

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/view` 다.
- 기존 `PATCH /visualizations/{visualizationId}` 의 `viewAngle`도 upstream `/view`를 호출하며, 본 엔드포인트는 같은 동작을 단일 필드로 제공한다.
- `{}`를 보내면 upstream 기본값 `xy`가 적용된다.

Status Code:
- `200`: view 변경 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `409`: 시각화가 운용 가능 상태가 아님
- `422`: `view=null` 또는 endpoint에 허용되지 않은 필드가 포함됨
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/camera-preset

설명:
시각화 camera preset 변경을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `preset` (`string`, optional, non-null, 기본값 `xy`): camera preset. 값은 `xy`, `front`, `default`, `top`, `xz`, `yz`, `iso`
- `resetClippingRange` (`boolean`, optional, non-null, 기본값 `true`): clipping range 초기화 여부

Response `200 OK`:

```json
{
  "status": "ok",
  "preset": "iso"
}
```

Response Fields:
- `status`: 처리 상태
- `preset`: 적용된 camera preset

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/camera-preset` 다.
- camelCase 요청 필드는 DTO에서 snake_case로 변환해 upstream에 전달한다.
- 두 필드는 body에서 생략할 수 있고 `{}`는 upstream 기본값을 적용한다. 하나라도 명시적 `null`이면 `422`다.

Status Code:
- `200`: camera preset 변경 성공
- `400`: 지원하지 않는 preset
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `409`: 시각화가 운용 가능 상태가 아님
- `422`: `preset`/`resetClippingRange` 명시적 `null` 또는 허용되지 않은 필드가 포함됨
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/representation

설명:
시각화 representation 변경을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `representation` (`string`, optional): `surface`, `surface_with_edges`, `wireframe`, `points`, `volume`
- `opacity` (`number`, optional): 0.0~1.0 투명도
- `scalarRangeMode` (`string`, optional): `global`, `current_timestep`, `custom`
- `scalarRange` (`number[]`, optional): `custom` 범위 `[min, max]`
- `logScale` (`boolean`, optional): log scale 적용 여부

Response `200 OK`:

```json
{
  "field": "TEMP",
  "timestep": 3,
  "colormap": "viridis",
  "camera": {
    "position": [1.0, 1.0, 1.0],
    "focal_point": [0.0, 0.0, 0.0],
    "view_up": [0.0, 0.0, 1.0],
    "parallel_projection": false,
    "parallel_scale": 1.0
  },
  "scalar_range": [0.0, 1.0],
  "representation": "surface",
  "opacity": 1.0,
  "scalar_range_mode": "global",
  "log_scale": false,
  "effective_log_scale": false
}
```

Response Fields:
- `field`: 현재 필드명
- `timestep`: 현재 타임스텝
- `colormap`: 현재 컬러맵
- `camera`: 현재 카메라 상태 객체 또는 `null`
- `camera.position`, `camera.focal_point`, `camera.view_up`: 각각 정확히 3개의 finite number를 가진 벡터
- `camera.parallel_projection`: 평행 투영 사용 여부
- `camera.parallel_scale`: finite number 평행 투영 scale
- `scalar_range`: 적용된 scalar range
- `representation`: 적용된 representation
- `opacity`: 적용된 투명도
- `scalar_range_mode`: scalar range 모드
- `log_scale`: 요청 log scale 여부
- `effective_log_scale`: 실제 적용된 log scale 여부

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/representation` 다.
- upstream 응답에서 내부 `session_id`는 제거한 뒤 공개 계약 필드만 반환한다.

Status Code:
- `200`: representation 변경 성공
- `400`: 잘못된 representation/range/log scale
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## GET /api/v1/visualizations/{visualizationId}/view-state

설명:
시각화 view-state를 조회한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "field": "TEMP",
  "timestep": 3,
  "colormap": "viridis",
  "camera": {
    "position": [1.0, 1.0, 1.0],
    "focal_point": [0.0, 0.0, 0.0],
    "view_up": [0.0, 0.0, 1.0],
    "parallel_projection": false,
    "parallel_scale": 1.0
  },
  "scalar_range": [0.0, 1.0],
  "representation": "surface",
  "opacity": 1.0,
  "scalar_range_mode": "global",
  "log_scale": false,
  "effective_log_scale": false
}
```

Response Fields:
- `field`: 현재 필드명
- `timestep`: 현재 타임스텝
- `colormap`: 현재 컬러맵
- `camera`: 현재 카메라 상태 객체 또는 `null`
- `camera.position`, `camera.focal_point`, `camera.view_up`: 각각 정확히 3개의 finite number를 가진 벡터
- `camera.parallel_projection`: 평행 투영 사용 여부
- `camera.parallel_scale`: finite number 평행 투영 scale
- `scalar_range`: 적용된 scalar range
- `representation`: 적용된 representation
- `opacity`: 적용된 투명도
- `scalar_range_mode`: scalar range 모드
- `log_scale`: 요청 log scale 여부
- `effective_log_scale`: 실제 적용된 log scale 여부

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/view-state` 다.
- upstream 응답에서 내부 `session_id`는 제거한 뒤 공개 계약 필드만 반환한다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## GET /api/v1/visualizations/{visualizationId}/time

설명:
시각화 time 상태를 조회한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "mode": "snap_to_timesteps",
  "current_timestep": 3,
  "total_timesteps": 10,
  "field": "TEMP",
  "time_values": null,
  "has_physical_time": false
}
```

Response Fields:
- `mode` (`string`, non-null): time 표시 모드. 현재 항상 `snap_to_timesteps`
- `current_timestep` (`integer`, non-null): 현재 타임스텝 index
- `total_timesteps` (`integer`, non-null): 전체 타임스텝 수
- `field` (`string`, non-null): 현재 필드명
- `time_values` (`number[] | null`): 물리 시간 값 목록. 현재는 `null`
- `has_physical_time` (`boolean`, non-null): 물리 시간 정보 존재 여부. 현재는 `false`

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/time` 다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/time/control

설명:
시각화 time control 요청을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `action` (`string`, optional, non-null, 기본값 `next`): `first`, `previous`, `next`, `last`, `set`
- `stride` (`integer`, optional, non-null, 기본값 `1`): 이동 간격
- `timestep` (`integer`, optional, nullable, 기본값 `null`): `set` 동작에 사용할 타임스텝. `action=set`이면 필수

Response `200 OK`:

```json
{
  "timestep": 4,
  "total_timesteps": 10
}
```

Response Fields:
- `timestep`: 적용된 타임스텝
- `total_timesteps`: 전체 타임스텝 수

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/time/control` 다.

Status Code:
- `200`: time control 성공
- `400`: 잘못된 action 또는 timestep
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/animation

설명:
시각화 animation 생성을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "total_frames": 10,
  "fields": ["iP1", "TEMP"],
  "message": "animation created"
}
```

Response Fields:
- `total_frames`: 생성된 frame 수
- `fields`: animation 대상 필드 목록
- `message`: 처리 메시지

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/animation` 다.
- 요청 body 없이 POST 한다.
- upstream 응답의 내부 `session_id`는 제거하고 animation 결과 필드만 반환한다.

Status Code:
- `200`: animation 생성 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 Trame 세션 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/composite

설명:
시각화 composite PNG 생성을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `panels` (`object[]`, required, null 불가): composite panel 목록
- `panels[].sessionId` (`string`, optional, nullable): source session. 생략/null이면 path의 현재 시각화 세션을 사용한다.
- `panels[].field` (`string`, required, null 불가): 렌더링할 field
- `panels[].timestep` (`integer`, optional, 기본값 `0`): Trame field file index
- `panels[].colormap` (`string`, optional, nullable): colormap override
- `panels[].representation` (`string`, optional, nullable): surface 계열 representation. `volume`은 허용하지 않는다.
- `columns` (`integer`, optional, 기본값 `2`, null 불가): panel 열 개수
- `width` (`integer`, optional, 기본값 `1200`, null 불가): 출력 PNG 너비
- `height` (`integer`, optional, 기본값 `800`, null 불가): 출력 PNG 높이
- `transparent` (`boolean`, optional, 기본값 `false`, null 불가): PNG 투명 배경 여부

Response `200 OK`:
- JSON 본문이 아니라 PNG 바이너리 응답으로 반환한다.
- 응답 `Content-Type` 은 업스트림 시각화 서버가 반환한 값을 그대로 사용한다.

Response Fields:
- 바이너리 응답이므로 JSON 필드 없음

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/composite` 다.
- public DTO의 nested `panels[].sessionId`는 Gateway 호출 전에 `panels[].session_id`로 재귀 변환한다. 프론트는 upstream snake_case key를 직접 보내지 않는다.
- `panels[].sessionId`, `colormap`, `representation`의 기본값은 `null`이고, `panels[].timestep`의 기본값은 `0`이다.
- `panels[].sessionId`가 생략되거나 `null`이면 path의 `visualizationId`를 사용한다. 값이 있으면 API 서버의 로컬 `visualization_uuid`로 해석하고, 인증 사용자가 그 시각화에 접근 가능한지 각 고유 ID를 검증한 뒤 해당 행의 `trame_session_id`로 변환해 upstream `session_id`에 전달한다. 임의의 Trame session ID를 로컬 매핑 확인 없이 신뢰하지 않는다.
- 업스트림 PNG 바이트를 변환하지 않고 그대로 반환한다.

Status Code:
- `200`: composite 생성 성공
- `400`: 잘못된 panel/volume/resolution
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 panel 세션 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/exports

설명:
시각화 export job 생성을 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `type` (`string`, required): `screenshot`, `animation`, `data`, `scene`, `state`, `extractor`
- `format` (`string`, optional): export 포맷. type에 따라 `png`, `png_sequence`, `ogv`, `csv`, `vtr`, `vtk`, `pvd`, `svg`, `pdf`, `x3d`, `vrml`, `gltf`, `vtkjs`, `pvsm` 등
- `width` (`integer`, optional): render 너비
- `height` (`integer`, optional): render 높이
- `field` (`string`, optional): field override
- `colormap` (`string`, optional): colormap override
- `cameraPreset` (`string`, optional): camera preset override
- `representation` (`string`, optional): representation override
- `opacity` (`number`, optional): 0.0~1.0 투명도
- `scalarRangeMode` (`string`, optional): `global`, `current_timestep`, `custom`
- `scalarRange` (`number[]`, optional): custom scalar range
- `logScale` (`boolean`, optional): log scale 여부
- `transparent` (`boolean`, optional): PNG 투명 배경 여부
- `timestep` (`integer`, optional): screenshot 대상 타임스텝
- `playMode` (`string`, optional): animation mode. `snap_to_timesteps`, `sequence`, `real_time`
- `startTimestep` (`integer`, optional): animation 시작 타임스텝
- `endTimestep` (`integer`, optional): animation 종료 타임스텝
- `stride` (`integer`, optional): animation timestep 간격
- `frameCount` (`integer`, optional): animation frame 수
- `durationSeconds` (`number`, optional): animation duration
- `frameRate` (`number`, optional): animation FPS
- `filename` (`string`, optional): export 파일명
- `filenamePattern` (`string`, optional): frame 파일명 패턴
- `timePolicy` (`string`, optional): data export time 정책
- `timeRange` (`object`, optional, nullable): data export time 범위. non-null이면 `start`, `end`가 각각 0 이상 integer로 필수이며 `timePolicy="range"`일 때 반드시 제공한다.
- `mode` (`string`, optional): state export mode
- `sourceJobId` (`string`, optional): state load source job ID
- `sourceFile` (`string`, optional): state load source file
- `dataDirectory` (`string`, optional): state data directory
- `kind` (`string`, optional): extractor 종류
- `trigger` (`object`, optional, nullable): extractor trigger. `start`, `end`는 nullable integer, `frequency`는 1 이상 integer이며 기본값 `1`이다.

Type별 정확한 기본값/null 계약:

- 공통 VTK render: `width=1200`, `height=1200`, `transparent=false`는 null 불가다. `field`, `colormap`, `cameraPreset`, `representation`, `opacity`, `scalarRangeMode`, `scalarRange`, `logScale`의 JSON 기본값은 `null`이며 upstream이 현재 session 값을 effective fallback으로 적용한다.
- `screenshot`: `format="png"`는 null 불가, `timestep=null`, `filename=null`이다.
- `animation`: `format="png_sequence"`, `playMode="snap_to_timesteps"`, `stride=1`, `frameRate=24`, `filenamePattern="frame_{frame:06d}.png"`는 null 불가다. `startTimestep`, `endTimestep`, `frameCount`, `durationSeconds`, `filename`은 `null`이다. `sequence`는 `frameCount`, `real_time`은 `durationSeconds`가 의미상 필수다.
- `data`: `field=null`, `format="csv"`, `timePolicy="current"`, `timeRange=null`, `filename=null`이다. `timePolicy=all` 또는 `range`는 `format="pvd"`를 요구하며, `range`는 `timeRange`를 요구한다.
- `scene`: `format`은 필수·null 불가이며 `field`, `representation`, `filename`은 `null`이다.
- `state`: `mode="save"`, `format="pvsm"`이며 `field`, `filename`, `sourceJobId`, `sourceFile`, `dataDirectory`는 `null`이다. `mode="load"`는 `sourceJobId`와 `sourceFile`이 의미상 필수다.
- `extractor`: `kind="image"`이며 `field`, `trigger`, `filenamePattern`은 `null`이다. non-null `trigger`의 `start`, `end`는 `null`, `frequency`는 `1`이다.

Data range 예시:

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

Extractor trigger 예시:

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

Response `200 OK`:

```json
{
  "job_id": "export-job-id",
  "type": "screenshot",
  "status": "queued",
  "progress": 0,
  "planned_frames": 1,
  "created_at": "2026-05-12T12:00:00"
}
```

Response Fields:
- `job_id` (`string`, non-null): Export job ID
- `type` (`string`, non-null): 요청한 export 타입
- `status` (`string`, non-null): 지원 lifecycle 상태
- `progress` (`number`, non-null, finite): 초기 진행률
- `planned_frames` (`integer`, non-null, `>= 0`): 예정 frame/file 수
- `created_at` (`string`, non-null, non-empty): 생성 시각

현재 구현 규칙:
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/sessions/{session_id}/exports` 다.
- public top-level camelCase는 upstream snake_case로 변환하고 `timeRange`/`trigger`의 nested object shape는 유지한다. 배열 `timeRange`와 문자열 `trigger`는 유효한 최신 계약이 아니다.
- `type=state`, `mode=load` 요청의 `sourceJobId`는 같은 `visualizationId`에 매핑된 로컬 export job인지 먼저 검증한다. 다른 시각화의 job ID나 임의 upstream ID는 전달하지 않는다.
- 생성 응답은 요청한 `session_id`와 `type`, 지원 lifecycle `status`, 비어 있지 않은 `job_id`/`created_at`, finite number `progress`, 0 이상 정수 `planned_frames`를 모두 포함해야 한다. 하나라도 없거나 타입이 다르면 malformed upstream 응답으로 처리해 `502 UPSTREAM_LAB_ERROR`를 반환한다.
- 유효한 생성 응답은 public export 필드만 반환하고 upstream `session_id`는 제거한다. `visualization_exports`에는 upstream `job_id`, 부모 `visualizations.id`, 생성 당시의 `source_trame_session_id`, `type`, `status`와 로컬 생성·수정 시각을 저장하며 artifact 파일 본문과 manifest는 로컬 DB에 저장하지 않는다.
- `source_trame_session_id`는 export 생성 이후 부모 시각화의 stale 세션이 재생성되어 현재 `visualizations.trame_session_id`가 바뀌더라도 이 export가 원래 어느 세션에서 만들어졌는지 고정하는 snapshot이다.
- 공개 `exportJobId`는 별도 로컬 UUID가 아니라 upstream `job_id`이며, 이후 모든 export API는 `(visualizationId, exportJobId)` 로컬 매핑과 시각화 소유권을 함께 검증한다.
- export create는 새 원격 resource를 만들므로 timeout 또는 응답 유실 후 동일 요청을 blind retry하지 않는다. 상태/manifest에서 기존 job 존재 여부를 확인할 수 없으면 사용자에게 결과 불확실성을 알린다.

Status Code:
- `200`: export job 생성 성공
- `400`: 잘못된 field/representation/scalar range/frame quota/filename pattern/time policy
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 source session/state job 없음
- `409`: 시각화가 `closing`, `closed`, `failed` 상태라 새 export를 만들 수 없음
- `422`: 지원하지 않는 top-level key 또는 enum
- `502`: Trame Gateway 요청 실패
- `503`: VTK/ParaView runtime 사용 불가

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}

설명:
시각화 export job 상태를 조회한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID
- `exportJobId` (`string`, required): Trame export job ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "job_id": "export-job-id",
  "type": "screenshot",
  "status": "completed",
  "progress": 1.0,
  "planned_frames": 1,
  "partial": false,
  "files": [
    {
      "name": "screenshot.png",
      "relative_path": "screenshot.png",
      "size_bytes": 12345,
      "media_type": "image/png",
      "timestep": 3
    }
  ],
  "created_at": "2026-05-12T12:00:00",
  "started_at": "2026-05-12T12:00:01",
  "completed_at": "2026-05-12T12:00:02",
  "expires_at": "2026-05-13T12:00:00",
  "error": null
}
```

Response Fields:
- `job_id` (`string`, non-null): Export job ID
- `type` (`string`, non-null): `screenshot`, `animation`, `data`, `scene`, `state`, `extractor` 중 export 타입
- `status` (`string`, non-null): `queued`, `running`, `completed`, `failed`, `cancelled`, `expired` 중 lifecycle 상태
- `progress` (`number`, non-null): `0.0..1.0` 진행률
- `planned_frames` (`integer`, non-null): 예정 frame/file 수
- `partial` (`boolean`, non-null): 일부 artifact만 생성된 완료·취소인지 여부
- `files` (`object[]`, non-null): 현재 생성된 artifact 목록
- `files[].name` (`string`, non-null): artifact 파일명
- `files[].relative_path` (`string`, non-null): manifest 기준 artifact 상대 경로
- `files[].size_bytes` (`integer`, non-null): artifact 크기(byte)
- `files[].media_type` (`string`, non-null): artifact MIME type
- `files[].frame` (`integer`, optional): animation frame 번호
- `files[].timestep` (`integer`, optional): artifact가 나타내는 timestep
- `files[].sha256` (`string`, optional): artifact SHA-256 checksum
- `created_at` (`string`, non-null): 생성 시각
- `started_at` (`string | null`): 실행 시작 시각
- `completed_at` (`string | null`): 완료 시각
- `expires_at` (`string | null`): artifact retention 만료 시각
- `error` (`string | null`): 실패 사유

현재 구현 규칙:
- 먼저 `visualizationId` 접근 권한과 `visualization_exports`의 `(visualizationId, exportJobId)` exact mapping을 검증한 뒤 upstream export ID를 조회한다. 매핑이 없으면 upstream을 호출하지 않고 `404 NOT_FOUND`를 반환한다.
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/exports/{job_id}` 다.
- upstream export 응답의 `session_id`가 생성 시 저장한 `source_trame_session_id`와 일치하고 job ID/type/status가 로컬 매핑과 맞는지 검증한다. 부모 시각화가 새 Trame 세션으로 교체된 뒤에도 현재 세션 ID가 아니라 이 snapshot을 기준으로 검증한다.
- identity/lifecycle뿐 아니라 전체 Export Job shape도 공개 변환 전에 검증한다. `progress`는 finite `0.0..1.0` number, `planned_frames`는 integer, `partial`은 boolean, `files`는 object 배열, `environment`는 object여야 한다. `created_at`은 string이고 `started_at`/`completed_at`/`expires_at`은 string 또는 `null`, `error`는 string 또는 `null`이어야 한다.
- 각 `files[]`는 string `name`/`relative_path`/`media_type`과 integer `size_bytes`를 가져야 하며, 선택 `frame`/`timestep`은 integer, `sha256`은 string이어야 한다.
- 검증을 통과한 뒤에만 문서화된 public DTO allowlist를 적용한다. 내부 `session_id`, `user_uuid`, `simulation_id`, `environment`, 내부 경로/URL과 미정의 top-level/nested 필드는 반환하지 않는다.
- upstream 응답의 `status`가 로컬 값과 다르면 `visualization_exports.status`와 `updated_at`을 갱신한다.
- 위 필수 필드, 타입, nested shape가 하나라도 맞지 않으면 로컬 export 상태를 갱신하지 않고 `502 UPSTREAM_LAB_ERROR`를 반환한다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 export job 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 또는 해당 시각화에 매핑된 export job 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/manifest

설명:
시각화 export job의 현재 manifest JSON을 조회한다. terminal 상태가 아니어도 현재 lifecycle과 생성된 artifact 목록을 반환할 수 있다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID
- `exportJobId` (`string`, required): Trame export job ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "manifest_version": "1",
  "job_id": "export-job-id",
  "type": "screenshot",
  "status": "completed",
  "partial": false,
  "created_at": "2026-05-12T12:00:00",
  "started_at": "2026-05-12T12:00:01",
  "completed_at": "2026-05-12T12:00:02",
  "expires_at": "2026-05-13T12:00:00",
  "request": {
    "type": "screenshot",
    "format": "png",
    "timestep": 3
  },
  "files": [
    {
      "name": "screenshot.png",
      "relative_path": "screenshot.png",
      "size_bytes": 12345,
      "media_type": "image/png",
      "timestep": 3
    }
  ],
  "logs": [
    {
      "name": "job.log",
      "relative_path": "logs/job.log"
    }
  ],
  "error": null
}
```

Response Fields:
- `manifest_version` (`string`, non-null): 현재 exact manifest schema version `"1"`
- `job_id` (`string`, non-null): Export job ID
- `type` (`string`, non-null): export request 타입
- `status` (`string`, non-null): 현재 export lifecycle 상태
- `partial` (`boolean`, non-null): 일부 artifact만 생성되었는지 여부
- `created_at` (`string`, non-null): 생성 시각
- `started_at` (`string | null`): 실행 시작 시각
- `completed_at` (`string | null`): 실행 완료 시각
- `expires_at` (`string`, non-null): artifact retention 만료 시각
- `request` (`object`, non-null): export job 생성에 사용한 공개 request body. `type`별 export 요청 DTO와 같은 exact top-level/nested key 계약을 사용한다.
- `files` (`object[]`, non-null): 다운로드 가능한 artifact 목록
- `files[].name` (`string`, non-null): artifact 파일명
- `files[].relative_path` (`string`, non-null): artifact 상대 경로
- `files[].size_bytes` (`integer`, non-null): artifact 크기(byte)
- `files[].media_type` (`string`, non-null): artifact MIME type
- `files[].frame` (`integer`, optional): animation frame 번호
- `files[].timestep` (`integer`, optional): artifact가 나타내는 timestep
- `files[].sha256` (`string`, optional): artifact SHA-256 checksum
- `logs` (`object[]`, non-null): export job 로그 목록
- `logs[].name` (`string`, non-null): 로그 파일명
- `logs[].relative_path` (`string`, non-null): 로그 상대 경로
- `error` (`string | null`): 실패 사유

현재 구현 규칙:
- 먼저 `visualizationId` 접근 권한과 `visualization_exports`의 `(visualizationId, exportJobId)` exact mapping을 검증한다. 매핑이 없으면 upstream을 호출하지 않고 `404 NOT_FOUND`를 반환한다.
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/exports/{job_id}/manifest` 다.
- manifest의 `session_id`가 생성 시 저장한 `source_trame_session_id`와 일치하고 job ID/type/status가 로컬 매핑과 맞는지 검증한다.
- 전체 Manifest shape도 공개 변환 전에 검증한다. `manifest_version`은 exact `"1"`이고 `job_id`, `session_id`, `simulation_id`, `type`, `status`, `created_at`, `expires_at`은 string, `user_uuid`는 string 또는 `null`, `partial`은 boolean, `started_at`/`completed_at`과 `error`는 각각 string 또는 `null`이어야 한다. `environment`는 object이고 `files`, `logs`는 object 배열이어야 한다.
- `request` snapshot은 단순 object 여부만 확인하지 않는다. 공개 `VisualizationExportRequestDto`로 다시 검증해 manifest `type`과 일치하는 허용 필드·기본값·상호 의존 조건을 적용하며, 미정의 top-level key와 `time_range`/`trigger` 내부의 미정의 nested key도 `502 UPSTREAM_LAB_ERROR`로 거부한다.
- manifest `files[]`는 Export Job과 같은 file shape를 사용한다. `logs[]`는 string `name`, `relative_path`를 가져야 한다.
- 검증을 통과한 뒤 문서화된 public Manifest DTO allowlist만 반환한다. 내부 `session_id`, `user_uuid`, `simulation_id`, `environment`, 내부 경로/URL과 미정의 top-level/nested 필드는 제거한다.
- 필수 필드, 타입, identity 또는 nested shape가 맞지 않으면 `502 UPSTREAM_LAB_ERROR`를 반환한다.

Status Code:
- `200`: manifest 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 해당 시각화에 매핑된 export job 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 또는 해당 시각화에 매핑된 export job 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## POST /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/cancel

설명:
시각화 export job 취소를 Trame Gateway에 전달한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID
- `exportJobId` (`string`, required): Trame export job ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "job_id": "export-job-id",
  "type": "animation",
  "status": "cancelled",
  "progress": 0.4,
  "planned_frames": 10,
  "partial": true,
  "files": [
    {
      "name": "frame_000001.png",
      "relative_path": "frames/frame_000001.png",
      "size_bytes": 12345,
      "media_type": "image/png",
      "frame": 1,
      "timestep": 0
    }
  ],
  "created_at": "2026-05-12T12:00:00",
  "started_at": "2026-05-12T12:00:01",
  "completed_at": "2026-05-12T12:00:02",
  "expires_at": "2026-05-13T12:00:00",
  "error": null
}
```

Response Fields:
- `job_id` (`string`, non-null): Export job ID
- `type` (`string`, non-null): export 타입
- `status` (`string`, non-null): 취소 요청 후 현재 lifecycle 상태. 이미 terminal이면 기존 상태를 유지한다.
- `progress` (`number`, non-null): `0.0..1.0` 진행률
- `planned_frames` (`integer`, non-null): 예정 frame/file 수
- `partial` (`boolean`, non-null): 일부 artifact만 생성되었는지 여부
- `files` (`object[]`, non-null): 현재 생성된 artifact 목록
- `files[].name` (`string`, non-null): artifact 파일명
- `files[].relative_path` (`string`, non-null): artifact 상대 경로
- `files[].size_bytes` (`integer`, non-null): artifact 크기(byte)
- `files[].media_type` (`string`, non-null): artifact MIME type
- `files[].frame` (`integer`, optional): animation frame 번호
- `files[].timestep` (`integer`, optional): artifact가 나타내는 timestep
- `files[].sha256` (`string`, optional): artifact SHA-256 checksum
- `created_at` (`string`, non-null): 생성 시각
- `started_at` (`string | null`): 실행 시작 시각
- `completed_at` (`string | null`): 완료 시각
- `expires_at` (`string | null`): artifact retention 만료 시각
- `error` (`string | null`): 실패 사유

현재 구현 규칙:
- 먼저 `visualizationId` 접근 권한과 `visualization_exports`의 `(visualizationId, exportJobId)` exact mapping을 검증한다. 매핑이 없으면 upstream을 호출하지 않고 `404 NOT_FOUND`를 반환한다.
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/exports/{job_id}/cancel` 다.
- 취소 응답의 `session_id`가 생성 시 저장한 `source_trame_session_id`와 일치하고 job ID/type/status가 로컬 매핑과 맞는지 검증한다.
- 취소 응답도 상태 조회와 동일한 전체 Export Job shape를 요구한다. `progress`, `planned_frames`, `partial`, `files`, `environment`, lifecycle timestamp, `error`와 각 file 항목의 타입을 공개 변환 전에 검증한다.
- 검증을 통과한 뒤에만 문서화된 public cancel DTO allowlist를 반환한다. 내부 `session_id`, `user_uuid`, `simulation_id`, `environment`, 내부 경로/URL과 미정의 top-level/nested 필드는 제거한다.
- 이미 `completed`, `failed`, `cancelled`, `expired`인 terminal job은 상태를 바꾸지 않는 `200` no-op이다.
- 응답의 `status`가 로컬 값과 다르면 `visualization_exports.status`와 `updated_at`을 갱신한다.
- 필수 필드, 타입, identity 또는 nested shape가 맞지 않으면 로컬 export 상태를 갱신하지 않고 `502 UPSTREAM_LAB_ERROR`를 반환한다.

Status Code:
- `200`: export 취소 요청 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 또는 export job 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 또는 해당 시각화에 매핑된 export job 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/download

설명:
시각화 export artifact 파일 또는 zip을 다운로드한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID
- `exportJobId` (`string`, required): Trame export job ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:
- JSON 본문이 아니라 파일 바이너리 응답으로 반환한다.
- 응답 `Content-Type` 은 업스트림 시각화 서버가 반환한 값을 그대로 사용한다.
- `Content-Disposition` 파일명은 `exportJobId` 값을 사용한다.

Response Fields:
- 바이너리 응답이므로 JSON 필드 없음

현재 구현 규칙:
- 먼저 `visualizationId` 접근 권한과 `visualization_exports`의 `(visualizationId, exportJobId)` exact mapping을 검증한다. 매핑이 없으면 upstream을 호출하지 않고 `404 NOT_FOUND`를 반환한다.
- 검증된 manifest를 먼저 조회한다. `files`가 비어 있으면 다운로드 Gateway를 호출하지 않고 `404 NOT_FOUND`를 반환한다.
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/exports/{job_id}/download` 다.
- artifact가 하나이면 응답이 비어 있지 않고 manifest의 `media_type`, `size_bytes`, optional `sha256`와 정확히 일치해야 한다. artifact가 여러 개이면 비어 있지 않은 `application/zip` 또는 `application/x-zip-compressed` 응답만 허용한다.
- 빈 body나 잘못된 Content-Type, 크기 또는 checksum 불일치는 `502 UPSTREAM_LAB_ERROR`로 거부한다. manifest가 다른 media type을 선언했는데 JSON/HTML 오류 문서가 반환된 경우도 포함한다. 검증을 통과한 파일 바이트와 원본 Content-Type만 변환 없이 반환하며, manifest가 `application/json`을 선언한 정상 JSON artifact는 허용한다.

Status Code:
- `200`: 파일 다운로드 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화, export job, 또는 artifact 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화, 해당 시각화에 매핑된 export job, 또는 artifact 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## GET /api/v1/visualizations/{visualizationId}/exports/{exportJobId}/files/{relativePath}

설명:
시각화 export manifest의 개별 artifact 파일을 다운로드한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID
- `exportJobId` (`string`, required): Trame export job ID
- `relativePath` (`string`, required): manifest `files[].relative_path` 값

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:
- JSON 본문이 아니라 파일 바이너리 응답으로 반환한다.
- 응답 `Content-Type` 은 업스트림 시각화 서버가 반환한 값을 그대로 사용한다.
- `Content-Disposition` 파일명은 `relativePath` 마지막 path segment 값을 사용한다.

Response Fields:
- 바이너리 응답이므로 JSON 필드 없음

현재 구현 규칙:
- 먼저 `visualizationId` 접근 권한과 `visualization_exports`의 `(visualizationId, exportJobId)` exact mapping을 검증한다. 매핑이 없으면 upstream을 호출하지 않고 `404 NOT_FOUND`를 반환한다.
- `relativePath`는 traversal이 없는 안전한 상대 경로여야 하며, 같은 export job의 검증된 manifest `files[].relative_path` 항목과 정확히 일치해야 한다. manifest에 없는 경로는 파일 Gateway를 호출하지 않고 `404 NOT_FOUND`를 반환한다.
- 업스트림 경로는 Lab Gateway `/api/v1/trame/api/v1/exports/{job_id}/files/{relative_path}` 다.
- 위 검증을 통과한 `relativePath`의 각 URL path segment를 안전하게 quote한 뒤 Gateway에 전달한다.
- 다운로드 응답은 비어 있지 않아야 하고 선택한 manifest 항목의 `media_type`, `size_bytes`, optional `sha256`와 정확히 일치해야 한다. manifest와 불일치하는 JSON/HTML 오류 문서나 다른 metadata 불일치는 `502 UPSTREAM_LAB_ERROR`로 거부한다.

Status Code:
- `200`: 파일 다운로드 성공
- `400`: 잘못된 relative path
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화, export job, 또는 artifact 없음
- `502`: Trame Gateway 요청 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화, 해당 시각화에 매핑된 export job, 또는 artifact 없음
- `UPSTREAM_LAB_ERROR`: Trame Gateway 요청 실패

## WS /api/v1/visualizations/{visualizationId}/ws

설명:
시각화 WebSocket 연결을 업스트림 시각화 WebSocket으로 프록시한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- `accessToken` (`string`, optional): 브라우저 WebSocket 클라이언트에서 `Authorization` 헤더를 보낼 수 없을 때 사용할 JWT access token

Request Body:
- 없음

현재 구현 규칙:
- `Authorization: Bearer {accessToken}` 헤더 또는 `accessToken` 쿼리로 먼저 인증한다.
- WebSocket은 HTTP 응답 헤더로 access token을 갱신하지 않는다. JWT가 만료되면 클라이언트가 `/auth/refresh` 로 새 access token을 받은 뒤 재연결해야 한다.
- 인증된 사용자 기준으로 해당 시각화 리소스 접근 권한을 먼저 검증한다.
- 인증과 권한 검증이 끝난 뒤 연결을 수락하고, 저장된 `trame_session_id`로 서버 내부 upstream WebSocket 경로를 구성해 연결을 시도한다.
- 시각화 WebSocket 로그와 업스트림 컨텍스트의 `simulationId` 는 결과에 연결된 실행 작업의 `labJobId` 를 사용한다.
- 업스트림 시각화 WebSocket 연결에는 Trame REST 호출과 동일한 API Key, Cloudflare Access, 브라우저 호환 헤더 묶음을 전달한다.
- 브라우저에는 API 서버의 `/api/v1/visualizations/{visualizationId}/ws`만 노출한다. 내부 upstream `/trame-app/{trameSessionId}` URL과 `trame_session_id`는 response, 로그, 클라이언트 저장소에 노출하지 않는다.
- 브라우저와 업스트림 사이 메시지를 양방향으로 그대로 릴레이한다.
- 업스트림 연결이 불가능하면 close code `1013` 으로 종료한다.

Response Messages:
- 별도 애플리케이션 DTO나 JSON envelope를 만들지 않는다.
- 클라이언트와 업스트림 사이의 text frame과 binary frame을 같은 frame 종류로 양방향 전달한다.
- 내부 upstream URL과 `trame_session_id`는 릴레이 연결 정보나 애플리케이션 메시지로 추가하지 않는다.

Status Code:
- `101`: 인증·접근 권한·시각화 세션 검증을 통과해 WebSocket handshake를 수락하고 프록시를 시작함
- close code `1008`: 인증, 접근 권한, 시각화 리소스 또는 세션 사전 검증 실패
- close code `1013`: handshake 수락 후 업스트림 URL이 없거나 업스트림 연결·relay에 실패함

Error:
- 별도 애플리케이션 에러 JSON 응답 없음

## GET /api/v1/cms/pages

설명:
MySQL에 저장된 홈페이지 문구와 페이지 JSON 콘텐츠 목록을 공개 조회한다. 인증이 없어도 호출할 수 있다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "pageKey": "home",
      "content": {
        "title": "PFM Lab"
      },
      "updatedAt": "2026-06-29T12:00:00+09:00"
    }
  ]
}
```

Response Fields:
- `items[].pageKey`: 페이지 식별 키
- `items[].content`: 페이지 콘텐츠 JSON. 파일은 Supabase Storage URL이 아니라 MySQL `cms_assets.id` 값을 참조한다.
- `items[].updatedAt`: 페이지 콘텐츠 수정 시각

Status Code:
- `200`: 조회 성공

Error:
- 없음

## GET /api/v1/cms/pages/{pageKey}

설명:
MySQL에 저장된 홈페이지 문구와 페이지 JSON 콘텐츠를 `pageKey` 기준으로 공개 조회한다.

Request Path:
- `pageKey` (`string`, required): 페이지 키. 예: `home`, `introduction`, `professor`, `research-casting`, `research-films`, `research-biodegradable`

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "pageKey": "home",
  "content": {
    "title": "PFM Lab"
  },
  "updatedAt": "2026-06-29T12:00:00+09:00"
}
```

Response Fields:
- `pageKey`: 페이지 식별 키
- `content`: 페이지 콘텐츠 JSON. 파일은 Supabase Storage URL이 아니라 MySQL `cms_assets.id` 값을 참조한다.
- `updatedAt`: 페이지 콘텐츠 수정 시각

Status Code:
- `200`: 조회 성공
- `404`: pageKey에 해당하는 페이지 없음

Error:
- `NOT_FOUND`: 페이지 콘텐츠 없음

## PATCH /api/v1/admin/cms/pages/{pageKey}

설명:
관리자 권한으로 MySQL 페이지 콘텐츠를 수정한다. 기존 `users` 계정 중 `role=admin` 인 사용자만 호출할 수 있다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- `pageKey` (`string`, required): 수정할 페이지 키

Request Query:
- 없음

Request Body:
- `content` (`object`, required): 새 페이지 콘텐츠 JSON 전체. Supabase Storage URL은 금지되며 파일은 `cms_assets.id` 값으로 참조한다.

Request Example:

```json
{
  "content": {
    "title": "PFM Lab",
    "hero": {
      "headline": "Computational Materials Research"
    }
  }
}
```

Response `200 OK`:

```json
{
  "pageKey": "home",
  "content": {
    "title": "PFM Lab"
  },
  "updatedAt": "2026-06-29T12:00:00+09:00"
}
```

Response Fields:
- `pageKey`: 수정된 페이지 키
- `content`: 저장된 페이지 콘텐츠 JSON
- `updatedAt`: 수정 시각

Status Code:
- `200`: 수정 성공
- `400`: Supabase Storage URL 포함, asset ID 필드 형식 오류, 존재하지 않는 asset ID 또는 요청 필드 검증 실패
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 페이지 없음
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: 요청 필드 검증 실패. 존재하지 않는 asset ID는 `details.missingAssetIds`에 누락 ID 목록을 반환한다.
- `SUPABASE_STORAGE_URL_FORBIDDEN`: 페이지 콘텐츠에 Supabase Storage URL 포함
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 페이지 콘텐츠 없음

## GET /api/v1/cms/assets/{assetId}

설명:
MySQL `cms_assets` 테이블에 저장된 CMS 파일 자산 메타데이터를 공개 조회한다.

Request Path:
- `assetId` (`integer`, required): CMS 파일 자산 ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "assetId": 1,
  "assetUuid": "550e8400-e29b-41d4-a716-446655440000",
  "sourceRelativePath": "member-photos/public/member-photos/profile.jpg",
  "fileName": "profile.jpg",
  "contentType": "image/jpeg",
  "sizeBytes": 12345,
  "checksumSha256": "sha256hex",
  "contentPath": "/api/v1/cms/assets/1/content",
  "createdAt": "2026-06-29T12:00:00+09:00",
  "updatedAt": "2026-06-29T12:00:00+09:00"
}
```

Response Fields:
- `assetId`: CMS 파일 자산 ID
- `assetUuid`: 파일 자산 UUID
- `sourceRelativePath`: 참조 스토리지 루트 기준 원본 상대 경로
- `fileName`: 파일명
- `contentType`: MIME 타입
- `sizeBytes`: 파일 크기
- `checksumSha256`: 파일 본문 SHA-256 체크섬
- `contentPath`: 파일 바이너리 본문 조회 경로
- `createdAt`: 생성 시각
- `updatedAt`: 수정 시각

Status Code:
- `200`: 조회 성공
- `404`: 파일 자산 없음

Error:
- `NOT_FOUND`: CMS 파일 자산 없음

## GET /api/v1/cms/assets/{assetId}/content

설명:
MySQL `cms_assets.content_data`에 저장된 파일 바이너리 본문을 반환한다. Supabase Storage URL로 리다이렉트하지 않는다. 이미지 파일도 UTF-8 문자열로 디코딩하지 않고 저장된 bytes를 그대로 반환한다.

Request Path:
- `assetId` (`integer`, required): CMS 파일 자산 ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:
- `Content-Type`: 저장된 `contentType`
- `Content-Disposition`: `inline; filename="{asciiFallback}"; filename*=UTF-8''{percentEncodedUtf8FileName}` 형식. `filename`은 ASCII fallback이고, 원본 파일명은 UTF-8 percent-encoding 된 `filename*`에 포함된다.
- `X-CMS-Asset-Id`: 조회한 CMS 파일 자산 ID
- Body: 저장된 파일 바이너리

Status Code:
- `200`: 조회 성공
- `404`: 파일 자산 없음

Error:
- `NOT_FOUND`: CMS 파일 자산 없음

## GET /api/v1/cms/{resourceName}

설명:
MySQL CMS 게시물성 리소스 목록을 공개 조회한다. 조회는 일반 사용자와 비로그인 사용자 모두 가능하다.

Request Path:
- `resourceName` (`string`, required): CMS 리소스 이름. 값: `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups`

Request Query:
- `active` (`boolean`, optional, default `false`): `popups`에서 활성 팝업만 조회할 때 사용한다. 다른 리소스에서는 무시된다.
- `page` (`integer`, optional, default `1`): 페이지 번호
- `size` (`integer`, optional, default `20`, max `100`): 페이지 크기

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "resource": "notices",
      "id": 1,
      "data": {
        "title": "Notice",
        "content": "<p>body</p>",
        "author": "Administrator",
        "views": 0,
        "attachment_asset_ids": [1],
        "image_asset_ids": [2, 3],
        "is_pinned": false,
        "title_ko": "공지",
        "content_ko": "<p>본문</p>"
      },
      "createdAt": "2026-06-29T12:00:00+09:00"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

Response Fields:
- `items[].resource`: 조회한 CMS 리소스 이름
- `items[].id`: 콘텐츠 ID
- `items[].data`: 리소스별 MySQL CMS 컬럼 데이터. `id`, `created_at`은 바깥 필드로 분리한다.
- `items[].createdAt`: 원본 `created_at`
- `page`: 현재 페이지 번호
- `size`: 페이지 크기
- `total`: 조건에 맞는 전체 개수

리소스별 `data` 필드:
- `notices`: `title`, `content`, `author`, `views`, `attachment_asset_ids`, `image_asset_ids`, `is_pinned`, `title_ko`, `content_ko`
- `gallery`: `title`, `content`, `author`, `thumbnail_asset_id`, `image_asset_ids`, `title_ko`, `content_ko`
- `publications`: `image_asset_id`, `image_asset_ids`, `year`, `title`, `authors`, `journal`, `abstract`, `doi_link`, `is_featured`
- `projects`: `title`, `thumbnail_asset_id`, `image_asset_ids`, `description`, `status`, `pi`, `funding_agency`, `duration`, `objectives`, `collaborators`, `page_key`
- `members`: `name`, `position`, `year`, `research_focus`, `email`, `image_asset_id`, `image_asset_ids`, `education`, `awards`, `display_order`
- `alumni`: `name`, `degree`, `thesis`, `current_position`, `achievements`, `graduation_year`, `image_asset_ids`
- `popups`: `title`, `content`, `image_asset_id`, `image_asset_ids`, `link_url`, `is_active`, `styles`

파일 자산 필드 규칙:
- `*_asset_id`: 대표 이미지/썸네일처럼 단일 파일을 가리키는 양의 정수 ID 또는 `null`
- `*_asset_ids`: 여러 이미지/첨부 파일을 가리키는 양의 정수 ID 배열 또는 `null`
- 배열 내부 값은 모두 양의 정수여야 하며 문자열, 0, 음수, `null` 항목은 `400 VALIDATION_ERROR`
- 저장 요청에 포함된 asset ID는 실제 `cms_assets.id`로 존재해야 한다. 존재하지 않는 asset ID는 `400 VALIDATION_ERROR`이며 `details.missingAssetIds`에 누락 ID 목록을 담는다.
- JSON 배열 참조는 MySQL FK로 강제되지 않으므로, API 서버가 저장 전 애플리케이션 검증으로 존재 여부를 확인한다. 클라이언트는 먼저 `/api/v1/admin/cms/assets/uploads`, `/api/v1/admin/cms/assets` 또는 `/api/v1/admin/cms/assets/batch`로 파일 자산을 만든 뒤 반환된 `assetId`를 저장해야 한다.

Status Code:
- `200`: 조회 성공
- `404`: 지원하지 않는 CMS 리소스
- `422`: 쿼리 파라미터 형식 오류

Error:
- `NOT_FOUND`: 지원하지 않는 CMS 리소스
- `SUPABASE_STORAGE_URL_FORBIDDEN`: 저장 데이터에 Supabase Storage URL이 남아 있어 응답 차단

## GET /api/v1/cms/{resourceName}/{contentId}

설명:
MySQL CMS 게시물성 리소스를 정수 ID 기준으로 공개 조회한다.

Request Path:
- `resourceName` (`string`, required): CMS 리소스 이름
- `contentId` (`integer`, required): 콘텐츠 ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "resource": "members",
  "id": 1,
  "data": {
    "name": "홍길동",
    "position": "M.S. Student",
    "image_asset_id": 1,
    "image_asset_ids": [1, 2, 3]
  },
  "createdAt": "2026-06-29T12:00:00+09:00"
}
```

Response Fields:
- `resource`: 조회한 CMS 리소스 이름
- `id`: 콘텐츠 ID
- `data`: 리소스별 MySQL CMS 컬럼 데이터
- `createdAt`: 원본 `created_at`

Status Code:
- `200`: 조회 성공
- `404`: 지원하지 않는 리소스 또는 콘텐츠 없음
- `422`: path 파라미터 형식 오류

Error:
- `NOT_FOUND`: 지원하지 않는 리소스 또는 콘텐츠 없음
- `SUPABASE_STORAGE_URL_FORBIDDEN`: 저장 데이터에 Supabase Storage URL이 남아 있어 응답 차단

## GET /api/v1/admin/cms/assets

설명:
관리자 권한으로 MySQL `cms_assets` 테이블에 저장된 CMS 파일 자산 목록을 조회한다. 응답은 `sourceRelativePath`를 포함하므로 프론트엔드는 이 값을 기준으로 폴더 트리와 파일 목록을 구성한다. 목록 조회는 파일 바이너리 본문(`content_data`)을 반환하지 않는다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- 없음

Request Query:
- `page` (`integer`, optional, default `1`): 페이지 번호. 1 이상이어야 한다.
- `size` (`integer`, optional, default `100`): 페이지 크기. 1 이상 500 이하이어야 한다.
- `search` (`string`, optional): 파일명 또는 원본 상대 경로 검색어
- `path` (`string`, optional): 특정 논리 폴더 하위만 조회할 상대 경로. 절대 경로, `..`, 빈 path segment는 금지된다.
- `contentTypePrefix` (`string`, optional): MIME prefix. 예: `image/`, `video/`

Request Example:

```http
GET /api/v1/admin/cms/assets?page=1&size=100&path=members&contentTypePrefix=image/
Authorization: Bearer {accessToken}
```

Response `200 OK`:

```json
{
  "items": [
    {
      "assetId": 1,
      "assetUuid": "550e8400-e29b-41d4-a716-446655440000",
      "sourceRelativePath": "members/profile.png",
      "fileName": "profile.png",
      "contentType": "image/png",
      "sizeBytes": 12345,
      "checksumSha256": "sha256hex",
      "contentPath": "/api/v1/cms/assets/1/content",
      "createdAt": "2026-07-06T12:00:00+09:00",
      "updatedAt": "2026-07-06T12:00:00+09:00"
    }
  ],
  "page": 1,
  "size": 100,
  "total": 1
}
```

Response Fields:
- `items`: CMS 파일 자산 목록
- `items[].assetId`: CMS 파일 자산 ID
- `items[].assetUuid`: 파일 자산 UUID
- `items[].sourceRelativePath`: 논리적 원본 상대 경로
- `items[].fileName`: 파일명
- `items[].contentType`: MIME 타입
- `items[].sizeBytes`: 파일 크기
- `items[].checksumSha256`: 파일 본문 SHA-256 체크섬
- `items[].contentPath`: 파일 바이너리 본문 조회 경로
- `items[].createdAt`: 생성 시각
- `items[].updatedAt`: 수정 시각
- `page`: 현재 페이지 번호
- `size`: 요청 페이지 크기
- `total`: 조건에 맞는 전체 파일 자산 수

Status Code:
- `200`: 조회 성공
- `400`: 잘못된 `path` query
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `422`: query 파라미터 형식 오류

Error:
- `VALIDATION_ERROR`: 잘못된 `path` query
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음

## POST /api/v1/admin/cms/assets/uploads

설명:
관리자 권한으로 브라우저 multipart 파일을 업로드해 MySQL `cms_assets`로 저장한다. 업로드 파일 본문은 UTF-8 문자열로 변환하지 않고 bytes 그대로 저장한다. `sourceRelativePath`를 생략하면 서버가 `uploads/{assetUuid}/{fileName}` 형식의 논리적 원본 상대 경로를 생성한다. 동일 `sourceRelativePath`가 이미 존재하면 기존 `assetId`와 `assetUuid`를 유지하고 본문과 메타데이터를 갱신한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token
- `Content-Type: multipart/form-data` (`string`, required): multipart 업로드 요청

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `file` (`binary`, required): 업로드할 이미지 또는 첨부 파일. 빈 파일은 허용하지 않는다.
- `sourceRelativePath` (`string`, optional): 업로드 파일의 논리적 원본 상대 경로. 절대 경로와 `..` 경로는 금지된다. 생략하면 자동 생성된다.
- `contentType` (`string`, optional): MIME 타입 override. 생략하면 multipart 파일의 content type 또는 파일명 확장자로 추론한다.

Request Example:

```http
POST /api/v1/admin/cms/assets/uploads
Authorization: Bearer {accessToken}
Content-Type: multipart/form-data

file=@profile.jpg
sourceRelativePath=member-photos/profile.jpg
contentType=image/jpeg
```

Response `201 Created`:

```json
{
  "assetId": 1,
  "assetUuid": "550e8400-e29b-41d4-a716-446655440000",
  "sourceRelativePath": "member-photos/profile.jpg",
  "fileName": "profile.jpg",
  "contentType": "image/jpeg",
  "sizeBytes": 12345,
  "checksumSha256": "sha256hex",
  "contentPath": "/api/v1/cms/assets/1/content",
  "createdAt": "2026-06-29T12:00:00+09:00",
  "updatedAt": "2026-06-29T12:00:00+09:00"
}
```

Response Fields:
- `assetId`: CMS 파일 자산 ID
- `assetUuid`: 파일 자산 UUID
- `sourceRelativePath`: 논리적 원본 상대 경로
- `fileName`: 경로 정보가 제거된 업로드 파일명
- `contentType`: MIME 타입
- `sizeBytes`: 파일 크기
- `checksumSha256`: 파일 본문 SHA-256 체크섬
- `contentPath`: 파일 바이너리 본문 조회 경로
- `createdAt`: 생성 시각
- `updatedAt`: 수정 시각

Status Code:
- `201`: 업로드 성공
- `400`: 빈 파일, 잘못된 파일명, 잘못된 상대 경로
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `413`: 업로드 파일 크기 초과. 기본 제한은 `PFM_CMS_UPLOAD_MAX_SIZE_BYTES` 또는 10MB다.
- `422`: multipart 요청 형식 오류

Error:
- `VALIDATION_ERROR`: 빈 파일, 잘못된 파일명 또는 잘못된 상대 경로
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `PAYLOAD_TOO_LARGE`: 업로드 파일 크기 초과

## POST /api/v1/admin/cms/assets

설명:
관리자 권한으로 참조 스토리지 루트(`PFM_CMS_REFERENCE_STORAGE_ROOT`, 기본 `.codex/ref_docs/수퍼베이스계정통합/supabase-export/storage`) 하위 파일을 MySQL `cms_assets`로 가져온다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `sourceRelativePath` (`string`, required): 참조 스토리지 루트 기준 상대 파일 경로. 절대 경로와 `..` 경로는 금지된다.
- `contentType` (`string`, optional): MIME 타입. 생략하면 파일 확장자로 추론한다.

Request Example:

```json
{
  "sourceRelativePath": "member-photos/public/member-photos/profile.jpg"
}
```

Response `201 Created`:

```json
{
  "assetId": 1,
  "assetUuid": "550e8400-e29b-41d4-a716-446655440000",
  "sourceRelativePath": "member-photos/public/member-photos/profile.jpg",
  "fileName": "profile.jpg",
  "contentType": "image/jpeg",
  "sizeBytes": 12345,
  "checksumSha256": "sha256hex",
  "contentPath": "/api/v1/cms/assets/1/content",
  "createdAt": "2026-06-29T12:00:00+09:00",
  "updatedAt": "2026-06-29T12:00:00+09:00"
}
```

Status Code:
- `201`: 가져오기 성공
- `400`: 잘못된 상대 경로
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 참조 파일 없음
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: 잘못된 상대 경로
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 참조 파일 없음

## POST /api/v1/admin/cms/assets/batch

설명:
관리자 권한으로 여러 참조 스토리지 파일을 MySQL `cms_assets`로 가져온다. 각 항목은 단건 가져오기와 동일한 검증을 적용하며, 응답 순서는 요청 `items` 순서를 따른다. 동일 `sourceRelativePath`가 이미 존재하면 기존 `assetId`와 `assetUuid`를 유지하고 본문과 메타데이터를 갱신한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `items` (`array`, required, 1~100개): 가져올 파일 목록
  - `items[].sourceRelativePath` (`string`, required): 참조 스토리지 루트 기준 상대 파일 경로. 절대 경로와 `..` 경로는 금지된다.
  - `items[].contentType` (`string`, optional): MIME 타입. 생략하면 파일 확장자로 추론한다.

Request Example:

```json
{
  "items": [
    {
      "sourceRelativePath": "member-photos/public/member-photos/profile-a.png"
    },
    {
      "sourceRelativePath": "member-photos/public/member-photos/profile-b.jpg"
    }
  ]
}
```

Response `201 Created`:

```json
{
  "items": [
    {
      "assetId": 1,
      "assetUuid": "550e8400-e29b-41d4-a716-446655440000",
      "sourceRelativePath": "member-photos/public/member-photos/profile-a.png",
      "fileName": "profile-a.png",
      "contentType": "image/png",
      "sizeBytes": 12345,
      "checksumSha256": "sha256hex",
      "contentPath": "/api/v1/cms/assets/1/content",
      "createdAt": "2026-06-29T12:00:00+09:00",
      "updatedAt": "2026-06-29T12:00:00+09:00"
    }
  ]
}
```

Status Code:
- `201`: 가져오기 성공
- `400`: 잘못된 상대 경로
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 참조 파일 없음
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: 잘못된 상대 경로 또는 `items` 개수 오류
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 참조 파일 없음

## PATCH /api/v1/admin/cms/assets/{assetId}

설명:
관리자 권한으로 CMS 파일 자산의 파일명 또는 논리적 원본 상대 경로를 수정한다. 파일 바이너리 본문과 체크섬은 변경하지 않는다. DB 테이블 변경 없이 기존 `cms_assets.file_name`, `cms_assets.source_relative_path`, `cms_assets.updated_at`만 갱신한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- `assetId` (`integer`, required): 수정할 CMS 파일 자산 ID

Request Query:
- 없음

Request Body:
- `fileName` (`string`, optional): 변경할 파일명. 경로 문자는 제거되며 빈 파일명, `.`, `..`, 255자 초과 파일명은 거부된다.
- `sourceRelativePath` (`string`, optional): 변경할 논리적 원본 상대 경로. 절대 경로, `..`, 빈 path segment는 금지된다.

검증:
- `fileName` 또는 `sourceRelativePath` 중 하나 이상 필요하다.
- `fileName`만 보내면 기존 `sourceRelativePath`의 마지막 파일명 segment도 함께 변경한다.
- `sourceRelativePath`만 보내면 `fileName`은 새 `sourceRelativePath`의 마지막 segment로 변경한다.
- 다른 asset이 같은 `sourceRelativePath`를 사용 중이면 `409 CONFLICT`를 반환한다.

Request Example:

```json
{
  "fileName": "profile-renamed.png",
  "sourceRelativePath": "members/2026/profile-renamed.png"
}
```

Response `200 OK`:

```json
{
  "assetId": 1,
  "assetUuid": "550e8400-e29b-41d4-a716-446655440000",
  "sourceRelativePath": "members/2026/profile-renamed.png",
  "fileName": "profile-renamed.png",
  "contentType": "image/png",
  "sizeBytes": 12345,
  "checksumSha256": "sha256hex",
  "contentPath": "/api/v1/cms/assets/1/content",
  "createdAt": "2026-07-06T12:00:00+09:00",
  "updatedAt": "2026-07-06T12:05:00+09:00"
}
```

Status Code:
- `200`: 수정 성공
- `400`: 수정 필드 누락, 잘못된 파일명, 잘못된 상대 경로
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: CMS 파일 자산 없음
- `409`: 동일한 `sourceRelativePath`를 다른 asset이 사용 중
- `422`: 요청 본문 또는 path 파라미터 형식 오류

Error:
- `VALIDATION_ERROR`: 수정 필드 누락, 잘못된 파일명 또는 잘못된 상대 경로
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: CMS 파일 자산 없음
- `CONFLICT`: 동일한 `sourceRelativePath` 충돌

## DELETE /api/v1/admin/cms/assets/{assetId}

설명:
관리자 권한으로 CMS 파일 자산을 삭제한다. CMS 콘텐츠 또는 페이지가 해당 `assetId`를 참조 중이면 삭제하지 않고 `409 CONFLICT`를 반환한다. 삭제는 soft delete가 아니라 `cms_assets` 행과 저장된 바이너리 본문을 제거하는 hard delete다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- `assetId` (`integer`, required): 삭제할 CMS 파일 자산 ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "assetId": 1,
  "deleted": true
}
```

Response Fields:
- `assetId`: 삭제 요청한 CMS 파일 자산 ID
- `deleted`: 삭제 여부

Status Code:
- `200`: 삭제 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: CMS 파일 자산 없음
- `409`: CMS 콘텐츠 또는 페이지에서 해당 파일 자산을 참조 중
- `422`: path 파라미터 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: CMS 파일 자산 없음
- `CONFLICT`: 참조 중인 CMS 파일 자산 삭제 시도

## POST /api/v1/admin/cms/{resourceName}

설명:
관리자 권한으로 MySQL CMS 게시물성 리소스를 생성한다. 파일은 먼저 `/api/v1/admin/cms/assets/uploads`, `/api/v1/admin/cms/assets` 또는 `/api/v1/admin/cms/assets/batch`로 만든 뒤 asset ID로 연결한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- `resourceName` (`string`, required): CMS 리소스 이름. `pages`는 이 API 대상이 아니며 `PATCH /api/v1/admin/cms/pages/{pageKey}`로 수정한다.

Request Query:
- 없음

Request Body:
- `data` (`object`, required): 생성할 컬럼 값. 허용 필드는 공개 목록 조회의 리소스별 `data` 필드와 같다. Supabase Storage URL은 금지된다.

Request Example:

```json
{
  "data": {
    "title": "New notice",
    "content": "<p>body</p>",
    "author": "Administrator",
    "attachment_asset_ids": [1],
    "image_asset_ids": [2, 3]
  }
}
```

생성 필수 필드:
- `publications`: `year`, `title`, `authors`
- `projects`: `title`
- `members`: `name`
- `alumni`: `name`
- `popups`: `title`
- `notices`, `gallery`: 필수 사용자 입력 필드 없음. 단, `data` 객체는 비어 있을 수 없다.

Response `201 Created`:

```json
{
  "resource": "notices",
  "id": 1,
  "data": {
    "title": "New notice"
  },
  "createdAt": "2026-06-29T12:00:00+09:00"
}
```

Response Fields:
- `resource`: 생성한 CMS 리소스 이름
- `id`: 생성된 콘텐츠 ID
- `data`: 저장된 컬럼 데이터
- `createdAt`: 생성 시각

Status Code:
- `201`: 생성 성공
- `400`: 빈 data, 허용되지 않은 필드, 필수 필드 누락, Supabase Storage URL 포함, asset ID 필드 형식 오류, 존재하지 않는 asset ID
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 지원하지 않는 CMS 리소스
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: 요청 필드 검증 실패. 존재하지 않는 asset ID는 `details.missingAssetIds`에 누락 ID 목록을 반환한다.
- `SUPABASE_STORAGE_URL_FORBIDDEN`: 요청 데이터에 Supabase Storage URL 포함
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 지원하지 않는 리소스

## PATCH /api/v1/admin/cms/{resourceName}/{contentId}

설명:
관리자 권한으로 MySQL CMS 게시물성 리소스를 부분 수정한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- `resourceName` (`string`, required): CMS 리소스 이름
- `contentId` (`integer`, required): 수정할 콘텐츠 ID

Request Query:
- 없음

Request Body:
- `data` (`object`, required): 수정할 컬럼 값. 허용 필드는 공개 목록 조회의 리소스별 `data` 필드와 같다. Supabase Storage URL은 금지된다.

Response `200 OK`:

```json
{
  "resource": "members",
  "id": 1,
  "data": {
    "name": "홍길동",
    "image_asset_id": 2,
    "image_asset_ids": [2, 3, 4]
  },
  "createdAt": "2026-06-29T12:00:00+09:00"
}
```

Response Fields:
- `resource`: 수정한 CMS 리소스 이름
- `id`: 콘텐츠 ID
- `data`: 수정 후 전체 컬럼 데이터
- `createdAt`: 원본 생성 시각

Status Code:
- `200`: 수정 성공
- `400`: 빈 data, 허용되지 않은 필드, Supabase Storage URL 포함, asset ID 필드 형식 오류, 존재하지 않는 asset ID
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 지원하지 않는 리소스 또는 콘텐츠 없음
- `422`: 요청 본문 또는 path 파라미터 형식 오류

Error:
- `VALIDATION_ERROR`: 요청 필드 검증 실패. 존재하지 않는 asset ID는 `details.missingAssetIds`에 누락 ID 목록을 반환한다.
- `SUPABASE_STORAGE_URL_FORBIDDEN`: 요청 데이터에 Supabase Storage URL 포함
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 지원하지 않는 리소스 또는 콘텐츠 없음

## DELETE /api/v1/admin/cms/{resourceName}/{contentId}

설명:
관리자 권한으로 MySQL CMS 게시물성 리소스를 삭제한다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): JWT access token

Request Path:
- `resourceName` (`string`, required): CMS 리소스 이름
- `contentId` (`integer`, required): 삭제할 콘텐츠 ID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "resource": "gallery",
  "id": 1,
  "deleted": true
}
```

Response Fields:
- `resource`: 삭제한 CMS 리소스 이름
- `id`: 삭제한 콘텐츠 ID
- `deleted`: 삭제 여부

Status Code:
- `200`: 삭제 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 지원하지 않는 리소스 또는 콘텐츠 없음
- `422`: path 파라미터 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 지원하지 않는 리소스 또는 콘텐츠 없음

## GET /health

설명:
인증 없이 컨테이너 liveness 확인에 사용할 API 서버 최소 상태를 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "status": "ok",
  "services": {
    "api": "up"
  },
  "timestamp": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `status`: API 서버 liveness 상태, 정상 응답이면 `ok`
- `services.api`: API 서버 프로세스 상태, 정상 응답이면 `up`
- `timestamp`: 응답 생성 시각

Status Code:
- `200`: 조회 성공

Error:
- 없음

## GET /api/v1/system/health

설명:
인증 후 관리자 권한이 필요한 시스템 헬스 상태를 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "status": "degraded",
  "services": {
    "api": "up",
    "ai": "down",
    "lab": "down",
    "storage": "up"
  },
  "timestamp": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `status`: 전체 상태 요약, 현재 고정값 `degraded`
- `services.api`: API 서버 상태, 현재 `up`
- `services.ai`: AI 연동 상태, 현재 `down`
- `services.lab`: Lab 연동 상태, 현재 `down`
- `services.storage`: 저장소 상태, 현재 `up`
- `timestamp`: 응답 생성 시각

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음

## GET /api/v1/system/ready

설명:
인증 후 관리자 권한이 필요한 시스템 준비 상태를 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "ready": false,
  "services": {
    "ai": false,
    "lab": false,
    "storage": true
  }
}
```

Response Fields:
- `ready`: 전체 준비 여부, 현재 `false`
- `services.ai`: AI 연동 준비 여부, 현재 `false`
- `services.lab`: Lab 연동 준비 여부, 현재 `false`
- `services.storage`: 저장소 준비 여부, 현재 `true`

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음

## PATCH /api/v1/admin/account-requests/{requestId}

설명:
관리자가 계정 요청을 승인 또는 거절한다.

Request Path:
- `requestId` (`string`, required): 계정 요청 UUID

Request Query:
- 없음

Request Body:
- `action` (`string`, required): `approve` 또는 `reject`
- `role` (`string`, optional): 승인 시 생성할 역할, `user`, `admin`, `kmu_cmsl` 중 하나, 비어 있으면 `user`
- `reason` (`string`, optional): 거절 사유

Response `200 OK`:

```json
{
  "requestId": "uuid",
  "status": "approved",
  "reviewedAt": "2026-04-02T00:00:00Z",
  "reviewedBy": "admin-account-uuid",
  "createdUserId": "created-account-uuid"
}
```

Response Fields:
- `requestId`: 계정 요청 UUID
- `status`: 처리 후 상태
- `reviewedAt`: 검토 완료 시각
- `reviewedBy`: 검토 관리자 계정 UUID
- `createdUserId`: 승인 시 생성된 사용자 계정 UUID, 거절이면 `null`

Status Code:
- `200`: 처리 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 계정 요청 없음
- `409`: 이미 처리된 요청
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 계정 요청 없음
- `CONFLICT`: 이미 처리된 요청

## GET /api/v1/admin/users

설명:
관리자가 전체 사용자 목록을 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "userId": "account-uuid",
      "loginId": "hong-user",
      "email": "hong@example.com",
      "emailVerified": true,
      "emailVerifiedAt": "2026-06-22T01:03:00Z",
      "name": "홍길동",
      "organization": "Kookmin University",
      "role": "user",
      "status": "active",
      "createdAt": "2026-04-01T00:00:00Z"
    }
  ]
}
```

Response Fields:
- `items[].userId`: 사용자 계정 UUID
- `items[].loginId`: 로그인 아이디
- `items[].email`: 인증된 이메일 주소. 이메일 인증 전이면 `null`
- `items[].emailVerified`: 이메일 인증 완료 여부
- `items[].emailVerifiedAt`: 이메일 인증 완료 시각. 이메일 인증 전이면 `null`
- `items[].name`: 사용자 이름
- `items[].organization`: 소속 기관
- `items[].role`: 사용자 역할. 값은 `user`, `admin`, `kmu_cmsl` 중 하나다.
- `items[].status`: 사용자 상태
- `items[].createdAt`: 계정 생성 시각

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음

## PATCH /api/v1/admin/users/{userId}

설명:
관리자가 사용자 역할 또는 상태를 수정한다.

Request Path:
- `userId` (`string`, required): 사용자 계정 UUID

Request Query:
- 없음

Request Body:
- `status` (`string`, optional): `active` 또는 `inactive`
- `role` (`string`, optional): `user`, `admin`, `kmu_cmsl` 중 하나

현재 구현 규칙:
- `status` 와 `role` 중 하나 이상은 반드시 필요하다.

Response `200 OK`:

```json
{
  "userId": "account-uuid",
  "role": "admin",
  "status": "active",
  "updatedAt": "2026-04-02T00:00:00Z"
}
```

Response Fields:
- `userId`: 사용자 계정 UUID
- `role`: 수정 후 역할. 값은 `user`, `admin`, `kmu_cmsl` 중 하나다.
- `status`: 수정 후 상태
- `updatedAt`: 수정 시각

Status Code:
- `200`: 수정 성공
- `400`: 수정할 값이 없음
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 사용자 없음
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: `status` 와 `role` 이 모두 없음
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 사용자 없음

## GET /api/v1/admin/simulations

설명:
관리자가 전체 시뮬레이션 목록을 조회한다. `status`를 지정하면 현재 PFM 실행 상태가 반영된 시뮬레이션 도메인 상태를 기준으로 결과를 필터링하며, 생략하면 기존처럼 모든 상태를 조회한다.

Request Path:
- 없음

Request Query:
- `status` (`enum string`, optional): `draft`, `ready`, `queued`, `running`, `completed`, `failed` 중 하나. 대소문자를 구분하지 않는다.
- `userId` (`string`, optional): 소유자 계정 UUID
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기

상태 검색 예시:

```http
GET /api/v1/admin/simulations?status=running
```

`status=running`이면 `items[].status`가 `running`인 시뮬레이션만 반환한다. `status`를 생략한 요청의 응답 범위와 형식은 기존 계약을 유지한다.

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "simulationId": "simulation-uuid",
      "title": "Al-Si solidification",
      "owner": {
        "userId": "account-uuid",
        "name": "홍길동"
      },
      "status": "draft",
      "createdAt": "2026-04-01T00:00:00Z",
      "lastExecutedAt": null
    }
  ]
}
```

Response Fields:
- `items[].simulationId`: 시뮬레이션 UUID
- `items[].title`: 시뮬레이션 제목
- `items[].owner.userId`: 소유자 계정 UUID
- `items[].owner.name`: 소유자 이름
- `items[].status`: 시뮬레이션 상태
- `items[].createdAt`: 생성 시각
- `items[].lastExecutedAt`: 마지막 실행 시각, 없으면 `null`

현재 구현 규칙:
- 쿼리 파라미터로 `page`, `size` 를 받지만 응답에는 페이지 메타데이터를 포함하지 않는다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `422`: 지원하지 않는 `status` 또는 유효하지 않은 페이지 Query

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `VALIDATION_ERROR`: `status`가 허용된 시뮬레이션 상태가 아님

## GET /api/v1/admin/nodes/count

설명:
관리자 또는 KMU_CMSL 사용자가 랩서버 Gateway의 워커 노드 개수 모니터링 응답을 조회한다. API 서버는 랩서버 `GET /api/v1/nodes/count` 보호 엔드포인트로 프록시하며, 일반 사용자는 사용할 수 없다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "totalNodes": 27,
  "checkedAt": "2026-07-06T00:00:00Z"
}
```

Response Fields:
- `totalNodes`: live probe에 응답한 워커 노드 수
- `checkedAt`: 랩서버가 노드 상태를 확인한 시각

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 노드 상태 열람 권한 없음
- `502`: 랩서버 노드 모니터링 upstream 호출 실패 또는 응답 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 노드 상태 열람 권한 없음
- `UPSTREAM_REQUEST_ERROR`: 랩서버 노드 모니터링 응답 처리 실패

구현 규칙:
- Controller는 인증 계정을 Service로 전달만 한다.
- Service는 `admin` 또는 `kmu_cmsl` 역할인지 검증한 뒤 Lab Gateway facade를 호출한다.
- `kmu_cmsl` 역할은 노드 상태 열람 API와 피드백 form 작성/관리 API만 추가로 사용할 수 있으며, 사용자 목록/시뮬레이션 목록/CMS 편집 같은 관리자 기능은 사용할 수 없다.
- API 서버는 lab 서버의 `total_nodes`, `checked_at` 응답을 DTO로 변환해 `totalNodes`, `checkedAt`으로 반환한다.

## GET /api/v1/admin/nodes/cpu-usage

설명:
관리자 또는 KMU_CMSL 사용자가 랩서버 Gateway의 워커 노드별 CPU 사용량 모니터링 응답을 조회한다. API 서버는 랩서버 `GET /api/v1/nodes/cpu-usage` 보호 엔드포인트로 프록시하며, 일반 사용자는 사용할 수 없다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "totalNodes": 1,
  "checkedAt": "2026-07-06T00:00:00Z",
  "reservedCpusPerNode": 2,
  "nodes": [
    {
      "node": "i001",
      "totalCpus": 50,
      "reservedCpus": 2,
      "usableCpus": 48,
      "availableCpuSlots": 8,
      "loadAverage1m": 12.5,
      "loadAverage5m": 10.0,
      "loadAverage15m": 8.0,
      "cpuUsagePercent": 80.0
    }
  ]
}
```

Response Fields:
- `totalNodes`: 응답에 포함된 워커 노드 수
- `checkedAt`: 랩서버가 노드 상태를 확인한 시각
- `reservedCpusPerNode`: 랩서버 자동 배정에서 노드별로 남겨두는 CPU 수
- `nodes[].node`: 워커 노드 이름
- `nodes[].totalCpus`: 노드의 전체 CPU 수
- `nodes[].reservedCpus`: 자동 배정에서 제외되는 CPU 수
- `nodes[].usableCpus`: 자동 배정 가능한 CPU 수
- `nodes[].availableCpuSlots`: `max(totalCpus - reservedCpus - usedCpuSlots, 0)` 기준 현재 배정 가능 slot 추정값. `usedCpuSlots`는 짧은 `/proc/stat` CPU 사용률 sample로 계산하고 sample 실패 시 1분 load average를 보수적으로 사용한다.
- `nodes[].loadAverage1m`: 1분 load average
- `nodes[].loadAverage5m`: 5분 load average
- `nodes[].loadAverage15m`: 15분 load average
- `nodes[].cpuUsagePercent`: CPU 사용률, 계산 실패 시 `null`

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 노드 상태 열람 권한 없음
- `502`: 랩서버 노드 모니터링 upstream 호출 실패 또는 응답 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 노드 상태 열람 권한 없음
- `UPSTREAM_REQUEST_ERROR`: 랩서버 노드 모니터링 응답 처리 실패

구현 규칙:
- Controller는 인증 계정을 Service로 전달만 한다.
- Service는 `admin` 또는 `kmu_cmsl` 역할인지 검증한 뒤 Lab Gateway facade를 호출한다.
- `kmu_cmsl` 역할은 노드 상태 열람 API와 피드백 form 작성/관리 API만 추가로 사용할 수 있으며, 사용자 목록/시뮬레이션 목록/CMS 편집 같은 관리자 기능은 사용할 수 없다.
- API 서버는 lab 서버의 snake_case 응답을 API 서버 DTO 규칙에 맞춰 camelCase로 반환한다.
- `availableCpuSlots`는 예약 현황 DB의 확정 여유량이나 새 job 수락 보장이 아니라 조회 시점 CPU 사용량 기반 추정치다. 프론트는 capacity 안내용으로만 표시한다.

## Feedback Form 공통 모델

### FeedbackForm

- `formId` (`string`, required): 피드백 form UUID
- `name` (`string`, required): sheet/form 이름
- `description` (`string|null`, required): form 설명
- `createdBy` (`string`, required): 생성자 사용자 UUID
- `updatedBy` (`string`, required): 마지막 수정자 사용자 UUID
- `columns` (`FeedbackFormColumn[]`, required): 삭제되지 않은 질문 컬럼 목록
- `createdAt` (`datetime`, required): 생성 시각
- `updatedAt` (`datetime`, required): 수정 시각

### FeedbackFormColumn

- `columnId` (`string`, required): 질문 컬럼 UUID
- `name` (`string`, required): 질문 이름
- `dataType` (`string`, required): 표시용 데이터 타입. 값 `text`, `number`, `boolean`, `datetime`, `json`
- `description` (`string|null`, required): 질문 설명
- `isRequired` (`boolean`, required): row 생성 시 필수 입력 여부
- `displayOrder` (`integer`, required): sheet 화면 표시 순서
- `createdAt` (`datetime`, required): 생성 시각
- `updatedAt` (`datetime`, required): 수정 시각

### FeedbackFormRow

- `rowId` (`string`, required): sheet row UUID
- `formId` (`string`, required): 피드백 form UUID
- `authorUserId` (`string`, required): row 작성자 사용자 UUID
- `jobId` (`string`, required): row 가 연결된 시뮬레이션 job UUID
- `values` (`object`, required): `columnId -> string value` 맵. 모든 값은 내부적으로 문자열로 저장된다.
- `createdAt` (`datetime`, required): row 최초 생성 시각
- `updatedAt` (`datetime`, required): row 마지막 수정 시각

## GET /api/v1/feedback-forms

설명:
인증된 사용자가 삭제되지 않은 피드백 form 목록을 조회한다. 타인이 만든 form도 읽을 수 있다.

Request Path:
- 없음

Request Query:
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "formId": "form-uuid",
      "name": "Al-Si feedback",
      "description": "Al-Si 합금 실험 피드백 sheet",
      "createdBy": "user-uuid",
      "updatedBy": "user-uuid",
      "columns": [],
      "createdAt": "2026-07-09T00:00:00+09:00",
      "updatedAt": "2026-07-09T00:00:00+09:00"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `422`: `page` 또는 `size` 쿼리 형식·범위 오류

Error:
- `UNAUTHORIZED`: 인증 실패

## POST /api/v1/feedback-forms

설명:
관리자 또는 KMU_CMSL 사용자가 피드백 form 최상위 sheet를 생성한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:

```json
{
  "name": "Al-Si feedback",
  "description": "Al-Si 합금 실험 피드백 sheet"
}
```

Request Fields:
- `name` (`string`, required, 1~200자): form 이름
- `description` (`string|null`, optional, 최대 2000자): form 설명

Response `201 Created`:
- Body: 위 공통 모델의 `FeedbackForm`

Status Code:
- `201`: 생성 성공
- `400`: 요청 값 검증 실패
- `401`: 인증 실패
- `403`: 피드백 form 관리 권한 없음
- `422`: 요청 본문 타입·길이 제약 오류

Error:
- `VALIDATION_ERROR`: 요청 body 검증 실패
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: `admin`, `kmu_cmsl` 이 아닌 사용자의 생성 요청

## GET /api/v1/feedback-forms/{formId}

설명:
인증된 사용자가 피드백 form 상세와 삭제되지 않은 질문 컬럼 목록을 조회한다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:
- Body: 위 공통 모델의 `FeedbackForm`

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `404`: form 없음 또는 soft delete 됨

Error:
- `UNAUTHORIZED`: 인증 실패
- `NOT_FOUND`: 피드백 form 없음

## PATCH /api/v1/feedback-forms/{formId}

설명:
관리자 또는 KMU_CMSL 사용자가 피드백 form 기본 정보를 수정한다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID

Request Query:
- 없음

Request Body:

```json
{
  "name": "Al-Si revised feedback",
  "description": "수정된 설명"
}
```

Request Fields:
- `name` (`string`, optional, 1~200자): form 이름. `null` 불가
- `description` (`string|null`, optional, 최대 2000자): form 설명

Response `200 OK`:
- Body: 위 공통 모델의 `FeedbackForm`

Status Code:
- `200`: 수정 성공
- `400`: 수정할 필드 없음 또는 필드 검증 실패
- `401`: 인증 실패
- `403`: 피드백 form 관리 권한 없음
- `404`: form 없음 또는 soft delete 됨
- `422`: 요청 본문 타입·길이 제약 오류

Error:
- `VALIDATION_ERROR`: 수정 필드 없음 또는 잘못된 값
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음
- `NOT_FOUND`: 피드백 form 없음

## DELETE /api/v1/feedback-forms/{formId}

설명:
관리자 또는 KMU_CMSL 사용자가 피드백 form을 soft delete 처리한다. 하위 column과 cell 값은 물리 삭제하지 않으며, 삭제된 form은 조회 API에서 제외된다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "formId": "form-uuid",
  "deleted": true
}
```

Status Code:
- `200`: 삭제 성공
- `401`: 인증 실패
- `403`: 피드백 form 관리 권한 없음
- `404`: form 없음 또는 이미 soft delete 됨

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음
- `NOT_FOUND`: 피드백 form 없음

## POST /api/v1/feedback-forms/{formId}/columns

설명:
관리자 또는 KMU_CMSL 사용자가 피드백 form 질문 컬럼을 추가한다. `dataType`은 표시와 해석을 위한 metadata이며, 실제 row 값은 모두 문자열로 저장된다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID

Request Query:
- 없음

Request Body:

```json
{
  "name": "cooling_rate",
  "dataType": "number",
  "description": "냉각 속도",
  "isRequired": true,
  "displayOrder": 10
}
```

Request Fields:
- `name` (`string`, required, 1~200자): 질문 컬럼 이름
- `dataType` (`string`, optional, 기본값 `text`): `text`, `number`, `boolean`, `datetime`, `json`
- `description` (`string|null`, optional, 최대 2000자): 질문 설명
- `isRequired` (`boolean`, optional, 기본값 `false`): row 생성 시 필수 여부
- `displayOrder` (`integer`, optional, 기본값 `0`): 표시 순서

Response `201 Created`:
- Body: 질문 컬럼 추가 후 위 공통 모델의 `FeedbackForm`

Status Code:
- `201`: 생성 성공
- `400`: 요청 값 검증 실패
- `401`: 인증 실패
- `403`: 피드백 form 관리 권한 없음
- `404`: form 없음
- `422`: 요청 본문 타입·길이·enum·범위 오류

Error:
- `VALIDATION_ERROR`: 요청 body 검증 실패
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음
- `NOT_FOUND`: 피드백 form 없음

## PATCH /api/v1/feedback-forms/{formId}/columns/{columnId}

설명:
관리자 또는 KMU_CMSL 사용자가 피드백 form 질문 컬럼을 수정한다. `dataType`을 변경해도 기존 cell 값은 문자열 그대로 유지된다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID
- `columnId` (`string`, required): 질문 컬럼 UUID

Request Query:
- 없음

Request Body:

```json
{
  "name": "cooling_rate_k_per_s",
  "dataType": "number",
  "description": "K/s 단위 냉각 속도",
  "isRequired": true,
  "displayOrder": 20
}
```

Request Fields:
- `name` (`string`, optional): 질문 컬럼 이름. `null` 불가
- `dataType` (`string`, optional): `text`, `number`, `boolean`, `datetime`, `json`. `null` 불가
- `description` (`string|null`, optional): 질문 설명
- `isRequired` (`boolean`, optional): 필수 여부. `null` 불가
- `displayOrder` (`integer`, optional): 표시 순서. `null` 불가

Response `200 OK`:
- Body: 질문 컬럼 수정 후 위 공통 모델의 `FeedbackForm`

Status Code:
- `200`: 수정 성공
- `400`: 수정할 필드 없음 또는 요청 값 검증 실패
- `401`: 인증 실패
- `403`: 피드백 form 관리 권한 없음
- `404`: form 또는 column 없음
- `422`: 요청 본문 타입·길이·enum·범위 오류

Error:
- `VALIDATION_ERROR`: 수정 필드 없음 또는 잘못된 값
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음
- `NOT_FOUND`: 피드백 form 또는 질문 컬럼 없음

## DELETE /api/v1/feedback-forms/{formId}/columns/{columnId}

설명:
관리자 또는 KMU_CMSL 사용자가 피드백 form 질문 컬럼을 soft delete 처리한다. 기존 cell 값은 물리 삭제하지 않으며, 삭제된 column은 form 상세와 row 값 검증에서 제외된다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID
- `columnId` (`string`, required): 질문 컬럼 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "formId": "form-uuid",
  "columnId": "column-uuid",
  "deleted": true
}
```

Status Code:
- `200`: 삭제 성공
- `401`: 인증 실패
- `403`: 피드백 form 관리 권한 없음
- `404`: form 또는 column 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음
- `NOT_FOUND`: 피드백 form 또는 질문 컬럼 없음

## GET /api/v1/feedback-forms/{formId}/rows

설명:
인증된 사용자가 피드백 form row 목록을 조회한다. 기본적으로 타인이 작성한 row도 읽을 수 있다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID

Request Query:
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기
- `jobId` (`string`, optional): 특정 시뮬레이션 job UUID 필터
- `authorUserId` (`string`, optional): 특정 작성자 사용자 UUID 필터

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "rowId": "row-uuid",
      "formId": "form-uuid",
      "authorUserId": "user-uuid",
      "jobId": "job-uuid",
      "values": {
        "column-uuid": "-10.0"
      },
      "createdAt": "2026-07-09T00:00:00+09:00",
      "updatedAt": "2026-07-09T00:00:00+09:00"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `404`: form 없음
- `422`: `page` 또는 `size` 쿼리 형식·범위 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `NOT_FOUND`: 피드백 form 없음

## POST /api/v1/feedback-forms/{formId}/rows

설명:
관리자 또는 KMU_CMSL 사용자가 특정 시뮬레이션 job UUID를 함께 남기며 피드백 row를 작성한다. 시스템은 row 값이 job의 실제 합금/조성/파라미터와 일치하는지 판별하지 않는다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID

Request Query:
- 없음

Request Body:

```json
{
  "jobId": "job-uuid",
  "values": {
    "column-uuid": "-10.0"
  }
}
```

Request Fields:
- `jobId` (`string`, required): 연결할 시뮬레이션 job UUID
- `values` (`object`, required): `columnId -> string value` 맵. 최소 1개 필요

Response `201 Created`:
- Body: 위 공통 모델의 `FeedbackFormRow`

Status Code:
- `201`: 생성 성공
- `400`: 존재하지 않는 column 값, 필수 column 누락, 요청 body 검증 실패
- `401`: 인증 실패
- `403`: 피드백 form 작성 권한 없음
- `404`: form 또는 simulation job 없음
- `422`: 요청 본문 타입·길이 또는 빈 `values` 오류

Error:
- `VALIDATION_ERROR`: 요청 값 검증 실패
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음
- `NOT_FOUND`: 피드백 form 또는 simulation job 없음

## PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}

설명:
작성자 본인이 피드백 row 값을 수정한다. 관리자 또는 KMU_CMSL 권한이 있더라도 타인이 작성한 row는 수정할 수 없다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID
- `rowId` (`string`, required): row UUID

Request Query:
- 없음

Request Body:

```json
{
  "values": {
    "column-uuid": "-12.0"
  }
}
```

Request Fields:
- `values` (`object`, required): 수정할 `columnId -> string value` 맵. 최소 1개 필요

Response `200 OK`:
- Body: 위 공통 모델의 `FeedbackFormRow`

Status Code:
- `200`: 수정 성공
- `400`: 존재하지 않는 column 값 또는 요청 body 검증 실패
- `401`: 인증 실패
- `403`: 피드백 form 작성 권한 없음 또는 타인 row 수정 시도
- `404`: form 또는 row 없음
- `422`: 요청 본문 타입 또는 빈 `values` 오류

Error:
- `VALIDATION_ERROR`: 요청 값 검증 실패
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음 또는 타인 row 수정 시도
- `NOT_FOUND`: 피드백 form 또는 row 없음

## DELETE /api/v1/feedback-forms/{formId}/rows/{rowId}

설명:
작성자 본인이 피드백 row 값을 soft delete 처리한다. 관리자 또는 KMU_CMSL 권한이 있더라도 타인이 작성한 row는 삭제할 수 없다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID
- `rowId` (`string`, required): row UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "formId": "form-uuid",
  "rowId": "row-uuid",
  "deleted": true
}
```

Status Code:
- `200`: 삭제 성공
- `401`: 인증 실패
- `403`: 피드백 form 작성 권한 없음 또는 타인 row 삭제 시도
- `404`: form 또는 row 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음 또는 타인 row 삭제 시도
- `NOT_FOUND`: 피드백 form 또는 row 없음