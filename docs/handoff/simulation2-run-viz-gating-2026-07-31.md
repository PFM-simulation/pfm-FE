# /simulation2 실행·시각화 게이팅 작업 인수인계 (2026-07-31)

> **[2026-08-06 계약 변경]** 이 문서의 simulation 복제 기반 재실행은 더 이상 현재 계약이 아니다. 저장된 canonical snapshot이 실행 가능하면 같은 `simulationId`에 여러 Job 이력을 순차적으로 만들 수 있지만 active Job은 최대 하나다. 현재 Job이 terminal이 된 뒤에만 다음 Job을 제출하며, 현재 규범은 `docs/architecture/flow.md`의 Sequential Job Submission Flow와 `docs/api/specification.md`를 따른다.

> **[2026-07-31 후속 세션에서 완료]** 아래 §5 TODO 는 커밋 `831460d` 에서 모두 처리해
> `박사님코드업데이트` 브랜치에 병합(`dd1809a`)했다. 이 문서는 당시 조사 기록으로 보존한다.
> 실제 구현 결과는 `docs/architecture/flow.md`(Finished Simulation Rerun Flow, Dynamic Manual
> Parameter Flow), `state.md`(Run/Save Gate State), `component.md`(Run/Save Gate Boundaries)를 본다.
> 최종 구현이 §3 합의안과 다른 지점 두 곳:
> 1. 저장 게이트는 `draft`/`ready` 계약으로만 판정하되, 아직 취소 가능한 job 이 있을 때만
>    변경이 있는 경우에 한해 "중단 후 저장" 경로를 남겼다. 변경 없는 저장 클릭이 실행 중 job
>    취소로 이어지는 것을 막기 위함이다.
> 2. `isManualParameterSessionLoaded` 는 우회 조건을 모두 제거한 결과 사용처가 없어져 state 자체를
>    삭제했다. 기본 탭 판정은 복원 시점 지역 변수로 처리한다.
> 3. 재실행 복제는 `sourceJobId` 를 기본 경로로 쓰지 않는다. 실제 dev 데이터의 모든 과거 job 이
>    `LATENT_HEAR_FACTOR` 등을 이유로 `409 HISTORICAL_INPUT_MAPPING_REQUIRED` 로 거부되어
>    (14/14 job 확인) 현재 파라미터 snapshot 을 새 시뮬레이션에 다시 저장하는 parameter replay 를
>    기본 경로로 삼고, canonical snapshot 이 없을 때만 `sourceJobId` 로 폴백한다.
> 또한 Run 버튼의 중복 `isEditing` 게이트(`ChatPanel`, `ChatContextPanel`,
> `ParametersWorkbenchView`)를 제거해 판정 권한을 `canStartSimulation` 하나로 통일했다.
> 완료 세션에서 파라미터를 편집하면 저장·실행이 모두 막히는 데드엔드가 있었기 때문이다.

> 다음 세션은 이 문서를 먼저 읽고 이어서 작업한다.
> 대상 앱: **PFM 시뮬레이션 앱(`/simulation2`)만**. 게시판 앱(`/cmsl*`)은 건드리지 않는다.
> 규칙 우선순위: 사용자 요청 → `.codex/ai_rule_developer/GLOBAL_RULES.md` → `MCP_USAGE_RULES.md` → 작업유형별 규칙 → `docs/` → `.codex/ref_docs`.

---

## 1. 사용자 원 요구사항 (3건)

1. **시각화 열기 버튼**은 첫 번째 타임스텝을 로딩한 뒤 활성화하고, 그 전까지는 비활성이 디폴트.
2. **수동 파라미터로만 실험했던 세션을 불러왔을 때**, 아무 조작 없이도 그대로 **저장·실행**이 가능해야 한다(저장/실행 버튼 비활성 해제).
3. **채팅 내역이 없고 파라미터 값이 입력돼 있는 세션**을 불러올 때 기본 탭을 채팅창이 아닌 **파라미터 탭**으로.

## 2. 브라우저 실측으로 확정한 현재 상태

검증 환경: `npm run dev` (localhost:3000), Playwright MCP, 계정 `dlchdaud04`, 백엔드 `https://v2-dev.cmsl-kookmin.com`.

| 요구사항 | 실측 결과 |
|---|---|
| ③ 파라미터 탭 기본 진입 | ✅ **이미 동작함**. 새 페이지 로드로 확인(`?session=ffd2d419-…`). 추가 작업 없음. |
| ② 조작 없이 Run | `status=ready` 세션(`teste`)은 ✅ 동작("Parameters are ready to run."). `status=completed` 세션은 ❌ Run 비활성. |
| ① 시각화 열기 게이팅 | ❌ **순환 조건으로 영구 비활성(회귀)**. |

