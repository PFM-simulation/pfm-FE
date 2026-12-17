# 계면 두께 분석 FE 검증 (2026-12-16)

사용자가 PC와 모바일 모두 적용한다고 확인한 범위로 공통 Result Explorer에 계면 두께 분석을 연결했다. 분석 시작, 진행률, 기준/평균/최소/최대, 평균 절대편차, 미측정 사유, 그래프와 JSON·CSV·PNG 다운로드를 제공한다. 원본 수치를 재계산하지 않으며 미측정 null은 0으로 표시하지 않는다. 업로드 결과는 제외한다.

상태·명시적 POST·polling 종료·실패·Blob 정리·인증 API adapter·기존 결과 표시 검사 11개, 전체 TypeScript, 변경 파일 ESLint가 통과했다. Chromium에서 320/375/1440px의 가로 넘침 없음, 자동 POST 없음, 사용자 요청 1회, 완료 시 polling 종료와 네 파일의 원본 바이트 일치를 확인했다. Browser fixture는 실제 Lab worker가 60×50 가상 격자에서 생성한 결과와 파일을 사용했다. 운영 API는 호출하지 않았다.

재현: `tests/browser/interface-thickness.cjs <Lab 완료 run directory>`를 Node 24로 실행한다. 기존 `PFM_PLAYWRIGHT_MODULE`, `PFM_ESBUILD_MODULE`, `PFM_CHROMIUM_PATH` 설정을 사용할 수 있다. 단위 검사는 `vitest run tests/InterfaceThicknessPanel.test.tsx tests/InterfaceThicknessApi.test.tsx tests/ResultExplorerRunningNodes.test.tsx tests/ImportedResultPresentation.test.tsx`다.

CP01~CP08은 수치·단위 보존, 사용자 클릭에 의한 실행, 실패 안내, 자동 ID 연결, PC·모바일 답변 재사용, 한국어 표시, 과학적 한계, adapter/hook/UI 책임 분리로 검토했다. 원칙 예외는 없다. 검토표는 `policies/assessments/interface-thickness-release-20261216.json`이다.

초기 구현은 로컬에서 검증했으며 운영 배포는 수행하지 않았다. [계약](../api/interface-thickness.md).


## 승인된 dev 반영 준비

사용자가 FE·API는 dev, Lab은 main으로 커밋·반영하도록 승인했다. 최신 origin/dev에서 별도 작업 브랜치를 만들고 계면 두께 기능만 병합했다. 기존 작업 폴더의 다른 미커밋 변경은 보존하며 현재 원격의 새 기능을 되돌리지 않는다. FE 버전은 1.14.1 → 1.15.0이다. 최신 dev에서도 기존 결과 표시를 포함한 11개 테스트, 전체 TypeScript, 변경 파일 ESLint, 브랜치 흐름 9개와 대상 검사가 통과했다. Chromium 320/375/1440px에서 가로 넘침 없음, POST 1회, 완료 후 polling 종료 및 원본 바이트 다운로드 4개를 다시 확인했다.

PR의 공통 원칙·브랜치·기능 CI를 확인한 뒤 dev로 병합한다. FE/API main 승격과 Lab 서비스 재시작은 이 요청 범위에 포함하지 않는다. 브랜치 반영과 실제 서비스 배포·기능 검증은 별개다. API dev push는 기존 Dev CD workflow를 호출하며 실제 결과는 GitHub 실행 상태로 확인한다.
