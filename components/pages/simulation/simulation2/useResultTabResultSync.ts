'use client';

import { useEffect, useRef, useState } from 'react';

import type { SimulationResultListSnapshot } from '@/components/simulation/sessions/useSimulationJobResults';

interface ResultTabResultSyncRequirement {
  identityKey: string;
  minimumRequestSeq: number;
}

interface UseResultTabResultSyncOptions {
  enabled: boolean;
  chatSessionId: string | null;
  simulationId: string | null;
  resultsSnapshot: SimulationResultListSnapshot | null;
  refreshResults: (eventKey: string) => Promise<SimulationResultListSnapshot | null>;
}

/**
 * Result 탭에 진입할 때마다 현재 Simulation의 Result 목록을 새로 동기화한다.
 * 동시에 더 최신 조회가 시작된 경우에도 request sequence를 기준으로 동기화 완료로 인정한다.
 */
export function useResultTabResultSync({
  enabled,
  chatSessionId,
  simulationId,
  resultsSnapshot,
  refreshResults,
}: UseResultTabResultSyncOptions): boolean {
  const identityKey = enabled && simulationId
    ? [chatSessionId ?? 'no-session', simulationId].join(':')
    : null;
  const resultsSnapshotRef = useRef(resultsSnapshot);
  const [requirement, setRequirement] = useState<ResultTabResultSyncRequirement | null>(null);
  resultsSnapshotRef.current = resultsSnapshot;

  useEffect(() => {
    if (!identityKey || !simulationId) {
      setRequirement(null);
      return;
    }

    const currentSnapshot = resultsSnapshotRef.current;
    const currentRequestSeq = currentSnapshot?.simulationId === simulationId
      ? currentSnapshot.requestSeq
      : 0;
    setRequirement({
      identityKey,
      minimumRequestSeq: currentRequestSeq + 1,
    });
    void refreshResults(`result-tab:${identityKey}`);
  }, [identityKey, refreshResults, simulationId]);

  return !!identityKey
    && resultsSnapshot?.simulationId === simulationId
    // A known Result is usable while the entry refresh is pending or failed.
    // Discovery without a snapshot still waits for an authoritative response.
    && (resultsSnapshot.items.length > 0 || (
      requirement?.identityKey === identityKey
      && resultsSnapshot.requestSeq >= requirement.minimumRequestSeq
    ));
}
