# Directory

## 최상위 구조

- `app/main.py`: FastAPI 애플리케이션 생성, 미들웨어/예외 핸들러/컨트롤러 등록
- `README.md`: 로컬 실행, 환경 설정, 핵심 API와 PFM payload 전처리 동작을 설명하는 저장소 진입 문서
- `requirements.txt`: FastAPI, Pydantic, MySQL, JWT, HTTP/WebSocket 연동 라이브러리의 Python 의존성 목록
- `.env.example`, `.env.docker.example`: 로컬 실행과 Docker Compose 배포에 필요한 환경 변수 예시
- `Dockerfile`: MySQL 준비 확인 후 Uvicorn으로 API를 실행하는 컨테이너 이미지 정의
- `docker-compose.yml`: API와 MySQL 8.4 서비스, health check, 영속 volume, API 컨테이너 전달 환경 변수를 정의
- `docker/wait_for_mysql.py`: API 기동 전에 MySQL 연결 가능 여부를 제한 시간 동안 확인하는 진입 보조 스크립트
- `.dockerignore`, `.gitignore`: 컨테이너 build context와 Git 추적 제외 정책
- `.gitattributes`: 운영 shell script가 LF 줄 끝을 유지하도록 Git checkout 정책을 정의
- `deploy.sh`: `main` 브랜치를 동기화한 뒤 Docker Compose 전체 스택을 재기동하는 실제 배포 스크립트
- `deploy-poller.sh`: GitHub Actions를 사용할 수 없는 운영 환경에서 `origin/main` 변경을 감지해 `deploy.sh`를 실행하는 풀링 배포 스크립트
- `frontend-mvp`: 인증·워크벤치와 일부 관리자/시스템 API를 수동 검증하는 로컬 전용 HTML/CSS/JS MVP. Git 비추적 검증 surface이며 배포 산출물에 포함되지 않음
- `app/application_dependency_container.py`: 모든 도메인 구현을 조립하는 composition root
- `app/administration`, `app/authentication`, `app/content`, `app/feedback`, `app/chat_session`, `app/simulation`, `app/job`, `app/result`, `app/visualization`, `app/system`: 리소스별 최상위 도메인
- `app/workbench`: 여러 워크벤치 도메인의 접근 제어와 Controller 조립만 담당하는 orchestration 도메인
- `app/<domain>/controllers`: 해당 도메인의 HTTP·WebSocket transport 계층
- `app/<domain>/services`: 해당 도메인의 유스케이스와 비즈니스 로직 계층
- `app/<domain>/repositories`: 해당 도메인의 저장소 계약과 MySQL 구현체
- `app/<domain>/entities`, `app/<domain>/schemas`, `app/<domain>/enums`: 해당 도메인의 DB Entity, 요청·응답·내부 DTO, 상태 Enum
- `app/<domain>/clients`: 해당 도메인에서만 사용하는 외부 연동 Client
- `app/shared/core`: 여러 도메인이 함께 사용하는 설정, DB 연결, 예외, 로깅, Lab HTTP 연동과 보조 컴포넌트
- `app/shared/schemas`: 여러 도메인이 함께 사용하는 응답 DTO
- `docs`: 아키텍처, API, DB 문서
- `tests`: 저장소와 서비스 단위 테스트

## frontend-mvp

이 디렉터리는 `.gitignore` 대상인 로컬 수동 검증 도구다. 저장소의 제품 프론트나 API 서버 배포 산출물로 취급하지 않는다.

- `frontend-mvp/index.html`: 인증, 워크벤치, 관리자, 시스템과 WebSocket 연결 패널을 가진 단일 페이지 UI. simulation `inputTemplate` 공식 case select와 Lab request preview 영역 포함
- `frontend-mvp/app.js`: 선택된 API 호출, 요청/응답 로깅, simulation case payload/population, job monitor subscribe와 ping/pong 처리
- `frontend-mvp/styles.css`: MVP 화면 레이아웃, panel과 screenshot frame 스타일
- `frontend-mvp/README.md`: 실행 방법, Lab runtime 연동 경계와 상세 프론트 가이드 링크

## 도메인별 Controller

- `app/authentication/controllers/account_authentication_controller.py`: 계정 요청, 로그인, 내 프로필, 이메일 인증 코드 발송/확인, 비밀번호 재설정 API
- `app/administration/controllers/administration_controller.py`: 관리자 계정 요청, 사용자, 시뮬레이션, 랩서버 노드 모니터링 API
- `app/content/controllers/cms_content_controller.py`: MySQL CMS 콘텐츠 공개 조회, 파일 자산 조회, 관리자 단건/배치 파일 import와 생성/수정/삭제 API
- `app/feedback/controllers/feedback_form_controller.py`: 시뮬레이션 job 피드백 form, 질문 컬럼, row 조회/작성/수정/soft delete API
- `app/workbench/controllers/workbench_base_controller.py`: 워크벤치 컨트롤러 공통 베이스. 인증 컨텍스트 매니저 의존성과 `get_authenticated_account` 헬퍼를 제공
- `app/workbench/controllers/workbench_controller.py`: 워크벤치 하위 컨트롤러 조립과 보호 라우트 등록
- `app/chat_session/controllers/chat_session_controller.py`: 대화 세션, 메시지, AI assistant 메시지 피드백 API
- `app/simulation/controllers/simulation_controller.py`: 시뮬레이션 생성, 조회, 수정, Lab parameter dictionary·입력 템플릿 목록/상세·TDB catalog·TDB 원문 미리보기·TDB 원소/상 역량 조회, 수동 parameter 전체 교체, 입력 미리보기 API
- `app/job/controllers/simulation_execution_controller.py`: 실행 작업 생성, 조회, 취소, 이벤트 API와 실행 모니터링 WebSocket 라우트 등록. WebSocket transport relay는 `ExecutionMonitorWebsocketProxyService`에 위임한다
- `app/result/controllers/result_controller.py`: 결과 목록, 경량 상세, 출력 필드, lazy 파일 목록, timestep 총 개수·시각화 manifest·번호 기반 binary chunk 프록시, Dohyen 추가 분석 요청·상태·manifest·binary chunk 프록시, 파일 다운로드 API
- `app/visualization/controllers/visualization_controller.py`: 시각화 생성, 조회, 수정, 종료, 스크린샷, WebSocket API. 업스트림 시각화 WebSocket 연결 시 Cloudflare/API Key/브라우저 호환 헤더를 전달한다
- `app/system/controllers/system_controller.py`: 관리자용 시스템 상태 API

