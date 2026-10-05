# 연구자 피드백 게시판

## 폴더 탐색 (2026-10-05)

PC와 모바일에서 먼저 접근 가능한 폴더를 20개씩 조회한다. 폴더 선택 후 상세 조회와
`GET /api/v1/feedback-folders/{folderId}/forms`로 하위 게시판을 20개씩 조회한다.
게시판을 선택하면 기존 게시글·공용 댓글·게시글별 댓글 화면을 연다. 모바일에서 게시판을
열면 목록은 숨기고 `게시판 선택` 대화상자에서 같은 폴더 목록·게시판 목록을 탐색한다.
폴더 목록으로 돌아가면 선택한 게시판·게시글과 페이지 상태를 해제한다.

연구자/관리자는 빈 폴더를 만들고 이름을 변경하며, 선택한 폴더에 여러 게시판을 추가한다.
게시판 생성은 `POST /feedback-folders/{folderId}/forms`만 사용한다. 빈 폴더만 삭제 버튼을
활성화하며 서버의 409 `FOLDER_NOT_EMPTY` 실패는 화면 오류로 표시한다. 폴더 이름 변경은
하위 게시판 제목·본문을 변경하지 않는다. 기존 게시판의 최초 동일명 폴더 연결과 원본
`formId`·글·첨부 보존은 백엔드가 처리한다. 폴더 목록/상세·하위 게시판 조회가 실패하면
이전 캐시를 성공 목록처럼 표시하지 않는다.

## 범위와 접근

기존 Google Form 형태의 `FeedbackSheetPage`를 제거하고 `/simulation2/feedback-sheet`와 관리자 `feedback-sheets` 탭에 `FeedbackBoardPage`를 조립한다. 기존 URL은 북마크 호환용으로 유지하지만 `jobId` query를 사용하지 않는다. 새 게시판·필드는 자동 생성하지 않는다.

Desktop은 게시판 navigation과 게시글 table/detail을 나란히 표시한다. Mobile은 최소 정보의 수평선 목록, 게시판 선택 modal, 아이콘 action을 사용한다. 글·댓글 편집은 별도 modal이며 사진은 읽기 화면 안에 표시한다.

게시글 상세는 Desktop·Mobile 모두 제목을 header에, 내용을 그 아래에 펼친 상태로 표시한다. 나머지 추가 컬럼의 제목은 Mobile 16px, Desktop 18px의 진한 semibold로 표시한다. 추가 컬럼은 처음에 접힌 독립 native disclosure이며 제목 전체를 클릭하거나 keyboard로 접기/펴기 한다. Mobile은 44px 이상 터치 영역과 간결한 여백을 유지한다. 긴 본문은 원문 줄바꿈을 보존하고 긴 단어도 폭 안에서 줄바꿈한다. 접힌 추가 항목과 첨부 component는 mount를 유지해 다시 펼칠 때 파일을 재조회하지 않는다. 접힘 상태는 현재 상세 화면에만 유지하며 목록에서 다시 열면 모두 접힌 초기 상태로 돌아간다.

사용자의 최종 요구에 따라 frontend 기능 전체를 `kmu_cmsl|admin`으로 제한한다. 일반 `user`는 직접 route·관리자 embed 진입에서도 데이터 query를 mount하지 않는다. 게시판 설정의 역할 선택은 `KMU_CMSL|ADMIN`만 제공하고 본인 역할을 제외할 수 없다.

**서버 경계:** 현재 외부 명세는 `allowedRoles`에 `USER`도 허용하며, 허용된 일반 사용자의 form 조회·댓글·파일 API 사용을 지원한다. FE의 진입 차단은 backend의 전역 역할 정책 변경이 아니다. 기존에 `USER`가 허용된 게시판의 API 직접 접근까지 금지하려면 backend 역할 정책 또는 기존 게시판 권한 조정이 필요하다. FE는 이를 몰래 일괄 변경하지 않는다. 새 게시판은 연구자·관리자만 허용한다.

## 서버 리소스와 표현

| 서버 모델 | 게시판 표현 |
| --- | --- |
| `FeedbackForm` | 관리자가 이름·설명·접근 역할을 지정한 게시판 |
| `FeedbackFormColumn` | 제목·내용 표준 항목과 관리자가 구성한 추가 입력 항목 |
| `FeedbackFormRow` | 연구 결과·버그 리포트 등의 게시글 |
| `FeedbackFormComment` | `rowId=null` 공용 댓글 또는 특정 `rowId`의 게시글 댓글 |
| `FeedbackAttachment` | 인증이 필요한 첨부파일 |

