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

export const VISUALIZATION_CREATE_REQUEST_TIMEOUT_MS = 30_000;
export const VISUALIZATION_DELETE_REQUEST_TIMEOUT_MS = 10_000;
export const VISUALIZATION_REFRESH_REQUEST_TIMEOUT_MS = 15_000;

export interface VisualizationRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

// ── 시각화 제어 계약 값 ───────────────────────────────────────────────────────
// 백엔드가 허용하는 값 집합이므로 API 계층이 소유하고 UI 는 이를 재노출해 사용한다.
// 지원 외 값은 400 으로 거부된다.

export const VISUALIZATION_VIEW_ANGLES = ['xy', 'xz', 'yz', 'iso', 'top', 'front', 'default'] as const;
export type VisualizationViewAngle = (typeof VISUALIZATION_VIEW_ANGLES)[number];

export const VISUALIZATION_REPRESENTATIONS = [
  'surface',
  'surface_with_edges',
  'wireframe',
  'points',
  'volume',
] as const;
export type VisualizationRepresentation = (typeof VISUALIZATION_REPRESENTATIONS)[number];

export const VISUALIZATION_SCALAR_RANGE_MODES = ['global', 'current_timestep', 'custom'] as const;
export type VisualizationScalarRangeMode = (typeof VISUALIZATION_SCALAR_RANGE_MODES)[number];

export const VISUALIZATION_CAMERA_PRESETS = ['xy', 'front', 'default', 'top', 'xz', 'yz', 'iso'] as const;
export type VisualizationCameraPreset = (typeof VISUALIZATION_CAMERA_PRESETS)[number];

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

// ── Trame session control DTOs ───────────────────────────────────────────────
// 이 계열 응답은 Lab Gateway 값을 그대로 중계하므로 공개 필드명이 snake_case 다.

export const TRAME_VISUALIZATION_REFRESH_STATUSES = ['initializing', 'ready', 'error'] as const;
export type TrameVisualizationRefreshStatus = (typeof TRAME_VISUALIZATION_REFRESH_STATUSES)[number];

export interface RefreshVisualizationResponse {
  status: TrameVisualizationRefreshStatus;
  new_files: boolean;
  total_timesteps: number;
  fields: string[];
}

/**
 * 최신 frame 조회 응답. `status`가 `'error'`면 ready 전용 필드는 모두 null 이고
 * `message`가 non-empty 문자열이다.
 */
export interface VisualizationLatestFrameResponse {
  status: string;
  timestep: number | null;
  total_timesteps: number | null;
  field: string | null;
  fields_available: string[] | null;
  frame_base64: string | null;
  new_files: boolean | null;
  message: string | null;
}

export interface VisualizationCameraState {
  position: [number, number, number];
  focal_point: [number, number, number];
  view_up: [number, number, number];
  parallel_projection: boolean;
  parallel_scale: number;
}

export interface VisualizationViewState {
  field: string;
  timestep: number;
  colormap: string;
  camera: VisualizationCameraState | null;
  scalar_range: [number, number] | null;
  representation: string;
  opacity: number;
  scalar_range_mode: string;
  log_scale: boolean;
  effective_log_scale: boolean;
}

export interface SetVisualizationRepresentationBody {
  representation?: VisualizationRepresentation;
  opacity?: number;
  scalarRangeMode?: VisualizationScalarRangeMode;
  scalarRange?: [number, number];
  logScale?: boolean;
}

export interface SetVisualizationCameraPresetBody {
  preset?: VisualizationCameraPreset;
  resetClippingRange?: boolean;
}

export interface SetVisualizationCameraPresetResponse {
  status: string;
  preset: string;
}

export interface VisualizationTimeStateResponse {
  mode: string;
  current_timestep: number;
  total_timesteps: number;
  field: string | null;
  time_values: number[] | null;
  has_physical_time: boolean;
}

export type VisualizationTimeAction = 'first' | 'previous' | 'next' | 'last' | 'set';

export interface ControlVisualizationTimeBody {
  action?: VisualizationTimeAction;
  stride?: number;
  /** `action: 'set'` 이면 필수. */
  timestep?: number;
}

export interface ControlVisualizationTimeResponse {
  timestep: number;
  total_timesteps: number;
}

export interface CreateVisualizationAnimationResponse {
  total_frames: number;
  fields: string[];
  message: string;
}