## 도메인별 Service와 내부 DTO

- `app/authentication/services/account_authentication_service.py`: 계정 요청 생성, 신규 계정 요청 SMTP 알림, 로그인, JWT access token 인증, refresh token rotation
- `app/authentication/services/api_key_authentication_service.py`: 허용된 6개 무DB Lab 참조 조회 API의 고정 `X-API-Key` 비교와 최소 권한 요청 인증 정보 생성
- `app/authentication/services/account_email_verification_service.py`: 승인 계정 이메일 인증 코드 생성/검증, 이메일 중복 차단, 기본 관리자 예외 검증
- `app/authentication/services/account_password_reset_service.py`: 인증된 이메일 기반 비밀번호 재설정 코드 생성/검증, 비밀번호 갱신, refresh token 일괄 폐기
- `app/authentication/services/admin_account_bootstrap_service.py`: 기본 관리자 계정 초기화
- `app/administration/services/administration_service.py`: 관리자 승인, 사용자 수정, 관리자 조회, 랩서버 노드 모니터링 proxy 권한 검증과 DTO 변환
- `app/content/services/cms_asset_service.py`: multipart 업로드 파일과 참조 스토리지 파일을 MySQL `cms_assets`로 저장하고 파일 자산 목록/메타데이터/본문 조회/수정/삭제를 처리
- `app/content/services/cms_content_service.py`: MySQL CMS 페이지/게시물 조회, 관리자 수정 권한 검증, Supabase Storage URL 저장 차단, 단일/다중 asset ID 필드 형식과 존재 여부 검증
- `app/feedback/services/feedback_form_service.py`: 피드백 form 관리 권한 검증, 질문 컬럼 metadata 관리, 시뮬레이션 job UUID와 작성자 UUID를 포함한 문자열 row 데이터 저장/조회
- `app/system/services/system_service.py`: 관리자 시스템 상태 응답 생성
- `app/workbench/services/access/workbench_access_service.py`: 워크벤치 리소스 접근 권한 검증
- `app/chat_session/services/workbench_chat_service.py`: 채팅 퍼사드
- `app/chat_session/services/workbench_chat_session_service.py`: 대화 세션 생성/조회/제목 검색/제목 변경/삭제, 세션 제목 변경 시 연결 시뮬레이션 제목 동기화, 세션 삭제 전 랩서버 결과 삭제 호출과 로컬 cascade 삭제 조율
- `app/chat_session/services/workbench_chat_message_service.py`: 메시지 저장, 시뮬레이션 연결 보장, 최근 5턴 LLM 대화 이력 구성, duplicate pending state 저장/재전달, duplicate reuse relink/실패 응답 보정, draft update guard, AI 보조 응답 시도
- `app/chat_session/services/workbench_chat_message_feedback_service.py`: ADMIN/KMU_CMSL 전용 AI assistant 메시지 좋아요/싫어요 피드백 저장/갱신
- `app/simulation/services/workbench_simulation_service.py`: 시뮬레이션 퍼사드
- `app/simulation/services/workbench_simulation_command_service.py`: 시뮬레이션 생성/수정 명령. `chatSessionId`가 없으면 메시지 없는 귀속 세션 엔터티를 만들고 저장소의 단일 트랜잭션으로 양방향 연결한다
- `app/simulation/services/workbench_simulation_parameter_service.py`: versioned 수동 parameter snapshot 전체 교체, PUT request-aware legacy migration과 내부 request fingerprint 기반 순차·동시 멱등 재시도 orchestration
- `app/simulation/services/workbench_simulation_parameter_dictionary_service.py`: Lab parameter dictionary 조회, exact 응답 계약 검증과 camelCase DTO 변환을 수동 PUT 및 자동 migration에 공통 제공
- `app/simulation/services/workbench_simulation_input_template_service.py`: Lab 공식 입력 템플릿 7개 목록과 선택 case의 default-filled 상세 응답을 exact 검증하고 camelCase DTO로 변환
- `app/simulation/services/workbench_simulation_thermodynamic_database_service.py`: Lab의 정렬된 TDB catalog, 선택 TDB 원문 미리보기, TDB 전체 원소·상·상별 허용 원소 역량 조회의 계약 검증·camelCase 변환과 job의 non-null exact 파일명 membership 검증
- `app/simulation/schemas/response/thermodynamic_database_preview_response_dto.py`: TDB 원문, UTF-8 인코딩·media type·원본 byte 크기 공개 응답 DTO
- `app/simulation/schemas/response/thermodynamic_database_capabilities_response_dto.py`: TDB 전체 원소·상과 상별 허용 원소 목록 공개 응답 DTO
- `app/simulation/schemas/response/thermodynamic_database_phase_capability_response_dto.py`: 상 하나의 허용 원소 목록과 count 공개 응답 DTO
- `app/simulation/services/workbench_simulation_legacy_parameter_migration_service.py`: 저장된 typed/raw 파라미터와 `composition_json`을 현재 dictionary exact input-name mapping과 Lab payload skeleton baseline으로 전부 검증한다. 조성을 `nABT`/`ABn`/`WFn`으로, binary `WFi`를 안전할 때만 `WF2`로, typed 양수 `coolingRate`를 음수 raw literal로 옮긴 뒤 canonical 수동 snapshot으로 지연 변환한다. 값을 지정하지 않은 identity는 case 값 유지를 뜻하는 `null`로 남기며 template 기본값을 snapshot에 고정하지 않는다.
- `app/simulation/services/workbench_simulation_parameter_migration_service.py`: 상세/preview/채팅/PATCH/LLM/실행 제출에서 legacy parameter/final snapshot을 현재 dictionary skeleton으로 변환하고 full-snapshot CAS로 저장하는 access-triggered migration orchestration
- `app/simulation/services/workbench_simulation_query_service.py`: 시뮬레이션 상세·preview·내부 재사용 조회와 조회 전 자동 parameter migration
- `app/simulation/services/workbench_simulation_draft_service.py`: 시뮬레이션 초안 생성·업데이트 반영과 채팅에서 기존 연결 초안을 사용하기 전 자동 parameter migration
- `app/simulation/services/workbench_simulation_validation_service.py`: 실행 가능성/수정 가능성 검증, 내부 lazy-migration fingerprint 형식 검증과 외부 snapshot용 metadata 제거
- `app/simulation/services/workbench_simulation_preview_service.py`: 내부 migration metadata를 제외한 입력 미리보기와 실행 payload 생성, full-snapshot precondition이 있는 preview partial 저장
- `app/simulation/services/workbench_simulation_input_reuse_service.py`: 과거 Job의 실제 Lab 입력 원문·current-dictionary 재사용 payload 계약 검증과 새 수동 시뮬레이션용 canonical snapshot 변환. `inputTemplateVersion`이 `null`인지와 안전한 `tdbFile` 파일명을 확인하고, 저장 case가 현재 승인 catalog에 없으면 변환 단계에서 거부한다.
- `app/simulation/services/workbench_simulation_response_factory_service.py`: 내부 migration metadata를 제거한 시뮬레이션 응답 DTO 생성
- `app/simulation/services/preprocessing/simulation_payload_preprocessor.py`: PFM payload 검증/정규화 퍼사드, LLM 출력의 PFM 모순으로 인한 랩서버 SIGSEGV 차단
- `app/simulation/schemas/internal/simulation_payload_preprocessing_result.py`: 정규화된 조성·파라미터·warning을 묶는 전처리 내부 DTO
- `app/simulation/schemas/internal/simulation_payload_warning.py`: 자동 보정/권장 위반을 표현하는 warning 값 객체
- `app/simulation/services/preprocessing/phase_alias_normalizer.py`: phase 이름 alias → TDB canonical 변환과 LIQUID:S 같은 모호 입력 거부
- `app/simulation/services/preprocessing/alloy_composition_validator.py`: alloySystem 필수 여부 확인과 solvent/solutes 원소 기호 대문자 정규화
- `app/simulation/services/preprocessing/solute_symbol_collision_validator.py`: 서로 다른 solute key가 공백 제거·대문자 변환 후 같은 기호가 되는 충돌을 map 덮어쓰기 전에 `422 VALIDATION_ERROR`로 거부
- `app/simulation/services/preprocessing/liquidus_temperature_checker.py`: 액상선 sanity check 와 tempMin 자동 보정
- `app/simulation/services/preprocessing/grid_partition_normalizer.py`: gridSize/mpiPartition 정합성 검증 및 1셀 축 자동 보정
- `app/simulation/services/preprocessing/output_ga_compatibility_checker.py`: 2D + NPX=NPY=1 + outputGa=true 솔버 버그 차단
- `app/simulation/services/preprocessing/general_sanity_checker.py`: interfaceWidth 범위, 각 solute weight fraction의 finite `[0,1)` 및 전체 합 `<1` 강제 검증과 일반 sanity warning 처리
- `app/job/services/workbench_execution_service.py`: 실행 퍼사드, `sync` 옵션 기반 상태 동기화, 제목 검색·변경 위임, 취소 직후 결과 요약 동기화
- `app/job/services/workbench_execution_command_service.py`: 실행 명령 facade. 외부에서 단일 진입점 호환을 유지하기 위한 위임 계층이며, 실제 책임은 하위 서비스로 분리됨
- `app/job/services/workbench_execution_submission_service.py`: 실행 생성 흐름(legacy 부모 snapshot 자동 migration, 내부 expected parameter snapshot으로 부모 revision 잠금 검증, 내부 metadata를 제거한 공개 job snapshot 생성, 중복·선택 TDB catalog 검증, payload 전처리·랩서버 제출·이벤트 저장·QUEUED 전환)
- `app/job/services/workbench_execution_cancellation_service.py`: 실행 취소 흐름(취소 가능 검증·랩서버 취소 호출·로컬 상태 갱신·이벤트 저장)
- `app/job/services/workbench_execution_metadata_service.py`: 소유한 실행 작업의 필수 제목을 로컬 partial update하고 제목·nullable 설명 메타데이터 응답을 생성
- `app/job/services/workbench_execution_status_synchronization_service.py`: 랩서버 HTTP 상태 상세 기반 실행 상태/MPI 자원 동기화 워크플로와 job public parameter revision 및 최신 job guard가 있는 시뮬레이션 status partial 전이(`update_simulation_status`), 랩서버 503 반복 실패 메모리 쿨다운
- `app/job/services/lab_monitor_state_mapping_service.py`: 랩서버 monitor state→JobStatus, JobStatus→SimulationStatus 매핑과 progress/step/error 추출
- `app/job/services/execution_status_sync_event_composer.py`: 동기화 결과 이벤트 변화 감지(`has_*_change`)와 이벤트 타입/메시지/상세 문자열 합성
- `app/job/services/lab_upstream_error_classifier.py`: 랩서버 업스트림 실패 분류, Cloudflare/Access 감지, 422 검증 응답 파싱, 필드명 매핑, 액션 가이드 생성, ApplicationException 생성
- `app/job/services/workbench_execution_query_service.py`: 실행 상세, optional 제목 부분 검색 목록, 과거 입력 페이지, 이벤트와 모니터링 연결 정보 조회
- `app/job/controllers/execution_monitor_websocket_proxy_service.py`: Controller 계층의 WebSocket transport 보조 컴포넌트. 클라이언트와 업스트림 랩 모니터링 WebSocket 사이 양방향 메시지 릴레이, 초기 NOT_FOUND/early-close 재시도, 업스트림 close payload 추출, 클라이언트 에러 매핑, 구조화 로그 기록
- `app/result/schemas/internal/result_file_download_data.py`: 결과 다운로드 응답 내부 전달 객체
- `app/result/schemas/internal/result_field_timestep_chunk_data.py`: Lab 바이너리 청크와 공개 전송용 range/version/번호 메타데이터 내부 전달 객체
- `app/result/schemas/internal/decoded_result_file_id.py`: 무상태 결과 파일 식별자를 복원한 내부 DTO
- `app/result/schemas/request/result_dohyen_analysis_request_dto.py`: Dohyen 분석 요청의 실제 output timestep DTO
- `app/result/schemas/response/result_dohyen_analysis_response_dto.py`: Dohyen 분석 lifecycle 공개 응답 DTO
- `app/result/schemas/internal/result_dohyen_visualization_chunk_data.py`: Dohyen 바이너리 청크와 공개 전송용 range/version/번호 메타데이터 내부 전달 객체
- `app/result/schemas/response/result_dohyen_visualization_content_manifest_response_dto.py`: tool과 source timestep, snapshot과 파일 범위를 보존하는 Dohyen 전용 공개 manifest DTO
- `app/result/schemas/response/result_dohyen_visualization_manifest_file_response_dto.py`: Dohyen manifest의 PVTR/VTR 파일별 논리 바이트 범위 공개 DTO
- `app/result/schemas/response/result_field_manifest_file_response_dto.py`: 일반 output 청크 manifest의 PVTR/VTR 파일별 논리 바이트 범위 공개 DTO
- `app/result/schemas/response/result_field_timestep_content_response_dto.py`: 일반 output의 content version, 청크 크기·개수와 파일 범위를 제공하는 공개 manifest DTO
- `app/result/services/workbench_result_synchronization_service.py`: 결과 동기화 facade. 외부 5종 public 메서드 호환을 유지하기 위한 위임 계층이며, 실제 동기화 책임은 아래 2개 컴포넌트로 분리됨
- `app/result/services/lab_result_upstream_payload_fetcher.py`: 랩서버 상태/출력 요약/필드/로그/BASIC/출력 파일 메타데이터 6종 안전 조회(404 포용)
- `app/result/services/result_artifact_interpreter.py`: 결과 저장 여부 판단(`should_persist_result`), 결과 상태/완료 시각 결정, 응답용 summary/metadata 합성, 업스트림 payload 값 안전 추출(`read_optional_*`, `parse_upstream_datetime`)
- `app/result/services/result_file_id_codec.py`: (파일 유형, 필드명, 타임스텝, 파일명) 의 base64url 무상태 인코딩/디코딩(`ResultFileIdCodec`). 결과 파일 식별자가 DB 에 보관되지 않으므로 다운로드 토큰으로 사용된다
- `app/result/services/workbench_result_service.py`: 경량 결과 상세 조회, 출력 필드 파일 페이지 조회, timestep 총 개수/시각화 manifest·번호 기반 binary chunk·Dohyen 분석/manifest/chunk 프록시, 원격 다운로드 fallback 처리
- `app/visualization/services/workbench_visualization_service.py`: public 시각화 UUID 소유권 검증과 internal Trame session ID 변환, 시각화 생성, 조회 시 업스트림 세션 동기화, 제어, 종료, composite panel 접근 검증, export job 부모 매핑 검증과 lifecycle 동기화

