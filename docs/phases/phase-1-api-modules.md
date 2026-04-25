# Phase 1 — API 래퍼 모듈 분리

## 목적

명세 §"GET /chat-sessions" 등 신규 호출이 필요한 엔드포인트를 위해 `lib/api/` 디렉터리를 만들고 타입·호출 함수를 모듈화한다. Phase 2 이후 모든 컴포넌트가 이 모듈을 통해서만 서버를 호출한다.

## 변경 대상 파일

| 파일 | 종류 | 비고 |
|---|---|---|
| `lib/api/chatSessions.ts` | **신규** | 채팅 세션 관련 호출 |
| `lib/api/simulations.ts` | **신규** | 시뮬레이션 관련 호출 |
| `lib/utils.ts` | **수정** | `formatRelativeTime` 추가 |
| `lib/apiClient.ts` | **수정** | 422 envelope 가드 1줄 추가 (audit §3-2 / 리뷰 §2-4) |

기존 `lib/apiClient.ts` 의 `apiRequest`/`ApiError` 는 그대로 재사용하되, FastAPI 기본 422 응답(`{detail: [...]}`) 형태에 대한 가드 1줄만 추가한다.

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
 *
 * 서버는 Z 없는 ISO (`2026-04-25T06:16:48`) 도 반환 → 로컬 타임존으로 잘못 해석되는 것을 방지하기 위해 UTC 보정.
 */
export function formatRelativeTime(input: string | null | undefined): string {
  if (!input) return '';
  // Normalize: 서버가 Z/offset 없는 naive ISO 를 반환하면 UTC 로 간주.
  const normalized =
    input.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(input) ? input : input + 'Z';
  const t = new Date(normalized).getTime();
  if (Number.isNaN(t)) return '';
  const diffSec = Math.floor((Date.now() - t) / 1000);
  if (diffSec < 60) return '방금';
  if (diffSec < 3600) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 60), 'minute');
  if (diffSec < 86400) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 3600), 'hour');
  if (diffSec < 7 * 86400) return REL_TIME_FORMATTER.format(-Math.floor(diffSec / 86400), 'day');
  return new Date(normalized).toISOString().slice(0, 10);
}
```

> 명세는 datetime 형식이 `2026-04-01T00:00:00Z` 와 `2026-04-25T06:16:48` (Z 없음) 양쪽 섞여 있다. 라이브 응답에서 후자 확인됨. Z 가 없으면 `new Date()` 가 **로컬 타임존**으로 해석 → KST(UTC+9)에서 9시간 미래로 인식되어 `Date.now() - t` 가 음수가 되고 `'방금'` 으로 잘못 표시. 첫 줄의 `normalized` 보정으로 즉시 처리.

### 4. `lib/apiClient.ts` 수정 — 422 envelope 가드

[lib/apiClient.ts:48-59](../../lib/apiClient.ts#L48-L59) 가 `body.error.code` 만 파싱한다. FastAPI 기본 422 응답은 `{detail: [...]}` 형식이라 `body.error` 가 undefined → `new ApiError(status, body)` 생성자 안에서 `body.error.message` 접근하다 throw → 외부 catch 가 일반 Error 로 잡아 `instanceof ApiError` 분기 무력화.

다음 1줄 가드를 `body = await res.json()` 직후, `throw new ApiError(...)` 직전에 추가한다.

```ts
if (!res.ok) {
  let body: ApiErrorBody;
  try {
    body = await res.json();
  } catch {
    body = {
      error: {
        code: 'UNKNOWN_ERROR',
        message: `요청 실패 (HTTP ${res.status})`,
      },
    };
  }
  // ↓ 추가: FastAPI 기본 422 (`{detail: [...]}`) 또는 envelope 깨진 응답 가드
  if (!body || typeof body !== 'object' || !(body as any).error) {
    body = {
      error: {
        code: 'UNKNOWN_ERROR',
        message: `요청 실패 (HTTP ${res.status})`,
        details: body as any,
      },
    };
  }
  throw new ApiError(res.status, body);
}
```

> 신규 GET 엔드포인트(Phase 1) 자체는 422 발생 가능성 낮으나, Phase 3 의 `?session=invalid-uuid` 같은 케이스에서 일관된 `ApiError` 처리를 보장하기 위해 Phase 1 시점에 처리. audit §3-2 가 지적한 회원가입 422 시 `Cannot read properties of undefined` 위험도 함께 해소.

## 검증

```bash
npm run lint
npm run build
```

타입 에러 0건, lint 경고 0건. Phase 1 자체는 UI 변경 없음 → Playwright 불필요.

수동: `npm run dev` 후 브라우저 콘솔에서 호출 가능 여부 (사용 안 해도 import 만 시켜서 빌드 통과 확인).

## 완료 조건

- [ ] `lib/api/chatSessions.ts`, `lib/api/simulations.ts` 생성, 명세 필드 모두 타입에 반영됨
- [ ] `lib/utils.ts` 에 `formatRelativeTime` 추가 + Z 보정 포함, manually 검증
  - Z 없는 ISO (`'2026-04-25T06:16:48'`, 5분 전 시각) → `'5분 전'` 반환 (KST 환경에서)
- [ ] `lib/apiClient.ts` 에 422 envelope 가드 추가, 의도적으로 `apiRequest('/invalid')` 호출 시 `instanceof ApiError === true`
- [ ] `npm run build` 통과
- [ ] commit: `feat(api): add chatSessions and simulations API modules (#H1-1)`

## 다음 Phase

[Phase 2 — SessionListCard 컴포넌트](phase-2-session-list-card.md)
