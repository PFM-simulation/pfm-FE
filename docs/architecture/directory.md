# pfm-FE 디렉토리와 Route

## 실험 공동 게시판

- `app/experiment-board/page.tsx`: 로그인 보호와 게시판 조합.
- `components/pages/experiment-board/ExperimentBoardDialog.tsx`: PFM AI CHAT 안에서 기존 게시판을 여는 반응형 창과 포커스 복귀.
- `components/pages/experiment-board/ExperimentBoardPage.tsx`: 반응형 목록·상세·파라미터·화면 표시.
- `components/pages/experiment-board/useExperimentBoard.ts`: 진행률 갱신, 재시도, PNG URL 수명, 다운로드 권한 준비.
- `components/simulation/viewer/ExperimentSaveAction.tsx`: PC/모바일 공통 저장 대화상자.
- `components/simulation/workbench/state/useExperimentSave.ts`: 화면 고정, PNG 축소, 멱등 요청과 인증 세션 경계.
- `lib/api/experiments.ts`: 실험 저장 API DTO·전송 어댑터.
- `tests/ExperimentBoard.test.tsx`, `tests/browser/experiment-board.cjs`, `tests/fixtures/ExperimentBoardSurface.tsx`: 저장·게시판·인증 변경·모바일 브라우저 검증.

- `components/simulation/viewer/useVtkTimestepKeyboardNavigation.ts`: 활성 결과 뷰어의 좌우 방향키 이동을 담당하며 입력·모달·다른 조작 요소의 키보드 범위를 보존한다.

- `components/pages/lab-meeting/useLabMeetingUploadDrop.ts`: PC 외부 파일 드래그 상태, 단일 파일 드롭 검증, 영역 밖 드롭의 브라우저 이동 방지. 기존 workspace 업로드에 위임한다.
- `tests/LabMeetingExternalDrop.test.tsx`: PC 드롭 업로드, 실패·중복·폴더 전환 및 모바일 파일 선택 회귀 검증.

- `public/images/thumbnails/`, `lib/publicImageThumbnails.json`: 사이트 공통 WebP 파생 파일과 원본 식별 manifest.
- `lib/publicImageThumbnails.ts`: origin/asset별 이미지 후보 및 canvas texture 선택.
- `components/cms/usePublicImageThumbnail.ts`, `CmsImage.tsx`, `MotionCmsImage.tsx`: 반응형 이미지와 오류 복귀, 일반·motion 표시 경계.
- `components/cms/CmsHtml.tsx`, `lib/publicCmsHtmlImages.ts`: 읽기 전용 본문 이미지 변환; editor 저장 모델과 분리.
- `scripts/generate-public-image-thumbnails.mjs`: 공개 페이지·게시물·정적 참조의 이미지 생성 도구.
- `tests/browser/public-image-thumbnails.mjs`: PC·모바일 실제 Next 페이지 읽기 전용 이미지 검사.

- `public/images/home-papers/`: 홈 팝업·논문 카드용 해시 이름의 WebP 썸네일.
- `lib/homePaperThumbnails.ts`, `lib/homePaperThumbnails.json`: CMS origin/asset별 검증된 정적 파생 이미지 매핑.
- `components/public-site/useHomePaperThumbnail.ts`: 반응형 이미지 후보와 원본 복귀 상태.
- `scripts/generate-home-paper-thumbnails.mjs`: 공개 CMS 원본 조회·리사이즈·manifest 생성 개발 도구.

`lib/api/researchInputs.ts`, `researchEvidence.ts`는 분석 자료/검토 DTO와 인증 HTTP 경계다. `components/simulation/evidence/useResearchInputs.ts`, `useResearchEvidence.ts`는 세션·계정별 요청 수명을 소유하며 `ResearchInputReview.tsx`, `ResearchEvidenceEntry.tsx`, `researchInputCopy.ts`가 PC·모바일 표시를 담당한다. `tests/ResearchInputs*.test.tsx`와 `tests/browser/research-inputs.cjs`는 전송·정체성·취소·양 화면 사용을 검증한다.

- `lib/api/parameterEvidence.ts`: 파라미터 근거 DTO/receipt 검증과 인증된 읽기 adapter.
- `components/simulation/evidence/reviewedReferences.ts`, `useReviewedReferenceSelection.ts`, `ReviewedReferenceControl.tsx`: 명시적 자료 선택과 메시지·세션별 수명.
- `components/simulation/evidence/useParameterEvidence.ts`, `ParameterEvidencePanel.tsx`, `parameterEvidenceCopy.ts`: PC 패널·모바일 Sheet, 영어/한국어 표현과 인증/세션별 metadata 요청 수명. [동작 계약](parameter-evidence.md).
- `tests/ParameterEvidence*.test.tsx`, `tests/browser/parameter-evidence.cjs`: 출처/값 보존, HTTP·WS receipt, 선택 해제, PC·모바일 브라우저 검증.

- `components/simulation/viewer/localVtkXml.ts`, `localVtkImport.ts`: XML 격자·배열/참조 검증과 원본 multipart 경로 구성.
- `components/simulation/workbench/useResultImport.ts`, `lib/api/resultImports.ts`: 명시적 저장·인증 세대·동일 importId 재시도와 API DTO/transport.
- `tests/LocalVtkXml.test.tsx`, `ResultImport.test.tsx`, `StandaloneVtrContent.test.tsx`: 알려진 XML 수치·원본 경로·인증/재시도·독립 VTR와 업로드 terminal 상태 검증.

- `components/simulation/workbench/LocalVtkUploadView.tsx`, `useLocalVtkUpload.ts`: PC·모바일 로컬 VTK 탭의 파일/폴더·필드·프레임 UI와 취소·재생 상태.
- `components/simulation/viewer/localVtkFiles.ts`, `localVtkSeries.ts`, `localVtkDecode.worker.ts`, `LocalVtkScene.tsx`: catalog, Worker 해석, geometry/point/cell 배열 검증, vtk.js 표시·해제.
- `tests/LocalVtkFiles.test.tsx`, `tests/LocalVtkSeries.test.tsx`, `tests/LocalVtkUploadState.test.tsx`, `tests/WorkbenchVtkUploadTab.test.tsx`: geometry/배열/프레임/참조 및 취소·재생·PC/모바일 탭 검증.
- `components/pages/simulation/simulation2/mpiSlotCapacity.ts`, `manualMpiAllocationService.ts`: 수동 MPI에서 노드별 최소 2개 슬롯을 남기는 순수 용량 계산과 Job 제출 직전 CPU 사용량 adapter 재조회·검증.
- `components/pages/simulation/simulation2/PreRunReviewDialog.tsx`, `tests/PreRunMpiSlotCapacity.test.tsx`: Desktop/Mobile 수동 노드 배정 UI와 용량 계산·재조회 검증.

- `components/pages/simulation/simulation2/chatParameterReceipts.ts`: 완료된 채팅의 Simulation별 적용 영수증 선택과 영수증 이후 편집 draft의 보존 기준.
- `tests/browser/llm-parameter-reconciliation.cjs`: 로컬 빌드의 실제 Simulation2Page에서 HTTP/WS 경계만 대체하여 이벤트 순서·동일값 재적용·재접속·조회 응답의 editor 동기화를 검증.

- `app/lab-meeting/page.tsx`: 인증 경계와 Lab Meeting 화면 조립.
- `components/pages/lab-meeting/LabMeetingPage.tsx`: PC·모바일 폴더 탐색, 파일 목록·이동 대상, 파일 업로드·새 창 열기와 관리자 삭제 확인.
- `app/lab-meeting/preview/[fileId]/page.tsx`: 독립 발표 페이지의 파일 ID 전달과 인증 경계.
- `components/pages/lab-meeting/LabMeetingPreviewPage.tsx`: 독립 발표 화면·자동 숨김 헤더·전체 화면·닫기.
- `components/pages/lab-meeting/useLabMeetingPreview.ts`: 인증된 PDF 요청, 응답 검증, Blob URL 수명과 늦은 응답 폐기.
- `components/pages/lab-meeting/openLabMeetingPreviewWindow.ts`: 사용자 클릭에서 세션을 이어받는 새 창 생성, opener 분리와 차단 감지.
- `components/pages/lab-meeting/LabMeetingSlidePreview.tsx`: 인증된 PDF 미리보기를 화면에 맞춰 한 페이지씩 렌더링하고 페이지 이동을 제공.
- `components/pages/lab-meeting/useLabMeetingWorkspace.ts`: 폴더·파일 조회, 생성·업로드·다운로드·이동·삭제.
- `components/pages/lab-meeting/useLabMeetingFileDrag.ts`: 마우스·터치 파일 드래그와 폴더 드롭 판정·취소.
- `lib/api/labMeetings.ts`: PFM API의 폴더·파일 DTO와 인증된 HTTP/JSON/multipart/바이너리 adapter.
- `components/layout/Navigation.tsx`, `MobileNavigation.tsx`: 인증 여부와 관계없는 Lab 메뉴 표시.
- `tests/LabMeetingNavigation.test.tsx`: PC·모바일의 Lab 메뉴 진입 검증.
- `tests/LabMeetingDeletion.test.tsx`: 관리자 삭제 확인·비관리자 UI 경계와 새 창 생성·차단 검증.
- `tests/LabMeetingPreviewWindow.test.tsx`: 독립 미리보기 PDF 수명·계정 전환·응답 오류·발표 헤더 검증.
- `tests/LabMeetingSlidePreview.test.tsx`: 슬라이드 크기 맞춤, 단일 페이지 표시와 페이지 이동 검증.

