# Frontend QA Checklist: Labserver Trame/ParaView Upgrade

## 1. 기존 흐름 회귀

- [ ] simulation 생성/상태 조회 화면이 기존과 동일하게 동작한다.
- [ ] simulation status의 `trame_session_id`가 있으면 viewer를 바로 열 수 있다.
- [ ] `trame_session_id`가 없으면 세션 생성 후 viewer를 연다.
- [ ] PVTR 출력이 없는 simulation에서 세션 생성 400을 "시각화 파일 없음"으로 표시한다.

## 2. Viewer 모드

- [ ] PNG viewer iframe이 `/api/v1/trame/viewer/{session_id}`로 열린다.
- [ ] Interactive viewer iframe이 `/api/v1/trame/viewer/{session_id}?mode=trame`로 열린다.
- [ ] Interactive viewer 503 시 PNG viewer로 fallback한다.
- [ ] 프론트 코드에서 `/api/v1/trame-sessions/{session_id}`를 직접 호출하지 않는다.
- [ ] 프론트 코드에서 세션별 trame app loopback port를 직접 구성하지 않는다.

## 3. 고급 시각화 제어

- [ ] camera preset `xy`, `front`, `default`, `top`, `xz`, `yz`, `iso`가 적용된다.
- [ ] representation `surface`, `surface_with_edges`, `wireframe`, `points`가 적용된다.
- [ ] `volume` 실패 400이 surface fallback 안내로 처리된다.
- [ ] opacity `0.0~1.0` slider가 view-state와 동기화된다.
- [ ] scalar range mode `global`, `current_timestep`, `custom`이 적용된다.
- [ ] custom scalar range에서 `min >= max`는 사용자 입력 오류로 표시된다.
- [ ] custom scalar range의 빈 문자열/공백 입력은 `0`으로 변환되지 않고 사용자 입력 오류로 표시된다.
- [ ] log scale 요청 시 range min <= 0이면 400을 사용자 입력 오류로 표시한다.
- [ ] `log_scale=true`, `effective_log_scale=false` 상태가 UI에 구분되어 표시된다.
- [ ] timestep first/previous/next/last/set 이동 후 view-state가 갱신된다.
- [ ] `transparent=true` screenshot/latest 결과가 정상 표시된다.

## 4. Export Job

- [ ] VTK screenshot export 생성, polling, 다운로드가 가능하다.
- [ ] export 다운로드 파일명은 단일 파일이면 서버가 준 파일명을 사용하고, 번들 다운로드면 적절한 확장자(`.png` 또는 `.zip`)를 포함한다.
- [ ] VTK animation `png_sequence` export 생성, polling, 다운로드가 가능하다.
- [ ] VTK animation `ogv` export 생성, polling, 다운로드가 가능하다.
- [ ] ParaView data export `csv`, `vtr`, `vtk`, `pvd` 선택 UI가 있다.
- [ ] ParaView scene export `svg`, `pdf`, `x3d`, `vrml`, `gltf`, `vtkjs` 선택 UI가 있다.
- [ ] state save/load는 `pvsm`만 노출한다.
- [ ] extractor는 `image`, `data`만 노출한다.
- [ ] status `queued`, `running`, `completed`, `failed`, `cancelled`, `expired`가 구분 표시된다.
- [ ] `progress`, `planned_frames`, `partial`, `files`, `error`가 표시된다.
- [ ] `environment.renderer`, `environment.backend`, `environment.paraview_version`가 있으면 표시된다.
- [ ] running/queued job 취소 버튼이 동작한다.
- [ ] completed job은 전체 다운로드 링크를 제공한다.
- [ ] 개별 artifact 다운로드가 필요한 화면에서는 `relative_path`를 encode해 호출한다.

## 5. Composite Image

- [ ] panel field, timestep, colormap, representation을 입력할 수 있다.
- [ ] panel representation 선택지는 `surface`, `surface_with_edges`, `wireframe`, `points`만 제공한다.
- [ ] `columns`, `width`, `height`, `transparent` 입력이 가능하다.
- [ ] `columns`, `width`, `height`가 빈 값, 음수, 0, 소수이면 서버 요청 전에 사용자 입력 오류로 표시된다.
- [ ] composite 요청 성공 시 PNG preview 또는 다운로드가 가능하다.
- [ ] panel 수/해상도/field 오류 400을 사용자 입력 오류로 표시한다.
- [ ] cross-session panel을 쓰는 화면이면 panel별 `session_id`를 보낼 수 있다.

## 6. 비활성/오류 UX

- [ ] `PARAVIEW_ENABLED=false`에서 data/scene/state/extractor 503을 기능 비활성으로 표시한다.
- [ ] `PARAVIEW_STATE_ENABLED=false`에서 state 400을 state 기능 비활성으로 표시한다.
- [ ] `TRAME_INTERACTIVE_ENABLED=false` 또는 signing secret 미설정에서 interactive viewer 503을 fallback으로 처리한다.
- [ ] 404는 session/job 만료 또는 삭제로 표시한다.
- [ ] 422는 프론트 계약 버그로 로깅하고 일반 사용자 입력 오류로 표시하지 않는다.
- [ ] 502/504는 Gateway/trame proxy 일시 오류로 retry 안내한다.

## 7. 운영망 확인

- [ ] 운영 Gateway URL에서 PNG viewer iframe이 로딩된다.
- [ ] 운영 Gateway URL에서 interactive viewer iframe HTML이 로딩된다.
- [ ] 브라우저 DevTools Network에서 부모 페이지 fetch 요청에 `X-API-Key` 또는 bearer token이 노출되지 않는다.
- [ ] 브라우저 DevTools Network에서 `/trame-app/{session_id}/...` WebSocket upgrade가 성공한다.
- [ ] Cloudflare/ingress 경유 시 WebSocket close/retry가 반복되지 않는다.
- [ ] Vercel preview origin이 Gateway CORS allow-list에 포함된 경우에만 부모 페이지 fetch 기반 고급 패널이 통과한다.
