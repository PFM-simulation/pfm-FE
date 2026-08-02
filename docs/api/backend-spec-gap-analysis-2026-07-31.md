# 백엔드 명세 vs 프론트엔드 갭 분석 (2026-07-31)

기준 명세: `.codex/ref_docs/backend_api.md` (2026-07-31 14:07 갱신본, 6,885줄 / 약 90개 엔드포인트)
분석 방법: 도메인 11개(인증/채팅/카탈로그/시뮬레이션/잡/결과/시각화 코어/시각화 export·WS/CMS/시스템·관리자/피드백폼)로 나눠 명세와 `lib/apiClient.ts`, `lib/api/*`, 훅, 컴포넌트를 field 단위 대조.

총 78건의 차이를 발견했으며 **계약을 파괴하는 치명(high) 갭은 0건**이다. 1차 동기화(`feat: 백엔드에 맞게 프론트 최신화`)가 이미 반영된 상태로, 잔여 갭은 아래 4개 그룹으로 나뉜다.

## A. 이번 작업에서 수정 (기능 갭 / 버그)

| # | 갭 | 근거 (명세) | 수정 파일 |
|---|----|------------|----------|
| A1 | 에러 코드 계약 누락 — `ApiErrorCode`/`ERROR_TITLES`/`getCategory`에 이메일 인증·SMTP·Lab 카탈로그(503)·historical input·legacy migration·`LAB_IDENTIFIER_MISSING`·`PAYLOAD_TOO_LARGE` 등 도메인 코드 부재. 503이 category `unknown`으로 떨어져 "일시 장애·재시도 가능"이 전달되지 않음 | 40-62, 1228-1238, 1550-1558, 1995-2005, 2277-2285, 3591, 5531-5543 | `lib/api/errors.ts` |
| A2 | `normalizeApiError`가 `details.missingAssetIds`를 추출하지 않아 CMS 저장 실패 시 원인 asset ID가 보이지 않음 (공유 lib만 수정, CMS 폼 UI는 게시판 앱 영역이라 보류) | 5186, 5848, 5902 | `lib/api/errors.ts` |
| A3 | **과거 실험 불러오기 409 버그** — 세션에 시뮬레이션이 이미 연결된 상태에서 불러오기를 실행하면 `chatSessionId`를 항상 전달해 백엔드 409로 항상 실패 | 1481, 1528-1532 | `components/pages/simulation/Simulation2Page.tsx` |
| A4 | 잡 제목 미표시 — 제출 시 입력한 title이 UI 어디에도 없고 UUID만 노출 | 2377-2431 | `components/simulation/workbench/SimulationTreeSidebar.tsx`, `components/simulation/results/JobResultListCard.tsx` |
| A5 | VTK 뷰어 메타데이터 폴링 과부하 — 10초마다 field files 카탈로그 전체 페이지 순회. 명세는 "화면 진입 시 1회 호출 권장" | 3245, 3321-3326 | `components/simulation/viewer/useVtkTimestepCache.ts`, `VtkRequestCache.tsx` |
| A6 | 관리자 사용자 목록에 email/emailVerified 필드 누락 | 6127-6181 | `lib/api/admin.ts`, `components/pages/admin/adminUsersPanel.tsx` |
| A7 | 피드백 폼/응답 목록이 1페이지만 조회해 20/50건 초과분이 조용히 누락 | 6437-6468, 6730-6777 | `components/pages/simulation/feedback/FeedbackSheetPage.tsx`, `components/pages/simulation/experiments/ExperimentDashboardPage.tsx` |
| A8 | `submitSimulationJob`이 `description: null` 입력 시 `.trim()` 크래시 (타입은 null 허용) | 2193-2210 | `lib/api/jobs.ts` |
| ~~A9~~ | ~~input-preview가 실행 불가 draft에서도 호출돼 확정 409 왕복 발생~~ → **적용하지 않음.** `00d1224 feat: parameter preview 언제나 다운 가능하게 수정`(2026-07-28)에서 `isExecutable`/status 게이트를 의도적으로 제거하고 그 결정을 `docs/architecture/flow.md` 8단계와 `frontend-backend-api-map.md`에 명문화했다. 불필요한 409 왕복은 "preview를 언제나 다운로드 가능하게" 하려고 수용한 비용이므로 되돌리지 않는다 | 2155, 2170 | — |
| A10 | admin `cancelJob` 중복 어댑터가 `stop_pending` 응답 변형을 타입에서 누락 + 토스트 문구 미구분 | 2818-2882 | `lib/api/admin.ts`, `components/pages/admin/adminJobMutations.ts` |
| A11 | 잡 모니터 WS가 소비하지 않는 `scalars` 채널을 구독해 불필요 트래픽 발생 (파서는 scalar_data를 폐기함) | 2912-2972 | `components/pages/simulation/simulation2/workflowMappers.ts` |
| A12 | 타입 계약 정확도: `DeleteChatSessionResponse.deletedMessageFeedbackCount` 누락·`upstreamResponse` 비계약 필수 필드, `RESULT_FILE_TYPES`의 비계약 enum(image/other), `ResultFieldTimestepsResponse.timesteps?` 비계약 필드(+dead branch), template 상세 `requestPayload.inputTemplateVersion` nullable 과잉, 스크린샷 `transparent` 파라미터 누락 | 869-914, 3149-3151, 3343-3389, 1373-1394, 3795-3838 | `lib/api/chatSessions.ts`, `lib/api/sharedTypes.ts`, `lib/api/results.ts`, `lib/api/simulations.ts`, `lib/api/visualizations.ts`, `components/simulation/viewer/VtkRequestCache.tsx` |
| A13 | `refreshAccessToken`만 프록시 모드를 우회해 직접 fetch — 프록시 배포에서 refresh만 cross-origin 실패 가능 | 244-288 | `lib/apiClient.ts` |
| A14 | 공개 API인 account-requests 2종이 `apiRequest`(Bearer+refresh 파이프라인)를 사용 — `publicApiRequest`로 통일 | 80-175 | `lib/auth.ts` |
| A15 | `docs/api/endpoints.md`에 `GET /api/v1/simulations`(목록) 행 누락 | 1560-1615 | `docs/api/endpoints.md` |

