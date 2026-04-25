# Phase 5 — 세션 전환 cleanup & "새 채팅" 버튼

## 목적

세션 간 이동 시 진행 중인 polling/WebSocket 을 안전하게 정리하고, "새 채팅" 버튼을 활성화한다. Phase 3 의 임시 router.replace 호출을 정식 cleanup 흐름으로 교체한다.

## 변경 대상 파일

| 파일 | 종류 |
|---|---|
| `components/pages/Simulation2Page.tsx` | **수정** — `handleSelectSession`/`handleNewSession` 정식화, 초기 workflow 추출 |

## 1. 초기 workflow 상수 추출

[Simulation2Page.tsx:237-264](../../components/pages/Simulation2Page.tsx#L237-L264) 의 인라인 초기값을 상수로 분리하여 재사용한다.

```ts
// 컴포넌트 외부 (또는 파일 상단)
const INITIAL_WORKFLOW: WorkflowState = {
  chatSessionId: null,
  simulationId: null,
  simulationTitle: null,
  simulationStatus: null,
  jobId: null,
  jobStatus: null,
  resultId: null,
  visualizationId: null,
  visualizationStatus: null,
  viewerUrl: null,
  websocketUrl: null,
  stage: 'idle',
  progress: 0,
  currentStep: '',
  error: null,
  events: [],
  fieldsAvailable: [],
  totalTimesteps: 0,
  currentTimestep: 0,
  inputFileContent: null,
  simulationType: null,
  alloySystem: null,
  composition: null,
  parameters: {},
  isExecutable: false,
  missingFields: [],
};

// 컴포넌트 안
const [workflow, setWorkflow] = useState<WorkflowState>(INITIAL_WORKFLOW);
```

## 2. cleanup 헬퍼 추가

여러 곳에서 재사용. `useCallback` 으로 안정화.

```ts
const cleanupActiveResources = useCallback(() => {
  if (pollIntervalRef.current) {
    clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = null;
  }
  if (wsRef.current) {
    wsRef.current.close();
    wsRef.current = null;
  }
  lastAssistantNoteRef.current = null;
  reportedReadyRef.current = null;
}, []);
```

> 시각화 세션을 서버에서 명시적으로 종료(`DELETE /visualizations/{id}`)하는 것은 **M1 의 영역**이라 본 Phase 에서는 클라이언트 자원만 정리. 서버 자원은 시각화 세션이 남는 한계가 있음을 알고 둠.

## 3. resetSessionState 헬퍼 추가

`handleSelectSession`, `handleNewSession` 둘 다 메시지·workflow·에러·로딩·편집 상태 6개 setter 를 동일하게 호출한다. 향후 setter 가 추가될 때마다 두 곳을 손대야 하는 위험을 없애기 위해 헬퍼로 추출.

```ts
const resetSessionState = useCallback(() => {
  cleanupActiveResources();
  setMessages([]);
  setWorkflow(INITIAL_WORKFLOW);
  setError(null);
  setIsLoading(false);
  setIsEditing(false);
  setEditableParams(null);
}, [cleanupActiveResources]);
```

> setter 가 늘어나면 이 헬퍼만 갱신. handler 들은 변경 불필요. 멱등이라 호출 측에서 추가 가드 없이 안전.

## 4. handleSelectSession 정식 구현

```ts
const handleSelectSession = useCallback((sid: string) => {
  if (sid === workflow.chatSessionId) return;
  resetSessionState();
  router.replace(`/simulation2?session=${sid}`);
}, [router, workflow.chatSessionId, resetSessionState]);
```

URL 변경 후 Phase 3 의 복원 useEffect 가 트리거되어 새 세션을 로드한다.

> `router.replace` 사용 이유: 사용자가 브라우저 뒤로가기로 이전 세션 ID 들을 끝없이 거슬러 올라가는 게 부자연스럽다. 채팅 앱 패턴(Notion/ChatGPT 사이드바) 과 일치.

## 5. handleNewSession 구현

```ts
const handleNewSession = useCallback(() => {
  if (!workflow.chatSessionId && messages.length === 0) {
    // 이미 빈 상태 → URL 만 정리
    if (initialSessionId) router.replace('/simulation2');
    return;
  }
  resetSessionState();
  router.replace('/simulation2');
}, [workflow.chatSessionId, messages.length, initialSessionId, router, resetSessionState]);
```

URL 에서 `?session=` 가 사라지면 Phase 3 의 useEffect 가 `if (!initialSessionId) return;` 로 종료 → 빈 상태 유지.

## 6. SessionListCard 연결 마무리

Phase 2 에서 작성한 빈 핸들러를 정식 함수로 교체.

```tsx
<SessionListCard
  currentSessionId={workflow.chatSessionId}
  onSelect={handleSelectSession}
  onNew={handleNewSession}
  refreshKey={sessionListRefreshKey}
/>
```

## 7. 진행 중 작업이 있을 때 사용자 보호 (선택)

데이터 손실 우려는 적다 (서버에서 잡 계속 진행). 다만 사용자가 의도하지 않게 시각화 세션을 떠날 수 있으므로 **선택적 confirm** 을 둘 수 있다.

```ts
const handleSelectSession = useCallback((sid: string) => {
  if (sid === workflow.chatSessionId) return;

  const hasActiveJob =
    workflow.jobStatus &&
    !['completed', 'failed', 'cancelled'].includes(workflow.jobStatus);
  if (hasActiveJob) {
    const ok = window.confirm(
      '현재 시뮬레이션이 진행 중입니다. 다른 세션으로 이동하면 진행 화면이 닫힙니다.\n계속하시겠습니까? (서버에서는 계속 실행됩니다)'
    );
    if (!ok) return;
  }
  // ... cleanup + router.replace
}, [...]);
```

> 사용자 의견 수렴 전에는 confirm 을 **추가하지 않는 쪽**을 권장한다. 자유로운 세션 전환이 일반적인 채팅 UX 이며, 사용자가 다시 같은 세션을 클릭하면 Phase 4 의 복원이 polling 을 재개해 진행 상황이 그대로 보인다.

## 스타일 영향

이 Phase 의 변경은 핸들러 로직뿐. 신규 UI 없음. SessionListCard 의 "+" 버튼이 비로소 동작한다.

## 검증 (수동)

1. test/testtest 로그인
2. 새 채팅 시작 → 메시지 1개 보내고 시뮬 진행 (running 단계)
3. 사이드바에서 다른 세션 클릭 → 메시지/파라미터 카드 즉시 사라지고 새 세션 로드
4. (Phase 4 검증) running 세션 다시 클릭 → polling 재개되며 진행률 이어짐 확인
5. 사이드바 "+" 버튼 클릭 → URL `/simulation2` 로 변경 + 빈 채팅 화면
6. 같은 세션 다시 클릭 → 아무 일도 안 일어남 (early return 검증)
7. 네트워크 탭에서 polling 호출이 cleanup 후에는 멈춰있는지 확인 (interval 누수 방지)
8. 시각화 활성 상태에서 세션 전환 → WebSocket 정리 확인 (DevTools Network → WS)

## 회귀 테스트 포인트

- 기존 `stopWorkflow` ([Simulation2Page.tsx:375-394](../../components/pages/Simulation2Page.tsx#L375-L394)) 가 여전히 동작 (취소 버튼)
- 기존 cleanup useEffect ([367-372](../../components/pages/Simulation2Page.tsx#L367-L372)) 와 충돌 없음. `cleanupActiveResources` 가 동일 자원을 정리하므로 unmount 시점에는 두 번 호출되지만 멱등 (null 체크 후 cleanup) → 안전
- 첫 메시지 보낼 때 `chatSessionId === null` 분기가 그대로 동작 (sessionId 새로 발급)

## 완료 조건

- [ ] `INITIAL_WORKFLOW` 상수 추출
- [ ] `cleanupActiveResources` 헬퍼 추가
- [ ] `resetSessionState` 헬퍼 추가 (cleanup + 6개 setter 묶음)
- [ ] `handleSelectSession`, `handleNewSession` 구현 + SessionListCard 에 연결
- [ ] 두 handler 가 setter 6개를 직접 호출하지 않고 `resetSessionState()` 만 호출
- [ ] 모든 상태 변경 시 polling/WS 누수 없음 (DevTools 로 검증)
- [ ] 빌드/린트 통과
- [ ] commit: `feat(simulation): clean session switching with no resource leaks (#H1-5)`

## 다음 Phase

[Phase 6 — 전체 리스트 페이지 (선택)](phase-6-list-pages.md) 또는 [Phase 7 — E2E 검증](phase-7-e2e-validation.md)
