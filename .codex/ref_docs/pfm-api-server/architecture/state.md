# State

## 상태 저장 위치

- 요청 범위 상태:
  `request.state.authenticated_account_dto`, `request.state.request_id`, `request.state.trace_id`. 허용된 Lab 기준 정보 API를 API Key로 호출한 경우에는 DB 사용자 대신 최소 권한의 합성 인증 계정 DTO를 요청 범위에서만 저장한다.
- 영속 상태:
  MySQL 테이블 `users`, `account_email_verifications`, `account_requests`, `user_refresh_tokens`, `cms_assets`, `pages`, `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups`, `feedback_forms`, `feedback_form_columns`, `feedback_form_cell_values`, `chat_sessions`, `chat_messages`, `chat_message_feedbacks`, `simulations`, `simulation_jobs`, `simulation_job_events`, `simulation_results`, `visualizations`, `visualization_exports`
- 임시 계산 상태:
  Lab parameter dictionary와 입력 템플릿 목록/default-filled 상세 조회 응답, 시뮬레이션 누락 필드 목록, 실행 payload, 시각화 update payload
- 정적 프론트 MVP 상태:
  `frontend-mvp/app.js`의 단일 `state` 객체가 인증, 선택된 simulation/job/result/visualization, API 응답 cache, WebSocket handle과 Inspector log를 보관한다. 이 상태는 DB의 권위 있는 상태가 아니며 새로고침/조회 응답으로 교체한다.

## 상태 종류

- 인증 상태:
  JWT access token, opaque refresh token 해시, 인증 계정 정보, 관리자 권한 여부, 이메일 인증 여부. `API_SERVER_API_KEY`는 환경 설정으로만 관리하며 DB 또는 요청 상태에 원문을 저장하지 않는다.
- CMS 상태:
  홈페이지 페이지 JSON 콘텐츠, MySQL 파일 자산 바이너리와 메타데이터, 공지/갤러리/논문/프로젝트/구성원/졸업생/팝업 데이터, 팝업 활성 여부
- 피드백 form 상태:
  피드백 sheet/form metadata, 질문 컬럼 metadata, row UUID 로 묶이는 문자열 cell 값, 작성자 사용자 UUID, 연결된 시뮬레이션 job UUID, soft delete 시각
- 채팅 상태:
  대화 세션 상태, 연결된 시뮬레이션 UUID, 메시지 순서, assistant 메시지 이력, AI assistant 메시지 좋아요/싫어요 피드백, 레거시 LLM duplicate confirmation pending action. 채팅을 사용하지 않는 수동 시뮬레이션도 메시지와 `last_message_at`이 없는 `active` 세션에 귀속된다.
- 시뮬레이션 상태:
  `draft`, `ready`, `queued`, `running`, `completed`, `failed`. 최신 canonical 실행 설정은 생성 출처와 무관하게 `lab_parameter_dictionary_v1` 계약, dictionary version, 공식 case와 `(parameterName, occurrence, value)` snapshot으로 구분한다.
- 실행 상태:
  `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`
- 결과 상태:
  `completed`, `failed`
- 시각화 상태:
  `created`, `active`, `closing`, `closed`, `failed`
- 시각화 export 상태:
  `queued`, `running`, `completed`, `failed`, `cancelled`, `expired`

## 상태 분리 기준

