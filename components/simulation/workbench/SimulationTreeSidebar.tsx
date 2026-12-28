'use client';

import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Check,
  ListChecks,
  Loader,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type Dispatch,
  type SetStateAction,
} from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  type ChatSessionDeletionType,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type UpdateChatSessionResponse,
} from '@/lib/api/chatSessions';
import { normalizeApiError } from '@/lib/api/errors';
import {
  isActiveJobStatus,
  listSimulationJobs,
  type JobStatus,
  type JobSummary,
} from '@/lib/api/jobs';
import { subscribeSimulationEvents } from '@/lib/api/resourceEvents';
import {
  getSimulation,
  type SimulationDetail,
  type SimulationStatus,
  type SimulationSummary,
} from '@/lib/api/simulations';
import { formatRelativeTime } from '@/lib/utils';
import { BulkSessionDeleteDialog } from '@/components/simulation/sessions/BulkSessionDeleteDialog';
import { SessionDeleteDialog } from '@/components/simulation/sessions/SessionListView';
import type { BulkChatSessionDeleteResult } from '@/components/simulation/sessions/useBulkChatSessionDeletion';
import { useChatSessions } from '@/components/simulation/sessions/useChatSessions';
import {
  useSimulationJobResults,
  type SimulationJobResultsState,
} from '@/components/simulation/sessions/useSimulationJobResults';
import { useSimulationList } from '@/components/simulation/sessions/useSimulationList';
import {
  isSimulationStatusFilter,
  SIMULATION_STATUS_COLOR_META,
  SIMULATION_STATUS_FILTERS,
  type SimulationStatusFilter,
} from './simulationStatusPresentation';
import { useViewerWorkspaceContext } from './state/ViewerWorkspaceContext';
import { ViewerWorkspaceRestoreAction } from './state/ViewerWorkspaceRestoreAction';
import { RunQualityBadge } from '@/components/simulation/run-quality/RunQualityBadge';
import type { ChatSessionNode, JobNode, SimulationNode } from './types';
import { JobVisualizationPreview } from './JobVisualizationPreview';

const JOB_TREE_PAGE_SIZE = 8;

interface SimulationTreeSidebarProps {
  currentSessionId: string | null;
  currentSimulationId: string | null;
  currentSimulationTitle: string | null;
  currentSimulationStatus: SimulationStatus | null;
  currentJobId: string | null;
  jobResults?: SimulationJobResultsState;
  refreshKey?: number;
  simulationRefreshKey?: number;
  jobResultRefreshKey?: number;
  actionsDisabled?: boolean;
  sessionMutationLockedIds?: ReadonlySet<string>;
  visualizationSelectionDisabled?: boolean;
  optimisticallyDeletingSessionId?: string | null;
  isOptimisticSessionDeletePending?: boolean;
  onSelectSession: (sessionId: string) => void;
  onSelectSimulation?: (sessionId: string, simulationId: string) => void;
  onSelectJob?: (sessionId: string, simulationId: string, job: JobNode) => void;
  onNewSession: () => void;
  onCancelJob: (
    jobId: string,
    simulationId?: string,
  ) => boolean | void | Promise<boolean | void>;
  onRenameJob?: (jobId: string, title: string, simulationId: string) => Promise<string>;
  onDeleteSessionStarted?: (session: ChatSessionSummary) => void;
  onDeleteSessionFailed?: (session: ChatSessionSummary) => void;
  onDeletedSession?: (
    session: ChatSessionSummary,
    response: DeleteChatSessionResponse,
  ) => void;
  onBulkDeleteSessionsStarted?: (
    sessions: readonly ChatSessionSummary[],
  ) => void;
  onBulkDeletedSessions?: (result: BulkChatSessionDeleteResult) => void;
  onRenamedSession?: (
    previous: ChatSessionSummary,
    updated: UpdateChatSessionResponse,
  ) => void;
}

const JOB_STATUS_META: Record<
  JobStatus,
  { label: string; className: string; Icon: ComponentType<{ className?: string }> }
> = {
  submitted: { label: 'submitted', className: 'text-[var(--pfm-status-warning,#a15c07)]', Icon: Clock },
  pending: { label: 'pending', className: 'text-[var(--pfm-status-warning,#a15c07)]', Icon: Clock },
  pausing: { label: 'pausing', className: 'text-primary', Icon: Loader },
  paused: { label: 'paused', className: 'text-muted-foreground', Icon: Clock },
  resuming: { label: 'resuming', className: 'text-primary', Icon: Loader },
  running: { label: 'running', className: 'text-[var(--pfm-status-info,#1170bd)]', Icon: Loader },
  imported: { label: 'imported', className: 'text-[var(--pfm-status-info,#1170bd)]', Icon: CheckCircle2 },
  completed: { label: 'done', className: 'text-[var(--pfm-status-success,#166a4f)]', Icon: CheckCircle2 },
  failed: { label: 'failed', className: 'text-[var(--pfm-status-danger,#b23b47)]', Icon: XCircle },
  cancelled: { label: 'cancelled', className: 'text-[var(--pfm-text-muted,#64748b)]', Icon: XCircle },
};

function toggleExpanded(setter: Dispatch<SetStateAction<Set<string>>>, id: string) {
  setter(current => {
    const next = new Set(current);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    return next;
  });
}

function toJobNode(job: JobSummary): JobNode {
  return {
    id: job.jobId,
    // 사용자가 제출 시 입력한 제목을 우선 표시하고, 빈 제목만 jobId 로 폴백한다 (백엔드 계약과 동일).
    title: job.title || job.jobId,
    status: job.status,
    createdAt: job.submittedAt,
    updatedAt: job.finishedAt ?? job.startedAt ?? job.submittedAt,
    resultId: null,
  };
}

function buildFallbackSimulationNode({
  currentSimulationId,
  currentSimulationTitle,
  currentSimulationStatus,
  jobs,
}: Pick<
  SimulationTreeSidebarProps,
  'currentSimulationId' | 'currentSimulationTitle' | 'currentSimulationStatus'
> & {
  jobs: JobNode[];
}): SimulationNode | null {
  if (!currentSimulationId || !currentSimulationStatus) return null;

  return {
    id: currentSimulationId,
    title: currentSimulationTitle || 'Simulation',
    status: currentSimulationStatus,
    jobs,
  };
}

function buildSessionNodes({
  sessions,
  simulations,
  currentSessionId,
  currentSimulationId,
  currentSimulationTitle,
  currentSimulationStatus,
  jobsBySimulationId,
  simulationSnapshotsById,
}: {
  sessions: ChatSessionSummary[];
  simulations: SimulationSummary[];
  currentSessionId: string | null;
  currentSimulationId: string | null;
  currentSimulationTitle: string | null;
  currentSimulationStatus: SimulationStatus | null;
  jobsBySimulationId: ReadonlyMap<string, JobNode[]>;
  simulationSnapshotsById: Readonly<Record<string, SimulationDetail>>;
}): ChatSessionNode[] {
  const simulationById = new Map(simulations.map(simulation => [simulation.simulationId, simulation]));
  const activeJobs = currentSimulationId
    ? jobsBySimulationId.get(currentSimulationId) ?? []
    : [];
  const fallbackSimulation = buildFallbackSimulationNode({
    currentSimulationId,
    currentSimulationTitle,
    currentSimulationStatus,
    jobs: activeJobs,
  });

  return sessions.map(session => {
    const linkedSimulation = session.linkedSimulationId
      ? simulationById.get(session.linkedSimulationId)
      : null;
    const simulationJobs = linkedSimulation
      ? jobsBySimulationId.get(linkedSimulation.simulationId) ?? []
      : [];
    const synchronizedSimulation = linkedSimulation
      ? simulationSnapshotsById[linkedSimulation.simulationId]
      : null;
    const linkedSimulationIsCurrent = linkedSimulation?.simulationId === currentSimulationId;
    const simulation = linkedSimulation
      ? {
          id: linkedSimulation.simulationId,
          title: linkedSimulationIsCurrent && currentSimulationTitle
            ? currentSimulationTitle
            : synchronizedSimulation?.title ?? linkedSimulation.title,
          status: linkedSimulationIsCurrent && currentSimulationStatus
            ? currentSimulationStatus
            : synchronizedSimulation?.status ?? linkedSimulation.status,
          updatedAt: synchronizedSimulation?.updatedAt ?? linkedSimulation.updatedAt,
          jobs: simulationJobs,
        }
      : session.sessionId === currentSessionId
        ? fallbackSimulation
        : null;

    return {
      id: session.sessionId,
      title: session.title,
      updatedAt: session.updatedAt,
      simulation,
    };
  });
}

