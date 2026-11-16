# Solver 048242b PC·모바일 입력 편집 — 2026-11-16

## 계약과 변경

GitLab Solver `048242bcd0824d4c2e41dbbd098bec54ab178644`와 Lab maker 1.7.1에서 생성한 1,119개 사전을 기준으로 한다. 사용자는 PC·모바일 모두 적용한다고 답했고 두 저장소 새 브랜치의 dev/main 순차 병합을 승인했다. 기존 미커밋 작업은 별도 worktree로 보존했다. FE 버전은 0.8.2다.

KIN_SLOWDOWN/LENGTH/FACET_ONLY/FACET_AR/FACET_STRENGTH의 상 쌍 입력을 공용 계면 파라미터 섹션에서 편집한다. Nullable label일 때도 상 쌍을 식별하는 표시명을 제공해 PH1–PH2와 PH2–PH3가 하나의 목록으로 혼동되지 않게 한다. KIN_FACET_ONLY의 정확한 1/0은 정수 toggle을 사용하고 그 밖의 입력은 원문 text로 유지한다.

NPHAT 밖의 pair는 표시에서만 숨기며 저장/preview payload에서 삭제하지 않는다. 활성 고상–고상 pair도 편집할 수 있다. 물리 조건 요약에는 선택된 상의 이름과 exact literal·m/DXL 단위를 보존하며 slowdown을 계산하거나 물리 검증에 성공했다고 표현하지 않는다. Facet-only의 모상·보조 파일 조건 및 계산 성공은 Lab/Solver가 검증한다.

## 검증

- 실제 Lab route/service → API DTO를 거친 공식 7개 template를 사용한다. [Lab/API 왕복 결과](artifacts/solver-contract-20261116/lab-api-verification.json).
- FE 집중 회귀 53개: 새 분류·상 쌍 구분·inactive 값 보존·직렬화·1/0 toggle·KO/EN 요약 및 기존 파라미터 편집을 검사했다.
- TypeScript noEmit와 변경된 TS/TSX의 ESLint가 통과했다. 브라우저는 375px와 1440px에서 동일 ParameterPanel을 사용해 7개 case의 신규 KIN 편집과 저장/preview 원문 유지 및 가로 overflow를 검증한다. [14개 브라우저 시나리오 모두 통과했다](artifacts/solver-contract-20261116/results.json).

## 한계

새 항목은 Lab이 반환한 사전에 있을 때만 노출한다. FE에서 이름이나 API를 임의로 만들지 않는다. 기존 release 출처와 template/dictionary 버전은 기존 adapter를 통해 유지한다. Lab의 후보 사전 검증은 운영 사전 교체·배포·Solver 계산을 뜻하지 않는다. WebGUI 전용 batch HPC/VTK compression 기능은 이번 FE/API 계약에 포함하지 않는다. 사용자 지시와 실제 CI 검사를 확인해 dev 다음 main 순서로 발행하며 별도 수동 사용자 검증이 있었다고 추정하지 않는다. 공통 원칙 예외는 없다.