## 도메인별 Repository

- `app/<domain>/repositories/contracts`: 해당 도메인의 저장소 인터페이스
- `app/<domain>/repositories/mysql`: 해당 도메인의 MySQL 저장소 구현체
- `app/simulation/repositories/contracts/simulation_repository.py`: 시뮬레이션 저장 계약, `draft`/`ready` 수동 PUT과 `queued`/`running`만 금지하는 legacy/LLM/title PATCH의 full persisted snapshot CAS, 대화 세션 title/preview/status partial writer 조건을 정의
- `app/job/repositories/contracts/simulation_job_repository.py`: 실행 작업 저장 계약, 소유자 조건부 제목 partial update와 optional 제목 검색 목록·과거 입력 페이지 계약을 정의
- `app/visualization/repositories/contracts/visualization_export_repository.py`: upstream export job ID와 부모 시각화의 exact mapping 저장·조회 계약
- `app/authentication/repositories/mysql/mysql_account_repository.py`: `users` 테이블 저장소
- `app/authentication/repositories/mysql/mysql_account_email_verification_repository.py`: `account_email_verifications` 테이블 저장소
- `app/authentication/repositories/mysql/mysql_account_request_repository.py`: `account_requests` 테이블 저장소
- `app/authentication/repositories/mysql/mysql_account_session_repository.py`: opaque refresh token 해시를 저장하는 `user_refresh_tokens` 테이블 저장소
- `app/chat_session/repositories/mysql/mysql_chat_session_repository.py`: `chat_sessions` 테이블 저장소, 세션 종속 로컬 데이터 FK 역순 cascade 삭제
- `app/chat_session/repositories/mysql/mysql_chat_message_repository.py`: `chat_messages` 테이블 저장소
- `app/chat_session/repositories/mysql/mysql_chat_message_feedback_repository.py`: `chat_message_feedbacks` 테이블 저장소, 같은 사용자와 같은 assistant 메시지의 피드백 저장/갱신
- `app/content/repositories/mysql/mysql_cms_asset_repository.py`: `cms_assets` 테이블에 파일 바이너리와 메타데이터를 저장하고 목록 조회, 참조 여부 조회, 존재 여부 조회, 삭제를 수행하는 저장소
- `app/content/repositories/mysql/mysql_cms_content_repository.py`: MySQL CMS 테이블(`pages`, `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups`) 저장소
- `app/feedback/repositories/mysql/mysql_feedback_form_repository.py`: `feedback_forms`, `feedback_form_columns`, `feedback_form_cell_values` 테이블 저장소
- `app/simulation/repositories/mysql/mysql_simulation_repository.py`: `simulations` 테이블 저장소. 귀속 세션 생성·시뮬레이션 저장·역방향 연결을 한 트랜잭션으로 수행한다. 수동 PUT과 LLM/legacy/title PATCH 전체 writer는 부모 행 잠금 아래 full persisted snapshot CAS를 수행하되 서로 다른 수정 가능 상태 계약을 유지하고, MySQL `rowcount=0` 동일 값 no-op을 성공으로 인정한다. 대화 세션 제목, preview, 실행 status는 필요한 컬럼만 갱신하는 partial writer로 분리한다
- `app/job/repositories/mysql/mysql_simulation_job_repository.py`: 제목·설명을 포함한 `simulation_jobs` 테이블 저장소. 소유자 조건부 제목 partial update, legacy 제목 fallback을 포함한 literal 부분 검색, 세션 기준 실행 작업 조회와 부모 행 잠금 후 fingerprint를 포함한 내부 parameter snapshot 일치 여부를 포함한 제출 시도 저장을 수행한다
- `app/job/repositories/mysql/mysql_simulation_job_event_repository.py`: `simulation_job_events` 테이블 저장소
- `app/result/repositories/mysql/mysql_simulation_result_repository.py`: `simulation_results` 테이블 저장소
- `app/visualization/repositories/mysql/mysql_visualization_repository.py`: `visualizations.visualization_uuid`와 내부 `trame_session_id`를 분리 저장·조회하는 시각화 저장소
- `app/visualization/repositories/mysql/mysql_visualization_export_repository.py`: `visualization_exports` 테이블의 export job 소유권 매핑과 lifecycle 상태 저장소
- `app/shared/core/repositories/mysql/mysql_repository_support.py`: 공통 datetime/json 변환 지원

