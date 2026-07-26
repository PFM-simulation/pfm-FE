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
  - `user.role`: string, required, 사용자 역할. 값은 `user`, `admin`, `kmu_cmsl` 중 하나다.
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
  - `role`: string, required, 사용자 역할. 값은 `user`, `admin`, `kmu_cmsl` 중 하나다.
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

## Node Monitoring Backend 계약
- 설명: node monitoring UI는 API 서버가 Lab Gateway node monitoring endpoint를 proxy한 결과만 사용한다.
- 접근 권한: `admin` 또는 `kmu_cmsl`. `kmu_cmsl`은 관리자 콘솔 접근 권한이 아니며 `/simulation2`의 node monitoring 탭만 사용할 수 있다.
- 프론트는 Lab Gateway URL을 직접 호출하지 않는다. 모든 호출은 `lib/api/nodeMonitoring.ts` helper를 통해 `/api/v1/admin/nodes/*` endpoint로 수행한다.

### GET /api/v1/admin/nodes/count
- 설명: live probe에 응답한 worker node 개수를 조회한다.
- 인증: authenticated admin 또는 kmu_cmsl.
- Path params: 없음.
- Query params: 없음.
- Request body: 없음.
- Response body:
  - `totalNodes`: number, required, live probe에 응답한 worker node 수.
  - `checkedAt`: string, required, Lab Gateway가 node 상태를 확인한 시각.
- Status codes:
  - `200 OK`: 조회 성공.
  - `401`: 인증 실패.
  - `403`: node 상태 열람 권한 없음.
  - `502`: Lab Gateway node monitoring upstream 호출 실패 또는 응답 형식 오류.
- Error cases:
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: node 상태 열람 권한 없음.
  - `UPSTREAM_REQUEST_ERROR`: Lab Gateway node monitoring 응답 처리 실패.

### GET /api/v1/admin/nodes/cpu-usage
- 설명: worker node별 CPU 사용량과 사용 가능한 CPU slot 수를 조회한다.
- 인증: authenticated admin 또는 kmu_cmsl.
- Path params: 없음.
- Query params: 없음.
- Request body: 없음.
- Response body:
  - `totalNodes`: number, required, 응답에 포함된 worker node 수.
  - `checkedAt`: string, required, Lab Gateway가 node 상태를 확인한 시각.
  - `reservedCpusPerNode`: number, required, 자동 배정에서 node별로 남겨두는 CPU 수.
  - `nodes`: array, required, node별 CPU 사용량 목록.
  - `nodes[].node`: string, required, worker node 이름.
  - `nodes[].totalCpus`: number, required, node의 전체 CPU 수.
  - `nodes[].reservedCpus`: number, required, 자동 배정에서 제외되는 CPU 수.
  - `nodes[].usableCpus`: number, required, 자동 배정 가능한 CPU 수.
  - `nodes[].availableCpuSlots`: number, required, 현재 추정 가능한 CPU slot 수.
  - `nodes[].loadAverage1m`: number, required, 1분 load average.
  - `nodes[].loadAverage5m`: number, required, 5분 load average.
  - `nodes[].loadAverage15m`: number, required, 15분 load average.
  - `nodes[].cpuUsagePercent`: number | null, required, CPU 사용률. 계산 실패 시 `null`.
- Status codes:
  - `200 OK`: 조회 성공.
  - `401`: 인증 실패.
  - `403`: node 상태 열람 권한 없음.
  - `502`: Lab Gateway node monitoring upstream 호출 실패 또는 응답 형식 오류.
- Error cases:
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: node 상태 열람 권한 없음.
  - `UPSTREAM_REQUEST_ERROR`: Lab Gateway node monitoring 응답 처리 실패.

## CMS Backend 계약
- 설명: CMS public/admin 화면은 API 서버의 MySQL 기반 CMS endpoint를 사용한다.
- Resource names: `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups`.
- `data` payload 안의 CMS 필드는 기존 CMS DB 필드명과 호환되는 `snake_case`를 유지한다.
- 프론트는 Supabase Storage SDK를 사용하지 않는다. 기존 데이터가 MySQL `cms_assets` 기반 `thumbnail_asset_id`, `image_asset_id`, `attachment_asset_ids` 필드를 포함하면 public rendering에서 asset content URL로 변환한다.
- Admin 파일 입력 UI는 CMS 자산 선택 팝업을 열고, 브라우저 파일은 `/api/v1/admin/cms/assets/uploads`로 업로드한 뒤 반환된 `assetId`를 `thumbnail_asset_id`, `image_asset_id`, `attachment_asset_ids` 또는 HTML 본문 내부 `/api/v1/cms/assets/{assetId}/content` 링크로 저장한다. legacy URL field(`image_url`, `thumbnail_url`, `attachments[].url`)는 기존 데이터 표시 fallback으로만 유지한다.
- Admin endpoint 접근 권한은 `/api/v1/auth/login`과 `/api/v1/auth/me` 응답의 `user.role === "admin"`으로 판단한다. 단, node monitoring endpoint는 `admin` 또는 `kmu_cmsl` role을 허용한다.

