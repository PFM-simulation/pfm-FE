# 1D 프로파일 시작점 마름모 제거

PC와 모바일의 1D 프로파일에서 시작점을 확정하면 생성되던 흰색 마름모 actor를 제거한다. `VtkResultViewer`의 시작점 전용 PolyData, mapper, actor와 field 전환·scene 종료 시의 정리 경로를 함께 없앴다. 시작점·끝점 선택, preview·확정 선분, 끝점 방향 화살표, 샘플·그래프·CSV 계산은 그대로 사용한다.

## 확인

- `tests/vtkFieldTransition.test.tsx`: field 변경 시 프로파일 선분 제거 통과.
- TypeScript `--noEmit --incremental false`, 변경 파일 ESLint, `git diff --check` 통과.
- 기존 `tests/browser/line-profile-shortcut.cjs`는 이 분리된 작업 트리에서 esbuild가 상위 디렉터리 접근을 거부해 실행되지 않았다. PC·모바일 실제 화면 검증은 아직 완료되지 않았다.

API, 저장 데이터, 분석 계산 계약은 변경하지 않는다.