### 2-1. 요구사항 ① 이 깨져 있던 이유 (핵심)

- `canOpenViz`가 `isFirstTimestepLoaded`를 요구했다.
- `isFirstTimestepLoaded`는 `VtkResultViewer`의 `onFirstTimestepLoaded` 콜백으로만 true가 된다.
- 그런데 `VtkResultViewer`는 `showVisualization === true`일 때만 마운트된다 → `ResultWorkspace.tsx:594`.
- 즉 "열어야 로드되고, 로드돼야 열 수 있는" 순환 → 버튼이 절대 활성되지 않음.

### 2-2. 요구사항 ② 의 백엔드 제약 (설계상 우회 불가)

`docs/api/specification.md` 기준:

- `PUT /api/v1/simulations/{id}/parameters` : **`draft`/`ready`에서만 저장 가능**(`:1714`). `queued`/`running`/`completed`/`failed`는 **409**(`:1849`).
- `POST /api/v1/simulations/{id}/jobs` : 부모 시뮬레이션이 **`ready`**여야 job 생성(`:2114`), 아니면 **409**(`:2129`).
- 따라서 **한 번 실행이 끝난(`completed`/`failed`) 시뮬레이션은 저장도 실행도 불가**. 기존 UI 안내문("Change and save parameters before starting another run")은 **실행 불가능한 안내**였다.
- 재실행의 정식 경로: `POST /api/v1/simulations`에 **`sourceJobId`**를 넘겨 과거 job 입력을 새 시뮬레이션으로 복제(`:1429`, `:1482`). 매핑 성공 시 새 시뮬레이션은 `status=ready`, `isExecutable=true`로 생성되고 **원본 job/시뮬레이션/Lab 작업은 변경되지 않는다**(`:1484`).
- 주의: 한 chat session에는 시뮬레이션 하나만 연결된다 → 복제 시 **`chatSessionId`를 넘기면 409**(`:1492`). 생략하면 백엔드가 빈 세션을 자동 생성한다(`:1476`).

### 2-3. 직전 세션(Codex)이 넣었던 회귀

- `setIsManualParameterSessionLoaded`가 선언만 있고 세팅되지 않던 상태였다가 뒤늦게 복원 경로(`Simulation2Page.tsx` 세션 restore 내부)에 추가됨.
- `hasUnsavedChanges={isEditing || isManualParameterSessionLoaded}` 로 인해 **`completed` 세션에서 Save 버튼이 활성**된다. 누르면 백엔드 409. 또한 "Unsaved changes" 배지가 거짓 표시된다. → **반드시 고쳐야 함**.

## 3. 사용자와 합의한 설계 결정 (확정)

1. **완료/실패 세션**: Run을 항상 활성으로 두고, 클릭 시 **`sourceJobId` 복제 → 새 시뮬레이션(ready) → 그대로 실행**. ("복제 후 자동 실행")
2. **시각화 열기**: **첫 타임스텝을 백그라운드 프리페치**해서 성공 시 버튼 활성. (요구사항 문자 그대로)
3. **Save 버튼**: `draft`/`ready`에서는 **변경이 없어도 항상 활성**(동일 값 no-op 재저장 허용). "Unsaved changes" 배지는 **실제 변경 여부(`isEditing`)만** 반영.

## 4. 이미 적용된 변경 (working tree, 커밋 안 됨)

### `components/pages/simulation/Simulation2Page.tsx`
- `lib/api/results` import 추가: `getResultFieldTimestepContent`, `listResultFieldTimesteps`, `listResultFieldTimestepLabels`.
- `isFirstTimestepLoaded: boolean` 상태를 **result 스코프**로 교체:
  - `const [firstTimestepReadyResultId, setFirstTimestepReadyResultId] = useState<string | null>(null)`
  - `const firstTimestepPrefetchedResultIdRef = useRef<string | null>(null)`
  - 이유: boolean이면 close/open 순서에 따라 stale해지고, 리셋 후 프리페치 재시도가 막혀 다시 영구 비활성이 된다.
- 리셋 지점(4곳)에서 ref+state 동시 초기화: `resetVisualizationViewState`, 세션 restore 시작부, 세션 cleanup, 세션 close.
- `openDirectVisualization` 진입부와 `closeCurrentVisualization` 내부의 기존 리셋은 **제거**(result 스코프라 불필요, 닫은 뒤 재활성 가능해야 함).
- 파생값: `const isFirstTimestepLoaded = !!workflow.visualizableResultId && firstTimestepReadyResultId === workflow.visualizableResultId;`
- **프리페치 useEffect 신규 추가** (`openVizButtonTitle` 직후):
  `getResult` → `getResultFieldCandidates`/`pickDefaultVisualizationField` → `listResultFieldTimesteps`(빈 배열이면 `listResultFieldTimestepLabels`) → 최소 timestep에 대해 `getResultFieldTimestepContent(..., { includePieces: false, priority: 'low', signal })` → 성공 시 `setFirstTimestepReadyResultId(resultId)`. 실패 시 ref를 풀어 재시도 가능하게 둔다. `showVisualization`이면 실행하지 않는다.