2026-09-20 추가 명세에 따라 게시글 상세 하단에 “게시글 댓글”을 제공한다. 기존 “게시판 공용 댓글”도 별도 영역으로 유지한다. 대상 `rowId`는 댓글 URL로 결정하고 body에 추가하지 않는다. 작성 이후 다른 게시글이나 공용 범위로 이동할 수 없다. 게시글 제목은 `제목/title` text 컬럼 값에서만 읽고 내용은 `내용/content` text 컬럼 값에서만 읽는다. 예전 글에 제목 값이 없으면 `제목 없음`을 표시하고 본문이나 다른 첫 필드를 제목으로 복사하지 않는다.

새 글쓰기 또는 기존 글 수정 진입 시 `useFeedbackBoard`가 현재 form을 다시 조회한다. 두 표준 text 컬럼 중 빠진 항목만 기존 column 생성 API로 순서대로 추가한 뒤 편집기를 연다. 컬럼 `displayOrder`는 서버 DTO의 0 이상 제약에 맞춰 제목 `0`, 내용 `1`로 보낸다. 화면에서는 두 항목을 추가 항목보다 먼저 별도로 배치한다. 서버는 여전히 `columnId -> string` 형태의 `values`만 저장하며 전용 row 필드나 endpoint는 추가하지 않는다. 두 컬럼을 생성할 때 필수로 설정하고 FE도 공백 제목·내용 저장을 거부한다. 기존 게시글의 누락 값은 자동으로 추측하거나 이관하지 않으며, 작성자가 수정 화면에서 채울 수 있다. 컬럼 생성 실패 시 편집기를 열지 않고 오류를 표시한다. 제목·내용 외의 관리자가 추가한 컬럼, 사진·첨부 계약은 유지한다.

## 주요 흐름

게시글 목록·상세와 공용·게시글별 댓글은 서버의 `authorUserName` 스냅샷을 표시한다.
본인 글도 이름을 표시하며 `내 글`이나 UUID 축약으로 대체하지 않는다. 이름 누락은
`이름 미제공`으로 표시한다. 권한은 이름이 아니라 `authorUserId`로 판단하므로 동명이인도
타인의 글을 수정할 수 없다. 모바일·데스크톱 모두 긴 이름을 줄바꿈한다.

1. 계정 역할을 검사하고 허용 게시판을 20개씩 조회한다. 목록·게시글·공용 댓글은 각자 페이지를 가진다. 폼 생성·필드 생성은 명시적 저장 action에서만 수행한다.
2. 관리자는 게시판 기본 정보와 추가 입력 항목을 개별 저장한다. 첫 글쓰기·수정에서 제목·내용 컬럼을 준비한다. `text|number|boolean|datetime|json|file`을 지원하며 일반 타입은 표시용 metadata이므로 원문 문자열을 강제 숫자·날짜로 변환하지 않는다. 제목·내용과 다른 필수 필드, file 배열은 저장 전에 검증한다.
3. 게시글 요청은 `{values: {columnId: string}}`만 보낸다. Job은 필수도 top-level 속성도 아니다. 기존 Job ID의 일반 text column 이관은 backend가 담당한다. 실험 dashboard의 과거 annotation도 이관된 `jobId`/`jobId (legacy n)` 컬럼 값에서만 읽는다.
4. 사진·파일을 form의 multipart endpoint에 업로드하고 반환된 UUID를 file cell에는 JSON 배열 문자열, 댓글에는 `attachmentIds` 배열로 연결한다. 파일당 1바이트~50MiB, 항목당 최대 10개다. 미연결 새 업로드 취소/제거는 DELETE하며, 실패 시 modal을 유지하고 오류를 표시한다. 예상하지 못한 unmount의 정리는 best effort이고 실패한 자동 정리는 서버에서 별도 관리해야 한다.
5. 연결된 PNG/JPEG/GIF/WebP는 인증된 binary adapter로 읽어 browser object URL로 표시한다. SVG/HTML/PDF 등은 inline 실행하지 않고 파일 다운로드만 제공한다. URL은 unmount·첨부 전환·인증 변경 시 해제하고 늦은 응답은 버린다. 원문·Blob을 localStorage에 저장하거나 로그에 출력하지 않는다.
6. 게시글·댓글 수정/삭제는 작성자에게만 표시한다. 관리자도 다른 작성자의 게시글·댓글을 수정하지 못한다. 서버가 소유권과 게시판 접근 권한을 다시 검증한다.
7. 게시글 draft는 query refetch로 덮지 않는다. 저장 직전 fresh form schema와 수정 대상 row의 `updatedAt/values`를 비교하고 변경/삭제되었으면 초안을 보존하며 저장을 차단한다. 원자적 CAS는 backend 계약에 없으므로 preflight 이후의 경쟁까지 보장하지 않는다.
8. 404/403 등 조회 실패 시 캐시의 이전 본문을 성공 데이터처럼 표시하지 않는다. `ApiErrorNotice`와 명시적 새로고침으로 복구한다. mutation은 직렬화하고 자동 재시도하지 않는다. API 409 파일 연결/type 충돌도 원문 오류를 표시하고 입력을 유지한다.

