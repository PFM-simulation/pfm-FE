# 수동 실험 게시판 계약 (API 7.0.0 / FE 1.0.0)

자동 NAS 실험 저장을 종료하고 기존 피드백 form/row/댓글/첨부 계약을 재사용한다. 실험은 `boardKind=experiment`, 기존 피드백은 `feedback`으로 분리한다. 모든 endpoint는 기존 Bearer 인증과 활성 계정 검사를 통과해야 한다. 데이터는 MySQL에 저장하며 Lab 결과 조회·스텝 전송·화면 자동 캡처를 수행하지 않는다.

## GET /api/v1/feedback-forms

Body/path 없음. Query: `page` 정수 ≥1 기본 1, `size` 정수 1..100 기본 20, `boardKind` 선택 `feedback|experiment` 기본 `feedback`. 해당 종류와 허용 역할로 필터한 뒤 페이지·total을 산출한다. 피드백 폴더 목록/하위 form 목록은 기존 피드백만 조회한다.

200 응답:
```json
{
  "items": [{
    "boardKind": "experiment", "allowedRoles": ["USER", "ADMIN", "KMU_CMSL"],
    "formId": "UUID", "folderId": "UUID", "name": "실험 게시판", "description": null,
    "createdBy": "사용자 UUID", "updatedBy": "사용자 UUID",
    "columns": [{
      "columnId": "UUID", "name": "제목", "dataType": "text", "description": null,
      "isRequired": true, "displayOrder": 0,
      "createdAt": "ISO datetime", "updatedAt": "ISO datetime"
    }],
    "createdAt": "ISO datetime", "updatedAt": "ISO datetime"
  }],
  "page": 1, "size": 20, "total": 1
}
```

formId/folderId/createdBy/updatedBy는 문자열 식별자, name은 문자열, description은 문자열 또는 null, columns는 위 전체 구조의 배열, 날짜는 문자열이다. column dataType enum은 `text|number|boolean|datetime|json|file`이다.

## POST /api/v1/feedback-forms

Query/path 없음. Body:
```json
{
  "boardKind": "experiment",
  "name": "실험 게시판",
  "description": "실험 기록과 의견",
  "allowedRoles": ["USER", "ADMIN", "KMU_CMSL"]
}
```

- name 필수 문자열 1..200자, description 선택 null/문자열 최대 2000자.
- boardKind 선택 enum, 생략하면 기존 feedback 관리 권한(ADMIN/KMU_CMSL)이 필요하다.
- allowedRoles 선택 배열, 기본 세 역할 전체. experiment는 세 역할을 중복 없이 모두 포함해야 한다.
- experiment 생성은 모든 인증 사용자에게 허용한다. 폴더 지정 생성은 거절한다.
- 201 응답은 GET items의 form 전체 구조다. 아래 표준 항목 10개(순서 0~9)를 폴더·form과 같은 트랜잭션에 생성한다. 실패 시 부분 form/컬럼을 남기지 않는다.

### 실험 게시판 표준 저장 항목 (API 9.1.0)

FE는 제목·내용 외 항목을 이름으로 7개 탭에 나눠 표시한다. 이름은 탭 분류 계약이므로 바꾸지 않는다. 모든 추가 항목은 선택 입력이며 file 항목은 기존 file cell 계약(JSON 배열 문자열, 파일당 1바이트~50MiB, 항목당 최대 10개)을 따른다.

| 순서 | 이름 | dataType | 필수 | FE 탭 | 설명 |
| --- | --- | --- | --- | --- | --- |
| 0 | 제목 | text | 예 | — | |
| 1 | 내용 | text | 예 | — | |
| 2 | 첨부파일 | file | 아니오 | 첨부파일 | 프레임별 미세조직 결과 이미지가 포함된 PPT |
| 3 | Input 파일 | file | 아니오 | Input | 시뮬레이션 입력 파일 및 계산 조건·파라미터 |
| 4 | CSV 파일 | file | 아니오 | CSV | 상분율, 시간-온도 및 농도 데이터 |
| 5 | 디렉터리 경로 | text | 아니오 | 경로·링크 | 서버 원본 계산·결과 저장 경로 |
| 6 | 웹사이트 주소 | text | 아니오 | 경로·링크 | 시뮬레이션 세션 링크 |
| 7 | 논문 PDF | file | 아니오 | 논문 | 참고 실험 논문 원본 |
| 8 | 품질 평가 보고서 | file | 아니오 | 품질 평가 | 품질 평가 결과 TXT 파일 (Quality_Report.txt) |
| 9 | 코드 버전 | text | 아니오 | 버전 정보 | 시뮬레이션 코드, 평가 에이전트 버전 및 Git commit |