`components/pages/simulation/feedback/useFeedbackBoard.ts`는 접근 가능한 전체 form과
각 form의 글 조회·통합 이슈 페이지·오류 상태를 소유한다. `feedbackIssueService.ts`는
원래 form ID와 글을 묶어 정렬한다. `FeedbackBoardPage.tsx`는 PC·모바일의 공통
Open/Closed 이슈 목록과 상세를 표현한다. `useFeedbackIssueNavigation.ts`는 상세 진입의
브라우저 방문 기록과 뒤로가기·목록 복귀 시 선택 상태를 소유한다. `useFeedbackBoardManager.ts`와
`FeedbackBoardManager.tsx`는 남아 있으나 통합 화면에서는 사용하지 않는다. 이전
폴더 계약의 adapter `lib/api/feedbackFolders.ts`도 이 화면에서는 사용하지 않는다.

- `components/simulation/viewer/visualizationRefresh.ts`: Result별 수동 갱신 알림과 중복 클릭 병합.
  기존 준비 hook은 필드 목록을 갱신하고, pane별 timestep hook은 완전한 목록을 재조회한다.

`components/pages/simulation/simulation2/useJobRefreshFeedback.ts`는 Job HTTP 갱신의 마지막 성공
시각·오류·cooldown·자동 복구 예산·취소를 소유한다. `useJobMonitorSession.ts`가 기존 WS/token/
terminal 수렴에 이를 연결하고 `components/simulation/workbench/JobRefreshNotice.tsx`는 PC·모바일
공통 상태 안내와 재시도 의도를 표현한다. 시각화 deadline과 resource별 Retry-After 대기는 기존
`lib/api/visualizationContentRetry.ts`가 담당하며 manifest/chunk와 cache 소비자에 연결한다.

CSV 간격은 `downloads/downloadTypes.ts`가 범위·capability·label 선택·파일명 suffix·빌드
플래그를 소유한다. `useSidebarDownload.ts`는 입력 수명과 검증·형식별 선택 수를,
`SidebarDownloadDialog.tsx`와 CSS module은 PC·모바일 표현을 담당한다. `downloadSelection.ts`는
Blob/stream의 source별 범위를 구성한다. Integrated와 VTK source가 간격을 실제 요청·계산에
적용하며 비CSV source는 이를 제외한다. 공개 camelCase query와 Blob/stream 공통 계약 검증은
`lib/api/integratedData.ts`에 둔다.

`components/simulation/workbench/FloatingChatPopup.module.css`는 플로팅 휴지통의 하단 배경, 원형 표면, 드롭 활성 피드백과 reduced-motion 처리를 소유한다.

`components/simulation/workbench/useFloatingChatDrag.ts`는 PC·모바일 플로팅 버튼 드래그, 휴지통 충돌 판정, 취소 처리와 페이지 수명의 숨김 상태를 소유한다. `FloatingChatPopup.tsx`는 휴지통과 버튼을 표시한다. `tests/FloatingChatDismiss.test.tsx`와 `tests/WorkbenchRunVisibility.test.tsx`는 드롭/취소 및 실행 상태별 버튼 노출을 검증한다.

## 문서 목적

현재 저장소의 실제 디렉토리, 주요 파일, 소유 계층과 route wiring을 기록한다. 이 프로젝트는 `src/`를 사용하지 않고 저장소 루트의 `app/`, `components/`, `hooks/`, `lib/`를 `@/*` alias로 참조한다.

## 루트 구조

`components/pages/admin/AdminParameterProfile.tsx`는 관리자 조성·현재 설정·제출/최종 snapshot의 Markdown 표현을 담당한다. `adminParameterProfileDocument.ts`는 값을 변경하지 않는 문서 변환과 label 사전 재사용을 담당한다. `tests/AdminParameterProfile.test.tsx`는 literal/빈 값/중첩 legacy 값과 Markdown 특수문자를 검증한다. 관리자 Job TXT는 기존 `JobInputPreview`를 재사용한다.

`components/pages/admin/AdminResultVisualization.tsx`와 `AdminResultVisualization.module.css`는 관리자 Result의 공용 실행 탭 viewer 연결 및 외부 도구 panel 배치를 담당한다. `tests/fixtures/AdminVisualizationSurface.tsx`와 `tests/browser/admin-visualization.cjs`는 실제 상세 dialog·Result panel·VTK/WebGL을 설치된 Google Chrome에서 구동하여 canvas 크기, 렌더 픽셀, timestep 전환, 도구 panel 스크롤, fullscreen 및 tab 재진입을 검증한다. 원격 API는 로컬 fixture로 대체한다.

`components/simulation/viewer/visualizationFields.ts`는 Result 상태와 무관한 최신 시각화 후보·Job별 Result 선택, 상세 필드 추출 및 빈 요약의 `/fields` 보완 조회를 담당한다. `tests/FailedResultVisualization.test.tsx`는 실패 결과 선택, Job 격리, 필드 카탈로그 보완 조회·실패 전파, 관리자 viewer 진입과 출력 없는 상태를 검증한다.

`docs/api/upstream-sync-20260917.md`는 서버 dev 문서의 고정 revision, 계약 대조와 FE 미반영 항목을 기록한다.
`docs/api/feedback-forms.md`는 최신 피드백 서버 계약과 기존 FE adapter/UI의 이관 필요 범위를 기록한다.

`docs/architecture/ui-settings.md`는 시뮬레이션 설정별 목적·적용 범위·비적용 대상과 점검 결과를 기록한다.
`tests/UIPreferenceAudit.test.tsx`는 설정 초기화/가져오기 우선순위와 툴팁 동작을 검증한다.
`tests/fixtures/UIPreferenceBrowserSurface.tsx`와 `tests/browser/ui-preferences.cjs`는 실제 UI 컴포넌트와 CSS로 데스크톱·모바일 설정 반영 및 공개 페이지 격리를 검증한다.

`docs/architecture/responsive-ui.md`는 UI 구조 조사, viewport/density 정책과 검증 한계를 기록한다.
`components/simulation/workbench/preferences/responsiveLayout.ts`는 기존 mobile query와 compact 분류를 통합한다.
`hooks/useAnchoredPanelPosition.ts`는 가시 viewport와 anchor에 맞춘 경량 popup 위치를 계산한다.
`components/simulation/workbench/JobVisualizationPreview.tsx`는 PC Job 행의 hover와 sidebar 밖 preview portal을 소유하고, 저장된 마지막 시각화 PNG와 historical input의 실제 구조화 파라미터를 함께 표시한다. `useJobVisualizationPreview.ts`는 이미지 조회를, `useJobParameterPreview.ts`는 `/input-payload` 조회·DTO→view model 변환·취소·stale completion 차단을 담당한다.
`components/simulation/viewer/VtkPlaybackDialog.module.css`는 재생 모달의 가변 controls/canvas 레이아웃을 소유한다.
`tests/ResponsiveLayout.test.tsx`는 density/클릭 영역/legend 공간을 검증한다.
`tests/fixtures/ResponsiveWorkbenchSurface.tsx`와 `tests/browser/responsive-workbench.cjs`는 실제 VTK·분석 Worker·작업면을 11개 viewport에서 검증한다. 인증/원격 데이터는 로컬 fixture로 대체하며 production route를 추가하지 않는다.

`components/pages/simulation/simulation2/AssistantPendingText.tsx`와 `useAssistantPendingAnimation.ts`는 공통 채팅 대기 문구·점 순환과 lifecycle 정리를 분리한다. `tests/AssistantPendingText.test.tsx`는 타이밍·중복 방지·cleanup·StrictMode·언어·접근성을 검증한다. 브라우저 runner의 `pending` 그룹은 실제 점 영역 너비, 문구 줄바꿈, fade/reduced-motion, 대기 종료·재시작을 검사한다.

`components/layout/Header.module.css`는 홍보 페이지 desktop Header의 대칭 3열 grid를 소유한다.
`Navigation.tsx`는 메뉴 항목만 표시하고 언어 전환은 `Header.tsx`의 우측 action 영역에서 제공한다.

`components/layout/Footer.module.css`는 모바일 홍보 풋터의 소개/로고 배치, 2열 바로가기,
연락처·주소 구분과 줄바꿈을 소유한다. `Footer.tsx`는 기존 문구와 링크를 그대로 조립한다.

`components/public-site/PublicPageTransition.tsx`는 main의 공개 경로 진입 효과를 소유한다.
`components/public-site/ScrollAnimation.tsx`는 기존 section의 최초 viewport 진입 효과와 fallback을 제공한다.
`components/layout/Navigation.module.css`, `MobileNavigation.module.css`, `ScrollToTopButton.module.css`는
각 메뉴·버튼의 등장/퇴장 전환을 소유한다. 상세 위치·시간·접근성 계약은
`docs/architecture/public-motion.md`, 회귀 검사는 `tests/PublicSiteMotion.test.tsx`에 유지한다.

