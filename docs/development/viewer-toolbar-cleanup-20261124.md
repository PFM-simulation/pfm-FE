# 뷰어 도구 모음 정리 — 2026-11-24

사용자는 UI 끄기 임시 숨김, 뷰어 설정·결과 보관·문헌 이미지 비교·저장한 보기 버튼 제거, 1분할 폭 축소를 요청하고 PC·모바일 적용을 확인했다. 기존 dev·main 반영 승인에 따라 최신 dev `b8372110`에서 분기한다. 버전은 0.16.4다.

## 변경 범위

- UI 끄기 버튼·단축키 실행·설정 행을 공통 임시 제공 여부로 숨긴다. 유효 뷰어 UI는 계속 표시하며 기존 단축키 저장값을 유지한다.
- 뷰어 설정·결과 보관·저장한 보기의 도구 모음 진입점과 미사용 연결을 제거한다. 문헌 이미지 비교는 기존 dev의 제거 상태를 확인한다.
- 튜토리얼과 도움말은 기존 워크벤치 설정의 시각화 항목으로 안내한다.
- 분할 선택 폭을 124px에서 96px로 축소한다. 터치 높이와 기존 모바일 단일 화면 정책은 유지한다.
- 저장 데이터·API·렌더링 설정과 작업 저장·아카이브 복원은 유지한다. 상세: [도구 모음 명세](../architecture/viewer-toolbar-controls.md).

## 검증·배포

- TypeScript noEmit 검사 통과. 변경 TS/TSX의 ESLint 오류 0개이며 `Simulation2Page`의 기존 hook dependency 경고 4개는 변경 전 dev에서도 동일하다.
- WorkbenchShortcuts·UIPreferences·UIPreferenceAudit·ViewerSnapshots·VisualizationWorkbenchView·ResultArchiveIndependent 기존 테스트 114개 통과. 단축키 설정 테스트는 일시 숨김으로 14개 행만 표시하고 기존 viewerUi 할당은 보존하는 요구에 맞췄다.
- 브랜치 흐름 테스트 9개 통과. 공용 도구 모음 연결을 확인해 PC·모바일에 동일하게 적용하며 모바일 분할 숨김 정책은 유지한다.
- 추가로 실행한 `ResultArchiveRouting`의 크기 제한 테스트 1개는 실패한다. 기존 128MiB 상한 기대값과 현재 `Number.MAX_SAFE_INTEGER` 설정이 충돌하며 변경 전 dev `b8372110`에서도 동일하게 재현했다. 이번 변경은 업로드 설정을 수정하지 않는다.
- 실제 배포 화면 검증은 브라우저 연결 도구를 사용할 수 없어 아직 수행하지 않았다. dev 배포 기능 확인 후 기존 dev→main 승격 PR #565에 누적 반영한다. 배포 성공과 기능 검증은 구분한다.
