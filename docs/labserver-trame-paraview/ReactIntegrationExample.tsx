import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import {
  CompositeRepresentation,
  ExportJobRequest,
  ExportJobStatusResponse,
  LabserverApiError,
  LabserverTrameClient,
  Representation,
  ScalarRangeMode,
  ViewState,
  ViewerMode,
} from "./labserver-trame-client";

interface Props {
  gatewayBaseUrl: string;
  userUuid?: string;
  simulationId: string;
  initialSessionId?: string | null;
}

const REPRESENTATIONS: Representation[] = [
  "surface",
  "surface_with_edges",
  "wireframe",
  "points",
  "volume",
];
const COMPOSITE_REPRESENTATIONS: CompositeRepresentation[] = [
  "surface",
  "surface_with_edges",
  "wireframe",
  "points",
];
const SCALAR_RANGE_MODES: ScalarRangeMode[] = ["global", "current_timestep", "custom"];

export function LabserverTrameWorkspace({
  gatewayBaseUrl,
  userUuid,
  simulationId,
  initialSessionId,
}: Props) {
  const client = useMemo(() => new LabserverTrameClient({ gatewayBaseUrl }), [gatewayBaseUrl]);

  const [sessionId, setSessionId] = useState<string | null>(initialSessionId ?? null);
  const [viewerMode, setViewerMode] = useState<ViewerMode>("png");
  const [viewerUrl, setViewerUrl] = useState<string | null>(
    initialSessionId ? client.pngViewerUrl(initialSessionId) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [viewState, setViewState] = useState<ViewState | null>(null);
  const [jobs, setJobs] = useState<ExportJobStatusResponse[]>([]);
  const [compositeUrl, setCompositeUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshViewState = useCallback(
    async (id = sessionId) => {
      if (!id) return;
      try {
        setViewState(await client.getViewState(id));
      } catch (error) {
        setNotice(messageForError(client.classify(error)));
      }
    },
    [client, sessionId],
  );

  useEffect(() => {
    if (!sessionId) return;
    void refreshViewState(sessionId);
  }, [refreshViewState, sessionId]);

  async function ensureSession(): Promise<string> {
    if (sessionId) return sessionId;
    setBusy(true);
    try {
      const created = await client.createVisualizationSession({
        user_uuid: userUuid,
        simulation_id: simulationId,
        config: {},
      });
      setSessionId(created.session_id);
      setViewerUrl(client.pngViewerUrl(created.session_id));
      setViewerMode("png");
      return created.session_id;
    } catch (error) {
      const apiError = client.classify(error);
      setNotice(messageForError(apiError));
      throw apiError;
    } finally {
      setBusy(false);
    }
  }

  async function openViewer(mode: ViewerMode) {
    const id = await ensureSession();
    if (mode === "png") {
      setViewerMode("png");
      setViewerUrl(client.pngViewerUrl(id));
      setNotice(null);
      return;
    }

    const resolved = await client.resolveViewerMode(id);
    setViewerMode(resolved.mode);
    setViewerUrl(resolved.iframeUrl);
    setNotice(resolved.fallbackReason ? "Interactive runtime unavailable. PNG viewer is open." : null);
  }

  async function updateRepresentation(patch: Partial<ViewState>) {
    const id = await ensureSession();
    try {
      const next = await client.applyRepresentation(id, {
        representation: patch.representation,
        opacity: patch.opacity,
        scalar_range_mode: patch.scalar_range_mode,
        scalar_range: patch.scalar_range ?? undefined,
        log_scale: patch.log_scale,
      });
      setViewState(next);
      setNotice(
        next.log_scale && !next.effective_log_scale
          ? "Log scale is requested but cannot be applied to the current range."
          : null,
      );
    } catch (error) {
      setNotice(messageForError(client.classify(error)));
    }
  }

  async function moveTime(action: "first" | "previous" | "next" | "last" | "set", timestep?: number) {
    const id = await ensureSession();
    try {
      await client.controlTime(id, { action, timestep });
      await refreshViewState(id);
      setViewerUrl(client.pngViewerUrl(id));
    } catch (error) {
      setNotice(messageForError(client.classify(error)));
    }
  }

  async function submitExport(request: ExportJobRequest) {
    const id = await ensureSession();
    try {
      const created = await client.createExportJob(id, request);
      setJobs((current) => [created, ...current]);
      void client.pollExportJob(created.job_id, {
        onUpdate: (updated) =>
          setJobs((current) =>
            current.map((job) => (job.job_id === updated.job_id ? updated : job)),
          ),
      });
    } catch (error) {
      setNotice(messageForError(client.classify(error)));
    }
  }

  async function cancelJob(jobId: string) {
    try {
      const updated = await client.cancelExportJob(jobId);
      setJobs((current) => current.map((job) => (job.job_id === jobId ? updated : job)));
    } catch (error) {
      setNotice(messageForError(client.classify(error)));
    }
  }

  async function createComposite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = await ensureSession();
    const form = new FormData(event.currentTarget);
    try {
      const blob = await client.createComposite(id, {
        panels: [
          {
            field: String(form.get("field") || viewState?.field || "iP1"),
            timestep: Number(form.get("timestep") || viewState?.timestep || 0),
            colormap: String(form.get("colormap") || viewState?.colormap || "coolwarm"),
            representation: String(form.get("representation") || "surface") as CompositeRepresentation,
          },
        ],
        columns: Number(form.get("columns") || 1),
        width: Number(form.get("width") || 1200),
        height: Number(form.get("height") || 800),
        transparent: form.get("transparent") === "on",
      });
      setCompositeUrl(URL.createObjectURL(blob));
    } catch (error) {
      setNotice(messageForError(client.classify(error)));
    }
  }

  return (
    <main className="labserver-trame-workspace">
      {notice && <div role="status">{notice}</div>}

      <section aria-label="Viewer">
        <div role="tablist" aria-label="Viewer mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewerMode === "png"}
            onClick={() => void openViewer("png")}
          >
            PNG
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewerMode === "interactive"}
            onClick={() => void openViewer("interactive")}
            disabled={busy}
          >
            Interactive
          </button>
        </div>

        {viewerUrl ? <iframe title="Simulation viewer" src={viewerUrl} /> : null}
      </section>

      <section aria-label="Visualization controls">
        <label>
          Representation
          <select
            value={viewState?.representation ?? "surface"}
            onChange={(event) => void updateRepresentation({ representation: event.target.value as Representation })}
          >
            {REPRESENTATIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label>
          Opacity
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={viewState?.opacity ?? 1}
            onChange={(event) => void updateRepresentation({ opacity: Number(event.target.value) })}
          />
        </label>

        <label>
          Scalar range
          <select
            value={viewState?.scalar_range_mode ?? "global"}
            onChange={(event) =>
              void updateRepresentation({ scalar_range_mode: event.target.value as ScalarRangeMode })
            }
          >
            {SCALAR_RANGE_MODES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label>
          Log scale
          <input
            type="checkbox"
            checked={viewState?.log_scale ?? false}
            onChange={(event) => void updateRepresentation({ log_scale: event.target.checked })}
          />
        </label>

        <div aria-label="Time controls">
          {(["first", "previous", "next", "last"] as const).map((action) => (
            <button key={action} type="button" onClick={() => void moveTime(action)}>
              {action}
            </button>
          ))}
          <button type="button" onClick={() => void moveTime("set", 0)}>
            set 0
          </button>
        </div>
      </section>

      <section aria-label="Export jobs">
        <div>
          <button
            type="button"
            onClick={() => void submitExport({ type: "screenshot", format: "png", transparent: false })}
          >
            Export PNG
          </button>
          <button
            type="button"
            onClick={() => void submitExport({ type: "animation", format: "ogv", play_mode: "sequence", frame_count: 24 })}
          >
            Export OGV
          </button>
          <button type="button" onClick={() => void submitExport({ type: "data", format: "csv" })}>
            Export CSV
          </button>
          <button type="button" onClick={() => void submitExport({ type: "scene", format: "vtkjs" })}>
            Export VTKJS
          </button>
        </div>

        <ul>
          {jobs.map((job) => (
            <li key={job.job_id}>
              <span>
                {job.type} {job.status} {Math.round(job.progress * 100)}%
              </span>
              {job.environment?.renderer && <span> {job.environment.renderer}</span>}
              {job.status === "completed" && <a href={client.exportDownloadUrl(job.job_id)}>Download</a>}
              {job.status === "queued" || job.status === "running" ? (
                <button type="button" onClick={() => void cancelJob(job.job_id)}>
                  Cancel
                </button>
              ) : null}
              {job.error && <span>{job.error}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Composite image">
        <form onSubmit={(event) => void createComposite(event)}>
          <input name="field" placeholder="field" defaultValue={viewState?.field} />
          <input name="timestep" type="number" defaultValue={viewState?.timestep ?? 0} />
          <input name="colormap" defaultValue={viewState?.colormap ?? "coolwarm"} />
          <select name="representation" defaultValue="surface">
            {COMPOSITE_REPRESENTATIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <input name="columns" type="number" min="1" defaultValue="1" />
          <input name="width" type="number" min="1" defaultValue="1200" />
          <input name="height" type="number" min="1" defaultValue="800" />
          <label>
            Transparent
            <input name="transparent" type="checkbox" />
          </label>
          <button type="submit">Create</button>
        </form>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {compositeUrl && <img src={compositeUrl} alt="Composite result" />}
      </section>
    </main>
  );
}

function messageForError(error: LabserverApiError): string {
  if (error.kind === "feature_unavailable") return "Requested runtime is unavailable.";
  if (error.kind === "user_input") return error.message;
  if (error.kind === "missing") return "The session or job is no longer available.";
  if (error.kind === "schema_bug") return "The frontend request does not match the Labserver API contract.";
  if (error.kind === "proxy") return "Gateway or trame proxy is temporarily unavailable.";
  return error.message;
}
