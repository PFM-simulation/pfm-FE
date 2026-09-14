# Home Latest Research 카드

## 범위와 데이터

Home의 활성 논문 팝업을 하나의 non-modal carousel로 표시한다. Desktop(1024px 이상)은
드래그 가능한 floating card, Mobile/Tablet(1024px 미만)은 별도 상단 floating card다.
관리자 논문 팝업 편집기와 240px PDF 첫 페이지 미리보기는 기존 동작을 유지한다.

`useHomePublicationPopup`은 기존 `useAllCmsRecordsQuery('popups', { active: true })`와
CMS adapter의 전체 snapshot 조회를 사용한다. `is_active=true|1`, 제목, 이미지, 안전한 HTTP(S)
링크가 유효한 record만 생성 시각·ID 역순으로 유지한다. 새 endpoint나 CMS 필드는 추가하지 않는다.
조회 실패 또는 빈 목록이면 홈을 차단하지 않고 카드를 생략한다.

유효 popup이 있으면 기존 `publications` 전체 query를 공유한다. `cmsPublicationPopups`는
정규화한 `doi_link` 일치, 없으면 trim한 제목의 정확한 일치 순서로 **단일** 논문을 찾는다.
여러 논문이 일치하면 보완하지 않는다. 저널·연도·초록만 가져오며 popup 제목·이미지·클릭 URL은
대체하지 않는다. 초록은 안전하게 plain text로 변환한 뒤 줄 수만 제한한다. 생성형 요약은 사용하지 않는다.
논문 metadata 조회 실패/미등록 시 해당 줄은 생략한다. 현재 확인된 CMS 계약에는 keyword/tag가
없으므로 임의 키워드나 게시 연도를 생성하지 않는다.

## 화면과 조작

- 공통: 흰 배경, 네이비 제목/블루 CTA, 16px radius, 얇은 border와 낮은 shadow.
  document 아이콘, LATEST RESEARCH, 지역화된 제목, X 닫기, 썸네일과 최대 3줄 논문 제목을 제공한다.
- Desktop: 폭 460px, 높이 540px(낮은 화면에서는 `100dvh - 104px`로 제한), 기본 위치 x=20/y=80px로 60px 사이트 헤더 아래에 놓는다.
  썸네일 120×164px을 왼쪽에, 제목·저널·연도를 오른쪽에 표시한다. 초록은 2줄,
  캐러셀은 CTA 위, CTA는 카드 본문 전체 폭이다.
- Mobile/Tablet: 좌우 12px, 상단 72px에 top safe area를 더해 사이트 헤더 아래에서 시작한다. `scale()`을 사용하지 않는다.
  텍스트가 왼쪽, 62×84px 썸네일이 오른쪽이며 초록은 1줄이다. CTA와 캐러셀은 같은 행에 배치한다.
  360px 미만에서는 점 indicator를 생략하되 `현재 / 전체` 숫자와 이전/다음은 유지한다.
  최대 높이는 440px와 `100dvh - 84px - top/bottom safe area` 중 작은 값이며 본문만 내부 스크롤한다.
  높이 500px 이하에서는 초록을 생략하고 세로 여백을 줄인다.
- 이전/다음은 끝에서 반대편으로 순환한다. 자동 전환은 없다. 단일 논문이면 캐러셀 조작부를 생략한다.
  논문 전환은 ID를 기준으로 유지하고 현재 ID가 사라지면 첫 유효 항목을 선택한다.
- 이미지와 CTA 모두 기존 검증된 링크를 `target=_blank`, `rel=noopener noreferrer`로 연다.
- footer의 숨김 기간 select에서 오늘/7일을 선택하면 현재 보이는 **전체 carousel snapshot**을 숨긴다.
  X와 footer 닫기는 전체 현재 목록의 ID를 현재 mount에서만 닫으며, 다른 경로에서 재방문하면 다시 표시한다.

## 드래그와 저장

