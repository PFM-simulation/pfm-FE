# 적응형·반응형 UI 검토

## 1. 총평

소스 UI route 25개를 1440 × 900과 390 × 844에서 모두 확인했다. 핵심 workbench는 1280 × 800, 1024 × 768, 768 × 1024, 320 × 568, 844 × 390에서도 확인했다. 위험도가 높은 public/auth 화면은 Home·Introduction을 844 × 390, Professor·Publications·Login을 320 × 568에서 추가 검증했다.

1440 × 900과 390 × 844 baseline에서는 어떤 route도 root-level horizontal overflow를 만들지 않았다. 이는 좋은 기반이지만 적응형 UI가 충분하다는 뜻은 아니다. Hidden overflow 안에서 control이 잘리고, 주요 action이 first fold보다 훨씬 아래로 밀리며, desktop 정보 밀도가 mobile에 그대로 유지되고, 한 modal 흐름은 mobile에서 완료할 수 없다.

가장 좋은 적응형 구조는 PFM workbench다. Desktop side region은 modal drawer로 전환되고, 결과 table은 mobile card/details로 바뀌며, global navigation은 desktop dropdown에서 mobile sheet와 accordion으로 전환된다. 가장 취약한 영역은 mobile overlay의 시각 마감, 정보·action 우선순위, narrow pagination, 낮은 높이의 landscape layout, 복잡한 editor/table이다.

## 2. Viewport coverage

| Viewport | 범위 | 상태 | 대표 근거 |
|---|---|---|---|
| 1440 × 900 | UI route 25개, not-found, 주요 interaction | ACTUAL | Baseline entry와 desktop interaction screenshot |
| 1280 × 800 | 인증된 workbench | ACTUAL | `simulation2__workbench__desktop-1280x800__responsive-layout__001.png` |
| 1024 × 768 | Compact 경계의 workbench | ACTUAL | `simulation2__workbench__compact-1024x768__responsive-layout__001.png` |
| 768 × 1024 | Tablet portrait workbench | ACTUAL | `simulation2__workbench__tablet-portrait-768x1024__responsive-layout__001.png` |
| 390 × 844 | UI route 25개, not-found, mobile interaction | ACTUAL | Baseline mobile entry와 state screenshot |
| 320 × 568 | Workbench, Login, Publications, Professor | ACTUAL | Mobile-small stress screenshot |
| 844 × 390 | Workbench/drawer, Home, Introduction | ACTUAL | Mobile-landscape stress screenshot |
| Browser zoom 200% | 전역 | BLOCKED | 현재 browser viewport control은 실제 zoom을 설정하지 못함 |

## 3. 시스템별 responsive/adaptive 동작

### 3.1 Global shell과 navigation

Desktop header는 People, Research, Board, PFM Tools를 dropdown group으로 제공한다. Mobile에서는 dialog 형태의 navigation sheet로 전환되고 People, Research, Board가 accordion이 된다. Escape로 닫히며 focus는 Navigation trigger로 복원된다.

이는 단순 축소가 아닌 실제 component pattern 전환이며 제품에서 가장 좋은 적응형 결정 중 하나다. Mobile sheet의 scroll lock과 focus 동작도 안정적이다. 다만 일부 icon action의 작은 touch target과, accordion group과 달리 직접 이동하는 PFM Tools의 동작 차이는 남아 있다.

### 3.2 Home·Introduction mobile landscape

844 × 390에서 Home은 header/hero 경계에 ACTUAL clipping이 발생한다. Hero 구성이 landscape viewport보다 큰 세로 공간을 가정해 핵심 콘텐츠를 재배치하기보다 초기 화면을 잘라낸다.

![Home mobile landscape clipping](screenshots/home__hero__mobile-landscape-844x390__responsive-layout__001.png)

Introduction도 같은 낮은 높이 압박을 받고 canvas/video 중심 표현을 유지한다. Research Areas canvas는 touch나 keyboard용 동등한 semantic control이 없어 layout 크기만 바뀌고 interaction 방식은 적응하지 않는다.

![Introduction mobile landscape](screenshots/introduction__hero__mobile-landscape-844x390__responsive-layout__001.png)

개선 원칙:

- Width breakpoint뿐 아니라 viewport height/orientation을 반영하는 compact-height 규칙을 둔다.
- Heading이나 primary content를 자르기 전에 비핵심 hero 여백과 장식 media를 줄인다.
- Research Areas canvas와 동기화되는 semantic list/tab control을 제공한다.
- Fixed/sticky header 높이를 hero 최소 높이와 scroll offset 계산에 포함한다.

