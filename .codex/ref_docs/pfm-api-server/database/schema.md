# Database Schema

## 개요

- 데이터 저장소는 MySQL이다.
- 스키마 생성은 startup 시 `MysqlAuthenticationSchemaInitializer`, `MysqlCmsSchemaInitializer`, `MysqlFeedbackFormSchemaInitializer` 가 수행한다.
- 외부 공개 리소스를 저장하는 주요 테이블은 내부 조인용 `BIGINT UNSIGNED id` 와 외부 노출용 UUID 컬럼을 함께 사용한다. `visualization_exports`는 별도 공개 UUID를 만들지 않고 upstream `export_job_id`를 공개 경로 식별자로 사용하는 소유권 매핑 테이블이다.
- 기존 인증/CMS/워크벤치 핵심 테이블은 소프트 삭제 컬럼을 사용하지 않는다. 피드백 form 도메인은 추후 hard delete 전환 가능성을 남기기 위해 `deleted_at` 기반 soft delete 를 사용한다.
- Enum 값은 DB에는 소문자 문자열로 저장되고, 애플리케이션에서는 Enum으로 매핑한다.
- JSON 기반 유연 필드는 MySQL `JSON` 컬럼을 사용한다.
- 모든 `DATETIME` 컬럼은 대한민국 표준시(KST, UTC+09:00) 기준 시각을 timezone 없는 MySQL `DATETIME` 값으로 저장한다. 애플리케이션에서 읽을 때는 해당 값을 KST 시각으로 해석한다.

## Table: users

설명:
서비스 사용자 계정 정보를 저장한다.

역할:
인증, 권한, 사용자 소유 리소스의 기준 테이블이다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `user_uuid` (`CHAR(36)`, required, unique, index `uk_users_user_uuid`): 외부 공개 사용자 UUID
- `login_id` (`VARCHAR(50)`, required, unique, index `uk_users_login_id`): 로그인 아이디
- `password_hash` (`VARCHAR(255)`, required): SHA-256 비밀번호 해시
- `name` (`VARCHAR(100)`, required): 사용자 표시 이름
- `organization` (`VARCHAR(150)`, optional): 소속 기관
- `email` (`VARCHAR(320)`, optional, unique, index `uk_users_email`): 인증 완료된 이메일 주소. 기존 사용자와 신규 승인 직후 사용자는 `null`
- `email_verified_at` (`DATETIME`, optional): 이메일 인증 완료 시각. 이메일 인증 전 또는 환경변수 기반 기본 관리자 계정은 `null`
- `role` (`ENUM`, required, default `user`, index `ix_users_role`): 사용자 역할, 값 `user`, `admin`, `kmu_cmsl`. `kmu_cmsl` 은 일반 사용자 권한에 랩서버 노드 상태 열람 권한과 피드백 form 작성/관리 권한이 추가된 특수 역할이며 전체 관리자 권한은 아니다.
- `status` (`ENUM`, required, default `active`, index `ix_users_status`): 사용자 상태, 값 `active`, `inactive`
- `approved_at` (`DATETIME`, optional): 계정 승인 시각
- `approved_by_user_id` (`BIGINT UNSIGNED`, optional, FK -> `users.id`): 승인한 관리자 내부 PK
- `last_login_at` (`DATETIME`, optional): 마지막 로그인 시각
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각

관계:
- `approved_by_user_id` -> `users.id`

soft delete:
- 사용하지 않음

## Table: account_email_verifications

설명:
이메일 인증 코드와 비밀번호 재설정 인증 코드 발송/확인 이력을 저장한다.

역할:
승인된 계정이 서비스 기능을 사용하기 전에 이메일 소유 여부를 확인하거나, 인증 완료된 이메일로 비밀번호 재설정을 진행하기 위한 6자리 인증 코드 저장소다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `verification_uuid` (`CHAR(36)`, required, unique, index `uk_account_email_verifications_uuid`): 외부 추적용 인증 요청 UUID
- `user_id` (`BIGINT UNSIGNED`, required, index `ix_account_email_verifications_user_created_at`, FK -> `users.id`): 인증을 요청한 사용자 내부 PK
- `email` (`VARCHAR(320)`, required, index `ix_account_email_verifications_email`): 이메일 인증 또는 비밀번호 재설정 인증 대상 이메일 주소
- `code_hash` (`VARCHAR(255)`, required): 6자리 인증 코드의 SHA-256 해시
- `expires_at` (`DATETIME`, required): 인증 코드 만료 시각
- `consumed_at` (`DATETIME`, optional): 인증 성공으로 코드가 사용된 시각
- `created_at` (`DATETIME`, required): 인증 코드 생성 시각

관계:
- `user_id` -> `users.id`

soft delete:
- 사용하지 않음

## Table: account_requests

설명:
공개 사용자의 계정 생성 요청을 저장한다.

역할:
관리자 승인/거절 워크플로의 입력 데이터와 처리 이력을 보존한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `request_uuid` (`CHAR(36)`, required, unique, index `uk_account_requests_request_uuid`): 외부 공개 요청 UUID
- `requested_login_id` (`VARCHAR(50)`, required, index `ix_account_requests_requested_login_id`): 요청한 로그인 아이디
- `password_hash` (`VARCHAR(255)`, required): 저장용 비밀번호 해시
- `name` (`VARCHAR(100)`, required): 신청자 이름
- `organization` (`VARCHAR(150)`, optional): 신청자 소속 기관
- `purpose` (`TEXT`, required): 사용 목적
- `status` (`ENUM`, required, default `pending`, index `ix_account_requests_status`): 요청 상태, 값 `pending`, `approved`, `rejected`
- `reviewed_by_user_id` (`BIGINT UNSIGNED`, optional, FK -> `users.id`): 검토 관리자 내부 PK
- `reviewed_at` (`DATETIME`, optional): 검토 시각
- `rejection_reason` (`TEXT`, optional): 거절 사유
- `created_user_id` (`BIGINT UNSIGNED`, optional, FK -> `users.id`): 승인 시 생성된 사용자 내부 PK
- `requested_at` (`DATETIME`, required): 요청 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각

관계:
- `reviewed_by_user_id` -> `users.id`
- `created_user_id` -> `users.id`

soft delete:
- 사용하지 않음

## Table: user_refresh_tokens

설명:
opaque refresh token 정보를 저장한다.

역할:
JWT access token 재발급에 사용하는 refresh token 저장소다. refresh token 원문은 저장하지 않고 SHA-256 해시만 저장한다. access token은 JWT 자체 서명과 만료로 검증하며 이 테이블을 조회하지 않는다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `user_id` (`BIGINT UNSIGNED`, required, index `ix_user_refresh_tokens_user_id`, FK -> `users.id`): refresh token 소유 사용자 내부 PK
- `token_hash` (`VARCHAR(255)`, required, unique, index `uk_user_refresh_tokens_token_hash`): refresh token SHA-256 해시
- `expires_at` (`DATETIME`, required): refresh token 만료 시각
- `revoked_at` (`DATETIME`, optional): refresh token 폐기 시각. rotation, logout, 재사용 감지 시 설정된다.
- `created_at` (`DATETIME`, required): refresh token 생성 시각

관계:
- `user_id` -> `users.id`

soft delete:
- 사용하지 않음

## Table: chat_sessions

설명:
사용자 대화 세션 메타데이터를 저장한다.

