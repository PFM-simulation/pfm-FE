# Solver e11c7fc 및 결과게시판 코드 버전 — 2026-12-15

최신 origin/main `39c6faed95b1810e33e1266a201b04275b9b8454`에서 `fix/solver-contract-20261215`를 만들고 main을 pull했다. 기존 checkout의 변경은 보존했다. 버전은 1.13.0 → 1.14.0이다. Solver는 `c2649fea` → `e11c7fc84942166de23cc0be217eb4a63733794b`로 pull했다.

## 입력 편집기

PC·모바일 공용 편집기에 RNG 난수 제어 분류·설명을 추가했다. `RNG_SEED`는 signed 32-bit 정수 literal이며 음수는 clock, 비음수는 지정 seed다. `RNG_RESEED`는 0(가져온 snapshot 상태 유지), 1(이번 실행 seed 사용) 선택이다. null은 각각 기본 -1/0을 유지하고 `+00042` 등의 과학 literal은 그대로 저장/preview에 전달한다. 외부 RESTART_FROM 지원을 추가하지 않았다.

새 사전은 1,122개지만 FE는 개수를 고정하지 않는다. Lab reader 해시는 `1a430bd7af2d3b037fe8d4a466364156f233f86af725730387db4a740479a1f3`다. 기존 폐기 여섯 항목은 null이며 명시 값은 기존 API 422 오류다. ZK_LIST 반복 행 블록은 현재 scalar DTO에서 지원하지 않아 Lab import가 422로 거부한다.

## 결과게시판

기존 `코드 버전` text cell을 사용한다. 새 실험 게시글은 코드 버전 또는 확인 불가 사유를 입력해야 한다. 기존 글 수정과 일반 피드백에는 새 필수 조건을 소급 적용하지 않는다. API/DB schema는 바꾸지 않았다.

- 해당 실행의 `repo_version.txt`, `build_manifest.json`, `simulation_metadata.json`만 파일당 256KiB까지 읽는다. 전체 Git commit을 확인하고 빌드 기록의 실행 파일·소스 SHA-256, dirty 및 diff digest를 기록한다. 현재 최신 commit으로 대체하지 않는다.
- 단일 파일 가져오기는 내용을 표시한 뒤 작성자가 적용한다. 폴더 가져오기는 비어 있는 코드 버전 칸에 기록하며 기존 값과 충돌하면 초안을 유지하고 오류를 표시한다. 버전 파일은 첨부 목록/개수에 포함하지 않는다. 폴더를 읽는 동안 저장·닫기를 막아 늦은 결과와 등록이 경합하지 않게 한다.
- 잘못된 JSON·commit·서로 다른 실행 기록·크기 초과는 오류로 표시한다. 임의 host/compiler 경로는 저장하지 않는다. 사용자 제공 기록이며 바이너리의 서버 검증 증명은 아니다.

## 검증

Vitest 7개 파일 **99건**, 전체 TypeScript 검사와 변경 파일 ESLint가 통과했다. 실제 API DTO + Chromium 375px·1440px × 공식 7개 템플릿 **14건**에서 전체 값·null·버전·RNG literal·선택·가로 넘침을 확인했다. 결과게시판 Chromium **2건**에서 파일 확인/적용·초안 보존·필수 입력·POST 저장·상세 버전 탭·편집 복원을 검증했다. 실제 운영 게시글은 작성하지 않았다.

[계약 대조](artifacts/solver-contract-20261215/contract-verification.json), [입력 브라우저 결과](artifacts/solver-contract-20261215/solver-browser-results.json), [게시판 브라우저 결과](artifacts/solver-contract-20261215/code-version-browser-results.json)와 같은 폴더의 PC·모바일 PNG를 참고한다. 브라우저는 실제 FE 컴포넌트·API adapter에 격리 API fixture를 연결했다. Vitest의 기존 등록 fixture 한 건은 새 필수 버전을 입력하도록 보완한 뒤 통과했다.

공통 원칙 seal/check·전체 변경 범위·버전·브랜치 방향·공백 검사가 통과했다. 운영 배포·커밋·푸시·병합·Solver 빌드·MPI 계산은 하지 않았다. 운영 적용 시 Lab 코드·새 사전·새 release의 reader 해시를 함께 맞춰야 하며, 입력 호환성 검증은 물리적 정확성 승인이 아니다.

## 최종 운영 상태 관측

기존 세 checkout의 HEAD·미커밋 diff·수정 파일 hash와 live 사전은 작업 시작 때 그대로다. Solver만 승인된 pull로 새 revision이며 clean이다. 그러나 `DB/runtime-releases/current.json`은 2026-12-15 04:01:46 KST에 새 release `be984bc136ec97572d95134fb3e0880eaa2259b89fca2fa0bb2f5161f52167ff`를 가리키도록 별도로 바뀐 것을 최종 감사에서 발견했다. 이 작업의 publisher는 `/tmp` store만 사용했고 activate하지 않았다. 확인한 user publisher service는 inactive였으며 변경 주체·원인은 확인하지 못했다. 포인터를 되돌리거나 추가 운영 변경을 하지 않았다. 따라서 운영 current가 보존됐다고 단정하지 않는다. 준비한 FE·API·Lab 변경의 운영 배포 완료를 의미하지도 않는다. [보존·관측 증빙](artifacts/solver-contract-20261215/preservation-verification.json)을 따른다.

## 사용자 승인에 따른 반영

2026-12-15 사용자가 준비된 변경의 커밋·푸시·dev → main 병합과 완료 후 재시작을 승인했다. 앞 절의 미배포 표시는 최초 검증 시점이다. 최신 원격을 다시 확인했으며 API dev의 기존 9.1.17 변경 두 건을 보존해 Solver 변경 버전을 9.1.18로 조정한다. FE는 1.14.0이다. 각 작업 브랜치를 dev에 PR로 반영하고 실제 개발 배포를 확인한 뒤 dev → main으로 승격한다. Lab은 검증된 변경만 운영 작업 트리에 적용하고 기존 작업·계산을 보존하며 표준 시작 스크립트로 재기동한다. 실제 PR·배포·재시작 결과는 후속 운영 증빙으로 기록한다.
