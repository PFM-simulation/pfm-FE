# 성능 향상 후보 Before/After 비교

> Historical snapshot: 이 문서는 2026-06-16 당시의 단일 측정 조건을 기록한 자료이며 현재 성능 기준선이나 최신 아키텍처 명세가 아니다.

작성일: 2026-06-16

## 1. 기준

이 문서는 리팩토링 후 성능이 향상된 것으로 관찰된 항목만 별도로 모은다.

비교 대상:

| 구분 | 브랜치 | Commit |
| --- | --- | --- |
| Before 후보 | `vtk-js적용` | `17ef5e5` |
| After | `dev` | `21285a4` |

측정 조건:

- `next build` 후 `next start -p 3000`으로 before/after를 같은 포트에서 순차 실행
- Chrome headless DevTools Protocol(CDP) 사용
- viewport: `1440x900`
- route 측정 전 browser cache, cookies, origin storage 초기화
- `Network.setCacheDisabled(true)` 적용
- 더미 public env 사용
- 단일 cold-load 샘플

주의:

- 이 문서는 "성능 개선 확정" 문서가 아니라 "성능 향상 후보" 문서다.
- 단일 샘플이므로 통계적으로 확정하려면 10회 이상 반복 측정의 median/p90 확인이 필요하다.
- 정적 bundle/First Load JS 기준에서는 별도 개선 항목이 확인되지 않았으므로 아래 표에서 제외했다.

## 2. Load Event 개선 Route

Load event 기준으로 after가 before보다 빠르게 측정된 route만 포함한다.

| Route | Before Load | After Load | 개선폭 | 개선율 | Before FCP | After FCP | Before LCP | After LCP | 비고 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `/board/gallery` | 249 ms | 246 ms | -3 ms | 1.2% | 204 ms | 204 ms | 320 ms | 304 ms | LCP도 -16 ms |
| `/board/news` | 187 ms | 178 ms | -9 ms | 4.8% | 192 ms | 148 ms | 192 ms | 148 ms | FCP/LCP도 -44 ms |
| `/people/alumni` | 165 ms | 162 ms | -3 ms | 1.8% | 124 ms | 148 ms | 124 ms | 148 ms | Load만 개선, paint 지표는 악화 |
| `/publications` | 225 ms | 188 ms | -37 ms | 16.4% | 136 ms | 156 ms | 320 ms | 272 ms | LCP -48 ms |
| `/research/biodegradable` | 159 ms | 158 ms | -1 ms | 0.6% | 152 ms | 124 ms | 152 ms | 124 ms | FCP/LCP도 -28 ms |

해석:

- Load 기준 개선 후보는 20개 route 중 5개다.
- 개선폭이 가장 큰 route는 `/publications`(-37 ms)다.
- `/board/news`와 `/research/biodegradable`은 Load뿐 아니라 FCP/LCP도 함께 개선되어 상대적으로 더 긍정적인 후보다.
- `/people/alumni`는 Load만 소폭 개선되고 FCP/LCP는 악화되어 개선 주장에 사용하기 어렵다.

## 3. FCP 개선 항목

First Contentful Paint 기준으로 after가 before보다 빠르게 측정된 항목만 포함한다.

| Route | Before FCP | After FCP | 개선폭 | 비고 |
| --- | ---: | ---: | ---: | --- |
| `/board/news` | 192 ms | 148 ms | -44 ms | Load/LCP도 함께 개선 |
| `/cmsl2004` | 124 ms | 108 ms | -16 ms | Load와 LCP는 개선되지 않음 |
| `/cmsl20043` | 144 ms | 140 ms | -4 ms | Load는 개선되지 않음 |
| `/research/biodegradable` | 152 ms | 124 ms | -28 ms | Load/LCP도 함께 개선 |

## 4. LCP 개선 항목

Largest Contentful Paint 기준으로 after가 before보다 빠르게 측정된 항목만 포함한다.

| Route | Before LCP | After LCP | 개선폭 | 비고 |
| --- | ---: | ---: | ---: | --- |
| `/board/gallery` | 320 ms | 304 ms | -16 ms | Load도 소폭 개선 |
| `/board/news` | 192 ms | 148 ms | -44 ms | Load/FCP도 함께 개선 |
| `/cmsl20043` | 144 ms | 140 ms | -4 ms | Load는 개선되지 않음 |
| `/publications` | 320 ms | 272 ms | -48 ms | Load도 크게 개선 |
| `/research/biodegradable` | 152 ms | 124 ms | -28 ms | Load/FCP도 함께 개선 |

## 5. 발표에 사용할 수 있는 문장

성능 측면에서 전역 개선을 주장하기는 어렵지만, 단일 CDP cold-load 기준으로 일부 route에서는 개선 후보가 관찰되었다. 특히 `/publications`, `/board/news`, `/research/biodegradable`은 Load 또는 paint 지표가 개선된 후보로 볼 수 있다. 다만 전체 평균/median Load는 after에서 소폭 증가했으므로, 이 결과는 "부분 개선 후보"로만 표현해야 한다.