역할:
채팅 제목, 최근 활동 시각, 연결된 시뮬레이션 정보를 관리한다.
`POST /api/v1/simulations`에 `chatSessionId`가 없으면 채팅 메시지를 전혀 사용하지 않는 수동 시뮬레이션의 귀속을 위해 빈 세션도 이 테이블에 생성한다.
레거시 LLM duplicate warning 후속 선택을 이어가기 위한 pending action 컬럼도 세션 단위로 남아 있지만, 최신 worker public 응답은 새 pending action 을 생성하지 않는다.
세션 삭제 API는 soft delete가 아니라 세션에 종속된 메시지, 시뮬레이션, 실행 작업, 실행 이벤트, 결과, 시각화를 FK 역순으로 물리 삭제한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `session_uuid` (`CHAR(36)`, required, unique, index `uk_chat_sessions_session_uuid`): 외부 공개 세션 UUID
- `user_id` (`BIGINT UNSIGNED`, required, index `ix_chat_sessions_user_created_at`, FK -> `users.id`): 세션 소유 사용자 내부 PK
- `title` (`VARCHAR(200)`, required): 세션 제목
- `status` (`ENUM`, required, default `active`, index `ix_chat_sessions_status`): 세션 상태, 값 `active`, `closed`
- `linked_simulation_id` (`BIGINT UNSIGNED`, optional): 연결된 시뮬레이션 내부 PK, 현재 FK 제약은 없음
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각
- `last_message_at` (`DATETIME`, optional): 마지막 메시지 시각. 수동 시뮬레이션 귀속만 위한 자동 생성 세션은 메시지가 없으므로 `NULL`
- `pending_action_type` (`VARCHAR(100)`, optional): 세션 기준으로 이어져야 하는 대기 workflow 타입. 현재 값은 `DUPLICATE_CONFIRMATION`
- `pending_action_payload_json` (`JSON`, optional): 레거시 LLM proxy 응답의 `duplicate_pending_state` 원본 JSON. 최신 worker public 응답은 이 값을 새로 반환하지 않으며, 기존 값이 있을 때만 다음 요청의 `duplicatePendingState` 로 재전달할 수 있다.
- `pending_action_metadata_json` (`JSON`, optional): API 서버가 관리하는 duplicate workflow 요약 metadata. `backendAction`, `requiresUserConfirmation`, `duplicateDecisionStatus`, 후보 개수, 후보 식별자 목록 등을 저장한다. 기존 실험 재사용 적용 실패 시 `duplicateDecisionStatus=REUSE_EXISTING_FAILED` 로 유지한다.
- `pending_action_signature` (`VARCHAR(255)`, optional): 중복 실험 식별용 signature 요약값. `ui_hints.duplicate_signature` 에서 추출한다.
- `pending_action_source_request_id` (`VARCHAR(100)`, optional): pending state 를 만든 upstream request id
- `pending_action_created_at` (`DATETIME`, optional): pending action 저장 시각
- `pending_action_expires_at` (`DATETIME`, optional): pending action 만료 시각. 만료된 state 는 다음 요청 전에 제거한다.

관계:
- `user_id` -> `users.id`
- `linked_simulation_id` 는 논리적으로 `simulations.id` 를 참조하지만 FK 제약은 없다.
- 시뮬레이션 생성 저장소는 기존 세션 행을 `FOR UPDATE`로 잠그고, 자동 세션 생성·`simulations` INSERT·`linked_simulation_id` 갱신을 한 트랜잭션으로 처리한다. 별도 unique key 없이도 애플리케이션 생성 경로에서 세션 하나와 시뮬레이션 하나의 대응을 직렬화한다.

soft delete:
- 사용하지 않음
- `DELETE /api/v1/chat-sessions/{sessionId}` 호출 시 세션과 세션에 종속된 하위 로컬 데이터는 물리 삭제된다.

## Table: simulations

설명:
시뮬레이션 초안과 실행 준비 상태를 저장한다.

역할:
채팅 또는 메시지 없는 귀속 세션과 연결된 시뮬레이션 설계 정보, 실행 가능 여부, dictionary 기반 수동 파라미터 snapshot과 입력 미리보기를 관리한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `simulation_uuid` (`CHAR(36)`, required, unique, index `uk_simulations_simulation_uuid`): 외부 공개 시뮬레이션 UUID
- `user_id` (`BIGINT UNSIGNED`, required, index `ix_simulations_user_created_at`, FK -> `users.id`): 소유 사용자 내부 PK
- `chat_session_id` (`BIGINT UNSIGNED`, optional, index `ix_simulations_chat_session_id`, FK -> `chat_sessions.id`): 연결된 대화 세션 내부 PK
- `title` (`VARCHAR(200)`, required): 시뮬레이션 제목
- `status` (`ENUM`, required, default `draft`, index `ix_simulations_status`): 시뮬레이션 상태, 값 `draft`, `ready`, `queued`, `running`, `completed`, `failed`
- `simulation_type` (`VARCHAR(100)`, optional): 레거시 typed 시뮬레이션 타입. dictionary 기반 수동 흐름에서는 `NULL`
- `alloy_system` (`VARCHAR(100)`, optional): 합금계. dictionary 기반 수동 흐름에서는 Lab family인 `aluminum` 또는 `ndfeb`
- `composition_json` (`JSON`, optional): 레거시 typed 조성 정보. dictionary 기반 수동 흐름에서는 `NULL`
- `parameters_json` (`JSON`, optional): 세부 파라미터. 수동 PUT, 검증된 LLM 응답 또는 access-triggered lazy migration의 최신 canonical snapshot은 `{"contract":"lab_parameter_dictionary_v1","alloyType":"aluminum|ndfeb","inputTemplate":"<7개 공식 case 중 하나>","inputTemplateVersion":"<64자리 lowercase SHA-256>|null","parameterDictionaryVersion":"<64자리 lowercase SHA-256>","parameters":[{"parameterName":"string","occurrence":1,"value":"string|null"}],"_legacyMigrationRequestFingerprint":"<optional 64자리 lowercase SHA-256>"}` 구조다. 내부 fingerprint는 request-aware PUT migration의 순차·동시 멱등 재시도에만 사용하고 자동 읽기 이관 결과, LLM 응답, simulation API, preview, Worker/Lab payload와 job snapshot에서는 제거한다. 과거 typed camelCase, raw Solver actual-name, snake_case metadata, 빈/all-null JSON은 bulk update하지 않고 그대로 존재할 수 있으며 실제 파라미터를 읽거나 사용하는 API에서 현재 계약으로 교체될 수 있다
- `final_parameters_json` (`JSON`, optional): 실행 직전 확정 파라미터. 수동 PUT, `canRun=true`와 빈 `missingFields`를 만족한 canonical LLM 응답 또는 실행 가능한 legacy row의 자동 이관은 `parameters_json`과 같은 canonical shape를 저장한다. current/final에 서로 다른 legacy 값이 있으면 독립 변환하며, 과거 실행 row의 final이 `NULL` 또는 빈 객체면 current canonical snapshot으로 복구한다. LLM 응답이 실행 불가이거나 누락 필드가 있으면 `NULL`로 제거한다. 외부/job snapshot을 만들 때는 optional fingerprint를 제거
- `missing_fields_json` (`JSON`, optional): 누락 필드 목록. 유효한 수동 snapshot 또는 실행 가능한 canonical LLM 응답 저장 후에는 빈 배열이며, 실행 불가능한 canonical LLM draft에는 Worker `missingFields` 또는 내부 `llmValidation` sentinel을 저장한다
- `is_executable` (`BOOLEAN`, required, default `FALSE`): 실행 가능 여부
- `latest_input_filename` (`VARCHAR(255)`, optional): 최신 Lab 제출 요청 snapshot 파일명. 신규 데이터는 `lab-simulation-request.json`
- `latest_input_path` (`VARCHAR(500)`, optional): 최신 Lab 제출 요청 snapshot의 내부 경로
- `input_preview_content` (`LONGTEXT`, optional): Lab `SimulationRequest` outbound JSON preview 본문. 최신 수동 흐름은 `simulation_name`, `alloy_type`, `input_template`, non-null일 때만 존재하는 `input_template_version`, `parameter_dictionary_version`, `parameters[]`를 포함하며 실제 `AA_PFM_input.TXT` 본문은 아님
- `input_preview_summary` (`TEXT`, optional): Lab 제출 요청의 case, family, dictionary/template version, parameter 개수와 non-null 값 개수인 `suppliedValueCount` 요약. template 상세 기본값도 포함하므로 사용자 override 개수가 아님
- `last_executed_at` (`DATETIME`, optional): 마지막 실행 시각
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각

관계:
- `user_id` -> `users.id`
- `chat_session_id` -> `chat_sessions.id`

soft delete:
- 사용하지 않음

