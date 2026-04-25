# Phase 4 — 시뮬레이션 상태 복원 + polling 재개

## 목적

세션 복원 시 연결된 시뮬레이션의 현재 상태를 가져와 workflow 에 반영한다. 시뮬레이션이 진행 중이면 polling 을 재개하고, 이미 완료됐다면 결과를 자동 시각화한다. Phase 3 의 복원 흐름에 시뮬레이션·잡·결과 fetch 를 이어 붙인다.

## 변경 대상 파일

| 파일 | 종류 |
|---|---|
| `components/pages/Simulation2Page.tsx` | **수정** (Phase 3 의 복원 useEffect 확장) |

## 시뮬레이션 상태 → workflow 매핑

명세 §"Enum 값" 의 시뮬레이션 상태와 컴포넌트의 `WorkflowStage` 매핑:

| `SimulationStatus` | `workflow.stage` | 추가 동작 |
|---|---|---|
| `draft` | `'draft'` | 파라미터 카드만 표시. 사용자 추가 입력 대기 |
| `ready` | `'draft'` | 동일. `isExecutable=true` 라 사용자가 실행 트리거 가능 |
| `queued` | `'queued'` | 잡 polling 시작 (가장 최신 잡 ID 조회) |
| `running` | `'running'` | 잡 polling 시작 |
| `completed` | `'completed'` | 결과 fetch + 자동 시각화 (`fetchResultsAndVisualize`) |
| `failed` | `'failed'` | 에러 표시. polling 안 함 |

> 시뮬레이션은 `cancelled` 상태가 명세에 없음 (잡만 cancelled). 잡이 cancelled 면 시뮬레이션은 `failed` 또는 `ready` 로 돌아간다.

## 구현

### 1. import 확장

```ts
import {
  getSimulation,
  listSimulationJobs,
  type SimulationDetail,
  type SimulationStatus,
} from '@/lib/api/simulations';
```

### 2. 의존 함수 ref 안정화

복원 useEffect 가 `startJobPolling`, `fetchResultsAndVisualize` 를 호출한다. 두 함수는 `useCallback` 으로 정의돼 있어 내부 의존성이 바뀔 때마다 새 함수 인스턴스가 만들어진다. 만약 useEffect 의존성에 그대로 넣으면 `[initialSessionId, startJobPolling, fetchResultsAndVisualize]` 가 되어 함수 재생성 시 복원이 다시 트리거됨 → race + 무한 fetch.

ESLint 비활성화로 우회하는 대신, **ref 로 감싸 안정화**한다. 의존성 정직성을 유지하면서 stale closure 위험도 제거.

```ts
// 컴포넌트 안, 두 useCallback 정의 직후
const startJobPollingRef = useRef(startJobPolling);
const fetchResultsAndVisualizeRef = useRef(fetchResultsAndVisualize);
useEffect(() => {
  startJobPollingRef.current = startJobPolling;
  fetchResultsAndVisualizeRef.current = fetchResultsAndVisualize;
}, [startJobPolling, fetchResultsAndVisualize]);
```

복원 useEffect 안에서는 `startJobPollingRef.current(...)`, `fetchResultsAndVisualizeRef.current(...)` 로 호출. 의존성 배열에서 두 함수를 빼도 ESLint 가 경고하지 않음.

### 3. 복원 useEffect 확장

Phase 3 에서 작성한 `restore` 함수를 다음과 같이 확장한다. 중간에 시뮬레이션 fetch + 상태 분기가 추가된다.