### GET /api/v1/cms/assets/{assetId}
- 설명: CMS 파일 asset 메타데이터를 공개 조회한다.
- Auth: public.
- Path params:
  - `assetId`: integer, required, CMS 파일 asset ID.
- Response:
  - `assetId`: integer, required, CMS 파일 asset ID.
  - `contentPath`: string, required, 파일 바이너리 본문 조회 경로.
  - `contentType`: string, required, 저장된 MIME 타입.
  - `fileName`: string, required, 원본 파일명.
- Status:
  - `200 OK`: 조회 성공.
  - `404 Not Found`: asset 없음.

### GET /api/v1/cms/assets/{assetId}/content
- 설명: CMS 파일 asset 바이너리 본문을 공개 조회한다.
- Auth: public.
- Path params:
  - `assetId`: integer, required, CMS 파일 asset ID.
- Response:
  - Body: 저장된 파일 바이너리.
  - `Content-Type`: 저장된 MIME 타입.
- Status:
  - `200 OK`: 조회 성공.
  - `404 Not Found`: asset 없음.

### GET /api/v1/admin/cms/assets
- 설명: 관리자 권한으로 CMS 파일 asset 목록을 조회한다. 프론트는 `sourceRelativePath`를 기준으로 폴더 트리와 파일 목록을 구성한다.
- Auth: authenticated admin.
- Path params: 없음.
- Query params:
  - `page`: number, optional, 기본값은 backend 정책을 따른다.
  - `size`: number, optional, 페이지 크기.
  - `search`: string, optional, 파일명 또는 상대 경로 검색어.
  - `path`: string, optional, 특정 논리 폴더 하위만 조회할 상대 경로.
  - `contentTypePrefix`: string, optional, MIME prefix. 예: `image/`, `video/`.
- Request body: 없음.
- Response body:
  - `items`: array, required, CMS asset 목록.
  - `items[].assetId`: number, required.
  - `items[].assetUuid`: string, required.
  - `items[].sourceRelativePath`: string, required, 폴더 트리 구성에 사용하는 논리적 상대 경로.
  - `items[].fileName`: string, required.
  - `items[].contentType`: string, required.
  - `items[].sizeBytes`: number, required.
  - `items[].checksumSha256`: string, required.
  - `items[].contentPath`: string, required, public binary content path.
  - `items[].createdAt`: string, required.
  - `items[].updatedAt`: string, required.
  - `page`: number, required.
  - `size`: number, required.
  - `total`: number, required.
- Status codes:
  - `200 OK`: 조회 성공.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `422`: query/path 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 잘못된 `path` query.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: admin 권한 없음.

### POST /api/v1/admin/cms/assets/uploads
- 설명: 관리자 권한으로 브라우저 multipart 파일을 CMS asset으로 업로드한다.
- Auth: authenticated admin.
- Request headers:
  - `Content-Type`: multipart/form-data.
- Path params: 없음.
- Query params: 없음.
- Request body:
  - `file`: binary, required, 업로드할 파일.
  - `sourceRelativePath`: string, optional, 저장할 논리적 상대 경로. 생략 시 backend가 생성한다.
  - `contentType`: string, optional, MIME 타입 override.
- Response body:
  - `assetId`: number, required.
  - `assetUuid`: string, required.
  - `sourceRelativePath`: string, required.
  - `fileName`: string, required.
  - `contentType`: string, required.
  - `sizeBytes`: number, required.
  - `checksumSha256`: string, required.
  - `contentPath`: string, required.
  - `createdAt`: string, required.
  - `updatedAt`: string, required.
- Status codes:
  - `201 Created`: 업로드 성공.
  - `400`: 빈 파일, 잘못된 파일명, 잘못된 상대 경로.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `413`: 업로드 파일 크기 초과.
  - `422`: multipart 요청 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 빈 파일, 잘못된 파일명 또는 잘못된 상대 경로.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: admin 권한 없음.
  - `PAYLOAD_TOO_LARGE`: 업로드 파일 크기 초과.

### POST /api/v1/admin/cms/assets
- 설명: 관리자 권한으로 참조 스토리지 루트 하위 파일 1개를 MySQL `cms_assets`로 가져온다.
- Auth: authenticated admin.
- Path params: 없음.
- Query params: 없음.
- Request body:
  - `sourceRelativePath`: string, required, 참조 스토리지 루트 기준 상대 파일 경로. 절대 경로와 `..` 경로는 허용하지 않는다.
  - `contentType`: string, optional, MIME 타입. 생략 시 backend가 파일 확장자로 추론한다.
- Response body:
  - `assetId`: number, required, CMS 파일 asset ID.
  - `assetUuid`: string, required, CMS 파일 asset UUID.
  - `sourceRelativePath`: string, required, 가져온 참조 파일 상대 경로.
  - `fileName`: string, required, 파일명.
  - `contentType`: string, required, 저장된 MIME 타입.
  - `sizeBytes`: number, required, 파일 크기.
  - `checksumSha256`: string, required, 파일 checksum.
  - `contentPath`: string, required, public binary content path.
  - `createdAt`: string, required, 생성 시각.
  - `updatedAt`: string, required, 수정 시각.