| Path | Type | 책임 | Owner/계층 | 중요 의존성 및 주의 |
| --- | --- | --- | --- | --- |
| `app/` | directory | Next.js App Router page, layout, route handler | Presentation/HTTP | route는 화면 조립 또는 transport만 담당 |
| `components/` | directory | 공통 UI와 기능별 화면/컴포넌트 | Presentation/Feature | PFM 호출은 `lib/api/*` 사용 |
| `hooks/` | directory | 횡단 UI hook과 query orchestration | Application/UI | auth, health, node monitoring 등 |
| `lib/` | directory | API adapter, auth, permission, utility, server adapter | Application/Infrastructure | UI JSX를 두지 않음 |
| `api/` | directory | Vercel Node/Python Functions | Server/HTTP | `chat.js`, `phase_calculator.py` |
| `phase-calculator/` | directory | standalone PyCalphad 계산기 | Python domain/infrastructure | Next build와 별도 Python dependency |
| `public/` | directory | image, texture, video, manifest 등 정적 asset | Static asset | 사용자 업로드 저장소가 아님 |
| `docs/` | directory | 현재 프로젝트 명세 | Documentation | 구현과 함께 갱신 |
| `.codex/ai_rule_developer/` | directory | 저장소 작업 규칙 | Governance | 프로젝트 명세가 아님 |
| `.codex/ref_docs/` | directory | 외부/사용자 참고자료 | Reference | 생성 문서의 저장 위치가 아님 |
| `.claude/` | directory | Claude Code의 비-런타임 작업 설정 | Tooling | 프로젝트 계약은 루트 `docs/`가 소유 |
| `.next/`, `node_modules/` | generated | build/cache/dependency | Generated | 직접 편집하거나 문서 계약으로 취급하지 않음 |

## App Router

### 공통 파일

| Path | 책임 |
| --- | --- |
| `app/layout.tsx` | metadata, font, route-aware Header/Footer, PublicPageTransition main, provider shell, Vercel Analytics; 로그인과 정확한 `/simulation2`에서는 site chrome 제외 |
| `app/providers.tsx` | TanStack Query, language, toast와 전역 우측 하단 오류 모달 provider 조립 |
| `app/globals.css` | global token과 base style |
| `app/loading.tsx` | 전역 loading UI |
| `app/error.tsx` | 전역 client error boundary UI |
| `app/not-found.tsx` | 404 UI |

### 화면 route

| URL | Page/component | 접근 경계 | 역할 |
| --- | --- | --- | --- |
| `/` | `HomePage` | public | 홈/CMS 콘텐츠 |
| `/introduction` | `IntroductionPage` | public | 연구실 소개 |
| `/people/professor` | `ProfessorPage` | public | 교수 소개 |
| `/people/emeritus` | `EmeritusPage` | public | 명예교수 목록 |
| `/people/members` | `MembersPage` | public | 구성원 목록 |
| `/people/alumni` | `AlumniPage` | public | 졸업생 목록 |
| `/publications` | `PublicationsPage` | public | 연구 성과 |
| `/research/pfm` | `RealScalePfmResearchPage` | public | PFM 연구 소개 |
| `/research/films` | `ThinFilmsPage` | public | 박막 연구 소개 |
| `/research/biodegradable` | `BiodegradableAlloysPage` | public | 생분해성 합금 연구 소개 |
| `/contact` | `ContactPage` | public | EmailJS 문의 폼 |
| `/board/news` | `NoticeBoardPage` | public | 공지 목록 |
| `/board/news/{id}` | `NoticeDetailPage` | public | 공지 상세 |
| `/board/news/{id}/edit` | `CmsAdminRouteGuard` + `EditNoticePage` | admin UI guard | 공지 편집 |
| `/board/gallery` | `GalleryBoardPage` | public | 갤러리 목록 |
| `/board/gallery/{id}` | `GalleryDetailPage` | public | 갤러리 상세 |
| `/board/gallery/{id}/edit` | `CmsAdminRouteGuard` + `EditGalleryPage` | admin UI guard | 갤러리 편집 |
| `/pfm_chat/login` | `RedirectIfAuthenticated` + `LoginPage` | public | 로그인/계정 신청/이메일 인증/비밀번호 재설정 |
| `/forgot-password` | redirect | public | `/pfm_chat/login`으로 이동 |
| `/reset-password` | redirect | public | `/pfm_chat/login`으로 이동 |
| `/simulation2` | `ProtectedPfmRoute` + `ChatSessionEntryGate` + `Simulation2Page` | verified account | site Header/Footer 없는 full-viewport PFM workbench, 내부 logout action |
| `/simulation2/experiments` | `ProtectedPfmRoute` + `ExperimentDashboardPage` | verified account | 실험 검색/대시보드 |
| `/simulation2/feedback-sheet` | `ProtectedPfmRoute` + `FeedbackBoardPage` | verified kmu_cmsl/admin | 연구자 게시판 (기존 URL 유지) |
| `/viewer` | dynamic `VtiViewerPage` | public route | 독립 VTI viewer |
| `/cmsl20043` | `AdminPage3` | active admin | 통합 관리자 UI |
| `/cmsl2004` | redirect | admin target | `/cmsl20043?tab=cms-posts`로 이동 |
| `/cmsl20042` | redirect | admin target | `/cmsl20043?tab=cms-content`로 이동 |

### 프런트엔드 소유 HTTP route

| Path | Handler | 역할 |
| --- | --- | --- |
| `app/api/v1/[...path]/route.ts` | GET/HEAD/POST/PATCH/PUT/DELETE | same-origin PFM REST proxy |
| `app/api/health/route.ts` | GET | Lab health proxy |
| `app/api/phase-calculator/config/route.ts` | GET | 계산기 정적 capability/config |
| `app/api/phase-calculator/possible-phases/route.ts` | POST | Node/Python 가능한 상 계산 조정 |
| `api/chat.js` | POST | Gemini 레거시 simulation assistant |
| `api/phase_calculator.py` | POST | Vercel Python 가능한 상 계산 adapter |

전체 계약은 [endpoint index](../api/endpoints.md)와 [API 명세](../api/specification.md)에 있다.

## Components

| Path | 주요 책임 | 대표 파일 |
| --- | --- | --- |
| `components/ui/` | 도메인 독립 UI primitive | `button.tsx`, `dialog.tsx`, `table.tsx`, `tiptap-editor.tsx` |
| `components/layout/` | 사이트 shell/navigation | `Header.tsx`, `Navigation.tsx`, `Footer.tsx` |
| `components/common/` | 횡단 오류 표시와 도메인 독립 mobile disclosure 표현 | `ApiErrorNotice.tsx`, `ApiErrorDetailsPanel.tsx`, `ErrorModal.tsx`, `MobileExpandableListItem.tsx` |
| `components/common/ErrorModal.tsx` | destructive 오류의 전역 우측 하단 modal viewport·중복 제거·닫기 수명 |
| `components/ui/alert.tsx` | 인라인 info/warning Alert와 destructive 오류를 공통 `ErrorModal` 경계로 전달하는 UI primitive |
| `components/providers/` | 전역 provider | `LanguageProvider.tsx` |
| `components/public-site/` | 공개 페이지 재사용 표현과 People category mapping | carousel, slider, `MemberDetailModal.tsx`, `peopleCategories.ts`, animation |
| `components/cms/` | CMS asset 표현 | `CmsImage.tsx` |
| `components/pages/public/` | 공개 route 화면, Home 연구 카드와 교수 profile 표현, 경력을 제외하는 명예교수 wrapper | Home, `HomePublicationPopup.tsx`, `HomePublicationPopup.module.css`, `useHomePublicationPopup.ts`, `useResearchPopupDrag.ts`, `homePublicationPopupStorage.ts`, People, `ProfessorProfile.tsx`, `EmeritusProfessorProfile.tsx`, Research, Contact |
| `components/pages/board/` | CMS board 목록/상세/편집과 guard | Notice, Gallery, `CmsAdminRouteGuard.tsx` |
| `components/pages/cms/` | CMS page/record/asset 편집기, browser PDF 첫 페이지 변환을 사용하는 논문 팝업 편집기와 asset 삭제 lifecycle | edit forms, `EditPopupPage.tsx`, `FacultyProfileEditor.tsx`, `EmeritusFacultyProfileEditor.tsx`, `EditEmeritusProfessorPage.tsx`, asset picker/browser, `useCmsAssetDelete.ts` |
| `components/pages/auth/` | PFM 로그인 화면과 이메일 인증 lifecycle | `LoginPage.tsx`, `useEmailVerificationFlow.ts` |
| `components/pages/admin/` | 통합 admin page와 panel, mobile top-level icon navigation, 논문 팝업 관리, resource mutation lifecycle | `AdminPage3.tsx`, `AdminMobileTabNavigation.tsx`, `AdminMobileListItem.tsx`, `AdminPublicationPopupsPanel.tsx`, Result metadata/direct VTK panel, URL state, `useAdminInputPreview.ts`, `useAdminSimulationEvents.ts`, `useAdminResultMaterializationRecovery.ts`, `useCmsRecordDelete.ts` |
| `components/node-monitoring/` | Lab node 상태 표현 | monitoring panel/query panel |
| `components/pages/simulation/` | simulation route-level 화면과 workbench feature 상태 조정 | `Simulation2Page.tsx`, `simulation2/chatMessageState.ts`, `simulation2/useChatMessageOperations.ts`, `simulation2/useHistoricalJobInputSelection.ts`, experiment dashboard data hook, feedback |
| `components/simulation/` | simulation 기능이 공유하는 표시 경계 | `InputFileCodeViewer.tsx`, `InputFileSyntaxHighlight.tsx` |
| `components/simulation/sessions/` | chat/simulation 목록, 단일·다중 session 삭제 application/UI 경계와 persisted draft | session/list hooks, `SessionDeletionTypeSelector.tsx`, `BulkSessionDeleteDialog.tsx`, `useBulkChatSessionDeletion.ts`, Zustand stores |
| `components/simulation/workbench/` | 3-column workbench shell/context | layout, sidebar, tabs, context panels, `ContextPanelSection.tsx`, `ContextInformationDisclosure.tsx`, `InputFilePreviewDialog.tsx`, `InputFileCopyButton.tsx`, `VisualizationResultSelector.tsx`, `WorkbenchBottomPanel.tsx`, Job 로그 target selector/console/section hook/tab-memory cache, workbench disclosure와 browser-local shortcut/cache 설정 storage/hook |
| `components/simulation/results/` | 결과 목록/탐색 orchestration | result explorer와 Result query hook. 실행 Job의 입력 원문 미리보기는 `workbench/`가 소유 |
| `components/simulation/viewer/` | VTK 데이터/cache/render/control, desktop 이중 timeline·timestep 재생과 browser GPU capability | `VtkResultViewer.tsx`, `vtkWebGpuUnlitMapper.ts`, `VtkTimestepTimeline.tsx`, `useVtkPhysicalTimeCatalog.ts`, `VtkPlaybackDialog.tsx`, `useVtkPlaybackBuffer.ts`, `vtkPlayback.ts`, cache/data source, rendering preference/capability, analysis |
| `components/reactbits/` | 시각 효과 component | blur, gradient, tilt, background effects |