- Entity는 DB 상태를 표현한다.
- Request/Response DTO는 API 계약만 표현한다.
- Enum은 애플리케이션 계층에서 대문자 멤버로 관리하고, 저장소 계층에서 소문자 DB 문자열로 변환한다.
- 외부 노출 UUID와 MySQL 내부 조인용 정수 PK를 분리한다.
- 시각화는 API 서버가 생성한 `visualizations.visualization_uuid`를 public `visualizationId`로 사용하고, Trame가 생성한 `session_id`는 `visualizations.trame_session_id`에만 저장한다. 소유권 검증 뒤 public ID를 internal ID로 변환하며 internal ID와 직접 Trame viewer/WebSocket URL은 public 상태가 아니다.
- 시각화 export는 호환성을 위해 별도 로컬 공개 UUID 없이 upstream `export_job_id`를 공개 식별자로 유지한다. 대신 `visualization_exports.visualization_id` FK와 인증 사용자가 접근 가능한 `visualizations.visualization_uuid`를 함께 조회해 임의 upstream ID 사용을 차단한다. 생성 당시 `source_trame_session_id`를 snapshot으로 저장해 부모 시각화가 stale 세션을 교체한 뒤에도 기존 export 응답의 source identity를 원래 세션과 검증한다. artifact와 manifest 본문은 upstream 상태이며 로컬 영속 상태가 아니다.
- access token 인증 상태는 JWT 클레임과 요청 컨텍스트로 분리하고, refresh token 상태는 `user_refresh_tokens` 테이블의 해시/만료/폐기 시각으로 관리한다.
- API Key 대체 인증은 허용된 6개 Lab 기준 정보 GET API의 요청 범위에서만 최소 권한 합성 계정을 만든다. DB 사용자·refresh token 상태를 만들거나 갱신하지 않으며 `API_SERVER_API_KEY`가 비어 있으면 비활성화된다.
- 이메일 인증 상태는 `users.email`, `users.email_verified_at` 으로 관리한다. 인증 코드 원문은 저장하지 않고 `account_email_verifications.code_hash` 에 SHA-256 해시만 저장한다.
- LLM worker/proxy 최신 public 정상 응답 상태는 `canRun:boolean`, `parameter:object|null`, `missingFields:array<string>`, `llmResponse:string`의 정확한 네 필드로 고정한다. 누락·추가·타입 오류가 있는 HTTP 200 응답은 외부 연동 실패로 격리해 simulation state를 변경하지 않는다. 유효한 응답의 `parameter`는 시뮬레이션 초안 cache, `llmResponse`는 assistant 메시지 이력으로 반영한다. canonical 응답은 `canRun=true`와 빈 `missingFields`를 동시에 만족할 때만 `ready`이며, 그 외에는 `draft`와 누락 상태를 저장한다. 레거시 duplicate pending action은 기존 세션 호환용으로만 유지한다.
- `simulations.parameters_json`의 `contract="lab_parameter_dictionary_v1"`는 생성 출처와 무관한 실행 canonical 상태다. 수동 PUT과 검증된 LLM 응답 모두 `alloyType`, `inputTemplate`, nullable `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters[]`를 같은 snapshot으로 저장할 수 있다. Worker canonical 응답에서는 `inputTemplateVersion` 키가 필수이고 `parameters`가 최소 1개지만, 기존 수동 API의 버전 키 생략·빈 배열 호환은 별도 계약으로 유지한다. lazy migration PUT으로 만들어진 snapshot에는 optional 내부 `_legacyMigrationRequestFingerprint`가 추가될 수 있지만 LLM 응답에는 허용하지 않고 API/preview/Worker/Lab/job 공개 상태에서도 제거한다.
- 구 typed/raw snapshot의 code-only lazy migration은 상세/preview 조회, legacy PATCH·LLM 저장, 채팅 연결 초안 사용, 실행 제출과 내부 duplicate 재사용처럼 실제 runtime 값을 읽는 경계에서 수행한다. 저장된 값이 현재 공식 case이면 해당 template을 사용하고, case가 없거나 알 수 없으면 유사도 추측 없이 고정 reference `alsi_dendritic`을 사용한다. DB bulk migration, startup backfill, 스키마 migration과 별도 migration 상태/endpoint는 없다.
- 수동 PUT의 request-aware migration에서는 이미 수동 계약인 snapshot, 파라미터와 `composition_json`의 runtime 값이 모두 비어 있거나 null인 snapshot, 저장 case와 요청 case가 다른 snapshot을 migration 외부 조회 대상으로 삼지 않는다. 다른 case는 요청 전체 교체로 과거 값을 버린다. 저장 case가 없거나 같고 non-null 구 파라미터 또는 조성 값이 있을 때만 현재 dictionary mapping과 payload skeleton을 exact join한다.
- migration 후보는 Lab payload skeleton baseline 위에 legacy 값을 적용하고, PUT이 non-null로 명시한 값만 사용자 수정으로 우선한다. PUT이 `null`로 남긴 identity는 legacy 값을 유지하고, legacy에도 없으면 `null`로 남아 Lab 제출 시 선택 case의 값이 그대로 유지된다. `composition_json`은 `nABT`/`ABn`/`WFn`으로 변환하고 원소 대소문자 및 동등한 weight fraction 숫자를 의미상 비교하며, 구 `WFi`는 binary가 확정될 때만 `WF2`로 옮긴다. typed 양수 `coolingRate`는 음수 raw `COOLRATE` literal로 변환한다. 결과는 dictionary skeleton 전체 순서와 개수로 canonical화하고, 병합으로 확정된 `PH1..PHn` 및 `Matrix` 참조까지 현재 TDB 기준으로 검증한다. 값이 확정되지 않은 phase slot은 case 값 유지로 보고 검증에서 제외하되, phase 집합을 모른 채 phase 이름 형태의 `Matrix`를 `PHn`으로 바꿔야 하면 추측하지 않고 실패한다. unknown/conflict/user stale나 중복·범위 밖·모호한 phase가 하나라도 있으면 `422`로 전체 실패해 이전 상태를 유지한다.
- dictionary, 입력 템플릿 목록/상세와 TDB catalog 응답은 Lab의 현재 read-only 상태이며 DB에 별도 사전, template 또는 TDB catalog cache 테이블로 저장하지 않는다. 사용자가 선택해 저장한 family/case, 두 version과 identity/value snapshot만 시뮬레이션 JSON 컬럼에 남기고, 실행 TDB 선택은 job의 제출 payload snapshot에만 남긴다.
- 네 외부 조회 adapter는 공개 Lab Gateway의 dictionary, input template list/detail과 TDB catalog를 실제 호출한다. 연결 실패·timeout·Lab `503`은 도메인별 unavailable 오류로 변환하고 빈 catalog나 기본값 state로 캐시하지 않는다. Lazy migration 중 사용자 stale precondition과 목록에 없는 실행 TDB는 `422`, Lab 응답 자체의 malformed 계약은 `502`로 분리한다. Lazy migration은 dictionary 하나만 조회하므로 독립 조회 사이의 version race가 없다.
- 입력 템플릿 상세의 non-null `value`는 선택 case의 권위 있는 active 기본 literal이고 `null`은 inactive/absent 또는 disabled-placeholder-only 상태다. 기본값 없는 form이 필요할 때는 dictionary의 전체 `value=null` 골격을 사용하며 `inputTemplateVersion=null`로 저장한다.
- canonical `parameters[].value`는 생성 출처와 무관하게 `string|null` 상태다. `null`은 case baseline 보존, 문자열은 exact runtime literal이며 숫자·boolean·원소·phase alias의 별도 typed 상태로 파생하지 않는다.
- 수동 snapshot PUT은 `draft`/`ready`에서만 허용한다. LLM/legacy/title PATCH 전체 writer는 기존 계약대로 `queued`/`running`만 금지하고 `completed`/`failed` 수정은 허용한다. 두 종류의 전체 writer 모두 부모 행 잠금 안에서 서비스가 읽은 제목·상태·typed/조성/parameter/final/missing/executable·preview·실행 시각·귀속 세션·생성/수정 시각의 full persisted snapshot과 활성 job 부재를 확인한다. 일치한 동일 값 UPDATE의 `rowcount=0`은 no-op 성공이다. 대화 세션 제목 동기화와 preview/status는 담당 컬럼만 쓰는 partial writer이고 preview는 full snapshot guard, status는 최신 job·기대 job status·parameter revision guard를 사용한다.
- lazy migration 성공 요청의 fingerprint가 같은 PUT은 순차 재시도에서 write 없이, 동시 재시도에서는 CAS winner 저장 후 loser 재조회로 같은 `200` 상태에 수렴한다. 제출 예약은 fingerprint를 포함한 내부 expected snapshot으로 부모 revision을 잠그되 job의 parameter/final snapshot에는 fingerprint를 저장하지 않는다.
- AI assistant 메시지 피드백 상태는 `chat_message_feedbacks` 에 저장한다. 피드백을 누르지 않은 상태는 row 부재로 표현하고, `message_id + rater_user_id` 유니크 제약으로 같은 사용자의 같은 메시지 평가는 하나의 row만 유지한다.
- MySQL CMS 상태는 기존 서비스 계정 상태와 분리한다. 조회는 인증 상태 없이 가능하지만, 파일 가져오기와 생성/수정/삭제는 인증 계정의 `UserRole.ADMIN` 검증을 통과해야 한다. `UserRole.KMU_CMSL` 은 CMS 관리자 권한이 아니며 게시물 업로드/편집/삭제나 페이지 편집 권한으로 취급하지 않는다. CMS 이미지와 첨부 파일은 Supabase Storage URL이 아니라 `cms_assets` 바이너리와 asset ID 참조로 관리한다. 대표 이미지/썸네일은 단일 `*_asset_id`, 여러 이미지는 `image_asset_ids` JSON 배열을 사용한다.
- 피드백 form 상태는 form, column, cell 값 3테이블로 분리한다. row 전용 테이블은 만들지 않고 `feedback_form_cell_values.row_uuid` 로 여러 column 값을 하나의 row 로 묶는다. `feedback_form_columns.data_type` 은 표시/해석 metadata 이며, 실제 값은 항상 `feedback_form_cell_values.value_text` 문자열로 저장해 column 타입 변경이 기존 값 타입 오류를 만들지 않도록 한다.

