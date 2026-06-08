'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Database,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Shield,
  UserCog,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { ApiErrorDetailsPanel } from '@/components/common/ApiErrorDetailsPanel';
import { ApiError } from '@/lib/apiClient';
import { formatApiError } from '@/lib/api/errors';
import {
  AccountRequestStatus,
  AdminAccountRequest,
  AdminSimulationSummary,
  AdminUser,
  InputPreview,
  JobDetail,
  JobEvent,
  JobStatus,
  JobSummary,
  ResultDetail,
  ResultFieldFile,
  ResultFieldFilesResponse,
  ResultFieldSummary,
  ResultFileSummary,
  ResultSummary,
  SimulationStatus,
  UpdateVisualizationBody,
  UserRole,
  UserStatus,
  buildAdminQueryKeys,
  cancelJob,
  closeVisualization,
  createVisualization,
  downloadResultFile,
  getCurrentAccount,
  getJob,
  getSimulation,
  getSimulationInputPreview,
  getSystemHealth,
  getSystemReady,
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
  VisualizationDetail,
} from '@/lib/api/admin';

type AdminTab = 'overview' | 'account-requests' | 'users' | 'simulations';
type RequestStatusFilter = AccountRequestStatus | 'all';
type SimulationStatusFilter = SimulationStatus | 'all';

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

const ACCOUNT_STATUS_OPTIONS: Array<{ label: string; value: RequestStatusFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
];

const SIMULATION_STATUS_OPTIONS: Array<{ label: string; value: SimulationStatusFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Draft', value: 'draft' },
  { label: 'Ready', value: 'ready' },
  { label: 'Queued', value: 'queued' },
  { label: 'Running', value: 'running' },
  { label: 'Completed', value: 'completed' },
  { label: 'Failed', value: 'failed' },
];

const CACHE_ONLY_SYNC = { sync: false } as const;
const LAB_SYNC = { sync: true } as const;
const ACTIVE_JOB_STATUSES = new Set<JobStatus>(['submitted', 'pending', 'running']);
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

const VALID_TABS = new Set<AdminTab>(['overview', 'account-requests', 'users', 'simulations']);
const VALID_ACCOUNT_STATUSES = new Set<RequestStatusFilter>(['all', 'pending', 'approved', 'rejected']);
const VALID_SIMULATION_STATUSES = new Set<SimulationStatusFilter>([
  'all',
  'draft',
  'ready',
  'queued',
  'running',
  'completed',
  'failed',
]);

function normalizeTab(value: string | null): AdminTab {
  return value && VALID_TABS.has(value as AdminTab) ? (value as AdminTab) : 'overview';
}

function normalizeRequestStatus(value: string | null): RequestStatusFilter {
  return value && VALID_ACCOUNT_STATUSES.has(value as RequestStatusFilter)
    ? (value as RequestStatusFilter)
    : 'pending';
}

function normalizeSimulationStatus(value: string | null): SimulationStatusFilter {
  return value && VALID_SIMULATION_STATUSES.has(value as SimulationStatusFilter)
    ? (value as SimulationStatusFilter)
    : 'all';
}

function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError || (
    !!error
    && typeof error === 'object'
    && 'code' in error
    && 'status' in error
  );
}

function formatError(error: unknown) {
  return formatApiError(error);
}

function AdminErrorDescription({ error }: { error: unknown }) {
  return (
    <AlertDescription className="space-y-2">
      <p>{formatError(error)}</p>
      <ApiErrorDetailsPanel error={error} audience="admin" showRawDetails />
    </AlertDescription>
  );
}

