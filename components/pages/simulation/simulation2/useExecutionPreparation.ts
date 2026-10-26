'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSimulation, prepareSimulationExecution, type SimulationDetail } from '@/lib/api/simulations';
import { normalizeApiError } from '@/lib/api/errors';
import {
  executionInputSnapshot, executionReviewValues, preparationMatchesOptions,
  type ExecutionOptions, type ExecutionReviewValue,
} from './executionPreparation';

interface PreparationReview {
  detail: SimulationDetail;
  values: ExecutionReviewValue[];
  options: ExecutionOptions;
}

interface Options {
  simulationId: string | null;
  chatSessionId: string | null;
  parameters: Record<string, unknown>;
  tdbFile: string | null;
  blocked: boolean;
  onPrepared: (detail: SimulationDetail) => void;
  acquireLock: () => () => void;
}

/** Owns preparation requests and stale-response guards. It never imports a Job submit adapter. */
export function useExecutionPreparation(options: Options) {
  const [review, setReview] = useState<PreparationReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mpiSelectionOpen, setMpiSelectionOpen] = useState(false);
  const latest = useRef(options);
  latest.current = options;
  const operation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const snapshot = executionInputSnapshot(options.parameters);
  const scope = JSON.stringify([options.simulationId, options.chatSessionId, snapshot, options.tdbFile]);
  const currentScope = useRef(scope);
  currentScope.current = scope;

  const cancel = useCallback(() => {
    operation.current += 1;
    pending.current?.abort();
    pending.current = null;
    setReview(null); setBusy(false); setError(null); setMpiSelectionOpen(false);
  }, []);

  useEffect(() => { cancel(); return () => { operation.current += 1; pending.current?.abort(); }; }, [scope, cancel]);
  useEffect(() => { if (options.blocked) cancel(); }, [options.blocked, cancel]);

  const startRequest = () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const sequence = ++operation.current;
    const requestScope = currentScope.current;
    const isCurrent = () => !controller.signal.aborted && operation.current === sequence
      && currentScope.current === requestScope && !latest.current.blocked;
    setBusy(true); setError(null);
    return { controller, isCurrent };
  };

  const validateDisplayed = (detail: SimulationDetail) => {
    const current = latest.current;
    if (detail.simulationId !== current.simulationId || detail.chatSessionId !== current.chatSessionId
      || executionInputSnapshot(detail.parameters) !== executionInputSnapshot(current.parameters)) {
      throw new Error('저장된 입력이 바뀌었습니다. 현재 파라미터를 다시 확인해 주세요.');
    }
    if (!detail.executionPreparation?.snapshotFingerprint || detail.executionPreparation.state === 'not_required') {
      throw new Error('이 입력은 별도 실행 준비 대상이 아닙니다. 저장된 준비 상태를 다시 확인해 주세요.');
    }
  };

  const open = async (mpiNodes?: string[]) => {
    if (!latest.current.simulationId || latest.current.blocked || busy) return;
    const { controller, isCurrent } = startRequest();
    try {
      const detail = await getSimulation(latest.current.simulationId, { signal: controller.signal });
      if (!isCurrent()) return;
      validateDisplayed(detail);
      const values = executionReviewValues(detail);
      if (!values) throw new Error('검토 항목과 저장된 값이 일치하는지 먼저 확인해 주세요.');
      setReview({ detail, values, options: { tdbFile: latest.current.tdbFile,
        mpiNodes: mpiNodes ?? detail.executionPreparation?.mpiNodes ?? [] } });
    } catch (cause) {
      if (isCurrent()) setError(cause instanceof Error ? cause.message : normalizeApiError(cause).userMessage);
    } finally { if (isCurrent()) setBusy(false); }
  };

  const prepare = async () => {
    if (!review || busy || latest.current.blocked || !latest.current.simulationId) return;
    const approved = review;
    const { controller, isCurrent } = startRequest();
    const releaseLock = latest.current.acquireLock();
    try {
      const current = await getSimulation(approved.detail.simulationId, { signal: controller.signal });
      if (!isCurrent()) return;
      validateDisplayed(current);
      if (current.executionPreparation?.snapshotFingerprint !== approved.detail.executionPreparation?.snapshotFingerprint
        || JSON.stringify(current.executionPreparation?.requiredReviewInputNames) !== JSON.stringify(approved.detail.executionPreparation?.requiredReviewInputNames)) {
        throw new Error('검토 대상이 바뀌었습니다. 실행 준비를 다시 열어 값을 확인해 주세요.');
      }
      const detail = await prepareSimulationExecution(current.simulationId, {
        expectedSnapshotFingerprint: current.executionPreparation!.snapshotFingerprint!,
        reviewedInputNames: approved.values.map(value => value.inputName),
        ...approved.options,
      }, { signal: controller.signal });
      if (!isCurrent()) return;
      validateDisplayed(detail);
      if (detail.executionPreparation?.snapshotFingerprint !== current.executionPreparation?.snapshotFingerprint
        || !detail.isExecutable || !preparationMatchesOptions(detail.executionPreparation, approved.options)) {
        throw new Error('실행 준비 결과를 확인해 주세요. 시뮬레이션은 제출하지 않았습니다.');
      }
      setReview(null);
      latest.current.onPrepared(detail);
    } catch (cause) {
      if (isCurrent()) setError(cause instanceof Error ? cause.message : normalizeApiError(cause).userMessage);
    } finally { releaseLock(); if (isCurrent()) setBusy(false); }
  };

  return { review, busy, error, reportError: setError, open, prepare, cancel, mpiSelectionOpen, setMpiSelectionOpen,
    setMpiNodes: (mpiNodes: string[]) => { setReview(value => value ? { ...value, options: { ...value.options, mpiNodes } } : value); setMpiSelectionOpen(false); } };
}