## 상태 전이 규칙

- 계정 요청:
  `pending -> approved` 또는 `pending -> rejected`
- 이메일 인증:
  승인 직후와 기존 사용자는 `email=null`, `email_verified_at=null` 이며, 인증 코드 확인 성공 시 `email=<인증 이메일>`, `email_verified_at=<현재 시각>` 으로 전이된다. 환경변수 기반 기본 관리자 계정은 `email_verified_at=null` 이어도 인증 요구에서 제외된다.
- 시뮬레이션:
  생성 직후는 `draft`다. 유효한 dictionary 기반 수동 snapshot을 PUT하면 `ready`와 `is_executable=true`로 전이된다. access-triggered lazy migration은 current dictionary/reference template exact join과 전체 검증 및 snapshot CAS가 모두 성공하면 기존 status와 `is_executable`을 보존한 채 구조만 canonical로 바꾼다. 수동 PUT의 request-aware migration은 일반 PUT과 같이 `ready`와 `is_executable=true`로 전이된다. migration `422`/`502`/`503` 또는 CAS `409`에서는 기존 파라미터, preview와 상태를 유지한다. `queued`, `running`, `completed`, `failed`에서는 수동 PUT을 허용하지 않아 `ready`로 회귀하지 않는다. 구 typed PATCH의 `ready` cache는 최신 Lab 제출 가능 상태를 보장하지 않으며 job 생성 시 수동 계약이 아니면 `422`다. 실행 제출 성공 시 `queued`, 랩서버 제출 최종 실패 시 `failed`다. 실행 중에는 자식 실행 작업의 상태 동기화 결과에 따라 `queued -> running -> completed` 또는 `queued -> running -> failed`로 전이된다. 부모 status partial writer는 job이 최신이고 기대 status이며 현재 공개 parameter revision이 job snapshot과 같은 경우에만 전이를 저장한다. 단, 과거 job snapshot 두 컬럼이 모두 `NULL`인 배포 전 실행은 non-manual typed/raw 부모가 아직 `queued`/`running`일 때만 종료 상태 동기화를 허용한다. 최신 수동 계약 또는 `draft`/`ready` 부모는 job 자체만 동기화하고 부모 상태를 유지한다.
