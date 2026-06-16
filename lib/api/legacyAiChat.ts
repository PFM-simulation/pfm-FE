export interface LegacyAiChatResponse {
  simulation_type?: string;
  params?: unknown;
  reasoning: string | null;
  [key: string]: unknown;
}

export interface LegacyAiChatErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export class LegacyAiChatError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(status: number, body: LegacyAiChatErrorBody) {
    super(body.error.message);
    this.name = 'LegacyAiChatError';
    this.code = body.error.code;
    this.status = status;
    this.details = body.error.details;
  }
}

export const LEGACY_AI_CHAT_TIMEOUT_MS = 10 * 60 * 1000;

const INVALID_JSON_PAYLOAD = Symbol('invalid-json-payload');

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function asDetails(value: unknown): Record<string, unknown> | undefined {
  if (isRecord(value)) return value;
  if (value === undefined || value === null) return undefined;
  return { legacyDetails: value };
}

async function readJsonPayload(res: Response): Promise<unknown | typeof INVALID_JSON_PAYLOAD> {
  const text = await res.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return INVALID_JSON_PAYLOAD;
  }
}

function normalizeLegacyAiChatErrorBody(status: number, payload: unknown): LegacyAiChatErrorBody {
  if (payload === INVALID_JSON_PAYLOAD) {
    return {
      error: {
        code: 'UNKNOWN_ERROR',
        message: `AI chat response was not valid JSON (HTTP ${status}).`,
      },
    };
  }

  if (isRecord(payload) && isRecord(payload.error)) {
    const { error } = payload;
    if (typeof error.code === 'string' && typeof error.message === 'string') {
      return {
        error: {
          code: error.code,
          message: error.message,
          details: asDetails(error.details),
        },
      };
    }
  }

  if (isRecord(payload) && typeof payload.error === 'string') {
    return {
      error: {
        code: 'UNKNOWN_ERROR',
        message: payload.error,
        details: asDetails(payload.details),
      },
    };
  }

  return {
    error: {
      code: 'UNKNOWN_ERROR',
      message: `AI chat request failed (HTTP ${status}).`,
      details: asDetails(payload),
    },
  };
}

function normalizeLegacyAiChatResponse(payload: unknown): LegacyAiChatResponse {
  if (payload === INVALID_JSON_PAYLOAD || !isRecord(payload)) {
    throw new LegacyAiChatError(200, {
      error: {
        code: 'UPSTREAM_REQUEST_ERROR',
        message: 'AI chat response was not a JSON object.',
      },
    });
  }

  return {
    ...payload,
    reasoning: typeof payload.reasoning === 'string' ? payload.reasoning : null,
  };
}

export async function askLegacySimulationAssistant(
  message: string,
): Promise<LegacyAiChatResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort(new DOMException('Legacy AI chat request timed out', 'TimeoutError'));
  }, LEGACY_AI_CHAT_TIMEOUT_MS);

  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
    signal: controller.signal,
  }).finally(() => clearTimeout(timeout));

  const payload = await readJsonPayload(res);

  if (!res.ok) {
    throw new LegacyAiChatError(res.status, normalizeLegacyAiChatErrorBody(res.status, payload));
  }

  return normalizeLegacyAiChatResponse(payload);
}
