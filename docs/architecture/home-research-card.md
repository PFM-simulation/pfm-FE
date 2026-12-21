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

## 범위와 데이터 (1.22.0)

홈 첫 접속 카드는 로컬 연구 보고서를 첫 항목으로, 기존 활성 CMS 논문을 그 뒤에 표시한다.
Desktop(1024px 이상)은 드래그 가능한 비모달 카드이며 Mobile/Tablet은 헤더 아래 고정 카드다.
관리자 논문 팝업 편집기와 PDF 미리보기는 변경하지 않는다.

`lib/homeResearchReports.ts`가 로컬 보고서의 제목·요약·공개 파일 경로·revision을 소유한다.
첫 보고서는 사용자가 제공한 `.claude/index.html`의 「로컬 Qwen4 서브에이전트 시험」이다.
원문을 `public/research/qwen4-local-subagent/index.html`에 그대로 복사하고,
`scripts/capture-home-research.cjs`가 실제 첫 viewport(1440×900, light, DPR 1)를
`first-screen.png`로 캡처한다. 원문 수정 시 캡처와 메타데이터 revision을 함께 갱신한다.

`useHomePublicationPopup`은 기존 `useAllCmsRecordsQuery('popups', { active: true })`와
CMS adapter의 전체 snapshot을 사용한다. `is_active=true|1`, 제목, 이미지, 안전한 HTTP(S)
링크가 유효한 record만 생성 시각·ID 역순으로 유지한다. 로컬 보고서는 CMS 조회와 독립적으로
표시하므로 CMS 실패 또는 빈 목록에서도 보고서를 볼 수 있다. 새 endpoint나 CMS 필드는 없다.

유효 CMS popup이 있으면 기존 `publications` 전체 query를 공유한다. `cmsPublicationPopups`는
정규화한 `doi_link`, 없으면 trim한 제목의 정확한 일치로 **단일** 논문을 찾는다.
여러 논문이 일치하면 보완하지 않는다. 저널·연도·초록만 가져오며 popup 제목·이미지·URL은
대체하지 않는다. 초록은 plain text로 표시하며 metadata 실패/미등록 시 해당 줄은 생략한다.
CMS 보완 후 로컬 보고서를 앞에 붙이므로 보고서 정보에 CMS 논문 metadata가 섞이지 않는다.

## 화면과 조작

- 공통: 큰 “New research from CMSL” 헤더를 제거한다. 상단은 전체 폭 이미지, 하단은 제목·
  클릭 안내·저널/연도·요약이다. 가로로 긴 화면에서도 이미지 위/텍스트 아래 구성을 유지한다.
  이미지는 `object-fit: contain; object-position: center top`으로 원본을 보존하고 모달 상단에 붙인다.
  별도의 헤더·손잡이·상단 여백은 없으며 닫기는 카드 자체의 우측 상단 8px 위치에 겹쳐 놓는다.
- 크기(1.22.1): 1.22.0의 가로·세로를 각각 70%로 줄인다. 글자와 버튼을 transform으로 일괄 축소하지 않는다.
- Desktop: 폭 392px, 높이 `min(476px, (100dvh - 104px) × 0.7)`, 기본 위치 x=20/y=80px.
  제목·요약은 최대 2줄이며 나머지 영역을 이미지에 배정한다.
- Mobile/Tablet: 폭 `min(252px, (화면 폭 - 24px - 좌우 safe area) × 0.7)`, 높이
  `min(434px, (100dvh - 96px - 하단 safe area) × 0.7)`, 상단 72px, 왼쪽 12px 이상이다.
  제목·요약은 최대 2줄이며 안내 문구와 캐러셀 점은 생략한다. 현재/전체 숫자를 유지하고
  좁은 화면에서 숨김 버튼은 다음 줄 오른쪽에 놓는다. 화면 높이 700px 이하에서는 요약을 1줄로 제한한다.
- 높이 500px 이하에서는 안내·metadata·요약을 생략해 이미지와 제목·44px 조작 버튼을 확보한다.
  원문과 전체 제목은 링크와 title 속성으로 접근할 수 있다.
- 오른쪽 위 X 및 카드 내부 Escape는 현재 목록을 현재 mount에서만 닫는다.
  오른쪽 아래 **일주일 동안 보지 않기**는 현재 표시 가능한 목록 전체를 저장하고 닫는다.
- 이전/다음은 순환하며 자동 전환하지 않는다. 한 항목이면 캐러셀만 생략하고 숨김 버튼은 유지한다.
  선택 항목은 ID로 유지하고 해당 ID가 사라지면 첫 유효 항목을 선택한다.
- 썸네일은 원문을 `target=_blank`, `rel=noopener noreferrer`로 연다.
  로컬 연구는 보고서 안내, CMS 논문은 기존 논문 안내를 사용한다.
- 배경 overlay, focus trap, 자동 focus 이동, 배경 스크롤 잠금은 사용하지 않는다.

## 드래그와 저장

`useResearchPopupDrag`는 Desktop의 기존 텍스트 영역에서 primary pointer capture를 시작한다.
별도 헤더나 손잡이는 만들지 않는다. Mobile에는 드래그 이벤트를 전달하지 않는다.
카드를 visual viewport의 12px 여백 안으로 clamp하고 resize·scroll·ResizeObserver로 보정한다.
드래그 완료 위치는 versioned localStorage에 저장하며 화면 크기가 바뀌면 다시 보정한다.

`homePublicationPopupStorage`는 다음 저장 모델을 소유한다.

- `pfm-home-publication-popup-dismissals-v3`: `{ version: 3, entries: [{ id, revision, expiresAt }] }`.
  CMS ID는 양의 정수, 로컬 보고서는 `local-research:` 접두 문자열로 충돌을 방지한다.
  CMS revision은 `updated_at`, 없으면 `created_at`이며 로컬 revision은 메타데이터에서 지정한다.
  7일 숨김은 기존 정책대로 선택 날짜에서 7일 뒤 방문자 로컬 자정까지다.
  만료 항목은 제외하고 새 ID/revision에는 숨김을 적용하지 않는다.
- v2 ID 목록+로컬 날짜, v1 단일 ID+로컬 날짜의 기존 오늘 숨김도 유지한다.
  legacy 숫자 ID는 로컬 보고서를 숨기지 않는다.
- `pfm-home-publication-popup-position-v1`: `{ version: 1, x, y }`, finite CSS pixel 좌표.
- storage 실패는 화면을 막지 않는다. 현재 mount 메모리에서 숨김을 유지하고 focus 후에도 보존한다.
  만료 timer, focus, storage event에서 노출 상태를 재계산한다.

70% 축소·헤더 제거 검증은 [1.22.1 변경 기록](../development/home-research-compact-20261222.md),
보고서 캡처 재현 방법은 [2026-12-22 변경 기록](../development/home-research-modal-20261222.md)을 참고한다.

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