- `openVizButtonTitle`에 `available && !isFirstTimestepLoaded` → `simulation2.visualization.loadingFirstTimestep` 분기 추가(중첩 삼항 들여쓰기도 정리).
- `handleFirstTimestepLoaded`가 `workflow.visualizableResultId ?? workflow.resultId`를 저장하도록 변경.

### `components/providers/LanguageProvider.tsx`
- `simulation2.visualization.loadingFirstTimestep` 키 en/ko 추가.

> 현재 diffstat: `Simulation2Page.tsx +109/-14`, `LanguageProvider.tsx +2`.
> 이 세션 이전부터 미커밋 상태인 파일들(`VtkRequestCache.tsx`, `useVtkTimestepCache.ts`, `ResultWorkspace.tsx`, `ResultContextPanel.tsx`, `VtkResultViewer.tsx`, `lib/api/results.ts`, `docs/architecture/*`)도 함께 남아 있다. 또한 `.codex/ai_rule_developer/DOMAIN_MODEL_RULES.md`, `EXTERNAL_INTEGRATION_RULES.md`가 **삭제(D) 상태**다 — 의도된 삭제인지 사용자 확인 필요.

## 5. 남은 작업 (TODO)

### 5-1. Save 버튼 게이팅 (요구사항 ②, 결정 3)
- `components/pages/simulation/simulation2/ParameterPanel.tsx`
  - 현재: `disabled={isLoading || isSubmissionLocked || !hasUnsavedChanges || !hasTemplate}` (`:573`)
  - `canSave?: boolean` prop을 새로 받아 `!canSave`로 게이팅. `hasUnsavedChanges`는 **배지 표시 전용**으로만 남긴다(`:226`, `:233`, `:238`).
- `Simulation2Page.tsx`
  - `hasUnsavedChanges={isEditing}` 로 되돌린다(현재 `|| isManualParameterSessionLoaded` 제거).
  - `canSave={isParameterSaveAllowed}` 전달. 판정: `workflow.simulationId`가 없거나 `simulationStatus`가 `draft`/`ready`일 때 true. `completed`/`failed`/`queued`/`running`은 false.
  - `ParametersWorkbenchView`에 넘기는 `isEditing={isEditing && !isManualParameterSessionLoaded}` 같은 우회도 정리 대상.

### 5-2. 완료/실패 세션 재실행 = 복제 후 실행 (요구사항 ②, 결정 1)
- `canStartSimulation`에 재실행 경로를 추가한다. 현재는 `workflow.stage === 'draft'` 하드 조건이라 `completed`가 항상 막힌다.
  - 예: `const canRerunFinishedSimulation = !!workflow.simulationId && (workflow.simulationStatus === 'completed' || workflow.simulationStatus === 'failed') && hasCurrentCanonicalParameterContract && !isJobSubmissionUncertain;`
- `requestSimulationRun`(현재 동기, review 다이얼로그만 오픈)에서 재실행 경로면 **먼저 복제**한 뒤 review 다이얼로그를 연다.
  - `listSimulationJobs(simulationId, { sync: false })` → 최신 `completed` job 선택(없으면 최신 terminal job). `JobSummary`에는 `labJobId`가 없으므로 백엔드 검증에 맡기고 오류는 `normalizeApiError`로 노출.
  - `createSimulation({ title: sanitizeSimulationTitle(...), sourceJobId })` — **`chatSessionId`는 넘기지 않는다**(409 회피).
  - 반환된 `chatSessionId`/`simulationId`로 workflow state를 교체하고 `router.replace('/simulation2?session=<new>')`, `setSimulationListRefreshKey`/`setSessionListRefreshKey` 갱신.
  - 기존 `handleImportHistoricalExperiment`(`Simulation2Page.tsx` 내)가 거의 같은 일을 하므로 **공통 헬퍼로 추출해 재사용**할 것. 단 그 함수는 `chatSessionId`를 넘기고 있어 재실행 경로에서는 그대로 쓰면 안 된다.
  - 복제 후에는 `stage`가 `draft`가 되므로 기존 review→`confirmSimulationRun`→`submitJob` 경로를 그대로 탈 수 있다. `runReviewSnapshotRef`는 **복제 후 시뮬레이션 기준으로** 다시 잡아야 한다.
