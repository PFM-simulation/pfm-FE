# 타임스텝 드래그·재생 지연 개선

## 범위와 상태

작업 유형은 UI 경계 및 비동기 상태 처리 개선이다. GLOBAL_RULES, ARCHITECTURE_RULES, SERVICE_LAYER_RULES, VERSION_RELEASE_RULES, DOCUMENT_RULE와 공통 원칙을 적용했다. 사용자가 마우스·모바일 터치 적용 및 재생 지연 개선을 승인했다.

작업 트리는 `.worktrees/vtk-scrubbing-20261124/fe`, branch는 `fix/vtk-timestep-scrubbing-20261124`다. 최초 기준 `22ca87ef`에서 작업을 시작했고 동시 추가된 방향키·작은 로딩 문구 수정을 보존하기 위해 `6e434f278ed15f512d82487233dd27dde359e97c`까지 fast-forward한 뒤 작업 변경을 합쳤다. 구현 완료 시점에는 새 커밋·푸시·PR·배포를 수행하지 않았다. 구현 버전은 `0.16.8`이다.

## 동작

- `useVtkSliderScrub.ts`, `VtkTimestepTimeline.tsx`: 마우스·터치 드래그는 thumb draft만 움직이고 release에서 최종 시점을 한 번 선택한다. 취소는 원래 값으로 돌아간다. 키보드/Home/End와 새 dev의 실제 label 단위 방향키 이동을 보존한다. Mobile toolbar에는 timestep slider를 제공하고 물리 시간 전체 catalog 조회는 기존 desktop 범위를 유지한다.
- `vtkModelPreparation.ts`, `vtkModel.worker.ts`, `vtkRectilinearPointCloud.ts`: 기존 배열 계산을 Worker에서 실행한다. Worker XML DOM은 이미 설치된 xmlbuilder2를 사용하며 태그 조회만 두 DOM에서 공유한다. 모델 typed array는 복사 대신 transfer한다. source 객체 identity와 point budget을 함께 대조하며 최대 32개·추정 128 MiB LRU를 유지한다. 현재 선택은 배경 모델 작업보다 우선하며 폐기된 결과는 화면에 적용하지 않는다.
- `useVtkPlaybackBuffer.ts`, `VtkPlaybackDialog.tsx`: 현재와 다음 7개 frame을 순차 선행 준비한다. 모든 source의 모델까지 준비해야 ready이며 player와 viewer가 같은 모델 준비 객체를 사용한다. 재생 간격은 이전 render 완료부터 계산하고 준비 대기 뒤 전체 간격을 다시 더하지 않는다. 재생 timeline에도 동일한 drag commit을 적용한다.
- `VtkResultViewer.tsx`, `VtkTimestepLoadingOverlay.tsx`: 모델 준비 중 정상 장면을 보존한다. 완료 시 활성 선택/scene을 확인한 뒤 PolyData를 연결하고 실제 render 성공만 rendered timestep으로 기록한다. 재생 중 동일 topology와 빈 profile actor의 중복 render를 줄였다. 새 dev의 작은 문구·스피너 없는 표시를 유지하고 정상 frame이 있을 때 150ms 미만의 대기 표시는 생략한다.

## 검증

- Vitest 관련 8개 파일, **76개 테스트 통과**: 입력 commit·취소·keyboard, Worker 중복 제거/선점/종료/오류 재시도, rolling buffer와 stale completion, point/cell·ghost·time metadata 및 binary/base64 XML의 두 DOM 동등성.
- TypeScript `tsc --noEmit --incremental false` 통과, 변경 production 파일 ESLint 오류·경고 없음, `git diff --check` 통과.
- 실제 Chromium: 1000px mouse와 390px touch의 중간 commit 0회/release 1회, End 실제 마지막 label 이동 통과.
- 실제 50-piece 샘플, 원본 524,500점/렌더 138,050점의 좌표·scalar arrays·grid indices·surface cells·bounds·range·physical time 동등성 확인. 아래 측정은 이미 메모리에 있는 원본에 대한 parser/model 준비만 포함하며 HTTP·IndexedDB·React·GPU 시간은 제외한다. cache hit의 0ms는 timer 해상도 이하라는 뜻이다.

