# 체크포인트 일시중지·재개 (2026-11-21)

동일 Job의 마지막 **완성된 주기 체크포인트**를 보관하여 MPI 자원을 해제하고, 나중에 그 계산 단계에서 이어서 실행한다. 클릭 순간의 상태를 저장하는 기능은 아니므로 체크포인트 이후 계산은 다시 수행된다. `SIGSTOP`으로 노드를 점유하는 일시정지와 다르다.

## 상태와 보호 조건

`running → pausing → paused → resuming → running`. `paused`는 완료·실패·취소가 아니며 `finishedAt`/`completed_at`과 `cancelledAt`을 설정하지 않는다. 최초 시작 시각과 Job ID, 제출 입력 snapshot은 유지한다. `pausing`/`resuming`은 아직 자원 사용 가능성이 있으므로 running 노드 집계에 포함하고, `paused`는 제외한다. 부모 Simulation은 재개 가능한 자식이 있는 동안 진행 중으로 집계한다.

일시중지 전에 실행에 고정된 `runtime_release.json`의 Solver commit, 입력·TDB 해시, `RESTART_ENABLE=1`, 체크포인트 완료 표시와 입력 사본을 확인한다. 완성 체크포인트가 없거나 입력 사본이 손상된 경우 프로세스에 신호를 보내지 않는다. 모든 소유 프로세스의 종료가 확인된 뒤 두 회전 슬롯 중 가장 최신의 완성 슬롯을 `restart/archive/pause_<operation_id>`에 복사한다. MPI rank 상태 사본과 실행 바이너리·입력의 해시, 격자·MPI 분할·rank 수를 저장한다. 종료 확인이 불명확하면 `pausing`을 유지하고 같은 일시중지 요청으로 확인을 재시도한다.

재개는 `paused`에서만 허용한다. 바이너리·입력·TDB·격자·MPI 분할과 rank 수, 보관된 모든 rank 파일의 무결성을 다시 확인한다. 같은 rank 수와 원래 노드 배정 제한 정책으로 여유 노드를 다시 배정하며 빌드·TDB reader·입력 생성을 반복하지 않는다. 원래 `runscript.sh`의 rank 수와 배치 입력을 재사용한다. 출력 보존 복사 후 실제 노드 여유를 다시 확인한다. 이 마지막 배정이 실패하면 paused를 유지하며, 이미 정리된 라이브 출력의 원본은 공개된 `output_history` 위치에 남는다.

## Solver 재사용과 결과 보존

Fortran 체크포인트 형식이나 복구 계산을 Lab에서 재구현하지 않는다. 고정된 Solver commit의 `aluminum2024/webgui_deploy/snapshot_tools.py` 및 `output_trim.py`를 `git show`로 읽어 사용한다. 설치된 Solver 소스에 파일·pycache·임시 자료를 쓰지 않는다. 체크포인트 조회·입력 비교·선택 재시작 요청은 `snapshot_tools`에, 재개 지점 이후 PVD/CSV/프레임 정리는 `output_trim`에 위임한다.

출력 정리 전에 기존 `outputs/` 전체를 `pause-history/<operation_id>/outputs/`에 별도 inode로 복사하고 fsync한 뒤 공개한다. 재개 실패 후 준비를 재시도해도 최초 보존 사본을 덮지 않는다. 보존 공간이 부족하거나 링크·경로 이탈·파일 수/메타데이터 크기 제한을 만나면 실행하지 않는다. `simulation.log`는 이어 쓰고 `PFM_LAB_CHECKPOINT_RESUME` 경계 이후의 오류만 새 실행의 종료 판정에 사용한다. 이전 로그는 그대로 보존한다. 삭제 API는 paused/pausing/resuming 작업의 출력을 지우지 못한다.

## 응답 유실과 복구

제어 POST는 HTTP 계층에서 자동 재시도하지 않는다. API는 실제 Lab 상태를 확인한 뒤 상태를 저장하고, FE는 네트워크 실패 후 조회로 상태를 다시 확인한다. Lab의 프로세스 종료/launcher 결과가 불명확하면 성공으로 표시하지 않는다. `resuming` 재요청은 검증된 MPI 프로세스의 존재를 확인하며 launcher를 다시 시작하지 않는다. launcher 실패가 확실하고 남은 소유 프로세스가 모두 종료된 경우에만 `paused`로 되돌린다.

서버가 재개 의도를 저장한 뒤 launcher 결과를 받기 전에 종료됐고 실제 MPI 실행도 확인되지 않으면 `resuming`을 유지한다. 이 경우 운영자가 소유 프로세스와 로그를 조사해야 하며 API/UI 요청 반복으로 새 MPI를 자동 실행하지 않는다. 기존 단일 Lab 메타데이터 소유 프로세스 배치를 전제로 한다. 여러 독립 JobManager 프로세스가 같은 작업 메타데이터를 갱신하는 배포는 지원 범위가 아니다. 작업별 asyncio 잠금과 파일 flock은 겹치는 제어 요청을 거절한다.

체크포인트 `operation_id`와 phase를 상태 저장 조건에 사용하여 일시중지 이전 세대의 지연 응답이 재개된 Job을 완료/실패로 덮지 못하게 한다. 결과 조회 동기화에도 같은 관측 보호를 적용한다.

## 지원 한계와 배포

실행 출처 영수증이 없거나 고정 commit에서 기존 체크포인트 도구를 읽을 수 없는 옛 Job, 체크포인트 저장을 끈 Job, 외부 `RESTART_FROM` Job은 거절 사유를 표시한다. 다른 Job의 체크포인트 가져오기, 임의 과거 단계 선택, 입력 수정 후 재개, MPI 분할/rank 수 변경은 제공하지 않는다. 보관 출력은 운영 파일 보존이며 새 다운로드 관리 화면은 추가하지 않는다. 기존 Solver 정량 검토/검증 allowlist를 넓히거나 재시작 실험을 검증 완료로 승격하지 않는다.

