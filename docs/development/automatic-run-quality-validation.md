# 자동 품질 평가 개발 검증 (2026-12-21)

작업 브랜치: 세 저장소 모두 `feat/automatic-run-quality-20261221`.
사용자의 최신 main 기준 분기 요청에 따라 원격 main을 fetch한 뒤 격리 worktree에서 작업했다. 기존 작업 디렉터리의 미커밋 변경은 유지했다.
기준: LAB `bb38817`, API `af9b5a5`, FE `4f3490dd`. 개발 검증 당시 버전: API 9.4.0, FE 1.18.0. 병합 준비 버전은 기존 dev의 다단 열처리 릴리스를 보존해 API 9.5.0, FE 1.19.0으로 올렸다.

## 실행한 검증

| 경계 | 결과 | 검증 내용 |
| --- | --- | --- |
| LAB `pfm-lab-server/tests/interface_thickness` | 104 passed, 3 skipped | 실제 과학 worker, A1 경계·불규칙 시간·누락·후반 급등, A2/A5 독립 판정, 무브라우저 자동 접수·중복·복구, 설정 snapshot/격리, 원본/파일 보호 |
| API `tests/test_interface_thickness.py`, `tests/core/test_interface_thickness_deployment.py` | 40 passed | 인증·공유 읽기/소유자 수정, GET/PUT DTO, gateway body·경로·timeout·재시도, 상태·다운로드 스트림 |
| FE 자동 보고서·기존 보관 adapter·두께 API/패널 관련 6개 test files | 32 passed | 라벨/종료 상태 분리, 기존 수동 팝업 제거, 실행→결과 매핑, 재평가, 기준 저장, 인증 교체 취소, 스트림 adapter |
| TypeScript `tsc --noEmit --incremental false` | 통과 | FE 전체 타입 검사 |
| ESLint 신규 보고서 컴포넌트/API adapter | 통과 | hook·표현·adapter 경계 |
| Playwright `tests/browser/automatic-run-quality.cjs` | 320/375/1440px 통과 | 실제 LAB worker 산출물을 HTTP fixture로 제공. 네 파일 원본 바이트 일치, GET만으로 보고서 조회, 명시적 POST 재분석 1회/PUT 설정 1회, 가로 넘침 없음, pageerror 없음 |
| git diff --check | 세 저장소 통과 | 공백 오류 없음 |

LAB의 skip 3개는 선택적 native 가속 커널을 빌드하지 않아 제외된 기존 테스트다. Python/SciPy 경로와 실제 분석 worker는 실행했다. API 테스트는 준비된 로컬 dependency 경로를 사용했으며 sandbox의 비동기 wakeup 제한을 피하기 위해 로컬 모의 HTTP 테스트를 sandbox 밖에서 실행했다. 브라우저 테스트도 localhost listener/Chromium 권한만 확장했다. 운영 API·실제 시뮬레이션 생성/중지/배포는 수행하지 않았다.

검증 산출물: `/tmp/pfm-automatic-quality-browser-vjnlDr/results.json` 및 320/375/1440 PNG. 저장된 과학 산출물 fixture는 `/tmp/pfm-automatic-quality-browser-source`다. 이 경로는 개발 환경의 임시 파일이며 Git 추적 산출물이 아니다. 브라우저 fixture는 재현용이며 운영 데이터로 표시하지 않는다.

## 사실과 범위

PVD 저장 frame 시간과 CSV solver step을 동일시하지 않는다. A1은 PVD 시간의 초 환산, A2/A5는 CSV의 기록된 초·K·상분율을 사용한다. 마지막 프레임만 급등한 합성 사례에서 일시적 이상과 종료 시 이상 유지가 함께 나오는 것을 검증했다. 공간 기준도 만족하는 연속 급등은 품질 의심이다. 초기 임계값은 변경하지 않았다.

정상으로 확인된 **실제 후반 급등 실행**의 이름/ID가 제공되지 않아 그 사례의 원본 RP2와 측정 좌표 대조는 아직 하지 못했다. 사용자에게 식별자를 요청했다. 합성 회귀 검증을 실제 사례 검증으로 보고하지 않는다.

요청받은 PC·모바일 적용 및 새 케이스별 설정을 반영했다. 완료 실행 자동 평가와 명시적 재평가만 새 유스케이스이며 기대 상/완전 응고 목표를 임의로 추론하지 않는다. API의 공유 조회와 소유자 수정 권한을 유지한다. 로그인 교체 시 FE 보고서를 닫고 진행 요청을 취소한다. 이전 평가의 적용 기준은 저장하며 설정 수정으로 과거 보고서를 자동 변경하지 않는다.

수동 품질 팝업의 Scheil·비교·초안 흐름은 제거했다. 이전 archive adapter 계약 테스트는 유지하고 교체된 팝업 테스트는 자동 보고서 검증으로 바꿨다. 기존 보관 데이터는 삭제하지 않았다.

계산은 LAB scientific, 파일/설정은 LAB repository, 자동 실행은 LAB service, 인증/소유자 검사와 Lab 중계는 API, 비동기 상태와 표현은 FE hook/component가 담당한다. 공개 Entity 노출이나 UI의 과학 수치 재계산은 추가하지 않았다.

위 개발 검증 시점에는 커밋·푸시·병합·배포를 수행하지 않았다. 이후 사용자가 세 저장소의 dev → main 순차 병합과 LAB의 main 반영 후 재시작을 명시적으로 승인했다. 실제 병합·재시작 결과는 별도 운영 기록으로 남긴다.


## dev 통합 후 릴리스 검증

기존 dev의 다단 열처리 기능을 보존해 통합했다. API 버전은 9.5.0, FE 버전은 1.19.0이다. 버전 파일의 병합 충돌은 이 값으로 해결했고 제품 코드의 병합 충돌은 없었다.

- API: 품질 평가·공개 계약·실행 준비·열처리 관련 188 passed, 90 subtests passed. 새 criteria 경로와 보고서 DTO를 기존 계면 두께 확장 목록에 명시하고 PUT 본문, 인증, 설정 상한과 report 선택성을 검증했다. 기존 공개 계약 fingerprint는 변경하지 않았다.
- LAB: 품질 평가·열처리·실행 근거 검증 145 passed, 3 skipped. 격리 worktree의 사전 파일 부재로 실패한 공식 케이스 렌더링 1개는 실제 사전·템플릿의 읽기 전용 경로를 지정해 재실행하여 통과했다. 출력은 pytest 임시 디렉터리에만 생성했다.
- FE: 품질 보고서와 열처리 관련 17 passed, 전체 TypeScript 검사 통과. 앞 절의 브라우저 320/375/1440px 검증은 그대로 유효하며 Simulation2Page의 병합은 열처리 연결과 하단 중복 버튼 제거를 모두 보존했다.
- 브랜치 흐름 테스트: API 14개, FE 9개 통과. 버전·공통 원칙 검사는 origin/dev 기준으로 재확인한다.
