import { useCallback, useEffect, useRef, useState } from 'react';
import { requestJobCheckpoint, type JobCheckpointState } from '@/lib/api/jobCheckpoints';

const pendingJobs = new Set<string>();

/** Owns async control, stale identity guards, and authoritative refresh after uncertain mutations. */
export function useJobCheckpointControl(jobId: string, onChanged?: (state: JobCheckpointState) => void) {
  const [state, setState] = useState<JobCheckpointState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const identity = useRef(jobId);
  const sequence = useRef(0);
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;
  useEffect(() => {
    identity.current = jobId;
    sequence.current += 1;
    setState(null); setBusy(false); setError(null);
    return () => { sequence.current += 1; };
  }, [jobId]);

  const run = useCallback(async (action: 'checkpoints' | 'pause' | 'resume') => {
    if (pendingJobs.has(jobId)) return;
    const token = ++sequence.current;
    pendingJobs.add(jobId);
    setBusy(true); setError(null);
    try {
      const response = await requestJobCheckpoint(jobId, action);
      if (token !== sequence.current || identity.current !== jobId) return;
      setState(response);
      onChangedRef.current?.(response);
    } catch (failure) {
      if (token !== sequence.current || identity.current !== jobId) return;
      setError(failure);
      // A timeout does not mean the MPI operation failed. Read before allowing another mutation.
      if (action !== 'checkpoints') {
        try {
          const actual = await requestJobCheckpoint(jobId, 'checkpoints');
          if (token === sequence.current && identity.current === jobId) {
            setState(actual); onChangedRef.current?.(actual);
          }
        } catch { /* Keep the original visible failure and explicit refresh action. */ }
      }
    } finally {
      pendingJobs.delete(jobId);
      if (token === sequence.current && identity.current === jobId) setBusy(false);
    }
  }, [jobId]);
  return { state, busy, error, run };
}
