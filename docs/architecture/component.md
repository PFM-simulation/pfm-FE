# pfm-FE 컴포넌트와 모듈 경계

## 실험 저장

PFM AI CHAT의 `WorkbenchSecondaryActions`는 피드백 오른쪽에 실험 게시판을 표시한다. 모바일 보조 메뉴에서는 피드백 다음 항목이다. `Simulation2Page`가 열림 상태를 소유하고 `ExperimentBoardDialog`는 기존 `ExperimentBoardPage`를 embedded 모드로 조합한다. 창을 닫으면 원래 버튼으로 포커스를 돌려주며 시뮬레이션 화면과 URL을 유지한다. 실험 게시판은 피드백 권한과 독립적으로 모든 로그인 사용자에게 제공한다. 사이트 공통 PC·모바일 메뉴에서는 해당 항목을 제거했다.

ExperimentSaveAction은 `capture`와 `selection` 함수를 받아 화면과 실제 실행 출처를 고정한다. VtkResultViewer만 VTK 카메라·렌더 설정에 접근한다. useExperimentSave는 PNG 규격과 전송 수명을, useExperimentBoard는 서버 목록·상세·이미지·다운로드 권한을 담당한다. PC와 모바일이 같은 컴포넌트·hook·API를 사용한다.

저장 접수 후 상태 확인 버튼도 `ExperimentBoardDialog`를 사용한다. 저장 창의 닫기와 포커스 복귀가 끝난 뒤 게시판을 열고 저장 응답의 `saveId`를 `initialSaveId`로 전달한다. 모달을 닫으면 뷰어의 실험 저장 버튼으로 돌아간다. 계정 변경 시 대기 중 전환과 열린 창을 초기화한다. `useExperimentBoard`는 명시한 ID 또는 null을 우선하고, 값이 생략된 직접 진입 페이지에서만 기존 `?save=`를 읽는다.

Lab Meeting의 PC 외부 파일 드롭은 `useLabMeetingUploadDrop`이 네이티브 drag 이벤트와 강조 상태를 소유한다. `LabMeetingPage`는 현재 폴더의 드롭 영역과 안내를 표시하고, 받은 파일은 `useLabMeetingWorkspace.uploadFile` → 기존 `lib/api/labMeetings.ts`로 전달한다. 파일 형식·빈 파일 검증과 인증 multipart 계약은 기존 adapter를 사용하며 FE의 파일 크기 상한은 없다. 내부 파일 이동의 `useLabMeetingFileDrag`와 모바일 파일 선택은 기존 경계를 유지한다.

PC의 `Navigation`과 모바일의 `MobileNavigation`은 PFM Tools의 Lab 다음에
`Paper-Collecting-AI` 버튼을 표시한다. 언어와 로그인 여부에 관계없이 같은 이름을 사용하며,
선택 시 메뉴를 닫고 `window.location.assign`으로
`https://paper-collecting-ai-nine.vercel.app/`에 현재 탭을 이동한다.
내부 경로는 기존 Next.js router를 사용한다.

사이트 전체의 `CmsImage`, `MotionCmsImage`, `CmsHtml`은 공통 정적 이미지 registry와
`usePublicImageThumbnail`을 사용한다. registry는 CMS API origin까지 구분하며 원본 데이터와
화면별 sizes 선택을 분리한다. editor는 기존 `resolveCmsHtmlAssetUrls`를 유지하고,
본문 reader만 `resolvePublicCmsHtmlImages`를 사용한다. [공통 이미지 계약](public-image-thumbnails.md)을 따른다.

홈 논문 이미지의 정적 파생 파일 선택은 `lib/homePaperThumbnails.ts`, 이미지 오류 시 원본 복귀는
`useHomePaperThumbnail`이 소유한다. `HomePublicationPopup`과 `ResearchHighlightsSlider`는
이 결과의 src/srcset과 화면별 sizes·로딩 우선순위만 표현한다. 생성 스크립트는 런타임에 포함하지 않는다.

`useResearchInputs`는 목록·가져오기·상세 조회·인증 취소를, `lib/api/researchInputs.ts`는 DTO와 전송 검증을 담당한다. `ReviewedReferenceControl`과 `ResearchInputReview`는 원문 값·출처 및 명시적 선택을 표시한다. `ResearchEvidenceEntry`와 `useResearchEvidence`는 메시지에 연결된 읽기 전용 검토를 별도로 조회한다. [책임과 계약](research-inputs.md).

`WorkbenchTabs`는 PC·모바일 모두 `VTK 업로드` 탭을 제공한다. `LocalVtkUploadView`는 파일·폴더·필드·성분·프레임 선택과 상태를 표현한다. `useLocalVtkUpload`은 catalog/선택 프레임, 취소, 오류, 재생 상태를 소유한다. `localVtkSeries.ts`는 프레임 구성·필드 교집합·표시 범위를 계산하고 Worker lifecycle을 관리한다. `localVtkFiles.ts`와 `localVtkDecode.worker.ts`가 원본 geometry/array 검증·변환을 담당한다. `LocalVtkScene`은 point/cell association을 유지한 색상 지정, XZ/YZ/XY 초기 시점, 동일 series의 카메라 보존과 GPU 자원 해제를 담당한다. 파일은 브라우저 안에서만 처리한다.

Lab Meeting은 `LabMeetingPage`가 폴더 탐색·파일 목록·업로드·파일 이동 대상과 관리자 삭제 확인 대화상자를 표현한다. `openLabMeetingPreviewWindow`가 클릭 시 별도 창/탭의 보호된 `/lab-meeting/preview/{fileId}`를 열고 차단 여부를 반환한다. `LabMeetingPreviewPage`가 독립 발표 화면의 자동 숨김 헤더·전체 화면·닫기를 표현하고 `useLabMeetingPreview`가 인증된 PDF Blob 수명과 오류를 소유한다. `useLabMeetingFileDrag`는 마우스·터치 포인터 추적, 드롭 대상 판정, 취소를 소유한다. `LabMeetingSlidePreview`는 PDF.js로 선택한 한 페이지를 화면 크기에 맞춰 렌더링하고 방향키·모바일 스와이프 이동과 렌더링 취소를 관리한다. `useLabMeetingWorkspace`는 목록 페이지 합치기, 폴더 선택, 업로드·다운로드·이동·삭제 후 상태 갱신을 담당한다. `lib/api/labMeetings.ts`는 DTO와 경로·multipart/JSON 변환을 소유하고 `lib/apiClient.ts`의 인증/refresh를 사용한다. 화면은 PFM URL과 토큰을 직접 다루지 않는다. 폴더별 파일 소유 관계는 API 서버의 `folderId`가 결정한다. `parentFolderId`로 최상위·하위 폴더를 구분하고 선택한 폴더의 하위 폴더 및 파일을 함께 표시한다. 상세: [별도 발표 창](lab-meeting-preview-window.md).

실행 탭의 `RunProgressSection` 정보 카드에는 Desktop/Mobile 공통으로 클러스터 디렉토리를 표시한다.
`useJobMonitorSession`이 기존 Job 상세 조회의 `labJobId`와 보호 route가 전달한 인증 사용자 UUID로
`/home1/intelligent4/server/DB/jobs/{user_uuid}/{lab_job_id}`를 구성하고 UI에는 표시 문자열만 전달한다.
본인 세션을 다루는 workbench 범위에 적용하며 다른 사용자의 작업을 열람하는 관리자 화면에는 적용하지 않는다.
현재 사용자·Job과 조회 snapshot이 일치하고 Lab Job ID가 있을 때만 표시하며 그 외에는 `-`다.
추가 API 조회나 디렉토리 존재 검사는 하지 않는다. 기존 호버/포커스·터치 정보 카드를 사용하고 긴 경로는 줄바꿈한다.

2026-09-18: `WorkbenchRunControls`는 coordinator가 전달하는 `isStarting`과 `isExecutionActive`에 따라 시작 버튼/메뉴를 숨기며 Job 상태를 직접 해석하지 않는다. `FloatingChatPopup`은 PC·모바일 공통 표현을 담당하고 `useFloatingChatDrag`가 pointer capture, 이동 임계값, 휴지통 판정, 취소와 페이지 수명의 숨김 상태를 담당한다.

## 목적

워크스페이스 Job 클릭은 `Simulation2Page`에서 실행 탭 진입과 sidebar 닫기 신호를 발생시키며, `useWorkspaceJobNavigation`이 session 복원과 해당 Simulation의 Job snapshot 확인 후 공통 Job selector에 선택을 전달한다. Result 조회·VTK 준비는 기존 실행 탭 자동 로더 한 곳에서 수행하며, pending workspace 선택 중에는 기본 Job을 먼저 열지 않는다. `SimulationTreeSidebar.currentJobId`는 모니터링 Job이 아니라 실행 화면에서 열어 둔 Job의 scoped identity를 사용해 기존 파란 행·`aria-current`를 표시한다. 명시적 선택은 Desktop에서 수동으로 열어 둔 Workspace도 닫아 실행 화면을 보여준다.

Desktop 전용 `VtkTimestepTimeline`에서 결과 timestep이 정확히 하나이면 타임스텝·물리시간 slider 모두 표시용 범위 `0..1`, 고정 value `1`, 우측 끝 세로 마커 하나를 사용한다. 실제 timestep label과 물리시간 표시는 변경하지 않는다. 물리시간 metadata를 불러오는 중에도 단일 결과의 우측 위치를 유지하며, 결과가 둘 이상이 되면 기존 다중 결과 범위·마커·선택을 복원한다. Mobile은 이 component를 렌더링하지 않으므로 기존 표시를 유지한다.

시뮬레이션 설정의 의도·적용 범위·점검 결과는 [UI 설정 명세](ui-settings.md)를 따른다. `UIPreferencesProvider`는 IDE 전용 토큰을 제공하고, 실행 목록의 텍스트는 rem을 사용해 배율/글자 크기에 반응한다. 패널 너비의 명시적 변경·가져오기·초기화는 `workbenchLayoutStorage`의 전용 이벤트로 전달하여 이전 드래그 override에 가려지지 않는다.

채팅 팝업 trigger는 visual viewport 너비의 4.5%와 높이의 7.5% 중 작은 값을 기준으로 지름을 44–72px로 제한한다. 아이콘도 비례 축소하며 원형을 유지한다. 버튼 배치·드래그 경계·팝업 anchor는 동일한 크기 계산을 공유하여 저해상도, 창 크기 변경, 브라우저 확대에서도 위치가 어긋나지 않도록 한다.

시각화의 Desktop 우측 ContextPanel 기본 너비는 리사이즈 핸들 8px을 제외한 작업영역의 25%로 설정하여 메인 화면과 3:1 비율을 유지한다. 기본 상태에서는 창 크기 변경에도 비율을 유지하며, 사용자가 저장한 패널 너비나 별도로 설정한 너비가 있으면 해당 값을 우선한다. Compact/Mobile의 기존 서랍형 패널과 최소 너비 제한은 유지한다.

화면, feature orchestration, 상태, API DTO와 외부 transport가 섞이지 않도록 현재 코드의 소유 경계를 정의한다. 여기서 component는 React UI 단위, module은 hook/store/API adapter/pure helper를 모두 포함한다.

## 분리 원칙