### 3.3 Professor 320 × 568

소스는 profile image에 명목상 `w-96`을 사용하지만 ACTUAL 320 × 568 결과는 정상적으로 반응한다. 이미지는 약 273px로 render되고 root overflow가 없다. 따라서 fixed-image overflow는 현재 결함이 아니며 finding에서 제외해야 한다.

![Professor responsive narrow layout](screenshots/professor__entry__mobile-small-320x568__responsive-layout__001.png)

이는 source risk 가설보다 실제 browser evidence를 우선해야 하는 대표 사례다.

### 3.4 Login 320 × 568

Narrow Login은 scroll 가능하지만 핵심 작업이 first fold 아래로 밀린다. 첫 input은 약 y=656, Login button은 약 y=811에서 시작하므로 568px viewport에 처음에는 둘 다 보이지 않는다. 로그인 의도로 들어온 사용자가 form보다 branding/intro content를 먼저 보게 된다.

![Login first fold at 320 × 568](screenshots/pfm-login__entry__mobile-small-320x568__first-fold__001.png)

이는 overflow 문제가 아니라 adaptive priority 문제다. 높이가 작은 device에서는 label, account recovery, signup 접근성을 유지하면서 form을 먼저 배치하거나 secondary branding을 축약해야 한다.

### 3.5 Publications 320 × 568

320 × 568에서 pagination 양쪽 control이 실제로 잘린다. Previous의 시작점은 content viewport 왼쪽 밖에 있고 Next는 오른쪽 끝을 넘어간다. Root overflow가 숨겨져 있어 horizontal scroll로도 action에 접근할 수 없다.

![Publications clipped pagination](screenshots/publications__pagination__mobile-small-320x568__clipped__001.png)

기존 button token을 유지하면서 compact, wrap 또는 2행 pagination으로 reflow해야 한다. Filter/search 변경 시 page 1로 reset할 필요도 있다. 실제로 page 2에서 검색하면 match count는 1이지만 결과는 표시되지 않았다.

### 3.6 CMS Asset Picker 390 × 844

CMS Asset Picker는 가장 심각한 mobile layout 결함이다. 바깥 dialog는 viewport 안에 들어오지만 `overflow-hidden`이고 내부 콘텐츠는 약 2205px 높이다. Select와 Import action은 보이는 영역보다 훨씬 아래에 있고 도달 가능한 descendant scroll container가 없다. Scroll을 시도하면 dialog 내부가 아니라 뒤의 page가 움직인다.

![CMS Asset Picker mobile](screenshots/news-edit__cms-asset-picker__mobile-390x844__open__001.png)

개선 원칙:

- Mobile에서는 full-height sheet 또는 명시적인 bounded internal scroll region이 있는 dialog를 사용한다.
- Asset grid/form만 scroll하고 title과 최종 action은 sticky로 유지한다.
- Open 중 `html`과 `body`의 background scroll을 모두 잠근다.
- Keyboard focus로 모든 asset과 final action에 dialog를 벗어나지 않고 도달하게 한다.
- 수정 후 320 × 568과 virtual keyboard 조건도 검증한다.

### 3.7 PFM workbench breakpoint 적응

Workbench는 요구된 일곱 viewport class에서 실제 확인했다.

- 1440 × 900과 1280 × 800에서는 multi-region workbench가 desktop context와 충분한 task title 폭을 유지한다.
- 1024 × 768에서는 root overflow 없이 compact layout으로 전환된다.
- 768 × 1024에서는 navigation과 작업 영역이 portrait 사용에 맞게 재구성된다.
- 390 × 844와 320 × 568에서는 side region이 overlay drawer가 되고 result가 card/detail view로 바뀐다.
- 844 × 390에서는 compact landscape 구조가 적용되며 drawer interaction도 유지된다.

Results는 특히 적응형 품질이 좋다. Desktop table을 mobile result card로 대체하고 technical metadata는 넓은 table을 억지로 넣지 않고 native `<details>`로 progressive disclosure한다.

### 3.8 Mobile workbench drawer의 흰색 gutter

Mobile에서 workbench drawer를 열면 오른쪽 끝에 ACTUAL 약 15px 흰색 줄이 남는다. 390px capture에서 persistent root scrollbar gutter 때문에 document client width가 약 375px이고 fixed backdrop은 이 client area만 덮는다. 남은 흰색 scrollbar track/gutter가 overlay와 대비되어 사용자가 제보한 깨진 background처럼 보인다.

