# pfm-FE API 명세

## Solver 1.0.2 입력 계약 — 2026-12-21

기준 revision은 `2d18be725df37e7eeb4a27cd65a6a8000bcf4ad4`다. 입력 리더 `M100_input.for`는 이전 `e11c7fc`와 동일하며 reader SHA-256은 `1a430bd7af2d3b037fe8d4a466364156f233f86af725730387db4a740479a1f3`이다. 기존 1,122개 scalar identity·라벨·literal·null·RNG 및 폐기 파라미터 계약은 그대로다. 공식 템플릿 7개, raw template hash와 runtime release pin을 유지한다.

NdFeB 기본 템플릿은 `ANISO_INTER_E_PARAM_LIST`, `ANISO_MOB_PARAM_LIST`, `DIFFUSIVITY_LIST` 내부 표를 사용한다. 전체 입력 미리보기·생성·다운로드는 템플릿의 표 행을 그대로 보존한다. 이방성은 비어 있지 않은 상별 표 → 전역 표 → 파일을 사용하며 전역 표가 있으면 대응 파일을 읽지 않는다. 확산은 기존 Solver와 같이 `DIFFUSIVITY_FNAME`이 내부 표보다 우선한다. 파일 의존성은 이 우선순위에 맞춰 검사한다.

표는 scalar `parameters[]`에 넣지 않는다. 파일 역변환과 과거 입력 재사용에서 표를 조용히 버리지 않으며, 일반 파일 가져오기는 `422 SIMULATION_INPUT_TABLE_IMPORT_UNSUPPORTED`와 `invalidFields=["content"]`, `retryable=false`로 원본 템플릿 선택을 안내한다. PC·모바일 공통 계약이다. 별도 표 편집 UI는 추가하지 않는다.

새 release는 추적된 `aluminum2024/VERSION`을 solver role로 포함한다. Makefile의 `version_inc`가 요구하는 VERSION이 없거나 형식이 잘못되면 발행을 거부한다. 빌드는 격리 복제본에서 include를 생성하며 과거 release와 실행 바이너리는 보존한다. 체크포인트 major version이 다르면 Solver가 복원을 거부한다. 기존 Lab 재개는 해당 job의 고정 바이너리를 사용한다.


## Solver e11c7fc 입력 계약 — 2026-12-15

이 절은 과거 revision/개수 설명보다 우선한다. 기준은 `e11c7fc84942166de23cc0be217eb4a63733794b`, reader SHA-256은 `1a430bd7af2d3b037fe8d4a466364156f233f86af725730387db4a740479a1f3`이다. 후보 사전은 기존 identity·철자·라벨을 유지하고 RNG 두 항목을 추가한 1,122개이며 공개 개수 상한 2,048은 유지한다.

- `RNG_SEED`: nullable runtime literal string. 명시 값은 signed 32-bit 정수다. 음수는 clock seed, 비음수는 지정 seed이며 null은 기본 -1이다. `+00042` 원문을 숫자로 재직렬화하지 않는다.
- `RNG_RESEED`: nullable string. 명시 값은 0(가져온 snapshot 난수 상태 유지), 1(이번 실행 seed 사용), null은 기본 0이다. 외부 `RESTART_FROM` 미지원 경계는 유지한다.
- 폐기 여섯 항목의 null/422 및 과거 고정 release 보존 정책을 새 reader에도 적용한다. NdFeB 새 원본 AB3는 `B`이며 새 template hash를 사용한다.
- `ZK_LIST_BEGIN/END` 반복 행 블록은 현재 scalar DTO로 표현할 수 없어 TXT 가져오기에서 422로 거부한다. 조용히 누락하거나 scalar로 추정하지 않는다.
- 인증·경로·HTTP DTO·DB schema는 유지한다. Lab의 e11c preflight는 변경된 Fortran 17개 source의 role·SHA-256을 확인한다. 이는 기술적 준비 검증이며 OpenMP 실행·계산 결과의 물리적 정확성 승인이 아니다.

이 작업은 운영 current release·live 사전을 직접 변경하지 않았다. 최종 감사에서 관측된 별도 current 변경은 아래 운영 기록을 따른다. 운영 적용 시 Lab 코드·사전·release를 함께 맞춰야 한다. [구현·검증과 적용 경계](../operations/solver-contract-20261215.md)를 따른다.

## 결과게시판 코드 버전 — 2026-12-15

FE만 기존 실험 게시판의 `코드 버전` text cell을 사용한다. 새 글에는 버전 또는 확인 불가 사유를 입력하고 기존 글 수정에는 소급 강제하지 않는다. 기존 `values[columnId]` string 전송·인증·권한과 서버 DTO는 유지한다. 사용자 제공 `repo_version.txt`, `build_manifest.json`, `simulation_metadata.json`에서 실행 당시 전체 commit·dirty·digest를 읽어 확인 후 적용하며 현재 최신 commit으로 대체하지 않는다. 이는 실행 바이너리의 서버 검증 증명이 아니다. [동작과 검증](../operations/solver-contract-20261215.md)을 따른다.

## 자동 입력 미리보기 오류 반복 방지 (2026-12-09)

PC·모바일 공용 자동 미리보기는 `previewSimulationInput(body, {refreshRevision})`를 사용한다. 동일한 인증 session·API base URL·전체 body·refresh revision의 진행 중 요청을 공유하고, 422 검증 오류는 같은 원문 오류로 유지해 상태 갱신 때 재전송하지 않는다. 입력값·dictionary/template version·TDB·simulationId가 바뀌거나 사용자가 미리보기를 명시적으로 새로고침하면 새 요청이다. 오류의 필드 정보와 화면 표시를 유지한다. 성공 결과·401/403/409·5xx·네트워크 오류는 저장하지 않는다.

이 제어는 browser 메모리에 최대 32개 항목만 보관하며 로그인 session 변경 시 비운다. SSR은 공유하지 않는다. options 없는 명시 호출과 기존 simulationId 미지원 API fallback은 유지한다. HTTP 요청/응답 schema와 서버 권한 검사는 변경하지 않는다. API의 기존 저장 입력 이행에서 현재 reader의 폐기 값을 null로 정리한 snapshot이 도착하면 변경된 body로 정상 미리보기를 요청한다.

## 최신 solver 입력 계약 (2026-12-07)

GitLab master `c2649fea077fc2f4ab941ea29583c3bf65b337fe`를 기준으로 한다. `966f9b1` 이후 `aluminum2024/src`, `inputs`, `db`, `scripts`의 변경은 없고 reader SHA-256은 `eb106df136f8d496f61681993ca042b590282c4a963ec16b22e512caf72d1111`이다. 이 절은 과거 입력 개수·폐기 필드 설명보다 우선한다.

- `HETERO_NUCL_SPACING_AXIS`: nullable runtime string. 명시 값은 `X`, `Y`, `Z`이며 null은 solver 자동 축 선택을 유지한다. Heterogeneous nucleation 스위치 ON에서는 선택 면의 접선 축이어야 하고 해당 축 격자가 2개 이상이어야 한다. FE의 PC·모바일 공용 편집기에 동일하게 적용한다.
- `JWALL`, `KWALL`: 기존 canonical identity를 유지하며 실제 reader 철자는 `jwall`, `kwall`이다. 값은 runtime literal string 또는 null이다.
- 현재 reader가 읽지 않는 `TUNDER`, `VM_ZN`, `M_PERF`, `PERF_MONITOR`, `PERF_DISPLAY_MODE`, `PERF_FNAMEBASE`는 역사적 dictionary identity만 보존한다. 현재 템플릿 기본 payload에서는 null이며 원본에 있던 폐기 assignment는 `unmappedInputNames`(Lab에서는 `unmapped_input_names`)에 보고한다. 명시 non-null 값은 422로 거부한다. 원본 template bytes와 해시는 유지하고 생성 사본에서만 해당 assignment를 제외한다. 이전 reader로 고정된 release 값은 소급 변경하지 않는다.
- `IDIAG`: `0`은 대각 성분만 사용, `1`은 전체 행렬 사용이다. FE는 값 변환 없이 설명만 바로잡는다.
- 후보 사전은 1,120개지만 클라이언트는 개수를 고정하지 않고 선택된 버전의 정의·순서·literal을 그대로 사용한다. 새 Mg 자산을 기존 case의 기본 TDB로 자동 선택하지 않는다.

인증·경로·기존 DTO 필드는 유지한다. API의 폐기 값 오류는 `422 SIMULATION_INPUT_VALIDATION_ERROR`, `details.reason=ignored_by_input_reader`, `details.invalidFields=[parameters.<index>.value]`와 같은 경로의 `validationErrors`를 제공한다. 새 source revision의 Lab preflight도 검토된 11개 source의 role·해시를 모두 확인하며 변경·누락을 승인하지 않는다. 이 검증은 기술적 입력 준비 범위이며 계산·MPI 실행이나 과학적 타당성을 뜻하지 않는다.

## 결과 근거의 선택적 수치 검사 표시 (2026-11-30)

기존 인증 조회 `GET /api/v1/chat-sessions/{session_id}/messages/{message_id}/evidence`의
`sources[].quality`에 있는 선택적 `assessment` 표시 DTO를 소비한다. 요청·경로·인증·오류 계약은 유지한다.
새 조회나 계산을 호출하지 않는다. assessment가 없거나 잘못되어도 유효한 기존 quality 관측값은 유지한다.

| 필드 | 형식과 값 | 의미 |
| --- | --- | --- |
| `schemaVersion` | 필수 string `pfm.result_quality_assessment_display.v1` | 표시 계약 버전 |
| `scope` | 필수 string `selected_frame_numerical_checks` | 선택 프레임 수치 검사 |
| `numericalStatus` | 필수 `success / failure / abstain` | 수치 통과 / 실패 / 판단 보류 |
| `finiteSampleStatus` | 필수 `success / failure` | 선택 표본의 비유한 값 검사 |
| `domainSupportStatus` | 필수 `success / abstain` | 전체 원본 표본 확보 여부 |
| `physicalStatus` | 필수 `abstain` | 물리적 타당성 판단 보류 |
| `recommendationIds` | 필수 string 배열, 1~3개 | 아래의 제한된 검증 제안 |

하위 필드는 null을 허용하지 않는다. `assessment` 자체가 null, 미지원 버전, 추가 필드,
알 수 없는 제안 또는 부모 범위와 충돌하는 값이면 이 선택 블록만 표시에서 제외한다.
비유한 값이 있으면 `failure`, 그렇지 않고 부모 `completeSupport=true`이면 `success`, 나머지는 `abstain`이다.
부모 `completeSupport`와 표본 수는 기존 `qualityForSource`에서 원본 `coverage`와 다시 대조한다.
유한 표본 검사는 비유한 값 유무와, 전체 원본 검사는 `completeSupport`와 각각 일치해야 한다.

제안 순서는 비유한 값이 있을 때 `inspect_solver_and_export_diagnostics`,
전체 원본이 확보되지 않았을 때 `review_complete_original_support`,
항상 `establish_model_specific_validation`이다. 중복·추가·누락·순서 불일치는 허용하지 않는다.
FE는 이 ID의 고정된 설명만 표시하며 임의 진단이나 실행 제어를 추가하지 않는다.

## 수동 실험 게시판 (1.0.0)

선택 boardKind=experiment, 인증 사용자 공동 글 작성 및 구 저장 410 계약은 [수동 실험 게시판](experiment-posts.md)을 따른다. FE는 feedbackForms·feedbackDiscussion 어댑터를 재사용하며 experiment-saves를 호출하지 않는다.

## 기존 실험 보관 자료

구 저장 조회/PNG/ZIP API 계약은 [기존 실험 보관 API](experiment-saves.md)에 보존한다. FE 1.0.0은 해당 어댑터·진행률 polling·화면 캡처·다운로드 UI를 제거한다. 새 실험 게시글은 피드백 API를 통해 수동 작성한다. 자동 저장 접수/재시도는 API 7.0.0에서 410으로 종료한다.

## Lab Meeting client adapter (2026-10-12)

0.6.4의 별도 발표 페이지는 기존 파일 `/preview` GET을 그대로 사용한다. `previewLabMeetingFile` 입력은 경로 구성용 `fileId`와 응답 파일명 누락 시 사용할 `fileName`만 요구한다. 새 API·공개 파일 URL·익명 접근은 추가하지 않는다.

FE 소유 HTTP route는 추가하지 않는다. `lib/api/labMeetings.ts`가 `lib/apiClient.ts`와 same-origin `/api/v1/{path}` proxy를 통해 PFM API 서버의 폴더·파일 API를 소비한다. 백엔드의 폴더 ID 기반 계약을 기준으로 한다. `.codex/ref_docs/specification.md`는 사용자 관리의 이전 1.8 스냅샷이므로 새 폴더 계약의 구현 근거로 쓰지 않는다.

- `POST /api/v1/lab-meetings/folders`: JSON body `name` (string, 필수, trim 후 1~100자), `parentFolderId` (UUID string 또는 null, 선택). 선택한 부모 폴더 안에 하위 폴더를 만든다. 예: `Developer-Team / 10/13`. 201 응답은 `folderId` (UUID string), `parentFolderId` (UUID string 또는 null), `name` (string), `meetingDate` (date string 또는 null), `createdAt` (timezone 포함 datetime string), `isSharedBoard` (boolean, 정확한 NAS Proposals 루트와 연결되면 true)이다. 400 `INVALID_FOLDER_NAME` 또는 `INVALID_FOLDER_LOCATION`, 404 없는 부모, 401 인증 실패, 403 이메일 미인증, 422 요청 형식 오류가 가능하다. 기존 클라이언트의 화요일 `meetingDate` 선택 입력은 최상위 폴더에만 허용한다.
- `GET /api/v1/lab-meetings/folders`: query `page` (integer, 선택, 기본 1), `size` (integer, 선택, 기본 20, 1~100). 200 응답 `items` (폴더 DTO 배열), `page`, `size`, `total` (integer) 모두 필수·null 불가다. FE는 `size=100`으로 전체 페이지를 읽어 `parentFolderId`에 따라 폴더를 분류하고 빈 폴더도 표시한다.
- `GET /api/v1/lab-meetings/files`: query `folder_id` (UUID, 선택), `meeting_date` (기존 날짜 필터, 선택), `page` (integer), `size` (integer). `folder_id`와 `meeting_date`는 함께 보낼 수 없다. 200 응답 `items` (파일 DTO 배열), `page`, `size`, `total`. FE는 선택 폴더의 `folderId`로 필터링한다.
- `POST /api/v1/lab-meetings/files`: multipart folder_id (선택 폴더 UUID)와 file (1 byte 이상 원본). PC 드롭과 PC·모바일 선택 모두 확장자·원본 크기 상한 없이 전송한다. Next.js rewrite 본문 버퍼의 이전 128MiB 절단 한계도 제거한다. API 5.3.0 이상은 모든 확장자를 저장하며 변환 실패 시에도 201과 previewAvailable=false를 반환한다. 400 위치·파일명·빈 파일, 404 폴더 없음, 422 요청 검증 오류가 가능하다. 메모리·프록시·DB의 실제 한계는 남아 있다.
- `PATCH /api/v1/lab-meetings/files/{fileId}`: Path `fileId` (기존 파일 UUID, 필수), Query 없음, JSON body `{ "folderId": "대상 폴더 UUID" }` (`folderId`: 비어 있지 않은 string, 필수, null 불가, 추가 필드 불가). 200 응답은 아래 파일 DTO 전체이며 `folderId`와 대상 폴더의 `meetingDate`만 바뀐다. 같은 폴더 지정은 200 멱등 성공이다. 파일 ID·업로더·이름·크기·원본·미리보기·생성 시각을 유지하고 재업로드하지 않는다. 인증된 `USER`·`ADMIN`·`KMU_CMSL`이 사용할 수 있다. 401 인증 실패, 403 이메일 미인증, 404 파일 또는 대상 폴더 없음 (`NOT_FOUND`), 422 본문 누락·타입·빈 폴더 ID 오류가 가능하다. DB 실패는 롤백되며 FE는 자동 재시도하지 않는다. FE는 성공 후 현재 보이는 원본/대상 폴더의 파일 목록을 다시 읽는다.
- 파일 DTO: fileId, folderId, uploaderAccountId, fileName, contentType, downloadPath, previewPath는 string, meetingDate는 date string|null, sizeBytes는 integer, createdAt은 datetime string, previewAvailable은 boolean이다. MIME은 PDF/PPTX/HWP/HWPX 또는 application/octet-stream이다. API 5.3.0의 previewAvailable을 우선 적용한다. 구 API에 필드가 없으면 기존 PDF/PPTX MIME만 미리보기 대상으로 취급한다. 반환 경로는 직접 따라가지 않고 fileId로 인증 경로를 구성한다. previewPath 문자열만으로 가능 여부를 판단하지 않는다.
- `GET /api/v1/lab-meetings/files/{fileId}`로 원본 이름과 previewAvailable을 확인한다. `/preview`는 200 application/pdf (원본 PDF 또는 PPTX/HWP/HWPX 변환 PDF), `/content`는 200 원본 attachment다. 401·403·404는 접근 오류로 표시한다. previewAvailable=false 또는 503 PREVIEW_UNAVAILABLE이면 미리보기 창도 원본 다운로드를 제공한다. 잘못된 MIME·PDF 렌더링 실패에도 다운로드가 가능하다. 인증된 Blob URL은 창 종료 시 폐기한다.
- `DELETE /api/v1/lab-meetings/files/{fileId}`: `ADMIN`만 파일 원본과 미리보기를 영구 삭제한다. Path `fileId` (UUID string, 필수), Query·Body 없음. 204 본문 없음, 401 인증 실패, 403 `FORBIDDEN`, 404 `NOT_FOUND`. FE는 성공 후 선택 폴더의 파일 목록을 다시 조회한다.
- `DELETE /api/v1/lab-meetings/folders/{folderId}`: `ADMIN`만 해당 폴더에 직접 연결된 파일 전체와 폴더를 영구 삭제한다. 하위 폴더가 있으면 409 `FOLDER_NOT_EMPTY`로 거절하며 하위 폴더를 먼저 삭제해야 한다. 공유 게시판 자체는 409 `SHARED_BOARD_PROTECTED`로 보호하고 FE에서도 루트 삭제 버튼을 표시하지 않는다. Path `folderId` (UUID string, 필수), Query·Body 없음. 204 본문 없음, 401 인증 실패, 403 `FORBIDDEN` 또는 이메일 미인증, 404 `NOT_FOUND`. 서버는 파일과 폴더를 한 트랜잭션에서 지우며 실패 시 롤백한다. FE는 확인 대화상자에서 경고하고 성공 후 폴더 목록과 선택을 갱신한다.

모든 경로는 이메일 인증을 마친 활성 PFM 계정이 필요하다. 토큰 갱신·timeout·공통 오류는 `lib/apiClient.ts`가 처리한다. 빈 폴더와 기존 파일 날짜의 기본 폴더는 API 서버가 저장한다. 새 폴더와 파일에는 날짜 입력이 없다.

## 통합 피드백 이슈 client adapter (2026-10-12)

FE 소유의 통합 이슈 HTTP endpoint는 없다. `lib/api/feedbackForms.ts`가 same-origin
`/api/v1/{path}` proxy와 `lib/apiClient.ts`로 접근 가능한 form 전체 페이지를 수집하고,
각 form의 row 전체 페이지를 조회한다. `feedbackIssueService.ts`는 응답의 원래 form ID를
유지하면서 `emergency_error`를 먼저, 그 안에서는 작성 시각 역순으로 정렬한다. 화면은 이를 20개씩 한 목록에 표시하며
조성별 게시판 선택란과 폴더 요청은 사용하지 않는다. 일부 form/row 수집이 실패하면
부분 목록을 정상 데이터로 표시하지 않는다. 상세 계약은 [피드백 연동 명세](feedback-forms.md)를 따른다.

새 이슈 동작에서 접근 가능한 `연구 피드백` form이 없으면 `POST /api/v1/feedback-forms`에
`{"name":"연구 피드백","description":"연구 이슈와 개선 의견","allowedRoles":["ADMIN","KMU_CMSL"]}`를
보낸다. 조회 시에는 생성하지 않는다. 기존 글의 상세·수정·삭제·댓글·첨부에는 원래
`formId`를 사용한다. `FeedbackForm.folderId`는 서버 응답의 필수 string으로 남고
`lib/api/feedbackFolders.ts`의 기존 폴더 adapter도 유지한다.

서버 `FeedbackFormRow.status`는 필수 `"open" | "closed" | "emergency_error"`이며 새 글과 기존 상태 미기록 글은
`open`이다. `emergency_error`는 긴급 오류이며 Open 목록과 개수에 포함하고 최상단에 붉게 강조한다. FE는 이 값으로 두 목록과 개수를 계산한다. 게시판에 접근 가능한 `admin|kmu_cmsl` 사용자는 작성자와 관계없이
`PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}/status`에
`{"status":"closed"}`, `{"status":"open"}` 또는 `{"status":"emergency_error"}`를 보낸다.
`formId`, `rowId`는 필수 string UUID이고 요청 상태 외 query는 없다. 성공 `200`은 변경된
`FeedbackFormRow` 전체를 반환하며 `status`와 `updatedAt`이 갱신된다. 인증 실패는 401,
form 접근·작성 권한 없음은 403, 없는 form·삭제된 글은 404, 잘못된 상태는 422다.
FE는 성공 후 전체 목록을 다시 조회하고 상태를 브라우저 저장소에 복제하지 않는다.
새 글 `POST /api/v1/feedback-forms/{formId}/rows`의 요청은 필수 `values` (columnId → string, 최소 1개)만 허용한다. 응답 `201 FeedbackFormRow`의 `rowId`로 긴급 버튼이 선택된 글에만 상태 PATCH를 이어서 보낸다. POST와 PATCH는 각각 `lib/apiClient.ts`를 사용하는 기존 adapter를 통과한다. POST 성공 후 PATCH가 실패하면 글은 서버에 `open`으로 남으며 편집기는 생성된 ID를 보존하고 상태 PATCH만 재시도해 중복 글을 만들지 않는다. 기존 POST 오류는 400/401/403/404/422, 상태 PATCH 오류는 401/403/404/422와 transport 오류를 따른다.

## 시각화 청크 gzip 전송 (2026-09-30)

