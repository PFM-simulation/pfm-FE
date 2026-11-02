# 버전 및 릴리스 필수 규칙

- 저장소 루트 `ver.txt`를 릴리스 버전의 단일 원본으로 Git 추적한다. ignore하지 않는다.
- 최초 도입 버전은 기존 패키지 버전과 같은 `0.1.0`이다. 이후 호환되는 UI 오류 수정·문서·설정·테스트 변경은 PATCH, 기능 추가는 MINOR, 비호환 공개 계약 변경은 MAJOR를 올린다. 사용자의 명시 버전을 우선한다.
- `MAJOR.MINOR.PATCH` 숫자 세 자리만 기록한다. 접두사, 설명, 선행 0, 접미사는 금지한다.
- 커밋 전에 변경과 `ver.txt`를 stage하고 `python scripts/check_version.py --base HEAD --staged`를 통과한다. 버전 파일이 커밋에 포함되는지도 확인한다.
- 푸시·PR 생성 전에 대상 브랜치를 fetch하고 `python scripts/check_version.py --base origin/<target>`을 통과한다. `git show HEAD:ver.txt`와 작업 파일이 같아야 한다.
- PR 병합 전에 실제 head/base, 원격 head의 `ver.txt`, 검사 결과와 보호 규칙을 확인한다. 실패한 검사나 보호 규칙을 우회하지 않는다.
- 같은 변경의 재푸시, 내용이 추가되지 않는 브랜치 동기화, 승인된 dev → main 승격은 버전을 다시 올리지 않는다. 기존 갱신 포함 여부와 대상 대비 증가를 검증한다.
- 공통 원칙 검토표의 init·seal·check와 기능 검증을 함께 수행한다. 실제 버전·커밋·푸시·PR·병합·배포 상태를 구분해 보고한다.
- `ver.txt`는 현재 릴리스 기록이다. 이번 도입은 공개 조회 endpoint나 배포 플랫폼 설정을 추가하지 않는다.
