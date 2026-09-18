import { useCallback, useState } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWorkspaceJobNavigation, type WorkspaceJobNavigationRequest } from '@/components/pages/simulation/simulation2/useWorkspaceJobNavigation';
import type { WorkbenchTab } from '@/components/simulation/workbench/types';

const jobIds = new Set(['job-one', 'job-two']);
const onUnavailableJob = vi.fn();
const defaults = { sessionId: 'session', simulationId: 'simulation', isRestoring: false, hasJobsSnapshot: true, activeTab: 'chat' as WorkbenchTab, jobIds };
type Options = Omit<typeof defaults, 'simulationId'> & { simulationId: string | null };

function useNavigation(options: Options) {
  const [request, setRequest] = useState<WorkspaceJobNavigationRequest | null>(null);
  const [targetJobId, setTargetJobId] = useState<string | null>('job-one');
  const onSelectJob = useCallback((jobId: string) => setTargetJobId(jobId), []);
  const viewedJobId = useWorkspaceJobNavigation({ ...options, request, setRequest, targetJobId, onSelectJob, onUnavailableJob });
  return { request, setRequest, targetJobId, setTargetJobId, viewedJobId };
}
const request = (requestId: number, jobId = 'job-two', sessionId = 'session', simulationId = 'simulation'): WorkspaceJobNavigationRequest => ({ requestId, jobId, sessionId, simulationId });

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('workspace Job selection and viewed identity', () => {
  it('does not highlight a default/monitoring Job before execution is opened', () => {
    const { result } = renderHook(() => useNavigation(defaults));
    expect(result.current.targetJobId).toBe('job-one');
    expect(result.current.viewedJobId).toBeNull();
  });

  it('opens the requested Job even without any Result and retains its highlight on return to chat', () => {
    const { result, rerender } = renderHook(useNavigation, { initialProps: defaults });
    act(() => result.current.setRequest(request(1)));
    expect(result.current.targetJobId).toBe('job-two');
    expect(result.current.request).toBeNull();
    rerender({ ...defaults, activeTab: 'results' });
    expect(result.current.viewedJobId).toBe('job-two');
    rerender(defaults);
    expect(result.current.viewedJobId).toBe('job-two');
  });

  it('waits for the exact session and authoritative Job list, applying only the latest click', () => {
    const { result, rerender } = renderHook(useNavigation, { initialProps: defaults });
    act(() => result.current.setRequest(request(1, 'job-one', 'other', 'other-simulation')));
    expect(result.current.request?.requestId).toBe(1);
    act(() => result.current.setRequest(request(2, 'job-two', 'other', 'other-simulation')));
    rerender({ ...defaults, activeTab: 'results', sessionId: 'other', simulationId: 'other-simulation', isRestoring: true });
    expect(result.current.viewedJobId).toBeNull();
    rerender({ ...defaults, activeTab: 'results', sessionId: 'other', simulationId: 'other-simulation', hasJobsSnapshot: false });
    expect(result.current.request?.requestId).toBe(2);
    rerender({ ...defaults, activeTab: 'results', sessionId: 'other', simulationId: 'other-simulation' });
    expect(result.current.targetJobId).toBe('job-two');
    expect(result.current.viewedJobId).toBe('job-two');
    expect(result.current.request).toBeNull();
  });

  it('tracks execution selector changes and clears the marker when no Job is open', () => {
    const { result } = renderHook(() => useNavigation({ ...defaults, activeTab: 'results' }));
    expect(result.current.viewedJobId).toBe('job-one');
    act(() => result.current.setTargetJobId('job-two'));
    expect(result.current.viewedJobId).toBe('job-two');
    act(() => result.current.setTargetJobId(null));
    expect(result.current.viewedJobId).toBeNull();
  });

  it('does not carry a remembered marker into another session or resurrect it on return', () => {
    const { result, rerender } = renderHook(useNavigation, { initialProps: { ...defaults, activeTab: 'results' as WorkbenchTab } });
    expect(result.current.viewedJobId).toBe('job-one');
    rerender({ ...defaults, sessionId: 'other' });
    expect(result.current.viewedJobId).toBeNull();
    rerender(defaults);
    expect(result.current.viewedJobId).toBeNull();
  });

  it('clears a deleted Job and reports an unavailable click without selecting it', () => {
    const { result, rerender } = renderHook(useNavigation, { initialProps: { ...defaults, activeTab: 'results' as WorkbenchTab } });
    rerender({ ...defaults, jobIds: new Set() });
    expect(result.current.viewedJobId).toBeNull();
    act(() => result.current.setRequest(request(1, 'deleted')));
    expect(onUnavailableJob).toHaveBeenCalledOnce();
    expect(result.current.request).toBeNull();
    expect(result.current.targetJobId).toBe('job-one');
    expect(result.current.viewedJobId).toBeNull();
  });
});
