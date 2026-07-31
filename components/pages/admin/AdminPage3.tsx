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
  isActiveJobStatus,
} from '@/components/pages/admin/adminPolling';
import {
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
import {
  AdminAccountRequest,
  AdminUser,
  InputPreview,
  JobDetail,
  JobSummary,
  UpdateVisualizationBody,
  UserRole,
  UserStatus,
  buildAdminQueryKeys,
  closeVisualization,
  createVisualization,
  downloadResultFile,
  getCurrentAccount,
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
}

const CACHE_ONLY_SYNC = { sync: false } as const;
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
};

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
  const previousSimulationIdRef = useRef(selectedSimulationId);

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

  const meQuery = useQuery({
    queryKey: buildAdminQueryKeys.authMe(),
    queryFn: getCurrentAccount,
  });

  const canUseAdmin =
    meQuery.data?.role === 'admin' && meQuery.data?.status === 'active';
  const nodeMonitoringQueries = useNodeMonitoringQueries(canUseAdmin && activeTab === 'overview');

  const accountRequestsQuery = useQuery({
    queryKey: buildAdminQueryKeys.accountRequests(accountQueryParams),
    queryFn: () => listAdminAccountRequests(accountQueryParams),
    enabled: canUseAdmin,
  });

  const usersQuery = useQuery({
    queryKey: buildAdminQueryKeys.users(),
    queryFn: listAdminUsers,
    enabled: canUseAdmin,
  });

  const simulationsQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulations(simulationQueryParams),
    queryFn: () => listAdminSimulations(simulationQueryParams),
    enabled: canUseAdmin && activeTab === 'simulations',
  });

  const selectedSimulationQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulationDetail(selectedSimulationId),
    queryFn: () => getSimulation(selectedSimulationId),
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
  });

  const jobsQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobs(selectedSimulationId, CACHE_ONLY_SYNC),
    queryFn: () => listSimulationJobs(selectedSimulationId, CACHE_ONLY_SYNC),
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
    refetchInterval: (query) => {
      const data = query.state.data as { items: JobSummary[] } | undefined;
      return getAdminActiveJobRefetchInterval(data?.items);
    },
  });

  const selectedJobQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobDetail(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: () => getJob(selectedJobId, CACHE_ONLY_SYNC),
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedJobId,
    refetchInterval: (query) => {
      const data = query.state.data as JobDetail | undefined;
      return getAdminActiveJobRefetchInterval(data?.status);
    },
  });

  const jobEventsQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobEvents(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: () => listJobEvents(selectedJobId, CACHE_ONLY_SYNC),
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedJobId,
    refetchInterval: () => getAdminActiveJobRefetchInterval(selectedJobQuery.data?.status),
  });

  const resultsQuery = useQuery({
    queryKey: buildAdminQueryKeys.simulationResults(selectedSimulationId),
    queryFn: () => listSimulationResults(selectedSimulationId),
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId,
  });

  const selectedResultQuery = useQuery({
    queryKey: buildAdminQueryKeys.resultDetail(selectedResultId),
    queryFn: () => getResult(selectedResultId),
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
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedResultId && !!selectedVisualizationId,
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
      clearVisualizationCreationUncertain(variables.resultId);
      setRetryVisualizationResultId((current) => (
        current === variables.resultId ? null : current
      ));
      toast({ title: 'Visualization session created' });
      replaceQuery({ visualizationId: data.visualizationId });
      await queryClient.invalidateQueries({
        queryKey: buildAdminQueryKeys.visualizationDetail(data.visualizationId),
      });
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
    mutationFn: closeVisualization,
    onSuccess: async (_data, visualizationId) => {
      toast({ title: 'Visualization session closed' });
      setCloseVisualizationId(null);
      replaceQuery({ visualizationId: null });
      await queryClient.invalidateQueries({
        queryKey: buildAdminQueryKeys.visualizationDetail(visualizationId),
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
    }: {
      visualizationId: string;
      width?: number;
      height?: number;
    }) => getVisualizationScreenshot(visualizationId, { width, height, format: 'png' }),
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
    setSelectedFieldName('');
    setFieldFileFilters(DEFAULT_FIELD_FILE_FILTERS);
    setVisualizationCreateForm(DEFAULT_VISUALIZATION_CREATE_FORM);
    setVisualizationControlForm(DEFAULT_VISUALIZATION_CONTROL_FORM);
    setScreenshotForm(DEFAULT_SCREENSHOT_FORM);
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
    onSuccess: async () => {
      toast({ title: 'User updated' });
      setUserDialog(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.users() }),
        queryClient.invalidateQueries({ queryKey: buildAdminQueryKeys.authMe() }),
      ]);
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
  const selectedJobStatus = selectedJobQuery.data?.status || selectedJobFromList?.status;
  const selectedJobIsActive = isActiveJobStatus(selectedJobStatus);
  const canCancelSelectedJob =
    selectedJobIsActive && !!selectedJobQuery.data?.labJobId && !cancelJobMutation.isPending;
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

  const handleDownloadVisualizationScreenshot = useCallback(() => {
    if (!selectedVisualizationId) return;
    screenshotMutation.mutate({
      visualizationId: selectedVisualizationId,
      width: parseOptionalInteger(screenshotForm.width),
      height: parseOptionalInteger(screenshotForm.height),
    });
  }, [screenshotForm, screenshotMutation, selectedVisualizationId]);

  if (meQuery.isLoading) {
    return <AdminGuardLoading />;
  }

  if (meQuery.isError) {
    return (
      <AdminGuardMessage
        title="PFM admin authentication required"
        description={formatAdminError(meQuery.error)}
        action={<Button onClick={() => router.push('/pfm_chat/login')}>Go to PFM login</Button>}
      />
    );
  }

  if (meQuery.data?.status !== 'active') {
    return (
      <AdminGuardMessage
        title={t('admin.guard.inactiveTitle')}
        description={t('admin.guard.inactiveDescription')}
      />
    );
  }

  if (meQuery.data?.role !== 'admin') {
    return (
      <AdminGuardMessage
        title={t('admin.guard.adminRequiredTitle')}
        description={t('admin.guard.adminRequiredDescription')}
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
            {meQuery.data.name} ({meQuery.data.loginId}) - {meQuery.data.organization || t('admin.noOrganization')}
          </p>
        </div>
        {!isCmsTab && (
          <Button
            variant="outline"
            onClick={() => {
              if (activeTab === 'overview') {
                nodeMonitoringQueries.refetchAll();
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
            isRefreshing={nodeMonitoringQueries.isRefreshing}
            onRefresh={nodeMonitoringQueries.refetchAll}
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
              onSelectSimulation={(simulationId) => replaceQuery({
                simulationId,
                jobId: null,
                resultId: null,
                visualizationId: null,
              })}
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
                  data: selectedJobQuery.data,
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
                onSyncJob={(jobId) => syncJobMutation.mutate(jobId)}
                onCancelJob={(jobId) => setCancelJobId(jobId)}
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
                onSelectResult={(resultId) => replaceQuery({
                  resultId,
                  visualizationId: null,
                })}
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
            user={meQuery.data}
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
