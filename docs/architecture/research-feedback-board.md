# 연구자 피드백 게시판

## 범위와 접근

기존 Google Form 형태의 `FeedbackSheetPage`를 제거하고 `/simulation2/feedback-sheet`와 관리자 `feedback-sheets` 탭에 `FeedbackBoardPage`를 조립한다. 기존 URL은 북마크 호환용으로 유지하지만 `jobId` query를 사용하지 않는다. 새 게시판·필드는 자동 생성하지 않는다.

Desktop은 게시판 navigation과 게시글 table/detail을 나란히 표시한다. Mobile은 최소 정보의 수평선 목록, 게시판 선택 modal, 아이콘 action을 사용한다. 글·댓글 편집은 별도 modal이며 사진은 읽기 화면 안에 표시한다.

사용자의 최종 요구에 따라 frontend 기능 전체를 `kmu_cmsl|admin`으로 제한한다. 일반 `user`는 직접 route·관리자 embed 진입에서도 데이터 query를 mount하지 않는다. 게시판 설정의 역할 선택은 `KMU_CMSL|ADMIN`만 제공하고 본인 역할을 제외할 수 없다.

**서버 경계:** 현재 외부 명세는 `allowedRoles`에 `USER`도 허용하며, 허용된 일반 사용자의 form 조회·댓글·파일 API 사용을 지원한다. FE의 진입 차단은 backend의 전역 역할 정책 변경이 아니다. 기존에 `USER`가 허용된 게시판의 API 직접 접근까지 금지하려면 backend 역할 정책 또는 기존 게시판 권한 조정이 필요하다. FE는 이를 몰래 일괄 변경하지 않는다. 새 게시판은 연구자·관리자만 허용한다.

## 서버 리소스와 표현

| 서버 모델 | 게시판 표현 |
| --- | --- |
| `FeedbackForm` | 관리자가 이름·설명·접근 역할을 지정한 게시판 |
| `FeedbackFormColumn` | 관리자가 자유롭게 구성한 게시글 입력 항목 |
| `FeedbackFormRow` | 연구 결과·버그 리포트 등의 게시글 |
| `FeedbackFormComment` | 게시판 전체에 연결된 공용 댓글 |
| `FeedbackAttachment` | 인증이 필요한 첨부파일 |

댓글은 **게시글별 댓글이 아니다**. 사용자가 현재 API 계약으로 진행하도록 선택했다. 화면에 “게시판 공용 댓글”임을 명시하고 `rowId`를 댓글 body에 추가하지 않는다. 게시글 제목은 관리자 지정 `제목/title` 필드, 그 외 첫 비어 있지 않은 일반 필드 순으로 파생한다. 파생 제목을 서버에 별도 저장하지 않는다.

## 주요 흐름

1. 계정 역할을 검사하고 허용 게시판을 20개씩 조회한다. 목록·게시글·공용 댓글은 각자 페이지를 가진다. 폼 생성·필드 생성은 명시적 저장 action에서만 수행한다.
2. 관리자는 게시판 기본 정보와 각 입력 항목을 개별 저장한다. `text|number|boolean|datetime|json|file`을 지원하며 일반 타입은 표시용 metadata이므로 원문 문자열을 강제 숫자·날짜로 변환하지 않는다. 필수 필드와 file 배열은 저장 전에 검증한다.
3. 게시글 요청은 `{values: {columnId: string}}`만 보낸다. Job은 필수도 top-level 속성도 아니다. 기존 Job ID의 일반 text column 이관은 backend가 담당한다. 실험 dashboard의 과거 annotation도 이관된 `jobId`/`jobId (legacy n)` 컬럼 값에서만 읽는다.
4. 사진·파일을 form의 multipart endpoint에 업로드하고 반환된 UUID를 file cell에는 JSON 배열 문자열, 댓글에는 `attachmentIds` 배열로 연결한다. 파일당 1바이트~10MiB, 항목당 최대 10개다. 미연결 새 업로드 취소/제거는 DELETE하며, 실패 시 modal을 유지하고 오류를 표시한다. 예상하지 못한 unmount의 정리는 best effort이고 실패한 자동 정리는 서버에서 별도 관리해야 한다.
5. 연결된 PNG/JPEG/GIF/WebP는 인증된 binary adapter로 읽어 browser object URL로 표시한다. SVG/HTML/PDF 등은 inline 실행하지 않고 파일 다운로드만 제공한다. URL은 unmount·첨부 전환·인증 변경 시 해제하고 늦은 응답은 버린다. 원문·Blob을 localStorage에 저장하거나 로그에 출력하지 않는다.
6. 게시글·댓글 수정/삭제는 작성자에게만 표시한다. 관리자도 다른 작성자의 게시글·댓글을 수정하지 못한다. 서버가 소유권과 게시판 접근 권한을 다시 검증한다.
7. 게시글 draft는 query refetch로 덮지 않는다. 저장 직전 fresh form schema와 수정 대상 row의 `updatedAt/values`를 비교하고 변경/삭제되었으면 초안을 보존하며 저장을 차단한다. 원자적 CAS는 backend 계약에 없으므로 preflight 이후의 경쟁까지 보장하지 않는다.
8. 404/403 등 조회 실패 시 캐시의 이전 본문을 성공 데이터처럼 표시하지 않는다. `ApiErrorNotice`와 명시적 새로고침으로 복구한다. mutation은 직렬화하고 자동 재시도하지 않는다. API 409 파일 연결/type 충돌도 원문 오류를 표시하고 입력을 유지한다.

## 소유 경계

- `lib/api/feedbackForms.ts`: 기존 form/column/row 계약과 전체 목록 collector.
- `lib/api/feedbackDiscussion.ts`: 게시판 댓글·첨부 metadata/upload/download/delete adapter.
- `useFeedbackBoard`: 계정별 query scope, 페이지/선택과 mutation.
- `useFeedbackBoardManager`, `useFeedbackEditor`: 구조 편집·게시글/댓글 draft와 저장 검증.
- `useFeedbackAttachmentDraft`, `useFeedbackAttachment`: 업로드 정리·인증 이미지/다운로드 lifecycle.
- `FeedbackBoardPage`, `FeedbackBoardManager`, `FeedbackEditor`, `FeedbackAttachments`: 화면과 사용자 interaction.

## 검증

`tests/FeedbackBoard.test.tsx`는 역할 진입 차단, 임의 게시판 생성, Job 없는 payload, file 배열·용량·필수 검증, schema/row 충돌과 늦은 업로드 정리를 검증한다. `node tests/browser/feedback-board.cjs`는 실제 컴포넌트/adapter와 로컬 fixture API로 Mobile 320/390, Tablet 768, Desktop 1440/1920에서 글·사진·댓글·필드 편집·취소·권한을 검증한다. 실제 원격 계정·파일에는 쓰지 않는다.