## Composition root, 도메인 Client와 공용 기반

- `app/application_dependency_container.py`: 애플리케이션 의존성 그래프 조립
- `app/authentication/dependencies/authentication_dependency.py`: 보호 요청 인증 검증과 이메일 인증 완료 여부 검증
- `app/authentication/dependencies/authentication_request_context_manager.py`: 요청 범위 인증 계정 저장/조회
- `app/authentication/schemas/authenticated_account_dto.py`: 내부 인증 계정 DTO
- `app/authentication/services/jwt_access_token_service.py`: HS256 JWT access token 발급과 검증
- `app/shared/core/configuration/application_cors_configurator.py`: CORS 미들웨어 등록과 인증 갱신·시각화 청크 응답 헤더 노출 정책
- `app/shared/core/configuration/dotenv_configuration_loader.py`: `.env` 설정 조회
- `app/shared/core/configuration/local_parameter_validation_settings.py`: `PFM_LOCAL_PARAMETER_VALIDATION_ENABLED` 기반 API 서버 로컬 파라미터 검증 토글 설정
- `app/content/support/cms_content_resource_registry.py`: MySQL CMS 리소스별 테이블/컬럼 정책 레지스트리
- `app/content/support/cms_storage_url_policy.py`: CMS 데이터에 Supabase Storage URL 저장/응답을 차단하는 정책 컴포넌트
- `app/shared/core/database/mysql_connection_factory.py`: MySQL 연결 생성
- `app/shared/core/database/mysql_authentication_schema_initializer.py`: 서비스 운영 테이블과 `visualization_exports` 생성, 기존 `users` 이메일 인증 컬럼, `chat_sessions` pending action 컬럼, `chat_message_feedbacks` 테이블, `simulation_jobs` 제목·설명·Lab 이름·MPI 자원 캐시·제출 snapshot 컬럼, `visualizations.trame_session_id` 컬럼/unique index 보강
- `app/content/configuration/mysql_cms_schema_initializer.py`: MySQL CMS 콘텐츠와 파일 자산 테이블 생성, 다중 이미지 asset ID 배열 컬럼 보강, URL 기반 레거시 컬럼 제거
- `app/feedback/configuration/mysql_feedback_form_schema_initializer.py`: 피드백 form 3테이블 생성과 soft delete 컬럼 기반 초기 스키마 구성
- `app/shared/core/exception/application_exception.py`: 공통 애플리케이션 예외
- `app/shared/core/exception/application_exception_handler.py`: 표준 에러 응답 생성
- `app/shared/core/logging/application_logging_configurator.py`: 전역 JSON 구조화 로그 설정
- `app/shared/core/logging/structured_json_formatter.py`: 로그 레코드를 JSON 라인으로 직렬화하는 포매터
- `app/shared/core/logging/logging_runtime_settings.py`: `LOG_HTTP_PAYLOAD_ENABLED`, `LOG_BODY_MAX_BYTES`, `LOG_HEALTH_CHECK`, `LOG_OPENAPI_ACCESS`, `LOG_HEADER_ENABLED`, `LOG_BODY_ENABLED` 로깅 설정 조회
- `app/shared/core/logging/log_tag_resolver.py`: health/openapi/frontend/llm/labserver/websocket/auth/simulation/error tag 자동 분류
- `app/shared/core/logging/http_log_sanitizer.py`: HTTP header/query/body 민감정보와 수동 runtime literal/input preview 원문 마스킹, body 크기 제한, streaming/file download 메타데이터 변환
- `app/shared/core/logging/request_trace_logging_filter.py`: 로그 레코드에 현재 요청의 `request_id`, `trace_id` 를 주입하는 logging Filter
- `app/shared/core/logging/request_trace_context.py`: request_id, trace_id 컨텍스트 저장
- `app/shared/core/logging/request_trace_middleware.py`: 요청 시작/종료 로그, tag 분류, silent access path prefix 제외, inbound HTTP 요청/응답 payload 요약, `DurationCalculator` 기반 duration 기록, 응답 헤더 추적 ID 주입
- `app/shared/core/logging/upstream_request_logger.py`: LLM/Lab/Trame HTTP 및 WebSocket 외부 연동 공통 로그 기록
- `app/chat_session/clients/ai_chat_gateway.py`: LLM proxy 연동 경계. API 서버는 pfm-llm-worker 를 직접 호출하지 않고 proxy `/llm-api/v1/check-param` 만 호출한다
- `app/chat_session/clients/llm_proxy_check_param_request_dto.py`: Proxy inbound의 optional identity 호환 필드를 사용하지 않고 API 서버→Proxy→Worker 공통 identity-free 일곱 필드 subset만 직렬화하는 요청 DTO
- `app/authentication/clients/smtp_verification_mail_gateway.py`: SMTP 기반 이메일 인증 코드, 비밀번호 재설정 코드, 신규 계정 승인 요청 알림 발송 Gateway
- `app/chat_session/clients/llm_proxy_assistant_response_dto.py`: LLM proxy 최신 public 응답이 정확한 `canRun`, `parameter`, `missingFields`, `llmResponse` 네 필드와 타입을 만족하는지 검증한 뒤 내부 assistant 응답으로 변환하는 DTO
- `app/chat_session/clients/llm_proxy_error_response_dto.py`: proxy 자체 오류와 worker 전달 오류(`requestId`, `errorCode`, `message`, `errors`)를 정상 응답과 분리해 안전한 로그 metadata로 변환하는 DTO
- `app/chat_session/clients/llm_parameter_payload_normalizer.py`: worker legacy flat parameter와 Agent 출력 별칭은 기존 nested typed 구조로 변환하고 `lab_parameter_dictionary_v1` canonical snapshot은 변환 없이 보존하는 어댑터
- `app/shared/core/integration/http_gateway_client.py`: 외부 HTTP 호출 공통 래퍼, JSON·binary body와 선택적 원본 상태/헤더 보존, 재시도, 오류 분류, HTML 오류 본문 요약, 업스트림 로그
- `app/shared/core/integration/upstream_binary_response_data.py`: 바이너리 업스트림 본문과 content type, 상태 코드, 응답 헤더를 보존하는 내부 전달 객체
- `app/shared/core/integration/lab_server_gateway.py`: Lab Server 연동 facade. Parameter dictionary, 입력 템플릿 목록/상세, TDB catalog·원문 미리보기·원소/상 역량, 과거 입력 원문/current-version payload, Dohyen 추가 분석, 제출 응답 유실 재조정, 실행 결과 삭제와 노드 모니터링을 포함한 실제 책임은 아래 컴포넌트로 분리됨
- `app/shared/core/integration/lab_server_rest_gateway.py`: 랩서버 HTTP REST 호출(parameter dictionary, 입력 템플릿 목록/상세, TDB catalog·원문 미리보기·원소/상 역량, 과거 입력 원문/current-version payload, 일반 output 청크 manifest·binary chunk, Dohyen 분석 요청·상태·청크 manifest·binary chunk, simulation name 기반 제출 재조정, 제출/취소/상태 상세/출력 요약/필드/파일/다운로드/로그/BASIC/결과 삭제/노드 모니터링) 처리
- `app/shared/core/integration/lab_monitor_websocket_gateway.py`: 랩서버 모니터링 WebSocket 보조 조회(`fetch_simulation_job_status`)와 메시지 분류·재시도·로그 기록
- `app/shared/core/integration/lab_server_configuration_reader.py`: 랩서버 환경 변수와 헤더 팩토리 설정 read accessors(URL/타임아웃/재시도/슬로우 임계값/Cloudflare·API Key 구성 여부). 8001/8003 직접 주소는 공개 Lab Gateway URL 로 보정한다
- `app/shared/core/integration/lab_request_path_factory.py`: Lab Gateway 프록시 REST 경로, 안전한 dictionary/input-template/TDB catalog와 URL-encoded TDB preview/capabilities 경로, 과거 입력 원문/current-version payload·일반 output manifest/chunk·Dohyen 분석/manifest/chunk 경로, 결과 삭제 경로 후보, metrics 경로, 노드 모니터링 경로, 모니터링 WebSocket URL/경로 빌더
- `app/shared/core/integration/lab_request_log_definition_factory.py`: 제출/취소/Dohyen 분석/조회/모니터 WebSocket 등 요청 유형별 `UpstreamRequestLogDefinition` 생성. Dictionary/list/detail/TDB catalog·preview·capabilities, 과거 입력 조회와 제출 재조정 목록 조회에는 고정 30초 timeout을 적용하고, TDB 원문·원소·상 목록과 parameter value를 제외한 비민감 요약 필드를 사용
- `app/shared/core/integration/lab_upstream_header_factory.py`: 랩서버 호출에 사용할 API Key(`PFM_LAB_SERVER_API_KEY` 우선, `GATEWAY_API_KEY` 별칭), Cloudflare Access JWT, Cloudflare 서비스 토큰, 브라우저 호환 헤더 묶음 조립 팩토리
- `app/shared/core/integration/upstream_request_log_definition.py`: 외부 호출 로그 메타데이터 정의
- `app/shared/core/integration/upstream_request_exception.py`: 업스트림 실패 유형 보존 예외
- `app/shared/core/integration/upstream_retry_policy.py`: 업스트림 재시도 정책 정의
- `app/visualization/clients/visualization_gateway.py`: Visualization 연동 경계. Trame 8003 직접 호출 없이 서버 내부 Trame session ID로 Lab Gateway `/api/v1/trame/*`, `/api/v1/sessions/*`, `/trame-app/*` 프록시 경로를 생성하고 스크린샷, 세부 제어, composite, export API 호출을 위임한다
- `app/shared/core/support/__init__.py`: 보조(Support) 유틸 패키지 마커
- `app/shared/core/support/duration_calculator.py`: `time.perf_counter()` 기준 경과 시간을 밀리초 정수로 환산하는 보조 컴포넌트(`DurationCalculator`). 컨트롤러·게이트웨이·미들웨어가 공유
- `app/shared/core/support/error_message_sanitizer.py`: 줄바꿈 제거와 길이 제한을 적용해 에러 메시지를 정제하는 보조 컴포넌트(`ErrorMessageSanitizer`)
- `app/shared/core/support/upstream_detail_sanitizer.py`: 외부 오류 detail의 배열·객체·문자열 구조를 유지하면서 credential, runtime literal, 내부 경로·URL, Trame session ID를 재귀 정제하고 긴 문자열을 제한하는 보조 컴포넌트(`UpstreamDetailSanitizer`)
- `app/shared/core/support/websocket_close_frame_reader.py`: WebSocket close frame 객체에서 속성 값을 안전하게 추출하는 보조 컴포넌트(`WebsocketCloseFrameReader`)
- `app/shared/core/support/current_datetime_provider.py`: 현재 대한민국 표준시(KST, UTC+09:00) 시각을 단일 책임으로 제공하는 보조 컴포넌트(`CurrentDateTimeProvider`)