배포 순서는 Lab → API (상태 ENUM 확장 포함) → FE다. API의 새 상태를 모르는 구버전으로 롤백하기 전에 paused/pausing/resuming Job이 있는지 확인해야 한다. ENUM에 추가한 값을 제거하거나 기존 Job/출력을 삭제하여 롤백하지 않는다. 이 작업에서 운영 서버 재시작·운영 실험 중단/재개는 수행하지 않았다.

## API / FE HTTP 계약

세 경로 모두 로그인과 기존 `WorkbenchAccessService.find_accessible_simulation_execution`의 Job 접근 권한 확인을 거친다. API Job UUID를 Lab ID로 오인하지 않고 저장된 owner UUID와 `lab_job_id`로 상류를 호출한다.

| Method | 경로 | 결과 |
| --- | --- | --- |
| GET | `/api/v1/jobs/{job_id}/checkpoints` | Lab의 실제 상태와 제어 가능 여부 조회·동기화 |
| POST | `/api/v1/jobs/{job_id}/pause-requests` | 소유 Job 일시중지 요청 |
| POST | `/api/v1/jobs/{job_id}/resume-requests` | 같은 소유 Job 재개 요청 |

응답: `jobId`, `status` (`running|pausing|paused|resuming`, 조회 중 종료된 경우 `completed|failed|cancelled`), `checkpoint`, `latest`, `canPause`, `canResume`, `reason`. `checkpoint`는 nullable `snapshot`, `step`, `time`, `operationId`, `outputHistory`를 갖는다. API는 확인한 상태를 200으로 반환하며 클라이언트는 `status`를 읽어 진행 대기와 완료를 구분한다. Lab 409는 API 409로, 상류 장애·미배포·잘못된 Job 식별 응답은 502로 반환하며 성공 상태를 추정하지 않는다. POST timeout 후 GET으로 실제 상태를 조회한다.

MySQL `simulation_jobs.status` ENUM의 기존 순서를 유지하고 `pausing`, `paused`, `resuming`을 끝에 추가한다. startup의 기존 상태 보강 경계가 새 설치와 구버전 DB를 처리한다. 추가 테이블·입력 데이터 재작성은 없다. 상태 변경과 기존 `latest_progress_json.checkpoint`의 operation/phase 조건을 같은 UPDATE에 적용한다. 부모 상태와 실행 노드 집계는 새 상태 의미를 반영한다.

FE의 공용 `JobCheckpointControls`는 PC·모바일 Results footer에서 현재 실행 Job의 중단 버튼 바로 왼쪽에 표시한다. 우측 inspector의 진행 영역과 Job 목록에는 중복 표시하지 않는다. 클릭 후 상태와 체크포인트 단계를 조회하고 되감기·이전 출력 보존 안내를 표시한다. API adapter는 응답 Job ID·상태·단계·boolean을 검사한다. 비동기 hook은 중복 요청과 선택 변경 후 늦은 응답 적용을 막는다. 불명확한 POST 결과는 조회로 확인하고 오류를 유지한다. `paused`는 재개 가능한 nonterminal 상태다.

운영 연결 확인(2026-11-22): 인증 정보 없이 임의 Job UUID로 GET했을 때 운영 PFM API의 `/checkpoints`는 404, 기존 `/log/sections`는 401이었다. 개발 PFM API의 `/checkpoints`는 401, 존재하지 않는 경로는 404였다. 이는 운영 checkpoint route가 연결되지 않은 상태와 일치한다. 실제 Job에서 모달을 열면 동일한 GET이 404로 실패하고 `canPause`를 확인할 응답이 없어 최종 일시 중지 버튼은 비활성화된다. 프런트엔드가 상태를 추정하거나 POST를 우회 전송하지 않는다. 운영 API 배포·라우팅 확인 후 인증된 Job으로 GET 200과 `canPause` 값을 확인해야 한다.

## 검증 범위

격리된 파일 fixture에 실제 고정 Solver의 Python 도구를 사용했다. 실제 localhost Lab HTTP 서버와 API의 실제 HTTP 전송기를 연결해 인증 거절, 다른 소유자 404, capability 조회, 단계 100의 pause와 동일 Job resume, 기존 출력 보존 및 launcher 1회 호출을 확인했다. MPI 프로세스는 테스트 대역이며 실제 클러스터 계산의 수치 일치 검증이나 운영 MySQL DDL 실행은 수행하지 않았다.

Lab은 체크포인트·프로세스 재조정·runner·노드 배정·lifecycle I/O 회귀를 확인한다. 기존 lifecycle 요청 fixture에 현재 필수 노드 정책 기본값을 보충했다. API는 체크포인트 소유권·상류 장애·조건부 갱신·상태/결과 동기화·ENUM 보강·계층/공백·공개 계약을 확인한다. 새 3개 경로와 2개 DTO는 별도 확장으로 검증하고 기존 공개 계약 해시는 바꾸지 않는다. FE는 응답 식별자·단계·상태 검사, 네트워크 실패 후 조회, 선택 변경 응답 경합, PC/모바일 공용 제어를 검증한다.

재개 후 동일 프레임 이름의 이전 bytes를 다시 사용하지 않도록 결과별 체크포인트 세대를 VTK 메타데이터·콘텐츠·물리 시간 캐시 키에 포함한다. 제어 결과로 확인된 세대를 브라우저에 보존하고 해당 뷰어를 다시 마운트한다. 디스크 원본 결과를 삭제하지 않는다.