컴포넌트의 props와 소유 경계는 [컴포넌트 문서](component.md)를 따른다.

## Hooks와 상태 저장소

`components/simulation/sessions/chatMarkdownUrls.ts`는 공유 채팅 Markdown의 제한된 PNG data URL과
기본 링크 scheme 정책을 소유하는 순수 표시 helper다. 외부 호출이나 영속 상태를 만들지 않는다.

| Path | 책임 |
| --- | --- |
| `components/simulation/viewer/useElectricPotentialConversion.ts` | 전위 전환의 캐시 확인 전 잠금, 로딩, 작업 식별, 오류·취소 lifecycle; ElectricPotentialPanel의 비동기 로직 분리 |
| `hooks/useCmsAdminUser.ts` | CMS edit route의 admin 확인 |
| `hooks/useLabHealthCheck.ts` | `/api/health` mutation state |
| `hooks/useNodeMonitoringQueries.ts` | node count/CPU HTTP bootstrap·수동 refresh와 node event WebSocket의 TanStack Query cache 반영 |
| `hooks/use-mobile.ts` | responsive breakpoint |
| `hooks/use-prefers-reduced-motion.ts` | motion preference |
| `components/simulation/sessions/usePfmDraftStore.ts` | session-scoped chat/file/uncertain Job-create draft |
| `components/simulation/sessions/usePfmParameterDraftStore.ts` | local persisted manual parameter draft |
| `components/simulation/sessions/useBulkChatSessionDeletion.ts` | modal 전용 session pagination과 확인된 단건 DELETE의 순차 조합, 부분 성공 result |
| `components/pages/simulation/simulation2/useJobMonitorSession.ts` | generation-scoped Job status/output WebSocket, event-driven HTTP snapshot과 terminal convergence lifecycle |
| `components/pages/simulation/simulation2/useHistoricalJobInputSelection.ts` | dialog open generation에 귀속된 과거 Job 목록·미리보기·import lifecycle |
| `components/pages/simulation/simulation2/useWorkspaceJobNavigation.ts` | workspace Job 선택을 session 복원 후 실행 Job selector에 전달하고 현재 열어 둔 Job의 scoped highlight identity를 유지 |
| `components/pages/simulation/simulation2/ParameterListFieldEditor.tsx` | API canonical row만 사용하는 반복 parameter의 개별 입력 증감 및 ON/OFF checkbox UI |
| `components/pages/simulation/simulation2/ParameterReviewButton.tsx` | 서버가 검토 대상으로 표시한 canonical parameter의 검토 완료 체크 action과 pending 표시 |
| `components/pages/simulation/simulation2/parameterDiagnostics.ts` | 저장된 진단을 전체 항목/설정값 개수와 추가 입력·검토·수정 그룹으로 분리하는 순수 view-model adapter와 확인 대상 판정 |
| `components/pages/simulation/simulation2/ParameterDiagnosticsSummary.tsx` | 파라미터 상태·필요한 조치·출처·설명을 표시하는 공통 Desktop/Mobile presentation |
| `components/pages/simulation/simulation2/parameterFormLayout.ts` | parameter 관계 section과 값 성격별 compact field size를 파생하는 표현 metadata |
| `components/pages/simulation/simulation2/parameterVisibility.ts` | 확인된 toggle runtime 계약과 controller 관계에 따른 parameter field 표시 여부 파생 |
| `components/pages/simulation/experiments/useExperimentDashboardData.ts` | Experiment 목록과 detail/Job/Feedback enrichment query 조립 |
| `components/pages/simulation/experiments/useExperimentSimulationEvents.ts` | 현재 page의 Job 미확인·active Simulation WebSocket 구독 집합과 연결 오류/cleanup lifecycle |
| `components/pages/admin/useAdminSimulationEvents.ts` | 선택 Simulation event WebSocket snapshot을 Admin Query cache에 투영하고 수동·visible/focus HTTP refresh와 Job event/Result readiness 보강을 소유 |
| `components/pages/admin/useAdminResultMaterializationRecovery.ts` | terminal Job의 Result 생성과 ordered convergence를 await 기반 backoff로 수행하고 selection 변경 시 abort하는 bounded async recovery |
| `components/simulation/workbench/useJobLog.ts` | exact section/count/cursor REST bootstrap/recovery와 Job log WebSocket을 조합하고 최신 catch-up·과거 추가 로드, backlog drain과 오류 상태를 분리 |
| `components/simulation/workbench/JobInputPreview.tsx` | Desktop/Mobile 실행 sidebar의 독립 Job 입력 원문 section과 코드 뷰어·전체 화면 미리보기 조립 |
| `components/simulation/workbench/useJobInputPreview.ts` | 공유 Job 입력 조회 상태 구독과 원문 다운로드 |
| `components/simulation/workbench/jobInputPreviewRequest.ts` | 준비 metadata·제출 시도·단일 입력 조회와 재조회 예산·취소·오류 분류를 조정하는 기능 서비스 |
| `components/simulation/workbench/jobLogSnapshotService.ts` | count-stable 최신 후보 확인, 마지막 표시 index부터 응답 단위로 전진하는 section gap catch-up과 실패 격리된 50줄 과거 보강 |
| `components/simulation/workbench/jobLogMemoryCache.ts` | stable `section_id`별 본문/cursor/revision, 0부터 최신 방향으로 증가하는 section index와 ready/empty snapshot 상태를 Job UUID별 탭 memory `Map`으로 보존하고 append 및 과거→최신 view model 조립 |
| `components/simulation/workbench/workbenchPreferencesStorage.ts` | 우측 context sidebar, 우측 section과 Job log panel의 open 여부를 저장하는 versioned browser `localStorage` adapter. 좌측 Workspace overlay는 저장하지 않음 |
| `components/simulation/workbench/workbenchSettingsStorage.ts` | version 8 browser-local UI/shortcut/기존 VTK 설정 검증·저장, version 1~7 migration |
| `components/simulation/workbench/useWorkbenchSettings.ts` | 전역 Provider의 단일 설정 snapshot과 UI/shortcut/기존 VTK action, storage event 동기화 |
| `components/simulation/workbench/workbenchLayoutStorage.ts` | 마지막 사용 패널 크기의 allowlist·범위 검증과 browser-local 저장 |
| `components/simulation/workbench/usePersistentWorkbenchSize.ts` | 크기 복원과 명시적 사용자 변경 저장; viewport clamp와 저장 의도 분리 |
| `components/simulation/workbench/workbenchShortcuts.ts` | 탭·창·분석 도구 단축키 catalog, 기본값, 충돌 없는 migration과 physical key 해석 |
| `components/simulation/workbench/useWorkbenchKeyboardShortcuts.ts` | 입력·조합·메뉴·modal을 제외하고 활성 owner의 탭·창·분석 도구 shortcut을 실행하는 listener |
| `components/simulation/workbench/WorkbenchSettingsDialog.tsx` | IDE의 2-pane 설정 Modal·Mobile 설정 page 진입점 |
| `components/simulation/workbench/WorkbenchHelpMenu.tsx` | Desktop 설명·튜토리얼 dropdown과 Mobile 설명 전용 진입점 |
| `components/simulation/workbench/workbenchTutorialPromptStorage.ts` | Desktop Workbench 최초 진입 튜토리얼 안내의 `pending|handled` 상태를 저장하는 version 1 browser `localStorage` adapter |
| `components/simulation/workbench/floatingChatFirstUseStorage.ts` | Results 최초 진입의 플로팅 채팅 안내를 실제 버튼 클릭 전 `pending`, 클릭 뒤 `handled`로 저장하는 version 1 browser `localStorage` adapter |
| `components/simulation/workbench/FloatingChatFirstUseSpotlight.tsx` | 실제 플로팅 채팅 버튼 위치를 추적해 버튼만 입력 가능한 viewport spotlight와 안내문을 표시하는 일회성 온보딩 presentation |
| `components/simulation/workbench/FloatingChatPopup.tsx` | 이동 가능한 채팅 trigger와 크기 조절 handle을 포함한 비모달 채팅창을 document/fullscreen portal에 표시 |
| `components/simulation/workbench/WorkbenchRunControls.tsx`, `WorkbenchRunControls.module.css` | page의 실행·중단 상태/callback을 표시하고 현재 실행 Job의 일시중지·재개 제어를 중단 버튼 왼쪽에 배치하며 mobile 로그·실행 control을 한 줄로 조립 |
| `components/pages/simulation/simulation2/ChatPanel.module.css` | mobile 중복 header 제거와 compact message/composer 치수 |
| `components/simulation/viewer/VtkViewerToolbar.module.css` | mobile viewer 주변 여백과 icon action 크기 |
| `components/simulation/workbench/useFloatingChatResize.ts` | 플로팅 채팅창의 선호 크기, viewport/trigger 기반 배치, pointer capture와 keyboard resize를 담당하는 UI hook |
| `components/simulation/workbench/MobileWorkbenchToolbarMenu.tsx` | Mobile top bar 보조 action을 기존 node 그대로 표시하는 More bottom sheet |
| `components/simulation/workbench/useMobileWorkbenchPresentation.ts` | workbench phone portrait·낮은 landscape 공통 media query hook |
| `components/simulation/workbench/useAdminRunningNodesPreview.ts` | PC 관리자 시각화 정보 hover/focus에서 현재 Simulation의 실행 노드 조회·취소·오류 상태를 소유하는 hook |
| `components/common/TextCopyButton.tsx` | Clipboard API와 textarea fallback, 성공·실패 live feedback을 공통으로 제공하는 exact-text 복사 Presentation 컴포넌트 |
| `components/pages/simulation/simulation2/ParameterSectionSelector.tsx` | Desktop parameter rail과 동일 section state를 사용하는 Mobile bottom sheet selector |
| `components/pages/simulation/simulation2/ParameterProfilePanel.tsx` | 기본 Profile section에서 현재 Markdown 요약과 저장된 AA_Input 미리보기를 전환하며 동일 원문 복사 action을 제공하는 tab panel |
| `components/simulation/workbench/InputFilePreview.tsx` | 프로필 내부 AA_Input 표시, 로딩·오류·저장 안내와 전체보기·복사·다운로드 action |
| `components/simulation/workbench/RunProgressSection.tsx` | 실행 탭 우측 sidebar의 상태·최근 event·오류·식별자 표시. 기존 ChatContextPanel에서 진행과정 표현 책임만 분리 |
| `tests/ParameterProfilePreview.test.tsx` | 프로필 기본 선택·형식 전환·오래된 AA_Input 비노출·실행 context 상태 유지 검증 |
| `components/pages/simulation/simulation2/parameterProfile.ts` | 초안·기본값에서 물리 조건 요약을 만들고 한영 복사용 Markdown으로 변환하는 순수 formatter |
| `components/pages/simulation/simulation2/physicalProfileSummary.ts` | 물리 조건의 명시적 identity 선별, 원소/상별 묶음과 한영 라벨 |
| `components/simulation/viewer/VtkOptimizationSettingsPanel.tsx` | 환경설정의 시각화 설정을 바로 여는 툴바 버튼 |
| `components/simulation/viewer/VtkOptimizationSettingsFields.tsx` | 렌더링·캐시 7개 설정의 공통 입력과 capability 제약 |
| `components/simulation/viewer/vtkScalarBarLayout.ts` | 읽기 전용 VTK 메서드를 변경하지 않는 컬러바 제목 레이아웃 |
| `components/simulation/workbench/preferences/VisualizationSettings.tsx` | 시각화 설정과 기존 영구 설정 controller 연결 |
| `components/simulation/workbench/WorkbenchHelpDescriptionDialog.tsx` | 실제 상태를 변경하지 않는 PFM 기능 설명 modal |
| `components/simulation/workbench/WorkbenchTutorialDialog.tsx` | production Workbench presentation 위에서 진행하는 mock LLM·파라미터·실행·시각화·분석 연습 상태와 상세 안내; overlay/spotlight만 같은 이름의 CSS Module이 소유 |
| `components/simulation/workbench/WorkbenchTutorialMockSurface.tsx` | production layout/tab/chat/parameter/viewer/context/log component를 실제 화면과 같은 구조로 조립하고 영속화 없는 mock data·callback을 주입하는 튜토리얼 surface |
| `components/simulation/workbench/workbenchTutorialSteps.ts` | 튜토리얼 target 순서와 단계별 본문·상세 설명 translation key 명세 |
| `components/simulation/workbench/WorkbenchTutorialSpotlight.tsx` | 반응형 target 실측, viewport clamp, 네 방향 dim layer와 안내 카드 배치 계산 |
| `components/simulation/workbench/usePersistentWorkbenchDisclosure.ts` | stable key별 workbench disclosure preference hydration과 변경 반영 |
| `components/simulation/results/useResultExplorerData.ts` | Result detail 조회와 Result owning Job의 실제 input preview lifecycle |
| `components/simulation/viewer/useVtkTimestepCache.ts` | current 이후 timestep forward window, active Result output event 기반 metadata refresh, 설정된 다음/이전/교차 우선순위의 전체 catalog background prefetch, 완료 timestep progress와 memory state |
| `components/simulation/viewer/useVtkPhysicalTimeCatalog.ts` | Desktop 물리시간 timeline을 위해 기존 timestep content manifest의 `physical_time`만 병렬 수집하는 feature hook |
| `components/simulation/viewer/VtkTimestepTimeline.tsx` | 동일 폭의 timestep-index/실제 물리시간 slider와 대량 눈금을 canvas로 표시하고 한 current timestep으로 동기화하는 Desktop control |
| `components/simulation/viewer/VtkProbeCursorPreview.tsx` | Desktop Probe 활성 시 포인터를 따라다니며 최근접 point 좌표와 활성 scalar 값을 표시하는 비차단 hover overlay |
| `components/simulation/viewer/VtkToolHelpPreview.tsx` | 분석 도구 도움말을 Dialog 없이 icon hover와 keyboard/touch focus에 표시하는 anchored preview |
| `components/simulation/viewer/AnalysisChartFrame.tsx` | 모든 분석 그래프의 확대 Dialog·PNG action·진행/실패 표시를 공유하는 Desktop/Mobile presentation |
| `components/simulation/viewer/analysisChartPng.ts` | SVG computed style·축 설명·범례를 독립 이미지로 변환하는 브라우저 PNG export adapter |
| `components/simulation/viewer/analysis/` | 독립 분석 모델/registry, 검색·카드 UI, Worker 계산, 격자/등치면 분석, actor lifecycle과 CSV/JSON; [상세](analysis-workspace.md) |
| `components/simulation/viewer/useVtkAnalysisTimestepContent.ts` | 시간 분석 범위의 선택 sample을 shared cache의 demand 우선순위로 순차 읽는 lifecycle |
| `components/simulation/viewer/VtkRequestCache.tsx` | current 요청 우선, 최대 동시 2개·대기 4개 shared content priority queue, 고정 memory byte-LRU, IndexedDB 상한 전달과 Result scope 변경 시 선택적 memory/persistent clear 조정 |
| `components/simulation/viewer/VtkIndexedDbCache.ts` | 사용자 상한과 browser 가용 quota 중 작은 범위에 persistent VTK payload를 identity로 저장하고 기존 gzip-json 읽기, access-ordered byte-LRU eviction과 직렬 상한 축소/전체 clear 수행 |
| `components/simulation/viewer/vtkRenderingPreferences.ts` | renderer preference, 구조 보존 geometry point budget, framebuffer 해상도 enum과 backend fallback 결정 |
| `components/simulation/viewer/vtkWebGpuUnlitMapper.ts` | vtk.js WebGPU가 `lighting=false` actor에 생성하는 surface normal을 pipeline 생성 전에 제거해 광원 비의존 scalar 색상을 보장하는 전용 rendering adapter |
| `components/simulation/viewer/vtkLookupTable.ts` | scene의 color transfer function identity를 유지하며 Range·컬러맵 변경을 적용해 컬러바 mapper의 삭제된 객체 참조를 방지하는 전용 rendering adapter |
| `components/simulation/viewer/vtkRenderingCapabilities.ts` | secure context, WebGL context와 WebGPU adapter/device의 실제 browser capability 감지 |
| `components/simulation/viewer/useVtkRenderingCapabilities.ts` | page 수명 동안 공유하는 비동기 graphics capability React 상태 |