```ts
useEffect(() => {
  if (!initialSessionId) return;
  if (workflow.chatSessionId === initialSessionId) return;

  let cancelled = false;
  const restore = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // 1) Session meta + messages
      const session = await getChatSession(initialSessionId);
      if (cancelled) return;

      const { items } = await getChatSessionMessages(initialSessionId);
      if (cancelled) return;

      // system 역할은 그대로 보존 (Phase 3 §2-2 의 ChatMessage 타입 확장에 의존).
      const restoredMessages: ChatMessage[] = items.map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: new Date(m.createdAt),
      }));
      setMessages(restoredMessages);
      lastAssistantNoteRef.current = null;
      reportedReadyRef.current = null;

      // 2) No linked simulation → idle workflow
      if (!session.linkedSimulationId) {
        setWorkflow(prev => ({
          ...prev,
          chatSessionId: session.sessionId,
          simulationId: null,
          stage: 'idle',
          currentStep: STATUS_LABELS.idle,
        }));
        return;
      }

      // 3) Fetch simulation detail
      const sim = await getSimulation(session.linkedSimulationId);
      if (cancelled) return;

      // 4) Apply simulation fields to workflow
      setWorkflow(prev => ({
        ...prev,
        chatSessionId: session.sessionId,
        simulationId: sim.simulationId,
        simulationTitle: sim.title,
        simulationStatus: sim.status,
        simulationType: sim.simulationType,
        alloySystem: sim.alloySystem,
        composition: sim.composition,
        parameters: (sim.parameters as Record<string, any>) || {},
        isExecutable: sim.isExecutable,
        missingFields: sim.missingFields || [],
        inputFileContent: null, // input-preview useEffect 가 다시 가져옴
        stage: mapSimulationStageToWorkflowStage(sim.status),
        currentStep: STATUS_LABELS[mapSimulationStageToWorkflowStage(sim.status)] || '',
        error: null,
        events: [],
      }));

      // 5) Status-based follow-up actions
      if (sim.status === 'queued' || sim.status === 'running') {
        // Find latest job and resume polling
        try {
          const { items: jobs } = await listSimulationJobs(sim.simulationId);
          if (cancelled) return;
          const activeJob = pickActiveJob(jobs);
          if (activeJob) {
            setWorkflow(prev => ({
              ...prev,
              jobId: activeJob.jobId,
              jobStatus: activeJob.status,
            }));
            startJobPollingRef.current(activeJob.jobId, sim.simulationId);
          }
        } catch (jobErr) {
          console.warn('[restore] failed to fetch jobs', jobErr);
        }
      } else if (sim.status === 'completed') {
        // Auto-visualize
        await fetchResultsAndVisualizeRef.current(sim.simulationId);
      } else if (sim.status === 'failed') {
        setWorkflow(prev => ({
          ...prev,
          stage: 'failed',
          error: '이전 시뮬레이션이 실패했습니다.',
          currentStep: STATUS_LABELS.failed,
        }));
      }
      // 'draft' / 'ready' → no further action; user edits or submits
    } catch (err: any) {
      if (cancelled) return;
      const msg = err?.message || '세션을 복원하지 못했습니다.';
      setError(msg);
      setWorkflow(prev => ({
        ...prev,
        stage: 'failed',
        error: msg,
        currentStep: STATUS_LABELS.failed,
      }));
    } finally {
      if (!cancelled) setIsLoading(false);
    }
  };

  restore();
  return () => { cancelled = true; };
}, [initialSessionId, workflow.chatSessionId]);
```

> 의존성 배열에서 `startJobPolling`/`fetchResultsAndVisualize` 가 빠졌고 ESLint 비활성화도 제거됨. `workflow.chatSessionId` 가 추가된 건 가드(`workflow.chatSessionId === initialSessionId`)의 정직한 의존성 표기. 같은 세션 재실행은 첫 번째 가드(`return`) 가 막아준다.

### 4. 헬퍼 함수 (컴포넌트 외부 또는 파일 상단)

```ts
function mapSimulationStageToWorkflowStage(status: SimulationStatus): WorkflowStage {
  switch (status) {
    case 'draft':
    case 'ready':
      return 'draft';
    case 'queued':
      return 'queued';
    case 'running':
      return 'running';
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
    default:
      return 'idle';
  }
}

function pickActiveJob(jobs: { jobId: string; status: JobStatus; submittedAt: string }[]) {
  // 우선순위: running > submitted/pending > 가장 최근 submittedAt
  const running = jobs.find(j => j.status === 'running');
  if (running) return running;
  const pending = jobs.find(j => j.status === 'submitted' || j.status === 'pending');
  if (pending) return pending;
  // 최근 submittedAt 기준
  return [...jobs].sort((a, b) =>
    new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
  )[0];
}
```

> `JobStatus` 임포트 필요: `import type { JobStatus } from '@/lib/api/simulations';`

### 5. 의존성 처리 요약

