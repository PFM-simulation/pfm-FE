import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '../authSessionEvents';

const waiting = new Set<() => void>();
let active = 0;

/** PC와 모바일의 파일 저장 및 차트 요청은 본문 소비가 끝날 때까지 같은 두 슬롯을 사용한다. */
export async function withCsvSlot<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  const epoch = getAuthSessionEpoch();
  if (active < 2) {
    active++;
  } else {
    if (waiting.size >= 16) throw new Error('CSV 대기열이 가득 찼습니다. 잠시 후 다시 시도해 주세요.');
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        waiting.delete(resume);
        signal.removeEventListener('abort', abort);
        unsubscribe();
        clearTimeout(timer);
      };
      const cancel = (reason: unknown) => { cleanup(); reject(reason); };
      const abort = () => cancel(signal.reason);
      const resume = () => { cleanup(); resolve(); };
      const unsubscribe = subscribeAuthSessionChanged(() => cancel(new DOMException('Session changed', 'AbortError')));
      const timer = setTimeout(() => cancel(new DOMException('CSV queue timed out', 'TimeoutError')), 30_000);
      signal.addEventListener('abort', abort, { once: true });
      waiting.add(resume);
    });
  }
  try {
    signal.throwIfAborted();
    if (epoch !== getAuthSessionEpoch()) throw new DOMException('Session changed', 'AbortError');
    return await run();
  } finally {
    const next = waiting.values().next().value;
    if (next) next();
    else active--;
  }
}
