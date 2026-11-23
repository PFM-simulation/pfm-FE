# Lab Meeting 외부 파일 드롭 (0.13.0)

사용자 요청은 OS 폴더에서 파일을 끌어 놓는 업로드다. PC에 적용하고 모바일 파일 선택은 유지하는 범위를 사용자가 승인했다. 폴더 전체나 일괄 업로드는 이번 범위에 포함하지 않는다. 기존 한 파일 업로드 계약을 유지한다.

## 구현과 책임

- `useLabMeetingUploadDrop`이 PC 드래그 상태와 단일 파일 수신을 소유한다. 파일 목록의 현재 폴더를 대상으로 표시하며 영역 밖 파일 드롭의 브라우저 이동을 막는다.
- `LabMeetingPage`는 안내·강조와 이벤트 연결을 표현한다. 한국어와 영어 안내를 제공한다.
- `useLabMeetingWorkspace`가 기존 인증 upload adapter를 호출한다. 중복 업로드를 막고 폴더를 전환한 뒤 이전 폴더 목록으로 화면을 덮어쓰지 않는다.
- 사용자 후속 요청으로 기존 100MiB 상수를 제거했다. PC 드롭 및 PC·모바일 파일 선택은 원본 파일 크기에 고정 상한을 두지 않는다. PDF/PPTX와 빈 파일 검증, 인증 multipart 및 API/DB 계약은 유지한다. 서버·프록시·저장소 제한에 따른 오류는 그대로 전달한다.

## 검증

- Vitest: `LabMeetingExternalDrop`, `LabMeetingFileDrag`, `LabMeetingDateFree`, `LabMeetingDeletion`, `LabMeetingUploadRewrite` 5개 파일, 30개 테스트 통과.
- PDF/PPTX 드롭과 대상 폴더 multipart, 목록 갱신, 중첩 요소 진입·이탈, 여러 파일·폴더 거절, 형식·빈 파일 거절, 서버 오류 후 명시적 재시도, 중복 업로드 방지, 업로드 중 폴더 전환, 영역 밖 드롭, 모바일 파일 선택을 검증한다. 파일의 보고 크기를 100MiB 초과 및 5GiB로 설정한 fixture로 FE 상한 제거를 검증하며 실제 대용량 전송 완료를 뜻하지 않는다.
- 변경 TS/TSX ESLint와 `tsc --noEmit --incremental false` 통과.
- 테스트는 jsdom 이벤트와 API transport mock을 사용한다. 실제 OS 파일 탐색기에서 브라우저로 끌어 놓는 수동 검증과 운영 서버 업로드는 수행하지 않았다.

## 공통 원칙

CP01~CP08 충돌 없음. 원본·실패 상태·승인 범위를 보존하고 현재 폴더와 인증 adapter를 재사용한다. 안내는 업로드에 필요한 정보로 한정하며 UI, 이벤트 수명, 업로드, HTTP 책임을 분리한다. 검토표는 `policies/assessments/lab-meeting-external-drop-20261123.json`이다. 로컬 구현과 검증을 완료했으며 커밋·푸시·병합·배포는 별도 상태다.

## dev → main 승격 검토 범위

사용자는 크기 제한 제거와 병합을 명시적으로 승인했다. 최신 `origin/main`에서 작업 브랜치를 만들고 기존 `origin/dev`의 브랜치 관리 변경을 병합했다. `ver.txt` 충돌은 이번 기능 버전 `0.13.0`으로 해결했으며 동기화만을 위한 추가 버전 증가는 하지 않았다.

기존 dev의 `.codex/codex_start_prompt.txt`, `.github/workflows/branch-flow.yml`, `AGENTS.md`, `docs/development/branch-flow.md`, `docs/operations/dev-alignment-20261122/validation.md`, `scripts/check_branch_flow.py`, `scripts/test_branch_flow.py`도 main 승격 범위에 포함되므로 내용을 검토했다. 기존 파일은 변경하지 않았으며 main 변경 누락·충돌·잘못된 PR 방향·오래된 dev 승격을 거절하는 9개 테스트가 통과했다. 공통 원칙 검토표는 이 기존 dev 변경의 해시도 포함한다. 사용자 명시 지시로 main에서 시작했으며 기능 PR은 dev를 대상으로, main 승격은 실제 dev를 대상으로 한다.

개발 배포의 실제 페이지 자산을 로드한 PC 드롭·모바일 파일 선택 검증, 소스 SHA·배포 URL·이전 배포 식별자와 GitHub 검사 결과는 릴리스 PR 본문에 기록한다. 인증·API 응답을 합성 fixture로 대체한 화면 검증은 서버 저장·대용량 실제 전송의 검증과 구분한다. Vercel 배포는 컨테이너 이미지 digest 대신 불변 배포 URL을 식별자로 사용한다.
