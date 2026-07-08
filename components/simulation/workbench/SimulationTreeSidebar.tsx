'use client';

import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Check,
  Loader,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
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
import {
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
import { useSimulationJobResults } from '@/components/simulation/sessions/useSimulationJobResults';
import { useSimulationList } from '@/components/simulation/sessions/useSimulationList';
import type { ChatSessionNode, JobNode, SimulationNode } from './types';

const JOB_TREE_PAGE_SIZE = 8;

interface SimulationTreeSidebarProps {
  currentSessionId: string | null;
  currentSimulationId: string | null;
  currentSimulationTitle: string | null;
  currentSimulationStatus: SimulationStatus | null;
  currentJobId: string | null;
  refreshKey?: number;
  simulationRefreshKey?: number;
  jobResultRefreshKey?: number;
  actionsDisabled?: boolean;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  onSelectSimulation: (simulation: SimulationSummary) => void;
  onCancelJob: (jobId: string) => void;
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
  draft: { label: '초안', className: 'text-slate-500', Icon: Circle },
  ready: { label: '준비', className: 'text-blue-600', Icon: Circle },
  queued: { label: '대기', className: 'text-amber-600', Icon: Clock },
  running: { label: '실행', className: 'text-amber-600', Icon: Loader },
  completed: { label: '완료', className: 'text-green-600', Icon: CheckCircle2 },
  failed: { label: '실패', className: 'text-red-600', Icon: XCircle },
};

const JOB_STATUS_META: Record<
  JobStatus,
  { label: string; className: string; Icon: ComponentType<{ className?: string }> }
> = {
  submitted: { label: 'submitted', className: 'text-amber-600', Icon: Clock },
  pending: { label: 'pending', className: 'text-amber-600', Icon: Clock },
  running: { label: 'running', className: 'text-amber-600', Icon: Loader },
  completed: { label: 'done', className: 'text-green-600', Icon: CheckCircle2 },
  failed: { label: 'failed', className: 'text-red-600', Icon: XCircle },
  cancelled: { label: 'cancelled', className: 'text-slate-500', Icon: XCircle },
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
    title: job.jobId,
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
  activeJobs,
}: {
  sessions: ChatSessionSummary[];
  simulations: SimulationSummary[];
  currentSessionId: string | null;
  currentSimulationId: string | null;
  currentSimulationTitle: string | null;
  currentSimulationStatus: SimulationStatus | null;
  activeJobs: JobNode[];
}): ChatSessionNode[] {
  const simulationById = new Map(simulations.map(simulation => [simulation.simulationId, simulation]));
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
    const simulationJobs = linkedSimulation?.simulationId === currentSimulationId
      ? activeJobs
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
    <Badge variant="secondary" className={`h-5 rounded px-1.5 text-[10px] ${className}`}>
      {label}
    </Badge>
  );
}

