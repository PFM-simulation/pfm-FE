# Phase 2 — SessionListCard 컴포넌트

## 목적

사이드바에 "내 세션" 카드를 추가해 `GET /chat-sessions` 결과(최근 N=10개)를 표시한다. 이 Phase 까지는 **클릭해도 동작하지 않는** 단순 표시 단계. URL 라우팅은 Phase 3 에서 연결.

## 변경 대상 파일

| 파일 | 종류 |
|---|---|
| `components/simulation/SessionListCard.tsx` | **신규** |
| `components/pages/Simulation2Page.tsx` | **수정** (사이드바에 컴포넌트 1줄 삽입) |

> `components/simulation/` 폴더는 신규. 기존 `components/pages/`, `components/ui/`, `components/reactbits/` 와 동일 깊이에 생성. 향후 시뮬레이션 전용 서브 컴포넌트(파라미터 카드, 잡 패널 등)를 이쪽으로 모을 수 있도록 준비.

## 컴포넌트 명세

### Props

```ts
interface SessionListCardProps {
  /** 현재 활성 세션 ID. Phase 3 에서 URL 쿼리로부터 주입. */
  currentSessionId: string | null;
  /** 항목 클릭 핸들러. Phase 3 에서 router.replace 로 URL 변경하도록 위임. */
  onSelect: (sessionId: string) => void;
  /** "새 채팅" 버튼 핸들러. Phase 5 에서 cleanup + URL 초기화. */
  onNew: () => void;
  /** 외부 트리거로 리프레시. Phase 3 에서 새 세션 생성 후 호출. */
  refreshKey?: number;
}
```

### 동작

1. 마운트 시 `listChatSessions()` 호출 → `items` 저장
2. `refreshKey` 변경 시 재호출
3. 최대 10개만 표시. 11번째부터는 "전체 세션 보기" 링크(Phase 6 에서 활성화 / 그전에는 비표시)
4. 활성 세션 시각 강조: 좌측 액센트 바 + `bg-primary/5`
5. `linkedSimulationId` 가 null 이 아니면 작은 점 인디케이터 표시
6. 로딩 중 스피너, 에러 시 Alert 표시, 빈 상태 안내 텍스트

### 레이아웃 구조 (스타일 컨벤션 [README §"공통 스타일 컨벤션"](README.md#공통-스타일-컨벤션) 준수)

```tsx
'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Plus, RotateCcw, MessageSquare, AlertCircle } from 'lucide-react';
import {
  listChatSessions,
  type ChatSessionSummary,
} from '@/lib/api/chatSessions';
import { formatRelativeTime } from '@/lib/utils';
import { ApiError } from '@/lib/apiClient';

const MAX_VISIBLE = 10;

interface SessionListCardProps {
  currentSessionId: string | null;
  onSelect: (sessionId: string) => void;
  onNew: () => void;
  refreshKey?: number;
}

export function SessionListCard({
  currentSessionId,
  onSelect,
  onNew,
  refreshKey,
}: SessionListCardProps) {
  const [sessions, setSessions] = useState<ChatSessionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { items } = await listChatSessions();
      setSessions(items);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '세션 목록을 불러오지 못했습니다.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions, refreshKey]);

  const visible = (sessions ?? []).slice(0, MAX_VISIBLE);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            내 세션
          </CardTitle>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={fetchSessions}
              disabled={loading}
              title="새로고침"
            >
              <RotateCcw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={onNew}
              title="새 채팅"
            >
              <Plus className="h-3 w-3" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {error && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">{error}</AlertDescription>
          </Alert>
        )}

        {loading && !sessions && (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}

        {!loading && sessions && sessions.length === 0 && (
          <p className="text-xs text-muted-foreground py-2">
            아직 세션이 없습니다. 아래에서 첫 메시지를 보내보세요.
          </p>
        )}

        {visible.map((s) => {
          const isActive = s.sessionId === currentSessionId;
          return (
            <button
              key={s.sessionId}
              type="button"
              onClick={() => onSelect(s.sessionId)}
              className={`w-full text-left rounded-md border px-3 py-2 transition-colors ${
                isActive
                  ? 'bg-primary/5 border-primary/30'
                  : 'border-transparent hover:bg-muted/50'
              }`}
            >
              <div className="flex items-start gap-2">
                {isActive && (
                  <div className="mt-1 h-3 w-0.5 rounded-full bg-primary flex-shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-medium text-foreground truncate">
                      {s.title || '제목 없음'}
                    </p>
                    {s.linkedSimulationId && (
                      <div
                        className="h-1.5 w-1.5 rounded-full bg-green-500 flex-shrink-0"
                        title="시뮬레이션 연결됨"
                      />
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {formatRelativeTime(s.updatedAt)}
                  </p>
                </div>
              </div>
            </button>
          );
        })}

        {sessions && sessions.length > MAX_VISIBLE && (
          <p className="text-[10px] text-muted-foreground text-center pt-1">
            +{sessions.length - MAX_VISIBLE}개 더 있음
          </p>
        )}
      </CardContent>
    </Card>
  );
}
```

