# API Specification

## 공통 규칙

- 모든 REST API 기본 경로는 `/api/v1` 이다.
- JSON 요청과 응답 필드명은 camelCase를 사용한다.
- 외부에 노출되는 식별자는 모두 UUID 문자열이다.
- 날짜/시간 필드는 FastAPI/Pydantic 기본 `datetime` 직렬화 문자열로 반환된다.
- 보호된 엔드포인트는 `Authorization: Bearer {accessToken}` 헤더가 필요하다.
- FastAPI Swagger UI (`/docs`) 에서 보호된 엔드포인트를 테스트할 때는 우상단 `Authorize` 버튼에 로그인 API가 반환한 `accessToken` 값만 입력한다.
- `/docs` 의 Bearer 보안 스키마는 `Authorization: Bearer {accessToken}` 헤더를 자동으로 추가한다.
- 인증 계정 정보는 `AuthenticationDependency`가 검증 후 `request.state.authenticated_account_dto`에 저장한다.
- 워크벤치 리소스는 본인 소유자 또는 관리자만 접근할 수 있다.
- 관리자 API와 시스템 API는 인증 후 서비스 계층에서 관리자 권한을 추가 검증한다.
- 본문과 쿼리의 기본 타입 검증은 FastAPI/Pydantic이 수행하며, 형식 오류는 기본적으로 `422 Unprocessable Entity`를 반환한다.

## 공통 에러 응답

애플리케이션 예외는 아래 JSON 구조로 응답한다.

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "사용자 메시지",
    "details": {}
  }
}
```

- `error.code`: 애플리케이션 에러 코드
- `error.message`: 사용자에게 전달할 메시지
- `error.details`: 부가 정보 객체, 없으면 빈 객체

## 공통 에러 코드

- `UNAUTHORIZED`: Authorization 헤더 누락, Bearer 형식 오류, 세션 없음, 로그인 실패
- `FORBIDDEN`: 비활성 계정 또는 권한 부족
- `NOT_FOUND`: 조회 대상 리소스 없음
- `VALIDATION_ERROR`: 서비스 계층 비즈니스 검증 실패
- `CONFLICT`: 현재 상태에서 허용되지 않는 요청
- `UPSTREAM_LAB_ERROR`: Lab Server 또는 시각화 업스트림 호출 실패
- `AUTHENTICATED_ACCOUNT_NOT_IN_REQUEST_CONTEXT`: 인증 컨텍스트 누락

## Enum 값

- 계정 요청 상태: `pending`, `approved`, `rejected`
- 사용자 역할: `user`, `admin`
- 사용자 상태: `active`, `inactive`
- 대화 세션 상태: `active`, `closed`
- 메시지 역할: `user`, `assistant`, `system`
- 시뮬레이션 상태: `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- 실행 작업 상태: `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`
- 결과 상태: `completed`, `failed`
- 결과 파일 타입: `input`, `output`, `log`, `metadata`, `image`, `other`
- 시각화 상태: `created`, `active`, `closed`, `failed`

## POST /api/v1/account-requests

설명:
공개 사용자가 관리자 승인형 계정 생성 요청을 등록한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `name` (`string`, required, 2~100자): 신청자 이름
- `userId` (`string`, required, 4~50자): 로그인 아이디
- `password` (`string`, required, 8~100자): 평문 비밀번호
- `organization` (`string`, optional, 최대 150자): 소속 기관
- `purpose` (`string`, required, 2자 이상): 사용 목적

Response `201 Created`:

```json
{
  "requestId": "uuid",
  "name": "홍길동",
  "userId": "hong-user",
  "organization": "Kookmin University",
  "purpose": "PFM simulation study",
  "status": "pending",
  "requestedAt": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `requestId`: 계정 요청 UUID
- `name`: 신청자 이름
- `userId`: 요청한 로그인 아이디
- `organization`: 소속 기관
- `purpose`: 사용 목적
- `status`: 계정 요청 상태
- `requestedAt`: 요청 생성 시각

Status Code:
- `201`: 계정 요청 생성 성공
- `409`: 이미 동일 로그인 아이디 계정이 있거나 같은 로그인 아이디의 `pending` 요청이 존재함
- `422`: 요청 본문 형식 오류

Error:
- `CONFLICT`: 중복 로그인 아이디 또는 처리 중인 계정 요청 존재

## GET /api/v1/account-requests/me

설명:
로그인 아이디 기준으로 가장 최근 계정 요청 상태를 조회한다.

Request Path:
- 없음

Request Query:
- `userId` (`string`, required): 조회 대상 로그인 아이디

Request Body:
- 없음

Response `200 OK`:

```json
{
  "requestId": "uuid",
  "userId": "hong-user",
  "status": "approved",
  "requestedAt": "2026-04-01T00:00:00Z",
  "reviewedAt": "2026-04-02T00:00:00Z"
}
```

Response Fields:
- `requestId`: 계정 요청 UUID
- `userId`: 요청한 로그인 아이디
- `status`: 최신 요청 상태
- `requestedAt`: 요청 생성 시각
- `reviewedAt`: 관리자 검토 시각, 미검토면 `null`

Status Code:
- `200`: 조회 성공
- `404`: 해당 로그인 아이디의 요청 이력이 없음
- `422`: 쿼리 파라미터 형식 오류

Error:
- `NOT_FOUND`: 계정 요청 정보 없음

## POST /api/v1/auth/login

설명:
승인된 계정으로 로그인하고 세션 토큰을 발급한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `userId` (`string`, required, 4~50자): 로그인 아이디
- `password` (`string`, required, 8~100자): 평문 비밀번호

Response `200 OK`:

```json
{
  "accessToken": "session-token",
  "refreshToken": "session-token",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "userId": "account-uuid",
    "loginId": "hong-user",
    "name": "홍길동",
    "organization": "Kookmin University",
    "role": "user",
    "status": "active"
  }
}
```

Response Fields:
- `accessToken`: 인증 헤더에 사용하는 세션 토큰
- `refreshToken`: 현재 구현에서는 `accessToken`과 동일한 세션 토큰
- `tokenType`: 항상 `Bearer`
- `expiresIn`: 세션 만료 초 단위, 현재 `3600`
- `user.userId`: 사용자 계정 UUID
- `user.loginId`: 로그인 아이디
- `user.name`: 사용자 이름
- `user.organization`: 소속 기관
- `user.role`: 사용자 역할
- `user.status`: 사용자 상태

Status Code:
- `200`: 로그인 성공
- `401`: 로그인 아이디 또는 비밀번호 오류
- `403`: 비활성 계정
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 자격 증명 불일치
- `FORBIDDEN`: 비활성 계정

## GET /api/v1/auth/me

설명:
현재 인증된 계정의 프로필을 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "userId": "account-uuid",
  "loginId": "hong-user",
  "name": "홍길동",
  "organization": "Kookmin University",
  "role": "user",
  "status": "active"
}
```