기존 인증·path parameter·오류 계약을 유지하며 아래 두 GET에 전송 선택 query를 추가한다.

- `/api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}`
- `/api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content/{chunkNumber}`

`content_version`은 직전 manifest의 필수 string이며 `gzip`은 선택 boolean, null 불가, 서버 기본 false다.
FE는 사용자 설정에 따라 항상 `gzip=true|false`를 보내며 기본 true다. 잘못된 boolean은 422다. 요청 body는 없다.
200 `application/octet-stream` body는 true이면 청크별 독립 gzip stream, false이면 원본 bytes다.
`Content-Encoding: gzip`은 gzip 응답에만 존재하고 `Content-Length`는 전송 byte 길이다.
백엔드 응답은 `Cache-Control: private, no-store, no-transform`을 포함하며 FE 프록시도 동일 정책을 유지한다.
Next raw 청크 adapter는 PFM API 요청 시 `gzip=true`에 `Accept-Encoding: gzip`, `gzip=false` 또는
query 생략에 `Accept-Encoding: identity`를 지정한다. 브라우저의 기존 헤더보다 query 선택을 우선하며
일반 결과와 Dohyen 모두 적용한다. 추가 명세는 백엔드 → Lab Cloudflare 경로도 같은 협상을 사용하고
origin의 `no-transform`만으로는 identity 요청의 압축 해제를 막지 못한다고 명시한다.
`Content-Range`, manifest offset/size는 압축 해제된 논리 bytes 기준이다. `X-Content-Version`,
`X-Chunk-Number`, `X-Total-Chunks`는 필수 snapshot metadata이며 `X-New-Access-Token`은 선택이다.
Fetch 자동 해제 후 논리 byte 범위를 검증하며 이중 해제하지 않는다. 409는 기존 snapshot 재조회,
502는 기존 실패·재시도 정책으로 처리하고 원본 자동 fallback은 하지 않는다.
PC·모바일 설정·프록시·저장 호환은 [gzip 전송 명세](../architecture/visualization-transfer.md)를 따른다.

## 시각화 수동 갱신 소비 정책 (2026-09-30)

