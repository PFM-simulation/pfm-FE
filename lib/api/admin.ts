import { ApiError, apiRequest, authFetch } from '../apiClient';

export type AccountRequestStatus = 'pending' | 'approved' | 'rejected';
export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'inactive';
export type SimulationStatus = 'draft' | 'ready' | 'queued' | 'running' | 'completed' | 'failed';
export type JobStatus = 'submitted' | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type ResultStatus = 'completed' | 'failed';
export type ResultFileType = 'input' | 'output' | 'log' | 'metadata' | 'image' | 'other';
export type VisualizationStatus = 'created' | 'active' | 'closed' | 'failed';

export interface CurrentAccount {
  userId: string;
  loginId: string;
  name: string;
  organization?: string | null;
  role: UserRole;
  status: UserStatus;
}

export interface SystemHealth {
  status: string;
  services: {
    api: string;
    ai: string;
    lab: string;
    storage: string;
  };
  timestamp: string;
}

export interface SystemReady {
  ready: boolean;
  services: {
    ai: boolean;
    lab: boolean;
    storage: boolean;
  };
}

export interface AdminAccountRequest {
  requestId: string;
  name: string;
  userId: string;
  organization?: string | null;
  purpose: string;
  status: AccountRequestStatus;
  requestedAt: string;
}