Response Fields:
- `userId`: 사용자 계정 UUID
- `loginId`: 로그인 아이디
- `name`: 사용자 이름
- `organization`: 소속 기관
- `role`: 사용자 역할
- `status`: 사용자 상태

Status Code:
- `200`: 조회 성공
- `401`: 인증 헤더 또는 세션 검증 실패
- `403`: 비활성 계정

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 계정

## GET /api/v1/admin/account-requests

설명:
관리자가 계정 요청 목록을 조회한다.

Request Path:
- 없음

Request Query:
- `status` (`string`, optional): `pending`, `approved`, `rejected` 중 하나
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "requestId": "uuid",
      "name": "홍길동",
      "userId": "hong-user",
      "organization": "Kookmin University",
      "purpose": "PFM simulation study",
      "status": "pending",
      "requestedAt": "2026-04-01T00:00:00Z"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

Response Fields:
- `items[].requestId`: 계정 요청 UUID
- `items[].name`: 신청자 이름
- `items[].userId`: 요청한 로그인 아이디
- `items[].organization`: 소속 기관
- `items[].purpose`: 사용 목적
- `items[].status`: 계정 요청 상태
- `items[].requestedAt`: 요청 생성 시각
- `page`: 현재 페이지
- `size`: 페이지 크기
- `total`: 전체 요청 수

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 비활성 계정
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 계정
- `FORBIDDEN`: 관리자 권한 없음

## POST /api/v1/chat-sessions

설명:
인증된 사용자가 새로운 대화 세션을 생성한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `title` (`string`, required, 1~200자): 세션 제목

Response `201 Created`:

```json
{
  "sessionId": "session-uuid",
  "title": "Al-Si planning",
  "status": "active",
  "linkedSimulationId": null,
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `sessionId`: 대화 세션 UUID
- `title`: 세션 제목
- `status`: 세션 상태
- `linkedSimulationId`: 연결된 시뮬레이션 UUID, 없으면 `null`
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

Status Code:
- `201`: 생성 성공
- `401`: 인증 실패
- `403`: 비활성 계정
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 계정

## GET /api/v1/chat-sessions

설명:
현재 사용자의 대화 세션 목록을 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "sessionId": "session-uuid",
      "title": "Al-Si planning",
      "status": "active",
      "linkedSimulationId": "simulation-uuid",
      "createdAt": "2026-04-01T00:00:00Z",
      "updatedAt": "2026-04-01T00:10:00Z"
    }
  ]
}
```

Response Fields:
- `items[].sessionId`: 대화 세션 UUID
- `items[].title`: 세션 제목
- `items[].status`: 세션 상태
- `items[].linkedSimulationId`: 연결된 시뮬레이션 UUID, 없으면 `null`
- `items[].createdAt`: 생성 시각
- `items[].updatedAt`: 마지막 수정 시각

현재 구현 규칙:
- 응답 정렬은 `updatedAt DESC`, `createdAt DESC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 비활성 계정

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 비활성 계정

## GET /api/v1/chat-sessions/{sessionId}

설명:
대화 세션 상세 정보를 조회한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "sessionId": "session-uuid",
  "title": "Al-Si planning",
  "status": "active",
  "linkedSimulationId": "simulation-uuid",
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `sessionId`: 대화 세션 UUID
- `title`: 세션 제목
- `status`: 세션 상태
- `linkedSimulationId`: 연결된 시뮬레이션 UUID, 없으면 `null`
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 소유자 또는 관리자 아님
- `404`: 세션 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음

## GET /api/v1/chat-sessions/{sessionId}/messages

설명:
대화 세션 메시지 목록을 조회한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "messageId": "message-uuid",
      "role": "user",
      "content": "cooling rate is 100",
      "createdAt": "2026-04-01T00:00:00Z"
    }
  ]
}
```

