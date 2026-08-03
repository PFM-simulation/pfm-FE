'use client';

import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Check,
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
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type UpdateChatSessionResponse,
} from '@/lib/api/chatSessions';
import { normalizeApiError } from '@/lib/api/errors';
import {
  listSimulationJobs,
  type JobStatus,
  type JobSummary,
} from '@/lib/api/jobs';
import {
  type SimulationStatus,
  type SimulationSummary,
} from '@/lib/api/simulations';
import { formatRelativeTime } from '@/lib/utils';
import { SessionDeleteDialog } from '@/components/simulation/sessions/SessionListView';
import { useChatSessions } from '@/components/simulation/sessions/useChatSessions';
import {
  useSimulationJobResults,
  type SimulationJobResultsState,
} from '@/components/simulation/sessions/useSimulationJobResults';
import { useSimulationList } from '@/components/simulation/sessions/useSimulationList';
import type { ChatSessionNode, JobNode, SimulationNode } from './types';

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
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  onSelectSimulation: (simulation: SimulationSummary) => void;
  onCancelJob: (jobId: string) => void;
  onRenameJob?: (jobId: string, title: string) => Promise<void>;
  onDeletedSession?: (
    session: ChatSessionSummary,
    response: DeleteChatSessionResponse,
  ) => void;
  onRenamedSession?: (
    previous: ChatSessionSummary,
    updated: UpdateChatSessionResponse,
  ) => void;
}

const SIMULATION_STATUS_META: Record<
  SimulationStatus,
  { label: string; className: string; Icon: ComponentType<{ className?: string }> }
> = {
  draft: { label: '초안', className: 'text-[var(--pfm-text-muted,#64748b)]', Icon: Circle },
  ready: { label: '준비', className: 'text-[var(--pfm-status-info,#1170bd)]', Icon: Circle },
  queued: { label: '대기', className: 'text-[var(--pfm-status-warning,#a15c07)]', Icon: Clock },
  running: { label: '실행', className: 'text-[var(--pfm-status-info,#1170bd)]', Icon: Loader },
  completed: { label: '완료', className: 'text-[var(--pfm-status-success,#166a4f)]', Icon: CheckCircle2 },
  failed: { label: '실패', className: 'text-[var(--pfm-status-danger,#b23b47)]', Icon: XCircle },
};

const JOB_STATUS_META: Record<
  JobStatus,
  { label: string; className: string; Icon: ComponentType<{ className?: string }> }