function StatusBadge({
  label,
  className,
}: {
  label: string;
  className: string;
}) {
  return (
    <Badge variant="secondary" className={`h-6 rounded-full px-2 text-xs ${className}`}>
      {label}
    </Badge>
  );
}

function SimulationTreeSidebarContent({
  currentSessionId,
  currentSimulationId,
  currentSimulationTitle,
  currentSimulationStatus,
  currentJobId,
  jobResults,
  refreshKey,
  simulationRefreshKey,
  jobResultRefreshKey,
  actionsDisabled = false,
  sessionMutationLockedIds = new Set<string>(),
  visualizationSelectionDisabled,
  optimisticallyDeletingSessionId = null,
  isOptimisticSessionDeletePending = false,
  onSelectSession,
  onSelectJob,
  onNewSession,
  onCancelJob,
  onRenameJob,
  onDeleteSessionStarted,
  onDeleteSessionFailed,
  onDeletedSession,
  onBulkDeleteSessionsStarted,
  onBulkDeletedSessions,
  onRenamedSession,
}: SimulationTreeSidebarProps & { jobResults: SimulationJobResultsState }) {
  const { language, t } = useOptionalLanguage();
  const savedViewer = useViewerWorkspaceContext();
  const checkingSavedViews = !!savedViewer && (savedViewer.loading || savedViewer.snapshots.busy);
  const isVisualizationSelectionDisabled = checkingSavedViews || (visualizationSelectionDisabled ?? actionsDisabled);
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(() => new Set());
  const [simulationStatusFilter, setSimulationStatusFilter] =
    useState<SimulationStatusFilter>('all');
  const [jobPageBySimulationId, setJobPageBySimulationId] = useState<Record<string, number>>({});
  const [jobsBySimulationId, setJobsBySimulationId] = useState<Record<string, JobSummary[]>>({});
  const [simulationSnapshotsById, setSimulationSnapshotsById] = useState<
    Record<string, SimulationDetail>
  >({});
  const [, setReconciliationFailuresBySimulationId] =
    useState<Record<string, number>>({});
  const [terminalReconciliationPendingSimulationIds, setTerminalReconciliationPendingSimulationIds]
    = useState<Set<string>>(() => new Set());
  const [loadingJobSimulationIds, setLoadingJobSimulationIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [jobErrorBySimulationId, setJobErrorBySimulationId] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(null);
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const renameButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const pendingRenameFocusIdRef = useRef<string | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const bulkDeleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const newSessionButtonRef = useRef<HTMLButtonElement | null>(null);
  const jobRequestsBySimulationIdRef = useRef(new Map<string, Promise<void>>());
  const forceJobReloadSimulationIdsRef = useRef(new Set<string>());
  const streamRevisionBySimulationIdRef = useRef(new Map<string, number>());
  const expandedNonCurrentSimulationIdsRef = useRef(new Set<string>());
  const jobsBySimulationIdRef = useRef(jobsBySimulationId);
  const jobResultsSimulationIdRef = useRef(currentSimulationId);
  const currentSimulationIdRef = useRef(currentSimulationId);
  const simulationsRef = useRef<SimulationSummary[]>([]);
  const terminalReconciliationPendingSimulationIdsRef = useRef(
    terminalReconciliationPendingSimulationIds,
  );
  const previousJobResultRefreshKeyRef = useRef(jobResultRefreshKey);
  const initialPageOneJobsRequestedRef = useRef(false);
  const isMountedRef = useRef(true);
  jobsBySimulationIdRef.current = jobsBySimulationId;
  currentSimulationIdRef.current = currentSimulationId;
  terminalReconciliationPendingSimulationIdsRef.current =
    terminalReconciliationPendingSimulationIds;
  const {
    sessions: loadedSessions,
    visible: sessions,
    total: sessionTotal,
    error: sessionError,
    loading: sessionsLoading,
    safePage: sessionSafePage,
    totalPages: sessionTotalPages,
    showPagination: showSessionPagination,
    searchTerm,
    updateSearchTerm,
    submitSearch,
    clearSearch,
    goToPage: goToSessionPage,
    refreshCurrentPage,
    deletingSessionId,
    renamingSessionId,
    renameError,
    clearRenameError,
    deleteSession,
    renameSession,
  } = useChatSessions({ refreshKey });
  const displayedSessions = useMemo(
    () => sessions.filter(session => session.sessionId !== optimisticallyDeletingSessionId),
    [optimisticallyDeletingSessionId, sessions],
  );
  const isOptimisticSessionListed = optimisticallyDeletingSessionId !== null
    && sessions.some(session => session.sessionId === optimisticallyDeletingSessionId);
  const displayedSessionTotal = Math.max(0, sessionTotal - (isOptimisticSessionListed ? 1 : 0));
  const {
    allItems: simulations,
    error: simulationError,
    loading: simulationsLoading,
    refresh: refreshSimulations,
  } = useSimulationList({
    refreshKey: simulationRefreshKey,
    status: simulationStatusFilter === 'all' ? undefined : simulationStatusFilter,
  });
  simulationsRef.current = simulations;
  const statusFilteredSessions = useMemo(() => {
    if (simulationStatusFilter === 'all') return displayedSessions;

    const simulationOrderById = new Map(
      simulations.map((simulation, index) => [simulation.simulationId, index]),
    );
    return displayedSessions
      .filter(session => (
        session.linkedSimulationId !== null
        && simulationOrderById.has(session.linkedSimulationId)
      ))
      .sort((left, right) => {
        const leftOrder = simulationOrderById.get(left.linkedSimulationId ?? '')
          ?? Number.MAX_SAFE_INTEGER;
        const rightOrder = simulationOrderById.get(right.linkedSimulationId ?? '')
          ?? Number.MAX_SAFE_INTEGER;
        return leftOrder - rightOrder;
      });
  }, [displayedSessions, simulationStatusFilter, simulations]);
  const {
    jobs,
    error: jobError,
    loading: jobsLoading,
    refresh: refreshJobs,
    refreshJobsAfterMutation,
  } = jobResults;

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadJobsForSimulation = useCallback((
    simulationId: string,
    {
      force = false,
      restartReconciliation = false,
    }: { force?: boolean; restartReconciliation?: boolean } = {},
  ): Promise<void> => {
    if (restartReconciliation) {
      setReconciliationFailuresBySimulationId(current => {
        if (!current[simulationId]) return current;
        return { ...current, [simulationId]: 0 };
      });
    }
    const inFlightRequest = jobRequestsBySimulationIdRef.current.get(simulationId);
    if (inFlightRequest) {
      if (force) forceJobReloadSimulationIdsRef.current.add(simulationId);
      return inFlightRequest;
    }
    if (
      !force
      && Object.prototype.hasOwnProperty.call(jobsBySimulationIdRef.current, simulationId)
    ) {
      return Promise.resolve();
    }

    setLoadingJobSimulationIds(current => new Set(current).add(simulationId));
    setJobErrorBySimulationId(current => {
      const next = { ...current };
      delete next[simulationId];
      return next;
    });

    // The selected Simulation has a page-level synchronization owner. This
    // REST path is the explicit recovery boundary for a non-current Simulation.
    const request = (async () => {
      let repeat: boolean;
      do {
        forceJobReloadSimulationIdsRef.current.delete(simulationId);
        const streamRevisionAtStart =
          streamRevisionBySimulationIdRef.current.get(simulationId) ?? 0;
        let synchronizedJobItems: JobSummary[] | null = null;
        try {
          const response = await listSimulationJobs(simulationId, { sync: true });
          synchronizedJobItems = response.items;
          // Lab sync may also reconcile the owning Simulation status. Read that
          // canonical parent before publishing a terminal child snapshot so the
          // two sidebar badges cannot diverge during REST recovery.
          const listSnapshotBeforeDetail = simulationsRef.current.find(
            simulation => simulation.simulationId === simulationId,
          );
          const synchronizedSimulation = await getSimulation(simulationId);
          if (
            isMountedRef.current
            && (streamRevisionBySimulationIdRef.current.get(simulationId) ?? 0)
              === streamRevisionAtStart
          ) {
            const latestListSnapshot = simulationsRef.current.find(
              simulation => simulation.simulationId === simulationId,
            );
            const listUpdatedAt = latestListSnapshot
              ? Date.parse(latestListSnapshot.updatedAt)
              : Number.NaN;
            const detailUpdatedAt = Date.parse(synchronizedSimulation.updatedAt);
            const listChangedDuringDetail = latestListSnapshot !== listSnapshotBeforeDetail;
            const detailIsOlderThanList = Number.isFinite(listUpdatedAt)
              && Number.isFinite(detailUpdatedAt)
              && (
                listUpdatedAt > detailUpdatedAt
                || (
                  listChangedDuringDetail
                  && listUpdatedAt === detailUpdatedAt
                  && (
                    latestListSnapshot?.title !== synchronizedSimulation.title
                    || latestListSnapshot.status !== synchronizedSimulation.status
                  )
                )
              );
            setJobsBySimulationId(current => ({
              ...current,
              [simulationId]: response.items,
            }));
            setSimulationSnapshotsById(current => {
              if (detailIsOlderThanList) {
                if (!current[simulationId]) return current;
                const next = { ...current };
                delete next[simulationId];
                return next;
              }
              return {
                ...current,
                [simulationId]: synchronizedSimulation,
              };
            });
            setReconciliationFailuresBySimulationId(current => {
              if (!current[simulationId]) return current;
              const next = { ...current };
              delete next[simulationId];
              return next;
            });
            setTerminalReconciliationPendingSimulationIds(current => {
              if (!current.has(simulationId)) return current;
              const next = new Set(current);
              next.delete(simulationId);
              terminalReconciliationPendingSimulationIdsRef.current = next;
              return next;
            });
            setJobErrorBySimulationId(current => {
              if (!current[simulationId]) return current;
              const next = { ...current };
              delete next[simulationId];
              return next;
            });
          }
        } catch (error: unknown) {
          if (
            isMountedRef.current
            && (streamRevisionBySimulationIdRef.current.get(simulationId) ?? 0)
              === streamRevisionAtStart
          ) {
            const synchronizedJobsAreActive = synchronizedJobItems?.some(
              job => isActiveJobStatus(job.status),
            ) === true;
            const receivedTerminalCandidate = synchronizedJobItems !== null
              && !synchronizedJobsAreActive;
            const cachedJobsAreActive = jobsBySimulationIdRef.current[simulationId]?.some(
              job => isActiveJobStatus(job.status),
            ) === true;
            const wasTerminalReconciliationPending =
              terminalReconciliationPendingSimulationIdsRef.current.has(simulationId);

            if (receivedTerminalCandidate) {
              setTerminalReconciliationPendingSimulationIds(current => {
                if (current.has(simulationId)) return current;
                const next = new Set(current).add(simulationId);
                terminalReconciliationPendingSimulationIdsRef.current = next;
                return next;
              });
            } else if (synchronizedJobsAreActive) {
              setTerminalReconciliationPendingSimulationIds(current => {
                if (!current.has(simulationId)) return current;
                const next = new Set(current);
                next.delete(simulationId);
                terminalReconciliationPendingSimulationIdsRef.current = next;
                return next;
              });
            }

            const shouldCountBoundedFailure = receivedTerminalCandidate
              || (
                synchronizedJobItems === null
                && (wasTerminalReconciliationPending || !cachedJobsAreActive)
              );
            setReconciliationFailuresBySimulationId(current => {
              if (shouldCountBoundedFailure) {
                return {
                  ...current,
                  [simulationId]: (current[simulationId] ?? 0) + 1,
                };
              }
              if (!current[simulationId]) return current;
              const next = { ...current };
              delete next[simulationId];
              return next;
            });
            setJobErrorBySimulationId(current => ({
              ...current,
              [simulationId]: error instanceof Error
                ? error.message
                : '작업 목록을 불러오지 못했습니다.',
            }));
          }
        }

        repeat = isMountedRef.current
          && expandedNonCurrentSimulationIdsRef.current.has(simulationId)
          && forceJobReloadSimulationIdsRef.current.delete(simulationId);
      } while (repeat);
    })()
      .finally(() => {
        jobRequestsBySimulationIdRef.current.delete(simulationId);
        forceJobReloadSimulationIdsRef.current.delete(simulationId);
        if (!isMountedRef.current) return;
        setLoadingJobSimulationIds(current => {
          const next = new Set(current);
          next.delete(simulationId);
          return next;
        });
      });
    jobRequestsBySimulationIdRef.current.set(simulationId, request);

    return request;
  }, []);

  useEffect(() => {
    if (
      initialPageOneJobsRequestedRef.current
      || loadedSessions === null
      || sessionSafePage !== 1
    ) return;

    initialPageOneJobsRequestedRef.current = true;
    const pageOneSimulationIds = Array.from(new Set(
      loadedSessions.flatMap(session => (
        session.linkedSimulationId ? [session.linkedSimulationId] : []
      )),
    ));

    void Promise.all(pageOneSimulationIds.map((simulationId) => {
      if (simulationId === currentSimulationId) {
        return jobs === null ? refreshJobs() : Promise.resolve(null);
      }
      return loadJobsForSimulation(simulationId);
    }));
  }, [
    currentSimulationId,
    jobs,
    loadedSessions,
    loadJobsForSimulation,
    refreshJobs,
    sessionSafePage,
  ]);

  const cancelJobForSimulation = useCallback(async (
    jobId: string,
    simulationId: string,
  ) => {
    const cancelled = await onCancelJob(jobId, simulationId);
    if (
      cancelled === false
      || simulationId === currentSimulationIdRef.current
    ) return;
    await loadJobsForSimulation(simulationId, {
      force: true,
      restartReconciliation: true,
    });
  }, [loadJobsForSimulation, onCancelJob]);

  const renameJobForSimulation = useCallback(async (
    jobId: string,
    title: string,
    simulationId: string,
  ) => {
    if (!onRenameJob) return;

    const canonicalTitle = await onRenameJob(jobId, title, simulationId);
    setJobsBySimulationId(current => {
      const simulationJobs = current[simulationId];
      if (!simulationJobs?.some(job => job.jobId === jobId)) return current;
      return {
        ...current,
        [simulationId]: simulationJobs.map(job => (
          job.jobId === jobId ? { ...job, title: canonicalTitle } : job
        )),
      };
    });
    if (simulationId === currentSimulationIdRef.current) {
      try {
        await refreshJobsAfterMutation(`rename:${simulationId}:${jobId}`);
      } catch {
        // PATCH already succeeded and the canonical title is visible above.
        // The shared Job list owner exposes its own refresh error separately.
      }
      return;
    }

    await loadJobsForSimulation(simulationId, {
      force: true,
      restartReconciliation: true,
    });
  }, [loadJobsForSimulation, onRenameJob, refreshJobsAfterMutation]);

  useEffect(() => {
    const previousSimulationId = jobResultsSimulationIdRef.current;
    jobResultsSimulationIdRef.current = currentSimulationId;
    if (
      !currentSimulationId
      || jobs === null
      || previousSimulationId !== currentSimulationId
    ) return;

    setJobsBySimulationId(current => (
      current[currentSimulationId] === jobs
        ? current
        : {
            ...current,
            [currentSimulationId]: jobs,
          }
    ));
  }, [currentSimulationId, jobs]);

  const jobNodesBySimulationId = useMemo(
    () => {
      const nodesBySimulationId = new Map(
        Object.entries(jobsBySimulationId).map(([simulationId, simulationJobs]) => [
          simulationId,
          simulationJobs.map(toJobNode),
        ]),
      );
      if (currentSimulationId && jobs !== null) {
        nodesBySimulationId.set(currentSimulationId, jobs.map(toJobNode));
      }
      return nodesBySimulationId;
    },
    [currentSimulationId, jobs, jobsBySimulationId],
  );
  const activeJobs = useMemo(
    () => (
      currentSimulationId
        ? jobNodesBySimulationId.get(currentSimulationId) ?? []
        : []
    ),
    [currentSimulationId, jobNodesBySimulationId],
  );
  const nodes = useMemo(
    () => buildSessionNodes({
      sessions: statusFilteredSessions,
      simulations,
      currentSessionId,
      currentSimulationId,
      currentSimulationTitle,
      currentSimulationStatus,
      jobsBySimulationId: jobNodesBySimulationId,
      simulationSnapshotsById,
    }),
    [
      currentSessionId,
      currentSimulationId,
      currentSimulationStatus,
      currentSimulationTitle,
      jobNodesBySimulationId,
      statusFilteredSessions,
      simulationSnapshotsById,
      simulations,
    ],
  );

  useEffect(() => {
    if (simulations.length === 0) return;
    const simulationById = new Map(
      simulations.map(simulation => [simulation.simulationId, simulation]),
    );
    setSimulationSnapshotsById(current => {
      let didChange = false;
      const next = { ...current };
      Object.entries(current).forEach(([simulationId, snapshot]) => {
        const listSnapshot = simulationById.get(simulationId);
        if (!listSnapshot) return;
        const listIsSame = listSnapshot.title === snapshot.title
          && listSnapshot.status === snapshot.status;
        const listUpdatedAt = Date.parse(listSnapshot.updatedAt);
        const detailUpdatedAt = Date.parse(snapshot.updatedAt);
        const listIsNewer = Number.isFinite(listUpdatedAt)
          && Number.isFinite(detailUpdatedAt)
          && listUpdatedAt > detailUpdatedAt;
        if (!listIsSame && !listIsNewer) return;
        delete next[simulationId];
        didChange = true;
      });
      return didChange ? next : current;
    });
  }, [simulations]);
  const sessionSummaryById = useMemo(
    () => new Map(statusFilteredSessions.map(session => [session.sessionId, session])),
    [statusFilteredSessions],
  );
  const expandedNonCurrentSimulationIds = useMemo(
    () => {
      const listedSimulationIds = new Set(
        simulations.map(simulation => simulation.simulationId),
      );

      return Array.from(new Set(statusFilteredSessions.flatMap(session => (
        expandedSessions.has(session.sessionId)
        && session.linkedSimulationId !== null
        && session.linkedSimulationId !== currentSimulationId
        && listedSimulationIds.has(session.linkedSimulationId)
          ? [session.linkedSimulationId]
          : []
      ))));
    },
    [
      currentSimulationId,
      expandedSessions,
      simulations,
      statusFilteredSessions,
    ],
  );
  expandedNonCurrentSimulationIdsRef.current = new Set(expandedNonCurrentSimulationIds);

  useEffect(() => {
    if (expandedNonCurrentSimulationIds.length === 0) return;

    const refreshExpandedNonCurrentJobs = () => {
      if (document.visibilityState !== 'visible') return;
      expandedNonCurrentSimulationIds.forEach((simulationId) => {
        void loadJobsForSimulation(simulationId, {
          force: true,
          restartReconciliation: true,
        });
      });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshExpandedNonCurrentJobs();
    };

    window.addEventListener('focus', refreshExpandedNonCurrentJobs);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', refreshExpandedNonCurrentJobs);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [expandedNonCurrentSimulationIds, loadJobsForSimulation]);

  useEffect(() => {
    if (expandedNonCurrentSimulationIds.length === 0) return;

    let disposed = false;
    const subscriptions = expandedNonCurrentSimulationIds.map(simulationId => (
      subscribeSimulationEvents(simulationId, {
        onEvent: event => {
          const canApplyEvent = !disposed
            && isMountedRef.current
            && currentSimulationIdRef.current !== simulationId
            && expandedNonCurrentSimulationIdsRef.current.has(simulationId);
          if (!canApplyEvent || event.type === 'heartbeat') return;

          if (event.type === 'error') {
            const normalizedError = normalizeApiError({
              code: event.data.code,
              message: event.data.message,
              details: event.data.details,
            });
            setJobErrorBySimulationId(current => ({
              ...current,
              [simulationId]: normalizedError.userMessage,
            }));
            return;
          }

          streamRevisionBySimulationIdRef.current.set(
            simulationId,
            (streamRevisionBySimulationIdRef.current.get(simulationId) ?? 0) + 1,
          );

          setJobsBySimulationId(current => ({
            ...current,
            [simulationId]: event.data.jobs,
          }));
          setSimulationSnapshotsById(current => ({
            ...current,
            [simulationId]: event.data.simulation,
          }));
          setLoadingJobSimulationIds(current => {
            if (!current.has(simulationId)) return current;
            const next = new Set(current);
            next.delete(simulationId);
            return next;
          });
          setJobErrorBySimulationId(current => {
            if (!current[simulationId]) return current;
            const next = { ...current };
            delete next[simulationId];
            return next;
          });
          setReconciliationFailuresBySimulationId(current => {
            if (!current[simulationId]) return current;
            const next = { ...current };
            delete next[simulationId];
            return next;
          });
          setTerminalReconciliationPendingSimulationIds(current => {
            if (!current.has(simulationId)) return current;
            const next = new Set(current);
            next.delete(simulationId);
            terminalReconciliationPendingSimulationIdsRef.current = next;
            return next;
          });
        },
        onError: error => {
          const canApplyError = !disposed
            && isMountedRef.current
            && currentSimulationIdRef.current !== simulationId
            && expandedNonCurrentSimulationIdsRef.current.has(simulationId);
          if (!canApplyError) return;

          setJobErrorBySimulationId(current => ({
            ...current,
            [simulationId]: normalizeApiError(error).userMessage,
          }));
        },
      })
    ));

    return () => {
      disposed = true;
      subscriptions.forEach(subscription => subscription.cleanup());
    };
  }, [expandedNonCurrentSimulationIds]);

  useEffect(() => {
    if (previousJobResultRefreshKeyRef.current === jobResultRefreshKey) return;
    previousJobResultRefreshKeyRef.current = jobResultRefreshKey;
    nodes.forEach(node => {
      if (
        expandedSessions.has(node.id)
        && node.simulation
        && node.simulation.id !== currentSimulationId
      ) {
        void loadJobsForSimulation(node.simulation.id, {
          force: true,
          restartReconciliation: true,
        });
      }
    });
  }, [
    currentSimulationId,
    expandedSessions,
    jobResultRefreshKey,
    loadJobsForSimulation,
    nodes,
  ]);

  useEffect(() => {
    if (currentSessionId) {
      setExpandedSessions(current => new Set(current).add(currentSessionId));
    }
  }, [currentSessionId]);

  useEffect(() => {
    if (!currentSimulationId || !currentJobId || activeJobs.length === 0) return;

    const currentJobIndex = activeJobs.findIndex(job => job.id === currentJobId);
    if (currentJobIndex < 0) return;

    setJobPageBySimulationId(current => ({
      ...current,
      [currentSimulationId]: Math.floor(currentJobIndex / JOB_TREE_PAGE_SIZE) + 1,
    }));
  }, [activeJobs, currentJobId, currentSimulationId]);

  const isLoading = sessionsLoading || simulationsLoading;
  const firstError = sessionError || simulationError || jobError;

  const toggleSession = (node: ChatSessionNode) => {
    const willExpand = !expandedSessions.has(node.id);
    toggleExpanded(setExpandedSessions, node.id);
    if (!willExpand || !node.simulation) return;
    // The selected simulation is always owned by the shared page hook. Starting
    // the Sidebar's non-current loader here would race that hook's mount effect.
    if (node.simulation.id === currentSimulationId) {
      void refreshJobs();
      return;
    }

    // Re-expansion is an explicit freshness boundary. Even a cached terminal
    // Job may have been corrected by Result-domain reconciliation while hidden.
    void loadJobsForSimulation(node.simulation.id, {
      force: true,
      restartReconciliation: true,
    });
  };
  const refreshAll = () => {
    refreshCurrentPage();
    void refreshSimulations();
    void refreshJobs();
    nodes.forEach((node) => {
      if (
        expandedSessions.has(node.id)
        && node.simulation
        && node.simulation.id !== currentSimulationId
      ) {
        void loadJobsForSimulation(node.simulation.id, {
          force: true,
          restartReconciliation: true,
        });
      }
    });
  };
  const setJobPage = (simulationId: string, page: number) => {
    setJobPageBySimulationId(current => ({
      ...current,
      [simulationId]: page,
    }));
  };
  const startRename = (session: ChatSessionSummary) => {
    if (actionsDisabled || deletingSessionId || renamingSessionId || deleteTarget) return;
    setEditingSessionId(session.sessionId);
    setEditingTitle(session.title);
    clearRenameError();
  };
  const restoreRenameButtonFocus = (sessionId: string | null) => {
    if (!sessionId) return;
    pendingRenameFocusIdRef.current = sessionId;
    renameButtonRefs.current.get(sessionId)?.focus();
  };
  const cancelRename = (sessionId = editingSessionId) => {
    if (renamingSessionId) return;
    setEditingSessionId(null);
    setEditingTitle('');
    clearRenameError();
    restoreRenameButtonFocus(sessionId);
  };
  const saveRename = async (session: ChatSessionSummary) => {
    if (actionsDisabled || deletingSessionId || deleteTarget) return;

    const result = await renameSession(session, editingTitle);
    if (result.skipped || result.updated) {
      setEditingSessionId(null);
      setEditingTitle('');
      clearRenameError();
      restoreRenameButtonFocus(session.sessionId);
    }
    if (result.updated) {
      // The workbench callback owns cross-list invalidation. Keep a local fallback
      // for standalone Sidebar usage where that callback is not supplied.
      if (onRenamedSession) {
        onRenamedSession(session, result.updated);
      } else {
        refreshCurrentPage();
        void refreshSimulations();
      }
    }
  };
  const confirmDelete = async (deletionType: ChatSessionDeletionType) => {
    if (!deleteTarget) return;

    const target = deleteTarget;
    setDeleteTarget(null);
    onDeleteSessionStarted?.(target);
    const response = await deleteSession(target, deletionType);
    if (response) {
      // Avoid pairing the parent refresh-key update with direct child reloads.
      if (onDeletedSession) {
        onDeletedSession(target, response);
      } else {
        refreshCurrentPage();
        if (response.deletedSimulationCount > 0) {
          void refreshSimulations();
          void refreshJobs();
        }
      }
    } else {
      onDeleteSessionFailed?.(target);
    }
  };
  const completeBulkDelete = (result: BulkChatSessionDeleteResult) => {
    if (onBulkDeletedSessions) {
      onBulkDeletedSessions(result);
      return;
    }

    refreshCurrentPage();
    if (result.deleted.some(item => item.response.deletedSimulationCount > 0)) {
      void refreshSimulations();
      void refreshJobs();
    }
  };

  const isBulkDeleteDisabled = actionsDisabled
    || isOptimisticSessionDeletePending
    || sessionsLoading
    || !!deletingSessionId
    || !!renamingSessionId
    || !!editingSessionId
    || !!deleteTarget;
  const selectSimulationStatusFilter = (nextFilter: SimulationStatusFilter) => {
    if (nextFilter === simulationStatusFilter) return;
    setSimulationStatusFilter(nextFilter);
    if (sessionSafePage !== 1) goToSessionPage(1);
  };
  const selectedSimulationStatusLabel = simulationStatusFilter === 'all'
    ? t('simulation2.sidebar.statusAll')
    : simulationStatusFilter;

  return (
    <>
      <div
        className="flex h-full min-h-0 flex-col bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]"
        data-testid="workspace-tabs"
        data-refresh-key={simulationRefreshKey ?? 0}
        data-session-refresh-key={refreshKey ?? 0}
      >
      <div className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 pb-4 pt-1">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0 pl-10">
            <h2 className="truncate text-base font-semibold tracking-tight">{t('simulation2.sidebar.workspace')}</h2>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              disabled={isLoading || actionsDisabled}
              onClick={refreshAll}
              title={t('simulation2.sidebar.refresh')}
            >
              <RotateCcw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
            </Button>
            <Button
              ref={newSessionButtonRef}
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              disabled={actionsDisabled}
              onClick={onNewSession}
              title={t('simulation2.sidebar.newChat')}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {savedViewer && <div className="mb-3">
          <ViewerWorkspaceRestoreAction loading={actionsDisabled || savedViewer.loading || savedViewer.saving} snapshots={savedViewer.snapshots} />
        </div>}
        <div className="mb-3 space-y-1.5">
          <span
            id="simulation-status-filter-label"
            className="block text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#64748b)]"
          >
            status
          </span>
          <Select
            value={simulationStatusFilter}
            onValueChange={(value) => {
              if (isSimulationStatusFilter(value)) {
                selectSimulationStatusFilter(value);
              }
            }}
          >
            <SelectTrigger
              className={`h-9 text-xs font-medium ${SIMULATION_STATUS_COLOR_META[simulationStatusFilter].controlClassName}`}
              aria-labelledby="simulation-status-filter-label"
              title={`${t('simulation2.sidebar.statusFilter')}: ${selectedSimulationStatusLabel}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${SIMULATION_STATUS_COLOR_META[simulationStatusFilter].dotClassName}`}
                  aria-hidden="true"
                />
                <SelectValue>{selectedSimulationStatusLabel}</SelectValue>
              </span>
            </SelectTrigger>
            <SelectContent position="popper" align="start" sideOffset={4}>
              {SIMULATION_STATUS_FILTERS.map((statusFilter) => {
                const visibleLabel = statusFilter === 'all'
                  ? t('simulation2.sidebar.statusAll')
                  : statusFilter;

                return (
                  <SelectItem
                    key={statusFilter}
                    value={statusFilter}
                    textValue={visibleLabel}
                    className="text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${SIMULATION_STATUS_COLOR_META[statusFilter].dotClassName}`}
                        aria-hidden="true"
                      />
                      <span>{visibleLabel}</span>
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>

        <div className="mb-3 flex min-h-10 items-center justify-between gap-2 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-3 py-1.5 text-xs text-[var(--pfm-text-muted,#64748b)]">
          <span className="min-w-0 truncate">
            {t('simulation2.sidebar.sessionsLabel')} {sessionSafePage}/{sessionTotalPages} · {displayedSessionTotal.toLocaleString()}{language === 'ko' ? t('simulation2.sidebar.sessionsUnit') : ` ${t('simulation2.sidebar.sessionsUnit')}`}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              disabled={!showSessionPagination || sessionSafePage <= 1 || sessionsLoading}
              onClick={() => goToSessionPage(sessionSafePage - 1)}
              title={t('simulation2.sidebar.previousSessionPage')}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              disabled={!showSessionPagination || sessionSafePage >= sessionTotalPages || sessionsLoading}
              onClick={() => goToSessionPage(sessionSafePage + 1)}
              title={t('simulation2.sidebar.nextSessionPage')}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <form
          className="relative"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--pfm-text-muted,#64748b)]" />
          <Input
            type="search"
            value={searchTerm}
            onChange={event => updateSearchTerm(event.target.value)}
            placeholder={t('simulation2.sidebar.search')}
            className="h-10 rounded-[var(--pfm-radius-control,0.5rem)] border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] pl-9 pr-10 text-[0.8125rem] [@media(pointer:coarse)]:h-11"
            aria-label={t('simulation2.sidebar.search')}
          />
          {searchTerm && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              onClick={clearSearch}
              title={t('simulation2.sidebar.clearSearch')}
            >
              <X className="h-3 w-3" />
            </Button>
          )}
        </form>

        <Button
          ref={bulkDeleteTriggerRef}
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 h-9 w-full justify-center border-[var(--pfm-border,#e2e8f0)] text-xs text-[var(--pfm-status-danger,#b23b47)] hover:border-[var(--pfm-status-danger,#b23b47)] hover:text-[var(--pfm-status-danger,#b23b47)] [@media(pointer:coarse)]:h-11"
          disabled={isBulkDeleteDisabled}
          onClick={() => setIsBulkDeleteDialogOpen(true)}
          title={t('simulation2.sidebar.bulkDelete')}
          aria-haspopup="dialog"
          aria-expanded={isBulkDeleteDialogOpen}
        >
          <ListChecks className="mr-2 h-3.5 w-3.5" />
          {t('simulation2.sidebar.bulkDelete')}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-3">
        {firstError && (
          <Alert variant="destructive" className="mb-2 py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-[0.8125rem]">{firstError}</AlertDescription>
          </Alert>
        )}

        {nodes.length === 0 && !isLoading ? (
          <p className="px-2 py-4 text-[0.8125rem] text-[var(--pfm-text-muted,#64748b)]">
            {simulationStatusFilter === 'all'
              ? t('simulation2.sidebar.noSessions')
              : `${t('simulation2.sidebar.noSessionsForStatus')} status=${simulationStatusFilter}`}
          </p>
        ) : (
          <div className="space-y-1">
            {nodes.map(node => {
              const isSessionExpanded = expandedSessions.has(node.id);
              const isActiveSession = node.id === currentSessionId;
              const sessionSummary = sessionSummaryById.get(node.id) ?? null;
              const isEditingSession = editingSessionId === node.id;
              const isDeletingSession = deletingSessionId === node.id;
              const isRenamingSession = renamingSessionId === node.id;
              const isSessionMutationLocked = sessionMutationLockedIds.has(node.id);
              const isSessionActionPending = actionsDisabled
                || isDeletingSession
                || isRenamingSession;
              const disableSessionSelect = isSessionActionPending || checkingSavedViews;
              const disableRename = isSessionActionPending
                || isSessionMutationLocked
                || !sessionSummary
                || !!deleteTarget;
              const disableDelete = isSessionActionPending
                || isSessionMutationLocked
                || !sessionSummary
                || isEditingSession
                || !!renamingSessionId
                || isOptimisticSessionDeletePending;
              const rowRenameError = renameError?.sessionId === node.id ? renameError.message : null;
              const rowRenameErrorId = `pfm-session-rename-error-${encodeURIComponent(node.id)}`;
              return (
                <div key={node.id} className="space-y-1">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                      onClick={() => toggleSession(node)}
                      title={isSessionExpanded ? t('simulation2.sidebar.collapse') : t('simulation2.sidebar.expand')}
                      aria-label={`${node.title || t('simulation2.sidebar.untitledSession')}: ${isSessionExpanded ? t('simulation2.sidebar.collapse') : t('simulation2.sidebar.expand')}`}
                      aria-expanded={isSessionExpanded}
                    >
                      <ChevronRight
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${isSessionExpanded ? 'rotate-90' : ''}`}
                        aria-hidden="true"
                      />
                    </Button>
                    {isEditingSession && sessionSummary ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-primary-soft,#eff6ff)] px-1 py-1">
                        <Input
                          autoFocus
                          value={editingTitle}
                          onChange={event => setEditingTitle(event.target.value)}
                          onKeyDown={event => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void saveRename(sessionSummary);
                            }
                            if (event.key === 'Escape') {
                              event.preventDefault();
                              cancelRename();
                            }
                          }}
                          className="h-9 min-w-0 flex-1 border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-2 text-[0.8125rem] [@media(pointer:coarse)]:h-11"
                          maxLength={200}
                          aria-label={`${node.title || t('simulation2.sidebar.untitledSession')} ${t('simulation2.sidebar.renameSessionAriaSuffix')}`}
                          aria-invalid={rowRenameError ? true : undefined}
                          aria-describedby={rowRenameError ? rowRenameErrorId : undefined}
                          disabled={isRenamingSession}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 shrink-0 text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                          onClick={() => void saveRename(sessionSummary)}
                          disabled={
                            isRenamingSession
                            || actionsDisabled
                            || isDeletingSession
                            || isSessionMutationLocked
                          }
                          title={t('simulation2.sidebar.saveTitle')}
                        >
                          {isRenamingSession ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 shrink-0 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                          onClick={() => cancelRename()}
                          disabled={isRenamingSession}
                          title={t('simulation2.sidebar.cancelTitle')}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`relative isolate flex min-h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] px-2 py-2 text-left text-[0.8125rem] transition-colors before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:origin-center before:rounded-r-full before:bg-[var(--pfm-primary,#07539a)] before:transition-transform before:duration-200 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#07539a)] motion-reduce:transition-none motion-reduce:before:transition-none disabled:pointer-events-none ${
                            isActiveSession ? 'bg-[var(--pfm-primary-soft,#eff6ff)] text-[var(--pfm-primary,#1d4ed8)] before:scale-y-100' : 'text-[var(--pfm-text,#0f172a)] before:scale-y-0 hover:bg-[var(--pfm-surface-subtle,#f8fafc)]'
                          }`}
                          onClick={() => onSelectSession(node.id)}
                          disabled={disableSessionSelect}
                          title={disableSessionSelect
                            ? t('simulation2.sidebar.selectionPending')
                            : t('simulation2.sidebar.selectSession')}
                          aria-label={`${node.title || t('simulation2.sidebar.untitledSession')}: ${
                            disableSessionSelect
                              ? t('simulation2.sidebar.selectionPending')
                              : t('simulation2.sidebar.selectSession')
                          }`}
                          aria-current={isActiveSession ? 'true' : undefined}
                        >
                          {node.simulation && (
                            <>
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${SIMULATION_STATUS_COLOR_META[node.simulation.status].dotClassName}`}
                                title={`status=${node.simulation.status}`}
                                aria-hidden="true"
                              />
                              <span className="sr-only">status={node.simulation.status}</span>
                            </>
                          )}
                          <span className={`min-w-0 flex-1 truncate ${savedViewer?.snapshots.items.some(item => item.sessionId === node.id) ? 'text-slate-500' : ''}`} title={node.title}>{node.title || t('simulation2.sidebar.untitledSession')}</span>
                          <span className="shrink-0 text-xs text-[var(--pfm-text-muted,#64748b)]">
                            {node.updatedAt ? formatRelativeTime(node.updatedAt) : '-'}
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            ref={element => {
                              if (element) {
                                renameButtonRefs.current.set(node.id, element);
                                if (pendingRenameFocusIdRef.current === node.id) {
                                  pendingRenameFocusIdRef.current = null;
                                  element.focus();
                                }
                              } else {
                                renameButtonRefs.current.delete(node.id);
                              }
                            }}
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                            onClick={() => sessionSummary && startRename(sessionSummary)}
                            disabled={disableRename}
                            title={t('simulation2.sidebar.renameSession')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-[var(--pfm-status-danger,#b23b47)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                            onClick={(event) => {
                              deleteTriggerRef.current = event.currentTarget;
                              if (sessionSummary) setDeleteTarget(sessionSummary);
                            }}
                            disabled={disableDelete}
                            title={t('simulation2.sidebar.deleteSession')}
                          >
                            {isDeletingSession ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                  {rowRenameError && (
                    <p id={rowRenameErrorId} role="alert" className="ml-10 px-2 text-xs text-[var(--pfm-status-danger,#b23b47)]">
                      {rowRenameError}
                    </p>
                  )}

                  {isSessionExpanded && (
                    <div className="ml-9 space-y-1 border-l border-[var(--pfm-border,#e2e8f0)] pl-2">
                      {node.simulation ? (
                        <SimulationTreeJobs
                          sessionId={node.id}
                          simulation={node.simulation}
                          currentJobId={currentJobId}
                          jobPage={jobPageBySimulationId[node.simulation.id] ?? 1}
                          jobsLoading={
                            (
                              jobsLoading
                              && node.simulation.id === currentSimulationId
                            )
                            || loadingJobSimulationIds.has(node.simulation.id)
                          }
                          jobsError={
                            node.simulation.id === currentSimulationId
                              ? jobError ?? jobErrorBySimulationId[node.simulation.id] ?? null
                              : jobErrorBySimulationId[node.simulation.id] ?? null
                          }
                          actionsDisabled={actionsDisabled}
                          visualizationSelectionDisabled={isVisualizationSelectionDisabled}
                          onSelectJob={onSelectJob}
                          onJobPageChange={setJobPage}
                          onCancelJob={cancelJobForSimulation}
                          onRenameJob={onRenameJob ? renameJobForSimulation : undefined}
                        />
                      ) : (
                        <p className="px-2 py-2 text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.sidebar.noJobs')}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
      <SessionDeleteDialog
        session={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const returnTarget = deleteTriggerRef.current;
          if (returnTarget?.isConnected && !returnTarget.disabled) returnTarget.focus();
          else newSessionButtonRef.current?.focus();
        }}
        onConfirm={(deletionType) => void confirmDelete(deletionType)}
      />
      <BulkSessionDeleteDialog
        open={isBulkDeleteDialogOpen}
        currentSessionId={currentSessionId}
        lockedSessionIds={sessionMutationLockedIds}
        returnFocusRef={bulkDeleteTriggerRef}
        fallbackFocusRef={newSessionButtonRef}
        onOpenChange={setIsBulkDeleteDialogOpen}
        onDeleteStarted={(targets) => {
          onBulkDeleteSessionsStarted?.(targets);
        }}
        onDeleteCompleted={completeBulkDelete}
      />
    </>
  );
}

function SimulationTreeSidebarWithLocalData(props: SimulationTreeSidebarProps) {
  const jobResults = useSimulationJobResults({
    simulationId: props.currentSimulationId,
    refreshKey: props.jobResultRefreshKey,
  });

  return <SimulationTreeSidebarContent {...props} jobResults={jobResults} />;
}

export function SimulationTreeSidebar(props: SimulationTreeSidebarProps) {
  if (props.jobResults) {
    return <SimulationTreeSidebarContent {...props} jobResults={props.jobResults} />;
  }

  return <SimulationTreeSidebarWithLocalData {...props} />;
}

function SimulationTreeJobs({
  sessionId,
  simulation,
  currentJobId,
  jobPage,
  jobsLoading,
  jobsError,
  actionsDisabled,
  visualizationSelectionDisabled,
  onSelectJob,
  onJobPageChange,
  onCancelJob,
  onRenameJob,
}: {
  sessionId: string;
  simulation: SimulationNode;
  currentJobId: string | null;
  jobPage: number;
  jobsLoading: boolean;
  jobsError: string | null;
  actionsDisabled: boolean;
  visualizationSelectionDisabled: boolean;
  onSelectJob?: (sessionId: string, simulationId: string, job: JobNode) => void;
  onJobPageChange: (simulationId: string, page: number) => void;
  onCancelJob: (jobId: string, simulationId: string) => void;
  onRenameJob?: (jobId: string, title: string, simulationId: string) => Promise<void>;
}) {
  const { language, t } = useOptionalLanguage();
  const totalJobPages = Math.max(1, Math.ceil(simulation.jobs.length / JOB_TREE_PAGE_SIZE));
  const safeJobPage = Math.min(jobPage, totalJobPages);
  const visibleJobs = simulation.jobs.slice(
    (safeJobPage - 1) * JOB_TREE_PAGE_SIZE,
    safeJobPage * JOB_TREE_PAGE_SIZE,
  );

  return (
    <div className="space-y-1">
      {jobsError && simulation.jobs.length === 0 ? (
        <p role="alert" className="px-2 py-2 text-xs text-[var(--pfm-status-danger,#b23b47)]">{jobsError}</p>
      ) : jobsLoading && simulation.jobs.length === 0 ? (
        <p className="px-2 py-2 text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.sidebar.jobsLoading')}</p>
      ) : simulation.jobs.length === 0 ? (
        <p className="px-2 py-2 text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.sidebar.noJobs')}</p>
      ) : (
        <>
          {visibleJobs.map(job => (
            <SimulationTreeJob
              key={job.id}
              job={job}
              sessionId={sessionId}
              simulationId={simulation.id}
              active={job.id === currentJobId}
              actionsDisabled={actionsDisabled}
              visualizationSelectionDisabled={visualizationSelectionDisabled}
              onSelectJob={onSelectJob}
              onCancelJob={onCancelJob}
              onRenameJob={onRenameJob}
            />
          ))}
          {simulation.jobs.length > JOB_TREE_PAGE_SIZE && (
            <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-[var(--pfm-text-muted,#64748b)]">
              <span>
                {t('simulation2.sidebar.jobsLabel')} {safeJobPage}/{totalJobPages} · {simulation.jobs.length.toLocaleString()}{language === 'ko' ? t('simulation2.sidebar.jobsUnit') : ` ${t('simulation2.sidebar.jobsUnit')}`}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                  disabled={safeJobPage <= 1}
                  onClick={() => onJobPageChange(simulation.id, safeJobPage - 1)}
                  title={t('simulation2.sidebar.previousJobPage')}
                >
                  <ChevronLeft className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                  disabled={safeJobPage >= totalJobPages}
                  onClick={() => onJobPageChange(simulation.id, safeJobPage + 1)}
                  title={t('simulation2.sidebar.nextJobPage')}
                >
                  <ChevronRight className="h-3 w-3" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SimulationTreeJob({
  job,
  sessionId,
  simulationId,
  active,
  actionsDisabled,
  visualizationSelectionDisabled,
  onSelectJob,
  onCancelJob,
  onRenameJob,
}: {
  job: JobNode;
  sessionId: string;
  simulationId: string;
  active: boolean;
  actionsDisabled: boolean;
  visualizationSelectionDisabled: boolean;
  onSelectJob?: (sessionId: string, simulationId: string, job: JobNode) => void;
  onCancelJob: (jobId: string, simulationId: string) => void;
  onRenameJob?: (jobId: string, title: string, simulationId: string) => Promise<void>;
}) {
  const { t } = useOptionalLanguage();
  const saved = useViewerWorkspaceContext()?.snapshots.items.some(item => item.sessionId === sessionId && item.jobId === job.id);
  const meta = JOB_STATUS_META[job.status];
  const StatusIcon = meta.Icon;
  const canCancel = job.status === 'submitted' || job.status === 'pending' || job.status === 'running';
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(job.title);
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const renameButtonRef = useRef<HTMLButtonElement | null>(null);
  const shouldRestoreRenameFocusRef = useRef(false);
  const renameErrorId = `job-rename-error-${job.id}`;

  const finishJobRename = () => {
    shouldRestoreRenameFocusRef.current = true;
    setIsEditingTitle(false);
  };

  const startJobRename = () => {
    setTitleDraft(job.title);
    setRenameError(null);
    setIsEditingTitle(true);
  };

  const cancelJobRename = () => {
    finishJobRename();
    setRenameError(null);
  };

  const saveJobRename = async () => {
    if (!onRenameJob) return;
    const nextTitle = titleDraft.trim();
    if (!nextTitle) {
      setRenameError(t('simulation2.sidebar.jobTitleRequired'));
      return;
    }
    if (nextTitle === job.title) {
      finishJobRename();
      return;
    }

    setIsSavingTitle(true);
    setRenameError(null);
    try {
      await onRenameJob(job.id, nextTitle, simulationId);
      finishJobRename();
    } catch (error) {
      setRenameError(normalizeApiError(error).userMessage);
    } finally {
      setIsSavingTitle(false);
    }
  };

  if (isEditingTitle) {
    return (
      <div className="flex min-w-0 flex-col gap-1 px-2 py-1.5">
        <div className="flex min-w-0 items-center gap-1">
          <Input
            autoFocus
            value={titleDraft}
            maxLength={200}
            disabled={isSavingTitle}
            aria-label={`${job.title} ${t('simulation2.sidebar.renameJobAriaSuffix')}`}
            aria-invalid={renameError ? true : undefined}
            aria-describedby={renameError ? renameErrorId : undefined}
            className="h-9 min-w-0 flex-1 border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-2 text-[0.8125rem] [@media(pointer:coarse)]:h-11"
            onChange={(event) => setTitleDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void saveJobRename();
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                cancelJobRename();
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            disabled={isSavingTitle}
            title={t('simulation2.sidebar.saveTitle')}
            onClick={() => void saveJobRename()}
          >
            {isSavingTitle
              ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              : <Check className="h-3.5 w-3.5" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            disabled={isSavingTitle}
            title={t('simulation2.sidebar.cancelTitle')}
            onClick={cancelJobRename}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
        {renameError && (
          <p id={renameErrorId} role="alert" className="px-1 text-xs text-[var(--pfm-status-danger,#b23b47)]">{renameError}</p>
        )}
      </div>
    );
  }

  return (
    <JobVisualizationPreview job={job} simulationId={simulationId}>
    <div
      aria-current={active ? 'true' : undefined}
      className={`relative isolate flex min-h-11 min-w-0 items-center gap-1 overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] px-1 py-1 text-[0.8125rem] transition-colors before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:origin-center before:rounded-r-full before:bg-[var(--pfm-primary,#07539a)] before:transition-transform before:duration-200 before:content-[''] motion-reduce:transition-none motion-reduce:before:transition-none ${
        active ? 'bg-[var(--pfm-primary-soft,#eff6ff)] text-[var(--pfm-primary,#1d4ed8)] before:scale-y-100' : 'text-[var(--pfm-text,#0f172a)] before:scale-y-0'
      }`}
    >
      <button
        type="button"
        className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-[var(--pfm-radius-control,0.5rem)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#07539a)] disabled:pointer-events-none disabled:opacity-60 [@media(pointer:coarse)]:min-h-11"
        disabled={visualizationSelectionDisabled || !onSelectJob}
        onClick={() => onSelectJob?.(sessionId, simulationId, job)}
        title={job.title}
      >
        <StatusIcon className={`h-3.5 w-3.5 shrink-0 ${job.status === 'running' ? 'animate-spin text-primary motion-reduce:animate-none' : meta.className}`} />
        <span className={`min-w-0 flex-1 truncate ${saved ? 'text-slate-500' : ''}`}>{job.title}</span>
        <StatusBadge label={job.status === 'imported' ? t('simulation2.jobResults.statusImported') : meta.label} className={meta.className} />
        {job.status === 'completed' && <RunQualityBadge resultId={job.resultId} jobId={job.id} />}
      </button>
      {onRenameJob && (
        <Button
          ref={element => {
            renameButtonRef.current = element;
            if (element && shouldRestoreRenameFocusRef.current) {
              shouldRestoreRenameFocusRef.current = false;
              element.focus();
            }
          }}
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 text-[var(--pfm-text-muted,#64748b)] hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          disabled={actionsDisabled}
          title={actionsDisabled
            ? t('simulation2.sidebar.actionPending')
            : t('simulation2.sidebar.renameJob')}
          aria-label={actionsDisabled
            ? t('simulation2.sidebar.actionPending')
            : t('simulation2.sidebar.renameJob')}
          onClick={startJobRename}
        >
          <Pencil className="h-3 w-3" />
        </Button>
      )}
      {canCancel && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          disabled={actionsDisabled}
          title={actionsDisabled
            ? t('simulation2.sidebar.actionPending')
            : t('simulation2.sidebar.cancelJob')}
          aria-label={actionsDisabled
            ? t('simulation2.sidebar.actionPending')
            : t('simulation2.sidebar.cancelJob')}
          onClick={() => onCancelJob(job.id, simulationId)}
        >
          <XCircle className="h-3 w-3 text-[var(--pfm-status-danger,#b23b47)]" />
        </Button>
      )}
    </div>
    </JobVisualizationPreview>
  );
}
