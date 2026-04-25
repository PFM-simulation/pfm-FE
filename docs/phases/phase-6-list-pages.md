# Phase 6 — 전체 리스트 페이지 (선택)

> **선택 Phase**. 사이드바의 최근 10개를 넘어 전체 세션·시뮬레이션을 탐색·필터링할 필요가 있을 때만 진행. Phase 1-5 만으로도 H1 핵심 가치(세션 복원)는 충족된다.

## 목적

사용자가 자기 모든 세션·시뮬레이션을 페이지네이션·필터로 탐색할 수 있는 전용 페이지를 추가한다.

## 변경 대상 파일

| 파일 | 종류 |
|---|---|
| `app/simulation2/layout.tsx` | **신규** — `/simulation2/*` 공통 인증 가드 |
| `app/simulation2/page.tsx` | **수정** — 인증 게이트 제거 (layout 으로 이전) |
| `app/simulation2/sessions/page.tsx` | **신규** — 전체 채팅 세션 리스트 |
| `app/simulation2/simulations/page.tsx` | **신규** — 전체 시뮬레이션 리스트 (status 필터, 페이지네이션) |
| `components/simulation/SessionListCard.tsx` | **수정** — 카드 하단에 "전체 보기" 링크 활성화 |

## 1. `app/simulation2/layout.tsx` — 공통 인증 가드

Phase 6 에서 새로 추가되는 두 페이지(`/sessions`, `/simulations`)와 기존 `/simulation2` 가 동일한 인증 가드 로직을 공유한다. 코드 중복을 막기 위해 `app/simulation2/layout.tsx` 로 통합한다.

```tsx
'use client';

import { Suspense, useEffect, useState } from 'react';
import { getAccessToken, getMe } from '@/lib/auth';

function AuthGate({ children }: { children: React.ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      window.location.href = '/pfm_chat/login';
      return;
    }
    getMe()
      .then(() => setAuthenticated(true))
      .catch(() => {
        window.location.href = '/pfm_chat/login';
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !authenticated) {
    return <div className="flex h-[80vh] w-full items-center justify-center">Loading...</div>;
  }

  return <>{children}</>;
}

export default function Simulation2Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex h-[80vh] w-full items-center justify-center">Loading...</div>
      }
    >
      <AuthGate>{children}</AuthGate>
    </Suspense>
  );
}
```

> **`app/simulation2/page.tsx` 는 Phase 6 에서 단순화된다**: Phase 3 의 `Simulation2Inner` 가 `useSearchParams` 만 처리하면 됨. 인증 게이트 코드는 layout 으로 이전:
>
> ```tsx
> 'use client';
> import { Suspense } from 'react';
> import { useSearchParams } from 'next/navigation';
> import { Simulation2Page } from '@/components/pages/Simulation2Page';
>
> function Inner() {
>   const sessionId = useSearchParams().get('session');
>   return <Simulation2Page initialSessionId={sessionId} />;
> }
> export default function Page() {
>   return (
>     <Suspense fallback={<div>Loading...</div>}>
>       <Inner />
>     </Suspense>
>   );
> }
> ```
>
> Suspense 가 `useSearchParams` 경계 + layout 의 AuthGate 경계 양쪽에 모두 있어 안전. layout 의 Suspense 만 두고 page 의 Suspense 를 빼는 방법도 가능하지만, App Router 의 segment 단위 streaming 특성상 page 측 Suspense 를 유지하는 게 견고.

§2-3 의 두 신규 페이지(`/sessions`, `/simulations`)는 이 layout 안에 자동으로 들어가므로 별도 인증 가드 코드 **불필요**.

## 2. `app/simulation2/sessions/page.tsx`

명세 §"GET /chat-sessions" 는 페이지네이션 파라미터가 없다 (전체 반환). 따라서 클라이언트 사이드 페이지네이션 또는 단순 무한 스크롤로 처리.

### 페이지 구조

```tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Card, CardHeader, CardTitle, CardDescription, CardContent,
} from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Loader2, MessageSquare, AlertCircle, ArrowLeft,
} from 'lucide-react';
import {
  listChatSessions, type ChatSessionSummary,
} from '@/lib/api/chatSessions';
import { formatRelativeTime } from '@/lib/utils';
import { ApiError } from '@/lib/apiClient';

// 인증 가드는 app/simulation2/layout.tsx 가 담당 → 이 페이지는 데이터 로직만.

export default function SessionsListPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<ChatSessionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listChatSessions()
      .then(({ items }) => setSessions(items))
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : '불러오기 실패');
      });
  }, []);

  return (
    <div className="container py-4 md:py-8 px-4 max-w-5xl">
      <header className="mb-6">
        <Link
          href="/simulation2"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-3"
        >
          <ArrowLeft className="h-3 w-3" />
          시뮬레이션으로 돌아가기
        </Link>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-primary flex items-center gap-2">
          <MessageSquare className="h-6 w-6" />
          내 채팅 세션
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {sessions ? `${sessions.length}개의 세션` : '불러오는 중...'}
        </p>
      </header>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {!sessions && !error && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {sessions && sessions.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            아직 세션이 없습니다.
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {sessions?.map((s) => (
          <Card
            key={s.sessionId}
            className="cursor-pointer hover:bg-muted/30 transition-colors"
            onClick={() => router.push(`/simulation2?session=${s.sessionId}`)}
          >
            <CardHeader className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <span className="truncate">{s.title || '제목 없음'}</span>
                    {s.linkedSimulationId && (
                      <div
                        className="h-1.5 w-1.5 rounded-full bg-green-500 flex-shrink-0"
                        title="시뮬레이션 연결됨"
                      />
                    )}
                  </CardTitle>
                  <CardDescription className="text-xs mt-1">
                    {formatRelativeTime(s.updatedAt)} · {s.status}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
    </div>
  );
}
```

### 스타일 점검

- `container py-4 md:py-8 px-4 max-w-5xl` — Simulation2Page 의 `max-w-7xl` 보다 좁게. 리스트형 페이지라 가독성 우선.
- 카드 호버: `hover:bg-muted/30`. (사이드바는 `hover:bg-muted/50` — 카드 면적이 더 크니 hover 강도 낮춤)
- "← 시뮬레이션으로 돌아가기" 링크는 `text-xs text-muted-foreground hover:text-foreground` (shadcn 컨벤션).
- 헤더 아이콘은 `h-6 w-6` (페이지 헤더용 큰 사이즈), 인라인 아이콘은 `h-3 w-3`.

## 3. `app/simulation2/simulations/page.tsx`

명세 §"GET /simulations" 는 `status`, `page`, `size` 쿼리 지원. 서버 사이드 페이지네이션.

### 핵심 동작

- URL 쿼리: `?status=running&page=2`
- 페이지 변경 시 `router.replace` 로 URL 갱신
- 상태 필터 토글 (`Tabs` 또는 `<select>`)
- 항목 클릭 시 그 시뮬의 `chatSessionId` 가 있다면 `/simulation2?session=...` 로 이동, 없으면 (현재 명세상 항상 연결돼 있어야 하지만 방어적으로) `/simulation2` 로만 이동 + alert

### 핵심 코드 (스켈레톤)

