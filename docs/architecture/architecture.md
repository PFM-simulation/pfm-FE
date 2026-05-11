# 아키텍처 문서 - pfm-FE

## 요약
cmsl 웹사이트의 pfm simulation page의 프론트엔드

## 기본 정보
- 스택: Next.js
- 데이터베이스: 미지정
- 인증 사용: 사용
- 외부 API 연동: 사용

## 계층 방향
- 이 프로젝트가 실제로 사용하는 의존성 방향을 기록한다.
- 각 계층이 import할 수 있는 대상과 금지 대상을 설명한다.

## 프로필별 아키텍처 메모

### Next.js
- app 디렉토리는 라우트, 레이아웃, 서버 데이터 로딩의 기준 위치로 사용한다.
- Server Component는 데이터 조회와 정적/서버 렌더링 책임을 담당한다.
- Client Component는 브라우저 상태, 이벤트, 인터랙션이 필요한 경우에만 사용한다.
- route handler는 API boundary이며 복잡한 비즈니스 로직은 service 계층으로 분리한다.
- 권장 흐름: Route/Page -> Server Action or Service -> Repository/External API.

## 흐름 메모
- 데이터 흐름:
- 인증 흐름:
- API 흐름:
- 저장 흐름:
- 외부 연동 흐름:

## 아키텍처 결정
| Date | Decision | Reason | Impact |
| --- | --- | --- | --- |