- LLM canonical 상태 전이:
  legacy snapshot은 canonical 응답으로 전체 교체할 수 있고 canonical snapshot은 canonical 응답으로 전체 교체한다. `canRun=true`이고 `missingFields=[]`이면 `ready`, false이거나 누락이 있으면 `draft`다. 동일한 유효 canonical 공개 snapshot의 false/빈 누락 echo만 no-op이며 동일 legacy echo는 기존 legacy writer를 사용한다. canonical snapshot에 legacy 응답이 오거나 unknown/mixed/malformed canonical 후보가 오면 기존 상태를 유지한다. LLM writer는 `queued`/`running`을 수정하지 않으며 다른 상태의 write도 full-snapshot CAS와 활성 job 검사를 통과해야 한다.
- 실행 작업:
  non-null `tdbFile`은 현재 Lab catalog exact membership을 검증한 뒤 `submitted_payload_json.tdb_file`로 저장한다. template/family와 결합하지 않으며 생략 또는 `null`이면 catalog 조회와 payload 필드를 모두 생략해 template 기본 TDB를 사용한다. 외부 호출 전에 `submitted` attempt를 먼저 저장한다. `latest_progress_json.submissionState`는 `awaiting_upstream_response`, `accepted`, `reconciliation_required`, `reconciled`, `reconciled_not_found`, `rejected`, `local_snapshot_persistence_failed` 같은 제출 하위 상태를 보존한다. Lab `accepted`는 background materialization/build/run 완료가 아니며 이후 `pending`, `running`, `completed`, `failed`, `cancelled` 전이는 상태 동기화로 반영한다. 원격 생성 여부가 불명확하면 `submitted`를 유지해 재제출을 막고 stable `submitted_payload_json.simulation_name`으로 Lab 목록을 재조정한다. Exact match 한 건은 `reconciled`, 정상 목록에서 미발견은 `reconciled_not_found`로 전이하고, 중복·malformed·일시 장애는 불명확 상태를 유지한다. 취소 응답의 `stop_pending`/`stopping`은 terminal이 아니며 Lab `stopped` 확인 시 public `cancelled`가 된다. 취소 성공과 실패 `409`의 terminal 상태는 응답의 사용자 UUID와 Lab 작업 ID가 현재 job identity와 정확히 일치할 때만 반영한다. 매핑 가능한 실행 작업 상태는 부모 시뮬레이션 상태에도 보정하되, 같은 시뮬레이션의 최신 실행 작업만 부모 상태를 대표한다.
  이미 `completed` 또는 `failed`인 job도 `sync=true`이면 MPI snapshot 유무와 관계없이 Lab 상태 상세를 다시 읽는다. 서로 다른 terminal 상태가 확인되면 Lab 값을 기준으로 job snapshot을 교정하고 최신 실행의 부모 시뮬레이션과 job event까지 함께 보정한다. stale non-terminal polling은 기존 status, error, progress/current step, lifecycle 시각과 terminal `latest_progress_json`을 유지하며 strict 검증된 `mpi_nodes_json`/`mpi_processes`만 채운다. 로컬 `cancelled`는 사용자 취소 상태 보호를 위해 재조회하지 않는다.