Response Fields:
- `items[].messageId`: 메시지 UUID
- `items[].role`: 메시지 역할
- `items[].content`: 메시지 본문
- `items[].createdAt`: 메시지 생성 시각

현재 구현 규칙:
- 응답 정렬은 `messageOrder ASC`, `createdAt ASC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 세션 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음

## POST /api/v1/chat-sessions/{sessionId}/messages

설명:
사용자 메시지를 저장하고, 연결 시뮬레이션이 없으면 자동으로 초안을 보장한 뒤 LLM 보조 응답 생성을 시도한다.

Request Path:
- `sessionId` (`string`, required): 대화 세션 UUID

Request Query:
- 없음

Request Body:
- `content` (`string`, required, 1자 이상): 사용자 메시지 본문

Response `201 Created`:

```json
{
  "userMessage": {
    "messageId": "user-message-uuid",
    "role": "user",
    "content": "cooling rate is 100",
    "createdAt": "2026-04-01T00:00:00Z"
  },
  "assistantMessage": {
    "messageId": "assistant-message-uuid",
    "role": "assistant",
    "content": "현재까지 정리된 파라미터를 반영했습니다. 격자 크기와 출력 간격을 더 정하면 실행 가능 여부를 정확히 확인할 수 있습니다.",
    "createdAt": "2026-04-01T00:00:01Z"
  },
  "simulationDraft": {
    "simulationId": "simulation-uuid",
    "status": "draft"
  }
}
```

Response Fields:
- `userMessage.messageId`: 저장된 사용자 메시지 UUID
- `userMessage.role`: 항상 `user`
- `userMessage.content`: 사용자 메시지 본문
- `userMessage.createdAt`: 저장 시각
- `assistantMessage`: 보조 응답 메시지 객체 또는 `null`
- `assistantMessage.messageId`: 보조 응답 메시지 UUID
- `assistantMessage.role`: 항상 `assistant`
- `assistantMessage.content`: 보조 응답 본문
- `assistantMessage.createdAt`: 보조 응답 저장 시각
- `simulationDraft.simulationId`: 세션에 연결된 시뮬레이션 UUID
- `simulationDraft.status`: 연결된 시뮬레이션 상태

현재 구현 규칙:
- 먼저 사용자 메시지를 저장한다.
- 세션에 연결된 시뮬레이션이 없으면 세션 제목 기준 `draft` 시뮬레이션을 생성한다.
- 연결된 시뮬레이션의 현재 파라미터와 최신 사용자 메시지를 LLM 서버 `/llm-api/v1/check-param` 으로 전달한다.
- `llm_msg` 는 보조 응답 메시지로 저장된다.
- `current_param` 이 반환되면 연결된 시뮬레이션 초안에 즉시 반영된다.
- LLM 서버 호출 실패 시에는 로컬 검증 메시지를 보조 응답으로 저장한다.

Status Code:
- `201`: 메시지 저장 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 세션 없음
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음

## POST /api/v1/simulations

설명:
사용자가 시뮬레이션 초안을 생성한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- `title` (`string`, required, 1~200자): 시뮬레이션 제목
- `chatSessionId` (`string`, optional): 연결할 대화 세션 UUID

Response `201 Created`:

```json
{
  "simulationId": "simulation-uuid",
  "title": "Al-Si solidification",
  "status": "draft",
  "chatSessionId": "session-uuid",
  "simulationType": null,
  "alloySystem": null,
  "composition": null,
  "parameters": {},
  "isExecutable": false,
  "missingFields": [
    "simulationType",
    "alloySystem",
    "composition",
    "coolingRate",
    "dimension",
    "gridSize"
  ],
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `simulationId`: 시뮬레이션 UUID
- `title`: 시뮬레이션 제목
- `status`: 시뮬레이션 상태
- `chatSessionId`: 연결된 대화 세션 UUID, 없으면 `null`
- `simulationType`: 시뮬레이션 타입
- `alloySystem`: 합금계
- `composition`: 조성 정보 객체
- `parameters`: 세부 파라미터 객체
- `isExecutable`: 실행 가능 여부
- `missingFields`: 실행을 위해 누락된 필드 이름 목록
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

현재 구현 규칙:
- 연결할 세션이 이미 다른 시뮬레이션과 연결돼 있으면 생성할 수 없다.
- 새 시뮬레이션은 항상 `draft` 상태로 시작한다.

Status Code:
- `201`: 생성 성공
- `401`: 인증 실패
- `403`: 세션 접근 권한 없음
- `404`: 연결 대상 세션 없음
- `409`: 세션에 이미 연결된 시뮬레이션이 있음
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 세션 없음
- `CONFLICT`: 이미 연결된 시뮬레이션 존재

## GET /api/v1/simulations

설명:
현재 사용자의 시뮬레이션 목록을 조회한다.

Request Path:
- 없음

Request Query:
- `status` (`string`, optional): `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "simulationId": "simulation-uuid",
      "title": "Al-Si solidification",
      "status": "ready",
      "createdAt": "2026-04-01T00:00:00Z",
      "updatedAt": "2026-04-01T00:10:00Z",
      "lastExecutedAt": null
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

Response Fields:
- `items[].simulationId`: 시뮬레이션 UUID
- `items[].title`: 시뮬레이션 제목
- `items[].status`: 시뮬레이션 상태
- `items[].createdAt`: 생성 시각
- `items[].updatedAt`: 마지막 수정 시각
- `items[].lastExecutedAt`: 마지막 실행 시각, 없으면 `null`
- `page`: 현재 페이지
- `size`: 페이지 크기
- `total`: 전체 시뮬레이션 수

현재 구현 규칙:
- 응답 정렬은 `updatedAt DESC`, `createdAt DESC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패

Error:
- `UNAUTHORIZED`: 인증 실패

## GET /api/v1/simulations/{simulationId}

설명:
시뮬레이션 상세 정보를 조회한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "simulationId": "simulation-uuid",
  "title": "Al-Si solidification",
  "status": "ready",
  "chatSessionId": "session-uuid",
  "simulationType": "equiaxed_solidification",
  "alloySystem": "Al-Si",
  "composition": {
    "Si": 7.0
  },
  "parameters": {
    "coolingRate": 100,
    "dimension": "2D",
    "gridSize": [200, 1, 200]
  },
  "isExecutable": true,
  "missingFields": [],
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `simulationId`: 시뮬레이션 UUID
- `title`: 시뮬레이션 제목
- `status`: 시뮬레이션 상태
- `chatSessionId`: 연결된 대화 세션 UUID, 없으면 `null`
- `simulationType`: 시뮬레이션 타입
- `alloySystem`: 합금계
- `composition`: 조성 정보 객체
- `parameters`: 세부 파라미터 객체
- `isExecutable`: 실행 가능 여부
- `missingFields`: 누락 필드 목록
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음

## PATCH /api/v1/simulations/{simulationId}

설명:
시뮬레이션 제목 또는 파라미터를 수정한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- `title` (`string`, optional): 시뮬레이션 제목
- `parameters` (`object`, optional): 수정할 파라미터 맵

현재 구현 규칙:
- `parameters` 에 들어온 값은 기존 파라미터와 merge 된다.
- `parameters.simulationType`, `parameters.alloySystem`, `parameters.composition` 은 응답의 최상위 필드로 분리되어 저장된다.
- 실행 가능 필수 항목은 `simulationType`, `alloySystem`, `composition`, `coolingRate`, `dimension`, `gridSize` 다.
- 누락 필드가 없으면 `status` 는 `ready`, 하나라도 있으면 `draft` 다.
- `queued`, `running` 상태에서는 수정할 수 없다.

Response `200 OK`:

```json
{
  "simulationId": "simulation-uuid",
  "title": "Al-Si solidification 2D",
  "status": "ready",
  "chatSessionId": "session-uuid",
  "simulationType": "equiaxed_solidification",
  "alloySystem": "Al-Si",
  "composition": {
    "Si": 7.0
  },
  "parameters": {
    "coolingRate": 100,
    "dimension": "2D",
    "gridSize": [200, 1, 200]
  },
  "isExecutable": true,
  "missingFields": [],
  "createdAt": "2026-04-01T00:00:00Z",
  "updatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `simulationId`: 시뮬레이션 UUID
- `title`: 수정 후 제목
- `status`: 수정 후 상태
- `chatSessionId`: 연결된 대화 세션 UUID
- `simulationType`: 최상위 시뮬레이션 타입
- `alloySystem`: 최상위 합금계
- `composition`: 최상위 조성 정보
- `parameters`: 나머지 세부 파라미터
- `isExecutable`: 실행 가능 여부
- `missingFields`: 누락 필드 목록
- `createdAt`: 생성 시각
- `updatedAt`: 마지막 수정 시각

Status Code:
- `200`: 수정 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 수정 불가 상태

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: `queued` 또는 `running` 상태 시뮬레이션 수정 시도

## GET /api/v1/simulations/{simulationId}/input-preview

설명:
시뮬레이션 입력 파일 미리보기를 조회한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "simulationId": "simulation-uuid",
  "filename": "AA_PFM_input.TXT",
  "content": "TITLE=...\nSIMULATION_TYPE=...\nALLOY_SYSTEM=...\nCOMPOSITION=...\nPARAMETERS=...",
  "summary": "Al-Si, 2D, coolingRate=100, grid=[200, 1, 200]",
  "generatedAt": "2026-04-01T00:10:00Z"
}
```

Response Fields:
- `simulationId`: 시뮬레이션 UUID
- `filename`: 생성된 입력 파일명
- `content`: 입력 파일 미리보기 문자열
- `summary`: 입력 요약 문자열
- `generatedAt`: 응답 생성 기준 시각

현재 구현 규칙:
- `isExecutable` 이 `false` 면 조회할 수 없다.
- 미리보기가 비어 있으면 즉시 생성해서 DB에 저장한다.
- 미리보기 내용은 `TITLE`, `SIMULATION_TYPE`, `ALLOY_SYSTEM`, `COMPOSITION`, `PARAMETERS` 라인으로 구성된다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 아직 실행 가능한 상태가 아님

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: 입력 파일 생성 불가 상태

## POST /api/v1/simulations/{simulationId}/jobs

설명:
시뮬레이션 실행 작업 생성을 시도한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- `autoVisualization` (`boolean`, required): 자동 시각화 요청 여부

Response `201 Created`:

```json
{
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "status": "submitted",
  "submittedAt": "2026-04-01T00:20:00Z",
  "labJobId": "LAB-001"
}
```

Response Fields:
- `jobId`: 실행 작업 UUID
- `simulationId`: 대상 시뮬레이션 UUID
- `status`: 생성 직후 작업 상태
- `submittedAt`: 제출 시각
- `labJobId`: 외부 랩서버 작업 식별자, 없으면 `null`

현재 구현 규칙:
- 실행 가능한 시뮬레이션만 제출할 수 있다.
- 같은 시뮬레이션에 `submitted`, `pending`, `running` 작업이 이미 있으면 새 작업을 만들 수 없다.
- 제출 전에 입력 미리보기를 보장한다.
- 랩 Gateway 또는 PFM Service로 실행 제출 요청을 보낸다.
- 업스트림이 제출을 수락하면 작업과 이벤트가 저장되고 시뮬레이션 상태가 `queued` 로 바뀐다.

Status Code:
- `201`: 제출 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음
- `409`: 실행 불가 상태 또는 진행 중 작업 존재
- `422`: 요청 본문 형식 오류
- `502`: 업스트림 랩서버 연동 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음
- `CONFLICT`: 실행 가능 조건 미충족 또는 활성 작업 존재
- `UPSTREAM_LAB_ERROR`: 랩서버 제출 실패

## GET /api/v1/simulations/{simulationId}/jobs

설명:
시뮬레이션에 연결된 실행 작업 목록을 조회한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "jobId": "job-uuid",
      "status": "submitted",
      "submittedAt": "2026-04-01T00:20:00Z",
      "startedAt": null,
      "finishedAt": null
    }
  ]
}
```

Response Fields:
- `items[].jobId`: 실행 작업 UUID
- `items[].status`: 작업 상태
- `items[].submittedAt`: 제출 시각
- `items[].startedAt`: 시작 시각, 없으면 `null`
- `items[].finishedAt`: 종료 시각, 없으면 `null`

현재 구현 규칙:
- 응답 정렬은 `submittedAt DESC`, `createdAt DESC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음