수동 parameter dictionary와 입력 템플릿 기능은 별도 dictionary/template 또는 migration 테이블이나 신규 컬럼을 만들지 않는다. DB bulk migration, startup backfill, 스키마 migration 또는 별도 migration endpoint도 없다. 대신 상세/preview GET, legacy PATCH·LLM 저장, 채팅의 기존 초안 사용, 실행 제출과 내부 duplicate 재사용 조회가 legacy runtime 값을 실제로 사용할 때 현재 Lab dictionary skeleton으로 변환하고 기존 JSON snapshot 컬럼에 full-snapshot CAS로 저장한다. List API, job status/result 동기화와 불변 과거 job snapshot은 이 경계에서 제외한다.

수동 PUT은 사용자 요청과 저장값을 함께 병합하는 request-aware migration 경계다. 이미 최신 계약인 row, `parameters_json`과 `composition_json`의 runtime 값이 모두 빈/전체 null인 row, 저장 case가 요청 case와 다른 row는 migration용 외부 조회 없이 요청값으로 전체 교체하고, 다른 case의 legacy 값은 carry하지 않는다. 저장 case가 없거나 같고 metadata 외 non-null 구 파라미터 또는 조성 값이 있을 때만 현재 dictionary의 exact `inputName -> (parameterName, occurrence)`와 payload skeleton identity를 join한다. skeleton의 `null` baseline, legacy 값, non-null 요청값 순서로 우선 적용하고 skeleton 전체 순서와 개수로 canonical화한다. 요청이 `null`로 남긴 identity는 legacy 값을 유지하며, 둘 다 없으면 `null`로 남아 Lab 제출 시 선택 case의 값이 유지된다.

access-triggered migration은 저장된 `parameters_json` 또는 `final_parameters_json`의 `inputTemplate`/`input_template`, 아니면 `simulation_type`/`alloy_system`의 값이 현재 공식 case이면 해당 template을 사용한다. case가 없거나 알 수 없는 값이면 alloy family, 제목이나 값 형태로 비슷한 case를 추측하지 않고 고정 reference `alsi_dendritic`을 사용한다. dictionary payload skeleton baseline 위에 legacy 값을 올리고, current/final 값을 같은 skeleton에서 각각 변환한 뒤 `simulation_type=NULL`, `composition_json=NULL`, template family `alloy_system`, canonical parameter/final과 preview를 함께 저장한다. 자동 이관 결과의 `inputTemplateVersion`은 항상 `null`이다. 구조 이관만으로 기존 status와 `is_executable`을 재판정하지 않는다. 초기 canonical revision의 누락된 `inputTemplateVersion` 키는 외부 조회 없이 `null`로 보완한다.

구 `composition_json`은 solvent, nested `solutes`와 legacy flat solute key를 대문자 원소 기호 및 `nABT`, `AB1..ABn`, `WF2..WFn`으로 변환한다. 같은 `ABn`의 대소문자 차이와 같은 `WFn`의 Decimal 수치상 동등한 finite literal은 같은 값으로 보며, 각 fraction은 `0 <= value < 1`, 전체 solute 합은 정확히 `1` 미만이어야 한다. 구 raw `WFi`는 current exact `WFi`가 없을 때 별도 조성에서 유도한 `nABT` 또는 구 raw `nABT`/연속 `ABn`으로 binary 조성을 확정하고 `WF2`가 있을 때만 그 값으로 옮긴다. fallback `WFi`도 같은 fraction 범위를 검증하며 조성에서 먼저 만든 `WF2`와 수치상 다르면 충돌 `422`, 다성분/불명 조성은 `422 ambiguous_legacy_weight_fraction`이다. 구 typed 양수 `coolingRate`는 음수 raw `COOLRATE` literal로 변환한다.

구 typed/raw phase는 현재 TDB allowlist로 검증한다. 병합으로 확정된 `PH1..PHn`은 유효하고 고유해야 하며 `Matrix`는 `nPHAT` 범위의 `PHn`을 참조해야 한다. skeleton baseline 때문에 값이 확정되지 않은 phase slot은 case 값 유지로 보고 검증에서 제외하되, phase 집합을 모른 채 phase 이름 형태의 `Matrix`를 `PHn`으로 확정해야 하면 추측하지 않고 실패한다. unknown non-null field, 범위 밖/중복 phase, 모호한 phase 별칭, alias/identity 충돌, 사용자 stale dictionary version 또는 안전하지 않은 legacy 값이 하나라도 있으면 `422`로 전체 실패하며 두 JSON 컬럼, preview와 상태를 쓰지 않는다. Lab dictionary 응답 자체의 version/count/order/identity 모순이나 non-null skeleton 값은 `502`다. Migration에 필요한 live dictionary 조회가 일시적으로 실패해도 `503`으로 끝내고 빈 상태를 저장하지 않는다. 동시 요청 중 한 요청이 먼저 완전한 canonical row를 저장하면 CAS loser는 최신 row로 수렴하고, 최신 row도 migration 대상이면 `409`로 원본을 보존한다.

자동 migration, 수동 PUT과 legacy/LLM/title PATCH 전체 writer는 서비스가 읽은 제목, 상태, typed/조성/parameter/final/missing/executable, preview, 실행 시각, 귀속 세션, 생성·수정 시각을 포함한 full persisted snapshot을 기대값으로 넘긴다. Repository는 simulation 행을 `FOR UPDATE`로 다시 읽어 전체 일치와 활성 job 부재를 검사한다. `DATETIME` write 자체를 DB의 초 단위 정밀도로 먼저 절삭하고 CAS 비교도 같은 정밀도로 정규화하므로, MySQL fractional 반올림 mode와 무관하게 INSERT 직후 애플리케이션 microsecond를 경쟁 수정으로 오인하지 않는다. 자동 migration은 `queued`/`running`을 외부 조회 전 거부하고, 수동 PUT은 `draft`/`ready`만 허용하며, 기존 PATCH writer는 `queued`/`running`만 금지해 `completed`/`failed` 수정 가능성을 유지한다. 불일치하면 `409`이고 계산된 값을 저장하지 않는다. 잠근 snapshot이 일치한 동일 값 UPDATE에서 MySQL `rowcount=0`은 no-op 성공이다. 대화 세션 제목 동기화와 preview는 담당 컬럼만 쓰는 partial writer이고 preview에는 같은 full snapshot precondition을 적용한다.

job 제출은 같은 부모 행을 잠근 뒤 fingerprint를 포함한 현재 내부 `parameters_json`과 제출 준비 시 읽은 내부 expected snapshot을 비교하므로 동시 요청에서 과거 snapshot 실행을 허용하지 않는다. `simulation_jobs.parameter_snapshot_json`과 `final_parameter_snapshot_json`에는 fingerprint를 제거한 공개 snapshot만 저장한다. 부모 status partial update는 최신 job ID/기대 job status와 내부 parameter/final snapshot을 SQL precondition으로 사용하고, 서비스에서도 fingerprint를 제거한 현재 공개 revision과 job snapshot을 비교한다. 과거 job의 공개 snapshot 두 컬럼이 모두 `NULL`이면 non-manual typed/raw 부모가 아직 `queued`/`running`인 배포 전 실행에 한해서만 부모 종료 상태 동기화를 허용한다. 최신 수동 계약 또는 `draft`/`ready` 부모는 job만 동기화한다.

## Table: chat_messages

설명:
대화 세션에 속한 메시지를 저장한다.