- Status codes:
  - `201 Created`: 가져오기 성공.
  - `400`: 잘못된 상대 경로.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `404`: 참조 파일 없음.
  - `422`: 요청 본문 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 잘못된 상대 경로.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: admin 권한 없음.
  - `NOT_FOUND`: 참조 파일 없음.

### POST /api/v1/admin/cms/assets/batch
- 설명: 관리자 권한으로 참조 스토리지 루트 하위 파일 여러 개를 MySQL `cms_assets`로 가져온다.
- Auth: authenticated admin.
- Path params: 없음.
- Query params: 없음.
- Request body:
  - `items`: array, required, 1~100개 가져오기 요청 목록.
  - `items[].sourceRelativePath`: string, required, 참조 스토리지 루트 기준 상대 파일 경로.
  - `items[].contentType`: string, optional, MIME 타입.
- Response body:
  - `items`: array, required, 가져온 CMS asset 목록.
  - `items[].assetId`: number, required.
  - `items[].assetUuid`: string, required.
  - `items[].sourceRelativePath`: string, required.
  - `items[].fileName`: string, required.
  - `items[].contentType`: string, required.
  - `items[].sizeBytes`: number, required.
  - `items[].checksumSha256`: string, required.
  - `items[].contentPath`: string, required.
  - `items[].createdAt`: string, required.
  - `items[].updatedAt`: string, required.
- Status codes:
  - `201 Created`: 가져오기 성공.
  - `400`: 잘못된 상대 경로 또는 `items` 개수 오류.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `404`: 참조 파일 없음.
  - `422`: 요청 본문 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 잘못된 상대 경로 또는 `items` 개수 오류.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: admin 권한 없음.
  - `NOT_FOUND`: 참조 파일 없음.

### PATCH /api/v1/admin/cms/assets/{assetId}
- 설명: 관리자 권한으로 CMS 파일 asset의 파일명 또는 논리적 원본 상대 경로를 수정한다. 파일 바이너리 본문과 checksum은 변경하지 않는다.
- Auth: authenticated admin.
- Path params:
  - `assetId`: integer, required, 수정할 CMS asset ID.
- Query params: 없음.
- Request body:
  - `fileName`: string, optional, 변경할 파일명. 경로 문자는 제거되며 빈 파일명, `.`, `..`, 255자 초과 파일명은 허용하지 않는다.
  - `sourceRelativePath`: string, optional, 변경할 논리적 원본 상대 경로. 절대 경로, `..`, 빈 path segment는 허용하지 않는다.
- Validation:
  - `fileName` 또는 `sourceRelativePath` 중 하나 이상 필요하다.
  - `fileName`만 보내면 기존 `sourceRelativePath`의 마지막 파일명 segment도 함께 변경된다.
  - `sourceRelativePath`만 보내면 `fileName`은 새 `sourceRelativePath`의 마지막 segment로 변경된다.
  - 다른 asset이 같은 `sourceRelativePath`를 사용 중이면 `409 CONFLICT`가 반환된다.
- Response body:
  - `assetId`: number, required.
  - `assetUuid`: string, required.
  - `sourceRelativePath`: string, required, 수정 후 논리적 상대 경로.
  - `fileName`: string, required, 수정 후 파일명.
  - `contentType`: string, required.
  - `sizeBytes`: number, required.
  - `checksumSha256`: string, required.
  - `contentPath`: string, required.
  - `createdAt`: string, required.
  - `updatedAt`: string, required.
- Status codes:
  - `200 OK`: 수정 성공.
  - `400`: 수정 필드 누락, 잘못된 파일명, 잘못된 상대 경로.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `404`: asset 없음.
  - `409`: 동일한 `sourceRelativePath`를 다른 asset이 사용 중.
  - `422`: 요청 본문 또는 path 파라미터 형식 오류.
- Error cases:
  - `VALIDATION_ERROR`: 수정 필드 누락, 잘못된 파일명 또는 잘못된 상대 경로.
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: admin 권한 없음.
  - `NOT_FOUND`: asset 없음.
  - `CONFLICT`: 동일한 `sourceRelativePath` 충돌.

### DELETE /api/v1/admin/cms/assets/{assetId}
- 설명: 관리자 권한으로 참조 중이지 않은 CMS 파일 asset을 삭제한다.
- Auth: authenticated admin.
- Path params:
  - `assetId`: integer, required, 삭제할 CMS asset ID.
- Query params: 없음.
- Request body: 없음.
- Response body:
  - `assetId`: number, required.
  - `deleted`: boolean, required.
- Status codes:
  - `200 OK`: 삭제 성공.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `404`: asset 없음.
  - `409`: CMS 콘텐츠 또는 page JSON이 asset을 참조 중.
  - `422`: path 파라미터 형식 오류.