`useResearchPopupDrag`는 Desktop header에서만 primary pointer capture를 시작한다.
header 안 button/link/select/input에서 시작한 pointer는 무시하므로 닫기와 충돌하지 않는다.
cursor는 grab/grabbing이며 Mobile에는 pointer drag handler를 전달하지 않는다.
카드 전체를 visual viewport의 12px 여백 안으로 clamp하고, window/visualViewport resize·scroll과
카드 ResizeObserver로 크기 변경도 보정한다. 기본 위치와 보정/드래그 완료 위치는 versioned
localStorage에 저장한다. 작은 화면에서 Desktop으로 돌아와도 좌표를 다시 보정한다.

`homePublicationPopupStorage`는 다음 저장 모델을 소유한다.

- `pfm-home-publication-popup-dismissals-v3`: `{ version: 3, entries: [{ id, revision, expiresAt }] }`.
  revision은 확인된 `updated_at`, 없으면 `created_at`이다. 오늘은 다음 방문자 로컬 자정,
  7일은 선택 날짜로부터 7일 뒤 로컬 자정까지다. 만료 항목은 읽기/쓰기에서 제외한다.
  새 ID 또는 새 revision에는 숨김을 적용하지 않는다. 서버 timestamp가 없는 항목은 ID 기준으로 동작한다.
- v2의 ID 목록 + 로컬 날짜와 v1의 단일 ID + 로컬 날짜를 계속 읽어 기존 오늘 숨김을 보존한다.
  legacy 항목은 수정 버전을 모르므로 해당 날짜에는 exact ID만 사용한다.
- `pfm-home-publication-popup-position-v1`: `{ version: 1, x, y }`, finite CSS pixel 좌표만 허용한다.
- storage 실패는 화면을 막지 않는다. 숨김은 현재 mount 메모리에 유지하며 focus 이후에도 보존한다.
  만료 timer, 창 focus와 storage event에서 노출 상태를 재계산한다. 링크·이미지·전체 논문은 저장하지 않는다.

## 접근성과 검증

공통 Button의 focus ring과 icon aria-label을 사용한다. 영역은 non-modal dialog이며 자동 focus
이동·focus trap·backdrop을 사용하지 않는다. 카드 내부 Escape는 닫기이며 native select의 Escape는
브라우저에 위임한다. 현재 위치는 `aria-live=polite`; 전체 논문 제목은 DOM과 title 속성에 유지한다.
모바일 button/select는 높이 44px 이상이다.

`tests/browser/home-research.cjs`는 기존 `responsive-workbench.cjs`의 esbuild + Playwright + 실제
Tailwind/CSS 방식을 재사용한 홍보 페이지 전용 harness다. `HomeResearchSurface`는 실제 popup,
language provider, query hook과 CMS adapter를 사용하며 HTTP 응답만 로컬 fixture로 대체한다.
1920×1080, 1440×900, 1366×768, 1280×720, 1024×600, 320×568, 360×640, 390×844,
430×932, 768×1024, 844×390에서 독립 검증한다. 산출물은 `test-results/home-research/`에 저장한다.
실서버 콘텐츠와 물리 iOS/Android 브라우저 검증은 포함하지 않는다.

2026-09-14 검증 결과: 지정 11개 viewport의 한/영 배치, 긴 제목, drag·복원·resize clamp,
carousel·링크 새 탭·X/footer/Escape 닫기·오늘/7일 숨김·새 ID/revision 재노출을 통과했다.
빈 목록·popup query 오류·metadata 오류·단일 논문·breakpoint 변경·legacy 저장값·만료 timer와
storage 차단 후 focus 복귀도 확인했다. 전체 ESLint/TypeScript 검사 통과.
30개 파일/209개 단위 테스트는 Vite 8의 JSX runtime을 명시한 임시 설정에서 통과했다.
기존 `vitest.config.mts`의 esbuild JSX 설정은 현재 Vite 8에서 무시되므로 기본 `npm test`는
JSX parse 오류가 발생하며, 이 UI 작업에서 공통 테스트 설정은 변경하지 않았다.