역할:
사용자/assistant/system 메시지 본문과 순서를 관리한다.
LLM 응답 생성 중인 사용자 메시지는 `pending` 으로 저장하고, 완료 또는 실패 상태를 통해 다음 LLM `conversationHistory` 포함 여부를 결정한다. 10분 이상 남은 `pending` 메시지는 다음 요청 시 `failed` 로 정리한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `message_uuid` (`CHAR(36)`, required, unique, index `uk_chat_messages_message_uuid`): 외부 공개 메시지 UUID
- `session_id` (`BIGINT UNSIGNED`, required, unique key 구성 `uk_chat_messages_session_message_order`, unique key 구성 `uk_chat_messages_session_client_message_id`, index `ix_chat_messages_session_created_at`, index `ix_chat_messages_session_processing_status`, FK -> `chat_sessions.id`): 소속 세션 내부 PK
- `role` (`ENUM`, required): 메시지 역할, 값 `user`, `assistant`, `system`
- `content` (`LONGTEXT`, required): 메시지 본문
- `message_order` (`INT UNSIGNED`, required, unique key 구성 `uk_chat_messages_session_message_order`): 세션 내 순서
- `llm_model` (`VARCHAR(100)`, optional): assistant 응답 생성 모델명
- `error_code` (`VARCHAR(50)`, optional): 메시지 생성 관련 오류 코드
- `client_message_id` (`VARCHAR(100)`, optional, unique key 구성 `uk_chat_messages_session_client_message_id`): 프론트가 전달한 사용자 메시지 전송 식별자. 같은 세션에서 중복 요청 방지에 사용한다.
- `response_to_message_id` (`CHAR(36)`, optional, index `ix_chat_messages_response_to_message_id`): assistant 메시지가 응답하는 사용자 메시지 UUID
- `processing_status` (`ENUM`, required, default `completed`, index `ix_chat_messages_session_processing_status`): 메시지 처리 상태, 값 `pending`, `completed`, `failed`
- `created_at` (`DATETIME`, required): 생성 시각

관계:
- `session_id` -> `chat_sessions.id`

soft delete:
- 사용하지 않음

## Table: chat_message_feedbacks

설명:
AI assistant 채팅 메시지에 대한 사용자 좋아요/싫어요 피드백을 저장한다.

역할:
AI 학습용 원천 데이터를 DB에 남기는 테이블이다. 사용자가 피드백을 누르지 않는 경우 row를 만들지 않으며, 같은 사용자와 같은 메시지 조합은 하나의 row로 유지한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `feedback_uuid` (`CHAR(36)`, required, unique, index `uk_chat_message_feedbacks_feedback_uuid`): 외부 공개 피드백 UUID
- `message_id` (`BIGINT UNSIGNED`, required, unique key 구성 `uk_chat_message_feedbacks_message_rater`, index `ix_chat_message_feedbacks_message_id`, FK -> `chat_messages.id`): 평가 대상 assistant 메시지 내부 PK
- `rater_user_id` (`BIGINT UNSIGNED`, required, unique key 구성 `uk_chat_message_feedbacks_message_rater`, index `ix_chat_message_feedbacks_rater_user_id`, FK -> `users.id`): 피드백을 남긴 사용자 내부 PK
- `feedback_type` (`ENUM`, required, index `ix_chat_message_feedbacks_feedback_type`): 피드백 유형, 값은 `like`, `dislike`
- `created_at` (`DATETIME`, required): 최초 생성 시각
- `updated_at` (`DATETIME`, required): 최종 갱신 시각

관계:
- `message_id` -> `chat_messages.id`
- `rater_user_id` -> `users.id`
- `uk_chat_message_feedbacks_message_rater`로 같은 사용자와 같은 메시지의 중복 피드백을 방지한다.

soft delete:
- 사용하지 않음
- 사용자가 피드백을 누르지 않은 상태는 row 부재로 표현한다. 현재 피드백 취소 API는 제공하지 않는다.

## Table: simulation_jobs

설명:
시뮬레이션 실행 작업 메타데이터를 저장한다.

역할:
사용자가 여러 실행을 구분할 제목·설명, 랩서버 제출 정보, 실행 상태, 진행률, MPI 노드/CPU 슬롯 배정, dictionary 기반 제출 파라미터/Lab request snapshot, 취소 시각을 관리한다. 외부 create 전에 `SUBMITTED` attempt를 먼저 저장해 응답 유실과 동시 제출을 추적한다. 실제 `AA_PFM_input.TXT` materialization은 Lab Server 책임이며 이 테이블에 권위 있는 solver input 원문을 저장하지 않는다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `job_uuid` (`CHAR(36)`, required, unique, index `uk_simulation_jobs_job_uuid`): 외부 공개 작업 UUID이자 해당 제출 attempt의 stable submission identifier. Lab `simulation_name` suffix에도 앞 8자리를 사용한다.
- `simulation_id` (`BIGINT UNSIGNED`, required, index `ix_simulation_jobs_simulation_id`, FK -> `simulations.id`): 대상 시뮬레이션 내부 PK
- `user_id` (`BIGINT UNSIGNED`, required, index `ix_simulation_jobs_user_id`, FK -> `users.id`): 소유 사용자 내부 PK
- `title` (`VARCHAR(200)`, required): 시뮬레이션 공간 안에서 실행 작업을 식별할 필수 사용자 제목. 신규 요청은 trim 후 1~200자를 요구한다. 기존 빈 행은 스키마 보강 시 `job_uuid`로 채우며 느린 마이그레이션 중 `NULL`·빈 문자열이 조회되면 API 응답에서 `job_uuid`를 제목으로 사용한다.
- `description` (`TEXT`, optional): 실행 조건, 목적과 비교 기준을 기록하는 사용자 설명
- `status` (`ENUM`, required, default `submitted`, index `ix_simulation_jobs_status`): 작업 상태, 값 `submitted`, `pending`, `running`, `completed`, `failed`, `cancelled`
- `lab_job_id` (`VARCHAR(100)`, optional, index `ix_simulation_jobs_lab_job_id`): 외부 랩서버 작업 번호. 외부 호출 전과 응답 유실 재조정 대기 중에는 `NULL`, accepted 또는 matched 재조정 뒤에만 설정한다.
- `lab_simulation_name` (`VARCHAR(200)`, optional): 랩서버가 반환한 시뮬레이션 이름. 시각화 생성 식별자는 아니며, 시각화 생성 시 `simulation_id` 로는 `lab_job_id` 를 사용한다.
- `auto_visualization` (`BOOLEAN`, required, default `FALSE`): 자동 시각화 요청 여부
- `progress_percent` (`DECIMAL(5,2)`, optional): 진행률 퍼센트
- `current_step` (`VARCHAR(200)`, optional): 현재 단계 설명
- `mpi_nodes_json` (`JSON`, optional): 랩서버 MPI 노드 배정 캐시. 예: `["i003:5"]` 는 `i003` 노드에서 MPI 프로세스/CPU 슬롯 5개 사용. 제출 payload의 `mpi_nodes`가 비어 있으면 Lab Server가 설정된 worker scan limit 범위에서 응답 가능한 노드를 탐색하고 현재 `available_cpu_slots` 추정값을 기준으로 배정한다. 노드 이름 상한을 `i027`로 고정하지 않는다.
- `mpi_processes` (`INT`, optional): 랩서버 MPI 프로세스/CPU 슬롯 총 개수
- `submitted_payload_json` (`JSON`, optional): Lab Server로 보낸 제출 payload 원본. 최신 수동 요청은 stable `simulation_name`, `alloy_type`, `input_template`, non-null일 때만 존재하는 `input_template_version`, `parameter_dictionary_version`, `parameters[]`, 선택적 `mpi_nodes`와 선택적 `tdb_file` exact 구조이며, `parameters[].value`의 `string|null`을 변환 없이 보존한다. `tdb_file`은 job 요청에서 선택한 current catalog exact 파일명이고 생략 시 template 기본 TDB를 사용한다. 재조정은 `simulation_name`을 exact key로 사용한다.
- `parameter_snapshot_json` (`JSON`, optional): job 제출 직전 공개 `lab_parameter_dictionary_v1` canonical 파라미터 snapshot. nullable `inputTemplateVersion`, public identity와 literal을 preprocessor 변환 없이 그대로 보존하고, simulation JSON의 내부 `_legacyMigrationRequestFingerprint`는 제거한다. 구 snapshot의 template version 키 누락과 기존 데이터 마이그레이션 호환을 위해 컬럼은 `NULL` 허용
- `final_parameter_snapshot_json` (`JSON`, optional): job 제출 직전 최종 공개 파라미터 snapshot. 최신 수동 흐름에서는 fingerprint를 제거한 `parameter_snapshot_json`과 같은 값이며 기존 데이터 마이그레이션 호환을 위해 `NULL` 허용
- `input_filename` (`VARCHAR(255)`, optional): job 제출 직전 Lab request snapshot 파일명. 신규 데이터는 `lab-simulation-request.json`
- `input_path` (`VARCHAR(500)`, optional): job 제출 직전 Lab request snapshot 내부 경로. DB 원본은 내부 값이며 public job detail에서는 안전한 상대 경로만 유지하고 절대 경로를 `[REDACTED_PATH]`로 마스킹한다.
- `input_content` (`LONGTEXT`, optional): job 제출 직전 Lab `SimulationRequest` JSON snapshot. dictionary version, 선택적 template version과 TDB 파일, public identity/value를 포함하지만 실제 Lab-generated `AA_PFM_input.TXT` 본문은 아님
- `input_summary` (`TEXT`, optional): job 제출 직전 case, family, dictionary/template version, 선택적 TDB 파일, parameter 개수와 `suppliedValueCount` 요약 snapshot. non-null template 기본값도 포함하므로 override count가 아님
- `latest_progress_json` (`JSON`, optional): 최신 진행 정보 payload. 제출 attempt는 `submissionState`에 `awaiting_upstream_response`, `accepted`, `reconciliation_required`, `reconciled`, `reconciled_not_found`, `rejected`, `local_snapshot_persistence_failed` 등을 기록하고 제출 전 부모 상태를 `previousSimulationStatus`에 저장할 수 있다.
- `error_message` (`TEXT`, optional): 실패 메시지
- `submitted_at` (`DATETIME`, required): 제출 시각
- `started_at` (`DATETIME`, optional): 시작 시각
- `finished_at` (`DATETIME`, optional): 종료 시각
- `cancelled_at` (`DATETIME`, optional): 취소 시각
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각