- 시각화:
  생성 성공 또는 PFM 세션 채택 시 public `visualization_uuid`와 internal `trame_session_id` 매핑을 저장하고 `created`, 업데이트 성공 시 `active`가 된다. 종료 요청은 upstream 호출 전에 `closing`, 성공 또는 세션 없음 `404` 확인 시 `closed`가 된다. timeout/5xx는 `closing`을 유지해 후속 상세 조회·종료 재요청이 재조정하고, 명확한 non-404 4xx는 이전 상태를 복원한다. `created`/`active`만 제어 가능하며 그 밖의 상태는 제어·새 export·WebSocket에서 `409`다. 세션 상태 동기화·제어·종료에는 internal ID만 사용하고 응답에는 public ID만 사용한다.
  운용 가능한 internal session이 upstream `404`로 사라졌으면 같은 public UUID에 새 internal ID를 compare-and-swap으로 연결한다. 동시 재생성 중 하나만 이전 ID와 일치해 승리하며, loser는 자신이 만든 중복 세션을 닫고 현재 mapping을 읽는다. `closing`, `closed`, `failed`에서는 stale 재생성을 하지 않는다.
- 시각화 export:
  생성 응답 상태와 그 순간의 internal session snapshot을 `visualization_exports.status`, `source_trame_session_id`에 저장한다. 상태 조회·manifest·취소 응답은 source session, job ID, type, status뿐 아니라 Export Job의 progress/planned frames/partial/files/timestamp와 Manifest의 version/request/environment/files/logs/null shape까지 검증한 뒤 `queued`, `running`, `completed`, `failed`, `cancelled`, `expired` 중 최신 upstream 상태를 동기화한다. malformed 응답은 `502`로 거부하고 로컬 status를 바꾸지 않는다. terminal job 취소는 기존 상태를 유지하는 no-op이며, 부모 시각화 삭제 시 export 매핑도 cascade 물리 삭제된다.
