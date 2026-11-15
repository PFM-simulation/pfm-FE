# 피드백 유저 태그와 이메일 알림

## 리소스·인증

PC·모바일의 게시글, 게시글 댓글, PPT 페이지 댓글에 사용자 태그를 제공한다. 기존 게시글/댓글 저장 API는 유지하고, 저장된 대상의 태그를 별도 리소스로 관리한다. 공용 form 댓글에는 새 태그 UI를 제공하지 않는다.

모든 API는 기존 Bearer 인증·이메일 인증 정책을 따른다. 조회·검색은 form의 `allowedRoles` 접근 권한을, PUT은 추가로 대상 작성자를 확인한다. 관리자도 다른 작성자의 태그를 변경할 수 없다. 없는/삭제된 form·게시글·댓글, 다른 게시글의 댓글, 활성 셀이 없는 게시글은 404다. 비활성 계정, 이메일 미등록 계정, 해당 form 접근 권한이 없는 계정은 검색·태그 대상에서 제외한다. 이름과 로그인 ID로 동명이인을 구분하며 이메일 주소는 응답하지 않는다.

## GET /api/v1/feedback-forms/{formId}/mention-users

- Path: `formId` (string, 필수, 기존 form 공개 ID).
- Query: `q` (string, 필수, 1~100자). 공백 제거·대소문자 무시·선행 `@` 제거 후 표시 이름 또는 로그인 ID의 부분 일치로 검색한다. 정규화 후 빈 검색어면 빈 배열이다.
- Body 없음. Response 200: 후보 DTO 배열, 최대 20명, 이름·사용자 ID 순서. 페이지·total 필드는 없다.
- 후보 DTO: `userId` (UUID string), `displayName` (string), `loginId` (string), 모두 필수·null 불가. 이메일·역할·비밀번호는 포함하지 않는다.

## GET /api/v1/feedback-forms/{formId}/rows/{rowId}/mentions

- Path: `formId`, `rowId` (string, 필수).
- Query·Body 없음. Response 200: 태그 DTO 배열. 태그가 없으면 `[]`.

## PUT /api/v1/feedback-forms/{formId}/rows/{rowId}/mentions

- Path: `formId`, `rowId` (string, 필수). Query 없음.
- Body: `{ "userIds": ["사용자 UUID"] }`. `userIds`는 필수 UUID 배열, null 불가, 중복 불가, 최대 10명. `[]`는 전체 태그 해제다. 이메일 등 추가 필드는 422로 거부한다.
- Response 200: 교체된 태그 DTO 배열. 태그를 먼저 저장하고 신규·미전달 알림을 등록 이메일로 발송한다. SMTP 실패도 태그 저장은 유지되며 해당 상태가 `failed`인 200 응답이다. 프런트엔드는 이를 알림 성공으로 표시하지 않는다.

## GET /api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}/mentions

- Path: `formId`, `rowId`, `commentId` (string, 필수).
- Query·Body 없음. Response 200: 해당 댓글의 태그 DTO 배열. PPT 페이지 댓글도 동일하다.

## PUT /api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}/mentions

- Path: `formId`, `rowId`, `commentId` (string, 필수). Query 없음.
- Body·Response는 게시글 PUT과 같다. 대상 댓글은 지정한 form/row에 속해야 하며 댓글 작성자만 변경한다.

## 태그 응답과 오류

태그 DTO는 후보 DTO의 세 필드와 필수·null 불가 `notificationStatus`를 제공한다.

| 상태 | 의미 |
| --- | --- |
| `pending` | 태그 저장 후 아직 SMTP 발송을 점유하지 않음 |
| `sending` | 한 요청이 발송을 점유함. 다른 요청은 동시에 재발송하지 않음 |
| `sent` | SMTP 서버가 메일을 수락함. 수신함 도착·열람 보장은 아님 |
| `failed` | SMTP 오류 또는 발송 직전 대상/수신자 권한 검증 실패 |

공통 오류: 401 `UNAUTHORIZED` 인증 실패, 403 기존 이메일 인증 정책 또는 `FORBIDDEN` 타인 대상 변경, 404 `NOT_FOUND` 접근 불가·삭제·범위 불일치, 400 `INVALID_MENTION_USER` 존재하지 않거나 태그 불가능한 계정, 422 요청 형식 오류, 503 `FEEDBACK_MIGRATION_UNAVAILABLE` 스키마 보강 실패. DB 장애는 기존 오류 처리 경계를 따른다. 내부 SMTP 오류와 이메일 주소는 공개하지 않는다.

## 저장·재시도·메일 연동

- 글/댓글 저장과 태그 PUT은 별도 요청이다. 내용 저장 후 태그 저장·메일이 실패하면 내용 저장 완료 상태를 표시하고 원래 ID로 태그·알림만 재시도한다. 내용 POST/PATCH를 반복하지 않는다. 일부 알림만 성공한 경우 성공 수신자를 재발송하지 않는다.
- 새 글·댓글은 태그가 선택된 경우에만 PUT을 호출한다. 수정 시 기존 태그를 먼저 읽고 조회 실패 중에는 저장을 차단해 기존 태그를 지우지 않는다. 태그 해제 후 재추가하면 새 알림을 발송한다.
- PUT은 같은 대상/수신자의 `sent`를 유지한다. 실패 알림은 사용자의 저장·재시도 동작에서만 다시 보낸다. 자동 반복 발송 스케줄은 없다. 프로세스 중단으로 남은 `sending`은 5분 후 명시적 PUT에서 재점유할 수 있다. SMTP 수락 직후 DB 기록 전 중단처럼 결과를 알 수 없는 경우 재시도 중복 가능성은 남는다.
- 발송 직전에 등록 이메일·활성 상태·form 접근·대상 존재를 다시 확인한다. 클라이언트가 수신 주소를 지정할 수 없다. 각 수신자에게 별도 plain-text 메일을 보내며 작성자 이름, 게시글 제목(최대 300자), 로그인 필요한 게시판 링크를 포함한다. 전체 본문이나 다른 수신자 주소는 포함하지 않는다.
- API의 `FeedbackMentionMailGateway`가 기존 `SmtpVerificationMailGateway`를 재사용한다. 기존 `PFM_EMAIL_SMTP_*`, `PFM_EMAIL_FROM_*` 설정 및 TLS/SSL·인증·timeout 오류 변환을 따른다. 기본 SMTP 연결 timeout은 10초다. FE 태그 PUT timeout은 120초이며 실패 후 자동 재시도하지 않는다.
- `PFM_FEEDBACK_BOARD_URL`은 서버에서 구성하는 이메일의 게시판 주소다. 기본값은 `https://cmsl.kookmin.ac.kr/simulation2/feedback-sheet`. 수신자는 로그인한 뒤 제목으로 글을 확인한다. API 서버 배포·기존 SMTP 설정이 먼저 준비되어야 FE 태그 기능을 운영에서 사용할 수 있다.
- 실제 수신자에게 테스트 메일을 보내지 않았다. SMTP 대역·서비스·쿼리/스키마 계약과 로컬 브라우저로 검증했다. 실제 MySQL 마이그레이션과 운영 메일 수신은 배포 환경에서 확인해야 한다.
