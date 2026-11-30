# 웹 Python IDE: 환경 조사와 구현 경계

2026-12-01 사용자 명세의 1단계 조사 기록이다. 이 문서의 제안은 배포된 기능이나 확인된 랩 실행 계약을 뜻하지 않는다.

## 확인한 현황

| 항목 | 저장소에서 확인한 사실 | 아직 확인할 사항 |
| --- | --- | --- |
| 웹 | Next.js 15 App Router, React 18, TypeScript. `/pfm-ide`는 `ProtectedPfmRoute`를 사용한다. 현재 CodeMirror의 Python 확장이 설치되어 있다. | Monaco로 교체할 필요성과 모바일 편집 성능 |
| API | FastAPI, Bearer 인증, MySQL Job 및 사용자별 상태 저장 구조가 있다. 기존 `/api/v1/ide/*`는 SSH 설정·세션·원격 파일·임의 명령 계약이다. | Python IDE의 별도 Workspace/File/Job 스키마와 저장 용량 |
| 기존 계산 | Lab Server의 `SimulationRunner`는 PFM 시뮬레이션의 Makefile/Conda/MPI 실행을 관리한다. 이 경로는 일반 Python 프로젝트 제출 계약이 아니다. 사용자가 현장 확인한 일반 배치 스케줄러는 OpenPBS 23.06.06이다. | 개발용 제출 계정·격리 정책·실제 노드에서의 Python 실행 환경 |
| 파일 | API dev에는 Lab Meeting용 별도 NAS 마운트가 있다. Lab Server는 PFM 출력에 NFS를 사용한다. | IDE 전용 저장 경로가 두 환경에서 공유되는지, 소유권·쿼터·백업 정책 |
| 연결 | 현재 API→Lab REST/WS는 공개 `https://lab.cmsl-kookmin.com:443`의 Cloudflare Tunnel과 별도 Lab API 키를 사용한다. 이 경로에는 Tailscale이 필요하지 않다. | 실제 API 개발 컨테이너 내부의 연결·인증 재검증 |
| Python | 사용자가 계산 노드 `icapepfm` 환경의 Python 3.13.11을 확인했다. | 3.12 추가 지원, `requirements.txt` 설치 격리, CPU/메모리/프로세스 제한 수단 |

저장소 검색에서 `sbatch`, `qsub`, Kubernetes 작업 제출 구현은 확인하지 못했다. 사용자가 서버에서 확인한 일반 작업 제출은 `qsub`이며, `qstat`으로 조회하고 `qdel`로 취소한다. 운영 큐는 `full`(i001~i023)과 `full64`(i024~i030)이고 기본값 `workq`는 현재 큐 목록에 없으므로 큐를 명시해야 한다. 사용자가 제공한 예시의 Conda 환경은 `icapepfm`이다. 이는 실제 IDE 작업의 Python 버전·패키지·격리·자원 정책 검증을 대신하지 않는다. 현재 PFM 웹 서비스는 PBS 밖에서 자체 노드 선정과 `nohup`/MPI/SSH로 실행되므로 PBS의 `free` 표시만으로 PFM 작업과 경합하지 않는다고 판단할 수 없다.

## 요구 아키텍처

1. 브라우저는 계정이 소유한 프로젝트 파일만 API의 인증된 리소스로 조회·편집한다. 서버 경로나 SSH 정보는 UI 계약에 포함하지 않는다. PC와 모바일 모두 같은 권한·파일·작업 기능을 사용한다.
2. API는 Workspace/File/Job의 소유권, 버전 충돌, 실행별 불변 소스 스냅샷, 상태·감사 기록을 관리한다. 사용자 코드를 API 서버에서 문법 검사하거나 실행하지 않는다. 기존 Lab API 키를 브라우저에 전달하지 않는다.
3. API는 기존 인증된 Lab HTTPS client를 통해 Lab Agent에 제출한다. Lab Agent의 OpenPBS adapter가 `qsub`/`qstat`/`qdel`을 사용한다. 사용자 요청에는 검증된 진입 파일과 서버가 허용한 자원 선택만 포함한다. 임의 명령 문자열과 원격 경로는 받지 않는다.
4. 랩 계산 노드는 격리된 작업 환경에서 문법 검사와 Python 실행을 수행한다. 스케줄러 관측값을 API Job 상태에 매핑한다. 로그는 stdout/stderr와 순서 커서를 저장해 재접속 뒤 이어 읽는다.
5. 원본 프로젝트와 실행 스냅샷, 로그, 결과물을 분리한다. 공유 NAS의 실제 접근성을 확인하면 별도 IDE 전용 루트와 계정별 경계를 사용한다. 접근 불가하면 인증된 내부 전송 계약을 정의한다.

필요 상태는 `QUEUED`, `PREPARING`, `RUNNING`, `SUCCESS`, `FAILED`, `TIMEOUT`, `CANCELLED`다. 제출 성공만으로 `RUNNING`으로 표시하지 않는다. 취소 요청과 실제 종료 확인을 구분한다. API 재시작 후 랩의 Job ID로 재동기화할 수 있어야 한다.