- Error cases:
  - `UNAUTHORIZED`: 인증 실패.
  - `FORBIDDEN`: admin 권한 없음.
  - `NOT_FOUND`: asset 없음.
  - `CONFLICT`: 참조 중인 CMS asset 삭제 시도.

### GET /api/v1/cms/pages
- 설명: CMS page 목록을 조회한다.
- 인증: public
- Path params: 없음
- Query params: 없음
- Request body: 없음
- Response body:
  - `items`: array, required, page object 목록.
  - `items[].pageKey`: string, required.
  - `items[].content`: object, required, page별 자유 JSON content.
  - `items[].updatedAt`: string | null, required.
  - `page`: number, optional.
  - `size`: number, optional.
  - `total`: number, optional.
- Status codes:
  - `200 OK`: 조회 성공.

### GET /api/v1/cms/pages/{pageKey}
- 설명: CMS page 단건 content를 조회한다.
- 인증: public
- Path params:
  - `pageKey`: string, required, page 식별자.
- Query params: 없음
- Request body: 없음
- Response body:
  - `pageKey`: string, required.
  - `content`: object, required.
  - `updatedAt`: string | null, required.
- Status codes:
  - `200 OK`: 조회 성공.
  - `404`: page 없음.

### GET /api/v1/cms/{resourceName}
- 설명: CMS resource 목록을 조회한다.
- 인증: public
- Path params:
  - `resourceName`: string, required, 허용값은 CMS Resource names 목록과 같다.
- Query params:
  - `page`: number, optional.
  - `size`: number, optional.
  - `active`: boolean, optional, active 상태가 있는 resource에만 의미가 있다.
- Request body: 없음
- Response body:
  - `items`: array, required.
  - `items[].resource`: string, required.
  - `items[].id`: number, required.
  - `items[].data`: object, required, 기존 CMS 필드 payload.
  - `items[].createdAt`: string | null, required.
  - `items[].updatedAt`: string | null, optional.
  - `page`: number, required.
  - `size`: number, required.
  - `total`: number, required.
- Status codes:
  - `200 OK`: 조회 성공.
  - `404`: resource 없음.
  - `422`: query/path 형식 오류.

### GET /api/v1/cms/{resourceName}/{contentId}
- 설명: CMS resource 단건을 조회한다.
- 인증: public
- Path params:
  - `resourceName`: string, required.
  - `contentId`: number, required.
- Query params: 없음
- Request body: 없음
- Response body:
  - `resource`: string, required.
  - `id`: number, required.
  - `data`: object, required.
  - `createdAt`: string | null, required.
  - `updatedAt`: string | null, optional.
- Status codes:
  - `200 OK`: 조회 성공.
  - `404`: resource 또는 content 없음.

### PATCH /api/v1/admin/cms/pages/{pageKey}
- 설명: CMS page content를 수정한다.
- 인증: authenticated admin
- Path params:
  - `pageKey`: string, required.
- Query params: 없음
- Request body:
  - `content`: object, required, page 전체 content JSON.
- Response body:
  - `pageKey`: string, required.
  - `content`: object, required.
  - `updatedAt`: string | null, required.
- Status codes:
  - `200 OK`: 수정 성공.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `404`: page 없음.
  - `422`: 요청 형식 오류.

### POST /api/v1/admin/cms/{resourceName}
- 설명: CMS resource row를 생성한다.
- 인증: authenticated admin
- Path params:
  - `resourceName`: string, required.
- Query params: 없음
- Request body:
  - `data`: object, required, 생성할 CMS 필드 payload.
- Response body:
  - `resource`: string, required.
  - `id`: number, required.
  - `data`: object, required.
  - `createdAt`: string | null, required.
  - `updatedAt`: string | null, optional.
- Status codes:
  - `201 Created` 또는 `200 OK`: 생성 성공.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `404`: resource 없음.
  - `422`: 요청 형식 오류.

### PATCH /api/v1/admin/cms/{resourceName}/{contentId}
- 설명: CMS resource row를 수정한다.
- 인증: authenticated admin
- Path params:
  - `resourceName`: string, required.
  - `contentId`: number, required.
- Query params: 없음
- Request body:
  - `data`: object, required, 수정할 CMS 필드 payload.
- Response body:
  - `resource`: string, required.
  - `id`: number, required.
  - `data`: object, required.
  - `createdAt`: string | null, required.
  - `updatedAt`: string | null, optional.
- Status codes:
  - `200 OK`: 수정 성공.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `404`: resource 또는 content 없음.
  - `422`: 요청 형식 오류.

### DELETE /api/v1/admin/cms/{resourceName}/{contentId}
- 설명: CMS resource row를 삭제한다.
- 인증: authenticated admin
- Path params:
  - `resourceName`: string, required.
  - `contentId`: number, required.
- Query params: 없음
- Request body: 없음
- Response body:
  - `resource`: string, required.
  - `id`: number, required.
  - `deleted`: boolean, required.
- Status codes:
  - `200 OK` 또는 `204 No Content`: 삭제 성공.
  - `401`: 인증 실패.
  - `403`: admin 권한 없음.
  - `404`: resource 또는 content 없음.

