# Feedback Frontend Development Guide

이 문서는 프론트엔드 개발팀이 추가된 피드백 계열 기능을 화면에 연결할 때 필요한 API 호출 순서, 권한, 상태 처리 규칙을 정리한다.

대상 기능은 두 가지다.

- AI assistant 채팅 메시지 좋아요/싫어요 피드백
- 시뮬레이션 job 기반 feedback form, 질문 column, row 데이터 공유 기능

## 공통 규칙

- 모든 API prefix는 `/api/v1` 이다.
- 인증이 필요한 API는 `Authorization: Bearer {accessToken}` 헤더를 사용한다.
- JSON 필드는 camelCase로 주고받는다.
- 시간 필드는 ISO-8601 문자열이다.
- 서버 내부 권한 enum은 `USER`, `ADMIN`, `KMU_CMSL` 이다.
- 로그인과 `GET /api/v1/auth/me` 응답의 `role` 값은 소문자 `user`, `admin`, `kmu_cmsl` 로 내려온다.
- 프론트에서 피드백 관리 가능 역할은 `admin`, `kmu_cmsl` 로 판단한다.
- 일반 인증 사용자는 feedback form과 row를 읽을 수 있지만, form/column 관리와 row 작성은 할 수 없다.

프론트 권한 계산 예시는 다음과 같다.

```ts
const canUseFeedbackAdminFeature =
  currentUser.role === "admin" || currentUser.role === "kmu_cmsl";

const canEditFeedbackRow = (row: FeedbackFormRow) =>
  canUseFeedbackAdminFeature && row.authorUserId === currentUser.accountId;

const canRateAiMessage = (message: ChatMessage) =>
  canUseFeedbackAdminFeature && message.role === "assistant";
```

## AI 채팅 메시지 피드백

### 화면 적용 위치

채팅 메시지 목록에서 `role === "assistant"` 인 메시지에만 좋아요/싫어요 버튼을 노출한다. `user` 권한 사용자는 버튼을 숨기거나 disabled 처리한다.

현재 메시지 목록 응답에는 사용자가 이미 누른 피드백 상태나 전체 집계가 포함되지 않는다. 따라서 화면은 다음 중 하나로 처리한다.

- 사용자가 누른 직후의 상태만 로컬 UI state로 유지한다.
- 화면 reload 후에는 선택 상태를 알 수 없으므로 기본 미선택 상태로 보여준다.

피드백 취소 API는 없다. 사용자가 아직 누르지 않은 상태는 API를 호출하지 않는 것으로 표현한다. 이미 누른 뒤 반대 반응으로 바꾸는 것은 같은 API에 `LIKE` 또는 `DISLIKE` 를 다시 보내면 된다.

### API

```http
PUT /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback
Authorization: Bearer {accessToken}
Content-Type: application/json
```

Request body:

```json
{
  "feedbackType": "LIKE"
}
```

`feedbackType` 값:

- `LIKE`
- `DISLIKE`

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

### 프론트 처리 규칙

- `messageId`는 `GET /api/v1/chat-sessions/{sessionId}/messages` 또는 메시지 전송 응답의 assistant message에서 받은 값을 사용한다.
- assistant 메시지가 아닌 메시지에 요청하면 `400 VALIDATION_ERROR` 가 발생한다.
- 세션에 접근할 수 없거나 권한이 없으면 `403 FORBIDDEN` 이 발생한다.
- 같은 사용자가 같은 assistant 메시지에 다시 요청하면 새 row를 만들지 않고 기존 row를 갱신한다.
- 응답의 `feedbackType`을 기준으로 버튼 selected 상태를 갱신한다.

Fetch 예시:

```ts
async function saveAiMessageFeedback(
  sessionId: string,
  messageId: string,
  feedbackType: "LIKE" | "DISLIKE",
  accessToken: string,
) {
  const response = await fetch(
    `/api/v1/chat-sessions/${sessionId}/messages/${messageId}/feedback`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ feedbackType }),
    },
  );

  if (!response.ok) {
    throw await response.json();
  }

  return response.json() as Promise<ChatMessageFeedback>;
}
```

## Feedback Form 데이터 모델

feedback form은 Google Sheet처럼 보이지만 DB 구조는 세 단계다.

- `FeedbackForm`: sheet 자체
- `FeedbackFormColumn`: 질문 column metadata
- `FeedbackFormRow`: 실제 row 답변

중요한 점은 row 값이 모두 문자열이라는 것이다. `column.dataType`은 화면 표시와 프론트 해석용 metadata이며, 서버는 cell 값을 타입 변환해서 저장하지 않는다.

지원 dataType:

- `text`
- `number`
- `boolean`
- `datetime`
- `json`

TypeScript 예시:

```ts
type FeedbackColumnDataType = "text" | "number" | "boolean" | "datetime" | "json";

interface FeedbackFormColumn {
  columnId: string;
  name: string;
  dataType: FeedbackColumnDataType;
  description: string | null;
  isRequired: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface FeedbackForm {
  formId: string;
  name: string;
  description: string | null;
  createdBy: string;
  updatedBy: string;
  columns: FeedbackFormColumn[];
  createdAt: string;
  updatedAt: string;
}

interface FeedbackFormRow {
  rowId: string;
  formId: string;
  authorUserId: string;
  jobId: string;
  values: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}
```

