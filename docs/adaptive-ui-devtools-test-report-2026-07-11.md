# 적응형 UI Chrome DevTools 테스트 보고서

- 작성일: 2026-07-11 (KST)
- 프로젝트: `pfm-FE`
- 테스트 대상: `https://cmsl.kookmin.ac.kr`
- 소스 교차 검토 기준: branch `UI-개선`, commit `a14dde0`
- 테스트 도구: Chrome stable + `chrome-devtools-mcp@latest`
- 인증 상태: 비로그인

## 1. 결론

공개 웹 영역의 적응형 UI는 **조건부 실패**로 판정한다. 데스크톱과 일반적인 세로형 모바일 화면의 대부분은 사용할 수 있었지만, 릴리스 전에 처리해야 할 High 이슈 4건이 실제 배포 사이트에서 재현됐다.

1. 홈의 Latest News 카드가 모바일 문서 폭을 616px까지 확장해 오른쪽 콘텐츠가 잘린다.
2. 홈은 짧은 가로 화면에서 Hero CTA가 사라지고, 방향 전환 후에는 Visual Viewport가 비정상 확대되어 Hero와 메뉴가 잘린다.
3. Introduction Hero 제목은 844×390에서 상·하단이 실제로 클리핑된다.
4. Publications 페이지네이션은 360px와 320px에서 Previous/Next 컨트롤이 화면 밖으로 잘린다.

인증이 필요한 `/simulation2`와 `/cmsl20043` 내부 UI는 **판정 보류**다. 비로그인 상태에서 각각 로그인 화면으로 이동하거나 `/auth/me` 401 상태에 머물렀으므로, 실제 워크벤치와 관리자 탭의 반응형 품질을 승인할 근거가 없다.

요약:

| 구분 | 결과 |
| --- | --- |
| 자동 측정 | 20개 기본 경로 × 14개 뷰포트 = 280개 상태 |
| 추가 상호작용 | 모바일 메뉴, Escape, 회전, 로그인 모달, News/Gallery 상세 진입 |
| 동적 상세 | `/board/news/12`, `/board/gallery/11` |
| 증거 | JSON 3개, 스크린샷 88개 |
| 확정 결함 | High 4, Medium 5, Low 2 |
| 브라우저 실행 오류 | 0 |
| 깨진 이미지 요청 | 자동 측정상 0 |
| 인증 영역 | `/simulation2`, Admin, 게시물 편집기 판정 보류 |

전체 원시 결과는 [raw-results.json](../artifacts/adaptive-ui-devtools-2026-07-11/raw-results.json), 추가 상호작용 결과는 [targeted-results.json](../artifacts/adaptive-ui-devtools-2026-07-11/targeted-results.json)에서 확인할 수 있다.

## 2. 테스트 방법

Chrome DevTools MCP를 격리된 Headless Chrome에 연결해 배포 사이트를 직접 열고 다음 항목을 측정했다.

- 실제 Layout/Visual Viewport와 `documentElement.clientWidth`, `scrollWidth` 비교
- 화면 밖으로 나간 interactive element와 잘린 element 탐지
- Header, Main, Footer 및 주요 Hero의 bounding box와 내부 `scrollHeight` 비교
- 브라우저 크기 변경과 세로↔가로 방향 전환 후 재배치 확인
- 모바일 내비게이션 열기, body scroll lock, Escape 닫기 확인
- 실제 News/Gallery 카드 클릭 후 동적 상세 화면 확인
- 로그인 회원가입 모달의 화면 내 배치와 내부 스크롤 확인
- Console issue/error, XHR/fetch 상태, 깨진 이미지 확인

네트워크 헤더는 MCP 실행 옵션에서 마스킹했다. 로그인, 저장, 삭제, 업로드, 폼 제출처럼 데이터를 변경하는 작업은 수행하지 않았다.

### 2.1 뷰포트 매트릭스

