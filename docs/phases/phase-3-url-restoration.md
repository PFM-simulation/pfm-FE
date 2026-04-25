# Phase 3 — URL 쿼리 기반 메시지 복원

## 목적

사이드바에서 세션을 클릭하면 URL 이 `/simulation2?session={id}` 로 바뀌고, Simulation2Page 가 이를 감지해 `GET /chat-sessions/{id}` + `GET /chat-sessions/{id}/messages` 를 호출하여 과거 대화를 복원한다. 시뮬레이션 상태 복원은 Phase 4, 활성 세션 cleanup 은 Phase 5 에서 처리.

## 변경 대상 파일

| 파일 | 종류 |
|---|---|
| `app/simulation2/page.tsx` | **수정** — `useSearchParams` 로 `session` 읽어 prop 전달 |
| `components/pages/Simulation2Page.tsx` | **수정** — `initialSessionId` prop 추가, 복원 useEffect 추가, 사이드바 `onSelect` 연결 |

## 1. `app/simulation2/page.tsx` 수정

기존 라우트 래퍼는 단순히 `<Simulation2Page />` 를 렌더링한다. `useSearchParams` 를 추가해 `session` 쿼리를 읽고 props 로 전달.

```tsx
'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getAccessToken, getMe } from '@/lib/auth';
import { Simulation2Page } from '@/components/pages/Simulation2Page';

export default function Page() {
  const router = useRouter();
  const params = useSearchParams();
  const sessionId = params.get('session');

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace('/pfm_chat/login');
      return;
    }
    getMe().catch(() => {
      router.replace('/pfm_chat/login');
    });
  }, [router]);

  return <Simulation2Page initialSessionId={sessionId} />;
}
```

> 기존 인증 게이트 로직(getAccessToken/getMe 체크)이 `app/simulation2/page.tsx` 에 있는 형태를 가정한다. 실제 위치가 다르면 그곳을 수정. 핵심은 `useSearchParams` 로 `session` 을 읽어 자식 컴포넌트에 전달하는 것.

## 2. `Simulation2Page.tsx` 수정

### 2-1. Props 타입 추가

