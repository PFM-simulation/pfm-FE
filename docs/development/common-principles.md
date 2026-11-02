# 공통 원칙 검토와 릴리스

사용자의 명시 지시, `policies/common_principles.json`, `.codex` 전역 규칙, 기능 명세 순서로 적용한다. 공통 manifest와 lock은 API 저장소에서 사용하는 공통 원칙 1.0.0과 바이트 단위로 같다. 사실·권한·보안 경계를 표현 편의로 바꾸지 않는다.

## 태스크별 절차

1. `.codex/codex_start_prompt.txt`, `VERSION_RELEASE_RULES.md`, 공통 manifest/lock과 관련 규칙을 읽는다.
2. 아래 `init`으로 새 검토표를 만든다. CP01~CP08의 적용 이유·충돌 여부를 구현 전에 기록한다. 과거 검토표를 복제하거나 미검증 작업을 완료로 표시하지 않는다.
3. 영향 범위에 맞게 정상·실패·부분 성공·문맥 재사용을 검증하고 결과를 `docs/`에 남긴다.
4. 검토 근거를 완성한 뒤 `seal`과 `check`를 수행한다. 검토 후 소스가 바뀌면 현재 태스크 근거와 해시를 다시 확인한다.
5. 커밋·푸시·PR·병합 전에 버전 검사도 통과한다. 보호 규칙과 실패한 검사를 우회하지 않는다.

```sh
python scripts/check_common_principles.py init --root . --task-id <task-id> --base origin/main --allowed-path '<changed-path>'
python scripts/check_common_principles.py seal --root . --assessment policies/assessments/<task-id>.json
python scripts/check_common_principles.py check --root . --base origin/main
python scripts/check_version.py --base HEAD --staged
python scripts/check_version.py --base origin/dev
```

CP01은 사실·수치·처리 상태, CP02는 사용자 의도·권한, CP03은 결과·다음 행동, CP04는 지원되는 자동 처리, CP05는 문맥·승인 재사용, CP06은 가독성, CP07은 정보 수준, CP08은 책임 경계를 검토한다. 예외는 원칙 ID, 충돌·대안·영향·검증·승인과 종료 조건을 기록해야 하며 기록 자체가 실행 권한을 주지 않는다. CP01·CP02·CP05는 예외를 허용하지 않는다.

공유 검사기와 테스트는 공통 개발 도구로 원본을 유지한다. 텍스트 파일의 줄바꿈은 `.gitattributes`의 LF 기준을 사용해 작업 파일과 Git blob의 검토 해시를 일치시킨다. 기존 계산 데이터 TXT의 binary 속성은 유지한다. FE 런타임에서 과학 수치를 재해석하거나 API의 인증·권한 검사를 대체하지 않는다. UI는 기존 feature state와 API adapter를 사용하며, 검사기는 개발 경계에서만 실행한다. 검토표의 해시 검사만으로 화면 동작이나 과학적 정확성이 증명되지는 않는다.

현재 FE는 GitHub Actions의 main 알림 workflow를 유지한다. 이 문서와 검사기를 추가하는 것만으로 원격 필수 검사나 branch protection이 설정되지는 않는다.