- duplicate confirmation:
  최신 worker public 응답은 duplicate confirmation workflow 를 노출하지 않으므로 새 pending action 을 생성하지 않는다. 기존 세션에 남아 있는 레거시 `DUPLICATE_CONFIRMATION` 은 만료, 실행 시작, 취소 등 기존 정리 조건에 따라 제거한다.
- CMS 콘텐츠:
  별도 상태 전이는 없다. `pages.content` 는 전체 JSON 교체로 수정되고, 게시물성 리소스는 생성/부분 수정/물리 삭제만 수행한다. `popups.is_active` 는 공개 팝업 필터 조건으로 사용한다. 파일은 `cms_assets` 에 단건/배치 import 또는 같은 원본 상대 경로 기준 갱신되며 콘텐츠 테이블은 asset ID만 참조한다. 다중 이미지 필드는 JSON 배열 값만 바뀌며 파일 바이너리 자체는 `cms_assets.content_data` 에 유지된다.
- 피드백 form:
  form, 질문 컬럼, row 는 생성 후 수정 가능하며 삭제 요청 시 `deleted_at=null -> deleted_at=<현재 시각>` 으로 soft delete 처리된다. hard delete 는 수행하지 않는다. row 수정·삭제는 작성자 본인만 수행할 수 있고, 타인의 row 는 열람만 가능하다.

### 실행 작업 상태와 시뮬레이션 상태 매핑

랩서버 상태 동기화 결과를 부모 시뮬레이션 상태로 반영할 때 다음 규칙을 사용한다(`map_job_status_to_simulation_status`).

- `submitted`, `pending` -> 시뮬레이션 `queued`
- `running` -> 시뮬레이션 `running`
- `completed` -> 시뮬레이션 `completed`
- `failed` -> 시뮬레이션 `failed`
- `cancelled` -> 직접 매핑 없음. 별도 후처리에서 결과 아티팩트 유무로 결정한다.

### Lab raw 상태와 실행 작업 상태 매핑

| Lab raw state | API 서버 실행 상태 | terminal |
| --- | --- | --- |
| `pending` | `pending` | 아니오 |
| `building` | `running` | 아니오 |
| `running` | `running` | 아니오 |
| `stopping` | `running` | 아니오 |
| `completed` | `completed` | 예 |
| `failed` | `failed` | 예 |
| `stopped` | `cancelled` | 예 |

Lab cancel acknowledgement의 `status=stop_pending`도 중간 상태로 취급한다. 프론트 polling과 WebSocket 구독은 `completed`, `failed`, `cancelled` 중 하나를 확인할 때까지 유지한다.

### 취소 후 시뮬레이션 상태 후처리

사용자가 실행 취소를 요청해도 Lab 응답이 `stop_pending`/`stopping`이면 실행 작업은 아직 terminal이 아니다. Lab `stopped`가 확인되어 public `cancelled`로 동기화된 뒤, 시뮬레이션 enum에는 `cancelled`가 없으므로 결과 아티팩트를 확인해 다음 규칙으로 부모 상태를 갱신한다(`synchronize_simulation_status_after_cancellation`).

