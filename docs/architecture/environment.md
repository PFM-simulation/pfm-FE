# 환경변수 레퍼런스

`.env.example`이 단일 원본(single source of truth)이다. 로컬 개발은 `cp .env.example .env.local`로 시작한다.
`.env.local`은 Git에서 제외되며, 배포 값은 Vercel의 Production / Preview / Development 환경에 각각 등록한다.

## 전체 목록

| 변수 | 노출 | 필수 | 소비처 | 설명 |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_PFM_API_URL` | 브라우저 | 예 | `lib/apiClient.ts`, `app/api/v1/[...path]/route.ts` | PFM 백엔드 오리진. 예: `https://v2-dev.cmsl-kookmin.com` |
| `NEXT_PUBLIC_PFM_API_BASE_URL` | 브라우저 | 폴백 | 위와 동일 | 구 이름. 신규 설정에서는 쓰지 않는다. |
| `PFM_LOGIN_ID` | 로컬 QA 실행기 | 조건부 | `scripts/run-claude-browser-qa.mjs` | 인증된 localhost Claude browser QA용 테스트 계정 ID. 앱 runtime과 Claude prompt에는 전달하지 않는다. |
| `PFM_LOGIN_PASSWORD` | 로컬 QA 실행기 | 조건부 | `scripts/run-claude-browser-qa.mjs` | 위 테스트 계정 비밀번호. 실행기가 local login API 호출에만 사용하며 로그에 남기지 않는다. |
| `NEXT_PUBLIC_EMAILJS_SERVICE_ID` | 브라우저 | 예 | `components/pages/public/ContactPage.tsx` | EmailJS 서비스 ID |
| `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID` | 브라우저 | 예 | 위와 동일 | EmailJS 템플릿 ID |
| `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY` | 브라우저 | 예 | 위와 동일 | EmailJS 공개 키 |
| `GEMINI_API_KEY` | 서버 | 예 | `api/chat.js` | Gemini 직접 호출용. 브라우저로 노출되지 않는다. |
| `NEXT_PUBLIC_BACKEND_URL` | 브라우저 | 레거시 | `lib/api/legacySimulation.ts` | 레거시 경로 전용. 신규 코드에서 사용 금지. |

`PFM_LOGIN_ID`와 `PFM_LOGIN_PASSWORD`는 배포 환경변수가 아니라 승인된 localhost 독립 브라우저 QA에서만 사용하는 로컬 tooling 값이다. 실행기는 refresh token을 저장하지 않고 access token만 OS 임시 디렉터리의 init script에 짧게 보관한 뒤, 정확히 일치하는 localhost origin의 격리 브라우저 `sessionStorage`에 주입한다. Claude에는 저장소 파일 읽기 도구가 제공되지 않으며 init script는 프로세스 종료 시 삭제한다.

## PFM API request URL 계약

브라우저의 JSON API 요청은 모두 same-origin `/api/v1/*`를 사용한다. `lib/apiClient.ts`는 browser runtime에서 backend absolute URL을 조립하지 않으며, `app/api/v1/[...path]/route.ts`가 path와 query를 보존해 PFM backend로 전달한다.

Proxy upstream origin은 아래 순서로 첫 번째 비어 있지 않은 값을 쓴다.

```
NEXT_PUBLIC_PFM_API_URL
  → NEXT_PUBLIC_PFM_API_BASE_URL
    → 500 CONFIGURATION_ERROR
```

값은 `normalizeApiBaseUrl()`이 정규화하므로 끝의 `/`와 `/api/v1` 접미사는 붙여도 무해하다.
두 변수가 모두 비면 proxy는 upstream fetch를 시도하지 않고 `500 CONFIGURATION_ERROR`를 반환한다. LLM worker origin은 `/llm-api/v1/*` 전용이므로 PFM backend fallback으로 사용하지 않는다.

## 빌드 시 주의

`/contact`는 정적 프리렌더 대상이고 `getRequiredPublicEnv()`가 EmailJS 3개 값을 강제한다.
따라서 값이 비면 `npm run build`가 아래처럼 실패한다.

```
Error occurred prerendering page "/contact".
Error: NEXT_PUBLIC_EMAILJS_SERVICE_ID is not configured.
```

로컬에서 빌드만 확인할 때는 더미 값이라도 채워 넣어야 한다.

## 제거된 변수

| 변수 | 제거 사유 |
| --- | --- |
| `NEXT_PUBLIC_PFM_LLM_URL` | LLM worker는 PFM `/api/v1/*` backend가 아니다. 잘못된 simulation/auth request origin fallback을 막기 위해 PFM API client/proxy에서 제거했다. |
| `NEXT_PUBLIC_PFM_USE_API_PROXY` | Browser PFM API request를 same-origin `/api/v1/*`로 고정해 선택적 direct/CORS 경로를 제거했다. |
| `NEXT_PUBLIC_SUPABASE_URL` | 코드 참조 0건. Supabase는 현재 스택에서 사용하지 않는다. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 위와 동일 |
| `CDN_IMG_PREFIX` | `next.config.ts`의 `env`로만 노출되고 실제 소비처가 0건이었다. |