## 2026-07-26 Lab Runtime 프론트엔드 소비 계약

이 절은 현재 프론트엔드가 최신 Lab Runtime 연동에서 지켜야 하는 공개 API 경계를 고정한다. 브라우저는 PFM API 서버의 `/api/v1` HTTP endpoint와 API 서버 WebSocket만 호출한다. Lab Server/Gateway URL, `X-API-Key`, Gateway bearer token, Cloudflare credential은 브라우저 환경변수, bundle, storage, 화면 또는 로그에 두지 않는다.

### Simulation parameter와 input preview

- 수동 입력 화면은 `GET /api/v1/simulation-parameter-dictionary`, `GET /api/v1/simulation-input-templates`, `GET /api/v1/simulation-input-templates/{inputTemplate}`를 사용한다.
- 사용자가 case를 선택하면 template detail의 `requestPayload.parameters` 전체를 배열 순서 그대로 편집 state로 복사한다. 각 행의 public identity는 `(parameterName, occurrence)`이고 React key도 두 값을 함께 사용한다.
- 각 `value`는 parse하지 않는 `string | null`이다. `"1.0D-3"`, `".TRUE."`, `"'LIQUID:L'"`, `"BB"` 같은 runtime literal을 원문 그대로 유지하며 빈 input은 `null`로 저장한다.
- `inputName`은 dictionary의 추적 metadata일 뿐 편집 identity나 저장 DTO가 아니다.
- 수동 저장은 `PUT /api/v1/simulations/{simulationId}/parameters`로 전체 snapshot을 교체한다. Body는 `alloyType`, `inputTemplate`, optional nullable `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters[]`만 포함한다. `simulationName`, `mpiNodes`, `inputName`, `elements`, `composition`, `phases` 및 구 typed 물리 필드는 포함하지 않는다.
- 저장 성공 응답의 `parameters.contract`는 `lab_parameter_dictionary_v1`이며, 응답 배열과 version을 다음 편집의 authoritative state로 사용한다.
- 구 `PATCH /api/v1/simulations/{simulationId}` typed payload와 133개 정적 key catalog는 LLM/legacy compatibility 경계에만 남는다. 신규 수동 입력의 데이터 소스나 PUT DTO로 사용하지 않는다.

| Lab family | `inputTemplate` |
| --- | --- |
| `aluminum` | `alfemnsi_recycle`, `alsi_dendritic`, `alsi_eutectic`, `benchmark_5comp` |
| `ndfeb` | `3d_surface_nucleation`, `spot_nucleation`, `surface_nucleation` |

- 빈 case를 임의 기본 case로 바꾸지 않는다. Case 선택 전에는 저장과 실행을 차단한다.
- 빈 양식이 필요할 때만 dictionary의 `requestPayload.parameters`를 사용한다. Template 기본값을 dictionary, Python GUI 또는 정적 프론트 상수에서 추정하지 않는다.
- dictionary/list/detail이 `503`이면 빈 목록이나 fallback parameter로 바꾸지 않고 편집·저장·실행을 준비 미완료 상태로 차단한다.
- 수동 저장의 422 field는 `parameters.parameters.{index}.value`, `parameters.inputTemplate`, `parameters.inputTemplateVersion`, `parameters.parameterDictionaryVersion`에 연결한다. 409는 저장 성공으로 처리하지 않고 상세를 다시 읽어야 한다.
- `GET /api/v1/simulations/{simulationId}/input-preview`는 Lab으로 보낼 outbound request snapshot이다. 프론트는 filename을 `lab-simulation-request.json`, 설명을 “Lab 제출 요청 미리보기”로 표시하고 JSON text로 내려받는다.
- preview는 실제 `AA_PFM_input.TXT`가 아니다. solver input, TDB 선택 및 runtime package materialization은 Lab Runtime 책임이며 preview와 실제 solver input의 byte 동일성을 보장하지 않는다.

### LLM response parameter 편집 반영

- `POST /api/v1/chat-sessions/{sessionId}/messages`의 최신 LLM public 응답은 `canRun`, `parameter`, `missingFields`, `llmResponse`를 기준으로 한다.
- 연결 simulation detail의 `parameters`가 worker flat shape 또는 backend nested canonical shape여도 `simulationParameterMappers.ts`가 각각의 값을 개별 Parameter 탭 input으로 hydrate한다.
- Flat mapping은 `alloy`, `dimension`, `gridSize`, `mpiPartition`, `coolingRate`, `temperatureRange.initial/final`, `interfaceWidth`, `nucleationInterval`, `phases`, `output.graphic_output_period_steps`를 포함한다.
- Nested mapping은 `alloy_system`, `composition`, `domain.grid`, `domain.mpi`, `process.cooling_rate`, `thermodynamics.temp_max/temp_min`, `phase_field.interface_width`, `nucleation.check_period`, `phases`, `output.graphic_interval`을 포함한다.
- 이미 존재하는 exact Lab parameter 값은 파생된 flat/nested 값보다 우선한다. LLM 응답에 포함된 각 값은 Parameter 탭을 열 때 해당 전용 input이나 exact Lab input에 항상 표시된다.