![Workspace drawer gutter](screenshots/simulation2__workspace-drawer__mobile-390x844__open__001.png)

다른 dismissal interaction은 모두 통과했다.

- Drawer 밖 backdrop 클릭으로 닫힘
- Escape로 닫힘
- 닫힌 뒤 opener로 focus 복원
- Drawer 내부 클릭 시 열린 상태 유지
- Background body scroll lock
- 오른쪽 context drawer도 같은 close/focus pattern 유지

개선 원칙:

- Full-height simulation shell에서 root vertical scrollbar를 제거하거나 drawer open 동안 실제 root scrolling element까지 overflow를 잠근다.
- Reserved scrollbar 공간에서도 root/background 색이 overlay와 강하게 대비되지 않게 한다.
- 수정 후 left/right drawer를 390 × 844, 320 × 568, 844 × 390에서 확인한다.
- Outside-click, Escape, focus restore, inert/background 처리, drawer 내부 scroll을 회귀시키지 않는다.

### 3.9 Mobile workbench 정보와 action 밀도

구조적 breakpoint 전환은 좋지만 정보 우선순위는 여전히 desktop에 가깝다.

- Ready simulation에서 Run이 header, Parameters, context 영역 세 곳에 노출된다.
- Nested simulation을 선택하면 URL과 content가 바뀌지만 workspace drawer가 열린 채라 background context 변경을 놓치기 쉽다.
- 긴 parameter form이 progressive disclosure 없이 평면적 고밀도로 유지된다.
- Unit, allowed range, step, source value, changed-value indicator가 없거나 일관되지 않다.
- Literal `null`과 자동 생성된 긴 label이 작은 화면의 인지 부하를 높인다.

권장 mobile hierarchy는 단일 authoritative Run action, compact review summary, 명확한 validation/dirty status, expandable advanced parameter group이다.

### 3.10 Feedback Sheet table

현재 소스에는 최소 폭 약 860px와 980px인 table, 다수의 고정/minimum column width가 있다. 일반 사용자 계정은 permission view에서 중단되므로 내부 tablet/mobile 동작은 SOURCE-ONLY다. Horizontal scroll이 의도된 것인지, card/detail 대안이 있는지는 role-enabled test가 필요하다.

## 4. Touch, keyboard, motion, zoom

- Drawer outside-click, Escape, focus restore는 실제 테스트에서 통과했다.
- Desktop global menu와 mobile navigation도 Escape/focus restore가 정상이다.
- Member와 Alumni card/filter는 pointer-only여서 크기를 줄여도 keyboard interaction으로 적응하지 않는다.
- 일부 icon action은 32–40px로 일관된 mobile touch target 정책보다 작다.
- Canvas/WebGL에는 동등한 keyboard/touch control model이 없다.
- Lenis/WebGL/video/Framer Motion을 아우르는 전역 reduced-motion 정책이 없다.
- 실제 browser zoom 200%는 BLOCKED이며 절반 너비 viewport로 대체했다고 주장해서는 안 된다.

## 5. 권장 전역 adaptive 규칙

1. Width뿐 아니라 height, orientation, pointer precision, keyboard 사용, reduced-motion preference로 layout contract를 정의한다.
2. Root scrollbar를 제거하고 drawer가 하나의 예측 가능한 containing block을 갖는 full-height app-shell pattern을 확립한다.
3. Mobile overlay를 표준화한다: bounded content, internal scroll, sticky title/action, root scroll lock, 완전한 backdrop, outside-click, Escape, focus restore.
4. Landscape에서는 장식 media보다 heading과 primary action을 우선하는 compact-height hero 규칙을 둔다.
5. Responsive pagination과 data-table pattern을 page마다 만들지 말고 전역으로 정의한다.
6. 복잡한 data는 summary → exception/change → advanced detail 순서의 mobile hierarchy를 사용한다.
7. 특히 Run처럼 비용과 결과가 남는 primary action은 중복을 제거하고 하나로 수렴한다.
8. 모든 clickable card/filter에 minimum hit area와 semantic keyboard behavior를 적용한다.
9. 1440×900, 1024×768, 768×1024, 390×844, 320×568, 844×390의 open-overlay visual regression을 자동화한다.
10. 200% zoom, virtual keyboard, screen reader, physical touch는 별도 manual matrix로 관리한다.
