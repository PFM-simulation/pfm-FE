import { apiRequest, ApiError, type ApiRequestOptions } from '../apiClient';
import { encodePathSegment } from './http';

export interface VisualizationPreview {
  resultId: string;
  fieldName: string;
  timestep: number;
  viewedAt: string;
  imageDataUrl: string;
}

/** Reads only the DB preview; a missing viewed image never triggers Lab fallback. */
export async function getJobVisualizationPreview(jobId: string, options?: ApiRequestOptions): Promise<VisualizationPreview | null> {
  try {
    return await apiRequest<VisualizationPreview>(`/api/v1/jobs/${encodePathSegment(jobId)}/visualization-preview`, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.code === 'PREVIEW_NOT_FOUND') return null;
    throw error;
  }
}

/** viewedAt is captured when the frame was visible, so delayed uploads cannot replace a newer view. */
export async function saveVisualizationPreview(preview: VisualizationPreview, options?: ApiRequestOptions): Promise<void> {
  const { resultId, ...body } = preview;
  await apiRequest<void>(`/api/v1/results/${encodePathSegment(resultId)}/visualization-preview`, {
    ...options, method: 'PUT', body: JSON.stringify(body),
  });
}
