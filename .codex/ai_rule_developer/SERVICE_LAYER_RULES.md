# 애플리케이션·서비스 조합 규칙 - pfm-FE

이 저장소에서 서비스 계층은 반드시 class 하나를 뜻하지 않는다. 화면 유스케이스를 안전하게 조합하는 page/hook, 순수 workflow helper, API adapter의 책임 경계를 뜻한다.

[클래스 및 모듈 규칙]
- 화면 조립은 `components/pages/*`, query/mutation과 browser state 조합은 feature hook에 둔다.
- 상태 전이, validation, payload 조립, retry/terminal 판단은 테스트 가능한 순수 helper/module에 둔다.
- network contract와 DTO mapping은 `lib/api/*`, auth/refresh/timeout 공통 정책은 `lib/apiClient.ts`에 둔다.
- Service class, repository interface, dependency injection은 여러 구현 교체나 명확한 테스트 경계가 실제로 필요할 때만 도입한다.

[메서드 규칙]
- TypeScript 내부 메서드는 `createSimulation`, `updateProfile`, `requestJob`처럼 camelCase의 use-case 기반 네이밍을 사용한다.
- API field, DB column, upstream DTO처럼 외부 계약이 snake_case를 요구하는 경우에만 해당 계약명을 유지한다.
- 하나의 메서드는 하나의 책임만 가진다.
- 함수는 줄 수 자체보다 상태 소유권, side effect, failure mapping 경계를 기준으로 분리한다.

[필수 흐름]
- 호출자의 입력과 현재 session/simulation/job 식별자를 확인한다.
- local draft, server state, canonical snapshot을 구분한다.
- query/mutation은 기존 adapter로 수행하고 문서화된 상태 전이와 terminal guard를 적용한다.
- 변경된 resource key 범위에서 query cache와 UI state를 갱신한다.
- 결과를 UI가 사용할 view model 또는 명시적 service result로 변환한다.

[금지]
- Service에서 controller, route handler, UI component 역할 수행
- UI에서 endpoint, Authorization header, token refresh, backend DTO mapping 작성
- server state를 별도 local store에 이유 없이 복제
- `jobId` 상태를 simulation/session 전역 상태처럼 재사용
- backend ref 문서만 보고 미채택 endpoint 또는 WebSocket 흐름 추가
- 외부 API 호출을 무관한 비즈니스 로직에 직접 섞기
- 복잡한 분기 로직을 하나의 메서드에 몰아넣기

[Next.js Service Notes]
- 'use client'는 필요한 파일에만 선언한다.
- 서버 전용 비밀값과 브라우저 공개 환경 변수를 구분한다.
- 데이터 변경은 기존 `lib/api/*`와 route/proxy 경계를 따른다. server action을 형식적으로 추가하지 않는다.
- 캐시, revalidate, dynamic 설정은 데이터 신선도 요구사항과 함께 문서화한다.
