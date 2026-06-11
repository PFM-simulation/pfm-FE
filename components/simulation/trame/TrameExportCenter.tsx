'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Download, XCircle, AlertCircle, FileDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { getLabserverClient } from '@/lib/api/labserver';
import { describeLabserverError, type LabserverErrorPresentation } from '@/lib/api/labserverErrors';
import type {
  ExportJobRequest,
  ExportJobStatusResponse,
  ExportStatus,
  ExportType,
} from '@/lib/api/labserverTrameClient';

const EXPORT_TYPES: { value: ExportType; label: string; paraview: boolean }[] = [
  { value: 'screenshot', label: 'Screenshot (PNG)', paraview: false },
  { value: 'animation', label: 'Animation (PNG seq / OGV)', paraview: false },
  { value: 'data', label: 'Data (csv/vtr/vtk/pvd)', paraview: true },
  { value: 'scene', label: 'Scene (svg/pdf/x3d/vrml/gltf/vtkjs)', paraview: true },
  { value: 'state', label: 'State (pvsm)', paraview: true },
  { value: 'extractor', label: 'Extractor (image/data)', paraview: true },
];

const STATUS_TONE: Record<ExportStatus, string> = {
  queued: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  running: 'bg-blue-500/15 text-blue-700 dark:text-blue-400',
  completed: 'bg-green-500/15 text-green-700 dark:text-green-400',
  failed: 'bg-red-500/15 text-red-700 dark:text-red-400',
  cancelled: 'bg-muted text-muted-foreground',
  expired: 'bg-muted text-muted-foreground',
};

interface TrameExportCenterProps {
  sessionId: string;
  className?: string;
}

interface FormState {
  // common / screenshot
  filename: string;
  transparent: boolean;
  // animation
  animationFormat: 'png_sequence' | 'ogv';
  playMode: 'snap_to_timesteps' | 'sequence' | 'real_time';
  frameCount: string;
  durationSeconds: string;
  frameRate: string;
  // data
  dataFormat: 'csv' | 'vtr' | 'vtk' | 'pvd';
  timePolicy: 'current' | 'all' | 'range';
  // scene
  sceneFormat: 'svg' | 'pdf' | 'x3d' | 'vrml' | 'gltf' | 'vtkjs';
  // state
  stateMode: 'save' | 'load';
  sourceJobId: string;
  sourceFile: string;
  // extractor
  extractorKind: 'image' | 'data';
  filenamePattern: string;
}

const INITIAL_FORM: FormState = {
  filename: '',
  transparent: false,
  animationFormat: 'png_sequence',
  playMode: 'snap_to_timesteps',
  frameCount: '24',
  durationSeconds: '5',
  frameRate: '24',
  dataFormat: 'csv',
  timePolicy: 'current',
  sceneFormat: 'gltf',
  stateMode: 'save',
  sourceJobId: '',
  sourceFile: '',
  extractorKind: 'image',
  filenamePattern: 'frame_{timestep}.png',
};

const TERMINAL: ExportStatus[] = ['completed', 'failed', 'cancelled', 'expired'];

export function buildExportDownloadFilename(job: ExportJobStatusResponse): string {
  const singleFileName = job.files?.length === 1 ? job.files[0]?.name.trim() : '';
  if (singleFileName) return singleFileName;
  if ((job.files?.length ?? 0) > 1) return `${job.job_id}.zip`;

  const extension = job.type === 'screenshot' ? '.png' : '.zip';
  return `${job.job_id}${extension}`;
}

function buildRequest(type: ExportType, f: FormState): ExportJobRequest {
  switch (type) {
    case 'screenshot':
      return { type, transparent: f.transparent, ...(f.filename ? { filename: f.filename } : {}) };
    case 'animation':
      return {
        type,
        format: f.animationFormat,
        play_mode: f.playMode,
        frame_rate: Number(f.frameRate) || 24,
        ...(f.playMode === 'sequence' ? { frame_count: Number(f.frameCount) || 24 } : {}),
        ...(f.playMode === 'real_time' ? { duration_seconds: Number(f.durationSeconds) || 5 } : {}),
      };
    case 'data':
      return { type, format: f.dataFormat, time_policy: f.timePolicy };
    case 'scene':
      return { type, format: f.sceneFormat };
    case 'state':
      return f.stateMode === 'save'
        ? { type, mode: 'save', ...(f.filename ? { filename: f.filename } : {}) }
        : {
            type,
            mode: 'load',
            ...(f.sourceJobId ? { source_job_id: f.sourceJobId } : {}),
            ...(f.sourceFile ? { source_file: f.sourceFile } : {}),
          };
    case 'extractor':
      return { type, kind: f.extractorKind, filename_pattern: f.filenamePattern };
    default:
      return { type: 'screenshot' };
  }
}

