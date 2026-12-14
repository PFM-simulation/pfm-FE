# Home Latest Research 카드

## 사이트 공통 적용 (0.6.3)

홈의 이미지도 [사이트 공통 정적 이미지 최적화](public-image-thumbnails.md)를 사용한다.
`useHomePaperThumbnail`은 공통 hook의 호환 export이며 공통 manifest의 160~1920px 후보를
화면의 sizes에 맞춰 선택한다. 기존 홈 전용 manifest는 아직 공통 목록에 없는 이미지의 fallback이다.
현재 전체 갱신은 `generate-public-image-thumbnails.mjs`를 사용한다.

## 홈 단독 적용 기록 (0.6.2, 2026-11-16)

홈 진입 팝업과 본문 Research Highlights는 검증된 CMS 이미지에 대해
`public/images/home-papers/`의 WebP 파생 이미지를 사용한다. CMS asset ID·원본 파일·제목·링크는
변경하지 않는다. 이미지 내용과 종횡비를 유지하며 자르거나 확대 생성하지 않는다.

- `lib/homePaperThumbnails.json`: 공개 운영/개발 CMS에서 수집한 원본 URL, SHA-256,
  원본 크기/용량과 생성 파일의 폭·높이·용량 목록. 동일 바이너리는 같은 해시 파일을 공유한다.
- `lib/homePaperThumbnails.ts`: 전체 API origin과 asset URL이 일치할 때만 파생 이미지를 선택한다.
  개발과 운영에서 동일 숫자 ID가 다른 이미지를 가리키므로 ID만으로 매핑하지 않는다.
- `useHomePaperThumbnail`: srcset과 작은 배경 이미지를 제공한다. 이미지 오류 시 srcset을 제거하고
  해당 CMS 원본으로 돌아간다. 알 수 없는 ID/origin/query는 처음부터 기존 원본을 사용한다.
- 팝업: 160/320/640px 후보 중 sizes와 화면 픽셀 밀도로 선택한다. 현재 보이는 한 장은
  loading=eager, fetchPriority=high로 로드한다. 다른 논문을 미리 다운로드하지 않는다.
- 본문 카드: 320/640/960px 후보(원본보다 큰 폭은 생성하지 않음)를 사용하고 이미지는 lazy 로드한다.
  (1.13.0부터 본문은 스크롤 스택 카드이며 흐림 배경을 그리지 않으므로 배경용 후보를 요청하지 않는다.)

생성 명령(공개 읽기만 수행하며 CMS를 수정하지 않는다):

```sh
node scripts/generate-home-paper-thumbnails.mjs https://pfm.cmsl-kookmin.com https://dev-pfm.cmsl-kookmin.com
```

CMS의 활성 팝업과 홈 research_highlights를 조회하여 현재 이미지들의 파생 파일과 manifest를 갱신한다.
새 이미지 등록 후 이 명령의 결과를 검토하고 FE와 함께 배포한다. 새 이미지의 자동 썸네일 생성은
이번 범위에 포함하지 않으며 새 asset ID는 기존 CMS 원본으로 정상 표시된다.
기존 asset의 바이너리를 같은 ID에서 교체한 경우에도 재생성·재배포해야 한다.
해시가 포함된 파일명은 내용이 바뀌었을 때 이전 이미지 캐시와 구분한다.

| 운영 이미지 | 원본 | 썸네일 |
| --- | ---: | ---: |
| 첫 팝업 (asset 173) | 230,551 B | 320px: 17,036 B / 640px: 39,126 B |
| 본문 최대 용량 이미지 (asset 175) | 8,312,696 B | 640px: 99,012 B / 960px: 233,042 B |

운영 이미지 7개와 개발 이미지 5개의 매핑, 중복을 제외한 WebP 32개(합계 1,525,348 B)를 생성했다.
실제 컴포넌트와 운영 CMS 응답 snapshot을 쓰는 로컬 브라우저에서 320×568, 390×844, 1440×900,
1920×1080 및 DPR 2를 확인했다. 팝업 3개·본문 카드 4개 전환 시 이미지 디코딩 성공,
정적 이미지 선택, CMS 원본 이미지 요청 0건을 확인했고 모바일/PC 스크린샷을 검토했다.
관련 단위 테스트 8개, TypeScript, 변경 파일 ESLint가 통과했다.
이는 전송 파일 용량과 로컬 동작 검증이며 실제 운영 네트워크의 로딩 시간 측정이나 배포 완료를 뜻하지 않는다.

## 범위와 데이터

Home의 활성 논문 팝업을 하나의 carousel로 표시한다. Desktop(1024px 이상)은
드래그 가능한 non-modal floating card, Mobile/Tablet(1024px 미만)은 헤더 아래 좌측 상단의 작은 non-modal floating card다.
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