| 범주 | 뷰포트 | 목적 |
| --- | --- | --- |
| Desktop | 1440×900 | 기준 데스크톱 |
| Laptop | 1366×768 | 일반 노트북 |
| Boundary | 1280×800 | Desktop Header 및 Workbench 경계 상단 |
| Short laptop | 1280×720 | 낮은 높이의 데스크톱 분기 |
| Boundary | 1279×800 | Compact Header 및 Workbench 경계 하단 |
| Tablet landscape | 1024×768 | 중간 폭 및 resize 대응 |
| Tablet portrait | 768×1024 | 비터치 태블릿 |
| News boundary | 767×1024 | News card/row 분기 하단 |
| Touch tablet | 768×1024, DPR 2 | 터치 입력 분기 |
| Large mobile | 430×932, DPR 3 | 대형 모바일 |
| Mobile | 390×844, DPR 3 | 대표 모바일 |
| Short mobile | 360×640, DPR 3 | 낮은 모바일 |
| Minimum mobile | 320×568, DPR 2 | 최소 지원 폭 후보 |
| Mobile landscape | 844×390, DPR 2 | 방향 전환 및 낮은 높이 |

768×1024는 비터치와 터치 모드로 각각 검사했다. 1279px와 1280px는 저장소 문서에 정의된 Header 및 `/simulation2` 경계를 검증하기 위해 연속 비교했다.

### 2.2 경로 범위

| 영역 | 경로 | 결과 |
| --- | --- | --- |
| Home/Introduction | `/`, `/introduction` | 결함 재현 |
| People | `/people/professor`, `/people/members`, `/people/alumni` | Professor 개선점 외 주요 overflow 없음 |
| Research | `/research/pfm`, `/research/films`, `/research/biodegradable` | 샘플 범위 통과 |
| Publications | `/publications` | 모바일 페이지네이션 결함 |
| Contact | `/contact` | 샘플 범위 통과 |
| Board list | `/board/news`, `/board/gallery` | Gallery 이미지 표시 결함, News console issue |
| Board detail | `/board/news/12`, `/board/gallery/11` | 진입 성공, 가로 overflow 없음 |
| Board edit | `/board/news/12/edit`, `/board/gallery/11/edit` | `Loading editor...` 상태로 판정 보류 |
| Auth | `/pfm_chat/login` | 첫 화면 정보 우선순위 문제, 모달 통과 |
| Auth compatibility | `/forgot-password`, `/reset-password` | `/pfm_chat/login`으로 이동 확인 |
| Simulation | `/simulation2` | `/pfm_chat/login`으로 이동, 내부 미검증 |
| Viewer | `/viewer` | 샘플 범위 통과 |
| Admin | `/cmsl20043` | `/auth/me` 401, 내부 미검증 |
| Admin compatibility | `/cmsl2004`, `/cmsl20042` | `/cmsl20043`로 이동 후 401, 내부 미검증 |

## 3. 확정 Findings

### RWD-01. 홈 Latest News가 모바일 문서 폭을 확장함

- 심각도: **High**
- 상태: 배포본 재현 완료
- 영향 뷰포트: 390×844, 360×640, 320×568
- 주요 증거: [home Latest News 360×640](../artifacts/adaptive-ui-devtools-2026-07-11/targeted__home-latest-news-360x640.webp)

360px로 새로 연 상태에서 다음 값이 측정됐다.

| 항목 | 값 |
| --- | ---: |
| Root viewport | 360px |
| Main client width | 360px |
| Main/document scroll width | 616px |
| Latest News row client width | 294~296px |
| 해당 row scroll width | 580~584px |

첫 번째 큰 Gallery 카드는 화면에 들어오지만 그 아래의 가로형 카드들은 이미지와 텍스트가 616px 문서 폭을 만들며, 제목과 설명의 오른쪽이 전역 `overflow-x: hidden`에 의해 잘린다. 390px와 320px에서도 문서 폭은 동일하게 616px이었다. 1440px에서 1024px로 줄이는 resize 시나리오에서도 홈 문서 폭이 1120px로 남았다.

기대 결과는 모든 카드의 min-content 폭이 컨테이너 폭 이하로 축소되고, 문서 폭이 viewport를 넘지 않는 것이다.

소스 상관관계:

- `components/pages/public/HomePage.tsx:444`: `flex gap-6`
- `components/pages/public/HomePage.tsx:447`: 썸네일 `w-32 flex-shrink-0`
- `components/pages/public/HomePage.tsx:450`: 텍스트 flex item에 `min-w-0` 없음
- `app/globals.css:12`: 전역 `overflow-x: hidden`이 초과 영역을 숨김

### RWD-02. 홈 가로 모드에서 CTA가 사라지고 회전 후 화면이 확대·클리핑됨

- 심각도: **High**
- 상태: Fresh landscape 및 portrait→landscape 회전 모두 재현
- 영향 뷰포트: 844×390
- 증거: [fresh landscape](../artifacts/adaptive-ui-devtools-2026-07-11/targeted__home-fresh-landscape-844x390.webp), [회전 직후](../artifacts/adaptive-ui-devtools-2026-07-11/targeted__home-rotate-landscape.webp)

새로 연 844×390 화면에서도 Home Hero의 높이는 351px인데 내부 `scrollHeight`는 481px이었다. `overflow-hidden` 때문에 제목 상단 일부와 CTA가 Hero 바깥에서 보이지 않는다.

390×844에서 콘텐츠 로딩을 마친 뒤 844×390으로 방향을 전환하면 더 큰 문제가 발생했다.

- Root width: 844px
- Visual Viewport width: 534.35px
- Visual Viewport scale: 1.579
- Header menu button 위치: x=788~828px

따라서 DOM 상 메뉴 버튼은 844px 안에 있어도 사용자가 보는 534px 영역 밖으로 밀리고, Hero 제목도 과도하게 확대된 채 좌우가 잘린다. 새로 연 가로 화면에서는 scale=1이므로 **가로 레이아웃 자체의 높이 부족**과 **회전 후 viewport 재계산 실패**를 별도 원인으로 봐야 한다.

소스 상관관계:

- `components/pages/public/HomePage.tsx:191`: `h-[90vh] overflow-hidden`
- Hero 내부의 대형 제목, 설명, 두 CTA가 동일한 고정 높이 안에 배치됨

### RWD-03. Introduction Hero가 844×390에서 상·하단 클리핑됨

- 심각도: **High**
- 상태: 배포본 재현 완료
- 영향 뷰포트: 844×390
- 증거: [Introduction landscape](../artifacts/adaptive-ui-devtools-2026-07-11/targeted__introduction-fresh-landscape-844x390.webp)

Hero의 `clientHeight`는 389px, `scrollHeight`는 415px으로 내부 콘텐츠가 26px 더 컸다. 실제 캡처에서도 첫 문장의 시작과 다음 줄 하단이 잘려 핵심 메시지를 정상적으로 읽기 어렵다.

소스 상관관계:

- `components/pages/public/introduction/Section1_Intro.tsx:23`: `h-screen ... overflow-hidden`
- `components/pages/public/introduction/Section1_Intro.tsx:60`: 844px 폭에서 `md:text-7xl` 적용

폭만 기준으로 큰 타이포그래피를 적용하고 짧은 높이를 고려하지 않은 조합이다.

### RWD-04. Publications 페이지네이션이 360px 이하에서 잘림

- 심각도: **High**
- 상태: 배포본 DOM 측정으로 재현 완료
- 영향 뷰포트: 360×640, 320×568

| 뷰포트 | Pagination 위치 | 결과 |
| --- | --- | --- |
| 360px | x=-13~373px, width 385px | Previous와 Next 양쪽이 일부 잘림 |
| 320px | x=-33~353px, width 385px | Previous 아이콘은 x=-23~-7px로 완전히 화면 밖 |

`Previous + 1~5 + Next`가 줄바꿈이나 축소 없이 한 줄에 고정된다. 전역 가로 overflow 숨김 때문에 사용자가 가로 스크롤로 복구할 수도 없다. 페이지 이동이라는 핵심 동작이므로 High로 분류했다.

소스 상관관계:

- `components/ui/pagination.tsx:21`: 한 줄 `flex flex-row gap-1`
- `components/ui/pagination.tsx:62`, `:78`: Previous/Next 텍스트 버튼
- `components/pages/public/PublicationsPage.tsx:122`, `:271`: 최대 5개 번호 렌더