기존 실험 게시판은 시작·lazy 스키마 보강(`ensure_experiment_board_columns`)에서 이름이 없는 항목만 현재 최대 순서 뒤에 추가한다. 기존 항목·값·순서는 바꾸지 않으며, 관리자가 삭제한 항목(삭제된 같은 이름 포함)은 다시 만들지 않는다. 게시판 행을 `FOR UPDATE`로 잠가 동시 시작에서 중복 생성을 막는다. 응답 DTO와 endpoint는 바뀌지 않는다.
- 같은 시각의 최초 작성으로 여러 form이 생겨도 종류별 통합 목록에 모두 표시한다.

## GET/PATCH/DELETE /api/v1/feedback-forms/{form_id}

form_id는 기존 문자열 식별자다. GET은 위 form 전체 구조를 200으로 반환한다. boardKind는 응답에 추가되며 PATCH 대상이 아니다. form/컬럼 관리 권한은 기존 ADMIN/KMU_CMSL에 한정한다. experiment의 allowedRoles를 축소하는 PATCH는 거절한다. 일반 사용자의 글 작성 권한이 form 설정 관리 권한을 의미하지 않는다.

## 게시글·댓글·첨부

기존 form 하위 계약을 그대로 사용한다.

- GET/POST `/api/v1/feedback-forms/{form_id}/rows`: 목록 또는 `{"values":{"제목 컬럼 UUID":"제목","내용 컬럼 UUID":"본문","첨부 컬럼 UUID":"[\"파일 UUID\"]"}}` 등록.
- PATCH/DELETE `/api/v1/feedback-forms/{form_id}/rows/{row_id}`: 작성자 수정, 작성자 또는 ADMIN 삭제.
- PATCH `/api/v1/feedback-forms/{form_id}/rows/{row_id}/status`: 기존 `{"status":"open|closed|emergency_error"}` 계약은 서버에 남는다. FE 1.20.0부터 실험의 해결·다시 열기 동작은 제공하지 않으며 모든 상태의 실험을 같은 목록에 표시한다. 연구자 피드백의 상태 전환은 유지한다.
- GET/POST `/api/v1/feedback-forms/{form_id}/rows/{row_id}/comments`: 해당 글 댓글. POST body는 `{"content":"댓글","attachmentIds":[]}`. 댓글 본문·파일·선택 슬라이드·멘션의 기존 검증을 유지한다.
- POST `/api/v1/feedback-forms/{form_id}/files`: 사용자가 선택한 multipart file만 업로드. 파일당 1바이트..50MiB, 글/댓글당 최대 10개. 기존 MySQL LONGBLOB 저장과 업로더/연결 권한을 사용한다.
- 파일 metadata/content 조회 및 삭제, 댓글 수정·삭제는 기존 피드백 계약과 동일하다. 보관한 시뮬레이션 원본의 접근 권한을 확대하지 않는다.

row 전체 구조:
```json
{
  "rowId":"UUID","formId":"UUID","authorUserId":"UUID","authorUserName":"작성자",
  "values":{"컬럼 UUID":"문자열 값"},"status":"open",
  "createdAt":"ISO datetime","updatedAt":"ISO datetime"
}
```
목록은 `{items:[row],page,size,total}`, 삭제는 `{formId,rowId,deleted:boolean}`이다. 등록 201, 조회·수정·상태·삭제 200. 작성자 이름 snapshot과 본문 문자열은 기존 계약대로 보존한다.

## 오류

공통 형식은 `{"error":{"code":"...","message":"...","details":{}}}`. FastAPI 형식/범위 검증은 422 detail 배열이다.

- 400 INVALID_ALLOWED_ROLES: 실험 게시판 공개 역할이 전체가 아니거나 중복됨.
- 400 EXPERIMENT_FOLDER_INVALID: 기존 피드백 폴더 안에 experiment를 생성하려 함.
- 401/403: 미인증·비활성 계정 또는 기존 관리/작성자 권한 위반.
- 404 NOT_FOUND: 없거나 접근할 수 없는 form/row/첨부.
- 422: 잘못된 boardKind, 빈 이름/values 등 DTO 검증 실패.
- 503 FEEDBACK_MIGRATION_UNAVAILABLE: 비파괴 스키마 보강 실패. 목록/쓰기 성공으로 표시하지 않는다.
- 그 외 첨부 크기·파일 연결·소유권·댓글·동시 수정 오류는 기존 피드백 계약을 유지한다.