- 결과 레코드가 있고 `result_status = completed` 이면(출력 파일 또는 로그/BASIC 아티팩트가 하나라도 존재) 시뮬레이션 상태를 `completed` 로 갱신한다.
- 결과 레코드가 없거나 `result_status = failed` 이면 시뮬레이션 상태를 `failed` 로 갱신한다.
- 시뮬레이션 상태가 이미 `completed` 또는 `failed` 면 이 후처리는 동작하지 않는다(자연 종료 결과를 덮어쓰지 않기 위함).

현재 코드는 `GET /api/v1/jobs/{jobId}`, `GET /api/v1/simulations/{simulationId}/jobs`, `GET /api/v1/jobs/{jobId}/events`, `WS /api/v1/jobs/{jobId}/monitor/ws` 호출 시 `sync=true` 기본값이면 랩서버 HTTP 상태 상세로 현재 `status` 와 MPI 노드/CPU 슬롯 배정을 동기화해 `running`, `completed`, `failed` 같은 후속 전이를 저장할 수 있다. 로컬 `completed`/`failed`와 Lab terminal 상태가 다르면 Lab 값을 기준으로 job, 최신 실행의 부모 시뮬레이션, job event를 교정하며, stale non-terminal 상태는 terminal snapshot을 회귀시키지 않는다. 상태 상세가 Gateway envelope 형태이면 상위 `status=success` 보다 내부 `response.state`/`data.state` 같은 실제 실행 상태를 우선한다. 결과 조회/동기화 경로에서도 랩서버 상태 상세가 `pending`, `running`, 종료 상태를 반환하면 active 실행 작업 상태를 함께 저장한다. 이때 실행 작업이 `running`, `completed`, `failed` 등으로 확인되었거나 이미 로컬에 저장되어 있고 해당 작업이 최신 실행이면 부모 시뮬레이션 상태도 같은 실행 의미로 보정한다. 과거 실행 작업 또는 과거 결과를 조회해도 최신 실행에서 결정된 부모 시뮬레이션 상태를 덮어쓰지 않는다. 취소 요청이 업스트림 `409` 로 실패했더라도 응답 본문에 `current_status=failed` 같은 종료 상태가 있으면 예외를 반환하기 전에 실행 작업 상태를 먼저 동기화한다. `sync=false` 이면 외부 호출 없이 DB 캐시만 사용한다. 별도 백그라운드 워커나 업스트림 콜백 없이 조회 또는 연결 시점에만 반영된다.

실행 작업의 파라미터와 Lab 제출 요청 상태는 `simulation_jobs.parameter_snapshot_json`, `final_parameter_snapshot_json`, `submitted_payload_json`, `input_filename`, `input_path`, `input_content`, `input_summary`에 저장한다. 수동 PUT 또는 검증된 LLM 응답으로 만들어진 두 parameter snapshot은 nullable `inputTemplateVersion`을 포함한 공개 `lab_parameter_dictionary_v1` canonical JSON을 보존하며 DB 내부 `_legacyMigrationRequestFingerprint`는 제거한다. 반대로 작업 예약의 부모 row precondition에는 fingerprint를 포함한 내부 `parameters_json` exact snapshot을 사용해 revision을 놓치지 않는다. `submitted_payload_json`/`input_content`는 snake_case Lab 요청의 `parameter_dictionary_version`, non-null일 때만 존재하는 `input_template_version`, `parameters[].value`의 `string|null`을 그대로 보존한다. `input_summary`의 `suppliedValueCount`는 non-null 값 개수이며 template 기본값도 포함하므로 사용자 override 상태가 아니다. `input_*`는 `lab-simulation-request.json` outbound snapshot이며 실제 Lab-generated `AA_PFM_input.TXT`의 권위 있는 사본이 아니다. 이 컬럼은 기존 데이터 마이그레이션 호환을 위해 모두 nullable이며, 결과 입력 snapshot 조회는 job 값을 우선 사용하고 snapshot이 없는 과거 데이터에 한해 `simulations.latest_input_*` 값을 fallback으로 사용한다.

