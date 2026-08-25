'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  RefreshCw,
  Shield,
} from 'lucide-react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/apiClient';
import {
  getAdminActiveJobRefetchInterval,
  isActiveJobStatus,
} from '@/components/pages/admin/adminPolling';
import {
  readAdminSimulationResultsSnapshot,
  reconcileAdminTerminalJob,
  useCancelAdminJobMutation,
  useSyncAdminJobMutation,
} from '@/components/pages/admin/adminJobMutations';
import {
  getAdminInvalidStatusCorrection,
  getAdminNotFoundQueryCleanup,
  getAdminSimulationSelectionReset,
  useAdminUrlState,
} from '@/components/pages/admin/adminUrlState';
import { AdminOverviewPanel } from '@/components/pages/admin/adminOverviewPanel';
import { AdminAccountRequestsPanel } from '@/components/pages/admin/adminAccountRequestsPanel';
import { AdminUsersPanel } from '@/components/pages/admin/adminUsersPanel';
import { AdminSimulationsPanel } from '@/components/pages/admin/adminSimulationsPanel';
import { AdminSimulationDetailPanel } from '@/components/pages/admin/adminSimulationDetailPanel';
import { AdminSimulationJobsPanel } from '@/components/pages/admin/adminSimulationJobsPanel';
import { AdminSimulationResultsPanel } from '@/components/pages/admin/adminSimulationResultsPanel';
import {
  AdminGuardLoading,
  AdminGuardMessage,
} from '@/components/pages/admin/adminGuardPresenters';
import { useNodeMonitoringQueries } from '@/hooks/useNodeMonitoringQueries';
import { useLabHealthCheck } from '@/hooks/useLabHealthCheck';
import {
  formatAdminError,
} from '@/components/pages/admin/adminSharedPresenters';
import {
  clampPageSize,
  parseOptionalInteger,
} from '@/components/pages/admin/adminFormatters';
import { AdminPage } from '@/components/pages/admin/AdminPage';
import { AdminPage2 } from '@/components/pages/admin/AdminPage2';
import { AdminCmsAssetsPanel } from '@/components/pages/admin/AdminCmsAssetsPanel';
import { FeedbackSheetPage } from '@/components/pages/simulation/feedback/FeedbackSheetPage';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import {
  AdminAccountRequest,
  AdminUser,
  InputPreview,
  JobDetail,
  type JobStatus,
  JobSummary,
  UserRole,
  UserStatus,
  buildAdminQueryKeys,
  getSimulation,
  getSimulationInputPreview,
  getJob,
  getResult,
  listAdminAccountRequests,
  listAdminSimulations,
  listAdminUsers,
  listJobEvents,
  listResultFieldFiles,
  listResultFields,
  listSimulationResults,
  listSimulationJobs,
  reviewAccountRequest,
  updateAdminUser,
} from '@/lib/api/admin';

interface ReviewDialogState {
  request: AdminAccountRequest;
  action: 'approve' | 'reject';
}

interface UserUpdateDialogState {
  user: AdminUser;
  role: UserRole;
  status: UserStatus;
}

interface FieldFileFilterState {
  page: string;
  size: string;
  timestep: string;
  fromTimestep: string;
  toTimestep: string;
}

const CACHE_ONLY_SYNC = { sync: false } as const;
const LAB_SYNC = { sync: true } as const;
const DEFAULT_FIELD_FILE_FILTERS: FieldFileFilterState = {
  page: '1',
  size: '100',
  timestep: '',
  fromTimestep: '',
  toTimestep: '',
};
const ADMIN_MUTABLE_QUERY_OPTIONS = {
  staleTime: 0,
  refetchOnWindowFocus: true,
} as const;
const ADMIN_RESULT_MATERIALIZATION_INITIAL_DELAY_MS = 3_000;
const ADMIN_RESULT_MATERIALIZATION_MAX_DELAY_MS = 30_000;
const ADMIN_RESULT_MATERIALIZATION_MAX_ATTEMPTS = 8;
const ADMIN_RESULT_MATERIALIZATION_MAX_DURATION_MS = 180_000;

interface AdminResultMaterializationTracker {
  simulationId: string;
  jobId: string;
  status: JobStatus;
  needsConvergence: boolean;
  snapshotKey: string;
  attempt: number;
  startedAt: number;
  timeoutId: ReturnType<typeof setTimeout> | null;
  inFlight: boolean;
}

function getAdminResultMaterializationKey(simulationId: string, jobId: string) {
  return JSON.stringify([simulationId, jobId]);
}

function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError || (
    !!error
    && typeof error === 'object'
    && 'code' in error
    && 'status' in error
  );
}

