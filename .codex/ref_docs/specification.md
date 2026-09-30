# API Specification

## 응답별 댓글 공통 계약

form 공통 댓글은 기존 `/feedback-forms/{formId}/comments`에 유지한다. 응답별 댓글은 아래 `/rows/{rowId}/comments` 경로에만 속한다. 두 범위의 목록·개수·변경은 서로 섞이지 않는다. 동일 댓글을 다른 row나 공통 경로로 변경하면 404다. 댓글 대상은 생성 후 변경할 수 없다.

모든 요청은 Bearer 인증과 form의 allowedRoles 접근 검증을 거친다. 접근 가능한 일반 USER도 타인의 응답에 댓글을 작성할 수 있다. 수정·삭제는 댓글 작성자만 가능하며 관리자·응답 작성자에게 타인 댓글 변경 권한을 주지 않는다. form/응답이 삭제되거나 해당 응답에 활성 컬럼의 활성 셀이 없으면 404다. 댓글 원문은 보존하며, 해당 댓글의 첨부는 공유 참조에서 제외한다. 파일 업로더의 기존 미참조 파일 접근 정책은 유지한다.

댓글 응답은 대상 `rowId` (`string|null`)와 작성자 표시 이름 `authorUserName`을 제공한다. 응답별 댓글은 대상 row UUID이며 공통 댓글은 null이다. 파일 첨부 규칙은 공통 댓글과 동일하다.

단일 응답 모델 전체 예:
```json
{"commentId":"comment-uuid","formId":"form-uuid","rowId":"row-uuid","authorUserId":"user-uuid","authorUserName":"홍길동","content":"응답에 대한 의견","attachmentIds":[],"createdAt":"2026-09-20T12:00:00+09:00","updatedAt":"2026-09-20T12:00:00+09:00"}
```

`commentId`는 댓글 UUID, `formId`와 `rowId`는 대상, `authorUserId`와 `authorUserName`은 인증된 작성자의 UUID와 표시 이름, `content`는 본문, `attachmentIds`는 파일 UUID 배열, `createdAt`과 `updatedAt`은 생성·수정 시각이다.

공통 오류: 401 `UNAUTHORIZED`(인증 실패), 403 `FORBIDDEN`(타인 댓글 변경), 404 `NOT_FOUND`(접근 권한 없음, 없는/삭제된/다른 범위의 form·응답·댓글), 400 `INVALID_ATTACHMENT_IDS` 또는 `INVALID_ATTACHMENT`(첨부 형식·소유권·소속 오류), 422(본문·쿼리 제약 오류), 503 `FEEDBACK_MIGRATION_UNAVAILABLE`(구 스키마 보강 실패, 다음 요청에서 재시도).

## GET /api/v1/feedback-forms/{formId}/rows/{rowId}/comments

설명: 지정한 응답의 활성 댓글을 생성 시각·내부 ID 오름차순으로 조회한다.

Request Path: `formId`, `rowId` (string, 필수). Query: `page` (integer, 선택, 기본 1, 최소 1), `size` (integer, 선택, 기본 20, 1~100). Body 없음.

Response 200:
```json
{"items":[{"commentId":"comment-uuid","formId":"form-uuid","rowId":"row-uuid","authorUserId":"user-uuid","authorUserName":"홍길동","content":"응답에 대한 의견","attachmentIds":[],"createdAt":"2026-09-20T12:00:00+09:00","updatedAt":"2026-09-20T12:00:00+09:00"}],"page":1,"size":20,"total":1}
```

`items`는 단일 댓글 모델 배열, `page`와 `size`는 요청 페이지, `total`은 해당 응답의 활성 댓글 수다. 상태: 200 성공, 401·404·422·503은 공통 오류 조건을 따른다.

## POST /api/v1/feedback-forms/{formId}/rows/{rowId}/comments

설명: 특정 응답에 인증 계정의 댓글을 작성한다.

Request Path: `formId`, `rowId` (string, 필수). Query 없음.
```json
{"content":"응답에 대한 의견","attachmentIds":[]}
```

Body: `content` (string, 필수, 공백 제거 후 1~5000자), `attachmentIds` (string[], 선택, 기본 [], 최대 10개, 중복 불가). 같은 form에 본인이 업로드한 활성 파일만 허용한다. 대상 row는 URL로 결정한다.

Response 201: 위 단일 응답 모델 전체. 상태: 201 생성, 400·401·404·422·503은 공통 오류 조건을 따른다.

## PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}

설명: 해당 응답에 속한 본인 댓글을 수정한다.

Request Path: `formId`, `rowId`, `commentId` (string, 필수). Query 없음.
```json
{"content":"수정된 의견","attachmentIds":[]}
```

Body: `content` (string, 필수, 공백 제거 후 1~5000자), `attachmentIds` (string[], 선택, 최대 10개). 생략하면 첨부 유지, 전달하면 전체 교체, []이면 해제한다.

Response 200: 위 단일 응답 모델 전체. 생성 시각과 대상 row는 유지한다. 상태: 200 수정, 400·401·403·404·422·503은 공통 오류 조건을 따른다.

## DELETE /api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}

설명: 해당 응답의 본인 댓글을 soft delete한다.

Request Path: `formId`, `rowId`, `commentId` (string, 필수). Query·Body 없음.

Response 200:
```json
{"commentId":"comment-uuid","formId":"form-uuid","deleted":true}
```

`commentId`와 `formId`는 삭제한 댓글의 공개 식별자이며 `deleted`는 삭제 성공 여부다. 상태: 200 삭제, 401·403·404·503은 공통 오류 조건을 따른다.

## GET /ver.txt

설명: 인증 없이 현재 서버 버전 코드만 조회한다. `/api/v1` 접두사 규칙의 명시적 예외다.

Request: Path·Query·Body 없음. 인증 헤더 불필요.

Response `200 OK`: `Content-Type: text/plain; charset=utf-8`, `Cache-Control: no-store`.

```text
0.1.0
```

실제 본문은 따옴표·JSON·설명·줄바꿈 없이 `0.1.0`만 반환한다. 이후 버전은 저장소 루트 `ver.txt` 값에 따른다. 별도 응답 필드나 DB 조회는 없다. 버전 파일 누락 등 서버 구성 오류는 500이며 가짜 기본 버전으로 대체하지 않는다.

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
- 관리자 API와 시스템 API는 인증 후 서비스 계층에서 관리자 권한을 추가 검증한다. 단, 노드 상태 열람 API는 인증된 모든 사용자 역할을 허용하고, 피드백 form 작성/관리 API는 `admin` 또는 `kmu_cmsl` 역할만 허용한다.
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
- `UPSTREAM_LAB_ERROR`: Lab Server 호출 실패
- `UPSTREAM_REQUEST_ERROR`: 처리되지 않은 업스트림 예외의 공통 JSON 응답
- `AUTHENTICATED_ACCOUNT_NOT_IN_REQUEST_CONTEXT`: 인증 컨텍스트 누락
- `INTERNAL_SERVER_ERROR`: 처리되지 않은 서버 내부 예외

## Enum 값

- 계정 요청 상태: `pending`, `approved`, `rejected`
- 사용자 역할: `user`, `admin`, `kmu_cmsl`
  - `kmu_cmsl`: 일반 사용자 권한에 피드백 form 작성/관리 권한이 추가된 특수 역할이며, 사용자/시뮬레이션/CMS/시스템 관리자 권한은 없다. 노드 상태 열람 API는 모든 인증 역할이 사용할 수 있다.
- 사용자 상태: `active`, `inactive`
- 대화 세션 상태: `active`, `closed`
- 메시지 역할: `user`, `assistant`, `system`
- 메시지 처리 상태: `pending`, `completed`, `failed`
- 시뮬레이션 상태: `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- 실행 작업 상태: `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`
- 결과 상태: `completed`, `failed`
- 결과 파일 타입: `input`, `output`, `log`, `metadata`, `image`, `other`
- CMS 리소스 이름: `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups`
- 피드백 form 질문 컬럼 데이터 타입: `text`, `number`, `boolean`, `datetime`, `json`, `file`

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
- 로컬 DB 삭제는 `simulation_results -> simulation_job_events -> simulation_jobs -> simulations -> chat_message_feedbacks -> chat_messages -> chat_sessions` 순서로 한 트랜잭션에서 수행한다.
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

## 채팅 이미지 공통 DTO

메시지 생성 응답의 `userMessage`/`assistantMessage`, 메시지 목록의 `items[]`, 기존 채팅
events WebSocket의 메시지 항목은 동일한 `ChatMessageItemResponseDto`를 사용한다.
모든 메시지는 `images` 배열을 반환한다. 이미지가 없으면 `[]`이며 assistant 본문이 빈 문자열이어도
이미지가 있으면 완료된 메시지다. Base64는 공개 이미지 메타데이터나 새로운 메시지 본문에 포함하지 않는다.

```json
{
  "messageId": "57f143c4-492b-4cab-89db-c8390618115f",
  "role": "assistant",
  "content": "계산한 상평형 그래프입니다.",
  "status": "completed",
  "createdAt": "2026-09-14T08:00:00Z",
  "images": [
    {
      "assetId": "ed92d8b0-8bed-4718-95fd-50c1a5012e1f",
      "contentUrl": "/api/v1/chat-images/ed92d8b0-8bed-4718-95fd-50c1a5012e1f/content",
      "mimeType": "image/png",
      "byteSize": 34781,
      "width": 800,
      "height": 600,
      "altText": "Al-Si 상평형 그래프"
    }
  ]
}
```

메시지 필드:
- `messageId` (`string`, 항상 반환): 메시지 UUID.
- `role` (`string`, 항상 반환): `user`, `assistant`, `system`.
- `content` (`string`, 항상 반환): 이미지 원본을 분리한 텍스트. 이미지 단독이면 빈 문자열.
- `status` (`string`, 항상 반환): `pending`, `completed`, `failed`.
- `createdAt` (`string`, 항상 반환): 생성 시각, ISO 8601.
- `images` (`array`, 항상 반환): 최대 4개 이미지 메타데이터. 아래 항목의 모든 필드는 항상 반환한다.
- `images[].assetId` (`string`): API가 발급한 자산 UUID. Worker 자산 ID가 아니다.
- `images[].contentUrl` (`string`): API origin 기준 상대 URL. 사용자 Bearer 인증이 필요하다.
- `images[].mimeType` (`string`): 현재 `image/png`.
- `images[].byteSize` (`integer`): 원본 바이트 수, 1~180000.
- `images[].width` (`integer`): PNG 너비, 1~1600.
- `images[].height` (`integer`): PNG 높이, 1~1200.
- `images[].altText` (`string`): 이미지 설명, 최대 1000자. 빈 문자열 가능, null 불가.

프론트는 API origin에 `contentUrl`을 결합하고 인증 fetch로 받은 Blob을 표시한다.
원본을 파라미터나 후속 채팅 본문에 넣지 않는다. API가 Proxy를 호출해 전달받은 Worker 과학 계산 응답을 대상으로 하며
사용자 이미지 업로드 API는 추가하지 않는다. 기존 저장 메시지는 일괄 변환하지 않는다.

## 결과 분석 채팅: 기존 메시지 생성 API 확장

`POST /api/v1/chat-sessions/{sessionId}/messages`에 optional `resultContext`를 추가한다.
생략/null이면 기존 채팅 계약을 유지한다. 지정하면 `content`는 1~12000자이고,
인증 사용자와 세션·결과 연결, 표시 프레임의 원본 버전·시간을 검사한 뒤 기존 202 pending으로 접수한다.
외부 plan/계산/render는 consumer가 수행한다. 외부 실패는 기존 outbox 재시도·최종 failed로 처리한다.

`resultContext`는 다음 필드를 모두 요구하며 추가 필드는 거절한다.

| 필드 | 타입·제약 | null |
| --- | --- | --- |
| resultId | UUID, 현재 채팅과 연결된 결과 | 불가 |
| fieldName | 1~200자, `^[A-Za-z0-9_][A-Za-z0-9_.-]*$` | 불가 |
| arrayAssociation | `point` 또는 `cell` | 불가 |
| component | `scalar`, `magnitude`, 또는 정수 0~8; boolean 불가 | 불가 |
| outputTimestep | 실제 출력 label인 정수 0~9007199254740991; 초가 아님 | 불가 |
| contentVersion | lowercase SHA-256 형식 64자 원본 버전 토큰 | 불가 |
| physicalTime | 원본 manifest의 유한한 0 이상 수치; 단위는 실행 snapshot으로 확인 | 허용하나 필드 생략 불가 |
| sourceKind | `original` | 불가 |

```json
{
  "content": "현재 TEMP 필드와 300ms 시점을 비교해줘",
  "resultContext": {
    "resultId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "fieldName": "TEMP",
    "arrayAssociation": "point",
    "component": "scalar",
    "outputTimestep": 8,
    "contentVersion": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "physicalTime": 200,
    "sourceKind": "original"
  }
}
```

응답은 기존 `ChatMessageCreateResponseDto`다. 접수 시 user.status=`pending`, assistantMessage=null,
simulationDraft=null이고 완료 후 기존 메시지 목록·events WS에서 assistant를 조회한다.
분석 답변은 Markdown 텍스트이며 `images=[]`, `simulationDraft=null`이다. 원본 Base64·외부 report·서비스 키는
공개 응답이나 대화 이력에 포함하지 않는다. 유효한 Worker `not_applicable` 결정만 기존 일반 채팅으로 전환할 수 있다.
`clarify`는 선택 안내를 저장한다. 분석 중에는 실험 파라미터·중복 확인 상태를 변경하지 않는다.

추가 접수 오류: 409 `RESULT_SESSION_MISMATCH`, `OUTPUT_SNAPSHOT_CHANGED`, `OUTPUT_TIME_CHANGED`;
422 요청 검증 실패; 503 `RESULT_ANALYSIS_UNCONFIGURED`. 기존 인증·세션·pending 충돌 오류도 유지한다.
실행 중 `RESULT_ANALYSIS_UPSTREAM_ERROR`, `RESULT_ANALYSIS_UPSTREAM_REJECTED`,
`RESULT_ANALYSIS_INVALID_PLAN`, `RESULT_ANALYSIS_INVALID_RESPONSE`, `RESULT_ANALYSIS_EVIDENCE_MISMATCH`,
`RESULT_ANALYSIS_BUDGET_EXCEEDED` 등은 outbox 오류로 처리하고 최종 실패 시 메시지 errorCode에 보존한다.

## POST /api/v1/results/{resultId}/analysis-context

인증·이메일 확인이 필요한 읽기 전용 분석 컨텍스트 조회다. 기존 Bearer 인증·토큰 갱신 헤더를 유지한다.
Controller는 결과 권한을 서비스에 위임하며 응답에 `Cache-Control: no-store`를 설정한다.
관리자라도 다른 세션의 결과를 현재 채팅 결과로 조합할 수 없다.

Path: `resultId` 결과 식별자. Query 없음. JSON body는 아래와 같으며 추가 필드를 거절한다.

| 필드 | 필수·기본값 | 타입·조건 |
| --- | --- | --- |
| sessionId | 필수, non-null | 채팅 UUID |
| fieldName | 필수, non-null | 위 resultContext와 동일한 필드명 제약 |
| arrayAssociation | 필수, non-null | point 또는 cell |
| component | 선택, scalar | scalar/magnitude/정수 0~8, non-null |
| time | 필수, non-null | 아래 시간 선택 객체 |
| region | 선택, 전체 영역 | `{scope:whole_domain,bounds:null}` 또는 `{scope:roi,bounds:[xmin,xmax,ymin,ymax,zmin,zmax]}`; 유한 수치·축별 min≤max |
| expectedContentVersion | 선택/null | 표시 프레임의 lowercase 64-hex 버전 |
| expectedPhysicalTime | 선택/null | 유한한 0 이상 원본 시간. 필드를 명시하면 null도 manifest와 비교 |

time.mode와 허용 값:

- `output_timestep`: timestep 정수 0~9007199254740991 필수. 나머지 선택 값은 생략/null.
- `physical_time`: seconds 유한 수치 ≥0, matchPolicy=`exact` 또는 `nearest` 필수.
  nearest만 maxDeltaSeconds 양수 필수. timestep은 생략/null.
- `latest_complete`: 그 외 시간 선택 값은 생략/null.

```json
{
  "sessionId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "fieldName": "TEMP",
  "arrayAssociation": "point",
  "component": "scalar",
  "time": {"mode": "physical_time", "seconds": 0.2, "matchPolicy": "exact"}
}
```

200 응답 필드(반환 시 모든 필드 포함):

| 필드 | 타입·null | 의미 |
| --- | --- | --- |
| analysisContextId | string | 응답 메타데이터의 SHA-256; 접근 토큰이나 저장 레코드 ID가 아님 |
| chatAnalysisAvailable | boolean | 기능 활성화와 필수 설정 충족 여부; health 보장이 아님 |
| sessionId, simulationId, jobId, resultId | string | 권한 검증한 연결 식별자 |
| fieldName | string | 선택한 실제 필드 |
| arrayAssociation | point 또는 cell | 요청한 배열 위치 |
| component | scalar/magnitude/정수 0~8 | 요청한 성분 |
| outputTimestep | integer | 선택한 실제 출력 label |
| contentVersion | string | 원본 manifest 버전 |
| physicalTime | number/null | manifest의 원본 시간 |
| physicalTimeUnit | string/null | 실행 당시 VTK_TIME_UNIT: s/ms/us/ns; 미확인·충돌은 null |
| physicalTimeSeconds | number/null | 확인한 단위로 환산한 초 |
| coordinateUnit | string/null | 실행 당시 VTK_LENGTH_UNIT: m/mm/um/nm |
| fieldUnit | null | 원본 계산 전 필드 단위를 추정하지 않음 |
| fieldSemantic | unverified | 물리적 의미 미확인 |
| arrayMetadataVerified | false | manifest 조회만으로 원본 배열 의미를 검증하지 않음 |
| requestedTime | object | 위 time 형식; 미사용 선택 필드는 null로 반환 |
| timeDeltaSeconds | number/null | 선택한 초−요청한 초; 물리 시간 선택이 아니거나 단위 미확인이면 null |
| region | object | 요청 scope와 bounds; 기본 whole_domain/null |
| totalSizeBytes, totalFiles | integer | 선택 원본 크기와 파일 수 |
| readOnly | true | 실험 상태를 변경하지 않음 |
| warnings | string[] | 원본·단위·분석 한도 안내 |

warnings는 `ARRAY_METADATA_REQUIRES_ORIGINAL_VALIDATION`, `FIELD_UNIT_UNVERIFIED`를 포함한다.
시간 단위 미확인 시 `OUTPUT_TIME_UNIT_UNVERIFIED`, 원본 32 MiB/128파일 초과 시
`ORIGINAL_ANALYSIS_BUDGET_EXCEEDED`를 추가한다. 컨텍스트 조회는 원본 다운로드·계산을 수행하지 않는다.
feature 비활성 상태에서도 조회할 수 있으며 이때 chatAnalysisAvailable=false다.

시간 단위는 현재 편집 중인 파라미터가 아니라 해당 Job의 parameter/final snapshot에서 확인한다.
따옴표가 있는 Fortran 단위도 정규화하며 서로 충돌하거나 알 수 없는 단위는 추정하지 않는다.
물리 시간·latest_complete 조회는 최대 64개의 완전한 출력 목록과 metadata 시간 검사 30초를 사용한다.
부분 목록·중복 label·동률·허용 오차 밖 선택·변경된 manifest를 거절하고 원본을 보간하지 않는다.

상태 코드: 200 성공, 401 미인증, 403 권한/계정 제한, 404 접근 가능한 리소스 없음,
409 연결·시점·원본 충돌, 422 요청 DTO 검증 실패, 502 외부 원본 조회·시간 응답 오류.
ApplicationException 오류 응답은 기존 공통 `{"error":{"code":"...","message":"...","details":{}}}` 형식이다.
FastAPI 요청 DTO 검증 실패의 422는 기존 `{"detail":[...]}` 형식을 유지한다.
409 코드: `RESULT_SESSION_MISMATCH`, `OUTPUT_TIME_UNIT_UNVERIFIED`, `OUTPUT_CATALOG_BUDGET_EXCEEDED`,
`OUTPUT_CATALOG_INCOMPLETE`, `OUTPUT_TIME_CATALOG_INCOMPLETE`, `OUTPUT_CATALOG_CHANGED`,
`OUTPUT_TIME_AMBIGUOUS`, `OUTPUT_TIME_NOT_FOUND`, `OUTPUT_SNAPSHOT_CHANGED`, `OUTPUT_TIME_CHANGED`.

기존 `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content` manifest 응답에는
nullable `physical_time_unit`을 추가한다. 반환 시간 자체는 원본 단위이며 변경하지 않는다.
정확한 생성 schema는 `openapi.json`, 처리·설정·재시도·DB 보강은
[결과 분석 복원 문서](../architecture/result-field-chat-integration.md)를 따른다.

## GET /api/v1/chat-images/{assetId}/content

설명: API가 저장한 과학 계산 PNG 원본을 반환한다. OpenAPI path 변수명은 `asset_id`다.

Request:
- Header `Authorization: Bearer <accessToken>`: 필수. 기존 계정·이메일 인증 정책을 따른다.
- Path `assetId` (`string`, required): API 이미지 자산의 canonical UUID.
- Query: 없음.
- Body: 없음.

Response `200`:
- 본문: PNG 원본 바이너리. JSON 응답이 아니다.
- `Content-Type: image/png`
- `Content-Length`: 원본 바이트 수.
- `Content-Disposition: inline; filename="<assetId>.png"`
- `Cache-Control: private, no-store`
- `X-Content-Type-Options: nosniff`
- `X-New-Access-Token`: 기존 인증 dependency에서 갱신한 토큰.

Status Code:
- `200`: 활성 세션의 소유자 또는 관리자가 조회했다.
- `401`: 인증 실패.
- `403`: 기존 계정·이메일 검증 정책에 의한 접근 거절.
- `404`: 잘못된 UUID, 존재하지 않는 이미지, 타 소유자 이미지 또는 표시 삭제된 세션.
- `503`: 저장된 원본의 길이·SHA-256 무결성 검증 실패.

Error: 공통 `{"error":{"code":"...","message":"...","details":{}}}` 형식.
- `IMAGE_NOT_FOUND`: 이미지 없음 또는 접근 불가. 이미지 존재 여부를 구분해 공개하지 않는다.
- `IMAGE_UNAVAILABLE`: 원본 무결성 확인 실패, 이미지 조회 서비스 미설정 또는 이미지 저장소 lazy migration 실패. 이미지 메타데이터를 조회하는 메시지 목록에서도 저장소 준비 실패 시 503을 반환한다. [DB 이관 규칙](../database/chat_image_lazy_migration.md)을 따른다.
- 인증 실패는 기존 인증 공통 오류 코드를 사용한다.

Range/조건부 조회를 제공하지 않는다. GET의 Range 헤더는 전체 `200` 응답으로 처리하며 ETag·304는 없다.
세션 hard delete 시 메시지와 함께 원본도 제거된다. soft delete 후에는 관리자에게도 조회되지 않는다.

## HEAD /api/v1/chat-images/{assetId}/content

설명: GET과 동일한 인증·소유권·삭제·무결성 검사를 수행한 뒤 원본 헤더만 반환한다.

Request:
- Header `Authorization: Bearer <accessToken>`: 필수.
- Path `assetId` (`string`, required): canonical 이미지 UUID. OpenAPI 변수명 `asset_id`.
- Query: 없음.
- Body: 없음.

Response `200`: GET과 같은 헤더 및 원본 `Content-Length`. 본문은 항상 비어 있다.
Status Code: GET과 같은 `200`, `401`, `403`, `404`, `503`.
Error: GET과 동일한 오류 판정이며 HEAD에는 JSON 본문도 전송하지 않는다.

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
      "createdAt": "2026-04-01T00:00:00Z",
      "images": []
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
    "createdAt": "2026-04-01T00:00:00Z",
    "images": []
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
    "createdAt": "2026-04-01T00:00:00Z",
    "images": []
  },
  "assistantMessage": {
    "messageId": "assistant-message-uuid",
    "role": "assistant",
    "content": "파라미터 생성 결과를 시뮬레이션 초안에 반영하지 못했습니다. 응답에 저장 가능한 파라미터 값이 없어 아직 시뮬레이션은 준비되지 않았습니다. 합금 조성, 상, 격자, 냉각 속도 정보를 다시 확인해주세요.",
    "status": "completed",
    "createdAt": "2026-04-01T00:00:01Z",
    "images": []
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
- `chat_message_processing_jobs`는 startup DDL 대상이 아니다. API의 최초 메시지 예약·orphan 복구 또는 worker의 최초 outbox 접근에서 채팅 도메인 lazy schema initializer가 `CREATE TABLE IF NOT EXISTS`를 실행하며, 실패하면 현재 요청을 실패시키고 다음 접근에서 재시도한다.
- 신규 POST는 LLM proxy를 호출하지 않고 `userMessage.status=pending`, `assistantMessage=null`, `simulationDraft=null`을 즉시 반환한다.
- 별도 chat worker는 `FOR UPDATE SKIP LOCKED`로 outbox 작업을 점유하고 LLM proxy `/llm-api/v1/check-param`을 호출한다. 프로세스가 중단되면 lease가 만료된 작업을 다른 worker가 재점유한다.
- assistant 메시지 저장과 같은 user message row의 `completed` 전환은 한 DB 트랜잭션에서 수행한다. 새 user message row를 만들지 않는다.
- LLM 처리 또는 최종 저장이 실패하고 재시도 한도를 소진하면 같은 user message row와 outbox 작업을 한 트랜잭션에서 `failed`로 종결한다.
- `pending -> completed|failed`만 허용하며 terminal message를 다시 pending으로 되돌리지 않는다.
- 프런트엔드는 `GET /api/v1/chat-sessions/{sessionId}/messages` 또는 채팅 WebSocket에서 DB에 저장된 상태를 조회하며 LLM proxy나 worker를 직접 폴링하지 않는다. `202` 응답과 WebSocket 메시지 event는 parameter 본문을 포함하지 않으므로, assistant 완료를 확인한 뒤 chat session의 `linkedSimulationId`로 `GET /api/v1/simulations/{simulationId}`를 다시 조회해 항목별 `generationStatus`를 받는다.
- 같은 세션에 LLM 응답 처리 중인 사용자 메시지가 있으면 새 LLM 요청을 시작하지 않고 `409 CONFLICT` 를 반환한다. 단, 처리 중 상태가 10분 이상 지속된 메시지는 실패 상태로 정리하고 다음 요청을 허용한다.
- 먼저 사용자 메시지를 저장한 뒤 LLM 응답 생성을 시도한다. assistant 응답 본문이 비어 있거나 응답 저장에 실패한 메시지는 이후 LLM 대화 이력에서 제외한다.
- 세션에 연결된 시뮬레이션이 없으면 세션 제목 기준 `draft` 시뮬레이션을 생성한다.
- 세션에 연결된 기존 시뮬레이션에 legacy typed/raw 파라미터가 있으면 LLM 요청 payload를 만들기 전에 현재 dictionary skeleton으로 자동 이관해 simulation row를 저장한다. 저장된 공식 case가 없거나 알 수 없으면 유사도 추측 없이 고정 reference `alsi_dendritic`을 사용한다. 값이 충돌하면 legacy payload를 Worker에 임의 전송하지 않고 요청 처리를 실패시키며, 이미 저장한 사용자 메시지는 pending으로 남기지 않고 failed로 종결한다.
- 연결된 시뮬레이션의 현재 파라미터와 최신 사용자 메시지를 LLM proxy `/llm-api/v1/check-param` 으로 전달한다. API 서버는 pfm-llm-worker 를 직접 호출하거나 proxy의 raw `/llm-api/v1/chat/completions` 를 사용하지 않는다.
- Proxy 요청은 identity-free 기본 일곱 필드 `param`, `msg`, `conversationHistory`, `sessionId`, `chatSessionUuid`, `chatSessionTitle`, `duplicatePendingState`와 선택적 `responseCapabilities`만 허용한다. 최신 `AiChatGateway`는 `responseCapabilities:["parameterDiagnostics.v1"]`를 명시한다. 배열은 최대 1개이며 허용 값은 `parameterDiagnostics.v1`뿐이다. DTO helper에서 생략하면 기존 일곱 필드를 유지한다. Worker는 미협상 요청에 기존 네 필드 응답을 유지하므로 Worker를 먼저 배포한다. 기존 Proxy JSON body 전달 경로를 사용하며 header나 Proxy 변경은 없다. 사용자 identity와 그 밖의 내부 필드는 폐기하고 이름만 경고 로그로 남긴다.
- 최신 사용자 메시지는 `msg`, 대화 세션은 `sessionId` 와 `chatSessionUuid` 로 전달하며, 대화 세션 제목은 worker 로깅용 `chatSessionTitle` 로 전달한다. `conversationHistory` 에는 최신 사용자 메시지를 제외한 과거 USER/ASSISTANT 메시지 중 `completed` 상태만 최근 5턴(최대 10개)까지 시간순으로 전달한다.
- 현재 inbound 요청의 `X-Request-ID` 는 같은 값으로 LLM proxy에 전달한다. API 요청 컨텍스트에 요청 ID가 없는 내부 호출이면 API 서버가 별도 값을 만들지 않고 proxy가 계약대로 생성하게 둔다.
- API DB는 `lab_parameter_dictionary_v2` persistence 계약을 유지하지만 Worker 요청 `param`은 수정된 wire 계약인 `lab_parameter_dictionary_v1`을 사용한다. 실제 legacy v1 저장값은 먼저 승인 artifact로 v2에 이관하며, 송신 adapter가 storage-only `_migrationAudit`과 `_parameterGenerationStatuses`를 제거하고 `contract`, `alloyType`, `inputTemplate`, `inputTemplateVersion`, `tdbFile`, `parameterDictionaryVersion`, `parameters`의 exact 7-field Worker DTO로 변환한다. 저장 snapshot에 `tdbFile`이 없으면 기존 Lab template-detail 연동으로 선택 template의 검증된 exact TDB 파일명을 조회한다. Lab dictionary/template response의 `parameter_label`은 required nullable key로 검증하며 Worker item의 필수 `parameterLabel`로 변환한다. 항목은 `inputName`, nullable `parameterLabel`, `value`만 전달하고 배열 순서와 `string|null` literal을 보존한다.
- 세션에 레거시 `DUPLICATE_CONFIRMATION` pending action 이 있으면 저장된 원본 JSON 을 다음 proxy 요청 body 의 `duplicatePendingState` 필드로 첨부할 수 있다. 최신 worker public 응답은 새 duplicate pending state 를 반환하지 않는다.
- LLM proxy/worker public 정상 응답은 required `canRun:boolean`, `parameter:object|null`, `missingFields:array<string>`, `llmResponse:string`과 optional `parameterDiagnostics`만 허용한다. 진단은 최대 1024개 배열이며 빈 배열·legacy 생략도 유효하다. 각 항목은 정확히 required `inputName`(1~128자 exact canonical identity, 대소문자 보존), `status`, `source`, `reasonCode`(1~128자), `message`(1~1000자) 다섯 문자열이다. null·추가 key·중복 이름·같은 응답 canonical parameter에 없는 이름은 거부한다. `status`는 `SET|REQUIRED_MISSING|REVIEW_REQUIRED|INVALID|INACTIVE|OPTIONAL_UNSET|UNKNOWN`, `source`는 `USER|AI|REFERENCE|THERMODYNAMIC|UNKNOWN`이다. `SET`은 값 설정 상태이지 실행 검증 성공은 아니다. `canRun=true`와 `REQUIRED_MISSING`/`REVIEW_REQUIRED`/`INVALID` 진단은 모순으로 거부한다. 계약 오류 HTTP 200은 `invalid_response_contract`로 격리하며 zero-write다.
- `llmResponse` 는 assistant 메시지 본문으로 저장한다. 신규 외부 응답에서는 `llm_msg`, `message`, `response` 같은 제거된 메시지 필드를 읽지 않는다.
- `parameter` 는 시뮬레이션 parameter cache 저장 대상이다. `parameter` 가 `null` 이거나 빈 객체이면 초안을 덮어쓰지 않는다.
- `parameter.contract="lab_parameter_dictionary_v1"`인 Worker canonical 응답은 위 exact 7-field wire snapshot이며, API adapter는 item/value를 바꾸지 않고 contract만 storage `lab_parameter_dictionary_v2`로 변환해 저장한다. Worker가 반환한 안전한 `tdbFile`도 v2 snapshot에 보존하며 이후 Lab preview/실행 payload의 기본 `tdb_file`로 사용한다. 실행 요청이 별도 `tdbFile`을 지정하면 해당 값이 우선한다.
- canonical 후보는 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED`와 무관하게 root/item shape, family/case, SHA-256 형식, 안전한 `tdbFile`, identity 중복, runtime literal 안전성을 검증한다. 내부 `_legacyMigrationRequestFingerprint`, `_migrationAudit`, `_parameterGenerationStatuses`, unknown contract, canonical·legacy 혼합은 `422 VALIDATION_ERROR`이며 zero-write다. API 서버는 current identity 개수나 최신 Lab version을 하드코딩하지 않으며 Lab 제출 경계가 최종 검증한다.
- canonical 응답은 `canRun=true`, `missingFields=[]`이고 차단 진단이 없을 때만 ready/final/preview를 저장한다. false이면 기존처럼 draft로 저장하고 final/preview를 제거하며 목록이 비면 `llmValidation`을 사용한다. 생성 상태는 exact 값이 같거나 신규 값이 null이면 `UNCHANGED`, 신규·변경된 비어 있지 않은 값이면 `AI_GENERATED`다. 새 null을 AI가 생성한 값으로 표시하지 않는다.
- 진단은 `generationStatus`와 별도 `_parameterDiagnostics` map으로 저장한다. 동일 값의 `UNCHANGED`는 `REVIEW_REQUIRED` 진단을 지우지 않는다. 각 진단은 exact 값과 전체 canonical 문맥(다른 값·dictionary/template/TDB/root 정보 포함)의 SHA-256에 묶인다. 문맥 변경 시 오래된 진단을 노출하지 않는다. 생략 응답은 전체 문맥이 같은 기존 진단만 유지하고 명시적 빈 배열은 지운다. 진단만 바뀌어도 저장하며 새 차단 진단을 과거 ready echo로 무시하지 않는다. 수동 전체 저장은 과거 진단을 제거한다. 내부 map과 공개 `diagnostic`은 Worker/Lab/Job 입력에 복사하지 않는다.
- Worker wire를 v2 persistence 형태로 정규화한 뒤 저장된 공개 canonical snapshot과 동일한 `parameter`를 `canRun=false`, `missingFields=[]`로 echo하면 `unchanged_parameter_echo`로 기존 parameter 값과 ready/final/preview를 유지하고 generation status map만 `UNCHANGED`로 저장한다. 이 비교와 응답 동일성 판정에서는 storage-only map을 제외한다. 이 처리는 canonical에만 적용하며 구 `parameterName+occurrence` 응답은 저장하지 않는다.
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