## API와 Infrastructure modules

- `lib/publicResearchLinks.ts`: Home 연구 카드와 Introduction의 canvas·모바일·directory 링크가 함께 사용하는 경로 보정. legacy `/research/casting`을 `/research/pfm`으로 변환하고 query/hash를 보존한다. `next.config.ts`는 이전 주소로 직접 접근해도 308 redirect로 같은 페이지에 연결한다. CMS page key `research-casting`은 변경하지 않는다.

| Path | 소유 계약 |
| --- | --- |
| `lib/apiClient.ts` | base URL, auth fetch, refresh, common errors/retry |
| `lib/api/websocket.ts` | direct PFM `ws:`/`wss:` URL, access-token query, reconnect/auth-loss/cleanup transport |
| `lib/api/resourceEvents.ts` | Chat/catalog/Simulation/Result/node 공통 event envelope와 endpoint별 strict DTO/subscription adapter |
| `lib/api/jobMonitor.ts` | Job monitor subscribe/ping protocol과 status/scalar/image/log/output/derived-output event allowlist |
| `lib/auth.ts`, `lib/authTokenStorage.ts`, `lib/authRedirect.ts` | auth DTO/use case, token storage, 안전한 내부 redirect adapter |
| `lib/api/http.ts` | query/path encoding과 binary download |
| `lib/api/accountTypes.ts` | auth/admin이 공유하는 사용자 role/status DTO enum |
| `lib/api/admin.ts` | admin/system/account/user aggregate adapter |
| `lib/api/chatSessions.ts` | chat session/message/feedback adapter |
| `lib/api/cms.ts` | public/admin CMS page, record, asset adapter |
| `lib/api/cmsStableTraversal.ts` | CMS 전체 목록의 page shape/unique ID 검증, first-page confirmation과 제한된 consistency 재순회 |
| `lib/cmsPublicationPopups.ts` | generic popups를 최신순 image/link View Model로 변환하고 기존 publications의 exact match metadata만 보완 |
| `lib/pdfFirstPageImage.ts` | 선택한 PDF page 1을 browser canvas에서 최대 1200×1697px JPEG로 변환하며 PDF 원본을 서버에 전달하지 않는 PDF.js adapter |
| `lib/api/feedbackForms.ts` | feedback form/column/row adapter |
| `lib/api/jobs.ts` | 수동 title/서버 제목 생성 `autoSubmit` Job submit, read/cancel/events와 Job log REST bootstrap/recovery adapter |
| `lib/api/simulations.ts` | simulation/template/dictionary/TDB adapter |
| `lib/api/parameterDiagnostics.ts` | optional per-item diagnostic 응답 타입·enum·길이 검증; 수동 입력 요청과 분리 |
| `lib/contactEmailClient.ts` | 공개 문의 form의 EmailJS SDK client와 실패 매핑 |
| `lib/queryPolicies.ts` | bounded 전체 목록 query의 focus/reconnect/remount 자동 재순회 차단 정책 |
| `lib/simulationEventQueryCache.ts` | Admin/Experiment Simulation event의 exact detail/Job Query cache projection과 summary invalidation 판정 |
| `lib/api/results.ts` | result detail/field/file/timestep/content adapter와 direct VTK HTTP 경계 |
| `lib/api/resultDerivedOutputs.ts` | 전기화학 전위 파생 분석 adapter (`dohyen` wire contract) |
| `lib/api/nodeMonitoring.ts` | node count/CPU DTO adapter |
| `lib/api/phaseCalculator.ts` | frontend phase calculator DTO/ordering |
| `lib/api/health.ts` | Lab health response validator |
| `lib/api/legacyAiChat.ts` | `/api/chat` 레거시 adapter |
| `lib/server/phaseCalculatorProcess.ts` | Node child process adapter |