News와 Gallery도 같은 공통 컴포넌트와 최대 5개 번호 정책을 사용한다. 현재 배포 데이터는 두 목록 모두 1페이지여서 Pagination이 렌더되지 않았으므로, 이 두 경로는 확정 결함이 아니라 재발 가능성이 높은 소스 위험이다.

### RWD-05. Gallery 카드 이미지 대부분이 빈 영역으로 표시됨

- 심각도: **Medium**
- 상태: 배포본 시각 재현 완료
- 영향 뷰포트: 390×844, 360×640
- 증거: [Gallery 390×844](../artifacts/adaptive-ui-devtools-2026-07-11/gallery__mobile-390x844.webp), [Gallery 360×640](../artifacts/adaptive-ui-devtools-2026-07-11/gallery__mobile-short-360x640.webp)

카드의 `aspect-video` 미디어 영역 중 상단의 얇은 띠에만 이미지가 보이고 나머지 대부분은 흰색으로 남는다. 자동 검사에서는 이미지 9개, broken image 0개였으므로 요청 실패보다는 이미지 fill/size 계산 또는 렌더링 문제로 보인다.

소스 검토 지점:

- `components/pages/board/GalleryListPage.tsx:114`
- `components/pages/board/GalleryListPage.tsx:115`
- `components/pages/board/GalleryListPage.tsx:116`
- `components/cms/CmsImage.tsx:31`

원인은 computed style과 Next Image의 최종 inline size를 수정 후 재확인해야 한다.

### RWD-06. 모바일 메뉴의 접근성 이름과 키보드 닫기 동작이 누락됨

- 심각도: **Medium**
- 상태: 배포본 및 키보드 상호작용 재현 완료
- 영향 뷰포트: 1279px 이하
- 증거: [메뉴 열린 상태](../artifacts/adaptive-ui-devtools-2026-07-11/targeted__mobile-navigation-open.webp), [Escape 입력 후](../artifacts/adaptive-ui-devtools-2026-07-11/targeted__mobile-navigation-after-escape.webp)

시각적으로는 Home부터 PFM Tools, 언어 전환, 닫기 버튼까지 오른쪽 drawer 안에 표시되어 메뉴 항목 parity는 통과했다. 그러나 접근성 트리에서 opener는 이름 없는 `button`이었고, 버튼 자체에도 text, `aria-label`, `title`이 없었다.

메뉴를 연 뒤 Escape를 입력한 결과:

- drawer: 계속 표시
- `body` overflow: 계속 `hidden`
- dialog 또는 `aria-modal` semantic: 0개
- People/Research/Board/PFM Tools submenu의 `aria-expanded`: 없음

Escape 후 scroll lock이 남는 것은 “닫힌 뒤 lock 복원 실패”가 아니라 **Escape로 drawer가 닫히지 않았기 때문**이다.

현재 저장소의 `components/layout/MobileNavigation.tsx:171`에는 opener `aria-label`이 있으므로 이 항목은 배포본과 현재 소스 간 drift도 의미한다. 반면 Escape listener, dialog semantic, submenu expanded state 누락은 현재 소스에서도 확인된다.

### RWD-07. 로그인 핵심 입력이 첫 화면 아래로 밀림

- 심각도: **Medium**
- 상태: 배포본 재현 완료
- 영향 뷰포트: 360×640, 320×568, 844×390
- 증거: [360×640](../artifacts/adaptive-ui-devtools-2026-07-11/login__mobile-short-360x640.webp), [844×390](../artifacts/adaptive-ui-devtools-2026-07-11/login__mobile-landscape-844x390.webp)

360×640에서 첫 번째 ID 입력의 y 좌표는 636.5~680.5px였다. 입력 상단 약 3.5px만 첫 viewport 경계에 걸리고 실질적으로는 정책 안내 아래에 숨는다. 844×390에서는 첫 화면 전체가 정책 panel에 사용되어 로그인 입력이 보이지 않는다.

폼이 제거된 것은 아니며 세로 스크롤로 접근할 수 있다. 다만 로그인 페이지의 핵심 행동보다 정책 설명이 먼저 전체 화면을 점유해 발견성이 크게 낮다.