export interface ListAdminAccountRequestsParams {
  status?: AccountRequestStatus;
  page?: number;
  size?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

export interface ReviewAccountRequestBody {
  action: 'approve' | 'reject';
  role?: UserRole;
  reason?: string;
}

export interface ReviewAccountRequestResponse {
  requestId: string;
  status: AccountRequestStatus;
  reviewedAt: string;
  reviewedBy: string;
  createdUserId: string | null;
}

export interface AdminUser {
  userId: string;
  loginId: string;
  name: string;
  organization?: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

export interface UpdateAdminUserBody {
  role?: UserRole;
  status?: UserStatus;
}

export interface UpdateAdminUserResponse {
  userId: string;
  role: UserRole;
  status: UserStatus;
  updatedAt: string;
}

export interface AdminSimulationSummary {
  simulationId: string;
  title: string;
  owner: {
    userId: string;
    name: string;
  };
  status: SimulationStatus;
  createdAt: string;
  lastExecutedAt: string | null;
}

export interface ListAdminSimulationsParams {
  status?: SimulationStatus;
  userId?: string;
  page?: number;
  size?: number;
}

export interface Composition {
  solutes: Record<string, number>;
  solvent: string;
}

export interface SimulationDetail {
  simulationId: string;
  title: string;
  status: SimulationStatus;
  chatSessionId: string | null;
  simulationType: string | null;
  alloySystem: string | null;
  composition: Composition | Record<string, unknown> | null;
  parameters: Record<string, unknown>;
  isExecutable: boolean;
  missingFields: string[];
  createdAt: string;
  updatedAt: string;
}

export interface InputPreview {
  simulationId: string;
  filename: string;
  content: string;
  summary: string;
  generatedAt: string;
}

export interface SyncOption {
  sync: boolean;
}

export interface JobSummary {
  jobId: string;
  status: JobStatus;
  mpiNodes: string[];
  mpiProcesses: number | null;
  submittedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface JobDetail extends JobSummary {
  simulationId: string;
  resultId: string | null;
  labJobId: string | null;
  progress: number | null;
  currentStep: string | null;
  errorMessage: string | null;
}

export interface JobEvent {
  eventId: string;
  type: string;
  message: string;
  createdAt: string;
}

export interface ResultSummary {
  resultId: string;
  jobId: string;
  status: ResultStatus;
  createdAt: string;
}

export interface ResultFileSummary {
  fileId: string;
  name: string;
  type: ResultFileType;
}

export interface ResultFieldSummary {
  fieldName: string;
  cachedFileCount: number;
  firstTimestep: number | null;
  lastTimestep: number | null;
  totalSizeBytes: number | null;
  catalogStatus: string;
}

export interface ResultDetail {
  resultId: string;
  simulationId: string;
  jobId: string;
  status: ResultStatus;
  completedAt: string | null;
  files: ResultFileSummary[];
  summary: Record<string, unknown> & {
    fields?: string[];
    fieldSummaries?: ResultFieldSummary[];
    jobStatus?: JobStatus;
    simulationStatus?: SimulationStatus;
  };
}

export interface ResultFieldsResponse {
  resultId: string;
  fields: string[];
  items: ResultFieldSummary[];
  totalFiles: number | null;
  totalSizeBytes: number | null;
  catalogStatus: string;
}

export interface ListResultFieldFilesParams {
  page?: number;
  size?: number;
  timestep?: number;
  fromTimestep?: number;
  toTimestep?: number;
  refresh?: boolean;
}

export interface ResultFieldFile {
  fileId: string;
  name: string;
  type: 'output';
  fieldName: string;
  timestep: number | null;
  sizeBytes: number | null;
}

export interface ResultFieldFilesResponse {
  resultId: string;
  fieldName: string;
  items: ResultFieldFile[];
  page: number;
  size: number;
  total: number;
  hasNext: boolean;
  catalogStatus: string;
}

export interface BinaryDownload {
  blob: Blob;
  filename: string;
  contentType: string;
}

export type ResultFileDownload = BinaryDownload;

export interface CreateVisualizationBody {
  field: string;
  colormap: string;
  viewAngle: string;
}

export interface CreateVisualizationResponse {
  visualizationId: string;
  resultId: string;
  status: VisualizationStatus;
  viewerUrl: string | null;
  websocketUrl: string | null;
  createdAt: string;
}

export interface VisualizationDetail {
  visualizationId: string;
  resultId: string;
  status: VisualizationStatus;
  viewerUrl: string | null;
  websocketUrl: string | null;
  fieldsAvailable: string[];
  currentTimestep: number | null;
  totalTimesteps: number | null;
}

export interface UpdateVisualizationBody {
  field?: string;
  colormap?: string;
  viewAngle?: string;
  timestep?: number;
}

export interface UpdateVisualizationResponse {
  visualizationId: string;
  status: VisualizationStatus;
  updated: UpdateVisualizationBody;
}

export interface CloseVisualizationResponse {
  visualizationId: string;
  status: 'closed';
  closedAt: string;
}

export interface VisualizationScreenshotParams {
  width?: number;
  height?: number;
  format?: 'png';
}

export type VisualizationScreenshotDownload = BinaryDownload;

type QueryParamValue = string | number | boolean | null | undefined;
type QueryParams = Record<string, QueryParamValue>;

function withQuery(path: string, params: object = {}) {
  const qs = new URLSearchParams();
  Object.entries(params as QueryParams).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  });
  const suffix = qs.toString();
  return suffix ? `${path}?${suffix}` : path;
}

function encodePathSegment(value: string) {
  return encodeURIComponent(value);
}

function apiErrorFromUnknownBody(status: number, fallbackMessage: string, parsed: unknown) {
  if (parsed && typeof parsed === 'object' && 'error' in parsed) {
    return new ApiError(status, parsed as { error: { code: string; message: string; details?: Record<string, unknown> } });
  }

  return new ApiError(status, {
    error: {
      code: 'UNKNOWN_ERROR',
      message: fallbackMessage,
      details: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined,
    },
  });
}

async function throwDownloadError(res: Response): Promise<never> {
  let parsed: unknown = null;
  try {
    const text = await res.text();
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  throw apiErrorFromUnknownBody(res.status, `Download failed (HTTP ${res.status})`, parsed);

}

async function downloadBinary(path: string, fallbackFilename: string): Promise<BinaryDownload> {
  const res = await authFetch(path);

  if (!res.ok) {
    await throwDownloadError(res);
  }

  const blob = await res.blob();
  const contentType = res.headers.get('Content-Type') || blob.type || 'application/octet-stream';
  const filename =
    getFilenameFromContentDisposition(res.headers.get('Content-Disposition')) || fallbackFilename;

  return { blob, filename, contentType };
}

export function getFilenameFromContentDisposition(contentDisposition: string | null): string | null {
  if (!contentDisposition) return null;

  const encodedMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (encodedMatch?.[1]) {
    try {
      return decodeURIComponent(encodedMatch[1].trim());
    } catch {
      return encodedMatch[1].trim();
    }
  }

  const quotedMatch = contentDisposition.match(/filename="([^"]+)"/i);
  if (quotedMatch?.[1]) return quotedMatch[1].trim();

  const plainMatch = contentDisposition.match(/filename=([^;]+)/i);
  return plainMatch?.[1]?.trim() || null;
}

export const buildAdminQueryKeys = {
  root: ['pfmAdmin'] as const,
  authMe: () => ['pfmAdmin', 'auth', 'me'] as const,
  systemHealth: () => ['pfmAdmin', 'system', 'health'] as const,
  systemReady: () => ['pfmAdmin', 'system', 'ready'] as const,
  accountRequests: (params: ListAdminAccountRequestsParams = {}) =>
    ['pfmAdmin', 'accountRequests', 'list', params] as const,
  users: () => ['pfmAdmin', 'users', 'list'] as const,
  simulations: (params: ListAdminSimulationsParams = {}) =>
    ['pfmAdmin', 'simulations', 'list', params] as const,
  simulationDetail: (simulationId: string) =>
    ['pfmAdmin', 'simulations', 'detail', simulationId] as const,
  jobs: (simulationId: string, options: SyncOption) =>
    ['pfmAdmin', 'jobs', 'list', simulationId, options] as const,
  jobDetail: (jobId: string, options: SyncOption) =>
    ['pfmAdmin', 'jobs', 'detail', jobId, options] as const,
  jobEvents: (jobId: string, options: SyncOption) =>
    ['pfmAdmin', 'jobs', 'events', jobId, options] as const,
  simulationResults: (simulationId: string) =>
    ['pfmAdmin', 'results', 'list', simulationId] as const,
  resultDetail: (resultId: string) =>
    ['pfmAdmin', 'results', 'detail', resultId] as const,
  resultFields: (resultId: string) =>
    ['pfmAdmin', 'results', 'fields', resultId] as const,
  resultFieldFiles: (
    resultId: string,
    fieldName: string,
    params: ListResultFieldFilesParams = {},
  ) => ['pfmAdmin', 'results', 'fieldFiles', resultId, fieldName, params] as const,
  visualizationDetail: (visualizationId: string) =>
    ['pfmAdmin', 'visualizations', 'detail', visualizationId] as const,
};

export function getCurrentAccount(): Promise<CurrentAccount> {
  return apiRequest('/api/v1/auth/me');
}

export function getSystemHealth(): Promise<SystemHealth> {
  return apiRequest('/api/v1/system/health');
}

export function getSystemReady(): Promise<SystemReady> {
  return apiRequest('/api/v1/system/ready');
}

export function listAdminAccountRequests(
  params: ListAdminAccountRequestsParams = {},
): Promise<PaginatedResponse<AdminAccountRequest>> {
  return apiRequest(withQuery('/api/v1/admin/account-requests', params));
}

export function reviewAccountRequest(
  requestId: string,
  body: ReviewAccountRequestBody,
): Promise<ReviewAccountRequestResponse> {
  return apiRequest(`/api/v1/admin/account-requests/${encodePathSegment(requestId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function listAdminUsers(): Promise<{ items: AdminUser[] }> {
  return apiRequest('/api/v1/admin/users');
}

export function updateAdminUser(
  userId: string,
  body: UpdateAdminUserBody,
): Promise<UpdateAdminUserResponse> {
  return apiRequest(`/api/v1/admin/users/${encodePathSegment(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function listAdminSimulations(
  params: ListAdminSimulationsParams = {},
): Promise<{ items: AdminSimulationSummary[] }> {
  return apiRequest(withQuery('/api/v1/admin/simulations', params));
}

export function getSimulation(simulationId: string): Promise<SimulationDetail> {
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}`);
}

export function getSimulationInputPreview(simulationId: string): Promise<InputPreview> {
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}/input-preview`);
}

export function listSimulationJobs(
  simulationId: string,
  options: SyncOption,
): Promise<{ items: JobSummary[] }> {
  return apiRequest(
    withQuery(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, options),
  );
}

export function getJob(jobId: string, options: SyncOption): Promise<JobDetail> {
  return apiRequest(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}`, options));
}

export function listJobEvents(
  jobId: string,
  options: SyncOption,
): Promise<{ items: JobEvent[] }> {
  return apiRequest(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/events`, options));
}

export function cancelJob(jobId: string): Promise<{
  jobId: string;
  status: 'cancelled';
  cancelledAt: string;
}> {
  return apiRequest(`/api/v1/jobs/${encodePathSegment(jobId)}/cancel`, {
    method: 'POST',
  });
}

export function listSimulationResults(
  simulationId: string,
): Promise<{ items: ResultSummary[] }> {
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}/results`);
}

export function getResult(resultId: string): Promise<ResultDetail> {
  return apiRequest(`/api/v1/results/${encodePathSegment(resultId)}`);
}

export function listResultFields(resultId: string): Promise<ResultFieldsResponse> {
  return apiRequest(`/api/v1/results/${encodePathSegment(resultId)}/fields`);
}

export function listResultFieldFiles(
  resultId: string,
  fieldName: string,
  params: ListResultFieldFilesParams = {},
): Promise<ResultFieldFilesResponse> {
  return apiRequest(
    withQuery(
      `/api/v1/results/${encodePathSegment(resultId)}/fields/${encodePathSegment(fieldName)}/files`,
      params,
    ),
  );
}

export async function downloadResultFile(
  resultId: string,
  fileId: string,
  fallbackFilename = fileId,
): Promise<ResultFileDownload> {
  const path = `/api/v1/results/${encodePathSegment(resultId)}/files/${encodePathSegment(fileId)}/download`;
  return downloadBinary(path, fallbackFilename);
}

export function createVisualization(
  resultId: string,
  body: CreateVisualizationBody,
): Promise<CreateVisualizationResponse> {
  return apiRequest(`/api/v1/results/${encodePathSegment(resultId)}/visualizations`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getVisualization(visualizationId: string): Promise<VisualizationDetail> {
  return apiRequest(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`);
}

export function updateVisualization(
  visualizationId: string,
  body: UpdateVisualizationBody,
): Promise<UpdateVisualizationResponse> {
  return apiRequest(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function closeVisualization(
  visualizationId: string,
): Promise<CloseVisualizationResponse> {
  return apiRequest(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'DELETE',
  });
}

export async function getVisualizationScreenshot(
  visualizationId: string,
  params: VisualizationScreenshotParams = {},
): Promise<VisualizationScreenshotDownload> {
  const path = withQuery(
    `/api/v1/visualizations/${encodePathSegment(visualizationId)}/screenshot`,
    { format: 'png', ...params },
  );
  return downloadBinary(path, `${visualizationId}.png`);
}
