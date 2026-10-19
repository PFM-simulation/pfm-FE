# 피드백 서버 계약과 FE 이관 상태

## 폴더 계약과 FE 적용 (2026-10-05)

인접 `pfm-api-server`의 `feat/feedback-folders-20261005` 브랜치 문서·구현을 기준으로
서버의 피드백 모델을 폴더 → 하위 form → 게시글로 변경했다. 기존 form은 서버의 최초 스키마
보강에서 동일명 폴더 아래로 연결되며 `formId`, 설명, 질문, 응답, 댓글, 첨부, 접근 역할을 유지한다.
FE는 이관을 실행하거나 form UUID를 새로 만들지 않는다. 서버의 `feedback_form_folders` 테이블과
`feedback_forms.folder_id`는 백엔드 소유다.

`FeedbackFolder` 응답의 `folderId`, `name`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt`은
모두 필수·null 불가다. `FeedbackForm.folderId`도 필수·null 불가다. 폴더 목록과 폴더별 form 목록은
`{items, page, size, total}`로 페이지를 반환하며 기본 page=1, size=20, 최대 size=100이다.
현재 FE 이슈 화면은 폴더 경로를 호출하지 않고 `GET /api/v1/feedback-forms`의 모든 페이지와
각 `GET /api/v1/feedback-forms/{formId}/rows`의 모든 페이지를 수집한다. 접근 가능한
기존 form의 글을 긴급 상태 우선, 그 안에서는 작성 시각 역순으로 한 이슈 목록에 표시하고 화면에서 20개씩 나눈다.
일부 페이지 수집에 실패하면 불완전한 목록을 성공으로 표시하지 않는다.

새 이슈 동작에서 접근 가능한 `연구 피드백` form이 없을 때만 기존 호환 경로
`POST /api/v1/feedback-forms`로 `name=연구 피드백`,
`description=연구 이슈와 개선 의견`, `allowedRoles=[ADMIN,KMU_CMSL]`을 전송한다.
서버가 동일명 폴더와 첫 form을 함께 만든다. 조회만으로 form을 만들지 않는다.
기존 글은 원래 form의 UUID와 컬럼·댓글·첨부를 유지하며 폴더 및 여러 form API는
이전 클라이언트용으로 계속 제공된다. 같은 이름의 form이 여러 개여도 FE 목록은 통합된다.

| Method/path | 요청 | 성공 | 실패 |
| --- | --- | --- | --- |
| `GET /api/v1/feedback-folders` | page, size 선택 | 200 폴더 목록 | 401, 422 |
| `POST /api/v1/feedback-folders` | `{name}` 필수, 1~200자 | 201 폴더 | 401, 403, 422 |
| `GET /api/v1/feedback-folders/{folderId}` | 폴더 UUID | 200 폴더 | 401, 404 |
| `PATCH /api/v1/feedback-folders/{folderId}` | `{name}` 필수, 1~200자 | 200 변경된 폴더 | 401, 403, 404, 422 |
| `DELETE /api/v1/feedback-folders/{folderId}` | 본문 없음 | 200 `{folderId,deleted:true}` | 401, 403, 404, 409 `FOLDER_NOT_EMPTY` |
| `GET /api/v1/feedback-folders/{folderId}/forms` | page, size 선택 | 200 `FeedbackForm` 목록 | 401, 404, 422 |
| `POST /api/v1/feedback-folders/{folderId}/forms` | `{name,description?,allowedRoles?}` | 201 `FeedbackForm` | 400 `INVALID_ALLOWED_ROLES`, 401, 403, 404, 422 |

모든 경로는 기존 PFM bearer 인증과 `lib/apiClient.ts`를 사용한다. 폴더는 이름만 수정할 수 있고
활성 하위 form이 있으면 삭제할 수 없다. 서버의 form별 `allowedRoles` 제한은 폴더 조회에도
적용된다. 현재 PC·모바일 이슈 화면은 폴더·게시판 선택이나 관리 UI를 표시하지 않는다.
상세 서버 계약은 인접 서버의 `docs/api/specification.md`를 따른다. 사용자 관리
`.codex/ref_docs/specification.md`는 FE 작업에서 수정하지 않았다.

서버 row의 필수 `status`는 `open`, `closed`, `emergency_error`다. `emergency_error`는 긴급 오류이고 Open 목록에 속한다. 새 row와 기존 상태 미기록 row는 `open`이다.
게시판에 접근 가능한 `admin|kmu_cmsl` 사용자는 작성자와 관계없이 `PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}/status`에
`{"status":"closed"}`, `{"status":"open"}` 또는 `{"status":"emergency_error"}`를 보낸다. FE는 상태를 브라우저에
저장하지 않고 서버 응답과 재조회 목록을 사용한다. 이전 form별 공용 댓글은 API에 남지만 통합 이슈 화면에는 표시하지 않는다.
긴급 글 작성 시 row POST는 기존 계약대로 `values`만 보내며 `201 FeedbackFormRow.rowId`를 받은 뒤 같은 row의 상태 PATCH로 `emergency_error`를 저장한다. 상태 PATCH 실패 시 생성된 글은 `open`으로 남고 FE는 해당 ID의 PATCH만 재시도한다. `emergency_error`는 통합 Open 목록에서 작성 시각과 무관하게 먼저 배치하며 PC·모바일 목록과 상세에 붉은 배경·상태 표시를 사용한다.
FE 진입은 `kmu_cmsl|admin` 역할로 제한하되 서버는 기존 form별 `allowedRoles`를 검사한다.

## 기준과 현재 상태

계약 owner는 PFM API 서버다. 2026-09-17 dev `fa659e5979f9de922838f0ebbc0204cb7e67aac0`의
[상세 명세](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/api/specification.md)와
[OpenAPI](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/api/openapi.json)를 대조했다.
이후 FE는 Job 독립 게시글과 공용·게시글별 댓글을 지원하도록 이관했다.
2026-09-29에는 인접 백엔드 저장소 `pfm-api-server/docs/api/specification.md`의
작성자 이름 계약을 추가 대조했다. FE의 사용자 관리 `.codex/ref_docs` 사본은 변경하지 않았다.

게시글과 공용·게시글별 댓글의 `authorUserName`은 필수 non-null 문자열이다.
서버가 작성 시점의 사용자 표시 이름을 저장하며, 이후 계정 이름 변경에 따라 바뀌지 않는다.
기존 데이터는 최초 지연 이관 시 사용자 이름으로 채워진다. FE는 응답의 이름을 표시하고
생성·수정 body에 이름을 보내거나 별도 사용자 조회로 대체하지 않는다.
수정·삭제 소유권은 계속 `authorUserId`로 판단한다. 오래된 응답에 이름이 없으면
UUID 대신 `이름 미제공`을 표시한다.

## 인증과 form 접근

모든 endpoint는 PFM bearer 인증과 기존 이메일 확인 정책을 적용한다. 인증 실패는 401이다.
`allowedRoles`는 로그인 응답의 소문자 role과 구별되는 대문자 배열이다.

| Field | Type / 필수 / null | 계약 |
| --- | --- | --- |
| 응답 `allowedRoles` | string[] / 필수 / 불가 | `USER`, `ADMIN`, `KMU_CMSL` 중 허용 역할 |
| 생성 `allowedRoles` | string[] / 선택 / 불가 | 생략하면 세 역할 모두 허용 |
| 수정 `allowedRoles` | string[] / 선택 / 불가 | 생략하면 기존 목록 유지 |

배열은 비어 있거나 중복될 수 없으며 요청자 자신의 역할을 포함해야 한다. 생성·변경은
기존 `admin|kmu_cmsl` 관리 권한과 대상 form 접근 권한을 모두 만족해야 한다.
목록과 `total`은 허용된 form만 포함한다. 접근이 차단된 form 및 그 컬럼·row·코멘트·파일은
관리자, form 작성자, 코멘트 작성자, 업로더에게도 `404 NOT_FOUND`다.
허용 역할 설정은 타인 row/코멘트 변경 권한을 부여하지 않는다.

생성의 null/빈 배열/알 수 없는 역할 및 수정의 빈 배열/알 수 없는 역할은 422다.
수정의 null, 중복 또는 자기 역할 제외는 `400 INVALID_ALLOWED_ROLES`다.

## Job 독립 row

`GET /api/v1/feedback-forms/{formId}/rows` query는 optional `page`(기본 1, 최소 1),
`size`(기본 20, 1..100), `authorUserId`(string)다. `jobId` 필터는 제거되었다.
Query/body가 없는 상세 path의 `formId`, `rowId`는 필수 non-null 공개 UUID 문자열이다.

`POST /api/v1/feedback-forms/{formId}/rows`와
`PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}`는 필수 non-null `values`만 받는다.
최소 한 항목의 `columnId -> string` map이다. POST에 최상위 `jobId`를 보내면 422다.
POST 성공은 201, PATCH 성공은 200이며 둘 다 아래 row를 반환한다.

| Response field | Type / 필수 / null | 의미 |
| --- | --- | --- |
| `rowId`, `formId`, `authorUserId` | string / 필수 / 불가 | row·form·작성자 공개 UUID |
| `authorUserName` | string / 필수 / 불가 | 서버에 저장된 작성자 표시 이름 |
| `values` | object<string,string> / 필수 / 불가 | 컬럼별 문자열 값 |
| `createdAt`, `updatedAt` | datetime string / 필수 / 불가 | KST offset을 포함하는 생성·수정 시각 |

GET 성공은 `200 {items: FeedbackFormRow[], page: integer, size: integer, total: integer}`이며
네 필드 모두 required/non-null이다. 목록 조회는 form 접근이 가능한 인증 역할에 허용하고,
row 생성은 `admin|kmu_cmsl`, 수정은 작성자 본인만, 삭제는 작성자 본인 또는 `admin`만 가능하다. form 접근 권한도 필요하다.
필수 컬럼 누락/알 수 없는 컬럼 등은 `400 VALIDATION_ERROR`, 권한 부족은 403,
리소스 없음/접근 차단은 404, body/query 형식·빈 values는 422다.
DELETE는 body/query 없이 `200 {formId:string,rowId:string,deleted:true}`를 반환한다.

기존 Job UUID는 서버 최초 피드백 접근에서 일반 선택 `text` 컬럼 `jobId`로 이관한다.
동명 컬럼이 있으면 `jobId (legacy 1)`부터 빈 이름을 선택한다. 새 form에는 자동 생성하지 않는다.
FE는 표시 이름을 고정 식별자로 사용하거나 전체 row를 특정 Job에 속한다고 추정하면 안 된다.

## Form 코멘트

코멘트는 row가 아닌 form에 연결된다. form 접근이 가능한 모든 인증 역할이 조회·작성하며,
수정·삭제는 코멘트 작성자만 가능하다. form 소유자/관리자도 타인 코멘트를 바꿀 수 없다.
Path의 `formId`, `commentId`는 필수 non-null UUID 문자열이다.

| Method / path | Query / body | 성공 |
| --- | --- | --- |
| GET `/api/v1/feedback-forms/{formId}/comments` | optional page=1(최소 1), size=20(1..100); body 없음 | 200 `{items, page, size, total}`, 모두 필수/non-null |
| POST `/api/v1/feedback-forms/{formId}/comments` | query 없음; 필수 content, optional attachmentIds | 201 코멘트 |
| PATCH `/api/v1/feedback-forms/{formId}/comments/{commentId}` | query 없음; 필수 content, optional attachmentIds | 200 코멘트 |
| DELETE `/api/v1/feedback-forms/{formId}/comments/{commentId}` | query/body 없음 | 200 `{formId, commentId, deleted:true}`, 모두 필수/non-null |

`content`는 앞뒤 공백 제거 후 1..5000자 non-null 일반 텍스트다. HTML로 실행하지 않는다.
`attachmentIds`는 최대 10개의 중복 없는 파일 UUID 문자열 배열이며 null을 보내지 않는다.
POST 생략은 `[]`, PATCH 생략은 기존 첨부 유지, PATCH `[]`는 전부 해제다.
정의되지 않은 body 필드와 공백 본문·null·필수 본문 누락은 422다.

코멘트 응답은 `commentId`, `formId`, `authorUserId`, `authorUserName`, `content`, `createdAt`, `updatedAt`
문자열과 `attachmentIds: string[]`다. 상세 명세에서는 모두 required/non-null이며
첨부가 없으면 `[]`다. OpenAPI의 required 표기 차이는 [대조 기록](upstream-sync-20260917.md)에 남겼다.
목록은 생성 시각 오름차순, 같은 시각이면 내부 ID순이며 삭제된 코멘트는 제외한다.
없거나 페이지가 범위를 넘으면 `items: []`다. 삭제는 본문을 보존하는 soft delete다.

타인 수정·삭제는 `403 FORBIDDEN`, form/코멘트 없음·다른 form 소속·삭제됨·접근 차단은
`404 NOT_FOUND`, query/body 검증은 FastAPI `422 detail[]`다.
코멘트 서비스 오류 예: `{"error":{"code":"FORBIDDEN","message":"코멘트 작성자만 수정하거나 삭제할 수 있습니다.","details":{}}}`.

## 파일 업로드·조회·삭제

모든 path ID는 필수 non-null 공개 UUID 문자열이며 query는 없다.

| Method / path | Body | 성공 |
| --- | --- | --- |
| POST `/api/v1/feedback-forms/{formId}/files` | multipart/form-data의 required binary `file` 한 개 | 201 FeedbackAttachment |
| GET `/api/v1/feedback-forms/{formId}/files/{attachmentId}` | 없음 | 200 FeedbackAttachment |
| GET `/api/v1/feedback-forms/{formId}/files/{attachmentId}/content` | 없음 | 200 원본 bytes |
| DELETE `/api/v1/feedback-forms/{formId}/files/{attachmentId}` | 없음 | 200 `{attachmentId, formId, deleted:true}`, 모두 필수/non-null |

파일은 비어 있지 않아야 하며 확장자 제한 없이 최대 50 MiB(52,428,800 bytes)다.
업로드는 자동 연결을 하지 않는다. 원본 MIME은 파일명에서 추론하는 표시 정보다.

| FeedbackAttachment field | Type / 필수 / null | 의미 |
| --- | --- | --- |
| `attachmentId`, `formId`, `uploaderUserId` | string / 필수 / 불가 | 파일·form·업로더 UUID |
| `fileName` | string / 필수 / 불가 | 경로·제어문자 제거 후 1..255자 |
| `contentType` | string / 필수 / 불가 | 추론 MIME, 불명확하면 application/octet-stream |
| `sizeBytes` | integer / 필수 / 불가 | 원본 byte 수 |
| `createdAt` | datetime string / 필수 / 불가 | 업로드 시각 |
| `contentPath` | string / 필수 / 불가 | 인증이 필요한 원본 다운로드 경로 |

다운로드는 저장된 Content-Type, `Content-Disposition: attachment; filename*=UTF-8''...`,
`X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`,
`Content-Security-Policy: sandbox`를 사용한다. 실행·변환하지 않는다.
이는 upstream 헤더 계약이며 FE 전용 다운로드 adapter의 동작을 검증한 기록은 아니다.

코멘트·셀에는 같은 form에 본인이 업로드한 파일만 연결할 수 있다. 연결은 전체 트랜잭션으로
검증한다. 활성 연결이 있으면 form 접근 가능 계정이 읽고, 미연결이면 업로더만 읽는다.
삭제된 코멘트·row·컬럼은 활성 참조에서 제외한다. form 접근 제한/삭제가 우선한다.
삭제는 업로더만 수행하며 모든 연결을 먼저 해제해야 한다. 성공 시 삭제 시각을 남기고 bytes를 비운다.
미연결 업로드는 자동 만료되지 않으므로 취소된 업로드의 정리는 DELETE가 필요하다.

## 파일 셀과 오류

컬럼 `dataType` enum은 `text|number|boolean|datetime|json|file`이다.
`file` 값도 기존 `values` map의 **문자열**이다. UUID 배열을 JSON 직렬화해 전달한다.

```json
{"values":{"file-column-uuid":"[\"550e8400-e29b-41d4-a716-446655440000\"]"}}
```

셀당 최대 10개, 선택 셀은 `"[]"` 또는 `""`로 해제한다. 필수 파일 컬럼은 생성·수정 시
한 개 이상 필요하다. 일반 타입의 표시 metadata와 달리 file은 참조/권한을 서버에서 검증한다.

| Status / code | 발생 조건 |
| --- | --- |
| 400 `EMPTY_FILE` / `INVALID_FILE_NAME` | 빈 bytes / 정리 후 파일명 없음 또는 255자 초과 |
| 400 `INVALID_ATTACHMENT_IDS` | UUID 배열/JSON 형식, 중복, 10개 초과 |
| 400 `INVALID_ATTACHMENT` | 존재하지 않거나 삭제된 파일, 타인 업로드, 다른 form |
| 400 `VALIDATION_ERROR` | 필수 파일 셀 비어 있음 |
| 403 `FORBIDDEN` | 업로더가 아닌 파일 삭제 또는 기존 이메일 확인 정책 위반(코드는 해당 인증 계약 적용) |
| 404 `NOT_FOUND` | form·파일 없음/삭제/접근 차단, 다른 form 파일, 타인의 미연결 파일 |
| 409 `ATTACHMENT_IN_USE` | 활성 참조가 남음 또는 동시 요청에서 이미 삭제됨 |
| 409 `COLUMN_TYPE_CONFLICT` | 삭제 셀 포함 비어 있지 않은 저장 값이 있는 컬럼을 file로/다른 타입으로 전환 |
| 413 `FILE_TOO_LARGE` | 50 MiB 초과 |
| 422 | multipart 필드 누락 또는 요청 형식 오류 |
| 503 `FEEDBACK_MIGRATION_UNAVAILABLE` | 스키마 보강·Job 이관의 잠금/DB/기존 데이터 충돌 |

서비스 오류는 `error.code`, `error.message`, `error.details` envelope를 따른다.
위 오류의 고정 메시지를 새로 정의하지 않으며 서버 메시지를 공통 오류 adapter로 처리한다.

## FE 후속 이관 범위

- `FeedbackFormRow`, 생성 body, 목록 params/collector의 `jobId` 의존성을 제거해야 한다.
  현재 POST는 최신 서버에서 422가 되며 기존 Job query를 신뢰한 필터링은 성립하지 않는다.
- Sheet의 Job 선택/초안 guard, 실험 대시보드의 Job별 피드백 집계, terminal Job 안내와
  일반 문자열 컬럼의 연결 방식을 함께 결정해야 한다. 임의의 이름 기반 연결은 정의하지 않는다.
- Form DTO/관리 UI에 allowedRoles, 코멘트·파일 전용 adapter와 상태 처리, file 셀을 도입해야 한다.
  현재 FE type union에는 file이 없고 코멘트·파일 호출도 없다.
- 기존 페이지 순회 검증은 페이지/ID 일관성을 검사하며 새 필드 전체를 검증하는 구현이 아니다.
- 이번 변경은 문서화다. 모바일 적용 범위는 아직 확정하지 않았으며 기능 구현 전에 확인한다.