[Simulation2Page.tsx:215](../../components/pages/Simulation2Page.tsx#L215) 의 `export function Simulation2Page() {` 시그니처를 수정.

```ts
interface Simulation2PageProps {
  initialSessionId?: string | null;
}

export function Simulation2Page({ initialSessionId = null }: Simulation2PageProps = {}) {
  // 기존 상태 ...
}
```

### 2-2. 복원 useEffect 추가

[Simulation2Page.tsx:296-310](../../components/pages/Simulation2Page.tsx#L296-L310) 의 "Sync editable params" useEffect 인근에 추가.

```ts
import {
  getChatSession,
  getChatSessionMessages,
} from '@/lib/api/chatSessions';

// ... 컴포넌트 안 ...

// ---------- Restore session from URL ----------
useEffect(() => {
  if (!initialSessionId) return;
  if (workflow.chatSessionId === initialSessionId) return; // already loaded

  let cancelled = false;
  const restore = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const session = await getChatSession(initialSessionId);
      if (cancelled) return;

      const { items } = await getChatSessionMessages(initialSessionId);
      if (cancelled) return;

      // Convert API messages → ChatMessage shape used by component
      const restoredMessages: ChatMessage[] = items.map((m) => ({
        role: m.role === 'system' ? 'assistant' : (m.role as 'user' | 'assistant'),
        content: m.content,
        timestamp: new Date(m.createdAt),
      }));

      setMessages(restoredMessages);
      setWorkflow(prev => ({
        ...prev,
        chatSessionId: session.sessionId,
        simulationId: session.linkedSimulationId,
        // simulationDetail 은 Phase 4 에서 추가 fetch
        stage: session.linkedSimulationId ? 'chatting' : 'idle',
        currentStep: session.linkedSimulationId
          ? '시뮬레이션 정보를 불러오는 중...'
          : STATUS_LABELS.idle,
      }));
      lastAssistantNoteRef.current = null;
      reportedReadyRef.current = null;
    } catch (err: any) {
      if (cancelled) return;
      const msg =
        err?.message || '세션을 복원하지 못했습니다.';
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [initialSessionId]);
```

**핵심 동작 포인트**:

- `initialSessionId === workflow.chatSessionId` 가드로 같은 세션이 두 번 로드되지 않게 한다.
- `cancelled` 플래그로 race condition 방지 (사용자가 빠르게 세션 전환 시).
- `system` 역할 메시지는 화면에 `assistant` 로 매핑 (현재 ChatMessage 타입이 user/assistant 만 허용). 향후 system 별도 렌더링 시 타입 확장 필요.
- `stage` 는 일단 `'chatting'` 또는 `'idle'` 로 임시 세팅. 실제 시뮬레이션 상태 매핑은 Phase 4.
- 기존 `lastAssistantNoteRef`, `reportedReadyRef` 초기화 — 새 세션 컨텍스트이므로 중복 알림 가드를 리셋.

### 2-3. 사이드바 SessionListCard 연결

Phase 2 에서 빈 함수로 둔 `onSelect` 를 연결한다.

```tsx
import { useRouter } from 'next/navigation';

// ... 컴포넌트 안 ...
const router = useRouter();

const handleSelectSession = useCallback((sid: string) => {
  if (sid === workflow.chatSessionId) return;
  // Phase 5 에서 cleanup 추가 예정. 일단 라우터만.
  router.replace(`/simulation2?session=${sid}`);
}, [router, workflow.chatSessionId]);

// 사이드바 ...
<SessionListCard
  currentSessionId={workflow.chatSessionId}
  onSelect={handleSelectSession}
  onNew={() => { /* Phase 5 */ }}
/>
```

### 2-4. 새 세션 생성 후 사이드바 갱신

새 채팅을 시작하면 [Simulation2Page.tsx:644-650](../../components/pages/Simulation2Page.tsx#L644-L650) 에서 `POST /chat-sessions` 가 호출된다. 이 시점에 사이드바를 리프레시해야 새 항목이 보임.

`refreshKey` state 추가:

```ts
const [sessionListRefreshKey, setSessionListRefreshKey] = useState(0);

// 기존 sendMessage 함수 안 ...
const sessionData = await apiRequest('/api/v1/chat-sessions', {
  method: 'POST',
  body: JSON.stringify({ title }),
});
sessionId = sessionData.sessionId;
setWorkflow(prev => ({ ...prev, chatSessionId: sessionId }));
setSessionListRefreshKey(k => k + 1);  // ← 추가
```

```tsx
<SessionListCard
  currentSessionId={workflow.chatSessionId}
  onSelect={handleSelectSession}
  onNew={() => {}}
  refreshKey={sessionListRefreshKey}
/>
```

## 스타일 영향

이 Phase 는 기존 UI 의 데이터 출처만 바꾸므로 신규 스타일 추가 없음. 복원 중 표시되는 텍스트(`'시뮬레이션 정보를 불러오는 중...'`)는 기존 `STATUS_LABELS` 와 동일한 한국어 톤·길이 유지.

## 검증 (수동)

`npm run dev` 후:

1. test/testtest 로그인 → `/simulation2` 진입
2. 사이드바에서 기존 세션 항목 클릭
3. URL 이 `/simulation2?session=...` 로 변경됨 확인
4. 메시지 영역에 과거 user/assistant 메시지가 시간순으로 표시
5. 다시 다른 세션 클릭 시 메시지가 갱신됨
6. 콘솔에 라우팅/렌더 에러 없음

명세 §"GET /chat-sessions/{id}/messages" 의 `messageOrder ASC, createdAt ASC` 정렬은 서버가 이미 적용하므로 프론트는 그대로 표시만 한다.

## Edge Cases

| 케이스 | 처리 |
|---|---|
| 존재하지 않는 sessionId 가 URL 에 있음 (`?session=invalid`) | `getChatSession` 이 `404 NOT_FOUND` 반환 → catch 분기에서 `error` 표시. URL 은 정리 안 함 (사용자가 수동으로 새 채팅 클릭) |
| 권한 없는 세션 (`403 FORBIDDEN`) | 동일하게 catch 에서 메시지 표시 |
| `getChatSessionMessages` 만 실패 | session 메타는 표시되지만 메시지 비어있음. 사용자 혼란 방지를 위해 두 호출이 모두 성공해야 setMessages 한다 (현재 코드 구조) |
| 복원 중 사용자가 다른 세션 클릭 | `cancelled = true` → 첫 호출 결과 무시 |
| 복원된 세션이 이미 시뮬레이션 진행 중 (`status === 'running'`) | Phase 4 에서 처리 — Phase 3 시점에는 메시지만 표시되고 polling 안 됨 |

## 완료 조건

- [ ] `app/simulation2/page.tsx` 가 `useSearchParams` 로 `session` 을 읽어 prop 전달
- [ ] `Simulation2Page` 가 `initialSessionId` prop 받음
- [ ] 복원 useEffect 정상 동작, race 가드(`cancelled`) 포함
- [ ] 사이드바 클릭 시 URL 변경 + 메시지 복원 확인
- [ ] 새 세션 생성 시 사이드바 자동 갱신 확인
- [ ] 빌드/린트 통과
- [ ] commit: `feat(simulation): restore chat history from URL session param (#H1-3)`

## 다음 Phase

[Phase 4 — 시뮬레이션 상태 복원 + polling 재개](phase-4-simulation-restoration.md)
