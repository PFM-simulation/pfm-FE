# 드래그 중 화면 갱신과 최대 3배속

사용자는 드래그 중 그림이 따라오는 동작과 커스텀 배속 최대 3배를 요청했다. 기존의 초당 타임스텝 수 직접 입력이 이미 속도 조절 기능이었다. 별도 기능을 추가하지 않고 기존 입력을 배속 단위로 표현한다. UI 경계·상태 작업으로 GLOBAL/ARCHITECTURE/SERVICE_LAYER/VERSION_RELEASE/DOCUMENT 및 공통 원칙을 적용한다. 앞서 승인된 마우스·모바일 범위와 dev 검증 후 main 배포 흐름을 유지한다.

## 동작

- `useVtkSliderScrub.ts`: 첫 이동은 즉시 선택하고 이어지는 이동은 100ms 간격으로 가장 최근 위치만 선택한다. 기다리는 값은 하나이며 오래된 위치를 큐에 쌓지 않는다. 손을 놓거나 pointer capture가 끝나면 마지막 위치를 즉시 적용하고 예약된 callback을 취소한다. Pointer cancel은 대기 중인 이동만 버리고 이미 보여준 preview 위치를 유지한다. 키보드는 즉시 적용하고 unmount 시 예약을 취소한다. 일반 timestep/물리 시간/player slider가 같은 hook을 사용한다.
- `vtkPlayback.ts`, `VtkPlaybackDialog.tsx`, `LanguageProvider.tsx`: 기존 기본값 초당 2개를 1배로 표시한다. 0.1~3배의 소수 입력을 허용하며 3배의 목표는 초당 6개다. 잘못된 값·빈 값은 적용하지 않으며 blur에서 마지막 유효값으로 복원한다. 한국어·영어 label과 범위 안내를 연결한다. 기본 속도와 과학적 데이터·물리 시간·frame 순서는 바꾸지 않는다.
- 화면 선택 이후 다운로드의 현재 요청 우선순위, 오래된 Worker 결과 폐기, 준비된 모델 캐시는 기존 경로를 재사용한다. 이 변경은 서버 API나 데이터 형식을 바꾸지 않는다.

## 검증 및 한계

관련 Vitest 23개(4파일), TypeScript noEmit, 변경 production 파일 ESLint, diff 및 branch-flow 9개 검사를 통과했다. 로컬 Chromium 1000px 마우스에서 release 전 선택 7회/release 1회, 390px 터치에서 release 전 2회/release 1회를 관측했고 End 실제 마지막 label 이동을 확인했다. 이는 선택 동작 검증이며 실제 배포 VTK 화면 검증은 PR에 별도 기록한다. 100ms는 선택 갱신 빈도이며 10 FPS 보장이 아니다. 준비된 데이터는 재사용하지만 첫 다운로드·모델 계산·GPU 그리기 지연은 남는다. 빠른 cold scrub에서는 준비 작업이 최신 선택으로 교체되어 손을 멈출 때까지 완전한 화면이 나오지 않을 수 있다. 실제 사용자 실험에서 ParaView와 같은 성능이라고 주장하지 않는다. 실험별 다운로드·모델·GPU의 시간을 측정해야 체감 속도 향상을 판단할 수 있다.

릴리스 버전 0.16.9. 소스 변경은 기존 속도 표시·제한 및 드래그 동작 교정이며 공개 API 추가는 없다. 실제 배포 식별자와 결과는 릴리스 PR에 기록한다.
