import { PFM_AUTH_SESSION_STATE_PREFIX } from '@/lib/authTokenStorage';

const FEEDBACK_PROMPT_DEFERRALS_STORAGE_KEY = 'pfm-feedback-prompt-deferrals-v1';
const FEEDBACK_PROMPT_SESSION_ID_STORAGE_KEY =
  `${PFM_AUTH_SESSION_STATE_PREFIX}feedback-prompt-session-id`;
const FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION = 1;
const MAX_RETAINED_LOGIN_SESSIONS = 8;

interface FeedbackPromptSessionDeferrals {
  jobIds: string[];
  updatedAt: number;
}

interface FeedbackPromptDeferralStore {
  version: typeof FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION;
  sessions: Record<string, FeedbackPromptSessionDeferrals>;
}

function getBrowserStorage(type: 'local' | 'session'): Storage | null {
  if (typeof window === 'undefined') return null;

  try {
    return type === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function createFeedbackPromptSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function getOrCreateFeedbackPromptSessionId(): string | null {
  const storage = getBrowserStorage('session');
  if (!storage) return null;

  try {
    const storedSessionId = storage.getItem(FEEDBACK_PROMPT_SESSION_ID_STORAGE_KEY);
    if (storedSessionId) return storedSessionId;

    const sessionId = createFeedbackPromptSessionId();
    storage.setItem(FEEDBACK_PROMPT_SESSION_ID_STORAGE_KEY, sessionId);
    return sessionId;
  } catch {
    return null;
  }
}

function isFeedbackPromptSessionDeferrals(
  value: unknown,
): value is FeedbackPromptSessionDeferrals {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Partial<FeedbackPromptSessionDeferrals>;
  return Array.isArray(candidate.jobIds)
    && candidate.jobIds.every(jobId => typeof jobId === 'string' && jobId.length > 0)
    && typeof candidate.updatedAt === 'number'
    && Number.isFinite(candidate.updatedAt);
}

function readFeedbackPromptDeferralStore(storage: Storage): FeedbackPromptDeferralStore {
  try {
    const serialized = storage.getItem(FEEDBACK_PROMPT_DEFERRALS_STORAGE_KEY);
    if (!serialized) {
      return { version: FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION, sessions: {} };
    }

    const parsed = JSON.parse(serialized) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return { version: FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION, sessions: {} };
    }

    const candidate = parsed as Partial<FeedbackPromptDeferralStore>;
    if (
      candidate.version !== FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION
      || !candidate.sessions
      || typeof candidate.sessions !== 'object'
      || Array.isArray(candidate.sessions)
    ) {
      return { version: FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION, sessions: {} };
    }

    const sessions = Object.fromEntries(
      Object.entries(candidate.sessions)
        .filter((entry): entry is [string, FeedbackPromptSessionDeferrals] => (
          entry[0].length > 0 && isFeedbackPromptSessionDeferrals(entry[1])
        )),
    );
    return { version: FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION, sessions };
  } catch {
    return { version: FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION, sessions: {} };
  }
}

function retainRecentLoginSessions(
  sessions: Record<string, FeedbackPromptSessionDeferrals>,
): Record<string, FeedbackPromptSessionDeferrals> {
  return Object.fromEntries(
    Object.entries(sessions)
      .sort((left, right) => right[1].updatedAt - left[1].updatedAt)
      .slice(0, MAX_RETAINED_LOGIN_SESSIONS),
  );
}

/** Returns whether the current login session deferred this Job's feedback prompt. */
export function hasDeferredFeedbackPromptForJob(jobId: string): boolean {
  const storage = getBrowserStorage('local');
  const sessionId = getOrCreateFeedbackPromptSessionId();
  if (!storage || !sessionId) return false;

  const sessionDeferrals = readFeedbackPromptDeferralStore(storage).sessions[sessionId];
  return sessionDeferrals?.jobIds.includes(jobId) === true;
}

/** Records the Later action for a Job within the current login session. */
export function deferFeedbackPromptForJob(jobId: string): void {
  const storage = getBrowserStorage('local');
  const sessionId = getOrCreateFeedbackPromptSessionId();
  if (!storage || !sessionId) return;

  const store = readFeedbackPromptDeferralStore(storage);
  const currentJobIds = store.sessions[sessionId]?.jobIds ?? [];
  const jobIds = currentJobIds.includes(jobId)
    ? currentJobIds
    : [...currentJobIds, jobId];
  const sessions = retainRecentLoginSessions({
    ...store.sessions,
    [sessionId]: {
      jobIds,
      updatedAt: Date.now(),
    },
  });

  try {
    storage.setItem(FEEDBACK_PROMPT_DEFERRALS_STORAGE_KEY, JSON.stringify({
      version: FEEDBACK_PROMPT_DEFERRAL_STORE_VERSION,
      sessions,
    } satisfies FeedbackPromptDeferralStore));
  } catch {
    // Storage denial/quota must not block the feedback dialog's normal close behavior.
  }
}
