# 홍보 페이지의 화면 전환과 애니메이션

## 범위

홍보 페이지의 Desktop과 Mobile에 적용한다. 기존 UI 크기, 배치, 라이트 테마, 링크 목적지와
데이터 계약을 유지한다. 새 라이브러리나 사용자 설정을 추가하지 않는다.

`PublicPageTransition`은 기존 `main`을 소유하며 pathname 변경 시 다음 공개 경로의 본문에만
진입 효과를 적용한다: `/`, `/introduction`, `/contact`, `/publications`,
`/people/{professor,emeritus,members,alumni}`, `/research/{pfm,films,biodegradable}`,
`/board/{news,gallery}`와 각각의 상세 경로.
IDE, 독립 viewer, 로그인, 관리자와 게시물 편집 경로는 대상이 아니다.
Header/Footer의 기존 route별 표시 조건은 각 컴포넌트가 계속 소유한다.

## 위치별 효과

Home의 hero 배경 영역은 Desktop과 Mobile(가로모드 포함) 모두 `100dvh` 높이로 표시한다.
동적 viewport 단위를 지원하지 않는 브라우저에서는 `100vh`를 사용한다. 기존 60px 헤더 spacer
아래에서 hero 자체가 화면 높이를 차지하며, 첫 화면 하단에 다음 섹션이 드러나지 않는다.
배경 영상과 poster는 `object-cover`로 영역을 채우므로 화면 비율에 따라 가장자리가 잘릴 수 있다.

| 위치 / 소유 파일 | 트리거와 효과 | Desktop | Mobile |
| --- | --- | --- | --- |
| `components/public-site/PublicPageTransition.tsx` | 공개 페이지로 이동하면 새 본문 opacity 0.65 → 1. 기존 main/페이지를 애니메이션 목적으로 remount하지 않음 | 220ms | 160ms |
| `components/public-site/ScrollAnimation.tsx` | 기존 적용 section이 viewport에 처음 들어올 때 opacity 0.55 → 1, 아래에서 소폭 이동 | 12px / 420ms, 요청 delay 상한 160ms | 6px / 280ms, 요청 delay 상한 80ms |
| `components/pages/public/HomePage.tsx` | hero poster를 즉시 표시하고 최적화 MP4를 5초 단위로 반복. 파일 자체가 원본의 2배속이며 별도 `playbackRate`를 적용하지 않음 | 1280×720 H.264 공통 source | Desktop과 같은 source·속도 |
| `components/layout/Navigation.tsx`, `Navigation.module.css` | 연구원·연구·게시판·PFM Tools 하위 메뉴. 열 때 opacity 0 → 1, 위쪽 4px → 제자리; 닫을 때 역순 | 열기 180ms, 닫기 140ms. 기존 포인터 이탈 유예 150ms 유지 | Desktop 메뉴가 표시되는 1280px 이상에서만 적용 |
| `components/layout/MobileNavigation.tsx` | 기존 우측 메뉴 sheet slide와 배경 fade의 시간 조정 | 1280px 미만에서 같은 메뉴 사용 | sheet 열기 300ms / 닫기 200ms, 배경 200ms |
| `components/layout/MobileNavigation.module.css` | 하위 메뉴 높이를 0fr ↔ 1fr로 펼침/접음. opacity와 화살표 회전으로 상태 변화 표시 | 1280px 미만에서 같은 메뉴 사용 | 열기 높이 220ms / opacity 180ms, 닫기 높이 180ms / opacity 140ms. 화살표는 기존 효과 유지 |
| `components/layout/ScrollToTopButton.tsx`, `ScrollToTopButton.module.css` | 스크롤 300px 기준으로 버튼 opacity와 아래쪽 6px 이동을 전환. 포인터 hover 시 2px 상승 | 등장·퇴장 180ms, 배경색 150ms | 등장·퇴장 180ms. 터치에는 hover 이동 없음 |
| `components/layout/Footer.tsx`, `Footer.module.css` | 바로가기의 색상·배경 피드백. 키보드 focus/누름 상태 강조; hover 가능한 포인터에서는 표시된 화살표를 오른쪽 2px 이동 | 색상 160ms, 기존 Desktop에서 화살표는 숨김 | 색상·화살표 160ms. 터치에는 hover 이동 없음 |