## GET /api/v1/jobs/{jobId}

설명:
개별 실행 작업 상세를 조회한다.

Request Path:
- `jobId` (`string`, required): 실행 작업 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "jobId": "job-uuid",
  "simulationId": "simulation-uuid",
  "labJobId": "LAB-001",
  "status": "running",
  "progress": 42.5,
  "currentStep": "meshing",
  "submittedAt": "2026-04-01T00:20:00Z",
  "startedAt": "2026-04-01T00:21:00Z",
  "finishedAt": null,
  "errorMessage": null
}
```

Response Fields:
- `jobId`: 실행 작업 UUID
- `simulationId`: 대상 시뮬레이션 UUID
- `labJobId`: 외부 랩서버 작업 식별자
- `status`: 작업 상태
- `progress`: 진행률 퍼센트, 없으면 `null`
- `currentStep`: 현재 단계 설명, 없으면 `null`
- `submittedAt`: 제출 시각
- `startedAt`: 시작 시각, 없으면 `null`
- `finishedAt`: 종료 시각, 없으면 `null`
- `errorMessage`: 실패 메시지, 없으면 `null`

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 실행 작업 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 실행 작업 없음

## POST /api/v1/jobs/{jobId}/cancel

설명:
실행 작업 취소를 시도한다.

Request Path:
- `jobId` (`string`, required): 실행 작업 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "jobId": "job-uuid",
  "status": "cancelled",
  "cancelledAt": "2026-04-01T00:25:00Z"
}
```