## 폐지된 자동 저장

`POST /api/v1/experiment-saves`와 `POST /api/v1/experiment-saves/{save_id}/retry`는 인증·기존 DTO 검증 후 **410 EXPERIMENT_SAVE_RETIRED**를 반환한다. 큐 접수·원본 조회·NAS 쓰기는 하지 않는다. 응답 canRetry는 항상 false다. 기존 완료 자료의 GET/PNG/ZIP 단기 토큰 경로는 보존한다.

API 시작 시 실험 저장 worker를 생성·시작하지 않고 experiment_saves의 queued/saving만 failed로 바꾼다. lease_until은 null, error_message는 기능 종료 사유다. 완료 자료·DB 이력·NAS 파일·시뮬레이션 원본은 삭제하지 않는다. 이 처리는 새 API가 실제 배포될 때 적용된다. 이전 프로세스는 lease/progress 확인에서 실패하며 신규 버전으로 모든 API 인스턴스를 교체해야 한다.


## 실험 폴더와 파일 올리기 (FE 1.10.0)

실험 게시판과 시뮬레이션 안의 실험 모달에서 **새 폴더**를 눌러 조성별 폴더를 만든다. 현재 폴더 안에서 하위 폴더를 만들거나 이름으로 검색할 수 있다. 상단 경로에서 상위 폴더나 전체 폴더로 돌아간다. 기존 실험 글은 전체 폴더에 그대로 남는다.

관리자와 KMU_CMSL 사용자는 폴더 옆 휴지통이나 현재 폴더의 **폴더 삭제**를 눌러 빈 폴더를 삭제할 수 있다. 확인창에서 이름을 확인한 뒤 **삭제**를 누른다. 현재 폴더를 삭제하면 상위 폴더로 돌아간다. 전체 폴더와 기존 일반 게시판에는 삭제 버튼이 없다.

삭제 직전에 폴더 정보와 글 유무를 다시 조회한다. `DELETE /api/v1/feedback-forms/{formId}`는 API 9.8.0부터 실험 글이나 하위 폴더가 있으면 409 `EXPERIMENT_FOLDER_NOT_EMPTY`로 거절한다. 동시 등록도 보호할 수 있도록 API를 먼저 배포한다.

### 폴더 삭제 검증 기록 (2026-12-30)

- FE 1.24.0 개발 배포 `b0f3e648`에서 Chromium 1440px와 375px로 실험 게시판을 열었다. 격리한 게시판 응답으로 하위 폴더 보호, 취소 시 요청 없음, 빈 폴더 삭제 요청 한 번, 상위 폴더 복귀를 확인했다. 로컬 모달은 320px, 390px, 844px, 1440px에서 확인했다.
- API 9.8.0 개발 배포 `a63e203f`에서는 로그인 후 임시 폴더 두 개로 검증했다. 하위 폴더가 있을 때 409, 하위 폴더부터 지울 때 각각 200, 삭제 후 다시 조회할 때 404를 확인했다. 검증용 폴더는 모두 정리하고 로그아웃했다.
- FE 1.24.1은 문서와 공통 원칙 검토 기록만 보완한다. 운영 환경에서 실제 실험 글이나 폴더를 삭제하는 검증은 수행하지 않는다.

- **새 실험**으로 현재 위치에 실험 글을 작성한다. 제목, 내용, 첨부파일, Input, CSV, 경로·링크, 논문, 품질 평가, 버전 정보와 기존 댓글·편집·권한 계약을 유지한다.
- **파일 올리기**에서 저장할 항목을 선택하고 파일을 끌어 놓거나 선택한다. 지원하는 브라우저에서는 폴더 선택으로 하위 파일도 한 실험의 같은 항목에 첨부한다. PC의 하위 경로를 별도 게시판 폴더로 복제하지 않는다. 제목과 내용은 첫 선택에서 비어 있을 때만 채운다. 등록 전 수정하거나 다른 항목에 추가로 첨부할 수 있다.
- 기존 파일 API의 항목당 10개 및 파일당 1바이트~50MiB 제한을 적용한다. 파일 선택 시 임시 첨부한 뒤 등록 시 글에 연결하며, 취소하면 새로 올린 임시 첨부를 정리한다.