## WS /api/v1/chat-sessions/{sessionId}/events/ws

설명:
`POST /messages`가 `202`로 반환한 user message와 worker가 추가하는 assistant message의 상태 변화를 단일 `messages` 채널로 전달한다. 기존 메시지 GET API는 유지된다.

인증:
- `Authorization: Bearer <accessToken>` 헤더 또는 `accessToken` 쿼리를 허용한다.
- WebSocket에서는 access token을 갱신하지 않는다.

Request Path:
- `sessionId` (`string`, required): 소유한 대화 세션 UUID

Request Query:
- `accessToken` (`string`, optional): 브라우저 WebSocket 인증용 JWT access token
- `pollIntervalSeconds` (`number`, optional, default `1.0`, range `0.5..60.0`): DB 메시지 상태 변경 확인 주기

Client Message:
- 없음. 연결별 구독 대상은 path로 고정된다.

Server Event:

```json
{
  "type": "snapshot",
  "channel": "messages",
  "resourceId": "chat-session-uuid",
  "sequence": 1,
  "occurredAt": "2026-08-31T13:00:00+09:00",
  "data": {
    "items": [
      {
        "messageId": "message-uuid",
        "role": "user",
        "content": "시뮬레이션 준비해줘",
        "status": "pending",
        "createdAt": "2026-08-31T13:00:00+09:00",
        "images": []
      }
    ]
  }
}
```

Server Event Fields:
- `type`: 최초 payload는 `snapshot`, 이후 실제 목록 변경은 `updated`, 15초간 변경이 없으면 `heartbeat`, 연결 후 오류는 `error`
- `channel`: 메시지 payload는 `messages`, heartbeat/error는 `system`
- `resourceId`: 요청한 `sessionId`
- `sequence`: 연결 내부에서 1부터 증가하는 이벤트 순번. error는 `0`일 수 있다.
- `occurredAt`: API 서버 이벤트 생성 시각
- `data.items[]`: `GET /api/v1/chat-sessions/{sessionId}/messages`와 동일한 전체 메시지 DTO. `role`은 `user|assistant`, `status`는 `pending|completed|failed`
- heartbeat의 `data`: `null`
- error의 `data`: `{ "code": "string", "message": "string", "details": {} }`

현재 구현 규칙:
- 최초 DB 조회 결과를 반드시 `snapshot`으로 보낸다.
- 정렬된 메시지 DTO 전체의 결정론적 JSON 값이 달라진 경우에만 `updated`를 보낸다.
- 동기 Repository 호출은 worker thread에서 수행해 WebSocket event loop를 막지 않는다.
- 같은 `accountId`, `sessionId`, `pollIntervalSeconds` 구독은 API 프로세스 안에서 polling producer 하나를 공유한다. 새 연결은 공유 최신 상태를 자기 연결의 `sequence=1` snapshot으로 받고, pending 상태는 채널별 최신 이벤트 하나로 제한한다.
- downstream JSON 전송이 10초를 넘으면 해당 느린 연결만 오류와 close code `1013`으로 종료한다. disconnect·요청 취소 시 전송/수신 task와 Service iterator를 함께 정리한다.

Close Code:
- `1000`: 정상 종료
- `1008`: 인증·소유권·리소스·Query 검증 실패
- `1011`: 처리 중 내부 또는 외부 연동 실패
- `1013`: downstream 전송이 10초를 넘은 느린 소비자

Error:
- `UNAUTHORIZED`: JWT 누락 또는 실패
- `FORBIDDEN`: 대화 세션 접근 권한 없음
- `NOT_FOUND`: 대화 세션 없음
- `WEBSOCKET_CLIENT_TOO_SLOW`: 클라이언트가 10초 안에 이벤트를 수신하지 못함. 공개 error 전송을 시도하며, 수신 여부와 무관하게 close code `1013`이 최종 신호다.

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
- `parameters[].readerContract`, `observations`: Lab reader metadata. 문서에 명시된 exact nested field를 Lab snake_case로 보존하며 observation의 `effective_input_name`과 occurrence의 `source_input_name`만 optional nullable key다.
- `unresolvedLabels`: `parameterLabel=null`인 canonical identity 목록
- `summary.parameter_count`: `parameters`와 `requestPayload.parameters`의 항목 수. 예시 source에서는 `260`이지만 source assignment와 길이 제어값에 따라 달라지며 계약 상수가 아니다.
- `requestPayload.parameterDictionaryVersion`: 최상위 `dictionaryVersion`과 같은 값
- `requestPayload.parameters[]`: PUT 요청으로 복사할 `inputName`, required exact `actualInputName`, nullable `parameterLabel`, `value=null` empty-form

현재 구현 규칙:
- `inputName`이 프론트, API 저장과 Lab outbound의 유일한 identity다. `parameterName+occurrence`는 legacy migration artifact 내부에서만 사용한다.
- API 서버는 root뿐 아니라 `generated_by`, `runtime_contract`, `sources`, definition의 `reader_contract`/`observations`/`occurrences`, `array_groups`, `summary`의 exact field와 primitive type을 검증한다. SHA-256 source 참조, occurrence count, 배열 길이와 summary count가 어긋나거나 미정의 field가 있으면 `502 UPSTREAM_LAB_CONTRACT_ERROR`다.
- Dictionary definition과 response의 request skeleton은 `actual_input_name`과 required nullable `parameter_label` key를 모두 가져야 한다. 두 이름의 대소문자 identity, exact 철자, parameter 순서, 초기 `value=null`을 검증하며 key 누락을 `null`로 추정하지 않는다.
- `summary.parameter_count == parameters.length == requestPayload.parameters.length`이고 resolved/unresolved label 수와 array group 수도 실제 배열과 일치해야 한다.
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

## WS /api/v1/catalogs/events/ws

설명:
기존 카탈로그 HTTP API를 변경하지 않고 Lab 전체 카탈로그의 aggregate version을 WebSocket으로 제공한다. 모든 인증 역할이 열람할 수 있다.

인증:
- `Authorization: Bearer <accessToken>` 헤더 또는 `accessToken` 쿼리 파라미터를 허용한다.
- `accessToken`은 JWT access token이며 refresh token은 사용할 수 없다.

Request Path:
- 없음

Request Query:
- `accessToken` (`string`, optional): 브라우저에서 `Authorization` 헤더를 보낼 수 없을 때 사용할 JWT access token

Request Body:
- 없음. 연결 후 별도 subscribe 메시지를 보내지 않는다.

Response Messages:
- 연결 직후 Lab `catalog_version`을 공통 `snapshot` 이벤트로 전송한다.
- aggregate version이 실제로 바뀌면 Lab `catalog_version_changed`를 `updated` 이벤트로 전송한다.
- 연결별로 15초 동안 version 이벤트가 없으면 `channel=system`, `type=heartbeat`, `data=null`을 전송한다.
- `catalogVersion`과 `previousVersion`은 내용을 해석하거나 정렬하지 않는 opaque 문자열이다.
- `occurredAt`은 `data.checkedAt`과 같은 Lab 확인 시각이다.

```json
{
  "type": "snapshot",
  "channel": "catalogs",
  "resourceId": "catalogs",
  "sequence": 1,
  "occurredAt": "2026-08-31T12:00:00Z",
  "data": {
    "catalogVersion": "catalog-version-token",
    "checkedAt": "2026-08-31T12:00:00Z"
  }
}
```

변경 이벤트 예시:

```json
{
  "type": "updated",
  "channel": "catalogs",
  "resourceId": "catalogs",
  "sequence": 2,
  "occurredAt": "2026-08-31T12:01:00Z",
  "data": {
    "catalogVersion": "next-catalog-version-token",
    "checkedAt": "2026-08-31T12:01:00Z",
    "previousVersion": "catalog-version-token"
  }
}
```

현재 구현 규칙:
- API 서버는 Gateway API Key 인증 헤더와 10초 handshake timeout, 50MB message 상한으로 Lab `WS /api/v1/ws/catalogs/changes`에 직접 연결한다.
- 첫 이벤트는 반드시 `catalog_version`이어야 한다. 이후에는 직전 `catalogVersion`과 `previousVersion`이 일치하고 새 version이 실제로 달라진 `catalog_version_changed`만 허용하며, 카탈로그 본문·내부 경로·인증 정보는 공개 payload에 포함하지 않는다.
- API 프로세스의 모든 catalog downstream은 upstream 하나를 공유한다. 구독자별 pending은 최신 `catalogs` 이벤트 하나로 제한하고 sequence·heartbeat는 연결별로 생성한다.
- transient handshake, `CATALOG_UNAVAILABLE`, close `1011`을 포함한 일시 단절은 설정된 횟수 안에서 최대 30초 지수 backoff+jitter로 재연결한다. 인증·protocol·응답 계약 오류는 재시도하지 않는다.
- 재연결의 초기 `catalog_version`이 직전과 같으면 버리고, 달라졌으면 직전 version을 `previousVersion`으로 둔 updated로 재동기화한다.
- 마지막 downstream이 연결을 끊으면 대기 중인 Lab iterator를 취소하고 upstream WebSocket을 닫는다.

Status Code:
- `101`: 인증 검증 후 연결 수락
- close code `1008`: JWT 인증 실패
- close code `1011`: 연결 수락 후 Lab 카탈로그 스트림 실패
- close code `1013`: downstream 전송이 10초를 넘은 느린 소비자

Error:
- `UNAUTHORIZED`: JWT access token 인증 실패. close code `1008`
- `CATALOG_UNAVAILABLE`: Lab 카탈로그 스트림 연결, 오류 이벤트 또는 응답 계약 검증 실패. 공개 error 이벤트 전송 후 close code `1011`
- `WEBSOCKET_CLIENT_TOO_SLOW`: 이벤트 전송 제한 시간 초과. 공개 error 전송을 시도하며, 수신 여부와 무관하게 close code `1013`이 최종 신호다.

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
        "value": "AL",
        "generationStatus": "AI_GENERATED"
      },
      {
        "inputName": "AB2",
        "actualInputName": "AB2",
        "parameterLabel": "Alloy element",
        "value": null,
        "generationStatus": "UNCHANGED"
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
- `parameters.parameters[]`: canonical 항목 목록. Public simulation 응답은 required `inputName`, 하위 호환상 생략될 수 있는 exact `actualInputName`, required nullable `parameterLabel`, required nullable `value`, required `generationStatus`를 포함한다. 과거 Worker/legacy snapshot에서 `actualInputName`이 없으면 수동 PUT 전에 current dictionary 응답으로 보강해야 하며 `inputName`에서 임의 생성하지 않는다.
- `parameters.parameters[].generationStatus`: `REVIEW_REQUIRED`, `AI_GENERATED`, `UNCHANGED`, `USER_CREATED` 중 하나. DB root의 `_parameterGenerationStatuses`를 항목별로 투영한 공개 표시 metadata이며 identity나 실행 가능성 판정에 사용하지 않는다.
- `parameters.parameters[].diagnostic` (`object`, optional): 현재 값·문맥에 유효한 진단이 있을 때만 제공한다. 객체가 있으면 `status`, `source`, `reasonCode`, `message` 네 문자열은 모두 필수·non-null이다. status/source enum과 reasonCode/message 길이는 위 Worker 진단과 같다. 예: `{"status":"REQUIRED_MISSING","source":"UNKNOWN","reasonCode":"REQUIRED_VALUE_MISSING","message":"필수 값이 채워지지 않았습니다."}`. 전체 항목 목록은 유지하며 FE가 필수 누락/검토 대기를 분리해 표시할 수 있다. 상세 GET과 동일 DTO를 사용하는 simulation WebSocket에서 제공하며, 채팅 완료 후에는 기존처럼 상세를 다시 조회한다.
- 수동 PUT body에는 표시 전용 `diagnostic`, `generationStatus`, 내부 `_parameterDiagnostics`를 보내지 않는다. 기존 strict request DTO가 이 필드를 `422`로 거부하고, API 송신 adapter는 Worker/Lab/Job payload에서 이를 제거한다.
- `isExecutable`: 실행 가능 여부
- `missingFields`: 누락 필드 목록
- `warnings`: 레거시 typed 파라미터 전처리 경고 목록. canonical dictionary 계약에서는 빈 배열
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

현재 구현 규칙:
- 상세 GET은 저장된 legacy typed/raw/alias snapshot 또는 generation status가 누락된 canonical snapshot을 발견하면 access-triggered lazy migration을 실행한다. `parameters_json`, 필요한 `final_parameters_json`, preview를 full-snapshot CAS로 함께 저장한 뒤 canonical 응답을 반환한다. 생성 주체를 알 수 없는 과거 항목은 `USER_CREATED`로 보강한다.
- 이미 최신 canonical snapshot이고 모든 identity의 generation status가 있으면 외부 조회와 DB write를 수행하지 않는다. 초기 canonical revision에 `inputTemplateVersion` 키나 generation status만 없으면 외부 조회 없이 각각 `null`, `USER_CREATED`를 보완해 저장한다.
- `_parameterGenerationStatuses`는 storage-only root field로서 응답에 그대로 노출하지 않으며, 응답 factory가 각 항목의 `generationStatus`로 투영한다. Worker/Lab 요청과 job parameter/final snapshot에도 내부 map을 복사하지 않는다.
- `parameters_json` 또는 `final_parameters_json`의 `inputTemplate`/`input_template`, 또는 과거 `simulation_type`/`alloy_system` 값이 현재 공식 case이면 해당 template을 사용한다. case가 없거나 알 수 없으면 제목, alloy family 또는 값 모양으로 비슷한 case를 찾지 않고 고정 reference `alsi_dendritic`을 사용한다.
- `queued`/`running` row도 자동 이관할 수 있다. 이관은 부모의 현재 snapshot만 바꾸고 기존 Job의 불변 실행 snapshot과 부모 lifecycle 상태를 보존한다.
- 동시 변경은 full-snapshot CAS로 보호한다. 다른 요청이 canonical row를 먼저 저장했으면 최신 row로 수렴하고, 여전히 migration이 필요한 다른 revision이면 `409 LEGACY_PARAMETER_MIGRATION_CONFLICT`다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 동시 변경으로 자동 이관 불가
- `422`: legacy 값 mapping·조성·phase·literal 검증 실패
- `502`: Lab dictionary 응답 계약 오류
- `503`: 자동 이관에 필요한 Lab dictionary 조회 일시 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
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
- 요청 최상위와 각 `parameters[]` 항목은 strict/exact shape다. `generationStatus`와 `_parameterGenerationStatuses`를 포함해 위에 정의되지 않은 필드를 추가하면 `422`다. 생성 상태는 클라이언트 입력이 아니라 서버가 이전 저장값과 비교해 결정한다.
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
- 서버는 같은 `inputName`의 기존 exact `value`와 요청 `value`만 비교한다. 동일하면 `UNCHANGED`, 신규 또는 변경이면 `USER_CREATED`를 storage-only `_parameterGenerationStatuses`에 기록하고 성공 응답의 각 항목에는 같은 값을 `generationStatus`로 반환한다. 배열 순서와 `parameterLabel` 변화는 값 변경으로 보지 않는다.
- 로컬에서는 두 version의 SHA-256 형식, case family, 중복 identity와 literal 안전성도 검사한다. Lab은 이후 job 생성 요청마다 canonical JSON dictionary/template를 다시 읽어 실행 시점 계약을 최종 검증한다.
- 유효한 저장은 `parameters.contract="lab_parameter_dictionary_v2"`, `isExecutable=true`, `missingFields=[]`로 갱신하고 같은 내용의 Lab request preview를 저장한다. 기존 부모가 `running`이면 그 상태를 보존하고, `completed` 또는 `failed`를 포함한 나머지 상태는 `ready`로 바꾼다. 이후 생성하는 Job은 이 새 parameter revision을 자신의 불변 `parameterSnapshot`/`finalParameterSnapshot`과 Lab 제출 payload에 사용한다.
- 수동 시뮬레이션은 대화 세션 귀속이 필수다. 정상적인 `POST /simulations` 생성 경로는 `chatSessionId`가 없어도 빈 세션을 자동 생성한다.
- 신규 수동 요청과 canonical snapshot은 `SimulationPayloadPreprocessor`를 호출하지 않는다. 따라서 요청의 runtime literal과 identity는 자동 보정되지 않고 `warnings`는 빈 배열이다. 단, 아래 lazy migration은 저장된 구 phase 별칭과 typed 필드를 명시된 호환 규칙으로만 변환한다.
- 부모 Simulation 상태와 하위 Job 상태로 저장을 제한하지 않는다. `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled` Job이 있어도 현재 파라미터를 수정할 수 있으며, 기존 Job의 제출 시점 snapshot은 변경하지 않는다.
- 구조화 HTTP/업스트림 오류 로그에는 `parameters[].value`, input preview 원문과 Lab 검증 오류의 `input`/`actual` runtime literal을 기록하지 않는다.

### 저장 legacy 파라미터의 access-triggered lazy migration

별도 DB bulk update, startup backfill, 스키마 migration 또는 migration endpoint는 만들지 않는다. `lab_parameter_dictionary_v1` 저장 envelope은 승인된 143개 exact `(parameterName, occurrence) -> inputName` artifact로 `lab_parameter_dictionary_v2`에 변환한다. 이전 v2는 승인 artifact로 최신 version까지 올리고, 최신 v2라도 `_parameterGenerationStatuses`가 없거나 일부 identity가 누락되면 해당 과거 항목을 `USER_CREATED`로 보강한다. 일반 조회는 Lab을 호출하지 않으며, 실행 직전에만 current dictionary version과 identity를 재확인한다. 저장 JSON, omission, transaction, 실패와 rollback의 권위 있는 명세는 [Simulation parameter lazy migration](../database/simulation_parameter_lazy_migration.md)이다.

다음 API/내부 사용 경계가 실제 legacy 파라미터를 읽으려 할 때 현재 계약으로 변환하고 같은 `simulations` row에 먼저 저장한다.

- `GET /api/v1/simulations/{simulationId}` 상세 조회
- `GET /api/v1/simulations/{simulationId}/input-preview`
- `PUT /api/v1/simulations/{simulationId}/parameters/review-confirmation`의 확인 전 current/final snapshot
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
8. `queued`/`running` row도 자동 이관한다. 부모의 lifecycle 상태와 기존 Job snapshot은 보존하고, 동시 변경 또는 CAS 충돌이면 원본을 덮어쓰지 않는다.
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

lazy migration 성공 snapshot에는 요청의 의미상 내용을 SHA-256으로 만든 optional 내부 metadata `_legacyMigrationRequestFingerprint`가 두 JSON 컬럼에 저장될 수 있다. 동일 PUT을 순차 재시도하면 외부 재조회와 DB write 없이 기존 성공 응답을 반환하고, 동시에 들어온 동일 PUT은 한 요청의 CAS가 성공한 뒤 다른 요청이 최신 row의 fingerprint를 확인해 같은 성공으로 수렴한다. 이 metadata와 `_parameterGenerationStatuses` root map은 구현 세부사항이므로 simulation API 응답, preview/Lab payload와 `simulation_jobs`의 parameter/final snapshot에는 그대로 노출하거나 복사하지 않는다. Simulation 응답에는 map 대신 항목별 `generationStatus`만 노출한다.

수동 PUT, 레거시 PATCH와 LLM 반영처럼 시뮬레이션 전체를 다시 쓰는 경로는 서비스가 읽은 수정 가능한 전체 persisted snapshot을 기대값으로 전달한다. Repository는 부모 row를 `FOR UPDATE`로 다시 읽어 제목, 상태, typed/composition/parameter/final/missing/executable 값, preview, 실행 시각과 생성·수정 시각, 귀속 세션을 포함한 persisted 상태가 모두 같은지 확인한다. 부모 lifecycle과 하위 Job 상태는 수정 차단 조건이 아니며, 기존 부모가 `running`이면 파라미터 반영 뒤에도 그 상태를 보존한다. persisted snapshot이 바뀌면 `409 CONFLICT`이며 계산된 값을 덮어쓰지 않는다. MySQL이 동일 값 UPDATE를 `rowcount=0`으로 보고해도 잠근 snapshot이 이미 일치했다면 정상 no-op 성공으로 처리한다. 대화 세션 제목 동기화와 preview 저장은 담당 컬럼만 갱신하는 partial writer를 사용하고, preview partial writer는 같은 전체 snapshot precondition을 적용한다.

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
        "value": "2",
        "generationStatus": "UNCHANGED"
      },
      {
        "inputName": "AB1",
        "actualInputName": "AB1",
        "parameterLabel": "Alloy element",
        "value": "AL",
        "generationStatus": "USER_CREATED"
      },
      {
        "inputName": "AB2",
        "actualInputName": "AB2",
        "parameterLabel": "Alloy element",
        "value": null,
        "generationStatus": "UNCHANGED"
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
- `parameters.parameters[].generationStatus` (`string`, required): 기존 exact 값과 같으면 `UNCHANGED`, 신규·변경 값이면 `USER_CREATED`. `REVIEW_REQUIRED`와 `AI_GENERATED`는 LLM 경로에서만 생성될 수 있다.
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
- `CONFLICT`: 동시 상태·snapshot 변경 중 수정 시도
- `CHAT_SESSION_REQUIRED`: 대화 세션에 귀속되지 않은 과거 시뮬레이션에 수동 파라미터 저장 시도
- `VALIDATION_ERROR`: 수동 파라미터 계약 또는 lazy migration 검증 실패. `details.field`와 `details.reason`은 stale dictionary, unknown `inputName`, `actual_input_name_mismatch` 같은 단일 사전 대조 오류를 나타낼 수 있고, 전체 검증은 `details.validationErrors[]`에 원인을 포함한다.
- `LEGACY_PARAMETER_MIGRATION_FAILED`: 과거 metadata 충돌 등 legacy snapshot을 안전하게 변환할 수 없음
- `UPSTREAM_LAB_ERROR`: Lab dictionary가 `503` 이외의 upstream HTTP 오류를 반환함
- `UPSTREAM_LAB_CONTRACT_ERROR`: Lab dictionary 응답 자체가 malformed 또는 mapping과 payload skeleton이 내부적으로 불일치
- `LAB_PARAMETER_DICTIONARY_UNAVAILABLE`: PUT 사전 검증 또는 lazy migration에 필요한 현재 dictionary의 연결 실패, timeout 또는 upstream `503`

## PUT /api/v1/simulations/{simulationId}/parameters/review-confirmation

설명:
인증 사용자가 요청 본문에 지정한 하나 이상의 시뮬레이션 파라미터를 검토했음을 일괄 확인한다. 기존 inputName path 방식은 이 본문 방식으로 교체되며 단건 확인도 길이 1의 배열을 사용한다. 대상 current 항목의 `generationStatus`가 `AI_GENERATED` 또는 `REVIEW_REQUIRED`이면 `USER_CREATED`로 전환하며 파라미터 값 자체는 변경하지 않는다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): 로그인 access token. 이메일 인증이 완료된 계정이어야 한다.