Response Fields:
- `jobId`: 실행 작업 UUID
- `status`: 취소 후 상태
- `cancelledAt`: 취소 시각

현재 구현 규칙:
- `completed`, `failed`, `cancelled` 상태는 취소할 수 없다.
- `labJobId` 가 없으면 취소를 시도하지 않는다.
- 랩 Gateway 또는 PFM Service로 취소 요청을 보낸다.

Status Code:
- `200`: 취소 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 실행 작업 없음
- `409`: 취소 불가 상태 또는 랩서버 작업 번호 없음
- `502`: 업스트림 랩서버 취소 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 실행 작업 없음
- `CONFLICT`: 이미 종료된 작업 또는 `labJobId` 없음
- `UPSTREAM_LAB_ERROR`: 랩서버 취소 실패

## GET /api/v1/jobs/{jobId}/events

설명:
실행 작업 이벤트 목록을 조회한다.

Request Path:
- `jobId` (`string`, required): 실행 작업 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "eventId": "event-uuid",
      "type": "JOB_SUBMITTED",
      "message": "랩서버에 실행 요청이 제출되었습니다.",
      "createdAt": "2026-04-01T00:20:00Z"
    }
  ]
}
```

Response Fields:
- `items[].eventId`: 이벤트 UUID
- `items[].type`: 이벤트 타입 문자열
- `items[].message`: 이벤트 메시지
- `items[].createdAt`: 이벤트 생성 시각

현재 구현 규칙:
- 응답 정렬은 `createdAt ASC`, `id ASC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 실행 작업 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 실행 작업 없음

## GET /api/v1/simulations/{simulationId}/results

설명:
시뮬레이션 결과 목록을 조회한다.