동일 simulation의 제출 직렬화는 부모 `simulations` 행 잠금 아래 활성 job 조회와 `SUBMITTED` INSERT를 한 트랜잭션으로 수행한다. public `job_uuid`는 Lab 제출 이름 suffix를 만드는 stable submission identifier와 같고, Lab 이름 원문은 `submitted_payload_json.simulation_name`에 남는다. 응답 경계에서는 안전한 상대 `input_path`만 유지하고 절대 경로는 `[REDACTED_PATH]`로 마스킹한다.

## 프론트 MVP 상태 분리

- default-filled 편집기는 template list와 선택 detail의 `inputTemplate`, `alloyType`, `dictionaryVersion`, `inputTemplateVersion`, `requestPayload.parameters`를 임시 상태로 보관한다. empty-form 모드에서만 dictionary의 `dictionaryVersion`, `mappings`, 전체 null `requestPayload.parameters`를 사용한다.
- 두 모드 모두 `(parameterName, occurrence)`를 row key로 사용한다. dictionary의 `inputName`은 표시/추적 metadata일 뿐 PUT body state가 아니다.
- form의 `value`는 문자열 또는 `null`로 유지한다. 숫자 input으로 강제 변환하거나 trim한 값을 원본 state에 덮어쓰지 않는다.
- 저장 성공 뒤 `state.simulationDetail.parameters`는 `contract`, `alloyType`, `inputTemplate`, nullable `inputTemplateVersion`, `parameterDictionaryVersion`, `parameters[]`를 가진 서버 응답 cache로 교체한다.
- form DOM 값은 편집 중 임시 상태이고 저장 성공 전까지 `state.simulationDetail`을 덮어쓰지 않는다.
- `state.jobDetail.status`는 API 서버 public 상태만 사용하며 raw Lab `building`, `stopping`, `stopped`를 화면 terminal 판정에 직접 사용하지 않는다.
- `state.sockets.jobMonitor`는 연결 handle일 뿐 실행 상태의 단일 출처가 아니다. WebSocket 유실 시 REST detail polling으로 복구한다.
- job monitor 수신 메시지는 API 서버가 허용 필드만 남긴 공개 event다. `jobId`와 backend `simulationId`를 사용하고 Lab `user_uuid`, Lab `simulation_id`, `simulation_name`을 frontend state에 저장하지 않는다.
- preview state는 dictionary 기반 outbound request 표시용이며 solver input 원문 cache로 취급하지 않는다.
- Inspector log에는 access token query, Lab credential, 원격 내부 URL을 원문으로 저장하지 않는다.

## 상태 관리 규칙

- 상태 변경은 서비스 계층에서만 수행한다.
- 저장소는 상태 변경 규칙을 판단하지 않고 전달받은 상태를 저장한다.
- 문자열 하드코딩 대신 Enum을 사용한다.
- 워크벤치 리소스 상태는 항상 접근 권한 검증 후 조회 또는 수정한다.
- CMS 리소스 조회는 공개 API로 제공하고, CMS 리소스 변경은 서비스 계층에서 관리자 권한 검증 후에만 수행한다.
- 피드백 form 조회는 인증된 사용자에게 제공하고, form/column 생성·수정·삭제와 row 작성은 서비스 계층에서 `ADMIN` 또는 `KMU_CMSL` 권한 검증 후에만 수행한다.
- 피드백 form row 수정·삭제는 작성자 UUID 기준으로 제한한다.
- 대화 세션 삭제는 상태 전이가 아니라 물리 삭제이며, 랩서버 결과 삭제가 성공 또는 원격 `404` no-op 으로 확인된 뒤에만 로컬 영속 상태를 삭제한다.
- 백엔드는 영속 상태용 In-Memory Store를 사용하지 않고 MySQL을 기준으로 관리한다. 정적 프론트의 `state`는 화면 수명 동안만 존재하는 응답 cache다.
- 요청 범위 로그 상관관계는 `request_id`, `trace_id`, `simulation_id` 를 기준으로 묶는다.
- 외부 서버 호출 실패와 시뮬레이션 상태 전이는 같은 요청 로그 흐름에서 함께 추적 가능해야 한다.