export function AdminPage3() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    status: authSessionStatus,
    user: authUser,
    retry: retryAuthSession,
  } = useAuthSession();
  const { toast } = useToast();
  const { t } = useOptionalLanguage();

  const {
    rawStatus,
    activeTab,
    requestStatus,
    simulationStatus,
    ownerUserId,
    selectedSimulationId,
    selectedJobId,
    selectedResultId,
    requestPage,
    requestSize,
    replaceQuery,
  } = useAdminUrlState();

  const [reviewDialog, setReviewDialog] = useState<ReviewDialogState | null>(null);
  const [reviewRole, setReviewRole] = useState<UserRole>('user');
  const [rejectReason, setRejectReason] = useState('');
  const [userDialog, setUserDialog] = useState<UserUpdateDialogState | null>(null);
  const [inputPreview, setInputPreview] = useState<InputPreview | null>(null);
  const [cancelJobId, setCancelJobId] = useState<string | null>(null);
  const [selectedFieldName, setSelectedFieldName] = useState('');
  const [fieldFileFilters, setFieldFileFilters] = useState<FieldFileFilterState>(DEFAULT_FIELD_FILE_FILTERS);
  const previousSimulationIdRef = useRef(selectedSimulationId);
  const selectedResultIdRef = useRef(selectedResultId);
  const pendingSelectedResultIdRef = useRef<string | null>(null);
  const simulationDetailOpenerRef = useRef<HTMLElement | null>(null);
  const reconciledTerminalJobsRef = useRef(new Set<string>());
  const resultMaterializationTrackersRef = useRef(
    new Map<string, AdminResultMaterializationTracker>(),
  );
  const checkResultMaterializationRef = useRef<(trackerKey: string) => Promise<void>>(
    async () => undefined,
  );
  const selectedSimulationIdentityRef = useRef(selectedSimulationId);

  const openSimulationDetail = useCallback((simulationId: string) => {
    simulationDetailOpenerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    pendingSelectedResultIdRef.current = '';
    selectedResultIdRef.current = '';
    replaceQuery({
      simulationId,
      jobId: null,
      resultId: null,
    });
  }, [replaceQuery]);

  const closeSimulationDetail = useCallback(() => {
    pendingSelectedResultIdRef.current = '';
    selectedResultIdRef.current = '';
    replaceQuery({
      simulationId: null,
      jobId: null,
      resultId: null,
    });
  }, [replaceQuery]);

  useEffect(() => {
    const pendingResultId = pendingSelectedResultIdRef.current;
    if (pendingResultId !== null && pendingResultId !== selectedResultId) {
      return;
    }

    pendingSelectedResultIdRef.current = null;
    selectedResultIdRef.current = selectedResultId;
  }, [selectedResultId]);

  const stopResultMaterializationTracking = useCallback((trackerKey: string) => {
    const tracker = resultMaterializationTrackersRef.current.get(trackerKey);
    if (!tracker) return;
    if (tracker.timeoutId !== null) clearTimeout(tracker.timeoutId);
    resultMaterializationTrackersRef.current.delete(trackerKey);
  }, []);

  useEffect(() => {
    selectedSimulationIdentityRef.current = selectedSimulationId;
    resultMaterializationTrackersRef.current.forEach((tracker, trackerKey) => {
      if (tracker.simulationId !== selectedSimulationId) {
        stopResultMaterializationTracking(trackerKey);
      }
    });
    reconciledTerminalJobsRef.current.clear();
  }, [selectedSimulationId, stopResultMaterializationTracking]);

  useEffect(() => () => {
    // Prevent an already-started terminal reconciliation from re-arming a
    // tracker after this page has unmounted.
    selectedSimulationIdentityRef.current = '';
    resultMaterializationTrackersRef.current.forEach((tracker) => {
      if (tracker.timeoutId !== null) clearTimeout(tracker.timeoutId);
    });
    resultMaterializationTrackersRef.current.clear();
    reconciledTerminalJobsRef.current.clear();
  }, []);

  const accountQueryParams = useMemo(
    () => ({
      status: requestStatus === 'all' ? undefined : requestStatus,
      page: requestPage,
      size: requestSize,
    }),
    [requestStatus, requestPage, requestSize],
  );

  const simulationQueryParams = useMemo(
    () => ({
      status: simulationStatus === 'all' ? undefined : simulationStatus,
      userId: ownerUserId || undefined,
      page: requestPage,
      size: requestSize,
    }),
    [simulationStatus, ownerUserId, requestPage, requestSize],
  );

  const canUseAdmin =
    authSessionStatus === 'authenticated'
    && authUser?.role === 'admin'
    && authUser.status === 'active'
    && authUser.emailVerified;
  const nodeMonitoringQueries = useNodeMonitoringQueries(canUseAdmin && activeTab === 'overview');
  const labHealthCheck = useLabHealthCheck();
  const { refetchAll: refetchNodeMonitoring } = nodeMonitoringQueries;
  const { check: checkLabHealth } = labHealthCheck;
  const handleOverviewRefresh = useCallback(() => {
    refetchNodeMonitoring();
    checkLabHealth();
  }, [checkLabHealth, refetchNodeMonitoring]);

  const accountRequestsQuery = useQuery({
    queryKey: buildAdminQueryKeys.accountRequests(accountQueryParams),
    queryFn: () => listAdminAccountRequests(accountQueryParams),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'account-requests',
  });

  const usersQuery = useQuery({
    queryKey: buildAdminQueryKeys.users(),
    queryFn: listAdminUsers,
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'users',
  });

  const simulationsQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulations(simulationQueryParams),
    queryFn: () => listAdminSimulations(simulationQueryParams),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations',
  });

  const selectedSimulationQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulationDetail(selectedSimulationId),
    queryFn: () => getSimulation(selectedSimulationId),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
  });

  const jobsQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobs(selectedSimulationId, LAB_SYNC),
    // The polling request owns Lab synchronization; reading only the DB cache
    // can otherwise remain active until another screen performs a synced read.
    queryFn: () => listSimulationJobs(selectedSimulationId, LAB_SYNC),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
    refetchInterval: (query) => {
      const data = query.state.data as { items: JobSummary[] } | undefined;
      return getAdminActiveJobRefetchInterval(data?.items);
    },
  });

  const selectedJobQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobDetail(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: () => getJob(selectedJobId, CACHE_ONLY_SYNC),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedJobId,
    refetchInterval: (query) => {
      const data = query.state.data as JobDetail | undefined;
      return getAdminActiveJobRefetchInterval(data?.status);
    },
  });

  const jobEventsQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobEvents(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: () => listJobEvents(selectedJobId, CACHE_ONLY_SYNC),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin
      && activeTab === 'simulations'
      && !!selectedSimulationId
      && !!selectedJobId
      && selectedJobQuery.data?.simulationId === selectedSimulationId,
    refetchInterval: () => getAdminActiveJobRefetchInterval(selectedJobQuery.data?.status),
  });

  const scheduleResultMaterializationCheck = useCallback((trackerKey: string) => {
    const tracker = resultMaterializationTrackersRef.current.get(trackerKey);
    if (!tracker || tracker.inFlight || tracker.timeoutId !== null) return;
    if (selectedSimulationIdentityRef.current !== tracker.simulationId) {
      stopResultMaterializationTracking(trackerKey);
      return;
    }

    const now = Date.now();
    if (
      tracker.attempt >= ADMIN_RESULT_MATERIALIZATION_MAX_ATTEMPTS
      || now - tracker.startedAt >= ADMIN_RESULT_MATERIALIZATION_MAX_DURATION_MS
    ) {
      stopResultMaterializationTracking(trackerKey);
      return;
    }

    const delay = Math.min(
      ADMIN_RESULT_MATERIALIZATION_INITIAL_DELAY_MS * (2 ** Math.min(tracker.attempt, 4)),
      ADMIN_RESULT_MATERIALIZATION_MAX_DELAY_MS,
    );
    tracker.attempt += 1;
    tracker.timeoutId = setTimeout(() => {
      const currentTracker = resultMaterializationTrackersRef.current.get(trackerKey);
      if (currentTracker !== tracker) return;
      tracker.timeoutId = null;
      void checkResultMaterializationRef.current(trackerKey);
    }, delay);
  }, [stopResultMaterializationTracking]);

  const checkResultMaterialization = useCallback(async (trackerKey: string) => {
    const tracker = resultMaterializationTrackersRef.current.get(trackerKey);
    if (!tracker || tracker.inFlight) return;
    if (selectedSimulationIdentityRef.current !== tracker.simulationId) {
      stopResultMaterializationTracking(trackerKey);
      return;
    }

    tracker.inFlight = true;
    try {
      if (tracker.needsConvergence) {
        const convergedSnapshot = await reconcileAdminTerminalJob(
          queryClient,
          tracker.jobId,
          tracker.simulationId,
        );
        if (resultMaterializationTrackersRef.current.get(trackerKey) !== tracker) return;
        tracker.status = convergedSnapshot.status ?? tracker.status;
        tracker.needsConvergence = false;
        if (tracker.status !== 'completed' || convergedSnapshot.resultMaterialized) {
          reconciledTerminalJobsRef.current.add(tracker.snapshotKey);
          stopResultMaterializationTracking(trackerKey);
          return;
        }
      } else if (tracker.status === 'completed') {
        const results = await readAdminSimulationResultsSnapshot(
          queryClient,
          tracker.simulationId,
        );
        if (resultMaterializationTrackersRef.current.get(trackerKey) !== tracker) return;

        if (results.items.some(result => result.jobId === tracker.jobId)) {
          const finalSnapshot = await reconcileAdminTerminalJob(
            queryClient,
            tracker.jobId,
            tracker.simulationId,
          );
          if (resultMaterializationTrackersRef.current.get(trackerKey) !== tracker) return;
          tracker.status = finalSnapshot.status ?? tracker.status;
          tracker.needsConvergence = false;
          if (tracker.status !== 'completed' || finalSnapshot.resultMaterialized) {
            reconciledTerminalJobsRef.current.add(tracker.snapshotKey);
            stopResultMaterializationTracking(trackerKey);
            return;
          }
        }
      } else {
        reconciledTerminalJobsRef.current.add(tracker.snapshotKey);
        stopResultMaterializationTracking(trackerKey);
        return;
      }
    } catch {
      // Any failed step reopens the entire ordered terminal convergence chain.
      tracker.needsConvergence = true;
    }

    const currentTracker = resultMaterializationTrackersRef.current.get(trackerKey);
    if (currentTracker !== tracker) return;
    tracker.inFlight = false;
    scheduleResultMaterializationCheck(trackerKey);
  }, [queryClient, scheduleResultMaterializationCheck, stopResultMaterializationTracking]);
  checkResultMaterializationRef.current = checkResultMaterialization;

  const startResultMaterializationTracking = useCallback((
    simulationId: string,
    jobId: string,
    status: JobStatus,
    needsConvergence: boolean,
    snapshotKey: string,
  ) => {
    if (selectedSimulationIdentityRef.current !== simulationId) return;
    const trackerKey = getAdminResultMaterializationKey(simulationId, jobId);
    reconciledTerminalJobsRef.current.delete(snapshotKey);
    const existingTracker = resultMaterializationTrackersRef.current.get(trackerKey);
    if (existingTracker) {
      existingTracker.status = status;
      existingTracker.needsConvergence = existingTracker.needsConvergence || needsConvergence;
      existingTracker.snapshotKey = snapshotKey;
      return;
    }

    resultMaterializationTrackersRef.current.set(trackerKey, {
      simulationId,
      jobId,
      status,
      needsConvergence,
      snapshotKey,
      attempt: 0,
      startedAt: Date.now(),
      timeoutId: null,
      inFlight: false,
    });
    scheduleResultMaterializationCheck(trackerKey);
  }, [scheduleResultMaterializationCheck]);

  const reconcileTerminalSnapshot = useCallback((job: JobSummary, simulationId: string) => {
    const trackerKey = getAdminResultMaterializationKey(simulationId, job.jobId);
    if (isActiveJobStatus(job.status)) {
      stopResultMaterializationTracking(trackerKey);
      return;
    }
    const existingTracker = resultMaterializationTrackersRef.current.get(trackerKey);
    if (existingTracker?.status === job.status) return;
    if (existingTracker) stopResultMaterializationTracking(trackerKey);

    const snapshotKey = [simulationId, job.jobId, job.status, job.finishedAt ?? ''].join(':');
    if (reconciledTerminalJobsRef.current.has(snapshotKey)) return;

    reconciledTerminalJobsRef.current.add(snapshotKey);
    void reconcileAdminTerminalJob(queryClient, job.jobId, simulationId)
      .then((snapshot) => {
        const canonicalStatus = snapshot.status ?? job.status;
        if (canonicalStatus === 'completed' && !snapshot.resultMaterialized) {
          startResultMaterializationTracking(
            simulationId,
            job.jobId,
            canonicalStatus,
            false,
            snapshotKey,
          );
          return;
        }
        stopResultMaterializationTracking(trackerKey);
      })
      .catch(() => {
        reconciledTerminalJobsRef.current.delete(snapshotKey);
        startResultMaterializationTracking(
          simulationId,
          job.jobId,
          job.status,
          true,
          snapshotKey,
        );
      });
  }, [
    queryClient,
    startResultMaterializationTracking,
    stopResultMaterializationTracking,
  ]);

  useEffect(() => {
    if (!selectedSimulationId) return;
    jobsQuery.data?.items.forEach((job) => reconcileTerminalSnapshot(job, selectedSimulationId));
  }, [
    jobsQuery.data?.items,
    jobsQuery.dataUpdatedAt,
    reconcileTerminalSnapshot,
    selectedSimulationId,
  ]);

  useEffect(() => {
    const job = selectedJobQuery.data;
    if (!job) return;
    reconcileTerminalSnapshot(job, job.simulationId || selectedSimulationId);
  }, [
    reconcileTerminalSnapshot,
    selectedJobQuery.data,
    selectedJobQuery.dataUpdatedAt,
    selectedSimulationId,
  ]);

  const resultsQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulationResults(selectedSimulationId),
    queryFn: () => listSimulationResults(selectedSimulationId),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
  });

  useEffect(() => {
    if (!selectedSimulationId || !resultsQuery.data?.items.length) return;
    const materializedJobIds = new Set(resultsQuery.data.items.map(result => result.jobId));
    resultMaterializationTrackersRef.current.forEach((tracker, trackerKey) => {
      if (
        tracker.simulationId !== selectedSimulationId
        || tracker.inFlight
        || !materializedJobIds.has(tracker.jobId)
      ) return;

      if (tracker.timeoutId !== null) {
        clearTimeout(tracker.timeoutId);
        tracker.timeoutId = null;
      }
      void checkResultMaterializationRef.current(trackerKey);
    });
  }, [resultsQuery.data?.items, selectedSimulationId]);

  const selectedResultQuery = useQuery({
    queryKey: buildAdminQueryKeys.resultDetail(selectedResultId),
    queryFn: () => getResult(selectedResultId),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedResultId,
  });

  const resultFieldsQuery = useQuery({
    queryKey: buildAdminQueryKeys.resultFields(selectedResultId),
    queryFn: () => listResultFields(selectedResultId),
    enabled: false,
  });

  const inputPreviewMutation = useMutation({
    mutationFn: getSimulationInputPreview,
    onSuccess: (data) => {
      setInputPreview(data);
    },
    onError: (error) => {
      const isNotExecutable = isApiError(error) && error.status === 409;
      toast({
        title: isNotExecutable ? 'Input preview unavailable' : 'Input preview failed',
        description: isNotExecutable
          ? 'The simulation is not executable yet.'
          : formatAdminError(error),
        variant: 'destructive',
      });
    },
  });
  const resetInputPreviewMutation = inputPreviewMutation.reset;

  const syncJobMutation = useSyncAdminJobMutation({ selectedSimulationId });
  const cancelJobMutation = useCancelAdminJobMutation({
    selectedSimulationId,
    onCancelled: () => setCancelJobId(null),
  });

  const buildFieldFileParams = useCallback((overrides: Partial<FieldFileFilterState> = {}) => {
    const nextFilters = { ...fieldFileFilters, ...overrides };
    const page = Math.max(1, parseOptionalInteger(nextFilters.page) ?? 1);
    const size = clampPageSize(nextFilters.size);
    const timestep = parseOptionalInteger(nextFilters.timestep);
    const fromTimestep = parseOptionalInteger(nextFilters.fromTimestep);
    const toTimestep = parseOptionalInteger(nextFilters.toTimestep);

    return {
      nextFilters: {
        ...nextFilters,
        page: String(page),
        size: String(size),
      },
      params: {
        page,
        size,
        ...(timestep !== undefined ? { timestep } : {}),
        ...(fromTimestep !== undefined ? { fromTimestep } : {}),
        ...(toTimestep !== undefined ? { toTimestep } : {}),
      },
      fromTimestep,
      toTimestep,
    };
  }, [fieldFileFilters]);

  const fieldFileQueryParams = useMemo(
    () => buildFieldFileParams().params,
    [buildFieldFileParams],
  );

  const fieldFilesQuery = useQuery({
    queryKey: buildAdminQueryKeys.resultFieldFiles(
      selectedResultId,
      selectedFieldName,
      fieldFileQueryParams,
    ),
    queryFn: () => listResultFieldFiles(
      selectedResultId,
      selectedFieldName,
      fieldFileQueryParams,
    ),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin
      && activeTab === 'simulations'
      && !!selectedResultId
      && !!selectedFieldName,
  });

  useEffect(() => {
    if (!fieldFilesQuery.isError) return;
    toast({
      title: 'Field files failed',
      description: formatAdminError(fieldFilesQuery.error),
      variant: 'destructive',
    });
  }, [fieldFilesQuery.isError, fieldFilesQuery.error, toast]);

  const loadFieldFiles = useCallback((fieldName: string, overrides: Partial<FieldFileFilterState> = {}) => {
    if (!selectedResultId) return;
    const { nextFilters, params, fromTimestep, toTimestep } = buildFieldFileParams(overrides);
    if (fromTimestep !== undefined && toTimestep !== undefined && fromTimestep > toTimestep) {
      toast({
        title: 'Invalid timestep range',
        description: 'fromTimestep must be less than or equal to toTimestep.',
        variant: 'destructive',
      });
      return;
    }

    setSelectedFieldName(fieldName);
    setFieldFileFilters(nextFilters);
    const isCurrentQuery =
      selectedFieldName === fieldName
      && JSON.stringify(fieldFileQueryParams) === JSON.stringify(params);
    if (isCurrentQuery) {
      void fieldFilesQuery.refetch();
    }
  }, [
    buildFieldFileParams,
    fieldFileQueryParams,
    fieldFilesQuery,
    selectedFieldName,
    selectedResultId,
    toast,
  ]);

  useEffect(() => {
    const correction = getAdminInvalidStatusCorrection({ activeTab, rawStatus });
    if (correction) replaceQuery(correction);
  }, [activeTab, rawStatus, replaceQuery]);

  useEffect(() => {
    setInputPreview(null);
    resetInputPreviewMutation();
  }, [selectedSimulationId, resetInputPreviewMutation]);

  useEffect(() => {
    const correction = getAdminSimulationSelectionReset(previousSimulationIdRef.current, {
      selectedSimulationId,
      selectedJobId,
      selectedResultId,
    });
    previousSimulationIdRef.current = selectedSimulationId;
    if (correction) replaceQuery(correction);
  }, [selectedSimulationId, selectedJobId, selectedResultId, replaceQuery]);

  useEffect(() => {
    setSelectedFieldName('');
    setFieldFileFilters(DEFAULT_FIELD_FILE_FILTERS);
  }, [selectedResultId]);

  useEffect(() => {
    if (
      activeTab === 'simulations'
      && simulationsQuery.isSuccess
      && requestPage > 1
      && simulationsQuery.data.items.length === 0
    ) {
      toast({
        title: 'No more simulations',
        description: 'Returning to the previous page.',
      });
      replaceQuery({ page: requestPage - 1 });
    }
  }, [
    activeTab,
    simulationsQuery.isSuccess,
    simulationsQuery.data,
    requestPage,
    replaceQuery,
    toast,
  ]);

  useEffect(() => {
    if (
      activeTab !== 'simulations'
      || !selectedSimulationId
      || !selectedJobId
      || !selectedJobQuery.data
      || selectedJobQuery.data.simulationId === selectedSimulationId
    ) return;

    toast({
      title: 'Job selection corrected',
      description: 'The selected Job does not belong to this Simulation.',
      variant: 'destructive',
    });
    replaceQuery(getAdminNotFoundQueryCleanup('job'));
  }, [
    activeTab,
    replaceQuery,
    selectedJobId,
    selectedJobQuery.data,
    selectedSimulationId,
    toast,
  ]);

  useEffect(() => {
    if (
      activeTab !== 'simulations'
      || !selectedSimulationId
      || !selectedResultId
      || !selectedResultQuery.data
      || selectedResultQuery.data.simulationId === selectedSimulationId
    ) return;

    toast({
      title: 'Result selection corrected',
      description: 'The selected Result does not belong to this Simulation.',
      variant: 'destructive',
    });
    replaceQuery(getAdminNotFoundQueryCleanup('result'));
  }, [
    activeTab,
    replaceQuery,
    selectedResultId,
    selectedResultQuery.data,
    selectedSimulationId,
    toast,
  ]);

  useEffect(() => {
    if (
      activeTab === 'simulations'
      && selectedSimulationId
      && selectedSimulationQuery.isError
      && isApiError(selectedSimulationQuery.error)
      && selectedSimulationQuery.error.status === 404
    ) {
      toast({
        title: 'Simulation not found',
        description: 'The selected simulation is no longer available.',
        variant: 'destructive',
      });
      closeSimulationDetail();
    }
  }, [
    activeTab,
    selectedSimulationId,
    selectedSimulationQuery.isError,
    selectedSimulationQuery.error,
    closeSimulationDetail,
    toast,
  ]);

  useEffect(() => {
    if (
      activeTab === 'simulations'
      && selectedJobId
      && selectedJobQuery.isError
      && isApiError(selectedJobQuery.error)
      && selectedJobQuery.error.status === 404
    ) {
      toast({
        title: 'Job not found',
        description: 'The selected job is no longer available.',
        variant: 'destructive',
      });
      replaceQuery(getAdminNotFoundQueryCleanup('job'));
    }
  }, [
    activeTab,
    selectedJobId,
    selectedJobQuery.isError,
    selectedJobQuery.error,
    replaceQuery,
    toast,
  ]);

  useEffect(() => {
    if (
      activeTab === 'simulations'
      && selectedResultId
      && selectedResultQuery.isError
      && isApiError(selectedResultQuery.error)
      && selectedResultQuery.error.status === 404
    ) {
      toast({
        title: 'Result not found',
        description: 'The selected result is no longer available.',
        variant: 'destructive',
      });
      replaceQuery(getAdminNotFoundQueryCleanup('result'));
    }
  }, [
    activeTab,
    selectedResultId,
    selectedResultQuery.isError,
    selectedResultQuery.error,
    replaceQuery,
    toast,
  ]);

  const reviewMutation = useMutation({
    mutationFn: async (state: ReviewDialogState) => reviewAccountRequest(state.request.requestId, {
      action: state.action,
      role: state.action === 'approve' ? reviewRole : undefined,
      reason: state.action === 'reject' ? rejectReason || undefined : undefined,
    }),
    onSuccess: async () => {
      toast({ title: 'Account request updated' });
      setReviewDialog(null);
      setRejectReason('');
      setReviewRole('user');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.accountRequestsRoot() }),
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.users() }),
      ]);
    },
    onError: async (error) => {
      const isAlreadyReviewedRequest = isApiError(error) && error.status === 409;
      toast({
        title: isAlreadyReviewedRequest
          ? 'Account request already reviewed'
          : 'Account request update failed',
        description: isAlreadyReviewedRequest
          ? 'This account request has already been reviewed. The list will be refreshed.'
          : formatAdminError(error),
        variant: 'destructive',
      });
      if (isAlreadyReviewedRequest) {
        await queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.accountRequestsRoot() });
      }
    },
  });

  const userMutation = useMutation({
    mutationFn: (state: UserUpdateDialogState) => updateAdminUser(state.user.userId, {
      role: state.role,
      status: state.status,
    }),
    onSuccess: async (_data, variables) => {
      toast({ title: 'User updated' });
      setUserDialog(null);
      await queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.users() });
      if (variables.user.userId === authUser?.userId) retryAuthSession();
    },
    onError: (error) => {
      toast({
        title: 'User update failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
  });

  const selectedSimulationSummary = simulationsQuery.data?.items.find(
    (simulation) => simulation.simulationId === selectedSimulationId,
  );
  const selectedJobFromList = jobsQuery.data?.items.find((job) => job.jobId === selectedJobId);
  const selectedJobParentMatches = !selectedJobQuery.data
    || selectedJobQuery.data.simulationId === selectedSimulationId;
  const selectedJobStatus = selectedJobQuery.data?.status || selectedJobFromList?.status;
  const selectedJobIsActive = isActiveJobStatus(selectedJobStatus);
  const canCancelSelectedJob =
    selectedJobParentMatches
    && selectedJobIsActive
    && !!selectedJobQuery.data?.labJobId
    && !cancelJobMutation.isPending;
  const selectedResultFromList = resultsQuery.data?.items.find((result) => result.resultId === selectedResultId);
  const selectedResultSummary = selectedResultQuery.data?.summary;
  const resultFields = resultFieldsQuery.data?.items || [];
  const fallbackFieldNames = Array.isArray(selectedResultSummary?.fields)
    ? selectedResultSummary.fields
    : [];
  const isCmsTab =
    activeTab === 'cms-posts'
    || activeTab === 'cms-content'
    || activeTab === 'cms-assets'
    || activeTab === 'feedback-sheets';
  const handleRefreshResults = useCallback(() => {
    void resultsQuery.refetch();
    if (selectedResultId) {
      void selectedResultQuery.refetch();
    }
  }, [resultsQuery, selectedResultId, selectedResultQuery]);

  if (authSessionStatus === 'loading') {
    return <AdminGuardLoading />;
  }

  if (authSessionStatus === 'error') {
    return (
      <AdminGuardMessage
        title="Unable to verify administrator access"
        description="Check the connection and retry. The admin console remains closed until the account is verified."
        action={<Button onClick={retryAuthSession}>Retry authorization</Button>}
      />
    );
  }

  if (authSessionStatus !== 'authenticated' || !authUser) {
    return (
      <AdminGuardMessage
        title="PFM admin authentication required"
        description="Sign in with an active administrator account to continue."
        action={<Button onClick={() => router.push('/pfm_chat/login')}>Go to PFM login</Button>}
      />
    );
  }

  if (authUser.role !== 'admin') {
    return (
      <AdminGuardMessage
        title={t('admin.guard.adminRequiredTitle')}
        description={t('admin.guard.adminRequiredDescription')}
      />
    );
  }

  if (authUser.status !== 'active') {
    return (
      <AdminGuardMessage
        title={t('admin.guard.inactiveTitle')}
        description={t('admin.guard.inactiveDescription')}
      />
    );
  }

  if (!authUser.emailVerified) {
    return (
      <AdminGuardMessage
        title="Email verification required"
        description="Verify the administrator account email before opening the admin console."
      />
    );
  }

  return (
    <div className="mx-auto max-w-screen-2xl px-4 py-6 md:px-6 md:py-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">{t('admin.title')}</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {authUser.name} ({authUser.loginId}) - {authUser.organization || t('admin.noOrganization')}
          </p>
        </div>
        {!isCmsTab && (
          <Button
            variant="outline"
            onClick={() => {
              if (activeTab === 'overview') {
                handleOverviewRefresh();
              }
              if (activeTab === 'account-requests') {
                accountRequestsQuery.refetch();
              }
              if (activeTab === 'users') {
                usersQuery.refetch();
              }
              if (activeTab === 'simulations') {
                simulationsQuery.refetch();
                if (selectedSimulationId) selectedSimulationQuery.refetch();
                if (selectedSimulationId) jobsQuery.refetch();
                if (selectedJobId) {
                  selectedJobQuery.refetch();
                  jobEventsQuery.refetch();
                }
                if (selectedSimulationId) resultsQuery.refetch();
                if (selectedResultId) selectedResultQuery.refetch();
              }
            }}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            {t('admin.refresh')}
          </Button>
        )}
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => replaceQuery({ tab: value, page: 1 })}
        className="space-y-4"
      >
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 xl:grid-cols-8">
          <TabsTrigger value="overview">{t('admin.tabs.system')}</TabsTrigger>
          <TabsTrigger value="account-requests">{t('admin.tabs.requests')}</TabsTrigger>
          <TabsTrigger value="users">{t('admin.tabs.users')}</TabsTrigger>
          <TabsTrigger value="simulations">{t('admin.tabs.simulations')}</TabsTrigger>
          <TabsTrigger value="cms-posts">{t('admin.tabs.cmsPosts')}</TabsTrigger>
          <TabsTrigger value="cms-content">{t('admin.tabs.cmsContent')}</TabsTrigger>
          <TabsTrigger value="cms-assets">{t('admin.tabs.cmsAssets')}</TabsTrigger>
          <TabsTrigger value="feedback-sheets">{t('admin.tabs.feedbackSheets')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <AdminOverviewPanel
            count={nodeMonitoringQueries.count}
            cpuUsage={nodeMonitoringQueries.cpuUsage}
            isRefreshing={nodeMonitoringQueries.isRefreshing || labHealthCheck.isChecking}
            onRefresh={handleOverviewRefresh}
            healthStatus={labHealthCheck.status}
          />
        </TabsContent>

        <TabsContent value="account-requests">
          <AdminAccountRequestsPanel
            accountRequests={{
              data: accountRequestsQuery.data,
              error: accountRequestsQuery.error,
              isError: accountRequestsQuery.isError,
              isLoading: accountRequestsQuery.isLoading,
              isFetching: accountRequestsQuery.isFetching,
            }}
            requestStatus={requestStatus}
            requestPage={requestPage}
            requestSize={requestSize}
            onStatusChange={(status) => replaceQuery({ status, page: 1 })}
            onPageChange={(page) => replaceQuery({ page })}
            onReview={(request, action) => {
              if (action === 'approve') setReviewRole('user');
              setRejectReason('');
              setReviewDialog({ request, action });
            }}
          />
        </TabsContent>

        <TabsContent value="users">
          <AdminUsersPanel
            users={{
              data: usersQuery.data,
              error: usersQuery.error,
              isError: usersQuery.isError,
              isLoading: usersQuery.isLoading,
            }}
            onEditUser={(user) => setUserDialog({
              user,
              role: user.role,
              status: user.status,
            })}
          />
        </TabsContent>

        <TabsContent value="simulations" className="space-y-4">
          <AdminSimulationsPanel
            simulations={{
              data: simulationsQuery.data,
              error: simulationsQuery.error,
              isError: simulationsQuery.isError,
              isFetching: simulationsQuery.isFetching,
              isLoading: simulationsQuery.isLoading,
            }}
            simulationStatus={simulationStatus}
            ownerUserId={ownerUserId}
            requestPage={requestPage}
            requestSize={requestSize}
            onStatusChange={(status) => replaceQuery({
              status: status === 'all' ? null : status,
              page: 1,
            })}
            onOwnerUserIdChange={(nextOwnerUserId) => replaceQuery({
              ownerUserId: nextOwnerUserId || null,
              page: 1,
            })}
            onSizeChange={(size) => replaceQuery({
              size,
              page: 1,
            })}
            onPageChange={(page) => replaceQuery({ page })}
            onSelectSimulation={openSimulationDetail}
          />

          <Dialog
            open={activeTab === 'simulations' && !!selectedSimulationId}
            onOpenChange={(open) => {
              if (!open) closeSimulationDetail();
            }}
          >
            <DialogContent
              className="flex max-h-[calc(100dvh-1rem)] min-h-0 w-[calc(100vw-1rem)] max-w-[96vw] flex-col gap-0 overflow-hidden p-0 sm:max-h-[92dvh] sm:max-w-[1440px]"
              onCloseAutoFocus={(event) => {
                const opener = simulationDetailOpenerRef.current;
                simulationDetailOpenerRef.current = null;
                if (!opener?.isConnected) return;

                event.preventDefault();
                opener.focus({ preventScroll: true });
              }}
            >
              <DialogHeader className="sr-only">
                <DialogTitle>Simulation detail</DialogTitle>
                <DialogDescription>
                  Read-only Simulation, Job, and Result information for the selected simulation.
                </DialogDescription>
              </DialogHeader>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
                <AdminSimulationDetailPanel
                  selectedSimulationId={selectedSimulationId}
                  simulation={selectedSimulationQuery.data}
                  simulationError={selectedSimulationQuery.error}
                  isSimulationError={selectedSimulationQuery.isError}
                  isSimulationLoading={selectedSimulationQuery.isLoading}
                  ownerName={selectedSimulationSummary?.owner.name ?? null}
                  ownerUserId={selectedSimulationSummary?.owner.userId ?? null}
                  lastExecutedAt={selectedSimulationSummary?.lastExecutedAt ?? null}
                  inputPreview={inputPreview}
                  inputPreviewError={inputPreviewMutation.error}
                  isInputPreviewError={inputPreviewMutation.isError}
                  isInputPreviewPending={inputPreviewMutation.isPending}
                  onLoadInputPreview={(simulationId) => inputPreviewMutation.mutate(simulationId)}
                >
                  <AdminSimulationJobsPanel
                    jobs={{
                      data: jobsQuery.data,
                      error: jobsQuery.error,
                      isError: jobsQuery.isError,
                      isFetching: jobsQuery.isFetching,
                      isLoading: jobsQuery.isLoading,
                    }}
                    selectedJob={{
                      data: selectedJobParentMatches ? selectedJobQuery.data : undefined,
                      error: selectedJobQuery.error,
                      isError: selectedJobQuery.isError,
                      isLoading: selectedJobQuery.isLoading,
                    }}
                    jobEvents={{
                      data: jobEventsQuery.data,
                      error: jobEventsQuery.error,
                      isError: jobEventsQuery.isError,
                      isFetching: jobEventsQuery.isFetching,
                      isLoading: jobEventsQuery.isLoading,
                    }}
                    selectedJobId={selectedJobId}
                    selectedJobStatus={selectedJobStatus}
                    selectedJobIsActive={selectedJobIsActive}
                    canCancelSelectedJob={canCancelSelectedJob}
                    isSyncPending={syncJobMutation.isPending}
                    syncJob={{
                      error: syncJobMutation.error,
                      isError: syncJobMutation.isError,
                    }}
                    cancelJob={{
                      error: cancelJobMutation.error,
                      isError: cancelJobMutation.isError,
                    }}
                    onCacheRefresh={() => {
                      jobsQuery.refetch();
                      if (selectedJobId) {
                        selectedJobQuery.refetch();
                        jobEventsQuery.refetch();
                      }
                    }}
                    onSyncJob={(jobId) => {
                      if (selectedJobParentMatches) syncJobMutation.mutate(jobId);
                    }}
                    onCancelJob={(jobId) => {
                      if (selectedJobParentMatches) setCancelJobId(jobId);
                    }}
                    onSelectJob={(jobId) => replaceQuery({ jobId })}
                  />

                  <AdminSimulationResultsPanel
                    results={{
                      data: resultsQuery.data,
                      error: resultsQuery.error,
                      isError: resultsQuery.isError,
                      isFetching: resultsQuery.isFetching,
                      isLoading: resultsQuery.isLoading,
                    }}
                    selectedResult={{
                      data: selectedResultQuery.data,
                      error: selectedResultQuery.error,
                      isError: selectedResultQuery.isError,
                      isLoading: selectedResultQuery.isLoading,
                    }}
                    resultFields={{
                      data: resultFieldsQuery.data,
                      error: resultFieldsQuery.error,
                      isError: resultFieldsQuery.isError,
                      isFetching: resultFieldsQuery.isFetching,
                    }}
                    fieldFiles={{
                      data: fieldFilesQuery.data ?? null,
                      error: fieldFilesQuery.error,
                      isError: fieldFilesQuery.isError,
                      isFetching: fieldFilesQuery.isFetching,
                    }}
                    resultFieldItems={resultFields}
                    fallbackFieldNames={fallbackFieldNames}
                    selectedResultId={selectedResultId}
                    selectedResultStatus={selectedResultFromList?.status}
                    selectedResultSummary={selectedResultSummary}
                    selectedFieldName={selectedFieldName}
                    fieldFileFilters={fieldFileFilters}
                    onRefreshResults={handleRefreshResults}
                    onSelectResult={(resultId) => {
                      pendingSelectedResultIdRef.current = resultId;
                      selectedResultIdRef.current = resultId;
                      replaceQuery({ resultId });
                    }}
                    onLoadFields={() => {
                      void resultFieldsQuery.refetch();
                    }}
                    onFieldFileFiltersChange={setFieldFileFilters}
                    onLoadFieldFiles={loadFieldFiles}
                  />
                </AdminSimulationDetailPanel>
              </div>
            </DialogContent>
          </Dialog>
        </TabsContent>

        <TabsContent value="cms-posts" className="space-y-4">
          <AdminPage
            embedded
          />
        </TabsContent>

        <TabsContent value="feedback-sheets" className="space-y-4">
          <FeedbackSheetPage
            user={authUser}
            initialJobId={selectedJobId || null}
            embedded
            mode="manager"
          />
        </TabsContent>

        <TabsContent value="cms-content" className="space-y-4">
          <AdminPage2
            embedded
          />
        </TabsContent>

        <TabsContent value="cms-assets" className="space-y-4">
          <AdminCmsAssetsPanel />
        </TabsContent>
      </Tabs>

      <Dialog open={!!reviewDialog} onOpenChange={(open) => !open && setReviewDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewDialog?.action === 'approve' ? t('admin.review.approveTitle') : t('admin.review.rejectTitle')}
            </DialogTitle>
            <DialogDescription>
              {reviewDialog?.request.name} ({reviewDialog?.request.userId})
            </DialogDescription>
          </DialogHeader>
          {reviewDialog?.action === 'approve' ? (
            <div className="space-y-2">
              <Label>{t('admin.review.role')}</Label>
              <Select value={reviewRole} onValueChange={(value) => setReviewRole(value as UserRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">user</SelectItem>
                  <SelectItem value="admin">admin</SelectItem>
                  <SelectItem value="kmu_cmsl">kmu_cmsl</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="reject-reason">{t('admin.review.reason')}</Label>
              <Textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder={t('admin.review.optionalRejectReason')}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialog(null)}>
              {t('admin.action.cancel')}
            </Button>
            <Button
              variant={reviewDialog?.action === 'reject' ? 'destructive' : 'default'}
              disabled={!reviewDialog || reviewMutation.isPending}
              onClick={() => reviewDialog && reviewMutation.mutate(reviewDialog)}
            >
              {reviewMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('admin.action.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!userDialog} onOpenChange={(open) => !open && setUserDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('admin.userUpdate.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('admin.userUpdate.descriptionPrefix')} {userDialog?.user.name}. {t('admin.userUpdate.descriptionSuffix')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {userDialog && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t('admin.review.role')}</Label>
                <Select
                  value={userDialog.role}
                  onValueChange={(value) => setUserDialog({
                    ...userDialog,
                    role: value as UserRole,
                  })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">user</SelectItem>
                    <SelectItem value="admin">admin</SelectItem>
                    <SelectItem value="kmu_cmsl">kmu_cmsl</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t('admin.userUpdate.status')}</Label>
                <Select
                  value={userDialog.status}
                  onValueChange={(value) => setUserDialog({
                    ...userDialog,
                    status: value as UserStatus,
                  })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">active</SelectItem>
                    <SelectItem value="inactive">inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>{t('admin.action.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={!userDialog || userMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (userDialog) userMutation.mutate(userDialog);
              }}
            >
              {userMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('admin.action.saveChanges')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!cancelJobId} onOpenChange={(open) => !open && setCancelJobId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('admin.cancelJob.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('admin.cancelJob.descriptionPrefix')} {cancelJobId}. {t('admin.cancelJob.descriptionSuffix')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelJobMutation.isPending}>{t('admin.cancelJob.keepRunning')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={!cancelJobId || cancelJobMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (cancelJobId) cancelJobMutation.mutate(cancelJobId);
              }}
            >
              {cancelJobMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('admin.cancelJob.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
