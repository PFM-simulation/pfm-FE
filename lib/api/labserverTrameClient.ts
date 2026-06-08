export type ViewerMode = "png" | "interactive";

export type GatewayErrorKind =
  | "user_input"
  | "missing"
  | "schema_bug"
  | "feature_unavailable"
  | "proxy"
  | "server"
  | "network";

export class LabserverApiError extends Error {
  readonly status: number | null;
  readonly kind: GatewayErrorKind;
  readonly detail: unknown;

  constructor(message: string, kind: GatewayErrorKind, status: number | null, detail: unknown) {
    super(message);
    this.name = "LabserverApiError";
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

export interface LabserverTrameClientOptions {
  gatewayBaseUrl?: string;
  viewerBaseUrl?: string;
  fetchImpl?: typeof fetch;
  defaultHeaders?: HeadersInit;
}

export interface CreateVisualizationSessionRequest {
  user_uuid?: string | null;
  simulation_id: string;
  config?: Record<string, unknown>;
}

export interface VisualizationSession {
  session_id: string;
  user_uuid?: string | null;
  simulation_id: string;
  status: string;
  field: string;
  colormap: string;
  timestep: number;
  fields_available: string[];
  total_timesteps: number;
  error?: string | null;
}

export interface ViewState {
  field: string;
  timestep: number;
  colormap: string;
  camera: {
    position: [number, number, number];
    focal_point: [number, number, number];
    view_up: [number, number, number];
    parallel_projection: boolean;
    parallel_scale: number;
  } | null;
  scalar_range: [number, number] | null;
  representation: Representation;
  opacity: number;
  scalar_range_mode: ScalarRangeMode;
  log_scale: boolean;
  effective_log_scale: boolean;
}

export type CameraPreset = "xy" | "front" | "default" | "top" | "xz" | "yz" | "iso";
export type Representation = "surface" | "surface_with_edges" | "wireframe" | "points" | "volume";
export type CompositeRepresentation = Exclude<Representation, "volume">;
export type ScalarRangeMode = "global" | "current_timestep" | "custom";
export type Colormap = "coolwarm" | "viridis" | "jet" | "grayscale" | string;

export interface RepresentationPatch {
  representation?: Representation | null;
  opacity?: number | null;
  scalar_range_mode?: ScalarRangeMode | null;
  scalar_range?: [number, number] | null;
  log_scale?: boolean | null;
}

export interface TimeState {
  mode: "snap_to_timesteps";
  current_timestep: number;
  total_timesteps: number;
  field: string;
  time_values: number[] | null;
  has_physical_time: false;
}

export interface TimeControlRequest {
  action?: "first" | "previous" | "next" | "last" | "set";
  stride?: number;
  timestep?: number;
}

export interface TimeControlResponse {
  timestep: number;
  total_timesteps: number;
}

export interface ScreenshotOptions {
  width?: number;
  height?: number;
  transparent?: boolean;
}

export interface LatestFrameResponse {
  session_id: string;
  status: "ready" | "error" | string;
  timestep?: number;
  total_timesteps?: number;
  field?: string;
  fields_available?: string[];
  frame_base64?: string;
  new_files?: boolean;
  message?: string;
}

export interface CompositePanel {
  session_id?: string;
  field: string;
  timestep?: number;
  colormap?: Colormap;
  representation?: CompositeRepresentation;
}

export interface CompositeRequest {
  panels: CompositePanel[];
  columns?: number;
  width?: number;
  height?: number;
  transparent?: boolean;
}

export type ExportType = "screenshot" | "animation" | "data" | "scene" | "state" | "extractor";
export type ExportStatus = "queued" | "running" | "completed" | "failed" | "cancelled" | "expired";

export interface ExportFile {
  name: string;
  relative_path: string;
  size_bytes: number;
  media_type: string;
  frame?: number | null;
  timestep?: number | null;
  sha256?: string | null;
}

export interface ExportEnvironment {
  renderer?: "vtk-offscreen" | "paraview-egl" | string;
  backend?: "EGL" | string | null;
  paraview_version?: string | null;
  script_hash?: string | null;
  plugins?: string[];
  [key: string]: unknown;
}

export interface ExportJobStatusResponse {
  job_id: string;
  session_id: string;
  type: ExportType;
  status: ExportStatus;
  progress: number;
  planned_frames: number;
  partial: boolean;
  files: ExportFile[];
  environment: ExportEnvironment;
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
  expires_at?: string | null;
  error?: string | null;
}

export type VtkScreenshotExportRequest = {
  type: "screenshot";
  format?: "png";
  width?: number;
  height?: number;
  field?: string;
  colormap?: Colormap;
  camera_preset?: CameraPreset;
  representation?: Representation;
  opacity?: number;
  scalar_range_mode?: ScalarRangeMode;
  scalar_range?: [number, number];
  log_scale?: boolean;
  transparent?: boolean;
  timestep?: number;
  filename?: string;
};

export type VtkAnimationExportRequest = {
  type: "animation";
  format?: "png_sequence" | "ogv";
  play_mode?: "snap_to_timesteps" | "sequence" | "real_time";
  width?: number;
  height?: number;
  field?: string;
  colormap?: Colormap;
  camera_preset?: CameraPreset;
  representation?: Representation;
  opacity?: number;
  scalar_range_mode?: ScalarRangeMode;
  scalar_range?: [number, number];
  log_scale?: boolean;
  transparent?: boolean;
  start_timestep?: number;
  end_timestep?: number;
  stride?: number;
  frame_count?: number;
  duration_seconds?: number;
  frame_rate?: number;
  filename_pattern?: string;
  filename?: string;
};

export type ParaViewDataExportRequest = {
  type: "data";
  format: "csv" | "vtr" | "vtk" | "pvd";
  field?: string;
  time_policy?: "current" | "all" | "range";
  time_range?: { start: number; end: number };
  filename?: string;
};

export type ParaViewSceneExportRequest = {
  type: "scene";
  format: "svg" | "pdf" | "x3d" | "vrml" | "gltf" | "vtkjs";
  field?: string;
  representation?: CompositeRepresentation;
  filename?: string;
};

export type ParaViewStateExportRequest = {
  type: "state";
  mode: "save" | "load";
  format?: "pvsm";
  field?: string;
  filename?: string;
  source_job_id?: string;
  source_file?: string;
  data_directory?: string;
};

export type ParaViewExtractorExportRequest = {
  type: "extractor";
  kind: "image" | "data";
  field?: string;
  trigger?: { start?: number; end?: number; frequency?: number };
  filename_pattern?: string;
};

export type ExportJobRequest =
  | VtkScreenshotExportRequest
  | VtkAnimationExportRequest
  | ParaViewDataExportRequest
  | ParaViewSceneExportRequest
  | ParaViewStateExportRequest
  | ParaViewExtractorExportRequest;

export interface PollExportOptions {
  intervalMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onUpdate?: (job: ExportJobStatusResponse) => void;
}

export interface ViewerModeResolution {
  mode: ViewerMode;
  iframeUrl: string;
  fallbackReason?: LabserverApiError;
}

const DEFAULT_GATEWAY_BASE_URL = "";
const TERMINAL_EXPORT_STATUSES = new Set<ExportStatus>([
  "completed",
  "failed",
  "cancelled",
  "expired",
]);

export class LabserverTrameClient {
  private readonly gatewayBaseUrl: string;
  private readonly viewerBaseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly defaultHeaders?: HeadersInit;

  constructor(options: LabserverTrameClientOptions = {}) {
    this.gatewayBaseUrl = stripTrailingSlash(options.gatewayBaseUrl ?? DEFAULT_GATEWAY_BASE_URL);
    this.viewerBaseUrl = stripTrailingSlash(
      options.viewerBaseUrl ?? options.gatewayBaseUrl ?? DEFAULT_GATEWAY_BASE_URL,
    );
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.defaultHeaders = options.defaultHeaders;
  }

  pngViewerUrl(sessionId: string): string {
    return this.viewerUrl(`/api/v1/trame/viewer/${encodeURIComponent(sessionId)}`);
  }

  interactiveViewerUrl(sessionId: string): string {
    return this.viewerUrl(`/api/v1/trame/viewer/${encodeURIComponent(sessionId)}?mode=trame`);
  }

  screenshotUrl(sessionId: string, options: ScreenshotOptions = {}): string {
    return this.viewerUrl(
      `/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/screenshot${toQuery(options)}`,
    );
  }

  exportDownloadUrl(jobId: string): string {
    return this.url(`/api/v1/trame/api/v1/exports/${encodeURIComponent(jobId)}/download`);
  }

  exportFileUrl(jobId: string, relativePath: string): string {
    return this.url(
      `/api/v1/trame/api/v1/exports/${encodeURIComponent(jobId)}/files/${encodePath(relativePath)}`,
    );
  }

  async resolveViewerMode(sessionId: string): Promise<ViewerModeResolution> {
    try {
      await this.requestText(
        `/api/v1/trame/viewer/${encodeURIComponent(sessionId)}?mode=trame`,
        { method: "GET" },
      );
      return { mode: "interactive", iframeUrl: this.interactiveViewerUrl(sessionId) };
    } catch (error) {
      const apiError = normalizeError(error);
      if (apiError.status === 503 || apiError.status === 502 || apiError.status === 504) {
        return {
          mode: "png",
          iframeUrl: this.pngViewerUrl(sessionId),
          fallbackReason: apiError,
        };
      }
      throw apiError;
    }
  }

  createVisualizationSession(
    request: CreateVisualizationSessionRequest,
  ): Promise<VisualizationSession> {
    return this.requestJson("/api/v1/trame/api/v1/sessions", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  getVisualizationSession(sessionId: string): Promise<VisualizationSession> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}`);
  }

  refreshVisualizationSession(sessionId: string): Promise<VisualizationSession> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/refresh`, {
      method: "POST",
    });
  }

  applyCameraPreset(sessionId: string, preset: CameraPreset): Promise<{ status: "ok"; preset: CameraPreset }> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/camera-preset`, {
      method: "POST",
      body: JSON.stringify({ preset }),
    });
  }

  // FE 확장: lab server는 field/colormap/timestep 직접 변경 endpoint를 제공하지만
  // 원본 키트 SDK에는 래퍼가 없어 여기서 보강한다. view-state로 동기화하는 컨트롤 패널에서 사용.
  setField(sessionId: string, field: string): Promise<{ field: string }> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/field`, {
      method: "POST",
      body: JSON.stringify({ field }),
    });
  }

  setColormap(sessionId: string, colormap: Colormap): Promise<{ colormap: string }> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/colormap`, {
      method: "POST",
      body: JSON.stringify({ colormap }),
    });
  }

  setTimestep(sessionId: string, timestep: number): Promise<{ timestep: number }> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/timestep`, {
      method: "POST",
      body: JSON.stringify({ timestep }),
    });
  }

  applyRepresentation(sessionId: string, patch: RepresentationPatch): Promise<ViewState> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/representation`, {
      method: "POST",
      body: JSON.stringify(patch),
    });
  }

  getViewState(sessionId: string): Promise<ViewState> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/view-state`);
  }

  getTimeState(sessionId: string): Promise<TimeState> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/time`);
  }

  controlTime(sessionId: string, request: TimeControlRequest): Promise<TimeControlResponse> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/time/control`, {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  getScreenshot(sessionId: string, options: ScreenshotOptions = {}): Promise<Blob> {
    return this.requestBlob(
      `/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/screenshot${toQuery(options)}`,
    );
  }

  getLatestFrame(sessionId: string, options: ScreenshotOptions = {}): Promise<LatestFrameResponse> {
    return this.requestJson(
      `/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/latest${toQuery(options)}`,
    );
  }

  createComposite(sessionId: string, request: CompositeRequest): Promise<Blob> {
    return this.requestBlob(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/composite`, {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  createExportJob(sessionId: string, request: ExportJobRequest): Promise<ExportJobStatusResponse> {
    return this.requestJson(`/api/v1/trame/api/v1/sessions/${encodeURIComponent(sessionId)}/exports`, {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  getExportJob(jobId: string): Promise<ExportJobStatusResponse> {
    return this.requestJson(`/api/v1/trame/api/v1/exports/${encodeURIComponent(jobId)}`);
  }

  cancelExportJob(jobId: string): Promise<ExportJobStatusResponse> {
    return this.requestJson(`/api/v1/trame/api/v1/exports/${encodeURIComponent(jobId)}/cancel`, {
      method: "POST",
    });
  }

  getExportManifest(jobId: string): Promise<Record<string, unknown>> {
    return this.requestJson(`/api/v1/trame/api/v1/exports/${encodeURIComponent(jobId)}/manifest`);
  }

  downloadExport(jobId: string): Promise<Blob> {
    return this.requestBlob(`/api/v1/trame/api/v1/exports/${encodeURIComponent(jobId)}/download`);
  }

  downloadExportFile(jobId: string, relativePath: string): Promise<Blob> {
    return this.requestBlob(
      `/api/v1/trame/api/v1/exports/${encodeURIComponent(jobId)}/files/${encodePath(relativePath)}`,
    );
  }

  async pollExportJob(jobId: string, options: PollExportOptions = {}): Promise<ExportJobStatusResponse> {
    const intervalMs = options.intervalMs ?? 1500;
    const timeoutMs = options.timeoutMs ?? 10 * 60 * 1000;
    const startedAt = Date.now();

    while (true) {
      if (options.signal?.aborted) {
        throw new DOMException("Export polling aborted", "AbortError");
      }

      const job = await this.getExportJob(jobId);
      options.onUpdate?.(job);
      if (TERMINAL_EXPORT_STATUSES.has(job.status)) {
        return job;
      }
      if (Date.now() - startedAt > timeoutMs) {
        throw new LabserverApiError("Export polling timed out", "proxy", 504, null);
      }
      await sleep(intervalMs, options.signal);
    }
  }

  classify(error: unknown): LabserverApiError {
    return normalizeError(error);
  }

  private url(path: string): string {
    return `${this.gatewayBaseUrl}${path}`;
  }

  private viewerUrl(path: string): string {
    return `${this.viewerBaseUrl}${path}`;
  }

  private async requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await this.request(path, init);
    return response.json() as Promise<T>;
  }

  private async requestText(path: string, init: RequestInit = {}): Promise<string> {
    const response = await this.request(path, init);
    return response.text();
  }

  private async requestBlob(path: string, init: RequestInit = {}): Promise<Blob> {
    const response = await this.request(path, init);
    return response.blob();
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchImpl(this.url(path), {
        ...init,
        headers: this.headers(init.headers),
      });
    } catch (error) {
      throw new LabserverApiError(
        error instanceof Error ? error.message : "Network request failed",
        "network",
        null,
        error,
      );
    }

    if (!response.ok) {
      throw await toApiError(response);
    }
    return response;
  }

  private headers(headers?: HeadersInit): HeadersInit {
    const merged = new Headers(this.defaultHeaders);
    new Headers(headers).forEach((value, key) => merged.set(key, value));
    if (!merged.has("Content-Type")) {
      merged.set("Content-Type", "application/json");
    }
    return merged;
  }
}

export function isFeatureUnavailable(error: unknown): boolean {
  return normalizeError(error).kind === "feature_unavailable";
}

export function isUserFixableError(error: unknown): boolean {
  return normalizeError(error).kind === "user_input";
}

export function isFrontendSchemaBug(error: unknown): boolean {
  return normalizeError(error).kind === "schema_bug";
}

function classifyStatus(status: number): GatewayErrorKind {
  if (status === 400) return "user_input";
  if (status === 404) return "missing";
  if (status === 422) return "schema_bug";
  if (status === 503) return "feature_unavailable";
  if (status === 502 || status === 504) return "proxy";
  return "server";
}

async function toApiError(response: Response): Promise<LabserverApiError> {
  const contentType = response.headers.get("Content-Type") ?? "";
  const detail = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);
  const message = extractMessage(detail) ?? `${response.status} ${response.statusText}`;
  return new LabserverApiError(message, classifyStatus(response.status), response.status, detail);
}

function normalizeError(error: unknown): LabserverApiError {
  if (error instanceof LabserverApiError) return error;
  if (error instanceof Error) {
    return new LabserverApiError(error.message, "network", null, error);
  }
  return new LabserverApiError("Unknown Labserver error", "network", null, error);
}

function extractMessage(detail: unknown): string | null {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "detail" in detail) {
    const nested = (detail as { detail: unknown }).detail;
    if (typeof nested === "string") return nested;
    return JSON.stringify(nested);
  }
  return null;
}

function toQuery(params: ScreenshotOptions | Record<string, unknown>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      query.set(key, String(value));
    }
  }
  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}

function encodePath(path: string): string {
  return path
    .split("/")
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Sleep aborted", "AbortError"));
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Sleep aborted", "AbortError"));
    };

    timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