Response Header:
- `X-New-Access-Token` (`string`, optional): 인증 의존성이 갱신한 access token. 성공 응답에서 제공될 수 있다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body (`application/json`, required):

```json
{
  "inputNames": ["AB1", "AB2"]
}
```

- `inputNames` (`array<string>`, required, null 불가): 확인할 current 파라미터의 uppercase canonical identity 목록. 최소 1개이며 각 값은 `^[A-Z_][A-Z0-9_]*$` 형식이다. 대소문자 변환이나 별칭 추정은 하지 않는다.
- 중복 identity는 최초 순서대로 한 번만 처리한다. 미정의 본문 필드는 허용하지 않는다.
- 모든 대상의 존재 여부와 허용 상태를 먼저 검증한다. 하나라도 없거나 `UNCHANGED`이면 요청 전체를 실패 처리하고 컨펌 상태를 부분 저장하지 않는다. 선행 lazy migration은 기존 계약대로 별도 수행된다.

Response `200 OK`:

```json
{
  "simulationId": "simulation-uuid",
  "title": "AI assisted Al-Si solidification",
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
        "value": "AL",
        "generationStatus": "USER_CREATED"
      },
      {
        "inputName": "AB2",
        "actualInputName": "AB2",
        "parameterLabel": "Alloy element",
        "value": "SI",
        "generationStatus": "USER_CREATED"
      }
    ]
  },
  "isExecutable": true,
  "missingFields": [],
  "warnings": [],
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:15:00Z"
}
```

Response Fields:
- `simulationId` (`string`, required): 시뮬레이션 UUID
- `title` (`string`, required): 기존 시뮬레이션 제목
- `status` (`string`, required): 기존 lifecycle 상태. 확인으로 변경하지 않는다.
- `chatSessionId` (`string|null`, required): 연결된 대화 세션 UUID, 없으면 `null`
- `simulationType` (`string|null`, required): 기존 시뮬레이션 타입
- `alloySystem` (`string|null`, required): 기존 합금계
- `composition` (`object|null`, required): 기존 조성 정보
- `parameters` (`object`, required): storage-only root 상태 map을 제거한 current canonical 파라미터 snapshot
- `parameters.contract` (`string`, required): `lab_parameter_dictionary_v2`
- `parameters.alloyType` (`string`, required): 저장된 Lab family
- `parameters.inputTemplate` (`string`, required): 저장된 공식 case
- `parameters.inputTemplateVersion` (`string|null`, required): 저장된 template precondition token
- `parameters.parameterDictionaryVersion` (`string`, required): 저장된 dictionary version
- `parameters.parameters` (`array`, required): 저장 순서를 유지한 current 파라미터 항목 목록
- `parameters.parameters[].inputName` (`string`, required): uppercase canonical identity
- `parameters.parameters[].actualInputName` (`string`, optional): 저장된 exact runtime 철자. 과거 snapshot에는 없을 수 있다.
- `parameters.parameters[].parameterLabel` (`string|null`, required): nullable 표시 metadata
- `parameters.parameters[].value` (`string|null`, required): 확인 전과 같은 exact runtime literal 또는 `null`
- `parameters.parameters[].generationStatus` (`string`, required): `REVIEW_REQUIRED`, `AI_GENERATED`, `UNCHANGED`, `USER_CREATED` 중 하나. 대상 성공 항목은 `USER_CREATED`다.
- `isExecutable` (`boolean`, required): 기존 실행 가능 여부
- `missingFields` (`array<string>`, required): 기존 누락 필드 목록
- `warnings` (`array<object>`, required): 기존 전처리 경고 목록
- `createdAt` (`string<date-time>`, required): 생성 시각
- `updatedAt` (`string<date-time>`, required): 실제 상태 전환이 저장되면 확인 시각으로 갱신되고, 요청 항목이 모두 이미 `USER_CREATED`인 멱등 응답에서는 기존 값을 유지한다.

생성 상태 전이:

| 확인 전 current `generationStatus` | 결과 |
| --- | --- |
| `AI_GENERATED` | 대상 current 항목을 `USER_CREATED`로 전환한다. |
| `REVIEW_REQUIRED` | 대상 current 항목을 `USER_CREATED`로 전환한다. |
| `USER_CREATED` | 해당 항목은 건너뛰고 다른 요청 항목을 처리한다. 전체가 이 상태이면 추가 DB write 없이 `200`을 반환한다. |
| `UNCHANGED` | 상태를 변경하지 않고 `409 PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED`를 반환한다. |

현재 구현 규칙:
- 접근 권한을 확인한 뒤 기존 access-triggered lazy migration을 먼저 수행한다. migration에서 생성 주체를 알 수 없는 과거 항목은 `USER_CREATED`로 보강되며, 그 결과 요청 항목이 모두 이미 `USER_CREATED`이면 확인 단계는 추가 write를 수행하지 않는다.
- 현재 진단이 `REVIEW_REQUIRED`이고 값이 있으면 위 legacy 생성 상태와 관계없이(UNCHANGED/USER_CREATED 포함) 확인할 수 있다. 진단은 `SET`, `reasonCode=USER_CONFIRMED`, 사용자 확인 메시지로 바뀌고 `source`는 보존된다. `REQUIRED_MISSING`/`INVALID` 진단 또는 null 값은 `409 PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED`로 전체 요청을 거부한다. 확인만으로 `isExecutable`을 높이지 않는다.
- 현재 유효한 진단이 있으면 진단 상태가 확인 대상 여부의 권위다. 값이 있는 `SET`/`INACTIVE`/`OPTIONAL_UNSET`/`UNKNOWN`은 과거 생성 상태가 AI_GENERATED/REVIEW_REQUIRED여도 확인 대상으로 선택하지 않고 보존한다. legacy 생성 상태 기반 전이는 현재 유효한 진단이 없는 항목에만 적용한다.
- current `parameters[]`에 exact `inputName`이 없으면 다른 이름이나 label을 추정하지 않고 `404 SIMULATION_PARAMETER_NOT_FOUND`를 반환한다.
- 실제 확인은 current root `_parameterGenerationStatuses`의 요청된 전환 대상 key들을 한 번에 `USER_CREATED`로 바꾼다. 요청하지 않은 항목의 generation status, 모든 `value`, 항목 순서와 root metadata는 보존한다.
- `final_parameters_json`의 같은 identity에 비어 있지 않은 exact 값이 일치하는 경우만 legacy 생성 상태를 final에도 반영한다. final 진단은 final 자체 문맥에 유효한 REVIEW_REQUIRED이며 final의 전체 과학 문맥 SHA-256이 사용자가 확인한 current와 같을 때만 함께 확인한다. 대상 값이 같아도 다른 값·dictionary/template/TDB 문맥이 다르면 final 진단은 보존하고 대신 승인하지 않는다.
- 하나 이상의 상태가 실제로 전환될 때 전체 요청에 대해 Repository를 한 번 호출한다. Repository는 부모 row를 잠그고 서비스가 읽은 full persisted snapshot과 비교한 뒤 `parameters_json`, 조건을 만족한 `final_parameters_json`, `updated_at`만 원자적으로 저장한다. 동시 writer가 하나라도 바꿨으면 `409 CONFLICT`이며 부분 결과를 저장하지 않는다.
- 확인으로 제목, 파라미터 값과 순서, `status`, `isExecutable`, `missingFields`, preview, 실행 시각, 연결 세션 또는 기존 Job snapshot을 변경하지 않는다. 확인 자체는 Worker, LLM proxy, Lab dictionary 또는 Lab Job API를 호출하지 않는다. 선행 lazy migration에 필요한 외부 조회 여부는 lazy migration 계약을 따른다.
- 성공 응답은 기존 `SimulationResponseDto`이며 내부 `_parameterGenerationStatuses`를 노출하지 않고 각 항목의 `generationStatus`만 반환한다. 프론트엔드는 이 응답으로 현재 시뮬레이션 상세 cache를 교체한다.

Status Code:
- `200`: 검토 확인 상태 전환 성공 또는 이미 `USER_CREATED`인 멱등 성공
- `401`: 인증 실패
- `403`: 이메일 인증 미완료 또는 접근 권한 없음
- `404`: 시뮬레이션 또는 요청한 current `inputName` 없음
- `409`: `UNCHANGED` 확인 시도 또는 full-snapshot CAS 충돌
- `422`: 본문 누락, 빈 `inputNames`, null, 문자열 이외 항목, 잘못된 identity 형식, 미정의 필드 또는 선행 lazy migration 검증 실패
- `502`: 선행 lazy migration에 필요한 Lab 응답 계약 또는 upstream 오류
- `503`: 선행 lazy migration에 필요한 Lab 연결 실패, timeout 또는 upstream `503`

Error:
- 본문 형식 오류는 FastAPI `{"detail": [...]}` 형식으로 반환하며 `loc`은 `body`, `inputNames`, 항목 index를 나타낸다.
- 대상 검증 오류의 `error.details.inputName`은 실패한 identity다. 상태 오류에는 `generationStatus: "UNCHANGED"`도 포함한다.
- `UNAUTHORIZED`: 인증 실패
- `EMAIL_VERIFICATION_REQUIRED`: 이메일 인증을 완료하지 않은 계정의 보호 API 호출
- `FORBIDDEN`: 시뮬레이션 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `SIMULATION_PARAMETER_NOT_FOUND`: current snapshot에 요청한 exact `inputName`이 없음
- `PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED`: current 상태가 `UNCHANGED`라서 확인할 수 없음
- `CONFLICT`: 선행 migration 또는 확인 저장 중 full-snapshot CAS 충돌
- `VALIDATION_ERROR`: 저장 파라미터 또는 lazy migration 검증 실패
- `LEGACY_PARAMETER_MIGRATION_FAILED`: legacy snapshot을 안전하게 변환할 수 없음
- `UPSTREAM_LAB_ERROR`: 선행 migration에 필요한 Lab 요청이 `503` 이외의 오류를 반환함
- `UPSTREAM_LAB_CONTRACT_ERROR`: 선행 migration에 사용한 Lab 응답 계약이 올바르지 않음
- `LAB_PARAMETER_DICTIONARY_UNAVAILABLE`: 선행 migration에 필요한 Lab 연결 실패, timeout 또는 upstream `503`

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
- 누락 필드가 없으면 legacy 수정 결과의 계산 상태는 `ready`, 하나라도 있으면 `draft`다. 단, 기존 부모가 `running`이면 파라미터와 실행 가능 cache를 반영하면서 lifecycle 상태는 `running`으로 보존한다. 자동 이관은 이 상태를 보존하면서 저장 형식만 canonical로 바꾼다.
- 최신 Lab job 생성은 생성 출처와 무관하게 `parameters.contract="lab_parameter_dictionary_v2"`인 canonical snapshot만 허용한다. PATCH 성공 결과도 이 계약이므로 실행 가능하면 그대로 제출 경계로 진행할 수 있다.
- `draft`, `ready`, `queued`, `running`, `completed`, `failed` 모든 상태에서 수정할 수 있다. 저장소는 서비스가 읽은 full persisted snapshot을 부모 row 잠금 아래 비교하므로 동시 writer가 먼저 바꾼 경우에만 `409`다.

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
- `409`: 동시 snapshot 변경으로 수정 충돌
- `422`: 자동 이관 문맥/값 검증 또는 레거시 PFM payload 전처리 실패
- `502`: 자동 이관 중 Lab dictionary 응답 계약 오류
- `503`: 자동 이관에 필요한 Lab dictionary 조회 일시 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: 동시 상태·snapshot 변경 중 수정 시도
- `VALIDATION_ERROR`: legacy-to-canonical 또는 fallback PFM payload 검증 실패
- `LEGACY_PARAMETER_MIGRATION_CONFLICT`: 동시 변경으로 자동 이관 CAS 실패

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
시뮬레이션 실행 작업 생성을 시도한다. 기본 수동 모드는 사용자가 제목을 정하고, `autoSubmit=true`는 현재 실행 파라미터의 합금계와 조성 비율로 제목을 결정적으로 생성한다. 자동 제출은 예약·반복 제출이나 실행 파라미터 자동 수정 기능이 아니라 현재 요청 한 건의 제목 결정 방식만 바꾼다. 상세 설계와 운영 경계는 [Automatic Job Title Submission](./automatic_job_title_submission.md)을 함께 따른다.

Request Header:
- `Authorization: Bearer {accessToken}` (`string`, required): 이메일 인증을 완료한 로그인 계정의 JWT access token

Response Header:
- `X-New-Access-Token` (`string`, optional): 인증 의존성이 갱신한 access token

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- `autoSubmit` (`boolean`, optional, 기본값 `false`): `false`이면 요청 본문의 사용자 제목으로 기존 수동 제출을 수행한다. `true`이면 본문의 `title` 존재 여부와 값에 관계없이 이를 무시하고 서버가 현재 제출 조성으로 제목을 생성하고 같은 시뮬레이션의 중복 제목에 순번을 붙인다.
- boolean으로 파싱할 수 없는 `autoSubmit` 값은 Controller 호출 전에 FastAPI `HTTPValidationError`의 `{"detail":[...]}` 형식으로 `422`를 반환한다.

Request Body:
- `title` (`string|null`, optional): `autoSubmit=false`에서는 필수이며 가장자리 공백 제거 후 1~200자여야 한다. `autoSubmit=true`에서는 생략할 수 있고 값이 와도 검증·저장에 사용하지 않는다.
- `description` (`string`, optional, 최대 2000자): 실행 조건, 목적 또는 비교 기준 설명. 빈 문자열은 저장 시 `null`로 정규화한다.
- `mpiNodes` (`string[]`, optional, 기본값 `[]`): Lab에 전달할 MPI 노드/슬롯 목록. 빈 배열이면 payload에서 생략해 Lab의 live 자동 배정을 사용한다.
- `tdbFile` (`string`, optional, 최대 255자): TDB 목록 API가 반환한 exact 파일명. 생략하거나 `null`이면 payload에서 생략해 선택 template의 기본 TDB를 유지한다.

요청 본문은 strict/exact shape이며 그 밖의 필드는 `422`다.

```json
{
  "title": "냉각 속도 비교 실험",
  "description": "NDFEB TDB 적용",
  "mpiNodes": [],
  "tdbFile": "NDFEB_minimal.TDB"
}
```

자동 제출 예시:

```http
POST /api/v1/simulations/{simulationId}/jobs?autoSubmit=true
```

```json
{
  "description": "Al-Si 조성 자동 제목 실행",
  "mpiNodes": []
}
```

모드별 `title` 처리:

| `autoSubmit` | `title` | 결과 |
| --- | --- | --- |
| 생략 또는 `false` | trim 후 1~200자 | 정규화한 사용자 제목을 저장한다. |
| 생략 또는 `false` | 생략, `null`, 빈 문자열, 공백뿐 | `422 VALIDATION_ERROR`, `details.field="title"`, `details.reason="required"` |
| 생략 또는 `false` | trim 후 200자 초과 | `422 VALIDATION_ERROR`, `details.reason="max_length"`, `details.maxLength=200` |
| `true` | 생략 또는 `null` | 조성 기반 제목과 필요한 중복 순번을 저장한다. |
| `true` | 문자열 | 문자열 길이와 내용에 관계없이 사용하지 않는다. JSON 타입이 문자열/`null`이 아니면 strict DTO `422`다. |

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

`autoSubmit=true` 성공 응답 예시:

```json
{
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "title": "Al-3wt%Si",
  "description": "Al-Si 조성 자동 제목 실행",
  "status": "submitted",
  "submittedAt": "2026-09-04T12:00:00+09:00",
  "labJobId": "a1b2c3d4",
  "warnings": [],
  "expectedProcessCount": null
}
```

Response Fields:
- `jobId`: 실행 작업 UUID
- `simulationId`: 대상 시뮬레이션 UUID
- `title`: 최종 실행 작업 제목. 수동 모드는 trim한 사용자 값, 자동 모드는 `Al-2wt%Si` 같은 조성 제목이며, 중복이면 `Al-2wt%Si (1)`처럼 번호를 붙인다. 저장 이후 목록·검색·수정 API에서는 출처를 구분하지 않는다.
- `description`: 실행 작업 설명, 없으면 `null`
- `status`: 생성 직후 작업 상태
- `submittedAt`: 제출 시각
- `labJobId`: 외부 랩서버 작업 식별자, 없으면 `null`
- `warnings`: 최신 canonical dictionary 경로에서는 자동 보정하지 않으므로 빈 배열
- `expectedProcessCount`: 수동 runtime literal에서 API 서버가 MPI partition을 해석하지 않으므로 `null`. 권위 있는 최종 값은 이후 작업 상세의 `mpiProcesses`

