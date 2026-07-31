'use client';

import { useState } from 'react';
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
  VISUALIZATION_EXPORT_TYPES,
  VISUALIZATION_REPRESENTATIONS,
  VISUALIZATION_SCALAR_RANGE_MODES,
  isTerminalVisualizationExportStatus,
  type VisualizationCameraPreset,
  type VisualizationExportJob,
  type VisualizationTimeAction,
  type VisualizationViewState,
} from '@/lib/api/visualizations';

export interface VisualizationRepresentationFormValues {
  representation: string;
  opacity: string;
  scalarRangeMode: string;
  scalarRangeMin: string;
  scalarRangeMax: string;
  logScale: boolean;
}

export interface VisualizationExportFormValues {
  type: string;
  format: string;
  frameRate: string;
  startTimestep: string;
  endTimestep: string;
  stride: string;
}

interface PendingState {
  error: unknown;
  isError: boolean;
  isPending: boolean;
}

interface AdminVisualizationSessionPanelProps {
  visualizationId: string;
  isControllable: boolean;
  viewState: {
    data?: VisualizationViewState;
    error: unknown;
    isError: boolean;
    isFetching: boolean;
  };
  exportJob: VisualizationExportJob | null;
  exportCreate: PendingState;
  representationForm: VisualizationRepresentationFormValues;
  exportForm: VisualizationExportFormValues;
  isSessionActionPending: boolean;
  onRefreshSession: () => void;
  onRefreshViewState: () => void;
  onApplyRepresentation: () => void;
  onApplyCameraPreset: (preset: VisualizationCameraPreset, resetClippingRange: boolean) => void;
  onControlTime: (action: VisualizationTimeAction, stride: number | undefined) => void;
  onCreateAnimation: () => void;
  onRepresentationFormChange: (form: VisualizationRepresentationFormValues) => void;
  onExportFormChange: (form: VisualizationExportFormValues) => void;
  onCreateExport: () => void;
  onRefreshExport: () => void;
  onCancelExport: () => void;
  onDownloadExport: () => void;
  onDownloadExportFile: (relativePath: string) => void;
}

const TIME_ACTIONS: VisualizationTimeAction[] = ['first', 'previous', 'next', 'last'];

export function AdminVisualizationSessionPanel({
  visualizationId,
  isControllable,
  viewState,
  exportJob,
  exportCreate,
  representationForm,
  exportForm,
  isSessionActionPending,
  onRefreshSession,
  onRefreshViewState,
  onApplyRepresentation,
  onApplyCameraPreset,
  onControlTime,
  onCreateAnimation,
  onRepresentationFormChange,
  onExportFormChange,
  onCreateExport,
  onRefreshExport,
  onCancelExport,
  onDownloadExport,
  onDownloadExportFile,
}: AdminVisualizationSessionPanelProps) {
  const [cameraPreset, setCameraPreset] = useState<VisualizationCameraPreset>('iso');
  const [resetClippingRange, setResetClippingRange] = useState(true);
  const [timeStride, setTimeStride] = useState('1');
  const controlsDisabled = !isControllable || isSessionActionPending;
  const camera = viewState.data?.camera ?? null;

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
            disabled={!isControllable || viewState.isFetching}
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
            <div className="flex items-end gap-2">
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  disabled={controlsDisabled}
                  checked={representationForm.logScale}
                  onChange={(event) => onRepresentationFormChange({
                    ...representationForm,
                    logScale: event.target.checked,
                  })}
                />
                Log scale
              </label>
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
          <h3 className="text-sm font-semibold">Camera &amp; time</h3>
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
                onChange={(event) => setTimeStride(event.target.value)}
              />
            </div>
            {TIME_ACTIONS.map(action => (
              <Button
                key={action}
                type="button"
                variant="outline"
                size="sm"
                disabled={controlsDisabled}
                onClick={() => {
                  const parsedStride = Number.parseInt(timeStride, 10);
                  onControlTime(action, Number.isFinite(parsedStride) ? parsedStride : undefined);
                }}
              >
                {action}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={controlsDisabled}
              onClick={onCreateAnimation}
            >
              <Film className="mr-2 h-4 w-4" />
              Create animation
            </Button>
          </div>
        </section>

        <section aria-label="Export jobs" className="space-y-3">
          <h3 className="text-sm font-semibold">Server-side export</h3>
          {exportCreate.isError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Export request failed</AlertTitle>
              <AdminErrorDescription error={exportCreate.error} />
            </Alert>
          )}
          <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
            <div className="space-y-2">
              <Label htmlFor="admin-viz-export-type">Type</Label>
              <select
                id="admin-viz-export-type"
                disabled={controlsDisabled}
                value={exportForm.type}
                onChange={(event) => onExportFormChange({ ...exportForm, type: event.target.value })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {VISUALIZATION_EXPORT_TYPES.map(type => (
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
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={controlsDisabled || exportCreate.isPending}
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
              disabled={!exportJob || isSessionActionPending}
              onClick={onRefreshExport}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh job
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!exportJob || isTerminalVisualizationExportStatus(exportJob.status) || isSessionActionPending}
              onClick={onCancelExport}
            >
              Cancel job
            </Button>
          </div>

          {exportJob && (
            <div className="space-y-2 rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{exportJob.type}</Badge>
                <Badge variant={exportJob.status === 'completed' ? 'default' : 'secondary'}>
                  {exportJob.status}
                </Badge>
                <span className="text-muted-foreground">
                  progress {Math.round(exportJob.progress * 100)}%
                  {exportJob.planned_frames !== null && ` · ${exportJob.planned_frames} frames planned`}
                </span>
                {exportJob.partial && <Badge variant="secondary">partial</Badge>}
              </div>
              {exportJob.error && <p className="text-destructive">{exportJob.error}</p>}
              {exportJob.files.length > 0 && (
                <ul className="space-y-1">
                  {exportJob.files.map(file => (
                    <li key={file.relative_path} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-all">{file.relative_path}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onDownloadExportFile(file.relative_path)}
                      >
                        <Download className="mr-1 h-3.5 w-3.5" />
                        Download
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exportJob.files.length === 0}
                onClick={onDownloadExport}
              >
                <Download className="mr-2 h-4 w-4" />
                Download all
              </Button>
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