제목 조회 및 변경 규칙:
- `PATCH /api/v1/jobs/{jobId}`는 소유 사용자 UUID와 `job_uuid`를 함께 조건으로 사용해 `title`, `updated_at`만 partial update한다. Lab 상태·제출 snapshot·설명 등 다른 컬럼은 다시 쓰지 않는다.
- 시뮬레이션 Job 목록과 과거 입력 Job 페이지의 optional 제목 검색은 `COALESCE(NULLIF(TRIM(title), ''), job_uuid)`에 literal `LIKE` 부분 일치를 적용한다. `%`, `_`는 escape해 wildcard로 해석하지 않는다.
- 과거 입력 페이지의 `COUNT`에도 목록과 같은 소유자·`lab_job_id`·제목 검색 조건을 적용해 페이지네이션 `total`을 계산한다.

관계:
- `simulation_id` -> `simulations.id`
- `user_id` -> `users.id`

동시 제출 규칙:
- `save_if_no_active_job`은 `simulations.simulation_uuid` 행을 `SELECT ... FOR UPDATE`로 잠근 뒤 같은 트랜잭션에서 `submitted`, `pending`, `running` 작업 부재를 확인하고 새 `submitted` attempt를 INSERT한다.
- 부모 revision 검증에는 fingerprint를 포함한 내부 `simulations.parameters_json`과 제출 준비 시 읽은 내부 expected snapshot을 사용하고, 위 공개 job snapshot 컬럼과 비교하지 않는다.
- 원격 결과가 불명확한 attempt도 `submitted` 활성 작업으로 남아 동일 simulation의 blind resubmit을 차단한다.

상태 보존 규칙:
- `completed`, `failed`, `cancelled` job에 stale non-terminal 상태 상세가 도착하면 `status`, `error_message`, `progress_percent`, `current_step`, lifecycle 시각과 terminal `latest_progress_json`을 덮어쓰지 않는다. 유효성이 검증된 `mpi_nodes_json`/`mpi_processes` 보강만 허용한다.
- `sync=true`는 MPI snapshot이 있는 `completed`/`failed` job도 Lab 상태 상세와 비교한다. 서로 다른 terminal 상태가 확인되면 `simulation_jobs`를 Lab 값으로 교정하고, 최신 실행에 한해 `simulations.status`를 조건부 갱신하며 `simulation_job_events`에 상태 전이를 저장한다. 로컬 `cancelled`는 사용자 취소 보호를 위해 재조회하지 않는다.
- 취소 성공 응답 또는 취소 `409` 오류 본문의 terminal 상태는 응답 객체의 사용자 UUID와 Lab 작업 ID가 현재 행의 `user_id`가 가리키는 사용자 UUID 및 `lab_job_id`와 정확히 일치할 때만 저장한다.

soft delete:
- 사용하지 않음

## Table: feedback_forms

설명:
시뮬레이션 job 피드백과 AI 재학습용 데이터를 모으는 sheet/form 최상위 정보를 저장한다.

역할:
Al-Si, Al-Cu-Mn 등 목적별 피드백 sheet 이름과 설명, 생성/수정자를 관리한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `form_uuid` (`CHAR(36)`, required, unique, index `uk_feedback_forms_form_uuid`): 외부 공개 피드백 form UUID
- `name` (`VARCHAR(200)`, required, index `ix_feedback_forms_name`): sheet/form 이름
- `description` (`TEXT`, optional): form 설명
- `created_by_user_id` (`BIGINT UNSIGNED`, required, index `ix_feedback_forms_created_by_user_id`, FK -> `users.id`): 생성자 내부 PK
- `updated_by_user_id` (`BIGINT UNSIGNED`, required, FK -> `users.id`): 마지막 수정자 내부 PK
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각
- `deleted_at` (`DATETIME`, optional, index `ix_feedback_forms_deleted_at`): soft delete 시각

관계:
- `created_by_user_id` -> `users.id`
- `updated_by_user_id` -> `users.id`

soft delete:
- 사용함. `DELETE /api/v1/feedback-forms/{formId}` 는 `deleted_at` 을 설정하며 하위 column/cell 행을 물리 삭제하지 않는다.

## Table: feedback_form_columns

설명:
피드백 form 의 질문, 즉 sheet column metadata 를 저장한다.

역할:
질문 이름, 표시용 데이터 타입, 필수 여부, 표시 순서를 관리한다. 실제 row 값은 이 타입으로 DB 변환하지 않고 `feedback_form_cell_values.value_text` 에 문자열로 저장한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `column_uuid` (`CHAR(36)`, required, unique, index `uk_feedback_form_columns_column_uuid`): 외부 공개 질문 컬럼 UUID
- `form_id` (`BIGINT UNSIGNED`, required, index `ix_feedback_form_columns_form_order`, FK -> `feedback_forms.id`): 소속 form 내부 PK
- `name` (`VARCHAR(200)`, required): 질문 컬럼 이름
- `data_type` (`VARCHAR(50)`, required, default `text`): 표시용 데이터 타입, 값 `text`, `number`, `boolean`, `datetime`, `json`
- `description` (`TEXT`, optional): 질문 설명
- `is_required` (`BOOLEAN`, required, default `false`): row 생성 시 필수 입력 여부
- `display_order` (`INT UNSIGNED`, required, default `0`): sheet 표시 순서
- `created_by_user_id` (`BIGINT UNSIGNED`, required, FK -> `users.id`): 생성자 내부 PK
- `updated_by_user_id` (`BIGINT UNSIGNED`, required, FK -> `users.id`): 마지막 수정자 내부 PK
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각
- `deleted_at` (`DATETIME`, optional, index `ix_feedback_form_columns_deleted_at`): soft delete 시각

관계:
- `form_id` -> `feedback_forms.id`
- `created_by_user_id` -> `users.id`
- `updated_by_user_id` -> `users.id`

soft delete:
- 사용함. 질문 삭제는 `deleted_at` 만 설정하며 기존 cell 값은 보존한다.

## Table: feedback_form_cell_values

설명:
피드백 form row 의 실제 질문별 답변 값을 저장한다.