export function TrameExportCenter({ sessionId, className }: TrameExportCenterProps) {
  const [type, setType] = useState<ExportType>('screenshot');
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [job, setJob] = useState<ExportJobStatusResponse | null>(null);
  const [creating, setCreating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<LabserverErrorPresentation | null>(null);

  const pollAbort = useRef<AbortController | null>(null);

  useEffect(() => () => pollAbort.current?.abort(), []);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleError = useCallback((err: unknown) => {
    const presentation = describeLabserverError(err);
    if (presentation.logOnly) console.warn('[trame] export schema error:', err);
    setError(presentation);
  }, []);

  const startExport = useCallback(async () => {
    pollAbort.current?.abort();
    const controller = new AbortController();
    pollAbort.current = controller;

    setCreating(true);
    setError(null);
    setJob(null);
    try {
      const client = getLabserverClient();
      const created = await client.createExportJob(sessionId, buildRequest(type, form));
      setJob(created);
      const finished = await client.pollExportJob(created.job_id, {
        signal: controller.signal,
        onUpdate: (j) => setJob(j),
      });
      setJob(finished);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      handleError(err);
    } finally {
      setCreating(false);
    }
  }, [sessionId, type, form, handleError]);

  const cancelJob = useCallback(async () => {
    if (!job) return;
    try {
      const updated = await getLabserverClient().cancelExportJob(job.job_id);
      setJob(updated);
      pollAbort.current?.abort();
    } catch (err) {
      handleError(err);
    }
  }, [job, handleError]);

  const downloadJob = useCallback(async () => {
    if (!job) return;
    setDownloading(true);
    try {
      const blob = await getLabserverClient().downloadExport(job.job_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildExportDownloadFilename(job);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      handleError(err);
    } finally {
      setDownloading(false);
    }
  }, [job, handleError]);

  const isTerminal = job ? TERMINAL.includes(job.status) : false;
  const inFlight = creating || (job != null && !isTerminal);

  return (
    <div className={className}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label className="text-xs">Export 종류</Label>
          <Select value={type} disabled={inFlight} onValueChange={(v) => setType(v as ExportType)}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              {EXPORT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {EXPORT_TYPES.find((t) => t.value === type)?.paraview && (
            <p className="text-[11px] text-muted-foreground">
              ParaView export — 서버에서 비활성(503)이거나 state 비활성(400)일 수 있습니다.
            </p>
          )}
        </div>

        {/* type-specific fields */}
        {type === 'screenshot' && (
          <div className="flex items-center justify-between rounded-md border p-3">
            <Label className="text-xs">투명 배경(transparent)</Label>
            <Switch checked={form.transparent} disabled={inFlight} onCheckedChange={(v) => set('transparent', v)} />
          </div>
        )}

        {type === 'animation' && (
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Format" value={form.animationFormat} disabled={inFlight} options={['png_sequence', 'ogv']} onChange={(v) => set('animationFormat', v as FormState['animationFormat'])} />
            <SelectField label="Play mode" value={form.playMode} disabled={inFlight} options={['snap_to_timesteps', 'sequence', 'real_time']} onChange={(v) => set('playMode', v as FormState['playMode'])} />
            {form.playMode === 'sequence' && (
              <TextField label="Frame count" value={form.frameCount} disabled={inFlight} onChange={(v) => set('frameCount', v)} />
            )}
            {form.playMode === 'real_time' && (
              <TextField label="Duration (s)" value={form.durationSeconds} disabled={inFlight} onChange={(v) => set('durationSeconds', v)} />
            )}
            <TextField label="Frame rate (fps)" value={form.frameRate} disabled={inFlight} onChange={(v) => set('frameRate', v)} />
          </div>
        )}

        {type === 'data' && (
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Format" value={form.dataFormat} disabled={inFlight} options={['csv', 'vtr', 'vtk', 'pvd']} onChange={(v) => set('dataFormat', v as FormState['dataFormat'])} />
            <SelectField label="Time policy" value={form.timePolicy} disabled={inFlight} options={['current', 'all', 'range']} onChange={(v) => set('timePolicy', v as FormState['timePolicy'])} />
            {form.timePolicy !== 'current' && form.dataFormat !== 'pvd' && (
              <p className="col-span-2 text-[11px] text-amber-600 dark:text-amber-400">all/range 정책은 pvd format만 허용됩니다.</p>
            )}
          </div>
        )}

        {type === 'scene' && (
          <SelectField label="Format" value={form.sceneFormat} disabled={inFlight} options={['svg', 'pdf', 'x3d', 'vrml', 'gltf', 'vtkjs']} onChange={(v) => set('sceneFormat', v as FormState['sceneFormat'])} />
        )}

        {type === 'state' && (
          <div className="space-y-3">
            <SelectField label="Mode" value={form.stateMode} disabled={inFlight} options={['save', 'load']} onChange={(v) => set('stateMode', v as FormState['stateMode'])} />
            {form.stateMode === 'load' && (
              <div className="grid grid-cols-2 gap-3">
                <TextField label="source_job_id" value={form.sourceJobId} disabled={inFlight} onChange={(v) => set('sourceJobId', v)} />
                <TextField label="source_file" value={form.sourceFile} disabled={inFlight} onChange={(v) => set('sourceFile', v)} />
              </div>
            )}
          </div>
        )}

        {type === 'extractor' && (
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Kind" value={form.extractorKind} disabled={inFlight} options={['image', 'data']} onChange={(v) => set('extractorKind', v as FormState['extractorKind'])} />
            <TextField label="Filename pattern ({timestep})" value={form.filenamePattern} disabled={inFlight} onChange={(v) => set('filenamePattern', v)} />
          </div>
        )}

        <div className="flex items-center gap-2">
          <Button onClick={() => void startExport()} disabled={inFlight}>
            {creating ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileDown className="mr-1.5 h-4 w-4" />}
            Export 생성
          </Button>
          {inFlight && job && (
            <Button variant="outline" onClick={() => void cancelJob()}>
              <XCircle className="mr-1.5 h-4 w-4" /> 취소
            </Button>
          )}
        </div>

        {error && (
          <Alert variant={error.retriable ? 'default' : 'destructive'}>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error.title}: {error.message}</AlertDescription>
          </Alert>
        )}

        {job && (
          <div className="space-y-2 rounded-md border p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-muted-foreground">{job.job_id}</span>
              <Badge className={STATUS_TONE[job.status]} variant="secondary">{job.status}</Badge>
            </div>
            {!isTerminal && <Progress value={Math.round((job.progress ?? 0) * 100)} className="h-1.5" />}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              <span>progress {Math.round((job.progress ?? 0) * 100)}%</span>
              {job.planned_frames > 0 && <span>frames {job.planned_frames}</span>}
              {job.partial && <span className="text-amber-600 dark:text-amber-400">partial</span>}
              {job.environment?.renderer && <span>renderer {job.environment.renderer}</span>}
              {job.environment?.paraview_version && <span>pv {job.environment.paraview_version}</span>}
            </div>
            {job.error && <p className="text-xs text-red-600 dark:text-red-400">{job.error}</p>}
            {job.files?.length > 0 && (
              <p className="text-[11px] text-muted-foreground">{job.files.length}개 파일</p>
            )}
            {job.status === 'completed' && (
              <Button size="sm" variant="outline" onClick={() => void downloadJob()} disabled={downloading}>
                {downloading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}
                다운로드
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SelectField({ label, value, options, disabled, onChange }: {
  label: string;
  value: string;
  options: string[];
  disabled?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Select value={value} disabled={disabled} onValueChange={onChange}>
        <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function TextField({ label, value, disabled, onChange }: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Input value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="h-9" />
    </div>
  );
}