본문의 짧은 Mobile 효과는 폭 767px 이하 또는 폭 932px 이하·높이 536px 이하에서 사용한다.
기존 `ScrollAnimation` 소비자는 홈의 section, 교수/명예교수, 연구원/졸업생,
연구 성과, 연구 소개 template, 문의, 뉴스·갤러리 목록이다. 새로 전체 카드에 반복 효과를 씌우지 않는다.

## 접근성 및 안정성

Core Capabilities의 각 카드와 상세 화면은 고유한 화면 식별자로 공유 애니메이션을 연결한다.
CMS의 `id`가 모두 `{}`인 경우에도 네 카드의 애니메이션이 서로 합쳐지지 않는다.
Hover 열기·영역 이탈 닫기는 mouse pointer에만 적용한다. 터치는 클릭과 닫기 버튼으로
조작하여 터치 종료의 pointer leave가 펼쳐진 상세 화면을 즉시 닫지 않도록 한다.
`tests/browser/home-capabilities.cjs [baseURL]`는 production Next 서버에서 해당 CMS 응답을
재현하고 1920px·1440px·390px·360px 및 모션 감소 설정의 열기·닫기를 검증한다.
각 카드를 두 번씩 열고 닫은 뒤 네 카드의 opacity·제목·탭 접근성이 복원되는지 확인한다.
실행 화면은 `test-results/home-capabilities/`에 저장한다.

### Introduction 시뮬레이션 영상의 자동 반복 재생

`Section4_Demo`는 목록을 조립하고 `DemoVideoCard`는 제목과 native video를 표시한다.
Desktop/Mobile 모두 `autoPlay loop muted playsInline controls`로 음소거 자동 반복 재생한다.
영상 metadata 로드 시 `defaultPlaybackRate`와 `playbackRate`를 2로 설정하여 기본 2배속으로 재생한다.
스크롤 진행률 매핑, 중앙 진입 감지, pin/spacer, 페이지 스크롤 잠금은 사용하지 않는다.
재생 중에도 사용자는 자유롭게 스크롤하며 native controls로 영상을 일시정지할 수 있다.
브라우저가 자동 재생을 제한하면 같은 controls에서 수동 재생한다.

카드는 일반 문서 흐름에서 `50dvh` (`50vh` fallback) 간격으로 배치한다. 한 카드가 화면 중앙에
있을 때 앞뒤 카드가 보이지 않도록 Desktop/Mobile에 같은 기준을 적용한다. 영상은 최대 1100px
폭과 가시 높이 제한 안에서 `object-fit: contain`으로 표시한다. CMS `demo.items[].title/video_asset_id`
계약은 변경하지 않는다. 스크롤 연동 안내 문구는 기본 소개 문구에서 제거한다.

`tests/browser/introduction-demo.cjs`는 실제 Lenis와 로컬 MP4를 사용해 1920×1080, 1440×900,
1280×720, 1024×600, 360×640, 390×844, 430×932, 844×390의 자동 재생·반복·수동 일시정지,
재생 중 스크롤, 중앙 카드 외 앞뒤 카드 비노출, unmount를 검증한다. 결과와 스크린샷은
`test-results/introduction-demo/`에 저장한다. 물리 iOS/Safari 검증은 별도다.

- OS `prefers-reduced-motion: reduce`와 기존 UI 설정 `motion=reduced|off`를 존중한다.
  새 JS 효과를 실행하지 않고, 이미 실행 중인 효과는 설정 변경 시 취소한다.
  새 CSS 이동·전환은 즉시 최종 상태로 바뀌며, 맨 위로 이동도 부드러운 스크롤을 사용하지 않는다.
