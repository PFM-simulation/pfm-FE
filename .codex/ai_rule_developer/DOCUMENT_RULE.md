# 문서화 규칙 - pfm-FE

이 프로젝트는 문서를 구현의 일부로 간주한다.
프로젝트 자체에 대한 명세는 반드시 프로젝트 루트의 `docs/` 아래에 둔다.
`.codex/ref_docs`는 생성형 backend 미러, 외부 아키텍처, migration 자료 등 참고자료 공간이다. 프런트 프로젝트 정본보다 우선하지 않는다.

[문서 위치]
- `.codex/ai_rule_developer`: 코딩할 때 지켜야 하는 규칙.
- `.codex/ai_rule_developer/FRONTEND_ENGINEERING_RULES.md`: UI, CSS, 반응형, 접근성, 모션, frontend browser 검증 규칙.
- `.codex/ai_rule_developer/MCP_USAGE_RULES.md`: Codex가 Context7, Playwright, Chrome DevTools, GitHub, Sentry 등 사용 가능한 MCP를 검토할 때의 규칙.
- `.codex/PROJECT_CONTEXT.md`: Codex용 저장소 운영 색인. 루트 계약을 대체하지 않는다.
- `.codex/ref_docs`: backend sync 결과와 외부/사용자 추가 참고자료. 생성 workflow가 소유한 파일과 compatibility alias를 직접 수정하지 않는다.
- `docs/architecture`: 프로젝트 아키텍처와 흐름 문서.
- `docs/api`: 엔드포인트 목록과 API 계약 문서.
- `docs/api/frontend-backend-api-map.md`: FE helper, API adapter, proxy route와 backend endpoint family 매핑 문서.
- `docs/database`: DB schema 문서.

현재 루트에는 `docs/api/endpoints.md`가 없다. endpoint 계약은 `docs/api/specification.md`와 API map을 기준으로 관리하며, 존재하지 않는 index 문서를 필수로 요구하거나 링크하지 않는다.

[문서화 수준: strict]
- 코드 변경이 동작, API 계약, DB schema, architecture, auth, external integration에 영향을 주면 문서 업데이트가 필수다.
- 외부 라이브러리 문서, 브라우저 검증, GitHub/Sentry 현재 상태가 문서 내용에 영향을 주면 관련 MCP 확인 결과와 로컬 구현 사실을 구분해 반영한다.
- API 변경 시 `docs/api/specification.md`와 frontend/backend API map의 관련 범위를 함께 검토한다.
- FE API helper, adapter, proxy route, legacy API function 변경 시 `docs/api/frontend-backend-api-map.md`를 함께 검토한다.
- DB 변경 시 database schema 문서를 반드시 수정한다.
- Architecture 변경 시 architecture 문서와 directory 문서를 함께 검토한다.
- 필요한 문서 업데이트를 생략한 작업은 완료로 보지 않는다.

[문서 preflight]
- 작업 전에 관련 `.codex`, `docs`, `.codex/ref_docs` 문서에 줄 시작 merge conflict marker가 있는지 확인한다.
- 권장 검색식은 `^(<<<<<<<|=======|>>>>>>>)` 이다. 문서 본문에 marker 문자열 예시가 있을 수 있으므로 단순 부분 문자열 검색만으로 판단하지 않는다.
- conflict marker가 발견된 문서는 참고 기준으로 사용하지 말고, 먼저 사용자의 현재 요청과 최신 구현 기준으로 충돌을 해소한다.
- 문서가 특정 파일, 디렉토리, endpoint, table을 언급하면 실제 저장소에 존재하는지 확인한다.
- `.codex/ref_docs`는 backend/사용자 관리 참고자료이므로 새 프런트 프로젝트 명세는 이 위치에 만들지 않는다.
- 문서에 Supabase, MySQL, 외부 벤더처럼 이전/현재 시스템 표현이 함께 나오면 현재 프로젝트 계약이 무엇인지 확인하고 용어를 일관되게 맞춘다.

[docs/architecture/directory.md]
- 전체 주요 디렉토리 구조를 최신 상태로 유지한다.
- 주요 디렉토리와 주요 파일의 역할을 설명한다.
- 파일 이동, 모듈 분리, 새 계층 추가 시 반드시 갱신한다.
- 존재하지 않는 파일을 문서화하지 않는다.

[docs/architecture/architecture.md]
- 전체 시스템 구조를 설명한다.
- 계층 간 의존성 방향을 포함한다.
- 해당되는 경우 데이터 흐름, 인증 흐름, API 흐름, 저장 흐름, 외부 연동 흐름을 포함한다.
- 구현 경계에 영향을 주는 중요한 아키텍처 결정을 기록한다.