역할:
Google Sheet 형태의 row/column cell 데이터를 보관한다. 모든 값은 내부적으로 문자열 `value_text` 로 저장되며, `row_uuid` 로 여러 cell 행을 하나의 논리 row 로 묶는다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `cell_value_uuid` (`CHAR(36)`, required, unique, index `uk_feedback_form_cell_values_uuid`): cell 값 UUID
- `row_uuid` (`CHAR(36)`, required, unique key 구성 `uk_feedback_form_cell_values_row_column`): 논리 row UUID
- `form_id` (`BIGINT UNSIGNED`, required, index `ix_feedback_form_cell_values_form_row`, FK -> `feedback_forms.id`): 소속 form 내부 PK
- `column_id` (`BIGINT UNSIGNED`, required, unique key 구성 `uk_feedback_form_cell_values_row_column`, FK -> `feedback_form_columns.id`): 질문 컬럼 내부 PK
- `author_user_id` (`BIGINT UNSIGNED`, required, index `ix_feedback_form_cell_values_author_user_id`, FK -> `users.id`): row 작성자 내부 PK
- `simulation_job_id` (`BIGINT UNSIGNED`, required, index `ix_feedback_form_cell_values_simulation_job_id`, FK -> `simulation_jobs.id`): 연결된 시뮬레이션 job 내부 PK
- `value_text` (`LONGTEXT`, required): 문자열로 저장된 답변 값
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각
- `deleted_at` (`DATETIME`, optional, index `ix_feedback_form_cell_values_deleted_at`): soft delete 시각

관계:
- `form_id` -> `feedback_forms.id`
- `column_id` -> `feedback_form_columns.id`
- `author_user_id` -> `users.id`
- `simulation_job_id` -> `simulation_jobs.id`

soft delete:
- 사용함. row 삭제는 같은 `row_uuid` 를 가진 cell 행들의 `deleted_at` 을 설정한다.
- 추후 hard delete 로 전환할 경우 `deleted_at IS NOT NULL` 인 하위 cell, column, form 을 FK 역순으로 물리 삭제할 수 있다.

## Table: simulation_job_events

설명:
실행 작업 이벤트 로그를 저장한다.

역할:
작업 제출, 취소, 진행 단계 같은 이벤트 이력을 순서대로 기록한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `event_uuid` (`CHAR(36)`, required, unique, index `uk_simulation_job_events_event_uuid`): 외부 공개 이벤트 UUID
- `job_id` (`BIGINT UNSIGNED`, required, index `ix_simulation_job_events_job_created_at`, FK -> `simulation_jobs.id`): 대상 작업 내부 PK
- `event_type` (`VARCHAR(50)`, required): 이벤트 타입 문자열
- `message` (`TEXT`, required): 이벤트 메시지
- `payload_json` (`JSON`, optional): 이벤트 부가 payload
- `created_at` (`DATETIME`, required): 이벤트 생성 시각

관계:
- `job_id` -> `simulation_jobs.id`

soft delete:
- 사용하지 않음

## Table: simulation_results

설명:
시뮬레이션 결과 메타데이터를 저장한다.

역할:
실행 결과 상태, 요약 데이터, 출력 경로, 메타데이터를 관리한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `result_uuid` (`CHAR(36)`, required, unique, index `uk_simulation_results_result_uuid`): 외부 공개 결과 UUID
- `simulation_id` (`BIGINT UNSIGNED`, required, index `ix_simulation_results_simulation_id`, FK -> `simulations.id`): 대상 시뮬레이션 내부 PK
- `job_id` (`BIGINT UNSIGNED`, required, index `ix_simulation_results_job_id`, FK -> `simulation_jobs.id`): 생성 원인 작업 내부 PK
- `user_id` (`BIGINT UNSIGNED`, required, index `ix_simulation_results_user_id`, FK -> `users.id`): 소유 사용자 내부 PK
- `status` (`ENUM`, required): 결과 상태, 값 `completed`, `failed`
- `completed_at` (`DATETIME`, optional): 완료 시각
- `summary_json` (`JSON`, optional): 공개 결과 요약 캐시. `upstreamState`, `fields`, 각 Lab `fields.*.vtr_files + fields.*.pvtr_files`에서 파생한 `totalFiles`, `totalSizeBytes`, 진행 지표, 로그/BASIC excerpt를 저장하며 내부 `app_directory`는 저장·공개하지 않는다.
- `output_base_path` (`VARCHAR(500)`, optional): 상태 응답의 내부 `app_directory`에서 파생할 수 있는 legacy/서버 내부 출력 경로. 최신 outputs 요약은 이 값을 제공하지 않으며 public API 응답에는 노출하지 않는다.
- `metadata_json` (`JSON`, optional): 부가 메타데이터
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각

관계:
- `simulation_id` -> `simulations.id`
- `job_id` -> `simulation_jobs.id`
- `user_id` -> `users.id`

soft delete:
- 사용하지 않음

## Table: result_files (제거됨)

본 테이블은 이전 버전에서 결과 파일 메타데이터를 캐시하기 위해 사용되었으나, 다음 이유로 제거되었다.
- API 서버는 결과 파일을 영구 보관하지 않으며 lab 서버가 단일 출처이다.
- 매 요청마다 lab 으로 sync 되는 1 회용 캐시라 캐시 의미가 없었다.
- 영구 보관, 오프라인 열람, 후처리(썸네일 등) 요구사항이 없으므로 DB 보관 가치가 낮았다.

대체 동작:
- 출력 파일 목록은 결과 도메인 엔드포인트(`GET /results/{resultId}/fields/{fieldName}/files`) 에서 lab 서버를 직접 호출해 라이브로 가져온다.
- 다운로드 식별자(`fileId`) 는 (파일 유형, 필드명, 타임스텝, 파일명) 의 base64url 무상태 토큰으로 인코딩한다.
- 입력 snapshot은 `simulation_jobs.input_filename` / `input_path` / `input_content`를 우선 사용한다. snapshot이 없는 기존 job에 한해 `simulations.latest_input_filename` / `latest_input_path` / `input_preview_content`를 fallback으로 사용한다. 신규 snapshot은 Lab outbound request이며 실제 solver input 다운로드로 표현하지 않는다.

기존 배포의 마이그레이션이 필요하면 `DROP TABLE result_files;` 를 수동으로 실행한다.

## Table: visualizations

설명:
결과 기반 시각화 세션 메타데이터를 저장한다.

역할:
API 서버가 소유한 공개 시각화 UUID와 upstream Trame 세션 ID의 내부 매핑, 현재 필드, 시점, 타임스텝, 상태, 종료 시각을 관리한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `visualization_uuid` (`CHAR(36)`, required, unique, index `uk_visualizations_visualization_uuid`): 외부 공개 시각화 UUID
- `trame_session_id` (`VARCHAR(128)`, required, unique, index `uk_visualizations_trame_session_id`): Trame가 생성한 upstream 세션 ID. 서버 내부 Gateway 호출에만 사용하며 public request/response와 직접 viewer/WebSocket URL에는 노출하지 않음
- `result_id` (`BIGINT UNSIGNED`, required, index `ix_visualizations_result_id`, FK -> `simulation_results.id`): 대상 결과 내부 PK
- `user_id` (`BIGINT UNSIGNED`, required, index `ix_visualizations_user_id`, FK -> `users.id`): 소유 사용자 내부 PK
- `status` (`ENUM`, required, default `created`, index `ix_visualizations_status`): 시각화 상태, 값 `created`, `active`, `closing`, `closed`, `failed`
- `field_name` (`VARCHAR(100)`, optional): 현재 표시 필드
- `colormap` (`VARCHAR(50)`, optional): 현재 컬러맵
- `view_angle` (`VARCHAR(20)`, optional): 현재 시점
- `viewer_url` (`VARCHAR(500)`, optional): 인증된 API 서버 viewer relay URL. relay가 없으면 `NULL`이며 직접 Trame URL은 저장하지 않음
- `websocket_url` (`VARCHAR(500)`, optional): API 서버가 소유한 인증 WebSocket relay URL. public `visualization_uuid`만 포함하고 내부 `trame_session_id`는 포함하지 않음
- `fields_available_json` (`JSON`, optional): 사용 가능한 필드 목록
- `current_timestep` (`INT`, optional): 현재 타임스텝
- `total_timesteps` (`INT`, optional): Trame 세션의 timestep 개수/최대 index 정보. Lab output의 실제 timestep label 목록이 아니며 label은 DB에 저장하지 않는다.
- `error_message` (`TEXT`, optional): upstream `error` 상태의 안전한 실패 메시지. credential, 내부 경로/URL, Trame session ID를 public 응답 전에 정제한다.
- `created_at` (`DATETIME`, required): 생성 시각
- `activated_at` (`DATETIME`, optional): 활성화 시각
- `closed_at` (`DATETIME`, optional): 종료 시각
- `updated_at` (`DATETIME`, required): 수정 시각

