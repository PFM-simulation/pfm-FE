'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  ExternalLink,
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
import { useAdminSimulationEvents } from '@/components/pages/admin/useAdminSimulationEvents';
import { useAdminResultMaterializationRecovery } from '@/components/pages/admin/useAdminResultMaterializationRecovery';
import {
  useCancelAdminJobMutation,
  useAdminCheckpointRefresh,
  useSyncAdminJobMutation,
} from '@/components/pages/admin/adminJobMutations';
import {
  getAdminInvalidStatusCorrection,
  getAdminNotFoundQueryCleanup,
  getAdminSimulationSelectionReset,
  useAdminUrlState,
} from '@/components/pages/admin/adminUrlState';
import {
  ADMIN_TAB_ITEMS,
  AdminMobileTabNavigation,
  getAdminTabLabel,
} from '@/components/pages/admin/AdminMobileTabNavigation';
import { AdminOverviewPanel } from '@/components/pages/admin/adminOverviewPanel';
import { AdminAccountRequestsPanel } from '@/components/pages/admin/adminAccountRequestsPanel';
import { AdminUsersPanel } from '@/components/pages/admin/adminUsersPanel';
import { AdminSimulationsPanel } from '@/components/pages/admin/adminSimulationsPanel';
import {
  ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME,
  AdminSimulationDetailPanel,
} from '@/components/pages/admin/adminSimulationDetailPanel';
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
import { AdminPublicationPopupsPanel } from '@/components/pages/admin/AdminPublicationPopupsPanel';
import { FeedbackBoardPage } from '@/components/pages/simulation/feedback/FeedbackBoardPage';
import { VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import {
  AdminAccountRequest,
  AdminUser,
  UserRole,
  UserStatus,
  buildAdminQueryKeys,
  getSimulation,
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
import { isActiveJobStatus } from '@/lib/api/jobs';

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
  const [cancelJobId, setCancelJobId] = useState<string | null>(null);
  const [selectedFieldName, setSelectedFieldName] = useState('');
  const [fieldFileFilters, setFieldFileFilters] = useState<FieldFileFilterState>(DEFAULT_FIELD_FILE_FILTERS);
  const previousSimulationIdRef = useRef(selectedSimulationId);
  const selectedResultIdRef = useRef(selectedResultId);
  const pendingSelectedResultIdRef = useRef<string | null>(null);
  const simulationDetailOpenerRef = useRef<HTMLElement | null>(null);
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
    // HTTP owns initial/manual/focus hydration; the Simulation stream projects
    // subsequent active Job snapshots into this same cache.
    queryFn: ({ signal }) => listSimulationJobs(selectedSimulationId, LAB_SYNC, { signal }),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
    refetchOnWindowFocus: false,
  });

  const selectedJobQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobDetail(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: ({ signal }) => getJob(selectedJobId, CACHE_ONLY_SYNC, { signal }),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedJobId,
    refetchOnWindowFocus: false,
  });

  const jobEventsQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobEvents(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: ({ signal }) => listJobEvents(selectedJobId, CACHE_ONLY_SYNC, { signal }),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin
      && activeTab === 'simulations'
      && !!selectedSimulationId
      && !!selectedJobId
      && selectedJobQuery.data?.simulationId === selectedSimulationId,
    refetchOnWindowFocus: false,
  });

  const shouldSubscribeToAdminJobData = jobsQuery.data?.items === undefined
    || jobsQuery.data.items.some(job => isActiveJobStatus(job.status))
    || (
      !!selectedJobId
      && (
        selectedJobQuery.data === undefined
        || isActiveJobStatus(selectedJobQuery.data.status)
      )
    );
  const {
    connectionError: adminJobEventError,
    connectionState: adminJobEventState,
    refreshNow: refreshAdminJobData,
  } = useAdminSimulationEvents({
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
    simulationId: selectedSimulationId,
    jobId: selectedJobId,
    shouldSubscribe: shouldSubscribeToAdminJobData,
  });

  const resultsQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulationResults(selectedSimulationId),
    queryFn: () => listSimulationResults(selectedSimulationId),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
  });

  useAdminResultMaterializationRecovery({
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
    simulationId: selectedSimulationId,
    jobs: jobsQuery.data?.items,
    jobsUpdatedAt: jobsQuery.dataUpdatedAt,
    selectedJob: selectedJobQuery.data,
    selectedJobUpdatedAt: selectedJobQuery.dataUpdatedAt,
  });

  const selectedResultQuery = useQuery({
    queryKey: buildAdminQueryKeys.resultDetail(selectedResultId),
    queryFn: () => getResult(selectedResultId),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedResultId,
  });

  const resultFieldsQuery = useQuery({
    queryKey: buildAdminQueryKeys.resultFields(selectedResultId),
    queryFn: () => listResultFields(selectedResultId),
    ...ADMIN_MUTABLE_QUERY_OPTIONS,
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedResultId,
  });

  const syncJobMutation = useSyncAdminJobMutation({ selectedSimulationId });
  const cancelJobMutation = useCancelAdminJobMutation({
    selectedSimulationId,
    onCancelled: () => setCancelJobId(null),
  });

  const { onChanged: onAdminCheckpointChanged, viewerRevision } = useAdminCheckpointRefresh(
    selectedSimulationId, selectedJobId, resultsQuery.data?.items,
  );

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
    && ['submitted', 'pending', 'running'].includes(selectedJobStatus ?? '')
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
    || activeTab === 'publication-popups'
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

  const activeTabLabel = getAdminTabLabel(activeTab, t);

  const refreshActiveAdminData = () => {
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
      if (selectedSimulationId) void refreshAdminJobData();
      if (selectedSimulationId) resultsQuery.refetch();
      if (selectedResultId) selectedResultQuery.refetch();
    }
  };

  return (
    <div className="mx-auto max-w-screen-2xl px-3 py-3 max-md:[&_.ui-card-header]:p-3 max-md:[&_.ui-card-title]:text-lg sm:px-4 sm:py-6 md:px-6 md:py-8">
      <div className="mb-3 flex items-start justify-between gap-3 md:mb-6 md:flex-row md:items-start">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 shrink-0 text-primary" />
            <h1 className="text-base font-semibold tracking-tight md:text-2xl">{t('admin.title')}</h1>
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground md:text-sm">
            <span className="md:hidden">{activeTabLabel} · {authUser.name}</span>
            <span className="hidden md:inline">
              {authUser.name} ({authUser.loginId}) - {authUser.organization || t('admin.noOrganization')}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 md:contents">
          <AdminMobileTabNavigation
            activeTab={activeTab}
            translate={t}
            onSelectTab={(tab) => replaceQuery({ tab, page: 1 })}
          />
          {!isCmsTab && (
            <>
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 md:hidden"
                aria-label={t('admin.refresh')}
                title={t('admin.refresh')}
                onClick={refreshActiveAdminData}
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="hidden md:inline-flex"
                onClick={refreshActiveAdminData}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                {t('admin.refresh')}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="mb-3 flex justify-end md:mb-4">
        <Button asChild variant="outline" size="sm">
          <a
            href="https://cmsl-git-dev-cmsls-projects.vercel.app/simulation2?session=558b17b7-dbf3-4cc2-947c-8d3f76518ea5"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink aria-hidden="true" className="mr-2 h-4 w-4" />
            개발 시뮬레이션 열기
          </a>
        </Button>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => replaceQuery({ tab: value, page: 1 })}
        className="space-y-3 md:space-y-4"
      >
        <TabsList className="hidden w-full grid-cols-2 md:grid md:grid-cols-4 lg:h-auto xl:h-10 xl:grid-cols-9">
          {ADMIN_TAB_ITEMS.map(({ labelKey, value }) => (
            <TabsTrigger
              key={value}
              value={value}
              className={value === 'publication-popups' ? 'hidden lg:inline-flex' : undefined}
            >
              {t(labelKey)}
            </TabsTrigger>
          ))}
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
              className={ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME}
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
                    isCancelPending={!!cancelJobId || cancelJobMutation.isPending}
                    onCheckpointChanged={onAdminCheckpointChanged}
                    liveUpdates={{
                      connectionError: adminJobEventError,
                      connectionState: adminJobEventState,
                    }}
                    isSyncPending={syncJobMutation.isPending}
                    syncJob={{
                      error: syncJobMutation.error,
                      isError: syncJobMutation.isError,
                    }}
                    cancelJob={{
                      error: cancelJobMutation.error,
                      isError: cancelJobMutation.isError,
                    }}
                    onRefresh={() => {
                      void refreshAdminJobData();
                    }}
                    onSyncJob={(jobId) => {
                      if (selectedJobParentMatches) syncJobMutation.mutate(jobId);
                    }}
                    onCancelJob={(jobId) => {
                      if (selectedJobParentMatches) setCancelJobId(jobId);
                    }}
                    onSelectJob={(jobId) => replaceQuery({ jobId })}
                  />

                  <VtkRequestCacheProvider key={viewerRevision} cacheScopeKey={selectedResultId || null}>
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
                  </VtkRequestCacheProvider>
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
          <FeedbackBoardPage
            user={authUser}
            embedded
          />
        </TabsContent>

        <TabsContent value="cms-content" className="space-y-4">
          <AdminPage2
            embedded
          />
        </TabsContent>

        <TabsContent value="publication-popups" className="space-y-4">
          <AdminPublicationPopupsPanel />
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