폴더 하나는 기존 실험 form 하나와 그 전용 저장 공간에 대응한다. POST /api/v1/feedback-forms에서 boardKind는 experiment, name은 폴더 이름, allowedRoles는 세 역할 전체다. description에 최상위는 `pfm-experiment-folder:v1:root`, 하위는 `pfm-experiment-folder:v1:<부모 formId>`를 기록한다. 설명이 이 규약에 해당하지 않는 기존 form은 루트 글 목록에 포함한다. 부모가 사라지면 최상위에서 찾을 수 있다. 같은 위치의 중복 이름은 생성 직전 목록에서 확인한다. 서버의 동시 생성 유일성은 보장하지 않는다.

목록은 모든 실험 form의 메타데이터를 페이지 단위로 수집하고 현재 위치의 form만 행을 조회한다. 실제 게시글과 파일은 해당 formId의 기존 rows 및 files API에 저장한다. 계정별 로컬 저장소, 연구 피드백의 폴더 API, 랩미팅 저장소는 사용하지 않는다. 구버전 FE는 새 폴더 안의 글도 통합 목록에 표시한다.

## 실험 게시판 연동과 개인 저장 (FE 1.23.0)

**작업 저장**은 본인의 화면을 저장한다. 이전에 발급한 개인 복원 링크를 열 때도 현재 권한과 원본을 확인한다.

PC·모바일의 세션 제목 모달에 **실험 게시판에 연동** 체크를 기본으로 켠다. 모달을 새로 열면 다시 켜지며, 끄면 세션만 만든다. 최초 진입 화면과 워크스페이스의 새 세션 모달에 동일하게 적용한다. 기존 세션 열기·조회, 결과 가져오기와 이름 모달을 거치지 않는 내부 생성에는 게시를 추가하지 않는다.

1. 명시적인 생성 제출로 POST `/api/v1/chat-sessions`에 `{title}`을 보낸다.
2. 성공했고 체크되어 있으면 experiment form 목록을 완전히 조회한다. 폴더 표시가 없는 `실험 게시판` form을 찾아 GET으로 현재 필드를 확인한다. 없으면 기존 일반 실험 등록과 같은 이름·설명·전체 역할로 form을 생성한다.
3. 제목·내용·웹사이트 주소 text 필드가 각각 하나인지 확인하고 POST rows에 values를 보낸다. 제목은 저장된 세션 제목, 내용은 실험 기록 안내, 웹사이트 주소는 현재 FE origin의 `/simulation2?session=<sessionId>`다. 원본 세션·결과의 권한은 확대하지 않는다.
4. 세션을 연다. 게시 응답 실패나 표준 필드 누락 시에도 만든 세션을 열고 **게시글 생성 결과를 확인하지 못했습니다. 실험 게시판을 확인해 주세요.**를 알린다. 서버에 글이 저장됐으나 응답만 유실됐을 수 있으므로 자동 재시도나 세션 재생성을 하지 않는다.

두 POST는 서버 트랜잭션이 아니다. 모달은 처리 중 중복 제출을 막으며, 계정 변경·화면 이탈 이후 후속 쓰기를 중단한다. 세션 생성 자체가 실패하면 게시 요청은 하지 않는다. 사용자 정의 필수 필드를 채울 수 없으면 게시만 실패 처리하고 필드를 임의로 변경하지 않는다. 아직 실행 전이므로 코드 버전·품질 결과를 만들어 넣지 않으며 선택 필드는 빈 값이다. 세션 이름 변경·삭제를 기존 게시글에 동기화하는 기능은 포함하지 않는다.

실험 화면의 목록·상세·편집·삭제·오류·페이지 접근성 문구는 **실험**으로 통일한다. Open/Closed 분류와 해결·다시 열기 버튼을 제거하고 과거 closed 글도 같은 목록에 남긴다. 저장된 상태와 댓글·파일은 수정하지 않는다. 완료한 실행의 RP2 계면 품질 라벨과 그래프는 연결 글의 품질 평가 탭에서 확인한다.

`GET /api/v1/experiment-quality/capabilities`가 `sessionLinking`, `automaticEvaluation`을 지원하면 행 생성에 `linkedSessionId`를 전달한다. `executionFileSharing`도 지원할 때만 `shareExecutionFiles: true`를 추가한다. API는 완료한 실행별 실제 Input 파일과 통합 CSV를 표준 파일 셀에 추가하고 검증한 Solver Git 커밋과 Runtime 릴리스를 코드 버전에 기록한다. 파일당 50 MiB, 셀당 10개 제한을 적용한다. 보고서의 `filesPublished`는 게시 완료 시 true, 대기 시 false, 파일 공유를 선택하지 않은 경우 null이다. 기존 연결은 과거에 허용한 범위를 유지한다.
