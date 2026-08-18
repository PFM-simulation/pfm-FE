# API 설계 규칙 - pfm-FE

pfm-FE는 PFM backend API를 소비하고 일부 Next.js/Vercel API boundary를 제공하는 프런트엔드 저장소다.
공개 API, route handler, legacy API function을 추가하거나 수정할 때는 리소스 중심 계약을 유지하되, UI에서는 API 호출 경계를 반드시 `lib/api/*` adapter 뒤에 둔다.

[계약 정본]
- 상세 프런트 계약은 `docs/api/specification.md`가 정본이다.
- FE helper/adapter/proxy 계약은 관련 adapter test와 `docs/api/specification.md`의 해당 endpoint 절에 기록한다.
- 현재 루트에는 `docs/api/endpoints.md`가 없다. 없는 index 문서를 필수 산출물로 가정하지 않는다.
- `.codex/ref_docs/pfm-api-server`는 생성형 backend 참고자료다. ref-only endpoint는 frontend adapter/source가 채택했는지 확인한다.

[기본 규칙]
- 프로젝트에 별도 버전 규칙이 없으면 backend/proxy API의 기본 prefix는 `/api/v1`로 둔다.
- `/health`, `/ready`, `/live` 같은 운영 상태 확인 endpoint는 리소스 API가 아니므로 `/api/v1` prefix 예외가 될 수 있다. 프런트가 의존하면 `docs/api/specification.md`에 명시한다.
- URL은 명사형으로 작성하고 동작은 HTTP method로 표현한다.
- 구현 함수가 아니라 프로젝트 도메인 리소스를 기준으로 API를 설계한다.
- Request DTO/schema, Response DTO/schema, persistence entity/model을 분리한다.
- 프런트가 제공하거나 소비하는 공개 엔드포인트는 `docs/api/specification.md`와 필요 시 API map에 문서화한다.
- 각 엔드포인트에는 method, path, request field, response field, status code, error case를 포함한다.
- 문서화되지 않은 응답 필드나 숨은 부수효과를 추가하지 않는다.

[프론트엔드 API 소비 규칙]
- UI component에서 backend URL 문자열, fetch/axios 호출, 인증 header 조립, response field mapping을 직접 작성하지 않는다.
- API 호출은 기본적으로 `lib/api/*`, `lib/apiClient.ts`, 또는 기존 API adapter/helper 경계에 둔다.
- adapter는 backend DTO를 UI view model 또는 service result로 변환한 뒤 호출자에게 반환한다.
- 동일한 endpoint 호출 로직을 화면마다 복제하지 않는다.
- API error는 adapter/service 경계에서 분류하고, UI는 사용자에게 보여줄 상태와 메시지만 선택한다.
- 환경 변수, base URL, credential 정책은 공통 client에서 처리한다. 브라우저 PFM JSON 요청은 same-origin `/api/v1/*`를 사용한다.
- FE helper의 endpoint, query/body, binary 또는 WebSocket 정책이 바뀌면 관련 adapter test와 `docs/api/specification.md`의 해당 절을 갱신한다.

[리소스 흐름]
- 엔드포인트를 추가하기 전에 도메인 리소스 흐름을 먼저 정의한다.
- 하위 리소스는 실제 소유 관계나 생명주기 관계가 있을 때만 사용한다.
- pipeline, worker 같은 내부 구현 이름은 제품 계약이 아닌 한 public resource로 노출하지 않는다.

[Next.js]
- route handler 응답은 명시적 JSON 계약을 유지한다.
- server action의 입력 검증과 권한 검사를 생략하지 않는다.
- 프론트엔드 내부 호출, same-origin proxy, legacy API function, 외부 공개 API를 구분한다.
- `app/api/v1/[...path]/route.ts` 같은 proxy route는 backend 계약을 임의로 바꾸지 않는다. 필요하면 auth/cookie/header 전달, error mapping, timeout 정책만 좁게 담당한다.
- proxy route나 legacy API function이 response shape을 변경하면 backend API 문서와 frontend adapter/API map 문서를 함께 갱신한다.
- PFM upstream origin은 `NEXT_PUBLIC_PFM_API_URL`, 없으면 legacy `NEXT_PUBLIC_PFM_API_BASE_URL`이다. LLM worker URL을 fallback으로 사용하지 않는다.
- origin 누락, upstream network 실패, backend HTTP error를 구분하고 현재의 retry 가능한 `502 UPSTREAM_REQUEST_ERROR` proxy 계약을 보존한다.
- `api/chat.js` 같은 legacy AI function과 `/api/v1` proxy의 auth/response 정책을 같다고 가정하지 않는다.

[인증 및 권한]
- 각 엔드포인트가 public, authenticated, admin-only 중 무엇인지 명시한다.
- token/session 동작, refresh 동작, 만료 동작을 API 문서에 정의한다.
- 인증되지 않은 요청은 401, 권한이 부족한 인증 사용자는 403으로 구분한다.

[외부 API 경계]
- 내부 API 계약과 외부 API 계약을 분리한다.
- 외부 응답 형태는 내부 DTO로 변환한 뒤 호출자에게 반환한다.
- 계약이 확인된 경우 timeout, retry, fallback, failure mapping 규칙을 문서화한다.

[Simulation 계약 주의점]
- parameter dictionary, input template, canonical snapshot, Job submit payload의 역할을 구분한다.
- `tdbFile` 같은 Job 단위 override를 simulation parameter snapshot에 임의 저장하지 않는다.
- terminal Job 이력은 같은 simulation에 유지하며, canonical snapshot이 실행 가능하고 active Job이 없으면 같은 `simulationId`에 다음 Job을 제출한다. terminal snapshot 자체를 편집해야 할 때만 manual PUT 상태 제약에 맞는 별도 simulation 저장 흐름을 검토한다.
- 현재 frontend Job monitor는 HTTP sync/polling 계약을 따른다. backend ref의 WebSocket endpoint를 source 확인 없이 연결하지 않는다.
- Job result, event, cancel, visualization은 실제 `jobId`에 귀속한다.
- 동시 active Job처럼 backend authoritative constraint가 필요한 기능은 frontend gate만 제거해 완료하지 않는다.