Introduction 영상은 `Section4_Demo`(목록)와 `DemoVideoCard`(native 자동 반복 재생 표현)로 분리한다.
스크롤 연동 hook이나 페이지 잠금을 사용하지 않는다. 간격은 `Section4_Demo.module.css`에서
Desktop/Mobile 모두 50dvh로 지정한다. [영상 동작](public-motion.md#introduction-시뮬레이션-영상의-자동-반복-재생).

| 단위 | 책임 | 입력/출력 | 포함하면 안 되는 것 |
| --- | --- | --- | --- |
| App Router page | URL params/search params 해석, guard와 page component 조립 | route params → props | 비즈니스 validation, raw fetch |
| Page component | 기능 화면 orchestration | route/user context, feature result | 공통 transport 구현 |
| Feature component | 사용자 interaction과 표현 | typed props/callback | token 처리, upstream URL 조립 |
| Presentational component | DOM, style, 접근성 | serializable/view props | server state 조회와 mutation |
| Feature hook | 비동기 lifecycle, 상태 전이, cleanup | ids/options → state/actions | 큰 JSX tree |
| Zustand store | 복구할 client draft와 action | serializable state | PFM server state 원본 복제 |
| API module | DTO, endpoint, query/body mapping | typed request → typed result | React state와 toast |
| Pure helper/mapper | deterministic validation/변환 | value → value | network, storage, DOM side effect |
| Route handler | request/response transport | HTTP → HTTP | UI workflow 판단 |
| Server adapter | process/SDK/external client lifecycle | typed input → typed result/error | client import |

## 공통 컴포넌트와 기능 전용 컴포넌트

### 채팅 과학 그림

`MarkdownMessage`는 일반·플로팅 채팅이 공유하는 assistant Markdown 표시 경계다.
`chatMarkdownUrls.ts`는 이미지 `src`에만 `data:image/png;base64,`를 허용하며 base64 본문
240,000자(디코딩 최대 180,000바이트), PNG signature·IHDR, 가로 1–1600·세로 1–1200px를 확인한다.
Worker가 실제 계산 결과의 PNG 크기·해시·출처를 검증한 뒤 기존 응답 Markdown에 포함하며,
프런트엔드는 파일 생성·과학 계산·출처 판정을 수행하지 않는다. API DTO나 endpoint는 추가하지 않는다.
일반 URL은 `react-markdown` 기본 URL 변환을 유지하고 data 링크·SVG·HTML 이미지는 허용하지 않는다.
Raw HTML은 활성화하지 않는다. 차단된 이미지에는 대체 문구만 표시한다.
허용된 이미지는 채팅 폭에 맞추고 alt·lazy loading·비동기 디코딩을 적용한다.
이 기능은 pycalphad 계산 그림 표시이며 시뮬레이션 VTR/PVTR 결과 자동 분석과는 별개다.

2026-09-08 운영 반영: 코드 커밋 `73bc370e329c20d26d057e0d0728ccf3c8d9766e`,
Vercel `cmsl` 배포 `dpl_7DpkwsePcBFjjQCETK8oJHBfF8iG`가 READY이고
`cmsl.kookmin.ac.kr`·`cmsl.vercel.app`에 연결됨을 확인했다. 배포 전 main `58edd4a8`과
작업 기준 dev `f1719925`의 소스 트리가 동일함을 확인하여 무관한 dev 변경은 포함하지 않았다.
프로젝트 설정·환경변수·도메인을 변경하지 않았다. 직전 롤백 대상은
`dpl_4PEo12JAZesHVJdHDYDaKvj5f5Ym`이다.
검증은 변경 파일 ESLint, 전체 TypeScript, 기존 Markdown SSR 및 일회성 이미지·보안 17항목이 통과했다.
배포된 `/simulation2` JS에서 PNG·IHDR·크기 제한 코드와 이미지 renderer를 확인했고,
두 도메인 홈·workbench HTTP 200, 비로그인 `/api/v1/auth/me` HTTP 403(배포 전과 동일)을 확인했다.
로그인 사용자 세션에 메시지를 쓰거나 실제 과학 계산을 수행한 검증은 이 FE 검증 범위에 포함하지 않았다.

`WorkbenchRunControls.tsx`는 page가 전달한 실행 가능 여부·차단 사유·진행 상태와 callback을 표시한다. 현재 실행 Job의 일시중지·재개 제어는 같은 Results footer에서 중단 버튼 바로 왼쪽에 표시하고, 우측 inspector에는 중복 표시하지 않는다.
자동 실행/수동 MPI의 판단과 Job 취소 lifecycle은 기존 page/feature 경계에 남는다.
Mobile에서는 로그·일시중지·중단·실행을 하나의 action row에 표시하고, Desktop은 상태 문구와 label을 유지한다.
`preferences/responsiveLayout.ts`와 `uiScale.ts`는 viewport 분류와 density 토큰의 순수 계산을 소유한다.
`ChatPanel.module.css`는 양쪽 avatar를 예약한 메시지 grid와 composer, `VtkViewerToolbar.module.css`는 가변 toolbar/timestep 배치를 소유한다.
공통 primitive는 토큰을 소비하고 page별 무분별한 media query는 추가하지 않는다. 세부 정책·검증은 [반응형 UI 명세](responsive-ui.md)를 따른다.
`useAnchoredPanelPosition`은 DOM anchor와 visual viewport 사이의 popup 위치만 계산한다. `VtkScalarBarSettingsPanel`은 해당 hook과 fullscreen/body portal을 사용하며 VTK 렌더러 상태를 소유하지 않는다.

채팅의 `AssistantPendingText`는 기존 assistant 대기 말풍선 내부 표현만 담당한다. `useAssistantPendingAnimation`은 4초 문구 순환과 독립적인 450ms 점 순환을 소유하며 unmount 시 두 interval을 해제한다. `LanguageProvider`의 한·영 범용 문구를 사용하고 요청 종류나 실제 backend 진행 단계를 추론하지 않는다. 점은 3ch 영역을 예약하고 문구만 160ms fade-in한다. 스크린 리더에는 변하지 않는 pending 상태를 제공하며 모션 감소 시 fade를 끈다.

### 공통 UI

`components/ui/**`는 Button, Dialog, Table, Tabs처럼 도메인을 모르는 primitive다. 공통 primitive는 다음 조건을 만족해야 한다.

- PFM DTO나 resource id를 직접 알지 않는다.
- API를 호출하거나 auth token을 읽지 않는다.
- 접근성 role, label, focus behavior를 props/primitive 계약으로 제공한다.
- feature 문구와 상태 전이는 호출자가 전달한다.

공통 shadcn 의미 토큰은 채널 값이므로 `hsl(var(--token))`으로 소비한다. 반면 `--pfm-*`처럼 완성된 색상 값을 담는 PFM 토큰은 `var(--pfm-*)`로 직접 소비하며 다시 `hsl()`로 감싸지 않는다. PFM 기능 스타일은 `pfm-*`/`--pfm-*` 네임스페이스와 `/simulation2` 기능 경계를 유지한다. 단순 색상·간격·배치·상태 표현은 Tailwind utility를 우선하고, pseudo-element, container query, 낮은 높이 viewport 대응처럼 구조가 복합적인 규칙은 해당 기능의 CSS Module이 소유한다.

`components/layout/**`는 사이트 공통 Header/Footer/navigation을 소유한다. 현재 route와 auth-visible action을 표시할 수 있지만 시뮬레이션 use case를 실행하지 않는다. 로그인 화면과 정확한 `/simulation2` workbench 경로에서는 공통 Header/Footer를 렌더링하지 않으며, workbench의 logout action은 feature toolbar가 소유한다. Desktop과 mobile의 `PFM Tools`는 내부 `/simulation2` 진입점과 외부 `https://icape.kr/` CMSL Cluster 이동을 동일하게 제공한다. Global Header는 desktop navigation이 시작되는 1280~1599px 구간에서 긴 연구실명을 숨기고 로고만 유지하며, 1600px 이상에서 연구실명을 다시 표시한다. 브랜드 영역은 내부 텍스트보다 작게 축소되지 않아 navigation category와 겹치지 않는다.

### 공개 사이트/CMS

홍보 페이지의 Desktop/Mobile motion은 [화면 전환 명세](./public-motion.md)를 따른다.
`PublicPageTransition`은 기존 main을 조립하고 공개 경로 전환에 짧은 opacity 효과만 적용한다.
`ScrollAnimation`은 SSR 가시성·한 번만 실행하는 viewport reveal·focus 시 취소를 소유한다.
Navigation/MobileNavigation/ScrollToTopButton/Footer의 CSS Module은 각 control의 전환만 소유하며
기존 모션 감소 설정, 닫힌 메뉴의 inert, 메뉴 포커스 복원을 유지한다.

`HomePage`의 hero는 CMS가 제공하는 제목·설명과 정적 media 책임을 분리한다. 배경은
`public/videos/bg1-optimized.mp4`와 `public/images/bg1-poster.webp`로 고정하며 Desktop·Mobile이
같은 source를 사용한다. `app/page.tsx`는 작은 poster만 우선 preload하고 `HomePage`는 poster를
표시한 상태에서 MP4를 자동 재생한다. CMS HTML 요약은 `lib/cmsUtils.ts`의 inert text 변환을 사용해
표시용 text 계산이 embedded image의 network request를 만들지 않게 한다. 홈 CMS 편집기는 실제
공개 동작과 일치하도록 hero 정적 video 경로를 읽기 전용으로 안내한다.

Core Capabilities는 `lib/homeCapabilities.ts`에서 CMS JSON을 화면 모델로 변환한다.
객체·누락·중복 `id`를 React key나 Framer Motion `layoutId`로 직접 사용하지 않는다.
유효한 문자열·숫자 ID에는 타입과 중복 순번을, 나머지에는 배열 위치를 사용한 `viewId`를 부여한다.
카드 선택, 상세 영역의 접근성 ID, 카드·이미지의 공유 애니메이션이 모두 같은 `viewId`를 사용한다.
이 식별자는 CMS에 저장하지 않으며, 같은 순서의 재조회에서도 안정적으로 유지된다.

공개 페이지의 desktop Header(`>=1280px`)는 최대 1920px의 대칭 3열 grid를 사용한다.
좌측 브랜드와 같은 폭을 우측에도 확보하여 Home부터 PFM Tools까지 메뉴 항목 묶음의 중심을 viewport 중앙에 맞춘다.
언어 전환은 Navigation에서 분리해 Header의 우측 action 영역에 둔다. 좌우 내용의 폭이 달라도 메뉴 중심은 이동하지 않는다.
Desktop grid와 정렬의 실제 CSS는 `components/layout/Header.module.css`가 소유한다.
공개 Header row의 display와 max-width도 이 모듈만 선언하여 Tailwind flex/max-width utility의 로딩 순서가 desktop grid를 덮어쓰지 않도록 한다.
로고와 메뉴 사이 gap을 유지하며, 공간이 부족한 브랜드 이름만 desktop에서 말줄임한다.
1280px 미만의 모바일 헤더/메뉴와 로그인 action이 있는 authenticated 하위 화면의 기존 배치는 유지한다.
모바일 Header의 햄버거 action은 60px header row의 수직 중앙에 배치해 버튼의 위·아래 여백을
동일하게 유지한다. MobileNavigation sheet header는 `CMSL` title만 표시하고 중복된
`네비게이션` 보조 문구는 시각적으로 출력하지 않되 trigger와 nav의 접근성 이름은 유지한다.

`Footer.tsx`는 기존 연구실·학교 정보, 바로가기 4개, 연락처, 주소·저작권을 표시한다.
`Footer.module.css`는 768px 미만과 폭 932px 이하·높이 536px 이하의 phone landscape에서
소개와 대학 로고를 상단에 나란히, 바로가기를 44px 이상 터치 영역의 2×2 grid로 배치한다.
연락처와 주소·저작권은 구분선과 작은 여백으로 나누며 긴 한·영 문구는 잘라내지 않고 줄바꿈한다.
하단 문구 오른쪽에는 기존 고정 맨 위로 버튼이 가리지 않을 여유 공간을 둔다.
폭 640px 이상인 phone landscape는 소개/연락처와 바로가기를 두 열로 조립한다.
Desktop·portrait tablet의 기존 3열, 링크 목적지, 연락처 내용과 IDE/login Footer 제외 조건은 유지한다.

`MembersPage`의 직분별 인원 요약·필터 카드는 각 행을 중앙 정렬한다. 기존 반응형 최대 열 수
(기본 2개, 768px 이상 3개, 1280px 이상 6개)에 맞춘 카드 폭과 간격을 유지하고,
표시할 직분이 적거나 마지막 행이 덜 찬 경우에도 Desktop/Mobile 모두 가운데 배치한다.

- `components/pages/public/**`: 공개 화면, `HomePublicationPopup`의 Desktop floating card/Mobile 전체 화면 Radix modal, `useHomePublicationPopup`의 query·carousel·기존 숨김 복원 lifecycle, `useResearchPopupDrag`의 위치 보정과 교수 profile 표현. [Home 연구 카드](home-research-card.md).
- `components/public-site/**`: carousel, research template, member modal과 `peopleCategories.ts`처럼 여러 공개 화면에서 재사용하는 표현·People category mapping
- `components/pages/board/**`: CMS notice/gallery 목록·상세·편집과 edit guard
- `components/pages/cms/**`: CMS page/record/asset 편집 전용 UI. `EditPopupPage`는 desktop에서 PDF 선택·첫 페이지 생성 상태를 소유하되 PDF 파싱/렌더는 `lib/pdfFirstPageImage.ts`, CMS write는 `lib/api/cms.ts`에 위임한다. `FacultyProfileEditor`와 `EmeritusFacultyProfileEditor`가 교수·명예교수 field 경계를 분리하고, `EditEmeritusProfessorPage`가 명예교수 한 명의 등록·수정을 조립한다. `useCmsAssetDelete`는 asset 삭제 target, 동기 lock, mutation과 cache 정리를 소유
- `components/cms/CmsImage.tsx`: CMS asset URL 표현 경계
- `lib/contactEmailClient.ts`: 공개 문의 form의 EmailJS 설정, SDK 호출과 provider 실패 매핑 경계

### CMS page media

`EditHomePageForm`, `EditIntroductionPageForm`, and `EditPageContentForm` reuse
`CmsAssetPickerDialog` for page-content media. The editor stores CMS asset IDs
instead of direct static or legacy storage URLs: home cards use
`bgImage_asset_id` or `image_asset_id`, introduction uses `image_asset_id` or
`video_asset_id`, and research media uses `asset_id`. The page readers resolve
those IDs through `getCmsMediaUrl`; the editor's normalization helper removes a
replaced legacy URL before a page document is saved.

Public CMS read와 Admin write의 endpoint/DTO adapter는 `lib/api/cms.ts`가 소유한다. 전체 record/asset pagination의 page shape·ID 검증, first-page confirmation, 제한된 consistency 재순회와 incomplete 오류 매핑은 `lib/api/cmsStableTraversal.ts`가 소유한다. CMS DTO의 `data`는 backend가 resource별 JSON을 보존하므로 API 계층에서는 generic record이며, 각 화면이 자신의 view model로 좁힌다.

People profile 표현 컴포넌트는 조회나 저장을 소유하지 않고 좁혀진 프로필 view model만 렌더한다. `ProfessorPage`는 `professor` page의 단일 객체를 전달하고 `EmeritusPage`는 `emeritus.content.profiles[]`를 배열 순서대로 `EmeritusProfessorProfile`에 전달한다. 명예교수 wrapper와 editor는 `experience`를 렌더링하거나 편집하지 않으며 나머지 교수 profile field를 유지한다. 관리자 faculty editor는 알려진 필드만 갱신하고 원본 object의 알 수 없는 JSON field를 보존한다. Member와 Alumni category는 영문 wire value를 유지하며 번역된 label은 화면 경계에서만 계산한다.

### 인증과 관리자

- `components/pages/auth/LoginPage.tsx`: 로그인, 계정 신청, 이메일 인증, 비밀번호 재설정의 표현과 form interaction
- `components/pages/auth/useEmailVerificationFlow.ts`: 이메일 인증 identity/generation, 발송·확인 operation과 닫기 cleanup
- `lib/authRedirect.ts`: 로그인 화면과 보호 route guard가 공유하는 안전한 내부 `next` 계산과 이동
- `components/pages/simulation/simulation2/pfmAuthGate.tsx`: verified PFM route guard
- `hooks/useCmsAdminUser.ts`: CMS edit route의 8초 admin 확인
- `components/pages/admin/AdminPage2.tsx`: CMS page/member/alumni 목록과 편집 화면 전환. `/cmsl20043?tab=cms-content`의 명예교수 하위 탭은 `emeritus.profiles[]`를 공개 순서대로 보여주고 신규 등록, 개별 수정·삭제, 순서 변경으로 진입시킨다.
- `components/pages/admin/AdminMobileTabNavigation.tsx`: `/cmsl20043`의 mobile 전용 icon trigger와 modal button chooser, tab label mapping을 소유한다. `Tabs` primitive context에 의존하지 않고, 현재 URL-backed `AdminTab`과 선택 callback을 받아 모든 관리 목적지를 제공한 뒤 modal을 닫는다.
- `components/common/MobileExpandableListItem.tsx`: 모바일 목록의 summary, icon-only disclosure, 접힌 metadata/action 영역만 표현한다. `compact` density는 관리자 화면에 카드 배경·모서리 대신 항목 하단 수평선을 둔다. `attached-card` detail presentation은 CMS 자산을 제외한 관리자 더보기를 원본 항목 하단에 결합한 detail/action card로 렌더하며, 14px summary·13px detail·36px icon control을 적용한다. 조회·선택·mutation intent와 데이터를 소유하지 않고 각 관리자/CMS/피드백 화면이 전달한다.
- `components/pages/admin/AdminPublicationPopupsPanel.tsx`: `/cmsl20043?tab=publication-popups`의 논문 팝업 목록·등록·수정·삭제 전환을 소유한다. mobile에서는 compact icon action으로 같은 기능을 제공한다.
- `components/pages/cms/EditEmeritusProfessorPage.tsx`: 명예교수 한 명의 등록·수정 form. 경력을 제외하는 `EmeritusFacultyProfileEditor`와 asset picker를 조립하고, 기존 page/profile의 알 수 없는 JSON field를 보존한 채 전체 ordered `profiles[]`를 저장한다.
- `components/pages/admin/AdminPage3.tsx`: admin query/mutation 조립과 `publication-popups`를 포함한 최상위 tab URL state. Simulations tab은 기본적으로 전체 폭 목록만 렌더링하고, URL `simulationId` 선택이 있을 때 Simulation/Job/Result 상세 모달과 Result metadata/field/file catalog를 연결
- `components/pages/admin/adminSimulationsPanel.tsx`: Simulation filter·페이지네이션·요약 목록을 표현하고 명시적인 상세 보기 intent만 page 경계로 전달
- `components/pages/admin/adminSimulationDetailPanel.tsx`: 선택 Simulation의 읽기 전용 metadata와 Job/Result panel을 상세 모달의 `Overview | Jobs | Results & Visualization` tab으로 조립한다. Mobile/Tablet은 같은 tab을 가로 스크롤로 제공하고 조성/파라미터는 독립 disclosure 안의 Markdown 프로필로 표시한다. 제출 요청 JSON 미리보기는 표시하거나 조회하지 않는다.
- `components/pages/admin/AdminParameterProfile.tsx`와 `adminParameterProfileDocument.ts`: 현재 Simulation과 Job 제출/최종 snapshot을 읽기 전용 Markdown 문서로 변환·표현한다. 기존 parameter label 사전을 재사용하고 배열 순서와 숫자/boolean/문자열 값, 미지정/빈 값 구분을 유지한다. 확인되지 않은 단위·기본값·실행 입력은 생성하지 않는다.
- `components/pages/admin/adminSimulationJobsPanel.tsx`: 실제 실행 입력은 공용 `JobInputPreview`와 `/jobs/{jobId}/input` adapter로 읽는다. `JobDetail.inputFile`의 제출 요청 JSON은 표시하지 않으며 제출/최종 프로필은 각각 해당 snapshot만 사용한다.
- `components/pages/admin/useAdminInputPreview.ts`: 기존 제출 요청 snapshot mutation 호환 모듈. 현재 관리자 화면에서는 사용하지 않는다.
- `components/pages/admin/useAdminSimulationEvents.ts`: 선택 Simulation WebSocket의 전체 snapshot을 Admin Query cache에 투영하고 선택 Job event/Result readiness의 one-shot HTTP 보강과 수동·visible/focus refresh를 소유
- `components/pages/admin/useAdminResultMaterializationRecovery.ts`: terminal Job별 Result 생성 확인과 ordered convergence를 취소 가능한 bounded async promise로 실행하는 recovery owner
- `components/pages/simulation/experiments/useExperimentSimulationEvents.ts`: 현재 Experiment page의 Job 미확인·active Simulation 구독 집합, 연결 오류와 terminal/page cleanup을 소유
- `lib/simulationEventQueryCache.ts`: 검증된 Simulation event를 exact detail/Job Query cache에 투영하고 filtered Simulation summary 목록은 직접 변형하지 않고 invalidation 필요 여부를 반환
- `components/pages/admin/useCmsRecordDelete.ts`: CMS resource별 삭제 lock, pending/error와 query invalidation
- `components/pages/admin/admin*Panel.tsx`: resource별 표현과 interaction
- `components/pages/admin/adminSimulationResultsPanel.tsx`: Result 목록·상세·field/file 탐색과
  선택 Result의 browser vtk.js 진입점. Result detail은 `Summary | Fields & Files | Visualization` tab으로 분리한다. 선택 Result의 authoritative field catalog를 우선하고 catalog 확인 전에는 detail summary field만 임시 후보로 사용한다. 파일 목록은 읽기 전용 metadata이며 다운로드 action은 제공하지 않음
- `components/pages/admin/AdminResultVisualization.tsx`: Admin Result를 실행 탭의 공용 `VisualizationWorkbenchView → ResultWorkspace` 조립에 연결하는 UI adapter. Result/Job/field, fullscreen 상태와 tools/status portal을 전달한다. `preferExternalVisualizationTools`와 별도 tools portal을 함께 연결하여 분석 도구가 canvas의 flex 높이를 차지하지 않게 한다. `AdminResultVisualization.module.css`는 Desktop의 canvas/독립 스크롤 sidebar, 1024px 미만의 도구 열기·닫기 overlay와 fullscreen 크기를 소유한다. Explorer를 렌더하지 않는 viewer mode에는 summary를 만들지 않고 `null`을 전달한다.
- `components/pages/admin/adminUrlState.ts`: query string ↔ admin view state의 pure mapping

Admin panel은 TanStack Query result와 callback을 props로 받는다. endpoint와 mutation body는 `lib/api/admin.ts`, `lib/api/results.ts`, `lib/api/cms.ts`, `lib/api/feedbackForms.ts`가 소유한다. Admin의 타 사용자 active Job은 `useAdminSimulationEvents`가 선택 Simulation의 WebSocket lifecycle과 HTTP 보강을 소유하고, terminal Result materialization은 `useAdminResultMaterializationRecovery`가 presentation과 분리된 async lifecycle로 수렴시킨다. Experiment query 조립과 page-scoped 구독 집합은 `useExperimentDashboardData`와 `useExperimentSimulationEvents`로 분리한다. 두 event owner는 `simulationEventQueryCache.ts`의 exact cache projection을 공유하며 status filter가 적용된 Simulation 목록은 직접 변형하지 않고 실제 summary 전이에 한 번 invalidate한다. Server animation/composite/export는 확인된 대체 계약이 없어 노출하지 않는다.

`hooks/useNodeMonitoringQueries.ts`는 count/CPU HTTP bootstrap과 수동 refresh를 소유하고 node
event의 통합 snapshot을 두 TanStack Query cache에 원자적으로 반영한다. Node 표현 panel은 query
view model만 받고 WebSocket URL이나 token을 알지 않는다.

### Simulation workbench

수동 파라미터의 dictionary/template 원본 변환은 서버 응답을 그대로 보존한다.
Desktop·Mobile의 새 수동 draft와 template 선택에 따른 초기화는 현재 dictionary/template의
ordered `requestPayload.parameters`를 복사하며 고정된 프런트엔드 기본값을 덮어쓰지 않는다.
`Simulation2Page`는 서버 제공 baseline과 호환 draft 복원·파일/과거 실험 가져오기·명시적 빈 입력을
구분하고, UI component와 API adapter는 별도 값 보정 정책을 소유하지 않는다.
사용자가 변경하거나 비운 값은 저장/미리보기까지 유지하며 Phase 목록 편집에서도 두 번째 상을 강제하지 않는다.
`parameterVisibility.ts`는 `NPHAT`(없으면 입력된 Phase 값)에서 활성 상 개수를 파생하며,
`ParameterPanel`은 이를 `ParameterListFieldEditor.controlledVisibleCount`로 전달한다.
NG/CYCLE 묶음은 활성 상마다 빈 행까지 표시하고 개별 추가·삭제는 제공하지 않는다.
범위 밖 canonical 행과 값은 상태에 보존하며, 다른 반복 입력의 기존 추가·삭제는 유지한다.

```text
Simulation2Page
  PfmWorkbenchLayout
    left: SimulationTreeSidebar
      BulkSessionDeleteDialog
    mainStage
      WorkbenchTabs
        Desktop: Chat / Parameters (resizable split)
        Mobile: Chat | Parameters (independent tabs)
        ChatWorkbenchView
        ParametersWorkbenchView
        VisualizationWorkbenchView
          ResultWorkspace(viewer)
        ResultExplorerWorkbenchView
          ResultWorkspace(explorer)
        NodeMonitoringQueryPanel
      JobLogConsolePanel
        WorkbenchBottomPanel
        JobLogTargetSelect
    right: ContextPanel
      ContextPanelSection
      ResultContextPanel
        JobResultListCard(compact)
      VisualizationContextPanel
        RunProgressSection
```

| 모듈 | 소유 책임 |
| --- | --- |
| `Simulation2Page.tsx` | 선택된 session/simulation/job/result와 direct viewer를 하나의 workflow로 조정한다. 첫 message HTTP snapshot 뒤 chat event를 병합하고 catalog version 변경에서는 server-owned template/TDB data만 무효화한다. LLM message를 보내기 직전 적용된 canonical parameter baseline을 session/message별 browser memory에 보관하고 terminal chat reconciliation의 fresh Simulation snapshot과 비교한 UI-only highlight를 소유한다. URL session 복원은 같은 generation의 Job snapshot이 준비될 때 최종 상태를 반영한다. Visualization Result 후보와 명시 선택은 공유 Result snapshot에서 파생하며 Job 로그 선택은 Result/monitor 선택과 분리한다 |
| `WorkbenchTabs.tsx` | Chat, Parameters, Results, 컴퓨팅 자원 최상위 탭과 Results 2차 내비게이션의 조립·접근성 경계를 소유한다. Desktop 상단 navigation의 Workspace·primary tab·우측 action은 공통 control 높이(탭·버튼·클릭 영역·아이콘 토큰의 최댓값, touch 최소 44px), 하단 경계, 아이콘 크기와 글자 크기·줄높이를 공유해 수직 중심선을 맞춘다. Mobile 상단 action과 하단 navigation 배치는 별도로 유지한다. Desktop에서는 Chat / Parameters 통합 작업면 안에 왼쪽 `ChatWorkbenchView`, 가운데 8px resize separator, 오른쪽 `ParametersWorkbenchView`를 동시에 유지한다. 비율은 browser-local 저장값을 복원하며 미저장 시 50:50이고 pointer drag와 좌우 방향키 또는 Home/End로 변경한다. 양쪽 최소 폭은 현재 main-stage에서 20%·96px·280px 상한을 조합해 동적으로 제한하되 원래 저장 비율은 유지한다. Mobile portrait와 낮은 landscape에서는 Chat과 Parameters를 각각 전체 main-stage를 사용하는 독립 탭으로 분리하고 bottom navigation에도 각각 한 개의 item을 둔다. 두 mobile tab은 방문 뒤 mount 상태를 유지하며 같은 page workflow와 parameter draft를 공유한다. Desktop breakpoint로 복귀할 때 Parameters 선택은 통합 Chat / Parameters 탭으로 정규화한다. Mobile에서는 simulation 이름 한 줄을 표시하는 compact top bar와 safe-area를 반영한 아이콘 bottom navigation으로 전환하며 Chat·Parameters·실행·컴퓨팅 자원에 브라우저 설정 전용 페이지 탭을 추가한다. 설정 선택 상태는 primary workflow tab state와 분리하고 Desktop breakpoint로 복귀하면 닫는다. 선택 세션의 API `SimulationStatus`가 있으면 Results label 옆에 session 행과 동일한 status dot을 표시한다. Results 공용 footer에는 현재 실행 Job의 일시중지·재개를 `중단` action 바로 왼쪽에 표시한다. 현재 Job이 취소 가능할 때 `중단` action은 Run 바로 왼쪽에 표시한다. Run split button의 본문은 자동 실행을 즉시 시작하고, 분리된 위쪽 화살표는 자동 실행과 수동 MPI 설정을 고르는 dropdown을 연다. 이 동작은 Desktop과 Mobile의 공용 footer에서 동일하다. Visualization 전체 화면에서는 viewer를 재마운트하지 않고 1차 tab navigation, Workspace·로그아웃을 포함한 navigation action과 Results 실행 footer를 숨긴다. Parameters의 category 내비게이션 배치는 `ParametersWorkbenchView`에 위임한다 |
| `workflowTypes.ts` | 화면 workflow view model과 stage enum |
| `workflowMappers.ts` | backend simulation/job status를 workflow로 변환하고 실행 중 Job의 `mpiNodes`에서 중복 없는 노드 이름을 파생 |
| `workflowHelpers.ts` | 저장 가능 조건, error/warning 표시 모델과 uncertain/terminal bounded recovery 상수 |
| `chatMessageState.ts` | API message DTO를 UI message view model로 변환하고 authoritative snapshot과 optimistic message를 server/client identity로 병합 |
| `useChatMessageOperations.ts` | session별 `{clientMessageId, phase, knownServerMessageIds}` operation과 authoritative pending session 집합을 소유하고 draft/message reconciliation을 수행 |
| `useChatSessions.ts` | sidebar session 목록, pagination과 삭제 방식이 명시된 단건 mutation reconciliation의 단일 조회 owner. 외부 refresh/invalidation은 현재 표시 page를 재검증하고 검색 조건 전환만 page 1로 초기화한다 |
| `useBulkChatSessionDeletion.ts` | 다중 삭제 modal 전용 session page 조회와 동일 `soft|hard` 방식의 단건 DELETE 순차 조합을 소유한다. 삭제를 자동 재시도하거나 병렬화하지 않고 session별 성공·실패 및 진행 상태를 내부 service result로 집계한 뒤 modal 목록을 한 번 재검증 |
| `useSimulationList.ts` | sidebar용 simulation summary catalog와 pagination의 단일 조회 owner. Optional `status` query를 모든 page에 적용하고 다른 상태가 섞인 응답은 게시하지 않음 |
| `useSimulationJobResults.ts` | 선택 Simulation의 Job/Result 목록 단일 owner. 최초/manual HTTP 뒤 Simulation `jobs` event의 전체 snapshot을 적용해 복수 active Job을 보존하고 새 `resultReadyJobIds`에서 Result 목록을 한 번 갱신한다. 초기 복원 중 Job snapshot 오류는 부분 Simulation 상태로 낮추지 않으며 명시적 refresh가 같은 owner에서 복원을 재개한다 |
| `useJobMonitorSession.ts` | 선택 Job의 `status,outputs` WebSocket, signal별 ordered events/detail HTTP snapshot, terminal bounded convergence, cleanup과 stale response 방지 |
| `SimulationTreeSidebar.tsx` | Desktop·Mobile 모두 session 바로 아래 Job 목록을 표시하며 Simulation 이름·선택 행은 노출하지 않는다. 연결된 Simulation이 없거나 Job이 없으면 Job 없음 안내를 표시한다. Simulation ID는 내부 조회·페이지네이션·Job 선택/취소/이름 변경의 연결 정보로 유지하고 Job 선택과 completed Result 열기 intent를 page에 전달한다. 펼친 비현재 소유 Simulation은 각 Simulation event 구독으로 Job/부모 snapshot을 유지한다. 색상 status dropdown은 `useSimulationList`의 서버 필터 결과와 `linkedSimulationId`를 결합하고 `simulationStatusPresentation.ts`로 Results 탭과 같은 표현을 사용한다. PC fine-pointer hover/focus에서는 300ms 뒤 sidebar 밖 portal로 해당 Job의 마지막 확인 PNG와 별도 input-payload의 실제 입력 파라미터를 표시한다. Job 행과 portal 사이의 좁은 이동 영역을 유지하고 두 영역을 모두 벗어나면 450ms 후 닫는다. 팝업 우측 상단에서 표시된 비-null 입력값을 이름 = 값 형식으로 복사하며, 선택·VTK 렌더링·모바일 UI를 변경하지 않는다 |
| `simulationStatusPresentation.ts` | API `SimulationStatus`별 filter control과 공용 status dot의 색상 class를 정의해 Sidebar와 Workbench tab의 표현 drift를 방지 |
| `SessionDeletionTypeSelector.tsx` | 단일·다중 삭제 dialog가 공유하는 `soft` 표시 삭제와 `hard` 영구 삭제의 의미·선택 표현. API 호출과 삭제 lifecycle은 소유하지 않음 |
| `BulkSessionDeleteDialog.tsx` | sidebar와 분리된 page 목록에서 checkbox 선택을 page 간 보존하고, 선택 집합 전체에 적용할 `soft|hard` 방식을 재확인하는 2단계 modal UI를 소유한다. `hard`만 exact `영구 삭제` 입력을 요구하며, 일부 실패 시 실패 session과 사유 및 선택 방식을 남겨 명시적으로 다시 시도할 수 있게 함 |
| `ChatPanel.tsx` | chat message 입력/전송/feedback, assistant 응답 대기와 assistant message의 `pending|completed|failed` 상태를 표시. Composer는 현재 LLM message 요청 중에만 잠기며 active Job monitor의 loading 상태와 독립적으로 동작한다. Mobile에서는 Workspace와 중복되는 세션 제목·관리 header를 숨기고, 진행 중인 제목 편집·삭제·오류가 있으면 표시를 유지한다. 가로 모드의 공통 CardContent 여백도 제거하고 44px부터 늘어나는 composer를 bottom navigation 위에 둔다. 메시지 본문과 오류 안내는 텍스트를 유지한다 |
| `ContextPanel.tsx` | 탭 panel의 mount 유지와 `ContextPanelActive`를 소유하며 layout의 열림 상태와 활성 탭을 함께 전달한다 |
| `ContextPanelSection.tsx` | VS Code Explorer를 기준으로 한 우측 sidebar 전용 평면형 disclosure. 왼쪽 chevron, full-width section header, keyboard toggle과 `aria-expanded/controls`를 제공하고 기본적으로 닫힌 content도 mount한 채 `hidden`으로 전환해 draft, 실행 요청과 VTK portal 상태를 보존한다. 입력 미리보기는 `unmountOnCollapse`로 접을 때 조회를 정리한다. Stable preference key로 마지막 open 상태를 복원함 |
| `ContextInformationDisclosure.tsx` | 우측 sidebar의 technical resource identity를 기본 비노출 상태로 유지하고, 비버튼 `i` 아이콘의 hover 또는 keyboard focus에서 접근 가능한 UUID 미리보기 tooltip으로 표시. Tooltip은 트리거부터 화살표 꼬리까지 끊기지 않는 pointer 영역을 가진 말풍선이며, 본문에서 UUID를 선택·복사하는 동안 hover/focus 상태를 유지한다 |
| `RunProgressSection.tsx` | 실행 탭 우측 `VisualizationContextPanel`의 첫 disclosure에서 simulation status/events/error를 표시한다. 최근 실행 event는 message 아래에 canonical `createdAt`을 현재 언어와 browser 시간대로 변환한 날짜·초 단위 시각을 함께 표시한다. Simulation/Job UUID는 기본적으로 숨기고 `i` 아이콘 hover/focus 미리보기에서만 표시하며, 중복되는 결과·실행 action과 Parameter 검토·수정 및 새 simulation 실행 action은 소유하지 않음 |
| `InputFilePreviewDialog.tsx` | Profile 또는 Job 미리보기가 받은 동일한 input 원문을 별도 조회 없이 viewport 크기의 읽기 전용 modal로 확대한다. Dialog focus/Escape/복귀 경계와 local open state를 소유하고 원문 자동 줄바꿈, 내부 세로 scroll을 유지하며, 원문이 무효화되면 열린 modal을 닫는다 |
| `JobInputPreview.tsx` | 실행 sidebar의 Job 선택 다음, 뷰어 도구 이전에 독립 `AA_PFM_Input Preview` disclosure를 표시한다. Desktop은 파일명과 최대 320px 본문, Mobile은 간결한 metadata·아이콘 action과 최대 `min(28dvh,12rem)` 본문을 사용한다. 공통 코드 뷰어·전체 화면 modal을 재사용하고 Job 변경 시 이전 modal을 닫는다 |
| `useJobInputPreview.ts` | 활성 선택 Job의 공유 조회 상태를 React에 연결하고 현재 ready 원문의 명시적 TXT 다운로드를 제공한다. DTO·경합 정책은 아래 coordinator에 위임한다 |
| `jobInputPreviewRequest.ts` | Job별 단일 entry에서 준비 metadata·활성 요청을 소유한다. 제출 시도별 시작 조건, 요청 병합, 상세 재조회·30초 deadline·오류 분류·취소를 조정하고 기존 활성 Simulation WS를 사용한다 |
| `ResultContextPanel.tsx` | Result 탐색 sidebar에서 공유 Result 목록을 compact disclosure로 표시한다. 중앙 Result Explorer 및 시각화 화면과 중복되는 결과 작업 action은 표시하지 않음 |
| `WorkbenchBottomPanel.tsx` | main stage 폭을 그대로 사용하는 흰색 기반 범용 하단 tab surface. 제어/비제어 disclosure와 pointer·keyboard 세로 resize를 소유하고, 좌우 sidebar sash와 같은 inset 배경·grip·hover/focus 상태의 접근 가능한 가로 separator를 제공하며 닫힌 content도 mount한 채 `hidden` 처리 |
| `JobLogConsolePanel.tsx` | hook의 과거→최신 로그 view model을 표시한다. Desktop에서는 높이 조절 가능한 흰색 하단 panel을 사용하고, Mobile에서는 시각화 바로 아래의 작업 로그 버튼과 화면 하단에서 올라오는 modal sheet를 사용한다. 두 presentation 모두 `JobLogTargetSelect`와 수동 새로고침을 제공하고, 맨 위 scroll에서 과거 50줄 window load를 요청한다. 과거 section이 하나씩 prepend될 때마다 직전 `scrollHeight`와 위치를 새 anchor로 갱신해 읽던 지점을 누적 보존한다. 완결 section 전에는 recent-lines를 표시하고 아직 Lab Job ID 또는 로그가 없으면 정상 empty를 표시하며, 과거 로드만 실패하면 follow 상태와 분리된 overlay retry를 제공한다. Visualization 하위 탭에 진입하거나 Mobile presentation으로 전환할 때는 viewer 가용 영역을 우선하도록 닫힌 상태로 시작한다 |
| `JobLogTargetSelect.tsx` | 현재 chat session의 공유 Job snapshot을 UI option으로 받아 자동 대상 또는 특정 Job 하나를 선택한다. Job 제목·번역된 status·짧은 UUID를 표시하고 keyboard/typeahead, compact touch trigger를 제공하며 API 조회와 Result/Job workflow selection은 수행하지 않는다 |
| `jobLogSnapshotService.ts` | Count-stable 최신 section 후보, 마지막 UI 표시 section과 50줄 과거 window 조립을 소유한다. Runtime gap은 마지막 표시 index 다음부터 오름차순으로, 과거 window는 현재 최소 index부터 내림차순으로 읽으며 두 경로 모두 각 응답 직후 진행 callback을 보낸다. 과거 보강 실패는 이미 표시한 원문을 숨기지 않는 별도 `olderError` 결과로 반환한다 |
| `useJobLog.ts` | `jobLogSnapshotService`와 exact recent-lines/section/count/cursor REST adapter를 bootstrap/recovery에 사용하고 active Job은 `log_section|log_updates` WebSocket으로 follow한다. 완결 section이 없으면 recent-lines를 변환하고, backlog를 즉시 drain하며 reset·completion·non-append·cursor 이상은 strict snapshot으로 복구한다 |
| `jobLogMemoryCache.ts` | Job UUID별 탭 memory cache. Stable `section_id`별 본문/cursor/revision과 `0`에서 최신 방향으로 증가하는 stable section index, API가 확인한 전체 section 수, UI에 연속적으로 게시한 최신 index와 snapshot ready 상태를 분리한다. Target 최신 index까지 도달하기 전에는 cursor를 노출하지 않는다. Append batch는 표시된 최신 index의 원문 끝에 선행 newline을 유지해 원자적으로 이어붙이고 낮은 revision은 무시한다 |
| `workbenchPreferencesStorage.ts` | 구조적 disclosure의 stable key와 version 1 `localStorage` schema를 소유한다. UI component에는 boolean read/write 계약만 제공하며 malformed payload·storage 제한은 기본값으로 안전하게 낮춤 |
| `workbenchSettingsStorage.ts` | version 9 UI/shortcut/VTK 저장 schema, version 1~8 migration, 검증·fallback을 소유한다. 서버 전송 `vtkTransferGzip` 기본 true, 이전 로컬 압축 설정 제거. UI만 import/export/reset한다 |
| `useWorkbenchSettings.ts` | `UIPreferencesProvider`가 단일 state hook을 mount하며 IDE 소비자는 공유 snapshot과 action을 사용하며 공개 페이지의 optional 소비자는 기본값을 사용한다. UI, shortcut, 기존 VTK 설정을 같은 저장 경계로 갱신한다 |
| `workbenchShortcuts.ts` | 탭·창·분석 도구 action과 기본키를 한 catalog에서 정의한다. 저장값 보완, 중복 검증과 physical key 해석을 UI에서 분리한다 |
| `useWorkbenchKeyboardShortcuts.ts` | 공유 catalog의 탭·창·분석 도구 단축키를 활성 owner의 handler로 연결한다. 입력 control·contenteditable·조합·반복·메뉴·modal에서는 실행하지 않고 권한이 없는 Node Monitoring 전환은 무시한다 |
| `WorkbenchSettingsDialog.tsx` | IDE 전용 2-pane Modal과 Mobile 설정 page 진입점을 소유한다. `SettingsWorkspace`가 7개 카테고리 선택/search/master-detail을, `SettingsSidebar`/`SettingsContent`가 좌측 탐색과 우측 상세를, `SettingsRow`/`SettingsSection`이 행과 열린 section 표현을 소유한다. 기존 preference state/action을 재사용한다 |
| `WorkbenchHelpMenu.tsx` | Desktop에서는 첫 진입의 browser-local tutorial prompt를 조정하고 `체험형 튜토리얼|기능 설명` dropdown을 제공한다. 최초 안내에서 시작을 선택하면 전체 화면 tutorial을 열고, 시작·건너뛰기·닫기 모두 안내를 처리한 것으로 저장한다. Tutorial prompt/dialog의 초기화·표시 상태를 page coordinator에 알려 Results 플로팅 채팅 안내가 동시에 나타나지 않게 한다. Mobile에서는 기능 설명 action과 dialog만 렌더링해 tutorial state와 mock workbench를 mount하지 않으며 최초 안내 상태도 소비하지 않는다 |
| `MobileWorkbenchToolbarMenu.tsx` | Mobile compact top bar의 More action과 bottom sheet를 소유하고 새로고침·Sheet·도움말·로그아웃 같은 기존 보조 action node를 재사용한다. 설정은 이 Sheet가 아니라 Mobile bottom navigation의 독립 page가 소유한다 |
| `useMobileWorkbenchPresentation.ts` | `<=767px` portrait 계열과 낮은 phone landscape를 하나의 mobile workbench media contract로 제공한다 |
| `WorkbenchHelpDescriptionDialog.tsx` | 파라미터·실행·결과 분석·시각화 cache의 실제 사용 개념을 읽기 전용으로 설명하며 workflow나 server state를 변경하지 않는다 |
| `WorkbenchTutorialDialog.tsx` | 실제 API adapter와 workflow store를 연결하지 않는 독립 연습 상태와 단계 안내를 소유한다. Dialog surface는 여백·최대폭·모서리 없이 browser viewport의 100%를 사용하고 내부에 production workbench presentation 조합을 배치한다. Workspace 열기/세션 선택/고정 panel 닫기 → 모의 LLM 초안 → 통합 Parameters 검토 → Results → 자동 Run/Job 시각화 → 둘째 줄 timestep → 분석 순서를 진행한다. 각 안내는 단계 목적과 실제 동작·주의점을 함께 제공한다. 안내 카드 기본 폭은 546px이며 720px 이하에서는 490px을 상한으로 사용하고 viewport 여백 안으로 제한한다. 높이는 콘텐츠에 따른 자동 높이를 사용하며 viewport 높이 상한을 넘으면 내부 스크롤한다. 본문은 14px, 상세 제목·목록은 13px, 모의 실습 주의 문구는 12px, 클릭 안내는 13px이며 본문·상세 회색은 #374151, 상세 제목은 #1f2937을 사용한다 |
| `WorkbenchTutorialMockSurface.tsx` | `PfmWorkbenchLayout`, `WorkbenchTabs`, `ChatPanel`, `ParametersWorkbenchView`, `ParameterSectionTabs`, `VisualizationWorkbenchView`, `VtkViewerToolbar`, `ContextPanel`, `RunProgressSection`, `JobLogConsolePanel`을 production과 같은 구조로 조립하고 mock view data와 local callback만 주입한다. Results footer는 production과 동일하게 본문을 누르면 자동 실행하고 분리된 위쪽 화살표에서 자동/MPI 수동 실행을 고르는 split button을 표시하며, 시각화 selector는 Result가 아니라 Job을 값으로 사용한다. Parameter field와 context section도 production CSS module을 사용하며 network, workflow cache와 persistent disclosure write는 비활성화한다 |
| `workbenchTutorialSteps.ts` | 튜토리얼 target과 단계별 제목·본문·상세 설명 translation key를 선언하는 순수 단계 명세다. 화면 렌더링과 진행 순서를 분리해 target 누락과 설명 불일치를 줄인다 |
| `workbenchTutorialPromptStorage.ts` | `pfm-workbench-tutorial-prompt-v1`의 `pending|handled` schema 검증과 읽기·쓰기를 소유한다. 첫 Desktop 진입은 `pending`을 만들고 사용자 응답 뒤 `handled`로 바꾸며 storage 실패를 UI 밖으로 전파하지 않는다 |
| `WorkbenchTutorialSpotlight.tsx` | 전체 viewport Dialog portal의 tutorial 작업영역 callback ref가 실제 DOM에 연결된 뒤 현재 target bounds를 측정하고 작업영역 안으로 clamp한 네 방향 dim 영역과 focus frame을 렌더링한다. 단계 직후 target이 늦게 mount되거나 panel transition으로 이동하는 경우에도 DOM mutation·transition 안정화 구간을 추적하며, resize·내부 scroll에서도 다시 측정한다. 안내 카드는 target 반대 사분면에 배치한다 |
| `floatingChatFirstUseStorage.ts` | `pfm-floating-chat-first-use-v1`의 `pending|handled` schema를 검증한다. Results에서 안내가 시작되면 `pending`을 유지하고 실제 플로팅 채팅 버튼으로 popup을 연 뒤에만 `handled`로 바꾼다 |
| `FloatingChatFirstUseSpotlight.tsx` | 실제 `FloatingChatPopup` trigger bounds와 drag·resize·fullscreen 이동을 추적해 네 방향 dim layer, 원형 focus frame과 안내 카드를 portal로 렌더링한다. 강조 구멍만 pointer 입력을 통과시키며 별도 닫기 action은 소유하지 않는다 |
| `FloatingChatPopup.tsx` / `useFloatingChatResize.ts` | 기존 이동 가능한 trigger에 붙은 채팅창의 모서리 resize handle과 pointer/keyboard 크기 조절을 제공한다. Hook은 선호 크기와 resize gesture만 소유하며 chat/workflow state를 변경하지 않는다. 기본 440×620px, 최소 320×320px를 기준으로 실제 가용 공간에 제한하고 trigger 반대편 모서리로 확장한다. Desktop·Mobile 모두 viewport 여백과 trigger 간격을 유지하며 Mobile touch target은 44px이고 visual viewport resize/scroll에 대응한다. 닫기·다시 열기 동안 크기를 유지하되 새로고침 후에는 기본값을 사용한다 |
| `usePersistentWorkbenchDisclosure.ts` | hydration 뒤 저장된 open 값을 복원하고 이후 사용자 disclosure 변경을 storage adapter에 반영하는 표현 상태 hook |
| `WorkbenchActionErrorPopup.tsx` | 파라미터 저장·실행을 포함한 workbench action 오류를 ContextPanel 밖의 viewport 우측 하단에 표시하고, 상세 원인과 접근 가능한 닫기 action을 제공. 팝업 높이는 `min(26rem, 50dvh)`로 제한하며 제목·닫기 action은 고정하고 긴 메시지·상세 영역만 내부 scroll한다. Runtime parameter literal은 표시하지 않음 |
| `VisualizationContextPanel.tsx` | Result UUID를 기본적으로 숨기고 `i` 아이콘 hover/focus 미리보기에서만 표시한다. PC 관리자는 현재 Simulation의 `runningNodes`를 보조 조회하고 일반 사용자는 실행 중 Job의 `mpiNodes`를 사용하며, 결과 요약 카드의 Job Status 옆에 실행 노드를 표시한다. Mobile에서는 노드 영역을 표시하지 않고 관리자 조회도 하지 않는다. Desktop에서 Result 선택과 뷰어 도구 disclosure를 조립하며, Mobile에서는 Result 선택 section을 렌더링하지 않고 상단 toolbar의 전용 Sheet 진입점에 위임한다. 필드 선택·기존 VTK 분석 도구·전기화학 전위 분석은 하나의 뷰어 도구 disclosure 안에 순서대로 배치하고, 각 영역 사이에 24px 외부 간격과 divider 뒤 20px 내부 여백을 두며 divider는 일반 border보다 대비가 높은 `--pfm-border-strong`을 사용한다. 필드 선택과 전기화학 전위 분석은 VTK 분석 도구 종류 select의 option으로 합치지 않는다. 좁은 우측 sidebar의 VTK tool portal은 현재 도구의 아이콘과 이름을 표시하는 sticky select navigation을 사용하고 option은 기존 7개 분석 도구로 한정한다. 넓은 inline viewer는 기존 전체 tab bar를 유지한다. 타임스텝 이동 간격과 상태 section은 제공하지 않으며 기본 이전·다음 이동과 slider는 viewer toolbar가 소유한다. 전체 화면 action은 소유하지 않으며 복합 뷰어 도구 disclosure가 닫혀도 custom field draft, 전기화학 전위 요청과 VTK tool portal target을 mount 상태로 유지한다 |
| `VisualizationResultSelector.tsx` | Desktop에서는 선택란의 Job 제목과 짧은 UUID로 대상을 표시하며 별도의 Viewing 배지를 렌더링하지 않는다. 우측 Visualization context panel에서 현재 Simulation의 모든 Job을 제목·짧은 Job UUID·제출 시각·Result 준비 여부로 표시한다. Dropdown은 Job ID를 값으로 사용하며 변경 즉시 page controller가 해당 Job의 최신 Result를 열도록 요청한다. 명시 선택이 없을 때 page controller가 최신 active Job, 그다음 전체 최신 Job을 기본값으로 제공하고 사용자가 고른 과거 Job은 목록 갱신에도 유지한다. 별도 열기·닫기·준비 취소 action은 제공하지 않는다 |
| `MobileVisualizationResultSelector.tsx` | Mobile에서도 Viewing 배지를 렌더링하지 않으며 선택된 Job은 기존 체크 표시와 선택 배경으로 구분한다. Mobile 시각화 상단 toolbar의 아이콘 버튼과 화면 하단 Job 선택 Sheet를 제공한다. Desktop selector와 같은 기본 선택 우선순위, Job option과 즉시 선택 callback을 사용하고 API/state를 직접 소유하지 않는다. Result가 없는 Job도 touch list에 유지하며 선택하면 Sheet를 닫는다 |
| `ParametersWorkbenchView.tsx` | Parameters의 category navigation, 독립적으로 scroll되는 editor 본문과 고정 하단 action bar를 조립한다. Desktop은 이름을 표시하는 9rem/아이콘만 표시하는 3.75rem 좌측 rail을 유지한다. Mobile은 rail을 상단 section selector로 대체하고 editor를 한 열 전체 폭으로 배치한다 |
| `ParameterSectionTabs.tsx`, `ParameterSectionSelector.tsx` | Input setup, Profile과 동적 parameter category의 동일한 선택 state를 Desktop vertical tablist와 Mobile bottom sheet selector로 각각 표현한다. 실제 section 순서와 이름을 유지하며 parameter 개수 같은 보조 정보는 노출하지 않는다. 서버 diagnostic이 REVIEW_REQUIRED이고 값이 있는 field(진단 없는 legacy는 값이 있는 AI_GENERATED/REVIEW_REQUIRED)가 있는 category는 Desktop marker와 Mobile `검토 필요` badge 및 접근 가능한 label로 표시한다 |
| `ParameterProfilePanel.tsx`, `parameterProfile.ts`, `physicalProfileSummary.ts` | 초안을 우선하고 빈 값은 template 기본값으로 보완한다. 전체 나열 대신 합금계·상·영역·공정·계면 에너지·핵생성·확산·이방성의 명시적 물리 조건만 요약한다. MPI, 성능, 출력 옵션, 파일 경로와 알 수 없는 identity는 제외한다. 수치 원문을 보존하며 단위 변환·잔량·인출 속도 등 미확인 파생값을 추정하지 않는다. 한영 라벨은 화면 언어를 따르고 원소·상은 변형하지 않는다. GFM 렌더링과 동일 원문 복사, 전체 입력용 AA_Input 전환을 유지한다. Profile 전환은 API·저장 side effect를 만들지 않는다 |
| `InputFilePreview.tsx` | Profile의 AA_Input 표시와 기존 전체보기·복사·다운로드를 조립한다. 미저장·로딩·오류 시 오래된 원문을 숨기고 action을 비활성화하며, 서버 렌더링이나 저장을 직접 실행하지 않는다. 긴 줄은 표시 폭 안에서 개행하고 원문은 보존한다 |
| `TextCopyButton.tsx` | exact text를 Clipboard API 또는 textarea fallback으로 복사하고 label 표시 여부와 접근 가능한 성공·실패 live feedback을 제공하는 공통 Presentation 컴포넌트 |
| `ParameterListFieldEditor.tsx` | 반복 parameter를 쉼표 문자열 없이 canonical 행별 input으로 표시한다. `+`와 삭제 action은 API dictionary가 제공한 기존 identity 범위 안에서 visible row를 늘리거나 값을 앞으로 당기며, 새 input identity는 합성하지 않는다. 반복 행은 관계 metadata가 지정한 field size를 사용하고 확인된 toggle은 checkbox, 고정 선택지는 select로 편집한다. 서버가 검토 대상으로 표시한 canonical `inputName`별 실제 control에 굵은 primary 테두리와 검토 완료 버튼을 표시한다 |
| `ParameterPanel.tsx` | API ordered parameter를 동적 12-category Map으로 구성하고 선택한 category panel만 렌더링하되 내부 phase count `NPHAT`는 숨기는 manual parameter editor. `ParametersWorkbenchView`가 제공하는 좌측 한 열 하위 tablist와 형제 관계를 이루며 본문은 card/max-width shell 없이 rail을 제외한 main stage 폭을 사용한다. `parameterFormLayout`의 표현 metadata로 관련 parameter를 소구역에 모으고 32px 높이의 mini/short/medium/wide field를 flex wrapping form에 배치한다. 크기 metadata는 최소 폭이고 표시 이름이 더 길면 glyph 길이를 반영해 input/select/checkbox field 전체를 확장한다. 이름과 괄호로 감싼 canonical identity는 한 줄을 유지하며 가용 폭이 부족하면 field 단위로 다음 줄에 배치한다. 좁은 container에서는 field 하나가 전체 폭을 사용한다. 반복 field는 `ParameterListFieldEditor`가 전체 행을 사용한다. Exact `ON|OFF` field와 mockup에서 `1|0` 계약이 확인된 출력 switch는 checkbox로 표시하되 각각의 runtime literal을 보존한다. Mockup에서 고정 option이 확인된 경계 조건·프로파일·이종 핵생성 면·대칭·출력 field는 select로 표시하고 현재 unknown literal은 option에 보존한다. `parameterVisibility`가 비활성 controller의 확인된 종속 field만 렌더링에서 제외하며 canonical form 값과 저장 payload는 그대로 유지한다. Category 선택은 parameter/API 값과 분리된 local UI state다. Job 상태를 편집 잠금 조건으로 사용하지 않아 `running` Job이 있어도 parameter 편집·파일 가져오기·PyCalphad 재계산·저장을 허용한다. 저장은 Simulation의 canonical parameter만 교체하며 기존·실행 중 Job의 immutable parameter snapshot은 변경하지 않는다. 서버 diagnostic과 값으로 확인 가능한 일반·반복·원소/조성 field는 전체 grid 배경 대신 실제 input/select/checkbox control의 굵은 primary 테두리로 표시하고 옆에 검토 완료 버튼을 둔다. 본문 하단에는 저장 action이나 생성 input 미리보기를 렌더링하지 않는다 |
| `ParameterReviewButton.tsx` | 서버가 검토 대상으로 표시한 단일 canonical `inputName`의 명시적 검토 완료 intent를 체크 아이콘으로 제공한다. 요청 중에는 spinner와 접근 가능한 pending label을 표시하며 API/state를 직접 소유하지 않는다 |
| `HistoricalExperimentImportDialog.tsx` + `useHistoricalJobInputSelection.ts` | Dialog는 표현과 사용자 intent만 소유하고 hook은 동일 open generation 아래 Job 목록·선택·미리보기·import와 stale completion 차단을 소유 |
| `parameterCategories.ts` | field inventory 없이 12개 category metadata와 canonical input family 분류를 제공하고 API 응답마다 category Map을 재구성. 최신 dictionary의 anti-trapping·driving-force·nucleation-coordinate·grain-angle·legacy grid·termination·output-control family도 의미별 category로 분류하고, 별도 friendly-name Map으로 nullable label UX 보완 |
| `parameterFormLayout.ts` | API field inventory를 소유하지 않고 category 내부 관계 section, `76|96|150|220px` 최소 field size, 표시 이름의 glyph 기반 확장 폭과 mockup으로 확인한 select option을 파생한다. 매칭되지 않은 field와 현재 unknown option literal은 그대로 보존한다 |
| `parameterVisibility.ts` | mockup에서 확인된 `ON|OFF` 또는 `1|0` controller runtime 계약과 종속 canonical inputName 관계로 checkbox 상태와 표현 전용 hidden set을 파생하며 form 값은 변경하지 않음 |
| `simulationParameterMappers.ts` | canonical parameter DTO와 편집 view model 변환, input 변환 응답의 required exact `actualInputName` 보존·current source 대조, 저장 응답의 required `generationStatus` 및 optional `diagnostic` 검증과 진단 우선 검토 대상 identity 파생, 선택 template runtime literal 반영, current dictionary가 제공한 `PH*` 행에 ordered 개별 입력을 반영하고 내부 `NPHAT`를 동기화 |
| `PreRunReviewDialog.tsx`, `mpiSlotCapacity.ts`, `manualMpiAllocationService.ts` | 수동 MPI 실행의 node/slot 선택 UI, 순수 슬롯 검증, 제출 직전 용량 확인 서비스. 첫 node dropdown을 즉시 제공하고 CPU 사용률·최소 2개를 남긴 수동 배정 가능 슬롯 수를 Desktop/Mobile에 표시함. 노드 중복·양의 정수·노드별 용량을 검증하며 모니터링 값이 없거나 잘못되면 실행을 비활성화함. 확인 후 서비스가 Job 생성 직전 CPU 사용량 adapter로 다시 조회해 선택한 배정을 검증함. title/description/TDB/parameter/input 설정은 dialog에 표시하지 않음 |
| `VisualizationWorkbenchView.tsx` | 중앙 Visualization의 viewer/빈 상태를 조립하고 열린 viewer의 전체 화면 action을 Desktop 메인 시각화 영역 우측 상단에 제공한다. 선택 Job의 Result를 기다리는 동안에는 Job 선택을 유지한 채 Desktop과 Mobile 모두 VTK.js 대기 장면과 결과 생성 안내를 표시한다. Mobile에서는 전체 화면 진입점을 렌더링하지 않으며 viewer를 열기 전에도 Job Sheet 진입용 compact toolbar를 표시한다. 최하단에는 24px 상태줄과 선택 viewer 상태 portal을 소유해 준비·실패·취소, 현재 timestep·Result, catalog 캐시 `n/k`, IndexedDB 사용 progress, 원본/렌더 point와 실제 렌더 방식을 한 줄에 표시한다. 실제 Fullscreen API 대상과 우측 context panel open 상태는 `PfmWorkbenchLayout`에 위임한다 |
| `VtkPendingResultScene.tsx` | Result가 아직 없는 Job을 위한 경량 browser VTK.js 장면을 소유한다. 옅은 회색 renderer에 파란 CMSL 큐브를 렌더링하고 container resize를 따라 canvas를 갱신한다. WebGL 또는 runtime 초기화가 실패해도 같은 크기의 CSS fallback object를 남기며 Job 상태 조회나 Result 전환은 소유하지 않는다 |
| `ResultWorkspace.tsx` | result와 viewer split layout을 조립하고 Desktop 시각화 상단 toolbar에 timestep 재생과 `1|2|4분할` control을 제공한다. 선택 pane의 authoritative timestep catalog만 재생 설정 경계에 전달한다. Mobile presentation에서는 재생·분할 control을 렌더링하지 않고 유효 mode를 `single`로 제한하며 Result Sheet 진입점을 선택 viewer toolbar의 선두에 전달한다. 현재 Desktop viewer 크기에서 불가능한 mode는 capability에 따라 비활성화하고, 분할 상태에서는 선택 pane의 공용 toolbar에 control을 전달한다. 중앙 viewer의 중복 제목·닫기 header는 렌더링하지 않고, 시각화를 연 뒤 사용자 설정 Grid를 각 VTK pane으로 전달해 첫 실제 frame 렌더 전의 임시 actor 수명주기를 유지 |
| `usePfmDraftStore.ts` | chat/recent file/uncertain create의 session draft |
| `usePfmParameterDraftStore.ts` | manual parameter의 현재 탭 `sessionStorage` draft |

`WorkbenchTabs`는 컴퓨팅 자원 탭의 높이와 내부 스크롤을 소유한다. `Simulation2Page`와 tutorial mock은
노드 내용만 전달하며 중첩된 full-height scroll wrapper를 추가하지 않는다. 탭 프레임과 상단 navigation은
스크롤되지 않고, 긴 목록만 활성 탭 본문에서 스크롤된다. 탭과 `ContextPanel`의 focus 복원은 `preventScroll`로
화면 위치를 보존한다. 최상위 탭 item은 동일한 너비·높이, navigation SVG는 동일한 크기 토큰을 사용한다.

WebSocket transport와 upstream event DTO는 React component가 소유하지 않는다.
`lib/api/websocket.ts`가 direct URL·auth·reconnect를, `resourceEvents.ts`가
Chat/catalog/Simulation/Result/node envelope를, `jobMonitor.ts`가 subscribe/ping과 Job event
allowlist를 소유한다. Feature hook은 typed subscription의 lifecycle과 화면 state 적용만 담당한다.

Parameter 입력 표기에서는 사용자 친화적인 `parameterName`을 label로 사용하되 각 입력 바로
아래에 canonical DTO `inputName`을 작은 보조 텍스트로 함께 표시한다. 반복 parameter를 하나의
입력으로 합치는 UI는 해당 그룹의 `inputName` 전체를 API 응답 순서대로 표시하며 identity와
편집값은 변경하지 않는다. 주기율표 기반 조성 입력도 같은 표기 계약을 따른다.

`PfmWorkbenchLayout`은 global Header/Footer 없이 전체 browser viewport를 border/radius/shadow 없는 edge-to-edge 화면으로 채운다. Desktop·Mobile 모든 탭의 하단 작업영역 높이 조절 handle을 제거하고 높이를 `100dvh`(fallback `100vh`)에 고정한다. 이전 저장 높이는 적용하지 않으며 페이지 전체 스크롤 대신 채팅·파라미터·로그 등 기존 패널 내부 스크롤을 유지한다. 튜토리얼은 header를 제외한 host 높이에 맞춘다. 별도 흰색 command bar와 session 제목은 렌더링하지 않고, 자신이 소유하는 좌·우 panel toggle과 page 보조 action 및 logout action을 `WorkbenchTabs`의 leading/trailing navigation slot으로 전달한다. 재사용 surface는 optional `idPrefix`로 sidebar/context DOM ID를 격리할 수 있고, `disclosurePersistenceEnabled=false`이면 우측 panel을 기본 open으로 시작하면서 browser preference를 읽거나 쓰지 않는다. Desktop의 `SimulationTreeSidebar`는 main stage보다 높은 z-index의 Workspace overlay이며 `/simulation2` 진입 시 마지막 명시적 open 상태를 복원한다(미저장 기본 닫힘). Chat 탭 왼쪽의 집 아이콘과 `Workspace` 라벨이 함께 있는 버튼 또는 main stage 왼쪽 12px edge에 mouse pointer가 들어오면 열리고, `mainStage(WorkbenchTabs)`의 위치와 폭을 변경하지 않은 채 그 위를 동적으로 덮는다. Mobile compact top bar에서는 같은 Workspace 진입점을 기본 아이콘 버튼으로 표시한다. 좌측 sidebar 자체에는 그림자를 적용하지 않는다. Desktop Workspace가 열리면 방식과 무관하게 외부 grid 위에 blur 없는 16% dim backdrop을 표시한다. Edge hover로 여는 동안에는 감지 영역을 Workspace 폭까지 임시 확장하고 backdrop pointer event를 통과시켜 slide-in 애니메이션과 pointer 이동 사이의 즉시 닫힘 경쟁을 막는다. Pointer가 Workspace 폭 밖의 main stage로 이동하거나 session을 선택하면 자동으로 닫힌다. 버튼으로 수동 연 상태에서만 backdrop이 pointer event를 받으며, backdrop click·버튼 재클릭·`Escape`로 닫은 뒤 Workspace 버튼으로 focus를 복귀시킨다. 이 상태에서는 navigation 버튼에 기존 hover style을 유지한다. Overlay 폭은 240–512px 범위에서 조절하며 명시적 open 여부와 사용자 지정 폭을 browser preference로 저장·복원한다. 우측 `ContextPanel`만 desktop grid track과 8px sash를 사용하고 최소 260px을 유지하며, 마지막 open 여부는 stable browser preference로 복원한다. 시각화 전체 화면은 viewer 단독이 아니라 main stage와 우측 `ContextPanel`을 포함하는 workbench grid를 Fullscreen API 대상으로 사용하고 진입할 때 우측 panel을 연다. 전체 화면에서는 Workbench tab navigation, Workspace action, page 보조 action, logout action, Results 실행 footer와 하단 Job log를 숨기고 시각화와 우측 분석 panel만 표시한다. 전체 화면 안에서도 기존 우측 toggle과 resize 경계를 그대로 유지한다. Compact(`<=1279px`)에서는 좌·우 모두 기존 modal drawer 경계를 사용하고 layout mode 진입 시 desktop과 구분한 마지막 drawer 상태를 복원하되, 좌측 drawer에는 그림자를 적용하지 않는다.

`Simulation2Page`의 logout action 왼쪽 `홈 페이지로 이동` 텍스트 링크는 공개 홈 `https://cmsl.kookmin.ac.kr/`으로 이동한다. Desktop은 상단 toolbar에, Mobile은 상단 더보기 sheet의 logout 앞 항목에 표시한다. 영어 설정에서는 `Go to home page`로 표시한다. 이동만 수행하며 로그아웃이나 API 요청을 실행하지 않는다.

Mobile breakpoint에서는 Workspace와 우측 Context drawer를 화면 하단 78dvh 이내의 공통 bottom sheet로 전환한다. 두 sheet 모두 기존 content instance와 close/focus 계약을 재사용하고 dim backdrop click으로 닫히며 blur는 적용하지 않는다.

Job 로그 panel은 `PfmWorkbenchLayout` 바깥이나 좌우 sidebar grid에 추가하지 않고 `mainStage`의
`WorkbenchTabs` 바로 아래 형제 요소로 둔다. 따라서 Workspace overlay의 open/resize와 관계없이 현재
main stage의 좌우 경계를 그대로 공유하고, 자체 높이만 좌우 sidebar sash와 같은 inset grip을
가진 위쪽 separator로 조절한다. 사용자가 panel selector에서 고른 현재 session Job이 있으면 이를
가장 먼저 사용한다. 명시 선택이 없으면 active workflow 또는 현재 Simulation의 latest active Job을
먼저 사용하고, active Job이 없을 때만 선택 Result/Job과 latest fallback을 따른다. Selector는 같은
Job 목록 owner의 snapshot만 사용하며 선택만으로 목록 API를 다시 호출하지 않는다. Panel open 여부는
stable browser preference로 복원하며 높이도 browser-local layout 저장값을 복원한다. Job target 선택만 현재 page state로 유지한다.

우측 `ContextPanel`은 중앙 tab bar 높이를 맞추기 위한 별도 상단 spacer를 두지 않고 desktop sidebar 최상단부터 콘텐츠를 표시한다. 상단 navigation의 Context toggle은 primary tab과 같은 높이·아이콘 토큰을 사용하고 compact sidebar header의 Context toggle은 기존 40px 버튼과 20px 방향 아이콘을 사용하며, 닫힌 sidebar를 왼쪽으로 펼칠 때는 왼쪽 이중 화살표, 열린 sidebar를 오른쪽으로 접을 때는 오른쪽 이중 화살표를 표시한다. 카드 묶음 대신 VS Code Explorer형 평면 section header와 하단 divider를 사용한다. Chat과 Parameters에서는 우측 sidebar와 여는 버튼을 표시하지 않는다. 실행 탭은 진행과정·Job 선택·독립 AA_PFM_Input Preview·뷰어 도구를 표시하고 section별 stable key를 사용한다. 이동한 진행과정은 기존 `context.chat.progress` key를 유지한다. 방문한 실행 도구와 portal host는 숨겨진 상태로 mount를 유지해 탭 복귀 시 local state와 연결을 보존한다. Result Overview의 Job/Result 목록은 중앙에서 제거하고 `ResultContextPanel`의 결과 목록 disclosure로 이동한다. 이 목록은 같은 `useSimulationJobResults` snapshot과 선택 callback을 재사용하며, 우측 최소폭에서도 가로 overflow가 생기지 않도록 MPI·기술 상세·wide table header를 생략한 세로형 compact row로 Job 제목·상태·상대 시각과 Result 상태·짧은 ID 및 필요한 icon action만 표시한다. 긴 문자열은 panel 폭에서 말줄임하며 목록 이동만으로 추가 API를 호출하지 않는다. 모든 우측 panel은 중앙 화면·상위 tab·좌측 sidebar에 이미 있는 결과 실행 action을 별도 disclosure로 중복 렌더링하지 않고, 각 tab에 고유한 상태·설정·목록만 제공한다. 저장값이 없는 section은 각 component의 기본값을 사용한다. 접기/펼치기는 browser-local UI preference이며 API 호출·workflow state를 변경하거나 section content를 unmount하지 않는다. Node Monitoring의 우측 slot은 현재 별도 기능이 없어 비어 있는 상태를 유지한다.

Desktop pointer resize의 중앙 snap은 grid에 참여하는 우측 `ContextPanel`에만 적용한다. 우측 panel은 먼저 중앙의 420px 초과 여유 폭을 사용하고, 사용자의 raw drag 의도상 잔여 중앙 폭이 절반인 210px 미만이 되면 `420px -> 0px`으로 snap된다. Workspace overlay의 sash는 240–512px 범위에서 overlay 자체 폭만 바꾸며 중앙 폭, 우측 panel 폭과 snap owner를 변경하지 않는다.

우측 Context snap은 별도 overlay를 만들지 않고 중앙 grid track을 0으로 바꾸며 내부 wrapper만 `hidden(display:none)` 처리하므로 `WorkbenchTabs`, context의 local state, event subscription과 Result/VTK cache의 component instance는 유지된다. Keyboard `End`와 최소폭에서의 추가 확대는 snap, `Home`과 snap 상태의 축소는 복원으로 연결한다. Container 폭 변경 자체는 snap event를 만들지 않고, snap owner인 우측 Context를 닫으면 중앙을 복원한다. Compact(`<=1279px`)에서는 desktop snap을 적용하지 않는다.

Chat과 Parameters 화면은 별도의 고정 `max-width`나 외곽 card shell을 두지 않고 중앙 영역 전체 폭으로 확장한다. Chat 메시지와 입력 frame, Parameters 편집 본문은 각각 viewport 기반 `clamp()` 내부 gutter를 사용한다.

`WorkflowState`는 server entity가 아니라 UI view model이다. API response를 그대로 store에 장기 복제하지 않고, 현재 화면을 그리는 데 필요한 id/status/progress/error와 사용자가 편집 중인 값만 유지한다. `visualizableResultId`는 열 수 있는 최신 Result, `visualizationResultId`는 현재 렌더링할 Result source로 의미를 분리하며 둘 다 backend Result UUID다. Visualization selector의 draft Result ID는 이 둘과 별도의 page local UI state이며 명시적 열기 전에는 viewer source를 바꾸지 않는다. 별도 visualization/session ID는 생성하거나 복제하지 않는다. Result 목록처럼 여러 영역이 소비하는 server data는 resource owner의 동일 snapshot을 전달하며, page가 같은 목록을 별도로 다시 조회하지 않는다. Result detail은 page가 `resultId`별 in-flight request와 현재 선택 snapshot을 소유하고 Result Explorer와 visualization 진입 경로에 전달하며, 선택 generation이 바뀐 stale 응답은 폐기한다.

Workspace의 `PfmWorkbenchLayout/PfmWorkbenchLayout.tsx`는 화면 배치용 compact 상태와 입력장치의 hover capability를 분리한다. 자동 preview는 화면 너비와 관계없이 workbench 내부 overlay로 열며 포커스·본문 입력을 유지한다. Compact에서 버튼으로 연 Workspace만 modal focus, backdrop, inert와 스크롤 잠금을 사용한다. CSS와 pointer handler는 같은 hover/fine-pointer 조건을 적용하고 touch 및 drag 중 진입은 무시한다.

### 결과와 VTK viewer

`vtkMobileGestureController.ts`는 mouse/touch/pen의 입력 수명과 camera gesture를 소유한다. 2D lock의 적용 여부는 viewport나 Desktop control 노출 여부와 분리하며, 잠긴 상태의 한 손가락·펜 drag는 pan으로 전달한다. 잠금 해제 시 기존 회전, 두 손가락 pinch와 세 손가락 pan을 유지한다. `lostpointercapture`, window blur, document hidden에서는 camera style의 종료 이벤트와 pointer capture 정리를 수행한다. 단순 DOM listener 재연결만으로는 vtk.js camera style과 animation이 끝나지 않으므로 native pointer cancel도 함께 전달한다. `vtkFieldTransition.ts`는 전위 전환·복귀를 포함한 field actor 교체 전에 같은 controller를 reset하며 새 필드가 이전 drag 상태를 이어받지 않게 한다.

| 모듈 | 경계 |
| --- | --- |
| `components/simulation/results/**` | result/field/file 탐색과 선택. 전달받은 동일 result detail snapshot 또는 in-flight request를 재사용 |
| `ElectricPotentialPanel.tsx` | 전환 버튼, spinner, 오류 toast와 focus 복귀를 표시하며 캐시 조회·분석·취소 lifecycle은 전용 hook에 위임한다. 기존 ElectricPotentialConversionEvent 타입 export는 유지한다 |
| `useElectricPotentialConversion.ts` | 메모리/IndexedDB 조회 전에 동기 ref 잠금을 확보하고 isRunning을 표시한다. 캐시 실패는 서버 재사용/생성 경로로 전환하며, pane·Result·timestep별 작업 소유권을 모든 비동기 경계에서 확인한다. 선택 변경/unmount는 분석을 abort하고 늦은 cache 결과를 무시한다. 실제 API 호출은 기존 electricPotentialSource adapter에 위임한다 |
| `vtkResultDataSource.ts` | viewer가 소비하는 result API facade |
| `lib/api/visualizationContentChunks.ts` | 일반/파생 result content manifest의 64자 lowercase SHA-256 snapshot identity·최소 64 KiB chunk·최대 16,384 file 검증, 동시 최대 8개의 bounded chunk 조회, chunk 번호별 byte range 순서 검증과 PVTR/VTR 복원 |
| `useVtkTimestepCache.ts` | timestep 선택 복원, Result output event 기반 metadata refresh, current 이후 playback forward buffer와 설정된 `next-first|previous-first|alternating` 순서의 전체 catalog background prefetch, 현재 Result/field의 완료 timestep 기반 캐싱 진행률, failure retention |
| `useVtkPhysicalTimeCatalog.ts` | Desktop에서만 기존 content manifest를 payload chunk 없이 병렬 조회하고, 전체 catalog의 확인된 `timestep -> physical_time` view data와 진행 상태를 제공한다. 물리시간 범위 확정 전에는 잘못된 축 비율을 공개하지 않는다 |
| `VtkTimestepTimeline.tsx` | 위쪽은 authoritative catalog 최대 timestep을 `max`로 유지하면서 catalog index를 동일 간격으로 정규화하고, 아래쪽은 `physical_time` 최솟값~최댓값의 실제 비율로 배치한 동일 폭 slider 두 개를 표시한다. 두 slider는 하나의 current timestep을 변경하며 눈금은 대량 DOM node 대신 canvas에 그린다 |
| `useVtkAnalysisTimestepContent.ts` | 시간 분석이 선택한 범위 sample을 오름차순 demand 요청하는 lifecycle. 현재 frame 선점 뒤 재개하고 content를 즉시 경량 분석 sample로 변환하며 shared request cache 밖에 raw payload/model cache를 소유하지 않음 |
| `VtkRequestCache.tsx` | current 요청 우선과 전체 파일 request memory byte-LRU를 제공하는 최대 2개 병렬·대기 4개 shared priority queue provider. 실행 중 요청을 우선순위 때문에 강제 취소하지 않는다. Memory budget은 250/200 MiB로 고정하고 설정된 persistent byte ceiling을 IndexedDB adapter에 전달한다. Clear-on-result-change policy와 인증 세션 변경에서 memory 요청/cache를 비우고 persistent clear를 요청한다 |
| `vtkCachePreferences.ts` | 고정 memory hot-set budget, IndexedDB `1|2|4|8 GiB` 사용자 상한과 cache window 기본값을 정규화 |
| `vtkRenderingPreferences.ts` | `auto|webgl|webgpu` preference를 확인된 capability에 맞춰 `WebGL|WebGPU`로 좁히고, geometry detail을 7.5만/20만/50만/원본 point budget으로 변환하며 framebuffer scale `0.5|0.75|1`을 검증한다 |
| `vtkWebGpuUnlitMapper.ts` | vtk.js WebGPU의 `lighting=false` 미반영을 격리하는 rendering adapter. 명시적으로 lighting을 끈 `vtkMapper` actor의 triangle normal input을 pipeline hash 계산 전에 제거해 WebGPU가 기존 flat scalar-color shader를 선택하게 하며, lighting을 사용하는 다른 actor의 stock 경로는 유지한다 |
| `vtkRenderingCapabilities.ts` | detached canvas의 WebGL context와 secure context의 `navigator.gpu` adapter/device 생성을 검사한다. WebGPU API 이름만 존재하는 경우를 지원으로 간주하지 않으며 감지 결과 외의 renderer workflow는 소유하지 않는다 |
| `useVtkRenderingCapabilities.ts` | capability 검사 Promise를 page에서 한 번 공유하고 `checking|ready` view state로 settings와 viewer backend 선택에 제공한다 |
| `VtkIndexedDbCache.ts` | 사용자 설정 상한과 browser origin 가용 quota 중 작은 persistent byte budget, access-ordered LRU eviction을 소유하는 IndexedDB adapter. 새 entry는 identity structured clone으로 저장하며 기존 gzip-json entry만 해제해 읽는다. 상한 축소와 `clear`는 직렬 write queue에서 실행하며 content store와 저장 byte 통계를 함께 갱신한다 |
| `VtkOptimizationSettingsPanel.tsx` | toolbar 1열의 톱니바퀴 `뷰어 설정` 버튼에서 공통 환경설정의 시각화 설정을 바로 연다. GPU renderer, geometry detail, framebuffer scale, background cache 순서, Result retention, 압축, IndexedDB 상한은 `VtkOptimizationSettingsFields`로 재사용한다. 지원되지 않는 backend 비활성화와 기존 저장 callback을 유지한다. Desktop은 icon·label, Mobile은 icon-only trigger와 설정 상세 화면을 사용한다 |
| `VtkPlaybackDialog.tsx` | Desktop·Mobile 공용 재생 설정 modal과 시각화 player modal. 시작/종료 0은 문자열로 명시해 표시한다. inclusive range/pivot을 유지하고 실제 frame 렌더 완료 뒤 다음 frame을 예약한다. 속도는 0.1~3배의 소수 직접 입력(기본 1배, 초당 2개)이며 잘못된 입력은 적용하지 않고 blur에서 마지막 유효값으로 복원한다. 로딩/렌더링에 따라 실제 속도는 느려질 수 있다. 재생 viewer는 showAnalysisShortcuts=false로 분석 바로가기를 숨기고 원본 viewer에는 영향을 주지 않는다. 일시정지·반복·탐색·재시도 유지 |
| `useVtkPlaybackBuffer.ts` | 현재 frame과 다음 7개를 shared VTK request cache에서 순서대로 조회하고 `VtkModelPreparation`으로 모델까지 준비한다. 원본 다운로드만으로 ready를 표시하지 않는다. 현재 player 요청은 같은 모델 작업을 승격하고 실패 frame은 나머지 준비를 막지 않는다 |
| `vtkPlayback.ts` | 실제 timestep label catalog의 시작/종료/pivot 검증과 end-inclusive frame sequence, 0.1~3배 배속 검증과 1000/(2×배속) ms 재생 간격을 계산하는 순수 helper |
| `VtkResultViewer.tsx` | vtk.js scene lifecycle과 도구 orchestration. 확인된 설정에 따라 scene을 WebGL 또는 WebGPU backend로 생성하고 backend 변경 시 안전하게 재생성한다. React 준비 상태는 boolean 대신 ready scene 객체 identity를 사용해 scene 교체마다 actor·컬러바 effect를 실행한다. 각 scene의 `ready/disposed` 상태와 current ref identity를 검사하고 cleanup은 ref를 먼저 무효화한 뒤 vtk.js 객체를 삭제해 stale layout/resize/camera callback이 삭제된 instance를 호출하지 못하게 한다. Framebuffer는 CSS 크기와 독립된 50/75/100% scale을 사용하며, geometry detail point budget은 기존 구조 보존 샘플링에 전달한다. `surface|wireframe`에서는 polygon cell만, `points`에서는 vertex cell만 활성화해 representation 변경을 실제 mapper topology와 함께 적용한다. 시각화를 연 뒤 결과가 오기 전에는 vtk.js `PlaneSource` 기반 XZ Ground Plane actor를 표시한다. 첫 실제 frame은 VTR model bounds의 중앙을 계산해 camera focal point와 position을 Grid 중앙에 맞춘다. Content가 준비된 model·PolyData·canvas render는 layout effect에서 처리하고, 최초 WebGPU 데이터 pipeline은 다음 browser paint 직전 한 번의 활성 scene 확정 render를 추가해 사용자 상호작용 없이 표시한다. 하단 상태줄에는 현재 Result 식별자와 현재 Result/field의 완료 timestep 수/전체 catalog 수를 숫자로 표시하고, 전체 IndexedDB 사용 byte와 browser 적용 한도만 progress로 표시한다. 렌더에 성공한 `resultId`를 viewer 수명 동안 보존하며, 이후 같은 Result의 effect 재실행·재선택이나 추가 frame 렌더에서도 Ground Plane이 다시 나타나지 않도록 actor/source 제거 상태를 재확정한다 |
| `vtkGridPlaceholder.ts` | canonical Grid 파라미터를 검증하고, 활성 viewer에서 backend 결과를 기다리는 동안 사용할 시뮬레이션 격자 크기와 독립된 단일 quad의 정사각형 XZ Ground Plane 정의를 제공한다. `xy|xz|yz`별 수평·수직·normal axis를 소유한다 |
| `vtkRectilinearPointCloud.ts` | PVTR/VTR rectilinear 좌표·scalar view model 변환. 대용량 데이터는 축별 stride와 각 축 끝점을 보존해 샘플링하고 유지된 인접 격자점으로 surface quad를 구성 |
| `vtkAnalysis.ts` | renderer 독립 계산/분석. 실제 catalog label에 대한 양끝 포함 시간 범위·graph interval sample을 계산하고, Mass check는 적용 범위 첫 sample을 기준값으로 사용 |
| `VtkViewerToolbar.tsx`, control components | 사용자 입력과 접근 가능한 control UI. 상단 toolbar는 두 행으로 고정해 첫 행에 뷰어 설정·split mode·field·표현·배경·카메라·refresh·2D lock·PNG를 배치하고, 둘째 행에는 timestep/물리시간 탐색만 배치한다. 전체 화면 버튼의 오른쪽 예약 여백은 버튼이 표시되는 첫 행에만 적용하며, 둘째 행은 toolbar의 기본 좌우 padding을 제외한 전체 폭을 사용한다. Desktop의 둘째 행은 동기화된 timestep/물리시간 이중 slider가 남은 폭을 모두 사용하며 timestep 개수, 직접 입력/이동과 이전/다음 control이 뒤따른다. 두 slider의 수직 눈금은 thumb 반지름을 제외한 실제 이동 구간으로 환산해 각 timestep에서 thumb 정중앙과 일치한다. Mobile은 두 slider를 생성하지 않고 첫 행에 Job·뷰어 설정·field·refresh·More를, 둘째 행에 현재 timestep·직접 입력/이동·이전/다음을 표시하며 fit/reset, 표현·배경·2D lock·PNG는 More disclosure 아래에 둔다 |

시각화 toolbar 첫 행의 `UI 끄기/켜기` 버튼은 Desktop·Mobile 공통으로 제공하며 기본값은 켜짐이다. `Simulation2Page`의 표시 상태를 `ResultWorkspace`의 모든 pane과 `VisualizationWorkbenchView`에 전달한다. 끄면 카메라 조작·분석 바로가기, probe/profile 안내와 선분, 컬러바 이동/resize/설정 UI, 로딩·오류 안내, 분할 pane 이름/선택 테두리/resize handle, 전체 화면 버튼과 상태줄을 숨긴다. VTK가 그리는 컬러바 본체(필드명·수치 포함)와 축·현재 물리시간 overlay는 유지한다. 상단 toolbar는 전환과 탐색을 계속 사용할 수 있도록 유지하고, 외부 sidebar와 tool portal은 숨기지 않는다. VTK scene을 unmount하지 않으며 활성 도구·확정 probe/profile 값·카메라·범례 설정을 보존한다. 숨긴 동안 canvas의 분석 포인트 입력과 profile 단축키만 비활성화하며 카메라 조작은 계속 가능하다. 다시 켜면 해당 UI와 확정 선분을 복원하고 컬러바 설정 panel은 닫힌 상태로 돌아온다.

컬러맵 도구의 전달 함수 편집 section은 `사용자 정의` 컬러맵에서만 렌더링한다. 기본 preset은 자체 transfer function을 즉시 적용하므로 비어 있는 편집 section을 표시하지 않으며, 사용자 정의 선택 시에만 color stop 추가·수정·삭제·초기화 UI를 노출한다. 이 조건은 Desktop inline panel과 좁은 외부 도구 panel에 동일하게 적용한다.

VTK 결과 뷰어의 기본 컬러맵은 ParaView 6.2의 `Fast`다. `vtkColorMaps.ts`가 [ParaView 6.2 공식 프리셋](https://github.com/Kitware/ParaView/blob/v6.2.0/Remoting/Views/ColorMaps.json)의 `Fast` RGBPoints 9개를 원본 정밀도로 보관하고, `vtkLookupTable.ts`가 Lab 색 공간으로 보간한다. 다른 기존 프리셋이나 사용자 정의 컬러맵을 선택하면 해당 색상점과 RGB 보간을 적용한다. 전위 필드의 기존 `Cool warm` 자동 선택 동작은 유지하며, 다른 필드로 돌아오면 이전 선택을 복원한다. Desktop과 Mobile은 같은 컬러맵 정의·적용 범위를 사용한다.

VTK 분석 도구의 표현 계층은 [분석 workspace](analysis-workspace.md)의 카드 구조를 사용한다. 카드 헤더는 도구명·field와 공통 action을 제공하고, 기존 도구 content는 legacy slot으로 재사용한다. 기존 `VtkToolHelpPreview`의 viewport portal, hover/focus 도움말과 `AnalysisChartFrame`의 확대/PNG 동작은 유지한다.

Probe 카드를 포커스하면 Desktop canvas의 crosshair와 hover 미리보기가 활성화된다. 클릭은 포커스한 Probe 인스턴스의 물리 좌표를 기록하고 각 카드가 선택한 field 값을 독립적으로 표시한다. 다른 카드의 좌표는 바꾸지 않으며 timestep 전환 시 저장 좌표에서 최근접 값을 다시 구한다. Mobile은 hover 없이 tap으로 지정한다.

`ProbePhaseResults`는 기존 결과 아래의 상별 분율과 상태만 표현하고 `probePhaseFractions.ts`가 확인된 분석 source의 동일 격자 위치 값을 추출한다. 백분율은 표시하지 않으며 Desktop/Mobile에서 같은 목록을 사용한다. 현재 운영 viewer는 source를 공급하지 않아 확인 불가 안내만 표시한다. 실제 데이터 연결에 필요한 미확정 계약과 타입/실패 상태는 [분석 workspace](analysis-workspace.md)의 Probe 항목을 따른다.

Desktop 시각화 canvas의 접히는 분석 바로가기는 카메라 조작 막대 아래에서 프로브·Slice·Threshold·Contour를 추가한다. 프로파일 열기 버튼은 PC·모바일 모두 회전·화면 이동 버튼 옆에 한 개만 표시한다. 우측 패널은 단일 select 대신 검색/카테고리별 `+ 분석 추가`와 독립 카드 목록을 제공한다. 접히는 바로가기는 default 펼침·browser-local 저장 상태를 유지하며 Mobile에서는 기존 drawer의 메뉴로 추가한다. 도구·카드·Worker·정확도 범위는 [분석 workspace](analysis-workspace.md)를 따른다. 나머지 도구는 캔버스 바로가기에 표시하지 않고 사이드바에서 접근한다.

Range 분석 도구는 scalar 범위 방식·수동 경계와 현재/캐시/적용 범위 정보만 표시한다. Camera의 2D lock 상태와 변경 action은 viewer toolbar가 단독 소유하며 Range 도구에서 반복하지 않는다.

단일·다중 계열 분석 그래프는 SVG의 `320 × 156` 원본 비율을 유지하고 실제 panel 폭에 맞춰 높이도 함께 조절한다. 고정 높이와 비균등 SVG 확대를 사용하지 않아 sidebar 폭 변경 시 선분·점·축 글자가 눌리지 않으며, 그래프 card는 세로 flex 축소 대상에서 제외한다. Hover 안내는 범례·축 설명을 제외한 SVG 전용 wrapper를 기준으로 배치해 크기 변경 후에도 선택한 데이터 위치를 따른다. Histogram, Profile, 시간 분석의 모든 line/bar 그래프에 같은 규칙을 적용한다.

`AnalysisChartFrame`은 모든 단일·다중 계열 분석 그래프에 `전체 화면`과 `PNG` action을 공통 제공한다. 확대는 browser 전체화면 전환이 아닌 viewport 크기의 Radix Dialog이며, 현재 SVG·범례·축 설명과 hover 동작을 동일한 데이터로 표시한다. 원래 sidebar 그래프와 VTK scene은 유지하고 modal은 document 또는 현재 fullscreen root에 portal하여 sidebar overflow에 잘리지 않는다. Desktop·Mobile 모두 닫기와 Escape, focus 복귀를 제공하고 짧은 화면은 내부 scroll을 사용한다. `analysisChartPng.ts`는 렌더된 SVG의 computed style을 독립 SVG에 반영하고 제목·축 설명·계열 범례를 포함한 현재 UI 테마의 배경·글자색을 사용하는 폭 1600px PNG를 브라우저에서 생성한다. 버튼·HTML hover 안내·SVG hover 가이드는 저장하지 않는다. 원래 그래프와 확대창 모두 저장할 수 있고, 저장 중 중복 action을 차단하며 실패하면 재시도 가능한 안내를 표시한다. API 요청이나 분석 계산 계약은 변경하지 않는다.

`vtkLookupTable.ts`는 scene당 하나의 color transfer function을 재사용하고 Range·컬러맵·timestep 변경 시 기존 stop을 지운 뒤 새 범위에 맞춰 갱신한다. vtk.js 컬러바 내부 mapper는 build pass에서 이전에 연결한 색상표를 사용하고 opaque pass에서 연결을 갱신하므로, 변경 때마다 색상표를 교체·삭제하면 삭제된 객체를 참조할 수 있다. Scalar가 없는 frame에서는 색상 표시만 끄고 색상표를 보존하며, scene 종료 시 mapper와 render window 정리 뒤에만 삭제한다.

Profile 분석 도구는 별도의 line mode toggle을 두지 않고 Profile tab 활성 상태를 입력 경계로 사용한다. Desktop에서는 `VtkResultViewer`가 현재 포인터를 기존 view plane의 최근접 model point로 변환하고 `1=시작점`, `2=끝점` 단축키 상태를 조정한다. 포인터 후보는 frame당 한 번 계산하되 키 입력 직전의 예약 후보는 동기 확정하며, camera drag가 시작되면 기존 후보와 preview를 폐기하고 pointer up 위치에서 다시 계산한다. Wheel zoom도 이전 후보를 폐기하고 현재 포인터를 변경된 view 기준으로 다시 계산한다. `VtkProfileCursorGuide`는 VTK 입력을 막지 않는 pointer-follow 안내만 표시하고, 시작점 이후의 preview actor와 확정 actor는 같은 line style을 사용하되 확정된 start/end만 profile sample과 CSV에 전달한다. Desktop과 Mobile 모두 시작점의 별도 흰색 마름모 표시를 만들지 않으며 preview 및 확정 선분의 방향 화살표로 방향을 구분한다. 프로파일을 숨기거나 초기화하거나 field를 전환하면 선분을 제거한다. 완료 상태에서는 `1`만 새 선분을 시작하며 동일 좌표는 끝점으로 확정하지 않는다. Mobile과 touch/pen 입력에서는 기존 mouse hover 상태를 먼저 정리하고 guide와 숫자 단축키 없이 두 번의 순차 tap으로 같은 start/end를 지정한다. `vtkAnalysis.ts`는 완전한 Cartesian rectilinear topology의 최근접 점을 typed-array 축 인덱스로 조회하고, sparse 또는 불완전 topology는 정확한 cached spatial lookup으로 폴백한다. 조회 캐시는 최근 model 3개로 제한하며, Profile tab 활성화 시 idle callback을 지원하는 browser에서는 충분한 유휴 시간에 조회 구조를 미리 준비해 첫 포인터 입력의 계산 지연을 줄인다.

`/simulation2`와 Admin의 Viewer는 backend visualization session 없이 Result detail의 field 후보를 선택하고 result timesteps/files/content를 직접 읽어 렌더한다. `/simulation2`의 active Result는 outputs event에서 metadata HTTP refresh를 실행하고 visible focus/manual refresh도 유지한다. Admin은 같은 HTTP Result adapter를 사용한다. Field/timestep/colormap/camera/representation, 현재 화면 PNG와 CSV export는 `VtkResultViewer`의 browser vtk.js view state다. 대체 계약이 없는 server animation/composite/export는 제공하지 않는다.

`VtkResultViewer`의 기본 렌더링 방식은 `surface`이며 renderer와 canvas의 기본 배경은 불투명한 옅은 회색 `#f3f4f6`이다. Renderer의 shadow pass를 명시적으로 끄고 Main actor와 임시 Ground Plane·profile actor에도 lighting 비활성화를 적용하되 ambient/diffuse 계수는 vtk.js 기본값을 유지한다. WebGPU에서는 `vtkWebGpuUnlitMapper`가 lighting을 끈 actor의 normal input을 pipeline hash 전에 제외해 카메라·표면 normal·광원과 무관한 flat scalar/diffuse 색상을 출력한다. WebGPU render pass가 요구하는 0이 아닌 light buffer를 위해 renderer의 automatic headlight는 제거하지 않으며, 호환용 light는 unlit actor 색상에 관여하지 않는다. Toolbar의 배경색 선택기는 renderer와 canvas 배경을 즉시 갱신하고, 명도에 따라 scalar bar 글자를 검정 또는 흰색으로 전환하며, 선택 색상은 PNG 캡처에도 반영한다. Scalar bar는 CSS viewport 기준 72~112px 폭으로 제한하고 framebuffer pixel ratio에 맞춰 axis/tick font를 보정해 고해상도와 분할 pane에서 시각 크기를 유지한다. Backend timestep content가 아직 준비되지 않았으면 `타임스텝 로딩 중`, memory/IndexedDB cache를 포함해 content가 준비됐지만 선택 timestep의 vtk.js model·PolyData·canvas 갱신이 끝나지 않았으면 `타임스텝 렌더링 중` overlay를 표시한다. XML 파싱·모델 생성은 `vtkModel.worker.ts`에서 수행하고, 완료된 모델을 활성 선택·scene 확인 후 연결한다. `VtkModelPreparation`은 source 객체와 geometry point budget을 대조하며 최대 32개·추정 128 MiB LRU를 유지한다. XML 문자열·typed array·좌표축 추정치가 한도에 포함되며 Worker 작업 중 임시 메모리와 GPU 메모리는 별도다. 기본 viewer는 가까운 캐시 5개를 선행 준비하고 player는 rolling 8개 창을 사용한다. Worker 미지원 환경만 기존 동기 parser를 사용한다. 정상 장면이 이미 있으면 150ms 이상 대기할 때 작은 진행 표시를 띄우고 장면을 흐리게 덮지 않는다. Field·geometry·backend·Result 변경의 stale actor 정리는 같은 layout phase에서 새 frame 연결보다 먼저 실행한다. Backend timestep content가 도착하기 전에는 활성 viewer 안에서 시뮬레이션 격자 크기와 독립된 반투명 정사각형 XZ Ground Plane을 `vtkPlaneSource`의 단일 quad로 렌더링하고 edge 표시는 비활성화한다. 임시 Ground Plane의 카메라 fit은 실제 Result의 초기 카메라 fit으로 간주하지 않는다. 각 Result의 첫 실제 model을 actor에 연결한 뒤 VTR model bounds의 각 축 최솟값과 최댓값 평균으로 Grid 중앙을 구한다. Camera focal point를 이 중앙으로 설정하고 view plane의 normal axis 방향에 camera position을 둔 뒤 해당 bounds와 실제 canvas 종횡비로 `parallelScale`을 다시 계산해 2% 여백 안에서 전체 Grid가 화면을 채우도록 하며, Result가 바뀌면 이 초기 fit 상태도 초기화한다. 현재 model의 물리 시간과 부호를 명시한 X/Y/Z 축은 시각화 canvas 좌측 상단 overlay에 표시한다. Desktop `rotate|pan|spin` 토글은 우측 상단에 독립 배치하고 modifier 없는 왼쪽 drag를 선택 mode에 매핑한다. 2D lock의 기본 mode는 `pan`이며 3D `rotate` 토글은 잠긴 동안 비활성화한다. 2D lock을 다시 켤 때는 진행 중인 VTK pointer interaction을 먼저 종료하고 최신 lock ref를 기준으로 선택 평면의 안전한 유한 camera 축에 재고정한다. Mobile에서는 이 토글을 렌더링하지 않는다. `surface`와 `wireframe`은 같은 polygon topology에 서로 다른 vtk.js actor representation을 적용하고 vertex primitive를 함께 그리지 않는다. `points`로 바꾸면 polygon을 비우고 모든 렌더 point의 vertex cell을 활성화한다. 20만 point 제한이 필요한 rectilinear grid도 선형 순번 샘플링 대신 축별 stride와 끝점을 보존해 surface quad를 유지한다. 두 축 이상으로 quad를 만들 수 없는 실제 point/line-only 데이터만 `points`로 자동 폴백한다.

카메라 축 오버레이는 vtk.js `lookAt`과 동일하게 `screenRight = cross(viewDirection, viewUp)` 기저를 사용하며, 선 끝은 실제 월드 좌표의 양의 축임을 `X+|Y+|Z+`로 명시한다. 화면 법선 축은 `-viewDirection`으로 camera 쪽 부호를 표시한다. Canonical 시점은 XY가 `+Z`, XZ가 `-Y`, YZ가 `+X` camera다. PC·모바일 공통으로 XZ에서는 `-Y`에서 바라봐 X+가 화면 오른쪽, Z+가 위쪽에 오도록 한다. 따라서 카메라 roll과 앞·뒤 시점에서도 축의 부호가 실제 렌더 좌표와 함께 움직이며 SVG 좌표계의 아래쪽 양수 Y만 표시 단계에서 반전한다.

`ResultExplorerPanel`의 Overview 세부 카드는 Result ID·상태·완료 시각과 Job 상태·온도만 제공한다. 직접 시각화를 여는 action과 별도의 시각화 field 선택 section, 파일 개수·Simulation 상태·전체 크기·현재 timestep·solid fraction·walltime, 기본 파일 목록, BASIC excerpt와 owning Job의 `AA_PFM_input.TXT` 미리보기는 표시하지 않는다. 시각화 대상 Job 선택은 Desktop에서는 Visualization 하위 탭의 `VisualizationResultSelector`, Mobile에서는 상단 toolbar의 `MobileVisualizationResultSelector`가 전담하며 선택한 Job의 최신 Result를 즉시 연다. Job 로그 원문은 하단 `JobLogConsolePanel`에서만 조회·표시한다. Simulation과 Admin 모두 Result 파일 다운로드 action과 binary adapter를 제공하지 않는다.

`VtkScalarBarSettingsPanel`은 Desktop과 Mobile 모두 viewer 우측 상단의 회전·화면 이동 버튼 옆에 설정 trigger를 표시한다. `VtkResultViewer`가 카메라 도구 행에서 조립하며, `VtkScalarBarInteractionOverlay`는 범례 이동·resize만 담당한다. 범례를 이동해도 설정 버튼은 도구 행에 유지된다. 비모달 panel은 fullscreen/body portal을 사용하고 trigger 왼쪽·상단에 맞추되 visual viewport 안으로 위치를 보정한다. 범례가 없거나 viewer UI를 숨기면 trigger와 panel도 제거된다. Backdrop과 focus trap은 만들지 않으며 외부 pointer, 닫기 action 또는 `Escape`로 닫는다. Panel은 field name과 tick value의 폰트 크기·색상을 독립 조절하고, 색상별 자동 모드는 viewer 배경 대비색을 사용하며 reset action은 기본 크기와 자동 대비를 복원한다.

## Props와 View model 규칙

`AnalysisChartFrame`은 선 그래프의 도트 표시 상태를 소유하고 render callback에 `showDots`를 전달한다. `showDotToggle`을 사용하는 그래프에 한해 같은 토글을 inline·확대창에 제공한다. `VtkResultViewer`의 단일/다중 계열 그래프, `AnalysisResults`의 Time Plot, `IntegratedLineChart`/`IntegratedChartPlot`은 이 값으로 SVG 점을 렌더링한다. 분석 계산·export 데이터 모델과 분리된 Desktop·Mobile 공통 표현 상태다.

`useAnalysisWorkspace`는 모든 분석 유형을 viewer별 하나로 제한하며 UI와 바로가기 호출 모두에서 중복 생성을 막는다. `AnalysisWorkspace`는 현재 목록으로 추가 가능 여부를 표시하고 기존 유형을 비활성화한다. 캔버스 바로가기는 기존 카드 열기와 없는 카드 추가를 구분한다.

- component의 공개 props에는 의미 있는 interface/type을 둔다.
- ID, status, user context는 primitive 묶음 대신 해당 기능의 좁은 typed model을 선호한다.
- API DTO는 `lib/api/*`에서 정의하고, 화면 전용 selection/layout/error 상태는 feature 폴더에서 정의한다.
- `Date` 객체가 필요한 chat UI와 ISO string인 API DTO를 구분한다.
- optional과 nullable은 구분한다. `undefined`는 전송 생략, `null`은 계약상 명시적 비어 있음일 수 있다.
- mutation callback은 해당 panel이 필요한 intent 이름(`onCancelJob`, `onSelectResult`)으로 전달한다.

## API DTO와 UI View model 변환

| Source DTO | 변환 위치 | UI model/효과 |
| --- | --- | --- |
| FastAPI 422 detail | `lib/apiClient.ts` | `ApiError`의 validation fields |
| Chat message history DTO | `lib/api/chatSessions.ts`, `chatMessageState.ts` | 필수 canonical processing `status`를 엄격히 검증하고, 서버 저장 전 transport `deliveryStatus`와 저장 후 LLM `processingStatus`를 분리 |
| Simulation detail | `lib/api/simulations.ts` | `parameters`가 object가 아니면 `{}`로 정규화 |
| Simulation/Job status | `workflowMappers.ts` | `WorkflowStage` |
| `AA_PFM_input.txt` conversion | `lib/api/simulations.ts`, `simulationParameterMappers.ts` | 응답의 required exact `actualInputName`을 직접 보존하고 selected template/live dictionary와 version·순서·canonical/runtime identity를 대조한 editable draft; template/alloy/TDB/MPI는 별도 선택 |
| `AA_PFM_input.TXT` preview | `lib/api/simulations.ts`, `simulationParameterMappers.ts`, `InputFileCodeViewer.tsx`, `InputFileSyntaxHighlight.tsx` | canonical `inputName`과 exact runtime 철자를 포함한 parameter 및 실행 옵션을 renderer request로 변환하고, 응답 text의 원문·개행·공백을 보존한 채 accessibility tree와 복사 action에 포함되지 않는 줄 번호 및 구분선·주석·parameter·값 구문 강조를 sidebar·대형 modal에 표시. 복사·다운로드는 표시 metadata를 제외한 server 원문만 사용 |
| Simulation/Job event + canonical HTTP snapshot | `resourceEvents.ts`, `jobMonitor.ts`, `workflowMappers.ts` | 복수 Job snapshot과 선택 Job의 status/current step/error hint |
| CMS content DTO | public/board page boundary | resource-specific display record |
| CMS `popups` record | `lib/cmsPublicationPopups.ts` | 모든 viewport에서 쓸 활성 popup View Model; 기존 image/link를 유지하고 exact publication match의 journal/year/plain-text summary만 선택적으로 보완 |
| `professor`/`emeritus` CMS page | People page boundary | 단일 profile 또는 경력을 제외한 ordered profile list view model |
| `members.position`, `alumni.degree` | People category mapper | 현재 언어의 group/filter/badge label |
| TDB capabilities | `lib/api/phaseCalculator.ts` | calculator database definition |
| VTK content DTO | `results.ts`, `resultDerivedOutputs.ts` | root/piece content와 viewer shape |
| API error | `lib/api/errors.ts`, workflow helper | 사용자 메시지, retry/category, 안전한 details |

변환 후에도 원 계약을 잃으면 안 된다. 특히 canonical `inputName`과 exact `actualInputName`, root/piece file 역할, nullable timestamps, enum 값은 임의로 바꾸지 않는다.

## 상태 소유 규칙

| 상태 | Owner |
| --- | --- |
| PFM resource/server data | PFM API + TanStack Query 또는 단일 feature fetch hook의 공유 snapshot |
| 현재 workbench selection/workflow | `Simulation2Page`와 feature hook |
| chat DTO/view model 변환과 in-flight operation | `chatMessageState` + `useChatMessageOperations` |
| rendered input preview와 loading/error | `Simulation2Page` transient workflow/view state |
| input preview 대형 modal open | `InputFilePreviewDialog` local UI state |
| 영속 workbench 구조적 disclosure open | `usePersistentWorkbenchDisclosure` + `workbenchPreferencesStorage` (`localStorage`) |
| 영속 UI/workbench shortcut/cache 설정 | 전역 `UIPreferencesProvider` → `useWorkbenchSettingsState` + `workbenchSettingsStorage` (`localStorage`) |
| 좌측 Workspace overlay open/width | `PfmWorkbenchLayout` + browser-local disclosure/size 저장; hover preview는 일시 상태 |
| pane별 VTK timestep 선택 | `Simulation2Page`; viewer 재마운트 시 초기 선택으로 재주입 |
| chat 입력/recent file/불확실 create | `usePfmDraftStore` (`sessionStorage`) |
| 새 빈 chat session URL handoff | `newEmptyChatSessionMarker` (`sessionStorage`, one-shot) |
| manual parameter draft | `usePfmParameterDraftStore` (`sessionStorage`) |
| VTK hot payload/cache entry | viewer hook/provider memory |
| VTK persistent payload/cache entry | `VtkIndexedDbCache` (IndexedDB) |
| auth token | `authTokenStorage` (`sessionStorage`) |
| language | `LanguageProvider`: IDE `pfm-simulation-language` / 그 외 `app-language` (`localStorage`) |
| admin tab/filter/selection | URL query + component state |

상세한 enum과 lifecycle은 [상태 문서](state.md)를 따른다.

## 오류, Empty state, Loading 계약

- `components/ui/alert.tsx`의 destructive Alert와 `ApiErrorNotice`는 page/panel 안에 서버 오류 카드처럼 남지 않고 `components/common/ErrorModal.tsx`의 전역 `ErrorModalProvider` 우측 하단 viewport로 이동한다. 같은 정규화 오류 key를 여러 기능 경계가 보고하면 한 건만 표시하고, 닫기는 현재 오류 수명에만 적용한다. 여러 서로 다른 오류는 겹치지 않게 세로로 쌓는다.
- 오류 모달은 현재 작업을 막지 않는 비차단 표현이다. Desktop은 우측 하단 고정 폭, Mobile은 좌우 12px와 하단 safe-area를 지킨 가변 폭을 사용하며 44px 닫기 control을 제공한다. 입력 필드 검증, 권한 설명, warning/info처럼 수정 위치나 상태 문맥이 필요한 안내는 기존 인라인 표현을 유지한다.
- Job/Simulation의 terminal `failed`는 HTTP 또는 UI action 오류와 구분한 실행 결과다. `RunProgressSection`은 이 상태에서 upstream 실패 로그를 표시하지 않고 `simulation failed`라는 요약 상태만 표시하며, `WorkbenchActionErrorPopup`을 렌더링하지 않는다.
- Job 제출, WebSocket/refresh 요청 자체가 실패한 경우는 terminal `failed` 결과와 다르므로 공통 오류 모달로 표시한다.

- Query 기반 panel은 `loading`, `error`, `empty`, `data`를 구분한다.
- 보호 route는 권한 확인 전 protected child를 렌더하지 않는다.
- API 오류의 원문 token/header/credential을 UI details로 노출하지 않는다.
- create 요청의 network 결과가 불확실하면 무조건 재전송하지 않고 uncertain marker와 목록 재조회로 reconciliation한다.
- VTK timestep load 실패 시 마지막 정상 frame을 유지하고 실패 상태/재시도 UI를 별도로 표시한다.
- mock 연동은 disabled control 또는 “연동되지 않음” 상태를 표시하며 가짜 성공 데이터를 만들지 않는다.

## 재사용 판단

다음 중 둘 이상을 만족하면 공통 module 후보로 본다.

- 두 기능 이상에서 같은 의미와 계약으로 사용한다.
- 도메인 id나 endpoint를 몰라도 동작한다.
- props가 특정 page의 전체 state를 요구하지 않는다.
- 독립적으로 검토할 수 있고 lifecycle 소유가 명확하다.

단순히 JSX 모양이 비슷하지만 권한, state transition, DTO가 다른 경우에는 feature 전용으로 유지한다. Simulation과 Admin이 같은 Result/VTK 계약을 소비할 때는 data adapter와 viewer를 재사용하고 route별 선택·권한 orchestration만 분리한다.

## 현재 예외와 신규 코드 원칙

| 예외 | 현재 위치 | 신규 작업 원칙 |
| --- | --- | --- |
| 외부 EmailJS SDK | `ContactPage.tsx` → `lib/contactEmailClient.ts` | UI는 form 검증과 사용자 피드백만 소유하고 SDK 설정·호출·실패 매핑은 전용 client가 소유 |
| loose CMS JSON | `lib/api/cms.ts` | resource page 경계에서 명시적 view model로 좁힘 |
| loose simulation parameter snapshot | `sharedTypes.ts` | canonical/manual mapper에서 검증하고 UI에서 추측하지 않음 |

## 변경 시 동시 검토 대상

- Page/route 추가: [directory.md](directory.md), API route면 API 문서
- 상태/enum 추가: [state.md](state.md), transition이 있으면 [flow.md](flow.md)
- API DTO 변경: `lib/api/*`, [API 명세](../api/specification.md)
- persisted state 변경: migration/version, [DB/저장소 문서](../database/schema.md)
- 외부 연동 변경: [architecture.md](architecture.md), timeout/retry/error mapping 문서

## 채팅 자산 이미지 표시 (2026-09-10)

`ChatOriginalImage`는 원본 표시·확대 Dialog·다운로드 UI를 소유하며 endpoint나 token을 다루지 않는다. `useChatImage`는 viewport 관찰, 자원 참조 수명, 늦은 완료 무시를 담당한다. `lib/chatImageCache.ts`가 동일 원본을 최대 64 MiB/16항목 메모리에서 시간 만료 없이 공유하고 `lib/chatImageStorage.ts`가 로그인 세션별 IndexedDB 저장을 담당한다. `lib/api/chatImages.ts`가 DTO/인증 전송을 담당한다. 일반/플로팅 채팅과 Desktop/Mobile 모두 같은 [캐시 계약](chat-image-cache.md)을 따른다. 기존 Markdown data PNG와 새 asset 원본은 서로 변환하지 않는다.

## 시각화 데이터 다운로드 (2026-09-12)

별도의 `IntegratedChartsButton`/`IntegratedChartsDialog`가 같은 Job의 CSV 그래프를 연다. 범위·단일 X·복수 Y 선택과 처리는 `useIntegratedCharts`/전용 Worker에 위임한다. `IntegratedLineChart`는 공통 X·Y축으로 계산된 모든 Y계열을 단일 SVG에 겹쳐 표시하고 열별 범례·값 탐색을 제공한다. 기존 `AnalysisChartFrame`의 확대·PNG UI에 전체 계열을 전달한다. [모듈 계약](integrated-data-charts.md).

Workbench에서는 `VisualizationContextPanel`이 선택 Job ID로 그래프 진입점을 계속 소유한다. Result가 없는 동안의 다운로드 영역과 VTK pane portal 사이로 그래프를 이동시키지 않는다. Result·field·pane 갱신은 기존 hook/Worker 수명에 영향을 주지 않으며 Job 변경/해제에서만 소유 컴포넌트를 교체한다. 외부 도구 레이아웃의 `VtkResultViewer`는 중복 그래프 버튼을 생성하지 않고 독립 inline viewer만 자체 진입점을 사용한다.

`IntegratedChartCache`는 hook 인스턴스에 귀속된 완료 범위의 자원을 소유한다. `CachedIntegratedRange`는 Worker processor·헤더 통계·수신 byte 크기·마지막 X/Y 그래프 모델이며 서버 DTO와 분리한다. Hook은 수신/파싱이 모두 끝난 후에만 등록하고 UI는 재사용 안내만 표현한다. 동일 범위 재열기는 기존 모델을 즉시 전달하며 캐시 미적중만 API adapter와 새 Worker를 사용한다.

`IntegratedLineChart`는 `useIntegratedChartViewport`를 소유하고 `IntegratedChartControls`와 `IntegratedChartPlot`을 조립한다. Controls는 0.5~1000배 축별 슬라이더·확대/축소·초기화, Plot은 clip된 선과 현재 축·커서·보이는 점의 값 탐색을 표현한다. `useIntegratedPlotNavigation`이 SVG별 native wheel, Space modifier, pointer capture·드래그 수명을 관리하고 계산은 `integratedChartViewport`에 위임한다. 방향 이동 버튼은 제공하지 않으며 데스크톱 Space+드래그와 모바일 터치 드래그를 지원한다. 원본/확대창 viewport를 공유하므로 PNG도 현재 배율·위치의 그래프를 저장한다.

`IntegratedChartPlot`은 `integratedChartHover`의 최근접 선/점 탐색 결과를 `IntegratedChartTooltip`에 전달한다. Hover 모델은 CSV/표시점 모델과 분리하고 원본점 값과 표시선의 선형 보간 값을 구별한다. Tooltip은 plot 안에서 위치를 조절하며 입력을 가로채지 않는다. 마우스·터치·키보드와 확대창에 동일한 값 카드를 제공하고 PNG에는 포함하지 않는다.

파일 선택은 `SidebarDownloadDialog`의 Radix checkbox dropdown과 전체 선택/해제로 표현한다. `useSidebarDownload`가 복수 선택과 rangeKey별 범위 view model을 만들고 `downloadSelection.ts`가 순차 준비와 단일 ZIP 게시를 담당한다. 공통 `DropdownMenuContent`의 optional `container` prop으로 fullscreen viewer 안에서도 메뉴를 표시한다. 생략하면 기존 body portal을 사용한다.

`SidebarDownloadDialog`는 파일·범위·진행/오류 표현만 담당한다. `useSidebarDownload`는 owner별 작업 수명과 선택을, `integratedDataSource`는 PFM snapshot 목록/다운로드를, `vtkDataSources`는 cache/분석 Worker를 조합한다. `VtkResultViewer`는 현재 field·카드·프로파일·ROI·표시 설정을 전달하고 `ResultWorkspace`는 공개 Job ID를 전달한다. Result가 아직 없으면 `VisualizationContextPanel`의 `IntegratedDataDownloadButton`이 같은 흐름에 Job만 연결한다. 데스크톱은 Job 기반 `IntegratedDataDownloadButton`과 샘플이 준비된 1D 프로파일 결과 카드의 CSV 버튼을 제공한다. `VisualizationDownloadAvailabilityProvider`는 데스크톱의 범용 선택, 다른 분석 CSV/JSON, 화면·그래프 PNG와 원본 VTK 내보내기 표현을 숨기고 모바일의 기존 동작은 유지한다. [파일 형식과 책임](sidebar-download-plan.md).

`MobileViewerChoice`는 모바일 실행 도구의 선택 모달과 포커스/열림 상태만 소유한다. 필드 검증·렌더링 모드·분할 가능 여부는 기존 호출부가 소유한다. Desktop Select 계약은 유지한다.

모바일 컬러바 배치/눈금 계산은 `vtkColorMaps.ts`, native 제목·눈금 배치는 `vtkScalarBarLayout.ts`가 소유한다. `VtkScalarBarInteractionOverlay`는 모바일 하단 고정 컬러바의 설정 접근과 Desktop 이동/크기 조절을 구분한다.

카메라 모드 버튼은 `VtkResultViewer`가 표시하고 `vtkMobileGestureController`가 선택 모드를 한 손가락/펜의 pan·spin modifier로 전달한다. 2D 잠금과 멀티터치 lifecycle은 기존 controller 경계에서 유지한다.

연구자 게시판은 [게시판 명세](research-feedback-board.md)의 UI/hook/API 분리를 따른다. `useFeedbackBoard`가 전체 form의 글을 합친 이슈 목록과 페이지를 소유하고 `FeedbackBoardPage`가 PC·모바일 공통 이슈 목록과 Open/Closed 보기 상태를 표현한다. `useFeedbackIssueNavigation`은 상세 진입과 브라우저 뒤로가기의 목록·상세 선택을 담당한다. 기존 Google Form형 시트 component는 제거하고 관리자 embed와 연구자 route에서 같은 게시판 기능을 조립한다. Workbench와 실험 대시보드의 피드백 action은 `FeedbackBoardDialog`를 공유한다. PC·모바일 모두 기존 `FeedbackBoardPage`를 embedded 모드로 조립하며 `navigationMode="local"`로 부모 화면의 방문 기록을 유지한다. `useFeedbackDialogPosition`은 이동·수동 크기·포인터 제스처·키보드 조작과 화면 경계 보정을 소유한다. `FeedbackBoardDialog`는 본문과 분리된 하단 크기 조절 손잡이를 조립하고 수동 크기에서도 같은 게시판 mount를 유지한다. 공통 Dialog는 `showOverlay` 기본값 true를 제공하며 피드백 게시판만 false로 사용한다. 공통 포커스·닫기와 기존 글·댓글 편집기의 중첩 모달 동작은 유지한다.

게시글별 댓글은 `FeedbackComments.tsx` / `useFeedbackComments.ts`가 공용 댓글과 분리된 계정·form·row query 및 페이지/편집 상태를 소유한다. 게시글 전환 시 local 상태를 초기화하고 scope가 다른 응답·변경을 거부한다. 자세한 경로와 오류 동작은 [게시글별 댓글](research-feedback-board.md#게시글별-댓글)을 따른다.

## 시각화 요청 조절과 다운로드 오류 처리 (2026-09-19)

PC·모바일 공통 manifest 공유·동시성·대기열·재시도 예산, CSV snapshot 복구와 검증 한계는 [요청 조절 명세](visualization-resilience.md)를 따른다. `lib/api/visualizationManifestRequests.ts`가 탭 단위 manifest 요청과 세션별 구독을 소유하고 기존 UI hook은 선택과 표시 상태를 소유한다.


## 시각화 증분 갱신 적용 (2026-09-20)

`useVtkTimestepCache`는 완성 목록만 적용한다. `useVtkPhysicalTimeCatalog`는 공유 store를 구독하며 `VtkTimestepTimeline`은 갱신 중 기존 축을 유지한다. `VtkResultViewer`의 현재 시간은 갱신 metadata를 반영한다. Supplemental field는 현재 frame demand만 조회한다.

기존 전체 catalog 자동 캐싱·24개 선행 로딩 설명은 현재 기준 최대 4개 이웃 정책으로 대체한다. 24개 window는 보존 범위다. 상세 계약 한계와 검증은 [구현 결과](visualization-incremental-update-plan.md#구현-결과-2026-09-20)를 따른다.

## 선택 출력 준비 경계 (2026-09-21)

`useDirectVisualizationPreparation.ts`가 Result 상세/fields 준비, 조기 field 게시, 동일 Result pane 보존, generation 검사와 준비 오류 전이를 담당한다. `Simulation2Page`는 workflow setter와 UI callback을 연결한다. `visualizationFields.ts`는 상세 field를 먼저 전달하고 필요한 live fields를 adapter로 대조한다. [실제 catalog와 첫 렌더 흐름](visualization-early-load.md).

## 시각화 전송 설정 소유권

`VtkOptimizationSettingsFields`는 공통 gzip/원본 선택 및 원본 경고를 표시하고 `useWorkbenchSettings`는 version 9 boolean `vtkTransferGzip`을 저장·동기화한다. `visualizationTransferSettings`를 통해 API adapter가 값을 읽으며 `visualizationChunkTransport`가 프록시의 raw byte 전송을 담당한다. UI는 URL이나 HTTP 요청을 구성하지 않는다. [상세 계약](visualization-transfer.md).


## 실험 간 비교 (2026-10-18)

ExperimentComparisonDialog는 ResultWorkspace의 선택 pane toolbar에 연결된다. ComparisonSelectionCard는 한쪽 선택, ExperimentComparisonReport는 원본별 통계/제한/입력 차이만 표현한다. [상세 명세](experiment-comparison.md).


## 작업 상태 저장·복원

ViewerWorkspaceContext는 현재 한 viewer의 save/restore 계약과 복원 표시용 loading·workspaceStatus를 제공한다. `ViewerWorkspaceRestoreAction`은 PC·모바일 결과 뷰어의 작업 저장 바로 오른쪽에 배치하며 복원 버튼과 PC 상태 모달을 소유하고, 모바일에서는 기존 상태 문구를 유지한다. PC 저장 완료·오류 문구는 페이지에서 저장 전이 뒤 토스트로 안내한다. `useViewerWorkspace`는 명시적 복원 시작 시 이전 상태 문구를 지운다. AnalysisWorkspace.restore는 도구 입력만 받으며 측정 결과와 방문 이력을 초기화한다. ComparisonPanel과 SavedComparisonPanel은 선택과 서버 persistence 책임을 분리한다.

`LocalVtkUploadView`는 저장 버튼과 진행/오류만 표시한다. `useResultImport`가 선택된 XML series의 검증·세션/빈 Simulation 연결·인증 경계·재시도를 소유한다. `localVtkImport`는 원본 File을 수정하지 않는 순수 경로/목록 구성을, `lib/api/resultImports`는 인증 multipart transport를 담당한다. 완료 callback은 기존 작업 화면 navigation만 전달한다.

카메라·줌과 이름 있는 최대20개 결과 보기 저장은 [저장한 보기 계약](viewer-snapshots.md)을 따른다. 기존 마지막 작업 저장은 유지하고, 원본 hash·선택·소유권을 검증한 뒤 동일 source의 카메라를 복원한다. `state/useViewerSnapshots.ts`가 CAS·인증 세대·실패 보존을, `ViewerSnapshotsDialog.tsx`가 PC·모바일 UI를 소유한다.

## 실행 준비 경계 (2026-10-26)

`ExecutionPreparationDialog`는 저장된 필수 검토값·개수와 TDB/MPI를 보여 주고 명시적인
동의를 받는다. 옵션 변경은 동의 체크를 초기화한다. `WorkbenchRunControls`는 별도
준비 control slot을 표시하며 인증/transport를 소유하지 않는다. 기존
`PreRunReviewDialog`는 label override로 준비 옵션 선택에 재사용하지만 기본 실행 동작은
유지한다. 파라미터의 기존 검토 확인은 값의 승인만 뜻한다.

`useExecutionPreparation`이 GET→동일 저장값 확인→검토→재확인→POST→동일 결과 확인을
관리한다. 편집·대기 채팅·활성 Job·세션 전환·준비 옵션 변경은 해당 비동기 문맥을
무효화한다. 취소된 요청의 늦은 응답은 적용하지 않는다. `executionPreparation.ts`는
값과 identity의 동등성, 표시할 검토 항목, receipt의 옵션 일치 판정을 소유한다.
API DTO와 body/경로는 `lib/api/simulations.ts`, Job의 선택적 준비 ID는
`lib/api/jobs.ts`에 있다. 실제 최종 시작은 최신 GET의 receipt를 확인한 기존 Job
유스케이스가 담당한다. PC·모바일 모두 동일 hook과 dialog를 사용한다.

TDB 선택은 `resolveExecutionTdbFile` 한 곳에서 해석한다. 아직 선택하지 않은 경우에만
유효 prepared receipt 또는 저장된 TDB를 복원하며, 사용자가 명시한 템플릿 기본값은
현재 exact 템플릿이 확인될 때까지 준비·실행·미리보기를 보류한다. capability,
AA 미리보기, 준비 승인 화면, 실제 Run은 같은 해석값을 사용한다. TDB 변경은 열린
실행 요청을 무효화한다.

프로필 Markdown은 현재 입력값만 요약하며 null을 템플릿 예시값으로 대체하지 않는다.
`NABT`/`NPHAT`가 지정되면 활성 원소·상 슬롯까지만 표시하고, `EPSK*`의 0도 원문대로
표시한다. 입력창의 템플릿 placeholder와 실제 조건 요약은 구분된다.

## 상 ID 색상과 범례 (2026-11-15)

`VtkResultViewer`의 `iPH1`(상 ID)과 `iP1`(결정립/상 ID)은 타임스텝의 최솟값·최댓값으로 색을 다시 정하지 않는다. 사용자 제공 ParaView의 `Remoting/Views/Resources/utilities_remotingviews.xml`에서 `IndexedLookup` 범주 색상과 자동 범위 재조정 `Never`를 확인했다. `vtkLookupTable.ts`가 기존 계면 오버레이의 `interfaceIdColor`를 각 정수 ID의 고정 RGB anchor로 사용하고, scene의 기존 color transfer function 객체를 재사용한다. 범례의 표시 범위는 최소 ID 1을 포함하고 현재 ID의 정수 최대치까지 확장하되 최소 2까지 표시한다. 이후 새 ID가 나타나 범례 상한이 커져도 기존 ID의 색은 바뀌지 않는다. 상 이름이나 분율을 ID에서 추론하지 않는다.

`vtkColorMaps.ts`는 이 두 ID field의 범례 눈금을 정수 경계 사이 0.2 간격으로 생성한다. 범위가 20을 넘더라도 같은 간격을 유지한다. 일반 연속 field는 기존 자동·캐시·수동 범위와 컬러맵을 유지한다. ID field에서는 효과 없는 범위·컬러맵 편집을 비활성화하고 Desktop·Mobile의 동일한 ID 색상과 0.2 눈금을 사용한다. 범위 PNG의 별도 렌더러도 같은 ID 팔레트와 표시 범위를 사용한다. 원본 scalar 배열, 분석 값, API 및 내보내기 데이터 계약은 변경하지 않는다.

`interface(iPH1|iP1,rP2,threshold)` 오버레이는 격자의 검은 계면을 표시하기 위해 mapper의 직접 RGBA 색상을 유지한다. 컬러바는 별도의 고정 ID lookup table에 연결해 기본 ID 필드와 같은 색상·범위·눈금을 표시한다. 계면 조건을 설명하는 별도 legend도 유지하며, 컬러바 이동·크기·글자 설정 UI는 Desktop·Mobile에서 계속 사용할 수 있다.


## Source draft review and application (Stage B)

`ResearchDraftActions`, `ResearchDraftReviewControls` and `ResearchDraftReviewEntry` extend the per-message evidence surface. Hooks own application/recovery and API adapters own DTO transport. See [research drafts](research-drafts.md).


## Stage C literature comparison

See [literature comparison](literature-comparison.md) for original-preserving image alignment, per-result CAS restoration, protected image lifecycle and quantitative-basis separation.

### Feedback mention ownership

The feedback editor and PPT composer assemble `FeedbackMentionPicker`. Search and tag persistence belong to dedicated hooks through `lib/api/feedbackMentions.ts`. The API server owns permissions, recipient email lookup, persistence and SMTP. No user email or mail transport enters the presentation layer. See [the feedback board](research-feedback-board.md).

LabMeetingPage는 제목과 탐색기 사이에 LabMeetingSharedBoardCard를 조립한다. 카드는 전체 너비 진입 버튼이며 folderId 선택만 전달한다. 서버 데이터·업로드는 useLabMeetingWorkspace와 lib/api adapter를 경유한다.

### 타임스텝 드래그와 모델 준비

`useVtkSliderScrub`은 마우스·터치 thumb draft를 즉시 갱신하고 첫 이동과 이후 100ms 간격으로 최신 위치를 실제 선택에 전달한다. Release는 최종 위치를 즉시 적용하며 Pointer cancel은 대기 중 이동만 버리고 마지막 preview를 유지한다. Keyboard는 즉시 반영한다. Mobile toolbar에는 timestep slider를 제공하고 물리 시간 전체 catalog 조회는 기존 desktop 범위로 유지한다. `vtkModelPreparation.ts`는 viewer/player별 단일 Worker, 우선순위·중복 제거·취소·LRU를 소유한다. `vtkModel.worker.ts`는 기존 과학 배열 계산을 재사용하고 결과 ArrayBuffer를 transfer한다. 재생의 속도 간격은 마지막 render 완료 시각부터 계산해 다음 모델 준비 시간 뒤 같은 간격을 중복으로 더하지 않는다.


### 관리자 시뮬레이션 제어

`adminSimulationsPanel.tsx`는 PC의 Created와 Details 사이에 MPI 열을 표시한다. 모바일 펼침 영역도 Created 다음에 같은 노드 이름을 표시한다. `adminSimulationJobsPanel.tsx`는 PC·모바일 공용 `JobCheckpointControls`를 재사용하며 Lab ID·선택 Job 일치 여부와 pending 상태에 따라 액션을 제한한다. 체크포인트 조회/제어 중에는 중지와 Lab 동기화를 막고, 중지 확인창이 열린 동안 체크포인트 액션을 막는다. 완료 Job에는 일시중지/재개를 노출하지 않는다.
