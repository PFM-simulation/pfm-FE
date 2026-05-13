# 컴포넌트 및 모듈 문서 - pfm-FE

프로젝트 단위를 어떻게 분리하고 재사용하는지 기록한다.

## 분리 기준
- 공통 단위: `components/ui/*` shadcn primitives, `hooks/*`, `lib/utils.ts`.
- 기능 전용 단위: `components/simulation/*`는 `/simulation2` PFM 시뮬레이션 앱 전용 UI를 담당한다.
- Service/Application 단위: 현재 프론트엔드는 별도 service class보다 `lib/api/*` API wrapper와 페이지 단위 orchestration을 사용한다.
- Repository/Adapter 단위: `lib/apiClient.ts`, `lib/api/*`, `lib/auth.ts`가 backend/external API 호출 경계를 담당한다.
- UI 또는 Presentation 단위: `components/pages/Simulation2Page.tsx`는 화면 조립과 브라우저 이벤트 연결만 담당하며, 재사용 가능한 시뮬레이션 UI는 `components/simulation/*`로 분리한다.

## 계약 규칙
- Props 또는 입력 모델 규칙: UI 컴포넌트 props는 화면 상태나 사용자 intent만 전달하고, API DTO/entity를 직접 섞지 않는다.
- 출력/result 모델 규칙: 클릭, 선택, 취소 같은 사용자 intent는 callback으로 상위 페이지에 전달한다.
- 재사용 기준: `/simulation2`에서만 쓰는 UI는 `components/simulation`, 앱 전역 primitives는 `components/ui`에 둔다.
- 소유 경계: `BugReportButton`은 Google Form 새 탭 이동만 담당하는 UI 경계 컴포넌트이며 내부 API, 인증, DB 상태를 변경하지 않는다.

## 프로필 메모

### Next.js
- 'use client'는 필요한 파일에만 선언한다.
- 서버 전용 비밀값과 브라우저 공개 환경 변수를 구분한다.
- 데이터 변경은 server action 또는 route handler로 경계를 명확히 한다.
- 캐시, revalidate, dynamic 설정은 데이터 신선도 요구사항과 함께 문서화한다.