## 선행 결정과 검증 관문

- OpenPBS 제출·상태·취소 명령은 확인되었다. Lab Agent는 이 계약의 전용 adapter로 설계하되, 실제 제출 계정·개발 큐·작업 파일 저장 위치·상태 및 종료 코드 해석을 확인한 뒤 구현한다. `workq`를 암묵적으로 사용하지 않는다.
- 계산 노드의 격리와 CPU·메모리·프로세스·시간 상한을 확인하기 전에는 사용자 Python 실행을 열지 않는다. 현재 확인된 큐는 공용이며 IDE 전용 계정·큐·노드 및 cgroup 적용 여부는 확인되지 않았다. Python 코드는 자체적으로 파일·네트워크에 접근할 수 있으므로 API의 명령 입력 제거만으로 격리 요구를 충족하지 않는다.
- Lab master와 i001에서 `/home1` NFS의 동일 파일 읽기는 확인되었으나 API dev Compose에는 해당 마운트가 없다. API→Lab의 소스 전달·로그·결과 계약이 필요하다. 현재 공개 HTTPS는 제어 통신에 사용할 수 있고 Tailscale은 이 경로에 필요하지 않다. 실제 API dev 컨테이너의 통신은 검증되지 않았다.
- 개발 배포에서 실제 계산 노드의 Hello World, 여러 파일, 패키지, 문법 오류, 런타임 오류, timeout, 취소, 계정 분리, 연결 손실, API 재시작, 기존 PFM 작업과 자원 경합을 확인한다. 로컬 mock 결과를 랩 검증으로 기록하지 않는다.

## 2026-12-01 개발 환경 상태

기존 SSH형 PFM IDE의 사용자 입력·파일 탐색·명령 실행 UI와 API 라우트는 dev에서 비활성화했다. FE `/pfm-ide`는 인증된 진입점과 준비 안내만 제공하며 Python 프로젝트 편집·저장·실행 기능은 아직 제공하지 않는다. API의 과거 `/api/v1/ide/connection` 경로는 dev에서 404로 확인됐다. 이는 웹 Python IDE의 완료 또는 랩 계산 검증을 뜻하지 않는다.

| 환경 | 소스와 배포 근거 | 실제 확인 | 미확인 |
| --- | --- | --- | --- |
| FE dev | PR #593 병합 커밋 `da7da30d12e9d8ae7ee40fb214452a12d70e6d20`, Vercel dev 배포 상태 성공 | TypeScript·변경 파일 ESLint·저장소 정책 검사 통과 | 로그인 후 PC·모바일 화면 동작. 자동화 환경에서 공개 dev 주소에 접근하지 못함 |
| API dev | PR #364 병합 커밋 `98fdb124ab0b7b0cc5c50a5bf066b9616e508223`. 사용자가 dev 서버 자동배포 및 API·worker 이미지의 커밋 일치를 확인 | 사용자가 dev 포트 `1558`에서 `/health` 200, `/api/v1/ide/connection` 404, `/api/v1/experiment-saves` 401을 확인 | 이미지 digest·설정 식별자·rollback 이미지, 로그인 후 기능 동작. GitHub Dev CD는 self-hosted runner 부재로 대기 중 |
| Lab | 기존 공개 HTTPS의 Lab API와 별도 API 키, OpenPBS 및 `/home1` NFS 확인 | 사용자가 master와 i001의 동일 파일 읽기, 큐 및 계산 노드 Python 버전 확인 | IDE Agent·전용 실행 정책·실제 개발 Job 제출과 결과 회수 |

현재 확인된 기존 `intelligent4` 계정과 공용 `full`·`full64` 큐는 IDE 실행용으로 승인된 자원이 아니다. IDE 전용 실행 계정과 격리 방식, 허용 노드, CPU·메모리·프로세스·실행 시간·동시 실행 상한, 소스·로그·결과 경로와 보관 기간, Python 및 패키지 정책, API↔Lab 제출·파일 전송 계약을 관리자가 확정해야 한다. 담당자와 개발용 값은 아직 확인되지 않았다.

이번 작업은 사용자 지시에 따라 편집·저장과 계산 제출을 분리한다. 인증된 Workspace/File API와 PC·모바일 편집 화면을 먼저 구현하고 개발 환경에 올린다. 이 단계의 소스는 API MySQL에 저장되며 Lab `/home1`에 아직 전달되지 않는다. Lab의 OpenPBS 전용 adapter와 인증된 파일 전송 계약, Job/로그/결과 API는 실행 계정·격리·자원 제한이 확정된 후 연결한다. 실제 계산 노드에서 명세 13장의 검증 항목을 통과하기 전에는 Run을 활성화하거나 랩 실행 검증 완료로 기록하지 않는다. GitHub runner 대기는 현재 API dev 서버의 별도 자동배포 결과와 구분해 관리한다.