## 소유 경계

- `lib/api/feedbackForms.ts`: 기존 form/column/row 계약과 전체 목록 collector.
- `lib/api/feedbackFolders.ts`: 폴더 DTO와 7개 폴더·하위 게시판 API adapter.
- `lib/api/feedbackDiscussion.ts`: 게시판 댓글·첨부 metadata/upload/download/delete adapter.
- `feedbackPostService.ts`: 글쓰기·수정 의도에서 기존 서버 컬럼 API로 제목·내용 누락 컬럼을 준비한다.
- `useFeedbackBoard`: 폴더/게시판/게시글 query scope, 페이지/선택과 mutation. 서비스 호출 중 pending/error와 최신 form snapshot을 관리한다.
- `FeedbackComments`, `useFeedbackComments`: 계정·역할·게시판·게시글별 댓글 목록/개수/페이지와 편집 intent. 댓글 scope를 바꾸면 페이지·modal 상태를 초기화하고 응답의 formId/rowId를 검사한다. 늦은 다른 게시글 응답과 공용 댓글을 현재 목록에 표시하지 않는다.
- `useFeedbackBoardManager`, `useFeedbackEditor`: 구조 편집·게시글/댓글 draft와 저장 검증.
- `useFeedbackAttachmentDraft`, `useFeedbackAttachment`: 업로드 정리·인증 이미지/다운로드 lifecycle.
- `FeedbackBoardPage`, `FeedbackBoardManager`, `FeedbackEditor`, `FeedbackAttachments`: 화면과 사용자 interaction.

## 검증

`tests/FeedbackBoard.test.tsx`는 역할 진입 차단, 임의 게시판 생성, Job 없는 payload, file 배열·용량·필수 검증, schema/row 충돌과 늦은 업로드 정리를 검증한다. `node tests/browser/feedback-board.cjs`는 실제 컴포넌트/adapter와 로컬 fixture API로 Mobile 320/390, Tablet 768, Desktop 1440/1920에서 글·사진·댓글·필드 편집·취소·권한을 검증한다. 실제 원격 계정·파일에는 쓰지 않는다.

## 게시글별 댓글

- `GET/POST /api/v1/feedback-forms/{formId}/rows/{rowId}/comments`, `PATCH/DELETE .../comments/{commentId}`를 사용한다. 공용 댓글은 기존 `/feedback-forms/{formId}/comments`에만 남는다.
- 본문 1~5000자, 최대 10개 첨부, 댓글 작성자만 수정·삭제하는 규칙은 공용 댓글과 같다. 관리자·게시글 작성자도 타인 댓글의 수정·삭제 버튼을 받지 않는다. 새 댓글·수정의 대상은 modal을 연 당시의 rowId로 고정한다.
- 댓글의 `rowId`는 필수 nullable 응답 필드다. 목록의 formId/rowId가 요청 범위와 다르면 오류로 처리하고 섞인 목록을 표시하지 않는다. `total`과 페이지는 각 범위에서 독립적이다.
- 게시글 삭제/접근 상실/활성 셀 없음은 404로 표시한다. 공용 댓글 경로로 우회하거나 재등록하지 않으며 저장 오류 시 초안은 유지한다. 연결 파일의 접근·소유권은 기존 form 파일 API가 검증한다.
- 댓글 저장/수정/삭제는 해당 범위 query만 갱신한다. 선택한 게시글과 컬럼 접힘 상태를 초기화하지 않는다. 댓글 편집·파일 첨부는 기존 공통 editor와 lifecycle을 재사용한다.
- `tests/FeedbackPostComments.test.tsx`는 경로·범위·댓글 대상 고정·페이지 초기화·응답 지연·타인 수정 제한·실패 초안 보존을 검증한다. 브라우저 harness는 게시글 간 전환, 댓글 사진 첨부·수정·삭제와 공용 댓글 분리를 함께 검증한다.