`FeedbackFormRow.values`의 key는 `columnId`이고 value는 항상 string이다.

예시:

```json
{
  "rowId": "row-uuid",
  "formId": "form-uuid",
  "authorUserId": "account-uuid",
  "jobId": "job-uuid",
  "values": {
    "column-alloy": "Al-Si",
    "column-cooling-rate": "-10",
    "column-comment": "재실험 필요"
  },
  "createdAt": "2026-07-11T12:30:00Z",
  "updatedAt": "2026-07-11T12:30:00Z"
}
```

## Feedback Form 화면 흐름

### 1. Form 목록 화면

```http
GET /api/v1/feedback-forms?page=1&size=20
Authorization: Bearer {accessToken}
```

Response:

```json
{
  "items": [
    {
      "formId": "form-uuid",
      "name": "Al-Si feedback",
      "description": "Al-Si 합금 실험 피드백 sheet",
      "createdBy": "account-uuid",
      "updatedBy": "account-uuid",
      "columns": [],
      "createdAt": "2026-07-11T12:00:00Z",
      "updatedAt": "2026-07-11T12:00:00Z"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

인증된 사용자는 모두 목록을 읽을 수 있다. form 생성 버튼은 `admin`, `kmu_cmsl` 에게만 노출한다.

### 2. Form 생성/수정/삭제

생성:

```http
POST /api/v1/feedback-forms
```

```json
{
  "name": "Al-Si feedback",
  "description": "Al-Si 합금 실험 피드백 sheet"
}
```

수정:

```http
PATCH /api/v1/feedback-forms/{formId}
```

```json
{
  "name": "Al-Si revised feedback",
  "description": "설명 변경"
}
```

삭제:

```http
DELETE /api/v1/feedback-forms/{formId}
```

```json
{
  "formId": "form-uuid",
  "deleted": true
}
```

삭제는 soft delete다. 삭제된 form은 목록과 상세 조회에서 제외된다.

### 3. 질문 Column 관리

Column 추가:

```http
POST /api/v1/feedback-forms/{formId}/columns
```

```json
{
  "name": "Cooling rate",
  "dataType": "number",
  "description": "냉각 속도",
  "isRequired": true,
  "displayOrder": 10
}
```

Column 수정:

```http
PATCH /api/v1/feedback-forms/{formId}/columns/{columnId}
```

```json
{
  "name": "Cooling rate",
  "dataType": "text",
  "isRequired": false,
  "displayOrder": 20
}
```

Column 삭제:

```http
DELETE /api/v1/feedback-forms/{formId}/columns/{columnId}
```

```json
{
  "formId": "form-uuid",
  "columnId": "column-uuid",
  "deleted": true
}
```

Column 삭제도 soft delete다. 기존 cell 값은 물리 삭제하지 않지만 삭제된 column은 form 상세와 row 조회에서 제외된다.

### 4. Sheet 화면 렌더링

Sheet 화면 진입 시 먼저 form 상세를 조회한다.

```http
GET /api/v1/feedback-forms/{formId}
```

이 응답의 `columns`를 `displayOrder`, `createdAt` 순서대로 헤더에 렌더링한다. row는 별도 API로 조회한다.

```http
GET /api/v1/feedback-forms/{formId}/rows?page=1&size=20
```

필터:

- `jobId`: 특정 simulation job에 연결된 row만 조회
- `authorUserId`: 특정 작성자 row만 조회

예시:

```http
GET /api/v1/feedback-forms/{formId}/rows?jobId=job-uuid&page=1&size=50
```

프론트 렌더링 규칙:

- 각 cell은 `row.values[column.columnId] ?? ""` 로 읽는다.
- `dataType`은 input 컴포넌트 선택에만 사용한다.
- 서버 저장값은 string이므로 submit 전에 모든 값을 문자열로 변환한다.
- `number`, `boolean`, `datetime`, `json` 타입 검증을 프론트에서 하더라도 서버는 타입 의미를 강제하지 않는다.
- 시스템은 row 값이 job의 실제 합금, 조성, 파라미터와 일치하는지 검증하지 않는다.

### 5. 시뮬레이션 job에서 Form으로 이동

시뮬레이션이 완료, 실패, 취소 또는 임의 종료된 뒤 클라이언트는 대상 `jobId`를 들고 feedback form 화면으로 이동한다.

권장 흐름:

1. job 상세 또는 결과 화면에서 `jobId`를 확보한다.
2. `GET /api/v1/feedback-forms` 로 사용자가 선택 가능한 form 목록을 보여준다.
3. 사용자가 form을 선택하면 `GET /api/v1/feedback-forms/{formId}` 와 `GET /api/v1/feedback-forms/{formId}/rows?jobId={jobId}` 를 호출한다.
4. 새 row 작성 시 request body에 같은 `jobId`를 넣는다.

### 6. Row 작성

```http
POST /api/v1/feedback-forms/{formId}/rows
```

```json
{
  "jobId": "job-uuid",
  "values": {
    "column-alloy": "Al-Si",
    "column-cooling-rate": "-10",
    "column-comment": "재실험 필요"
  }
}
```

서버 처리 규칙:

- 작성자 UUID는 access token의 현재 사용자로 저장된다.
- `jobId`는 존재 여부만 검증한다.
- 필수 column은 row 생성 시 `values[columnId]`가 없거나 빈 문자열이면 `400 VALIDATION_ERROR`가 발생한다.
- 존재하지 않거나 삭제된 columnId가 포함되면 `400 VALIDATION_ERROR`가 발생한다.

### 7. Row 수정/삭제

수정:

```http
PATCH /api/v1/feedback-forms/{formId}/rows/{rowId}
```

```json
{
  "values": {
    "column-comment": "재실험 완료"
  }
}
```

PATCH는 전달한 column 값만 추가 또는 갱신한다. 기존 row의 다른 column 값은 그대로 유지된다.

삭제:

```http
DELETE /api/v1/feedback-forms/{formId}/rows/{rowId}
```

```json
{
  "formId": "form-uuid",
  "rowId": "row-uuid",
  "deleted": true
}
```

수정/삭제 버튼 노출 조건:

- 현재 사용자가 `admin` 또는 `kmu_cmsl`
- 현재 사용자의 `accountId`가 `row.authorUserId`와 동일

`admin`, `kmu_cmsl` 이더라도 타인이 작성한 row는 수정하거나 삭제할 수 없다.

## API 요약

| 기능 | Method | Path | 권한 |
| --- | --- | --- | --- |
| AI 메시지 피드백 저장/갱신 | PUT | `/api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback` | `admin`, `kmu_cmsl` |
| form 목록 조회 | GET | `/api/v1/feedback-forms` | 인증 사용자 |
| form 생성 | POST | `/api/v1/feedback-forms` | `admin`, `kmu_cmsl` |
| form 상세 조회 | GET | `/api/v1/feedback-forms/{formId}` | 인증 사용자 |
| form 수정 | PATCH | `/api/v1/feedback-forms/{formId}` | `admin`, `kmu_cmsl` |
| form 삭제 | DELETE | `/api/v1/feedback-forms/{formId}` | `admin`, `kmu_cmsl` |
| column 추가 | POST | `/api/v1/feedback-forms/{formId}/columns` | `admin`, `kmu_cmsl` |
| column 수정 | PATCH | `/api/v1/feedback-forms/{formId}/columns/{columnId}` | `admin`, `kmu_cmsl` |
| column 삭제 | DELETE | `/api/v1/feedback-forms/{formId}/columns/{columnId}` | `admin`, `kmu_cmsl` |
| row 목록 조회 | GET | `/api/v1/feedback-forms/{formId}/rows` | 인증 사용자 |
| row 작성 | POST | `/api/v1/feedback-forms/{formId}/rows` | `admin`, `kmu_cmsl` |
| row 수정 | PATCH | `/api/v1/feedback-forms/{formId}/rows/{rowId}` | `admin`, `kmu_cmsl` + 작성자 본인 |
| row 삭제 | DELETE | `/api/v1/feedback-forms/{formId}/rows/{rowId}` | `admin`, `kmu_cmsl` + 작성자 본인 |

## 주요 에러 처리

공통적으로 인증 실패는 `401 UNAUTHORIZED`, 권한 부족은 `403 FORBIDDEN`, 대상 없음은 `404 NOT_FOUND` 로 처리한다.

프론트에서 별도 메시지가 필요한 케이스:

- `400 VALIDATION_ERROR`: 필수 column 누락, 존재하지 않는 columnId 포함, assistant가 아닌 메시지에 AI 피드백 요청
- `403 FORBIDDEN`: 일반 사용자가 관리 기능 사용, 또는 타인의 row 수정/삭제 시도
- `404 NOT_FOUND`: form, column, row, session, message, job이 없거나 soft delete로 조회 대상에서 제외됨
- `422`: request body 형식 오류 또는 enum 값 오류

## QA 체크리스트

- `user`는 feedback form 목록과 row를 볼 수 있지만 생성/수정/삭제 버튼이 보이지 않는다.
- `admin`, `kmu_cmsl`은 form과 column을 생성/수정/삭제할 수 있다.
- `admin`, `kmu_cmsl`은 row를 작성할 수 있다.
- 작성자가 아닌 row는 `admin`, `kmu_cmsl`이라도 수정/삭제 버튼이 보이지 않는다.
- row 작성 시 모든 value가 string으로 전송된다.
- column의 `dataType`을 바꿔도 기존 row 값이 깨지지 않는다.
- AI 좋아요/싫어요 버튼은 assistant 메시지에만 보인다.
- AI 피드백을 누르지 않은 경우 API를 호출하지 않는다.
- AI 피드백을 LIKE에서 DISLIKE로 바꾸면 같은 endpoint를 다시 호출하고 응답값으로 UI state를 갱신한다.