반대로 회원가입 모달은 360×640에서 통과했다.

- Dialog: y=25.6~614.4px
- Client height: 587px
- Scroll height: 825px
- `overflow-y: auto`
- 증거: [회원가입 모달](../artifacts/adaptive-ui-devtools-2026-07-11/targeted__login-signup-dialog-mobile.webp)

소스 상관관계:

- `components/pages/auth/LoginPage.tsx:535`: `min-h-[680px]`
- `components/pages/auth/LoginPage.tsx:540`: `lg`부터만 2열
- `components/pages/auth/LoginPage.tsx:541`: 정책 panel
- `components/pages/auth/LoginPage.tsx:582`: 실제 로그인 form 시작

### RWD-08. Professor 이미지가 짧은 모바일 첫 화면을 독점함

- 심각도: **Medium**
- 상태: 시각 재현, 가로 overflow는 미재현
- 영향 뷰포트: 360×640, 320×568
- 증거: [Professor 360×640](../artifacts/adaptive-ui-devtools-2026-07-11/professor__mobile-short-360x640.webp)

프로필 이미지가 첫 화면 대부분을 차지하고 이름, 직책, 연락처는 아래 fold로 밀린다. 320~430px 자동 측정에서는 가로 overflow가 없었으므로 “이미지가 가로로 잘린다”고 판정하지 않는다.

현재 소스는 `components/pages/public/ProfessorPage.tsx:73`에서 이미지에 `w-96 h-[32rem] flex-shrink-0`을 사용한다. 배포본과 소스의 최종 크기 차이를 확인하면서 모바일에서는 `w-full max-w-*`와 비례 높이를 적용할 필요가 있다.

### RWD-09. News 상세의 CMS heading 타이포그래피가 모바일에서 과도하게 큼

- 심각도: **Medium**
- 상태: 동적 상세에서 재현
- 영향 뷰포트: 390×844
- 증거: [News 상세](../artifacts/adaptive-ui-devtools-2026-07-11/targeted__news-detail-mobile.webp)

`/board/news/12`는 가로 overflow 없이 표시됐지만, 본문 heading 한 개가 224px 높이를 차지하며 몇 단어마다 줄바꿈된다. 긴 게시물에서 스크롤 비용과 정보 밀도가 과도하다. Gallery 상세 `/board/gallery/11`은 같은 폭에서 상대적으로 정상적으로 표시됐다.

공통 렌더 지점은 `components/pages/board/NoticeDetailPage.tsx:115`의 `prose` 컨테이너와 `:117`의 CMS HTML이다. 모바일용 heading 크기 상한을 두거나 CMS 입력 규칙을 제한해야 한다.

### RWD-10. Introduction 하단 고정 버튼이 copyright를 가림

- 심각도: **Low**
- 상태: 배포본 재현 완료
- 영향 뷰포트: 390×844
- 증거: [Introduction 하단](../artifacts/adaptive-ui-devtools-2026-07-11/introduction__mobile-scroll-bottom.webp)

페이지 최하단에서 우측 고정 Scroll-to-top 버튼이 footer copyright 문구 위에 겹친다. `components/layout/ScrollToTopButton.tsx:32`의 고정 위치를 footer와 safe-area를 고려해 조정해야 한다.

### RWD-11. News 검색 field에 id/name이 없음

- 심각도: **Low**
- 상태: Chrome Console issue 재현
- 영향 경로: `/board/news`

DevTools가 `A form field element should have an id or name attribute` issue 1건을 보고했다. 적응형 overflow 결함은 아니지만 모바일 폼 접근성과 자동 완성 품질에 영향을 주므로 함께 기록한다.

## 4. 통과 또는 문제를 재현하지 못한 항목

다음 항목은 테스트 범위 안에서 통과했다.