현재 구현 규칙:
- 부모 row의 legacy 파라미터를 실제 제출 검증에 사용하기 전에 access-triggered lazy migration을 실행한다. 변환이 성공하면 canonical snapshot과 preview를 DB에 먼저 저장한 뒤 같은 최신 엔터티로 제출을 계속한다.
- 수동 PUT, 검증된 LLM 응답 또는 자동 이관으로 `parameters.contract="lab_parameter_dictionary_v2"` snapshot을 저장해 실행 가능해진 시뮬레이션만 제출할 수 있다.
- 부모 시뮬레이션이 `running`이거나 같은 시뮬레이션에 `submitted`, `pending`, `running` 작업이 이미 있어도 독립된 새 작업을 만들 수 있다. 각 요청은 고유 Job UUID, Lab `simulation_name`과 불변 제출 snapshot을 가진다.
- 새 작업 생성 precondition은 canonical 실행 계약, `isExecutable=true`와 부모 잠금 전후 parameter snapshot 일치다. 기존 Job 상태와 부모의 과거 `queued`/`completed`/`failed` 값은 제출을 차단하지 않는다.
- 사용자 제목과 설명은 Lab payload와 분리해 `simulation_jobs`에 저장한다. 기본 `autoSubmit=false`에서는 사용자 제목이 필수이고 가장자리 공백을 제거해 저장한다.
- `autoSubmit=true`에서는 DTO의 `title`을 무시하고 `WorkbenchExecutionJobTitleService`가 canonical 조성에서 제목을 계산한다. 제목 생성용 LLM·proxy·chat worker 호출과 전용 환경변수는 제거됐다. 제목 해석 중 손상되거나 중복된 canonical 항목이 확인되면 `422 VALIDATION_ERROR`로 거부하며 마지막 값으로 덮어쓰지 않는다.
- `NABT`의 활성 원소 수를 읽고 `AB1`을 잔량 기지 원소로, `AB2..ABn`과 `WF2..WFn`을 각 용질과 질량분율로 사용한다. 5원계·8원계·10원계도 같은 수치 index 순서로 모든 성분을 표시하며 binary/ternary로 축약하지 않는다. 실제 실행 가능한 원소 수는 live Lab 검증이 결정한다.
- 현재 Lab `WFn`은 질량분율(`0 <= w < 1`)이며 몰분율이 아니다. 제목은 `100*w`를 `wt%`로 표시한다. `parameterLabel`, 몰부피, 상 이름이나 자연어 제목으로 몰비를 추측하거나 `mol%`/`at%`로 재표기하지 않는다. 몰분율·원자분율 입력은 현재 별도 계약이 없으며 `2mol%`, `1:2` 같은 runtime literal은 제목 생성에서 거부한다.
- Fortran `D`/`E` 지수를 Decimal로 해석하며 float 오차·반올림 없이 소수점을 두 자리 옮긴다. 용질 합은 정확히 `1` 미만이어야 한다. 원소는 표준 기호(`AL -> Al`, `SI -> Si`, `ND -> Nd`)로 표시하며 Lab 전용 `BB`는 제목에서만 `B`로 표시한다. 원래 parameter literal과 실행 payload는 바꾸지 않는다.
- `NABT`, 활성 `ABn`/`WFn`이 null 또는 생략이면 선택 template 상세의 검증된 현재 기본값을 조회한다. 명시된 non-null 값이 기본값보다 우선하며 null을 0으로 추측하지 않는다. dictionary version과 저장된 non-null template version이 조회 결과와 다르면 `422 VALIDATION_ERROR`다.
- 기본값을 이용한 제목은 조회한 `inputTemplateVersion`을 해당 Job의 Lab outbound `input_template_version`에 고정한다. 부모 parameter/final snapshot을 기본값으로 덮어쓰지 않으며, 제목 생성 이후 template가 바뀌면 Lab precondition으로 제출을 거부한다. 모든 조성값이 명시되어 있으면 제목을 위해 template를 조회하지 않는다.
- 같은 `simulationId`의 모든 저장 Job 제목(수동, 실패·취소 attempt 포함)을 exact 비교한다. 처음은 `Al-2wt%Si`, 이후는 `Al-2wt%Si (1)`, `(2)`이며 현재 저장된 동일 기본 제목의 최대 순번 다음을 사용한다. 다른 시뮬레이션과는 번호를 공유하지 않는다. 제목 변경·삭제 이력을 위한 영구 counter는 없으며, 현재 남은 번호 사이의 빈 번호를 채우지 않는다.
- 서비스가 번호 후보를 선택하고 Repository가 부모 행 잠금 안에서 snapshot과 제목 미사용을 함께 검증한 뒤 INSERT한다. 동시 제출에서 번호만 충돌하면 rollback하고 최대 10회 재선택하며 Lab create는 반복하지 않는다. 소진 시 `409 CONFLICT`, `details.reason="title_allocation_conflict"`다. 수동 제목 저장·수정에 전역 unique 제약을 추가하지 않는다.
- 조성을 확정할 수 없거나 원소·분율·합계가 유효하지 않거나 접미사 포함 제목이 200자를 넘으면 잘라내거나 추측하지 않고 `422 VALIDATION_ERROR`, `details.source="automatic_job_title"`, `field`, `reason`을 반환한다. 이 단계의 실패는 새 Job/event 또는 Lab create를 만들지 않는다. 앞서 성공한 lazy migration과 dictionary/TDB 조회는 이미 수행됐을 수 있다.
- 제목 생성 뒤 parent parameter CAS가 실패하면 `409 CONFLICT`로 중단한다. 같은 revision의 동시 요청은 서로 다른 번호와 고유 Job UUID로 독립 실행을 만든다. 제목 원문·조성값은 운영 로그 summary에 추가하지 않는다.
- 공식 case가 없는 구 typed/raw snapshot은 고정 reference `alsi_dendritic`을 뼈대로 자동 변환한다. unknown 값이나 충돌이 있는 snapshot은 전체 변환 실패로 원본을 유지한다.
- 제출 직전에 case family, 두 version 형식, identity 중복과 runtime literal 안전성을 다시 검사한다. 기존 snapshot의 `inputTemplateVersion` 키 누락은 optional precondition 미사용으로 호환한다.
- canonical 경로는 생성 출처와 `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED` 값에 무관하게 `SimulationPayloadPreprocessor`를 우회한다. `value`의 `string|null`을 숫자·boolean·원소·phase alias로 바꾸거나 MPI 값을 추론하지 않는다.
- Lab payload는 `simulation_name`, `alloy_type`, `input_template`, 선택적 `input_template_version`, `parameter_dictionary_version`, `parameters`, 선택적 `mpi_nodes`와 선택적 `tdb_file`만 포함한다. `parameters[]`는 `input_name`, required exact `actual_input_name`, nullable `parameter_label`, `value` exact shape다. persistence `contract`, `_migrationAudit`과 `_parameterGenerationStatuses`는 포함하지 않는다.
- 저장된 `inputTemplateVersion`이 non-null이면 같은 문자열을 `input_template_version`으로 전달한다. `null`이거나 기존 snapshot에 키가 없으면 해당 optional 필드를 생략한다. 단, 자동 제목이 template 조성 기본값을 사용한 Job은 조회한 버전을 제출 precondition으로 고정한다.
- `mpiNodes`가 비어 있으면 `mpi_nodes`를 생략하고, 값이 있으면 문자열 배열을 순서대로 전달한다.
- non-null `tdbFile`은 현재 TDB catalog에서 exact membership을 확인한다. template/family 기반 대응 규칙은 적용하지 않으며, 목록에 없는 값은 로컬 attempt와 Lab 제출을 만들기 전에 `422`다.
- `tdbFile`이 생략되거나 `null`이면 catalog를 조회하지 않고 `tdb_file`도 보내지 않아 선택 template의 기본 TDB를 유지한다.
- 제출 전에 정확한 `lab-simulation-request.json` outbound snapshot을 보장한다. 기본 preview에는 실행 옵션이 없으므로 `tdb_file`이 없고, 실제 제출 snapshot에는 사용자가 선택한 경우에만 exact `tdb_file`이 포함된다. 실제 `AA_PFM_input.TXT`, 최신 dictionary version/identity, 제공된 template version과 현재 raw file 일치, case baseline, TDB/runtime dependency는 Lab Server가 job 생성 요청에서 최종 검증한다.
- 랩서버 명세의 `user_uuid` 는 별도 랩서버 계정 식별자가 아니라 API 서버에서 사용하는 사용자 UUID를 의미한다. 제출 시에는 인증 사용자 UUID를 사용하고, 기존 랩 작업 조회/취소/결과 조회 시에는 해당 작업 소유자 UUID를 사용한다.
- 랩 Gateway로 실행 제출 요청을 보낸다. `lab_server_api_docs.md` 기준 `POST /api/v1/users/{userUuid}/simulations`만 사용하고 PFM 8001 포트를 직접 호출하지 않는다. `parameters[]`에는 uppercase `input_name`, current dictionary exact `actual_input_name`, nullable `parameter_label`, `string|null` `value`를 보내며 구 `parameter_name`/`occurrence`, typed field와 top-level raw assignment key는 보내지 않는다.
- 제출 timeout은 60초이며 원격 resource 중복을 막기 위해 자동 재시도하지 않는다. 업스트림 성공 응답은 `status="accepted"`, 8자리 영숫자 `simulation_id`, 요청과 같은 `user_uuid`/`simulation_name`, non-empty `message`, nullable `app_directory` 계약을 모두 검증한다.
- Lab 공통 헤더는 API key 인증을 포함하고 현재 API 요청 ID가 `[A-Za-z0-9._:-]{1,128}`이면 `X-Request-ID`로 전달한다. 부적합한 요청 ID는 전달하지 않으며 credential과 runtime literal은 로그에 기록하지 않는다.
- 실행 취소는 Gateway 모드에서 `lab_server_api_docs.md` 기준 경로인 `POST /api/v1/users/{userUuid}/simulations/{labJobId}/stop` 을 사용한다.
- 상태 상세 GET은 30초, 중지 POST는 60초 timeout을 사용한다. 상태 응답의 identity/lifecycle/progress/MPI shape와 중지 응답의 exact root, non-empty root `message`, terminal `stopped_at`, `stop_result`의 app/runtime 식별자·노드 PID 배열·오류 배열·status 조합이 맞는 경우에만 로컬 상태를 변경한다. `stop_result.nodes[].message`는 필수 문자열이지만 Lab의 정상 응답에서 빈 문자열일 수 있다.
- API 서버는 외부 호출 전에 새 UUID를 생성하고, 그 값을 public `jobId`와 Lab 제출 이름 suffix에 함께 사용한다. Lab `simulation_name`은 정규화한 시뮬레이션 제목과 UUID 앞 8자리로 결정되며, 동일 로컬 attempt의 제출 snapshot 안에서 바뀌지 않는다.
- `MysqlSimulationJobRepository.save_if_parameter_snapshot_matches()`는 부모 `simulations` 행을 `FOR UPDATE`로 잠근 트랜잭션에서 현재 내부 `parameters_json`과 제출 준비 시 읽은 내부 기대 snapshot의 exact 일치, `SUBMITTED` attempt INSERT를 함께 수행한다. 자동 모드에서는 같은 부모의 동일 제목 존재 여부도 잠금 안에서 확인하며 기존 Job 상태는 제출 제한에 사용하지 않는다. 내부 parameter precondition에는 optional migration fingerprint와 generation status map이 유지되지만, job의 공개 `parameterSnapshot`/`finalParameterSnapshot`을 만들 때는 둘 다 제거한다. 따라서 동시에 들어온 제출 요청은 부모 잠금으로 직렬화된 뒤 snapshot이 같으면 각각 외부 호출 단계로 진행하며, 동시 수동 PUT이 먼저 저장됐으면 과거 snapshot 제출은 `409`로 중단한다.
- 외부 호출 전 attempt에는 `labJobId=null`, 제출할 정확한 payload와 입력 snapshot, `latestProgressData.submissionState="awaiting_upstream_response"`를 저장한다. 이 `submitted` 행은 해당 요청 재조정 상태를 보존하지만 별도 Job 제출을 막지 않는다.
- 업스트림의 `accepted`는 job 등록 수락일 뿐 background materialization/build/run 성공을 뜻하지 않는다. 정확히 일치하는 `user_uuid`, 저장한 `simulation_name`, 비어 있지 않은 `simulation_id`가 확인되면 기존 attempt에 `labJobId`를 연결하고 `submissionState="accepted"`를 저장한다. 부모 시뮬레이션은 자식 중 `running`이 있으면 `running`, 없으면 `ready` 또는 `draft`로 동기화한 뒤 HTTP polling 또는 WebSocket으로 terminal 상태까지 동기화한다.
- 제출 성공으로 인정하려면 upstream 응답의 `status`가 정확히 `accepted`이고 `simulation_id`가 비어 있지 않으며 `user_uuid`와 `simulation_name`이 요청 값과 정확히 일치해야 한다. HTTP `200`이어도 하나라도 만족하지 않으면 malformed upstream 응답으로 분류해 accepted로 연결하지 않고 `502 UPSTREAM_LAB_ERROR`를 반환한다.
- Lab raw state는 `pending -> pending`, `building/running/stopping -> running`, `completed -> completed`, `failed -> failed`, `stopped -> cancelled` 로 public job 상태에 매핑한다.
- 내부 검증 또는 사용자 요청 값에 대한 업스트림 `422`는 `422 VALIDATION_ERROR` 로 변환한다. 공식 case baseline, TDB, runtime dependency 또는 build/run 계층 실패는 필드 입력 오류로 꾸미지 않고 `502 UPSTREAM_LAB_ERROR` 또는 수락 후 job `failed`와 `errorMessage`로 노출한다.
- timeout, connection reset, malformed accepted 응답, `409`, `502`/`503`/`504`/`530`처럼 원격 생성 여부가 불명확한 실패에서는 attempt를 `submitted`로 유지하고 `submissionState="reconciliation_required"`로 표시한다. 부모는 자식 `running` 집계 상태를 유지한다. 별도 Job 생성은 허용하지만 동일 HTTP 요청은 blind retry하지 않는다.
- 작업 조회·상태 동기화는 API key, 고정 30초 timeout과 읽기 재시도 정책으로 `GET /api/v1/users/{userUuid}/simulations`를 호출해 저장된 `simulation_name`으로 Lab 작업 목록을 재조정한다. Exact match가 한 건이면 그 `simulation_id`를 기존 attempt에 연결하고, 정상 목록에서 미생성이 확정되면 attempt를 `failed`로 끝낸 뒤 제출 전 시뮬레이션 상태를 복원한다. 둘 이상 일치하거나 목록 계약이 malformed이거나 호출이 실패하면 `not_found`로 강등하지 않고 불명확 attempt를 `submitted`로 유지한다.
- 부모 시뮬레이션 status partial writer는 특정 Job의 최신 여부나 parameter revision을 사용하지 않는다. DB UPDATE 한 문장에서 같은 부모의 `simulation_jobs.status='running'` 존재 여부를 평가해 하나라도 있으면 `running`, 없으면 부모 `is_executable`에 따라 `ready` 또는 `draft`를 저장한다. 따라서 과거 Job 종료 동기화가 다른 실행 중 Job의 부모 `running`을 덮어쓰지 않는다.

Status Code:
- `201`: 제출 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 실행 가능한 canonical snapshot이 아니거나 제출 준비 이후 parameter snapshot이 변경됨 또는 자동 제목 번호 경합 재시도 소진
- `422`: 요청 본문 형식 오류, 현재 catalog에 없는 `tdbFile`, 시뮬레이션 파라미터 또는 자동 제목 조성·버전·길이 검증 실패
- `502`: Lab 제출 또는 자동 제목 기본값 조회의 업스트림 연동·응답 계약 실패
- `503`: 자동 제목 기본값, 자동 이관 dictionary 또는 선택 TDB catalog 조회 일시 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: 실행 가능한 canonical snapshot 미충족 또는 잠금 전후 parameter snapshot 불일치
- `VALIDATION_ERROR`: 수동 snapshot 계약 위반, stale dictionary version, 현재 catalog에 없는 `tdbFile`, 알 수 없거나 중복된 public identity 또는 안전하지 않은 runtime literal
- `LEGACY_PARAMETER_MIGRATION_CONFLICT`: 동시 변경으로 부모 snapshot 저장 실패
- `legacy_contract_not_supported`: 옮길 runtime 값도 공식 case도 없는 빈 legacy row를 canonical PUT 없이 제출하려는 경우의 validation reason
- `UPSTREAM_LAB_ERROR`: 랩서버 제출 실패

