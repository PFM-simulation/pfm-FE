# 디렉토리 문서 - pfm-FE

이 파일은 현재 프로젝트 구조를 설명하는 기준 문서다.

## 필수 작성 항목
- 디렉토리 경로
- 주요 파일 경로
- 책임
- 담당 계층 또는 기능
- 중요한 의존성 메모

## 현재 구조
| Path | Type | Responsibility | Owner | Notes |
| --- | --- | --- | --- | --- |
| `app` | directory | Next.js App Router 라우트, 레이아웃, 페이지 진입점 | Presentation / Route | `/simulation2` 진입 게이트와 `/pfm_chat/login` 로그인 페이지를 포함한다. |
| `components` | directory | 재사용 UI 컴포넌트와 페이지 단위 client component | Presentation / UI | `components/pages/Simulation2Page.tsx`는 PFM simulation 화면 조립과 브라우저 상호작용을 담당한다. |
| `lib` | directory | API client, 인증 helper, 외부 API wrapper, 공통 utility | Client / Adapter / Utility | `lib/auth.ts`, `lib/apiClient.ts`, `lib/api/*`가 backend 호출 경계를 제공한다. |
| `api` | directory | Vercel/legacy API 함수 | API Boundary | `api/chat.js`가 legacy chat endpoint 역할을 담당한다. |
| `docs` | directory | 프로젝트 아키텍처, API, DB, phase 명세 | Documentation | 프로젝트 명세는 이 디렉토리 아래에 유지한다. |
| `.codex` | directory | Codex 작업 규칙과 사용자 참고자료 | Agent Rules / Reference | `.codex/ai_rule_developer`는 저장소 작업 규칙, `.codex/ref_docs`는 사용자 관리 참고자료 공간이다. |
| `public` | directory | 정적 asset | Static Assets | Next.js public asset 경로로 노출된다. |
| `hooks` | directory | React hook 공통 모듈 | UI Utility | toast 등 client component 보조 hook을 둔다. |
| `utils` | directory | standalone script 또는 보조 utility | Utility | 앱 계층에 직접 묶이지 않는 보조 코드가 위치한다. |