- 1280px에서는 전체 desktop navigation, 1279px에서는 mobile menu로 전환됐다.
- 열린 mobile drawer는 오른쪽 방향, 전체 메뉴 항목, 언어 전환을 화면 안에 표시했다.
- Members, Alumni, 세 Research 경로, Contact, Viewer에서 샘플 viewport 기준 가로 overflow가 없었다.
- News 목록과 `/board/news/12` 상세는 가로 overflow가 없었다.
- `/board/gallery/11` 상세는 텍스트와 본문 이미지가 viewport 안에 표시됐다.
- 로그인 회원가입 dialog는 360×640 안에 들어오고 내부 스크롤이 가능했다.
- 자동 측정 대상 전체에서 broken image 요청은 0개였다. Gallery의 흰 영역은 요청 실패와 별개의 layout/rendering 현상이다.
- `/forgot-password`, `/reset-password`는 현재 구조에 맞게 `/pfm_chat/login`으로 이동했다.
- `/cmsl2004`, `/cmsl20042`는 `/cmsl20043`으로 이동했다.

“통과”는 샘플 데이터와 해당 브라우저 조건에서 결함을 재현하지 못했다는 뜻이며, 물리 기기 전체 호환을 보장하지 않는다.

## 5. 인증 때문에 판정하지 못한 고위험 영역

### 5.1 `/simulation2`

비로그인 접근은 `/pfm_chat/login`으로 이동했다. 따라서 다음 항목은 브라우저에서 확인하지 못했다.

- 1279px compact drawer와 1280px desktop 3열 전환
- 1280×720에서 상단 toolbar, 중앙 workspace, 입력 composer 동시 가시성
- drawer open/close 시 body scroll lock 복원
- chat/visualization/resultExplorer/nodeMonitoring 탭 보존
- session tree와 context panel의 독립 스크롤
- VTK canvas의 resize/orientation 대응
- 2분할/4분할 view의 모바일 사용성

현재 소스에서 재검증 우선순위가 높은 위험:

- `PfmWorkbenchLayout.tsx:40`, `:268`: 최소 높이 680px
- `PfmWorkbenchLayout.tsx:330`, `:354`: 한 줄 toolbar와 shrink되지 않는 action 영역
- `Simulation2Page.tsx:1894`: refresh, bug report, start action 동시 노출
- `WorkbenchTabs.tsx:38`: 긴 탭을 한 줄로 배치
- `ChatPanel.tsx:766`: coarse pointer에서 80×80 전송 버튼
- `ResultWorkspace.tsx:372`, `:396`: 2분할/4분할에 mobile 예외 없음

인증 계정으로 `1280×720`, `1279×800`, `768×1024`, `390×844`, `844×390`, `320×568`을 반드시 다시 검사해야 한다.

### 5.2 Admin

`/cmsl20043`과 compatibility 경로에서 `https://v2-dev.cmsl-kookmin.com/api/v1/auth/me`가 401을 반환했다. 관찰 구간 동안 화면에는 spinner만 보였다.

증거: [Admin 390×844](../artifacts/adaptive-ui-devtools-2026-07-11/admin__mobile-390x844.webp)

현재 소스 `AdminPage3.tsx:856`에는 `isError` fallback과 로그인 버튼이 있으므로 “영구 무한 spinner” 또는 “fallback 부재”로 단정하지 않는다. 배포본의 retry 시간과 현재 소스 간 차이를 확인할 필요가 있다.

인증 후 반드시 확인할 위험:

- `AdminPage3.tsx:934`: 7개 탭을 mobile 2열/tablet 4열로 배치
- `components/ui/tabs.tsx:15`: 공통 TabsList 높이 `h-10`
- 고정 40px 높이 안에서 4행/2행 tab이 겹치는지 확인
- `CmsAssetBrowser.tsx:707`: `max-h-[88vh] overflow-hidden` upload modal
- mobile에서 폴더 240px + 파일 305px 영역 뒤 action button 접근 가능 여부
- CMS editor toolbar, asset picker, table horizontal scroll, dialog focus trap

### 5.3 Board edit

`/board/news/12/edit`, `/board/gallery/11/edit`는 비로그인 상태에서 `Loading editor...`만 표시했다. 저장 동작은 수행하지 않았고 editor 본문이 렌더되지 않아 반응형 품질을 판정하지 않았다.

## 6. Console 및 Network 관찰