- `parameterRunBlockedReason`의 `runBlockedCompleted` 분기는 재실행이 가능해지면 도달하지 않게 되거나 문구를 바꿔야 한다. `workflow.stage === 'ready'` 분기는 `mapSimulationStageToWorkflowStage`가 `ready → draft`로 매핑하므로(`workflowMappers.ts:10`) **죽은 코드**다 — 정리 대상.
- 신규 i18n 키 필요(en/ko): 복제 진행 상태, 복제 실패 안내 등.

### 5-3. 테스트
- `components/pages/simulation/Simulation2Page.test.tsx`에 추가:
  - 결과 available 시 프리페치 성공 후 "Open visualization"이 활성되는지 / 프리페치 실패 시 비활성 유지.
  - `completed` 세션에서 Run 클릭 → `createSimulation`이 `sourceJobId`와 함께, `chatSessionId` 없이 호출되는지.
  - `completed` 세션에서 Save가 비활성인지, `ready` 세션에서 변경 없이도 Save가 활성인지.
- 기존 mock 목록에 `listResultFieldTimesteps`, `getResultFieldTimestepContent`, `listResultFieldTimestepLabels` 추가 필요(프리페치가 새로 호출한다). **기존 테스트가 이 mock 부재로 깨질 수 있으니 먼저 `npx vitest run components/pages/simulation/Simulation2Page.test.tsx`로 확인.**
- 실행: `npm run test:run` / 타입 확인: `npm run build`.

### 5-4. 문서 동기화 (규칙상 같은 작업 내에서 함께 수정)
- `docs/architecture/flow.md`: 시각화 열기 게이트(프리페치), 완료 세션 재실행 복제 흐름, 세션 복원 시 기본 탭 규칙.
- `docs/architecture/state.md`: `firstTimestepReadyResultId` 소유·수명.
- `docs/architecture/component.md`: 필요 시 ParameterPanel `canSave` prop 경계.

### 5-5. 브라우저 재검증 (CLAUDE.md 필수 워크플로우)
1. `npm run dev` 후 `http://localhost:3000/simulation2` → 로그인.
2. 세션 `ffd2d419-8ffb-4c69-a662-a4f88818cea2` (= 시뮬레이션 `0970a4fc`, **completed**): Parameters 탭 기본 진입, Save **비활성**, Run **활성**, Run 클릭 시 복제 후 실행.
3. `ready` 세션(예: `teste`, 시뮬레이션 `2200d0a8` / `al-si`, `ff0e5f0c`): 변경 없이 Save **활성**, Run **활성**.
4. 결과가 있는 세션에서 "Open visualization"이 프리페치 완료 후 활성 → 클릭해 뷰어 렌더 확인 → 닫은 뒤 다시 활성되는지.
5. `browser_console_messages`(에러 0), `browser_network_requests`(409/422 없음), 스크린샷 저장.

## 6. 검증에 유용한 실데이터 (계정 `dlchdaud04`)

- 시뮬레이션 41건: `draft` 26 / `completed` 8 / `ready` 5 / `failed` 1 / `running` 1.
- `0970a4fc-e671-4df0-8b14-4855404a9617` — "Manual PFM simulation", **completed** (세션 `ffd2d419-8ffb-4c69-a662-a4f88818cea2`).
- `ad475aa5-cef3-4802-ab51-7ddb07b6d17e` — "Manual PFM simulation", **ready**.
- `2200d0a8-99f5-43e7-aa22-0c92de0aa0c8` — "teste", **ready** (세션 `b80740d2-c846-4588-a44d-4d0142573528`).
- `ff0e5f0c-6ff9-456f-8c15-54e8f8f6461b` — "al-si", **ready**.
- `f2791c75-e8f7-4d92-a6d4-8b616d814059` — "Manual PFM simulation", **failed**.
- `7f43985a-4431-47b7-a000-49a8806a466d` — "LLMtest", **draft** (파라미터 미완성 → `input-preview` 409는 정상 동작).
- 브라우저에서 목록 조회 스니펫:
  ```js
  const token = sessionStorage.getItem('access_token');
  await fetch('https://v2-dev.cmsl-kookmin.com/api/v1/simulations?page=1&size=50',
    { headers: { Authorization: 'Bearer ' + token } }).then(r => r.json());
  ```

## 7. 환경 메모

- dev 서버는 3000 하나만 띄운다(이전에 3000/3001 중복 기동으로 혼선). 3001은 정리했다.
- 이전 Codex 프로세스(`codex.exe`, `codex-command-runner`)는 이 세션에서 종료했다. 같은 파일을 동시 편집하면 서로 덮어쓰므로 다시 켜지 않는다.
- 스크린샷은 리포에 남기지 말고 scratchpad로 옮긴다(Playwright MCP 기본 저장 위치가 리포 루트다).