Request Path:
- `simulationId` (`string`, required): 시뮬레이션 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "resultId": "result-uuid",
      "jobId": "job-uuid",
      "status": "completed",
      "createdAt": "2026-04-01T00:30:00Z"
    }
  ]
}
```

Response Fields:
- `items[].resultId`: 결과 UUID
- `items[].jobId`: 생성 원인 실행 작업 UUID
- `items[].status`: 결과 상태
- `items[].createdAt`: 결과 생성 시각

현재 구현 규칙:
- 응답 정렬은 `createdAt DESC` 이다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시뮬레이션 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시뮬레이션 없음

## GET /api/v1/results/{resultId}

설명:
결과 상세 메타데이터와 파일 요약 목록을 조회한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "resultId": "result-uuid",
  "simulationId": "simulation-uuid",
  "jobId": "job-uuid",
  "status": "completed",
  "completedAt": "2026-04-01T00:30:00Z",
  "files": [
    {
      "fileId": "file-uuid",
      "name": "AA_PFM_input.TXT",
      "type": "input"
    }
  ],
  "summary": {
    "phaseFraction": 0.42
  }
}
```

Response Fields:
- `resultId`: 결과 UUID
- `simulationId`: 대상 시뮬레이션 UUID
- `jobId`: 생성 원인 실행 작업 UUID
- `status`: 결과 상태
- `completedAt`: 완료 시각, 없으면 `null`
- `files[].fileId`: 결과 파일 UUID
- `files[].name`: 결과 파일명
- `files[].type`: 결과 파일 타입
- `summary`: 결과 요약 객체, 없으면 `null`

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과 없음

## GET /api/v1/results/{resultId}/files/{fileId}/download

설명:
결과 파일 다운로드 응답을 반환한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID
- `fileId` (`string`, required): 결과 파일 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:
- JSON 본문이 아니라 `FileResponse` attachment 로 응답한다.
- 응답 파일명은 `result_files.file_name` 값을 사용한다.
- 응답 미디어 타입은 `result_files.mime_type` 값을 사용한다.
- 응답 본문은 파일 바이너리다.

현재 구현 규칙:
- 먼저 결과 리소스 접근 권한을 검증한다.
- 이후 `resultId` 와 `fileId` 조합으로 파일 메타데이터를 찾는다.
- 파일 경로가 실제 파일 시스템에 존재하지 않으면 다운로드하지 않는다.

Status Code:
- `200`: 파일 다운로드 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음, 파일 메타데이터 없음, 또는 실제 파일 경로 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과 또는 파일 없음

## POST /api/v1/results/{resultId}/visualizations

설명:
결과 기반 시각화 세션 생성을 시도한다.

Request Path:
- `resultId` (`string`, required): 결과 UUID

Request Query:
- 없음

Request Body:
- `field` (`string`, required, 1~100자): 초기 시각화 필드명
- `colormap` (`string`, required, 1~50자): 컬러맵 이름
- `viewAngle` (`string`, required, 1~20자): 시점 이름

Response `201 Created`:

```json
{
  "visualizationId": "visualization-uuid",
  "resultId": "result-uuid",
  "status": "created",
  "viewerUrl": "https://viewer.example",
  "websocketUrl": "wss://viewer.example/ws",
  "createdAt": "2026-04-01T00:40:00Z"
}
```

Response Fields:
- `visualizationId`: 시각화 UUID
- `resultId`: 대상 결과 UUID
- `status`: 생성 직후 시각화 상태
- `viewerUrl`: 외부 뷰어 URL, 없으면 `null`
- `websocketUrl`: 외부 제어 WebSocket URL, 없으면 `null`
- `createdAt`: 생성 시각

현재 구현 규칙:
- 먼저 결과 접근 권한을 검증한다.
- Trame Service 세션 생성 API를 호출한다.
- 게이트웨이가 응답을 돌려주면 viewer URL, websocket URL, 필드 목록, 타임스텝 정보를 저장한다.

Status Code:
- `201`: 생성 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 결과 없음
- `422`: 요청 본문 형식 오류
- `502`: 업스트림 시각화 생성 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 결과 없음
- `UPSTREAM_LAB_ERROR`: 시각화 생성 실패

## GET /api/v1/visualizations/{visualizationId}