자동 조성 오류 예시:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "조성 파라미터로 자동 제목을 확정할 수 없습니다. 조성을 확인하거나 수동 제목으로 제출해 주세요.",
    "details": {
      "source": "automatic_job_title",
      "field": "WF2",
      "reason": "mass_fraction_required"
    }
  }
}
```

클라이언트 재시도 규칙:
- 자동 제목 `422`는 표시된 조성·버전을 확인하거나 수동 제목으로 제출한다. `409`는 최신 simulation detail과 작업 목록을 조회한 후 재제출한다.
- 제목 기본값 조회 실패는 Job 생성 이전의 실패다. Lab template 상세의 `SIMULATION_INPUT_TEMPLATE_NOT_FOUND`(`404`), `UPSTREAM_LAB_ERROR`/`UPSTREAM_LAB_CONTRACT_ERROR`(`502`), `LAB_SIMULATION_INPUT_TEMPLATE_UNAVAILABLE`(`503`) 계약을 따른다.
- Lab submit의 `502 UPSTREAM_LAB_ERROR`는 로컬 reconciliation attempt가 남을 수 있으므로 자동 재전송하지 않는다.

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
- `upstreamDetail`: Lab 422 응답의 `detail`. endpoint에 따라 배열, 문자열 또는 객체일 수 있으며 컨테이너 형태는 보존한다. 다만 credential, canonical parameter runtime literal과 내부 경로·URL은 응답 전에 정제한다.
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
- `labApiKeyConfigured`: 랩 API Key 헤더 설정 여부. `PFM_LAB_SERVER_API_KEY`를 우선 사용하고, 값이 없으면 `LAB_SERVER_API_KEY`, legacy `GATEWAY_API_KEY` 순서로 호환 별칭을 사용한다.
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
- 로컬 job이 이미 `completed` 또는 `failed`이고 MPI snapshot이 있어도 `sync=true`는 상태 상세를 다시 조회한다. Lab이 서로 다른 terminal 상태를 반환하면 job과 job event를 교정하고 부모는 전체 자식 `running` 집계로 보정한다. stale non-terminal 응답은 기존 terminal snapshot을 되돌리지 않는다.
- `sync=false` 이면 랩서버를 호출하지 않고 `simulation_jobs` 캐시만 반환한다.
- 직전 랩서버 상태 상세 동기화에서 `502`, `503`, `504`, `530` 같은 일시 업스트림 실패가 발생한 `jobId` 는 짧은 메모리 쿨다운 동안 재동기화를 건너뛰고 DB 캐시를 반환할 수 있다.
- 결과 메타데이터(output summary/fields/log/basic) 동기화는 비싼 작업이므로 본 엔드포인트에서는 수행하지 않으며, 결과 도메인 엔드포인트(`GET /simulations/{id}/results` 등)에서만 발생한다. 결과 도메인 동기화도 이미 가져온 랩서버 status 가 `running`/`pending` 이면 active job 과 부모 시뮬레이션 상태를 함께 보정한다.
- 부모 시뮬레이션 상태는 최신 실행 하나가 아니라 모든 자식 Job의 `running` 존재 여부를 대표한다. 과거 job 동기화도 집계 UPDATE를 수행하므로 다른 실행 중 Job이 있으면 부모 `running`을 유지한다.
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

## WS /api/v1/simulations/{simulationId}/events/ws

설명:
시뮬레이션 하위 Job 생성·상태와 output 기반 결과 준비 여부를 `jobs` 채널의 전체 snapshot으로 전달한다. 기존 Job 목록·상세 HTTP API는 유지된다.

인증:
- `Authorization: Bearer <accessToken>` 헤더 또는 `accessToken` 쿼리를 허용한다.

Request Path:
- `simulationId` (`string`, required): 소유한 시뮬레이션 UUID

Request Query:
- `accessToken` (`string`, optional): 브라우저 WebSocket 인증용 JWT access token
- `pollIntervalSeconds` (`number`, optional, default `2.0`, range `1.0..60.0`): Lab 작업 목록과 DB snapshot 확인 주기

Client Message:
- 없음

Server Event:

```json
{
  "type": "snapshot",
  "channel": "jobs",
  "resourceId": "simulation-uuid",
  "sequence": 1,
  "occurredAt": "2026-08-31T13:00:00+09:00",
  "data": {
    "simulation": {
      "simulationId": "simulation-uuid",
      "title": "Al-Si run",
      "status": "running",
      "chatSessionId": "chat-session-uuid",
      "simulationType": "manual",
      "alloySystem": "Al-Si",
      "composition": null,
      "parameters": {},
      "isExecutable": true,
      "missingFields": [],
      "warnings": [],
      "createdAt": "2026-08-31T12:00:00+09:00",
      "updatedAt": "2026-08-31T13:00:00+09:00"
    },
    "jobs": [
      {
        "jobId": "job-uuid",
        "simulationId": "simulation-uuid",
        "title": "run 1",
        "description": null,
        "resultId": null,
        "labJobId": "a1b2c3d4",
        "status": "running",
        "progress": 42.5,
        "currentStep": "solver",
        "mpiNodes": ["i003:5"],
        "mpiProcesses": 5,
        "parameterSnapshot": {},
        "finalParameterSnapshot": {},
        "inputFile": null,
        "submittedAt": "2026-08-31T12:30:00+09:00",
        "startedAt": "2026-08-31T12:31:00+09:00",
        "finishedAt": null,
        "errorMessage": null
      }
    ],
    "outputCounts": {
      "job-uuid": 3
    },
    "resultReadyJobIds": ["job-uuid"]
  }
}
```

Server Event Fields:
- 공통 `type`, `channel`, `resourceId`, `sequence`, `occurredAt` 규칙은 chat event WebSocket과 같다.
- `data.simulation`: `GET /api/v1/simulations/{simulationId}`와 동일한 공개 시뮬레이션 DTO
- `data.jobs[]`: 각 Job의 `GET /api/v1/jobs/{jobId}?sync=false`와 동일한 상세 DTO
- `data.outputCounts`: API 서버 Job UUID별 Lab `output_count` 0 이상 정수
- `data.resultReadyJobIds`: `output_count > 0`이거나 이미 `resultId`가 생성된 Job UUID 목록. 클라이언트는 이 이벤트 뒤 기존 결과 목록 API 또는 Result WebSocket으로 결과 리소스를 확인한다.

현재 구현 규칙:
- 한 주기에서 Job마다 상태 상세 API를 호출하지 않는다. Lab `GET /api/v1/users/{user_uuid}/simulations`를 한 번 호출하고 `labJobId`로 로컬 Job과 매핑한다.
- 목록 계약 검증 후 기존 상태 매핑·단조 전이·부모 상태 집계 로직을 재사용한다.
- 부모 시뮬레이션은 자식 Job 중 `running`이 하나라도 있으면 `running`, 없으면 `isExecutable`에 따라 `ready` 또는 `draft`다.
- 공개 Job 상세 응답은 Job 목록 1회와 해당 Job ID들의 Result 배치 조회 1회로 조합하며 Job별 상세·Result 단건 조회를 반복하지 않는다.
- Lab 목록의 모든 Job 상태를 먼저 반영한 뒤 부모 상태를 정확히 한 번 집계한다. 집계된 `status`와 유효 `lastExecutedAt`이 현재 값과 같으면 부모 행과 `updatedAt`을 갱신하지 않는다.
- 최초는 `snapshot`, 전체 data 변경 시 `updated`, 15초간 변경이 없으면 `system` heartbeat를 보낸다.
- 같은 `accountId`, `simulationId`, `pollIntervalSeconds` 구독은 process-local producer 하나를 공유한다. 각 연결은 최신 `jobs` 상태를 자기 sequence의 snapshot으로 시작하며 느린 구독자는 최신 채널 상태 하나만 보관한다.
- downstream 전송이 10초를 넘으면 해당 연결만 `WEBSOCKET_CLIENT_TOO_SLOW`과 `1013`으로 종료한다.

Close Code:
- `1000`: 정상 종료
- `1008`: 인증·소유권·리소스·Query 검증 실패
- `1011`: Lab 목록 또는 내부 처리 실패
- `1013`: downstream 전송 제한 시간 초과

Error:
- `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`: 인증·접근·리소스 실패
- `UPSTREAM_REQUEST_ERROR`: Lab 작업 목록 조회 또는 계약 검증 실패
- `WEBSOCKET_CLIENT_TOO_SLOW`: 이벤트 전송 제한 시간 초과. 공개 error 전송을 시도하며, 수신 여부와 무관하게 close code `1013`이 최종 신호다.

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
- 로컬 job이 이미 `completed` 또는 `failed`이고 MPI snapshot이 있어도 `sync=true`는 상태 상세를 다시 조회한다. Lab이 서로 다른 terminal 상태를 반환하면 Lab 값을 기준으로 job 상태와 snapshot을 교정하고, 부모 시뮬레이션은 전체 자식 `running` 집계로 보정하며 job event를 남긴다. stale `pending`/`building`/`running`/`stopping` 응답은 기존 terminal `status`, `progress`, `currentStep`, `errorMessage`, lifecycle 시각과 `latestProgressData`를 보존하고, 타입과 값이 검증된 `mpiNodes`/`mpiProcesses`만 보강한다. 로컬 `cancelled`는 사용자 취소 상태 보호를 위해 상태 상세 재조회 대상에서 제외한다.
- 결과 메타데이터(output summary/fields/log/basic) 동기화는 본 엔드포인트에서 수행하지 않는다. 결과는 사용자가 결과 도메인 엔드포인트(`GET /results/{resultId}` 등)를 조회할 때 동기화된다.
- `resultId` 는 응답 시점에 `simulation_results` 테이블에서 `job_id` 로 조회한 값이다. 결과 레코드가 아직 만들어지지 않았으면 `null` 이며, 이 경우 클라이언트는 `GET /api/v1/simulations/{simulationId}/results` 또는 `GET /api/v1/results/{resultId}` 호출로 결과 생성을 트리거하고 후속 폴링으로 기다린다.
- 부모 시뮬레이션 상태는 최신 실행 하나가 아니라 모든 자식 Job의 `running` 존재 여부를 대표한다. 과거 job 상세 동기화도 집계 UPDATE를 수행하므로 다른 실행 중 Job이 있으면 부모 `running`을 유지한다.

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
- 취소 완료 뒤 부분 결과는 best-effort로 동기화한다. 부모 시뮬레이션 상태는 결과 레코드가 아니라 전체 자식 Job 중 `running` 존재 여부와 `isExecutable`로 재계산한다. 결과 동기화가 실패해도 부모 aggregate 상태 동기화는 수행한다.
- Lab Server 가 `202 stop_pending` 또는 `state=stopping` 계열 응답을 반환하면 로컬 실행 작업은 `RUNNING` 으로 유지하고 `latestProgressData` 에 upstream 응답을 저장하며 `JOB_CANCEL_REQUESTED` 이벤트를 기록한다. 이 응답도 같은 wrapper/raw 사용자·작업 identity와 `status=stop_pending`, `state=stopping`, `stop_result.status=stop_pending` 조합을 모두 만족해야 한다. 이 경우 `cancelledAt` 은 `null` 이고 결과 동기화와 부모 시뮬레이션 terminal 상태 후처리는 실행하지 않는다.
- `stop_result.nodes[].message`는 필수 문자열이지만 빈 문자열도 유효하다. 빈 노드 메시지만으로 정상 `cancelled` 또는 `stop_pending` 응답을 `502 UPSTREAM_LAB_ERROR`로 변환하지 않는다.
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

## GET /api/v1/jobs/{jobId}/integrated-data/timesteps

설명:
CSV 전체를 받지 않고 실제 `NNNN`의 오름차순 unique 목록을 조회한다. `NNNN`은 첫 핵생성 이후 solver step이며 CSV 행 번호나 VTK output label이 아니다. Lab이 발행한 immutable snapshot을 pagination과 다운로드에 재사용한다.

인증·접근:
- `Authorization: Bearer <accessToken>` JWT 인증과 Job 소유자 또는 관리자 권한이 필요하다.
- Path `jobId`: required string, API 서버 Job UUID. 관리자로 요청해도 DB에 저장된 작업 소유자의 Lab namespace를 사용한다.
- 실행 상태·Result 유무로 선차단하지 않는다. 상태/결과 동기화와 DB 변경을 수행하지 않는다.
- Body 없음. Lab API key·Lab 사용자 ID·파일 경로를 공개 입력으로 받지 않는다.

Request Query:

| Field | Type | 필수·기본값·의미 |
| --- | --- | --- |
| `limit` | integer | optional, 기본 500, 1..1000. 다음 페이지에서 변경 가능 |
| `snapshotId` | string | optional. 최초 생략 시 최신 완성 snapshot, 지정 시 같은 snapshot 첫 페이지 |
| `cursor` | string | optional. 지정 시 snapshotId 필수. 이전 nextCursor를 그대로 사용 |

Token은 1..1024 printable ASCII(`!`..`~`)의 opaque string이며 빈 문자열·공백·제어문자를 허용하지 않는다. Query에 URL 인코딩하여 보낸다. 미정의·중복 query와 snake_case 내부 필드명은 422다. 정수 query는 ASCII 십진 숫자로 전달하며 소수·지수·공백 문자열을 정수로 변환하지 않는다.

Request Example:

```http
GET /api/v1/jobs/502e4376-6c98-4098-8876-f489ad2bedf3/integrated-data/timesteps?limit=2
Authorization: Bearer <accessToken>
```

성공 `200 application/json`, `Cache-Control: private, no-store`. 아래 값은 응답 구조를 설명하는 예시이며 token·만료 시각·timestep은 실제 요청에서 받은 값으로 사용한다.

```json
{
  "jobId": "502e4376-6c98-4098-8876-f489ad2bedf3",
  "filename": "integrated_data.csv",
  "snapshotId": "opaque-snapshot-token",
  "snapshotExpiresAt": "2026-09-12T01:10:00Z",
  "timestepColumn": {"name": "NNNN", "valueType": "integer", "meaning": "solver-step"},
  "vtkTimestepRelation": "different-label",
  "totalTimesteps": 3,
  "minTimestep": 100,
  "maxTimestep": 300,
  "timesteps": [100, 200],
  "nextCursor": "opaque-next-cursor"
}
```

위 응답의 다음 페이지 요청은 같은 snapshotId와 반환된 nextCursor를 사용한다. Token은 해석하거나 조립하지 않고 `URLSearchParams` 등으로 URL 인코딩한다.

```http
GET /api/v1/jobs/502e4376-6c98-4098-8876-f489ad2bedf3/integrated-data/timesteps?limit=2&snapshotId=opaque-snapshot-token&cursor=opaque-next-cursor
Authorization: Bearer <accessToken>
```

`nextCursor=null`이면 마지막 페이지다. 다음 페이지에서 limit을 바꾸어도 같은 snapshot을 유지하며, snapshotId만 보내면 해당 snapshot의 첫 페이지를 조회한다.

모든 응답 필드는 required다.

| Field | Type / null | 의미·enum |
| --- | --- | --- |
| `jobId` | string / non-null | 공개 Job UUID |
| `filename` | string / non-null | `integrated_data.csv` |
| `snapshotId` | string / non-null | 실제 사용한 snapshot ID |
| `snapshotExpiresAt` | datetime string / non-null | offset 있는 만료 시각. Lab 발행 후 고정 600초 |
| `timestepColumn` | object / non-null | 아래 원본 열 metadata |
| `timestepColumn.name` | enum string / non-null | `NNNN` |
| `timestepColumn.valueType` | enum string / non-null | `integer` |
| `timestepColumn.meaning` | enum string / non-null | `solver-step` |
| `vtkTimestepRelation` | enum string / non-null | `same-label`, `different-label`, `unverified`. 현재 Lab은 일반 VTK의 solver-step/출력 번호 구분을 뜻하는 different-label을 제공한다. 개별 파일 존재·특별 출력 대응을 검증한 값이 아니다 |
| `totalTimesteps` | integer / non-null | snapshot 전체의 unique label 개수. record 개수 아님 |
| `minTimestep`, `maxTimestep` | integer / nullable | 전체 label의 최소·최대, empty이면 null |
| `timesteps` | integer[] / non-null | 현재 페이지의 오름차순 unique label, 각각 0..2147483647 |
| `nextCursor` | string / nullable | 다음 페이지 cursor, 마지막이면 null |

완성 헤더만 있으면 200, totalTimesteps=0, timesteps=[], min/max/nextCursor=null이다. Cursor만 있는 요청은 query 조합 검증 422이며 Lab을 호출하지 않는다. 형식이 맞는 cursor는 Lab에서 snapshot 확인 후 검증하므로 만료 snapshot이 cursor 오류보다 우선한다. 페이지 조회로 TTL을 연장하지 않는다.

PFM은 Lab 목록을 최대 256 KiB만 읽는다. 필수 필드·타입·enum·시간 offset·범위·unique 정렬·통계·cursor 및 요청 snapshot/limit 일치를 검증한다. 잘못된 Lab JSON을 보정하거나 그대로 공개하지 않고 502로 처리한다. `total_records`, `record_count`, Lab 내부 식별자 등 공개 DTO에 없는 필드는 반환하지 않는다.

오류는 아래 다운로드와 동일한 도메인 envelope·상태를 사용한다. 목록의 cursor 오류는 `422 INTEGRATED_DATA_CURSOR_INVALID`, CSV 스키마 오류는 `502 INTEGRATED_DATA_SCHEMA_INVALID`다.

## GET /api/v1/jobs/{jobId}/integrated-data/download

설명:
실행 작업의 전체 CSV 또는 지정한 solver-step 범위를 원본 bytes로 다운로드한다. 인증·Path·실행 상태 접근 규칙은 위 목록 API와 같다. Request body는 없다.

Request Query:

| Field | Type | 필수·의미 |
| --- | --- | --- |
| `fromTimestep` | integer, 0..2147483647 | 범위 요청 시 필수, 시작 실제 NNNN 포함 |
| `toTimestep` | integer, 0..2147483647 | 범위 요청 시 필수, 종료 실제 NNNN 포함 |
| `snapshotId` | opaque string | 범위 요청 시 필수, 단독 지정 가능. 목록과 같은 token 검증 |

지원하는 요청 조합:

| fromTimestep | toTimestep | snapshotId | 동작 |
| --- | --- | --- | --- |
| 생략 | 생략 | 생략 | 최신 전체 CSV, 기존 query 없는 다운로드와 호환 |
| 생략 | 생략 | 지정 | 지정 snapshot 전체 CSV |
| 지정 | 지정 | 지정 | 양 끝을 포함한 실제 NNNN 범위 CSV |
| 그 밖의 조합 | 그 밖의 조합 | 지정 또는 생략 | query 검증 422, 전체 다운로드로 우회하지 않음 |

범위 조건:

- 시작≤종료이고 두 경계가 snapshot의 실제 목록에 있어야 한다. 역전 또는 없는 경계는 `422 INTEGRATED_DATA_RANGE_INVALID`다.
- 양 끝과 그 사이에 실제 존재하는 모든 label을 포함한다. 동일 경계는 그 timestep의 모든 record를 제공한다.
- 원본에 중복·감소 step이 있어도 해당 record를 모두 포함하고 원본 순서를 유지한다. 다운로드 CSV를 정렬하지 않는다.
- 미정의·중복 query와 잘못된 정수 문자열은 422다. 과거처럼 query를 무시한 전체 파일 200을 반환하지 않는다.

Request Example (위 예시 snapshot의 목록에서 100과 300을 확인한 경우):

```http
GET /api/v1/jobs/502e4376-6c98-4098-8876-f489ad2bedf3/integrated-data/download?fromTimestep=100&toTimestep=300&snapshotId=opaque-snapshot-token
Authorization: Bearer <accessToken>
```

snapshotId만 지정하면 해당 목록과 같은 시점의 전체 파일을 받는다. 동일 timestep 전체 record는 fromTimestep과 toTimestep을 같은 실제 값으로 지정한다. 목록 페이지를 전부 조회해야만 다운로드할 수 있는 것은 아니며, 두 경계가 해당 snapshot에 존재하는지는 Lab이 검증한다.

성공 응답:

- `200`, JSON이 아닌 CSV binary. 행 필터링이며 HTTP byte-range 206이 아니다.
- `Content-Type: text/csv`와 Lab의 원본 charset을 보존한다.
- 전체 `Content-Disposition: attachment; filename="integrated_data.csv"`.
- 범위 `Content-Disposition: attachment; filename="integrated_data_{fromTimestep}_{toTimestep}.csv"`.
- `Content-Length`: 선택 결과의 실제 양수 byte 길이. BOM·원본 헤더 포함.
- `X-Integrated-Data-Snapshot`: 실제 snapshot ID. query 없는 전체도 제공한다.
- `Cache-Control: private, no-store`.
- CORS는 `Content-Disposition`, `X-Integrated-Data-Snapshot`, 기존 `X-New-Access-Token`과 시각화 헤더를 노출한다.

원본 열 순서·공백·숫자 정밀도·지수 표기·BOM·quoting·줄바꿈을 변경하지 않는다. Lab이 quote 밖의 개행으로 완성 record 경계를 판단하고 미완성 tail을 제외한다. PFM은 CSV를 파싱·인덱싱하거나 메모리/디스크에 전체 적재하지 않는다. 같은 snapshot의 전체와 min~max 범위는 각 전송 상한 안에서 동일 bytes다.

### CSV snapshot 수명과 제한

- Snapshot TTL은 Lab 발행 후 고정 600초다. 발행 후 원본 append·교체·truncate·삭제는 이미 확보한 저장본 bytes를 바꾸지 않는다. 매 요청 Job 접근 조건은 다시 확인한다.
- 만료·회수·유실·유효하지 않은 서명은 최신 파일로 대체하지 않고 `409 INTEGRATED_DATA_SNAPSHOT_EXPIRED`로 공개한다. Lab 410을 변환한 결과다.
- 발행 저장본의 무결성 실패는 `409 INTEGRATED_DATA_SNAPSHOT_CHANGED`다. 준비 중 원본 변경은 기존 NOT_READY로 구별한다.
- TTL 안에 읽기·전송 참조를 확보한 전송은 TTL 경과만으로 끊지 않는다. Lab은 별도의 send idle 60초·전체 전송 1800초 제한을 적용한다.
- Lab master 한 호스트의 worker 공용 local 저장소를 사용한다. 다중 호스트 snapshot 저장소를 보장하지 않는다.
- 2026-09-12 참조 계약의 Lab 상한은 전체 다운로드 256 MiB, 목록 원본 scan 1 GiB, 범위 결과 256 MiB, index 128 MiB, header 64 KiB, record 1 MiB다. 이 계약에서는 300 MiB 원본의 작은 범위는 가능하지만 같은 snapshot 전체는 413일 수 있다.
- 같은 참조 계약의 Lab 준비 deadline은 30초, 공용 저장 예산은 4 GiB, snapshot 총 16개/사용자 4개/Job 2개, 준비 동시성 2/다운로드 참조 4/대기 8이다. 현재 서버 설정을 이번 재구현에서 확인한 값은 아니다. 같은 목록·다운로드의 일관성을 유지하려면 받은 ID를 명시적으로 재사용한다.
- 위 Lab 값은 설정 변경에 따라 달라질 수 있으며 기준은 [현재 Lab 명세](../../.codex/ref_docs/lab_server/lab_server_api_docs.md)의 integrated CSV 절이다.

### 공통 오류

전송 시작 전 서비스 오류는 다음 envelope다. query 필드·조합 검증은 기존 FastAPI/Pydantic `{"detail":[...]}` 형태이며 서비스 오류와 구별한다.

```json
{
  "error": {
    "code": "INTEGRATED_DATA_SNAPSHOT_EXPIRED",
    "message": "다운로드 목록의 유효기간이 지났습니다. 목록을 다시 불러와 주세요.",
    "details": {}
  }
}
```

| Status | Error code | Message / 발생 조건 |
| --- | --- | --- |
| 401 | 기존 인증 오류 코드 | JWT 누락·불일치 등 기존 인증 정책 |
| 403 | FORBIDDEN | 해당 리소스에 접근할 권한이 없습니다. Job 접근 불가 또는 유효한 다른 Job/소유자 snapshot |
| 404 | NOT_FOUND | 시뮬레이션 실행 정보를 찾을 수 없습니다. 공개 Job 없음 |
| 404 | INTEGRATED_DATA_NOT_FOUND | 통합 CSV 파일을 찾을 수 없습니다. Lab 작업·CSV 없음 |
| 409 | LAB_JOB_NOT_READY | 아직 랩서버 실행 번호가 없는 실행입니다. |
| 409 | INTEGRATED_DATA_NOT_READY | CSV 스냅샷을 준비할 수 없습니다. 잠시 후 다시 시도해 주세요. 헤더 미완성·준비 중 원본 변경 |
| 409 | INTEGRATED_DATA_SNAPSHOT_EXPIRED | 다운로드 목록의 유효기간이 지났습니다. 목록을 다시 불러와 주세요. 만료·회수·유실·서명 불일치 |
| 409 | INTEGRATED_DATA_SNAPSHOT_CHANGED | CSV 저장본이 변경되었습니다. 목록을 다시 불러와 주세요. 발행 저장본 무결성 실패 |
| 413 | INTEGRATED_DATA_TOO_LARGE | 요청한 CSV 데이터가 랩서버 크기 제한을 초과했습니다. |
| 422 | INTEGRATED_DATA_RANGE_INVALID | 선택한 timestep 범위가 올바르지 않습니다. |
| 422 | INTEGRATED_DATA_CURSOR_INVALID | timestep 목록의 조회 위치가 올바르지 않습니다. |
| 502 | INTEGRATED_DATA_SCHEMA_INVALID | 통합 CSV의 timestep 형식을 확인할 수 없습니다. Lab INVALID_SCHEMA, details.retryable=false |
| 502 | INTEGRATED_DATA_UPSTREAM_ERROR | 랩서버 CSV 조회에 실패했습니다. Lab 인증·응답 계약 오류, details.retryable=false |
| 503 | INTEGRATED_DATA_UPSTREAM_UNAVAILABLE | 랩서버 CSV 조회에 실패했습니다. timeout·일시 장애·준비/저장 예산 부족, details.retryable=true |

Lab 도메인 오류의 `details`에서 제공된 `limit_kind`, `max_bytes`, `max_count`만 검증 후 공개 `limitKind` string, `maxBytes` integer, `maxCount` integer로 옮긴다. 없는 값은 생략하며 내부 경로·원문 메시지·token은 전달하지 않는다. Lab `403`의 `code=FORBIDDEN`은 접두사가 없으며 required `detail`, `retryable=false`, `details`를 검증한 뒤 공개 `403 FORBIDDEN`으로 보존한다. 잘못된 status/code·retryable 조합과 미정의 machine code는 upstream 계약 오류로 처리한다. 오류 본문은 최대 16 KiB만 읽는다.

### 최신 조회의 snapshot 개수 제한

snapshotId 없는 요청은 매번 최신 완성 CSV를 요청한다. PFM은 기존 snapshot을 최신으로 간주해 자동 재사용하지 않는다. 2026-09-22 확인한 개정 Lab 명세에서는 원본 FD·경로 identity와 source version을 확인한 뒤 같은 Job·같은 버전의 유효 snapshot 및 진행 중 생성을 Lab이 공유한다. Raw snapshot의 index를 나중에 추가해도 bytes·token·고정 600초 TTL은 바뀌지 않는다. 원본 변경 시 새 snapshot을 발행하며 기존 유효 token을 quota 확보 목적으로 무효화하지 않는다.

같은 시점의 데이터를 계속 조회할 때는 받은 snapshotId를 명시한다. 개정 명세의 초기 보관 상한은 Job당 128개·사용자당 512개·전체 2048개, 저장 예산 4 GiB다. 이 값은 Lab 환경 설정이며 API 서버가 보장하거나 강제하는 값은 아니다. 포화 시 `503 INTEGRATED_DATA_UPSTREAM_UNAVAILABLE`와 허용된 제한 상세를 전달한다. 과거 2/4/16개 정책의 관측 기록과 수정 요구는 [재구현 기록](../architecture/integrated_data_range_implementation.md)에 남긴다. 현재 배포 서버의 적용값은 별도 운영 확인 대상이다.

### 클라이언트 오류 처리와 재조회

| 응답 | 클라이언트 처리 |
| --- | --- |
| `409 INTEGRATED_DATA_SNAPSHOT_EXPIRED` / `INTEGRATED_DATA_SNAPSHOT_CHANGED` | 저장한 snapshot/cursor·선택 목록을 폐기하고 token 없는 목록 요청부터 재조회한다. 새 목록에서 선택 경계를 다시 확인한다 |
| `422 INTEGRATED_DATA_CURSOR_INVALID` | 같은 유효 snapshot에서 cursor를 생략해 첫 페이지부터 조회한다. snapshot까지 만료됐으면 409 처리로 전환한다 |
| `422 INTEGRATED_DATA_RANGE_INVALID` | 현재 snapshot의 실제 NNNN 목록으로 경계 존재·순서를 수정한다 |
| `422`와 `detail` 배열 | query 이름·중복·정수·필수 조합을 수정한다. 정상 전체 다운로드로 간주하지 않는다 |
| `413 INTEGRATED_DATA_TOO_LARGE` | 제공된 `details.limitKind`, `maxBytes`, `maxCount`를 확인한다. 결과 크기 제한이면 더 작은 범위를 선택할 수 있으나 원본 scan/index 등의 제한에는 같은 해결을 보장하지 않는다 |
| `503 INTEGRATED_DATA_UPSTREAM_UNAVAILABLE` | 일시 장애이므로 잠시 후 재시도한다. snapshot TTL이 지났으면 목록부터 다시 조회한다 |
| `502 INTEGRATED_DATA_SCHEMA_INVALID` / `INTEGRATED_DATA_UPSTREAM_ERROR` | CSV 원본 스키마 또는 Lab 응답 계약 오류로 처리한다. 프론트 경계 입력 오류와 구분한다 |
| 응답 본문 전송 중 오류·취소·길이 불일치 | 부분 파일을 정상 다운로드로 저장하지 않는다. 필요하면 유효 snapshot으로 새 요청을 시작한다 |

API 서버는 오류 발생 시 최신 snapshot이나 전체 CSV로 요청을 자동 대체하지 않는다. 브라우저는 응답 상태 확인뿐 아니라 본문 수신 완료까지 성공해야 파일 저장을 완료한다. 단계별 요청 처리는 [실행 CSV 흐름](../architecture/flow.md#실행-csv-목록범위-다운로드-흐름)을 따른다.

### 연동·스트리밍 경계

- 목록은 Lab `GET /api/v1/users/{user_uuid}/simulations/{lab_job_id}/integrated-data/timesteps`, 다운로드는 동일 prefix의 `/download`에 연결한다.
- 다운로드는 simulation.log 프록시와 같은 `IntegratedDataDownloadController → IntegratedDataDownloadProxyService → LabServerIntegratedDataDownloadClient` 경계를 사용한다. Proxy Service가 `WorkbenchAccessService`로 소유권을 확인하고 public Job UUID를 저장된 `(ownerAccountId, labJobId)`에 매핑한다. Client는 CSV를 파싱하거나 저장하지 않고 열린 upstream stream을 반환한다.
- PFM 공개 camelCase query를 Lab snake_case로 URL 인코딩한다. 서버 인증은 기존 공통 헤더 팩토리에서 구성한다.
- query 없는 최신 전체 다운로드는 Lab `/integrated-data/download`에 물음표나 query parameter 없이 요청해 직접 스트리밍 경로를 사용한다.
- 동기 DB 권한 검사는 worker thread에서 실행한다. 일반 Lab 상태 조회의 host cooldown과 분리된 CSV 전용 가용성 상태를 목록·다운로드에 사용한다. 검증된 `503 INTEGRATED_DATA_UNAVAILABLE`는 CSV 자원 부족으로 처리해 현재 요청에만 반환하고 호스트 장애 대기를 설정하거나 같은 요청 안에서 즉시 재시도하지 않는다. 기존 snapshot이나 다른 Job의 요청은 정상적으로 Lab에 전달할 수 있다.
- connect timeout 최대 10초, read 대기 60초. 기존 재시도 정책은 본문 전송 전까지만 적용한다. 본문 중 이어 붙이기 재시도는 없다.
- CSV 성공 상태·media type·미압축 본문·양수 Content-Length와 snapshot 헤더를 전송 전에 검증한다. 지정한 snapshot과 다른 ID나 헤더 누락은 502이며 파일 응답을 시작하지 않는다.
- 최대 64 KiB 청크로 전달하며 실제 수신 길이가 다르거나 중간 오류가 나면 stream을 실패시킨다. 이미 시작한 응답은 JSON 오류로 바꿀 수 없다.
- 완료·취소·ASGI 오류에서 upstream 응답·클라이언트를 닫는다. CSV 본문과 snapshot/cursor는 로그에 남기지 않는다.

컴포넌트 책임·snapshot 저장·검증 경계는 [아키텍처](../architecture/architecture.md#실행-csv-목록범위-다운로드-구조)를 따른다. 기준 커밋·외부 계약 출처와 이번 정적 확인 범위는 [재구현 기록](../architecture/integrated_data_range_implementation.md)에 구분해 기록한다. 이번 재구현에서 서버 배포나 실제 HTTP QA는 수행하지 않았다.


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
- 업스트림 단일 PFM Lab Server WebSocket handshake에는 실행 제출/취소와 동일한 API Key 헤더 묶음을 전달한다. API Key는 `X-API-Key`와 `Authorization: Bearer` 형식을 함께 지원하며, 필요한 경우 브라우저 호환 헤더와 Cloudflare Access 헤더도 같이 전달한다.
- 인증과 접근 권한 검증이 끝나면 클라이언트 WebSocket을 먼저 `accept` 한 뒤 업스트림 연결을 시도한다. 업스트림 실패 시 에러 JSON 을 보낸 후 `1013` 으로 닫는다.
- 클라이언트에서 업스트림으로 보내는 subscribe/ping/control 메시지는 가공하지 않는다. 클라이언트는 연결 직후 초기 `status`를 받을 수 있지만, 연결 후 10초 안에 반드시 첫 송신 메시지로 `subscribe`를 보내야 한다. 그렇지 않으면 업스트림 protocol timeout 또는 close code `4000`으로 종료될 수 있다.
- 구독 예시는 `{"type":"subscribe","channels":["status","scalars","images","log","outputs","derived_outputs"],"image_fields":["iP1"]}` 다. 인식 채널은 `status`, `scalars`, `images`, `log`, `outputs`, `derived_outputs`이며 image 구독 시 `image_fields`를 함께 지정한다.
- 업스트림이 application-level `{"type":"ping"}`을 보내면 클라이언트는 같은 연결에서 `{"type":"ping"}`을 보낸다. 브라우저 WebSocket 자체 ping frame과 혼용하지 않는다.
- 업스트림 초기 메시지가 `NOT_FOUND` 이거나 첫 메시지 전 조기 종료되면 `.env` 의 `PFM_LAB_MONITOR_WS_MAX_RETRIES`, `PFM_LAB_MONITOR_WS_RETRY_BACKOFF_MS` 설정값 기준으로 재시도한다.
- 양방향 monitor는 클라이언트별 `subscribe`·`update_channels` 상태가 있으므로 fan-out하지 않는다. client→Lab과 Lab→client send는 각각 10초로 제한하고, 한쪽 relay 또는 요청 task가 끝나면 두 relay task를 모두 cancel/gather한다.
- established Lab 연결이 close code `1000` 또는 `1001`로 끝난 경우에만 downstream 정상 종료 `1000`으로 전달한다. 그 밖의 close code 또는 close frame 부재는 안전한 고정 reason과 `1013`으로 변환한다.
- 업스트림에서 클라이언트로 오는 메시지는 raw relay하지 않는다. JSON object만 허용하며 모든 공개 메시지에 API 서버의 `jobId`, `simulationId`를 넣고 Lab `user_uuid`, Lab `simulation_id`, `simulation_name`과 그 밖의 미정의 필드를 제거한다.
- type별 허용 필드는 `status: state/message/mpi_nodes`, `scalar_data: data/is_initial`, `log: lines/total_lines/is_initial`, `log_section: section_id/section/log/total_lines/complete/revision/cursor/has_more/is_initial`, `log_updates: events/next_cursor/reset/has_more`, `image: field/timestep/image_data/image_format/width/height/scalar_range/colormap/is_initial`, `outputs_snapshot: fields/is_initial`, `output_changed: added/removed/is_initial`, `derived_outputs_snapshot: derived_outputs/is_initial`, `derived_output_changed: tool/source_timestep/physical_time/status/created_at/updated_at/started_at/completed_at/error_code/error_message/provenance/previous_status/is_initial`, `error: code/message/detail`, `subscribed`·`channels_updated`: `channels/image_fields`다. `ping`과 `pong`은 추가 payload가 없다.
- 복합 이벤트의 중첩 shape도 Lab 계약대로 검증한다. Lab `outputs_snapshot.fields[]`의 `field/total_timesteps/latest_timestep`과 `fields_truncated`, `derived_outputs_truncated`를 검증하되 공개 응답에는 새 Lab 전용 통계를 노출하지 않는다. `output_changed.added[]`·`removed[]`는 `field/timestep`, `log_updates.events[]`는 discriminator와 `section_id/content/total_lines/complete/revision`, Dohyen record는 문서화된 lifecycle 필드만 유지한다. 각 중첩 객체의 미정의 key는 제거한다.
- Dohyen `provenance`는 열린 객체이므로 임의 allowlist를 적용하지 않는다. Lab 비공개 식별자 key만 제거하고 나머지 원래 key는 유지하되 credential과 내부 절대 경로·URL은 재귀 정제한다.
- 허용된 문자열·중첩 객체도 credential과 내부 경로·URL을 재귀 정제한다.
- binary, JSON이 아닌 text, JSON object가 아닌 메시지는 원문 대신 `type="error"`, `code="UPSTREAM_MESSAGE_FORMAT_ERROR"`인 공개 JSON으로 변환한다.
- 복합 이벤트의 필수 key, 배열·객체·scalar 타입 또는 discriminator가 계약과 다르면 upstream 원문 대신 `type="error"`, `code="UPSTREAM_MESSAGE_CONTRACT_ERROR"`인 공개 JSON으로 변환한다.
- 초기 scalar snapshot의 `data`는 배열일 수 있고 이후 delta의 `data`는 단일 객체일 수 있으므로 프론트는 두 shape를 모두 처리한다.

Response Messages:
- 서버에서 전달하는 모든 정상·오류 메시지는 JSON object다.
- 공개 메시지의 공통 식별자는 `jobId`, `simulationId`이며, 나머지 허용 필드는 위 type별 계약을 따른다.
- 클라이언트가 보내는 subscribe/ping/control JSON은 API 서버가 응답 DTO로 변환하지 않고 업스트림으로 전달한다.
- `log` 구독은 기존 줄 중심 `log`와 함께 최신 bounded section의 `log_section`, 연결별 signed cursor 이후 변경의 `log_updates`를 전달한다. `log_updates.events[].type`은 `append`, `complete`, `section`이며 `next_cursor`, `reset`, `has_more`는 로그 REST cursor 계약과 같다.
- `log_section.log`와 `log_updates.events[].content`는 credential·내부 경로·URL만 정제하고 Lab의 bounded log 본문 길이는 임의로 자르지 않는다.
- `outputs` 구독 직후 Lab의 축약 snapshot을 받으면 API 서버가 paginated output field/file REST catalog를 worker thread에서 조회해 `outputs_snapshot.fields[]`의 기존 field별 전체 실제 timestep 배열로 복원한다. REST 보완이 일시 실패하면 연결을 끊지 않고 Lab snapshot의 최신 label만 기존 배열 shape로 전달한다. 이후 PVTR field/timestep identity 추가·삭제는 `output_changed.added[]`와 `removed[]`로 전달한다.
- `derived_outputs` 구독 직후 `derived_outputs_snapshot.derived_outputs[]`에 Dohyen record를 전달하고, 생성 또는 `queued`, `running`, `completed`, `failed` 전이를 `derived_output_changed`로 전달한다. 완료 content manifest/chunk 조회는 기존 REST API를 그대로 사용한다.

추가 output 이벤트 예시:

```json
{
  "type": "outputs_snapshot",
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "fields": [
    {
      "field": "iP1",
      "timesteps": [0, 10000]
    }
  ],
  "is_initial": true
}
```

```json
{
  "type": "output_changed",
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "added": [{"field": "iP1", "timestep": 20000}],
  "removed": [],
  "is_initial": false
}
```

파생 output snapshot 및 변경 이벤트 예시:

```json
{
  "type": "derived_outputs_snapshot",
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "derived_outputs": [
    {
      "tool": "dohyen",
      "source_timestep": 10000,
      "physical_time": 1.25,
      "status": "running",
      "created_at": "2026-08-31T00:00:00+00:00",
      "updated_at": "2026-08-31T00:00:05+00:00",
      "started_at": "2026-08-31T00:00:01+00:00",
      "completed_at": null,
      "error_code": null,
      "error_message": null,
      "provenance": {}
    }
  ],
  "is_initial": true
}
```

```json
{
  "type": "derived_output_changed",
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "tool": "dohyen",
  "source_timestep": 10000,
  "physical_time": 1.25,
  "status": "completed",
  "created_at": "2026-08-31T00:00:00+00:00",
  "updated_at": "2026-08-31T00:00:10+00:00",
  "started_at": "2026-08-31T00:00:01+00:00",
  "completed_at": "2026-08-31T00:00:10+00:00",
  "error_code": null,
  "error_message": null,
  "provenance": {},
  "previous_status": "running",
  "is_initial": false
}
```

구조화 로그 snapshot 및 변경 이벤트 예시:

```json
{
  "type": "log_section",
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "section_id": "opaque-section-id",
  "section": 3,
  "log": "bounded newest section",
  "total_lines": 120,
  "complete": false,
  "revision": 4096,
  "cursor": "signed-opaque-cursor",
  "has_more": false,
  "is_initial": true
}
```

```json
{
  "type": "log_updates",
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "events": [
    {
      "type": "append",
      "section_id": "opaque-section-id",
      "content": "\nnew line",
      "total_lines": 121,
      "complete": false,
      "revision": 4105
    }
  ],
  "next_cursor": "next-signed-opaque-cursor",
  "reset": false,
  "has_more": false
}
```

Close Code:
- `1008`: 인증 실패, 접근 권한 없음, 실행 작업 없음, `labJobId` 없음
- `1000`: established upstream close code `1000` 또는 `1001`의 정상 종료
- `1013`: 업스트림 랩 모니터링 WebSocket 연결 실패
- `1013`: established upstream 비정상 종료 또는 downstream 전송 제한 시간 초과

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
- `WEBSOCKET_CLIENT_TOO_SLOW`: Lab 이벤트를 downstream으로 10초 안에 전달하지 못함. 공개 error JSON 전송을 시도하며, 수신 여부와 무관하게 close code `1013`이 최종 신호다.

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
- `sync` (boolean, optional, 기본 true): false이면 DB에 저장된 결과만 조회한다. Lab 호출·DB 쓰기·background 동기화를 수행하지 않는다.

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
- `sync=false`의 빈 목록/상세 404는 저장 Result 부재이며 Lab 출력 부재·삭제 증거가 아니다. 최신 상태는 선택 Job의 `POST /api/v1/jobs/{jobId}/result-synchronizations`로 갱신한다. 기존 성공 snapshot을 저장 조회만으로 삭제하지 않는다.
- `sync=true`이면 응답 전에 시뮬레이션에 연결된 모든 `labJobId` 기준으로 랩서버 상태, 출력 요약, 출력 필드만 읽어 `simulation_results` 를 갱신한다. Lab Gateway 가 `502`, `503`, `504`, `530` 같은 일시 장애를 반환하면 기존 `simulation_results` 캐시를 유지하고 현재 동기화만 건너뛸 수 있다.
- 랩서버 작업이 아직 종료되지 않았더라도 출력 파일이나 로그/BASIC 아티팩트가 발견되면 결과 레코드를 먼저 생성할 수 있다.
- 전체 출력 파일 카탈로그는 결과 목록 조회에서 동기화하지 않는다.
- 응답 정렬은 `createdAt DESC` 이다.

Status Code:
- `422`: sync query 형식 오류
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
- `sync` (boolean, optional, 기본 true): false이면 DB에 저장된 결과만 조회한다. Lab 호출·DB 쓰기·background 동기화를 수행하지 않는다.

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
- `summary.logExcerpt`: 조회 시점의 현재 `simulation.log` section snapshot(최대 512 KiB 원본 분할), 없으면 `null`. `/log/sections`의 `total_sections=0`이면 section GET을 생략하고 미생성 상태로 처리한다.
- `summary.logTotalLines`: 위 현재 section의 라인 수, 없으면 `null`.
- `summary.basicExcerpt`: BASIC.DAT tail 텍스트, 없으면 `null`.
- `summary.basicTotalLines`: Lab이 bounded tail window 안에서 확인한 BASIC.DAT 전체 라인 수. 파일이 Lab tail window보다 크거나 값이 없으면 `null`이며, 기존 nullable 프론트 필드 계약은 유지한다.
- `summary.fileCatalogMode`: 파일 카탈로그 노출 모드. 현재 항상 `live` 이며, 이는 결과 detail 응답에서는 출력 파일 목록을 같이 내려주지 않고 필드 파일 목록 API 호출 시점에 lab 서버에서 라이브로 가져온다는 의미다. (백엔드는 출력 파일 메타데이터를 DB 에 보관하지 않는다.)
- `summary.jobStatus`: 실행 작업 상태(`submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`). 해당 실행이 끝났는지 판단할 때 가장 신뢰할 수 있는 필드다. 결과 동기화에서 랩서버 상태가 종료 상태로 확인되면 active 실행 작업의 `summary.jobStatus`도 `completed`, `failed`, `cancelled` 중 하나로 갱신된다. 부모 시뮬레이션은 결과 성공 여부가 아니라 전체 자식 Job의 `running` 존재 여부와 `isExecutable`로 함께 보정된다.
- `summary.simulationStatus`: 부모 시뮬레이션 상태(`draft`, `ready`, `queued`, `running`, `completed`, `failed`). 자식 Job 중 `running`이 하나라도 있으면 `running`, 없으면 `isExecutable`에 따라 `ready` 또는 `draft`로 보정된다. `queued`, `completed`, `failed`는 기존 데이터 호환 값이다.
- `summary.fieldSummaries[].fieldName`: 출력 필드명.
- `summary.fieldSummaries[].cachedFileCount`: 결과 상세 응답에서는 항상 `0` 이다. 라이브 집계는 `GET /results/{resultId}/fields` 또는 필드 파일 목록 호출 시점에 lab 서버에서 합성된다.
- `summary.fieldSummaries[].firstTimestep`: 로컬 DB에 캐시된 해당 필드 첫 타임스텝, 없으면 `null`.
- `summary.fieldSummaries[].lastTimestep`: 로컬 DB에 캐시된 해당 필드 마지막 타임스텝, 없으면 `null`.
- `summary.fieldSummaries[].totalSizeBytes`: 로컬 DB에 캐시된 해당 필드 파일 크기 합계, 없으면 `null`.
- `summary.fieldSummaries[].catalogStatus`: 필드별 카탈로그 상태. 결과 상세 응답에서는 항상 `not_loaded` 이며, 사용자가 필드 목록 또는 필드 파일 목록 엔드포인트를 호출하면 `live` 로 갱신된 응답을 받는다.

현재 구현 규칙:
- `sync=false`의 빈 목록/상세 404는 저장 Result 부재이며 Lab 출력 부재·삭제 증거가 아니다. 최신 상태는 선택 Job의 `POST /api/v1/jobs/{jobId}/result-synchronizations`로 갱신한다. 기존 성공 snapshot을 저장 조회만으로 삭제하지 않는다.
- `sync=true`이면 응답 전에 대상 결과에 연결된 `labJobId` 기준으로 랩서버 상태, 출력 요약, 출력 필드, 로그/BASIC 요약만 다시 읽어 `simulation_results` 를 갱신한다. Lab Gateway 가 일시 장애를 반환하면 기존 결과 캐시를 보존하고 캐시 기준 상세를 반환할 수 있다.
- 최신 랩서버 outputs 요약은 `field_offset/field_limit` page마다 top-level `fields` object, 전체 `total_fields`, deprecated 고정값 `total_size_bytes=0`을 가져야 한다. API 서버는 모든 page의 정렬·중복·일관성을 검증해 합치고 field별 `size_bytes` 합으로 기존 내부 전체 크기를 복원한다. 각 `fields.{fieldName}`은 `timesteps`, `first_timestep`, `last_timestep`, `vtr_files`, `pvtr_files`, `size_bytes`의 non-negative integer 통계를 가진다.
- 기본 상세 조회는 `/outputs/{field}` 를 호출하지 않으며 전체 output 파일 카탈로그를 동기화하지 않는다.
- `files` 배열에는 전체 output 파일 목록을 포함하지 않는다. output 파일 목록은 `GET /api/v1/results/{resultId}/fields/{fieldName}/files` 에서 lazy 조회한다.
- `files` 배열의 input 항목은 연결된 `simulation_jobs`의 제출 시점 Lab request snapshot을 우선 사용한다. 마이그레이션 이전 job처럼 snapshot이 없으면 `simulations.latest_input_*` 값을 legacy fallback으로 사용한다. 이 항목은 실제 Lab-generated `AA_PFM_input.TXT` 다운로드가 아니다.
- 로컬 DB에 이미 캐시된 output 파일이 있으면 `summary.fieldSummaries` 에 캐시된 개수와 first/last timestep 만 집계해서 포함한다.

Status Code:
- `422`: sync query 형식 오류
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
- `totalFiles`: 마지막 동기화된 랩서버 출력 요약의 각 `fields.*.vtr_files + fields.*.pvtr_files` 합계. 캐시 metadata이며 field 접근 허용 근거가 아니다.
- `totalSizeBytes`: 마지막 동기화된 랩서버 출력 요약의 전체 파일 크기. 필드별 live 집계보다 오래될 수 있다.
- `catalogStatus`: 응답 전체의 카탈로그 노출 모드. 현재 항상 `live` 이며, 본 엔드포인트는 출력 필드별 파일 목록을 lab 서버에서 라이브로 가져와 집계한다는 의미다. 결과 파일 메타데이터는 DB 에 보관되지 않는다.

현재 구현 규칙:
- 출력 필드별 집계(파일 수, 첫/마지막 타임스텝, 총 크기) 는 매 호출마다 lab 서버에서 라이브로 합산한다. 비용이 큰 작업이므로 호출자는 결과 화면 진입 시 1 회만 호출하는 것을 권장한다. Lab Gateway 일시 장애는 기존 오류 계약으로 전달하며 빈 목록으로 대체하지 않는다.
- 이 조회는 결과 상태/로그 동기화를 선행하지 않는다. 소유권·Job 연결 확인 후 Lab fields/files를 조회하며 FAILED 상태와 빈/오래된 summary.fields로 차단하지 않는다. Job/Result 실패 상태와 오류 메시지는 변경하지 않는다.
- output 파일 메타데이터는 DB 에 저장하지 않는다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음
- `502`: 랩서버 출력 조회 실패. 일시 장애를 200 빈 catalog로 바꾸지 않는다.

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
      "fileId": "T1VUUFVUfEZFfDEwMDAwfEZFXzAwMDEwMDAwLnB2dHI",
      "name": "FE_00010000.pvtr",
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
- `items[].name`: Lab의 `(field,timestep)` identity로 API 서버가 합성한 `{field}_{timestep:08d}.pvtr` 호환 파일명
- `items[].type`: 항상 `output`
- `items[].fieldName`: 출력 필드명
- `items[].timestep`: Lab output identity가 반환한 실제 timestep label. 연속 index라고 가정하지 않는다.
- `items[].sizeBytes`: 출력 파일 크기, 없으면 `null`
- `page`: 현재 페이지
- `size`: 페이지 크기
- `total`: 조건(필드, 타임스텝 범위)에 맞는 lab 라이브 출력 파일 수.
- `hasNext`: 다음 페이지 존재 여부 `(page * size) < total`.
- `catalogStatus`: 응답 카탈로그 모드. 현재 항상 `live` 이며, 본 엔드포인트는 매 호출마다 lab 서버에서 파일 목록을 가져온다.

현재 구현 규칙:
- Lab Server `/outputs/{field}`는 `offset/limit` pagination과 `timestep` 단건 필터를 지원하며 항목은 `field`, `timestep`, `size_bytes`만 반환한다.
- API 서버는 호출될 때마다 Lab page를 최대 500개씩 끝까지 받아 정렬·중복·identity를 검증한 후 from/to 필터와 기존 page/size 슬라이스를 적용한다.
- Lab에서 제거된 `filename`과 `filepath`를 요구하지 않고, 공개 `name` 및 `fileId`에 넣을 이름은 `(field,timestep)`으로 결정적으로 합성한다. 결과 파일 메타데이터는 DB에 저장하지 않는다.
- 호환성을 위해 `refresh` 쿼리 파라미터는 유지되지만, 캐시가 없으므로 `true`/`false` 어떤 값이든 동작 차이는 없다.
- `size` 는 최대 `100` 으로 제한한다.
- 상태/로그 재동기화와 DB summary.fields 검증을 선행하지 않는다. 실제 Lab 파일 목록의 label만 노출하며 중간 공백을 연속 timestep으로 채우지 않는다. 빈 파일 응답은 live fields로 field 부재(404)와 일치 항목 없음(200)을 구분한다.

Status Code:
- `200`: 조회 성공
- `400`: 타임스텝 범위 오류
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음 또는 출력 필드 없음
- `502`: 랩서버 출력 조회 실패. 일시 장애를 200 빈 catalog로 바꾸지 않는다.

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
- 프론트는 실제 label을 `GET /api/v1/results/{resultId}/fields/{fieldName}/files`의 `items[].timestep`에서 읽고, 선택한 값을 content 경로의 `{timestep}`에 그대로 사용한다.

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
결과 field 의 특정 timestep 시각화 파일 청크 manifest를 조회한다. API 서버는 인증과 결과 접근 권한을 검증한 뒤, 단일 PFM Lab Server `GET /api/v1/pfm/users/{user_uuid}/simulations/{simulation_id}/outputs/{field}/{timestep}/content`로 요청한다. 이 단계에서는 PVTR/VTR 파일 본문을 조회하거나 조합하지 않는다.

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
  "content_version": "9c4b2f0000000000000000000000000000000000000000000000000000000000",
  "chunk_size_bytes": 4194304,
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
- `physical_time`: `outputs/{field}.pvd` 의 `DataSet timestep` attribute 원본 값. PVD 파일 또는 해당 항목이 없으면 `null`. Lab reader는 초로 환산하지 않으므로 실행의 `VTK_TIME_UNIT=s`일 때만 CSV `Time(s)`와 단위가 같다. 파일명 timestep label과도 구분한다.
- `content_version`: 정확히 64자리 lowercase SHA-256 파일 snapshot 식별자. 모든 chunk 요청의 `content_version` query에 그대로 사용한다.
- `chunk_size_bytes`: 랩서버가 정한 청크 최대 크기
- `total_size_bytes`: root PVTR과 VTR piece를 연결한 논리 바이트 스트림의 전체 크기
- `total_chunks`: 1부터 시작하는 전체 청크 개수
- `total_files`: `files` 개수
- `files`: 논리 바이트 스트림에 포함된 root PVTR과 VTR piece 파일 범위 목록
- `files[].file_role`: `pvtr` 또는 `vtr_piece` 파일 역할
- `files[].filename`: 익명 Lab 범위의 배열 순서와 역할로 API 서버가 합성한 기존 프론트 호환 파일명
- `files[].offset_bytes`: 논리 바이트 스트림의 파일 시작 offset
- `files[].size_bytes`: 파일 바이트 크기
- `files[].content_encoding`: `utf-8`
- `files[].media_type`: `application/xml`

현재 구현 규칙:
- 본 엔드포인트는 프론트의 vtk.js 렌더링을 위한 보안 프록시다.
- API 서버는 manifest와 PVTR/VTR 청크를 DB에 저장하지 않으며 여러 청크를 조합하지 않는다.
- Lab 응답을 public DTO로 변환하며 `user_uuid`, `simulation_id`와 미정의 필드는 반환하지 않는다. Lab manifest의 익명 범위에는 root `{field}_{timestep:08d}.pvtr`, piece `{field}_{timestep:08d}_{pieceIndex:04d}.vtr` 이름을 붙여 기존 공개 필드명과 shape를 유지한다.
- 공개 변환 전에 upstream root의 exact field set과 `user_uuid`, `simulation_id`, `field`, `timestep`이 요청 경로와 정확히 일치하는지 확인한다. finite `physical_time`, 64자리 lowercase SHA-256 `content_version`, 최소 64 KiB chunk, 최대 16,384개 파일, 양수 count, 연속된 파일 offset/size와 `total_files == files.length`도 검증하며 하나라도 다르면 `502 UPSTREAM_REQUEST_ERROR`로 처리한다.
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
직전 manifest가 가리키는 논리 바이트 스트림의 1-based 바이너리 청크 하나를 조회한다. 프론트는 `gzip` 쿼리로 원본 또는 gzip 전송을 선택한다. API 서버는 같은 `content_version`과 압축 선택을 Lab Gateway에 전달하고 청크를 조합하지 않는다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `fieldName` (`string`, required): 랩서버 출력 field 이름
- `timestep` (`integer`, required): 실제 output timestep label
- `chunkNumber` (`integer`, required, minimum `1`): manifest의 `1..total_chunks` 범위 청크 번호

Request Query:
- `content_version` (`string`, required): 직전 manifest의 `content_version`
- `gzip` (`boolean`, optional, default `false`): `false`는 원본 바이트, `true`는 gzip으로 압축한 청크를 전송한다. 잘못된 boolean 값은 `422`다.

Request Body:
- 없음

Response `200 OK`:
- `Content-Type: application/octet-stream`
- Body: `gzip=false`이면 원본 논리 bytes, `gzip=true`이면 독립 gzip stream의 압축 bytes

Response Headers:
- `Content-Range`: 전체 논리 스트림에서 현재 청크의 바이트 범위
- `Content-Encoding`: `gzip=true`인 경우 `gzip`; 원본 응답에는 없음
- `Content-Length`: 실제 전송 body의 byte 길이. gzip 응답에서는 압축된 길이
- `Cache-Control: private, no-store, no-transform`: 사용자별 청크의 저장과 중간 프록시 변환을 억제한다.
- `X-Content-Version`: 요청한 snapshot 식별자
- `X-Chunk-Number`: 현재 1-based 청크 번호
- `X-Total-Chunks`: 전체 청크 개수
- `X-New-Access-Token` (`string`, optional): Bearer JWT 인증 시 갱신된 access token

현재 구현 규칙:
- API 서버는 각 프론트 요청마다 대응하는 Lab 청크 하나만 조회하고 반환한다.
- Lab 청크 조회에는 `content_version`과 선택된 `gzip=true|false`를 전달한다. 공개 Cloudflare 경로의 압축 해제를 피하도록 `gzip=true`에는 `Accept-Encoding: gzip`, `gzip=false`에는 `Accept-Encoding: identity`를 보낸다. Lab origin의 `Cache-Control: no-transform`만으로는 Cloudflare의 `identity` 요청 변환을 막을 수 없다. gzip 청크는 압축 형식·전송 길이·압축 해제된 논리 범위를 검증한 뒤 압축 body를 그대로 전달한다. 원본 청크는 논리 범위와 원본 body를 검증한다.
- 같은 사용자·Lab job·일반 output field·timestep의 Lab 청크 요청은 API 프로세스당 최대 2개, 모든 일반/Dohyen 청크 합계는 프로세스당 최대 8개만 동시에 실행한다. 대기 중인 API 요청은 아직 Lab/Cloudflare 요청을 만들지 않는다.
- permit은 한 청크의 내부 HTTP 재시도와 backoff가 모두 끝날 때까지 유지된다. 제한은 process-local이므로 여러 worker/pod에서는 `설정값 × worker 수 × pod 수`로 실제 상한이 증가한다.
- 청크 본문을 UTF-8로 decode하거나 PVTR/VTR 파일로 분리하지 않으며, 다른 청크와 합치지 않는다.
- `Content-Range`와 manifest의 offset/size는 두 모드 모두 압축 해제된 논리 bytes 기준이다. 브라우저 Fetch처럼 `Content-Encoding`을 자동 해제하는 클라이언트는 반환 body를 다시 해제하지 않는다. Raw HTTP body를 받는 클라이언트만 gzip 청크마다 한 번 해제한 뒤 재조립한다.
- `application/octet-stream`, non-empty 논리 body, `X-Content-Version`, `X-Chunk-Number`, `X-Total-Chunks`, `Content-Range`를 검증한 뒤 원본 상태와 메타데이터를 전달한다. 압축 형식·전송 길이·논리 범위가 틀리면 `502 UPSTREAM_REQUEST_ERROR`다.
- manifest 이후 파일이 변경되어 Lab이 `409`를 반환하면 프론트는 기존 청크를 폐기하고 manifest부터 다시 조회한다.
- CORS 응답에서 청크 메타데이터와 `Content-Encoding`, `Content-Length`를 expose한다.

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
terminal 상태(`completed` 또는 `stopped`)인 일반 시뮬레이션 결과에서 사용자가 선택한 실제 output timestep 하나를 Dohyen 심화 분석 도구에 비동기로 요청한다. `stopped` 작업은 선택 timestep의 입력 artifact 검증을 통과해야 한다. 이 요청은 기존 simulation, job, result 레코드를 수정하거나 취소하지 않는다.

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
  "contentVersion": "e14a6b0000000000000000000000000000000000000000000000000000000000",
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
- API 서버는 단일 PFM Lab Server `GET /api/v1/pfm/users/{user_uuid}/simulations/{lab_job_id}/derived-outputs/dohyen/{output_timestep}/content`를 query 없이 호출한다.
- Lab 응답의 작업, `tool=dohyen`, `source_timestep`, `ElectricPotential_V`, snapshot과 익명 파일 범위를 Dohyen 전용 DTO로 검증한다. 배열 순서와 역할로 기존 `filename`을 합성하며 `user_uuid`는 요청 컨텍스트의 소유권 검증에만 사용하고 `simulation_id`와 Lab 내부 경로·URL은 공개하지 않는다.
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
직전 Dohyen manifest가 가리키는 논리 바이트 스트림의 1-based 바이너리 청크 하나를 조회한다. 프론트는 `gzip` 쿼리로 원본 또는 gzip 전송을 선택한다. API 서버는 같은 `content_version`과 압축 선택으로 Lab 청크 endpoint를 호출하고 다른 청크와 결합하지 않는다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `outputTimestep` (`integer`, required, `>= 0`): 분석에 사용한 원본 결과의 실제 output timestep label
- `chunkNumber` (`integer`, required, minimum `1`): manifest의 `1..totalChunks` 범위 청크 번호

Request Query:
- `content_version` (`string`, required, minimum length `1`): 직전 Dohyen manifest의 `contentVersion`
- `gzip` (`boolean`, optional, default `false`): `false`는 원본 바이트, `true`는 gzip 압축 청크를 전송한다. 잘못된 boolean 값은 `422`다.

Request Body:
- 없음

Response `200 OK`:
- `Content-Type: application/octet-stream`
- Body: `gzip=false`이면 원본 논리 bytes, `gzip=true`이면 독립 gzip stream의 압축 bytes

Response Headers:
- `Content-Range`: 전체 Dohyen 논리 스트림에서 현재 청크의 바이트 범위
- `Content-Encoding`: `gzip=true`인 경우 `gzip`; 원본 응답에는 없음
- `Content-Length`: 실제 전송 body의 byte 길이. gzip 응답에서는 압축된 길이
- `Cache-Control: private, no-store, no-transform`: 사용자별 청크의 저장과 중간 프록시 변환을 억제한다.
- `X-Content-Version`: 요청한 snapshot version
- `X-Chunk-Number`: 현재 1-based 청크 번호
- `X-Total-Chunks`: 전체 청크 개수

현재 구현 규칙:
- API 서버는 Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{lab_job_id}/derived-outputs/dohyen/{output_timestep}/content/{chunk_number}?content_version={content_version}&gzip={gzip}`를 호출한다. 공개 Cloudflare 경로에서 `gzip=true`일 때 `Accept-Encoding: gzip`, `gzip=false`일 때 `Accept-Encoding: identity`를 보내며, Lab origin의 `no-transform`만으로 `identity` 요청의 압축 해제를 막을 수 없다. gzip 청크는 압축 형식·전송 길이·해제된 논리 범위를 검증하고 압축 body를 전달한다. 형식이 틀리면 `502 UPSTREAM_LAB_ERROR`다.
- 각 프론트 요청마다 대응하는 Lab 청크 하나만 조회하고 원본 bytes와 필수 네 응답 헤더를 전달한다.
- 같은 사용자·Lab job·Dohyen output timestep의 Lab 청크 요청은 API 프로세스당 최대 2개다. 일반 output 청크와 함께 프로세스 전체 최대 8개 제한을 공유하며, permit 대기 중에는 Lab/Cloudflare 요청을 만들지 않는다.
- permit은 해당 청크의 내부 HTTP 재시도와 backoff까지 포함한다. 제한은 process-local이므로 다중 worker/pod의 전역 상한을 보장하지 않는다.
- 프론트가 같은 version의 청크를 순서대로 연결하고 manifest의 `files[].offsetBytes/sizeBytes` 범위로 PVTR/VTR을 복원한다.
- `Content-Range`와 manifest offset/size는 두 모드 모두 압축 해제된 논리 bytes 기준이다. Fetch 등의 자동 해제 클라이언트는 이중 해제하지 않으며 raw 클라이언트는 각 gzip 청크를 한 번 해제하고 재조립한다.
- Lab이 snapshot 변경 `409`를 반환하면 프론트는 기존 청크를 폐기하고 Dohyen manifest부터 다시 조회한다.
- 청크 메타데이터와 `Content-Encoding`, `Content-Length`는 CORS 응답에 expose된다.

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

