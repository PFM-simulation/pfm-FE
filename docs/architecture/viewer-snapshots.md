# 이름 있는 결과 보기와 카메라 복원

2026-11-24: PC·모바일 결과 도구 모음에서 `저장한 보기` 버튼을 제거했다. 아래 이름 있는 보기 흐름은 보존된 dialog·hook·API 계약이며 현재 결과 화면에는 진입점이 없다. 기존 저장 데이터와 마지막 `작업 저장`·카메라 복원은 유지한다. [현재 도구 모음](viewer-toolbar-controls.md).

`작업 저장`은 기존 계정당 마지막 작업 하나를 유지한다. 여기에 현재 VTK 카메라의 위치·초점·위쪽 벡터, 평행/원근 투영, 평행 확대 배율, 시야각, clipping range, 2D 잠금 상태와 XY/XZ/YZ 평면을 함께 저장한다. 카메라가 없는 이전 저장은 기존 동작으로 열린다. 저장한 원본과 실제 렌더된 원본의 hash·결과·필드·출력 label·물리 시간·association·component가 모두 일치한 뒤에만 분석 입력, ROI와 카메라를 적용한다. 카메라 값은 유한 수, 유효한 방향과 투영 범위를 검증한다. 잠긴 카메라의 저장 평면은 다음 렌더에서도 유지하고, 명시적인 카메라 초기화나 다른 결과 선택 시 기본 평면으로 되돌린다. optional camera 필드의 null은 생략과 동일하게 처리한다.

보존된 `저장한 보기` 모듈은 계정당 최대 20개로 관리하는 별도 목록과 반응형 대화상자를 구현한다. 이름을 입력하여 새 보기를 저장하고, 기존 보기를 열거나 현재 화면으로 갱신·삭제한다. 목록 새로고침은 metadata만 조회한다. 명시적인 열기는 서버에서 권한과 원본 유효성을 다시 확인한 후 기존 세션/결과 복원 흐름으로 이동한다. stale/unavailable이면 현재 화면을 유지하며 서버 메시지를 표시한다. 새 보기 저장·갱신·삭제는 마지막 작업 저장을 덮어쓰지 않는다. 이름은 100자 이하, 최대 수량은 서버가 최종 검증한다.

## 책임과 계약

- `lib/api/workbenchState.ts`: 인증된 apiClient를 통한 DTO/adapter. `ViewerWorkspaceSelection.camera`는 optional/null이다. `ViewerCameraState`와 이름 있는 snapshot metadata를 구분한다.
- `useViewerSnapshots`: lazy list, 명시 create/update/delete/open, account epoch 및 AbortController 응답 폐기, CAS revision 충돌 표시. 목록에는 source/분석 내용이 들어가지 않는다. 인증 변경·닫기 시 메모리에서 목록과 입력을 지운다.
- `useViewerWorkspace`: 현재 세션/실험에서 저장 selection을 만들고, 마지막 작업 및 이름 있는 보기의 복원을 같은 준비 상태와 원본 검증으로 연결한다. 복원 요청 key가 바뀌면 이전 open promise의 늦은 성공·실패가 새 보기를 변경하지 못한다.
- `ViewerSnapshotsDialog`: 입력과 버튼 상태만 담당한다. HTTP·계정 식별·원본 접근 로직을 직접 갖지 않는다.
- `viewerCameraState`: vtk 객체에 대한 좁은 capture/apply port. `VtkResultViewer`는 완료 프레임을 검증한 이후 적용하고 렌더한다.

서버 경로는 `/api/v1/workbench-states/viewer/snapshots`이다. GET은 `{items:[{snapshotId,name,revision,updatedAt}]}`이고 POST는 `{name,selection}`로 생성한다. UUID별 GET은 유효성 검사를 포함한 `{schemaVersion,snapshotId,name,revision,updatedAt,status,selection,message}`를 반환한다. PUT은 `{name,selection,expectedRevision}`, DELETE는 `?expectedRevision=N`을 사용한다. 409 충돌은 자동 덮어쓰기나 자동 재시도를 하지 않으며 목록을 다시 읽고 사용자 동작으로 재시도한다. 소유권 없는 ID는 404다. 마지막 작업 저장 경로와 schema version은 그대로 유지한다.

복원은 파라미터 수정·실험 실행을 요청하지 않는다. 브라우저 localStorage에 저장 데이터, 토큰 또는 분석 내용을 새로 기록하지 않는다. 저장 후 재계산할 도구 입력만 보관하며 분석 결과/방문 이력은 서버 원본에서 다시 계산한다. 다중 pane 전체·임의 로컬 파일 자체·legacy profile/색상 범위는 이 저장 계약에 포함하지 않는다.

## 검증 범위

실제 vtk Camera 객체의 평행·원근 투영, 회전, 확대, 시야각, clipping range 왕복 및 비정상 벡터/범위 거부를 테스트한다. hook/API 테스트는 마지막 작업과 별도 snapshot revision, stale 원본 거부, 인증 변경 후 늦은 list/open/save 응답 폐기, 명시 metadata 새로고침, 반응형 대화상자의 인증 경계와 최신 revision으로 갱신·삭제를 확인한다. 실제 공개 FE에서 제공되는 시점은 PR 승인·배포 이후다.

2026-10-20에는 로컬 production FE를 실제 dev API 3.4.0에 연결해 PC 1440×1000과 모바일 390×844에서 검증했다. PC에서 확대 후 이름 있는 보기를 저장하고, 카메라 초기화(평행 scale 1.02) 후 다시 열었을 때 저장한 전체 카메라 DTO(scale 0.9272727272727272)가 일치했다. 모바일 재로그인·새로고침 후에도 같은 카메라를 복원했고, 별도 보기 생성·revision 갱신·삭제·다시 조회를 확인했다. 두 화면에서 가로 넘침이 없었으며 실험 실행 요청은 발생하지 않았다.