### Job create, reconciliation과 monitor WebSocket

- `POST /api/v1/simulations/{simulationId}/jobs`는 non-idempotent create 요청이다. timeout, network failure 또는 `502` 뒤에 같은 POST를 자동 재전송하지 않는다.
- 신규 수동 편집 state는 저장 성공 응답에 `parameters.contract="lab_parameter_dictionary_v1"`가 확인되어야 실행할 수 있다. LLM/legacy canonical 초안은 backend의 `isExecutable`과 job validation을 authoritative하게 따른다.
- API 서버는 외부 호출 전에 local `submitted` attempt를 저장할 수 있다. create 결과가 불명확하면 `GET /api/v1/simulations/{simulationId}/jobs?sync=false`를 먼저 다시 읽는다.
- 목록에 `submitted`, `pending`, `running` attempt가 있으면 해당 `jobId`를 workflow에 연결하고 monitoring을 시작한다. 목록 조회도 실패하거나 active attempt를 찾지 못하면 “제출 결과 불확실” 상태를 유지하고 blind retry를 허용하지 않는다.
- `completed`, `failed`, `cancelled`는 terminal이다. 한 번 관찰한 terminal 상태는 이후 stale `submitted`, `pending`, `running` polling/WS 응답으로 되돌리지 않는다. MPI snapshot만 뒤늦게 보강될 수 있다.
- cancel 응답이 `stop_pending`이면 terminal로 취급하지 않는다. cancel `502` 또는 identity 불일치에서는 화면을 낙관적으로 `cancelled`로 바꾸지 않고 기존 상태를 유지한 채 detail을 다시 조회한다.
- `WS /api/v1/jobs/{jobId}/monitor/ws?accessToken=...&sync=false` 연결 직후 첫 client message로 다음 payload를 보낸다.

```json
{
  "type": "subscribe",
  "channels": ["status", "scalars"],
  "image_fields": []
}
```

- server의 `{ "type": "ping" }`에는 즉시 `{ "type": "pong" }`으로 응답한다.
- 정상 public message의 identity는 API 서버의 `jobId`, `simulationId`다. 프론트는 현재 monitor 대상과 두 ID가 일치하는 message만 반영하고, Lab `user_uuid`, Lab `simulation_id`, `simulation_name` 또는 임의 upstream key를 상태에 저장하지 않는다.
- 프론트가 소비하는 type allowlist는 `status`, `scalar_data`, `log`, `image`, `error`, `subscribed`, `channels_updated`, `ping`, `pong`이다. 현재 workflow status mapper는 공개 `status`/`error` 메시지와 connection-control 메시지만 반영하고 나머지는 필요한 화면이 도입될 때 type별 DTO를 추가한다.

### Result summary와 public content

- Result summary/detail에서 `summary.appDirectory`를 기대하거나 화면에 표시하지 않는다.
- `summary.totalFiles`가 제공되면 Lab `fields` 통계의 `vtr_files + pvtr_files` 합계로 취급한다. 브라우저가 upstream 경로나 파일 수를 재구성하지 않는다.
- timestep count와 실제 Lab output label은 다른 값이다. `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps`의 `total_timesteps`로 `0..N-1` label을 만들지 않는다.
- 실제 label은 paginated `GET /api/v1/results/{resultId}/fields/{fieldName}/files?page={page}&size=100&refresh=false`의 모든 page를 순회해 `items[].timestep`에서 수집하고 중복 제거·오름차순 정렬한다. `total_timesteps`는 충분한 label을 수집했을 때 후속 page 요청을 줄이는 count hint로만 사용한다.
- content endpoint의 `{timestep}`에는 위 실제 label을 그대로 전달한다. 예를 들어 label이 `10000`, `20000`이면 `0`, `1`을 대신 호출하지 않는다.
- content adapter는 공개 root/piece allowlist만 반환한다. upstream 응답에 private `user_uuid`나 Lab `simulation_id`가 섞여 있어도 UI DTO에서 제거한다.

### Backend visualization session

- public visualization status는 `created`, `active`, `closing`, `closed`, `failed`다.
- PATCH control, screenshot 및 close action은 `created`와 `active`에서만 활성화한다. `closing`, `closed`, `failed`에서는 상세 조회만 허용하고 action을 비활성화한다.
- visualization detail의 `websocketUrl`은 nullable이다. Admin/presentation은 `viewerUrl`/`websocketUrl` 원문이나 query token을 렌더링·복사하지 않고 lifecycle 판단에만 사용한다. `failed` detail의 `errorMessage`는 안전한 사용자 오류로 표시한다.
- control request에서 생략은 “보내지 않음”이고 명시적 `null`은 `422`다. 현재 `lib/api/visualizations.ts` adapter는 explicit null을 transport 전에 거부하며, 빈 update body도 전송하지 않는다.
- visualization session create도 non-idempotent create이므로 timeout/network/502 뒤 자동 재전송하지 않는다. Admin 화면은 result별 id-only `sessionStorage` safety marker를 먼저 기록한 뒤 result detail을 다시 읽는다. 기존 session을 확인할 수 없으면 marker와 “결과 불확실” 상태를 유지하고, 다음 create 동작은 위험을 설명하는 확인 dialog를 거친 사용자의 명시적 재시도만 허용한다. Marker는 같은 탭 reload용 client guard이며 backend mapping을 대체하지 않는다.