## B. 신규 기능 — 사용자 승인 후 구현 완료 (2026-07-31)

사용자가 "명세에는 있지만 UI가 없는 기능은 UI를 구현하고 백엔드 연결한다"고 결정해 아래를 구현했다.

| 기능 | 연결한 엔드포인트 | 구현 위치 |
|------|------------------|----------|
| 실행 시 TDB 선택 + MPI 노드 지정 | `GET /thermodynamic-databases`, `POST /simulations/{id}/jobs`(tdbFile/mpiNodes) | `PreRunReviewDialog`, `Simulation2Page` |
| 실행(Job) 이름 변경 | `PATCH /jobs/{jobId}` | 사이드바 잡 노드 인라인 편집 |
| 과거 실행 제목 검색 | `GET /job-inputs?title=` | `HistoricalExperimentImportDialog` |
| 시뮬레이션 목록 전체 조회 | `GET /simulations`(page/size/total) | `useSimulationList` 전 페이지 순회 |
| 피드백 시트 동적 컬럼 + 컬럼 관리 | `PATCH`/`DELETE /feedback-forms/{id}/columns/{columnId}` | `FeedbackSheetPage` 질문 항목 관리 |
| 피드백 폼/응답 전체 조회 | `GET /feedback-forms`, `/rows`(total 순회) | `listAllFeedbackForms`, `listAllFeedbackFormRows` |
| 시스템 헬스/준비 상태 | `GET /system/health`, `GET /system/ready` | `AdminSystemStatusPanel` (overview 탭) |
| JobDetail 제출 스냅샷 | `GET /jobs/{jobId}`(parameterSnapshot/finalParameterSnapshot/inputFile) | 관리자 잡 상세 접이식 표시 |
| 시각화 시점·투명 배경 | `PATCH /visualizations/{id}`(viewAngle), `screenshot?transparent=` | 관리자 시각화 제어 |
| Trame 세션 제어 13종 | refresh/latest/field/timestep/colormap/view/camera-preset/representation/view-state/time/time-control/animation/composite | `lib/api/visualizations.ts` + `AdminVisualizationSessionPanel` |
| 서버사이드 export 6종 | exports 생성/상태/manifest/cancel/download/files | 동일 |