- 공통: 흰 배경과 네이비 제목을 사용한다. PC와 Mobile/Tablet 모두 16px radius, 얇은 border와 낮은 shadow를 적용한다.
  지역화된 제목, X 닫기, 썸네일과 최대 3줄 논문 제목을 제공한다.
  PC 팝업과 공통 썸네일은 가로:세로 1:1.6이다. 썸네일 아래에 논문 제목을 그대로 표시하고,
  지역화된 클릭 안내, 저널·연도와 초록을 배치한다.
  document 아이콘, LATEST RESEARCH, 최근 게재 문구, 자세히 보기 CTA, 숨김 기간 select와 하단 닫기는 표시하지 않는다.
  상단 X와 Escape로 닫는다. 복수 논문일 때만 본문 아래 캐러셀과 현재/전체 숫자를 표시한다.
  PC 썸네일의 기본 폭은 본문 폭의 76.8%로 직전 PC 96% 폭보다 가로·세로가 20% 작다.
  제목·안내·metadata·초록과 캐러셀 공간을 먼저 확보하고 남은 높이에 맞춰 이미지를 추가 축소한다.
  이미지 영역의 size container를 기준으로 폭과 높이를 함께 제한하며 내부 스크롤은 사용하지 않는다.
  원본 이미지는 `object-fit: contain`으로 보존한다.
- Desktop: 팝업 가로:세로는 1:1.6이며 폭은 화면 폭의 30%와 화면 높이의 48% 중 작은 값이다.
  1440×900 화면에서 432×691.2px로 기존 460×540px 대비 면적이 약 20% 커진다.
  낮은 화면에서는 폭도 함께 줄여 높이가 `100dvh - 104px` 안에 들어오도록 비율을 유지한다.
  기본 위치 x=20/y=80px로 60px 사이트 헤더 아래에 놓는다.
  초록은 최대 2줄이다.
- Mobile/Tablet: 헤더 아래 좌측 상단에 폭 `min(280px, 72vw)`, 높이 `min(430px, 60dvh)`의 작은 팝업을 표시한다.
  상단 위치는 60px 헤더 아래 여백을 둔 72px이며, 왼쪽 여백은 12px와 해당 safe area 중 큰 값이다.
  배경 overlay, focus trap, 자동 focus 이동, 배경 스크롤 잠금과 배경 요소 접근 차단을 사용하지 않는다.
  홍보 페이지를 계속 탐색할 수 있으며 상단 X와 카드 내부 Escape로 닫는다. 드래그하지 않는다.
  썸네일 위·제목 아래 배치이며 제목은 최대 2줄, 저널·연도와 초록은 각각 최대 1줄이다.
  썸네일은 남는 높이와 폭 안에서 1:1.6 비율로 축소하며 원본을 자르지 않는다.
  360px 미만에서는 점 indicator를 생략하되 `현재 / 전체` 숫자와 이전/다음은 유지한다.
  높이 500px 이하에서는 헤더 공간과 하단 safe area를 제외한 높이를 사용하고 이미지·제목을 2열로 배치한다.
  이때 초록·metadata·점 indicator를 생략하고 조작 버튼의 44px 높이를 유지한다.
- 이전/다음은 끝에서 반대편으로 순환한다. 자동 전환은 없다. 단일 논문이면 캐러셀 조작부를 생략한다.
  논문 전환은 ID를 기준으로 유지하고 현재 ID가 사라지면 첫 유효 항목을 선택한다.
- 이미지는 기존 검증된 링크를 `target=_blank`, `rel=noopener noreferrer`로 연다.
- X와 Escape는 전체 현재 목록의 ID를 현재 mount에서만 닫으며, 다른 경로에서 재방문하면 다시 표시한다.
  기존에 저장된 오늘/7일 숨김의 만료·복원은 유지하지만 새로운 숨김 기간 선택 UI는 제공하지 않는다.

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

2026-09-23: 모바일 전체 화면 모달을 작은 비모달 팝업으로 변경했다. 변경 TSX ESLint,
전체 TypeScript, 관련 단위 테스트 5개를 통과했다. 실제 컴포넌트와 로컬 CMS fixture를 사용하는
일회성 Playwright 검사에서 320×568, 360×640, 390×844, 430×932, 768×1024, 844×390,
1024×600, 1440×900의 화면 내 배치와 Escape 닫기를 확인했다. 모바일에서는 이미지 크기,
44px 조작 버튼, 배경 언어 버튼 클릭과 배경 스크롤도 확인했다. 물리 기기 검증은 포함하지 않는다.

2026-09-17 크기·본문 배치 변경은 PC와 Mobile/Tablet, 한/영 클릭 안내, 본 문서에 적용했다.
브라우저 및 자동 회귀 QA는 실행하지 않았으며 실제 화면 배치는 개발자의 시각 확인이 필요하다.

공통 Button의 focus ring과 icon aria-label을 사용한다. PC와 Mobile/Tablet 모두
`aria-modal=false`인 non-modal dialog이며 자동 focus 이동·focus trap·backdrop을 사용하지 않는다.
카드 내부 Escape는 닫기다. 배경의 링크·버튼과 스크롤은 팝업이 열린 상태에서도 사용할 수 있다.
현재 위치는 `aria-live=polite`; 전체 논문 제목은 DOM과 title 속성에 유지한다.
모바일 button은 높이 44px 이상이다.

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