> = {
  submitted: { label: 'submitted', className: 'text-[var(--pfm-status-warning,#a15c07)]', Icon: Clock },
  pending: { label: 'pending', className: 'text-[var(--pfm-status-warning,#a15c07)]', Icon: Clock },
  running: { label: 'running', className: 'text-[var(--pfm-status-info,#1170bd)]', Icon: Loader },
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
}: {
  sessions: ChatSessionSummary[];
  simulations: SimulationSummary[];
  currentSessionId: string | null;
  currentSimulationId: string | null;
  currentSimulationTitle: string | null;
  currentSimulationStatus: SimulationStatus | null;
  jobsBySimulationId: ReadonlyMap<string, JobNode[]>;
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
    const simulation = linkedSimulation
      ? {
          id: linkedSimulation.simulationId,
          title: linkedSimulation.title,
          status: linkedSimulation.status,
          updatedAt: linkedSimulation.updatedAt,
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
  actionsDisabled = false,
  onSelectSession,
  onNewSession,
  onSelectSimulation,
  onCancelJob,
  onRenameJob,
  onDeletedSession,
  onRenamedSession,
}: SimulationTreeSidebarProps & { jobResults: SimulationJobResultsState }) {
  const { language, t } = useOptionalLanguage();
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(() => new Set());
  const [jobPageBySimulationId, setJobPageBySimulationId] = useState<Record<string, number>>({});
  const [jobsBySimulationId, setJobsBySimulationId] = useState<Record<string, JobSummary[]>>({});
  const [loadingJobSimulationIds, setLoadingJobSimulationIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [jobErrorBySimulationId, setJobErrorBySimulationId] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const renameButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const pendingRenameFocusIdRef = useRef<string | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const newSessionButtonRef = useRef<HTMLButtonElement | null>(null);
  const jobRequestsBySimulationIdRef = useRef(new Map<string, Promise<void>>());
  const jobResultsSimulationIdRef = useRef(currentSimulationId);
  const isMountedRef = useRef(true);
  const {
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
  const {
    allItems: simulations,
    error: simulationError,
    loading: simulationsLoading,
    refresh: refreshSimulations,
  } = useSimulationList({ refreshKey: simulationRefreshKey });
  const {
    jobs,
    error: jobError,
    loading: jobsLoading,
    refresh: refreshJobs,
  } = jobResults;

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadJobsForSimulation = useCallback((
    simulationId: string,
    { force = false }: { force?: boolean } = {},
  ): Promise<void> => {
    const inFlightRequest = jobRequestsBySimulationIdRef.current.get(simulationId);
    if (inFlightRequest) return inFlightRequest;
    if (!force && Object.prototype.hasOwnProperty.call(jobsBySimulationId, simulationId)) {
      return Promise.resolve();
    }

    setLoadingJobSimulationIds(current => new Set(current).add(simulationId));
    setJobErrorBySimulationId(current => {
      const next = { ...current };
      delete next[simulationId];
      return next;
    });

    const request = listSimulationJobs(simulationId, { sync: false })
      .then((response) => {
        if (!isMountedRef.current) return;
        setJobsBySimulationId(current => ({
          ...current,
          [simulationId]: response.items,
        }));
      })
      .catch((error: unknown) => {
        if (!isMountedRef.current) return;
        setJobErrorBySimulationId(current => ({
          ...current,
          [simulationId]: error instanceof Error
            ? error.message
            : '작업 목록을 불러오지 못했습니다.',
        }));
      })
      .finally(() => {
        jobRequestsBySimulationIdRef.current.delete(simulationId);
        if (!isMountedRef.current) return;
        setLoadingJobSimulationIds(current => {
          const next = new Set(current);
          next.delete(simulationId);
          return next;
        });
      });
    jobRequestsBySimulationIdRef.current.set(simulationId, request);

    return request;
  }, [jobsBySimulationId]);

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
      return nodesBySimulationId;
    },
    [jobsBySimulationId],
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
      sessions,
      simulations,
      currentSessionId,
      currentSimulationId,
      currentSimulationTitle,
      currentSimulationStatus,
      jobsBySimulationId: jobNodesBySimulationId,
    }),
    [
      currentSessionId,
      currentSimulationId,
      currentSimulationStatus,
      currentSimulationTitle,
      jobNodesBySimulationId,
      sessions,
      simulations,
    ],
  );
  const simulationSummaryById = useMemo(
    () => new Map(simulations.map(simulation => [simulation.simulationId, simulation])),
    [simulations],
  );
  const sessionSummaryById = useMemo(
    () => new Map(sessions.map(session => [session.sessionId, session])),
    [sessions],
  );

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
    if (
      node.simulation.id === currentSimulationId
      && (
        jobsLoading
        || Object.prototype.hasOwnProperty.call(
          jobsBySimulationId,
          node.simulation.id,
        )
      )
    ) return;

    void loadJobsForSimulation(node.simulation.id);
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
        void loadJobsForSimulation(node.simulation.id, { force: true });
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
      onRenamedSession?.(session, result.updated);
      void refreshSimulations();
    }
  };
  const confirmDelete = async () => {
    if (!deleteTarget) return;

    const target = deleteTarget;
    try {
      const response = await deleteSession(target);
      if (response) {
        onDeletedSession?.(target, response);
        void refreshSimulations();
        void refreshJobs();
      }
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <div
        className="flex h-full min-h-0 flex-col bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]"
        data-testid="workspace-tabs"
        data-refresh-key={simulationRefreshKey ?? 0}
        data-session-refresh-key={refreshKey ?? 0}
      >
      <div className="border-b border-[var(--pfm-border,#e2e8f0)] p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold tracking-tight">{t('simulation2.sidebar.workspace')}</h2>
            <p className="mt-0.5 text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.sidebar.workspaceDescription')}</p>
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

        <div className="mb-3 flex min-h-10 items-center justify-between gap-2 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-3 py-1.5 text-xs text-[var(--pfm-text-muted,#64748b)]">
          <span className="min-w-0 truncate">
            {t('simulation2.sidebar.sessionsLabel')} {sessionSafePage}/{sessionTotalPages} · {sessionTotal.toLocaleString()}{language === 'ko' ? t('simulation2.sidebar.sessionsUnit') : ` ${t('simulation2.sidebar.sessionsUnit')}`}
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
            className="h-10 rounded-[var(--pfm-radius-control,0.5rem)] border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] pl-9 pr-10 text-[13px] [@media(pointer:coarse)]:h-11"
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
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-3">
        {firstError && (
          <Alert variant="destructive" className="mb-2 py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-[13px]">{firstError}</AlertDescription>
          </Alert>
        )}

        {nodes.length === 0 && !isLoading ? (
          <p className="px-2 py-4 text-[13px] text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.sidebar.noSessions')}</p>
        ) : (
          <div className="space-y-1">
            {nodes.map(node => {
              const isSessionExpanded = expandedSessions.has(node.id);
              const isActiveSession = node.id === currentSessionId;
              const sessionSummary = sessionSummaryById.get(node.id) ?? null;
              const isEditingSession = editingSessionId === node.id;
              const isDeletingSession = deletingSessionId === node.id;
              const isRenamingSession = renamingSessionId === node.id;
              const isSessionActionPending = actionsDisabled || isDeletingSession || isRenamingSession;
              const disableSessionSelect = isSessionActionPending || isEditingSession;
              const disableRename = isSessionActionPending || !sessionSummary || !!deleteTarget;
              const disableDelete = isSessionActionPending || !sessionSummary || isEditingSession || !!renamingSessionId;
              const rowRenameError = renameError?.sessionId === node.id ? renameError.message : null;
              const rowRenameErrorId = `pfm-session-rename-error-${encodeURIComponent(node.id)}`;
              const simulationSummary = node.simulation
                ? simulationSummaryById.get(node.simulation.id) ?? null
                : null;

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
                          className="h-9 min-w-0 flex-1 border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-2 text-[13px] [@media(pointer:coarse)]:h-11"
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
                          className="h-9 w-9 shrink-0 text-[var(--pfm-primary,#1d4ed8)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                          onClick={() => void saveRename(sessionSummary)}
                          disabled={isRenamingSession || actionsDisabled || isDeletingSession}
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
                          className={`relative isolate flex min-h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] px-2 py-2 text-left text-[13px] transition-colors before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:origin-center before:rounded-r-full before:bg-[var(--pfm-primary,#07539a)] before:transition-transform before:duration-200 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#07539a)] motion-reduce:transition-none motion-reduce:before:transition-none disabled:pointer-events-none ${
                            isActiveSession ? 'bg-[var(--pfm-primary-soft,#eff6ff)] text-[var(--pfm-primary,#1d4ed8)] before:scale-y-100' : 'text-[var(--pfm-text,#0f172a)] before:scale-y-0 hover:bg-[var(--pfm-surface-subtle,#f8fafc)]'
                          }`}
                          onClick={() => onSelectSession(node.id)}
                          disabled={disableSessionSelect}
                          aria-current={isActiveSession ? 'true' : undefined}
                        >
                          <span className="min-w-0 flex-1 truncate" title={node.title}>{node.title || t('simulation2.sidebar.untitledSession')}</span>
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
                            className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-[var(--pfm-primary,#1d4ed8)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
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
                        <SimulationTreeSimulation
                          simulation={node.simulation}
                          currentSimulationId={currentSimulationId}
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
                          simulationSummary={simulationSummary}
                          onJobPageChange={setJobPage}
                          onSelectSimulation={onSelectSimulation}
                          onCancelJob={onCancelJob}
                          onRenameJob={onRenameJob}
                        />
                      ) : (
                        <p className="px-2 py-2 text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.sidebar.noSimulation')}</p>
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
        deleting={!!deletingSessionId}
        onOpenChange={(open) => {
          if (!open && !deletingSessionId) setDeleteTarget(null);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const returnTarget = deleteTriggerRef.current;
          if (returnTarget?.isConnected && !returnTarget.disabled) returnTarget.focus();
          else newSessionButtonRef.current?.focus();
        }}
        onConfirm={() => void confirmDelete()}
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

function SimulationTreeSimulation({
  simulation,
  currentSimulationId,
  currentJobId,
  jobPage,
  jobsLoading,
  jobsError,
  actionsDisabled,
  simulationSummary,
  onJobPageChange,
  onSelectSimulation,
  onCancelJob,
  onRenameJob,
}: {
  simulation: SimulationNode;
  currentSimulationId: string | null;
  currentJobId: string | null;
  jobPage: number;
  jobsLoading: boolean;
  jobsError: string | null;
  actionsDisabled: boolean;
  simulationSummary: SimulationSummary | null;
  onJobPageChange: (simulationId: string, page: number) => void;
  onSelectSimulation: (simulation: SimulationSummary) => void;
  onCancelJob: (jobId: string) => void;
  onRenameJob?: (jobId: string, title: string) => Promise<void>;
}) {
  const { language, t } = useOptionalLanguage();
  const meta = SIMULATION_STATUS_META[simulation.status];
  const StatusIcon = meta.Icon;
  const isActive = simulation.id === currentSimulationId;
  const totalJobPages = Math.max(1, Math.ceil(simulation.jobs.length / JOB_TREE_PAGE_SIZE));
  const safeJobPage = Math.min(jobPage, totalJobPages);
  const visibleJobs = simulation.jobs.slice(
    (safeJobPage - 1) * JOB_TREE_PAGE_SIZE,
    safeJobPage * JOB_TREE_PAGE_SIZE,
  );

  return (
    <div className="space-y-1">
      <div className="flex items-center">
        <button
          type="button"
          className={`relative isolate flex min-h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] px-2 py-2 text-left text-[13px] transition-colors before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:origin-center before:rounded-r-full before:bg-[var(--pfm-primary,#07539a)] before:transition-transform before:duration-200 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#07539a)] motion-reduce:transition-none motion-reduce:before:transition-none ${
            isActive ? 'bg-[var(--pfm-primary-soft,#eff6ff)] text-[var(--pfm-primary,#1d4ed8)] before:scale-y-100' : 'text-[var(--pfm-text,#0f172a)] before:scale-y-0 hover:bg-[var(--pfm-surface-subtle,#f8fafc)]'
          }`}
          onClick={() => simulationSummary && onSelectSimulation(simulationSummary)}
          disabled={!simulationSummary}
          aria-current={isActive ? 'true' : undefined}
        >
          <StatusIcon className={`h-3.5 w-3.5 shrink-0 ${meta.className} ${simulation.status === 'running' ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          <span className="min-w-0 flex-1 truncate" title={simulation.title}>{simulation.title || t('simulation2.sidebar.simulationFallback')}</span>
          <StatusBadge label={t(`simulation2.simStatus.${simulation.status}`)} className={meta.className} />
        </button>
      </div>

      <div className="ml-4 space-y-1 pl-2">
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
                  active={job.id === currentJobId}
                  actionsDisabled={actionsDisabled}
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
    </div>
  );
}

function SimulationTreeJob({
  job,
  active,
  actionsDisabled,
  onCancelJob,
  onRenameJob,
}: {
  job: JobNode;
  active: boolean;
  actionsDisabled: boolean;
  onCancelJob: (jobId: string) => void;
  onRenameJob?: (jobId: string, title: string) => Promise<void>;
}) {
  const { t } = useOptionalLanguage();
  const meta = JOB_STATUS_META[job.status];
  const StatusIcon = meta.Icon;
  const canCancel = job.status === 'submitted' || job.status === 'pending' || job.status === 'running';
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(job.title);
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const renameErrorId = `job-rename-error-${job.id}`;

  const startJobRename = () => {
    setTitleDraft(job.title);
    setRenameError(null);
    setIsEditingTitle(true);
  };

  const cancelJobRename = () => {
    setIsEditingTitle(false);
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
      setIsEditingTitle(false);
      return;
    }

    setIsSavingTitle(true);
    setRenameError(null);
    try {
      await onRenameJob(job.id, nextTitle);
      setIsEditingTitle(false);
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
            className="h-9 min-w-0 flex-1 border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-2 text-[13px] [@media(pointer:coarse)]:h-11"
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
            className="h-9 w-9 shrink-0 text-[var(--pfm-primary,#1d4ed8)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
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
    <div
      aria-current={active ? 'true' : undefined}
      className={`relative isolate flex min-h-11 min-w-0 items-center gap-2 overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] px-2 py-2 text-[13px] transition-colors before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:origin-center before:rounded-r-full before:bg-[var(--pfm-primary,#07539a)] before:transition-transform before:duration-200 before:content-[''] motion-reduce:transition-none motion-reduce:before:transition-none ${
        active ? 'bg-[var(--pfm-primary-soft,#eff6ff)] text-[var(--pfm-primary,#1d4ed8)] before:scale-y-100' : 'text-[var(--pfm-text,#0f172a)] before:scale-y-0'
      }`}
    >
      <StatusIcon className={`h-3.5 w-3.5 shrink-0 ${meta.className} ${job.status === 'running' ? 'animate-spin motion-reduce:animate-none' : ''}`} />
      <span className="min-w-0 flex-1 truncate" title={job.title}>{job.title}</span>
      <StatusBadge label={meta.label} className={meta.className} />
      {onRenameJob && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 text-[var(--pfm-text-muted,#64748b)] hover:text-[var(--pfm-primary,#1d4ed8)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          disabled={actionsDisabled}
          title={t('simulation2.sidebar.renameJob')}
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
          title={t('simulation2.sidebar.cancelJob')}
          onClick={() => onCancelJob(job.id)}
        >
          <XCircle className="h-3 w-3 text-[var(--pfm-status-danger,#b23b47)]" />
        </Button>
      )}
    </div>
  );
}