Trame 세션 제어와 export 는 사용자용 뷰어를 직접 VTK 렌더링에서 바꾸지 않고 관리자 콘솔에 연결했다. 사용자 뷰어의 직접 VTK 경로는 `Simulation2Page` 의 의도된 설계이므로 유지한다.

남은 미구현 항목:

- 시각화 WebSocket relay(`/visualizations/{id}/ws`) 소비자 — 직접 VTK 모드에서는 필요하지 않다.
- `PATCH /simulations/{id}`(legacy typed 파라미터 부분 수정) — 현행 수동 흐름은 `PUT /parameters` 로 완결된다.
- 공개 CMS asset 단건 메타데이터 조회, admin assets 일괄 가져오기 UI — 게시판 앱 영역(아래 C 참고).
- 피드백 시트 읽기 권한 완화(명세는 일반 인증 사용자 읽기 허용) — 프론트가 더 엄격한 쪽이라 제품 결정 대기.

### 참고: 최초 분석 시점의 보류 목록

GLOBAL_RULES("요청에 없는 기능을 임의로 추가하지 않는다")에 따라 처음에는 아래를 보류했다가, 위 결정으로 구현했다.

- **TDB/MPI 노드 선택**: `GET /thermodynamic-databases` 어댑터는 준비됨. 실행 다이얼로그(PreRunReviewDialog)에 TDB 선택·mpiNodes 입력 추가 여부 결정 필요 (명세 1419-1467, 2182-2275)
- **잡 제목 변경/검색**: `PATCH /jobs/{id}`(updateJobTitle) 어댑터 준비됨, UI 없음. `?title=` 검색도 미사용 (2597-2653)
- **Trame 세션 제어 계열 13종**: refresh/latest/field/timestep/colormap/view/camera-preset/representation/view-state/time/time-control/animation/composite — 하이브리드 Trame 뷰어 도입 결정(미해결 Phase 0)에 종속 (3840-4527)
- **시각화 서버사이드 export 6종**: exports 생성/상태/manifest/cancel/download/files — 현 Export 탭은 클라이언트 PNG/CSV만 제공 (4528-5017)
- **시스템 헬스 대시보드**: `GET /system/health`, `/system/ready` — 관리자 overview 카드 추가 여부 (5990-6076)
- **JobDetail 스냅샷 표시**: parameterSnapshot/finalParameterSnapshot/inputFile 표시 UI (2500-2585)
- **피드백 시트 읽기 권한**: 명세는 일반 인증 사용자 읽기 허용, 프론트는 admin/kmu_cmsl 전면 차단 — 더 엄격한 쪽이라 안전하나 제품 결정 필요 (6437-6543)
- **피드백 커스텀 컬럼**: 프론트는 고정 5컬럼 강제. 백엔드가 다른 컬럼(특히 필수)을 추가하면 응답 저장이 400으로 실패하는 구조적 리스크 (6416-6425, 6806-6811)
- **사이드바 시뮬레이션 목록 100건 초과 조회**: 서버 페이지네이션 연동 필요 (1560-1615)

## C. 게시판/CMS 관리자 콘솔 영역 — 수정 보류 (게시판 앱 수정 지양 원칙)

- 페이지 콘텐츠 편집기의 legacy Supabase URL 필드 → asset ID 전환 (`EditPageContentForm`, `EditHomePageForm`) 및 `SUPABASE_STORAGE_URL_FORBIDDEN` 전용 안내 (5130-5190)
- `CmsAssetBrowser` 업로드 크기 사전 검증, 일괄 가져오기 UI (5470-5669)
- legacy URL 읽기 fallback 제거 (`cmsUtils.getCmsMediaUrl` 등) — 백엔드 데이터 이전 완료 확인 후

