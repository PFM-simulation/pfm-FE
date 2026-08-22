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
import { usePfmDraftStore } from '@/components/simulation/sessions/usePfmDraftStore';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/apiClient';
import { isAmbiguousCreateError } from '@/lib/api/errors';
import {
  getAdminActiveJobRefetchInterval,
  getAdminVisualizationReadinessRefetchInterval,
  isAdminVisualizationReadinessTerminalHttpStatus,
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
import {
  AdminSimulationResultsPanel,
  VisualizationCreateRetryDialog,
} from '@/components/pages/admin/adminSimulationResultsPanel';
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
  parseOptionalNumber,
  saveBlobDownload,
} from '@/components/pages/admin/adminFormatters';
import { AdminPage } from '@/components/pages/admin/AdminPage';
import { AdminPage2 } from '@/components/pages/admin/AdminPage2';
import { AdminCmsAssetsPanel } from '@/components/pages/admin/AdminCmsAssetsPanel';
import { FeedbackSheetPage } from '@/components/pages/simulation/feedback/FeedbackSheetPage';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import {
  cancelVisualizationExport,
  controlVisualizationTime,
  isTerminalVisualizationExportStatus,
  isVisualizationControllable,
  createVisualizationAnimation,
  createVisualizationComposite,
  createVisualizationExport,
  downloadVisualizationExport,
  downloadVisualizationExportFile,
  getVisualizationExport,
  getVisualizationExportManifest,
  getVisualizationLatestFrame,
  getVisualizationTime,
  getVisualizationViewState,
  refreshVisualization,
  setVisualizationCameraPreset,
  setVisualizationRepresentation,
  type CreateVisualizationAnimationResponse,
  type CreateVisualizationExportBody,
  type RefreshVisualizationResponse,
  type SetVisualizationRepresentationBody,
  type VisualizationCameraPreset,
  type VisualizationExportJob,
  type VisualizationExportType,
  type VisualizationRepresentation,
  type VisualizationScalarRangeMode,
  type VisualizationTimeAction,
} from '@/lib/api/visualizations';
import {
  AdminVisualizationSessionPanel,
  type VisualizationCompositeFormValues,
} from '@/components/pages/admin/adminVisualizationSessionPanel';
import {
  AdminAccountRequest,
  AdminUser,
  InputPreview,
  JobDetail,
  type JobStatus,
  JobSummary,
  UpdateVisualizationBody,
  VisualizationDetail,
  UserRole,
  UserStatus,
  buildAdminQueryKeys,
  closeVisualization,
  createVisualization,
  downloadResultFile,
  getSimulation,
  getSimulationInputPreview,
  getJob,
  getResult,
  getVisualization,
  getVisualizationScreenshot,
  listAdminAccountRequests,
  listAdminSimulations,
  listAdminUsers,
  listJobEvents,
  listResultFieldFiles,
  listResultFields,
  listSimulationResults,
  listSimulationJobs,
  reviewAccountRequest,
  updateVisualization,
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

interface VisualizationCreateFormState {
  field: string;
  colormap: string;
  viewAngle: string;
}

interface VisualizationControlFormState {
  field: string;
  colormap: string;
  viewAngle: string;
  timestep: string;
  deltaAzimuth: string;
  deltaElevation: string;
  zoom: string;
  panX: string;
  panY: string;
  reset: boolean;
}

interface ScreenshotFormState {
  width: string;
  height: string;
  transparent: boolean;
}

interface VisualizationRepresentationFormState {
  representation: string;
  opacity: string;
  scalarRangeMode: string;
  scalarRangeMin: string;
  scalarRangeMax: string;
  logScale: '' | 'true' | 'false';
}

interface VisualizationExportFormState {
  type: string;
  format: string;
  frameRate: string;
  startTimestep: string;
  endTimestep: string;
  stride: string;
}

interface SelectedVisualizationExport {
  visualizationId: string;
  exportJobId: string;
  job: VisualizationExportJob | null;
  statusErrorMessage: string | null;
}

const DEFAULT_REPRESENTATION_FORM: VisualizationRepresentationFormState = {
  representation: '',
  opacity: '',
  scalarRangeMode: '',
  scalarRangeMin: '',
  scalarRangeMax: '',
  logScale: '',
};
const DEFAULT_EXPORT_FORM: VisualizationExportFormState = {
  type: 'screenshot',
  format: '',
  frameRate: '',
  startTimestep: '',
  endTimestep: '',
  stride: '',
};
const DEFAULT_COMPOSITE_FORM: VisualizationCompositeFormValues = {
  fieldNames: [],
  columns: '',
  width: '',
  height: '',
  transparent: false,
};

const CACHE_ONLY_SYNC = { sync: false } as const;
const LAB_SYNC = { sync: true } as const;
const DEFAULT_FIELD_FILE_FILTERS: FieldFileFilterState = {
  page: '1',
  size: '100',
  timestep: '',
  fromTimestep: '',
  toTimestep: '',
};
const DEFAULT_VISUALIZATION_CREATE_FORM: VisualizationCreateFormState = {
  field: '',
  colormap: 'viridis',
  viewAngle: 'xz',
};
const DEFAULT_VISUALIZATION_CONTROL_FORM: VisualizationControlFormState = {
  field: '',
  colormap: '',
  viewAngle: '',
  timestep: '',
  deltaAzimuth: '',
  deltaElevation: '',
  zoom: '',
  panX: '',
  panY: '',
  reset: false,
};
const DEFAULT_SCREENSHOT_FORM: ScreenshotFormState = {
  width: '',
  height: '',
  transparent: false,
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
  const refreshVisualizationViewStateCache = useCallback((visualizationId: string) => {
    const queryKey = buildAdminQueryKeys.visualizationViewState(visualizationId);
    void (async () => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      await queryClient.fetchQuery({
        queryKey,
        queryFn: () => getVisualizationViewState(visualizationId),
        staleTime: 0,
      });
    })().catch(() => undefined);
  }, [queryClient]);
  const refreshVisualizationTimeCache = useCallback((visualizationId: string) => {
    const queryKey = buildAdminQueryKeys.visualizationTime(visualizationId);
    const hasCachedData = queryClient.getQueryData(queryKey) !== undefined;
    const hasInFlightRead = queryClient.isFetching({ queryKey, exact: true }) > 0;
    if (!hasCachedData && !hasInFlightRead) return;

    void (async () => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      await queryClient.fetchQuery({
        queryKey,
        queryFn: () => getVisualizationTime(visualizationId),
        staleTime: 0,
      });
    })().catch(() => undefined);
  }, [queryClient]);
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
    selectedVisualizationId,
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
  const [closeVisualizationId, setCloseVisualizationId] = useState<string | null>(null);
  const [retryVisualizationResultId, setRetryVisualizationResultId] = useState<string | null>(null);
  const uncertainVisualizationCreations = usePfmDraftStore(
    state => state.uncertainVisualizationCreations,
  );
  const markVisualizationCreationUncertain = usePfmDraftStore(
    state => state.markVisualizationCreationUncertain,
  );
  const clearVisualizationCreationUncertain = usePfmDraftStore(
    state => state.clearVisualizationCreationUncertain,
  );
  const uncertainVisualizationExports = usePfmDraftStore(
    state => state.uncertainVisualizationExports,
  );
  const markVisualizationExportUncertain = usePfmDraftStore(
    state => state.markVisualizationExportUncertain,
  );
  const clearVisualizationExportUncertain = usePfmDraftStore(
    state => state.clearVisualizationExportUncertain,
  );
  const visualizationExportJobs = usePfmDraftStore(
    state => state.visualizationExportJobs,
  );
  const rememberVisualizationExportJob = usePfmDraftStore(
    state => state.rememberVisualizationExportJob,
  );
  const forgetVisualizationExportJob = usePfmDraftStore(
    state => state.forgetVisualizationExportJob,
  );
  const cleanupExpiredDrafts = usePfmDraftStore(
    state => state.cleanupExpiredDrafts,
  );
  const uncertainVisualizationResultIds = useMemo(
    () => new Set(Object.keys(uncertainVisualizationCreations)),
    [uncertainVisualizationCreations],
  );
  const [selectedFieldName, setSelectedFieldName] = useState('');
  const [fieldFileFilters, setFieldFileFilters] = useState<FieldFileFilterState>(DEFAULT_FIELD_FILE_FILTERS);
  const [visualizationCreateForm, setVisualizationCreateForm] = useState<VisualizationCreateFormState>(
    DEFAULT_VISUALIZATION_CREATE_FORM,
  );
  const [visualizationControlForm, setVisualizationControlForm] = useState<VisualizationControlFormState>(
    DEFAULT_VISUALIZATION_CONTROL_FORM,
  );
  const [screenshotForm, setScreenshotForm] = useState<ScreenshotFormState>(DEFAULT_SCREENSHOT_FORM);
  const [representationForm, setRepresentationForm] = useState<VisualizationRepresentationFormState>(
    DEFAULT_REPRESENTATION_FORM,
  );
  const [exportForm, setExportForm] = useState<VisualizationExportFormState>(DEFAULT_EXPORT_FORM);
  const [compositeForm, setCompositeForm] = useState<VisualizationCompositeFormValues>(
    DEFAULT_COMPOSITE_FORM,
  );
  const [visualizationExportsById, setVisualizationExportsById] = useState<Record<string, SelectedVisualizationExport>>(
    {},
  );
  const pendingExportVisualizationIdsRef = useRef(new Set<string>());
  const [pendingExportVisualizationIds, setPendingExportVisualizationIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [exportCreateErrorsById, setExportCreateErrorsById] = useState<Record<string, unknown>>({});
  const [animationResultsById, setAnimationResultsById] = useState<
    Record<string, CreateVisualizationAnimationResponse>
  >({});
  const [animationErrorsById, setAnimationErrorsById] = useState<Record<string, unknown>>({});
  const pendingAnimationVisualizationIdsRef = useRef(new Set<string>());
  const [pendingAnimationVisualizationIds, setPendingAnimationVisualizationIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [isSessionActionPending, setIsSessionActionPending] = useState(false);
  const [visualizationReadinessTargetId, setVisualizationReadinessTargetId] = useState<string | null>(null);
  const [visualizationReadinessGeneration, setVisualizationReadinessGeneration] = useState(0);
  const previousSimulationIdRef = useRef(selectedSimulationId);
  const selectedResultIdRef = useRef(selectedResultId);
  const pendingSelectedResultIdRef = useRef<string | null>(null);
  const selectedVisualizationIdRef = useRef(selectedVisualizationId);
  const reconciledTerminalJobsRef = useRef(new Set<string>());
  const resultMaterializationTrackersRef = useRef(
    new Map<string, AdminResultMaterializationTracker>(),
  );
  const checkResultMaterializationRef = useRef<(trackerKey: string) => Promise<void>>(
    async () => undefined,
  );
  const selectedSimulationIdentityRef = useRef(selectedSimulationId);

  useEffect(() => {
    const pendingResultId = pendingSelectedResultIdRef.current;
    if (pendingResultId !== null && pendingResultId !== selectedResultId) {
      return;
    }

    pendingSelectedResultIdRef.current = null;
    selectedResultIdRef.current = selectedResultId;
  }, [selectedResultId]);

  const inMemoryVisualizationExport = selectedVisualizationId
    ? visualizationExportsById[selectedVisualizationId] ?? null
    : null;
  const persistedVisualizationExportJobId = selectedVisualizationId
    ? visualizationExportJobs[selectedVisualizationId]?.exportJobId ?? null
    : null;
  const currentVisualizationExport = inMemoryVisualizationExport
    ?? (selectedVisualizationId && persistedVisualizationExportJobId
      ? {
          visualizationId: selectedVisualizationId,
          exportJobId: persistedVisualizationExportJobId,
          job: null,
          statusErrorMessage: null,
        }
      : null);
  const exportJobId = currentVisualizationExport?.exportJobId ?? null;
  const exportJob = currentVisualizationExport?.job ?? null;
  const exportCreationIsUncertain = !!selectedVisualizationId
    && !!uncertainVisualizationExports[selectedVisualizationId]
    && !pendingExportVisualizationIds.has(selectedVisualizationId);

  useEffect(() => {
    cleanupExpiredDrafts();
  }, [cleanupExpiredDrafts]);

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

  /**
   * 같은 Result의 기존 시각화 매핑이 재사용되더라도 이전 ready 캐시와 분리된
   * readiness 조회를 즉시 시작한다.
   */
  const startVisualizationReadinessPolling = useCallback((visualizationId: string) => {
    setVisualizationReadinessTargetId(visualizationId);
    setVisualizationReadinessGeneration((current) => current + 1);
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
    // Admin has no Job WebSocket owner. The interval itself must synchronize
    // Lab state; polling the DB cache with sync=false can otherwise remain
    // active forever until another screen happens to perform a synced read.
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

  const selectedVisualizationQuery = useQuery({
    queryKey: buildAdminQueryKeys.visualizationDetail(selectedVisualizationId),
    queryFn: () => getVisualization(selectedVisualizationId),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin
      && activeTab === 'simulations'
      && !!selectedResultId
      && !!selectedVisualizationId
      && selectedResultQuery.data?.simulationId === selectedSimulationId,
  });

  const visualizationReadinessQuery = useQuery({
    queryKey: [
      ...buildAdminQueryKeys.visualizationReadiness(visualizationReadinessTargetId || ''),
      visualizationReadinessGeneration,
    ] as const,
    queryFn: () => refreshVisualization(visualizationReadinessTargetId || ''),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && !!visualizationReadinessTargetId,
    refetchInterval: (query) => {
      const error = query.state.error;
      if (isApiError(error) && isAdminVisualizationReadinessTerminalHttpStatus(error.status)) {
        return false;
      }

      return getAdminVisualizationReadinessRefetchInterval(query.state.data?.status);
    },
    refetchIntervalInBackground: true,
    retry: false,
  });
  const {
    data: visualizationReadinessData,
    dataUpdatedAt: visualizationReadinessDataUpdatedAt,
    refetch: refetchVisualizationReadiness,
  } = visualizationReadinessQuery;

  const applyVisualizationRefreshResult = useCallback((
    visualizationId: string,
    refreshResult: RefreshVisualizationResponse,
  ) => {
    if (refreshResult.new_files) {
      queryClient.setQueryData<VisualizationDetail>(
        buildAdminQueryKeys.visualizationDetail(visualizationId),
        (current) => current
          ? {
              ...current,
              fieldsAvailable: refreshResult.fields,
              totalTimesteps: refreshResult.total_timesteps,
            }
          : current,
      );
    }

    if (refreshResult.status === 'initializing') {
      setVisualizationReadinessTargetId((current) => current ?? visualizationId);
    } else {
      setVisualizationReadinessTargetId((current) => current === visualizationId ? null : current);
      void queryClient.invalidateQueries({
        queryKey: buildAdminQueryKeys.visualizationDetail(visualizationId),
      });
    }
  }, [queryClient]);

  useEffect(() => {
    if (!visualizationReadinessTargetId || !visualizationReadinessData) return;
    applyVisualizationRefreshResult(visualizationReadinessTargetId, visualizationReadinessData);
  }, [
    applyVisualizationRefreshResult,
    visualizationReadinessData,
    visualizationReadinessDataUpdatedAt,
    visualizationReadinessTargetId,
  ]);

  useEffect(() => {
    const error = visualizationReadinessQuery.error;
    if (
      !visualizationReadinessTargetId
      || !isApiError(error)
      || !isAdminVisualizationReadinessTerminalHttpStatus(error.status)
    ) return;

    toast({
      title: 'Visualization readiness check failed',
      description: formatAdminError(error),
      variant: 'destructive',
    });
    setVisualizationReadinessTargetId((current) => (
      current === visualizationReadinessTargetId ? null : current
    ));
  }, [toast, visualizationReadinessQuery.error, visualizationReadinessTargetId]);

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

  const downloadResultFileMutation = useMutation({
    mutationFn: async ({
      resultId,
      fileId,
      fallbackFilename,
    }: {
      resultId: string;
      fileId: string;
      fallbackFilename: string;
    }) => downloadResultFile(resultId, fileId, fallbackFilename),
    onSuccess: ({ blob, filename }) => {
      saveBlobDownload(blob, filename);
    },
    onError: (error) => {
      toast({
        title: 'File download failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
  });

  const createVisualizationMutation = useMutation({
    mutationFn: ({
      resultId,
      form,
    }: {
      resultId: string;
      form: VisualizationCreateFormState;
    }) => createVisualization(resultId, form),
    onSuccess: async (data, variables) => {
      const resultIsStillSelected = selectedResultIdRef.current === variables.resultId;
      clearVisualizationCreationUncertain(variables.resultId);
      setRetryVisualizationResultId((current) => (
        current === variables.resultId ? null : current
      ));
      toast({ title: 'Visualization session created' });
      if (resultIsStillSelected && isVisualizationControllable(data.status)) {
        startVisualizationReadinessPolling(data.visualizationId);
      }
      if (resultIsStillSelected) {
        replaceQuery({ visualizationId: data.visualizationId });
      }
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.visualizationDetail(data.visualizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.resultDetail(variables.resultId),
        }),
      ]);
    },
    onError: async (error, variables) => {
      if (isAmbiguousCreateError(error)) {
        markVisualizationCreationUncertain(variables.resultId);
        try {
          const refreshedResult = await getResult(variables.resultId);
          queryClient.setQueryData(
            buildAdminQueryKeys.resultDetail(variables.resultId),
            refreshedResult,
          );
        } catch {
          // Preserve the original ambiguous create outcome if reconciliation
          // itself cannot read the result detail.
        }

        toast({
          title: 'Visualization creation result uncertain',
          description:
            'The create response was not received. A read-only result-detail check could not rule out duplicate creation.',
        });
        return;
      }

      toast({
        title: 'Visualization creation failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
  });

  const updateVisualizationMutation = useMutation({
    mutationFn: ({
      visualizationId,
      body,
    }: {
      visualizationId: string;
      body: UpdateVisualizationBody;
    }) => updateVisualization(visualizationId, body),
    onSuccess: async (_data, variables) => {
      toast({ title: 'Visualization updated' });
      setVisualizationControlForm(DEFAULT_VISUALIZATION_CONTROL_FORM);
      await queryClient.invalidateQueries({
        queryKey: buildAdminQueryKeys.visualizationDetail(variables.visualizationId),
      });
      refreshVisualizationViewStateCache(variables.visualizationId);
      if (variables.body.timestep !== undefined || variables.body.field !== undefined) {
        refreshVisualizationTimeCache(variables.visualizationId);
      }
    },
    onError: (error) => {
      toast({
        title: 'Visualization update failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
  });

  const closeVisualizationMutation = useMutation({
    mutationFn: async (visualizationId: string) => {
      const visualization = await getVisualization(visualizationId);
      if (!selectedResultId || visualization.resultId !== selectedResultId) {
        throw new Error('The selected Visualization does not belong to the selected Result.');
      }
      return {
        response: await closeVisualization(visualizationId),
        resultId: visualization.resultId,
      };
    },
    onSuccess: async ({ resultId }, visualizationId) => {
      toast({ title: 'Visualization session closed' });
      setCloseVisualizationId(null);
      setVisualizationReadinessTargetId((current) => current === visualizationId ? null : current);
      replaceQuery({ visualizationId: null });
      const visualizationKey = buildAdminQueryKeys.visualization(visualizationId);
      await queryClient.cancelQueries({ queryKey: visualizationKey });
      queryClient.removeQueries({ queryKey: visualizationKey });
      await queryClient.invalidateQueries({
        queryKey: buildAdminQueryKeys.resultDetail(resultId),
      });
    },
    onError: (error) => {
      toast({
        title: 'Visualization close failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
  });

  const screenshotMutation = useMutation({
    mutationFn: async ({
      visualizationId,
      width,
      height,
      transparent,
    }: {
      visualizationId: string;
      width?: number;
      height?: number;
      transparent?: boolean;
    }) => getVisualizationScreenshot(visualizationId, { width, height, transparent, format: 'png' }),
    onSuccess: ({ blob, filename }) => {
      saveBlobDownload(blob, filename);
    },
    onError: (error) => {
      toast({
        title: 'Screenshot failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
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
      selectedVisualizationId,
    });
    previousSimulationIdRef.current = selectedSimulationId;
    if (correction) replaceQuery(correction);
  }, [selectedSimulationId, selectedJobId, selectedResultId, selectedVisualizationId, replaceQuery]);

  useEffect(() => {
    setVisualizationReadinessTargetId(null);
    setSelectedFieldName('');
    setFieldFileFilters(DEFAULT_FIELD_FILE_FILTERS);
    setVisualizationCreateForm(DEFAULT_VISUALIZATION_CREATE_FORM);
    setVisualizationControlForm(DEFAULT_VISUALIZATION_CONTROL_FORM);
    setScreenshotForm(DEFAULT_SCREENSHOT_FORM);
  }, [selectedResultId]);

  useEffect(() => {
    selectedVisualizationIdRef.current = selectedVisualizationId;
    setRepresentationForm(DEFAULT_REPRESENTATION_FORM);
    setExportForm(DEFAULT_EXPORT_FORM);
    setCompositeForm(DEFAULT_COMPOSITE_FORM);
  }, [selectedVisualizationId]);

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
      activeTab !== 'simulations'
      || !selectedResultId
      || !selectedVisualizationId
      || !selectedVisualizationQuery.data
      || selectedVisualizationQuery.data.resultId === selectedResultId
    ) return;

    toast({
      title: 'Visualization selection corrected',
      description: 'The selected Visualization does not belong to this Result.',
      variant: 'destructive',
    });
    replaceQuery(getAdminNotFoundQueryCleanup('visualization'));
  }, [
    activeTab,
    replaceQuery,
    selectedResultId,
    selectedVisualizationId,
    selectedVisualizationQuery.data,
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
      replaceQuery(getAdminNotFoundQueryCleanup('simulation'));
    }
  }, [
    activeTab,
    selectedSimulationId,
    selectedSimulationQuery.isError,
    selectedSimulationQuery.error,
    replaceQuery,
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

  useEffect(() => {
    if (
      activeTab === 'simulations'
      && selectedVisualizationId
      && selectedVisualizationQuery.isError
      && isApiError(selectedVisualizationQuery.error)
      && selectedVisualizationQuery.error.status === 404
    ) {
      toast({
        title: 'Visualization not found',
        description: 'The selected visualization session is no longer available.',
        variant: 'destructive',
      });
      replaceQuery(getAdminNotFoundQueryCleanup('visualization'));
    }
  }, [
    activeTab,
    selectedVisualizationId,
    selectedVisualizationQuery.isError,
    selectedVisualizationQuery.error,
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
  const visualizationDetail = selectedVisualizationQuery.data;
  const visualizationIsActive =
    visualizationDetail?.status === 'created' || visualizationDetail?.status === 'active';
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

  const handleDownloadResultFile = useCallback((
    resultId: string,
    fileId: string,
    fallbackFilename: string,
  ) => {
    downloadResultFileMutation.mutate({ resultId, fileId, fallbackFilename });
  }, [downloadResultFileMutation]);

  const submitVisualizationCreate = useCallback((resultId: string) => {
    createVisualizationMutation.mutate({
      resultId,
      form: {
        field: visualizationCreateForm.field.trim(),
        colormap: visualizationCreateForm.colormap.trim(),
        viewAngle: visualizationCreateForm.viewAngle.trim(),
      },
    });
  }, [createVisualizationMutation, visualizationCreateForm]);

  const handleCreateVisualization = useCallback(() => {
    if (!selectedResultId) return;
    if (uncertainVisualizationResultIds.has(selectedResultId)) {
      setRetryVisualizationResultId(selectedResultId);
      return;
    }
    submitVisualizationCreate(selectedResultId);
  }, [
    selectedResultId,
    submitVisualizationCreate,
    uncertainVisualizationResultIds,
  ]);

  const handleApplyVisualizationControls = useCallback(() => {
    if (!selectedVisualizationId) return;

    const timestep = parseOptionalInteger(visualizationControlForm.timestep);
    const deltaAzimuth = parseOptionalNumber(visualizationControlForm.deltaAzimuth);
    const deltaElevation = parseOptionalNumber(visualizationControlForm.deltaElevation);
    const zoom = parseOptionalNumber(visualizationControlForm.zoom);
    const panX = parseOptionalNumber(visualizationControlForm.panX);
    const panY = parseOptionalNumber(visualizationControlForm.panY);
    const body: UpdateVisualizationBody = {
      ...(visualizationControlForm.field.trim() ? { field: visualizationControlForm.field.trim() } : {}),
      ...(visualizationControlForm.colormap.trim() ? { colormap: visualizationControlForm.colormap.trim() } : {}),
      ...(visualizationControlForm.viewAngle.trim() ? { viewAngle: visualizationControlForm.viewAngle.trim() } : {}),
      ...(timestep !== undefined ? { timestep } : {}),
      ...(deltaAzimuth !== undefined ? { deltaAzimuth } : {}),
      ...(deltaElevation !== undefined ? { deltaElevation } : {}),
      ...(zoom !== undefined ? { zoom } : {}),
      ...(panX !== undefined ? { panX } : {}),
      ...(panY !== undefined ? { panY } : {}),
      ...(visualizationControlForm.reset ? { reset: true } : {}),
    };

    if (Object.keys(body).length === 0) {
      toast({
        title: 'No visualization changes',
        description: 'Enter at least one control value before updating.',
      });
      return;
    }

    updateVisualizationMutation.mutate({
      visualizationId: selectedVisualizationId,
      body,
    });
  }, [selectedVisualizationId, toast, updateVisualizationMutation, visualizationControlForm]);

  // ---------- Trame session controls & exports ----------
  const sessionViewStateQuery = useQuery({
    queryKey: buildAdminQueryKeys.visualizationViewState(selectedVisualizationId),
    queryFn: () => getVisualizationViewState(selectedVisualizationId),
    enabled: false,
  });
  const latestFrameQuery = useQuery({
    queryKey: buildAdminQueryKeys.visualizationLatest(selectedVisualizationId),
    queryFn: () => getVisualizationLatestFrame(selectedVisualizationId),
    enabled: false,
  });
  const timeStateQuery = useQuery({
    queryKey: buildAdminQueryKeys.visualizationTime(selectedVisualizationId),
    queryFn: () => getVisualizationTime(selectedVisualizationId),
    enabled: false,
  });
  const exportManifestQuery = useQuery({
    queryKey: buildAdminQueryKeys.visualizationExportManifest(
      selectedVisualizationId,
      exportJobId ?? '',
    ),
    queryFn: () => getVisualizationExportManifest(
      selectedVisualizationId,
      exportJobId ?? '',
    ),
    enabled: false,
  });

  const refreshLoadedExportManifest = useCallback((
    visualizationId: string,
    selectedExportJobId: string,
  ) => {
    const queryKey = buildAdminQueryKeys.visualizationExportManifest(
      visualizationId,
      selectedExportJobId,
    );
    const hasCachedData = queryClient.getQueryData(queryKey) !== undefined;
    const hasInFlightRead = queryClient.isFetching({ queryKey, exact: true }) > 0;
    if (!hasCachedData && !hasInFlightRead) return;

    void (async () => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      await queryClient.fetchQuery({
        queryKey,
        queryFn: () => getVisualizationExportManifest(visualizationId, selectedExportJobId),
        staleTime: 0,
      });
    })().catch(() => undefined);
  }, [queryClient]);

  const refreshLoadedVisualizationTime = refreshVisualizationTimeCache;

  const runSessionAction = useCallback(async (
    label: string,
    action: () => Promise<unknown>,
    viewStateVisualizationId?: string,
  ) => {
    setIsSessionActionPending(true);
    try {
      await action();
      toast({ title: label });
      if (viewStateVisualizationId) {
        refreshVisualizationViewStateCache(viewStateVisualizationId);
      }
    } catch (error) {
      toast({
        title: `${label} failed`,
        description: formatAdminError(error),
        variant: 'destructive',
      });
    } finally {
      setIsSessionActionPending(false);
    }
  }, [refreshVisualizationViewStateCache, toast]);

  const handleRefreshSessionOutputs = useCallback(() => {
    if (!selectedVisualizationId) return;
    void runSessionAction('Session outputs rescanned', async () => {
      if (visualizationReadinessTargetId === selectedVisualizationId) {
        const result = await refetchVisualizationReadiness({ cancelRefetch: false });
        if (result.error) throw result.error;
        return;
      }

      const refreshResult = await refreshVisualization(selectedVisualizationId);
      applyVisualizationRefreshResult(selectedVisualizationId, refreshResult);
    }, selectedVisualizationId);
  }, [
    applyVisualizationRefreshResult,
    refetchVisualizationReadiness,
    runSessionAction,
    selectedVisualizationId,
    visualizationReadinessTargetId,
  ]);

  const handleApplyRepresentation = useCallback(() => {
    if (!selectedVisualizationId) return;

    const opacity = parseOptionalNumber(representationForm.opacity);
    const scalarRangeMin = parseOptionalNumber(representationForm.scalarRangeMin);
    const scalarRangeMax = parseOptionalNumber(representationForm.scalarRangeMax);
    const isCustomRange = representationForm.scalarRangeMode === 'custom';
    if (representationForm.opacity.trim() && opacity === undefined) {
      toast({
        title: 'Invalid opacity',
        description: 'Opacity must be a finite number or left blank.',
        variant: 'destructive',
      });
      return;
    }
    if (isCustomRange && (scalarRangeMin === undefined || scalarRangeMax === undefined)) {
      toast({
        title: 'Scalar range required',
        description: 'Custom scalar range mode needs both a min and a max value.',
        variant: 'destructive',
      });
      return;
    }

    const body: SetVisualizationRepresentationBody = {
      ...(representationForm.representation
        ? { representation: representationForm.representation as VisualizationRepresentation }
        : {}),
      ...(opacity !== undefined ? { opacity } : {}),
      ...(representationForm.scalarRangeMode
        ? { scalarRangeMode: representationForm.scalarRangeMode as VisualizationScalarRangeMode }
        : {}),
      ...(isCustomRange && scalarRangeMin !== undefined && scalarRangeMax !== undefined
        ? { scalarRange: [scalarRangeMin, scalarRangeMax] as [number, number] }
        : {}),
      ...(representationForm.logScale
        ? { logScale: representationForm.logScale === 'true' }
        : {}),
    };
    if (Object.keys(body).length === 0) {
      toast({
        title: 'No representation changes',
        description: 'Choose at least one representation option before applying.',
      });
      return;
    }

    void runSessionAction('Representation applied', () => setVisualizationRepresentation(
      selectedVisualizationId,
      body,
    ), selectedVisualizationId);
  }, [representationForm, runSessionAction, selectedVisualizationId, toast]);

  const handleApplyCameraPreset = useCallback((
    preset: VisualizationCameraPreset,
    resetClippingRange: boolean,
  ) => {
    if (!selectedVisualizationId) return;
    void runSessionAction(`Camera preset ${preset} applied`, () => setVisualizationCameraPreset(
      selectedVisualizationId,
      { preset, resetClippingRange },
    ), selectedVisualizationId);
  }, [runSessionAction, selectedVisualizationId]);

  const handleControlSessionTime = useCallback((
    action: VisualizationTimeAction,
    stride: number | undefined,
  ) => {
    if (!selectedVisualizationId) return;
    void runSessionAction(`Timestep ${action}`, async () => {
      await controlVisualizationTime(
        selectedVisualizationId,
        {
          action,
          ...(stride !== undefined && stride > 0 ? { stride } : {}),
        },
      );
      refreshLoadedVisualizationTime(selectedVisualizationId);
    }, selectedVisualizationId);
  }, [refreshLoadedVisualizationTime, runSessionAction, selectedVisualizationId]);

  const createAnimationMutation = useMutation({
    mutationFn: ({ visualizationId }: { visualizationId: string }) => (
      createVisualizationAnimation(visualizationId)
    ),
    onSuccess: (response, variables) => {
      setAnimationResultsById(current => ({
        ...current,
        [variables.visualizationId]: response,
      }));
      setAnimationErrorsById(current => {
        const next = { ...current };
        delete next[variables.visualizationId];
        return next;
      });
      refreshVisualizationViewStateCache(variables.visualizationId);
      if (selectedVisualizationIdRef.current !== variables.visualizationId) return;
      toast({
        title: 'Animation created',
        description: response.message,
      });
    },
    onError: (error, variables) => {
      setAnimationErrorsById(current => ({
        ...current,
        [variables.visualizationId]: error,
      }));
      toast({
        title: 'Animation creation failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
    onSettled: (_data, _error, variables) => {
      pendingAnimationVisualizationIdsRef.current.delete(variables.visualizationId);
      setPendingAnimationVisualizationIds(
        new Set(pendingAnimationVisualizationIdsRef.current),
      );
    },
  });

  const handleCreateSessionAnimation = useCallback(() => {
    if (!selectedVisualizationId) return;
    if (pendingAnimationVisualizationIdsRef.current.has(selectedVisualizationId)) return;
    pendingAnimationVisualizationIdsRef.current.add(selectedVisualizationId);
    setPendingAnimationVisualizationIds(
      new Set(pendingAnimationVisualizationIdsRef.current),
    );
    setAnimationErrorsById(current => {
      const next = { ...current };
      delete next[selectedVisualizationId];
      return next;
    });
    setAnimationResultsById(current => {
      const next = { ...current };
      delete next[selectedVisualizationId];
      return next;
    });
    createAnimationMutation.mutate({ visualizationId: selectedVisualizationId });
  }, [createAnimationMutation, selectedVisualizationId]);

  const compositeDownloadMutation = useMutation({
    mutationFn: ({ visualizationId, body }: {
      visualizationId: string;
      body: Parameters<typeof createVisualizationComposite>[1];
    }) => createVisualizationComposite(visualizationId, body),
    onSuccess: ({ blob, filename }) => {
      saveBlobDownload(blob, filename);
      toast({ title: 'Composite PNG downloaded' });
    },
    onError: (error) => {
      toast({
        title: 'Composite download failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
  });

  const handleDownloadComposite = useCallback(() => {
    if (!selectedVisualizationId) return;

    const availableFieldSet = new Set(selectedVisualizationQuery.data?.fieldsAvailable ?? []);
    const fieldNames = compositeForm.fieldNames.filter(field => availableFieldSet.has(field));
    if (fieldNames.length === 0) {
      toast({
        title: 'Composite fields required',
        description: 'Select at least one field from the current visualization.',
        variant: 'destructive',
      });
      return;
    }

    const integerEntries = [
      ['columns', compositeForm.columns],
      ['width', compositeForm.width],
      ['height', compositeForm.height],
    ] as const;
    const invalidEntry = integerEntries.find(([, value]) => (
      value.trim() !== '' && !Number.isInteger(Number(value))
    ));
    if (invalidEntry) {
      toast({
        title: 'Invalid composite option',
        description: `${invalidEntry[0]} must be an integer or left blank for the server default.`,
        variant: 'destructive',
      });
      return;
    }

    const columns = compositeForm.columns.trim() ? Number(compositeForm.columns) : undefined;
    const width = compositeForm.width.trim() ? Number(compositeForm.width) : undefined;
    const height = compositeForm.height.trim() ? Number(compositeForm.height) : undefined;
    compositeDownloadMutation.mutate({
      visualizationId: selectedVisualizationId,
      body: {
        panels: fieldNames.map(field => ({ field })),
        ...(columns !== undefined ? { columns } : {}),
        ...(width !== undefined ? { width } : {}),
        ...(height !== undefined ? { height } : {}),
        transparent: compositeForm.transparent,
      },
    });
  }, [
    compositeDownloadMutation,
    compositeForm,
    selectedVisualizationId,
    selectedVisualizationQuery.data?.fieldsAvailable,
    toast,
  ]);

  const createExportMutation = useMutation({
    mutationFn: ({ visualizationId, body }: {
      visualizationId: string;
      body: CreateVisualizationExportBody;
    }) => createVisualizationExport(visualizationId, body),
    onSuccess: async (response, variables) => {
      // 생성 응답에는 files 가 없으므로 곧바로 상태를 조회해 진행률/artifact 를 받는다.
      clearVisualizationExportUncertain(variables.visualizationId);
      setExportCreateErrorsById(current => {
        const next = { ...current };
        delete next[variables.visualizationId];
        return next;
      });
      rememberVisualizationExportJob(variables.visualizationId, response.job_id);
      toast({ title: `Export job ${response.job_id} created` });
      setVisualizationExportsById(current => ({
        ...current,
        [variables.visualizationId]: {
          visualizationId: variables.visualizationId,
          exportJobId: response.job_id,
          job: null,
          statusErrorMessage: null,
        },
      }));
      try {
        const job = await getVisualizationExport(variables.visualizationId, response.job_id);
        setVisualizationExportsById(current => ({
          ...current,
          [variables.visualizationId]: {
            visualizationId: variables.visualizationId,
            exportJobId: response.job_id,
            job,
            statusErrorMessage: null,
          },
        }));
      } catch (error) {
        setVisualizationExportsById(current => ({
          ...current,
          [variables.visualizationId]: {
            visualizationId: variables.visualizationId,
            exportJobId: response.job_id,
            job: null,
            statusErrorMessage: formatAdminError(error),
          },
        }));
        toast({
          title: 'Export created, but status read failed',
          description: formatAdminError(error),
          variant: 'destructive',
        });
      }
    },
    onError: (error, variables) => {
      setExportCreateErrorsById(current => ({
        ...current,
        [variables.visualizationId]: error,
      }));
      if (isAmbiguousCreateError(error)) {
        markVisualizationExportUncertain(variables.visualizationId);
        toast({
          title: 'Export creation outcome is uncertain',
          description: 'The server may already have created a job. Verify backend state before retrying.',
          variant: 'destructive',
        });
        return;
      }
      clearVisualizationExportUncertain(variables.visualizationId);
      toast({
        title: 'Export job failed',
        description: formatAdminError(error),
        variant: 'destructive',
      });
    },
    onSettled: (_data, _error, variables) => {
      pendingExportVisualizationIdsRef.current.delete(variables.visualizationId);
      setPendingExportVisualizationIds(new Set(pendingExportVisualizationIdsRef.current));
    },
  });

  const handleCreateExport = useCallback(() => {
    if (!selectedVisualizationId) return;
    if (pendingExportVisualizationIdsRef.current.has(selectedVisualizationId)) return;
    if (exportJobId) {
      toast({
        title: 'Release the tracked export first',
        description: 'Inspect or download the tracked job, then release it after it reaches a terminal status.',
        variant: 'destructive',
      });
      return;
    }
    if (uncertainVisualizationExports[selectedVisualizationId]) {
      toast({
        title: 'Verify the previous export request first',
        description: 'Its outcome is uncertain and retrying may create a duplicate job.',
        variant: 'destructive',
      });
      return;
    }

    const exportType: VisualizationExportType = exportForm.type === 'animation'
      ? 'animation'
      : 'screenshot';
    const exportNumericInputs: ReadonlyArray<{
      label: string;
      value: string;
      integer: boolean;
    }> = exportType === 'animation' ? [
      { label: 'Frame rate', value: exportForm.frameRate, integer: false },
      { label: 'Start timestep', value: exportForm.startTimestep, integer: true },
      { label: 'End timestep', value: exportForm.endTimestep, integer: true },
      { label: 'Stride', value: exportForm.stride, integer: true },
    ] : [];
    const invalidNumericInput = exportNumericInputs.find(({ value, integer }) => {
      if (!value.trim()) return false;
      const parsed = Number(value);
      return !Number.isFinite(parsed) || (integer && !Number.isInteger(parsed));
    });
    if (invalidNumericInput) {
      toast({
        title: `Invalid ${invalidNumericInput.label.toLowerCase()}`,
        description: invalidNumericInput.integer
          ? `${invalidNumericInput.label} must be an integer or left blank.`
          : `${invalidNumericInput.label} must be a finite number or left blank.`,
        variant: 'destructive',
      });
      return;
    }

    const frameRate = exportForm.frameRate.trim() ? Number(exportForm.frameRate) : undefined;
    const startTimestep = exportForm.startTimestep.trim() ? Number(exportForm.startTimestep) : undefined;
    const endTimestep = exportForm.endTimestep.trim() ? Number(exportForm.endTimestep) : undefined;
    const stride = exportForm.stride.trim() ? Number(exportForm.stride) : undefined;
    let invalidRangeMessage: string | null = null;
    if (exportType === 'animation') {
      if (frameRate !== undefined && frameRate <= 0) {
        invalidRangeMessage = 'Frame rate must be greater than zero.';
      } else if (startTimestep !== undefined && startTimestep < 0) {
        invalidRangeMessage = 'Start timestep must be zero or greater.';
      } else if (endTimestep !== undefined && endTimestep < 0) {
        invalidRangeMessage = 'End timestep must be zero or greater.';
      } else if (stride !== undefined && stride <= 0) {
        invalidRangeMessage = 'Stride must be a positive integer.';
      } else if (
        startTimestep !== undefined
        && endTimestep !== undefined
        && startTimestep > endTimestep
      ) {
        invalidRangeMessage = 'Start timestep cannot be greater than end timestep.';
      }
    }
    if (invalidRangeMessage) {
      toast({
        title: 'Invalid animation range',
        description: invalidRangeMessage,
        variant: 'destructive',
      });
      return;
    }

    pendingExportVisualizationIdsRef.current.add(selectedVisualizationId);
    setPendingExportVisualizationIds(new Set(pendingExportVisualizationIdsRef.current));
    setExportCreateErrorsById(current => {
      const next = { ...current };
      delete next[selectedVisualizationId];
      return next;
    });
    // Persist the in-flight uncertainty before the non-idempotent POST. A route
    // remount or reload can then block blind retry even if no response arrives.
    markVisualizationExportUncertain(selectedVisualizationId);

    createExportMutation.mutate({
      visualizationId: selectedVisualizationId,
      body: {
        type: exportType,
        ...(exportForm.format.trim() ? { format: exportForm.format.trim() } : {}),
        ...(exportType === 'animation' && frameRate !== undefined ? { frameRate } : {}),
        ...(exportType === 'animation' && startTimestep !== undefined ? { startTimestep } : {}),
        ...(exportType === 'animation' && endTimestep !== undefined ? { endTimestep } : {}),
        ...(exportType === 'animation' && stride !== undefined ? { stride } : {}),
      },
    });
  }, [
    createExportMutation,
    exportJobId,
    exportForm,
    markVisualizationExportUncertain,
    selectedVisualizationId,
    toast,
    uncertainVisualizationExports,
  ]);

  const handleAcknowledgeExportCreation = useCallback(() => {
    if (!selectedVisualizationId) return;
    clearVisualizationExportUncertain(selectedVisualizationId);
    setExportCreateErrorsById(current => {
      const next = { ...current };
      delete next[selectedVisualizationId];
      return next;
    });
  }, [clearVisualizationExportUncertain, selectedVisualizationId]);

  const releaseVisualizationExportTracking = useCallback((
    visualizationId: string,
    trackedExportJobId: string,
  ) => {
    const currentTrackedJobId = usePfmDraftStore.getState()
      .visualizationExportJobs[visualizationId]?.exportJobId;
    if (currentTrackedJobId && currentTrackedJobId !== trackedExportJobId) return false;

    forgetVisualizationExportJob(visualizationId);
    clearVisualizationExportUncertain(visualizationId);
    setVisualizationExportsById(current => {
      if (current[visualizationId]?.exportJobId !== trackedExportJobId) return current;
      const next = { ...current };
      delete next[visualizationId];
      return next;
    });
    setExportCreateErrorsById(current => {
      const next = { ...current };
      delete next[visualizationId];
      return next;
    });
    queryClient.removeQueries({
      queryKey: buildAdminQueryKeys.visualizationExportManifest(
        visualizationId,
        trackedExportJobId,
      ),
      exact: true,
    });
    return true;
  }, [clearVisualizationExportUncertain, forgetVisualizationExportJob, queryClient]);

  const handleRefreshExport = useCallback(() => {
    if (!selectedVisualizationId || !exportJobId) return;
    void runSessionAction('Export job refreshed', async () => {
      try {
        const job = await getVisualizationExport(selectedVisualizationId, exportJobId);
        const currentTrackedJobId = usePfmDraftStore.getState()
          .visualizationExportJobs[selectedVisualizationId]?.exportJobId;
        if (currentTrackedJobId !== exportJobId) return;
        rememberVisualizationExportJob(selectedVisualizationId, exportJobId);
        setVisualizationExportsById(current => ({
          ...current,
          [selectedVisualizationId]: {
            visualizationId: selectedVisualizationId,
            exportJobId,
            job,
            statusErrorMessage: null,
          },
        }));
        refreshLoadedExportManifest(selectedVisualizationId, exportJobId);
      } catch (error) {
        const currentTrackedJobId = usePfmDraftStore.getState()
          .visualizationExportJobs[selectedVisualizationId]?.exportJobId;
        if (currentTrackedJobId !== exportJobId) throw error;
        if (isApiError(error) && error.status === 404) {
          releaseVisualizationExportTracking(selectedVisualizationId, exportJobId);
          throw error;
        }
        setVisualizationExportsById(current => ({
          ...current,
          [selectedVisualizationId]: current[selectedVisualizationId]
            ? {
                ...current[selectedVisualizationId],
                statusErrorMessage: formatAdminError(error),
              }
            : {
                visualizationId: selectedVisualizationId,
                exportJobId,
                job: null,
                statusErrorMessage: formatAdminError(error),
              },
        }));
        throw error;
      }
    });
  }, [
    exportJobId,
    refreshLoadedExportManifest,
    releaseVisualizationExportTracking,
    rememberVisualizationExportJob,
    runSessionAction,
    selectedVisualizationId,
  ]);

  const handleCancelExport = useCallback(() => {
    if (!selectedVisualizationId || !exportJobId) return;
    void runSessionAction('Export job cancelled', async () => {
      const job = await cancelVisualizationExport(selectedVisualizationId, exportJobId);
      const currentTrackedJobId = usePfmDraftStore.getState()
        .visualizationExportJobs[selectedVisualizationId]?.exportJobId;
      if (currentTrackedJobId !== exportJobId) return;
      rememberVisualizationExportJob(selectedVisualizationId, exportJobId);
      setVisualizationExportsById(current => ({
        ...current,
        [selectedVisualizationId]: {
          visualizationId: selectedVisualizationId,
          exportJobId,
          job,
          statusErrorMessage: null,
        },
      }));
      refreshLoadedExportManifest(selectedVisualizationId, exportJobId);
    });
  }, [
    exportJobId,
    refreshLoadedExportManifest,
    rememberVisualizationExportJob,
    runSessionAction,
    selectedVisualizationId,
  ]);

  const handleLoadExportManifest = useCallback(() => {
    if (!selectedVisualizationId || !exportJobId) return;
    const currentTrackedJobId = usePfmDraftStore.getState()
      .visualizationExportJobs[selectedVisualizationId]?.exportJobId;
    if (currentTrackedJobId !== exportJobId) return;
    void exportManifestQuery.refetch();
  }, [exportJobId, exportManifestQuery, selectedVisualizationId]);

  const handleReleaseExport = useCallback(() => {
    if (
      !selectedVisualizationId
      || !exportJobId
      || !isTerminalVisualizationExportStatus(exportJob?.status)
      || !exportManifestQuery.data
    ) return;

    if (releaseVisualizationExportTracking(selectedVisualizationId, exportJobId)) {
      toast({
        title: 'Tracked export released',
        description: 'You can now create and track another export for this visualization.',
      });
    }
  }, [
    exportJob?.status,
    exportJobId,
    exportManifestQuery.data,
    releaseVisualizationExportTracking,
    selectedVisualizationId,
    toast,
  ]);

  const handleDownloadExport = useCallback(() => {
    if (!selectedVisualizationId || !exportJobId) return;
    void runSessionAction('Export artifact downloaded', async () => {
      const { blob, filename } = await downloadVisualizationExport(
        selectedVisualizationId,
        exportJobId,
      );
      saveBlobDownload(blob, filename);
    });
  }, [exportJobId, runSessionAction, selectedVisualizationId]);

  const handleDownloadExportFile = useCallback((relativePath: string) => {
    if (!selectedVisualizationId || !exportJobId) return;
    void runSessionAction(`Downloaded ${relativePath}`, async () => {
      const { blob, filename } = await downloadVisualizationExportFile(
        selectedVisualizationId,
        exportJobId,
        relativePath,
      );
      saveBlobDownload(blob, filename);
    });
  }, [exportJobId, runSessionAction, selectedVisualizationId]);

  const handleDownloadVisualizationScreenshot = useCallback(() => {
    if (!selectedVisualizationId) return;
    screenshotMutation.mutate({
      visualizationId: selectedVisualizationId,
      width: parseOptionalInteger(screenshotForm.width),
      height: parseOptionalInteger(screenshotForm.height),
      // 미체크는 필드를 생략해 백엔드 기본값(불투명)을 따른다.
      ...(screenshotForm.transparent ? { transparent: true } : {}),
    });
  }, [screenshotForm, screenshotMutation, selectedVisualizationId]);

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
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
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
                if (selectedVisualizationId) selectedVisualizationQuery.refetch();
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
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 xl:max-w-6xl xl:grid-cols-8">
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
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.85fr)]">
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
              selectedSimulationId={selectedSimulationId}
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
              onSelectSimulation={(simulationId) => {
                pendingSelectedResultIdRef.current = '';
                selectedResultIdRef.current = '';
                setVisualizationReadinessTargetId(null);
                replaceQuery({
                  simulationId,
                  jobId: null,
                  resultId: null,
                  visualizationId: null,
                });
              }}
            />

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
                selectedVisualization={{
                  data: selectedVisualizationQuery.data,
                  error: selectedVisualizationQuery.error,
                  isError: selectedVisualizationQuery.isError,
                  isLoading: selectedVisualizationQuery.isLoading,
                }}
                selectedVisualizationId={selectedVisualizationId}
                visualizationIsActive={visualizationIsActive}
                visualizationCreateForm={visualizationCreateForm}
                visualizationCreateIsUncertain={
                  uncertainVisualizationResultIds.has(selectedResultId)
                }
                visualizationControlForm={visualizationControlForm}
                screenshotForm={screenshotForm}
                downloadResultFile={{
                  error: downloadResultFileMutation.error,
                  isError: downloadResultFileMutation.isError,
                  isPending: downloadResultFileMutation.isPending,
                }}
                createVisualization={{
                  error: createVisualizationMutation.error,
                  isError: createVisualizationMutation.isError,
                  isPending: createVisualizationMutation.isPending,
                }}
                updateVisualization={{
                  error: updateVisualizationMutation.error,
                  isError: updateVisualizationMutation.isError,
                  isPending: updateVisualizationMutation.isPending,
                }}
                closeVisualization={{
                  error: closeVisualizationMutation.error,
                  isError: closeVisualizationMutation.isError,
                  isPending: closeVisualizationMutation.isPending,
                }}
                screenshot={{
                  error: screenshotMutation.error,
                  isError: screenshotMutation.isError,
                  isPending: screenshotMutation.isPending,
                }}
                onRefreshResults={handleRefreshResults}
                onSelectResult={(resultId) => {
                  pendingSelectedResultIdRef.current = resultId;
                  selectedResultIdRef.current = resultId;
                  setVisualizationReadinessTargetId(null);
                  replaceQuery({
                    resultId,
                    visualizationId: null,
                  });
                }}
                onDownloadResultFile={handleDownloadResultFile}
                onLoadFields={() => {
                  void resultFieldsQuery.refetch();
                }}
                onFieldFileFiltersChange={setFieldFileFilters}
                onLoadFieldFiles={loadFieldFiles}
                onVisualizationCreateFormChange={setVisualizationCreateForm}
                onCreateVisualization={handleCreateVisualization}
                onRefreshVisualization={() => {
                  void selectedVisualizationQuery.refetch();
                }}
                onCloseVisualization={setCloseVisualizationId}
                onVisualizationControlFormChange={setVisualizationControlForm}
                onApplyVisualizationControls={handleApplyVisualizationControls}
                onScreenshotFormChange={setScreenshotForm}
                onDownloadScreenshot={handleDownloadVisualizationScreenshot}
              />
              {selectedVisualizationId && (
                <AdminVisualizationSessionPanel
                  visualizationId={selectedVisualizationId}
                  isControllable={isVisualizationControllable(selectedVisualizationQuery.data?.status)}
                  availableFields={selectedVisualizationQuery.data?.fieldsAvailable ?? []}
                  viewState={{
                    data: sessionViewStateQuery.data,
                    error: sessionViewStateQuery.error,
                    isError: sessionViewStateQuery.isError,
                    isFetching: sessionViewStateQuery.isFetching,
                  }}
                  latestFrame={{
                    data: latestFrameQuery.data,
                    error: latestFrameQuery.error,
                    isError: latestFrameQuery.isError,
                    isFetching: latestFrameQuery.isFetching,
                  }}
                  timeState={{
                    data: timeStateQuery.data,
                    error: timeStateQuery.error,
                    isError: timeStateQuery.isError,
                    isFetching: timeStateQuery.isFetching,
                  }}
                  exportJobId={exportJobId}
                  exportJob={exportJob}
                  exportStatusErrorMessage={currentVisualizationExport?.statusErrorMessage ?? null}
                  exportManifest={{
                    data: exportManifestQuery.data,
                    error: exportManifestQuery.error,
                    isError: exportManifestQuery.isError,
                    isFetching: exportManifestQuery.isFetching,
                  }}
                  exportCreate={{
                    error: exportCreateErrorsById[selectedVisualizationId],
                    isError: !!exportCreateErrorsById[selectedVisualizationId],
                    isPending: pendingExportVisualizationIds.has(selectedVisualizationId),
                  }}
                  exportCreationIsUncertain={exportCreationIsUncertain}
                  animationCreate={{
                    data: animationResultsById[selectedVisualizationId],
                    error: animationErrorsById[selectedVisualizationId],
                    isError: !!animationErrorsById[selectedVisualizationId],
                    isPending: pendingAnimationVisualizationIds.has(selectedVisualizationId),
                  }}
                  compositeDownload={{
                    error: compositeDownloadMutation.error,
                    isError: compositeDownloadMutation.variables?.visualizationId === selectedVisualizationId
                      && compositeDownloadMutation.isError,
                    isPending: compositeDownloadMutation.variables?.visualizationId === selectedVisualizationId
                      && compositeDownloadMutation.isPending,
                  }}
                  representationForm={representationForm}
                  exportForm={exportForm}
                  compositeForm={compositeForm}
                  isSessionActionPending={isSessionActionPending}
                  onRefreshSession={handleRefreshSessionOutputs}
                  onRefreshViewState={() => {
                    void sessionViewStateQuery.refetch();
                  }}
                  onLoadLatestFrame={() => {
                    void latestFrameQuery.refetch();
                  }}
                  onLoadTimeState={() => {
                    void timeStateQuery.refetch();
                  }}
                  onApplyRepresentation={handleApplyRepresentation}
                  onApplyCameraPreset={handleApplyCameraPreset}
                  onControlTime={handleControlSessionTime}
                  onCreateAnimation={handleCreateSessionAnimation}
                  onRepresentationFormChange={setRepresentationForm}
                  onExportFormChange={setExportForm}
                  onCompositeFormChange={setCompositeForm}
                  onDownloadComposite={handleDownloadComposite}
                  onCreateExport={handleCreateExport}
                  onAcknowledgeExportCreation={handleAcknowledgeExportCreation}
                  onRefreshExport={handleRefreshExport}
                  onLoadExportManifest={handleLoadExportManifest}
                  onCancelExport={handleCancelExport}
                  onReleaseExport={handleReleaseExport}
                  onDownloadExport={handleDownloadExport}
                  onDownloadExportFile={handleDownloadExportFile}
                />
              )}
            </AdminSimulationDetailPanel>
          </div>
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

      <AlertDialog
        open={!!closeVisualizationId}
        onOpenChange={(open) => !open && setCloseVisualizationId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('admin.closeVisualization.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('admin.closeVisualization.descriptionPrefix')} {closeVisualizationId}. {t('admin.closeVisualization.descriptionSuffix')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={closeVisualizationMutation.isPending}>
              {t('admin.closeVisualization.keepSession')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!closeVisualizationId || closeVisualizationMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (closeVisualizationId) closeVisualizationMutation.mutate(closeVisualizationId);
              }}
            >
              {closeVisualizationMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('admin.closeVisualization.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <VisualizationCreateRetryDialog
        isPending={createVisualizationMutation.isPending}
        open={!!retryVisualizationResultId}
        resultId={retryVisualizationResultId}
        onOpenChange={(open) => {
          if (!open && !createVisualizationMutation.isPending) {
            setRetryVisualizationResultId(null);
          }
        }}
        onConfirm={() => {
          if (!retryVisualizationResultId) return;
          const resultId = retryVisualizationResultId;
          setRetryVisualizationResultId(null);
          submitVisualizationCreate(resultId);
        }}
      />
    </div>
  );
}