## Python phase calculator

| Path | 책임 |
| --- | --- |
| `phase-calculator/cli.py` | stdin JSON → 계산 → stdout JSON CLI |
| `phase-calculator/phase_equilibrium.py` | 입력 validation, TDB normalization, PyCalphad equilibrium |
| `phase-calculator/data/` | 독립 계산기 sample/reference TDB |
| `phase-calculator/setup.py` | Python environment setup |
| `phase-calculator/README.md` | standalone 실행 설명 |

실제 `/simulation2` 가능한 상 계산은 backend TDB capabilities/preview를 입력으로 받아야 하며, `phase-calculator/data/`를 frontend API의 source of truth로 사용하지 않는다.

## 회귀 테스트

- `components/pages/public/introduction/DemoVideoCard.tsx`, `Section4_Demo.module.css`: Introduction 영상 카드 표현과 50dvh 간격.
- `tests/fixtures/IntroductionDemoSurface.tsx`, `tests/browser/introduction-demo.cjs`: 실제 MP4·GSAP·Lenis로 스크롤 재생과 해제를 검증한다.

- `tests/HomePublicationPopup.test.tsx`: popup 유효성·최신순·metadata의 exact match, legacy 숨김과 만료·storage 실패를 검증한다.
- `tests/fixtures/HomeResearchSurface.tsx`, `tests/browser/home-research.cjs`: 실제 홍보 카드·CMS adapter·번역·CSS를 사용해 Desktop/Mobile 11개 viewport와 드래그·노출 제어를 검증한다. 상세 범위는 [Home 연구 카드](home-research-card.md)를 따른다.

- `tests/vtkViewerInteraction.test.tsx`: 실제 vtk.js interactor/camera style을 사용하여 전위 field 교체 경계의 입력 초기화, mouse/touch/pen 2D pan, framebuffer 배율, capture/focus 상실과 pinch 후 단일 drag 복귀를 검증한다. GPU view는 테스트 대역이며 실제 WebGL/WebGPU 드라이버 검증은 포함하지 않는다.

- `vitest.config.mts`: jsdom 기반 React 컴포넌트/hook 테스트와 `@/` alias 설정. `npm test`로 실행한다.
- `tests/workspaceHover.test.tsx`: 화면 폭별 hover preview와 클릭 modal의 focus·inert·backdrop, touch/drag/capability 조건 검증.
- `tests/useElectricPotentialConversion.test.tsx`: 지연 캐시, 중복 클릭, 캐시 실패, identity 변경, abort/unmount, 실패 후 재시도 검증. 실제 서버나 GPU는 호출하지 않는다.
- 테스트 도구는 `package.json`과 `package-lock.json`의 개발 의존성으로 관리하며 실제 macOS/Safari/트랙패드와 GPU 실기기 검증은 별도로 수행한다.

### Probe 상분율 분석 모듈

| 경로 | 역할 |
| --- | --- |
| `components/simulation/viewer/analysis/probePhaseFractions.ts` | 확인된 phase source/결과 타입과 동일 격자 위치의 국소 분율 추출. 실제 backend 배열 매핑은 아직 연결되지 않음 |
| `components/simulation/viewer/analysis/ProbePhaseResults.tsx` | Desktop/Mobile 공통 상별 분율·조회 상태 표시. 백분율 없음 |
| `tests/ProbePhaseFractions.test.tsx` | 합성 상분율 수치·위치 대응·실패·표시·export·Worker source 무효화 검증 |

## 파일 추가/이동 시 갱신 규칙

UI Preferences 관련 추가 모듈:

| 경로 | 역할 |
| --- | --- |
| `components/providers/UIPreferencesProvider.tsx` | 전역 설정 owner, viewport/OS theme 구독, IDE 전용 테마·DOM token·motion 적용과 공개 경로 이탈 시 복원 |
| `components/simulation/workbench/preferences/uiPreferences.ts` | UI 모델, 기본값, 범위 및 enum 검증 |
| `components/simulation/workbench/preferences/uiScale.ts` | Auto 배율과 크기·밀도 token 계산 |
| `components/simulation/workbench/preferences/uiPreferenceTransfer.ts` | UI JSON allowlist, schema/version/shortcut 검증 |
| `components/simulation/workbench/preferences/preferenceMetadata.ts` | 한·영 category/field metadata 및 검색 |
| `components/simulation/workbench/preferences/preferenceSections.ts` | 열린 section별 기존 필드 배치와 metadata 검색 |
| `components/simulation/workbench/preferences/SettingsWorkspace.tsx` | 카테고리/search/master-detail 상태와 탐색 focus |
| `components/simulation/workbench/preferences/SettingsSidebar.tsx` | 선택된 카테고리와 검색 결과 navigation |
| `components/simulation/workbench/preferences/SettingsSearch.tsx` | 검색 입력·지우기 |
| `components/simulation/workbench/preferences/SettingsContent.tsx` | 선택 카테고리의 section과 기존 control 조립 |
| `components/simulation/workbench/preferences/SettingsRow.tsx` | label/description과 control column |
| `components/simulation/workbench/preferences/SettingsSection.tsx` | 접히지 않는 section 제목과 경계 |
| `components/simulation/workbench/preferences/settings.css` | 2-pane modal, 독립 scroll, Mobile master-detail |
| `components/simulation/workbench/preferences/PreferenceField.tsx` | typed field, 숫자 입력 draft와 control 표현 |
| `components/simulation/workbench/preferences/ShortcutSettings.tsx` | 기존 Alt binding 편집·충돌 표시·복원 |
| `components/simulation/workbench/preferences/AdvancedSettings.tsx` | UI JSON 파일 입출력과 UI만 reset하는 흐름 |
| `components/ui/GlobalUITooltip.tsx` | 공유 Button의 pointer/focus hint, 지연과 위치 제한 |
| `app/ui-preferences.css` | 기존 PFM/shadcn token 확장, Preferences 및 공통 control 스타일 |
| `tests/UIPreferences.test.tsx` | migration, transfer, 보존, token 계산 및 UI interaction 회귀 검증 |
| `docs/architecture/ui-preferences.md` | 모델의 enum/기본값, 반응형 계산, 사용자 흐름과 범위 |