export interface VisualizationCompositePanel {
  /** 다른 로컬 visualization UUID. 생략하면 현재 세션을 사용한다. */
  sessionId?: string;
  field: string;
  timestep?: number;
  colormap?: string;
  /** composite panel 에서는 `volume` 을 사용할 수 없다. */
  representation?: Exclude<VisualizationRepresentation, 'volume'>;
}

export interface CreateVisualizationCompositeBody {
  panels: VisualizationCompositePanel[];
  columns?: number;
  width?: number;
  height?: number;
  transparent?: boolean;
}

// ── Visualization export DTOs ────────────────────────────────────────────────

export const VISUALIZATION_EXPORT_TYPES = [
  'screenshot',
  'animation',
  'data',
  'scene',
  'state',
  'extractor',
] as const;
export type VisualizationExportType = (typeof VISUALIZATION_EXPORT_TYPES)[number];

export type VisualizationExportStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface VisualizationExportTimeRange {
  start: number;
  end: number;
}

export interface VisualizationExportTrigger {
  start: number;
  end: number;
  frequency: number;
}

/**
 * export job 생성 body. `type` 만 필수이며 나머지는 export 종류에 따라 선택한다.
 * `timeRange`/`trigger` 는 중첩 object shape 을 유지해야 한다(배열/문자열 금지).
 */
export interface CreateVisualizationExportBody {
  type: VisualizationExportType;
  format?: string;
  width?: number;
  height?: number;
  field?: string;
  colormap?: string;
  cameraPreset?: VisualizationCameraPreset;
  representation?: VisualizationRepresentation;
  opacity?: number;
  scalarRangeMode?: VisualizationScalarRangeMode;
  scalarRange?: [number, number];
  logScale?: boolean;
  transparent?: boolean;
  timestep?: number;
  playMode?: string;
  startTimestep?: number;
  endTimestep?: number;
  stride?: number;
  frameCount?: number;
  durationSeconds?: number;
  frameRate?: number;
  filename?: string;
  filenamePattern?: string;
  timePolicy?: string;
  timeRange?: VisualizationExportTimeRange;
  mode?: string;
  sourceJobId?: string;
  sourceFile?: string;
  dataDirectory?: string;
  kind?: string;
  trigger?: VisualizationExportTrigger;
}

export interface CreateVisualizationExportResponse {
  job_id: string;
  type: string;
  status: VisualizationExportStatus;
  progress: number;
  planned_frames: number | null;
  created_at: string;
}

export interface VisualizationExportFile {
  name: string;
  relative_path: string;
  size_bytes: number;
  media_type: string;
  frame?: number | null;
  timestep?: number | null;
  sha256?: string | null;
}

export interface VisualizationExportJob {
  job_id: string;
  type: string;
  status: VisualizationExportStatus;
  progress: number;
  planned_frames: number | null;
  /** true 면 부분 artifact 만 있는 상태다. */
  partial: boolean;
  files: VisualizationExportFile[];
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
  error: string | null;
}

export interface VisualizationExportLog {
  name: string;
  relative_path: string;
}

export interface VisualizationExportManifest {
  manifest_version: '1';
  job_id: string;
  type: string;
  status: VisualizationExportStatus;
  partial: boolean;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
  /** 생성 시 전달한 공개 request body snapshot. */
  request: Record<string, unknown>;
  files: VisualizationExportFile[];
  logs: VisualizationExportLog[];
  error: string | null;
}

