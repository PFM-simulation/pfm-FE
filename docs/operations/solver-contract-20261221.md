# Solver 1.0.2 계약 반영 — 2026-12-21

사용자가 GitLab 업데이트와 시작 프롬프트의 필수 절차를 명시적으로 요청했다. FE·API·LAB 모두 최신 원격 main에서 `feat/solver-contract-20261221`을 만들었다. 기존 미커밋 작업은 보존한다. 변경 검증 후 dev PR을 먼저 병합하고 실제 dev에서 main으로 승격한다.

## 변경과 검증 범위

- GitLab `e11c7fc` → `2d18be7`, 13개 커밋. Solver 1.0.2의 핵생성 용질 보정, 버전·체크포인트 호환성, 내부 표 템플릿을 확인했다. 입력 리더와 VTK 출력 소스는 변경되지 않았다.
- Lab은 VERSION을 불변 release에 포함하고 내부 표의 경계·행 수·수치·파일 우선순위를 검증한다. API는 표가 유실되는 scalar 가져오기를 차단하며 FE는 PC·모바일에서 원본 템플릿 선택을 안내한다.
- 신규 파라미터·공개 template enum 추가는 없다. upstream의 Ni/solder, 소규모 예제와 WebGUI/PBS/Slurm 기능을 기존 서비스 API 지원으로 간주하지 않는다.
- 새 실제 템플릿 7개에서 live/pinned 결과 일치와 job 입력·TDB·보조 파일 materialization을 확인했다. 격리된 소스에서 make main/tdb 성공, `main.exe --version`은 1.0.2다. 신규 Al 2D와 NdFeB 3D의 소규모 로컬 MPI 2-rank 실행이 종료 코드 0을 반환했다. 이 검증은 과학적 정확도·성능 벤치마크를 의미하지 않는다.
- 기존 release와 literal 처리 회귀, 표 가져오기 실패·필드 오류·원문 보존, FE 공통 편집 흐름을 검증한다. 세부 테스트 결과와 운영 적용은 최종 배포 기록에 구분한다.

## 품질 평가 대상 제한

작업 중 사용자가 현재 품질 평가 전부 중단과 12/21 이후 작업만 평가하도록 요청했다. 기준은 **2026-12-21 00:00 KST 이후 생성된 실행**이다. `PFM_QUALITY_EVALUATION_CREATED_AFTER`에 offset이 있는 ISO 시각으로 조정할 수 있다. 완료일로 과거 실행을 신규 대상으로 바꾸지 않으며, 생성일 불명·잘못된 설정·JobManager가 생성일을 보완한 legacy 기록은 제외한다. 자동 검색과 수동 요청 모두 같은 기준을 적용한다. 기존 저장 보고서는 삭제하지 않는다.

즉시 중단 요청에 따라 평가 worker 17개를 종료하고 날짜 제한을 먼저 운영 적용했다. 재기동 후 평가 worker 0개, 기존 MPI 실행 7개 보존, 로컬·공개 health/ready 200을 확인했다. 당시 대기·실행 중으로 남은 상태 기록은 0개였다. 이 긴급 중단 반영과 Solver 승격은 별도 단계이며 Solver 소스는 검증·승격 이후 갱신한다.

## 호환성의 한계

일반 scalar 가져오기로 내부 표를 편집할 수 없다. 공식 템플릿 선택과 전체 입력 미리보기에서 표를 유지한다. 핵생성 물리 변경을 품질 임계값 변경으로 상쇄하지 않는다. 기존 정량 분석의 exact-source 승인 목록을 근거 없이 확장하지 않는다. 원본 Solver pull과 runtime release 활성화, FE 배포, API 병합 및 운영 배포 상태는 각각 확인한다.

## 개발 검증 결과

- LAB 새 표·release 검증 38개, 기존 입력·실행 회귀 113개, 생성일 경계 및 품질 평가 통합 47개 통과. 기존 템플릿 회귀의 예상값에서 이미 폐기된 reader 파라미터를 제외하도록 보완했다.
- API 관련 계약 테스트 20개 및 subtest 20개 통과. FE 관련 4개 파일의 테스트 50개, TypeScript 전체 검사와 변경 파일 ESLint 통과.
- Solver 후보 release는 `05f3c495755c3b63db2c84e8366817a03c537de31c4624bbe1ce5652405c11b7`이며 246개 파일을 포함한다. 7개 공식 케이스의 입력 materialization과 live/pinned 일치를 확인했다.
- 기존 후반 두께 급등 실행은 다시 평가하지 않았다. 날짜 제한 운영 검증 근거는 `.deployment-backups/quality-cutoff-20261221/verification.json`에 보관했다.
