# 랩미팅 파일 형식 제한 해제와 미리보기

## 요청과 적용 범위

- PC와 모바일 모두 파일 선택과 업로드의 확장자 제한을 제거한다.
- HWP/HWPX를 포함해 미리보기를 제공할 수 있는 파일은 미리보기와 원본 다운로드를 제공한다.
- 미리보기가 불가능한 파일은 원본 다운로드만 제공한다.
- PC 단일 파일 드롭과 모바일 파일 선택 흐름을 유지한다.

## 구현

프론트엔드의 파일 입력 `accept`와 업로드 어댑터의 PDF/PPTX 검사, 형식 제한 안내를 제거했다. 빈 파일 검사는 유지한다. 클라이언트에는 파일 크기 상한이 없다.

API main을 확인한 결과 서버에도 PDF/PPTX·100MiB 제한이 남아 있어 사용자의 명시적 승인을 받고 별도 API worktree에서 함께 수정했다. FE 버전은 0.14.0, API 버전은 5.3.0이다.

API는 모든 형식의 원본을 저장하며 PDF·PPTX·HWP·HWPX의 미리보기를 지원한다. HWP/HWPX는 LibreOffice Writer와 H2Orestart 0.8.1을 사용한다. 미지원 형식·손상 문서·변환 실패는 원본을 보존하고 previewAvailable=false를 반환한다. FE는 이 값으로 목록 버튼을 표시하며 별도 창의 변환·PDF 렌더링 실패에도 원본 다운로드를 제공한다. 401·403·404를 미지원 상태로 숨기지 않는다.

Next.js의 기존 128MiB rewrite 버퍼 절단도 제거했다. 다른 API의 파일 정책은 해당 API가 계속 적용한다. 서버는 원본 크기를 애플리케이션에서 제한하지 않지만 메모리·프록시·DB max_allowed_packet/LONGBLOB의 실제 한계는 남는다. 변환 입력·출력 100MiB, ZIP 압축 해제 100MiB·1000항목, 45초 제한은 미리보기 작업에만 적용한다.

## 검증

- `npx.cmd vitest run LabMeeting`: 8개 파일, 53개 테스트 통과.
- TypeScript `--noEmit`, 변경 코드 ESLint 통과.
- 어댑터가 HWP/HWPX, DOCX, ZIP, 확장자 없는 파일을 전송하는지 확인했다.
- 데스크톱 드롭과 모바일 HWPX 파일 선택, 빈 파일 거부, 업로드 실패 후 재시도 및 중복 업로드 방지를 확인했다.
- API 랩미팅 테스트 39개 통과. 100MiB + 1 byte 실제 요청, 미지원 원본 저장, 변환 실패 후 다운로드, 바이너리 없는 미리보기 상태 조회를 확인했다.
- 로컬 Docker 이미지의 실제 H2Orestart 변환기로 공개 HWP/HWPX 예제를 PDF로 변환하고 FastAPI 경로에서 원본 byte 일치·인증 실패·손상 문서 다운로드 대체를 확인했다. 저장소는 이 검증에서 메모리 구현을 사용했다.
- Chromium 1440px·390px: 별도 창 인증 세션, PDF 렌더링·페이지 이동·새로고침·닫기·미로그인 복귀 통과. 실제 HWP/HWPX 변환 PDF도 두 화면에서 렌더링하고 스크린샷을 확인했다. 실물 모바일·운영 DB·배포 검증은 수행하지 않았다.
- 초기 개발 서버 갱신 중 브라우저 pageerror 검사가 실패했다. 수정이 멈춘 서버에서 같은 검사와 진단용 검사를 다시 실행해 모두 통과했다.

로컬 증거: `.tmp/hancom-fixtures/{sources,result}.json`, HWP/HWPX 변환 PDF. 브라우저 결과는 임시 폴더 `pfm-lab-preview-window-33BSkQ`(기존 조작), `pfm-lab-preview-window-6NEvld`(HWP), `pfm-lab-preview-window-2i4x3H`(HWPX)에 있다. 임시 증거는 Git에 포함하지 않는다.

## 배포 순서와 작업 공간

API 5.3.0 이미지를 먼저 개발 환경에 반영한 뒤 FE 0.14.0을 검증한다. 구 API 응답에 previewAvailable이 없을 때 FE는 기존 PDF/PPTX MIME만 미리보기 대상으로 취급하며 HWP/HWPX 지원을 추정하지 않는다. 변환 필터 지원 범위·글꼴에 따라 원본 레이아웃과 차이가 있을 수 있으므로 원본 다운로드를 유지한다.

API 변경은 FE 내부의 무시된 `.tmp/api-any-file` worktree, 브랜치 `feat/lab-meeting-any-file-20261123`에 있다. 기존 `pfm-api-server` NAS 작업 브랜치와 미추적 파일은 보존했다. 작업 중 추가된 FE `.codex/codex_start_prompt.txt`의 한국어 커밋·PR 규칙은 사용자의 별도 변경으로 확인했으며 수정하지 않았다. 병합 승인 전 커밋·푸시·원격 배포는 수행하지 않았다.
