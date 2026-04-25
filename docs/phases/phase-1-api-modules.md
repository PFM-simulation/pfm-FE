# Phase 1 — API 래퍼 모듈 분리

## 목적

명세 §"GET /chat-sessions" 등 신규 호출이 필요한 엔드포인트를 위해 `lib/api/` 디렉터리를 만들고 타입·호출 함수를 모듈화한다. Phase 2 이후 모든 컴포넌트가 이 모듈을 통해서만 서버를 호출한다.

## 변경 대상 파일

| 파일 | 종류 | 비고 |
|---|---|---|
| `lib/api/chatSessions.ts` | **신규** | 채팅 세션 관련 호출 |
| `lib/api/simulations.ts` | **신규** | 시뮬레이션 관련 호출 |
| `lib/utils.ts` | **수정** | `formatRelativeTime` 추가 |

기존 `lib/apiClient.ts` 의 `apiRequest`/`ApiError` 는 그대로 재사용한다.

## 구현 상세

### 1. `lib/api/chatSessions.ts`

명세 §"POST /chat-sessions", §"GET /chat-sessions", §"GET /chat-sessions/{id}", §"GET /chat-sessions/{id}/messages" 의 요청·응답 필드를 그대로 반영한다.

```ts
import { apiRequest } from '../apiClient';

// ── Types (명세 일치) ──

export type ChatSessionStatus = 'active' | 'closed';
export type MessageRole = 'user' | 'assistant' | 'system';

export interface ChatSessionSummary {
  sessionId: string;
  title: string;
  status: ChatSessionStatus;
  linkedSimulationId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ChatSessionDetail = ChatSessionSummary;

export interface ChatMessage {
  messageId: string;
  role: MessageRole;
  content: string;
  createdAt: string;
}

// ── API ──

export function listChatSessions(): Promise<{ items: ChatSessionSummary[] }> {
  return apiRequest('/api/v1/chat-sessions');
}

export function getChatSession(sessionId: string): Promise<ChatSessionDetail> {
  return apiRequest(`/api/v1/chat-sessions/${sessionId}`);
}

export function getChatSessionMessages(
  sessionId: string,
): Promise<{ items: ChatMessage[] }> {
  return apiRequest(`/api/v1/chat-sessions/${sessionId}/messages`);
}
```

> **주의**: `POST /chat-sessions` 와 `POST /chat-sessions/{id}/messages` 는 Simulation2Page 가 자체 `apiRequest` (line 187) 로 호출하고 있다. H1 범위에서는 **건드리지 않는다**. 별도 리팩토링 사이클(예: H4) 에서 이 모듈로 이전.

### 2. `lib/api/simulations.ts`

명세 §"GET /simulations", §"GET /simulations/{id}", §"GET /simulations/{id}/jobs", §"GET /simulations/{id}/results" 반영.

```ts
import { apiRequest } from '../apiClient';

// ── Types ──

export type SimulationStatus =
  | 'draft' | 'ready' | 'queued' | 'running' | 'completed' | 'failed';

export type JobStatus =
  | 'submitted' | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface Composition {
  solutes: Record<string, number>;
  solvent: string;
}

export interface SimulationSummary {
  simulationId: string;
  title: string;
  status: SimulationStatus;
  createdAt: string;
  updatedAt: string;
  lastExecutedAt: string | null;
}

export interface SimulationDetail {
  simulationId: string;
  title: string;
  status: SimulationStatus;
  chatSessionId: string | null;
  simulationType: string | null;
  alloySystem: string | null;
  composition: Composition | null;
  parameters: Record<string, unknown>;
  isExecutable: boolean;
  missingFields: string[];
  createdAt: string;
  updatedAt: string;
}

export interface JobSummary {
  jobId: string;
  status: JobStatus;
  submittedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface ResultSummary {
  resultId: string;
  jobId: string;
  status: 'completed' | 'failed';
  createdAt: string;
}

// ── Query params ──

export interface ListSimulationsParams {
  status?: SimulationStatus;
  page?: number;   // default 1
  size?: number;   // default 20, max 100
}

// ── API ──

export function listSimulations(
  params: ListSimulationsParams = {},
): Promise<{
  items: SimulationSummary[];
  page: number;
  size: number;
  total: number;
}> {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.page) qs.set('page', String(params.page));
  if (params.size) qs.set('size', String(params.size));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/api/v1/simulations${suffix}`);
}

export function getSimulation(simulationId: string): Promise<SimulationDetail> {
  return apiRequest(`/api/v1/simulations/${simulationId}`);
}

export function listSimulationJobs(
  simulationId: string,
): Promise<{ items: JobSummary[] }> {
  return apiRequest(`/api/v1/simulations/${simulationId}/jobs`);
}

export function listSimulationResults(
  simulationId: string,
): Promise<{ items: ResultSummary[] }> {
  return apiRequest(`/api/v1/simulations/${simulationId}/results`);
}
```

### 3. `lib/utils.ts` 수정

기존 `cn()` 함수만 있는 파일에 `formatRelativeTime` 추가. 외부 라이브러리(date-fns 등) **도입 금지**.

```ts
// 기존 cn() 유지

const REL_TIME_FORMATTER = new Intl.RelativeTimeFormat('ko', { numeric: 'auto' });

/**
 * ISO 시간 문자열을 한국어 상대시간으로 변환.
 *  - 1분 미만 → "방금"
 *  - 1시간 미만 → "N분 전"
 *  - 24시간 미만 → "N시간 전"
 *  - 7일 미만 → "N일 전"
 *  - 그 외 → "YYYY-MM-DD"
 */
export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const diffSec = Math.floor((Date.now() - t) / 1000);
  if (diffSec < 60) return '방금';
  if (diffSec < 3600) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 60), 'minute');
  if (diffSec < 86400) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 3600), 'hour');
  if (diffSec < 7 * 86400) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 86400), 'day');
  return new Date(iso).toISOString().slice(0, 10);
}
```

> 명세는 datetime 문자열 형식이 `2026-04-01T00:00:00Z` 또는 `2026-04-25T06:16:48` (Z 없이도) 양쪽이 섞여있다. 라이브 응답에서도 `"createdAt":"2026-04-25T06:16:48"` (Z 없음) 형태가 확인됨. `new Date()` 가 둘 다 파싱 가능하지만 Z 없는 경우 로컬 타임존으로 해석된다는 점 인지. Phase 1 단계에서는 그대로 두고, 실 사용 시 시각 오차 발생하면 Z 보정 로직 추가.

## 검증

```bash
npm run lint
npm run build
```

타입 에러 0건, lint 경고 0건. Phase 1 자체는 UI 변경 없음 → Playwright 불필요.

수동: `npm run dev` 후 브라우저 콘솔에서 호출 가능 여부 (사용 안 해도 import 만 시켜서 빌드 통과 확인).

## 완료 조건

- [ ] `lib/api/chatSessions.ts`, `lib/api/simulations.ts` 생성, 명세 필드 모두 타입에 반영됨
- [ ] `lib/utils.ts` 에 `formatRelativeTime` 추가, 단위 테스트 없이도 manually 검증 (예: 5분 전 ISO 입력 → "5분 전" 반환)
- [ ] `npm run build` 통과
- [ ] commit: `feat(api): add chatSessions and simulations API modules (#H1-1)`

## 다음 Phase

[Phase 2 — SessionListCard 컴포넌트](phase-2-session-list-card.md)