```json
[
  {
    "width": 1000,
    "input": "mouse",
    "intermediateCommits": 0,
    "releaseCommits": 1,
    "keyboardEnd": 1000
  },
  {
    "synchronousMs": 508.19999980926514,
    "workerMs": 481.1000003814697,
    "cacheHitMs": 0,
    "heartbeats": 48,
    "maxHeartbeatGapMs": 10.599999904632568,
    "arraysEqual": true,
    "sameModelOnRepeat": true,
    "pointCount": 138050,
    "sourcePointCount": 524500,
    "metadataEqual": true
  },
  {
    "width": 390,
    "input": "touch",
    "intermediateCommits": 0,
    "releaseCommits": 1,
    "keyboardEnd": 1000
  }
]
```

- 실제 VTK/WebGL player 로컬 fixture에서 `0 → 10 → 20 → 30`, 처음부터 재생, 추가 source 요청 0회, page error 0개 확인. GPU는 Chromium SwiftShader 소프트웨어 렌더러다. 아래 frame 시각은 페이지 시작 후 ms이며 실제 사용자 GPU FPS의 근거가 아니다. 해당 integration 검증 뒤 추가 dev 변경은 keyboard 연결 및 작은 상태 문구 통합이며 통합 후 타입/회귀 테스트와 실제 입력/Worker 검증을 다시 통과했다.

```json
{
  "firstPass": {
    "frames": [
      {
        "value": "0",
        "at": 2672.9000000953674
      },
      {
        "value": "10",
        "at": 3821.2999997138977
      },
      {
        "value": "20",
        "at": 4891.5
      },
      {
        "value": "30",
        "at": 5862.5
      }
    ],
    "requests": [
      0,
      10,
      20,
      30
    ]
  },
  "secondPass": [
    {
      "value": "0",
      "at": 7029.299999713898
    },
    {
      "value": "10",
      "at": 8052.5
    },
    {
      "value": "20",
      "at": 9010.900000095367
    },
    {
      "value": "30",
      "at": 9909.699999809265
    }
  ],
  "repeatedNetworkRequests": 0,
  "pageErrors": []
}
```

브라우저 재현은 `tests/browser/vtk-scrubbing.cjs`, `tests/browser/vtk-playback-preparation.cjs`를 사용한다. `CHROME_PATH`와 `VTK_BENCHMARK_FRAME`에 로컬 Chrome 실행 파일 및 기존 content DTO JSON 경로를 제공한다. 원본 샘플은 저장소에 복제하지 않는다. 외부 인증키나 운영 API 없이 local fixture와 mock data source만 사용한다.

## 한계와 우려

처음 방문하는 frame의 다운로드와 계산 시간 자체는 남는다. 준비 속도가 지정 재생 속도보다 느리면 현재 정상 frame에서 기다리며, 과학적 frame을 임의로 건너뛰거나 수치를 보간하지 않는다. GPU 업로드·render와 custom-field 합성, cached-global 분석 계산은 main thread에 남는다. Worker 미지원 browser는 기존 동기 parser로 fallback한다.

128 MiB는 보유 XML·typed arrays·좌표축 추정치의 캐시 한도다. Worker 작업 중 복제본·임시 배열, JS 객체 및 GPU 메모리까지 포함하는 process peak 보장은 아니다. 큰 frame/긴 시퀀스는 cache eviction 후 다시 준비될 수 있다. 이 변경은 단일 HTTP batch endpoint나 서버 데이터 형식 변경을 포함하지 않는다. 실제 운영 배포·사용자 기기 성능 확인은 아직 하지 않았다.

## 게시 승인과 순서

2026-11-24 사용자가 커밋·푸시 및 dev 배포 검증 후 main 반영을 승인했다. 이 명시 승인은 이전 커밋·푸시 금지보다 우선하며 마우스·모바일 범위 승인을 재사용한다. 최신 원격 dev 및 main을 확인하고 기존 방향키·작은 로딩 문구 변경을 보존한다. youngwooke 계정으로 기능 PR → dev 배포 기능 검증 → 실제 dev에서 main 승격 PR 순서로 진행한다. GitHub 보호 규칙 API는 private 저장소 플랜 제한으로 HTTP 403을 반환했다. 보호 규칙을 우회하는 옵션을 사용하지 않으며 PR 검사 결과와 배포 상태를 별도로 확인한다. 실제 SHA·배포 URL·검증·롤백 기준은 해당 PR 기록으로 남긴다. 운영 API·Lab 배포, 실험 생성·중단, 비밀값 변경은 이번 FE 릴리스 범위가 아니다.