## 도메인별 Entity

- `app/authentication/entities`: 계정, 이메일 인증, 계정 요청, refresh token Entity
- `app/content/entities`: CMS 자산, 자산 메타데이터, 콘텐츠, 페이지와 리소스 정의 Entity
- `app/feedback/entities`: 피드백 form, 질문 컬럼, 문자열 cell 값 Entity
- `app/chat_session/entities`: 대화 세션, 메시지, assistant 메시지 피드백 Entity
- `app/simulation/entities/simulation_entity.py`: 시뮬레이션 Entity
- `app/job/entities`: 실행 작업과 실행 이벤트 Entity
- `app/result/entities/simulation_result_entity.py`: 결과 Entity. 출력 파일 목록은 DB에 저장하지 않고 Lab Server에서 조회한다
- `app/visualization/entities`: public visualization UUID와 internal Trame session ID, export job lifecycle 매핑 Entity

## 도메인별 Enum

- `app/authentication/enums/account_request_status.py`: 계정 요청 상태(`PENDING`, `APPROVED`, `REJECTED`)
- `app/authentication/enums/user_role.py`: 사용자 역할(`USER`, `ADMIN`, `KMU_CMSL`)
- `app/authentication/enums/user_status.py`: 사용자 상태(`ACTIVE`, `INACTIVE`)
- `app/chat_session/enums/chat_session_status.py`: 대화 세션 상태(`ACTIVE`, `CLOSED`)
- `app/chat_session/enums/chat_message_role.py`: 메시지 역할(`USER`, `ASSISTANT`, `SYSTEM`)
- `app/chat_session/enums/chat_message_processing_status.py`: LLM 메시지 처리 상태(`PENDING`, `COMPLETED`, `FAILED`)
- `app/chat_session/enums/chat_message_feedback_type.py`: AI 채팅 메시지 피드백 유형(`LIKE`, `DISLIKE`)
- `app/feedback/enums/feedback_column_data_type.py`: 피드백 질문 컬럼 표시용 데이터 타입(`TEXT`, `NUMBER`, `BOOLEAN`, `DATETIME`, `JSON`)
- `app/simulation/enums/simulation_status.py`: 시뮬레이션 상태(`DRAFT`, `READY`, `QUEUED`, `RUNNING`, `COMPLETED`, `FAILED`)
- `app/simulation/enums/simulation_input_template.py`: Lab Server 공식 계산 case 7개와 `aluminum`/`ndfeb` family 매핑
- `app/job/enums/job_status.py`: 실행 작업 상태(`SUBMITTED`, `PENDING`, `RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED`)
- `app/result/enums/result_status.py`: 결과 상태(`COMPLETED`, `FAILED`)
- `app/visualization/enums/visualization_status.py`: 시각화 상태(`CREATED`, `ACTIVE`, `CLOSING`, `CLOSED`, `FAILED`)

