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

## PFM Backend Direct VTK 계약
### GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps
- 설명: 인증된 사용자가 접근 가능한 result field의 timestep 총 개수를 조회한다.
- 인증: authenticated
- Path params:
  - `resultId`: string, required, result UUID.
  - `fieldName`: string, required, Lab output field name.
- Query params: 없음
- Request body: 없음
- Response body:
  - `total_timesteps`: number, required, 해당 field에서 발견된 timestep 총 개수. 응답은 실제 timestep 값 목록을 포함하지 않으며, 클라이언트는 `0..total_timesteps-1` 범위로 timestep index를 직접 구성해 content 조회 path param으로 사용한다.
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
  - `timestep`: number, required, 조회할 timestep index. timesteps 응답의 `total_timesteps`로 구성한 `0..total_timesteps-1` 범위의 index 값을 전달한다.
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