## WS /api/v1/results/{resultId}/events/ws

설명:
실행 중 부분 결과의 결과 상세·field 집계·선택 field 파일 목록과 Dohyen 비동기 lifecycle을 하나의 변경 감지형 연결로 제공한다. 기존 결과 HTTP API는 유지된다.

인증:
- `Authorization: Bearer <accessToken>` 헤더 또는 `accessToken` 쿼리를 허용한다.

Request Path:
- `resultId` (`string`, required): 소유한 결과 UUID

Request Query:
- `accessToken` (`string`, optional): 브라우저 WebSocket 인증용 JWT access token
- `channels` (`string`, optional, default `outputs`): 쉼표 구분 `outputs`, `derived_outputs` 중 하나 이상
- `fields` (`string`, optional): `outputs` data에 첫 파일 페이지를 포함할 field 이름. 쉼표 구분 최대 10개, 각 100자 이하
- `outputTimesteps` (`string`, optional): `derived_outputs`에서 추적할 0 이상 timestep. 쉼표 구분 최대 20개
- `pollIntervalSeconds` (`number`, optional, default `3.0`, range `1.0..60.0`): 이전 클라이언트 호환을 위해 허용·검증하지만 Result WebSocket의 REST polling 주기로 사용하지 않는다.

Client Message:
- 없음. 채널과 선택 리소스는 연결 Query로 고정한다.

Server Event `outputs`:

