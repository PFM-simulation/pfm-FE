# 흐름 문서 - pfm-FE

주요 기능 흐름을 단계별로 기록한다.

## 흐름 템플릿
### Flow Name
- Actor:
- Entry point:
- Preconditions:
- Steps:
- Validation:
- Empty state:
- Error state:
- Permission behavior:
- Retry or recovery:
- Side effects:
- Related API:
- Related DB tables:

## Simulation2 인증 진입 흐름
### `/simulation2` 페이지 인증 확인
- Actor: 인증된 PFM 사용자
- Entry point: `/simulation2`, `/simulation2?session={sessionId}`
- Preconditions: 브라우저 `sessionStorage`에 `access_token`이 있을 수 있다.
- Steps:
  1. `app/simulation2/page.tsx`가 `getAccessToken()`으로 토큰 존재 여부를 확인한다.
  2. 토큰이 없으면 `/pfm_chat/login`으로 이동한다.
  3. 토큰이 있으면 `getMe()`로 `GET /api/v1/auth/me`를 1회 호출해 토큰 유효성을 확인한다.
  4. 확인에 성공하면 `Simulation2Page`를 마운트한다.
  5. `Simulation2Page` 내부에서는 `/api/v1/auth/me`를 서버 상태 확인이나 polling 용도로 호출하지 않는다.
- Validation: `getMe()` 실패는 인증 실패로 보고 로그인 페이지로 이동한다.
- Empty state: 인증 확인 전에는 loading 화면만 표시한다.
- Error state: 인증 실패는 로그인 페이지 이동으로 처리하고, 기능별 API 실패는 각 요청의 기존 error handling으로 표시한다.
- Permission behavior: `/api/v1/auth/me`는 `/simulation2` 진입 시 token 검증용 1회 호출만 허용한다.
- Retry or recovery: access token 갱신은 `apiRequest`/auth 유틸의 refresh 흐름에 맡기며, 별도 `/auth/me` 주기 호출은 하지 않는다.
- Side effects: 서버 상태 카드는 표시하지 않는다.
- Related API: `GET /api/v1/auth/me`
- Related DB tables: 없음