## 도메인별 Schema

- `app/shared/core/schemas/common/camel_case_base_model.py`: snake_case 필드를 camelCase JSON으로 직렬화하는 공통 DTO 베이스
- `app/<domain>/schemas/request`: 해당 도메인의 요청 본문 DTO. `simulation`은 수동 parameter 전체 교체, `job`은 실행 생성·제목 변경, `visualization`은 제어·export 요청을 소유한다.
- `app/<domain>/schemas/response`: 해당 도메인의 응답 DTO. 기존 camelCase alias, 필수 여부, Enum과 JSON 구조를 그대로 유지한다.
- `app/<domain>/schemas/internal`: 외부 응답에 노출하지 않는 계층 간 내부 전달 DTO
- `app/shared/schemas/response/error_response_dto.py`: 표준 애플리케이션 오류 응답 DTO

## docs

- `docs/architecture/architecture.md`: 전체 계층 구조와 흐름
- `docs/architecture/directory.md`: 현재 디렉토리 구조와 책임
- `docs/architecture/deployment.md`: Git polling 기반 배포 구조와 tmux 실행 방법
- `docs/architecture/configuration.md`: `.env` 로딩 우선순위, 애플리케이션 환경 변수 기본값·별칭, 외부 연동 timeout/재시도와 Docker Compose 전달 경계
- `docs/architecture/logging.md`: 구조화 로그 필드, tag 목록, Loki 검색 예시, 마스킹 및 로깅 환경변수
- `docs/architecture/component.md`: 공통 컴포넌트와 기능 컴포넌트 역할
- `docs/architecture/state.md`: 요청 상태와 영속 상태 관리 방식
- `docs/architecture/flow.md`: 주요 기능 흐름
- `docs/architecture/vtk_visualization_proxy_flow.md`: vtk.js 직접 렌더링용 랩서버 시각화 파일 인증 프록시 흐름
- `docs/api/endpoints.md`: 엔드포인트 인덱스
- `docs/api/specification.md`: 엔드포인트별 계약 문서
- `docs/api/lab_runtime_frontend_development_guide.md`: 프론트엔드 개발팀용 Lab runtime case, lifecycle, WebSocket, timestep, 오류와 보안 연동 가이드
- `docs/database/schema.md`: MySQL 테이블 스키마 문서
- `docs/database/supabase_migration_guide.md`: Supabase export 데이터와 참조 스토리지 파일을 MySQL CMS 테이블과 `cms_assets`로 수동 이전하기 위한 운영 가이드
- `docs/etc`: architecture/api/database 어느 축에도 속하지 않는 일회성 전달 문서 디렉토리. 특정 패치의 소비자 대응 안내처럼 계약 문서를 대체하지 않는 보조 문서만 둔다
- `docs/etc/frontend_migration_lab_payload_skeleton.md`: 랩서버 재사용 payload 계약 변경과 파라미터 baseline의 dictionary 스켈레톤 전환에 대한 프론트엔드 수정 항목 안내

## tests

- `tests/services/authentication/test_api_key_authentication_service.py`: API Key 일치·비활성화·불일치와 API Key/JWT 선택 인증의 DB 비접근·JWT 갱신 동작 테스트
- `tests/architecture/test_public_api_contract.py`: 공개 OpenAPI·런타임 라우트 계약과 API Key 허용 6개 경로의 exact allowlist 테스트
- `tests/services/workbench/result/test_workbench_result_synchronization_service.py`: 결과 파일 카탈로그 반복 동기화 멱등성 테스트
- `tests/services/workbench/result/test_workbench_result_service.py`: 경량 결과 상세, field별 lazy 파일 목록, Dohyen 분석 요청·상태·manifest·binary chunk 프록시 테스트