```json
{
  "type": "snapshot",
  "channel": "outputs",
  "resourceId": "result-uuid",
  "sequence": 1,
  "occurredAt": "2026-08-31T13:00:00+09:00",
  "data": {
    "result": {
      "resultId": "result-uuid",
      "simulationId": "simulation-uuid",
      "jobId": "job-uuid",
      "status": "completed",
      "completedAt": null,
      "files": [],
      "summary": {}
    },
    "fields": {
      "resultId": "result-uuid",
      "fields": ["iP1"],
      "items": [
        {
          "fieldName": "iP1",
          "cachedFileCount": 3,
          "firstTimestep": 0,
          "lastTimestep": 20000,
          "totalSizeBytes": 1024,
          "catalogStatus": "live"
        }
      ],
      "totalFiles": 3,
      "totalSizeBytes": 1024,
      "catalogStatus": "live"
    },
    "filesByField": {
      "iP1": {
        "resultId": "result-uuid",
        "fieldName": "iP1",
        "items": [
          {
            "fileId": "opaque-file-id",
            "name": "iP1_20000.pvtr",
            "type": "output",
            "fieldName": "iP1",
            "timestep": 20000,
            "sizeBytes": 512
          }
        ],
        "page": 1,
        "size": 100,
        "total": 3,
        "hasNext": false,
        "catalogStatus": "live"
      }
    }
  }
}
```

Server Event `derived_outputs`:

```json
{
  "type": "updated",
  "channel": "derived_outputs",
  "resourceId": "result-uuid",
  "sequence": 2,
  "occurredAt": "2026-08-31T13:00:03+09:00",
  "data": {
    "resultId": "result-uuid",
    "items": [
      {
        "outputTimestep": 20000,
        "physicalTime": 0.2,
        "status": "completed",
        "createdAt": "2026-08-31T12:59:00Z",
        "updatedAt": "2026-08-31T13:00:03Z",
        "startedAt": "2026-08-31T12:59:01Z",
        "completedAt": "2026-08-31T13:00:03Z",
        "errorCode": null,
        "errorMessage": null
      }
    ]
  }
}
```

Server Event Fields:
- 공통 envelope은 `type`, `channel`, `resourceId`, `sequence`, `occurredAt`, `data`다.
- `outputs.data.result`: 기존 결과 상세 DTO 전체
- `outputs.data.fields`: 기존 field 목록 DTO 전체
- `outputs.data.filesByField`: Query `fields`로 선택한 field별 파일 목록 첫 페이지. 미선택이면 빈 object
- `derived_outputs.data.items[]`: 기존 Dohyen lifecycle DTO 전체. `status`는 `queued|running|completed|failed`
- 15초간 변경이 없으면 `channel=system`, `type=heartbeat`, `data=null` 이벤트를 보낸다.

현재 구현 규칙:
- API 서버는 결과와 Lab 작업 연결 식별자를 worker thread에서 연결당 한 번 조회하고 Lab job monitor의 `outputs`, `derived_outputs` 채널을 구독한다.
- upstream의 축약 `outputs_snapshot`과 최신 500개 제한 `derived_outputs_snapshot`은 구독 활성화 marker로 사용하며, 공개 결과 snapshot은 선택 채널당 최초 한 번만 paginated REST 경계에서 조회한다.
- 최초 연결 이후 `output_changed`, `derived_output_changed`가 실제로 도착한 경우에만 대응 공개 채널 snapshot을 갱신한다. 선택하지 않은 Dohyen timestep 변경은 처리하지 않는다.
- 초기 marker를 기다리는 동안의 변경은 무제한 event 목록으로 쌓지 않는다. `outputs`는 dirty boolean 하나, `derived_outputs`는 선택한 최대 20개 timestep별 최신 record만 보관해 최초 공개 snapshot 뒤 한 번 반영한다.
- `output_changed` 연속 burst는 첫 event 기준 고정된 0.2초·최대 64 event 구간으로 합쳐 `outputs` REST snapshot을 한 번만 갱신한다. 지속 burst도 deadline마다 flush하며 대기 중인 upstream receive task는 timeout에 취소하지 않는다.
- `derived_output_changed`는 Dohyen lifecycle 전체 record이므로 기존 공개 timestep map에 직접 반영한다. 선택한 다른 timestep을 포함한 상태 GET을 반복하지 않으며 `items[]`는 `outputTimesteps` query 순서를 유지한다.
- `pollIntervalSeconds`는 query 호환성만 유지하며 주기적 REST 조회를 예약하지 않는다.
- 한 outputs snapshot에서 결과 동기화는 한 번만 수행하고 field·file 조회는 같은 최신 결과 cache를 재사용한다.
- field 파일은 선택 field마다 최대 첫 100개만 포함한다. `hasNext=true`이면 기존 HTTP pagination으로 다음 페이지를 조회한다.
- 선택 채널들은 worker thread에서 병렬 조회되며, 채널별 JSON이 바뀐 경우에만 `updated`를 보낸다.
- `derived_outputs`를 선택하고 `outputTimesteps`를 생략하면 빈 `items` snapshot을 반환한다.
- 같은 `accountId`, `resultId`, 정규화 `channels`, `fields`, `outputTimesteps` exact 구독은 process-local producer와 Lab monitor 하나를 공유한다. `pollIntervalSeconds`는 실제 polling에 쓰지 않으므로 공유 key에서도 제외한다.
- 재연결 후 다시 온 `outputs_snapshot`은 output 공개 snapshot 재조회 신호로 사용하고, `derived_outputs_snapshot`의 선택 timestep 최신 record는 현재 공개 map에 직접 병합한다.
- transient handshake·close·Lab runtime 오류는 설정된 재시도 예산과 최대 30초 지수 backoff+jitter로 복구한다. 인증·protocol·payload 계약 오류는 즉시 종료한다.
- 연결별 pending은 채널마다 최신 전체 snapshot 하나로 제한하며 sequence와 15초 heartbeat는 공유하지 않는다. 전송이 10초를 넘으면 해당 연결만 `1013`으로 격리한다.

Close Code:
- `1000`: 정상 종료
- `1008`: 인증·소유권·리소스 또는 구독 Query 실패
- `1011`: Lab 결과·Dohyen 호출 실패
- `1013`: downstream 전송 제한 시간 초과

Error:
- `INVALID_WEBSOCKET_SUBSCRIPTION`: 지원하지 않는 채널 또는 제한을 넘은 field/timestep Query
- `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`: 인증·접근·리소스 실패
- `UPSTREAM_REQUEST_ERROR`, `UPSTREAM_LAB_ERROR`: Lab 결과 또는 Dohyen 상태 조회 실패
- `WEBSOCKET_CLIENT_TOO_SLOW`: 이벤트 전송 제한 시간 초과. 공개 error 전송을 시도하며, 수신 여부와 무관하게 close code `1013`이 최종 신호다.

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
- LOG 파일은 Lab `/log/sections`에서 전체 개수를 조회한 뒤 양수일 때만 `/log?section={total_sections-1}`의 최신 section snapshot을 `simulation.log` attachment로 프록시한다. `total_sections=0`이면 section GET 없이 빈 attachment(200)를 반환하며 section ID·cursor를 생성하지 않는다. 개수가 양수인 뒤 실제 조회 사이에 발생한 section 404는 기존 오류 처리 경로를 유지한다. 과거 전체 section을 재조립한 파일이 아니다.
- BASIC.DAT 는 lab 서버 텍스트 엔드포인트(`/basic`) 를 프록시한다. 정상 응답의 `data`, nullable `total_lines`, boolean `has_more`를 검증하되 다운로드 body와 공개 DTO에는 기존 필드만 유지한다.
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
인증된 사용자가 역할과 관계없이 랩서버 Gateway의 워커 노드 개수 모니터링 응답을 조회한다. API 서버는 랩서버 `GET /api/v1/nodes/count` 보호 엔드포인트로 프록시한다.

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
- `502`: 랩서버 노드 모니터링 upstream 호출 실패 또는 응답 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `UPSTREAM_REQUEST_ERROR`: 랩서버 노드 모니터링 응답 처리 실패

구현 규칙:
- Controller는 인증 계정을 Service로 전달만 한다.
- Service는 `user`, `admin`, `kmu_cmsl` 인증 역할을 허용한 뒤 Lab Gateway facade를 호출한다.
- `kmu_cmsl` 역할의 다른 관리자 기능 접근 범위는 변경하지 않는다.
- API 서버는 lab 서버의 `total_nodes`, `checked_at` 응답을 DTO로 변환해 `totalNodes`, `checkedAt`으로 반환한다.

## GET /api/v1/admin/nodes/cpu-usage

설명:
인증된 사용자가 역할과 관계없이 랩서버 Gateway의 워커 노드별 CPU 사용량 모니터링 응답을 조회한다. API 서버는 랩서버 `GET /api/v1/nodes/cpu-usage` 보호 엔드포인트로 프록시한다.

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
- `502`: 랩서버 노드 모니터링 upstream 호출 실패 또는 응답 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `UPSTREAM_REQUEST_ERROR`: 랩서버 노드 모니터링 응답 처리 실패

구현 규칙:
- Controller는 인증 계정을 Service로 전달만 한다.
- Service는 `user`, `admin`, `kmu_cmsl` 인증 역할을 허용한 뒤 Lab Gateway facade를 호출한다.
- `kmu_cmsl` 역할의 다른 관리자 기능 접근 범위는 변경하지 않는다.
- API 서버는 lab 서버의 snake_case 응답을 API 서버 DTO 규칙에 맞춰 camelCase로 반환한다.
- `availableCpuSlots`는 예약 현황 DB의 확정 여유량이나 새 job 수락 보장이 아니라 조회 시점 CPU 사용량 기반 추정치다. 프론트는 capacity 안내용으로만 표시한다.

## WS /api/v1/admin/nodes/monitor/ws

설명:
기존 노드 개수와 CPU 사용량 HTTP API를 변경하지 않고 Lab 노드 상태 resource WebSocket을 하나의 `nodes` 채널로 제공한다. 일반 `user`, `admin`, `kmu_cmsl`을 포함한 모든 인증 역할이 열람할 수 있다.

인증:
- `Authorization: Bearer <accessToken>` 헤더 또는 `accessToken` 쿼리 파라미터를 허용한다.
- `accessToken`은 JWT access token이며 refresh token은 사용할 수 없다.

Request Path:
- 없음

Request Query:
- `accessToken` (`string`, optional): 브라우저에서 `Authorization` 헤더를 보낼 수 없을 때 사용할 JWT access token

Request Body:
- 없음. 연결 후 별도 subscribe 메시지를 보내지 않는다.

Response Messages:
- Lab이 연결 직후 보내는 첫 `node_status`를 `snapshot`으로 전송한다.
- 이후 Lab이 `checked_at`을 제외한 실제 노드 상태 변경을 알릴 때만 `updated`를 전송한다.
- `data.count`는 기존 `GET /admin/nodes/count`, `data.cpuUsage`는 기존 `GET /admin/nodes/cpu-usage` 응답과 동일한 camelCase DTO다.
- `occurredAt`, `data.count.checkedAt`, `data.cpuUsage.checkedAt`은 같은 Lab 확인 시각이다.

```json
{
  "type": "snapshot",
  "channel": "nodes",
  "resourceId": "nodes",
  "sequence": 1,
  "occurredAt": "2026-08-31T12:00:00Z",
  "data": {
    "count": {
      "totalNodes": 1,
      "checkedAt": "2026-08-31T12:00:00Z"
    },
    "cpuUsage": {
      "totalNodes": 1,
      "checkedAt": "2026-08-31T12:00:00Z",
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
  }
}
```

현재 구현 규칙:
- API 서버는 Gateway API Key 인증 헤더와 10초 handshake timeout, 50MB message 상한으로 Lab `WS /api/v1/ws/nodes/status`에 직접 연결한다.
- 기존 `GET /api/v1/admin/nodes/count`와 `GET /api/v1/admin/nodes/cpu-usage`는 변경하지 않는다.
- 공개 WebSocket은 polling interval query나 서버 내부 REST polling을 사용하지 않는다.
- Lab의 `node_status`만 허용하고 snake_case payload를 기존 공개 노드 DTO의 camelCase로 변환한다.
- API 프로세스의 모든 node downstream은 Lab upstream 하나를 공유하고, sequence와 15초 heartbeat만 연결별로 생성한다. 재연결 초기 snapshot에서 `checkedAt`만 달라진 경우에는 updated를 만들지 않는다.
- transient handshake, `NODE_STATUS_UNAVAILABLE`, close `1011`을 포함한 일시 단절은 설정된 횟수 안에서 최대 30초 지수 backoff+jitter로 재연결한다. 인증·protocol·응답 계약 오류는 재시도하지 않는다.
- downstream 클라이언트가 연결을 끊으면 해당 subscriber를 제거하고, 마지막 subscriber이면 Lab iterator를 즉시 취소해 upstream WebSocket을 닫는다.
- downstream 전송이 10초를 넘으면 해당 연결만 느린 소비자로 종료하고 다른 subscriber와 upstream producer는 유지한다.

Status Code:
- `101`: 인증 검증 후 연결 수락
- close code `1008`: JWT 인증 실패
- close code `1011`: 연결 수락 후 Lab 노드 상태 스트림 실패
- close code `1013`: downstream 전송이 10초를 넘은 느린 소비자

Error:
- `UNAUTHORIZED`: JWT access token 인증 실패. close code `1008`
- `NODE_STATUS_UNAVAILABLE`: Lab 노드 상태 스트림 연결, 오류 이벤트 또는 응답 계약 검증 실패. 공개 error 이벤트 전송 후 close code `1011`
- `WEBSOCKET_CLIENT_TOO_SLOW`: 이벤트 전송 제한 시간 초과. 공개 error 전송을 시도하며, 수신 여부와 무관하게 close code `1013`이 최종 신호다.

## 피드백 파일 사용 흐름

1. `POST /api/v1/feedback-forms/{formId}/files`에 multipart `file`을 업로드한다. PNG·PDF·JPEG·ZIP·문서 등 확장자 제한 없이 비어 있지 않은 바이너리를 받으며 파일당 최대 **10MiB(10,485,760 bytes)**다.
2. 코멘트는 기존 POST/PATCH에 `attachmentIds: ["파일 UUID"]`를 전달한다. 코멘트당 최대 10개이며 중복 UUID는 거부한다. 본문은 종전처럼 필수다. PATCH에서 `attachmentIds`를 생략하면 기존 첨부를 유지하고 `[]`는 전부 해제한다.
3. 셀은 `dataType: "file"` 질문 컬럼을 만든 뒤 row의 `values`에 **UUID 배열을 JSON으로 직렬화한 문자열**을 전달한다. 기존 `columnId -> string` 계약을 유지한다. 셀당 최대 10개다.
   ```json
   {"values":{"file-column-uuid":"[\"550e8400-e29b-41d4-a716-446655440000\"]"}}
   ```
   선택 파일 셀은 `"[]"` 또는 `""`로 연결을 해제할 수 있다. 필수 파일 컬럼에는 생성·수정 시 한 개 이상 필요하다. row 작성·수정 권한은 기존 ADMIN/KMU_CMSL 및 작성자 정책을 유지한다.
4. 코멘트·셀에는 **같은 form에 본인이 업로드한 파일**만 연결할 수 있다. 연결 검사와 저장은 같은 트랜잭션에서 수행하며 하나라도 잘못되면 전체 변경을 롤백한다.
5. 연결된 파일은 form을 열람할 수 있는 모든 인증 계정이 조회·다운로드한다. 아직 연결하지 않았거나 연결이 전부 해제된 파일은 업로더만 열람한다. 부모 form 삭제 시 업로더를 포함해 접근할 수 없다. 삭제된 코멘트·row·컬럼은 활성 참조로 계산하지 않는다.
6. 파일 삭제는 업로더만 가능하며 모든 활성 연결을 먼저 해제해야 한다. `409 ATTACHMENT_IN_USE`이면 코멘트나 row를 수정하여 연결을 해제한다. 삭제 시 메타데이터에 삭제 시각을 남기고 실제 파일 bytes를 비운다. 미연결 업로드의 자동 만료는 없으므로 업로드 취소 시 DELETE를 호출한다.
7. 파일의 MIME은 파일명에서 추론한 표시용 값이다. 업로드 내용을 실행·변환하지 않는다. 모든 다운로드는 `attachment`·`nosniff`·`sandbox` 헤더를 사용한다.

### FeedbackAttachment 공통 응답

```json
{"attachmentId":"550e8400-e29b-41d4-a716-446655440000","formId":"form-uuid","uploaderUserId":"user-uuid","fileName":"report.pdf","contentType":"application/pdf","sizeBytes":1234,"createdAt":"2026-09-17T12:00:00+09:00","contentPath":"/api/v1/feedback-forms/form-uuid/files/550e8400-e29b-41d4-a716-446655440000/content"}
```
- `attachmentId`, `formId`, `uploaderUserId` (`string`, required): 파일·form·업로더 공개 UUID
- `fileName` (`string`, required): 경로·제어 문자를 제거한 1~255자 파일명
- `contentType` (`string`, required): 파일명 기반 MIME. 추론 불가 시 `application/octet-stream`
- `sizeBytes` (`integer`, required): 원본 bytes 크기
- `createdAt` (`datetime`, required): 업로드 시각
- `contentPath` (`string`, required): 인증이 필요한 원본 다운로드 경로

## POST /api/v1/feedback-forms/{formId}/files

설명: 인증된 모든 역할이 form에 파일을 먼저 업로드한다. 코멘트·셀에 자동 연결하지 않는다.

Request:
- Header: `Authorization: Bearer {accessToken}`, `Content-Type: multipart/form-data` 필수
- Path: `formId` (`string`, required)
- Query: 없음
- Body: `file` (`binary`, required), 단일 파일. 파일명과 비어 있지 않은 본문 필요

Response `201 Created`: 위 `FeedbackAttachment` 전체 JSON 응답.

Status / Error:
- `201`: 업로드 성공
- `400 / EMPTY_FILE`: 빈 파일
- `400 / INVALID_FILE_NAME`: 정리 후 파일명이 없거나 255자 초과
- `401 / UNAUTHORIZED`: 인증 실패. 기존 이메일 확인 정책의 `403`도 적용
- `404 / NOT_FOUND`: form 없음 또는 삭제됨
- `413 / FILE_TOO_LARGE`: 10MiB 초과
- `422`: multipart 파일 필드 누락·형식 오류
- `503 / FEEDBACK_MIGRATION_UNAVAILABLE`: 기존 form 이관 실패

## GET /api/v1/feedback-forms/{formId}/files/{attachmentId}

설명: 바이너리를 제외한 파일 메타데이터를 반환한다.

Request:
- Header: `Authorization: Bearer {accessToken}` 필수
- Path: `formId`, `attachmentId` (`string`, required)
- Query / Body: 없음

Response `200 OK`: 위 `FeedbackAttachment` 전체 JSON 응답.

Status / Error:
- `200`: 조회 성공
- `401 / UNAUTHORIZED`: 인증 실패. 기존 이메일 확인 정책의 `403`도 적용
- `404 / NOT_FOUND`: form·파일 없음/삭제, 다른 form의 파일, 타인의 미연결 파일

## GET /api/v1/feedback-forms/{formId}/files/{attachmentId}/content

설명: 메타데이터와 동일한 접근 권한으로 원본 바이너리를 다운로드한다.

Request:
- Header: `Authorization: Bearer {accessToken}` 필수
- Path: `formId`, `attachmentId` (`string`, required)
- Query / Body: 없음

