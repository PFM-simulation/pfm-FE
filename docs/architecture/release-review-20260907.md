# UI 회귀 검토 및 배포 범위 — 2026-09-07

## 포함하는 변경

- 시뮬레이션 전용 설정 적용 누락 보완과 공개 페이지 설정 격리.
- 공통 density, 채팅 avatar 열 예약, 설정/파라미터/뷰어/분석 카드의 반응형 구조 개선.
- AI 응답 대기 문구 10종의 4초 순환, 독립 450ms 점 애니메이션, 짧은 fade, 종료 시 timer 정리.
- 위 변경에 대한 회귀 수정과 문서/단위/브라우저 테스트.

API·인증·파라미터 저장/컨펌 계약과 VTK 과학 데이터 처리 로직은 바꾸지 않는다. 테스트용 계정 파일과 환경 파일은 배포 커밋에서 제외한다.

## 검토에서 재현하고 수정한 문제

| 위치 | 문제 | 수정과 검증 |
| --- | --- | --- |
| `app/ui-preferences.css`, `WorkbenchTutorialDialog.tsx/.module.css` | 일반 모달의 최대 높이가 전체 화면 튜토리얼까지 제한해 320×568에서 548px 높이로 표시됨 | fullscreen marker로 일반 모달 치수/여백을 제외하고 visual viewport 전체 사용. 11개 해상도에서 실제 크기 검사 |
| `WorkbenchTutorialSpotlight.tsx` | 좁은 화면의 긴 안내 카드가 현재 단계 버튼을 가려 클릭 진행을 차단함 | target 반대편 가용 높이 안에서만 내부 스크롤. 강제 클릭 없이 모든 단계 진행 검사 |
| `WorkbenchTutorialDialog.tsx`, `WorkbenchTutorialMockSurface.tsx` | mock이 mobile tab presentation을 전달하지 않으며 compact 분석 서랍을 열지 않아 다음 target에 접근할 수 없음 | 분리된 파라미터 탭 전달/전환, timeline 뒤 mock 전용 분석 서랍 열기. 운영 메뉴의 튜토리얼 진입 정책과 영속 선호는 유지 |
| `components/ui/GlobalUITooltip.tsx` | 호버 중 Running → Completed로 title이 갱신되어도 포인터 이탈 시 이전 Running을 복구함 | 새 title이 있으면 이전 스냅샷으로 덮지 않으며 지연 표시도 최신 title 우선. 실패 재현 후 회귀 테스트 통과 |

## 최종 로컬 검증

- `npm run lint`: 통과.
- `npx tsc --noEmit`: 통과.
- `npm test`: 22개 파일, 144개 테스트 통과.
- `npm run build`: Next.js 운영 빌드 및 28개 페이지 생성 성공.
- `node tests/browser/responsive-workbench.cjs`: 11개 viewport × 11개 검사 그룹 = 121개 통과, 브라우저 page error 없음.
- `node tests/browser/ui-preferences.cjs`: 1366px·390px에서 설정 변경과 공개 페이지 격리 통과.
- `git diff --check`: 통과.

Viewport: 320×568, 360×640, 375×667, 390×844, 412×915, 430×932, 768×1024, 1024×768, 1280×720, 1366×768, 1920×1080.

## 검증 한계

브라우저 검사는 실제 UI, 작은 VTK 데이터와 분석 Worker를 사용하는 계정 없는 Chromium fixture다. 인증된 운영 LLM/job E2E, 물리 모바일 키보드, Safari/Firefox와 대용량 GPU 조합 전체를 검증한 것은 아니다. 모바일 튜토리얼 검사는 surface의 반응형 안전성을 확인하며 모바일 메뉴에 새 진입점을 만들지 않는다. 오래된 Browserslist 데이터 안내만 남았으며 의존성 갱신은 하지 않는다.

## 배포 절차

새 변경 브랜치를 push한 뒤 dev PR → main PR 순으로 병합한다. 각 PR의 Vercel 검사를 확인하고 main 커밋의 Production deployment 성공 및 배포 페이지 응답을 별도로 확인한다. force push나 검사 우회는 사용하지 않는다.
