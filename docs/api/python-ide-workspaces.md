# PFM IDE 프로젝트·파일·랩 실행

`/pfm-ide`는 로그인한 사용자의 프로젝트와 텍스트 파일을 API의 `/api/v1/ide/workspaces`에 저장한다. PC와 모바일 모두 같은 `pythonIdeApi` client를 사용한다. 프로젝트 생성 시 빈 `main.py`가 생기고 CodeMirror로 편집한다. 저장은 `expectedRevision`으로 충돌을 검사한다.

Python 파일을 선택하면 문법 검사·실행이 가능하다. 수정 중인 파일은 먼저 저장한 뒤 서버에서 읽은 최신 revision을 제출한다. 문법 검사는 모든 저장 `.py`를 검사하고, 실행은 검사 후 선택 파일을 시작한다. API가 소유권을 검사하고 Lab HTTPS API를 통해 OpenPBS 계산 노드에 전달한다. 브라우저나 API 컨테이너에서 소스를 실행하지 않는다. 사용자 SSH·셸 명령은 받지 않는다.

개발용 실행은 최대 60초, CPU 1개, 프로세스별 가상 메모리 256 MiB, 프로세스 수 16이다. 전체 동시 실행은 2개, 사용자당 1개다. 소스와 런타임은 읽기 전용이며 네트워크·패키지 설치·결과 파일 쓰기는 지원하지 않는다. 설치된 Python 환경에서 실행하고 표준 출력·오류를 최대 1 MiB 보관한다. 제한은 화면에도 안내한다.

콘솔은 실제 상태와 노드, 확인 가능한 실행 시간·출력을 표시한다. 실행 중에는 1.5초 간격으로 순차 조회한다. 중지는 PBS 취소 요청 후 관측될 때까지 `중지 중`으로 표시한다. 중지 전 로그는 보존한다. 재접속·프로젝트 변경·콘솔 새로고침에서 최근 실행을 복구한다. 제출 응답 유실 시 POST를 반복하지 않고 latest GET으로 복구한다. 다른 프로젝트로 이동한 뒤 도착한 응답은 이전 화면을 덮어쓰지 않는다.

실행 경로는 `/api/v1/ide/workspaces/{workspaceId}/jobs` POST, `/jobs/latest` GET, `/jobs/{jobId}` GET, `/jobs/{jobId}/stop` POST다. POST는 `{fileId,expectedRevision,mode}`를 보낸다. 응답은 jobId,workspaceId,state,mode,entryPath,createdAt,startedAt,finishedAt,node,exitCode,elapsedSeconds,output,outputTruncated,message를 포함한다. 상세 계약은 API 저장소 `docs/api/python-ide-execution.md`를 따른다. 프로젝트를 삭제하면 소유권 확인이 실패해 실행 기록에 접근할 수 없으므로 먼저 실행을 중지해야 한다.

이 변경은 API 8.2.0·FE 1.4.0과 Lab 새 라우트를 함께 반영해야 한다. Lab에서는 `PFM_IDE_EXECUTION_ENABLED=true` 설정이 필요하다. 기존 공개 Lab URL과 서버용 인증을 재사용하므로 프론트에 API 키를 넣지 않는다. dev 반영·사용자 확인 뒤에만 main 승격을 진행한다.

검증: 실행 hook 6개, TypeScript, 변경 파일 ESLint 통과. 실제 IDE view/hook의 브라우저 fixture에서 PC 1366×900·모바일 390×844 실행·중지·로그 보존·문법 검사를 확인했다. API 응답은 fixture이므로 dev E2E 배포 검증과 구분한다. [PC 캡처](../development/reviews/ide-lab-execution-20261201/desktop.png)와 [모바일 캡처](../development/reviews/ide-lab-execution-20261201/mobile.png)를 보관한다. 2026-12-01 사용자가 커밋·푸시, dev 반영과 Lab API 재시작·실행 활성화를 명시적으로 승인했다. dev 대상 PR과 배포를 진행하고 main 승격은 dev 사용자 검증 이후 별도로 처리한다.
