'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  Download,
  Film,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AdminErrorDescription } from '@/components/pages/admin/adminSharedPresenters';
import {
  VISUALIZATION_CAMERA_PRESETS,
  VISUALIZATION_REPRESENTATIONS,
  VISUALIZATION_SCALAR_RANGE_MODES,
  isTerminalVisualizationExportStatus,
  type VisualizationCameraPreset,
  type CreateVisualizationAnimationResponse,
  type VisualizationExportJob,
  type VisualizationExportManifest,
  type VisualizationLatestFrameResponse,
  type VisualizationTimeAction,
  type VisualizationTimeStateResponse,
  type VisualizationViewState,
} from '@/lib/api/visualizations';

export interface VisualizationRepresentationFormValues {
  representation: string;
  opacity: string;
  scalarRangeMode: string;
  scalarRangeMin: string;
  scalarRangeMax: string;
  logScale: '' | 'true' | 'false';
}

export interface VisualizationExportFormValues {
  type: string;
  format: string;
  frameRate: string;
  startTimestep: string;
  endTimestep: string;
  stride: string;
}

export interface VisualizationCompositeFormValues {
  fieldNames: string[];
  columns: string;
  width: string;
  height: string;
  transparent: boolean;
}

interface PendingState<T = never> {
  data?: T;
  error: unknown;
  isError: boolean;
  isPending: boolean;
}

interface ReadState<T> {
  data?: T;
  error: unknown;
  isError: boolean;
  isFetching: boolean;
}

interface AdminVisualizationSessionPanelProps {
  visualizationId: string;
  isControllable: boolean;
  availableFields: string[];
  viewState: ReadState<VisualizationViewState>;
  latestFrame: ReadState<VisualizationLatestFrameResponse>;
  timeState: ReadState<VisualizationTimeStateResponse>;
  exportJobId: string | null;
  exportJob: VisualizationExportJob | null;
  exportStatusErrorMessage: string | null;
  exportManifest: ReadState<VisualizationExportManifest>;
  exportCreate: PendingState;
  exportCreationIsUncertain: boolean;
  animationCreate: PendingState<CreateVisualizationAnimationResponse>;
  compositeDownload: PendingState;
  representationForm: VisualizationRepresentationFormValues;
  exportForm: VisualizationExportFormValues;
  compositeForm: VisualizationCompositeFormValues;
  isSessionActionPending: boolean;
  onRefreshSession: () => void;
  onRefreshViewState: () => void;
  onLoadLatestFrame: () => void;
  onLoadTimeState: () => void;
  onApplyRepresentation: () => void;
  onApplyCameraPreset: (preset: VisualizationCameraPreset, resetClippingRange: boolean) => void;
  onControlTime: (action: VisualizationTimeAction, stride: number | undefined) => void;
  onCreateAnimation: () => void;
  onRepresentationFormChange: (form: VisualizationRepresentationFormValues) => void;
  onExportFormChange: (form: VisualizationExportFormValues) => void;
  onCompositeFormChange: (form: VisualizationCompositeFormValues) => void;
  onDownloadComposite: () => void;
  onCreateExport: () => void;
  onAcknowledgeExportCreation: () => void;
  onRefreshExport: () => void;
  onLoadExportManifest: () => void;
  onCancelExport: () => void;
  onReleaseExport: () => void;
  onDownloadExport: () => void;
  onDownloadExportFile: (relativePath: string) => void;
}

const TIME_ACTIONS: VisualizationTimeAction[] = ['first', 'previous', 'next', 'last'];
const ADMIN_VISUALIZATION_EXPORT_TYPES = ['screenshot', 'animation'] as const;

