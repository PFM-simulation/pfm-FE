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
  errorMessage: string | null;
  fieldsAvailable: string[];
  currentTimestep: number | null;
  totalTimesteps: number | null;
}

export interface UpdateVisualizationBody {
  field?: string;
  colormap?: string;
  viewAngle?: string;
  timestep?: number;
  deltaAzimuth?: number;
  deltaElevation?: number;
  zoom?: number;
  panX?: number;
  panY?: number;
  reset?: boolean;
}

export interface UpdateVisualizationResponse {
  visualizationId: string;
  status: VisualizationStatus;
  updated: UpdateVisualizationBody;
}

export interface DeleteVisualizationResponse {
  visualizationId: string;
  status: 'closed';
  closedAt: string;
}

export interface VisualizationScreenshotParams {
  width?: number;
  height?: number;
  format?: 'png';
  // PNG 투명 배경 여부.
  transparent?: boolean;
}

export interface VisualizationWebSocketParams {
  accessToken?: string | null;
}

export type VisualizationScreenshotDownload = BinaryDownload;

function sanitizeUpdateVisualizationBody(body: UpdateVisualizationBody): UpdateVisualizationBody {
  const sanitized: Record<string, unknown> = {};
  Object.entries(body).forEach(([key, value]) => {
    if (value === undefined || value === '') return;
    sanitized[key] = value;
  });
  return sanitized as UpdateVisualizationBody;
}

export function isVisualizationControllable(
  status: VisualizationStatus | null | undefined,
): boolean {
  return status === 'created' || status === 'active';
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
  if (Object.values(body).some(value => value === null)) {
    return Promise.reject(
      new TypeError('updateVisualization does not accept explicit null values. Omit unchanged fields.'),
    );
  }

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
  return apiRequest<DeleteVisualizationResponse>(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'DELETE',
  });
}

export function deleteVisualizationKeepalive(visualizationId: string) {
  sendKeepaliveRequest(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'DELETE',
  });
}

export function downloadVisualizationScreenshot(
  visualizationId: string,
  params: VisualizationScreenshotParams = {},
): Promise<VisualizationScreenshotDownload> {
  const path = withQuery(
    `/api/v1/visualizations/${encodePathSegment(visualizationId)}/screenshot`,
    {
      format: params.format ?? 'png',
      width: params.width,
      height: params.height,
      transparent: params.transparent,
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
}