export function isTerminalVisualizationExportStatus(
  status: VisualizationExportStatus | null | undefined,
): boolean {
  return status === 'completed'
    || status === 'failed'
    || status === 'cancelled'
    || status === 'expired';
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
  options: VisualizationRequestOptions = {},
): Promise<CreateVisualizationResponse> {
  return apiRequest<CreateVisualizationResponse>(`/api/v1/results/${encodePathSegment(resultId)}/visualizations`, {
    method: 'POST',
    body: JSON.stringify(body),
    signal: options.signal,
    timeoutMs: options.timeoutMs ?? VISUALIZATION_CREATE_REQUEST_TIMEOUT_MS,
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
  options: VisualizationRequestOptions = {},
): Promise<DeleteVisualizationResponse> {
  return apiRequest<DeleteVisualizationResponse>(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'DELETE',
    signal: options.signal,
    timeoutMs: options.timeoutMs ?? VISUALIZATION_DELETE_REQUEST_TIMEOUT_MS,
  });
}

export function deleteVisualizationKeepalive(visualizationId: string) {
  sendKeepaliveRequest(`/api/v1/visualizations/${encodePathSegment(visualizationId)}`, {
    method: 'DELETE',
  });
}

// ── Trame 세션 제어 ──────────────────────────────────────────────────────────

function visualizationPath(visualizationId: string, suffix: string): string {
  return `/api/v1/visualizations/${encodePathSegment(visualizationId)}${suffix}`;
}

/** 새 출력 파일을 다시 스캔한다. 실행 중 시뮬레이션의 타임스텝 증가를 감지하는 데 사용한다. */
export function refreshVisualization(
  visualizationId: string,
  options: VisualizationRequestOptions = {},
): Promise<RefreshVisualizationResponse> {
  return apiRequest<RefreshVisualizationResponse>(visualizationPath(visualizationId, '/refresh'), {
    method: 'POST',
    signal: options.signal,
    timeoutMs: options.timeoutMs ?? VISUALIZATION_REFRESH_REQUEST_TIMEOUT_MS,
  });
}

/** 최신 frame 을 base64 PNG 로 조회한다. */
export function getVisualizationLatestFrame(
  visualizationId: string,
): Promise<VisualizationLatestFrameResponse> {
  return apiRequest<VisualizationLatestFrameResponse>(visualizationPath(visualizationId, '/latest'));
}

/** 현재 렌더 상태(field/timestep/카메라/scalar range 등)를 조회한다. */
export function getVisualizationViewState(
  visualizationId: string,
): Promise<VisualizationViewState> {
  return apiRequest<VisualizationViewState>(visualizationPath(visualizationId, '/view-state'));
}

/**
 * field 단독 변경. 명시적 null 은 422 라 값이 없으면 빈 body 를 보낸다.
 * PATCH 로도 동일 변경이 가능하며 이 endpoint 는 Trame 세션 전용 경로다.
 */
export function setVisualizationField(
  visualizationId: string,
  field?: string,
): Promise<{ field: string }> {
  return apiRequest<{ field: string }>(visualizationPath(visualizationId, '/field'), {
    method: 'POST',
    body: JSON.stringify(field === undefined ? {} : { field }),
  });
}

/** timestep 단독 변경. 범위를 넘으면 백엔드가 clamp 한다. */
export function setVisualizationTimestep(
  visualizationId: string,
  timestep?: number,
): Promise<{ timestep: number }> {
  return apiRequest<{ timestep: number }>(visualizationPath(visualizationId, '/timestep'), {
    method: 'POST',
    body: JSON.stringify(timestep === undefined ? {} : { timestep }),
  });
}

/** colormap 단독 변경. 지원 외 값은 400 이다. */
export function setVisualizationColormap(
  visualizationId: string,
  colormap?: string,
): Promise<{ colormap: string }> {
  return apiRequest<{ colormap: string }>(visualizationPath(visualizationId, '/colormap'), {
    method: 'POST',
    body: JSON.stringify(colormap === undefined ? {} : { colormap }),
  });
}

/** view 단독 변경. PATCH 의 viewAngle 과 동일한 upstream 동작이다. */
export function setVisualizationView(
  visualizationId: string,
  view?: VisualizationViewAngle,
): Promise<{ view: string }> {
  return apiRequest<{ view: string }>(visualizationPath(visualizationId, '/view'), {
    method: 'POST',
    body: JSON.stringify(view === undefined ? {} : { view }),
  });
}

/** 카메라 preset 이동. `resetClippingRange` 는 PATCH 카메라 제어로 대체할 수 없다. */
export function setVisualizationCameraPreset(
  visualizationId: string,
  body: SetVisualizationCameraPresetBody = {},
): Promise<SetVisualizationCameraPresetResponse> {
  return apiRequest<SetVisualizationCameraPresetResponse>(
    visualizationPath(visualizationId, '/camera-preset'),
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

/** representation/opacity/scalar range 제어. 응답은 view-state 전체 DTO 다. */
export function setVisualizationRepresentation(
  visualizationId: string,
  body: SetVisualizationRepresentationBody = {},
): Promise<VisualizationViewState> {
  return apiRequest<VisualizationViewState>(
    visualizationPath(visualizationId, '/representation'),
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

/** time 상태 조회. 물리 시간은 백엔드가 아직 제공하지 않아 `time_values` 는 null 이다. */
export function getVisualizationTime(
  visualizationId: string,
): Promise<VisualizationTimeStateResponse> {
  return apiRequest<VisualizationTimeStateResponse>(visualizationPath(visualizationId, '/time'));
}

/** first/previous/next/last/set 타임스텝 이동. `set` 이면 timestep 이 필수다. */
export function controlVisualizationTime(
  visualizationId: string,
  body: ControlVisualizationTimeBody = {},
): Promise<ControlVisualizationTimeResponse> {
  if (body.action === 'set' && body.timestep === undefined) {
    return Promise.reject(new Error("controlVisualizationTime requires timestep when action is 'set'."));
  }

  return apiRequest<ControlVisualizationTimeResponse>(
    visualizationPath(visualizationId, '/time/control'),
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

/** 서버 사이드 animation 생성. body 없이 POST 한다. */
export function createVisualizationAnimation(
  visualizationId: string,
): Promise<CreateVisualizationAnimationResponse> {
  return apiRequest<CreateVisualizationAnimationResponse>(
    visualizationPath(visualizationId, '/animation'),
    { method: 'POST' },
  );
}

/**
 * 멀티 패널 비교 PNG 생성. 응답이 바이너리라 `downloadBinary` 대신 POST 를 지원하는
 * 전용 호출을 사용한다.
 */
export function createVisualizationComposite(
  visualizationId: string,
  body: CreateVisualizationCompositeBody,
): Promise<VisualizationScreenshotDownload> {
  return downloadBinary(
    visualizationPath(visualizationId, '/composite'),
    `visualization-${visualizationId}-composite.png`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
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

// ── Visualization exports ────────────────────────────────────────────────────

function exportPath(visualizationId: string, exportJobId: string, suffix = ''): string {
  return visualizationPath(
    visualizationId,
    `/exports/${encodePathSegment(exportJobId)}${suffix}`,
  );
}

/**
 * export job 생성.
 *
 * timeout 뒤 blind retry 를 하지 않는다 — 요청이 도달했다면 이미 원격 리소스를 만들었을 수
 * 있으므로, 호출자는 목록/상태 조회로 확인한 뒤 사용자에게 불확실성을 알려야 한다.
 */
export function createVisualizationExport(
  visualizationId: string,
  body: CreateVisualizationExportBody,
): Promise<CreateVisualizationExportResponse> {
  return apiRequest<CreateVisualizationExportResponse>(
    visualizationPath(visualizationId, '/exports'),
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export function getVisualizationExport(
  visualizationId: string,
  exportJobId: string,
): Promise<VisualizationExportJob> {
  return apiRequest<VisualizationExportJob>(exportPath(visualizationId, exportJobId));
}

/** manifest 는 terminal 상태가 아니어도 조회할 수 있다. */
export function getVisualizationExportManifest(
  visualizationId: string,
  exportJobId: string,
): Promise<VisualizationExportManifest> {
  return apiRequest<VisualizationExportManifest>(
    exportPath(visualizationId, exportJobId, '/manifest'),
  );
}

/** terminal job 에 대한 취소는 상태를 바꾸지 않는 200 no-op 이다. */
export function cancelVisualizationExport(
  visualizationId: string,
  exportJobId: string,
): Promise<VisualizationExportJob> {
  return apiRequest<VisualizationExportJob>(
    exportPath(visualizationId, exportJobId, '/cancel'),
    { method: 'POST' },
  );
}

/** artifact 전체 다운로드. 파일이 여러 개면 zip 이 온다. */
export function downloadVisualizationExport(
  visualizationId: string,
  exportJobId: string,
): Promise<VisualizationScreenshotDownload> {
  return downloadBinary(exportPath(visualizationId, exportJobId, '/download'), exportJobId);
}

/**
 * manifest `files[].relative_path` 로 개별 artifact 를 받는다.
 *
 * relativePath 는 여러 segment 를 포함할 수 있으므로 `/` 를 보존하며 segment 별로 인코딩한다.
 * 전체를 한 번에 인코딩하면 `/` 까지 인코딩되어 경로가 일치하지 않는다.
 */
export function downloadVisualizationExportFile(
  visualizationId: string,
  exportJobId: string,
  relativePath: string,
): Promise<VisualizationScreenshotDownload> {
  const encodedRelativePath = relativePath
    .split('/')
    .filter(Boolean)
    .map(encodePathSegment)
    .join('/');
  const fallbackFilename = relativePath.split('/').filter(Boolean).at(-1) ?? exportJobId;

  return downloadBinary(
    exportPath(visualizationId, exportJobId, `/files/${encodedRelativePath}`),
    fallbackFilename,
  );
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
