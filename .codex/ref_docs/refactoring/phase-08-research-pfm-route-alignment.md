# Phase 08: Research PFM Route Alignment

## 작업 유형

- 문서화
- 후속 구현 유형: 컨트롤러/라우트/UI 경계 작업, 문서화

## 문제 정의

`/research/pfm` 경로와 navigation label은 PFM 연구 페이지처럼 보이지만, 실제 page 파일은 `CastingAlloysPage`를 렌더링한다. 기능적으로 PFM simulation 실행 흐름과 직접 연결되지는 않지만, 사용자 관점에서는 PFM이라는 이름과 화면 내용이 어긋날 수 있다.

이 문제는 simulation runtime 버그는 아니지만, PFM 관련 코드를 조사하거나 사용자 동선을 설계할 때 혼동을 만든다.

## 코드 근거

- `app/research/pfm/page.tsx:1-5`: `CastingAlloysPage`를 import하고 그대로 렌더링한다.
- `components/Navigation.tsx:36`: desktop navigation에서 `/research/pfm` label을 `Real Scale PFM`으로 표시한다.
- `components/MobileNavigation.tsx:49`: mobile navigation에서도 `/research/pfm` label을 `Real Scale PFM`으로 표시한다.
- `components/Navigation.tsx:52-57`: 별도 `PFM Tools` menu는 `/simulation2`와 `/pfm_chat/login`을 제공한다.
- `components/MobileNavigation.tsx:63-65`: mobile navigation은 `/simulation2`를 `PFM AI Chat`으로 제공한다.

## 목표

- `/research/pfm`의 route name, navigation label, 실제 content 의도를 일치시킨다.
- PFM simulation tool(`/simulation2`)과 research content(`/research/pfm`)의 역할을 분리해 사용자 혼동을 줄인다.
- 기능을 임의로 추가하지 않고 현재 의도에 맞는 최소 변경만 계획한다.

## 비목표

- 새 research content 작성
- simulation tool 라우트 변경
- 로그인/권한 흐름 변경
- PFM backend API 변경

## 해결 계획

1. 실행 기본값은 label/content 정합성 확인 후 최소 수정이다.
   - `CastingAlloysPage`가 의도된 콘텐츠라면 route label을 해당 내용에 맞춘다.
   - `Real Scale PFM`이 의도된 콘텐츠라면 page가 렌더링할 component를 별도 PFM research content로 교체한다.
   - 현재 계획의 기본값은 “기능 추가 없이 명칭 불일치만 해소”이다.

2. simulation tool과 research page를 분리해 표현한다.
   - `/simulation2`: PFM AI Chat 및 simulation 실행 도구
   - `/research/pfm`: 연구 소개 또는 연구 콘텐츠
   - navigation에서 두 메뉴가 서로 다른 목적임을 유지한다.

3. route/content 변경 전 영향 범위를 확인한다.
   - navigation link
   - sitemap 또는 metadata가 있다면 해당 참조
   - 테스트 또는 문서에서 `/research/pfm`을 언급하는 위치

4. 공식 문서 업데이트 여부를 판단한다.
   - 단순 label 변경이면 코드 변경만으로 충분할 수 있다.
   - route 의미를 바꾸거나 component를 교체하면 `docs/architecture/directory.md` 또는 사이트 구조 문서가 필요하다.

## 리뷰 보완 사항

- 기존 계획은 두 선택지를 제시했지만, 구현자가 어떤 선택을 기본으로 해야 하는지 부족했다.
- 사용자 요청이나 별도 PRD 없이 새 PFM research content를 만드는 것은 범위 밖이다.
- 따라서 기본값은 “현재 렌더링되는 content에 navigation label을 맞추는 최소 변경”이다.

## 상세 구현 단계

1. 현재 route 의도를 확인한다.
   - `app/research/pfm/page.tsx`가 의도적으로 `CastingAlloysPage`를 렌더링하는지 확인한다.
   - `CastingAlloysPage`의 제목과 본문이 실제 어떤 research topic인지 확인한다.
   - 별도 PFM research component가 이미 존재하는지 `rg -n "Real Scale PFM|CastingAlloysPage|research/pfm|PFM"`로 확인한다.

2. 기본 구현 경로를 고정한다.
   - 별도 PFM research component가 없으면 navigation label을 실제 content에 맞춘다.
   - route path 변경은 하지 않는다.
   - `/simulation2`와 `/pfm_chat/login` 링크는 변경하지 않는다.

3. 예외 구현 경로를 정의한다.
   - 이미 PFM research component가 존재하고 사용되지 않는 상태라면 `app/research/pfm/page.tsx`의 렌더 대상을 그 component로 교체한다.
   - 이 경우 navigation label `Real Scale PFM`은 유지한다.
   - 새 content를 작성해야 하는 상황이면 구현을 멈추고 별도 콘텐츠 요청으로 분리한다.

4. desktop/mobile navigation을 동시에 수정한다.
   - desktop: `components/Navigation.tsx`
   - mobile: `components/MobileNavigation.tsx`
   - 두 label이 같은 의미를 가져야 한다.

5. 사이트 구조 문서 업데이트 여부를 판단한다.
   - label만 바꾸면 공식 docs 업데이트는 생략 가능하다.
   - route가 렌더링하는 component를 바꾸거나 route 의미를 바꾸면 `docs/architecture/directory.md` 업데이트를 후속 작업에 포함한다.

## 결정 기준 기본값

- 새 기능/새 콘텐츠를 만들지 않는다.
- route path를 바꾸지 않는다.
- 실제 렌더링 content와 navigation label을 맞춘다.
- PFM simulation tool 진입점은 계속 `PFM Tools > PFM AI Chat`으로 둔다.

## 회귀 방지 포인트

- desktop dropdown과 mobile menu의 research 항목 label이 서로 어긋나지 않아야 한다.
- `/simulation2` 접근 경로가 사라지면 안 된다.
- `/research/pfm`이 404가 되거나 hydration error를 내면 안 된다.
- PFM simulation 분석/리팩토링 문서와 research content 문서를 혼용하지 않는다.

## 테스트 및 검증

- route 확인:
  - `/research/pfm`이 의도한 component를 렌더링한다.
  - desktop/mobile navigation label과 route 내용이 일치한다.
- regression 확인:
  - `/simulation2`와 `/pfm_chat/login` 링크가 그대로 유지된다.
  - PFM Tools menu가 research page 변경으로 영향을 받지 않는다.
- UI smoke:
  - navigation dropdown에서 research와 PFM tool link가 구분되어 보인다.

## 완료 기준

- `/research/pfm`의 label과 실제 content가 서로 모순되지 않는다.
- PFM simulation 실행 화면은 계속 `/simulation2`에서 접근 가능하다.
- desktop/mobile navigation이 같은 의미 체계를 사용한다.
- 관련 문서가 필요한 수준의 route 의미 변경이면 공식 `docs/architecture/*`가 후속 업데이트된다.

## 관련 문서/후속 업데이트

- route 또는 사이트 구조 의미가 바뀌면 `docs/architecture/directory.md` 업데이트가 필요할 수 있다.
- simulation API 계약 변경은 없으므로 `docs/api/*` 업데이트는 필요 없다.
- 이 문서는 `.codex/ref_docs/refactoring` 아래의 사용자 요청 기반 참고 계획서이며 공식 프로젝트 명세가 아니다.