`restore` 함수가 `startJobPolling` ([Simulation2Page.tsx:497-515](../../components/pages/Simulation2Page.tsx#L497-L515)) 과 `fetchResultsAndVisualize` ([474-494](../../components/pages/Simulation2Page.tsx#L474-L494)) 를 참조한다. 두 함수는 `useCallback` 이며 내부 의존성에 따라 재생성됨 → useEffect 의존성에 그대로 두면 무한 fetch.

위 §2 에서 도입한 **ref 안정화 패턴** 으로 해결:

- 두 함수를 ref 에 mirror (`startJobPollingRef.current`, `fetchResultsAndVisualizeRef.current`)
- 복원 useEffect 안에서는 ref 를 통해 호출 → 의존성 배열에 함수 자체를 안 넣어도 됨
- ESLint 비활성화 주석 **불필요** (의존성이 정직)
- 함수 내부 로직 변경 시 ref 가 자동 업데이트 → stale closure 위험 제거

> 이전 버전의 계획안은 ESLint 비활성화 + 의존성 누락 패턴이었으나, ref 안정화로 교체. 추가 복잡도는 4줄(`useRef` + `useEffect` 1개)에 그치지만 향후 유지보수자가 의존성을 의심할 여지가 사라진다.

## 시각적 영향

- 복원이 시작되면 `setIsLoading(true)` → 메인 영역의 입력 disable + 상단 로딩 인디케이터 (기존 `isLoading` 처리 그대로 동작).
- 복원 중 `currentStep` 텍스트가 단계별로 변함:
  1. (Phase 3) `'시뮬레이션 정보를 불러오는 중...'`
  2. 시뮬 상태 매핑 후 `STATUS_LABELS[stage]` (예: "시뮬레이션 실행 중...")
  3. polling 재개되면 polling 의 progress/currentStep 으로 덮임
- 신규 UI 추가 없음. 기존 진행 표시(StageIcon, Progress 등)이 자동으로 복원된 stage 를 반영.

## Edge Cases

| 케이스 | 처리 |
|---|---|
| `linkedSimulationId` 가 있는데 `getSimulation` 이 404 | catch 분기 → 에러 표시. 메시지는 이미 표시된 상태로 남음 |
| 시뮬 상태가 `running` 인데 `listSimulationJobs` 가 빈 배열 | polling 안 함, stage 만 `'running'` 표시. console.warn 으로 디버그 |
| 시뮬 상태가 `completed` 인데 `fetchResultsAndVisualize` 가 결과를 못 찾음 | 기존 함수 ([Simulation2Page.tsx:483-486](../../components/pages/Simulation2Page.tsx#L483-L486)) 가 stage='completed' 로 두고 안내 표시. 그대로 동작 |
| 시뮬 상태가 `completed` 이고 결과 시각화도 되었지만 사용자가 다른 세션으로 빠른 전환 | `cancelled` 플래그로 visualize 호출 결과는 반영 안 되지만 visualize POST 요청 자체는 서버에 도달 → 시각화 세션이 서버에 남음. **M1 (시각화 정리) 후 자연 해소.** Phase 4 에서는 알려진 한계로 둠 |
| `parameters` 안에 명세 외 필드 있음 (라이브 검증서 확인) | 타입을 `Record<string, unknown>` 로 받았기에 그대로 저장. 기존 UI 가 알고 있는 키만 읽으므로 무해 |

## 검증 (수동)

1. test/testtest 로그인
2. 사이드바에서 `status: failed` 세션 클릭 → 메시지 + "이전 시뮬레이션이 실패했습니다" 표시
3. `status: running` 세션 클릭 → 메시지 + 진행률 바 + currentStep 갱신
4. `status: completed` 세션 클릭 → 메시지 + 시각화 자동 시작 (Trame iframe 로드)
5. `linkedSimulationId: null` 세션 클릭 → 메시지만 표시, 빈 workflow
6. 네트워크 탭에서 호출 순서 확인:
   - `GET /chat-sessions/{id}`
   - `GET /chat-sessions/{id}/messages`
   - (linked 있으면) `GET /simulations/{id}`
   - (running/queued 면) `GET /simulations/{id}/jobs`
   - (completed 면) `GET /simulations/{id}/results` + `POST /results/{id}/visualizations`

## 완료 조건

- [ ] 복원 useEffect 가 시뮬레이션 fetch + 상태 분기까지 처리
- [ ] `mapSimulationStageToWorkflowStage`, `pickActiveJob` 헬퍼 추가
- [ ] running/queued 세션 복원 시 polling 자동 재개
- [ ] completed 세션 복원 시 결과 자동 시각화
- [ ] Edge cases (linkedSimulationId null, jobs empty, sim 404) 처리
- [ ] 빌드/린트 통과
- [ ] commit: `feat(simulation): restore simulation state and resume polling on session load (#H1-4)`

## 다음 Phase

[Phase 5 — 세션 전환 cleanup & 새 채팅 버튼](phase-5-session-switching.md)