```tsx
'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Cpu, AlertCircle, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  listSimulations,
  type SimulationSummary,
  type SimulationStatus,
} from '@/lib/api/simulations';
import { formatRelativeTime } from '@/lib/utils';
import { ApiError } from '@/lib/apiClient';

// 인증 가드는 app/simulation2/layout.tsx 가 담당.

const STATUS_FILTERS: Array<{ value: SimulationStatus | 'all'; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'draft', label: '초안' },
  { value: 'ready', label: '준비됨' },
  { value: 'queued', label: '대기' },
  { value: 'running', label: '실행 중' },
  { value: 'completed', label: '완료' },
  { value: 'failed', label: '실패' },
];

const STATUS_BADGE: Record<SimulationStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  ready: 'bg-blue-500/10 text-blue-600',
  queued: 'bg-amber-500/10 text-amber-600',
  running: 'bg-green-500/10 text-green-600',
  completed: 'bg-primary/10 text-primary',
  failed: 'bg-red-500/10 text-red-600',
};

const PAGE_SIZE = 20;

export default function SimulationsListPage() {
  const router = useRouter();
  const params = useSearchParams();
  const statusParam = (params.get('status') as SimulationStatus | null) ?? 'all';
  const pageParam = Math.max(1, Number(params.get('page') || '1'));

  const [data, setData] = useState<{
    items: SimulationSummary[];
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listSimulations({
        status: statusParam === 'all' ? undefined : statusParam,
        page: pageParam,
        size: PAGE_SIZE,
      });
      setData({ items: res.items, total: res.total });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '불러오기 실패');
    } finally {
      setLoading(false);
    }
  }, [statusParam, pageParam]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const updateQuery = (next: Partial<{ status: SimulationStatus | 'all'; page: number }>) => {
    const qs = new URLSearchParams();
    const status = next.status ?? statusParam;
    const page = next.page ?? pageParam;
    if (status !== 'all') qs.set('status', status);
    if (page > 1) qs.set('page', String(page));
    router.replace(`/simulation2/simulations${qs.toString() ? `?${qs}` : ''}`);
  };

  return (
    <div className="container py-4 md:py-8 px-4 max-w-5xl">
      <header className="mb-6">
        <Link
          href="/simulation2"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-3"
        >
          <ArrowLeft className="h-3 w-3" />
          시뮬레이션으로 돌아가기
        </Link>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-primary flex items-center gap-2">
          <Cpu className="h-6 w-6" />
          내 시뮬레이션
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {data ? `${data.total}개의 시뮬레이션` : '불러오는 중...'}
        </p>
      </header>

      {/* Status filter */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {STATUS_FILTERS.map(f => (
          <Button
            key={f.value}
            variant={f.value === statusParam ? 'default' : 'outline'}
            size="sm"
            className="h-7 text-xs"
            onClick={() => updateQuery({ status: f.value, page: 1 })}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {data && data.items.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            조건에 해당하는 시뮬레이션이 없습니다.
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {data?.items.map((s) => (
          <Card
            key={s.simulationId}
            className="cursor-pointer hover:bg-muted/30 transition-colors"
            onClick={() => router.push(`/simulation2?simulation=${s.simulationId}`)}
          >
            <CardHeader className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-sm truncate">{s.title}</CardTitle>
                  <CardDescription className="text-xs mt-1">
                    {formatRelativeTime(s.updatedAt)}
                    {s.lastExecutedAt && ` · 마지막 실행 ${formatRelativeTime(s.lastExecutedAt)}`}
                  </CardDescription>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap ${STATUS_BADGE[s.status]}`}>
                  {s.status}
                </span>
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>

      {/* Pagination */}
      {data && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <Button
            variant="outline"
            size="sm"
            className="h-7"
            disabled={pageParam <= 1}
            onClick={() => updateQuery({ page: pageParam - 1 })}
          >
            <ChevronLeft className="h-3 w-3" />
          </Button>
          <span className="text-xs text-muted-foreground">
            {pageParam} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-7"
            disabled={pageParam >= totalPages}
            onClick={() => updateQuery({ page: pageParam + 1 })}
          >
            <ChevronRight className="h-3 w-3" />
          </Button>
        </div>
      )}
    </div>
  );
}
```

### 스타일 점검

- `STATUS_BADGE` 의 색상은 모두 `bg-{color}/10 text-{color}-600` 패턴. shadcn 컨벤션은 아니지만 `Tailwind` 기본 색상만 사용 (커스텀 hex 없음). 시뮬 상태가 6개라 카드 면적 안 작은 배지가 정보 밀도에 효과적.
- Pagination 버튼: `h-7` (사이드바 헤더 액션 `h-6 w-6` 보다 크고 메인 액션 `h-9` 기본보다 작음). 페이지 정보는 `text-xs text-muted-foreground` 로 절제.
- Status 필터는 `<Button>` 다중 토글 (Tabs 컴포넌트 안 써도 충분히 가독성 있음).

> **시뮬레이션 → 세션 매핑**: 위 코드는 `?simulation=${s.simulationId}` 로 이동하지만, 현재 Phase 3 의 복원 useEffect 는 `?session=...` 만 처리한다. **추가 작업 필요**:
> - 옵션 A: `?simulation=...` 도 처리하는 또 하나의 useEffect 추가. 시뮬에서 `chatSessionId` 를 얻어 그쪽으로 redirect.
> - 옵션 B: 시뮬 카드 클릭 시 `getSimulation(id)` 으로 chatSessionId 먼저 얻은 뒤 `?session=...` 으로 이동.
> - 권장: **옵션 B**. 라우팅 한 종류만 유지하면 복잡도 감소.
>
> 옵션 B 적용 시 카드 onClick:
> ```ts
> onClick={async () => {
>   try {
>     const sim = await getSimulation(s.simulationId);
>     if (sim.chatSessionId) {
>       router.push(`/simulation2?session=${sim.chatSessionId}`);
>     } else {
>       router.push('/simulation2');
>     }
>   } catch { /* toast */ }
> }}
> ```

## 4. SessionListCard "전체 보기" 링크 활성화

[Phase 2 의 SessionListCard.tsx](phase-2-session-list-card.md) 의 "+N개 더 있음" 텍스트를 링크로 교체.

```tsx
import Link from 'next/link';