- route를 추가/삭제하면 이 문서의 route 표와 API 문서를 함께 갱신한다.
- `lib/api/*` 모듈을 추가하면 owner와 endpoint mapping을 기록한다.
- 새 persisted store를 추가하면 [상태 문서](state.md)와 [DB/저장소 문서](../database/schema.md)를 함께 갱신한다.
- 빈 디렉토리나 생성 예정 파일을 구현된 구조처럼 기록하지 않는다.

## 채팅 원본 이미지 모듈 (2026-09-10)

| File | 책임 |
| --- | --- |
| `lib/api/chatImages.ts` | HTTP/WS 공용 image DTO parser, 고정 API 원본 경로, 인증 binary adapter |
| `lib/chatImageCache.ts` | 원본 object URL 공유, 메모리 한도, IndexedDB 복원과 세션 취소 |
| `lib/chatImageStorage.ts` | 로그인 세션별 IndexedDB 원본 저장·조회·삭제, 저장 실패 시 메모리 fallback |
| `lib/chatImageEvents.ts` | 성공한 chat session 삭제에 대한 자원 폐기 알림 |
| `components/simulation/sessions/useChatImage.ts` | viewport lazy 요청과 컴포넌트 자원 lease 정리 |
| `components/simulation/sessions/ChatOriginalImage.tsx` | 일반/플로팅 채팅 공통 원본 표시·확대·다운로드 |

## 범위 다운로드 모듈 (2026-09-12)

| 경로 | 책임 |
| --- | --- |
| `components/simulation/viewer/downloads/` | 공통 범위 dialog/hook, source 계약, integrated·VTK adapter 조합, 계산 Worker, JSON/CSV·ZIP 직렬화, 별도 PNG renderer |
| `components/simulation/viewer/downloads/VisualizationDownloadAvailability.tsx` | 데스크톱에서 Integrated CSV·1D 프로파일 CSV만 제공하고 모바일 기존 내보내기를 유지하는 presentation context |
| `components/simulation/viewer/downloads/downloadSelection.ts` | 복수 선택의 사전 검증, Blob/순차 파일 저장 선택, ZIP 생성·취소·commit과 실패 source 전달 |
| `components/simulation/viewer/integrated/` | Integrated CSV 그래프 진입점·범위/축 선택 hook·CSV 파서·전용 Worker·그래프 view model·반응형 표시 |
| `components/simulation/viewer/integrated/IntegratedChartCache.ts` | 완료 범위의 Worker·통계·그래프 모델 메모리 캐시, snapshot/양 경계 키와 LRU·용량 제한·해제 |
| `components/simulation/viewer/integrated/integratedChartViewport.ts`, `useIntegratedChartViewport.ts` | 축별 배율·이동 계산, 표시점 재투영, 원본/확대창의 viewport 공유 |
| `components/simulation/viewer/integrated/IntegratedChartControls.tsx`, `IntegratedChartPlot.tsx` | 반응형 배율·이동 UI, 여러 선의 SVG clip, wheel·포인터/키보드 상호작용 |
| `components/simulation/viewer/integrated/useIntegratedPlotNavigation.ts` | SVG별 wheel·Space modifier·pointer capture, 마우스/터치 드래그와 종료·listener 수명 |
| `components/simulation/viewer/integrated/integratedChartHover.ts`, `IntegratedChartTooltip.tsx` | 최근접 선/점 값 탐색, 원본/보간 구분과 plot 내부 hover 툴팁 |
| `lib/api/integratedData.ts` | PFM CSV 목록/다운로드 공개 DTO·query·응답 검증 |
| `lib/api/downloadTransport.ts` | 인증 응답의 본문 완료까지 취소/시간/byte 예산과 완전성 검증 |
| `lib/server/proxyResponseStream.ts` | Next.js proxy downstream/upstream stream 수명 연결 |
| `docs/api/integrated-data.md` | 확정된 통합 CSV 연동 계약 |
| `tests/browser/sidebar-download.cjs` | production UI/adapter/Worker 기반 반응형 다운로드 검증 |
| `docs/architecture/integrated-data-charts.md` | CSV 그래프의 기능·모델·예산·복구 명세 |

- `components/simulation/viewer/MobileViewerChoice.tsx`: 모바일 실행 도구의 아이콘 trigger와 선택 모달 표현.

## 마지막 표시 이미지

- `lib/api/visualizationPreview.ts`: DB 미리보기 GET/PUT DTO와 API adapter.
- `components/simulation/workbench/useJobVisualizationPreview.ts`: 호버 시 저장 이미지 조회·취소·빈 상태.
- `components/simulation/workbench/useJobParameterPreview.ts`: 선택 Job의 `/input-payload` 조회, non-null 실제 파라미터 view model 변환, 인증/hover 수명 취소와 stale completion 차단.
- `components/simulation/workbench/JobVisualizationPreview.tsx`: 데스크톱 전용 Job 호버 portal에서 PNG를 왼쪽, 실제 Job input의 alloy/TDB/dictionary와 설정된 파라미터를 오른쪽에 표시한다. 팝업 높이를 화면 안에 고정하고 이미지 전체를 맞춰 표시하며 긴 파라미터 목록만 오른쪽에서 스크롤한다. Job 행과 portal 사이의 좁은 이동 영역을 유지하고 팝업 우측 상단에서 실제 입력값을 복사한다.
- `components/simulation/viewer/useViewedVisualizationPreview.ts`: 실제 표시 이미지 저장, 연속 프레임 업로드 병합·인증 격리.
- `components/simulation/viewer/viewedPreviewCapture.ts`: 표시 여부 검사와 캡처 PNG 축소.

## 연구자 게시판 모듈