| 경로 | 관찰 |
| --- | --- |
| 공개 경로 대부분 | 390×844 진단 시 error/warn 없음 |
| `/board/news` | form field id/name issue 1건 |
| `/cmsl20043` | `/auth/me` 401, 관찰 run에서 2회 |
| `/cmsl2004` | redirect 후 `/auth/me` 401, 관찰 run에서 3회 |
| `/cmsl20042` | redirect 후 `/auth/me` 401, 관찰 run에서 2회 |

성능 trace, Core Web Vitals, GPU 사용량은 이번 적응형 UI 범위에 포함하지 않았다.

## 7. 수정 우선순위

### P0 — 릴리스 전

1. Home Latest News flex item에 `min-w-0`, 적절한 `overflow-hidden`, responsive card layout을 적용해 document width를 viewport 이하로 제한한다.
2. Home/Introduction에 `max-height` 기반 typography와 spacing 분기를 추가하고, 짧은 가로 화면에서는 `h-screen`/`90vh + overflow-hidden` 조합을 제거한다.
3. Home의 orientation/resize 후 Visual Viewport 확대를 재현 테스트로 고정하고, carousel/slider/animation의 cached width를 갱신한다.
4. 360px 이하 Pagination은 번호 수를 줄이거나 Previous/Next를 icon-only로 바꾸고, 최소한 핵심 control이 화면 안에 남도록 한다.

### P1 — 다음 배포 전

1. 배포본 mobile menu opener에 accessible name을 반영하고 배포 drift를 해소한다.
2. Escape 닫기, focus trap/restore, `role=dialog`, `aria-modal`, submenu `aria-expanded`를 추가한다.
3. Gallery card의 Next Image computed size를 확인하고 이미지가 media container 전체를 채우도록 수정한다.
4. 짧은 viewport에서 Login form을 정책 panel보다 먼저 발견할 수 있도록 간격, 순서 또는 접기 정책을 조정한다.
5. Professor image를 `w-full max-w-*`와 responsive aspect ratio로 조정한다.
6. News CMS heading에 mobile typography 상한을 둔다.

### P1 — 인증 계정 확보 즉시

1. `/simulation2` 전체 viewport matrix 재검증
2. Admin 7-tab layout, CMS editor, asset upload modal 재검증
3. Board edit editor와 rich-text toolbar 재검증

## 8. 재테스트 합격 기준

- 320px 이상 모든 지원 폭에서 `document.scrollWidth <= documentElement.clientWidth`
- 844×390에서 Home과 Introduction의 제목, 설명, 핵심 CTA가 모두 보이거나 정상 스크롤로 접근 가능
- 세로↔가로 전환 전후 Visual Viewport scale이 의도치 않게 변하지 않음
- Pagination의 Previous/Next가 320px에서도 완전히 보이고 keyboard/touch로 동작
- Mobile drawer가 Escape, close button, backdrop으로 닫히며 body overflow와 focus가 복원됨
- Gallery 모든 카드 이미지가 전체 media frame을 채움
- 360×640 첫 화면에서 Login ID field 또는 명확한 로그인 시작 action이 보임
- `/simulation2` compact/desktop 전환 시 기능 항목 누락 없음
- Admin tab과 modal action이 320×568 및 844×390에서 겹치거나 잘리지 않음
- Console에 form accessibility issue 및 인증 retry로 인한 불필요한 반복 요청이 없음

## 9. 제한 사항

- 배포 버전의 commit 식별자를 노출받지 못해 현재 workspace 소스와 완전히 동일하다고 가정하지 않았다.
- Mobile menu `aria-label`, Admin error fallback처럼 배포본과 현재 소스가 다른 정황은 별도로 표시했다.
- 인증 자격 증명이 없어 Simulation/Admin/editor의 실제 기능 화면은 미검증이다.
- Headless Chrome device emulation 결과이며 iOS Safari, Android 실기기, notch/safe-area, 화면 확대 글꼴은 포함하지 않았다.
- 현재 CMS 데이터 개수에 의존하는 Pagination과 긴 목록 상태는 데이터가 충분한 경로에서만 검증됐다.
- 스크린샷은 결함을 식별하기 위한 증거이며 색상 정확도나 영상 재생 품질 평가는 포함하지 않았다.
