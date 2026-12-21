# 연구자 피드백 게시판

> 1.0.0: 실험 게시판은 같은 UI를 boardKind=experiment로 재사용한다. 실험은 로그인 사용자 전체, 피드백은 기존 연구자/관리자 범위를 유지한다. 종류별 목록·query cache를 분리한다. 상세 계약은 [수동 실험 게시판](../api/experiment-posts.md)을 따른다.

> FE 1.20.0: 아래 이슈 해결·다시 열기와 Open/Closed 규칙은 연구자 피드백에만 적용한다. 실험 게시판은 모든 상태를 하나의 실험 목록으로 표시하며 해결 동작을 제공하지 않는다. 세션 생성 모달의 기본 체크 옵션으로 제목과 세션 링크가 있는 실험 글을 만들 수 있다. 계약과 부분 성공 처리는 [실험 게시글 연결](../api/experiment-posts.md#세션-생성-시-실험-게시글-연결-fe-1200)을 따른다.

## 통합 피드백 이슈 목록 (2026-10-12)

조성별 게시판 선택란을 제거하고 접근 가능한 모든 form의 글을 긴급 상태 우선, 그 안에서는 작성 시각 역순으로 한 목록에 표시한다.
기존 form과 글의 ID, 댓글, 첨부파일, 접근 권한은 그대로 유지한다. 상세·수정·삭제·댓글·첨부 요청은
각 글의 원래 form ID를 사용한다. 새 이슈 작성 시 공통 form `연구 피드백`이 없으면 명시적인
새 이슈 동작에서 생성한다. 조회만으로 form을 생성하지 않는다. 기존 form별 글을 모두 읽지 못하면
부분 목록을 성공 화면으로 표시하지 않는다. 서버 row의 `status`를 기준으로 Open과 Closed 목록을 나눈다. `emergency_error`는 Open에 포함하고 통합 목록의 맨 위에 둔다.

## 이슈 중심 탐색 (2026-10-12)

PC·모바일에서 `GET /api/v1/feedback-forms`의 모든 페이지를 수집해 접근 가능한 게시판을
하나의 이슈 목록에 표시한다. 기존 폴더 계층과 `folderId`는 서버 DTO에 남지만 FE의 이슈
목록에서는 사용하지 않는다. 이전 form별 공용 댓글은 API에 남지만 이슈 화면에서는 표시하지 않는다.
새 이슈 작성 동작에서만 공통 form이 없을 때 `POST /feedback-forms`로 만든다.
기존 form ID와 글·댓글·첨부는 보존하며 전체 수집 실패를 부분 성공으로 표시하지 않는다.

이슈 목록은 Open/Closed 상태 전환, 제목·본문 요약·작성자·작성일과 새 이슈 action을 제공한다.
게시판에 접근 가능한 관리자·연구자는 모든 이슈를 종료하거나 다시 열 수 있다. FE는 `PATCH /feedback-forms/{formId}/rows/{rowId}/status`로
상태를 저장한 뒤 목록을 다시 조회한다. 상태는 브라우저에 영속 저장하지 않는다.
독립 게시판 페이지에서 목록의 상세를 선택하면 같은 URL의 방문 기록을 추가한다. 브라우저 뒤로가기와 상세의
상단 뒤로가기와 `목록으로` 버튼은 목록으로 돌아가고, 앞으로가기는 해당 상세를 복원한다.
목록의 상단 뒤로가기는 워크스페이스로 이동한다. `이슈 해결` 또는 `이슈 다시 열기`
버튼은 목록 행과 상세 제목의 오른쪽에 표시하며 모바일에서도 문구를 숨기지 않는다.

## 범위와 접근

기존 Google Form 형태의 `FeedbackSheetPage`를 제거하고 `/simulation2/feedback-sheet`와 관리자 `feedback-sheets` 탭에 `FeedbackBoardPage`를 조립한다. 기존 URL은 북마크 호환용으로 유지하지만 `jobId` query를 사용하지 않는다. 조회만으로 form이나 필드를 생성하지 않는다.

Desktop과 Mobile은 같은 통합 이슈 목록·상세를 사용한다. Mobile에서는 한 열 목록과 줄바꿈되는 action을 사용한다. 글·댓글 편집은 별도 modal이며 사진은 읽기 화면 안에 표시한다. Workbench와 실험 대시보드의 피드백 action은 PC·Mobile 모두 `FeedbackBoardDialog`를 열어 현재 화면 안에서 게시판을 표시한다. 게시판의 어두운 배경 overlay는 표시하지 않으며 공통 Dialog의 포커스 관리와 내부 스크롤을 사용한다. 외부 클릭으로 닫히지 않으며 닫기 버튼이나 Escape로 닫는다. 글·댓글 편집 모달의 저장·취소 처리는 기존 기능을 재사용한다. 모달의 목록·상세 탐색은 로컬 상태만 바꾸고 부모 화면 URL·방문 기록을 건드리지 않는다. 닫으면 게시판 UI를 해제하며 다시 열면 목록부터 표시한다. 독립 게시판 URL과 관리자 embed는 기존 동작을 유지한다. Workbench의 안내 modal과 terminal Job 자동 피드백 안내는 제공하지 않는다.

### 작은 이동형 피드백 창 (2026-11-03)

- 처음 열 때의 최대 폭은 기존 72rem의 절반인 36rem(기본 글꼴에서 576px)이다. 기본 최대 높이는 `(보이는 화면 높이 - 32px) / 2`이며 본문만 스크롤한다. 좁은 화면에서는 가독성을 위해 좌우 12px 여백을 제외한 폭을 사용한다.
- 상단 `피드백 창 이동` 버튼을 마우스·터치로 끌 수 있다. 방향키는 16px, Shift+방향키는 40px 이동하고 Home은 중앙 배치한다. 위치 전환 효과를 제거해 포인터를 즉시 따라간다.
- 오른쪽 아래 44×44px `피드백 창 크기 조절` 손잡이를 마우스·터치로 끌어 가로·세로를 조절한다. 왼쪽 위 위치를 기준으로 늘어나며 기본 크기보다 크게 확장할 수 있다. 최소 크기는 280×240px이고, 최대 크기는 현재 위치에서 화면 오른쪽·아래 12px 여백까지다. 보이는 화면이 최소 크기보다 작으면 화면 경계가 우선한다.
- 크기 조절 손잡이에서 방향키는 16px, Shift+방향키는 40px씩 해당 축 크기를 바꾼다. Home은 기본 크기와 중앙 위치를 복원한다. 상단 이동 손잡이의 Home은 현재 크기를 유지한 채 중앙 배치한다.
- `useFeedbackDialogPosition`이 위치와 수동 크기, 이동·크기 조절 제스처를 소유한다. 화면 크기·visual viewport 변화에 맞춰 크기와 좌표를 보정한다. 포인터 취소·창 포커스 이탈·화면 변화·닫기에서 캡처를 해제하고 다시 열면 작은 기본 크기로 중앙에서 시작한다. 위치·크기는 영속 저장하지 않는다.
- 배경 음영만 제거한다. 포커스는 모달 안에 유지하고 닫을 때 실행 버튼으로 복귀한다. 상위 실험 상세 모달은 기존 overlay·닫기 규칙을 유지한다.
- 글·댓글 편집기(`FeedbackEditor`: 새 이슈, 이슈 수정, 댓글 작성·수정)도 2026-12-08부터 PC·Mobile 모두 같은 `useFeedbackDialogPosition`으로 상단 이동 손잡이와 크기 조절 손잡이를 제공한다. 기본 폭은 `min(42rem, 화면 폭 - 24px)`, 최대 높이는 화면 높이 - 24px이며 본문은 창 안에서 스크롤한다. 어두운 overlay를 표시하지 않아 창을 옆으로 옮긴 채 뒤 화면을 보거나 캡처할 수 있다. 외부 클릭으로 닫히지 않는 기존 규칙과 저장 중 Escape 차단, 저장·취소 처리는 그대로다. 뒤 화면 클릭은 모달 규칙대로 막힌다.
- 터치용 버튼의 확장 영역은 각 버튼을 기준으로 배치해 게시판의 이동 손잡이나 다른 버튼을 덮지 않게 한다.

게시글 상세는 Desktop·Mobile 모두 제목을 header에, 내용을 그 아래에 펼친 상태로 표시한다. 나머지 추가 컬럼의 제목은 Mobile 16px, Desktop 18px의 진한 semibold로 표시한다. 추가 컬럼은 처음에 접힌 독립 native disclosure이며 제목 전체를 클릭하거나 keyboard로 접기/펴기 한다. Mobile은 44px 이상 터치 영역과 간결한 여백을 유지한다. 긴 본문은 원문 줄바꿈을 보존하고 긴 단어도 폭 안에서 줄바꿈한다. 접힌 추가 항목과 첨부 component는 mount를 유지해 다시 펼칠 때 파일을 재조회하지 않는다. 접힘 상태는 현재 상세 화면에만 유지하며 목록에서 다시 열면 모두 접힌 초기 상태로 돌아간다.

Frontend 통합 이슈 화면은 `kmu_cmsl|admin`으로 제한한다. 일반 `user`는 직접 route·관리자 embed 진입에서도 데이터 query를 mount하지 않는다. 새 공통 form의 허용 역할은 `ADMIN|KMU_CMSL`이다.

**서버 경계:** 현재 외부 명세는 `allowedRoles`에 `USER`도 허용하며, 허용된 일반 사용자의 form 조회·댓글·파일 API 사용을 지원한다. FE의 진입 차단은 backend의 전역 역할 정책 변경이 아니다. 기존에 `USER`가 허용된 게시판의 API 직접 접근까지 금지하려면 backend 역할 정책 또는 기존 게시판 권한 조정이 필요하다. FE는 이를 몰래 일괄 변경하지 않는다. 새 공통 form은 연구자·관리자만 허용한다.

## 서버 리소스와 표현

| 서버 모델 | 게시판 표현 |
| --- | --- |
| `FeedbackForm` | 관리자가 이름·설명·접근 역할을 지정한 게시판 |
| `FeedbackFormColumn` | 제목·내용 표준 항목과 관리자가 구성한 추가 입력 항목 |
| `FeedbackFormRow` | 연구 결과·버그 리포트 등의 게시글 |
| `FeedbackFormComment` | `rowId=null` 공용 댓글 또는 특정 `rowId`의 게시글 댓글 |
| `FeedbackAttachment` | 인증이 필요한 첨부파일 |

2026-09-20 추가 명세에 따라 게시글 상세 하단에 “게시글 댓글”을 제공한다. 기존 “게시판 공용 댓글”은 API에 남으며 이슈 화면에서는 표시하지 않는다. 대상 `rowId`는 댓글 URL로 결정하고 body에 추가하지 않는다. 작성 이후 다른 게시글이나 공용 범위로 이동할 수 없다. 게시글 제목은 `제목/title` text 컬럼 값에서만 읽고 내용은 `내용/content` text 컬럼 값에서만 읽는다. 예전 글에 제목 값이 없으면 `제목 없음`을 표시하고 본문이나 다른 첫 필드를 제목으로 복사하지 않는다.

새 이슈 작성 또는 기존 글 수정 진입 시 `useFeedbackBoard`가 현재 form을 다시 조회한다. 제목·내용 text 컬럼 중 빠진 항목을 기존 column 생성 API로 순서대로 추가한다. 파일 타입 컬럼이 하나도 없으면 선택적인 `첨부파일` 컬럼을 다음 displayOrder로 추가해 새 이슈에서도 사진·일반 파일을 올릴 수 있게 한다. 기존 사진/파일 컬럼이 있으면 다시 만들지 않는다. 제목 `0`, 내용 `1`, 첨부는 기존 최대 순서 다음으로 보내며 서버 DTO의 0 이상 제약을 지킨다. 서버는 여전히 `columnId -> string` 형태의 `values`만 저장하며 전용 row 필드나 endpoint는 추가하지 않는다. 제목·내용은 필수이며 공백 저장을 거부한다. 기존 게시글의 누락 값은 자동으로 추측하거나 이관하지 않는다. 컬럼 생성 실패 시 편집기를 열지 않고 오류를 표시한다.

## 주요 흐름

게시글 목록·상세와 게시글별 댓글은 서버의 `authorUserName` 스냅샷을 표시한다.
본인 글도 이름을 표시하며 `내 글`이나 UUID 축약으로 대체하지 않는다. 이름 누락은
`이름 미제공`으로 표시한다. 권한은 이름이 아니라 `authorUserId`로 판단하므로 동명이인도
타인의 글을 수정할 수 없다. 모바일·데스크톱 모두 긴 이름을 줄바꿈한다.

1. 계정 역할을 검사하고 허용 게시판의 전체 페이지를 수집한다. 모든 form의 Open 이슈를 한 목록에 표시한다. 게시글은 통합 목록에서 페이지를 가진다. 공통 form과 필드 생성은 명시적 새 이슈 action에서만 수행한다.
2. 통합 화면은 게시판 관리 UI를 표시하지 않는다. 기존 form의 추가 입력 항목은 유지한다. 첫 이슈 작성·수정에서 제목·내용과 파일 항목이 없으면 선택적 첨부파일 컬럼을 준비한다. `text|number|boolean|datetime|json|file`을 지원하며 일반 타입은 표시용 metadata이므로 원문 문자열을 강제 숫자·날짜로 변환하지 않는다. 제목·내용과 다른 필수 필드, file 배열은 저장 전에 검증한다.
3. 게시글 요청은 `{values: {columnId: string}}`만 보낸다. 새 글의 긴급 버튼을 누른 경우 생성된 `rowId`에 `emergency_error` 상태 PATCH를 이어 보낸다. PATCH 실패 시 생성된 글은 `open`으로 남으며 편집기의 재시도는 POST를 반복하지 않는다. Job은 필수도 top-level 속성도 아니다. 기존 Job ID의 일반 text column 이관은 backend가 담당한다. 실험 dashboard의 과거 annotation도 이관된 `jobId`/`jobId (legacy n)` 컬럼 값에서만 읽는다.
4. 사진·파일을 form의 multipart endpoint에 업로드하고 반환된 UUID를 file cell에는 JSON 배열 문자열, 댓글에는 `attachmentIds` 배열로 연결한다. 파일당 1바이트~50MiB, 항목당 최대 10개다. 미연결 새 업로드 취소/제거는 DELETE하며, 실패 시 modal을 유지하고 오류를 표시한다. 예상하지 못한 unmount의 정리는 best effort이고 실패한 자동 정리는 서버에서 별도 관리해야 한다.
5. 연결된 PNG/JPEG/GIF/WebP는 인증된 binary adapter로 읽어 browser object URL로 표시한다. 게시글 PPTX는 별도 인증된 `/preview`에서 PDF로 변환된 bytes만 받아 페이지별 미리보기로 표시한다. SVG/HTML/PDF 원본 등은 inline 실행하지 않고 파일 다운로드만 제공한다. URL은 unmount·첨부 전환·인증 변경 시 해제하고 늦은 응답은 버린다. 원문·Blob을 localStorage에 저장하거나 로그에 출력하지 않는다.
6. 게시글 수정과 댓글 수정·삭제는 작성자에게만 표시한다. 게시글 삭제는 작성자 또는 관리자에게 표시한다. 상태 변경은 게시판에 접근 가능한 관리자·연구자 모두에게 표시한다. 관리자도 다른 작성자의 게시글·댓글을 수정하지 못한다. 서버가 권한과 게시판 접근을 다시 검증한다.
7. 게시글 draft는 query refetch로 덮지 않는다. 저장 직전 fresh form schema와 수정 대상 row의 `updatedAt/values`를 비교하고 변경/삭제되었으면 초안을 보존하며 저장을 차단한다. 원자적 CAS는 backend 계약에 없으므로 preflight 이후의 경쟁까지 보장하지 않는다.
8. 404/403 등 조회 실패 시 캐시의 이전 본문을 성공 데이터처럼 표시하지 않는다. `ApiErrorNotice`와 명시적 새로고침으로 복구한다. mutation은 직렬화하고 자동 재시도하지 않는다. API 409 파일 연결/type 충돌도 원문 오류를 표시하고 입력을 유지한다.

## 소유 경계

- `lib/api/feedbackForms.ts`: 기존 form/column/row 계약과 전체 목록 collector.
- `lib/api/feedbackFolders.ts`: 이전 폴더 DTO와 API adapter. 이슈 화면에서는 사용하지 않는다.
- `lib/api/feedbackDiscussion.ts`: 게시판 댓글·첨부 metadata/upload/download/delete adapter.
- `feedbackPostService.ts`: 이슈 작성·수정 의도에서 기존 서버 컬럼 API로 제목·내용과 선택적 첨부파일 누락 컬럼을 준비한다.
- `useFeedbackBoard`: 전체 게시판의 글 query scope, 통합 목록 페이지와 mutation. 서비스 호출 중 pending/error와 최신 form snapshot을 관리한다.
- `FeedbackComments`, `useFeedbackComments`: 계정·역할·게시판·게시글별 댓글 목록/개수/페이지와 편집 intent. 댓글 scope를 바꾸면 페이지·modal 상태를 초기화하고 응답의 formId/rowId를 검사한다. 늦은 다른 게시글 응답과 공용 댓글을 현재 목록에 표시하지 않는다.
- `useFeedbackBoardManager`, `useFeedbackEditor`: 구조 편집·게시글/댓글 draft와 저장 검증.
- `useFeedbackAttachmentDraft`, `useFeedbackAttachment`: 업로드 정리·인증 이미지/다운로드 lifecycle.
- `FeedbackBoardDialog`: PC·모바일의 모달 진입, 내부 스크롤과 포커스 복귀. 기존 게시판을 로컬 탐색 모드로 조립한다.
- `useFeedbackDialogPosition`: 이동 좌표·수동 크기·이동/크기 조절 포인터 캡처·키보드 조작·화면 경계와 재진입 초기화.
- `FeedbackBoardPage`, `FeedbackBoardManager`, `FeedbackEditor`, `FeedbackAttachments`: 화면과 사용자 interaction.

## 검증

`tests/FeedbackBoardDialog.test.tsx`는 닫힌 모달의 조회 억제, 열기·닫기와 실행 버튼 포커스 복귀, 모달 상세 탐색의 부모 방문 기록 보존을 검증한다.

`node tests/browser/feedback-modal.cjs`는 실제 UI 환경설정 CSS와 로컬 fixture API로 320/390/1440px에서 배경 음영 제거, 마우스·모바일 터치 이동 및 크기 조절, 터치 취소, 방향키·Home, 최소/최대 크기, 화면 축소 시 위치·크기 보정, 재진입 기본 크기와 중앙 배치, 중첩 편집·부모 모달과 포커스 복귀를 확인한다. 크기 조절 중 게시판 재조회·재마운트가 없음을 검사한다. 실제 서버에 쓰지 않는다.

`tests/FeedbackBoard.test.tsx`는 역할 진입 차단, 기존 form adapter, 선택적 첨부 컬럼 준비, Job 없는 payload, file 배열·용량·필수 검증, schema/row 충돌과 늦은 업로드 정리를 검증한다. `tests/FeedbackFolders.test.tsx`는 기존 여러 form의 글 통합과 접근 실패 시 캐시 차단을 검증한다. `node tests/browser/feedback-board.cjs`는 실제 컴포넌트/adapter와 로컬 fixture API로 Mobile 320/390, Tablet 768, Desktop 1440/1920의 조성별 기존 글 통합, 공통 form에 새 이슈·첨부 생성, 역할 권한을 검증한다. 실제 원격 계정·파일에는 쓰지 않는다.

## 게시글별 댓글

PPTX 미리보기의 페이지 댓글은 기존 게시글 댓글 API에 선택적 `slideAttachmentId`와 `slidePage`를 함께 보낸다. API가 게시글 파일 셀과 PPTX 원본의 연결을 검증한다. 일반 댓글은 두 필드가 비어 있다. 미리보기는 현재 페이지 댓글과 게시글 전체 댓글을 전환하며, 전체 댓글의 다른 페이지 링크와 게시글 하단 댓글의 링크는 해당 PPTX의 지정 페이지를 연다. 이미 보고 있는 페이지의 이동 링크는 숨긴다. 모바일은 기존 게시판 모달 안에 화면 높이에 맞춘 미리보기와 댓글 영역을 세로로 배치하고, 데스크톱은 나란히 배치한다. 별도 댓글 저장소는 만들지 않는다.

미리보기에는 별도의 `PPT 미리보기` 제목·설명 헤더와 배경 음영·그림자를 두지 않는다. 게시글 제목과 내용 컬럼 원문은 댓글 목록 위에 고정된 영역으로 표시하고, 긴 내용만 그 영역 안에서 스크롤한다. 댓글 목록 아래에는 모바일·데스크톱 공통 8:2 비율의 텍스트 입력창과 전송 버튼을 두고 현재 PPT 페이지에 바로 댓글을 남긴다. 전송 중 중복 요청을 막고 실패 시 초안을 유지하며, 성공 시 게시글 댓글 범위를 갱신한다. 상단 조작 영역의 이동 손잡이와 크기 조절 손잡이는 PC 마우스·모바일 터치 및 방향키로 조작하며 화면 경계 안에 창을 유지한다. 첨부파일 카드는 사용 가능한 폭에 따라 열 수를 바꾸고 파일명과 작업 버튼을 별도 줄에 배치해 좁은 창에서도 파일명이 세로 한 글자씩 쌓이지 않게 한다.

- `GET/POST /api/v1/feedback-forms/{formId}/rows/{rowId}/comments`, `PATCH/DELETE .../comments/{commentId}`를 사용한다. 공용 댓글은 기존 `/feedback-forms/{formId}/comments`에만 남는다.
- 본문 1~5000자, 최대 10개 첨부, 댓글 작성자만 수정·삭제하는 규칙은 공용 댓글과 같다. 관리자·게시글 작성자도 타인 댓글의 수정·삭제 버튼을 받지 않는다. 새 댓글·수정의 대상은 modal을 연 당시의 rowId로 고정한다.
- 댓글의 `rowId`는 필수 nullable 응답 필드다. 목록의 formId/rowId가 요청 범위와 다르면 오류로 처리하고 섞인 목록을 표시하지 않는다. `total`과 페이지는 각 범위에서 독립적이다.
- 게시글 삭제/접근 상실/활성 셀 없음은 404로 표시한다. 공용 댓글 경로로 우회하거나 재등록하지 않으며 저장 오류 시 초안은 유지한다. 연결 파일의 접근·소유권은 기존 form 파일 API가 검증한다.
- 댓글 저장/수정/삭제는 해당 범위 query만 갱신한다. 선택한 게시글과 컬럼 접힘 상태를 초기화하지 않는다. 댓글 편집·파일 첨부는 기존 공통 editor와 lifecycle을 재사용한다.
- `tests/FeedbackPostComments.test.tsx`는 경로·범위·댓글 대상 고정·페이지 초기화·응답 지연·타인 수정 제한·실패 초안 보존을 검증한다. 브라우저 harness는 조성별 기존 게시글을 한 목록에서 여는 동작을 검증한다.


## User tags and email notifications (2026-11-16)

Posts, post comments and PPT page comments support the same user-tag picker on desktop and mobile. Search names/login IDs, select up to ten users, and display persistent tags below saved content. The API owns eligible account selection and registered email resolution. Details: [mention contract](../api/feedback-mentions.md).

Content writes remain unchanged. `useFeedbackEditor` and `useFeedbackPptPreview` retain the saved row/comment ID while `useFeedbackMentionDraft` writes the selected recipients. A failed notification never causes another content POST on retry. The editor locks saved content, preserves tag selection and offers an explicit retry or close. Initial tag-load failure blocks edit-save until a successful reload. The PPT composer offers a collapsible picker to preserve mobile space and blocks closing while a submission is active.

`FeedbackMentionPicker` owns accessible keyboard/touch controls. `useFeedbackMentionSearch` debounces and cancels outdated searches. `FeedbackMentionTags` reads the exact target scope and refreshes after comment reloads. `lib/api/feedbackMentions.ts` owns encoded API paths and DTOs. Email addresses are neither returned nor stored in browser persistence. SMTP success means acceptance, not confirmed inbox delivery.