Response `200 OK`:
- Body: 저장된 원본 bytes
- `Content-Type`: 저장된 파일 MIME
- `Content-Disposition`: `attachment; filename*=UTF-8''...` 형식의 URL 인코딩 파일명
- `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, `Content-Security-Policy: sandbox`

Status / Error:
- `200`: 다운로드 성공
- `401 / UNAUTHORIZED`: 인증 실패. 기존 이메일 확인 정책의 `403`도 적용
- `404 / NOT_FOUND`: form·파일 없음/삭제, 다른 form의 파일, 타인의 미연결 파일

## DELETE /api/v1/feedback-forms/{formId}/files/{attachmentId}

설명: 업로더가 활성 연결이 없는 파일을 삭제한다.

Request:
- Header: `Authorization: Bearer {accessToken}` 필수
- Path: `formId`, `attachmentId` (`string`, required)
- Query / Body: 없음

Response `200 OK`:
```json
{"attachmentId":"550e8400-e29b-41d4-a716-446655440000","formId":"form-uuid","deleted":true}
```
- `attachmentId`, `formId` (`string`, required): 대상 파일·form UUID
- `deleted` (`boolean`, required): 성공 시 `true`

Status / Error:
- `200`: 삭제 완료
- `401 / UNAUTHORIZED`: 인증 실패
- `403 / FORBIDDEN`: 업로더 아님. 기존 이메일 확인 정책도 적용
- `404 / NOT_FOUND`: form·파일 없음 또는 삭제됨
- `409 / ATTACHMENT_IN_USE`: 활성 코멘트 또는 셀에 연결됨. 동시 요청으로 이미 삭제되어 더 이상 변경할 수 없는 경우도 포함

파일 연결에 대한 공통 추가 오류:
- `400 / INVALID_ATTACHMENT_IDS`: UUID 배열/JSON 형식 오류, 중복, 최대 10개 초과
- `400 / INVALID_ATTACHMENT`: 타인·다른 form·삭제된 파일 또는 존재하지 않는 파일 참조
- `400 / VALIDATION_ERROR`: 필수 파일 컬럼에 파일 없음
- `409 / COLUMN_TYPE_CONFLICT`: 저장된 비어 있지 않은 값(삭제된 셀 포함)이 있는 컬럼을 `file`로 또는 `file`에서 다른 타입으로 변경. 일반 타입 사이의 전환은 종전 정책 유지

## GET /api/v1/feedback-forms/{formId}/comments

설명: 인증된 사용자가 form 코멘트를 작성 시각 오름차순으로 조회한다. 동일 시각이면 내부 ID 순으로 정렬하며 삭제된 코멘트는 제외한다.

Request:
- Header: `Authorization: Bearer {accessToken}` 필수. 기존 이메일 확인 정책 적용.
- Path: `formId` (`string`, required), form UUID
- Query: `page` (`integer`, optional, 기본 `1`, 최소 `1`), `size` (`integer`, optional, 기본 `20`, 범위 `1~100`)
- Body: 없음

Response `200 OK`:
```json
{
  "items": [{"commentId":"comment-uuid","formId":"form-uuid","authorUserId":"user-uuid","authorUserName":"홍길동","attachmentIds":[],"content":"확인 부탁드립니다.","createdAt":"2026-09-17T12:00:00+09:00","updatedAt":"2026-09-17T12:00:00+09:00"}],
  "page":1,
  "size":20,
  "total":1
}
```
- `items` (`FeedbackFormComment[]`, required): 코멘트 목록. 각 필드는 아래 공통 모델 참조
- `page`, `size` (`integer`, required): 요청 페이지·크기
- `total` (`integer`, required): 해당 form의 삭제되지 않은 전체 코멘트 수
- 코멘트가 없거나 페이지 범위를 벗어나면 `items: []`를 반환한다.

Status / Error:
- `200`: 조회 성공
- `401 / UNAUTHORIZED`: 인증 실패
- `403`: 기존 인증의 이메일 확인 정책 위반
- `404 / NOT_FOUND`: form이 없거나 삭제됨
- `422`: page·size 검증 실패, FastAPI `detail` 오류 배열
- `503 / FEEDBACK_MIGRATION_UNAVAILABLE`: 기존 form 데이터 lazy migration 실패

## POST /api/v1/feedback-forms/{formId}/comments

설명: 인증된 사용자가 자신 또는 다른 사용자의 form에 코멘트를 작성한다. `user`, `admin`, `kmu_cmsl` 모두 허용하며 작성자는 인증 계정으로 결정한다.

Request:
- Header: `Authorization: Bearer {accessToken}` 필수. 기존 이메일 확인 정책 적용.
- Path: `formId` (`string`, required), form UUID
- Query: 없음
- Body: `{"attachmentIds":[],"content":"확인 부탁드립니다."}`
- `content` (`string`, required): 앞뒤 공백 제거 후 `1~5000`자 일반 텍스트. 공백만 있는 본문·null·누락·추가 필드(작성자 ID 등)는 허용하지 않는다.
- `attachmentIds` (`string[]`, optional, 기본 `[]`): 같은 form에 본인이 업로드한 파일 UUID. 최대 10개, 중복 불가

Response `201 Created`:
```json
{"commentId":"comment-uuid","formId":"form-uuid","authorUserId":"user-uuid","authorUserName":"홍길동","attachmentIds":[],"content":"확인 부탁드립니다.","createdAt":"2026-09-17T12:00:00+09:00","updatedAt":"2026-09-17T12:00:00+09:00"}
```
응답 필드는 아래 `FeedbackFormComment` 공통 모델을 따른다.

Status / Error:
- `201`: 생성 성공
- `401 / UNAUTHORIZED`: 인증 실패
- `403`: 기존 인증의 이메일 확인 정책 위반
- `404 / NOT_FOUND`: form이 없거나 삭제됨
- `422`: 본문 검증 실패, FastAPI `detail` 오류 배열
- `503 / FEEDBACK_MIGRATION_UNAVAILABLE`: 기존 form 데이터 lazy migration 실패

## PATCH /api/v1/feedback-forms/{formId}/comments/{commentId}

설명: 코멘트 작성자 본인이 본문을 수정한다. form 소유자나 관리자도 타인의 코멘트를 수정할 수 없다.

Request:
- Header: `Authorization: Bearer {accessToken}` 필수. 기존 이메일 확인 정책 적용.
- Path: `formId`, `commentId` (`string`, required), form·코멘트 UUID
- Query: 없음
- Body: `{"attachmentIds":[],"content":"수정한 의견입니다."}`
- `content` (`string`, required): POST와 동일한 검증. 전체 본문을 교체하며 생성 시각과 작성자는 유지한다.
- `attachmentIds` (`string[]`, optional): 전달하면 첨부 목록 전체 교체. 생략 시 유지, `[]`로 전부 해제. UUID·소유권 검증은 POST와 동일

Response `200 OK`:
```json
{"commentId":"comment-uuid","formId":"form-uuid","authorUserId":"user-uuid","authorUserName":"홍길동","attachmentIds":[],"content":"수정한 의견입니다.","createdAt":"2026-09-17T12:00:00+09:00","updatedAt":"2026-09-17T12:05:00+09:00"}
```
응답 필드는 아래 `FeedbackFormComment` 공통 모델을 따른다.

Status / Error:
- `200`: 수정 성공. 동일 본문 재전송도 허용
- `401 / UNAUTHORIZED`: 인증 실패
- `403 / FORBIDDEN`: 타인 코멘트 수정 시도. 기존 인증의 이메일 확인 정책도 적용
- `404 / NOT_FOUND`: form 또는 코멘트가 없거나 삭제됨, 다른 form의 코멘트 ID 사용
- `422`: 본문 검증 실패, FastAPI `detail` 오류 배열
- `503 / FEEDBACK_MIGRATION_UNAVAILABLE`: 기존 form 데이터 lazy migration 실패

## DELETE /api/v1/feedback-forms/{formId}/comments/{commentId}

설명: 코멘트 작성자 본인이 삭제 시각을 기록한다. 실제 본문은 DB에 보존하며 이후 목록·변경에서 제외한다.

Request:
- Header: `Authorization: Bearer {accessToken}` 필수. 기존 이메일 확인 정책 적용.
- Path: `formId`, `commentId` (`string`, required), form·코멘트 UUID
- Query / Body: 없음

Response `200 OK`:
```json
{"formId":"form-uuid","commentId":"comment-uuid","deleted":true}
```
- `formId`, `commentId` (`string`, required): 대상 공개 UUID
- `deleted` (`boolean`, required): 삭제 완료 여부, 성공 시 `true`

Status / Error:
- `200`: 삭제 성공
- `401 / UNAUTHORIZED`: 인증 실패
- `403 / FORBIDDEN`: 타인 코멘트 삭제 시도. 기존 인증의 이메일 확인 정책도 적용
- `404 / NOT_FOUND`: form 또는 코멘트가 없거나 삭제됨, 다른 form의 코멘트 ID 사용, 중복 삭제 요청
- `503 / FEEDBACK_MIGRATION_UNAVAILABLE`: 기존 form 데이터 lazy migration 실패

코멘트 서비스 오류 응답 형식:
```json
{"error":{"code":"FORBIDDEN","message":"코멘트 작성자만 수정하거나 삭제할 수 있습니다.","details":{}}}
```

## Feedback Form 공통 모델

코멘트는 개별 row가 아닌 form 자체에 연결한다. 인증·이메일 확인을 통과한 모든 역할(`user`, `admin`, `kmu_cmsl`)이 자신 또는 타인이 만든 form에 코멘트를 작성·조회할 수 있다. 수정·삭제는 코멘트 작성자만 가능하며 form 소유자·관리자에게 별도 타인 코멘트 변경 권한을 부여하지 않는다.

피드백 form은 job과 독립적인 범용 문자열 form이다. row 생성 요청과 응답의 최상위 `jobId`, row 목록의 `jobId` 필터는 제거되었다. 구 클라이언트는 `values` 계약으로 전환해야 하며 `jobId` query를 필터로 사용해서는 안 된다.

최초 피드백 접근에서 기존 job UUID를 일반 `text` 질문 컬럼 `jobId`로 자동 이관한다. 동명 컬럼이 있으면 `jobId (legacy 1)`부터 사용하지 않는 이름을 선택한다. 컬럼은 필수가 아니며 이후 일반 질문과 동일하게 수정·삭제할 수 있다. 새 form에는 자동 생성하지 않는다.

공통 추가 오류: 최초 스키마 보강·job 이관의 잠금 획득 실패, DB 오류 또는 기존 데이터 충돌 시 `503 / FEEDBACK_MIGRATION_UNAVAILABLE`을 반환한다. form·코멘트·파일 저장소는 첫 SQL 전에 누락된 테이블과 권한/첨부 컬럼을 보강한다. 일부 DDL이 완료된 뒤 실패한 경우에도 다음 요청에서 재시도하며 기존 본문·파일·권한은 보존한다. job 작성자 충돌이나 변경된 이관 복사본은 추정 복구하지 않는다. 상세 운영 절차는 DB 명세의 lazy migration 항목을 따른다.

### FeedbackFormComment

- `commentId` (`string`, required): 코멘트 공개 UUID
- `formId` (`string`, required): 연결된 form 공개 UUID
- `authorUserId` (`string`, required): 인증 계정에서 결정한 코멘트 작성자 공개 UUID
- `authorUserName` (`string`, required): 코멘트 작성 시 저장한 표시 이름. 과거 코멘트는 최초 접근 lazy migration 시점의 사용자 이름
- `content` (`string`, required): 앞뒤 공백을 제거한 1~5000자 일반 텍스트. 클라이언트는 HTML로 실행하지 않고 텍스트로 표시한다.
- `attachmentIds` (`string[]`, required): 연결된 파일 UUID 목록. 첨부가 없으면 `[]`. 파일명·크기·다운로드 경로는 파일 메타데이터 API로 조회
- `createdAt` (`datetime`, required): 최초 작성 시각
- `updatedAt` (`datetime`, required): 마지막 수정 시각

### FeedbackForm

- `formId` (`string`, required): 피드백 form UUID
- `name` (`string`, required): sheet/form 이름
- `description` (`string|null`, required): form 설명
- `createdBy` (`string`, required): 생성자 사용자 UUID
- `updatedBy` (`string`, required): 마지막 수정자 사용자 UUID
- `columns` (`FeedbackFormColumn[]`, required): 삭제되지 않은 질문 컬럼 목록
- `createdAt` (`datetime`, required): 생성 시각
- `updatedAt` (`datetime`, required): 수정 시각


- `allowedRoles` (`string[]`, required): form 접근 허용 역할 목록. 값은 `USER`, `ADMIN`, `KMU_CMSL`.

### FeedbackFormColumn

- `columnId` (`string`, required): 질문 컬럼 UUID
- `name` (`string`, required): 질문 이름
- `dataType` (`string`, required): 값 `text`, `number`, `boolean`, `datetime`, `json`, `file`. `file`은 파일 UUID 배열 문자열과 첨부 권한을 검증하고 나머지는 표시용 metadata다.
- `description` (`string|null`, required): 질문 설명
- `isRequired` (`boolean`, required): row 생성 시 필수 입력 여부
- `displayOrder` (`integer`, required): sheet 화면 표시 순서
- `createdAt` (`datetime`, required): 생성 시각
- `updatedAt` (`datetime`, required): 수정 시각

### FeedbackFormRow

- `rowId` (`string`, required): sheet row UUID
- `formId` (`string`, required): 피드백 form UUID
- `authorUserId` (`string`, required): row 작성자 사용자 UUID
- `authorUserName` (`string`, required): row와 그 안의 컬럼 값을 처음 작성할 때 저장한 표시 이름. 과거 값은 최초 접근 lazy migration 시점의 사용자 이름
- `values` (`object`, required): `columnId -> string value` 맵. 모든 값은 내부적으로 문자열로 저장된다.
- `createdAt` (`datetime`, required): row 최초 생성 시각
- `updatedAt` (`datetime`, required): row 마지막 수정 시각

## GET /api/v1/feedback-forms

### form별 접근 권한 공통 규칙

- form 생성·수정 body의 `allowedRoles`로 접근 가능한 역할을 선택한다. 값은 `USER`, `KMU_CMSL`, `ADMIN`이다. 예: `{"allowedRoles":["ADMIN","KMU_CMSL"]}`.
- 생성 시 생략하면 세 역할을 모두 허용한다. 수정 시 생략하면 기존 목록을 유지한다. null, 빈 목록, 중복, 알 수 없는 역할은 허용하지 않는다. 요청자 자신의 역할을 반드시 포함해야 한다.
- 설정은 기존 form 관리 권한인 ADMIN/KMU_CMSL만 변경하며, 수정 대상 form에 현재 접근 권한도 있어야 한다. 허용 역할은 접근 범위만 결정하고 기존 작성·수정·삭제 권한을 확대하지 않는다.
- 목록은 허용된 form만 SQL 페이지 조회하며 `total`도 같은 기준으로 계산한다.
- 권한이 없으면 관리자·form 작성자·코멘트 작성자·파일 업로더도 우회할 수 없다. form 상세·수정·삭제, 모든 컬럼·row·코멘트·파일 API는 `404 NOT_FOUND`를 반환한다. 파일 metadata와 원본 다운로드도 차단한다. 인증 실패는 기존처럼 401이다.
- 권한은 서버에서 매 요청마다 확인한다. 기존 데이터에 권한 컬럼을 추가할 때 NULL은 종전과 같이 세 역할 모두 허용하며 응답은 명시적 배열로 반환한다.
- 생성의 null/빈 목록/알 수 없는 역할 및 수정의 빈 목록/알 수 없는 역할은 422다. 수정의 null과 중복·자기 역할 제외는 `400 INVALID_ALLOWED_ROLES`다.

설명:
인증된 사용자가 자신의 역할에 허용된 활성 form 목록을 조회한다. 타인이 만든 form도 허용 역할에 포함되어야 읽을 수 있다.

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
      "allowedRoles": ["USER", "ADMIN", "KMU_CMSL"],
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
- `allowedRoles` (`string[]`, optional): 접근 허용 역할. 생략 시 `USER`, `ADMIN`, `KMU_CMSL` 전체. 1~3개, 중복 불가, 본인 역할 포함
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
- `allowedRoles` (`string[]`, optional): 접근 허용 역할 전체 교체. 생략 시 유지. 1~3개, 중복·null 불가, 본인 역할 포함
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
관리자 또는 KMU_CMSL 사용자가 질문 컬럼을 추가한다. 일반 `dataType`은 표시용 metadata이고 `file`은 파일 UUID 배열을 검증한다. 실제 row 값은 모두 문자열로 저장한다.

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
- `dataType` (`string`, optional, 기본값 `text`): `text`, `number`, `boolean`, `datetime`, `json`, `file`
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
관리자 또는 KMU_CMSL 사용자가 질문 컬럼을 수정한다. 일반 타입 변경 시 기존 cell 값은 유지된다. 비어 있지 않은 저장 값이 있는 컬럼은 `file`로 또는 `file`에서 다른 타입으로 변경할 수 없으며 `409 / COLUMN_TYPE_CONFLICT`를 반환한다.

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
- `dataType` (`string`, optional): `text`, `number`, `boolean`, `datetime`, `json`, `file`. `null` 불가. 값이 있는 컬럼의 file 타입 전환은 409로 거부한다.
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
      "authorUserName": "홍길동",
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
관리자 또는 KMU_CMSL 사용자가 job과 무관한 범용 form row를 작성한다. 요청은 `values`만 받으며, 이전 `jobId` 필드를 보내면 `422`를 반환한다. job 식별자가 필요한 경우 일반 질문 컬럼을 만들고 그 `columnId`에 문자열 값을 입력한다.

Request Path:
- `formId` (`string`, required): 피드백 form UUID

Request Query:
- 없음

Request Body:

```json
{
  "values": {
    "column-uuid": "-10.0"
  }
}
```

Request Fields:
- `values` (`object`, required): `columnId -> string value` 맵. 최소 1개 필요

Response `201 Created`:
- Body: 위 공통 모델의 `FeedbackFormRow`

Status Code:
- `201`: 생성 성공
- `400`: 존재하지 않는 column 값, 필수 column 누락, 요청 body 검증 실패
- `401`: 인증 실패
- `403`: 피드백 form 작성 권한 없음
- `404`: form 없음
- `422`: 요청 본문 타입·길이 또는 빈 `values` 오류

Error:
- `VALIDATION_ERROR`: 요청 값 검증 실패
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 권한 없음
- `NOT_FOUND`: 피드백 form 없음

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
# 저장된 시각화 미리보기

## PUT /api/v1/results/{result_id}/visualization-preview

인증된 결과 소유자 또는 관리자가 실제 화면에 표시한 프레임을 저장한다. 결과와 부모 시뮬레이션의
접근 권한을 검사한다. 조회 가능한 실제 출력의 최대 label이 아니라 가장 최근 **표시 시각**을 기준으로
결과당 한 장을 유지한다. 작은 timestep을 다시 본 경우도 새 이미지로 교체한다.

Path: `result_id` (필수 string, 공개 결과 UUID). Query: 없음.

Request JSON (모두 필수, null 불가):

```json
{
  "fieldName": "phase",
  "timestep": 10000,
  "viewedAt": "2026-09-15T01:00:00.123Z",
  "imageDataUrl": "data:image/png;base64,<PNG base64>"
}
```

- `fieldName`: 1..1000자, 제어문자 불가. 일반 필드와 프론트의 `custom-field:` 식별자를 보존한다.
- `timestep`: 실제 표시한 label, 정수 0..9007199254740991. bool/실수 불가.
- `viewedAt`: 프론트에서 렌더 성공 후 기록한 timezone 필수 ISO 8601 시각. 서버 시각보다
  5분 초과 미래이면 422. 같은 시각/더 오래된 업로드는 무시하며 204를 반환한다.
  클라이언트 시계에 의존하므로 기기 시계를 동기화해야 한다.
- `imageDataUrl`: PNG data URL만 허용한다. 디코딩한 원본 최대 1 MiB, 가로 1..1600,
  세로 1..1200. PNG 청크·CRC·픽셀 스트림을 검증하며 URL 다운로드나 서버 렌더링은 하지 않는다.
  프론트는 실제 보이는 canvas를 최대 480×320으로 축소하고 연속 프레임의 저장을 합친다.

Response: `204 No Content` (본문 없음). `Cache-Control: private, no-store`.

Status/Error:
- 401: 기존 인증 실패 계약.
- 403 `FORBIDDEN`: 다른 소유자의 결과/부모 시뮬레이션.
- 404 `NOT_FOUND`: 결과 또는 부모 시뮬레이션 없음/삭제됨.
- 422: DTO 검증 실패는 FastAPI `detail` 계약. 미래 시각·잘못된 PNG는 `INVALID_PREVIEW`.
- 503 `PREVIEW_UNAVAILABLE`: Lazy Migration 실패, DB 잠금 시간 초과, 저장 실패.

## GET /api/v1/jobs/{job_id}/visualization-preview

인증된 작업 소유자 또는 관리자가 DB에 저장된 이미지와 중요 입력 파라미터 템플릿을 함께 읽는다.
Path `job_id`는 필수 string 공개 작업 UUID다. Query와 Request Body는 없다. 작업과 부모
시뮬레이션 권한을 검사한다. Lab, 결과 동기화, 출력 카탈로그, manifest, chunk를 호출하지 않는다.

Response `200` (모든 필드 필수, null 불가):

```json
{
  "resultId": "결과 UUID",
  "fieldName": "phase",
  "timestep": 10000,
  "viewedAt": "2026-09-15T01:00:00.123Z",
  "imageDataUrl": "data:image/png;base64,<PNG base64>",
  "inputParameters": {
    "templateId": "simulation-conditions-v1",
    "valueSource": "temporary_static",
    "content": "# SIMULATION CONDITIONS\n\nGenerated: 2026-09-04 14:22:32\n\n..."
  }
}
```

이미지 필드 의미는 PUT과 같고 `resultId`는 이 이미지가 속한 공개 결과 UUID다.

- `inputParameters.templateId`: 중요 파라미터 표시 구조의 버전 식별자. 현재
  `simulation-conditions-v1`이다.
- `inputParameters.valueSource`: 표시 값의 출처. 현재 실제 Job snapshot을 읽지 않는 임시 고정값임을
  나타내는 `temporary_static`이다.
- `inputParameters.content`: 아래 템플릿에 중요 파라미터 임시값을 적용한 UTF-8 Markdown 문자열이다.
  전체 parameter dictionary나 Job parameter snapshot은 포함하지 않는다.

현재 `content` 템플릿 결과는 다음과 같다.

```text
# SIMULATION CONDITIONS

Generated: 2026-09-04 14:22:32

## Alloy System

Elements (5): NI, CR, FE, NB, MO
Composition (balance NI: 54 wt%):
CR: 19 wt%
FE: 19 wt%
NB: 5 wt%
MO: 3 wt%

## Phases

Phases considered (2): LIQUID:L, FCC_A1
Initial matrix phase: LIQUID:L
Non-default grain/cycle counts:
FCC_A1: 1000 grains

## Simulation Domain

Grid: 500 x 1 x 500 points (2D: X-Z)
Grid spacing: 0.5 µm
Physical domain size: 250 µm x 0.5 µm x 250 µm
MPI partitioning: 1 x 1 x 50 (50 processes)
Boundary condition: ADIABATIC_X

## Process Conditions

Initial undercooling: 0.0D0 K
Cooling rate: -1000.0 K/s
Temperature gradient: 1.0D6 K/m (X)
Isotherm pulling velocity (X): 1e+3 µm/s (2000 grid points/s)
Time to cool from ITMAX (2000 K) to ITMIN (800 K): 1.2 s

## Interfacial Energy

Solid-liquid (default, all phases): 0.2485 J/m²
Solid-solid / grain boundary: 0.2485 J/m²

## Nucleation

Nucleus radius: 1 grid unit(s) (0.5 µm); minimum spacing between nuclei: 5 grid unit(s) (2.5 µm)
Nucleation check period: every 50 step(s) (default, all phases)
Critical driving force for nucleation: 6.5D6 J/m³ (default, all phases)
Nucleation-candidate site rate: 0.008889 sites/(µm²·step) (default, all phases)

## Diffusion

Cross-diffusivity terms: ignored (diagonal only)
Diffusion slowdown: ON, triggered when LIQUID fraction is below 0.01 (factor 0.1)

## Interfacial Anisotropy

LIQUID:L: 0 (isotropic)
FCC_A1: 4 (cubic)

Output & Diagnostics
——————————
Saved output: VTK fields (ALL_I, ASCII), PPM images (PHASEFIELD)
Save interval: every 1000 steps; log interval: every 100 steps
```

`valueSource=temporary_static`은 이 값들이 해당 Job에서 관측되거나 계산된 값이 아니라는 명시적
표시다. 후속 실제 snapshot 연결에서는 `templateId`를 유지하거나 새 버전으로 올리고 값 출처를 함께
변경해야 하며, 이름 유사도나 표시 label로 Lab parameter를 추정하지 않는다.

`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`를 반환한다.
결과의 권한 있는 사용자들이 공유하는 한 장이며 계정별 이미지 이력은 만들지 않는다.

Status/Error:
- 401/403/404 `NOT_FOUND`: 기존 인증·소유권·부모 삭제 검사.
- 404 `PREVIEW_NOT_FOUND`: 결과 또는 저장 이미지 없음. 프론트는 빈 상태를 표시하고 Lab fallback 금지.
- 503 `PREVIEW_UNAVAILABLE`: 저장소 준비 또는 이미지 조회 실패.

서비스 오류 형식: `{"error":{"code":"PREVIEW_NOT_FOUND","message":"아직 직접 확인한 시각화 이미지가 없습니다.","details":{}}}`.
호버는 데스크톱에서만 제공하고 실제 화면 이미지 저장은 데스크톱·모바일에 모두 적용한다.


## GET /api/v1/results/{resultId}/output-fields

설명: 출력 field 이름 한 page를 Lab에서 조회한다. 기존 `/fields`의 전체 파일 집계를 수행하지 않는다.

Request Path:
- `resultId` (string, required): 접근 가능한 Result 식별자.

Request Query:
- `offset` (integer, optional, 기본 0, 0 이상): Lab 목록 시작 위치.
- `limit` (integer, optional, 기본 100, 1~100): 한 요청의 최대 항목 수.

Request Body: 없음.

Response `200 OK`:
```json
{"resultId":"result-uuid","items":["iP1"],"offset":0,"limit":100,"nextOffset":null}
```

Response Fields:
- `resultId` (string, required): 요청 Result ID.
- `items` (string[], required): 실제 Lab field 이름. 빈 page는 빈 배열.
- `offset` (integer, required): 요청 offset.
- `limit` (integer, required): 요청 limit.
- `nextOffset` (integer/null, required): 수신 항목 수가 limit이면 offset + 수신 수, 적으면 null. 다음 page 존재 보장이 아니라 추가 조회 위치다. 마지막 full page 다음 빈 page 한 번을 허용한다.

Result와 연결 Job의 소유권 검사 후 Lab `/outputs/fields?offset=...&limit=...` 한 page를 조회한다. count·파일 집계·결과 동기화는 하지 않는다. 기존 Lab 인증 헤더·read timeout·오류 처리를 사용한다. malformed/초과/비정렬/중복 응답은 502로 실패한다. 부분 discovery는 전체 catalog 확정이나 삭제 증거가 아니다.

Status Code / Error:
- `200`: 한 page 조회 성공.
- `401 / UNAUTHORIZED`: 인증 실패.
- `403 / FORBIDDEN`: Result 또는 Job 접근 권한 없음.
- `404 / NOT_FOUND`: Result/Job 부재 또는 Lab 부재. Lab 부재 메시지는 `Lab 출력 정보를 찾을 수 없습니다.`.
- `409 / LAB_JOB_NOT_READY`: Lab 실행 ID 미연결. 메시지 `Lab 실행 식별자가 아직 없습니다.`.
- `422`: offset/limit 형식·범위 오류. FastAPI validation detail 배열.
- `502 / UPSTREAM_REQUEST_ERROR`: Lab HTTP/timeout/network/응답 검증 실패. 메시지 `외부 연동 응답 처리에 실패했습니다.`.

애플리케이션 오류 envelope 예:
```json
{"error":{"code":"UPSTREAM_REQUEST_ERROR","message":"외부 연동 응답 처리에 실패했습니다.","details":{"upstreamStatus":503,"upstreamErrorType":"http_error","retryable":true}}}
```
`error.code`, `message`는 문자열, `details`는 object다. upstreamStatus는 integer/null, upstreamErrorType은 string, retryable은 boolean이다. 로컬 오류와 Lab 404의 details는 빈 object다. 실제 type/retryable은 transport 분류를 따른다. raw Lab 본문·내부 경로는 전달하지 않는다. 로컬 인증·소유권·부재 메시지는 기존 공통 인증/접근 정책을 따른다.

## GET /api/v1/results/{resultId}/fields/{fieldName}/timestep-labels

설명: root PVTR의 실제 label 한 page를 발견한다. 기존 `/files`의 total·범위 필터 계약은 유지한다.

Request Path:
- `resultId` (string, required): 접근 가능한 Result ID.
- `fieldName` (string, required): 실제 출력 field 이름.

Request Query:
- `offset` (integer, optional, 기본 0, 0 이상).
- `limit` (integer, optional, 기본 100, 1~100).
- timestep/from/to/refresh 필터는 제공하지 않는다. 확인된 label은 기존 content 경로로 직접 조회한다.

Request Body: 없음.

Response `200 OK`:
```json
{"resultId":"result-uuid","fieldName":"iP1","items":[{"timestep":160,"sizeBytes":4096}],"offset":0,"limit":100,"nextOffset":null}
```

Response Fields:
- `resultId` (string, required): 요청 Result ID.
- `fieldName` (string, required): 요청 field.
- `items` (object[], required): Lab에서 관측한 root PVTR 항목. 뒤 page가 비면 빈 배열.
- `items[].timestep` (integer, required, non-null): 실제 비음수 label. count나 배열 순번이 아니다.
- `items[].sizeBytes` (integer, required, non-null): root PVTR 크기(bytes, 0 이상).
- `offset`, `limit` (integer, required): 요청한 조회 위치·크기.
- `nextOffset` (integer/null, required): output-fields와 동일한 추가 조회 위치 규칙.

Lab `/outputs/{field}?offset=...&limit=...` 한 page만 요청한다. field 일치, 숫자 타입, 비음수 값, 항목 수, 정렬·중복을 검증한다. 전체 page 간 snapshot 일관성을 보장하지 않는다. 별도 total/count 요청도 하지 않는다. 첫 page Lab 404는 404, 뒤 page의 `200 []`는 nextOffset=null이다. 오류를 빈 성공으로 바꾸거나 오류 뒤 전체 catalog를 조회하지 않는다.

Status Code / Error:
- `200`: 실제 label page 조회 성공.
- `401 / UNAUTHORIZED`, `403 / FORBIDDEN`: 인증/접근 실패.
- `404 / NOT_FOUND`: Result/Job/Lab 출력 부재.
- `409 / LAB_JOB_NOT_READY`: Lab 실행 식별자 없음.
- `422`: offset/limit 형식·범위 오류.
- `502 / UPSTREAM_REQUEST_ERROR`: Lab 장애·timeout·network·유효하지 않은 응답.

오류 JSON, 필드, 메시지는 output-fields 계약과 동일하다. nextOffset=null만으로 기존 committed catalog를 지우거나 snapshot을 완성으로 판정하지 않는다.

## POST /api/v1/jobs/{jobId}/result-synchronizations

설명: 선택 Job 한 개의 결과 metadata를 동기 실행으로 갱신한다. 비동기 접수/queue API가 아니다.

Request Path:
- `jobId` (string, required): 접근 가능한 실행 Job ID.

Request Query / Body: 없음.

Response `200 OK`:
```json
{"jobId":"job-uuid","resultId":"result-uuid"}
```

Response Fields:
- `jobId` (string, required): 대상 Job ID.
- `resultId` (string/null, required): 기존 또는 생성한 Result 공개 ID. 성공적으로 조회했어도 생성 조건이 충족되지 않으면 null.

소유권·Lab 연결 검사 후 해당 Job에만 기존 결과 동기화를 실행한다. log/BASIC tail은 조회하지 않으며 status/summary와 필요한 field 조회는 수행한다. Lab summary 자체의 pagination/backfill 비용은 남는다. 반복 요청 시 기존 공개 Result ID를 유지하며 기존 DB Job lock/unique 제약을 사용한다. 실패/취소 상태만으로 이미 있는 출력 접근을 차단하지 않는다. 일시 장애는 기존 Result를 보존하되 POST를 실패로 반환한다. 기존 sync=true GET의 일시 장애 흡수 동작은 유지한다.

Status Code / Error:
- `200`: 동기화 완료. resultId=null도 가능.
- `401 / UNAUTHORIZED`: 인증 실패.
- `403 / FORBIDDEN`: Job 접근 권한 없음.
- `404 / NOT_FOUND`: 로컬 Job 없음.
- `409 / LAB_JOB_NOT_READY`: Lab 실행 ID 없음. 메시지 `Lab 실행 식별자가 아직 없습니다.`.
- `502 / UPSTREAM_REQUEST_ERROR`: Lab HTTP/timeout/network/응답 처리 실패. 메시지 `외부 연동 응답 처리에 실패했습니다.`.

오류 envelope와 upstream details 타입은 output-fields 계약과 동일하다. 기존 동기화 fetcher의 Lab 404는 해당 status/summary 부재로 처리하며 생성 여부는 기존 artifact 규칙을 따른다. 202나 작업 조회 URL은 반환하지 않는다. FE는 저장 Result가 없을 때 이 명령 후 반환된 resultId로 `GET /results/{resultId}?sync=false`를 조회한다.