관계:
- `result_id` -> `simulation_results.id`
- `user_id` -> `users.id`

soft delete:
- 사용하지 않음

기존 스키마 마이그레이션:
- startup initializer는 `INFORMATION_SCHEMA.COLUMNS`로 `trame_session_id` 존재 여부와 nullable 여부를 확인한다.
- 컬럼이 없으면 먼저 nullable `VARCHAR(128)`로 추가하고, 기존 행은 레거시 `visualization_uuid` 값을 `trame_session_id`로 backfill한 뒤 `NOT NULL`로 변경한다. 이어 두 값이 같은 legacy 행의 `visualization_uuid`를 새 backend UUID로 교체해 외부 공개 ID와 내부 세션 ID를 분리한다.
- `INFORMATION_SCHEMA.STATISTICS`로 `uk_visualizations_trame_session_id` 존재 여부를 확인한 뒤 없을 때만 unique index를 추가한다. 이미 `NOT NULL` 컬럼과 index가 있으면 반복 startup에서 DDL/backfill을 다시 수행하지 않으며, legacy ID 회전 UPDATE는 같은 값인 행에만 적용되어 멱등성을 유지한다.
- 신규 시각화는 API 서버가 새 `visualization_uuid`를 생성하고 Trame 응답의 `session_id`를 별도 `trame_session_id`에 저장한다.
- startup initializer는 기존 `status` ENUM에 `closing`이 없으면 `created`, `active`, `closing`, `closed`, `failed` 정의로 확장한다.
- stale 세션 교체는 `visualization_uuid`가 아니라 `trame_session_id`만 변경하며, `UPDATE ... WHERE visualization_uuid = ? AND trame_session_id = <기존값>` compare-and-swap으로 동시 재생성 덮어쓰기를 방지한다.

## Table: visualization_exports

설명:
Trame export job ID와 API 서버 시각화 사이의 로컬 소유권·lifecycle 매핑을 저장한다.

역할:
클라이언트가 전달한 upstream export job ID를 직접 신뢰하지 않고 `(visualization_uuid, export_job_id)`가 정확히 일치하는지 검증하는 기준이다. artifact 파일 본문과 manifest JSON은 이 테이블에 저장하지 않는다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 내부 조인용 기본 키
- `export_job_id` (`VARCHAR(128)`, required, unique, index `uk_visualization_exports_export_job_id`): upstream Trame export job ID이며 공개 API의 `exportJobId` 값
- `visualization_id` (`BIGINT UNSIGNED`, required, index `ix_visualization_exports_visualization_id`, FK -> `visualizations.id`, ON DELETE CASCADE): 부모 시각화 내부 PK
- `source_trame_session_id` (`VARCHAR(128)`, required): export 생성 당시의 upstream Trame session ID snapshot. 부모 `visualizations.trame_session_id`가 stale 재생성으로 바뀌어도 상태/manifest/cancel 응답 identity는 이 값과 검증한다. public response에는 노출하지 않는다.
- `type` (`VARCHAR(32)`, required): export 타입. 현재 `screenshot`, `animation`, `data`, `scene`, `state`, `extractor`
- `status` (`VARCHAR(32)`, required, index `ix_visualization_exports_status`): 마지막으로 엄격한 Export Job/Manifest 응답 shape와 source identity 검증을 통과한 upstream lifecycle 상태. 현재 `queued`, `running`, `completed`, `failed`, `cancelled`, `expired`
- `created_at` (`DATETIME`, required): 로컬 매핑 생성 시각
- `updated_at` (`DATETIME`, required): 로컬 lifecycle 동기화 시각

관계:
- `visualization_id` -> `visualizations.id` (`ON DELETE CASCADE`)
- export 상태·manifest·취소·다운로드·개별 파일 API는 `visualizations.visualization_uuid`와 `export_job_id`를 함께 조회해 부모 매핑을 검증한다.

상태 갱신 규칙:
- 상태·취소 응답의 progress/planned frames/partial/files/timestamp와 manifest의 version/request/environment/files/logs/null shape까지 유효해야 `status`, `updated_at`을 갱신한다. malformed 응답은 `502`로 반환하며 DB 값을 유지한다.
- public 응답은 별도 allowlist DTO로 만들기 때문에 `source_trame_session_id`와 upstream user/simulation/environment 값은 이 테이블에도 public JSON에도 복사하지 않는다.

기존 스키마 마이그레이션:
- startup initializer는 `source_trame_session_id`가 없으면 nullable 컬럼으로 먼저 추가하고, 부모 `visualizations.trame_session_id`로 기존 export 행을 backfill한 뒤 `NOT NULL`로 변경한다.

soft delete:
- 사용하지 않음. 부모 `visualizations` 삭제 시 함께 물리 삭제

## Table: cms_assets

설명:
CMS 이미지와 첨부 파일의 실제 바이너리 본문을 MySQL에 직접 저장한다.

역할:
브라우저 multipart 업로드 파일과 `.codex/ref_docs/수퍼베이스계정통합/supabase-export/storage` 하위 import 파일을 API 서버가 직접 관리하는 파일 자산 원천이다. Supabase Storage public URL은 저장하거나 응답하지 않는다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): CMS 파일 자산 식별자
- `asset_uuid` (`CHAR(36)`, required, unique, index `uk_cms_assets_asset_uuid`): 외부 추적용 파일 자산 UUID
- `source_relative_path` (`VARCHAR(1000)`, required, unique, index `uk_cms_assets_source_relative_path`): 참조 스토리지 루트 기준 원본 상대 경로 또는 업로드 파일의 논리적 원본 상대 경로. 업로드에서 생략하면 `uploads/{asset_uuid}/{file_name}` 형식으로 자동 생성된다.
- `file_name` (`VARCHAR(255)`, required): 파일명
- `content_type` (`VARCHAR(150)`, required): MIME 타입
- `size_bytes` (`BIGINT UNSIGNED`, required): 파일 크기
- `checksum_sha256` (`CHAR(64)`, required, index `ix_cms_assets_checksum_sha256`): 파일 본문 SHA-256 체크섬
- `content_data` (`LONGBLOB`, required): 실제 파일 바이너리 본문
- `created_at` (`DATETIME`, required): 생성 시각
- `updated_at` (`DATETIME`, required): 수정 시각

관계:
- `gallery.thumbnail_asset_id` -> `cms_assets.id`
- `publications.image_asset_id` -> `cms_assets.id`
- `projects.thumbnail_asset_id` -> `cms_assets.id`
- `members.image_asset_id` -> `cms_assets.id`
- `popups.image_asset_id` -> `cms_assets.id`
- `notices.image_asset_ids`, `gallery.image_asset_ids`, `publications.image_asset_ids`, `projects.image_asset_ids`, `members.image_asset_ids`, `alumni.image_asset_ids`, `popups.image_asset_ids` 는 여러 이미지 파일을 담는 JSON 배열이며 배열 내부 값은 `cms_assets.id` 를 참조한다. MySQL FK는 JSON 배열에 직접 걸지 않으며, API 서버가 CMS 콘텐츠 저장 전 애플리케이션 검증으로 존재 여부를 확인한다.

soft delete:
- 사용하지 않음. 관리자 자산 삭제 API는 참조 중이 아닌 `cms_assets` 행만 hard delete 한다.

## Table: pages

설명:
홈페이지 문구와 페이지별 JSON 콘텐츠를 저장한다.

역할:
홈, 소개, 교수, 연구 페이지 문구와 MySQL 파일 자산 참조 ID 같은 CMS 문서 데이터를 제공한다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 페이지 콘텐츠 기본 키
- `page_key` (`VARCHAR(100)`, required, unique, index `uk_pages_page_key`): 페이지 식별 키. 예: `home`, `introduction`, `professor`, `research-casting`, `research-films`, `research-biodegradable`
- `content` (`JSON`, optional): 페이지별 CMS JSON 콘텐츠. 이미지 파일은 URL이 아니라 `cms_assets.id` 값을 참조해야 한다.
- `updated_at` (`DATETIME`, optional): 콘텐츠 수정 시각