export function SimulationTreeSidebar({
  currentSessionId,
  currentSimulationId,
  currentSimulationTitle,
  currentSimulationStatus,
  currentJobId,
  refreshKey,
  simulationRefreshKey,
  jobResultRefreshKey,
  actionsDisabled = false,
  onSelectSession,
  onNewSession,
  onSelectSimulation,
  onCancelJob,
  onDeletedSession,
  onRenamedSession,
}: SimulationTreeSidebarProps) {
  const { language, t } = useOptionalLanguage();
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(() => new Set());
  const [expandedSimulations, setExpandedSimulations] = useState<Set<string>>(() => new Set());
  const [jobPageBySimulationId, setJobPageBySimulationId] = useState<Record<string, number>>({});
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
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
  } = useSimulationJobResults({
    simulationId: currentSimulationId,
    refreshKey: jobResultRefreshKey,
  });

  const activeJobs = useMemo(
    () => (jobs ?? []).map(toJobNode),
    [jobs],
  );
  const nodes = useMemo(
    () => buildSessionNodes({
      sessions,
      simulations,
      currentSessionId,
      currentSimulationId,
      currentSimulationTitle,
      currentSimulationStatus,
      activeJobs,
    }),
    [
      activeJobs,
      currentSessionId,
      currentSimulationId,
      currentSimulationStatus,
      currentSimulationTitle,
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
    if (currentSimulationId) {
      setExpandedSimulations(current => new Set(current).add(currentSimulationId));
    }
  }, [currentSimulationId]);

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

  const refreshAll = () => {
    refreshCurrentPage();
    void refreshSimulations();
    void refreshJobs();
  };
  const setJobPage = (simulationId: string, page: number) => {
    setJobPageBySimulationId(current => ({
      ...current,
      [simulationId]: page,
    }));
  };
  const toggleSimulationExpansion = (
    simulation: SimulationNode,
    simulationSummary: SimulationSummary | null,
  ) => {
    const willExpand = !expandedSimulations.has(simulation.id);
    toggleExpanded(setExpandedSimulations, simulation.id);

    if (!willExpand) return;
    if (simulationSummary && simulation.id !== currentSimulationId) {
      onSelectSimulation(simulationSummary);
      return;
    }
    if (simulation.id === currentSimulationId) {
      void refreshJobs();
    }
  };
  const startRename = (session: ChatSessionSummary) => {
    if (actionsDisabled || deletingSessionId || renamingSessionId || deleteTarget) return;
    setEditingSessionId(session.sessionId);
    setEditingTitle(session.title);
    clearRenameError();
  };
  const cancelRename = () => {
    if (renamingSessionId) return;
    setEditingSessionId(null);
    setEditingTitle('');
    clearRenameError();
  };
  const saveRename = async (session: ChatSessionSummary) => {
    if (actionsDisabled || deletingSessionId || deleteTarget) return;

    const result = await renameSession(session, editingTitle);
    if (result.skipped || result.updated) {
      setEditingSessionId(null);
      setEditingTitle('');
      clearRenameError();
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
        className="flex h-full min-h-0 flex-col"
        data-testid="workspace-tabs"
        data-refresh-key={simulationRefreshKey ?? 0}
      >
      <div className="border-b border-slate-200 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-950">{t('simulation2.sidebar.workspace')}</h2>
            <p className="text-[11px] text-slate-500">{t('simulation2.sidebar.workspaceDescription')}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              disabled={isLoading || actionsDisabled}
              onClick={refreshAll}
              title={t('simulation2.sidebar.refresh')}
            >
              <RotateCcw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              disabled={actionsDisabled}
              onClick={onNewSession}
              title={t('simulation2.sidebar.newChat')}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-500">
          <span className="min-w-0 truncate">
            {t('simulation2.sidebar.sessionsLabel')} {sessionSafePage}/{sessionTotalPages} · {sessionTotal.toLocaleString()}{language === 'ko' ? t('simulation2.sidebar.sessionsUnit') : ` ${t('simulation2.sidebar.sessionsUnit')}`}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6"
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
              className="h-6 w-6"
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
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            type="search"
            value={searchTerm}
            onChange={event => updateSearchTerm(event.target.value)}
            placeholder={t('simulation2.sidebar.search')}
            className="h-8 border-slate-200 bg-slate-50 pl-7 pr-8 text-xs"
            aria-label={t('simulation2.sidebar.search')}
          />
          {searchTerm && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2"
              onClick={clearSearch}
              title={t('simulation2.sidebar.clearSearch')}
            >
              <X className="h-3 w-3" />
            </Button>
          )}
        </form>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-2">
        {firstError && (
          <Alert variant="destructive" className="mb-2 py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">{firstError}</AlertDescription>
          </Alert>
        )}

        {nodes.length === 0 && !isLoading ? (
          <p className="px-2 py-4 text-xs text-slate-500">{t('simulation2.sidebar.noSessions')}</p>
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
                      className="h-6 w-6 shrink-0"
                      onClick={() => toggleExpanded(setExpandedSessions, node.id)}
                      title={isSessionExpanded ? t('simulation2.sidebar.collapse') : t('simulation2.sidebar.expand')}
                    >
                      {isSessionExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    </Button>
                    {isEditingSession && sessionSummary ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1 rounded-md bg-blue-50 px-1 py-1">
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-primary" />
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
                          className="h-7 min-w-0 flex-1 border-blue-200 bg-white px-2 text-xs"
                          maxLength={200}
                          aria-label={`${node.title || t('simulation2.sidebar.untitledSession')} ${t('simulation2.sidebar.renameSessionAriaSuffix')}`}
                          disabled={isRenamingSession}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 shrink-0 text-primary"
                          onClick={() => void saveRename(sessionSummary)}
                          disabled={isRenamingSession || actionsDisabled || isDeletingSession}
                          title={t('simulation2.sidebar.saveTitle')}
                        >
                          {isRenamingSession ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 shrink-0 text-slate-500"
                          onClick={cancelRename}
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
                          className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors disabled:pointer-events-none ${
                            isActiveSession ? 'bg-blue-50 text-primary' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                          onClick={() => onSelectSession(node.id)}
                          disabled={disableSessionSelect}
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                          <span className="min-w-0 flex-1 truncate" title={node.title}>{node.title || t('simulation2.sidebar.untitledSession')}</span>
                          <span className="shrink-0 text-[10px] text-slate-400">
                            {node.updatedAt ? formatRelativeTime(node.updatedAt) : '-'}
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-slate-500 hover:text-primary"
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
                            className="h-6 w-6 text-slate-500 hover:text-red-500"
                            onClick={() => sessionSummary && setDeleteTarget(sessionSummary)}
                            disabled={disableDelete}
                            title={t('simulation2.sidebar.deleteSession')}
                          >
                            {isDeletingSession ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                  {rowRenameError && (
                    <p role="alert" className="ml-7 px-2 text-[10px] text-red-500">
                      {rowRenameError}
                    </p>
                  )}

                  {isSessionExpanded && (
                    <div className="ml-6 space-y-1 border-l border-slate-200 pl-2">
                      {node.simulation ? (
                        <SimulationTreeSimulation
                          simulation={node.simulation}
                          currentSimulationId={currentSimulationId}
                          currentJobId={currentJobId}
                          expanded={expandedSimulations.has(node.simulation.id)}
                          jobPage={jobPageBySimulationId[node.simulation.id] ?? 1}
                          jobsLoading={jobsLoading && node.simulation.id === currentSimulationId}
                          actionsDisabled={actionsDisabled}
                          simulationSummary={simulationSummary}
                          onToggle={() => toggleSimulationExpansion(node.simulation!, simulationSummary)}
                          onJobPageChange={setJobPage}
                          onSelectSimulation={onSelectSimulation}
                          onCancelJob={onCancelJob}
                        />
                      ) : (
                        <p className="px-2 py-1.5 text-[11px] text-slate-400">{t('simulation2.sidebar.noSimulation')}</p>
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
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}

function SimulationTreeSimulation({
  simulation,
  currentSimulationId,
  currentJobId,
  expanded,
  jobPage,
  jobsLoading,
  actionsDisabled,
  simulationSummary,
  onToggle,
  onJobPageChange,
  onSelectSimulation,
  onCancelJob,
}: {
  simulation: SimulationNode;
  currentSimulationId: string | null;
  currentJobId: string | null;
  expanded: boolean;
  jobPage: number;
  jobsLoading: boolean;
  actionsDisabled: boolean;
  simulationSummary: SimulationSummary | null;
  onToggle: () => void;
  onJobPageChange: (simulationId: string, page: number) => void;
  onSelectSimulation: (simulation: SimulationSummary) => void;
  onCancelJob: (jobId: string) => void;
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
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0"
          onClick={onToggle}
          title={expanded ? t('simulation2.sidebar.collapse') : t('simulation2.sidebar.expand')}
        >
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </Button>
        <button
          type="button"
          className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
            isActive ? 'bg-blue-50 text-primary' : 'text-slate-700 hover:bg-slate-50'
          }`}
          onClick={() => simulationSummary && onSelectSimulation(simulationSummary)}
          disabled={!simulationSummary}
        >
          <StatusIcon className={`h-3.5 w-3.5 shrink-0 ${meta.className} ${simulation.status === 'running' ? 'animate-spin' : ''}`} />
          <span className="min-w-0 flex-1 truncate" title={simulation.title}>{simulation.title || t('simulation2.sidebar.simulationFallback')}</span>
          <StatusBadge label={t(`simulation2.simStatus.${simulation.status}`)} className={meta.className} />
        </button>
      </div>

      {expanded && (
        <div className="ml-6 space-y-1 border-l border-slate-200 pl-2">
          {jobsLoading && simulation.jobs.length === 0 ? (
            <p className="px-2 py-1.5 text-[11px] text-slate-400">{t('simulation2.sidebar.jobsLoading')}</p>
          ) : simulation.jobs.length === 0 ? (
            <p className="px-2 py-1.5 text-[11px] text-slate-400">{t('simulation2.sidebar.noJobs')}</p>
          ) : (
            <>
              {visibleJobs.map(job => (
                <SimulationTreeJob
                  key={job.id}
                  job={job}
                  active={job.id === currentJobId}
                  actionsDisabled={actionsDisabled}
                  onCancelJob={onCancelJob}
                />
              ))}
              {simulation.jobs.length > JOB_TREE_PAGE_SIZE && (
                <div className="flex items-center justify-between gap-2 px-2 py-1 text-[10px] text-slate-500">
                  <span>
                    {t('simulation2.sidebar.jobsLabel')} {safeJobPage}/{totalJobPages} · {simulation.jobs.length.toLocaleString()}{language === 'ko' ? t('simulation2.sidebar.jobsUnit') : ` ${t('simulation2.sidebar.jobsUnit')}`}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5"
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
                      className="h-5 w-5"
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
      )}
    </div>
  );
}

function SimulationTreeJob({
  job,
  active,
  actionsDisabled,
  onCancelJob,
}: {
  job: JobNode;
  active: boolean;
  actionsDisabled: boolean;
  onCancelJob: (jobId: string) => void;
}) {
  const { t } = useOptionalLanguage();
  const meta = JOB_STATUS_META[job.status];
  const StatusIcon = meta.Icon;
  const canCancel = job.status === 'submitted' || job.status === 'pending' || job.status === 'running';

  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-xs ${
        active ? 'bg-blue-50 text-primary' : 'text-slate-700'
      }`}
    >
      <StatusIcon className={`h-3.5 w-3.5 shrink-0 ${meta.className} ${job.status === 'running' ? 'animate-spin' : ''}`} />
      <span className="min-w-0 flex-1 truncate" title={job.title}>{job.title}</span>
      <StatusBadge label={meta.label} className={meta.className} />
      {canCancel && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-5 w-5 shrink-0"
          disabled={actionsDisabled}
          title={t('simulation2.sidebar.cancelJob')}
          onClick={() => onCancelJob(job.id)}
        >
          <XCircle className="h-3 w-3 text-red-500" />
        </Button>
      )}
    </div>
  );
}
