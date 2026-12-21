# 홈 연구 팝업 개선 — 2026-12-22

## 변경 범위

사용자가 제공한 FE `.claude/index.html`을 첫 연구 항목으로 추가한다. 실제 첫 화면을 캡처한
썸네일에서 전체 보고서를 새 탭으로 연다. 큰 공통 헤더를 제거하고 PC·모바일 모두 이미지 위,
설명 아래로 배치한다. 오른쪽 아래에 일주일 동안 보지 않기 버튼을 제공한다.
기존 CMS 논문 순서·링크·metadata와 드래그·X·Escape 동작은 유지한다.

사용자가 앞서 승인한 PC·모바일 적용, 최신 main 기반 새 브랜치, dev → main 순차 반영을
재사용한다. 원본 FE 작업 폴더의 미커밋 변경은 보존하고 별도 worktree에서 작업한다.
기준 main은 `0c2b33c56c73b155a13cb708689ddf80dd93f531`, 작업 브랜치는
`feat/home-research-modal-20261222`, 릴리스 버전은 `1.22.0`이다.

## 원문과 캡처

- 원문: `.claude/index.html` → `public/research/qwen4-local-subagent/index.html`, 바이트 동일.
- HTML SHA-256: `600c18ec1365159b32399b7d51a6647826448e760f72b641bfb26d1ae86fee36`.
- 썸네일: `public/research/qwen4-local-subagent/first-screen.png`.
- PNG SHA-256: `736458c835d4a635f749b0e53f9a0f7f4bca1d7ca01270f40deb6d5d1e1333f1`.
- Chromium 실제 첫 viewport, 1440×900, DPR 1, light mode, 폰트 로딩 완료 후 캡처.
  HTML·수치·문구를 재작성하거나 이미지를 잘라내지 않는다.
- Playwright가 준비된 환경에서 `node scripts/capture-home-research.cjs`로 재현한다.
  별도 Chromium을 사용할 때 `CHROMIUM_PATH`를 지정한다. 로컬 임시 HTTP 서버만 실행한다.

로컬 보고서의 문자열 ID는 CMS 숫자 ID와 충돌하지 않는다. 기존 v3 저장 형식을 유지하면서
`local-research:` ID도 읽는다. 숨김 기간은 기존 저장 정책대로 7일 뒤 방문자 로컬 자정까지다.
새 revision에는 이전 숨김을 적용하지 않으며 저장 차단 시 현재 mount 메모리에서 동작한다.
CMS가 실패하거나 비어도 로컬 보고서는 계속 제공한다.

## 검증

- 전체 TypeScript `tsc --noEmit --incremental false`: 통과.
- 변경 TS/TSX ESLint: 통과.
- `HomePublicationPopup.test.tsx`: 7개 통과. 로컬 보고서 우선 배치, 기존 CMS 순서·링크 보존,
  7일 저장/만료, 숫자·문자열 ID 구분과 legacy 저장값, 저장 차단을 검증했다.
- 기존 `HomePaperThumbnails`·`PublicImageThumbnails` 테스트 9개 통과.
- `tests/browser/home-research.cjs`: 실제 컴포넌트와 CSS, query adapter를 사용한 로컬 HTTP
  fixture에서 11개 viewport 모두 통과했다. 1920×1080, 1440×900, 1366×768, 1280×720,
  1024×600, 320×568, 360×640, 390×844, 430×932, 768×1024, 844×390.
- 한국어/영어, 이미지 위·텍스트 아래, 헤더 제거, 첫 PNG 디코딩, 원문 새 탭, 기존 논문 이동,
  44px 버튼, 오른쪽 아래 숨김, 새로고침 후 유지, 새 ID/revision 재노출, 드래그·복원·resize,
  X·Escape, 배경 언어 선택·스크롤, CMS 실패/빈 목록, metadata 실패, legacy, 만료 timer,
  storage 차단 후 focus를 확인했다.
- 1440×900, 390×844, 844×390 화면과 원본 캡처를 시각 확인했다.
  산출물은 `test-results/home-research/`에 생성한다. 물리 iOS/Android 기기 검증은 포함하지 않는다.

위 검증은 로컬 구현 검증이다. 원격 PR·dev·main 배포 검증은 해당 PR 기록과 별도로 구분한다.
