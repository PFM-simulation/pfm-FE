# Phase 06: Result Explorer Loader Consolidation

## 작업 유형

- 문서화
- 후속 구현 유형: 리팩토링, 컨트롤러/라우트/UI 경계 작업

## 문제 정의

`ResultExplorerPanel`은 result detail 조회를 위한 `loadDetail` callback과 `useEffect` 내부 Promise chain을 각각 가지고 있다. 두 경로 모두 `getResult(resultId)`를 호출하고 selected field를 갱신한다.

이 중복은 manual refresh와 result id 변경 시점의 응답 순서가 엇갈릴 때 상태 적용 기준을 읽기 어렵게 만든다. loader를 하나로 통합해 active guard와 selected field 자동 선택 규칙을 일관되게 적용해야 한다.

## 코드 근거

- `components/simulation/ResultExplorerPanel.tsx:312-328`: `loadDetail` callback이 `getResult`, `setDetail`, selected field 자동 선택, error/loading 처리를 수행한다.
- `components/simulation/ResultExplorerPanel.tsx:330-366`: `useEffect`가 state reset 후 다시 `getResult` Promise chain을 실행하고 active flag로 stale 응답을 막는다.
- `components/simulation/ResultExplorerPanel.tsx:459-479`: manual refresh 버튼이 `loadDetail`을 호출한다.
- `components/simulation/ResultExplorerPanel.tsx:503-507`: detail loading UI가 detail 상태와 함께 표시된다.

## 목표

- result detail 조회 로직을 하나의 guarded loader로 통합한다.
- result id 변경, manual refresh, selected field 자동 선택 규칙을 동일하게 적용한다.
- field catalog/file 조회와 download 동작은 변경하지 않는다.

## 비목표

- Result Explorer UI 재설계
- result API endpoint 변경
- field catalog 자동 로딩 정책 변경
- visualization open flow 변경

## 해결 계획

1. 공통 detail loader를 만든다.
   - 기본값: `loadDetail({ resetBeforeLoad?: boolean, requestSeq?: number })` 형태의 내부 함수로 통합한다.
   - `resultId`가 없으면 detail과 selected field를 reset한다.
   - 응답 적용 전 active/request sequence를 확인한다.

2. `useEffect`는 공통 loader를 호출하는 역할만 한다.
   - result id가 바뀌면 detail, catalog, files, errors, filters를 reset한다.
   - 그 다음 공통 loader를 실행한다.
   - cleanup에서 request sequence를 무효화한다.

3. manual refresh는 같은 loader를 호출한다.
   - reset 범위는 최소화한다.
   - refresh 중 기존 detail은 유지하고 `detailLoading`만 true로 둔다.

4. selected field 자동 선택 규칙을 한곳에 둔다.
   - result detail fields에 `phase`가 있으면 `phase`를 우선 선택한다.
   - 현재 selected field가 fields 안에 있으면 유지한다.
   - fields가 없으면 selected field를 강제로 바꾸지 않는다.

## 리뷰 보완 사항

- 기존 계획은 loader 통합을 말했지만, result id 변경 시 reset과 manual refresh 시 유지해야 할 상태를 구분하지 않았다.
- 구현자는 “새 result 진입”과 “현재 result 새로고침”을 다른 loader mode로 처리해야 한다.
- selected field 자동 선택은 result detail과 field catalog 양쪽에서 발생하므로 우선순위가 필요하다.

## 상세 구현 단계

1. loader mode를 정의한다.
   - `initial`: result id 변경 직후 실행, detail/catalog/files/filter/download error를 reset한다.
   - `refresh`: 사용자가 refresh 버튼을 누를 때 실행, 기존 detail은 유지하고 loading만 표시한다.
   - mode는 내부 구현용이며 public prop으로 노출하지 않는다.

2. request sequence ref를 추가한다.
   - 기본 이름: `detailRequestSeqRef`.
   - result id가 바뀔 때마다 증가시킨다.
   - loader 시작 시 seq snapshot을 저장하고, 응답 적용 전 최신 seq인지 확인한다.

3. 공통 loader 함수를 만든다.
   - 기본 이름: `loadResultDetail(mode)`.
   - `resultId`가 없으면 detail을 reset하고 selected field를 `null`로 보낸다.
   - `getResult(resultId)` 실패 시 현재 seq일 때만 `detailError`를 설정한다.
   - `finally`에서도 현재 seq일 때만 `detailLoading`을 false로 바꾼다.

4. selected field 선택 규칙을 함수로 분리한다.
   - 기본 이름: `pickResultField(fields, currentSelectedField)`.
   - 현재 selected field가 fields에 있으면 유지한다.
   - `phase`가 있으면 `phase`를 선택한다.
   - 그 외 첫 field를 선택한다.
   - fields가 비어 있으면 `null`을 반환하지 않고 현재 값을 유지할지 구현 시 명확히 선택한다.
   - 기본값: fields가 비어 있으면 현재 selected field를 유지한다.

5. field catalog와의 우선순위를 정한다.
   - detail fields는 초기 선택값을 제공한다.
   - 사용자가 field catalog를 불러오면 catalog fields가 더 최신 후보가 된다.
   - catalog fields에 현재 selected field가 없으면 catalog 첫 field를 선택한다.

## 상태 유지 기본값

- manual refresh 중 기존 detail summary와 file list는 화면에 유지한다.
- result id가 바뀌면 field files와 filters는 초기화한다.
- download error는 result id 변경 시 초기화하고, manual detail refresh만으로는 field download error를 지우지 않는다.
- field catalog는 사용자가 명시적으로 불러오는 정책을 유지한다.

## 회귀 방지 포인트

- completed result의 visualization open 버튼 활성 조건이 유지되어야 한다.
- failed result는 선택 가능하지만 visualization action은 비활성 상태를 유지해야 한다.
- field file download 실패 후 기존 field file results는 계속 보여야 한다.
- result id가 `null`이면 API 호출을 하지 않아야 한다.

## 테스트 및 검증

- `components/simulation/ResultExplorerPanel.test.tsx`에 다음 시나리오를 추가한다.
  - mount 시 result detail을 한 번 조회한다.
  - manual refresh가 같은 result detail endpoint를 호출하고 기존 detail 표시를 유지한다.
  - result id가 바뀐 후 이전 result 응답이 늦게 도착해도 새 result detail을 덮지 않는다.
  - fields에 `phase`가 있으면 selected field가 `phase`로 설정된다.
  - selected field가 여전히 유효하면 refresh 후 유지된다.

## 완료 기준

- `getResult(resultId)` 호출 후 detail/error/loading 처리 경로가 중복되지 않는다.
- result id 변경과 manual refresh 모두 stale 응답 guard를 사용한다.
- 기존 file download, field catalog, field files, visualization open 동작이 유지된다.
- 관련 테스트가 stale 응답 무시와 selected field 보존을 검증한다.

## 관련 문서/후속 업데이트

- UI 내부 리팩토링이므로 공식 `docs/*` 업데이트는 기본적으로 필요 없다.
- Result Explorer의 상태 모델을 문서화하기로 하면 `docs/architecture/component.md` 업데이트가 필요할 수 있다.
- 이 문서는 `.codex/ref_docs/refactoring` 아래의 사용자 요청 기반 참고 계획서이며 공식 프로젝트 명세가 아니다.