설명:
시각화 세션 상세를 조회한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "visualizationId": "visualization-uuid",
  "resultId": "result-uuid",
  "status": "active",
  "viewerUrl": "https://viewer.example",
  "websocketUrl": "wss://viewer.example/ws",
  "fieldsAvailable": ["phase", "temperature"],
  "currentTimestep": 12,
  "totalTimesteps": 200
}
```

Response Fields:
- `visualizationId`: 시각화 UUID
- `resultId`: 대상 결과 UUID
- `status`: 시각화 상태
- `viewerUrl`: 외부 뷰어 URL
- `websocketUrl`: 외부 제어 WebSocket URL
- `fieldsAvailable`: 사용 가능한 필드명 목록
- `currentTimestep`: 현재 타임스텝, 없으면 `null`
- `totalTimesteps`: 전체 타임스텝, 없으면 `null`

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음

## PATCH /api/v1/visualizations/{visualizationId}

설명:
시각화 세션 제어를 요청한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- `field` (`string`, optional): 변경할 필드명
- `colormap` (`string`, optional): 변경할 컬러맵
- `viewAngle` (`string`, optional): 변경할 시점
- `timestep` (`integer`, optional): 변경할 타임스텝

Response `200 OK`:

```json
{
  "visualizationId": "visualization-uuid",
  "status": "active",
  "updated": {
    "field": "temperature",
    "colormap": "viridis",
    "viewAngle": "xz",
    "timestep": 120
  }
}
```

Response Fields:
- `visualizationId`: 시각화 UUID
- `status`: 업데이트 후 시각화 상태, 성공 시 `active`
- `updated`: 업스트림에 전달한 변경 payload

현재 구현 규칙:
- 요청 본문에서 값이 존재하는 필드만 `updated` 와 업스트림 payload 에 포함된다.
- `field`, `colormap`, `timestep` 은 Trame 통합 control 엔드포인트로 전달한다.
- `viewAngle` 은 Trame view 엔드포인트로 전달한다.
- 성공 시 저장된 시각화 메타데이터도 함께 갱신한다.

Status Code:
- `200`: 제어 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 없음
- `502`: 업스트림 시각화 제어 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: 시각화 제어 실패

## DELETE /api/v1/visualizations/{visualizationId}

설명:
시각화 세션 종료를 요청한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "visualizationId": "visualization-uuid",
  "status": "closed",
  "closedAt": "2026-04-01T00:50:00Z"
}
```

Response Fields:
- `visualizationId`: 시각화 UUID
- `status`: 종료 후 상태
- `closedAt`: 종료 시각

현재 구현 규칙:
- Trame Service 세션 종료 API를 호출한다.
- 성공 시 시각화 상태를 `closed` 로 저장한다.

Status Code:
- `200`: 종료 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 없음
- `502`: 업스트림 시각화 종료 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `UPSTREAM_LAB_ERROR`: 시각화 종료 실패

## GET /api/v1/visualizations/{visualizationId}/screenshot

설명:
시각화 스크린샷 생성을 시도한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- `width` (`integer`, optional): 요청 너비
- `height` (`integer`, optional): 요청 높이
- `format` (`string`, optional): 요청 포맷

Request Body:
- 없음

Response `200 OK`:
- JSON 본문이 아니라 PNG 바이너리 응답으로 반환한다.
- 응답 `Content-Type` 은 업스트림 시각화 서버가 반환한 값을 그대로 사용한다.

현재 구현 규칙:
- 먼저 시각화 접근 가능 여부를 검증한다.
- `width`, `height` 는 Trame 스크린샷 API로 그대로 전달한다.
- `format` 은 현재 `png` 만 허용한다.
- 업스트림 시각화 서버가 PNG 바이너리를 반환하면 그대로 응답한다.

Status Code:
- `200`: 스크린샷 생성 성공
- `401`: 인증 실패
- `403`: 접근 권한 없음
- `404`: 시각화 없음
- `422`: 지원하지 않는 스크린샷 포맷
- `502`: 스크린샷 생성 실패

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 접근 권한 없음
- `NOT_FOUND`: 시각화 없음
- `VALIDATION_ERROR`: `format` 이 `png` 가 아님
- `UPSTREAM_LAB_ERROR`: 스크린샷 생성 실패

## WS /api/v1/visualizations/{visualizationId}/ws

설명:
시각화 WebSocket 연결을 업스트림 시각화 WebSocket으로 프록시한다.

Request Path:
- `visualizationId` (`string`, required): 시각화 UUID

Request Query:
- `accessToken` (`string`, optional): 브라우저 WebSocket 클라이언트에서 `Authorization` 헤더를 보낼 수 없을 때 사용할 세션 토큰

Request Body:
- 없음

현재 구현 규칙:
- `Authorization: Bearer {accessToken}` 헤더 또는 `accessToken` 쿼리로 먼저 인증한다.
- 인증된 사용자 기준으로 해당 시각화 리소스 접근 권한을 먼저 검증한다.
- 인증과 권한 검증이 끝난 뒤 연결을 수락하고 저장된 `websocketUrl` 로 업스트림 WebSocket 연결을 시도한다.
- 브라우저와 업스트림 사이 메시지를 양방향으로 그대로 릴레이한다.
- 업스트림 연결이 불가능하면 close code `1013` 으로 종료한다.

Status Code:
- 인증과 권한 검증을 통과하면 WebSocket handshake 성공 후 프록시 시작, 업스트림 연결 실패 시 close code `1013`
- 인증 실패 또는 접근 권한이 없으면 연결을 거부한다.

Error:
- 별도 애플리케이션 에러 JSON 응답 없음

## GET /api/v1/system/health

설명:
인증 후 관리자 권한이 필요한 시스템 헬스 상태를 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "status": "degraded",
  "services": {
    "api": "up",
    "ai": "down",
    "lab": "down",
    "storage": "up"
  },
  "timestamp": "2026-04-01T00:00:00Z"
}
```

Response Fields:
- `status`: 전체 상태 요약, 현재 고정값 `degraded`
- `services.api`: API 서버 상태, 현재 `up`
- `services.ai`: AI 연동 상태, 현재 `down`
- `services.lab`: Lab 연동 상태, 현재 `down`
- `services.storage`: 저장소 상태, 현재 `up`
- `timestamp`: 응답 생성 시각

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음

## GET /api/v1/system/ready

설명:
인증 후 관리자 권한이 필요한 시스템 준비 상태를 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "ready": false,
  "services": {
    "ai": false,
    "lab": false,
    "storage": true
  }
}
```