- 페이지 첫 로드에는 본문 전체 전환을 실행하지 않는다. 경로 이동을 애니메이션 종료까지 지연하거나
  이전 페이지를 따로 보관하지 않으며 Next.js의 탐색·스크롤 복원 흐름을 사용한다.
- main에는 opacity만 적용하여 fixed/sticky 자손의 좌표계를 바꾸지 않는다.
  폭·높이·font-size·UI 배율에는 전체 transition 또는 transform scale을 추가하지 않는다.
- ScrollAnimation은 SSR부터 읽을 수 있는 상태로 출력한다. JavaScript, IntersectionObserver 또는
  Web Animations API가 없어도 콘텐츠를 감추지 않는다. threshold 0으로 긴 목록도 일부가 보이면 처리하고,
  최초 진입 후 observer를 해제한다. 자손에 포커스가 들어오면 대기/진행 중 효과를 취소한다.
- 닫는 중인 메뉴는 `aria-hidden`, native `inert`를 즉시 적용한다. 시각적인 퇴장이 끝나기 전에도
  클릭·Tab 탐색에서 빠진다. React 18의 inert 직렬화 차이는 DOM ref의 `toggleAttribute`로 처리한다.
- Desktop의 ArrowDown 진입, Escape와 trigger 포커스 복원을 유지한다. Mobile sheet의 Escape,
  focus trap/복원은 기존 Radix Sheet가 담당한다. 하위 메뉴의 focus ring 공간은 clip 영역 안에 확보한다.
- 숨겨진 맨 위로 버튼은 inert와 tabIndex -1을 적용한다. 새 scroll listener는 passive이며
  mount/경로 변경 시 현재 스크롤 위치도 확인한다.

## 검증

`tests/PublicSiteMotion.test.tsx`는 공개 경로의 전환, IDE·편집·로그인·viewer 제외,
main 및 입력 상태 보존, 모션 설정 변경 시 취소, API 미지원 fallback,
한 번만 실행하는 reveal과 focus 취소, 초기 OS 모션 감소를 검증한다.
레이아웃과 실제 애니메이션의 중간 상태는 Chrome에서 별도로 확인한다.

2026-09-07 검증 결과:

- 실제 Next.js `/contact`와 `/people/members`를 Chrome에서 사용했다.
  1280×720, 1366×768, 1440×900, 1920×1080, 2560×1440,
  360×800, 390×844, 430×932, 844×390의 한국어·영어 18개 조합을 확인했다.
- Desktop 중앙 메뉴 좌표, dropdown opacity의 중간값, Mobile 하위 메뉴 높이의 중간값,
  닫힌 메뉴의 inert·Tab 제외, ArrowDown/Escape·Sheet 포커스 복원, 가로 넘침 없음,
  맨 위로 버튼 표시/숨김, 페이지 이동·뒤로 가기, 긴 연구원 목록 가시성을 확인했다.
- OS 감소 / UI reduced / UI off 3개 조건에서 추가 JS 효과가 실행되지 않고
  메뉴가 즉시 최종 상태로 바뀌는 것을 확인했다.
- JavaScript 비활성 / Web Animations API 없음 / IntersectionObserver 없음의
  3개 fallback에서도 문의 본문이 보였다.
- `PublicSiteMotion.test.tsx`와 `UIPreferences.test.tsx`의 42개 검사, TypeScript 및 변경 파일 ESLint 통과.
- CMS 응답은 UI 검증을 위한 가상 연구원 36명과 빈 목록으로 대체했다.
  문의 페이지는 격리된 복사본의 테스트용 EmailJS 값으로 렌더링했으며 메일을 전송하지 않았다.
  실서버 CMS·인증·시뮬레이션 데이터의 end-to-end 검증은 아니다.
- 로컬 `.tmp/public-motion-qa/results.json`에 전환 중 측정값을,
  `menu-390x844-ko.png`, `menu-844x390-ko.png`, `footer-390x844-en.png` 등에 화면을 남겼다.
  스크린샷에서는 Next 개발 표시만 숨겼다.
