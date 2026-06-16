<<<<<<< HEAD
import { ApiError, authFetch, apiRequest, PFM_API_BASE_URL } from '../apiClient';

export type VisualizationStatus = 'created' | 'active' | 'closed' | 'failed';

export interface ResultFieldSummary {
  fieldName: string;
  cachedFileCount: number;
  firstTimestep: number | null;
  lastTimestep: number | null;
  totalSizeBytes: number | null;
  catalogStatus: string;
}

export interface ResultFieldsResponse {
  resultId: string;
  fields: string[];
  items: ResultFieldSummary[];
  totalFiles: number | null;
  totalSizeBytes: number | null;
  catalogStatus: string;
}

=======
import { apiRequest } from '../apiClient';
import {
  createBackendWebSocketUrl,
  downloadBinary,
  encodePathSegment,
  sendKeepaliveRequest,
  withQuery,
  type BinaryDownload,
} from './http';
import type { VisualizationStatus } from './sharedTypes';

export type { VisualizationStatus } from './sharedTypes';

>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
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
<<<<<<< HEAD
=======
  deltaAzimuth?: number;
  deltaElevation?: number;
  zoom?: number;
  panX?: number;
  panY?: number;
  reset?: boolean;
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
}

export interface UpdateVisualizationResponse {
  visualizationId: string;
  status: VisualizationStatus;
  updated: UpdateVisualizationBody;
}

<<<<<<< HEAD
export interface CloseVisualizationResponse {
=======
export interface DeleteVisualizationResponse {
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
  visualizationId: string;
  status: 'closed';
  closedAt: string;
}

export interface VisualizationScreenshotParams {
  width?: number;
  height?: number;
  format?: 'png';
}

<<<<<<< HEAD
export interface BinaryDownload {
  blob: Blob;
  filename: string;
  contentType: string;
=======
export interface VisualizationWebSocketParams {
  accessToken?: string | null;
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
}

export type VisualizationScreenshotDownload = BinaryDownload;

<<<<<<< HEAD
type QueryParamValue = string | number | boolean | null | undefined;
type QueryParams = Record<string, QueryParamValue>;

export function listResultFields(resultId: string): Promise<ResultFieldsResponse> {
  return apiRequest(`/api/v1/results/${encodePathSegment(resultId)}/fields`);
=======
function sanitizeUpdateVisualizationBody(body: UpdateVisualizationBody): UpdateVisualizationBody {
  const sanitized: Record<string, unknown> = {};
  Object.entries(body).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    sanitized[key] = value;
  });
  return sanitized as UpdateVisualizationBody;
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
}

export function createVisualization(
  resultId: string,
  body: CreateVisualizationBody,
): Promise<CreateVisualizationResponse> {
  return apiRequest<CreateVisualizationResponse>(`/api/v1/results/${encodePathSegment(resultId)}/visualizations`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getVisualization(visualizationId: string): Promise<VisualizationDetail> {
  return apiRequest<VisualizationDetail>(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`);
}

export function updateVisualization(
  visualizationId: string,
  body: UpdateVisualizationBody,
): Promise<UpdateVisualizationResponse> {
<<<<<<< HEAD
  return apiRequest(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function closeVisualization(
  visualizationId: string,
): Promise<CloseVisualizationResponse> {
=======
  const sanitizedBody = sanitizeUpdateVisualizationBody(body);
  if (Object.keys(sanitizedBody).length === 0) {
    return Promise.reject(new Error('updateVisualization requires at least one field.'));
  }

  return apiRequest<UpdateVisualizationResponse>(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'PATCH',
    body: JSON.stringify(sanitizedBody),
  });
}

export function deleteVisualization(
  visualizationId: string,
): Promise<DeleteVisualizationResponse> {
<<<<<<< Updated upstream
  return apiRequest<DeleteVisualizationResponse>(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
=======
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
  return apiRequest(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
>>>>>>> Stashed changes
    method: 'DELETE',
  });
}

<<<<<<< HEAD
export async function getVisualizationScreenshot(
=======
export function deleteVisualizationKeepalive(visualizationId: string) {
  sendKeepaliveRequest(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'DELETE',
  });
}

export function downloadVisualizationScreenshot(
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
  visualizationId: string,
  params: VisualizationScreenshotParams = {},
): Promise<VisualizationScreenshotDownload> {
  const path = withQuery(
    `/api/v1/visualizations/${encodePathSegment(visualizationId)}/screenshot`,
<<<<<<< HEAD
    { format: 'png', ...params },
  );
  return downloadBinary(path, `${visualizationId}.png`);
}

export function buildVisualizationWebSocketUrl(
  visualizationId: string,
  accessToken?: string | null,
): string {
  const base = resolveApiBaseUrl();
  const url = new URL(`/api/v1/visualizations/${encodePathSegment(visualizationId)}/ws`, base);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  if (accessToken) {
    url.searchParams.set('accessToken', accessToken);
  }
  return url.toString();
}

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

function resolveApiBaseUrl(): string {
  if (/^https?:\/\//i.test(PFM_API_BASE_URL)) return PFM_API_BASE_URL;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'http://localhost';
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

async function throwDownloadError(res: Response): Promise<never> {
  let parsed: unknown = null;
  try {
    const text = await res.text();
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (parsed && typeof parsed === 'object' && 'error' in parsed) {
    throw new ApiError(res.status, parsed as { error: { code: string; message: string; details?: Record<string, unknown> } });
  }

  throw new ApiError(res.status, {
    error: {
      code: 'UNKNOWN_ERROR',
      message: `Download failed (HTTP ${res.status})`,
      details: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined,
    },
  });
}

function getFilenameFromContentDisposition(contentDisposition: string | null): string | null {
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
=======
    {
      format: params.format ?? 'png',
      width: params.width,
      height: params.height,
    },
  );
  return downloadBinary(path, `visualization-${visualizationId}.png`);
}

export function createVisualizationWebSocketUrl(
  visualizationId: string,
  params: VisualizationWebSocketParams = {},
) {
  return createBackendWebSocketUrl(
    `/api/v1/visualizations/${encodePathSegment(visualizationId)}/ws`,
    params,
  );
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
}