단, 공유 lib(`errors.ts`)의 에러 코드 추가는 앱 중립이므로 A1/A2에 포함.

## D. Dead code / 명세 밖 legacy (기능 영향 없음 — 별도 정리 권장)

- `POST /api/chat` 사슬: `lib/api/legacyAiChat.ts` + `AIChatAssistant.tsx` + `SimulationPage.tsx` (라우팅되지 않으며 대상 라우트도 없음)
- `POST {legacy}/api/run-simulation` 사슬: `lib/api/legacySimulation.ts`, `lib/legacySimulationParams.ts` (구 /simulation 페이지 전용, 라우팅 안 됨)
- `lib/visualizationControls.ts`: import 0건, 명세와 다른 colormap 값 포함
- `createVisualizationWebSocketUrl` + `createVisualizationWebSocketError`: production 사용처 0건 (직접 VTK 모드 전환으로 dormant)
- `ResultExplorerPanel`의 legacy summary 키 fallback (`timestep`/`temperature`/`wallTimeSeconds`)
- `CmsContentDto.updatedAt`: 명세 응답에 없는 필드

## 브라우저 전역 테스트에서 추가로 발견·수정한 항목 (2026-07-31)

로그인 → `/simulation2` 세션 복원 → Parameters/Results/Chat → 시각화 뷰어 → viewport matrix 순으로 실제 브라우저 검증 중 발견.

| # | 문제 | 수정 |
|---|------|------|
| B1 | **VTK 뷰어가 MPI 분할 결과를 전혀 렌더링하지 못함** — root PVTR 이 50개 `<Piece Source>` 를 선언하는데도 캔버스가 비고 "렌더링 가능한 VTR piece가 없습니다"만 표시. 원인은 `shouldPrefetchPiecesForEntry` 가 `total_piece_files > piece_files.length` 로 escalation 을 판단한 것. 계약상 두 값은 항상 같으므로(백엔드가 검증) `includePieces=true` 재요청이 영원히 발생하지 않는다 | root PVTR 본문의 `<Piece ... Source>` 선언 개수를 세어 수신한 piece 수와 비교하도록 변경. 회귀 테스트 추가 |
| B2 | Result Explorer 가 결과를 **선택하지 않은 상태**에서 "선택 가능한 결과가 없습니다 / 실패한 Task는 결과물이 생성되지 않습니다"라는 실패 암시 문구를 표시 — 바로 위 Task 표에 완료된 Result 가 있는데도 실패로 오해시킴 | `hasSelectableResults` 를 받아 "열람할 결과를 선택해주세요"와 실제 결과 부재를 구분 |
| B3 | Parameters 탭 Run 차단 사유가 sr-only 사본으로 한 번 더 존재해 스크린리더가 같은 문장을 두 번 읽음 | 보이는 문단에 `id` 를 주고 `aria-describedby` 가 그 문단을 참조하도록 통합, sr-only 사본 제거 |
| B4 | 워크벤치 상태 부제가 좁은 폭에서 잘리는데 `title` 이 없어 전체 문구(오류 메시지 포함)를 확인할 수 없음 | `title={workspaceSubtitle}` 추가 (제목 `h1` 과 동일한 처리) |

검증하고 결함이 아니라고 판단한 항목: 접근성 트리에서 Job status pill 이 비어 보이는 현상(Playwright 스냅샷 특성, DOM·시각 모두 정상), 리사이즈 핸들 14px(`(pointer: coarse)` 에서 `::after { inset: -15px 0 }` 로 44px 확보됨), Parameters 탭 상단 배너와 하단 sticky 바의 동일 문구(스크롤 영역과 고정 영역으로 역할이 달라 의도된 중복).

## 명세 문서 자체의 이슈 (백엔드 팀 전달 사항)

- `GET /jobs/{jobId}/events`: Request Query 절은 "없음"인데 구현 규칙(3010-3013)은 `sync` query를 규정 — 명세 내부 불일치
- `GET /feedback-forms`(6471-6479): REST 명세에 WebSocket subscribe JSON 예시가 잘못 섞여 있음
- chat session status의 enum 값 집합이 명세에 미열거