[docs/architecture/component.md]
- component/module/service 분리 기준을 설명한다.
- 공통 component/module과 기능 전용 component/module을 구분한다.
- 해당되는 경우 props, DTO, service result, module contract 설계 원칙을 설명한다.
- 재사용 기준과 소유 경계를 명확히 한다.

[docs/architecture/state.md]
- state/store/domain state 구조를 설명한다.
- server state, UI state, form state, auth state, job state, domain status 같은 상태 종류를 정의한다.
- 상태 전이 규칙과 validation 책임 위치를 문서화한다.
- enum 값은 모두 나열하고 각 값이 언제 사용되는지 설명한다.

[docs/architecture/flow.md]
- 주요 기능 흐름을 단계별로 설명한다.
- validation, empty state, error state, permission behavior, retry behavior, side effect를 포함한다.
- 사용자 관찰 가능 동작이나 내부 orchestration이 바뀌면 갱신한다.

[endpoint index]
- 현재 별도 `docs/api/endpoints.md`는 없다.
- endpoint 요약이 필요하면 `docs/api/specification.md`의 목차와 API map을 갱신한다.
- 별도 index를 새로 만들 필요가 생기면 사용자 요청 또는 문서 구조 결정에 따라 추가하고 specification과 중복 범위를 최소화한다.

[docs/api/specification.md]
- 이 문서는 API 계약서 역할을 한다.
- 모든 endpoint에 대해 method, URL, 설명, auth, path params, query params, request body, response body, status code, error case를 포함한다.
- request/response의 모든 field는 type, 필수/선택 여부, 의미, enum 값, null 허용 여부를 명시한다.
- error case는 error code, message, 발생 조건을 포함한다.
- backend ref와 프런트 specification의 endpoint 차이는 오류인지 미채택 capability인지 구분한다.

[docs/api/frontend-backend-api-map.md]
- 이 문서는 FE helper/API adapter와 backend endpoint family의 연결 지도를 기록한다.
- 화면 컴포넌트가 어떤 helper를 호출하는지, helper가 어떤 endpoint family를 호출하는지, query/body/binary/WS 정책과 관련 테스트를 기록한다.
- API helper, `lib/apiClient.ts`, `lib/api/*`, `app/api/*`, legacy `api/*` 변경 시 갱신 여부를 확인한다.
- backend 상세 계약을 중복하지 말고 프론트 사용 경계와 회귀 검증 기준을 중심으로 작성한다.

[docs/database/schema.md]
- 각 table에 대해 table name, 목적, 역할, owner module, soft delete 여부를 기록한다.
- 각 column에 대해 name, type, description, purpose, required 여부, default value, index, unique 여부, enum 값을 기록한다.
- primary key, foreign key, relation, cardinality, delete behavior, migration note를 기록한다.
- 인증이 있으면 user/session/token/audit 관련 table을 명확히 설명한다.
- 현재 프런트 schema 문서가 template이면 backend ref의 전체 schema를 자동 복사하지 않는다. 실제 backend 변경과 sync 소유권을 먼저 확인한다.

[ref docs 채택 규칙]
- backend ref의 WebSocket, migration target, DB table, 신규 endpoint를 프런트 활성 계약으로 자동 승격하지 않는다.
- Supabase 자료는 current source/root docs가 직접 채택했음을 확인하기 전까지 MySQL CMS로 이동한 migration history로 해석한다.
- 날짜가 붙은 audit, handoff, validation 문서는 해당 시점의 증거이며 항상 현재 정본은 아니다.

[반드시 문서를 수정해야 하는 경우]
- 새로운 API 추가 또는 기존 API 수정
- Request/Response field 변경
- Status code, error code, auth behavior 변경
- FE helper, API adapter, proxy route, legacy API function의 endpoint family, query/body, binary, WebSocket 정책 변경
- DB table, column, relation, index, enum, migration 변경
- Directory, module boundary, service flow, state model, feature flow 변경
- 외부 연동 contract, timeout, retry, fallback, failure mapping 변경

[금지 사항]
- 필요한 문서 업데이트 생략
- 실제 구현과 불일치하는 문서 작성
- 존재하지 않는 API나 테이블 문서화
- 프로젝트 명세를 `.codex/ref_docs`에 작성
- 존재하지 않는 `docs/api/endpoints.md`를 현재 필수 문서로 단정
- enum 값이나 optional/null 동작을 문서에서 생략
