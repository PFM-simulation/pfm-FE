# 실험 게시판 FE 검증

- 기준: `origin/dev`의 `584cc3a2`, 작업 브랜치 `feat/experiment-nas-board-20261130`.
- 버전: 0.17.2 → 0.18.0 기능 추가 → 0.18.1 검토 해시 보정. API 6.6.1을 먼저 배포해야 한다.
- 사용자 결정: 로그인 공동 게시판, 전체 실행 결과와 화면·뷰어 설정 보관, PC/모바일 동일 기능.

## 실행한 검사

| 검사 | 결과 |
|---|---|
| TypeScript `tsc --noEmit --incremental false` | PASS |
| ExperimentBoard, ExperimentTransport, ViewerSnapshots, ViewerWorkspaceRestoreAction | **33 passed** |
| 실제 컴포넌트와 API 어댑터의 로컬 브라우저 검증 | **4개 viewport PASS** |
| Next.js production build | PASS, `/experiment-board` 생성 |
| 공통 원칙 governance/history 회귀 | **30 passed** |
| branch-flow 회귀 | **9 passed** |
| dev 대상 가상 병합 검사 | PASS. main의 추가 파일 변경 없음 |
| `check_version.py --base origin/dev` | PASS, 0.18.1 |
| `git diff --check` | PASS |

브라우저 크기는 1366×900, 390×844, 320×700, 844×390이다. 공통 저장 대화상자에서 제목/화면 확인 → 요청 → 게시판 상세 → 파라미터/이미지 확인을 수행했다. 뷰포트 밖 가로 넘침과 브라우저 실행 오류가 없었다. 이 디렉터리의 이미지는 애니메이션 종료 후 캡처한 **UI fixture**이며 과학적 결과나 실제 NAS 저장 증거가 아니다.

첫 빌드는 기존 Contact 페이지의 EmailJS 설정 누락으로 중단됐다. 재검증에서는 빌드 프로세스에만 `NEXT_PUBLIC_EMAILJS_SERVICE_ID`, `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID`, `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY`를 `build-verification-only`로 제공했다. 메일을 보내지 않았으며 환경 파일이나 배포 설정도 바꾸지 않았다. 최종 빌드에는 기존 Simulation2Page의 hook dependency warning 4개가 있고 이번 변경 파일의 새 경고는 없다.

최종 빌드에서는 `NEXT_PUBLIC_PFM_API_URL=http://api.internal.invalid:8000`도 프로세스에만 지정했다. 다운로드 폼이 FE와 같은 도메인을 사용하고 외부 rewrite가 API로 연결되는 계약을 별도 검사했다. 이 주소는 검증용이며 실제 백엔드 호출이나 배포 설정 변경은 없다.

공통 검토표는 현재 태스크에서 새로 init했다. 초기 PowerShell 인코딩으로 손상된 설명을 실제 검증 근거로 교정했다. 커밋 직전에 seal/check와 staged 버전 검사를 수행한다.

API의 첫 PR CI에서 Windows CRLF와 Git LF의 검토 해시 차이를 발견했다. FE도 모든 검토 대상을 대조해 세 파일의 차이가 줄바꿈뿐임을 확인하고 Git 저장본과 작업 트리를 일치시킨 뒤 다시 seal했다. 기능 코드는 변경하지 않았다. 두 저장소의 모든 검토 대상 해시는 Git HEAD의 실제 blob과 추가 대조한다.

## 배포 상태

개발·운영 모두 이번 변경을 배포하지 않았다. 실제 배포 소스 commit/이미지 digest/설정 식별/rollback 이미지는 해당 배포 시 기록해야 한다. API 실제 NAS 전송과 사용자 개발 기능 검증은 아직 수행하지 않았다. main 승격 PR은 만들지 않는다.