사이트/뷰어 새로고침은 기존 Result detail·`/fields`·field `/timesteps`·`/files` adapter를 사용한다.
새 endpoint나 query는 추가하지 않는다. 명시적 갱신에서 이전 summary 필드와 동일한 timestep
개수를 이유로 live catalog 조회를 생략하지 않는다. count가 0이어도 complete files traversal을
요청한 경우 실제 label을 읽고, 완주한 목록의 label 수를 FE catalog 개수로 사용한다.
서버가 실제로 반환하지 않은 field/label은 생성하지 않는다. 상세 흐름은
[수동 갱신](../architecture/flow.md#시각화-수동-갱신-2026-09-30)을 따른다.

## 범위와 source of truth

피드백 게시글에 연결된 PPTX는 `GET /api/v1/feedback-forms/{formId}/files/{attachmentId}/preview`에서 인증된 PDF bytes로 읽는다. 원본 다운로드와 같은 권한을 사용하며 응답은 `application/pdf`, 실패는 404/415/422/413/503이다. 상세 서버 계약은 API 서버 명세를 따른다. 게시글 댓글의 선택적 `slideAttachmentId`·`slidePage`는 함께 전송하며 응답에는 일반 댓글의 `null`을 포함해 항상 반환된다. 페이지 번호는 1부터 시작한다.

2026-09-17 서버 dev 문서 대조 기준과 미반영 계약은 [대조 기록](upstream-sync-20260917.md)에 있다.
피드백의 Job 독립 row·접근 역할·코멘트·파일 계약은 [피드백 연동 명세](feedback-forms.md)를 따른다.
현재 FE의 통합 이슈 화면은 form별 Job 독립 row·게시글 댓글·첨부 계약을 사용한다. 서버의 form별 공용 댓글 API는 유지되지만 이 화면에서는 표시하지 않는다.

이 문서는 `pfm-FE`가 직접 구현하는 Next.js/Vercel HTTP endpoint의 계약서다. `/api/v1/{path}`가 전달하는 PFM backend endpoint별 body/status/error는 이 저장소의 소유 계약이 아니며 [외부 API 서버 명세](../../.codex/ref_docs/specification.md)를 따른다.

[엔드포인트 목록](endpoints.md)의 “pfm-FE가 직접 소유하는 HTTP endpoint”와 이 문서의 endpoint set은 동일해야 한다.

## 공통 규칙

- JSON request/response의 `Content-Type`은 `application/json`이다.
- 오류를 pfm-FE가 생성할 때는 아래 envelope를 사용한다.
- datetime은 frontend-owned API가 새로 생성하지 않는다. Upstream timestamp는 변환 없이 전달한다.
- frontend-owned calculator와 legacy chat endpoint에는 자체 session/auth 검사가 없다.
- `/api/v1/{path}` proxy는 인증을 해석하지 않고 request의 `Authorization` header를 upstream으로 전달한다.
- token, password, API key, cookie 값은 error body나 예시에 포함하지 않는다.

### 공통 오류 envelope

| Field | Type | Required | Nullable | 의미 |
| --- | --- | --- | --- | --- |
| `error` | object | 예 | 아니오 | 오류 root |
| `error.code` | string | 예 | 아니오 | 안정적인 machine-readable code |
| `error.message` | string | 예 | 아니오 | 사용자/운영자용 설명 |
| `error.details` | object | 아니오 | 아니오 | 안전하게 공개 가능한 부가정보 |

```json
{
  "error": {
    "code": "UPSTREAM_REQUEST_ERROR",
    "message": "PFM API request failed.",
    "details": {
      "retryable": true
    }
  }
}
```

## GET /api/health

- 설명: configured Lab health URL을 server에서 조회하고 JSON object를 same-origin으로 반환한다.
- 인증: public
- Cache: request/response 모두 `no-store`
- Timeout: 5,000 ms
- Upstream: `PFM_HEALTH_CHECK_URL`, 미설정 시 `https://lab.cmsl-kookmin.com/health`

### Path params

없음.

### Query params

없음.

### Request body

없음.

### Response body: 200

Upstream JSON object를 field 변환 없이 반환한다. Route 자체는 object 여부만 검증한다. 현재 frontend consumer `lib/api/health.ts`는 아래 field를 사용한다.

| Field | Type | Required | Nullable | 의미 |
| --- | --- | --- | --- | --- |
| `status` | string | consumer에서 예 | 아니오 | health 상태 |
| `service` | string | 아니오 | 아니오 | service 이름 |
| `version` | string | 아니오 | 아니오 | service version |
| `environment` | string | 아니오 | 아니오 | 배포 환경 |
| `timestamp` | string 또는 number | 아니오 | 아니오 | upstream 확인 시각 |
| 그 외 field | unknown | 아니오 | upstream 계약 | 확장 field를 그대로 보존 |

### Status codes

| Status | 조건 |
| --- | --- |
| 200 | upstream이 2xx와 JSON object 반환 |
| 502 | upstream non-2xx, timeout/network/JSON parse 실패, JSON object가 아닌 응답 |

### Error cases

| Code | Message | 발생 조건 |
| --- | --- | --- |
| `HEALTH_CHECK_FAILED` | 실패 원인별 고정 영문 메시지 | upstream 응답/형식 실패 |

## GET /api/phase-calculator/config

- 설명: phase calculator UI가 사용할 정적 capability, 범위와 예시를 반환한다.
- 인증: public
- Rendering: `force-static`

### Path/Query params와 Request body

없음.

### Response body: 200

모든 아래 field는 required, non-null이다.

| Field | Type | 값/의미 |
| --- | --- | --- |
| `engine` | string enum | `pycalphad` |
| `metadata_source` | string enum | `backend_tdb_json` |
| `automatic_components` | string[] | `VA`, `/-` |
| `composition_bases` | object[] | 지원 조성 기준 |
| `composition_bases[].id` | string enum | `weight_percent`, `mole_percent` |
| `composition_bases[].label` | string | `wt%`, `at%` |
| `temperature.unit` | string enum | `degC` |
| `temperature.default` | number | `25` |
| `temperature.minimum` | number | `25` |
| `temperature.maximum` | number | `2000` |
| `possible_phase_scan.unit` | string enum | `degC` |
| `possible_phase_scan.requested_minimum` | number | `300` |
| `possible_phase_scan.requested_maximum` | number | `3000` |
| `possible_phase_scan.step` | number | `25` |
| `possible_phase_scan.extrapolate_tdb_models` | boolean | 항상 `false` |
| `possible_phase_scan.validity_policy` | string enum | `common_candidate_phase_interval` |
| `pressure_pa` | number | `101325` |
| `examples` | object[] | UI 예시 입력 |
| `examples[].label` | string | 표시 이름 |
| `examples[].alloy_system` | string | 예: `Al-Si` |
| `examples[].composition` | string | 예: `Si 7` |
| `examples[].composition_basis` | string enum | 현재 예시는 `weight_percent` |
| `examples[].temperature_c` | number | 예시 온도 |

### Status codes와 Error cases

- 200: 정적 config 반환
- 구현이 별도 오류 envelope를 생성하지 않는다. Framework-level 오류는 Next.js 기본 처리다.

## POST /api/phase-calculator/possible-phases

- 설명: PFM backend에서 얻은 TDB capabilities/preview와 합금 조성을 이용해 가능한 상을 계산한다.
- 인증: public. 단, 필요한 TDB 입력을 조회하는 PFM endpoint는 PFM auth가 필요하다.
- Runtime: Node.js, `force-dynamic`, 최대 route duration 60초 설정
- Local calculation process timeout: 120초
- Request 최대: 512 KiB boundary
- TDB content 최대: UTF-8 384 KiB

### Path/Query params

없음.

### Request body

| Field | Type | Required | Nullable | 의미/제약 |
| --- | --- | --- | --- | --- |
| `database` | string | 예 | 아니오 | basename만 허용되는 `.tdb` 또는 `.txt` 파일명 |
| `phase_catalog` | string[] | 예 | 아니오 | capabilities가 반환한 non-empty phase 이름; 정규화 중복 금지 |
| `alloy_system` | string | 예 | 아니오 | 원소 기호와 `, ; / + -`/공백 구분자, 최소 2개 원소 |
| `composition` | object<string, number> | 예 | 아니오 | 원소별 양수 percentage; balance 원소는 첫 원소이며 생략 가능 |
| `composition_basis` | string enum | 예 | 아니오 | `weight_percent` 또는 `mole_percent`; 현재 UI는 weight percent 사용 |
| `database_content` | string | 예 | 아니오 | TDB preview 원문, UTF-8 384 KiB 이하 |

Validation 상세:

- 합금 원소는 TDB supported element여야 한다.
- 첫 원소 외 모든 solute는 composition에 있어야 한다.
- balance 원소를 포함하면 합계가 100%(`0.01` tolerance), 생략하면 solute 합이 100% 미만이어야 한다.
- 각 composition 값은 `0 < value <= 100`인 유한수다.
- `phase_catalog`, TDB `PHASE` 선언과 PyCalphad phase 목록이 일치해야 한다.
- 계산 후보에 정확히 하나의 `LIQUID:L`이 있어야 한다.
- scan은 300~3000 °C, 25 °C 간격이며 candidate model의 공통 TDB 유효 범위만 사용한다.

### Response body: 200

모든 field는 required다. nullable로 표시한 field만 null일 수 있다.

| Field | Type | Nullable | 의미 |
| --- | --- | --- | --- |
| `engine` | string enum `pycalphad` | 아니오 | 계산 engine |
| `database` | string | 아니오 | 선택 TDB filename |
| `alloy_system` | string | 아니오 | 정규화된 합금계 |
| `components` | string[] | 아니오 | 정규화된 원소 순서 |
| `balance_component` | string | 아니오 | 첫/balance 원소 |
| `composition_basis` | string enum | 아니오 | 정규화된 기준 |
| `composition_percent` | object<string, number> | 아니오 | balance를 포함한 100% 조성 |
| `possible_phases` | object[] | 아니오 | 안정 phase 목록, `LIQUID:L` 첫 번째 |
| `possible_phases[].name` | string | 아니오 | TDB 선언 이름 |
| `possible_phases[].display_name` | string | 아니오 | 현재 name과 동일 |
| `temperature_range.requested_minimum_c` | number | 아니오 | `300` |
| `temperature_range.requested_maximum_c` | number | 아니오 | `3000` |
| `temperature_range.calculated_minimum_c` | number | 아니오 | 실제 첫 계산점 |
| `temperature_range.calculated_maximum_c` | number | 아니오 | 실제 마지막 계산점 |
| `temperature_range.step_c` | number | 아니오 | `25` |
| `temperature_range.tdb_valid_minimum_c` | number | 예 | 제한이 없으면 null |
| `temperature_range.tdb_valid_maximum_c_exclusive` | number | 예 | 상한이 없으면 null; 값이 있으면 exclusive |
| `temperature_range.limited_by_tdb` | boolean | 아니오 | 요청 scan이 TDB 범위로 축소됐는지 |
| `database_repairs` | string[] | 아니오 | 적용된 안전 normalization 목록 |
| `calculation_ms` | number | 아니오 | equilibrium 계산 시간(ms) |

`database_repairs` 값은 현재 `missing_command_terminators`, `legacy_reference_annotations`, `missing_ghser_operator` 중 적용된 항목이다.

### Status codes

| Status | 조건 |
| --- | --- |
| 200 | 계산 성공 |
| 400 | JSON/입력/TDB/phase/composition validation 실패 |
| 413 | request boundary 초과 |
| 502 | child output이 너무 크거나 JSON으로 해석 불가 |
| 503 | Python/PyCalphad runtime 시작 또는 계산 불가 |
| 504 | child process 120초 timeout |

### Error cases

| Code | Message | 발생 조건 |
| --- | --- | --- |
| `INVALID_JSON` | 올바른 JSON 요청이 아님 | JSON parse 실패 |
| `REQUEST_TOO_LARGE` | 허용 크기 초과 | request > 512 KiB |
| `INVALID_PHASE_CALCULATION` | 사용자 수정 가능한 한국어 원인 | 입력/TDB validation 실패 |
| `PHASE_CALCULATION_UNAVAILABLE` | 계산 실행 불가 | Python/runtime/general failure |
| `PHASE_CALCULATION_TIMEOUT` | 계산 시간 초과 | 120초 process timeout |
| `PHASE_CALCULATION_OUTPUT_TOO_LARGE` | 응답 크기 초과 | stdout > 2 MiB |
| `PHASE_CALCULATION_INVALID_RESPONSE` | 응답 해석 불가 | child stdout JSON 오류 |

### Vercel forwarding

`VERCEL=1` 또는 `VERCEL_ENV`가 있으면 이 route는 같은 origin의 `POST /api/phase_calculator`로 raw JSON을 전달하고 status/body를 보존한다. 이 내부 forward도 `Cache-Control: no-store`다.

## POST /api/phase_calculator

- 설명: Vercel Python runtime에서 가능한 상 계산을 실행하는 internal adapter다.
- 인증: 구현상 없음; `POST /api/phase-calculator/possible-phases`가 호출한다.
- Cache: `no-store`
- Request 최대: `Content-Length` 512 KiB

### Request body

`POST /api/phase-calculator/possible-phases`와 동일한 JSON object다.

### Response body

- 200: 가능한 상 response와 동일
- 오류: 공통 error envelope

### Status codes와 Error cases

| Status | Code | 조건 |
| --- | --- | --- |
| 200 | 없음 | 계산 성공 |
| 400 | `INVALID_JSON` | body 없음/JSON parse 실패 |
| 400 | `INVALID_PHASE_CALCULATION` | 입력/TDB validation 실패 |
| 413 | `REQUEST_TOO_LARGE` | Content-Length > 512 KiB |
| 503 | `PHASE_CALCULATION_UNAVAILABLE` | runtime/general failure |

Node route와 달리 Python adapter 자체에는 별도 child process, 120초 timer, 2 MiB stdout 제한이 없다. 배포 platform timeout은 Vercel 설정을 따른다.

## POST /api/chat

- 설명: 자연어를 Gemini `gemini-2.5-flash-lite`에 전달하여 레거시 simulation parameter JSON을 생성한다.
- 인증: public
- Server secret: `GEMINI_API_KEY`
- Client timeout: `lib/api/legacyAiChat.ts`에서 10분

### Path/Query params

없음.

### Request body

| Field | Type | Required | Nullable | 의미/제약 |
| --- | --- | --- | --- | --- |
| `message` | string | 예 | 아니오 | trim 후 non-empty 자연어 요청 |

### Response body: 200

Gemini의 JSON object를 변환 없이 반환한다. System prompt가 요구하는 대표 shape는 다음과 같다.

| Field | Type | Required | Nullable | 의미 |
| --- | --- | --- | --- | --- |
| `simulation_type` | string | model contract상 예 | 아니오 | 예: `grain_shrinkage`, `dendrite_growth` |
| `params` | object | model contract상 예 | 아니오 | simulation별 parameter map |
| `reasoning` | string | model contract상 예 | 아니오 | parameter 선택 설명 |
| 그 외 field | unknown | 아니오 | model 출력에 따름 | legacy consumer가 보존 |

이 endpoint는 model JSON을 별도 schema로 재검증하지 않고 `JSON.parse`만 한다. 신규 PFM chat workflow는 이 endpoint가 아니라 `/api/v1/chat-sessions/**`를 사용한다.

### Status codes

| Status | 조건 |
| --- | --- |
| 200 | Gemini 응답이 JSON으로 parse됨 |
| 400 | message가 non-empty string이 아님 |
| 405 | POST 이외 method |
| 500 | API key 누락, Gemini 호출 실패, model JSON parse 실패 |

### Error cases

| Code | Message | Details | 발생 조건 |
| --- | --- | --- | --- |
| `METHOD_NOT_ALLOWED` | `Method not allowed` | 없음 | non-POST |
| `VALIDATION_ERROR` | `Message must be a non-empty string.` | `field=message`, `reason=required_string` | body validation 실패 |
| `CONFIGURATION_ERROR` | `Server configuration error.` | 없음 | `GEMINI_API_KEY` 누락 |
| `UPSTREAM_REQUEST_ERROR` | `AI processing failed.` | `source=gemini`, safe error message | Gemini/JSON 처리 실패 |

## GET /api/v1/{path}

- 설명: PFM upstream의 동일 path/query로 GET request를 전달한다.
- 인증: pass-through. Public/protected 여부는 target endpoint 계약이 결정한다.

### Path params

| Field | Type | Required | Nullable | 의미 |
| --- | --- | --- | --- | --- |
| `path` | string segments | 예 | 아니오 | `/api/v1/` 뒤의 catch-all 경로 |

### Query params

임의 query를 순서/값 변환 없이 upstream target URL에 보존한다.

### Request body

없음.

### Response body/status

Upstream body, status, status text, 허용 response header를 streaming한다. JSON, text, binary 모두 가능하다.

## HEAD /api/v1/{path}

- 설명: PFM upstream HEAD를 전달한다.
- 인증/Path/Query: GET proxy와 동일
- Request body: 없음
- Response: upstream status/header, body 없음

## POST /api/v1/{path}

- 설명: PFM upstream POST를 opaque body로 전달한다.
- 인증/Path/Query: GET proxy와 동일
- Request body: JSON, multipart, binary 등 request body bytes와 content type을 보존
- Response: upstream body/status/header streaming

## PATCH /api/v1/{path}

- 설명: PFM upstream PATCH를 opaque body로 전달한다.
- 인증/Path/Query/Body/Response: POST proxy와 동일

## PUT /api/v1/{path}

- 설명: PFM upstream PUT을 opaque body로 전달한다.
- 인증/Path/Query/Body/Response: POST proxy와 동일

## DELETE /api/v1/{path}

- 설명: PFM upstream DELETE를 전달한다. body가 있으면 bytes를 보존한다.
- 인증/Path/Query/Body/Response: POST proxy와 동일

## `/api/v1/{path}` 공통 proxy 계약

### Upstream URL

1. `NEXT_PUBLIC_PFM_API_URL`
2. 비어 있으면 `NEXT_PUBLIC_PFM_API_BASE_URL`
3. 둘 다 비면 upstream을 호출하지 않고 500

설정 값의 trailing slash와 trailing `/api/v1`을 제거한 뒤 original pathname과 search를 붙인다.

### Request header

원 request header를 복사하되 다음 hop-by-hop header를 제거한다.

- `connection`
- `content-length`
- `host`
- `keep-alive`
- `proxy-authenticate`
- `proxy-authorization`
- `te`
- `trailer`
- `transfer-encoding`
- `upgrade`

`Authorization`, `Content-Type`, conditional/content-version header는 제거 목록에 없으므로 전달된다.

### Response header

Upstream header를 복사하되 다음은 제거한다.

- `content-encoding`
- `content-length`
- `transfer-encoding`

이는 Fetch가 자동 해제한 일반 응답에서 잘못된 byte metadata가 전달되는 것을 막는다. 시각화 일반/Dohyen 청크 GET/HEAD는 raw HTTP adapter로 전달하므로 `Content-Encoding`과 실제 전송 `Content-Length`를 보존하고 `private, no-store, no-transform`을 지정한다. Integrated CSV 성공 응답은 identity `Content-Length`를 보존한다. `Content-Range`, `X-Content-Version`, `X-Chunk-Number`, `X-Total-Chunks`, `X-New-Access-Token`, `Content-Disposition` 등은 보존된다. Hop-by-hop 응답 헤더는 제거한다.

### Redirect

Upstream fetch는 `redirect: manual`이다. 3xx와 `Location`을 frontend가 자동 추적하지 않고 caller에 반환한다.

### Proxy-generated status와 error

| Status | Code | Message | Details | 조건 |
| --- | --- | --- | --- | --- |
| 500 | `CONFIGURATION_ERROR` | PFM API base URL 설정 안내 | 없음 | base URL 두 변수 모두 비어 있음 |
| 502 | `UPSTREAM_REQUEST_ERROR` | `PFM API request failed.` | `retryable: true` | upstream network/fetch exception |

그 외 status/error body는 upstream response다. Proxy는 upstream 4xx/5xx를 자체 오류로 다시 쓰지 않는다.

## Client-side 인증/오류 adapter 계약

이 절은 frontend-owned HTTP endpoint가 아니라 browser의 `lib/apiClient.ts`,
`lib/api/websocket.ts`, `lib/api/resourceEvents.ts`, `lib/api/jobMonitor.ts`가 PFM API를
소비하는 규칙이다.

### 인증

- browser의 상대 `/api/v1/*`는 same-origin 그대로 사용한다.
- access token이 있으면 bearer header를 첨부한다.
- `X-New-Access-Token` response header가 있으면 현재 access token을 교체한다.
- 401은 login/refresh endpoint를 제외하고 refresh 후 원 요청 1회 재시도한다.
- public request는 token과 refresh pipeline을 사용하지 않는다.
- `/simulation2` 보호 guard가 기본 login 경로로 이동할 때는 현재의 내부 `pathname + search + hash`를 검증한 뒤 `next`로 보존한다. 외부 origin이거나 login 자체를 가리키는 값은 폐기하고 기본 내부 경로를 사용한다.

### Browser WebSocket transport와 resource event adapter

- Native browser WebSocket은 custom `Authorization` header를 보낼 수 없으므로
  `NEXT_PUBLIC_PFM_API_URL` 또는 fallback base URL의 `http:`/`https:`를 `ws:`/`wss:`로
  바꾸고 PFM API server에 직접 연결한다. Next.js `/api/v1/{path}` HTTP proxy를 통과하지 않는다.
- 현재 access token은 연결 생성 시 `accessToken` query에만 넣는다. 이 credential URL은 로그,
  오류 message/details, browser storage 또는 UI에 남기지 않는다. Refresh token은 WebSocket
  query에 사용하지 않는다.
- `lib/api/websocket.ts`는 text JSON object만 허용한다. 재시도 가능한 비정상 close는 1초부터
  최대 30초의 exponential backoff와 ±20% jitter로 최대 8회 다시 연결한다. 서버의
  `UNAUTHORIZED` error signal 뒤 `1008`로 닫힌 경우에만 공통 HTTP refresh를 한 번 수행하고,
  새 access token으로 한 번만 다시 연결한다. `FORBIDDEN`, `NOT_FOUND`, query/contract 오류와
  `1002|1003|1007|1009|1010|4000`은 즉시 terminal이며 token refresh 대상이 아니다.
  재연결 budget은 정상 message를 받은 연결이 5초 이상 안정적으로 유지된 뒤에만 초기화한다.
  `1000|1001`은 다시 연결하지 않으며 logout/auth-loss와 component cleanup은 즉시 socket과
  대기 timer를 정리한다.
- 공통 resource event는 `type=snapshot|updated|heartbeat|error`, `channel`, `resourceId`,
  양의 `sequence`, ISO `occurredAt`, `data`를 strict runtime parser로 검증한다. 각 연결 generation은
  채널별 최초 `snapshot` 뒤에만 `updated`/heartbeat를 허용하고 sequence가 단조 증가해야 한다.
  재연결 뒤에는 새 generation의 snapshot/sequence를 다시 시작한다.
- HTTP는 제거하지 않는다. 화면 진입의 최초 hydration, 사용자의 명시적 새로고침, visible-focus
  재검증, pagination/content 조회와 WebSocket contract 오류 뒤의 strict recovery에 기존 typed
  HTTP adapter를 사용한다. 정해진 주기 timer로 같은 상태를 반복 조회하지 않는다.

| WebSocket | Query/채널 | 현재 frontend 적용 |
| --- | --- | --- |
| `/api/v1/chat-sessions/{sessionId}/events/ws` | `messages`; optional `pollIntervalSeconds` | `data.items` 전체 message snapshot을 현재 session에 병합하고 pending→terminal에서 관련 session/simulation을 한 번 재검증 |
| `/api/v1/catalogs/events/ws` | `catalogs` | opaque `catalogVersion`의 `updated` 또는 재연결 `snapshot`에서 이전 version과 달라진 경우를 invalidation 신호로 사용해 현재 template/TDB/capabilities HTTP data를 다시 읽음. Version 문자열의 의미나 순서를 해석하지 않음 |
| `/api/v1/simulations/{simulationId}/events/ws` | `jobs`; optional `pollIntervalSeconds` | `data.simulation`, 전체 `jobs`, `outputCounts`, `resultReadyJobIds`를 선택·펼친 소유 Simulation snapshot에 반영. Visualization에서 Result가 없는 Job을 선택해도 구독을 유지하며 새 Result 준비 ID가 보이면 기존 Result 목록 HTTP를 한 번 갱신하고 선택 Job의 최신 Result를 자동 표시 |
| `/api/v1/results/{resultId}/events/ws` | `channels=outputs|derived_outputs`; `fields` 최대 10개, `outputTimesteps` 최대 20개 | `outputs`의 Result/field/선택 field 첫 file page와 `derived_outputs.items`를 검증한다. Active viewer는 output event에서 metadata HTTP를 갱신하고 Dohyen은 실제 timestep lifecycle로 완료/실패를 판정. `pollIntervalSeconds`는 호환 query일 뿐 REST polling을 예약하지 않음 |
| `/api/v1/admin/nodes/monitor/ws` | `nodes` | 최초 count/CPU HTTP query 뒤 통합 `data.count`, `data.cpuUsage` snapshot으로 TanStack Query cache를 교체 |
| `/api/v1/jobs/{jobId}/monitor/ws` | client `subscribe`의 `status|scalars|images|log|outputs|derived_outputs` | Workbench는 `status,outputs`로 실행 상태·시각화 변경을 구독한다. 로그 패널은 `log`를 구독하지 않으며 사용자가 새로고침할 때 REST 로그를 조회한다 |

Job monitor는 공통 resource envelope가 아닌 구독형 protocol이다. Adapter는 open 직후 10초
제한 안에 `{"type":"subscribe","channels":[...]}`를 보내고 `images`를 선택할 때만
`image_fields`를 함께 보낸다. Application-level `{"type":"ping"}`은 같은 payload로 회신한다.
허용 event와 nested DTO를 allowlist로 검증하고 public `jobId`/`simulationId`가 현재 subscription과
일치하지 않으면 적용하지 않는다.

Simulation event WebSocket의 공통 권한 계약은 Simulation 소유자 또는 admin이다. Admin 상세는
초기·수동·visible/focus 복귀 시 HTTP로 Job 목록 `sync=true`와 선택 Job detail/events `sync=false`를
읽고, active 또는 초기 상태의 선택 Simulation은 `pollIntervalSeconds=10`인 WebSocket snapshot으로
Simulation detail, 전체 Job 목록과 선택 Job detail Query cache를 갱신한다. 선택 Job 상태가 바뀌면
persisted events를 HTTP로 한 번 재조회하고 `resultReadyJobIds`가 새로 도착하면 Result 목록을 한 번
재조회한다. Status filter가 적용될 수 있는 Simulation 목록은 직접 덮지 않고 실제 summary 전이에
한 번 재조회한다. Experiment는 현재 page에서 Job 목록이 아직 없거나 active Job이 있는 Simulation만
`pollIntervalSeconds=5`로 구독하고 terminal snapshot 또는 page/unmount에서 연결을 정리한다. 이 값은
서버 WebSocket producer의 Lab 조회 주기이며 browser HTTP polling timer가 아니다. Terminal Result
materialization을 확인하는 제한된 후속 HTTP 수렴은 WebSocket 전환 뒤에도 유지한다. 명시적 새로고침은
실패·종료된 해당 화면의 WebSocket 구독도 새 generation으로 다시 연다.

### Chat session 삭제 adapter

- `lib/api/chatSessions.ts`의 `deleteChatSession`은 `DELETE /api/v1/chat-sessions/{sessionId}`를 호출할 때 `deletionType=soft|hard` query를 항상 명시한다. Upstream 기본값 `hard`에 의존하지 않는다.
- `soft` 응답은 `status=soft_deleted`, 삭제 건수 전부 `0`, `labResultDeletions=[]`다. 세션은 일반 목록·상세·메시지 API에서 제외되지만 하위 DB 레코드와 Lab 파일은 보존된다.
- `hard` 응답은 `status=deleted`이며 실제로 삭제한 하위 resource 건수와 Lab 결과 삭제 목록을 반환한다. 활성 Job 또는 Lab 상태에 따라 `409`, `502`가 발생할 수 있다.
- 삭제 응답에는 제거된 visualization resource의 `deletedVisualizationCount`가 없다. Adapter와
  client cleanup은 이 field를 읽거나 추측하지 않는다.
- Adapter는 요청한 삭제 방식과 응답 `status`가 일치하지 않으면 계약 오류로 처리한다.
- 별도 bulk endpoint는 사용하지 않는다. 다중 삭제 application hook은 선택한 한 삭제 방식을 각 단건 요청에 동일하게 전달하고, 현재 session을 마지막으로 순차 처리하며 자동 retry나 병렬 DELETE를 수행하지 않는다.

### Simulation 목록 상태 필터 adapter

- `lib/api/simulations.ts`의 `listSimulations`는 `GET /api/v1/simulations`에 optional
  `status=draft|ready|queued|running|completed|failed` query를 전달한다. 생략하면 기존 전체 목록
  계약을 유지한다.
- `useSimulationList`는 선택 status를 모든 offset page 요청에 동일하게 적용하고, 응답 item의
  status가 요청값과 다르면 해당 snapshot을 게시하지 않는다. 상태별 응답 순서는 upstream의
  `updatedAt DESC`, `createdAt DESC`를 유지한다.
- 왼쪽 workbench sidebar는 새로고침·새 세션 control 아래에 API enum 순서의 색상 status
  dropdown을 표시한다. 선택한 status 응답의 Simulation ID와 현재 Chat Session page의
  `linkedSimulationId`를 결합해 일치하는 session만 표시하고, status 응답 순서로 정렬한다.
  `all`은 query를 생략하는 UI-only 값이다.
- Status filter 선택은 비영속 UI state이며 Chat Session이나 Simulation을 수정하지 않는다.

### Response decode

- 204 또는 empty body는 `undefined`다.
- 성공 body는 JSON으로 parse한다. Binary는 `downloadBinary`가 별도 처리한다.
- 표준 error envelope는 `ApiError`로 변환한다.
- Controller 진입 전 FastAPI/Pydantic 형식 오류는 애플리케이션 `error` envelope가 아니라
  `{"detail":[...]}`의 `HTTPValidationError`로 온다. `lib/apiClient.ts`는 `loc`, `type`, `msg`를
  보존해 `VALIDATION_ERROR`의 `invalidFields`, `validationErrors`로 변환한다.
- 공통 `VALIDATION_ERROR` 제목은 특정 feature를 가정하지 않고 "요청 입력값을 확인해 주세요"로 표시한다. Job 제출에서는 원본 `sourceField`가 `body.parameters` 또는 그 하위인 검증 오류만 parameter 편집 안내로 분류하고, 그 밖의 422 body 오류는 실행 요청 형식 실패로 표시한다.
- Service 검증 실패는 `error.code="VALIDATION_ERROR"` envelope를 사용한다. 배열형
  `details.validationErrors[]`뿐 아니라 current dictionary 사전 대조가 반환하는 단일
  `details.field`/`details.reason`도 같은 validation field와 error item으로 정규화한다.
- 비표준 오류는 `UNKNOWN_ERROR`와 HTTP status를 사용한다.

### People CMS adapter

`lib/api/cms.ts`의 기존 public/admin helper만 사용하며 People 전용 endpoint를 추가하지 않는다. 전체 upstream status, auth와 error 계약은 [외부 API 서버 명세](../../.codex/ref_docs/specification.md)를 따른다.

- `GET /api/v1/cms/pages/professor`: 단일 profile content를 조회한다.
- `GET /api/v1/cms/pages/emeritus`: `{ profiles: FacultyProfile[] }`를 조회하며 배열 순서를 표시 순서로 보존한다. 공개 명예교수 화면과 관리자 명예교수 form은 교수 field 중 `experience` 경력을 제외한다. API server startup bootstrap이 완료되기 전의 `404 NOT_FOUND`는 `getOptionalCmsPageContent`가 관리자·공개 명예교수 화면에서 `null`로 좁혀 빈 목록으로 표현하며, 그 밖의 인증·network·server 오류는 그대로 전달한다.
- `PATCH /api/v1/admin/cms/pages/{pageKey}`: 관리자가 `professor` 또는 `emeritus`의 전체 content JSON을 저장한다. form은 원본 object의 알 수 없는 field를 보존한다.
- `GET /api/v1/cms/members`: `position="Researcher"`를 canonical 연구원 category로 해석한다.
- `GET /api/v1/cms/alumni`: `degree="Research Professor"`를 연구교수 category로 해석하고 `image_asset_ids[0]`을 선택적 대표 사진으로 사용한다.
- Member/Alumni create/update는 기존 `/api/v1/admin/cms/{resourceName}` helper를 사용한다. Alumni 사진 교체는 `image_asset_ids: [assetId]`, 제거는 `image_asset_ids: []`다.
- `FacultyProfile`의 `name`은 필수이고 `title`, `department`, `profile_image_asset_id`, `contact.phone|email|office`, `research_interests[]`, `education[]`, `experience[]`, `awards_and_honors[]`는 선택이다. 이력 item은 `period`, `description` string을 사용한다. 명예교수 UI는 이 계약에서 `experience[]`를 제외한 field만 표시·편집한다.
- 동적 인물 값은 EN/KO 공용이며 `_ko` request field를 만들지 않는다. 번역은 navigation, category, section, 상태와 관리자 form label에만 적용한다.

### Chat message adapter

- `lib/api/chatSessions.ts`는 `GET /api/v1/chat-sessions/{sessionId}/messages`의 각 message를 `messageId`, `role`, `content`, `status`, `createdAt`과 `images` DTO로 소비한다.
- GET/POST와 messages WebSocket의 완료된 assistant에는 선택적 `simulationDraft` 적용 영수증이 올 수 있다. `simulationId`(string), `status`(기존 Simulation status), `backendAction="UPDATE_DRAFT"`, `draftUpdateAllowed=true`, `requiresUserConfirmation=false`는 API가 실제 canonical 저장 후 기록한 결과이며 LLM 본문에서 추론하지 않는다. 그 밖의 기존 duplicate/existingExperiment/failure 필드는 기존 nullable 계약을 따른다. 누락/null/사용 불가능한 영수증은 채팅 본문을 그대로 표시하되 적용 신호로 소비하지 않는다. 새 API 계약은 기존 message의 필수 필드나 endpoint/status code를 바꾸지 않는다.
- 영수증은 현재 session·Simulation에 맞는 assistant `messageId`로 중복 반영을 막는다. 동일한 값의 재적용도 새 성공 영수증이면 이전 editor draft를 교체한다. 조회 응답과 과거 영수증 재생은 이후의 수동 편집을 지우지 않는다. 재접속/새로고침 보존 기준은 [파라미터 상태](../architecture/llm-parameter-reconciliation.md)를 따른다.
- Canonical `status`는 필수 문자열 enum `pending|completed|failed`다. `pending`은 LLM assistant 응답 처리 중이며, `completed`와 `failed`는 terminal 상태다.
- `POST /api/v1/chat-sessions/{sessionId}/messages`는 message를 `pending`으로 저장한 뒤 `202 Accepted`로 수락하고, Worker 완료는 같은 session의 message event WebSocket으로 관찰한다. 프런트는 POST를 장기 LLM 요청으로 기다리지 않고 30초 수락 timeout만 적용한다.
- Canonical GET/POST message DTO는 위 `status`를 필수로 노출한다. Adapter는 누락, `null`, 빈 문자열과 미지원 enum을 계약 오류로 처리하며 주변 message 배열로 상태를 추론하지 않는다.
- Adapter는 GET message 목록과 POST message 응답에서 `messageId`, `role`, `content`, `createdAt`과 정규화된 `status`를 runtime 검증한다. POST의 `userMessage.role`은 `user`, non-null `assistantMessage.role`은 `assistant`여야 하며 `assistantMessage` field 자체는 반드시 존재하는 `null | message`다. `userMessage.status=pending`이면 아직 응답이 준비되지 않은 상태이므로 `assistantMessage`는 `null`이어야 한다.
- POST의 non-null `assistantMessage.status`는 `completed`여야 한다. 신규 수락 응답에서
  `userMessage.status=pending`이면 `assistantMessage`와 `simulationDraft`가 모두 `null`이어야 하며,
  adapter는 이 불변식을 runtime에서 검증한다.
- Mutable chat session 목록/detail/messages GET은 `cache: no-store`로 요청해 초기 복원·수동/visible-focus 재검증이 브라우저 HTTP cache의 과거 pending snapshot을 재사용하지 않게 한다.
- API DTO로 확인된 user message는 서버 저장이 완료된 것이므로 `status`와 무관하게 UI view model의 `deliveryStatus=sent`로 변환한다. `status=pending`은 별도 `processingStatus=pending`으로 보존해 assistant 응답 대기 문구를 유지한다. 서버 확인 전 optimistic message만 `deliveryStatus=sending`이며 transport 결과를 확인하지 못한 local-only message는 `failed`가 될 수 있다. `createdAt`부터 10분 이상 pending이면 `processingTimedOut=true`로 파생해 stale cleanup용 다음 POST만 허용하되 delivery와 server `status`는 변경하지 않는다.
- `status=completed`인데 다음 user message 전까지 본문 또는 이미지가 있는 assistant message가 없거나 POST 응답의 `assistantMessage`가 `null`/본문·이미지가 모두 비어 있는 경우, 전달 성공 상태는 유지하되 별도 응답 부재 안내를 표시한다. `completed`를 `pending`으로 되돌리거나 assistant가 있다고 추측하지 않는다.
- 모든 message의 server `status`를 UI `processingStatus`로 보존한다. 서버 접수된 user message의 `status=failed`는 메타데이터에 `답변 처리 실패`와 별도의 처리 실패 alert를 표시한다. `deliveryStatus=sent`는 서버 접수 사실로 유지하며, 전송 불확실 상태나 자동 재전송으로 바꾸지 않는다. Pending 요청의 composer 잠금과 terminal 상태의 해제는 기존 operation/hook 경계를 유지한다.
- session 복원과 workbench refresh는 message 목록에 `role=user,status=pending`이 하나라도 있으면 timeout 경과 후에도 assistant 응답 대기 UI를 표시한다. 새 message 전송 잠금에는 timeout 전의 active pending user message만 사용한다.
- 현재 session의 첫 authoritative HTTP message snapshot이 준비되면 message event WebSocket을 연다.
  `snapshot|updated`의 `data.items`는 GET과 같은 전체 목록이므로 기존 server/client identity
  reconciliation을 그대로 적용한다. Pending을 한 번 관찰한 뒤 모든 message가 terminal이면
  session과 linked simulation을 한 번 갱신한다. 복원이 아직 끝나지 않았다면 이
  related-resource refresh는 복원 완료 직후로 넘긴다. 3초 message GET timer는 사용하지 않는다.
- Session detail과 message 목록은 독립적으로 적용한다. 두 요청을 동시에 시작하더라도 message success handler는 detail 요청의 settle을 기다리지 않고 현재 generation/session/mutation revision을 확인한 즉시 화면 snapshot과 pending UI를 게시한다. Detail 요청이 실패해도 성공한 message 목록을 폐기하지 않으며, message mutation revision보다 오래된 복원/refresh snapshot은 게시하지 않는다. Stale transport callback의 확인용 GET도 UI snapshot을 직접 게시하지 않고 현재 restore 이후 fresh refresh로 넘긴다.
- 기존 session에서는 현재 session ID의 첫 fresh message 목록 조회가 성공한 뒤에만 composer를 연다. 이 authoritative baseline이 없으면 과거 동일-content row와 새 전송을 안전하게 구분할 수 없으므로 전송하지 않는다. 생성 직후 비어 있음이 확정된 session은 즉시 baseline이 준비된 것으로 취급하며, 60초 one-shot session marker로 URL hydration 한 번에만 이 사실을 전달한다.
- Message feedback `PUT /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback`은 message identity별 ref single-flight로 호출한다. 같은 message의 연속 LIKE/DISLIKE를 병행하지 않고, session/message가 바뀐 뒤 도착한 응답은 현재 선택 state를 갱신하지 않는다.

### 채팅 원본 이미지 adapter

2026-09-16 제공된 백엔드 명세 기준으로 GET/POST message와 WS `snapshot|updated`의 message에는 `images` 배열이 항상 반환된다. 이미지가 없으면 `[]`이다. 이전 텍스트 응답에서의 생략은 호환 처리를 위해 `[]`로 정규화한다. HTTP와 WS가 `lib/api/chatImages.ts`의 동일 parser를 사용한다. 이미지 단독 assistant도 정상 응답이다. 메시지 전송은 `{content, resultContext?}` 계약을 유지하며 이미지 원본이나 asset URL을 후속 본문에 첨부하지 않는다.

| Field | Type | 필수/nullable | 의미 |
| --- | --- | --- | --- |
| `assetId` | string | 필수, non-null | UUID 원본 자산 식별자 |
| `contentUrl` | string | 필수, non-null | 정확히 `/api/v1/chat-images/{assetId}/content` |
| `mimeType` | string | 필수, non-null | `image/png` |
| `byteSize` | integer | 필수, non-null | 원본 바이트, 1–180,000 |
| `width`, `height` | integer | 필수, non-null | 너비 1–1600, 높이 1–1200 |
| `altText` | string | 필수, non-null | 최대 1,000자 대체 설명; 빈 문자열 허용 |

배열은 최대 4개이며 중복 assetId나 다른 URL은 계약 오류다. DB 저장 경로, storage token, base64 본문은 이 DTO에 없다.

- Method/path: `GET /api/v1/chat-images/{assetId}/content`; path parameter는 UUID, query와 request body는 없다.
- Owner/auth: PFM API의 원본 조회 계약. 기존 `authFetch`의 Bearer·401 refresh를 사용하고 cookie는 `credentials: omit`으로 보내지 않는다.
- URL은 설정된 `NEXT_PUBLIC_PFM_API_URL`(fallback `NEXT_PUBLIC_PFM_API_BASE_URL`)의 origin과 UUID 고정 path로 재구성한다. `contentUrl`을 임의 fetch URL로 사용하지 않으며 redirect를 허용하지 않는다. API origin 설정이 없는 로컬 실행만 기존 same-origin path를 사용한다.
- 브라우저가 원본을 API에서 직접 받아 Vercel 중계 홉을 제거한다. API/Nginx는 실제 FE origin을 CORS에 허용해야 한다. 다른 환경 API를 향하도록 FE 환경변수를 임의 변경하지 않는다.
- 성공 `200`의 `Content-Type`, 존재하는 `Content-Length`, 실제 읽은 바이트가 DTO와 일치해야 한다. 스트림은 선언 크기를 넘기면 중단한다. 연결 응답 한도 30초와 본문까지 포함한 총 45초 deadline을 적용한다.
- 인증·접근·삭제·일시적 장애 등 non-2xx 또는 MIME/크기 오류는 이미지를 표시하지 않고 다시 불러오기 동작을 제공한다. 원격 오류 본문과 토큰은 화면이나 로그에 포함하지 않는다. 이미지 요청의 자동 재시도는 기존 401 토큰 갱신 1회뿐이다.
- 표시·확대·다운로드는 동일 원본 Blob/object URL을 재사용한다. 썸네일·Next 이미지 최적화·재인코딩은 하지 않는다. Desktop/Mobile 모두 로그인 세션별 IndexedDB에 원본을 저장하고 새로고침 후 HEAD 검증으로 복원한다. [저장 정책](../architecture/chat-image-cache.md)을 따른다.
- 캐시는 탭 메모리에서 pending 예약을 포함해 원본 최대 64 MiB/16항목을 유지한다. 비표시 메모리 항목은 용량 필요 시 폐기하며 시간 만료는 없다. 표시 참조가 없어진 미완료 요청은 즉시 취소한다. 캐시가 표시 중인 이미지로 가득 차면 추가 요청을 거절하고 수동 재시도를 제공한다.
- 로그인 교체/로그아웃으로 auth epoch가 바뀌거나 session 삭제가 성공하면 진행 중 요청을 취소하고 object URL을 폐기한다. 늦게 완료한 요청은 epoch·cache entry·삭제 상태 검증을 통과해야 표시된다.

- `HEAD /api/v1/chat-images/{assetId}/content`도 같은 Bearer 인증과 path를 사용하며 query/body는 없다. GET과 같은 헤더와 원본 Content-Length를 반환하고 본문은 비어 있다. 캐시 원본 재사용 시 접근 권한을 확인한다.
- GET/HEAD 상태: 200 성공, 401 인증 실패, 403 계정·이메일 정책 거절, 404 `IMAGE_NOT_FOUND`(자산 없음/다른 소유자/삭제된 세션), 503 `IMAGE_UNAVAILABLE`(무결성·저장소 준비 실패). HEAD 오류에는 JSON 본문이 없다.
- GET 성공은 PNG 바이너리이며 `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, inline PNG filename을 반환한다. 인증 transport가 `X-New-Access-Token` 갱신을 처리한다. Range/304를 사용하지 않는다.
- 결과 분석 응답은 현재 Markdown과 `images=[]`, `simulationDraft=null`이다. 과학 계산 채팅의 이미지 응답과 구분한다. 사용자 이미지 업로드는 추가하지 않는다.

### Job submit, Simulation event와 Job monitor adapter

- `submitSimulationJob`은 수동 제출에서 `POST /api/v1/simulations/{simulationId}/jobs`로
  trim한 required `title`을 전송한다. 자동 실행은 `?autoSubmit=true`를 명시하고
  `title`을 body에서 완전히 생략해 canonical parameter를 사용한 Job 제목 생성을
  서버에 위임한다. 두 모드 모두 optional nullable `description`, optional `mpiNodes`,
  optional nullable `tdbFile`만 추가로 직렬화하며 visualization session용 호환 필드를 넣지 않는다.
- 같은 Simulation에 `submitted|pending|running` Job이 있어도 새 Job 제출을 차단하지 않는다.
  각 POST의 동기 single-flight lock과 제출 준비 snapshot의 CAS만 중복/경쟁 경계다. 기존 active
  Job 존재 여부를 client preflight 오류로 만들거나 backend `409` 사유로 추측하지 않는다.
- Job create의 `409`는 canonical parameter/prepared snapshot precondition 실패로 처리한다.
  Simulation detail, canonical parameter와 전체 Job snapshot을 다시 읽어 baseline을 재구성하되
  기존 active Job이 원인이라고 귀속하지 않고 POST를 자동 반복하지 않는다.
- 자동 제목 단계의 `LLM_JOB_TITLE_GENERATION_FAILED`(502)와
  `LLM_JOB_TITLE_UNAVAILABLE`(503)은 로컬 Job attempt·Lab create 이전 실패다. 따라서 이 두
  code는 create 결과 불확실 대상에서 제외하고, uncertain marker·GET reconciliation·자동
  POST retry를 시작하지 않으며 사용자의 명시적인 재실행을 기다린다.
- create 성공 응답은 새 Job identity/status와 그 Job의 monitor만 시작한다. 부모 Simulation에
  `queued`를 client에서 합성하지 않으며, 부모는 Simulation event/detail의 전체 자식 aggregate인
  `running` 또는 `isExecutable` 기반 `ready|draft`가 도착할 때만 갱신한다.
- `useSimulationJobResults`는 최초/manual HTTP 목록 뒤
  `/simulations/{simulationId}/events/ws`의 전체 `jobs` snapshot을 canonical read model로 사용한다.
  복수 active Job을 모두 보존하고 화면에서 선택한 Job만 별도 monitor 대상으로 삼는다.
- `useJobMonitorSession`은 `/jobs/{jobId}/monitor/ws`를 `sync=true`,
  `channels=[status,outputs]`로 구독한다. 연결 open과 `status|outputs_snapshot|output_changed` 신호마다
  `GET /jobs/{jobId}/events?sync=true` → `GET /jobs/{jobId}?sync=false`를 한 번 순차 실행해
  canonical Job/event DTO를 갱신한다. 정해진 3초 interval은 사용하지 않는다.
- 같은 generation에서 event-driven HTTP refresh가 진행 중이면 다음 신호를 trailing refresh 한 번으로
  합친다. 적용 직전에 현재 Job/Simulation identity와 generation을 확인하고 교체된 monitor의 응답은
  폐기한다.
- `completed|failed|cancelled`를 확인하면 Result domain, 부모 Simulation과 exact Job 목록을
  순서대로 수렴시킨다. Result materialization처럼 여러 HTTP resource가 원자적이지 않은 terminal
  recovery만 3초부터 최대 30초 backoff, 최대 8회 또는 180초로 제한한다. 이 recovery는 active
  status polling의 대체물이 아니다.
- Job status는 Job detail/Simulation event의 canonical `JobStatus`가 authoritative하다. 부모
  Simulation status는 최신 Job 하나의 상태가 아니라 모든 자식 중 `running` 존재 여부의 aggregate이며,
  없으면 `isExecutable`에 따라 `ready|draft`다. Result의 실행 종료는 `Result.status`가 아니라
  `summary.jobStatus`, 부모 표시는 aggregate `summary.simulationStatus`를 사용한다.
- HTTP `401`은 공통 single-flight refresh를 사용한다. WebSocket은 서버 `UNAUTHORIZED` error 뒤
  `1008`로 닫힌 경우에만 transport adapter가 그 refresh를 한 번 수행한 뒤 새 access token으로 재연결한다. 사용자 abort, monitor 교체와 auth-loss는
  socket 및 HTTP recovery를 함께 정리한다.

### Historical Job solver input adapter

`lib/api/jobs.ts`의 `getHistoricalJobInputFile`은 보호된
`GET /api/v1/jobs/{jobId}/input`을 호출해 해당 Job이 실제 Lab 실행에 사용한
UTF-8 `AA_PFM_input.TXT` 원문을 읽는다. 전체 upstream field/status/error 계약은
[외부 API 서버 명세](../../.codex/ref_docs/specification.md)의 해당 절을 따른다.

- 응답은 `jobId`, Job `title`, nullable `description`, `filename`, `content`,
  `contentEncoding="utf-8"`, `mediaType="text/plain"`, `sizeBytes`를 가진다.
- 이 원문은 Job detail의 `inputFile`과 의미가 다르다. Job detail의 필드는 제출 당시
  `lab-simulation-request.json` outbound snapshot이므로 Result 및 관리자 실행 파라미터 UI에 사용하지 않는다. 관리자 Job 상세도 공용 `JobInputPreview`를 통해 실제 저장 TXT를 읽는다.
- 실행 탭의 독립 `AA_PFM_Input Preview` section은 Job selector의 `selectedJobId`만 adapter에 전달한다. Result가 없어도 조회한다. Lab 사용자 ID나 Lab Job ID,
  내부 경로를 browser에서 조립하거나 전송하지 않는다.
- 현재 화면의 신규 제출은 해당 시도의 201과 동일 Job의 비어 있지 않은 `labJobId`를 확인한 뒤 입력 조회를 시작한다. 기존 Job은 현재 WS 또는 최신 `GET /jobs/{jobId}?sync=false`를 사용한다. `labJobId`는 시작 조건이며 URL에는 공개 Job ID만 사용한다. `failed`·`cancelled`·`completed`라도 식별자가 있으면 조회한다.
- API DTO→읽기 전용 모델 변환과 자동 복구는 `jobInputPreviewRequest`가 소유한다. 선택 변경·접기·panel/drawer 닫기·탭 비활성·인증 교체 시 해당 소비자를 해제하고 마지막 소비자가 없어지면 abort한다. 계정·Job·저장 파일 종류가 같은 활성 소비자는 단일 요청을 공유한다.
- Adapter는 응답 Job ID, 필수 원문/metadata 타입, UTF-8/plain-text 계약을 검사하며 불일치는 `502 INVALID_HISTORICAL_INPUT_RESPONSE`다. 입력·상세 조회는 `cache: no-store`를 사용한다. 한 미리보기의 자동 준비·복구 한도는 진행 중 요청을 포함해 30초이며 각 요청에 남은 시간을 적용한다. 상세 재조회는 1·2·4·8·8초 간격의 최대 5회다. 이벤트·상세 성공·반복 409는 예산을 초기화하지 않는다. 이 값은 클라이언트 정책이며 서버의 준비 시간 보장이 아니다.
- 식별자가 없으면 준비 안내를 표시한다. 식별자 없는 종료 Job과 한도 소진은 자동 대기를 중단하고 수동 `다시 확인`을 제공한다. 이 action은 조회만 새로 시작한다. 생성 응답이 불확실한 경우 기존 Job 목록 확인 흐름을 유지하며 생성 POST를 자동 재전송하지 않는다.
- 오류는 HTTP 상태와 `error.code`를 함께 비교한다. `409 LAB_JOB_ID_REQUIRED`만 준비 대기로 복구한다. 다른 409는 충돌, `404 HISTORICAL_INPUT_NOT_FOUND`는 파일 없음, `404 NOT_FOUND`는 Job 없음으로 구분한다. 401은 공통 인증 복구 후 실패 시 중단하고 403·Job 없음은 자동/수동 재시도를 중단한다. 502·503·네트워크 오류는 수동 재조회만 제공하며 화면 전환 취소는 오류로 표시하지 않는다.
- 원문은 inline/전체 화면 modal과 명시적 TXT 다운로드에만 사용한다. 활성 소비자가 있는 동안 메모리에 유지하고 로그·Zustand·browser storage에 저장하지 않는다. 현재 파라미터 API의 `preview`와 저장 파일 API의 `content`를 섞지 않는다.
- 구현 근거와 검증은 [입력 미리보기 경합 수정 기록](../architecture/job-input-preview-race.md)을 참조한다.

### Historical Job parameter payload adapter

`lib/api/jobs.ts`의 `getHistoricalJobInputPayload`는 보호된
`GET /api/v1/jobs/{jobId}/input-payload`를 `cache: no-store`로 호출해 해당 Job의 저장 solver input을
current parameter dictionary identity로 변환한 payload를 읽는다. 전체 upstream field/status/error 계약은
[외부 API 서버 명세](../../.codex/ref_docs/specification.md)의 해당 절을 따른다.

- 응답은 `jobId`, `title`, nullable `description`, `inputTemplate`, `alloyType`, `dictionaryVersion`,
  nullable `inputTemplateVersion`, `tdbFile`, `parameterCount`, `requestPayload`, `unmappedInputNames`를 가진다.
- `requestPayload`는 nullable `simulationName`, case/alloy/version/TDB, `parameterDictionaryVersion`, ordered
  `parameters[]`, 빈 `mpiNodes`를 가진다. 각 parameter는 canonical `inputName`, required exact
  `actualInputName`, nullable `parameterLabel`, exact `string|null` value다.
- Adapter는 요청 Job ID, exact root/nested field, 64자리 dictionary version, 최상위와 request payload의
  case/alloy/TDB/version 일치, 배열 길이, 중복 없는 canonical identity, runtime spelling과 nullable 값을
  검증한다. 불일치는 `502 INVALID_HISTORICAL_INPUT_RESPONSE`로 거부한다.
- 데스크톱 Job hover는 이 DTO를 읽기 전용 view model로 변환해 non-null 실제 값만 표시한다. null은
  current dictionary에 존재하지만 해당 historical input에서 활성 값이 아닌 identity이므로 목록에서 제외하고
  전체 `parameterCount`와 설정 값 개수를 함께 표시한다. `unmappedInputNames`는 별도 경고 정보로 보존한다.
- Hover 종료·선택·fullscreen·인증 변경은 요청을 취소하고 late completion을 폐기한다. 응답을
  browser storage나 공유 cache에 저장하지 않는다. 모바일은 hover 요청을 시작하지 않는다.

### Lab parameter dictionary와 수동 parameter adapter

`lib/api/simulations.ts`의 수동 parameter 연동은 API 서버의
`lab_parameter_dictionary_v2` 공개 저장 계약을 사용한다.

- 사전 GET, 입력 템플릿 목록 GET과 상세 GET(`simulationId` 조회 포함)은 `cache: no-store`를 사용한다. 최신 응답의 항목 순서·identity·runtime 철자·버전·string/null 값을 편집 draft와 미리보기로 전달한다. API는 핵생성·출력 주기의 고정 기본값 profile을 적용하지 않는다. FE도 상을 추가할 때 `NPERIOD_PHn=null`을 `1000`으로 바꾸지 않는다. Desktop·Mobile은 같은 adapter와 mapper를 사용한다.

- `GET /api/v1/simulation-parameter-dictionary`는 `sourceFile`, `schemaVersion`,
  생성기/runtime metadata, ordered `parameters[]`, `arrayGroups`, `unresolvedLabels`,
  `summary.parameter_count`와 PUT용 `requestPayload`를 반환한다. Dictionary definition의
  `actualInputName`과 copy-ready `requestPayload.parameters[]`의 `actualInputName`은 모두 필수
  non-null exact runtime 문자열이다. `parameterLabel`은 key가 필수이며 값만 nullable이다.
- API DTO의 유일한 parameter identity는 대문자 `inputName`이다.
  nullable `parameterLabel`은 표시 metadata이며 identity 비교에 사용하지 않는다.
- `actualInputName`은 identity나 React key가 아니라 current dictionary가 제공하는 exact
  Lab runtime 철자다. 저장 snapshot, raw input 변환, preview, PUT과 Job input payload에서
  변형 없이 보존한다.
- Dictionary definition과 copy-ready payload, template 상세, input payload 변환, input preview, simulation parameter PUT과
  historical input payload의 parameter item은 모두 exact
  `{ inputName, actualInputName, parameterLabel, value }`를 사용한다. Simulation detail의
  저장 parameter item은 읽기 호환을 위해 `actualInputName`을 생략할 수 있으며 required
  `generationStatus`를 추가한 `{ inputName, actualInputName?, parameterLabel, value,
  generationStatus, diagnostic? }` 형태다.
- 2026-10-26 제공된 로컬 `alsi_dendritic` preview/create 예시는 502개 canonical identity와
  nullable `parameterLabel`을 포함한다. 이는 template 상세의 공식 기본값이나 운영 Lab 배포
  확인이 아니며, 프런트엔드는 대상 API의 live dictionary/template 응답에서 항목 수·버전·값을
  읽어 그대로 사용한다. `PH2`, `TEMGRADX`, 출력 주기 등의 값을 자체 기본값으로 덮어쓰지 않는다.
- 신규 PUT의 `inputName`은 `^[A-Z_][A-Z0-9_]*$`, `actualInputName`은
  `^[A-Za-z_][A-Za-z0-9_]*$`이며 둘은 대소문자를 무시하면 같아야 한다. Exact runtime 철자는
  PUT 시점 current dictionary와도 일치해야 하고, `parameterLabel`은 identity가 아닌 표시
  metadata라서 성공 응답에서 server가 current label로 다시 결정할 수 있다.
- 과거 GET snapshot에서 `actualInputName`이 빠진 경우는 읽기 호환으로만 허용한다. 신규 PUT
  전에 current dictionary 응답으로 보강하며 `inputName`, label 또는 대문자화로 생성하지 않는다.
- `PUT /api/v1/simulations/{simulationId}/parameters`의 top-level과 item은 strict/exact shape다.
  DTO 누락·타입·pattern 오류의 `422`는 FastAPI `detail[].loc`이
  `body.parameters.{index}.actualInputName` 같은 위치를 가리킨다. DTO 통과 후 stale dictionary,
  unknown identity 또는 current exact 철자 불일치는 application `VALIDATION_ERROR`의
  `details.field`/`details.reason`으로 오며 공통 error adapter가 같은 field 오류로 승격한다.
- Simulation detail의 `generationStatus`는
  `REVIEW_REQUIRED|AI_GENERATED|UNCHANGED|USER_CREATED` 중 하나다. 신규 optional `diagnostic`은
  `{ status, source, reasonCode, message }`이며 네 필드 모두 non-null 문자열이다.
  `status`는 `SET|REQUIRED_MISSING|REVIEW_REQUIRED|INVALID|INACTIVE|OPTIONAL_UNSET|UNKNOWN`,
  `source`는 `USER|AI|REFERENCE|THERMODYNAMIC|UNKNOWN`이다. `reasonCode`는 1..128자,
  `message`는 1..1000자다. 상태와 출처는 `generationStatus`와 독립적이며 `SET`은
  값 설정만 의미하고 실행 검증 완료를 보증하지 않는다. Simulation detail과 Simulation
  WebSocket의 parameter item에 동일한 응답 metadata를 사용한다.
- `lib/api/parameterDiagnostics.ts`가 이 응답 전용 metadata를 검증한다. Metadata가 없거나
  해석되지 않아도 기존 canonical 값은 표시한다. 잘못된 metadata는 `UNKNOWN`으로 취급하고
  null이라는 이유만으로 누락·LLM 실패를 추측하지 않는다. Diagnostic이 없을 때만 기존
  `AI_GENERATED|REVIEW_REQUIRED` 중 값이 있는 항목을 검토 대상으로 유지한다.
- `diagnostic`과 `generationStatus`는 editable value draft, 수동 PUT, 입력 미리보기,
  파일 변환 요청에 복사하지 않는다. Worker/API의 `parameterDiagnostics.v1` 응답 기능 협상은
  서비스 내부 계약이며 프런트엔드는 capability를 전송하지 않는다.
- 편집 UI는 DTO를 직접 사용하지 않고 adapter에서 별도 view model로 변환한다.
  반복 표시용 이름과 순번은 nullable label, 알려진 indexed Lab identity family,
  응답 순서로 파생한다. API identity는 계속 `inputName`만 사용한다.
- Parameters UI의 12개 카테고리는 label/순서만 가진 `Map`이며 고정 field inventory를
  보유하지 않는다. 매 응답의 ordered `parameters[]` 전체를 canonical `inputName` family와
  nullable label fallback으로 새 category Map에 삽입한다. 비어 있지 않은 category는 Map
  순서의 좌측 2열 하위 tablist를 구성하고 선택한 category의 입력만 표시한다. Compact 화면에서는
  tablist를 본문 위의 가로 스크롤 형태로 전환한다. 추가·삭제된
  항목은 다음 응답에서 자동 반영하고 알려지지 않은 family도 미분류 그룹에 보존해 렌더링한다.
- Current dictionary에서 label이 nullable인 family는 canonical `inputName` 의미로 분류한다.
  `ANTITRAPPING_PH*`는 Phase-Field, `MAX_DRVF_PH*`·`[IJK]NUCL*`·
  `TERMINATION_MATRIX_FRACTION`은 Nucleation, `THETA*_[XYZ]*`는 Grains,
  `[IJK]M`은 Domain & Grid, `MSTEP_MAX`는 Process Conditions, EBSD/RAW/PPM
  output control은 Output Configuration에 둔다. 이 규칙은 API field inventory나 PUT
  identity를 복제하지 않으며, 여전히 알 수 없는 새 family만 미분류에 남긴다.
- 확장된 identity의 `PHASE_TYPE_PH*`·`VAPOR_*`는 Phases,
  `NUCL_*`는 Nucleation, `HEAT_*`·`THERMAL_*`는 Process Conditions,
  `SIGMA_PH*_PH*`·`MOBILITY_PH*_PH*`는 Phase-Field Parameters에 분류한다.
  Desktop·Mobile은 같은 응답 기반 category/view model을 사용한다.
- 사용자 표시 이름은 API의 non-null `parameterLabel`을 우선하고, label이 없으면 별도의
  canonical `inputName -> friendly name` Map과 indexed family 규칙을 사용한다. 이 Map은
  표시 전용이며 API identity, field inventory, PUT payload에는 사용하지 않는다.
- Parameters 입력 UI는 사용자 표시 이름을 label로 유지하면서 각 입력 바로 아래에 canonical
  DTO `inputName`을 작은 보조 텍스트로 노출한다. 반복 parameter를 하나의 입력으로 합치면
  포함된 `inputName` 전체를 API 응답 순서대로 표시하며 identity나 전송 payload는 변경하지 않는다.
- Parameters 저장 owner는 render state와 독립적인 in-flight token을 PUT dispatch 전에 확보해 동일 화면의 빠른 반복 입력이 두 번의 저장 요청을 만들지 못하게 한다. 완료 callback은 자신의 token이 여전히 현재 operation일 때만 lock을 해제한다.
- Parameters 입력·파일 가져오기·PyCalphad 재계산·저장은 해당 Simulation의 Job 상태와 관계없이
  허용한다. `submitted|pending|running`을 포함한 기존 Job은 생성 시점의 immutable parameter
  snapshot을 계속 사용하며, PUT은 이후 Job이 사용할 Simulation의 canonical parameter만 교체한다.
  PUT의 `409`는 canonical/snapshot precondition 실패로만 처리해 현재 Simulation과 canonical
  parameter를 다시 읽고 사용자 draft를 조정할 기회를 제공한다. 기존 active Job의 존재나 status를
  충돌 원인 또는 편집 잠금 조건으로 사용하지 않는다.

#### AI 생성 parameter 검토 완료

- Method/URL: `PUT /api/v1/simulations/{simulationId}/parameters/review-confirmation`
- 인증: PFM access token이 필요하며 소유 Simulation에만 접근한다.
- Path: `simulationId`는 대상 Simulation UUID다. Query는 없다.
- JSON Body: `{ "inputNames": ["AB1", "AB2"] }`. 필수 non-null 문자열 배열이며 최소 1개다.
  각 identity는 서버 응답의 exact uppercase canonical `^[A-Z_][A-Z0-9_]*$`를 변환 없이 사용한다.
  중복은 최초 순서대로 제거하고 미정의 본문 필드는 보내지 않는다. 개별 확인도 길이 1 배열을 전송한다.
- 성공: `200`과 전체 `SimulationResponseDto`를 반환한다. Diagnostic이 없는 기존 대상이 `AI_GENERATED` 또는
  `REVIEW_REQUIRED`이면 `USER_CREATED`로 전환하며, 이미 `USER_CREATED`이면 쓰기 없이 같은
  성공 응답을 반환한다. Parameter 값, Simulation status, 실행 가능 여부는 이 동작으로
  변경하지 않는다.
- 신규 diagnostic이 있는 항목은 값이 채워진 `REVIEW_REQUIRED`일 때 기존 `generationStatus`와
  독립적으로 확인할 수 있다. 확인 후 `diagnostic.status=SET`, `reasonCode=USER_CONFIRMED`가
  되며 `source`는 보존한다. 확인 자체로 실행 가능 여부를 높이지 않는다.
- 원자성: 모든 대상 검증 후 한 번에 반영한다. 하나라도 없으면 `404 SIMULATION_PARAMETER_NOT_FOUND`,
  legacy `UNCHANGED`이거나 값이 없거나 `REQUIRED_MISSING|INVALID`이면
  `409 PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED`로 전체 실패하며 부분 성공을 적용하지 않는다.
  동시 snapshot 변경은 `409 CONFLICT`다. 요청 대상 중 이미 `USER_CREATED`인 항목은 건너뛴다.
  모든 항목이 이미 완료라면 updatedAt도 유지한다. 실제 전환 시 updatedAt을 갱신하고,
  final snapshot의 legacy 생성 상태는 같은 identity의 비어 있지 않은 exact value가 일치할 때만 갱신한다.
  final 진단은 final 자체 문맥에 유효한 REVIEW_REQUIRED이고 전체 과학 문맥 SHA-256이
  확인한 current와 일치할 때만 함께 확인한다. 대상 값만 같고 다른 값·dictionary/template/TDB가
  다르면 final 진단은 보존한다.
- UI: 개별, 전체, 섹션 컨펌 모두 같은 adapter를 호출한다. 전체는 current 서버 검토 대상 전체,
  섹션은 현재 분류에 속한 검토 대상 전체(조건부 비노출 항목 포함)를 사용한다.
  신규 diagnostic은 값이 있는 `REVIEW_REQUIRED`만, legacy는 값이 있는
  `AI_GENERATED|REVIEW_REQUIRED`만 대상으로 한다. 빈 대상·처리 중·미저장 편집이 있을 때
  확인 요청을 비활성화하며 값 편집과 저장은 계속 허용한다.
- 프런트엔드 반영: 성공 응답의 Simulation parameter snapshot을 현재 workflow의 authoritative
  metadata로 교체한다. 사용자가 아직 저장하지 않은 editable value draft는 덮어쓰지 않는다.
- 오류: `401`, `403`, `404`, `422`, `502`, `503`은 공통 error envelope로 정규화한다.
  확인 조건을 충족하지 않은 대상은 `409 PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED`로 처리하며 성공으로
  추정하지 않는다. 공통 오류 adapter는 `EMAIL_VERIFICATION_REQUIRED`를 permission,
  `SIMULATION_PARAMETER_NOT_FOUND`를 not-found,
  `PARAMETER_REVIEW_CONFIRMATION_NOT_ALLOWED`를 conflict category로 명시적으로 분류한다.
- 본문 형식 오류는 FastAPI `detail[]` 형식의 `422`이며 loc은 `body.inputNames` 및 항목 index다.
  오류 details의 inputName은 실패한 exact identity이며 상태 오류는 generationStatus도 포함한다.
  확인 자체는 Worker/LLM/Lab 작업을 호출하지 않지만 선행 lazy migration은 외부 조회와
  `422 VALIDATION_ERROR|LEGACY_PARAMETER_MIGRATION_FAILED`, `502 UPSTREAM_LAB_ERROR|UPSTREAM_LAB_CONTRACT_ERROR`,
  `503 LAB_PARAMETER_DICTIONARY_UNAVAILABLE`를 발생시킬 수 있다.

### AA_PFM_input.txt 변환 adapter

Desktop·Mobile 입력 파일 업로드는 임의 파일명·확장자를 허용한다. `AA_PFM_input.txt`는 입력 문서 형식을 가리키며 업로드 파일명 제약이 아니다. 프런트엔드는 UTF-8 디코딩 후 기존 adapter에 본문만 전달한다. 원래 파일명은 가져오기 결과 안내에만 사용하며 API에 보내지 않는다. 서버의 입력 내용·파라미터 검증 계약은 유지한다.

`lib/api/simulations.ts`의 `convertSimulationInputPayload`는 보호된 upstream
`POST /api/v1/simulation-input-payloads`에 UTF-8 파일 전체 원문을
`{ "content": string }`으로 전송한다. 전체 upstream field/status/error 계약은
[외부 API 서버 명세](../../.codex/ref_docs/specification.md)의 해당 절을 따른다.

- 성공 응답의 `requestPayload.parameterDictionaryVersion`과 ordered
  `parameters[]`를 수동 파라미터 draft로 변환한다.
- 각 item의 `inputName`, required `actualInputName`, nullable `parameterLabel`과
  exact `string|null` value를 응답에서 직접 보존한다. Runtime 철자를 template/dictionary,
  canonical identity 또는 label에서 재생성하지 않는다.
- Adapter는 root/nested exact field, 두 dictionary version 일치, positive count와 배열 길이,
  중복 없는 canonical identity, `actualInputName` 형식과 case-insensitive identity 일치를
  runtime에서 검증한다. 이미 불러온 selected template 또는 live dictionary와 version, 순서,
  `inputName`, exact `actualInputName`이 다르면 값을 합치지 않고 import를 중단한다.
- `parameters[].value`의 exact runtime literal과 `null`을 그대로 보존한다.
- `unmappedInputNames`는 사용자 확인 정보이며 parameter key로 전송하지 않는다.
- 파일만으로 input template, alloy family, TDB 또는 MPI 값을 추정하지 않는다.
- 원본 `content`는 API 요청 후 browser storage, workflow state 또는 로그에 저장하지 않는다.
- `401`, `422`, `502`, `503`과 upstream error envelope는 공통 `ApiError`로 정규화한다.

### AA_PFM_input.TXT 미리보기 adapter

`lib/api/simulations.ts`의 `previewSimulationInput`은 보호된 upstream
`POST /api/v1/simulation-input-previews`에 저장된 canonical parameter snapshot과
현재 실행 옵션을 전송하고 `{ "preview": string }`의 UTF-8 `AA_PFM_input.TXT`
원문을 받는다. 전체 upstream field/status/error 계약은
[외부 API 서버 명세](../../.codex/ref_docs/specification.md)의 해당 절을 따른다.

- 저장된 입력의 request에는 선택적 nullable `simulationId`(string, 1~64자)를 포함한다.
  서버는 소유권과 저장된 canonical identity·값을 대조한 뒤 저장된 실행 버전으로 렌더링한다.
  브라우저가 실행 버전 ID를 만들거나 전달하지 않는다. 이 필드가 없는 독립 미리보기는
  기존 최신 카탈로그 계약을 사용한다.
- request는 `simulationName`, `alloyType`, `inputTemplate`, nullable
  `inputTemplateVersion`, nullable `tdbFile`, `parameterDictionaryVersion`, ordered
  `parameters[]`, `mpiNodes[]`를 명시한다.
- `parameters[].inputName`, required exact `actualInputName`, nullable `parameterLabel`,
  값과 순서를 canonical snapshot 그대로 보존한다. 단, `TDB_FILE` 항목이 있으면
  `value`를 최상위 `tdbFile`과 같은 파일명의 `"./db/<tdbFile>"` 런타임 문자열로 보낸다.
  이 큰따옴표는 JSON 문자열 구분자와 별개로 `value` 안에 포함된다.
- 수동 Parameters 화면은 저장된 parameter와 현재 TDB 선택으로 미리보기를 만든다.
  최상위 `tdbFile`은 선택값, 저장된 실행 준비·parameter 값 또는 템플릿 기본값에서 결정한다.
  저장된 계약을 조회할 때는 `GET /api/v1/simulation-input-templates/{template}?simulationId=...`로
  해당 입력에 연결된 상세를 받는다. query는 선택적 nullable string(1~64자)이며 서버가 소유권을
  검사하고, 저장 pin이 있으면 같은 버전의 사전·템플릿을 반환한다. pin이나 query가 없으면
  기존 최신 카탈로그 조회다. 다른 소유자의 ID나 저장된 case와 다른 slug는 오류이며 최신으로 대체하지 않는다.
  family, dictionary/template version 및 ordered identity 전체를 먼저 대조한다. 템플릿 version이
  `null`이면 optional precondition을 적용하지 않는다. 다른 계약이면 요청을 중단하며 버전을 덮어쓰지 않는다.
  새 case 선택·파일 가져오기는 최신 카탈로그를 사용하고, 값만 편집하는 경우 저장된 계약을 유지한다.
  `LATENT_HEAR_FACTOR`가 non-null이면 자동 미리보기와 실행 전 검증을 중단하고
  `LATENT_HEAT_FACTOR` 확인을 안내한다. 해당 literal은 자동 교정하지 않는다.
  자동 실행은 MPI node를 빈 배열로 보내 Lab 자동 배정을 유지하고, 수동 MPI 실행은 전용
  dialog에서 사용자가 확정한 node/slot을 현재 TDB와 함께 포함해 다시 렌더링한다.
- 성공 응답의 `preview`는 JSON으로 재해석하지 않고 text preview와
  `AA_PFM_input.TXT` 다운로드 원문으로 사용한다.
- 이 요청은 읽기 전용이며 Job, staging directory 또는 server file을 생성하지 않는다.
- 서버는 저장 snapshot과 요청이 다르거나 렌더링 도중 저장값이 바뀌면 결과를 반환하지 않는다.
  `403` 소유권 오류와 `409` snapshot 충돌은 기존 `ApiError` 경계로 표시하고 재실행하지 않는다.
- 편집 시작 또는 TDB 변경 시 이전 원문을 폐기하며, 렌더링 결과만 recent generated
  file로 저장할 수 있다. request/response 원문을 로그에 남기지 않는다.
- `401`, `422`, `502`, `503`과 upstream error envelope는 공통 `ApiError`로 정규화한다.
- 기존 `GET /simulations/{simulationId}/input-preview`의
  `lab-simulation-request.json`은 내부 outbound snapshot 계약이며 Parameters 및 관리자
  미리보기에 표시하지 않는다. 관리자 현재 설정은 Markdown 프로필, 기존 Job 입력은 저장 TXT로 표시한다.

### Result direct VTK adapter

`/simulation2`와 Admin 결과 화면은 server viewer session/readiness 없이 `lib/api/results.ts`의 보호된
Result HTTP API와 browser vtk.js를 사용한다. 전체 upstream field/status/error 계약은
[외부 API 서버 명세](../../.codex/ref_docs/specification.md)를 따른다.

- 공유 `GET /api/v1/simulations/{simulationId}/results` snapshot에서 선택 Job과 같은
  `jobId`의 Result를 찾고, `GET /api/v1/results/{resultId}`의 `summary.fields`와
  `summary.fieldSummaries`를 field 후보로 사용한다. Result `status=completed`는 일부 artifact가
  존재한다는 뜻일 수 있으므로 실행 종료 판단에는 canonical Job status 또는
  `summary.jobStatus`를 사용한다.
- `/simulation2`의 최초/일반 Result 목록 조회와 탭 진입은 `?sync=false`로 저장 snapshot을 읽는다.
  목록이 비어 있으면 기존 `sync=true` 발견 조회를 한 번 수행한다. 빈 저장 목록만으로 출력 없음으로 판정하지 않는다.
  선택 Job의 저장 Result가 있으면 재사용한다. 저장 Result가 없는 Job 선택·변경 후 갱신과 output-ready 이벤트는 기존 최신 동기화 경로를 유지한다. 저장 조회가 이 경로의 응답을 대신하지 않는다.
  상세도 `?sync=false`로 읽어 Lab 상태·로그 동기화를 첫 렌더의 선행 조건에서 제외한다.
  Adapter 옵션 생략은 기존 default sync 동작이며 Admin 등 다른 호출자는 유지한다.
  오류 시 기존 snapshot을 보존하고 선택 generation이 바뀐 뒤 도착한 응답은 게시하지 않는다.
- 선택 field의 `GET .../timesteps`는 `{ total_timesteps }` 개수만 반환한다. 실제 불연속
  timestep label은 `GET .../files`의 `items[].timestep`에서 수집하며 `0..total_timesteps-1`로 합성하지 않는다.
  확인된 초기 timestep이나 첫 page의 실제 label로 전체 catalog 완료 전에 content를 요청한다.
  전체 목록 확정과 삭제 판정은 별도로 완료한다. 현재 files API의 첫 page도 서버 내부 Lab 전체 순회 후
  반환되므로 서버 비용이 제거된 것은 아니다. [측정과 잔여 계약](../architecture/visualization-early-load.md).
- 선택 label의 `GET .../timesteps/{timestep}/content` manifest를 읽고, 정확히 64자
  lowercase SHA-256인 `content_version`, 64 KiB 이상 `chunk_size_bytes`, 최대 16,384개
  `files`를 검증한 뒤 같은 version으로 1-based chunk를 요청한다. Chunk의 content type, byte range,
  content version, 번호와 총 개수를 검증한 뒤 root PVTR과 VTR piece를 browser에서 복원한다. Chunk worker는 한 snapshot당 동시 HTTP 요청을 최대 8개로 제한하고 번호 순서의 byte range로만 stream을 확정한다.
- owning Job이 `submitted|pending|running`이면
  `/results/{resultId}/events/ws?channels=outputs&fields={fieldName}`를 구독한다. 최초 HTTP metadata
  hydration 뒤 `snapshot|updated` 신호가 올 때만 field/file/timestep HTTP adapter를 fresh read한다.
  Visible focus와 사용자의 명시적 새로고침도 한 번의 HTTP read를 수행하지만 10초 interval은 없다.
  Active Job의 일시적 empty/404는 출력 완료로 단정하지 않는다.
- Manifest/chunk는 한 content 작업당 추가 2회 retry 예산을 공유한다. 2초·4초에 jitter를 더하고 실제 Retry-After가 더 길면 따른다. Prefetch는 retry하지 않는다. 상세 제한은 [요청 조절 명세](../architecture/visualization-resilience.md)를 따른다.
  Chunk snapshot `409`는 기존 chunk를 폐기하고 새 manifest부터 한 번 다시 시작한다. Viewer는
  마지막 정상 frame을 유지하고 사용자의 timestep 재선택/새로고침으로 명시적 재시도를 제공한다.
- Field/timestep/colormap/camera/representation/background color는 browser view state다. Representation
  기본값은 `surface`, renderer background 기본값은 불투명 흰색이며 viewer에서 색상을 변경할 수 있다. `surface|wireframe`은 polygon
  cell, `points`는 vertex cell만 활성화한다. 대용량
  rectilinear data는 축별 stride와 끝점을 보존해 polygon topology를 유지하고, quad를 만들 수 없는
  실제 point/line-only data만 `points`로 폴백한다. 현재 화면 PNG는 vtk.js capture 또는 canvas
  fallback으로, scalar/probe/profile/statistics는 CSV로 browser에서 내려받는다. 서버 visualization
  ID, session, readiness, cleanup 또는 export Job 상태는 만들지 않는다.
- Dohyen 요청 전에는 선택한 실제 output timestep의 existing lifecycle를 HTTP로 한 번 확인한다.
  `queued|running`이면 `channels=derived_outputs`, 정확한 `outputTimesteps`를 가진 Result WebSocket으로
  terminal lifecycle를 기다리고 `completed`일 때 content manifest를 한 번 읽는다. Status/content
  readiness를 주기적으로 GET polling하지 않으며 `failed` 또는 socket/contract 오류는 현재 operation을
  실패로 끝낸다.

수동 parameter PUT과 historical Job input payload도 canonical `inputName`과 별도로
required `actualInputName`을 보존한다. `actualInputName.toUpperCase()`는 `inputName`과
같아야 하지만 대소문자를 canonical 값으로 덮어쓰거나 label에서 추론하지 않는다.

### Job log 외부 계약과 frontend 연동

계약 source of truth는 [외부 API 서버 명세](../../.codex/ref_docs/specification.md)의
`GET /api/v1/jobs/{jobId}/log`와 `GET /api/v1/jobs/{jobId}/log/sections` 절이다.
갱신된 API는 API 서버가 누적 snapshot과 polling metadata를 합성하던 기존 계약을 제거하고,
Lab의 recent-lines/section/cursor DTO를 strict snake_case로 직접 프록시한다.

현재 frontend는 구형 camelCase aggregate DTO를 제거하고 `lib/api/jobs.ts`의
`getJobLogRecentLines`, `getJobLogSection`, `getJobLogUpdates`, `getJobLogSectionCount`로 최근 줄,
section snapshot, cursor update, count를 직접 읽는다. Adapter는 root DTO와 문서화된 `append` event를 검증하고,
`jobLogSnapshotService.ts`와 `useJobLog.ts`가 수동 REST snapshot·cache lifecycle을 소유하며
`JobLogConsolePanel.tsx`에는 내부 view model만 전달한다. 완결 section이 없으면 query 없는
recent-lines mode로 현재 작성 중인 원문을 읽는다.

#### `GET /api/v1/jobs/{jobId}/log`

- 인증: PFM bearer auth
- Path: public API Job UUID인 `jobId`만 사용한다. Lab user UUID와 Lab `simulation_id`는
  API 서버가 소유 Job mapping에서 결정하며 browser request에 포함하지 않는다.
- Body: 없음
- Query: `lines`, `section`, `cursor` 중 최대 하나만 보낸다.

| Mode | Query | 제약 | Exact `200` response |
| --- | --- | --- | --- |
| 최근 줄 | 생략 또는 `lines` | `lines`는 integer `1..1000`; 생략 시 Lab 기본 `100` | `{ log, total_lines }` |
| Section snapshot | `section` | non-negative integer; `0`이 가장 오래되며 큰 번호일수록 최신 | `{ section_id, section, log, total_lines, complete, revision, cursor, has_more }` |
| Cursor update | `cursor` | opaque string, 길이 `1..256` | `{ events, next_cursor, reset, has_more }` |

- 세 response는 서로 다른 exact DTO다. API 서버는 `jobId`, camelCase alias,
  `polling`, `pollAfterMilliseconds`, `stale`, `message`를 성공 body에 추가하지 않는다.
- Recent-lines의 `log`는 string, `total_lines`는 non-negative integer다. 빈 로그는
  `{ "log": "", "total_lines": 0 }`이다.
- Section snapshot은 원문 `log`와 opaque `cursor`를 그대로 보존한다. `complete`는 현재
  section의 완결 여부이고 전체 Job이나 client polling의 terminal 신호가 아니다.
- Cursor response의 `events[].type`은 `append|complete|section`이다. 배열 순서를 유지하며
  `append.content`의 선행 newline을 제거하거나 재생성하지 않는다. `section` event는 현재
  snapshot 교체, `reset=true`는 client memory cache 초기화를 뜻한다.
- `has_more=true`이면 `next_cursor`로 backlog를 즉시 이어서 조회할 수 있다. `next_cursor=null`의
  복구 방식은 Lab 계약을 따르며 client가 임의 cursor를 만들지 않는다.

#### `GET /api/v1/jobs/{jobId}/log/sections`

- 인증과 Job identity mapping은 위 endpoint와 같다. Query와 body는 없다.
- Exact `200` response는 `{ "total_sections": integer }` 한 필드이며 값은 `0..`이다.
  이는 조회 가능한 section 개수이므로 유효한 section query 범위는
  `0..total_sections-1`이다. 로그가 없거나 비어 있으면 `0`이다.
- API 서버는 section count를 DB나 memory에 cache하지 않고 매 요청마다 Lab을 조회한다.

#### 현재 frontend section 조립과 조회 정책

- 표시 대상은 현재 active workflow Job을 우선하고, 없으면 현재 Simulation의 최신 active Job을
  사용한다. Active Job이 없을 때만 선택 Result의 Job, 선택 Job, workflow 또는 최신 Job으로
  fallback한다.
- 사용자가 새로고침을 누르면 `/log/sections` → `section=total_sections-1` →
  `/log/sections` 순으로 읽고 전후 count가 같은 snapshot만 ready cache로 게시한다.
  `total_sections=0`이면 section endpoint를 호출하지 않고 count를 한 번 더 확인한 뒤 query 없는
  recent-lines 응답을 현재 view model로 게시한다. 두 count가 다르면 최대 두 번 bootstrap을 다시 시작한다.
  패널 열기·Job 변경·active 상태에서는 자동 요청하지 않고 `channels=[log]`도 구독하지 않는다.
- 선택한 Job의 Lab 작업 ID가 아직 없어서 `409 LAB_JOB_ID_REQUIRED`가 발생하거나 section count가
  안정적으로 `0`이고 recent-lines도 비어 있으면 실패가 아니라 `totalLines=0`인 정상 empty snapshot으로 게시한다.
  Empty 상태에서도 다음 조회는 사용자가 새로고침을 누를 때만 수행한다.
  `401|403`, contract 오류와 그 밖의 upstream 실패는 empty로 낮추지 않는다.
- 현재 실행 탭은 로그 WebSocket event와 cursor backlog를 소비하지 않는다. 최신 로그 내용은 수동
  REST 새로고침의 snapshot으로 갱신한다.
- `section=0`이 가장 오래된 로그이고 section 번호가 커질수록 최신 로그다. 한 번의 초기/과거 page는
  현재 가장 큰 최신 section에서 시작해 section 번호를 하나씩 줄이면서 API `total_lines` 합계가
  50 이상이 될 때까지 필요한 수의 연속 section을 읽는다. Section 수는 page 크기의 기준이 아니며
  query section은 non-negative integer다.
- 표시 순서는 작은 section 번호의 과거 원문이 위, 큰 section 번호의 최신 원문이 아래다. Section은
  별도 badge나 번호 UI를 만들지 않고 원문 사이의 `--------------------------------` 한 줄로만 구분한다.
- 사용자가 `이전 로그 불러오기`를 누르면 과거 로그 loading 상태를 표시하고 다음 과거 section을 현재 최소
  section보다 하나 작은 번호부터 같은 50줄 정책으로 순차 요청한다. 50줄 window 전체를 기다리지 않고
  각 section 응답을 검증·cache한 즉시 원문을 위에 prepend한다. 매 응답 전후 `scrollHeight` 차이를
  누적 반영해 읽던 위치를 보존하며 section `0`에 도달하면 과거 조회를 종료한다.
- 조회한 모든 section은 Job UUID별 탭 메모리 `Map`에 저장한다. 안정적인 `section_id`를 cache
  identity로 쓰고, 숫자 section은 오래된 `0`부터 최신 방향으로 증가하는 stable index mapping으로
  관리한다. Cache와 로그 원문은 새로고침 전까지만 유지하며 `sessionStorage`, `localStorage`,
  IndexedDB에는 저장하지 않는다.
- Section count와 section snapshot은 원자적 한 응답이 아니므로 전후 count가 다르면 부분 mapping을
  게시하지 않고 count/current부터 최대 두 번 다시 읽는다. 같은 ID의 낮은 revision snapshot은 cache의
  최신 본문을 덮지 않는다. Count-stable한 최신 section을 검증하면 해당 원문은 즉시
  `snapshotReady=true`로 게시한다. 초기 50줄을 채우는 과거 section 보강이 중간에 실패해도 최신 원문과
  그때까지 연속으로 조립된 원문은 숨기지 않는다.
- 현재 section/count 갱신 오류와 과거 50줄 추가 로드 오류는 별도 UI 상태다. 초기
  bootstrap의 과거 보강 또는 이전 로그 버튼의 추가 로드만 실패하면 이미 조회한 로그를
  유지하고 상단 overlay에서 같은 과거 window를 수동 재요청한다.

#### 오류와 frontend adapter 경계

- API 서버의 local auth/access/mapping 오류는 `401|403|404|409`와 애플리케이션 error envelope를
  사용한다. `labJobId`가 없으면 `409 LAB_JOB_ID_REQUIRED`다.
- Query 타입 오류는 Controller 전 FastAPI `422 {"detail":[...]}`일 수 있다. Lab이 반환한
  query 조합·범위·cursor 오류와 그 밖의 JSON 오류는 원본 HTTP status/body가 그대로 전달될 수
  있으므로 모든 오류가 공통 `error.code` envelope라고 가정하지 않는다.
- Lab 연결 실패, timeout, non-JSON error 또는 malformed `2xx`는
  `502 SIMULATION_LOG_UPSTREAM_ERROR`로 변환된다. API 서버의 Lab timeout은 30초다.
- Query mode별 upstream DTO와 내부 panel view model을 분리한다. Section/count/cursor root와
  문서화된 append event의 exact field/type은 adapter에서 검증한다. 전체 field set이 공개되지 않은
  `complete|section` event는 type만 내부 resync signal로 정규화하고 payload field를 UI/cache에
  적용하지 않는다. 원문, opaque cursor와 event 적용 결과는 탭 memory에만 두며 browser storage나
  운영 로그에 저장하지 않는다.
- `/log/sections`는 별도 contract/parser로 다루며 section response나 현재 표시 원문에서
  `total_sections`를 추론하지 않는다. 50줄 과거 window와 strict REST recovery는 frontend 정책이며
  외부 response에 존재하지 않는 `polling`, delay, stale metadata를 가정하지 않는다.

### Simulation/Result upstream 재점검과 지원 상태

Endpoint helper가 존재하는 것만으로 frontend 기능이 연결된 것으로 보지 않는다. 실제 HTTP 호출은
사용자 action, 결과 표시 또는 오류 표시까지 한 화면 흐름으로 끝나야 한다.
`/simulation2`와 `/cmsl20043`의 결과 표면은 모두 `resultId` 기반 metadata/file catalog와
browser vtk.js만 사용한다.

관리자 전용 `GET /api/v1/admin/simulations`는 선택적 `status`, `userId`, `page`, `size` query로 목록을 반환한다. 응답 `items[]`의 `runningNodes`는 필수 `string[]`이며 실행 중 Job에 배정된 중복 없는 노드 이름이다. 비실행 상태이거나 배정이 확정되지 않으면 `[]`다. `401`은 인증 실패, `403`은 관리자 권한 없음, `422`는 query 검증 실패다. PC 작업 화면의 시각화 정보 버튼은 모든 인증 사용자에게 기존 `GET /api/v1/simulations/{simulationId}/jobs?sync=true` 목록에서 실행 중 Job의 `mpiNodes` 노드 이름을 표시한다. hover/focus 시 해당 Job 목록을 갱신하고 관리자는 관리자 목록의 `runningNodes`도 조회해 Job 목록에 배정이 없을 때 보조로 사용한다. 모바일에서는 노드 영역을 표시하지 않는다. 상세 필드 계약은 [API 서버 명세](../../.codex/ref_docs/specification.md)를 따른다.

| Endpoint/그룹 | 현재 frontend 상태 | 표시·정책 경계 |
| --- | --- | --- |
| Simulation/Job WebSocket | 사용 | 소유 Simulation의 전체 Job snapshot을 유지하고 선택 Job의 `status,outputs` 신호마다 canonical events/detail HTTP snapshot을 한 번 읽어 실행 탭의 `RunProgressSection`에 표시한다. |
| `PATCH /api/v1/jobs/{jobId}` | 사용 | Sidebar의 Job 이름 편집 action과 fresh Job 목록 조회까지 연결한다. |
| Job log REST API | 사용 | 사용자가 누른 새로고침으로 최신 REST snapshot을, 이전 로그 불러오기 버튼으로 과거 section을 조회한다. `section_id` 기반 탭 memory cache를 재사용하며 완결 section이 없으면 recent-lines를 표시한다. 로그 WebSocket은 구독하지 않는다. |
| `PATCH /api/v1/simulations/{simulationId}` | 의도적 미지원; frontend helper 제거 | Chat session PATCH가 연결된 Simulation title도 동기화한다. 독립 Simulation title 정책이 정해지기 전에는 역방향 rename을 추가하지 않는다. |
| Result event + detail/fields/files/timesteps/content | 사용 | Simulation viewer는 output/derived-output event로 변경을 감지하고 기존 typed HTTP adapter로 metadata/content를 읽는다. Admin은 같은 direct VTK HTTP adapter를 사용한다. |
| Result file download | 미사용; frontend helper 제거 | Simulation과 Admin은 파일 metadata만 표시하며 Result artifact 다운로드 action이나 binary adapter를 제공하지 않는다. |
| 제거된 `POST /api/v1/results/{resultId}/visualizations`와 `/api/v1/visualizations*` | 미지원; frontend helper/store 제거 | 서버 visualization/session/readiness/export resource를 만들지 않는다. |
| Server animation/composite/export | 미지원 | 확인된 HTTP 대체 계약이 없다. Browser vtk.js의 현재 화면 PNG, 다중 pane과 CSV export 범위만 제공한다. |
| Admin cross-user active Job refresh | Simulation event WebSocket | 초기·수동·visible/focus HTTP snapshot 뒤 `pollIntervalSeconds=10`의 전체 Simulation/Job snapshot을 적용한다. 선택 변경·terminal·unmount에서 구독을 정리하고 Job event/Result 준비는 신호당 HTTP로 한 번 재조회한다. |
| Visualization running nodes | Simulation Job 목록, 관리자에게만 `GET /api/v1/admin/simulations` | PC 시각화 정보 버튼에 실행 중 Job의 실제 배정 노드 이름을 표시한다. 관리자 목록은 Job 목록에 노드가 없을 때 보조로 쓰며 모바일·비관리자 화면에서는 관리자 endpoint를 호출하지 않는다. |
| Experiment cross-user Simulation refresh | page-scoped Simulation event WebSocket | 현재 page의 Job 미확인 또는 active Simulation만 `pollIntervalSeconds=5`로 구독하고 전체 detail/Job snapshot을 Query cache에 적용한다. Terminal·page 변경·unmount에서 구독을 정리한다. |

향후 독립 Simulation rename이나 server-side visualization/export를 도입하려면 먼저 title 동기화
정책 또는 대체 HTTP 계약을 프로젝트 명세에 확정하고, 실제 화면 owner·표시·오류·cleanup을
같은 변경에서 구현한다. 백엔드 endpoint가 존재한다는 이유만으로 adapter나 백그라운드 호출만
추가하지 않는다.

### CMS 전체 목록 수집 adapter

`lib/api/cms.ts`의 `collectAllCmsRecords`와 `collectAllCmsAssets`는 endpoint/DTO 변환과 public adapter 계약을 유지한다. Page loader를 주입받아 page shape/ID 검증, first-page confirmation, consistency-only 1회 재순회와 `CMS_PAGINATION_INCOMPLETE` 매핑을 수행하는 내부 순회 owner는 `lib/api/cmsStableTraversal.ts`다. Offset pagination의 부분 결과는 정상 목록으로 게시하지 않는다.

- 모든 response의 `page`, `size`, `total`, 해당 page의 exact item 수와 양의 safe-integer unique record/asset ID를 검증한다.
- 최초 `total`이 100 page의 client safety cap을 넘으면 추가 page를 순회하지 않고 consistency mismatch로 처리한다.
- 전체 page를 순차 수집한 뒤 같은 size로 page 1을 다시 읽어 total과 ID 순서가 최초 page와 같은지 확인한다.
- 순회 중 mutation으로 consistency가 깨지면 전체 순회를 한 번만 다시 시작한다.
- 두 번째 pass도 불완전하면 `CMS_PAGINATION_INCOMPLETE`, status `502`, `details.retryable=false`를 반환하며 수집한 부분 배열은 버린다. 화면의 명시적 재조회가 새 pass를 시작한다.
- Abort, network와 upstream API 오류는 consistency mismatch로 바꾸거나 내부 재순회하지 않고 원본 그대로 전달한다.

#### Introduction 연구 링크 mapping

Introduction의 연구 링크는 `lib/introductionResearchLinks.ts`가 legacy `/research/casting`만
`/research/pfm`으로 보정해 표시한다. 기존 CMS `research-casting` page key와 API 계약은 유지한다.

#### Home Latest Research 카드 mapping

- `useHomePublicationPopup`은 모든 viewport에서 기존 `collectAllCmsRecords('popups', { active: true })`를 사용한다. 유효 popup이 있으면 기존 publications 전체 query로 metadata를 선택적으로 보완한다. API endpoint/body/auth 계약은 바꾸지 않는다.
- public View Model의 `revision`은 `updated_at` 또는 `created_at`이며, 선택적 `journal: string|null`, `year: number|null`, `summary: string|null`은 기존 publications에서 단일 DOI 링크 또는 제목 일치가 있을 때만 제공한다. metadata 오류는 popup 링크와 노출을 차단하지 않는다. 키워드 필드를 새로 가정하지 않는다. [Home 연구 카드](../architecture/home-research-card.md).
- `lib/cmsPublicationPopups.ts`는 실제 CMS 응답의 `is_active=true|1`을 활성 boolean으로 정규화한다. 이후 `title`, `image_asset_id` 또는 legacy `image_url`, HTTP(S) `link_url`, 활성 상태가 모두 유효한 모든 record를 public View Model로 변환하고 생성 시각·ID 역순으로 정렬한다.
- 관리자 PDF 선택은 새 backend 필드를 만들지 않는다. `lib/pdfFirstPageImage.ts`가 browser에서 page 1을 JPEG로 변환하고 `uploadCmsAsset`이 생성 JPEG만 `/api/v1/admin/cms/assets/uploads`에 전송한다. 반환된 `assetId`는 기존 `popups.image_asset_id`로, 사용자가 입력한 destination은 기존 `popups.link_url`로 저장한다.
- PDF 원본 bytes, 파일명과 전체 문서는 CMS asset 또는 popup request body에 포함하지 않는다.

### Feedback 전체 목록 수집 adapter

현재 FE는 게시글을 `values` 계약으로 저장하고 Job 필터나 최상위 `jobId`를 보내지 않는다.
`allowedRoles`와 게시글별 댓글·파일 셀도 기존 서버 계약으로 처리한다. 다음 전체 페이지
수집 검증은 [서버 계약과 이관 범위](feedback-forms.md)에 명시된 form·row 응답에 적용된다.

`lib/api/feedbackForms.ts`의 전체 form/row collector는 각 응답을 런타임에서 검증한 완전한 snapshot만 게시한다.

- 최초 응답의 `total`을 고정하고 모든 page의 requested `page`/`size`, 동일 `total`, exact item 수를 검증한다.
- Form은 non-empty unique `formId`, row는 non-empty unique `rowId`가 있어야 한다.
- Page size 100, 최대 50 page를 넘거나 metadata/ID가 불일치하면 부분 배열을 버리고 `FEEDBACK_PAGINATION_INCOMPLETE`, status `502`, `details.retryable=false`로 실패한다.
- 이 오류 뒤에는 `lib/queryPolicies.ts`가 cached error code를 확인해 window focus, network reconnect와 route remount의 자동 재순회를 막으며 화면의 명시적 새로고침만 새 순회를 시작한다. Network/5xx 등 다른 오류의 정상 remount 복구는 유지한다.

### 연구자 게시판의 외부 API 소비 계약

`lib/api/feedbackForms.ts`와 `lib/api/feedbackDiscussion.ts`가 [외부 명세의 피드백 form·댓글·파일 계약](../../.codex/ref_docs/specification.md#피드백-파일-사용-흐름)을 소비한다. Next.js에 새 backend endpoint를 만들지 않는다. 모든 요청은 공통 인증·refresh·오류 처리를 사용한다. frontend 화면 전체의 `kmu_cmsl|admin` 제한과 upstream의 더 넓은 허용 범위는 [게시판 권한 경계](../architecture/research-feedback-board.md#범위와-접근)에서 구분한다.

게시글 전용 `title`·`content` API 필드는 아직 없다. 글쓰기·수정 진입 시 기존 `GET /api/v1/feedback-forms/{formId}`와 필요한 경우 `POST /api/v1/feedback-forms/{formId}/columns`로 `제목`·`내용` text 컬럼을 준비한다. 파일 타입 컬럼이 없으면 같은 기존 컬럼 API로 선택적 `첨부파일` 컬럼을 추가한다. 컬럼 생성 DTO의 `displayOrder`는 0 이상이어야 하므로 제목에는 `0`, 내용에는 `1`, 첨부에는 기존 최대 순서 다음 값을 보낸다. 음수는 FastAPI 422를 반환한다. 게시글 생성·수정은 기존 `values: Record<columnId,string>` 계약을 사용하며 파일 참조는 해당 file 컬럼의 JSON 배열 문자열에 저장한다. 조회 시 제목은 `제목/title` 컬럼에서만 읽고 없으면 `제목 없음`을 표시한다. 내용을 제목으로 사용하는 fallback은 없다.

#### 기존 form/column/row 변경

- Form 응답의 `allowedRoles: ('USER'|'ADMIN'|'KMU_CMSL')[]`는 필수다. 생성/수정 body에서는 선택이며 생략 시 생성은 세 역할 전체, 수정은 유지다. null·빈 목록·중복·본인 역할 제외는 허용하지 않는다. 새 FE는 `ADMIN|KMU_CMSL`만 선택한다.
- Column `dataType`에 `file`을 추가한다. Row body는 `{values: Record<string,string>}`만 사용하며 최소 한 항목이 필요하다. `jobId` body는 422이고 query 필터로도 사용하지 않는다. 일반 값은 원문 문자열이고 파일 값은 같은 form에 본인이 업로드한 UUID 배열의 JSON 문자열이다. 선택 파일은 `[]`/빈 문자열로 해제하며 필수 파일은 최소 한 개다.
- 게시판에 접근할 수 없으면 form/row/column/comment/file API가 공통으로 404를 반환한다. Row 수정은 작성자만, 삭제는 작성자 또는 관리자가 가능하다. API 명세의 version/ETag 조건부 write는 없으며 FE의 preflight GET은 원자적 CAS가 아니다.

#### 공용 댓글

모든 path의 `formId`, `commentId`는 필수 string UUID다. 공용 댓글은 form에 연결되며 `rowId`는 null이다. 게시글 댓글의 `rowId`는 대상 UUID다. 나머지 응답 필드는 non-null이다.

| Method / path | Query / body | 성공 |
| --- | --- | --- |
| GET `/api/v1/feedback-forms/{formId}/comments` | `page?: integer=1` (최소 1), `size?: integer=20` (1~100) | 200 `{items: FeedbackComment[], page:number, size:number, total:number}` |
| POST `/api/v1/feedback-forms/{formId}/comments` | `{content:string, attachmentIds?:string[]=[]}` | 201 `FeedbackComment` |
| PATCH `/api/v1/feedback-forms/{formId}/comments/{commentId}` | `{content:string, attachmentIds?:string[]}` | 200 `FeedbackComment` |
| DELETE `/api/v1/feedback-forms/{formId}/comments/{commentId}` | 없음 | 200 `{formId:string, commentId:string, deleted:true}` |

`FeedbackComment`의 필수 필드는 `commentId`, `formId`, `authorUserId`, `content`, `createdAt`, `updatedAt` (모두 string)와 `attachmentIds:string[]`, `rowId:string|null`다. 시각은 backend datetime 문자열이다. `content`는 trim 후 1~5000자 일반 텍스트이며 HTML로 실행하지 않는다. 첨부는 최대 10개, 중복 UUID 불가. PATCH 첨부 생략은 유지, `[]`는 해제다. 목록은 생성 시각 오름차순이며 pagination으로 후속 댓글을 읽는다.

인증 실패 401, 작성자가 아닌 수정, 관리자가 아닌 사용자의 타인 row 삭제와 이메일 정책 위반 403, form/comment 없음·다른 form·권한 없음 404, body/page/size 검증 422, 이관 실패 503 `FEEDBACK_MIGRATION_UNAVAILABLE`를 표시한다. 공통 오류 `{error:{code:string,message:string,details:object}}`와 FastAPI `detail` 검증 오류는 공통 adapter가 처리한다.

#### 게시글별 댓글 (2026-09-20)

[수정된 upstream 공통 계약](../../.codex/ref_docs/specification.md#응답별-댓글-공통-계약)을 사용한다. 경로의 `formId`, `rowId`, `commentId`는 필수 string UUID이며 대상은 생성 이후 변경할 수 없다. Bearer 인증 및 form allowedRoles 검증을 거친다.

| Method / path | Query / body | 성공 |
| --- | --- | --- |
| GET `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments` | `page?:integer=1` 최소1, `size?:integer=20` 범위1~100; body 없음 | 200 `{items:FeedbackComment[],page:number,size:number,total:number}` |
| POST `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments` | `{content:string,attachmentIds?:string[]=[]}`; query 없음 | 201 `FeedbackComment` |
| PATCH `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}` | `{content:string,attachmentIds?:string[]}`; query 없음 | 200 `FeedbackComment` |
| DELETE `/api/v1/feedback-forms/{formId}/rows/{rowId}/comments/{commentId}` | query/body 없음 | 200 `{commentId:string,formId:string,deleted:true}` |

`FeedbackComment` 필드는 위 공용 댓글과 동일하되 `rowId`가 대상 게시글 UUID다. `content`는 trim 후 1~5000자, 첨부는 같은 form에 본인이 업로드한 최대10개 UUID다. PATCH에서 첨부 생략은 유지, 배열 전달은 전체 교체, 빈 배열은 해제다. rowId는 URL에만 넣는다. 목록은 생성 시각·내부 ID 오름차순이며 total은 해당 게시글의 활성 댓글 수다.

공통 오류: 401 `UNAUTHORIZED`, 타인 수정/삭제 403 `FORBIDDEN`, 접근 불가/다른 범위/삭제 또는 활성 셀 없는 게시글 404 `NOT_FOUND`, 첨부 형식·소유권·소속 400 `INVALID_ATTACHMENT_IDS|INVALID_ATTACHMENT`, 본문·쿼리 422, 이관 실패 503 `FEEDBACK_MIGRATION_UNAVAILABLE`. GET은 200/401/404/422/503, POST는 201/400/401/404/422/503, PATCH는 200/400/401/403/404/422/503, DELETE는 200/401/403/404/503이다. 부모 삭제 시 댓글 원문은 서버에 보존되고 그 첨부는 활성 공유 참조에서 제외된다.

FE adapter는 공용/게시글별 mutation path를 구분하고 다른 범위 댓글을 변경하지 않는다. 통합 이슈 화면은 게시글별 댓글만 표시한다. 조회 오류는 캐시 본문을 숨기며 404를 공용 댓글로 fallback하지 않는다. 파일 업로드·취소·download 계약은 기존 form 파일 API를 그대로 사용한다.

#### 첨부파일

모든 path의 `formId`, `attachmentId`는 필수 string UUID다. query는 없다.

| Method / path | Body | 성공 |
| --- | --- | --- |
| POST `/api/v1/feedback-forms/{formId}/files` | multipart `file:binary` 필수, 단일 파일 | 201 `FeedbackAttachment` |
| GET `/api/v1/feedback-forms/{formId}/files/{attachmentId}` | 없음 | 200 `FeedbackAttachment` |
| GET `/api/v1/feedback-forms/{formId}/files/{attachmentId}/content` | 없음 | 200 원본 bytes |
| DELETE `/api/v1/feedback-forms/{formId}/files/{attachmentId}` | 없음 | 200 `{formId:string,attachmentId:string,deleted:true}` |

`FeedbackAttachment` 필수/non-null 필드는 `attachmentId`, `formId`, `uploaderUserId`, `fileName`, `contentType`, `createdAt`, `contentPath` (string) 및 `sizeBytes:integer`다. 파일은 1바이트~50MiB(52,428,800 bytes)이며 타입 제한은 없다. 파일명은 서버가 경로·제어 문자를 제거한 1~255자다. MIME은 파일명에서 추론한 표시용 값이다. 업로드만으로 row/comment에 연결되지 않는다. 연결된 파일은 form 열람자가, 미연결 파일은 업로더만 읽는다. 삭제는 업로더만 가능하고 활성 참조가 없어야 한다.

원본은 `Content-Disposition: attachment`, `nosniff`, `Cache-Control: private, no-store`, CSP `sandbox`를 사용한다. FE는 metadata의 임의 URL을 따르지 않고 UUID로 인증 경로를 조립한다. 안전한 raster 이미지의 미리보기와 다운로드 모두 같은 인증 binary adapter를 통과한다.

실패: 빈 파일 400 `EMPTY_FILE`, 잘못된 이름 400 `INVALID_FILE_NAME`, 연결 UUID 400 `INVALID_ATTACHMENT_IDS|INVALID_ATTACHMENT`, 필수 누락 400 `VALIDATION_ERROR`, 인증 401, 업로더/이메일 403, 접근 불가·삭제·다른 form 404, 활성 참조 409 `ATTACHMENT_IN_USE`, file 타입 전환 409 `COLUMN_TYPE_CONFLICT`, 크기 초과 413 `FILE_TOO_LARGE`, multipart 검증 422, 이관 실패 503. 실패한 작성은 초안을 유지하며 미연결 업로드 취소는 DELETE를 호출한다.

### EmailJS contact client

`lib/contactEmailClient.ts`는 공개 `/contact` form의 외부 EmailJS SDK 경계다.

- 설정: `NEXT_PUBLIC_EMAILJS_SERVICE_ID`, `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID`, `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY`가 모두 필요하다.
- Request source: browser `HTMLFormElement`의 `from_name`, `from_email`, `subject`, `message` field. UI가 required/email 형식을 먼저 검증한다.
- Success: SDK promise가 resolve되면 UI가 form을 reset하고 localized success를 표시한다.
- Failure: SDK 원문이나 provider 내부 정보는 UI로 전달하지 않고 `ContactEmailClientError`로 매핑한다. UI는 입력을 보존하고 수동 재시도 안내만 표시한다.
- 같은 form의 진행 중 전송은 component ref lock으로 한 번만 dispatch한다. 자동 retry는 수행하지 않는다.

### Retry classification

`app/providers.tsx`의 QueryClient 기본 `retry`는 `shouldRetryApiRequest`를 사용한다. 아래 retryable 분류만 최대 2회 재시도하며, query가 자신의 `retry`를 명시하면 해당 정책이 공통 기본값을 대체한다.

| 입력 | Retryable |
| --- | --- |
| `details.retryable` boolean | 해당 값 우선 |
| `AbortError` | 아니오 |
| `TimeoutError` | 예 |
| network `TypeError` | 예 |
| HTTP `408,425,429,500,502,503,504` | 예 |
| HTTP `400,401,403,404,409,422` | 아니오 |
| 그 외/unknown | 아니오 |

## PFM upstream mapping 원칙

- endpoint index와 현재 사용 범위는 [endpoints.md](endpoints.md)에 있다.
- request/response의 모든 upstream field, nullability, enum, status, error code는 [외부 API 서버 명세](../../.codex/ref_docs/specification.md)를 따른다.
- frontend `lib/api/*` DTO가 외부 명세와 다르면 adapter를 수정한 뒤 이 문서를 갱신한다.
- 현재 frontend runtime의 PFM HTTP 연동은 same-origin catch-all proxy를 사용하고, 확인된 여섯
  WebSocket은 configured PFM API origin에 전용 adapter로 직접 연결한다.
- 외부 명세에만 있고 `lib/api/*`에서 사용하지 않는 endpoint를 frontend 지원 기능으로 간주하지 않는다.

표시 중인 채팅 원본은 60초마다 인증 HEAD 요청으로 접근 권한과 메타데이터를 다시 확인한다. 유휴 캐시 재사용과 백그라운드 탭 복귀 시에도 만료된 권한을 확인한다. HEAD는 이미지 바이트를 재전송하지 않으며 실패 시 Blob URL과 표시 참조를 폐기한다.

## Integrated CSV 목록·범위 다운로드 adapter (2026-09-12)

PC와 모바일은 현재 Job이 submitted·pending이거나 failed이면서 startedAt이 null이면 CSV 다운로드와 CSV 그래프를 비활성화한다. 실행 도중 실패한 작업은 중간 결과를 조회할 수 있다. VTK 파일에는 이 제한을 적용하지 않는다.

파일 저장과 CSV 그래프는 한 페이지에서 동시에 두 요청까지 본문을 읽는다. 최대 16건이 30초까지 대기하며 취소 또는 계정 변경 시 대기 요청을 제거한다. 쿼리가 없는 전체 다운로드의 snapshot 확보와 다운로드 슬롯 포화 시 제한된 재시도는 API 서버가 담당한다.

범위 CSV는 파일 저장 외에 X/Y열 그래프에도 사용한다. 공개 query/DTO는 동일하며 그래프 소비자의 64 MiB 수신 예산은 FE adapter 내부 옵션이다. 실제 헤더 파싱·수치 변환은 전용 Worker에서 수행한다. [그래프 명세](../architecture/integrated-data-charts.md).

현재 frontend는 `GET /api/v1/jobs/{jobId}/integrated-data/timesteps`와 `GET /api/v1/jobs/{jobId}/integrated-data/download`를 same-origin proxy로 호출한다. 계약 owner는 PFM API 서버이며 method/path, 인증, query/response 전체 필드, 성공 header, status/error, snapshot 복구와 transport 수명은 [통합 CSV 연동 계약](integrated-data.md)에 명시한다. FE는 Job 소유권이나 Lab 인증을 재구현하지 않는다.

Proxy는 해당 CSV 성공 경로에만 `Accept-Encoding: identity`와 정확한 `Content-Length` 보존을 적용한다. 다른 응답은 기존 length/encoding 제거 정책을 유지한다. 모든 proxy body의 client abort listener는 헤더 수신 때 해제하지 않고 stream 완료/취소/오류까지 유지한다.

## DB 시각화 미리보기 API

`lib/api/visualizationPreview.ts`는 공통 apiRequest의 인증·refresh·timeout을 사용한다.

### PUT /api/v1/results/{resultId}/visualization-preview

Path `resultId`: 필수 string 공개 결과 UUID. Query 없음. 결과 소유자/관리자 인증 필요.
JSON body의 모든 필드는 필수이고 null 불가다:

```json
{"fieldName":"phase","timestep":10000,"viewedAt":"2026-09-15T01:00:00.123Z","imageDataUrl":"data:image/png;base64,<PNG>"}
```

`fieldName`: 1..1000자, 제어문자 불가. 일반 필드와 custom-field: 식별자를 보존한다. `timestep`: 실제 표시 label, 정수 0..9007199254740991.
`viewedAt`: 화면에 렌더된 시각, timezone 필수. 서버보다 5분 초과 미래이면 거절한다. 같은 시각/이전 시각은
204 no-op이다. `imageDataUrl`: PNG만 허용, 디코딩 후 최대 1 MiB, 가로 최대 1600·세로 최대 1200.
프론트는 기존 렌더 이미지를 480×320 이내로 축소한다.
응답 204, 본문 없음. 401 인증 실패, 403 소유권 오류, 404 NOT_FOUND 결과/부모 없음·삭제,
422 DTO 오류 또는 INVALID_PREVIEW, 503 PREVIEW_UNAVAILABLE 저장소 준비/저장 실패.

### GET /api/v1/jobs/{jobId}/visualization-preview

Path `jobId`: 필수 string 공개 작업 UUID. Query/Body 없음. 작업 소유자/관리자 인증 필요.
200 JSON은 위 네 필드, `resultId`와 `inputParameters`를 반환한다. 모든 필드는 필수이고 null 불가다.

```json
{
  "resultId": "결과 UUID",
  "fieldName": "phase",
  "timestep": 10000,
  "viewedAt": "2026-09-15T01:00:00.123Z",
  "imageDataUrl": "data:image/png;base64,<PNG>",
  "inputParameters": {
    "templateId": "simulation-conditions-v1",
    "valueSource": "temporary_static",
    "content": "# SIMULATION CONDITIONS\n\nGenerated: 2026-09-04 14:22:32\n\n..."
  }
}
```

- `inputParameters.templateId`: 표시 구조의 버전 식별자. 현재 `simulation-conditions-v1`이다.
- `inputParameters.valueSource`: 값의 출처. 현재 `temporary_static`이며 실제 Job parameter snapshot이
  아니라 API 서버의 임시 고정 템플릿 값이라는 의미다.
- `inputParameters.content`: 중요 입력 파라미터를 템플릿에 적용한 UTF-8 Markdown 문자열이다.

FE는 응답 이미지를 img data URL로 직접 표시한다. `inputParameters`는 upstream의 임시 고정 템플릿이므로
데스크톱 Job hover의 파라미터 source로 사용하거나 렌더링하지 않는다. 실제 값은 같은 공개 Job ID로
`GET /jobs/{jobId}/input-payload`를 별도 조회한다. raw `/jobs/{jobId}/input`은 hover에서 호출하지 않는다.
Cache-Control은 private, no-store다.
401 인증 실패, 403 소유권 오류, 404 NOT_FOUND 작업/부모 없음·삭제,
404 PREVIEW_NOT_FOUND 저장 이미지 없음, 503 PREVIEW_UNAVAILABLE 저장소 준비/조회 실패.
서비스 오류는 `{"error":{"code":"PREVIEW_NOT_FOUND","message":"아직 직접 확인한 시각화 이미지가 없습니다.","details":{}}}`다.
PREVIEW_NOT_FOUND만 정상 빈 상태로 변환하고 다른 오류는 공통 오류 메시지로 보여준다.
어떤 실패에서도 Lab 카탈로그·manifest·chunk로 fallback하지 않는다. 응답에서 필수 `inputParameters`가
누락되거나 enum/field 형식이 다르면 FE adapter는 계약 오류로 처리하지만 정상 값도 hover parameter UI에는
전달하지 않는다. 이미지 실패와 `/input-payload` 실패는 독립적으로 표시한다.

이미지는 결과별 한 장이며 권한 있는 사용자 사이에 공유한다. 표시 시각으로 갱신하므로 timestep을
뒤로 이동해도 마지막으로 본 이미지가 저장된다. 기기 시계가 동기화되어 있어야 한다.


## 시각화 요청 조절과 다운로드 오류 처리 (2026-09-19)

PC·모바일 공통 manifest 공유·동시성·대기열·재시도 예산, CSV snapshot 복구와 검증 한계는 [요청 조절 명세](../architecture/visualization-resilience.md)를 따른다. `lib/api/visualizationManifestRequests.ts`가 탭 단위 manifest 요청과 세션별 구독을 소유하고 기존 UI hook은 선택과 표시 상태를 소유한다.


## 시각화 목록 대조 (2026-09-20)

새 wire 필드는 추가하지 않는다. 초기/강제 field files 대조는 마지막 page까지 성공한 뒤 FE 내부 fingerprint를 생성한다. ID·이름·크기는 변경 근거이지만 시간 불변의 증거가 아니다. Result outputs의 시간/revision 부재 때문에 불명확한 갱신은 field 시간 재검증을 유지한다. 정책과 제한은 [구현 결과](../architecture/visualization-incremental-update-plan.md#구현-결과-2026-09-20)를 따른다.

## 실험 간 비교

`lib/api/resultComparison.ts`는 `POST /api/v1/result-comparisons`를 사용한다. 인증·refresh는 기존 apiClient를 사용하고 비교 timeout은 240초이며 자동 실행·적용 요청은 없다.

요청: `before`/`after` 각각 `{resultId,fieldName,arrayAssociation:point|cell,component:scalar|magnitude|0..8,outputTimestep,expectedContentVersion?,expectedPhysicalTime?}`, `timePolicy:selected_frames|same_physical_time`, `region:{scope:whole_domain}`. 서버는 ROI bounds도 허용하나 현재 UI는 전체 영역을 보낸다. client 단위 지정은 허용하지 않는다.

응답: `{schemaVersion:pfm.result_comparison.v1,readOnly:true,before,after,inputDifferences,report}`. 각 실행은 `{resultId,jobId,simulationId,title,submittedAt,inputSnapshot:{source,metadata,parameters,ambiguousInputNames}}`. 입력 차이는 `{group:metadata|parameters,name,before,after,beforePresent,afterPresent}[]`. source는 final_parameter_snapshot/parameter_snapshot/unavailable이다.

report는 snake_case Agent 원본 계약을 유지한다. schema_version=pfm.experiment_field_comparison.v1, status=completed, auto_apply=false, before/after의 원본 증거, comparison의 mode/time_policy/checks/restrictions, delta를 포함한다. FE가 사용하는 target/통계/영역/coverage/source hash의 모든 필드는 adapter의 ComparisonEvidence에 선언되어 있다. 수치의 독립 계산은 Agent에서 완료되며 FE는 표시와 선택 상태만 담당한다. delta는 모든 조건이 일치할 때만 B−A `{minimum,maximum,mean}`이고 나머지는 null이다.

필드 및 시점 목록은 `offset`/`limit` query와 `{items,offset,limit,nextOffset}` 응답을 사용한다. 필드 items는 문자열이고 시점 items는 `{timestep,sizeBytes}`다. 다음 페이지는 nextOffset으로만 이동한다. Result/Job 선택은 기존 Simulation 목록 및 `GET /simulations/{id}/results?sync=false`를 사용한다.

오류: 401/403 권한 변경, 404 원본 없음, 409 원본·연결 변경, 413 원본 예산 초과, 422 같은 Job/잘못된 선택, 429/503 일시 가용성, 502 외부 연결·증거 불일치. 실제 서버 메시지를 표시하고 재선택/재요청을 허용한다. 오류나 부분 완료를 성공 통계로 만들지 않는다. 자세한 조건은 [비교 기능 명세](../architecture/experiment-comparison.md)를 따른다.


## 작업 상태 저장 API

`lib/api/workbenchState.ts`의 명시 DTO와 API 2.9.0 계약을 사용한다. 네 경로 인증 필수, path/query 없음, Cache-Control private,no-store. actor는 API 인증에서 결정한다.

GET viewer 응답: schemaVersion "pfm.viewer_workspace.v1", revision(integer, 미저장 0), updatedAt(UTC ISO string|null), status(empty/current/stale/unavailable), selection(ViewerWorkspaceSelection|null), message(string|null). PUT viewer body: expectedRevision(integer >=0), selection 필수. selection은 sessionId/simulationId/jobId UUID, frame(기존 ComparisonFrame에 expectedContentVersion 필수 SHA256 및 expectedPhysicalTime 명시 number|null), tools(SavedAnalysisTool[], 최대17), indexRegion(integer[6]|null). frame resultId/fieldName/outputTimestep/arrayAssociation/component는 원본 렌더에서 온다. tools는 기존 AnalysisInstance의 source 대신 sourceInstanceId(string|null)를 쓰며 결과/배열 없이 config와 표시 상태만 보낸다. config min/max/position 유한 number, bins 1–512, axis 0/1/2, isoValues/expression ≤2000 string, outputName ≤200 string, coordinate number[3]|null, component magnitude/x/y/z, metric mean/min/max, regionId 비음수 integer. 종류 enum은 analysisTypes.ts의 17종과 동일하다. ID/종류 중복과 입력 참조 순환은 거절한다. current에만 viewer selection 제공.

GET comparison 응답: schemaVersion "pfm.comparison_workspace.v1", revision/updatedAt/status/message는 viewer와 동일, selection(ResultComparisonRequest|null), result(ResultComparison|null), beforeSimulationId/afterSimulationId(string|null). PUT comparison body: expectedRevision, selection 필수. selection은 기존 before/after frame, timePolicy(selected_frames/same_physical_time), region(whole_domain/roi bounds) 계약. 서버가 원본을 한 번 계산한 result만 저장한다. 클라이언트 보고서는 입력하지 않는다. GET 재검증 성공에만 result를 반환한다. stale/upstream unavailable에도 권한이 유효하면 선택을 제공할 수 있으나 권한 실패에는 선택·실험 ID·결과 모두 null.

200 정상/미저장/재검증 상태. 401/403 인증·권한, 404 삭제/미존재, 409 WORKSPACE_REVISION_CONFLICT(다른 창 저장), WORKSPACE_RESOURCE_MISMATCH(세션/실험/Job 연결 오류), OUTPUT_SNAPSHOT_CHANGED/OUTPUT_TIME_CHANGED(원본 변경), 422 입력 검증/WORKSPACE_TOO_LARGE/동일 Job, 502 기존 결과 계산 upstream 오류, 503 WORKSPACE_STORAGE_UNAVAILABLE/RESULT_COMPARISON_UNAVAILABLE. 오류 시 기존 저장은 유지한다. viewer HTTP timeout 60초(기본 진입 5초), comparison GET 60초, PUT 240초, 모두 AbortSignal 지원. 자동 재시도/계산/실험 실행은 없다.

## XML 결과 가져오기 (2026-10-20)

`POST /api/v1/result-imports`: 인증된 본인 대화·연결 Simulation에 원본을 저장한다. multipart 필수 `manifest` JSON은 `importId:UUID`, `sessionId:UUID`, `title:string`(공백제외1–200; FE는 기본 파일명을100자까지 사용), `frames:array`(1–64)의 `outputTimestep:nonnegative integer`, `rootFile:string` 안전 상대경로를 갖는다. 필수 반복 `files`는 VTR/PVTR 원본이며 multipart filename이 원본 상대 식별자다. 원본 바이트는 수정하지 않는다. 동일 importId+내용 재시도는 같은 결과, 다른내용은409다.201응답은 필수 `resultId/simulationId/jobId:string`, `sourceType:'uploaded'`, `fields:string[]`, `outputTimesteps:number[]`, `totalSizeBytes/totalFiles:number`이다. nullable 필드는 없다. 401인증,403소유권,409세션 연결/식별충돌,413용량·개수,422경로/형식/참조 오류를 기존 API 오류형식으로 반환한다.

`GET /api/v1/result-imports/{resultId}`: 인증·본인 UUID.200은 POST와 같은 연결 정보,404미존재/권한,410정리된 원본. `DELETE /api/v1/result-imports/{resultId}`: 인증·본인 UUID,204본문없음; 원본을 정리하고 tombstone으로 보존해 기존 분석 참조가 다른 데이터로 대체되지 않게 한다. UI는 현재 POST와 기존 Result 조회 흐름을 사용한다.

Job/Result DTO의 추가 선택필드 `sourceType`은 `simulation | uploaded`; JobStatus에 terminal `imported`가 추가된다. 업로드 Job의 labJobId/parameterSnapshot/finalParameterSnapshot/inputFile/startedAt/finishedAt과 Result.completedAt은 null이다. 원본을 실행 기록으로 표시하지 않는다. 업로드 manifest의 `file_identity:'relative_path'`는 원본 이름·참조의 정확한 일치를 뜻한다. 단독 VTR은 단일 `vtr_piece` entry, PVTR은 한 root+참조된 조각. 기존 chunk/analysis/comparison/workspace endpoint가 같은 원본을 사용하며 단위·의미는 검증된 근거 없이 승격하지 않는다.

## 이름 있는 보기와 카메라 (2026-10-20)

인증된 계정의 `/api/v1/workbench-states/viewer/snapshots` GET은 `{items:[{snapshotId:UUID,name:string,revision:integer>=1,updatedAt:ISOdatetime}]}`을200으로 반환한다. POST는 필수 `{name:string(1–100, 공백만/제어문자 제외),selection:ViewerWorkspaceSelection}`이며201에 저장 상태와 항목 식별자를 반환한다. UUID경로 GET은200, PUT은 필수 `{name,selection,expectedRevision:integer>=1}`로200, DELETE는 필수 query `expectedRevision`로204이다. GET/생성/갱신 상세는 기존 `schemaVersion:'pfm.viewer_workspace.v1', revision, updatedAt, status:'current'|'stale'|'unavailable'|'empty', selection:ViewerWorkspaceSelection|null, message:string|null`에 `snapshotId:UUID,name:string`을 추가한다. 목록은 원본을 재계산하지 않으며 열기는 원본·권한을 재검증한다. 401인증,404본인 항목 없음,409revision/수량 충돌,413저장용량,422입력/카메라 오류를 기존 error envelope로 반환한다. 항목수20,전체1MiB 한도다.

ViewerWorkspaceSelection.camera는 optional/null이며 기존 저장도 계속 읽는다. 객체일 때 `position/focalPoint/viewUp`은 필수 유한 숫자3개, `parallelProjection:boolean`, `parallelScale:number>0`, `viewAngle:number(0,180)` 필수다. 선택적 nullable `clippingRange:[near,far]`는0<near<far, `lock2dView:boolean`, `viewPlane:'xy'|'xz'|'yz'`를 지원한다. 시선0벡터·시선과 평행한 상향벡터를 거부한다. 좌표를 물리 단위로 해석하지 않는다. 저장 원본이 실제 렌더된 원본과 일치한 뒤 카메라/2D평면을 복원한다. CAS 충돌을 자동 덮어쓰지 않는다.

## 저장된 입력의 실행 준비 (2026-10-26)

`GET /api/v1/simulations/{simulationId}`의 `executionPreparation`은 optional/null이다.
구버전 서버에는 없을 수 있다. 존재할 때 필드는 `snapshotFingerprint: string|null`
(SHA-256), `state: not_required|unprepared|prepared|stale`,
`requiredReviewInputNames: string[]`, `preparationId: string|null`,
`tdbFile: string|null`, `mpiNodes: string[]`다. 준비된 TDB는 Lab에서 해석한 실제 파일명이다.
Simulation `jobs` WebSocket의 `data.simulation`에도 이 필드가 제공되면 같은 계약으로
검증해 반영한다. 구버전 이벤트에서 생략되면 FE는 마지막으로 확인한 준비 상태를 보존한다.
`isExecutable`과 준비 상태를 혼용하지 않는다. 기존 수동 READY 입력은 receipt 없이도
기존 Job 제출 경로를 유지한다.

`POST /api/v1/simulations/{simulationId}/execution-preparations`는 Bearer 인증과 소유권을
요구한다. body는 `expectedSnapshotFingerprint`(64자리 SHA-256, 필수),
`reviewedInputNames`(화면에 표시하고 승인한 현재 필수 검토 항목의 정확한 목록),
`tdbFile`(string|null), `mpiNodes`(string[])다. FE는 네 필드를 모두 보낸다.
성공 응답은 `SimulationDetail`이며 Job을 생성하지 않는다. FE는 응답의 저장값,
동일 fingerprint, prepared 상태와 TDB/MPI 옵션을 확인한 후 workflow를 갱신한다.

409 `EXECUTION_PREPARATION_CONFLICT`는 저장 snapshot/필수 검토 목록/입력 조건 불일치,
422 `EXECUTION_PREFLIGHT_REJECTED`는 Lab 준비 거부, 502 `EXECUTION_PREFLIGHT_INVALID`는
잘못된 Lab 응답, 503 `EXECUTION_PREFLIGHT_UNAVAILABLE`는 Lab 이용 불가다.
인증·소유권 실패는 기존 공통 401/404 정책을 따른다. 실패는 자동 재시도하거나 Job으로
이어가지 않는다. 취소/세션 이동은 요청을 abort하고 늦은 응답을 화면에 적용하지 않으며,
이미 서버에 도착한 준비 요청의 rollback을 의미하지 않는다.

기존 `POST /api/v1/simulations/{simulationId}/jobs` body에 optional
`executionPreparationId: string`를 소비한다. 새 prepared 경로는 최종 GET에서 확인한
현재 ID를 포함하며, TDB/MPI가 다르면 명시적 재준비가 필요하다. 기존 수동 READY 및
구버전 metadata 미제공 경로에서는 필드를 생략한다. 실제 Job 제출은 기존 시작 동작만
수행한다. Build/노드 가용성은 실행 시 다시 확인하며, 준비 완료는 과학적 타당성 보증이 아니다.

## 연구 지표 표시 계약 (2026-10-26)

기존 비교 endpoint와 comparison workspace `result`에는 optional/null `researchMetrics`를 추가할 수 있다. `{before:ResearchMetrics,after:ResearchMetrics,comparison:{status:available|unavailable,reasons:string[],mode:independent_experiments|temporal_pair,elapsed_seconds:number|null,delta:{phase_name:string,before:number,after:number,change:number}[]}}`. 비교 및 chat evidence source의 기존 generic 통계 계약은 유지한다. chat evidence에는 optional/null `sources[].researchMetrics:ResearchMetrics`만 추가한다. 새 endpoint나 mutation 요청은 없다.

ResearchMetrics는 snake_case를 유지하며 `schema_version:pfm.research_metrics.v1`, `status`, `reasons`, `basis:solver_lattice_phase_fraction`, `unit:1`, `scope:whole_domain`, `geometry_fingerprint:SHA256|null`, `target:{result_id,job_id,output_timestep,physical_time_seconds:number|null}`, nullable `source`/`denominator`/`closure`, `phase_fractions[]`, `observation_threshold`, `detection_metric:maximum_above_threshold`, `data_sources[]`, `limitations[]`를 갖는다. source는 `profile_id,runtime_release_id,source_revision,input_sha256,source_hashes:{path:SHA256},tdb_sha256`; denominator는 `kind:solver_lattice_sites,count,shape:[integer,integer,integer]`; phase 행은 `phase_index,phase_name,field_name,value,maximum,observed,above_threshold_count`; closure는 `minimum,maximum,max_abs_error,tolerance`; data source는 `field_name,content_version,source_bytes_sha256,association:point`이다. unavailable은 source/denominator/closure/fingerprint null, phase/data source 빈 목록이다.

FE는 optional 형식과 source identity를 검증하고, 잘못된 연구 지표만 제외해 기존 원본 통계를 보존한다. 공개 server 결과를 받아 표시하며 클라이언트 입력으로 producer authority를 만들지 않는다. 이전 서버의 지표 누락/null도 지원한다. 독립 실행 delta와 temporal_pair 경과시간은 서버 값을 그대로 표시하고 별도 계산하지 않는다.

기존 raw comparison report의 optional `histogram:{edges:number[],counts:number[],weighting:sample_count,rightmost_inclusive:boolean,requested_bins:number}`, `categories:{id:number,count:number,spatial_measure:number|null,spatial_fraction:number|null}[]`, `coverage.valid_measure/selected_measure`, `geometry.measure_kind`를 표시한다. 채팅 evidence에 새 raw distribution 필드를 요구하지 않는다.

## Parameter generation evidence

`POST /api/v1/chat-sessions/{sessionId}/messages`에 선택적인 `referenceSelection`을 전달한다.

```json
{"content":"Prepare the input using this paper and the selected reference setup.","referenceSelection":{"schemaVersion":1,"referenceId":"alfe-1p6-reference-v1","inputSha256":"fffe80d5a1daed451abde61bc61a05989db0ebdb501f402025931d30f1cdbca9","paperDoi":"10.11279/jfes.91.730"}}
```

선택하지 않은 일반 채팅은 기존 body를 유지한다. `resultContext`와 동시 제출하면 서버 422이며 adapter에서도 제출 전에 거부한다. 접수된 메시지의 선택은 이후 메시지로 자동 전달하지 않는다. 완료된 assistant의 HTTP/WS DTO에는 `parameterEvidence: {"status":"recorded"}`가 선택적으로 추가된다. 본문 문자열로 receipt를 추정하지 않는다.

`GET /api/v1/chat-sessions/{sessionId}/messages/{messageId}/parameter-evidence`는 현재 사용자에게 해당 세션의 접근 권한이 있어야 한다. query/body 없이 bearer 인증, `cache: no-store`, 60초 timeout과 AbortSignal을 기존 API client에 전달한다.

응답 필드는 `messageId`, `status: current|stale|unavailable|legacy`, `message`, nullable `evidenceId`, `recordedAt`, `applicationStatus: draft|saved|null`, `evidence`이다. `current/stale`의 evidence는 다음 구조이며 `unavailable/legacy`는 null이다.

- `schemaVersion: 1`, `selection: referenceSelection`, `parameterSnapshotSha256`.
- `sources`: 1–32개. 각 항목은 `id`, `kind: reviewed_paper|reference_input|ontology|template|tdb|assumption`, `label`, optional nullable `doi/url/page/pdfSha256/inputSha256`. URL은 자격 증명 없는 HTTP(S)만 허용한다.
- `parameters`: 1–1024개. 각 항목은 `inputName`, 정확한 입력 리터럴 문자열인 `value`, `sourceIds`, nullable `unit`, `mappingNote`. 중복 inputName이나 존재하지 않는 source ID는 DTO 오류이다.
- `limitations`: 최대 30개 문자열.

`current`는 저장 입력 상태의 일치를 뜻하며 과학적 유효성이나 실행 호환성을 보증하지 않는다. `stale`은 작성 당시 기록이고 `unavailable`은 연결/접근 검증 실패로 내용을 숨긴다. `legacy`는 저장된 근거가 없는 답변이다. `draft/saved`는 입력 초안 저장 여부이며 solver 실행 여부가 아니다. 프런트는 이 상태에 대응하는 영어/한국어 안내와 실제 근거 행 수를 표시한다.

오류: 401 인증 필요, 403 세션 접근 거부, 404 세션/메시지 부재 또는 다른 세션의 메시지(`PARAMETER_EVIDENCE_MESSAGE_NOT_FOUND`). 원본 시뮬레이션 접근 관계가 유효하지 않으면 200 `unavailable`로 내용을 숨길 수 있다. DTO 오류/조회 실패 시 기존 답변은 유지하고 근거 패널에서 재시도한다. 조회·재조회는 LLM/solver 호출이나 입력 변경을 일으키지 않는다. [화면·상태 계약](../architecture/parameter-evidence.md).
# 2026-11-04 설치 solver 입력 소비 계약

사전·template 응답에 추가된 파라미터는 전체 identity와 원문 literal/null을 기존 공통 adapter로 처리한다. 새 NUCL/phase anisotropy family는 표시명을 제공하고 NPHAT 밖의 행은 숨기되 저장 값을 삭제하지 않는다. INIT_STEP_WF는 기존 alloy 조성 변환을 적용하지 않는다. NUCL_MODEL의 LEGACY/SITE_LIST, NUCL_UNDERCOOLING의 NOMINAL/LOCAL은 설치 reader에서 확인한 선택지다. 모바일·데스크톱 모두 같은 처리다.

현재 입력 preview의 `422 SIMULATION_INPUT_VALIDATION_ERROR`와 `details.reason=parameter_identity_mismatch`는 기존 오류 표시로 전달한다. 버전이나 실제 입력 이름을 프론트에서 임의로 바꾸어 재시도하지 않는다. Lab 자체 사전/reader 불일치는 별도 운영 수정이 필요하다. [구현·검증 기록](../operations/solver-input-contract-20261104.md)을 참고한다.

## Imported research inputs and source review

Stage A adds owner-scoped research-input import/list/detail and message-bound research-evidence reads. The exact fields, limits, state meanings, request/response shapes and error codes are specified in [Research input API contract](research-inputs.md). Existing `POST /api/v1/chat-sessions/{sessionId}/messages` additionally accepts optional `researchSelection`; ordinary requests remain `{content}`. Imported selection, reviewed-reference selection and result context are mutually exclusive.


## Source draft review and application (Stage B)

Optional `researchDraftReview` chat requests and review receipts are exclusive with other selected contexts. Exact original draft application posts two hashes, then separate execution preparation and Job submission retain their existing contracts. See [research draft contract](research-drafts.md).


## Stage C literature comparison

Authenticated original-image upload/content and per-result comparison state: [contract](literature-comparison.md). Quantitative evidence adds explicitly distinct dominant-phase occupancy without changing legacy required fields.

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


## Solver 048242b 입력 편집 (2026-11-16)

현재 Lab 사전의 1,119개 항목을 PC·모바일 공용 ParameterPanel과 기존 저장/preview adapter로 처리한다. 서버의 배열 상한은 2,048개이며 새 identity를 FE에서 만들지 않는다. KIN_SLOWDOWN/LENGTH/FACET_ONLY/FACET_AR/FACET_STRENGTH의 `PHi_PHj` 입력은 계면 동역학 섹션으로 분류하고 각 상 쌍을 구분해 표시한다. 고상–고상 slowdown/length를 모상 쌍으로 제한하지 않는다. Facet-only의 모상·보조 파일 제약과 실제 계산 검증은 Lab/Solver가 담당한다.

입력 이름/순서, Fortran D 지수, null, 사전/template 버전과 저장 release 출처는 그대로 유지한다. `KIN_FACET_ONLY`의 정확한 `1`/`0` 값은 해당 정수 toggle로 편집하며 다른 정수는 text로 보존한다. NPHAT 밖의 상 쌍은 화면에서 숨기되 draft와 저장/preview body에서 삭제하지 않는다. 검증 오류가 연결된 필드는 기존 방식으로 표시한다. 조건 요약은 활성 상 쌍과 원문 값, 길이 단위 m, facet 강도 단위 DXL을 표시하고 동역학 배수를 계산하거나 실행 성공을 주장하지 않는다.

Lab 사전/reader 호환성 변경이 먼저 운영에 반영돼야 새 항목을 실제 catalog에서 선택할 수 있다. [구현·검증 기록](../operations/solver-contract-20261116.md)을 참조한다.


## 체크포인트 일시중지·재개 (2026-11-21)


세 경로 모두 로그인과 기존 `WorkbenchAccessService.find_accessible_simulation_execution`의 Job 접근 권한 확인을 거친다. API Job UUID를 Lab ID로 오인하지 않고 저장된 owner UUID와 `lab_job_id`로 상류를 호출한다.

| Method | 경로 | 결과 |
| --- | --- | --- |
| GET | `/api/v1/jobs/{job_id}/checkpoints` | Lab의 실제 상태와 제어 가능 여부 조회·동기화 |
| POST | `/api/v1/jobs/{job_id}/pause-requests` | 소유 Job 일시중지 요청 |
| POST | `/api/v1/jobs/{job_id}/resume-requests` | 같은 소유 Job 재개 요청 |

응답: `jobId`, `status` (`running|pausing|paused|resuming`, 조회 중 종료된 경우 `completed|failed|cancelled`), `checkpoint`, `latest`, `canPause`, `canResume`, `reason`. `checkpoint`는 nullable `snapshot`, `step`, `time`, `operationId`, `outputHistory`를 갖는다. API는 확인한 상태를 200으로 반환하며 클라이언트는 `status`를 읽어 진행 대기와 완료를 구분한다. Lab 409는 API 409로, 상류 장애·미배포·잘못된 Job 식별 응답은 502로 반환하며 성공 상태를 추정하지 않는다. POST timeout 후 GET으로 실제 상태를 조회한다.

MySQL `simulation_jobs.status` ENUM의 기존 순서를 유지하고 `pausing`, `paused`, `resuming`을 끝에 추가한다. startup의 기존 상태 보강 경계가 새 설치와 구버전 DB를 처리한다. 추가 테이블·입력 데이터 재작성은 없다. 상태 변경과 기존 `latest_progress_json.checkpoint`의 operation/phase 조건을 같은 UPDATE에 적용한다. 부모 상태와 실행 노드 집계는 새 상태 의미를 반영한다.

FE의 공용 `JobCheckpointControls`는 PC·모바일 Results footer에서 현재 실행 Job의 중단 버튼 바로 왼쪽에 표시한다. 우측 inspector의 진행 영역과 Job 목록에는 중복 표시하지 않는다. 클릭 후 상태와 체크포인트 단계를 조회하고 되감기·이전 출력 보존 안내를 표시한다. API adapter는 응답 Job ID·상태·단계·boolean을 검사한다. 비동기 hook은 중복 요청과 선택 변경 후 늦은 응답 적용을 막는다. 불명확한 POST 결과는 조회로 확인하고 오류를 유지한다. `paused`는 재개 가능한 nonterminal 상태다.

PC·모바일 공용 adapter의 대기 제한은 조회 GET 90초·일시중지/재개 POST 360초다. API의 Lab timeout 기본값 300초와 응답 전달 시간을 고려하며, 취소 signal과 불명확한 제어 결과의 GET 확인은 유지한다. POST를 자동 반복하지 않는다. 이는 NFS 복사 속도 개선을 뜻하지 않는다. [보관 병목과 검증](../operations/checkpoint-control-timeout-20261123.md)을 참고한다.

상태·파일 보존·실패 복구와 배포 한계는 [계약 문서](../operations/checkpoint-pause-20261121.md)를 따른다.

## 입력 초안의 실행 버전 연결 (0.12.0)

PC·모바일 공용 입력 화면은 수동 초안/빈 입력/첫 템플릿/파일 가져오기를 준비할 때 서버 Simulation 초안을 먼저 확보한다. API가 실행 버전을 자동 고정하며 브라우저는 버전을 추정하거나 내부 release ID를 전송하지 않는다.

- `GET /api/v1/simulation-parameter-dictionary`는 선택/null 허용 query `simulationId`(string, 1~64자)를 받는다. 화면은 선택 초안 ID를 전송하여 그 출처의 사전을 조회한다. 식별자 없는 조회도 허용한다.
- `POST /api/v1/simulation-input-payloads`는 필수 string `content`와 선택/null 허용 `simulationId`(string, 1~64자)를 받는다. 화면은 같은 초안 ID를 포함하고 응답의 기존 ordered parameter 계약을 계속 검증한다.
- template detail은 기존 `simulationId` query를 같은 초안에 연결한다. 새 초안이 생성된 직후에도 반환된 ID를 사용하여 비동기 state 반영을 기다리는 동안 live catalog가 섞이지 않게 한다.

기존 인증이 적용되고 없는 초안은 404, 소유권 거절은 403, 잘못된 context는 422다. 새 초안의 실행 버전을 확인하지 못하면 API 503을 기존 오류 UI에 표시한다. 무출처 기존 입력의 새 실행은 API 409이며 새 버전 초안이 필요하다. 새 파일 생성은 Lab의 실행 입력 준비 시점이므로 초안 생성 자체를 실행이나 일시중지 가능 상태로 표시하지 않는다.


### NAS 직접 업로드 자료

Lab Meeting API의 파일 응답은 NAS에서 직접 등록된 파일에 `uploaderAccountId: null`을 반환할 수 있다. 사이트 사용자가 올린 파일은 기존 사용자 UUID를 유지한다. NAS 원본도 기존 인증된 목록·메타데이터·다운로드·PDF 미리보기 API를 사용한다. 임의의 관리자 계정으로 업로더를 대체하지 않는다.

## Lab Meeting 공유 게시판

API 6.1.0의 폴더 DTO `isSharedBoard`로 NAS 환경별 루트 `Proposals`의 기존 folderId를 식별한다. FE DTO는 이전 API와 순차 배포가 가능하도록 필드를 선택 boolean으로 받고 누락은 일반 폴더로 취급한다. 화면 이름으로 Proposals를 추정하지 않는다. 기존 폴더·파일 API의 인증·업로드·다운로드·미리보기를 재사용하며 새 FE route/API는 만들지 않는다. PC·모바일 모두 Lab Meeting 제목과 폴더 목록 사이의 전체 너비 카드로 진입한다.

## 실행 단위 품질과 아카이브

결과 품질 경로는 모든 요청에 Bearer 인증과 `sessionId` 쿼리를 요구한다. 경로의 `resultId`와 세션이 현재 계정의 결과와 일치해야 한다.

- `GET /api/v1/results/{resultId}/quality-assessments`는 시간 역순 `items`를 반환한다. `limit`은 1~100이며 `offset`은 0부터 시작한다. 요약은 평가·결과·세션 ID, ISO 생성 시각, 정책 버전, 판정, 목표를 담는다. 서명된 ZIP의 과거 원본 평가는 선택적 `archivedAssessment`로 반환한다.
- 같은 경로에 `POST`하면 전체 평가를 반환한다. `goal`은 `review` 또는 `complete_solidification`이다. 선택적 `criteria`에는 명시한 목표만 들어간다. 상 이름, 순서, 성장률과 구간, 잔류 액상 한계, 계면 폭과 단위, 형상비, 결정립 지름 정의·범위와 단위, 평균 조성 열과 범위, 인접 행의 상분율 변화 한계를 지원한다. `frames`는 같은 결과의 원본 필드·성분·출력 번호·내용 버전·물리 시간 16개 이하다. 비교 시 `baselineSessionId`, `baselineResultId`, `baselineAssessmentId`를 함께 보낸다.
- `GET /api/v1/results/{resultId}/quality-assessments/{assessmentId}`는 당시 `summaryText`, `findings`, `evidence`, `coverage`, `source`, `assessedCodes`, 목표와 정책을 반환한다. 판정 값은 `normal`, `transient`, `suspect`, `failed`, `unable_to_evaluate`이다. 선택적 `localReview`는 근거와 연결된 로컬 모델 검토다. `comparison`이 있으면 기준 평가 ID, 수동 또는 승인 입력 연결, 목표 호환성과 전후 판정을 담는다.
- 위 상세 경로에 `/text`를 붙이면 UTF-8 `text/plain`으로 응답한다. 기존 ZIP 내보내기 요청은 선택한 `assessmentId`를 받을 수 있다. 생성된 서명 ZIP에서 해당 원본 평가를 `assessment/quality.json`, `assessment/quality.txt`로 확인할 수 있다.
- 인증/소유 범위, 미종료 결과, 변경된 원본, 중복·부적합 프레임, 서로 다른 실행 조건은 서버가 검증한다. FE는 요청한 결과·세션·평가와 원본 포인터의 일치 여부를 확인한다.

## 계면 두께 분석

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | `/api/v1/results/{result_id}/derived-outputs/interface-thickness` | Bearer + 결과 접근 권한 | 실행 중 저장 완료분 또는 완료·중지된 실험 전체의 두께 분석 접수 |
| GET | `/api/v1/results/{result_id}/derived-outputs/interface-thickness` | Bearer + 결과 접근 권한 | 분석 상태·진행률·요약 조회 |
| GET | `/api/v1/results/{result_id}/derived-outputs/interface-thickness/files/{filename}` | Bearer + 결과 접근 권한 | JSON·CSV·PNG 산출물 다운로드 |

요청·응답 전체 필드와 오류·단위·null·timeout 규칙은 [계면 두께 API 계약](interface-thickness.md)을 따른다.

## POST /api/phase-calculator/quality-reference (1.17.0)

실행 당시 AA 입력과 선택 TDB의 현재 원문으로 평형·Scheil을 함께 계산한다. 필수 필드·단위·유효 범위·hash·수렴 및 400/413/502/503/504 오류는 [전체 계약](quality-thermodynamics.md)을 따른다. 기존 Vercel `POST /api/phase_calculator`도 `mode=quality_reference`를 dispatch하며 기존 가능한 상 요청은 그대로 유지한다. 독립 JSON 계산 route는 서버의 개인 자료를 조회하지 않는다. 브라우저의 원본 조회·평가 이력 저장은 기존 Bearer 인증과 결과 연결 검사를 유지한다.

개인 작업은 `/api/v1/workbench-states/viewer/snapshots`의 GET 목록, POST 저장, 개별 GET·PUT·DELETE를 사용한다. 목록의 sessionId와 jobId로 저장한 세션·실행을 표시한다. [개인 작업 복원](../workspace-restoration.md)과 [실험 게시판 연동](experiment-posts.md)은 독립된 동작이다.

## 자동 실행 품질 평가 (2026-12-21)

완료 후 서버 자동 A1 판정, 실행 라벨, A2·A5 응고 결과, 케이스별 기준과 다운로드 계약은 [자동 품질 평가 명세](automatic-run-quality.md)를 따른다. 기존 수동 품질 팝업은 통합 보고서로 교체한다.