export function AdminVisualizationSessionPanel({
  visualizationId,
  isControllable,
  availableFields,
  viewState,
  latestFrame,
  timeState,
  exportJobId,
  exportJob,
  exportStatusErrorMessage,
  exportManifest,
  exportCreate,
  exportCreationIsUncertain,
  animationCreate,
  compositeDownload,
  representationForm,
  exportForm,
  compositeForm,
  isSessionActionPending,
  onRefreshSession,
  onRefreshViewState,
  onLoadLatestFrame,
  onLoadTimeState,
  onApplyRepresentation,
  onApplyCameraPreset,
  onControlTime,
  onCreateAnimation,
  onRepresentationFormChange,
  onExportFormChange,
  onCompositeFormChange,
  onDownloadComposite,
  onCreateExport,
  onAcknowledgeExportCreation,
  onRefreshExport,
  onLoadExportManifest,
  onCancelExport,
  onReleaseExport,
  onDownloadExport,
  onDownloadExportFile,
}: AdminVisualizationSessionPanelProps) {
  const [cameraPreset, setCameraPreset] = useState<VisualizationCameraPreset>('iso');
  const [resetClippingRange, setResetClippingRange] = useState(true);
  const [timeStride, setTimeStride] = useState('1');
  const [timeStrideError, setTimeStrideError] = useState<string | null>(null);
  const [isReleaseConfirmationOpen, setIsReleaseConfirmationOpen] = useState(false);
  const controlsDisabled = !isControllable
    || isSessionActionPending
    || viewState.isFetching
    || timeState.isFetching
    || animationCreate.isPending;
  const camera = viewState.data?.camera ?? null;
  const latestFrameSource = latestFrame.data?.frame_base64
    ? `data:image/png;base64,${latestFrame.data.frame_base64}`
    : null;

  useEffect(() => {
    setIsReleaseConfirmationOpen(false);
  }, [exportJobId, visualizationId]);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5" />
            Trame Session Controls
          </CardTitle>
          <CardDescription>
            Server-side render controls and export jobs for visualization {visualizationId}.
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={controlsDisabled}
            onClick={onRefreshSession}
            title="Rescan Lab output files for new timesteps"
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Rescan outputs
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={controlsDisabled}
            aria-busy={viewState.isFetching}
            onClick={onRefreshViewState}
          >
            {viewState.isFetching
              ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
              : <RefreshCw className="mr-2 h-4 w-4" />}
            Read view state
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {!isControllable && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Session is not controllable</AlertTitle>
          </Alert>
        )}
        {viewState.isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>View state read failed</AlertTitle>
            <AdminErrorDescription error={viewState.error} />
          </Alert>
        )}

        {viewState.data && (
          <section aria-label="Current view state" className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><span className="text-muted-foreground">Field</span><p className="font-medium">{viewState.data.field}</p></div>
            <div><span className="text-muted-foreground">Timestep</span><p className="font-medium">{viewState.data.timestep}</p></div>
            <div><span className="text-muted-foreground">Colormap</span><p className="font-medium">{viewState.data.colormap}</p></div>
            <div><span className="text-muted-foreground">Representation</span><p className="font-medium">{viewState.data.representation}</p></div>
            <div><span className="text-muted-foreground">Opacity</span><p className="font-medium">{viewState.data.opacity}</p></div>
            <div>
              <span className="text-muted-foreground">Scalar range</span>
              <p className="font-medium">
                {viewState.data.scalar_range
                  ? `${viewState.data.scalar_range[0]} ~ ${viewState.data.scalar_range[1]} (${viewState.data.scalar_range_mode})`
                  : viewState.data.scalar_range_mode}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Log scale</span>
              <p className="font-medium">
                {String(viewState.data.log_scale)}
                {viewState.data.log_scale !== viewState.data.effective_log_scale
                  && ` (effective ${viewState.data.effective_log_scale})`}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Camera</span>
              <p className="font-medium">
                {camera
                  ? `${camera.parallel_projection ? 'parallel' : 'perspective'} · scale ${camera.parallel_scale}`
                  : '-'}
              </p>
            </div>
          </section>
        )}

        <section aria-label="Latest server frame" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Latest server frame</h3>
              <p className="text-xs text-muted-foreground">
                Reads one current PNG snapshot on demand; this view does not poll in the background.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isControllable || latestFrame.isFetching}
              aria-busy={latestFrame.isFetching}
              onClick={onLoadLatestFrame}
            >
              {latestFrame.isFetching
                ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
                : <RefreshCw className="mr-2 h-4 w-4" />}
              {latestFrame.data ? 'Refresh latest frame' : 'Load latest frame'}
            </Button>
          </div>

          {latestFrame.isError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Latest frame read failed</AlertTitle>
              <AdminErrorDescription error={latestFrame.error} />
            </Alert>
          )}

          {latestFrame.data?.status === 'error' && (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Renderer could not provide a frame</AlertTitle>
              <p>{latestFrame.data.message || 'The renderer returned an error without a message.'}</p>
            </Alert>
          )}

          {latestFrame.data && latestFrame.data.status !== 'error' && (
            <div className="space-y-3 rounded-md border p-3">
              <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div><dt className="text-muted-foreground">Status</dt><dd className="font-medium">{latestFrame.data.status}</dd></div>
                <div><dt className="text-muted-foreground">Field</dt><dd className="font-medium">{latestFrame.data.field ?? '-'}</dd></div>
                <div>
                  <dt className="text-muted-foreground">Timestep</dt>
                  <dd className="font-medium">
                    {latestFrame.data.timestep ?? '-'} / {latestFrame.data.total_timesteps ?? '-'}
                  </dd>
                </div>
                <div><dt className="text-muted-foreground">New files</dt><dd className="font-medium">{latestFrame.data.new_files === null ? '-' : latestFrame.data.new_files ? 'yes' : 'no'}</dd></div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <dt className="text-muted-foreground">Available fields</dt>
                  <dd className="font-medium">{latestFrame.data.fields_available?.join(', ') || '-'}</dd>
                </div>
              </dl>
              {latestFrameSource ? (
                <figure className="overflow-hidden rounded-md border bg-muted/30 p-2">
                  <Image
                    src={latestFrameSource}
                    alt={`Latest ${latestFrame.data.field ?? 'visualization'} frame at timestep ${latestFrame.data.timestep ?? 'unknown'}`}
                    width={1200}
                    height={800}
                    unoptimized
                    className="h-auto w-full object-contain"
                  />
                  <figcaption className="mt-2 text-xs text-muted-foreground">
                    Server-rendered PNG for the selected Trame visualization.
                  </figcaption>
                </figure>
              ) : (
                <p className="text-sm text-muted-foreground">The response did not include a PNG frame.</p>
              )}
            </div>
          )}
        </section>

        <section aria-label="Representation controls" className="space-y-3">
          <h3 className="text-sm font-semibold">Representation</h3>
          <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
            <div className="space-y-2">
              <Label htmlFor="admin-viz-representation">Representation</Label>
              <select
                id="admin-viz-representation"
                disabled={controlsDisabled}
                value={representationForm.representation}
                onChange={(event) => onRepresentationFormChange({
                  ...representationForm,
                  representation: event.target.value,
                })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">unchanged</option>
                {VISUALIZATION_REPRESENTATIONS.map(value => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-viz-opacity">Opacity (0~1)</Label>
              <Input
                id="admin-viz-opacity"
                disabled={controlsDisabled}
                value={representationForm.opacity}
                placeholder="unchanged"
                onChange={(event) => onRepresentationFormChange({
                  ...representationForm,
                  opacity: event.target.value,
                })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-viz-scalar-range-mode">Scalar range mode</Label>
              <select
                id="admin-viz-scalar-range-mode"
                disabled={controlsDisabled}
                value={representationForm.scalarRangeMode}
                onChange={(event) => onRepresentationFormChange({
                  ...representationForm,
                  scalarRangeMode: event.target.value,
                })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">unchanged</option>
                {VISUALIZATION_SCALAR_RANGE_MODES.map(value => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-viz-scalar-range-min">Range min</Label>
              <Input
                id="admin-viz-scalar-range-min"
                disabled={controlsDisabled || representationForm.scalarRangeMode !== 'custom'}
                value={representationForm.scalarRangeMin}
                placeholder="custom only"
                onChange={(event) => onRepresentationFormChange({
                  ...representationForm,
                  scalarRangeMin: event.target.value,
                })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-viz-scalar-range-max">Range max</Label>
              <Input
                id="admin-viz-scalar-range-max"
                disabled={controlsDisabled || representationForm.scalarRangeMode !== 'custom'}
                value={representationForm.scalarRangeMax}
                placeholder="custom only"
                onChange={(event) => onRepresentationFormChange({
                  ...representationForm,
                  scalarRangeMax: event.target.value,
                })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-viz-log-scale">Log scale</Label>
              <select
                id="admin-viz-log-scale"
                disabled={controlsDisabled}
                value={representationForm.logScale}
                onChange={(event) => onRepresentationFormChange({
                  ...representationForm,
                  logScale: event.target.value as VisualizationRepresentationFormValues['logScale'],
                })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">unchanged</option>
                <option value="true">enabled</option>
                <option value="false">disabled</option>
              </select>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={controlsDisabled}
            onClick={onApplyRepresentation}
          >
            Apply representation
          </Button>
        </section>

        <section aria-label="Camera and time controls" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Camera &amp; time</h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={controlsDisabled}
              aria-busy={timeState.isFetching}
              onClick={onLoadTimeState}
            >
              {timeState.isFetching
                ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
                : <RefreshCw className="mr-2 h-4 w-4" />}
              {timeState.data ? 'Refresh time state' : 'Read time state'}
            </Button>
          </div>
          {timeState.isError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Time state read failed</AlertTitle>
              <AdminErrorDescription error={timeState.error} />
            </Alert>
          )}
          {timeState.data && (
            <dl className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
              <div><dt className="text-muted-foreground">Mode</dt><dd className="font-medium">{timeState.data.mode}</dd></div>
              <div><dt className="text-muted-foreground">Current</dt><dd className="font-medium">{timeState.data.current_timestep}</dd></div>
              <div><dt className="text-muted-foreground">Total</dt><dd className="font-medium">{timeState.data.total_timesteps}</dd></div>
              <div><dt className="text-muted-foreground">Field</dt><dd className="font-medium">{timeState.data.field}</dd></div>
              <div>
                <dt className="text-muted-foreground">Physical time</dt>
                <dd className="font-medium">
                  {timeState.data.has_physical_time
                    ? `${timeState.data.time_values?.length ?? 0} values`
                    : 'not available'}
                </dd>
              </div>
            </dl>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="admin-viz-camera-preset">Camera preset</Label>
              <select
                id="admin-viz-camera-preset"
                disabled={controlsDisabled}
                value={cameraPreset}
                onChange={(event) => setCameraPreset(event.target.value as VisualizationCameraPreset)}
                className="flex h-10 rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {VISUALIZATION_CAMERA_PRESETS.map(preset => (
                  <option key={preset} value={preset}>{preset}</option>
                ))}
              </select>
            </div>
            <label className="flex min-h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4"
                disabled={controlsDisabled}
                checked={resetClippingRange}
                onChange={(event) => setResetClippingRange(event.target.checked)}
              />
              Reset clipping range
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={controlsDisabled}
              onClick={() => onApplyCameraPreset(cameraPreset, resetClippingRange)}
            >
              Apply preset
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="admin-viz-time-stride">Stride</Label>
              <Input
                id="admin-viz-time-stride"
                className="w-24"
                disabled={controlsDisabled}
                value={timeStride}
                aria-invalid={timeStrideError ? true : undefined}
                aria-describedby={timeStrideError ? 'admin-viz-time-stride-error' : undefined}
                onChange={(event) => {
                  setTimeStride(event.target.value);
                  setTimeStrideError(null);
                }}
              />
              {timeStrideError && (
                <p id="admin-viz-time-stride-error" role="alert" className="text-xs text-destructive">
                  {timeStrideError}
                </p>
              )}
            </div>
            {TIME_ACTIONS.map(action => (
              <Button
                key={action}
                type="button"
                variant="outline"
                size="sm"
                disabled={controlsDisabled}
                onClick={() => {
                  const trimmedStride = timeStride.trim();
                  const parsedStride = trimmedStride ? Number(trimmedStride) : undefined;
                  if (
                    parsedStride !== undefined
                    && (!Number.isInteger(parsedStride) || parsedStride <= 0)
                  ) {
                    setTimeStrideError('Stride must be a positive integer or left blank.');
                    return;
                  }
                  setTimeStrideError(null);
                  onControlTime(action, parsedStride);
                }}
              >
                {action}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={controlsDisabled || animationCreate.isPending}
              aria-busy={animationCreate.isPending}
              onClick={onCreateAnimation}
            >
              {animationCreate.isPending
                ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
                : <Film className="mr-2 h-4 w-4" />}
              Create animation
            </Button>
          </div>
          {animationCreate.isError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Animation creation failed</AlertTitle>
              <AdminErrorDescription error={animationCreate.error} />
            </Alert>
          )}
          {animationCreate.data && (
            <div className="rounded-md border p-3 text-sm" role="status">
              <p className="font-medium">{animationCreate.data.message}</p>
              <p className="text-muted-foreground">
                {animationCreate.data.total_frames} frames · fields {animationCreate.data.fields.join(', ') || '-'}
              </p>
            </div>
          )}
        </section>

        <section aria-label="Composite PNG download" className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold">Field comparison PNG</h3>
            <p className="text-xs text-muted-foreground">
              Select fields from this Trame session and download one server-composed image.
            </p>
          </div>
          {compositeDownload.isError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Composite download failed</AlertTitle>
              <AdminErrorDescription error={compositeDownload.error} />
            </Alert>
          )}
          <fieldset className="space-y-2 rounded-md border p-3" disabled={controlsDisabled}>
            <legend className="px-1 text-sm font-medium">Fields</legend>
            {availableFields.length > 0 ? (
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {availableFields.map((field, index) => {
                  const checkboxId = `admin-viz-composite-field-${index}`;
                  const checked = compositeForm.fieldNames.includes(field);
                  return (
                    <label key={checkboxId} htmlFor={checkboxId} className="flex items-center gap-2 text-sm">
                      <input
                        id={checkboxId}
                        type="checkbox"
                        className="h-4 w-4"
                        checked={checked}
                        onChange={(event) => onCompositeFormChange({
                          ...compositeForm,
                          fieldNames: event.target.checked
                            ? [...compositeForm.fieldNames, field]
                            : compositeForm.fieldNames.filter(value => value !== field),
                        })}
                      />
                      {field}
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No server fields are available for this visualization.
              </p>
            )}
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="admin-viz-composite-columns">Columns</Label>
              <Input
                id="admin-viz-composite-columns"
                inputMode="numeric"
                disabled={controlsDisabled}
                value={compositeForm.columns}
                placeholder="server default"
                onChange={(event) => onCompositeFormChange({ ...compositeForm, columns: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-viz-composite-width">Width</Label>
              <Input
                id="admin-viz-composite-width"
                inputMode="numeric"
                disabled={controlsDisabled}
                value={compositeForm.width}
                placeholder="server default"
                onChange={(event) => onCompositeFormChange({ ...compositeForm, width: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-viz-composite-height">Height</Label>
              <Input
                id="admin-viz-composite-height"
                inputMode="numeric"
                disabled={controlsDisabled}
                value={compositeForm.height}
                placeholder="server default"
                onChange={(event) => onCompositeFormChange({ ...compositeForm, height: event.target.value })}
              />
            </div>
            <label className="flex min-h-10 items-center gap-2 self-end text-sm">
              <input
                type="checkbox"
                className="h-4 w-4"
                disabled={controlsDisabled}
                checked={compositeForm.transparent}
                onChange={(event) => onCompositeFormChange({
                  ...compositeForm,
                  transparent: event.target.checked,
                })}
              />
              Transparent background
            </label>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={controlsDisabled || compositeForm.fieldNames.length === 0 || compositeDownload.isPending}
            aria-busy={compositeDownload.isPending}
            onClick={onDownloadComposite}
          >
            {compositeDownload.isPending
              ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
              : <Download className="mr-2 h-4 w-4" />}
            Download composite PNG
          </Button>
        </section>

        <section aria-label="Export jobs" className="space-y-3">
          <h3 className="text-sm font-semibold">Server-side export</h3>
          {exportCreate.isError && !exportCreationIsUncertain && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Export request failed</AlertTitle>
              <AdminErrorDescription error={exportCreate.error} />
            </Alert>
          )}
          {exportCreationIsUncertain && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Export creation outcome is uncertain</AlertTitle>
              <p className="text-sm">
                The request timed out or lost its response, so the server may already have created a job.
                Verify the backend state before allowing another request to avoid a duplicate export.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={onAcknowledgeExportCreation}
              >
                I verified the backend state
              </Button>
            </Alert>
          )}
          <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
            <div className="space-y-2">
              <Label htmlFor="admin-viz-export-type">Type</Label>
              <select
                id="admin-viz-export-type"
                disabled={controlsDisabled}
                value={exportForm.type}
                onChange={(event) => onExportFormChange({
                  ...exportForm,
                  type: event.target.value,
                  format: '',
                  frameRate: '',
                  startTimestep: '',
                  endTimestep: '',
                  stride: '',
                })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {ADMIN_VISUALIZATION_EXPORT_TYPES.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-viz-export-format">Format</Label>
              <Input
                id="admin-viz-export-format"
                disabled={controlsDisabled}
                value={exportForm.format}
                placeholder="default"
                onChange={(event) => onExportFormChange({ ...exportForm, format: event.target.value })}
              />
            </div>
            {exportForm.type === 'animation' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="admin-viz-export-frame-rate">Frame rate</Label>
                  <Input
                    id="admin-viz-export-frame-rate"
                    disabled={controlsDisabled}
                    value={exportForm.frameRate}
                    placeholder="default"
                    onChange={(event) => onExportFormChange({ ...exportForm, frameRate: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-viz-export-start">Start timestep</Label>
                  <Input
                    id="admin-viz-export-start"
                    disabled={controlsDisabled}
                    value={exportForm.startTimestep}
                    placeholder="default"
                    onChange={(event) => onExportFormChange({ ...exportForm, startTimestep: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-viz-export-end">End timestep</Label>
                  <Input
                    id="admin-viz-export-end"
                    disabled={controlsDisabled}
                    value={exportForm.endTimestep}
                    placeholder="default"
                    onChange={(event) => onExportFormChange({ ...exportForm, endTimestep: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-viz-export-stride">Stride</Label>
                  <Input
                    id="admin-viz-export-stride"
                    disabled={controlsDisabled}
                    value={exportForm.stride}
                    placeholder="default"
                    onChange={(event) => onExportFormChange({ ...exportForm, stride: event.target.value })}
                  />
                </div>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={
                controlsDisabled
                || exportCreate.isPending
                || exportCreationIsUncertain
                || !!exportJobId
              }
              aria-busy={exportCreate.isPending}
              onClick={onCreateExport}
            >
              {exportCreate.isPending
                ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
                : null}
              Create export job
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={
                !exportJobId
                || isSessionActionPending
                || exportCreate.isPending
                || exportManifest.isFetching
              }
              onClick={onRefreshExport}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh job
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={
                !exportJobId
                || isTerminalVisualizationExportStatus(exportJob?.status)
                || isSessionActionPending
                || exportCreate.isPending
                || exportManifest.isFetching
              }
              onClick={onCancelExport}
            >
              Cancel job
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={
                !exportJobId
                || exportManifest.isFetching
                || isSessionActionPending
                || exportCreate.isPending
              }
              aria-busy={exportManifest.isFetching}
              onClick={onLoadExportManifest}
            >
              {exportManifest.isFetching
                ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
                : <RefreshCw className="mr-2 h-4 w-4" />}
              {exportManifest.data ? 'Refresh manifest' : 'Read manifest'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={
                !exportJobId
                || !isTerminalVisualizationExportStatus(exportJob?.status)
                || !exportManifest.data
                || isSessionActionPending
                || exportCreate.isPending
                || exportManifest.isFetching
              }
              title={exportManifest.data
                ? 'Release this terminal Job reference'
                : 'Read the manifest before releasing this Job reference'}
              onClick={() => setIsReleaseConfirmationOpen(true)}
            >
              Release tracked job
            </Button>
          </div>

          {exportJobId && (
            <p className="text-xs text-muted-foreground">
              This panel keeps one export job addressable per visualization. Finish inspecting or downloading it,
              then release a terminal job before creating another export.
            </p>
          )}

          {isReleaseConfirmationOpen && exportJobId && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Release the only saved export Job ID?</AlertTitle>
              <p className="text-sm">
                The backend has no export list endpoint. After release, this panel cannot recover Job {exportJobId}.
                Download any required artifacts and save the ID elsewhere before continuing.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsReleaseConfirmationOpen(false)}
                >
                  Keep tracking
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={
                    isSessionActionPending
                    || exportCreate.isPending
                    || exportManifest.isFetching
                  }
                  onClick={() => {
                    setIsReleaseConfirmationOpen(false);
                    onReleaseExport();
                  }}
                >
                  Release and forget ID
                </Button>
              </div>
            </Alert>
          )}

          {exportManifest.isError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Export manifest read failed</AlertTitle>
              <AdminErrorDescription error={exportManifest.error} />
            </Alert>
          )}

          {exportStatusErrorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Export status read failed</AlertTitle>
              <p>{exportStatusErrorMessage}</p>
            </Alert>
          )}

          {exportJobId && !exportJob && (
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium">Export job {exportJobId}</p>
              <p className="text-muted-foreground">
                The job was created. Refresh its status or read its manifest to continue.
              </p>
            </div>
          )}

          {exportJob && (
            <div className="space-y-2 rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{exportJob.type}</Badge>
                <Badge variant={exportJob.status === 'completed' ? 'default' : 'secondary'}>
                  {exportJob.status}
                </Badge>
                <span className="text-muted-foreground">
                  progress {Math.round(exportJob.progress * 100)}%
                  {` · ${exportJob.planned_frames} frames planned`}
                </span>
                {exportJob.partial && <Badge variant="secondary">partial</Badge>}
              </div>
              {exportJob.error && <p className="text-destructive">{exportJob.error}</p>}
              {!exportManifest.data && (
                <p className="text-muted-foreground">
                  Read the manifest to inspect its request, logs, and canonical artifact paths before downloading.
                </p>
              )}
            </div>
          )}

          {exportManifest.data && (
            <section aria-label="Export manifest details" className="space-y-3 rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">Manifest v{exportManifest.data.manifest_version}</span>
                <Badge variant={exportManifest.data.status === 'completed' ? 'default' : 'secondary'}>
                  {exportManifest.data.status}
                </Badge>
                {exportManifest.data.partial && <Badge variant="secondary">partial</Badge>}
                <span className="text-muted-foreground">
                  expires {exportManifest.data.expires_at}
                </span>
              </div>
              {exportManifest.data.error && (
                <p className="text-destructive" role="alert">{exportManifest.data.error}</p>
              )}

              <div className="space-y-1">
                <h4 className="font-medium">Request snapshot</h4>
                <pre className="max-h-56 overflow-auto rounded bg-muted p-2 text-xs">
                  {JSON.stringify(exportManifest.data.request, null, 2)}
                </pre>
              </div>

              <div className="space-y-1">
                <h4 className="font-medium">Artifacts</h4>
                {exportManifest.data.files.length > 0 ? (
                  <ul className="space-y-1">
                    {exportManifest.data.files.map(file => (
                      <li key={file.relative_path} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0 break-all">
                          {file.relative_path} · {file.media_type} · {file.size_bytes} bytes
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={
                            isSessionActionPending
                            || exportCreate.isPending
                            || exportManifest.isFetching
                          }
                          aria-label={`Download ${file.name}`}
                          onClick={() => onDownloadExportFile(file.relative_path)}
                        >
                          <Download className="mr-1 h-3.5 w-3.5" />
                          Download
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No artifacts are listed.</p>
                )}
              </div>

              <div className="space-y-1">
                <h4 className="font-medium">Logs</h4>
                {exportManifest.data.logs.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5">
                    {exportManifest.data.logs.map(log => (
                      <li key={log.relative_path} className="break-all">
                        {log.name}: {log.relative_path}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No logs are listed.</p>
                )}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={
                  exportManifest.data.files.length === 0
                  || isSessionActionPending
                  || exportCreate.isPending
                  || exportManifest.isFetching
                }
                onClick={onDownloadExport}
              >
                <Download className="mr-2 h-4 w-4" />
                Download all artifacts
              </Button>
            </section>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
