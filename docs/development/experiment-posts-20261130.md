# 실험 자동 저장 종료와 수동 게시판 전환 — FE

## 요청과 범위

- 작업 유형: API/서비스 로직 수정, FE UI 리팩토링, 스키마 보강 및 문서화.
- 최신 요청 “전체 다 필요 없을듯.... 저장 기능 빼버리고 그냥 피드백 게시판처럼 만들어놔”가 이전 전체 결과 NAS 보관 요구를 대체한다.
- 기존 승인: 전체 로그인 사용자 공동 게시판, 시뮬레이션 탭 피드백 우측, PC·모바일 모달, dev 우선 반영.
- 제목/내용/선택 첨부/댓글/이슈 상태를 피드백 기능으로 제공하되 boardKind로 목록·권한을 분리한다.
- 자동 NAS 저장 UI·접수·재시도·worker 실행을 종료한다. 이전 개인 작업 저장 및 명명 뷰어 snapshot은 유지한다.
- 기존 완료 NAS 자료·실험 원본·DB 이력은 삭제하지 않는다. 구 read/download 계약은 API에서 보존한다.
- 정책 예외 없음. 사용자의 새 요청이 이전 기능 요구를 변경한 근거다.

## 버전 및 소스

- 버전: 1.0.0. 사용자가 요청한 공개 자동 저장 기능 제거이므로 MAJOR.
- branch: feat/experiment-posts-20261130, base origin/dev e307d61ca35877e633979122b5e00b86fc9afa82.
- 실제 feature commit은 PR head와 최종 보고에 기록한다.
- 상세 계약: [수동 실험 게시판](../api/experiment-posts.md).

## 실제 로컬 검증

Vitest 4 files, 46 tests 통과. 일반 사용자 실험 진입과 연구자 피드백 gate, 종류별 캐시, 구 API의 분류 누락, 표준 필드·수동 글쓰기, 공유 모달·댓글 회귀를 검증했다. 브라우저 320/390/844x390/1440px에서 글/선택 PNG/댓글 등록, viewport, 모달 닫기/포커스, URL/입력 보존 통과. TypeScript 통과. 변경 파일 lint 오류 없음; Simulation2Page의 기존 useCallback 경고 4건은 범위 밖이다.

브랜치 흐름 스크립트 9 tests 및 dev 대상 virtual merge 검사 통과. CP01~CP08은 이번 태스크의 새 init 검토표에 기록하며 seal/check와 버전 검사는 커밋 전에 수행한다. 임시 MySQL에는 테스트 전용 고유 DB만 만들었으며 운영 DB/NAS/실행에 접근하지 않았다. 테스트 fixture는 테스트마다 삭제한 DB의 공용 connection pool을 재사용하지 않도록 독립 실제 연결을 사용했다.

## 개발 환경 반영과 검증 경계

- 환경: development. 새 자격증명/설정 변경 없음. API는 기존 개발 DB, FE는 기존 개발 API routing을 사용한다.
- 구성 identity: 저장소의 기존 dev compose 및 FE 환경. 인증 정보는 기록하지 않는다.
- upstream: API 7.0.0 / FE 1.0.0이 한 기능 세트다. Lab/LLM 변경이나 새 시뮬레이션 실행은 없다.
- source commit, 실제 image digest, 현재/rollback image: dev 배포 관측 전에는 미확인. 브랜치/컨테이너 health를 기능 검증으로 간주하지 않는다.
- 배포 순서: API → FE. 모든 구 API 프로세스 교체와 새 API 초기화를 확인해야 NAS 자동 작업 종료가 적용된다.
- API 초기화는 queued/saving을 failed로 종료하고 lease를 해제한다. 구 worker의 progress/renew/finish는 상태 조건으로 차단된다. 구 버전은 신규 접수를 재개할 수 있으므로 자동 저장 기능이 다시 켜지는 이미지 롤백을 일반 복구로 사용하지 않는다.
- 진행 중이던 job 716e07c7-0799-443f-9420-0d2aad21d086의 실제 원격 중단은 별도 확인이 필요하다. 이전 SSH 인증 실패 후 사용자에게 중단 프롬프트를 전달했으며 실행 결과를 받지 않았다.
- main 승격과 사용자 개발 환경 기능 검증은 아직 수행하지 않았다.

