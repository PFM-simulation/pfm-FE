# 실행 출처 필수화 main 승격 (2026-11-22)

사용자가 FE/API도 main에 올리도록 명시했다. 기존 main `19472016b05a3dab9f86f87215c2a36cc4835ac0`의 검토 기록을 보존하고 검증된 dev `f8b67e32a924b2d1cece3f6d8e37f6038e06ee5a`를 승격한다. 런타임 소스·테스트·의존성·배포 설정·버전은 dev와 동일하다. 같은 기능 승격이므로 API 5.0.0 / FE 0.12.0 버전을 다시 올리지 않는다.

Lab main PR #29의 `7853f8118c9430358b279267e30a9444af1e223b`를 운영에 반영했다. 파일 7개를 기존 버전과 대조해 백업 후 교체했고 stop/start 스크립트가 exit 0으로 완료됐다. 운영 runtime 파일 162개가 병합 main과 일치한다. 활성 release의 224개 등록 파일을 검증했으며 localhost와 Cloudflare 공개 health/readiness/OpenAPI, 고정 사전 입력 변환·원문 미리보기·기존 체크포인트 조회가 정상이다. 영수증 없는 과거 Job은 임의 backfill 없이 지원 불가 이유를 반환한다.

기능 검증은 Lab 82개 / API 152개 및 하위 50개 / FE 50개와 타입·린트 검사다. FE 기능 PR의 Vercel 검사는 정상 완료했고 API dev 공통 원칙 CI도 통과했다. main PR 검사와 병합 후 production 배포는 별도로 확인한다. API 서버 배포는 사용자가 직접 수행한다고 명시했으므로 실행하지 않는다. 운영 실험 생성·일시중지·재개도 수행하지 않았다.

근거는 `required-runtime-release-20261122.md`, `required-runtime-publication-20261122.md`, `artifacts/required-runtime-release-20261122/verification.json`이다. 원래 main의 검토표를 재작성하거나 제거하지 않는다. 승격 전 새 검토표 `policies/assessments/required-runtime-main-20261122.json`으로 main 대비 변경을 다시 확인한다.
