'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { getJob } from '@/lib/api/jobs';
import { getInterfaceThicknessState, type InterfaceThicknessState } from '@/lib/api/interfaceThickness';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

/** 목록은 상태만 읽으며 버튼으로 접수한 평가의 진행률을 갱신한다. */
export function useQualityBadge(resultId: string | null | undefined, jobId?: string) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const identity = resultId ?? jobId ?? '';
  const [value, setValue] = useState<{id: string; epoch: number; state: InterfaceThicknessState | null; failed: boolean} | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let sequence = 0;
    let resolvedId = resultId;
    const poll = async () => {
      const request = ++sequence;
      clearTimeout(timer);
      let delay = 5000;
      try {
        if (!resolvedId && jobId) {
          const job = await getJob(jobId, {sync: false}, {signal: controller.signal});
          resolvedId = job.resultId;
        }
        const state = resolvedId ? await getInterfaceThicknessState(resolvedId, controller.signal) : null;
        if (controller.signal.aborted || request !== sequence) return;
        setValue({id: identity, epoch, state, failed: false});
        if (!state || !['queued', 'running'].includes(state.status)) return;
      } catch {
        if (controller.signal.aborted || request !== sequence) return;
        setValue({id: identity, epoch, state: null, failed: true});
        delay = 30000;
      }
      timer = setTimeout(() => void poll(), delay);
    };
    const refresh = () => void poll();
    window.addEventListener('focus', refresh);
    window.addEventListener('pfm-quality-updated', refresh);
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pfm-quality-updated', refresh);
    };
  }, [resultId, jobId, identity, epoch]);
  return value?.id === identity && value.epoch === epoch ? value : null;
}