// CardContent 내부, 마지막 ...
{sessions && sessions.length > MAX_VISIBLE && (
  <Link
    href="/simulation2/sessions"
    className="block text-[10px] text-primary hover:underline text-center pt-1"
  >
    +{sessions.length - MAX_VISIBLE}개 더 보기 →
  </Link>
)}
```

또한 카드 헤더에 "시뮬레이션 보기" 보조 액션을 추가할 수 있다 (선택).

## 검증 (수동)

1. `/simulation2/sessions` 직접 접속 → 전체 세션 표시
2. 세션 카드 클릭 → `/simulation2?session=...` 이동 + Phase 3-4 의 복원 흐름 동작
3. `/simulation2/simulations` 접속 → 전체 시뮬레이션 + 페이지네이션
4. 상태 필터 클릭 → URL 의 `status` 갱신 + 리스트 재요청
5. 페이지 버튼 → URL 의 `page` 갱신
6. 사이드바 SessionListCard 의 "+ N개 더 보기" 링크 → `/simulation2/sessions` 이동

## Edge Cases

| 케이스 | 처리 |
|---|---|
| 전체 시뮬 0개 | 빈 카드 안내 |
| 페이지가 totalPages 보다 큼 (URL 직접 입력) | 빈 items 표시. Prev 버튼만 활성 |
| status 쿼리에 enum 외 값 | listSimulations 가 그대로 전송 → 서버 422. catch 분기에서 표시 |
| 시뮬 카드 클릭 시 `chatSessionId` 가 null | `/simulation2` 로만 이동 (안내 toast 추가 가능) |

## 완료 조건

- [ ] `app/simulation2/layout.tsx` 신규, 공통 인증 가드 통합
- [ ] `app/simulation2/page.tsx` 의 인증 게이트 코드 제거 (layout 으로 이전)
- [ ] `app/simulation2/sessions/page.tsx` 작성, 전체 세션 표시 (인증 가드 코드 없음 ⚠️)
- [ ] `app/simulation2/simulations/page.tsx` 작성, status 필터 + 페이지네이션 (인증 가드 코드 없음 ⚠️)
- [ ] SessionListCard 의 "더 보기" 링크 활성화
- [ ] 모든 카드/버튼이 [README §"공통 스타일 컨벤션"](README.md#공통-스타일-컨벤션) 준수
- [ ] 미인증 상태에서 `/simulation2/sessions` 직접 접속 시 layout 가드가 로그인 페이지로 redirect 하는지 확인
- [ ] 빌드/린트 통과
- [ ] commit: `feat(simulation): add full sessions and simulations list pages (#H1-6)`

## 다음 Phase

[Phase 7 — E2E 검증](phase-7-e2e-validation.md)