관계:
- 없음

soft delete:
- 사용하지 않음

## Table: notices

설명:
공지 게시글을 저장한다.

역할:
홈 최근 공지, 공지 목록, 공지 상세 화면의 데이터 원천이다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 공지 게시글 ID
- `created_at` (`DATETIME`, required, index `ix_notices_created_at`): 생성 시각
- `title` (`TEXT`, optional): 영문 제목
- `content` (`LONGTEXT`, optional): 영문 HTML 본문
- `author` (`VARCHAR(100)`, optional, default `Administrator`): 작성자
- `views` (`INT`, required, default `0`): 조회수
- `attachment_asset_ids` (`JSON`, optional): 첨부 파일 `cms_assets.id` 배열
- `image_asset_ids` (`JSON`, optional): 게시글 본문에 연결할 여러 이미지 `cms_assets.id` 배열
- `is_pinned` (`BOOLEAN`, required, default `false`, index `ix_notices_is_pinned`): 상단 고정 여부
- `title_ko` (`TEXT`, optional): 한글 제목
- `content_ko` (`LONGTEXT`, optional): 한글 HTML 본문

관계:
- 없음

soft delete:
- 사용하지 않음

## Table: gallery

설명:
갤러리 게시글을 저장한다.

역할:
연구실 활동 사진 게시판 목록과 상세 화면의 데이터 원천이다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): 갤러리 게시글 ID
- `created_at` (`DATETIME`, required, index `ix_gallery_created_at`): 생성 시각
- `title` (`TEXT`, optional): 영문 제목
- `content` (`LONGTEXT`, optional): 영문 HTML 본문
- `author` (`VARCHAR(100)`, optional, default `Administrator`): 작성자
- `thumbnail_asset_id` (`BIGINT UNSIGNED`, optional, index `ix_gallery_thumbnail_asset_id`): 썸네일 `cms_assets.id`
- `image_asset_ids` (`JSON`, optional): 갤러리 상세에 연결할 여러 이미지 `cms_assets.id` 배열
- `title_ko` (`TEXT`, optional): 한글 제목
- `content_ko` (`LONGTEXT`, optional): 한글 HTML 본문

관계:
- `thumbnail_asset_id` -> `cms_assets.id`

soft delete:
- 사용하지 않음

## Table: publications

설명:
논문 메타데이터를 저장한다.

역할:
논문 목록, 홈 featured 논문, 연구 페이지 연계 논문 조회의 데이터 원천이다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): publication ID
- `created_at` (`DATETIME`, required): 생성 시각
- `image_asset_id` (`BIGINT UNSIGNED`, optional, index `ix_publications_image_asset_id`): 논문 이미지 `cms_assets.id`
- `image_asset_ids` (`JSON`, optional): 논문에 연결할 여러 이미지 `cms_assets.id` 배열
- `year` (`INT`, required, index `ix_publications_year`): 발행 연도
- `title` (`TEXT`, required): 논문 제목
- `authors` (`TEXT`, required): 저자 문자열
- `journal` (`TEXT`, optional): 저널명
- `abstract` (`TEXT`, optional): 초록
- `doi_link` (`TEXT`, optional): DOI URL
- `is_featured` (`BOOLEAN`, required, default `false`, index `ix_publications_is_featured`): 홈 노출 여부

관계:
- `image_asset_id` -> `cms_assets.id`

soft delete:
- 사용하지 않음

## Table: projects

설명:
연구 과제 정보를 저장한다.

역할:
프로젝트 목록과 홈 프로젝트 영역의 데이터 원천이다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): project ID
- `created_at` (`DATETIME`, required, index `ix_projects_created_at`): 생성 시각
- `title` (`TEXT`, required): 프로젝트 제목
- `thumbnail_asset_id` (`BIGINT UNSIGNED`, optional, index `ix_projects_thumbnail_asset_id`): 프로젝트 썸네일 `cms_assets.id`
- `image_asset_ids` (`JSON`, optional): 프로젝트에 연결할 여러 이미지 `cms_assets.id` 배열
- `description` (`LONGTEXT`, optional): 설명
- `status` (`VARCHAR(100)`, optional): 프로젝트 상태 문자열
- `pi` (`VARCHAR(255)`, optional): 연구 책임자
- `funding_agency` (`VARCHAR(255)`, optional): 지원 기관
- `duration` (`VARCHAR(255)`, optional): 기간
- `objectives` (`JSON`, optional): 목표 문자열 배열
- `collaborators` (`JSON`, optional): 협력 기관/인물 문자열 배열
- `page_key` (`VARCHAR(100)`, optional, index `ix_projects_page_key`): 연결 페이지 키

관계:
- `thumbnail_asset_id` -> `cms_assets.id`

soft delete:
- 사용하지 않음

## Table: members

설명:
현재 연구실 구성원 정보를 저장한다.

역할:
멤버 목록과 멤버 상세 편집 화면의 데이터 원천이다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): member ID
- `created_at` (`DATETIME`, required, index `ix_members_created_at`): 생성 시각
- `name` (`VARCHAR(255)`, required): 이름
- `position` (`VARCHAR(255)`, optional): 직위
- `year` (`VARCHAR(100)`, optional): 입학/소속 연도 문자열
- `research_focus` (`TEXT`, optional): 연구 관심 분야
- `email` (`VARCHAR(320)`, optional): 이메일
- `image_asset_id` (`BIGINT UNSIGNED`, optional, index `ix_members_image_asset_id`): 프로필 이미지 `cms_assets.id`
- `image_asset_ids` (`JSON`, optional): 구성원에 연결할 여러 이미지 `cms_assets.id` 배열
- `education` (`JSON`, optional): 학력 문자열 배열
- `awards` (`JSON`, optional): 수상 문자열 배열
- `display_order` (`INT`, optional, index `ix_members_display_order`): 화면 정렬 순서

관계:
- `image_asset_id` -> `cms_assets.id`

soft delete:
- 사용하지 않음

## Table: alumni

설명:
졸업생 정보를 저장한다.

역할:
졸업생 목록과 관리자 편집 화면의 데이터 원천이다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): alumni ID
- `created_at` (`DATETIME`, required, index `ix_alumni_created_at`): 생성 시각
- `name` (`VARCHAR(255)`, required): 이름
- `degree` (`VARCHAR(100)`, optional): 학위
- `thesis` (`TEXT`, optional): 논문 제목
- `current_position` (`TEXT`, optional): 현재 소속/직위
- `achievements` (`JSON`, optional): 주요 성과 문자열 배열
- `graduation_year` (`VARCHAR(100)`, optional): 졸업 연도
- `image_asset_ids` (`JSON`, optional): 졸업생에 연결할 여러 이미지 `cms_assets.id` 배열

관계:
- 없음

soft delete:
- 사용하지 않음

## Table: popups

설명:
사이트 팝업 콘텐츠를 저장한다.

역할:
공개 사이트의 활성 팝업 조회와 관리자 팝업 편집의 데이터 원천이다.

Columns:
- `id` (`BIGINT UNSIGNED`, required, PK, auto increment): popup ID
- `title` (`TEXT`, required): 팝업 제목
- `content` (`LONGTEXT`, optional): HTML 본문
- `image_asset_id` (`BIGINT UNSIGNED`, optional, index `ix_popups_image_asset_id`): 팝업 이미지 `cms_assets.id`
- `image_asset_ids` (`JSON`, optional): 팝업에 연결할 여러 이미지 `cms_assets.id` 배열
- `link_url` (`TEXT`, optional): 클릭 이동 URL
- `is_active` (`BOOLEAN`, required, default `false`, index `ix_popups_is_active`): 활성 여부
- `created_at` (`DATETIME`, required, index `ix_popups_created_at`): 생성 시각
- `styles` (`JSON`, optional): 프론트 렌더링 스타일 JSON

관계:
- `image_asset_id` -> `cms_assets.id`

soft delete:
- 사용하지 않음