Response Fields:
- `ready`: 전체 준비 여부, 현재 `false`
- `services.ai`: AI 연동 준비 여부, 현재 `false`
- `services.lab`: Lab 연동 준비 여부, 현재 `false`
- `services.storage`: 저장소 준비 여부, 현재 `true`

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음

## PATCH /api/v1/admin/account-requests/{requestId}

설명:
관리자가 계정 요청을 승인 또는 거절한다.

Request Path:
- `requestId` (`string`, required): 계정 요청 UUID

Request Query:
- 없음

Request Body:
- `action` (`string`, required): `approve` 또는 `reject`
- `role` (`string`, optional): 승인 시 생성할 역할, `user` 또는 `admin`, 비어 있으면 `user`
- `reason` (`string`, optional): 거절 사유

Response `200 OK`:

```json
{
  "requestId": "uuid",
  "status": "approved",
  "reviewedAt": "2026-04-02T00:00:00Z",
  "reviewedBy": "admin-account-uuid",
  "createdUserId": "created-account-uuid"
}
```

Response Fields:
- `requestId`: 계정 요청 UUID
- `status`: 처리 후 상태
- `reviewedAt`: 검토 완료 시각
- `reviewedBy`: 검토 관리자 계정 UUID
- `createdUserId`: 승인 시 생성된 사용자 계정 UUID, 거절이면 `null`

Status Code:
- `200`: 처리 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 계정 요청 없음
- `409`: 이미 처리된 요청
- `422`: 요청 본문 형식 오류

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 계정 요청 없음
- `CONFLICT`: 이미 처리된 요청

## GET /api/v1/admin/users

설명:
관리자가 전체 사용자 목록을 조회한다.

Request Path:
- 없음

Request Query:
- 없음

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "userId": "account-uuid",
      "loginId": "hong-user",
      "name": "홍길동",
      "organization": "Kookmin University",
      "role": "user",
      "status": "active",
      "createdAt": "2026-04-01T00:00:00Z"
    }
  ]
}
```

Response Fields:
- `items[].userId`: 사용자 계정 UUID
- `items[].loginId`: 로그인 아이디
- `items[].name`: 사용자 이름
- `items[].organization`: 소속 기관
- `items[].role`: 사용자 역할
- `items[].status`: 사용자 상태
- `items[].createdAt`: 계정 생성 시각

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음

## PATCH /api/v1/admin/users/{userId}

설명:
관리자가 사용자 역할 또는 상태를 수정한다.

Request Path:
- `userId` (`string`, required): 사용자 계정 UUID

Request Query:
- 없음

Request Body:
- `status` (`string`, optional): `active` 또는 `inactive`
- `role` (`string`, optional): `user` 또는 `admin`

현재 구현 규칙:
- `status` 와 `role` 중 하나 이상은 반드시 필요하다.

Response `200 OK`:

```json
{
  "userId": "account-uuid",
  "role": "admin",
  "status": "active",
  "updatedAt": "2026-04-02T00:00:00Z"
}
```

Response Fields:
- `userId`: 사용자 계정 UUID
- `role`: 수정 후 역할
- `status`: 수정 후 상태
- `updatedAt`: 수정 시각

Status Code:
- `200`: 수정 성공
- `400`: 수정할 값이 없음
- `401`: 인증 실패
- `403`: 관리자 권한 없음
- `404`: 사용자 없음
- `422`: 요청 본문 형식 오류

Error:
- `VALIDATION_ERROR`: `status` 와 `role` 이 모두 없음
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
- `NOT_FOUND`: 사용자 없음

## GET /api/v1/admin/simulations

설명:
관리자가 전체 시뮬레이션 목록을 조회한다.

Request Path:
- 없음

Request Query:
- `status` (`string`, optional): `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- `userId` (`string`, optional): 소유자 계정 UUID
- `page` (`integer`, optional, 기본값 `1`): 페이지 번호
- `size` (`integer`, optional, 기본값 `20`, 최대 `100`): 페이지 크기

Request Body:
- 없음

Response `200 OK`:

```json
{
  "items": [
    {
      "simulationId": "simulation-uuid",
      "title": "Al-Si solidification",
      "owner": {
        "userId": "account-uuid",
        "name": "홍길동"
      },
      "status": "draft",
      "createdAt": "2026-04-01T00:00:00Z",
      "lastExecutedAt": null
    }
  ]
}
```

Response Fields:
- `items[].simulationId`: 시뮬레이션 UUID
- `items[].title`: 시뮬레이션 제목
- `items[].owner.userId`: 소유자 계정 UUID
- `items[].owner.name`: 소유자 이름
- `items[].status`: 시뮬레이션 상태
- `items[].createdAt`: 생성 시각
- `items[].lastExecutedAt`: 마지막 실행 시각, 없으면 `null`

현재 구현 규칙:
- 쿼리 파라미터로 `page`, `size` 를 받지만 응답에는 페이지 메타데이터를 포함하지 않는다.

Status Code:
- `200`: 조회 성공
- `401`: 인증 실패
- `403`: 관리자 권한 없음

Error:
- `UNAUTHORIZED`: 인증 실패
- `FORBIDDEN`: 관리자 권한 없음
