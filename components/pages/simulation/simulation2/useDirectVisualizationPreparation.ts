'use client';

import { useCallback, useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { subscribeVisualizationRefresh } from '@/components/simulation/viewer/visualizationRefresh';
import type { ResultDetail } from '@/lib/api/results';
import { normalizeApiError } from '@/lib/api/errors';
import { resolveResultVisualizationFields } from '@/components/simulation/viewer/visualizationFields';
import { toWorkflowErrorDetails } from './workflowHelpers';
import type { WorkflowState, VisualizationPreparationState } from './workflowTypes';

export interface OpenVisualizationOptions {
  activateVisualizationView?: boolean;
  selectOwningJob?: boolean;
  forceRefresh?: boolean;
  initialOutputTimestep?: number;
  /** External restoration identity; returning false cancels late publications. */
  isCurrent?: () => boolean;
}

type OpenDirectVisualization = (
  resultId: string,
  preferredField?: string | null,
  knownDetail?: ResultDetail | null,
  options?: OpenVisualizationOptions,
) => Promise<ResultDetail | null>;

interface PreparationOptions {
  workflow: WorkflowState;
  selectedResultField: string | null;
  visualizationDetailRequestGenerationRef: MutableRefObject<number>;
  sidebarWorkflowIdentityRef: MutableRefObject<{ chatSessionId: string | null; simulationId: string | null }>;
  visualizationPaneTimestepsRef: MutableRefObject<Array<number | null>>;
  setWorkflow: Dispatch<SetStateAction<WorkflowState>>;
  setVisualizationPreparationState: Dispatch<SetStateAction<VisualizationPreparationState>>;
  setVisualizationPaneTimesteps: Dispatch<SetStateAction<Array<number | null>>>;
  setSelectedResultField: Dispatch<SetStateAction<string | null>>;
  setVisualizationPaneFields: Dispatch<SetStateAction<Array<string | null>>>;
  clearVisualizationPaneDerivedState: () => void;
  loadResultDetail: (resultId: string) => Promise<ResultDetail>;
  setWorkbenchTab: (tab: 'results') => void;
  statusLabels: { visualizing: string; ready: string };
  t: (key: string) => string;
}

function pickDefaultVisualizationField(fields: string[], preferredField?: string | null): string | null {
  if (preferredField && fields.includes(preferredField)) return preferredField;
  return fields.find(field => field === 'phase') ?? fields[0] ?? null;
}

/** Owns early field publication and refresh errors without discarding a usable viewer.
 * The page owns session/selection invalidation through the shared generation ref.
 */
export function useDirectVisualizationPreparation({
  workflow, selectedResultField, visualizationDetailRequestGenerationRef,
  sidebarWorkflowIdentityRef, visualizationPaneTimestepsRef, setWorkflow,
  setVisualizationPreparationState, setVisualizationPaneTimesteps, setSelectedResultField,
  setVisualizationPaneFields, clearVisualizationPaneDerivedState, loadResultDetail,
  setWorkbenchTab, statusLabels, t,
}: PreparationOptions): OpenDirectVisualization {
  const openVisualization = useCallback(async (
    resultId: string,
    preferredField: string | null = null,
    knownDetail: ResultDetail | null = null,
    options: OpenVisualizationOptions = {},
  ): Promise<ResultDetail | null> => {
    if (options.isCurrent?.() === false) return null;
    const requestGeneration = visualizationDetailRequestGenerationRef.current + 1;
    visualizationDetailRequestGenerationRef.current = requestGeneration;
    const requestIdentity = {
      chatSessionId: sidebarWorkflowIdentityRef.current.chatSessionId,
      simulationId: sidebarWorkflowIdentityRef.current.simulationId,
    };
    const isCurrentRequest = () => (
      options.isCurrent?.() !== false
      && visualizationDetailRequestGenerationRef.current === requestGeneration
      && sidebarWorkflowIdentityRef.current.chatSessionId === requestIdentity.chatSessionId
      && sidebarWorkflowIdentityRef.current.simulationId === requestIdentity.simulationId
    );
    const startedAt = Date.now();
    const isSameResult = workflow.visualizationResultId === resultId
      && workflow.visualizationStatus === 'active';
    const desiredField = preferredField ?? (isSameResult ? selectedResultField : null);
    let hasUsableFields = isSameResult && selectedResultField !== null;
    setVisualizationPreparationState({
      phase: 'loading',
      resultId,
      startedAt,
      lastCheckedAt: null,
      lastError: null,
    });
    setWorkflow(prev => ({ ...prev, stage: 'visualizing', currentStep: statusLabels.visualizing }));
    if (!isSameResult || options.initialOutputTimestep !== undefined) {
      const emptyTimesteps = options.initialOutputTimestep !== undefined ? Array(4).fill(options.initialOutputTimestep) : [null, null, null, null];
      visualizationPaneTimestepsRef.current = emptyTimesteps;
      setVisualizationPaneTimesteps(emptyTimesteps);
      clearVisualizationPaneDerivedState();
    }
    const publishFields = (fieldCandidates: string[]) => {
      if (!isCurrentRequest()) return;
      const field = pickDefaultVisualizationField(fieldCandidates, desiredField);
      if (!field) return;
      hasUsableFields = true;
      setSelectedResultField(field);
      setVisualizationPaneFields(previous => isSameResult && options.initialOutputTimestep === undefined
        ? previous.map(value => value && fieldCandidates.includes(value) ? value : field)
        : [field, field, field, field]);
      setWorkflow(prev => ({
        ...prev,
        visualizationResultId: resultId,
        visualizableResultId: resultId,
        visualizationAvailability: 'available',
        visualizationStatus: 'active',
        fieldsAvailable: fieldCandidates,
        stage: 'ready',
        currentStep: statusLabels.ready,
        error: null,
        errorDetails: null,
      }));
    };
    // A previously selected field can mount the viewer before detail/live fields settle.
    if (desiredField) publishFields(isSameResult && workflow.fieldsAvailable.length > 0
      ? workflow.fieldsAvailable : [desiredField]);
    try {
      const resultDetail = !options.forceRefresh && knownDetail?.resultId === resultId
        ? knownDetail
        : await loadResultDetail(resultId);
      if (!isCurrentRequest()) return null;

      const fieldCandidates = await resolveResultVisualizationFields(resultDetail, publishFields, options.forceRefresh);
      if (!isCurrentRequest()) return null;
      const field = pickDefaultVisualizationField(fieldCandidates, desiredField);
      if (!field) {
        setVisualizationPreparationState({
          phase: 'failed',
          resultId,
          startedAt,
          lastCheckedAt: Date.now(),
          lastError: t('simulation2.status.noVisualizableFields'),
        });
        setSelectedResultField(null);
        setVisualizationPaneFields([null, null, null, null]);
        setWorkflow(prev => ({
          ...prev,
          stage: 'completed',
          visualizationResultId: null,
          visualizationAvailability: 'unavailable',
          visualizationStatus: null,
          fieldsAvailable: [],
          error: t('simulation2.status.noVisualizableFields'),
          errorDetails: null,
          currentStep: t('simulation2.status.noVisualizableFields'),
        }));
        return null;
      }

      publishFields(fieldCandidates);
      setVisualizationPreparationState({
        phase: 'ready',
        resultId,
        startedAt,
        lastCheckedAt: Date.now(),
        lastError: null,
      });
      if (options.activateVisualizationView !== false) {
        setWorkbenchTab('results');
      }
      return resultDetail;
    } catch (err: unknown) {
      if (!isCurrentRequest()) return null;
      const normalized = normalizeApiError(err);
      setVisualizationPreparationState({
        phase: 'failed',
        resultId,
        startedAt,
        lastCheckedAt: Date.now(),
        lastError: normalized.userMessage,
      });
      setWorkflow(prev => ({
        ...prev,
        stage: hasUsableFields ? 'ready' : 'completed',
        visualizationResultId: hasUsableFields ? resultId : null,
        visualizationStatus: hasUsableFields ? 'active' : null,
        error: `시각화 준비 실패: ${normalized.message}`,
        errorDetails: toWorkflowErrorDetails(err),
        currentStep: normalized.userTitle,
      }));
      return null;
    }
  }, [
    clearVisualizationPaneDerivedState,
    visualizationDetailRequestGenerationRef,
    sidebarWorkflowIdentityRef,
    visualizationPaneTimestepsRef,
    setVisualizationPreparationState,
    setWorkflow,
    setVisualizationPaneTimesteps,
    setSelectedResultField,
    setVisualizationPaneFields,
    setWorkbenchTab,
    loadResultDetail,
    selectedResultField,
    statusLabels.ready,
    statusLabels.visualizing,
    t,
    workflow.fieldsAvailable,
    workflow.visualizationResultId,
    workflow.visualizationStatus,
  ]);
  useEffect(() => {
    const resultId = workflow.visualizationResultId;
    if (!resultId) return;
    return subscribeVisualizationRefresh(resultId, () => openVisualization(resultId, null, null,
      { forceRefresh: true, activateVisualizationView: false }));
  }, [openVisualization, workflow.visualizationResultId]);
  return openVisualization;
}
