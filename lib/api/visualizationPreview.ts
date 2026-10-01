import { apiRequest, ApiError, type ApiRequestOptions } from '../apiClient';
import { encodePathSegment } from './http';

export interface VisualizationPreview {
  resultId: string;
  fieldName: string;
  timestep: number;
  viewedAt: string;
  imageDataUrl: string;
}

export interface VisualizationPreviewInputParameters {
  templateId: 'simulation-conditions-v1';
  valueSource: 'temporary_static';
  content: string;
}

export interface JobVisualizationPreview extends VisualizationPreview {
  inputParameters: VisualizationPreviewInputParameters;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Validates the complete upstream response even though hover renders only its saved image fields. */
function parseJobVisualizationPreview(value: unknown): JobVisualizationPreview {
  if (!isRecord(value) || !isRecord(value.inputParameters)) {
    throw new Error('시각화 미리보기 응답 형식이 올바르지 않습니다.');
  }

  const inputParameters = value.inputParameters;
  const hasValidPreviewFields = (
    typeof value.resultId === 'string'
    && typeof value.fieldName === 'string'
    && Number.isSafeInteger(value.timestep)
    && typeof value.viewedAt === 'string'
    && typeof value.imageDataUrl === 'string'
  );
  const hasValidParameterFields = (
    inputParameters.templateId === 'simulation-conditions-v1'
    && inputParameters.valueSource === 'temporary_static'
    && typeof inputParameters.content === 'string'
  );

  if (!hasValidPreviewFields || !hasValidParameterFields) {
    throw new Error('시각화 미리보기 응답 형식이 올바르지 않습니다.');
  }

  return value as unknown as JobVisualizationPreview;
}

/** Reads the DB image response; actual Job parameters come from the historical input-payload adapter. */
export async function getJobVisualizationPreview(jobId: string, options?: ApiRequestOptions): Promise<JobVisualizationPreview | null> {
  try {
    const response = await apiRequest<unknown>(`/api/v1/jobs/${encodePathSegment(jobId)}/visualization-preview`, options);
    return parseJobVisualizationPreview(response);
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