function formatDate(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function statusBadgeVariant(status: string) {
  if (
    status === 'active'
    || status === 'approved'
    || status === 'up'
    || status === 'ready'
    || status === 'completed'
  ) return 'default';
  if (
    status === 'pending'
    || status === 'degraded'
    || status === 'draft'
    || status === 'queued'
    || status === 'running'
  ) return 'secondary';
  return 'outline';
}

function StatusBadge({ status }: { status?: string | null }) {
  const text = status || 'unknown';
  return <Badge variant={statusBadgeVariant(text)}>{text}</Badge>;
}

function isActiveJobStatus(status?: JobStatus | null) {
  return !!status && ACTIVE_JOB_STATUSES.has(status);
}

function formatNullableNumber(value?: number | null, suffix = '') {
  return value === null || value === undefined ? '-' : `${value}${suffix}`;
}

function formatUnknown(value: unknown) {
  if (value === null || value === undefined || value === '') return '-';
  if (Array.isArray(value)) return value.length ? value.join(', ') : '-';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function formatBytes(value?: number | null) {
  if (value === null || value === undefined) return '-';
  return `${value.toLocaleString()} B`;
}

function formatMpiNodes(nodes?: string[] | null) {
  return nodes?.length ? nodes.join(', ') : '-';
}

function parseOptionalInteger(value: string) {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined;
}

function parseOptionalNumber(value: string) {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function clampPageSize(value: string) {
  const parsed = parseOptionalInteger(value) ?? 100;
  return Math.min(100, Math.max(1, parsed));
}

function isHttpViewerUrl(value?: string | null) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function saveBlobDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

function JsonBlock({
  value,
  emptyLabel = 'null',
}: {
  value: unknown;
  emptyLabel?: string;
}) {
  const text = value === null || value === undefined
    ? emptyLabel
    : JSON.stringify(value, null, 2);

  return (
    <pre className="max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
      {text}
    </pre>
  );
}

function DetailItem({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="break-words text-sm">{value || '-'}</div>
    </div>
  );
}

function CopyableText({
  value,
  className = '',
  buttonLabel = 'Copy',
}: {
  value?: string | null;
  className?: string;
  buttonLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const text = value || '-';
  const canCopy = !!value;

  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1 align-middle">
      <span className={`min-w-0 break-all font-mono text-xs ${className}`}>{text}</span>
      {canCopy && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0"
          aria-label={buttonLabel}
          title={buttonLabel}
          onClick={(event) => {
            event.stopPropagation();
            copy();
          }}
        >
          {copied ? <ClipboardCheck className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </Button>
      )}
    </span>
  );
}

function PageMessage({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-xl items-center px-4 py-12">
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="mt-2 space-y-4">
          <p>{description}</p>
          {action}
        </AlertDescription>
      </Alert>
    </div>
  );
}

function ServiceCard({
  label,
  value,
}: {
  label: string;
  value: string | boolean | undefined;
}) {
  const text = value === undefined ? 'unknown' : String(value);
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="mt-2 flex items-center gap-2">
        {text === 'up' || text === 'true' ? (
          <CheckCircle2 className="h-4 w-4 text-green-600" />
        ) : (
          <AlertCircle className="h-4 w-4 text-amber-600" />
        )}
        <span className="font-medium">{text}</span>
      </div>
    </div>
  );
}

export function AdminPage3() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const rawStatus = searchParams.get('status');
  const activeTab = normalizeTab(searchParams.get('tab'));
  const requestStatus = normalizeRequestStatus(rawStatus);
  const simulationStatus = normalizeSimulationStatus(rawStatus);
  const ownerUserId = searchParams.get('ownerUserId') || '';
  const selectedSimulationId = searchParams.get('simulationId') || '';
  const selectedJobId = searchParams.get('jobId') || '';
  const selectedResultId = searchParams.get('resultId') || '';
  const selectedVisualizationId = searchParams.get('visualizationId') || '';
  const requestPage = Math.max(1, Number(searchParams.get('page') || 1));
  const requestSize = Math.min(100, Math.max(1, Number(searchParams.get('size') || 20)));

  const [reviewDialog, setReviewDialog] = useState<ReviewDialogState | null>(null);
  const [reviewRole, setReviewRole] = useState<UserRole>('user');
  const [rejectReason, setRejectReason] = useState('');
  const [userDialog, setUserDialog] = useState<UserUpdateDialogState | null>(null);
  const [inputPreview, setInputPreview] = useState<InputPreview | null>(null);
  const [cancelJobId, setCancelJobId] = useState<string | null>(null);
  const [closeVisualizationId, setCloseVisualizationId] = useState<string | null>(null);
  const [selectedFieldName, setSelectedFieldName] = useState('');
  const [fieldFileFilters, setFieldFileFilters] = useState<FieldFileFilterState>(DEFAULT_FIELD_FILE_FILTERS);
  const [fieldFilesData, setFieldFilesData] = useState<ResultFieldFilesResponse | null>(null);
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

  const replaceQuery = useCallback((updates: Record<string, string | number | null | undefined>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') {
        params.delete(key);
      } else {
        params.set(key, String(value));
      }
    });
    router.replace(`?${params.toString()}`, { scroll: false });
  }, [router, searchParams]);

  const meQuery = useQuery({
    queryKey: buildAdminQueryKeys.authMe(),
    queryFn: getCurrentAccount,
  });

  const canUseAdmin =
    meQuery.data?.role === 'admin' && meQuery.data?.status === 'active';

  const healthQuery = useQuery({
    queryKey: buildAdminQueryKeys.systemHealth(),
    queryFn: getSystemHealth,
    enabled: canUseAdmin,
    staleTime: 15_000,
  });

  const readyQuery = useQuery({
    queryKey: buildAdminQueryKeys.systemReady(),
    queryFn: getSystemReady,
    enabled: canUseAdmin,
    staleTime: 15_000,
  });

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
      return data?.items.some((job) => isActiveJobStatus(job.status)) ? 10_000 : false;
    },
  });

  const selectedJobQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobDetail(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: () => getJob(selectedJobId, CACHE_ONLY_SYNC),
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedJobId,
    refetchInterval: (query) => {
      const data = query.state.data as JobDetail | undefined;
      return isActiveJobStatus(data?.status) ? 10_000 : false;
    },
  });

  const jobEventsQuery = useQuery({
    queryKey: buildAdminQueryKeys.jobEvents(selectedJobId, CACHE_ONLY_SYNC),
    queryFn: () => listJobEvents(selectedJobId, CACHE_ONLY_SYNC),
    enabled: canUseAdmin && activeTab === 'simulations' && !!selectedSimulationId && !!selectedJobId,
    refetchInterval: () => (isActiveJobStatus(selectedJobQuery.data?.status) ? 10_000 : false),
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
          : formatError(error),
        variant: 'destructive',
      });
    },
  });
  const resetInputPreviewMutation = inputPreviewMutation.reset;

  const syncJobMutation = useMutation({
    mutationFn: async (jobId: string) => {
      const [jobDetail, jobEvents] = await Promise.all([
        getJob(jobId, LAB_SYNC),
        listJobEvents(jobId, LAB_SYNC),
      ]);
      return { jobId, jobDetail, jobEvents };
    },
    onSuccess: async ({ jobId, jobDetail, jobEvents }) => {
      const simulationId = jobDetail.simulationId || selectedSimulationId;
      queryClient.setQueryData(buildAdminQueryKeys.jobDetail(jobId, CACHE_ONLY_SYNC), jobDetail);
      queryClient.setQueryData(buildAdminQueryKeys.jobEvents(jobId, CACHE_ONLY_SYNC), jobEvents);
      toast({ title: 'Job synchronized with Lab' });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.jobs(simulationId, CACHE_ONLY_SYNC),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.simulationDetail(simulationId),
        }),
      ]);
    },
    onError: (error) => {
      toast({
        title: 'Lab sync failed',
        description: formatError(error),
        variant: 'destructive',
      });
    },
  });

  const cancelJobMutation = useMutation({
    mutationFn: cancelJob,
    onSuccess: async (_data, jobId) => {
      toast({ title: 'Job cancellation requested' });
      setCancelJobId(null);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.jobs(selectedSimulationId, CACHE_ONLY_SYNC),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.jobDetail(jobId, CACHE_ONLY_SYNC),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.jobEvents(jobId, CACHE_ONLY_SYNC),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.simulationDetail(selectedSimulationId),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.simulationResults(selectedSimulationId),
        }),
      ]);
    },
    onError: (error) => {
      toast({
        title: 'Job cancellation failed',
        description: formatError(error),
        variant: 'destructive',
      });
    },
  });

  const loadFieldFilesMutation = useMutation({
    mutationFn: async ({
      resultId,
      fieldName,
      params,
    }: {
      resultId: string;
      fieldName: string;
      params: {
        page: number;
        size: number;
        timestep?: number;
        fromTimestep?: number;
        toTimestep?: number;
      };
    }) => queryClient.fetchQuery({
      queryKey: buildAdminQueryKeys.resultFieldFiles(resultId, fieldName, params),
      queryFn: () => listResultFieldFiles(resultId, fieldName, params),
    }),
    onSuccess: (data) => {
      setFieldFilesData(data);
    },
    onError: (error) => {
      toast({
        title: 'Field files failed',
        description: formatError(error),
        variant: 'destructive',
      });
    },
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
        description: formatError(error),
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
    onSuccess: async (data) => {
      toast({ title: 'Visualization session created' });
      replaceQuery({ visualizationId: data.visualizationId });
      await queryClient.invalidateQueries({
        queryKey: buildAdminQueryKeys.visualizationDetail(data.visualizationId),
      });
    },
    onError: (error) => {
      toast({
        title: 'Visualization creation failed',
        description: formatError(error),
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
        description: formatError(error),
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
        description: formatError(error),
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
        description: formatError(error),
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
    loadFieldFilesMutation.mutate({
      resultId: selectedResultId,
      fieldName,
      params,
    });
  }, [buildFieldFileParams, loadFieldFilesMutation, selectedResultId, toast]);

  useEffect(() => {
    if (activeTab === 'simulations' && rawStatus && !VALID_SIMULATION_STATUSES.has(rawStatus as SimulationStatusFilter)) {
      replaceQuery({ status: null, page: 1 });
    }
    if (activeTab === 'account-requests' && rawStatus && !VALID_ACCOUNT_STATUSES.has(rawStatus as RequestStatusFilter)) {
      replaceQuery({ status: null, page: 1 });
    }
  }, [activeTab, rawStatus, replaceQuery]);

  useEffect(() => {
    setInputPreview(null);
    resetInputPreviewMutation();
  }, [selectedSimulationId, resetInputPreviewMutation]);

  useEffect(() => {
    if (previousSimulationIdRef.current !== selectedSimulationId) {
      previousSimulationIdRef.current = selectedSimulationId;
      if (selectedJobId || selectedResultId || selectedVisualizationId) {
        replaceQuery({ jobId: null, resultId: null, visualizationId: null });
      }
    }
  }, [selectedSimulationId, selectedJobId, selectedResultId, selectedVisualizationId, replaceQuery]);

  useEffect(() => {
    setSelectedFieldName('');
    setFieldFilesData(null);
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
      replaceQuery({ simulationId: null });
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
      replaceQuery({ jobId: null });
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
      replaceQuery({ resultId: null, visualizationId: null });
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
      replaceQuery({ visualizationId: null });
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
        queryClient.invalidateQueries({ queryKey: ['pfmAdmin', 'accountRequests'] }),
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
          : formatError(error),
        variant: 'destructive',
      });
      if (isAlreadyReviewedRequest) {
        await queryClient.invalidateQueries({ queryKey: ['pfmAdmin', 'accountRequests'] });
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
        description: formatError(error),
        variant: 'destructive',
      });
    },
  });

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
  const viewerUrlIsSafe = isHttpViewerUrl(visualizationDetail?.viewerUrl);

  if (meQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (meQuery.isError) {
    return (
      <PageMessage
        title="PFM admin authentication required"
        description={formatError(meQuery.error)}
        action={<Button onClick={() => router.push('/pfm_chat/login')}>Go to PFM login</Button>}
      />
    );
  }

  if (meQuery.data?.status !== 'active') {
    return (
      <PageMessage
        title="Inactive PFM account"
        description="Your account is not active. Contact an administrator before using this console."
      />
    );
  }

  if (meQuery.data?.role !== 'admin') {
    return (
      <PageMessage
        title="Admin permission required"
        description="This console requires a PFM account with admin role."
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">PFM Admin Console</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {meQuery.data.name} ({meQuery.data.loginId}) - {meQuery.data.organization || 'No organization'}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            if (activeTab === 'overview') {
              healthQuery.refetch();
              readyQuery.refetch();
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
          Refresh
        </Button>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => replaceQuery({ tab: value, page: 1 })}
        className="space-y-4"
      >
        <TabsList className="grid w-full max-w-2xl grid-cols-4">
          <TabsTrigger value="overview">System</TabsTrigger>
          <TabsTrigger value="account-requests">Requests</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="simulations">Simulations</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Health</CardTitle>
                <CardDescription>API, AI, Lab, and storage service status.</CardDescription>
              </CardHeader>
              <CardContent>
                {healthQuery.isError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Health check failed</AlertTitle>
                    <AdminErrorDescription error={healthQuery.error} />
                  </Alert>
                )}
                <div className="mb-4 flex items-center justify-between">
                  <Badge variant={statusBadgeVariant(healthQuery.data?.status || 'unknown')}>
                    {healthQuery.data?.status || (healthQuery.isLoading ? 'loading' : 'unknown')}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(healthQuery.data?.timestamp)}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ServiceCard label="API" value={healthQuery.data?.services.api} />
                  <ServiceCard label="AI" value={healthQuery.data?.services.ai} />
                  <ServiceCard label="Lab" value={healthQuery.data?.services.lab} />
                  <ServiceCard label="Storage" value={healthQuery.data?.services.storage} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Readiness</CardTitle>
                <CardDescription>Whether PFM dependencies are ready for workloads.</CardDescription>
              </CardHeader>
              <CardContent>
                {readyQuery.isError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Readiness check failed</AlertTitle>
                    <AdminErrorDescription error={readyQuery.error} />
                  </Alert>
                )}
                <div className="mb-4">
                  <Badge variant={readyQuery.data?.ready ? 'default' : 'secondary'}>
                    {readyQuery.data?.ready ? 'ready' : readyQuery.isLoading ? 'loading' : 'not ready'}
                  </Badge>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <ServiceCard label="AI" value={readyQuery.data?.services.ai} />
                  <ServiceCard label="Lab" value={readyQuery.data?.services.lab} />
                  <ServiceCard label="Storage" value={readyQuery.data?.services.storage} />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="account-requests">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <CardTitle>Account Requests</CardTitle>
                  <CardDescription>Review pending PFM account approvals.</CardDescription>
                </div>
                <div className="w-full md:w-48">
                  <Select
                    value={requestStatus}
                    onValueChange={(value) => replaceQuery({ status: value, page: 1 })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {accountRequestsQuery.isError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Request list failed</AlertTitle>
                  <AdminErrorDescription error={accountRequestsQuery.error} />
                </Alert>
              )}
              <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Login ID</TableHead>
                    <TableHead>Request ID</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accountRequestsQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        Loading requests...
                      </TableCell>
                    </TableRow>
                  ) : accountRequestsQuery.data?.items.length ? (
                    accountRequestsQuery.data.items.map((request) => (
                      <TableRow key={request.requestId}>
                        <TableCell className="font-medium">{request.name}</TableCell>
                        <TableCell className="font-mono text-xs">{request.userId}</TableCell>
                        <TableCell>
                          <CopyableText value={request.requestId} buttonLabel="Copy request ID" />
                        </TableCell>
                        <TableCell>{request.organization || '-'}</TableCell>
                        <TableCell className="max-w-[260px] truncate">{request.purpose}</TableCell>
                        <TableCell>
                          <StatusBadge status={request.status} />
                        </TableCell>
                        <TableCell>{formatDate(request.requestedAt)}</TableCell>
                        <TableCell className="text-right">
                          {request.status === 'pending' ? (
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setReviewRole('user');
                                  setRejectReason('');
                                  setReviewDialog({ request, action: 'approve' });
                                }}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => {
                                  setRejectReason('');
                                  setReviewDialog({ request, action: 'reject' });
                                }}
                              >
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Reviewed</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        No account requests.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  Page {accountRequestsQuery.data?.page || requestPage} - Total{' '}
                  {accountRequestsQuery.data?.total ?? '-'}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={requestPage <= 1 || accountRequestsQuery.isFetching}
                    onClick={() => replaceQuery({ page: requestPage - 1 })}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      accountRequestsQuery.isFetching
                      || !accountRequestsQuery.data
                      || requestPage * requestSize >= accountRequestsQuery.data.total
                    }
                    onClick={() => replaceQuery({ page: requestPage + 1 })}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCog className="h-5 w-5" />
                Users
              </CardTitle>
              <CardDescription>Manage PFM account role and active status.</CardDescription>
            </CardHeader>
            <CardContent>
              {usersQuery.isError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>User list failed</AlertTitle>
                  <AdminErrorDescription error={usersQuery.error} />
                </Alert>
              )}
              <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Login ID</TableHead>
                    <TableHead>User ID</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        Loading users...
                      </TableCell>
                    </TableRow>
                  ) : usersQuery.data?.items.length ? (
                    usersQuery.data.items.map((user) => (
                      <TableRow key={user.userId}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell className="font-mono text-xs">{user.loginId}</TableCell>
                        <TableCell>
                          <CopyableText value={user.userId} buttonLabel="Copy user ID" />
                        </TableCell>
                        <TableCell>{user.organization || '-'}</TableCell>
                        <TableCell>
                          <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                            {user.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={user.status} />
                        </TableCell>
                        <TableCell>{formatDate(user.createdAt)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setUserDialog({
                              user,
                              role: user.role,
                              status: user.status,
                            })}
                          >
                            Edit
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        No users.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="simulations" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.85fr)]">
            <Card className="min-w-0">
              <CardHeader>
                <div className="flex flex-col gap-4">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Database className="h-5 w-5" />
                      Simulations
                    </CardTitle>
                    <CardDescription>
                      Review all PFM simulations by status and owner.
                    </CardDescription>
                  </div>
                  <div className="grid gap-3 md:grid-cols-[180px_minmax(220px,1fr)_120px]">
                    <div className="space-y-2">
                      <Label>Status</Label>
                      <Select
                        value={simulationStatus}
                        onValueChange={(value) => replaceQuery({
                          status: value === 'all' ? null : value,
                          page: 1,
                        })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SIMULATION_STATUS_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="owner-user-id">Owner userId</Label>
                      <Input
                        id="owner-user-id"
                        value={ownerUserId}
                        onChange={(event) => replaceQuery({
                          ownerUserId: event.target.value.trim() || null,
                          page: 1,
                        })}
                        placeholder="account UUID"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Size</Label>
                      <Select
                        value={String(requestSize)}
                        onValueChange={(value) => replaceQuery({
                          size: Number(value),
                          page: 1,
                        })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10</SelectItem>
                          <SelectItem value="20">20</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                          <SelectItem value="100">100</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {simulationsQuery.isError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Simulation list failed</AlertTitle>
                    <AdminErrorDescription error={simulationsQuery.error} />
                  </Alert>
                )}
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Title</TableHead>
                        <TableHead>Owner</TableHead>
                        <TableHead>Owner ID</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead>Last Executed</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {simulationsQuery.isLoading ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground">
                            Loading simulations...
                          </TableCell>
                        </TableRow>
                      ) : simulationsQuery.data?.items.length ? (
                        simulationsQuery.data.items.map((simulation: AdminSimulationSummary) => {
                          const isSelected = selectedSimulationId === simulation.simulationId;
                          return (
                            <TableRow
                              key={simulation.simulationId}
                              className={`cursor-pointer ${isSelected ? 'bg-muted/70' : ''}`}
                              onClick={() => replaceQuery({
                                simulationId: simulation.simulationId,
                                jobId: null,
                                resultId: null,
                                visualizationId: null,
                              })}
                            >
                              <TableCell className="max-w-[260px] truncate font-medium">
                                {simulation.title}
                              </TableCell>
                              <TableCell>{simulation.owner.name}</TableCell>
                              <TableCell>
                                <CopyableText value={simulation.owner.userId} />
                              </TableCell>
                              <TableCell>
                                <StatusBadge status={simulation.status} />
                              </TableCell>
                              <TableCell>{formatDate(simulation.createdAt)}</TableCell>
                              <TableCell>{formatDate(simulation.lastExecutedAt)}</TableCell>
                            </TableRow>
                          );
                        })
                      ) : (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground">
                            {simulationStatus !== 'all' || ownerUserId
                              ? 'No simulations match current filters.'
                              : 'No simulations.'}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground">
                    Page {requestPage}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={requestPage <= 1 || simulationsQuery.isFetching}
                      onClick={() => replaceQuery({ page: requestPage - 1 })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={
                        simulationsQuery.isFetching
                        || !simulationsQuery.data
                        || simulationsQuery.data.items.length !== requestSize
                      }
                      onClick={() => replaceQuery({ page: requestPage + 1 })}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>Simulation Detail</CardTitle>
                <CardDescription>
                  Read-only operational detail for the selected simulation.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!selectedSimulationId ? (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>No simulation selected</AlertTitle>
                    <AlertDescription>
                      Select a simulation from the list to inspect its details.
                    </AlertDescription>
                  </Alert>
                ) : selectedSimulationQuery.isLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading simulation detail...
                  </div>
                ) : selectedSimulationQuery.isError ? (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Simulation detail failed</AlertTitle>
                    <AdminErrorDescription error={selectedSimulationQuery.error} />
                  </Alert>
                ) : selectedSimulationQuery.data ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-semibold leading-tight">
                          {selectedSimulationQuery.data.title}
                        </h2>
                        <div className="mt-1">
                          <CopyableText
                            value={selectedSimulationQuery.data.simulationId}
                            className="text-muted-foreground"
                            buttonLabel="Copy simulation ID"
                          />
                        </div>
                      </div>
                      <StatusBadge status={selectedSimulationQuery.data.status} />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <DetailItem
                        label="Chat Session"
                        value={<CopyableText value={selectedSimulationQuery.data.chatSessionId} buttonLabel="Copy chat session ID" />}
                      />
                      <DetailItem label="Executable" value={selectedSimulationQuery.data.isExecutable ? 'true' : 'false'} />
                      <DetailItem label="Simulation Type" value={selectedSimulationQuery.data.simulationType || '-'} />
                      <DetailItem label="Alloy System" value={selectedSimulationQuery.data.alloySystem || '-'} />
                      <DetailItem label="Created" value={formatDate(selectedSimulationQuery.data.createdAt)} />
                      <DetailItem label="Updated" value={formatDate(selectedSimulationQuery.data.updatedAt)} />
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Missing Fields</p>
                      {selectedSimulationQuery.data.missingFields.length ? (
                        <div className="flex flex-wrap gap-2">
                          {selectedSimulationQuery.data.missingFields.map((field) => (
                            <Badge key={field} variant="outline">{field}</Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">None</p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Composition</p>
                      <JsonBlock value={selectedSimulationQuery.data.composition} />
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Parameters</p>
                      <JsonBlock value={selectedSimulationQuery.data.parameters} emptyLabel="{}" />
                    </div>

                    <div className="rounded-md border p-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="font-medium">Input preview</p>
                          <p className="text-sm text-muted-foreground">
                            Available after the simulation becomes executable.
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          disabled={
                            !selectedSimulationQuery.data.isExecutable
                            || inputPreviewMutation.isPending
                          }
                          onClick={() => inputPreviewMutation.mutate(selectedSimulationQuery.data.simulationId)}
                        >
                          {inputPreviewMutation.isPending ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <FileText className="mr-2 h-4 w-4" />
                          )}
                          Load Preview
                        </Button>
                      </div>
                      {!selectedSimulationQuery.data.isExecutable && (
                        <p className="mt-3 text-sm text-muted-foreground">
                          The simulation is not executable yet.
                        </p>
                      )}
                      {inputPreviewMutation.isError && (
                        <Alert variant="destructive" className="mt-3">
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>Input preview failed</AlertTitle>
                          <AdminErrorDescription error={inputPreviewMutation.error} />
                        </Alert>
                      )}
                      {inputPreview && inputPreview.simulationId === selectedSimulationQuery.data.simulationId && (
                        <div className="mt-4 space-y-3">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <DetailItem label="Filename" value={inputPreview.filename} />
                            <DetailItem label="Generated" value={formatDate(inputPreview.generatedAt)} />
                          </div>
                          <DetailItem label="Summary" value={inputPreview.summary} />
                          <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
                            {inputPreview.content}
                          </pre>
                        </div>
                      )}
                    </div>

                    <div className="space-y-4 rounded-md border p-3">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                          <p className="font-medium">Jobs</p>
                          <p className="text-sm text-muted-foreground">
                            Cache-only reads use sync=false. Lab sync only runs from the Sync Lab button.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={jobsQuery.isFetching}
                            onClick={() => {
                              jobsQuery.refetch();
                              if (selectedJobId) {
                                selectedJobQuery.refetch();
                                jobEventsQuery.refetch();
                              }
                            }}
                          >
                            <RefreshCw className="mr-2 h-4 w-4" />
                            Cache Refresh
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!selectedJobId || syncJobMutation.isPending}
                            onClick={() => selectedJobId && syncJobMutation.mutate(selectedJobId)}
                          >
                            {syncJobMutation.isPending ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <RefreshCw className="mr-2 h-4 w-4" />
                            )}
                            Sync Lab
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={!canCancelSelectedJob}
                            onClick={() => selectedJobId && setCancelJobId(selectedJobId)}
                          >
                            Cancel Job
                          </Button>
                        </div>
                      </div>

                      {jobsQuery.isError && (
                        <Alert variant="destructive">
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>Job list failed</AlertTitle>
                          <AdminErrorDescription error={jobsQuery.error} />
                        </Alert>
                      )}
                      {syncJobMutation.isError && (
                        <Alert variant="destructive">
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>Lab sync failed</AlertTitle>
                          <AdminErrorDescription error={syncJobMutation.error} />
                        </Alert>
                      )}
                      {cancelJobMutation.isError && (
                        <Alert variant="destructive">
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>Job cancellation failed</AlertTitle>
                          <AdminErrorDescription error={cancelJobMutation.error} />
                        </Alert>
                      )}

                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Job ID</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>MPI Nodes</TableHead>
                              <TableHead>MPI Processes</TableHead>
                              <TableHead>Submitted</TableHead>
                              <TableHead>Started</TableHead>
                              <TableHead>Finished</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {jobsQuery.isLoading ? (
                              <TableRow>
                                <TableCell colSpan={7} className="text-center text-muted-foreground">
                                  Loading jobs...
                                </TableCell>
                              </TableRow>
                            ) : jobsQuery.data?.items.length ? (
                              jobsQuery.data.items.map((job: JobSummary) => {
                                const isSelected = selectedJobId === job.jobId;
                                return (
                                  <TableRow
                                    key={job.jobId}
                                    className={`cursor-pointer ${isSelected ? 'bg-muted/70' : ''}`}
                                    onClick={() => replaceQuery({ jobId: job.jobId })}
                                  >
                                    <TableCell className="max-w-[220px]">
                                      <CopyableText value={job.jobId} className="truncate" buttonLabel="Copy job ID" />
                                    </TableCell>
                                    <TableCell>
                                      <StatusBadge status={job.status} />
                                    </TableCell>
                                    <TableCell className="max-w-[180px] truncate text-xs">
                                      {formatMpiNodes(job.mpiNodes)}
                                    </TableCell>
                                    <TableCell>{formatNullableNumber(job.mpiProcesses)}</TableCell>
                                    <TableCell>{formatDate(job.submittedAt)}</TableCell>
                                    <TableCell>{formatDate(job.startedAt)}</TableCell>
                                    <TableCell>{formatDate(job.finishedAt)}</TableCell>
                                  </TableRow>
                                );
                              })
                            ) : (
                              <TableRow>
                                <TableCell colSpan={7} className="text-center text-muted-foreground">
                                  No jobs for this simulation.
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>

                      {selectedJobId ? (
                        <div className="space-y-4 rounded-md border bg-muted/20 p-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <p className="font-medium">Job Detail</p>
                              <CopyableText
                                value={selectedJobId}
                                className="text-muted-foreground"
                                buttonLabel="Copy job ID"
                              />
                            </div>
                            {selectedJobIsActive ? (
                              <Badge variant="secondary">cache-only polling every 10s</Badge>
                            ) : selectedJobStatus ? (
                              <Badge variant="outline">terminal or idle</Badge>
                            ) : null}
                          </div>

                          {selectedJobQuery.isLoading ? (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Loading job detail...
                            </div>
                          ) : selectedJobQuery.isError ? (
                            <Alert variant="destructive">
                              <AlertCircle className="h-4 w-4" />
                              <AlertTitle>Job detail failed</AlertTitle>
                              <AdminErrorDescription error={selectedJobQuery.error} />
                            </Alert>
                          ) : selectedJobQuery.data ? (
                            <>
                              <div className="grid gap-3 sm:grid-cols-2">
                                <DetailItem label="Status" value={<StatusBadge status={selectedJobQuery.data.status} />} />
                                <DetailItem
                                  label="Lab Job ID"
                                  value={<CopyableText value={selectedJobQuery.data.labJobId} buttonLabel="Copy Lab job ID" />}
                                />
                                <DetailItem label="Progress" value={formatNullableNumber(selectedJobQuery.data.progress, '%')} />
                                <DetailItem label="Current Step" value={selectedJobQuery.data.currentStep || '-'} />
                                <DetailItem
                                  label="Result ID"
                                  value={<CopyableText value={selectedJobQuery.data.resultId} buttonLabel="Copy result ID" />}
                                />
                                <DetailItem label="MPI Processes" value={formatNullableNumber(selectedJobQuery.data.mpiProcesses)} />
                                <DetailItem label="MPI Nodes" value={formatMpiNodes(selectedJobQuery.data.mpiNodes)} />
                                <DetailItem label="Error Message" value={selectedJobQuery.data.errorMessage || '-'} />
                              </div>
                              {selectedJobIsActive && !selectedJobQuery.data.labJobId && (
                                <Alert>
                                  <AlertCircle className="h-4 w-4" />
                                  <AlertTitle>Cancel unavailable</AlertTitle>
                                  <AlertDescription>
                                    This active job has no labJobId, so cancellation is disabled.
                                  </AlertDescription>
                                </Alert>
                              )}
                            </>
                          ) : null}

                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-medium">Event Log</p>
                              {jobEventsQuery.isFetching && (
                                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                              )}
                            </div>
                            {jobEventsQuery.isError ? (
                              <Alert variant="destructive">
                                <AlertCircle className="h-4 w-4" />
                                <AlertTitle>Job events failed</AlertTitle>
                                <AdminErrorDescription error={jobEventsQuery.error} />
                              </Alert>
                            ) : (
                              <div className="overflow-x-auto rounded-md border bg-background">
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead>Type</TableHead>
                                      <TableHead>Message</TableHead>
                                      <TableHead>Created</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {jobEventsQuery.isLoading ? (
                                      <TableRow>
                                        <TableCell colSpan={3} className="text-center text-muted-foreground">
                                          Loading events...
                                        </TableCell>
                                      </TableRow>
                                    ) : jobEventsQuery.data?.items.length ? (
                                      jobEventsQuery.data.items.map((event: JobEvent) => (
                                        <TableRow key={event.eventId}>
                                          <TableCell className="font-mono text-xs">{event.type}</TableCell>
                                          <TableCell>{event.message}</TableCell>
                                          <TableCell>{formatDate(event.createdAt)}</TableCell>
                                        </TableRow>
                                      ))
                                    ) : (
                                      <TableRow>
                                        <TableCell colSpan={3} className="text-center text-muted-foreground">
                                          No events for this job.
                                        </TableCell>
                                      </TableRow>
                                    )}
                                  </TableBody>
                                </Table>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <Alert>
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>No job selected</AlertTitle>
                          <AlertDescription>
                            Select a job from the table to inspect detail and events.
                          </AlertDescription>
                        </Alert>
                      )}
                    </div>

                    <div className="space-y-4 rounded-md border p-3">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                          <p className="font-medium">Results</p>
                          <p className="text-sm text-muted-foreground">
                            Result list and detail may synchronize lightweight Lab metadata. Field catalogs are manual.
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={resultsQuery.isFetching}
                          onClick={() => {
                            resultsQuery.refetch();
                            if (selectedResultId) selectedResultQuery.refetch();
                          }}
                        >
                          <RefreshCw className="mr-2 h-4 w-4" />
                          Refresh Results
                        </Button>
                      </div>

                      {resultsQuery.isError && (
                        <Alert variant="destructive">
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>Result list failed</AlertTitle>
                          <AdminErrorDescription error={resultsQuery.error} />
                        </Alert>
                      )}

                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Result ID</TableHead>
                              <TableHead>Job ID</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Created</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {resultsQuery.isLoading ? (
                              <TableRow>
                                <TableCell colSpan={4} className="text-center text-muted-foreground">
                                  Loading results...
                                </TableCell>
                              </TableRow>
                            ) : resultsQuery.data?.items.length ? (
                              resultsQuery.data.items.map((result: ResultSummary) => {
                                const isSelected = selectedResultId === result.resultId;
                                return (
                                  <TableRow
                                    key={result.resultId}
                                    className={`cursor-pointer ${isSelected ? 'bg-muted/70' : ''}`}
                                    onClick={() => replaceQuery({
                                      resultId: result.resultId,
                                      visualizationId: null,
                                    })}
                                  >
                                    <TableCell className="max-w-[220px]">
                                      <CopyableText value={result.resultId} className="truncate" buttonLabel="Copy result ID" />
                                    </TableCell>
                                    <TableCell className="max-w-[220px]">
                                      <CopyableText value={result.jobId} className="truncate" buttonLabel="Copy job ID" />
                                    </TableCell>
                                    <TableCell>
                                      <StatusBadge status={result.status} />
                                    </TableCell>
                                    <TableCell>{formatDate(result.createdAt)}</TableCell>
                                  </TableRow>
                                );
                              })
                            ) : (
                              <TableRow>
                                <TableCell colSpan={4} className="text-center text-muted-foreground">
                                  No results for this simulation.
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>

                      {selectedResultId ? (
                        <div className="space-y-4 rounded-md border bg-muted/20 p-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <p className="font-medium">Result Detail</p>
                              <CopyableText
                                value={selectedResultId}
                                className="text-muted-foreground"
                                buttonLabel="Copy result ID"
                              />
                            </div>
                            {selectedResultFromList?.status && (
                              <StatusBadge status={selectedResultFromList.status} />
                            )}
                          </div>

                          {selectedResultQuery.isLoading ? (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Loading result detail...
                            </div>
                          ) : selectedResultQuery.isError ? (
                            <Alert variant="destructive">
                              <AlertCircle className="h-4 w-4" />
                              <AlertTitle>Result detail failed</AlertTitle>
                              <AdminErrorDescription error={selectedResultQuery.error} />
                            </Alert>
                          ) : selectedResultQuery.data ? (
                            <>
                              {visualizationIsActive && visualizationDetail && (
                                <Alert>
                                  <ImageIcon className="h-4 w-4" />
                                  <AlertTitle>Active visualization session</AlertTitle>
                                  <AlertDescription className="space-y-2">
                                    <p>
                                      Session <CopyableText value={visualizationDetail.visualizationId} buttonLabel="Copy visualization ID" /> is{' '}
                                      <StatusBadge status={visualizationDetail.status} />.
                                      Close it from this screen when operational review is done.
                                    </p>
                                  </AlertDescription>
                                </Alert>
                              )}

                              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                <DetailItem label="Completed At" value={formatDate(selectedResultQuery.data.completedAt)} />
                                <DetailItem label="Upstream State" value={formatUnknown(selectedResultSummary?.upstreamState)} />
                                <DetailItem label="Job Status" value={formatUnknown(selectedResultSummary?.jobStatus)} />
                                <DetailItem label="Simulation Status" value={formatUnknown(selectedResultSummary?.simulationStatus)} />
                                <DetailItem label="App Directory" value={formatUnknown(selectedResultSummary?.appDirectory)} />
                                <DetailItem label="Trame Session" value={formatUnknown(selectedResultSummary?.trameSessionId)} />
                                <DetailItem label="Fields" value={formatUnknown(selectedResultSummary?.fields)} />
                                <DetailItem label="Total Files" value={formatUnknown(selectedResultSummary?.totalFiles)} />
                                <DetailItem label="Total Size" value={formatBytes(selectedResultSummary?.totalSizeBytes as number | null | undefined)} />
                                <DetailItem label="Current Timestep" value={formatUnknown(selectedResultSummary?.currentTimestep)} />
                                <DetailItem label="Current Temperature" value={formatUnknown(selectedResultSummary?.currentTemperature)} />
                                <DetailItem label="Solid Fraction" value={formatUnknown(selectedResultSummary?.solidFraction)} />
                                <DetailItem label="Walltime" value={formatUnknown(selectedResultSummary?.walltime)} />
                              </div>

                              <div className="space-y-2">
                                <p className="text-xs font-medium uppercase text-muted-foreground">Basic Files</p>
                                <div className="overflow-x-auto rounded-md border bg-background">
                                  <Table>
                                    <TableHeader>
                                      <TableRow>
                                        <TableHead>Name</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Download</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {selectedResultQuery.data.files.length ? (
                                        selectedResultQuery.data.files.map((file: ResultFileSummary) => (
                                          <TableRow key={file.fileId}>
                                            <TableCell>{file.name}</TableCell>
                                            <TableCell>{file.type}</TableCell>
                                            <TableCell>
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                disabled={downloadResultFileMutation.isPending}
                                                onClick={() => downloadResultFileMutation.mutate({
                                                  resultId: selectedResultId,
                                                  fileId: file.fileId,
                                                  fallbackFilename: file.name,
                                                })}
                                              >
                                                <Download className="mr-2 h-4 w-4" />
                                                Download
                                              </Button>
                                            </TableCell>
                                          </TableRow>
                                        ))
                                      ) : (
                                        <TableRow>
                                          <TableCell colSpan={3} className="text-center text-muted-foreground">
                                            No basic files.
                                          </TableCell>
                                        </TableRow>
                                      )}
                                    </TableBody>
                                  </Table>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <details className="rounded-md border bg-background p-3">
                                  <summary className="cursor-pointer font-medium">Log excerpt</summary>
                                  <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap text-xs">
                                    {formatUnknown(selectedResultSummary?.logExcerpt)}
                                  </pre>
                                </details>
                                <details className="rounded-md border bg-background p-3">
                                  <summary className="cursor-pointer font-medium">BASIC.DAT excerpt</summary>
                                  <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap text-xs">
                                    {formatUnknown(selectedResultSummary?.basicExcerpt)}
                                  </pre>
                                </details>
                              </div>

                              <div className="space-y-3 rounded-md border bg-background p-3">
                                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                  <div>
                                    <p className="font-medium">Fields and Files</p>
                                    <p className="text-sm text-muted-foreground">
                                      Field catalog and file pages are only loaded by explicit actions.
                                    </p>
                                  </div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={resultFieldsQuery.isFetching}
                                    onClick={() => resultFieldsQuery.refetch()}
                                  >
                                    {resultFieldsQuery.isFetching ? (
                                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    ) : (
                                      <RefreshCw className="mr-2 h-4 w-4" />
                                    )}
                                    Load Fields
                                  </Button>
                                </div>

                                {resultFieldsQuery.isError && (
                                  <Alert variant="destructive">
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertTitle>Field list failed</AlertTitle>
                                    <AdminErrorDescription error={resultFieldsQuery.error} />
                                  </Alert>
                                )}
                                {loadFieldFilesMutation.isError && (
                                  <Alert variant="destructive">
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertTitle>Field files failed</AlertTitle>
                                    <AdminErrorDescription error={loadFieldFilesMutation.error} />
                                  </Alert>
                                )}
                                {downloadResultFileMutation.isError && (
                                  <Alert variant="destructive">
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertTitle>Download failed</AlertTitle>
                                    <AdminErrorDescription error={downloadResultFileMutation.error} />
                                  </Alert>
                                )}

                                {!resultFieldsQuery.data && fallbackFieldNames.length > 0 && (
                                  <div className="flex flex-wrap gap-2">
                                    {fallbackFieldNames.map((field) => (
                                      <Badge key={field} variant="outline">{field}</Badge>
                                    ))}
                                  </div>
                                )}

                                {resultFieldsQuery.data && (
                                  <div className="overflow-x-auto rounded-md border">
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead>Field</TableHead>
                                          <TableHead>Files</TableHead>
                                          <TableHead>First</TableHead>
                                          <TableHead>Last</TableHead>
                                          <TableHead>Size</TableHead>
                                          <TableHead>Status</TableHead>
                                          <TableHead>Action</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {resultFields.length ? (
                                          resultFields.map((field: ResultFieldSummary) => (
                                            <TableRow key={field.fieldName}>
                                              <TableCell className="font-mono text-xs">{field.fieldName}</TableCell>
                                              <TableCell>{field.cachedFileCount}</TableCell>
                                              <TableCell>{formatNullableNumber(field.firstTimestep)}</TableCell>
                                              <TableCell>{formatNullableNumber(field.lastTimestep)}</TableCell>
                                              <TableCell>{formatBytes(field.totalSizeBytes)}</TableCell>
                                              <TableCell>{field.catalogStatus}</TableCell>
                                              <TableCell>
                                                <Button
                                                  variant="outline"
                                                  size="sm"
                                                  disabled={loadFieldFilesMutation.isPending}
                                                  onClick={() => loadFieldFiles(field.fieldName, { page: '1' })}
                                                >
                                                  Load Files
                                                </Button>
                                              </TableCell>
                                            </TableRow>
                                          ))
                                        ) : (
                                          <TableRow>
                                            <TableCell colSpan={7} className="text-center text-muted-foreground">
                                              No fields returned.
                                            </TableCell>
                                          </TableRow>
                                        )}
                                      </TableBody>
                                    </Table>
                                  </div>
                                )}

                                <div className="grid gap-3 md:grid-cols-5">
                                  <div className="space-y-2">
                                    <Label>Page</Label>
                                    <Input
                                      value={fieldFileFilters.page}
                                      onChange={(event) => setFieldFileFilters({
                                        ...fieldFileFilters,
                                        page: event.target.value,
                                      })}
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>Size</Label>
                                    <Input
                                      value={fieldFileFilters.size}
                                      onChange={(event) => setFieldFileFilters({
                                        ...fieldFileFilters,
                                        size: event.target.value,
                                      })}
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>Timestep</Label>
                                    <Input
                                      value={fieldFileFilters.timestep}
                                      onChange={(event) => setFieldFileFilters({
                                        ...fieldFileFilters,
                                        timestep: event.target.value,
                                      })}
                                      placeholder="optional"
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>From</Label>
                                    <Input
                                      value={fieldFileFilters.fromTimestep}
                                      onChange={(event) => setFieldFileFilters({
                                        ...fieldFileFilters,
                                        fromTimestep: event.target.value,
                                      })}
                                      placeholder="optional"
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>To</Label>
                                    <Input
                                      value={fieldFileFilters.toTimestep}
                                      onChange={(event) => setFieldFileFilters({
                                        ...fieldFileFilters,
                                        toTimestep: event.target.value,
                                      })}
                                      placeholder="optional"
                                    />
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={!selectedFieldName || loadFieldFilesMutation.isPending}
                                    onClick={() => selectedFieldName && loadFieldFiles(selectedFieldName)}
                                  >
                                    {loadFieldFilesMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Reload Selected Field Files
                                  </Button>
                                  {selectedFieldName && (
                                    <Badge variant="secondary">Selected field: {selectedFieldName}</Badge>
                                  )}
                                </div>

                                {fieldFilesData && (
                                  <div className="space-y-3">
                                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                      <span>Total {fieldFilesData.total}</span>
                                      <span>Page {fieldFilesData.page}</span>
                                      <span>Status {fieldFilesData.catalogStatus}</span>
                                    </div>
                                    <div className="overflow-x-auto rounded-md border">
                                      <Table>
                                        <TableHeader>
                                          <TableRow>
                                            <TableHead>File ID</TableHead>
                                            <TableHead>Name</TableHead>
                                            <TableHead>Timestep</TableHead>
                                            <TableHead>Size</TableHead>
                                            <TableHead>Download</TableHead>
                                          </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                          {fieldFilesData.items.length ? (
                                            fieldFilesData.items.map((file: ResultFieldFile) => (
                                              <TableRow key={file.fileId}>
                                                <TableCell className="max-w-[180px] truncate font-mono text-xs">
                                                  {file.fileId}
                                                </TableCell>
                                                <TableCell>{file.name}</TableCell>
                                                <TableCell>{formatNullableNumber(file.timestep)}</TableCell>
                                                <TableCell>{formatBytes(file.sizeBytes)}</TableCell>
                                                <TableCell>
                                                  <Button
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={downloadResultFileMutation.isPending}
                                                    onClick={() => downloadResultFileMutation.mutate({
                                                      resultId: selectedResultId,
                                                      fileId: file.fileId,
                                                      fallbackFilename: file.name,
                                                    })}
                                                  >
                                                    <Download className="mr-2 h-4 w-4" />
                                                    Download
                                                  </Button>
                                                </TableCell>
                                              </TableRow>
                                            ))
                                          ) : (
                                            <TableRow>
                                              <TableCell colSpan={5} className="text-center text-muted-foreground">
                                                No files returned.
                                              </TableCell>
                                            </TableRow>
                                          )}
                                        </TableBody>
                                      </Table>
                                    </div>
                                    <div className="flex gap-2">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={fieldFilesData.page <= 1 || loadFieldFilesMutation.isPending}
                                        onClick={() => loadFieldFiles(fieldFilesData.fieldName, {
                                          page: String(fieldFilesData.page - 1),
                                        })}
                                      >
                                        Previous Files
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={!fieldFilesData.hasNext || loadFieldFilesMutation.isPending}
                                        onClick={() => loadFieldFiles(fieldFilesData.fieldName, {
                                          page: String(fieldFilesData.page + 1),
                                        })}
                                      >
                                        Next Files
                                      </Button>
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div className="space-y-3 rounded-md border bg-background p-3">
                                <div>
                                  <p className="font-medium">Visualization</p>
                                  <p className="text-sm text-muted-foreground">
                                    HTTP-based Trame session controls. WebSocket proxy UI is out of scope for this phase.
                                  </p>
                                </div>

                                {(createVisualizationMutation.isError
                                  || selectedVisualizationQuery.isError
                                  || updateVisualizationMutation.isError
                                  || closeVisualizationMutation.isError
                                  || screenshotMutation.isError) && (
                                  <Alert variant="destructive">
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertTitle>Visualization operation failed</AlertTitle>
                                    <AdminErrorDescription
                                      error={
                                        createVisualizationMutation.error
                                        || selectedVisualizationQuery.error
                                        || updateVisualizationMutation.error
                                        || closeVisualizationMutation.error
                                        || screenshotMutation.error
                                      }
                                    />
                                  </Alert>
                                )}

                                <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
                                  <div className="space-y-2">
                                    <Label>Field</Label>
                                    <Input
                                      value={visualizationCreateForm.field}
                                      onChange={(event) => setVisualizationCreateForm({
                                        ...visualizationCreateForm,
                                        field: event.target.value,
                                      })}
                                      placeholder={fallbackFieldNames[0] || 'TEMP'}
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>Colormap</Label>
                                    <Input
                                      value={visualizationCreateForm.colormap}
                                      onChange={(event) => setVisualizationCreateForm({
                                        ...visualizationCreateForm,
                                        colormap: event.target.value,
                                      })}
                                    />
                                  </div>
                                  <div className="space-y-2">
                                    <Label>View Angle</Label>
                                    <Input
                                      value={visualizationCreateForm.viewAngle}
                                      onChange={(event) => setVisualizationCreateForm({
                                        ...visualizationCreateForm,
                                        viewAngle: event.target.value,
                                      })}
                                    />
                                  </div>
                                  <div className="flex items-end">
                                    <Button
                                      disabled={
                                        createVisualizationMutation.isPending
                                        || !visualizationCreateForm.field.trim()
                                        || !visualizationCreateForm.colormap.trim()
                                        || !visualizationCreateForm.viewAngle.trim()
                                      }
                                      onClick={() => createVisualizationMutation.mutate({
                                        resultId: selectedResultId,
                                        form: {
                                          field: visualizationCreateForm.field.trim(),
                                          colormap: visualizationCreateForm.colormap.trim(),
                                          viewAngle: visualizationCreateForm.viewAngle.trim(),
                                        },
                                      })}
                                    >
                                      {createVisualizationMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                      Create
                                    </Button>
                                  </div>
                                </div>

                                {selectedVisualizationId ? (
                                  <div className="space-y-4 rounded-md border p-3">
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                      <div>
                                        <p className="font-medium">Session</p>
                                        <CopyableText
                                          value={selectedVisualizationId}
                                          className="text-muted-foreground"
                                          buttonLabel="Copy visualization ID"
                                        />
                                      </div>
                                      <div className="flex flex-wrap gap-2">
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() => selectedVisualizationQuery.refetch()}
                                        >
                                          <RefreshCw className="mr-2 h-4 w-4" />
                                          Refresh
                                        </Button>
                                        <Button
                                          variant="destructive"
                                          size="sm"
                                          disabled={closeVisualizationMutation.isPending}
                                          onClick={() => setCloseVisualizationId(selectedVisualizationId)}
                                        >
                                          Close
                                        </Button>
                                      </div>
                                    </div>

                                    {selectedVisualizationQuery.isLoading ? (
                                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Loading visualization...
                                      </div>
                                    ) : visualizationDetail ? (
                                      <>
                                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                          <DetailItem label="Status" value={<StatusBadge status={visualizationDetail.status} />} />
                                          <DetailItem
                                            label="Viewer URL"
                                            value={<CopyableText value={visualizationDetail.viewerUrl} buttonLabel="Copy viewer URL" />}
                                          />
                                          <DetailItem
                                            label="WebSocket URL"
                                            value={<CopyableText value={visualizationDetail.websocketUrl} buttonLabel="Copy websocket URL" />}
                                          />
                                          <DetailItem label="Fields Available" value={formatUnknown(visualizationDetail.fieldsAvailable)} />
                                          <DetailItem label="Current Timestep" value={formatNullableNumber(visualizationDetail.currentTimestep)} />
                                          <DetailItem label="Total Timesteps" value={formatNullableNumber(visualizationDetail.totalTimesteps)} />
                                        </div>

                                        {visualizationDetail.viewerUrl && (
                                          <div className="space-y-2">
                                            <div className="flex flex-wrap gap-2">
                                              {isHttpViewerUrl(visualizationDetail.viewerUrl) ? (
                                                <Button
                                                  variant="outline"
                                                  size="sm"
                                                  onClick={() => window.open(visualizationDetail.viewerUrl || '', '_blank', 'noopener,noreferrer')}
                                                >
                                                  Open viewer
                                                </Button>
                                              ) : (
                                                <Badge variant="outline">Viewer URL is not iframe-safe</Badge>
                                              )}
                                            </div>
                                            {viewerUrlIsSafe ? (
                                              <iframe
                                                title="Visualization viewer"
                                                src={visualizationDetail.viewerUrl}
                                                className="h-80 w-full rounded-md border"
                                              />
                                            ) : (
                                              <Alert>
                                                <AlertCircle className="h-4 w-4" />
                                                <AlertTitle>Viewer iframe disabled</AlertTitle>
                                                <AlertDescription>
                                                  The viewer URL is not http/https, so it will not be embedded.
                                                </AlertDescription>
                                              </Alert>
                                            )}
                                          </div>
                                        )}

                                        <div className="grid gap-3 md:grid-cols-3">
                                          <div className="space-y-2">
                                            <Label>Field</Label>
                                            <Input
                                              value={visualizationControlForm.field}
                                              onChange={(event) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                field: event.target.value,
                                              })}
                                              placeholder="unchanged"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label>Colormap</Label>
                                            <Input
                                              value={visualizationControlForm.colormap}
                                              onChange={(event) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                colormap: event.target.value,
                                              })}
                                              placeholder="unchanged"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label>Timestep</Label>
                                            <Input
                                              value={visualizationControlForm.timestep}
                                              onChange={(event) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                timestep: event.target.value,
                                              })}
                                              placeholder="unchanged"
                                            />
                                          </div>
                                        </div>
                                        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
                                          <div className="space-y-2">
                                            <Label>Delta Azimuth</Label>
                                            <Input
                                              value={visualizationControlForm.deltaAzimuth}
                                              onChange={(event) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                deltaAzimuth: event.target.value,
                                              })}
                                              placeholder="unchanged"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label>Delta Elevation</Label>
                                            <Input
                                              value={visualizationControlForm.deltaElevation}
                                              onChange={(event) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                deltaElevation: event.target.value,
                                              })}
                                              placeholder="unchanged"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label>Zoom</Label>
                                            <Input
                                              value={visualizationControlForm.zoom}
                                              onChange={(event) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                zoom: event.target.value,
                                              })}
                                              placeholder="unchanged"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label>Pan X</Label>
                                            <Input
                                              value={visualizationControlForm.panX}
                                              onChange={(event) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                panX: event.target.value,
                                              })}
                                              placeholder="unchanged"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label>Pan Y</Label>
                                            <Input
                                              value={visualizationControlForm.panY}
                                              onChange={(event) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                panY: event.target.value,
                                              })}
                                              placeholder="unchanged"
                                            />
                                          </div>
                                          <div className="flex items-end gap-2 pb-2">
                                            <Checkbox
                                              id="visualization-reset-camera"
                                              checked={visualizationControlForm.reset}
                                              onCheckedChange={(checked) => setVisualizationControlForm({
                                                ...visualizationControlForm,
                                                reset: checked === true,
                                              })}
                                            />
                                            <Label htmlFor="visualization-reset-camera">Reset Camera</Label>
                                          </div>
                                        </div>
                                        <Button
                                          variant="outline"
                                          disabled={updateVisualizationMutation.isPending}
                                          onClick={() => {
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
                                          }}
                                        >
                                          {updateVisualizationMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                          Apply Controls
                                        </Button>

                                        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                                          <div className="space-y-2">
                                            <Label>Screenshot Width</Label>
                                            <Input
                                              value={screenshotForm.width}
                                              onChange={(event) => setScreenshotForm({
                                                ...screenshotForm,
                                                width: event.target.value,
                                              })}
                                              placeholder="optional"
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <Label>Screenshot Height</Label>
                                            <Input
                                              value={screenshotForm.height}
                                              onChange={(event) => setScreenshotForm({
                                                ...screenshotForm,
                                                height: event.target.value,
                                              })}
                                              placeholder="optional"
                                            />
                                          </div>
                                          <div className="flex items-end">
                                            <Button
                                              variant="outline"
                                              disabled={screenshotMutation.isPending}
                                              onClick={() => screenshotMutation.mutate({
                                                visualizationId: selectedVisualizationId,
                                                width: parseOptionalInteger(screenshotForm.width),
                                                height: parseOptionalInteger(screenshotForm.height),
                                              })}
                                            >
                                              {screenshotMutation.isPending ? (
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                              ) : (
                                                <Download className="mr-2 h-4 w-4" />
                                              )}
                                              Screenshot PNG
                                            </Button>
                                          </div>
                                        </div>
                                      </>
                                    ) : null}
                                  </div>
                                ) : (
                                  <Alert>
                                    <ImageIcon className="h-4 w-4" />
                                    <AlertTitle>No visualization session selected</AlertTitle>
                                    <AlertDescription>
                                      Create a session above or open an existing visualizationId from the URL.
                                    </AlertDescription>
                                  </Alert>
                                )}
                              </div>
                            </>
                          ) : null}
                        </div>
                      ) : (
                        <Alert>
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle>No result selected</AlertTitle>
                          <AlertDescription>
                            Select a result from the table to inspect summary, files, and visualization sessions.
                          </AlertDescription>
                        </Alert>
                      )}
                    </div>
                  </>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!reviewDialog} onOpenChange={(open) => !open && setReviewDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewDialog?.action === 'approve' ? 'Approve account request' : 'Reject account request'}
            </DialogTitle>
            <DialogDescription>
              {reviewDialog?.request.name} ({reviewDialog?.request.userId})
            </DialogDescription>
          </DialogHeader>
          {reviewDialog?.action === 'approve' ? (
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={reviewRole} onValueChange={(value) => setReviewRole(value as UserRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">user</SelectItem>
                  <SelectItem value="admin">admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="reject-reason">Reason</Label>
              <Textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder="Optional rejection reason"
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialog(null)}>
              Cancel
            </Button>
            <Button
              variant={reviewDialog?.action === 'reject' ? 'destructive' : 'default'}
              disabled={!reviewDialog || reviewMutation.isPending}
              onClick={() => reviewDialog && reviewMutation.mutate(reviewDialog)}
            >
              {reviewMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!userDialog} onOpenChange={(open) => !open && setUserDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update user account</AlertDialogTitle>
            <AlertDialogDescription>
              Change role or status for {userDialog?.user.name}. This takes effect for future protected API calls.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {userDialog && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Role</Label>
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
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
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
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!userDialog || userMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (userDialog) userMutation.mutate(userDialog);
              }}
            >
              {userMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!cancelJobId} onOpenChange={(open) => !open && setCancelJobId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel job?</AlertDialogTitle>
            <AlertDialogDescription>
              This will request cancellation for job {cancelJobId}. Partial results may still be
              synchronized by the backend after cancellation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelJobMutation.isPending}>Keep running</AlertDialogCancel>
            <AlertDialogAction
              disabled={!cancelJobId || cancelJobMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (cancelJobId) cancelJobMutation.mutate(cancelJobId);
              }}
            >
              {cancelJobMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Cancel job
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
            <AlertDialogTitle>Close visualization session?</AlertDialogTitle>
            <AlertDialogDescription>
              This will close visualization session {closeVisualizationId}. Use this after the
              operational review is done so upstream resources are released.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={closeVisualizationMutation.isPending}>
              Keep session
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!closeVisualizationId || closeVisualizationMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (closeVisualizationId) closeVisualizationMutation.mutate(closeVisualizationId);
              }}
            >
              {closeVisualizationMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Close session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