### Validation error field mapping

- FastAPI 422 location의 snake_case segment는 폼 연결용 `invalidFields`/`validationErrors[].field`에서 camelCase로 바꾼다. 예를 들어 `body.parameters.input_template`은 `parameters.inputTemplate`이다.
- `validationErrors[].sourceField`는 backend 원본 진단 경로를 그대로 보존한다. 화면 control label이나 state key로 사용하지 않는다.
- 422는 사용자 입력 수정 상태로 유지하고 자동 재시도하지 않는다. 502는 field 전체를 잘못된 값으로 표시하지 않고 runtime/운영 오류로 구분한다.
- Runtime 오류는 안전한 `error.message`, retryable flag와 allowlisted correlation 값만 표시한다. `upstreamDetail`, credential/header 값, URL/token이 포함된 `actionGuide`, visualization URL은 화면·복사 UI·workflow state에 노출하지 않는다.

### Composite/export 범위

첨부된 Runtime 가이드는 composite/export의 정확한 schema를 별도 외부 `specification.md`에 위임하지만, 그 원문은 이번 저장소 입력으로 제공되지 않았다. 현재 프론트에는 Lab composite endpoint 또는 visualization export create/status/cancel/manifest/download adapter가 구현되어 있지 않다. 따라서 endpoint, request/response DTO, null/default 규칙을 이 저장소 명세에 추정해서 추가하지 않는다. 정확한 외부 명세가 제공된 뒤 API adapter와 테스트를 먼저 정의한다.

동일한 이유로 `/field`, `/timestep`, `/colormap`, `/view`, `/camera-preset` 단일 제어 proxy adapter도 아직 구현하지 않는다. 첨부 가이드에서 request의 생략/명시적 null 의미는 확인했지만 각 endpoint의 exact response DTO는 외부 `specification.md`에만 위임되어 있다. 현재 확인된 aggregate visualization update adapter와 이 미확정 proxy family를 혼용하거나 snake_case/camelCase fallback을 추정하지 않는다.

## PFM Backend Direct VTK 계약
### GET /api/v1/results/{resultId}/fields/{fieldName}/files
- 설명: 인증된 사용자가 접근 가능한 result field의 paginated output file catalog를 조회한다. Direct VTK viewer는 이 목록에서 실제 timestep label을 수집한다.
- 인증: authenticated
- Path params:
  - `resultId`: string, required, result UUID.
  - `fieldName`: string, required, Lab output field name.
- Query params:
  - `page`: number, optional, 1-based page.
  - `size`: number, optional. 프론트 label 수집 helper는 `100`을 사용한다.
  - `timestep`: number, optional, 실제 output label로 단일 timestep을 필터링한다.
  - `fromTimestep`, `toTimestep`: number, optional, label 범위 필터.
  - `refresh`: boolean, optional. 프론트 label 수집 helper는 `false`를 명시한다.
- Request body: 없음
- Response body:
  - `resultId`: string, required.
  - `fieldName`: string, required.
  - `items`: array, required.
  - `items[].fileId`: string, required.
  - `items[].name`: string, required.
  - `items[].type`: `"output"`, required.
  - `items[].fieldName`: string, required.
  - `items[].timestep`: number | null, required. `null`이 아닌 finite 값만 실제 label catalog에 포함한다.
  - `items[].sizeBytes`: number | null, required.
  - `page`, `size`, `total`: number, required.
  - `hasNext`: boolean, required.
  - `catalogStatus`: string, required.
- 프론트는 `hasNext=true`인 동안 다음 page를 조회하고, label을 중복 제거한 뒤 오름차순 정렬한다.

### GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps
- 설명: 인증된 사용자가 접근 가능한 result field의 timestep 총 개수를 조회한다.
- 인증: authenticated
- Path params:
  - `resultId`: string, required, result UUID.
  - `fieldName`: string, required, Lab output field name.
- Query params: 없음
- Request body: 없음
- Response body:
  - `total_timesteps`: number, required, 해당 field에서 발견된 timestep 총 개수. 실제 output label 목록이 아니며 label 생성에 사용하지 않는다.
- 실제 timestep label은 paginated field files endpoint의 `items[].timestep`에서 수집한다.
- 응답 필드명은 Lab Server 명세를 그대로 따라 `snake_case`로 반환한다.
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
  - `timestep`: number, required, field files 응답의 `items[].timestep`에서 얻은 실제 Lab output label.
