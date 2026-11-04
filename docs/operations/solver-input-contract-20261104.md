# 설치 solver 입력 반영 — 2026-11-04

GitLab fetch 없이 설치된 f49b61d reader를 기준으로 검토했다. Lab 사전의 이전 reader hash 때문에 preview 500이 발생했고 API에서는 502로 전달됐다. API·FE 변경과 별도로 Lab maker·호환 처리 및 사전의 동시 반영이 필요하다. 운영 반영은 수행하지 않았다.

공통 `parameterCategories.ts`에서 새 nucleation/initial-condition/diffusion/phase anisotropy 입력의 분류와 서로 충돌하지 않는 family 표시명을 제공한다. `parameterVisibility.ts`는 새 phase family도 NPHAT 범위만 표시하며 숨긴 값은 보존한다. `parameterFormLayout.ts`의 NUCL_MODEL 선택지는 LEGACY/SITE_LIST, NUCL_UNDERCOOLING은 NOMINAL/LOCAL이며 저장된 미지 literal은 삭제하지 않는다. 새 INIT_STEP_WF는 기존 alloy 조성 변환 그룹과 분리해 원문 값을 보존한다.

새 값을 프론트에서 발명하거나 714개 목록을 고정하지 않는다. 서버 template의 전체 identity·exact actualInputName·null을 기존 adapter/mapper로 처리한다. Desktop/Mobile 공통 ParameterPanel을 사용하며 별도의 플랫폼별 값 변환은 없다.

검증: 현재 solver·live solver·패널 검증·배열 표시·preview context·preview refresh 6개 파일 67개 테스트 통과. TypeScript noEmit 및 변경 파일 ESLint 통과. 브라우저 회귀는 `tests/browser/current-solver-parameters.cjs`와 `tests/fixtures/CurrentSolverParameterSurface.tsx`를 사용하며, Lab/API 검증에서 생성한 `frontend-templates.json` 경로를 첫 인자로 전달한다. 이 fixture는 실제 공통 입력 폼과 mapper를 사용하고 운영 API를 호출하지 않는다.

버전은 0.4.2다. 커밋·푸시·PR·병합·배포는 수행하지 않았다. Chromium에서 실제 Lab/API template 7개를 모바일 375px·데스크톱 1440px로 편집한 14개 시나리오가 통과했다. 새 필드의 literal/null 보존, 핵생성·이방성 수정의 저장/preview 반영, NPHAT 밖의 행 숨김, 가로 overflow 부재를 확인했다. 브라우저 도구는 임시 경로에 설치했으며 저장소 의존성 파일은 변경하지 않았다.

공통 원칙 회귀 23개와 버전 검사 및 변경 범위 whitespace 검사를 통과했다.