### 스타일 점검 포인트

- **카드/제목/본문**: README §1 패턴 준수 (`text-sm` 제목 + `space-y-2` 본문).
- **헤더 우측 액션**: `Pencil` 자리에 `RotateCcw` + `Plus`, 모두 `h-6 w-6` ghost 버튼. Simulation2Page 의 "생성된 파라미터" 카드 헤더와 동일.
- **리스트 항목**: shadcn `<Button>` 대신 직접 `<button>` 사용. 이유는 항목 안에 다중 줄 + 작은 점 인디케이터를 배치해야 하는데 shadcn Button 의 inline-flex 가 어색하기 때문. 대신 클래스로 동일한 룩(`rounded-md border px-3 py-2`)을 만든다.
- **활성 강조**: 좌측 `h-3 w-0.5 rounded-full bg-primary` 액센트 바 + `bg-primary/5 border-primary/30`. **신규 색상값 없이 `primary` 토큰만 사용.**
- **링크 인디케이터**: `h-1.5 w-1.5 rounded-full bg-green-500` (시뮬 진행/완료 상태와 동일한 녹색). 향후 상태별 색상 매핑은 Phase 4 에서 확장 가능.
- **빈/로딩/에러 상태**: README §9 패턴 준수.

## Simulation2Page 사이드바 삽입

[Simulation2Page.tsx:792-817](../../components/pages/Simulation2Page.tsx#L792-L817) 의 "시뮬레이션 예시" 카드 **앞**에 삽입한다. 사용자 흐름상 "기존 작업 이어가기" 가 "새로 시작" 보다 먼저 보이는 게 자연스럽다.

```tsx
import { SessionListCard } from '@/components/simulation/SessionListCard';

// ... 컴포넌트 안 ...

<div className="relative z-20 lg:col-span-1 space-y-3 md:space-y-4">
  <SessionListCard
    currentSessionId={workflow.chatSessionId}
    onSelect={(sid) => { /* Phase 3 에서 구현 */ }}
    onNew={() => { /* Phase 5 에서 구현 */ }}
  />

  {/* 기존 "시뮬레이션 예시" 카드 */}
  <Card>
    <CardHeader>
      <CardTitle className="text-sm flex items-center gap-2">
        <Cpu className="h-4 w-4" />
        시뮬레이션 예시
      </CardTitle>
      ...
```

> Phase 2 끝 시점에 `onSelect`, `onNew` 는 빈 함수 또는 `console.log` 로 둔다. 동작은 Phase 3, 5 에서 채움. 빌드/lint 만 통과시키면 됨.

## 검증

```bash
npm run lint
npm run build
npm run dev
```

수동:
- `/pfm_chat/login` 으로 로그인 (test/testtest)
- `/simulation2` 진입 시 사이드바 최상단에 "내 세션" 카드 표시
- 세션 항목 hover 시 `bg-muted/50` 적용 확인
- 새로고침 버튼 클릭 시 스피너 회전, 다시 리스트 갱신
- 콘솔 에러 없음

## 완료 조건

- [ ] `components/simulation/SessionListCard.tsx` 신규 생성, 위 코드 구조 동일
- [ ] Simulation2Page 사이드바 최상단에 컴포넌트 삽입, 다른 카드와 시각적 통일감 유지
- [ ] 빌드/린트 통과
- [ ] 브라우저에서 로그인 후 세션 리스트 정상 표시 확인
- [ ] commit: `feat(simulation): add SessionListCard sidebar (#H1-2)`

## 다음 Phase

[Phase 3 — URL 쿼리 기반 메시지 복원](phase-3-url-restoration.md)
