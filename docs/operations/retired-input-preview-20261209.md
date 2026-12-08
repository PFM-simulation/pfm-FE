# 자동 미리보기 422 반복 전송 방지 — 2026-12-09

최신 origin/dev `e83b33a5`에서 `fix/retired-input-preview-20261209`를 만들었다. 최신 main은 `8da8da0c`로 확인했다. 원래 checkout의 변경은 보존했으며 버전은 1.9.0 → 1.9.1이다.

PC·모바일 공용 자동 preview는 같은 인증 session·API base URL·전체 body·refresh revision의 진행 중 요청을 공유한다. 422의 원래 오류·필드 위치는 유지하면서 React 상태 갱신만으로 같은 요청을 재전송하지 않는다. null 수정·새 dictionary/template version·다른 TDB·simulationId·명시 refresh revision은 새 요청이다. session 변경 시 메모리를 비우고 SSR에서는 공유하지 않는다. 최대 32개 요청이며 성공·일시 장애·401/403/409는 저장하지 않는다. options 없는 명시 호출과 구형 API의 simulationId extra-field fallback은 유지한다.

같은 branch의 API 변경은 기존 unpinned 입력을 조회할 때 현재 reader의 폐기 값을 검증 후 null로 이행한다. 정리된 snapshot은 body가 바뀌므로 정상 미리보기를 다시 요청한다. FE에서 과학 값을 추정하거나 삭제하지 않는다. 화면 레이아웃·HTTP schema는 변경하지 않았다.

관련 Vitest 4개 파일 **62건 통과**: AutomaticInputPreview, RuntimeInputPreviewContext, CurrentSolverParameters, ParameterProfilePreview. 375px·1440px에서 같은 422의 반복 호출 차단과 기존 오류를 확인했다. 별도 새 browser 시각 검증은 수행하지 않았다. TypeScript 전체 검사와 변경 파일 ESLint가 통과했다(오류 0건). Simulation2Page에 기존 exhaustive-deps 경고 네 건이 있으며 변경한 preview 경로에 새 lint 오류는 없다. 공통 원칙 seal/check·전체 변경 범위·version·브랜치 방향·공백 게이트가 통과했다. 검증용 node_modules 링크는 검사 후 제거했다.

코드·문서·검증 준비까지 완료하며 커밋·푸시·PR·병합·운영 배포는 수행하지 않는다. 실제 API/FE 배포 후 기존 입력을 다시 조회해야 운영 오류 경로가 바뀐다.

## 사용자 승인에 따른 반영

2026-12-09 사용자가 수정본의 커밋·푸시·dev → main 반영과 Lab 재배포를 명시적으로 승인했다. 최신 원격 dev/main을 다시 확인했으며 준비한 작업 브랜치의 기준은 그대로다. 이번 수정·문서·검토표만 커밋하고 dev PR의 검사와 개발 배포를 확인한 뒤 dev → main으로 승격한다. 기존 checkout의 다른 변경과 Solver 소스는 포함하지 않는다. 실제 PR·배포 결과는 GitHub 기록과 Lab 운영 기록으로 남긴다. 앞 절의 미배포 표시는 최초 검증 시점의 상태다.