`components/pages/simulation/feedback/`는 `FeedbackBoardPage`, `FeedbackEditor`, `FeedbackAttachments`, `feedbackIssueService`와 기능별 hook을 소유한다. `FeedbackBoardDialog.tsx`는 Workbench·실험 대시보드에서 공유하는 PC·모바일 피드백 모달을 소유한다. `useFeedbackDialogPosition.ts`는 이동 좌표·수동 크기·이동/크기 조절 포인터·키보드 조작과 화면 경계 보정을 담당한다. 기존 게시판을 조립하며 로컬 목록·상세 탐색을 사용한다. `FeedbackBoardManager`는 호환 코드로 남지만 통합 화면에는 조립하지 않는다. `feedbackBoardModel.ts`는 column 정렬·제목/내용 view model·file/필수 입력 검증 경계다. `feedbackPostService.ts`는 글쓰기·수정 의도에서 기존 컬럼 API로 제목·내용과 선택적 첨부파일 누락 항목을 준비한다. `lib/api/feedbackForms.ts`는 전체 게시판 목록과 form/row adapter, `lib/api/feedbackDiscussion.ts`는 댓글/첨부 adapter다. 자세한 파일 책임은 [게시판 명세](research-feedback-board.md#소유-경계)를 따른다.

게시글별 댓글은 `FeedbackComments.tsx` / `useFeedbackComments.ts`가 공용 댓글과 분리된 계정·form·row query 및 페이지/편집 상태를 소유한다. 게시글 전환 시 local 상태를 초기화하고 scope가 다른 응답·변경을 거부한다. 자세한 경로와 오류 동작은 [게시글별 댓글](research-feedback-board.md#게시글별-댓글)을 따른다.

`FeedbackPptPreview.tsx` / `useFeedbackPptPreview.ts`는 게시글 PPTX의 인증된 PDF object URL 수명, 페이지 선택, 현재 페이지·전체 댓글 조회를 소유한다. `FeedbackAttachments.tsx`는 PPTX 미리보기 진입을 표시하고 `FeedbackComments.tsx`는 페이지 댓글의 이동 intent를 전달한다. `LabMeetingSlidePreview.tsx`는 기존 렌더러에 선택적 외부 페이지·페이지 수 계약을 제공한다.

## 시각화 요청 조절과 다운로드 오류 처리 (2026-09-19)

PC·모바일 공통 manifest 공유·동시성·대기열·재시도 예산, CSV snapshot 복구와 검증 한계는 [요청 조절 명세](visualization-resilience.md)를 따른다. `lib/api/visualizationManifestRequests.ts`가 탭 단위 manifest 요청과 세션별 구독을 소유하고 기존 UI hook은 선택과 표시 상태를 소유한다.


## 시각화 증분 갱신 적용 (2026-09-20)

신규 모듈은 모두 `components/simulation/viewer/`에 있다: `physicalTimeCatalogStore.ts`(세션별 시간 저장), `resultOutputUpdateCoordinator.ts`(기존 outputs 이벤트 병합), `vtkBackgroundLoadPolicy.ts`(탭 자동 요청 예산과 시도 이력).

기존 전체 catalog 자동 캐싱·24개 선행 로딩 설명은 현재 기준 최대 4개 이웃 정책으로 대체한다. 24개 window는 보존 범위다. 상세 계약 한계와 검증은 [구현 결과](visualization-incremental-update-plan.md#구현-결과-2026-09-20)를 따른다.

## CSV export Worker 경계 (2026-09-20)

- `lib/downloadLimits.ts`: 인증·DOM 의존성 없이 Worker와 HTTP transport가 공유하는 256 MiB 제한 및 오류 문구.
- `components/simulation/viewer/downloads/vtkExportWorkerClient.ts`: Worker 초기화/계산 오류, 취소와 종료의 수명 관리. `vtkDataSources.ts`가 파일별 인스턴스를 소유한다.
- `tests/VtkExportWorkerClient.test.tsx`: 초기화 실패와 계산 오류·취소·메시지 복제 실패 회귀.
- `tests/browser/sidebar-download.cjs`: 실제 Worker의 CSV/JSON 및 묶음 ZIP 검증. `NEXT_EXPORT_WORKER`에 `.next/static/chunks/`의 export Worker 파일명을 주면 Next production 번들로도 같은 시험을 수행한다.

- `components/simulation/viewer/downloads/vtkExportReadiness.ts`: 다운로드 설정 snapshot의 분석 입력·좌표/범위 준비 상태를 I/O 없이 검증하고 선택 불가 이유를 제공한다.

- `lib/downloads/browserFile.ts`: 사용자 동작에서 저장 picker 호출, 파일 writer 획득과 늦은 취소 정리.
- `lib/downloads/chunks.ts`: 최대 64 KiB UTF-8 인코딩과 취소 가능한 청크 쓰기.
- `components/simulation/viewer/downloads/streamingZip.ts`: ZIP32 STORE data descriptor를 사용한 순차 ZIP writer. 파일 본문 대신 중앙 디렉터리 metadata만 보관한다.
- `tests/StreamingDownload.test.tsx`, `tests/browser/streaming-download.cjs`: 스트림 바이트·취소·역압·ZIP 무결성 및 실제 Worker/브라우저 파일 쓰기 fixture 검증.

## 선택 출력 조기 로딩 관련 파일 (2026-09-21)

- `components/pages/simulation/simulation2/useDirectVisualizationPreparation.ts`: 준비 lifecycle, 조기 field 게시와 재조회 오류 시 활성 pane 보존.
- `tests/DirectVisualizationPreparation.test.tsx`, `tests/VisualizationRefreshRetention.test.tsx`: fields/detail 및 jobs/results 실패, 탭 진입·selection 격리 검증.
- `tests/fixtures/VisualizationEarlyLoadSurface.tsx`, `tests/browser/visualization-early-load.cjs`: 실제 VTK/WebGL와 production API adapter를 사용하는 로컬 지연/실패 fixture.
- `docs/architecture/visualization-early-load.md`, `docs/architecture/visualization-early-load-measurements.json`: 구현 경계, 요청/렌더 시점·횟수, 백엔드 미해결 의존성.

## 시각화 전송 경계

- `lib/api/visualizationTransferSettings.ts`: version 9 저장값의 초기 읽기 및 runtime gzip 선택.
- `lib/server/visualizationChunkTransport.ts`: 일반·Dohyen 청크의 raw HTTP(S) body 전달 및 취소.
- `docs/architecture/visualization-transfer.md`: gzip 선택, 프록시, 설정 이관과 cache 호환 명세.


## 실험 간 비교 (2026-10-18)

components/simulation/comparison의 dialog·선택 card·보고서·세 hook과 lib/api/resultComparison.ts가 실험 간 비교를 담당한다. [상세 명세](experiment-comparison.md).


## 작업 상태 저장·복원

`components/simulation/workbench/state/{ViewerWorkspaceContext.tsx,useViewerWorkspace.ts,viewerWorkspaceRestoration.ts}`는 결과 화면 persistence와 source 검증을 담당한다. 같은 디렉터리의 `ViewerWorkspaceRestoreAction.tsx`는 PC 복원 상태 모달과 모바일 툴바 문구를 표시한다. `components/simulation/comparison/{SavedComparisonPanel,ComparisonPanel}.tsx`는 재검증 저장 상태와 선택 UI를 분리한다. 공개 adapter는 `lib/api/workbenchState.ts`다.

카메라·줌과 이름 있는 최대20개 결과 보기 저장은 [저장한 보기 계약](viewer-snapshots.md)을 따른다. 기존 마지막 작업 저장은 유지하고, 원본 hash·선택·소유권을 검증한 뒤 동일 source의 카메라를 복원한다. `state/useViewerSnapshots.ts`가 CAS·인증 세대·실패 보존을, `ViewerSnapshotsDialog.tsx`가 PC·모바일 UI를 소유한다.

- `components/pages/simulation/simulation2/executionPreparation.ts`: 저장 입력·검토 항목과 준비 receipt의 옵션 동등성.
- `components/pages/simulation/simulation2/useExecutionPreparation.ts`: 준비 요청·취소·늦은 응답·저장 snapshot 검증.
- `components/pages/simulation/simulation2/runReviewVerification.ts`: 실행 검토의 제출 입력·준비 snapshot 비교와 겹친 Simulation 이벤트의 안정된 상세 재조회.
- `components/pages/simulation/simulation2/ExecutionPreparationDialog.tsx`: PC·모바일 공통 값/옵션 표시와 명시 승인.
- `tests/browser/execution-preparation.cjs`: 실제 로컬 빌드에서 준비/실행 분리, 편집·stale·옵션·오류·legacy 회귀.

- `lib/api/researchMetrics.ts`: optional 연구 지표 wire 타입, 형식 및 원본 identity 검증.
- `components/simulation/evidence/ResearchMetricsDetails.tsx`, `researchMetricPresentation.ts`: 비교/채팅이 공유하는 격자 상분율·관측·분모·출처와 사유 표시.
- `components/simulation/comparison/ResearchComparisonMetrics.tsx`, `FieldDistributionDetails.tsx`, `comparisonSeed.ts`: 서버 연구 지표 비교/원본 분포와 완료된 render에 연결하는 초기 선택.


## Source draft review and application (Stage B)

Research draft additions: `lib/api/researchDrafts.ts`, `lib/api/researchDraftReview.ts`, `components/simulation/evidence/ResearchDraft*`, `useResearchDraftApplication.ts`, and `tests/browser/research-draft.cjs`. See [research drafts](research-drafts.md).


## Stage C literature comparison

See [literature comparison](literature-comparison.md) for original-preserving image alignment, per-result CAS restoration, protected image lifecycle and quantitative-basis separation.

### Feedback mentions

- `lib/api/feedbackMentions.ts`: user search and post/comment mention DTOs and adapters.
- `components/pages/simulation/feedback/FeedbackMentionPicker.tsx`: responsive recipient selection.
- `components/pages/simulation/feedback/FeedbackMentionTags.tsx`: scoped read-only tag display.
- `components/pages/simulation/feedback/useFeedbackMentionDraft.ts`: persisted tag loading and notification-save retry.
- `components/pages/simulation/feedback/useFeedbackMentionSearch.ts`: debounced cancellable user lookup.

`components/pages/lab-meeting/LabMeetingSharedBoardCard.tsx`는 PC·모바일 공유 게시판 진입 카드다. `useLabMeetingWorkspace`가 API isSharedBoard로 해당 폴더를 선택하고 기존 파일 상태와 전송을 관리한다.

- `components/pages/lab-meeting/LabMeetingFileList.module.css`: 실제 파일 목록의 컨테이너 폭으로 행과 작업 버튼의 배치를 조절한다.

- `components/simulation/viewer/profileDirectionArrow.ts`: 프로파일 시작점·끝점의 방향을 표시하는 화살촉 geometry를 만든다. 물리값이나 농도 기울기를 계산하지 않는다.
- `components/simulation/viewer/ResultScaleBar.tsx`: 물리 길이 표시와 캔버스 내부 이동·키보드 조작을 담당한다. `lib/resultScaleBar.ts`는 길이 환산과 PNG 출력 좌표를 담당한다.

- `viewer/useVtkSliderScrub.ts`: pointer/touch draft와 release commit, cancel·keyboard 전이.
- `viewer/vtkModelPreparation.ts`, `viewer/vtkModel.worker.ts`: 단일 Worker 모델 준비, source identity와 point-budget별 bounded LRU 및 foreground 우선순위.
- `tests/VtkModelPreparation.test.tsx`, `tests/VtkSliderScrub.test.tsx`, `tests/VtkPlaybackBuffer.test.tsx`: 모델 준비·취소·타임라인·rolling 재생 버퍼 회귀.
- `tests/fixtures/VtkScrubbingSurface.tsx`, `tests/fixtures/VtkPlaybackSurface.tsx`, `tests/browser/vtk-scrubbing.cjs`, `tests/browser/vtk-playback-preparation.cjs`: 외부 API 없는 실제 브라우저 입력·Worker 배열 동등성·WebGL 재생 검증.
