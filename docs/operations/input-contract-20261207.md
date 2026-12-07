# 세 저장소 입력 계약 동기화 (2026-12-07)

GitLab 로그인 후 원격 master를 fetch했다. 기존 `ci/slack-master-push-20261201`과 로컬 `master`의 CI 커밋 `603bb7a`를 보존하고, `fix/input-contract-20261207` 브랜치에서 master를 `c2649fea077fc2f4ab941ea29583c3bf65b337fe`로 fast-forward pull했다. Solver source를 직접 편집하지 않았다.

FE는 origin/dev `3291b6fdd309f606cc1555d423f0ad64d7503821`, API는 origin/dev `1864381`, Lab은 origin/main `6028c66`에서 별도 worktree를 만들었다. 원래 checkout과 12월 1일 작업 트리의 미커밋 변경은 보존했다. API 8.3.1, FE 1.5.0이다. 사용자는 이번 변경의 커밋·푸시와 main까지의 순차 병합을 명시적으로 요청했다. API·FE는 작업 브랜치 → dev → main으로 처리하고, dev가 없는 Lab은 main 대상 PR을 사용한다. 빌드·자동 검사·개발 배포 확인은 실제 결과로 보고하며 사용자 기능 검증을 대신 수행했다고 주장하지 않는다. 이 요청은 이번 승격의 진행 승인으로 적용한다. 운영 Lab 재시작·후보 release 활성화는 별도로 수행하지 않는다.

## 변경 근거와 동작

최신 master는 WebGUI를 변경했으며 `966f9b1`과 비교해 solver의 src/inputs/db/scripts는 동일하다. 기존 Lab 검토의 Fortran source 11개를 실제 Git bytes와 다시 비교했다. 최신 revision만 같은 role·해시 계약에 등록했고 미검토 revision이나 source 변경을 자동 승인하지 않는다.

Lab에 이미 반영된 reader 기반 폐기 규칙과 API를 일치시켰다. API도 manifest의 실제 M100 reader SHA-256으로 계약을 선택한다. 따라서 동일 reader를 사용하는 966f/603b/최신 master에 같은 폐기 규칙을 적용하고, 이전 reader 값은 보존한다. 새 축 선택과 IDIAG 설명은 PC·모바일 공용 FE 편집기에 적용한다. 신규/폐기 필드와 nullable 동작의 세부 내용은 [API 계약](../api/specification.md)의 2026-12-07 절을 따른다.

## 검증 결과

- Lab preflight·release 회귀: 208건 통과. 최신 revision에서도 source별 누락·role 오류·해시 오류를 거부한다.
- API 계약·고정 release·실제 로컬 HTTP preview 회귀: 37건 통과. 폐기 6종의 non-null 값과 과거 reader 보존을 확인했다.
- FE 관련 회귀: 48건 통과. TypeScript와 변경 파일 ESLint 통과.
- 실제 후보의 7개 template × 1,120개 항목에 대해 Lab와 API의 배열·exact 철자·nullable 기본값·버전·unmapped 이름이 일치한다.
- 후보 staging·기술적 preflight 성공 16건과 의도한 거부 10건 통과. 원본 Git 자산 222개를 hash 검증했고 과거 048242b 고정 release의 TUNDER 값도 보존했다.
- 실제 후보 API DTO를 전달한 Chromium 검증: 모바일 375px·PC 1440px × 7개 template, 14건 통과. 축 선택, phase/kinetic 편집, exact literal과 null의 저장·preview 직렬화, 가로 넘침을 확인했다.

후보 release는 `/tmp/pfm-input-contract-20261207-releases/deb8b8a745ac557193a1fe4f7e3c84aa5ce61d50deb9439c4f40bdaebf308ea2`이며 사전 version은 `d33d94b1692b5d0fce5ca2a255c33f34c97b38f78bf86402d61eb4afe37d256a`이다. 사전·자산만 격리 발행했고 후보는 활성화하지 않았다. 운영 current와 live 사전은 교체하지 않았다. 빌드·실제 계산·운영 재시작도 하지 않았다.

## 기존 작업과 구분

12월 1일 별도 작업 트리의 계약 초안과 12월 4일 Lab 커밋 `27f39b3`, `3126c83`가 이미 존재했다. 이번 변경은 최신 master를 다시 확인하고 최신 개발 브랜치에서 FE·API의 미반영 입력 계약과 Lab의 신규 revision 허용을 정리한 것이다. 미커밋 초안의 작성자는 Git만으로 특정하지 않는다.

## 커밋 및 순차 병합 준비

2026-12-07 사용자 승인에 따라 이번 작업 공간의 변경만 stage한다. 기존 checkout·12월 1일 초안·Solver CI 브랜치의 다른 변경은 커밋하지 않는다. API·FE의 공통 원칙·버전·브랜치 검사와 기존 기능 검증을 확인하고 PR의 원격 head와 CI 결과를 검증한 뒤 병합한다. 실제 커밋·PR·병합 ID와 개발 배포 결과는 PR 및 최종 작업 보고로 남긴다.