- Query params:
  - `includePieces`: boolean, optional, VTR piece 파일 본문 포함 여부. 프론트 helper는 `true`로 호출한다.
- Request body: 없음
- Response body:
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
- 공개 응답은 위 VTK 필드만 포함한다. `user_uuid`, Lab `simulation_id` 같은 private upstream identity는 API 서버 응답 및 프론트 adapter 결과에서 제거한다.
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

## 2026-07-11 PFM Feedback Contracts

### PUT /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback
- Description: stores a single feedback value for an AI assistant chat message.
- Frontend access policy: only `admin` and `kmu_cmsl` users can see or call this feature.
- Path params:
  - `sessionId`: string, required, chat session UUID/path segment.
  - `messageId`: string, required, assistant message UUID/path segment.
- Request body:
  - `feedbackType`: string, required, one of `LIKE`, `DISLIKE`.
- Response body:
  - `feedbackId`: string, required.
  - `messageId`: string, required.
  - `raterAccountId`: string, required.
  - `feedbackType`: string, required, one of `LIKE`, `DISLIKE`.
  - `createdAt`: string, required, ISO datetime.
  - `updatedAt`: string, required, ISO datetime.
- Status codes:
  - `200 OK`: feedback saved or replaced.
  - `401`: unauthenticated.
  - `403`: role is not `admin` or `kmu_cmsl`, or message cannot be rated.
  - `404`: chat session or message not found.
  - `422`: invalid feedback type or request body.

### Feedback Sheet Form Family
- Description: manages feedback sheet definitions, columns, and job feedback rows.
- Frontend access policy: feedback sheet surfaces are rendered only for `admin` and `kmu_cmsl`. Direct navigation uses `/simulation2/feedback-sheet`, while the admin console embeds the same sheet surface at `/cmsl20043?tab=feedback-sheets`. General users must not receive controls that call this endpoint family.
- Form DTO:
  - `formId`: string, required.
  - `name`: string, required.
  - `description`: string | null, required.
  - `createdBy`: string, required.
  - `updatedBy`: string, required.
  - `columns`: `FeedbackFormColumn[]`, required.
  - `createdAt`: string, required.
  - `updatedAt`: string, required.
- Column DTO:
  - `columnId`: string, required.
  - `name`: string, required.
  - `dataType`: string, required, one of `text`, `number`, `boolean`, `datetime`, `json`.
  - `description`: string | null, required.
  - `isRequired`: boolean, required.
  - `displayOrder`: number, required.
  - `createdAt`: string, required.
  - `updatedAt`: string, required.
- Row DTO:
  - `rowId`: string, required.
  - `formId`: string, required.
  - `authorUserId`: string, required.
  - `jobId`: string, required.
  - `values`: object, required, keyed by `columnId`; values are sent as strings by the frontend.
  - `createdAt`: string, required.
  - `updatedAt`: string, required.

#### GET /api/v1/feedback-forms
- Query params: `page`, `size`.
- Response body: `{ items, page, size, total }` where `items` is `FeedbackForm[]`.

#### POST /api/v1/feedback-forms
- Request body: `{ name: string, description?: string | null }`.
- Response body: `FeedbackForm`.

#### GET /api/v1/feedback-forms/{formId}
- Response body: `FeedbackForm` with columns.

#### PATCH /api/v1/feedback-forms/{formId}
- Request body: `{ name?: string, description?: string | null }`.
- Response body: `FeedbackForm`.

#### DELETE /api/v1/feedback-forms/{formId}
- Response body: `{ formId: string, deleted: boolean }`.

#### POST /api/v1/feedback-forms/{formId}/columns
- Request body: `{ name: string, dataType?: FeedbackColumnDataType, description?: string | null, isRequired?: boolean, displayOrder?: number }`.
- Response body: `FeedbackForm`.

#### PATCH /api/v1/feedback-forms/{formId}/columns/{columnId}
- Request body: `{ name?: string, dataType?: FeedbackColumnDataType, description?: string | null, isRequired?: boolean, displayOrder?: number }`.
- Response body: `FeedbackForm`.

#### DELETE /api/v1/feedback-forms/{formId}/columns/{columnId}
- Response body: `{ formId: string, columnId: string, deleted: boolean }`.

#### GET /api/v1/feedback-forms/{formId}/rows
- Query params: `page`, `size`, optional `jobId`, optional `authorUserId`.
- Response body: `{ items, page, size, total }` where `items` is `FeedbackFormRow[]`.

#### POST /api/v1/feedback-forms/{formId}/rows
- Request body: `{ jobId: string, values: Record<string, string> }`.
- Response body: `FeedbackFormRow`.

#### PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}
- Frontend rule: show edit controls only for rows whose `authorUserId` equals the current authenticated user id.
- Request body: `{ values: Record<string, string> }`.
- Response body: `FeedbackFormRow`.

#### DELETE /api/v1/feedback-forms/{formId}/rows/{rowId}
- Frontend rule: show delete controls only for rows whose `authorUserId` equals the current authenticated user id.
- Response body: `{ formId: string, rowId: string, deleted: boolean }`.
