'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  ChevronFirst,
  ChevronLast,
  Crosshair,
  Download,
  LineChart,
  Loader2,
  Lock,
  Maximize,
  Palette,
  Plus,
  RefreshCcw,
  RotateCcw,
  Sigma,
  SkipBack,
  SkipForward,
  Trash2,
  Unlock,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';

import {
  useVtkTimestepCache,
  VTK_TIMESTEP_CACHE_RADIUS,
} from './useVtkTimestepCache';
import {
  buildCsv,
  buildPointProbeResult,
  buildScalarPointCsv,
  computeHistogram,
  computeMassCheck,
  computePhaseFractions,
  computeRoiStatistics,
  createRenderableScalarRange,
  findNearestPointId,
  getGridIndexBounds,
  getScalarArray,
  mergeScalarRanges,
  projectPointerToXzPlane,
  sampleLineProfile,
  type CachedVtkModel,
  type ScalarRangeMode,
  type VtkHistogramResult,
  type VtkLineProfileSample,
  type VtkMassCheckResult,
  type VtkPhaseFractionRow,
  type VtkPointProbeResult,
  type VtkRoiRange,
  type VtkSummaryStatistics,
} from './vtkAnalysis';
import {
  CUSTOM_VTK_COLOR_MAP_ID,
  DEFAULT_CUSTOM_COLOR_STOPS,
  DEFAULT_VTK_COLOR_MAP_ID,
  VTK_COLOR_MAP_TEMPLATES,
  buildColorMapGradient,
  buildCustomColorMap,
  getColorLegendRows,
  getColorMapTemplate,
  type VtkColorMapDefinition,
  type VtkColorStopInput,
} from './vtkColorMaps';
import {
  buildRectilinearPointCloud,
  type VtkRectilinearPointCloud,
} from './vtkRectilinearPointCloud';

const TIMESTEP_COMMIT_DEBOUNCE_MS = 450;

export interface VtkResultViewerProps {
  resultId: string;
  fieldName: string;
  fieldsAvailable: string[];
  onFieldChange: (fieldName: string) => void;
  fullscreen?: boolean;
  preferExternalTools?: boolean;
  toolsPortalElement?: HTMLElement | null;
}

interface EditableVtkColorStop extends VtkColorStopInput {
  id: string;
}

interface VtkScene {
  genericRenderWindow: VtkGenericRenderWindowInstance;
  mapper: VtkMapperInstance;
  actor: VtkActorInstance;
  runtime: VtkRuntime;
  actorAdded: boolean;
}

interface VtkDeletable {
  delete?: () => void;
}

interface VtkRenderWindowInstance {
  captureImages?: (format?: string, opts?: { resetCamera?: boolean }) => Array<Promise<string>>;
  render: () => void;
}

interface VtkRendererInstance {
  addActor: (actor: VtkActorInstance) => void;
  computeVisiblePropBounds: () => [number, number, number, number, number, number];
  getActiveCamera: () => VtkCameraInstance;
  removeActor: (actor: VtkActorInstance) => void;
  resetCamera: (bounds?: [number, number, number, number, number, number]) => void;
  resetCameraClippingRange: (bounds?: [number, number, number, number, number, number]) => void;
}

interface VtkCameraInstance {
  orthogonalizeViewUp: () => void;
  setFocalPoint: (x: number, y: number, z: number) => boolean;
  setParallelProjection?: (parallelProjection: boolean) => boolean;
  setPosition: (x: number, y: number, z: number) => boolean;
  setViewUp: (x: number, y: number, z: number) => boolean;
}

interface VtkGenericRenderWindowInstance extends VtkDeletable {
  setContainer: (container: HTMLElement) => void;
  resize: () => void;
  getRenderer: () => VtkRendererInstance;
  getRenderWindow: () => VtkRenderWindowInstance;
}

interface VtkMapperInstance extends VtkDeletable {
  setInputData: (polyData: VtkPolyDataInstance) => void;
  setColorByArrayName?: (name: string) => void;
  setColorModeToMapScalars: () => void;
  setLookupTable: (lookupTable: VtkColorTransferFunctionInstance) => void;
  setScalarVisibility: (visible: boolean) => void;
  setScalarModeToUsePointData: () => void;
  setScalarRange: (min: number, max: number) => void;
  setUseLookupTableScalarRange: (useLookupTableScalarRange: boolean) => void;
}

interface VtkColorTransferFunctionInstance extends VtkDeletable {
  addRGBPoint: (x: number, r: number, g: number, b: number) => number;
}

interface VtkActorProperty {
  setPointSize?: (size: number) => void;
  setRepresentationToPoints?: () => void;
}

interface VtkActorInstance extends VtkDeletable {
  setMapper: (mapper: VtkMapperInstance) => void;
  getProperty: () => VtkActorProperty;
}

interface VtkPointsInstance extends VtkDeletable {
  setData: (values: Float32Array, numberOfComponents: number) => void;
}

interface VtkCellArrayInstance {
  setData: (values: Uint32Array) => void;
}

interface VtkPointDataInstance {
  setScalars: (scalars: unknown) => void;
}

interface VtkPolyDataInstance extends VtkDeletable {
  setPoints: (points: VtkPointsInstance) => void;
  getVerts: () => VtkCellArrayInstance;
  getPointData: () => VtkPointDataInstance;
}

interface VtkFactory<TInstance> {
  newInstance: (options?: unknown) => TInstance;
}

interface VtkRuntime {
  vtkActor: VtkFactory<VtkActorInstance>;
  vtkColorTransferFunction: VtkFactory<VtkColorTransferFunctionInstance>;
  vtkDataArray: VtkFactory<unknown>;
  vtkGenericRenderWindow: VtkFactory<VtkGenericRenderWindowInstance>;
  vtkMapper: VtkFactory<VtkMapperInstance>;
  vtkPoints: VtkFactory<VtkPointsInstance>;
  vtkPolyData: VtkFactory<VtkPolyDataInstance>;
}

let vtkRuntimePromise: Promise<VtkRuntime> | null = null;

function getDefaultExport<T>(module: { default: T }): T {
  return module.default;
}

function loadVtkRuntime(): Promise<VtkRuntime> {
  if (!vtkRuntimePromise) {
    vtkRuntimePromise = Promise.all([
      import('@kitware/vtk.js/Rendering/Profiles/Geometry'),
      import('@kitware/vtk.js/Rendering/Core/Actor'),
      import('@kitware/vtk.js/Rendering/Core/ColorTransferFunction'),
      import('@kitware/vtk.js/Common/Core/DataArray'),
      import('@kitware/vtk.js/Rendering/Misc/GenericRenderWindow'),
      import('@kitware/vtk.js/Rendering/Core/Mapper'),
      import('@kitware/vtk.js/Common/Core/Points'),
      import('@kitware/vtk.js/Common/DataModel/PolyData'),
    ]).then(([
      ,
      actorModule,
      colorTransferFunctionModule,
      dataArrayModule,
      genericRenderWindowModule,
      mapperModule,
      pointsModule,
      polyDataModule,
    ]) => ({
      vtkActor: getDefaultExport(actorModule) as unknown as VtkFactory<VtkActorInstance>,
      vtkColorTransferFunction: getDefaultExport(colorTransferFunctionModule) as unknown as VtkFactory<VtkColorTransferFunctionInstance>,
      vtkDataArray: getDefaultExport(dataArrayModule) as unknown as VtkFactory<unknown>,
      vtkGenericRenderWindow: getDefaultExport(genericRenderWindowModule) as unknown as VtkFactory<VtkGenericRenderWindowInstance>,
      vtkMapper: getDefaultExport(mapperModule) as unknown as VtkFactory<VtkMapperInstance>,
      vtkPoints: getDefaultExport(pointsModule) as unknown as VtkFactory<VtkPointsInstance>,
      vtkPolyData: getDefaultExport(polyDataModule) as unknown as VtkFactory<VtkPolyDataInstance>,
    }));
  }

  return vtkRuntimePromise;
}

function createVertexCells(pointCount: number): Uint32Array {
  const values = new Uint32Array(pointCount * 2);
  for (let index = 0; index < pointCount; index += 1) {
    values[index * 2] = 1;
    values[index * 2 + 1] = index;
  }
  return values;
}

function findNearestTimestep(timesteps: number[], value: number | null): number | null {
  if (value === null || timesteps.length === 0) return null;
  return timesteps.reduce((nearest, timestep) => (
    Math.abs(timestep - value) < Math.abs(nearest - value) ? timestep : nearest
  ), timesteps[0]);
}

function moveTimestepByIndex(timesteps: number[], current: number | null, delta: number): number | null {
  if (timesteps.length === 0) return null;
  const currentIndex = Math.max(0, timesteps.indexOf(current ?? timesteps[0]));
  const nextIndex = Math.min(timesteps.length - 1, Math.max(0, currentIndex + delta));
  return timesteps[nextIndex];
}

function createPolyData(model: VtkRectilinearPointCloud, runtime: VtkRuntime) {
  const polyData = runtime.vtkPolyData.newInstance();
  const points = runtime.vtkPoints.newInstance();
  points.setData(model.points, 3);
  polyData.setPoints(points);
  polyData.getVerts().setData(createVertexCells(model.pointCount));

  if (model.scalars && model.scalarName) {
    const scalars = runtime.vtkDataArray.newInstance({
      name: model.scalarName,
      values: model.scalars,
      numberOfComponents: 1,
    });
    polyData.getPointData().setScalars(scalars);
  }

  return polyData;
}

function createLookupTable(
  runtime: VtkRuntime,
  colorMap: VtkColorMapDefinition,
  scalarRange: [number, number],
): VtkColorTransferFunctionInstance {
  const lookupTable = runtime.vtkColorTransferFunction.newInstance();
  const [min, max] = scalarRange;
  const scalarSpan = max - min;

  colorMap.stops.forEach(stop => {
    const scalarValue = min + scalarSpan * stop.position;
    lookupTable.addRGBPoint(scalarValue, stop.rgb[0], stop.rgb[1], stop.rgb[2]);
  });

  return lookupTable;
}

function applyColorMapToScene(
  scene: VtkScene,
  model: VtkRectilinearPointCloud,
  colorMap: VtkColorMapDefinition,
  activeLookupTableRef: React.MutableRefObject<VtkColorTransferFunctionInstance | null>,
  scalarRangeOverride?: [number, number] | null,
) {
  const scalarRange = createRenderableScalarRange(scalarRangeOverride ?? model.scalarRange);
  if (!model.scalars || !scalarRange) {
    activeLookupTableRef.current?.delete?.();
    activeLookupTableRef.current = null;
    scene.mapper.setScalarVisibility(false);
    return;
  }

  const lookupTable = createLookupTable(scene.runtime, colorMap, scalarRange);
  activeLookupTableRef.current?.delete?.();
  activeLookupTableRef.current = lookupTable;

  scene.mapper.setLookupTable(lookupTable);
  scene.mapper.setUseLookupTableScalarRange(true);
  scene.mapper.setColorModeToMapScalars();
  scene.mapper.setScalarModeToUsePointData();
  if (model.scalarName) {
    scene.mapper.setColorByArrayName?.(model.scalarName);
  }
  scene.mapper.setScalarVisibility(true);
  scene.mapper.setScalarRange(...scalarRange);
}

function isValidBounds(bounds: [number, number, number, number, number, number]): boolean {
  return bounds.every(value => Number.isFinite(value))
    && bounds[0] <= bounds[1]
    && bounds[2] <= bounds[3]
    && bounds[4] <= bounds[5];
}

function orientCameraToXzPlane(
  renderer: VtkRendererInstance,
  model?: VtkRectilinearPointCloud | null,
) {
  // PFM 2D grids are laid out as x,1,z, so the default fitted view looks along Y.
  const bounds = renderer.computeVisiblePropBounds();
  if (!isValidBounds(bounds)) {
    renderer.resetCamera();
    return;
  }

  const camera = renderer.getActiveCamera();
  const centerX = (bounds[0] + bounds[1]) / 2;
  const centerY = (bounds[2] + bounds[3]) / 2;
  const centerZ = (bounds[4] + bounds[5]) / 2;
  const xSpan = Math.max(bounds[1] - bounds[0], 1);
  const ySpan = Math.max(bounds[3] - bounds[2], 1);
  const zSpan = Math.max(bounds[5] - bounds[4], 1);
  const cameraDistance = Math.max(xSpan, ySpan, zSpan) * 2;

  camera.setFocalPoint(centerX, centerY, centerZ);
  camera.setPosition(centerX, centerY + cameraDistance, centerZ);
  camera.setViewUp(0, 0, 1);
  camera.setParallelProjection?.(true);
  camera.orthogonalizeViewUp();

  renderer.resetCamera(bounds);
  renderer.resetCameraClippingRange(bounds);

  if (model?.pointCount === 1) {
    camera.setFocalPoint(centerX, centerY, centerZ);
    camera.setPosition(centerX, centerY + cameraDistance, centerZ);
    camera.setViewUp(0, 0, 1);
    camera.setParallelProjection?.(true);
    camera.orthogonalizeViewUp();
  }
}

function fitCameraToScreen(renderer: VtkRendererInstance) {
  const bounds = renderer.computeVisiblePropBounds();
  if (!isValidBounds(bounds)) {
    renderer.resetCamera();
    return;
  }
  renderer.resetCamera(bounds);
  renderer.resetCameraClippingRange(bounds);
}

function formatTimestepWindow(window: number[]): string {
  if (window.length === 0) return '-';
  return `${window[0]}-${window[window.length - 1]}`;
}

function createDefaultEditableColorStops(): EditableVtkColorStop[] {
  return DEFAULT_CUSTOM_COLOR_STOPS.map((stop, index) => ({
    ...stop,
    id: `default-${index}`,
  }));
}

function sortEditableColorStops(stops: EditableVtkColorStop[]): EditableVtkColorStop[] {
  return [...stops].sort((left, right) => left.position - right.position);
}

function getNewStopPosition(stops: EditableVtkColorStop[]): number {
  const sortedStops = sortEditableColorStops(stops);
  if (sortedStops.length < 2) return 0.5;

  let largestGapStart = sortedStops[0].position;
  let largestGapEnd = sortedStops[1].position;
  for (let index = 1; index < sortedStops.length - 1; index += 1) {
    const currentGap = sortedStops[index + 1].position - sortedStops[index].position;
    const largestGap = largestGapEnd - largestGapStart;
    if (currentGap > largestGap) {
      largestGapStart = sortedStops[index].position;
      largestGapEnd = sortedStops[index + 1].position;
    }
  }

  return Math.round(((largestGapStart + largestGapEnd) / 2) * 100) / 100;
}

function formatAnalysisNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1000 || abs < 0.001) return value.toExponential(3);
  return value.toFixed(abs < 1 ? 5 : 4).replace(/\.?0+$/, '');
}

function safeFilenameSegment(value: string | number | null | undefined): string {
  return String(value ?? 'unknown')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'unknown';
}

function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function parseFiniteNumber(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parsePositiveInteger(value: string, fallback: number, min: number, max: number): number {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function parseRoiRange(draft: Record<keyof VtkRoiRange, string>): VtkRoiRange | null {
  const iMin = parseFiniteNumber(draft.iMin);
  const iMax = parseFiniteNumber(draft.iMax);
  const jMin = parseFiniteNumber(draft.jMin);
  const jMax = parseFiniteNumber(draft.jMax);
  const kMin = parseFiniteNumber(draft.kMin);
  const kMax = parseFiniteNumber(draft.kMax);
  if (
    iMin === null || iMax === null
    || jMin === null || jMax === null
    || kMin === null || kMax === null
  ) {
    return null;
  }
  if (iMin > iMax || jMin > jMax || kMin > kMax) return null;
  return { iMin, iMax, jMin, jMax, kMin, kMax };
}

function rangeToDraft(range: VtkRoiRange): Record<keyof VtkRoiRange, string> {
  return {
    iMin: String(range.iMin),
    iMax: String(range.iMax),
    jMin: String(range.jMin),
    jMax: String(range.jMax),
    kMin: String(range.kMin),
    kMax: String(range.kMax),
  };
}

function buildStatsCsv(label: string, stats: VtkSummaryStatistics | null): string {
  return buildCsv([
    ['metric', 'value'],
    ['label', label],
    ['count', stats?.count],
    ['invalid_count', stats?.invalidCount],
    ['min', stats?.min],
    ['max', stats?.max],
    ['mean', stats?.mean],
    ['standard_deviation', stats?.standardDeviation],
    ['sum', stats?.sum],
  ]);
}

function buildProbeCsv(probe: VtkPointProbeResult): string {
  return buildCsv([
    ['metric', 'value'],
    ['timestep', probe.timestep],
    ['point_id', probe.pointId],
    ['i', probe.gridIndex[0]],
    ['j', probe.gridIndex[1]],
    ['k', probe.gridIndex[2]],
    ['x', probe.coordinate[0]],
    ['y', probe.coordinate[1]],
    ['z', probe.coordinate[2]],
    ['selected_scalar', probe.scalarName],
    ['selected_value', probe.scalarValue],
    ...probe.values.map(value => [value.name, value.value] as [string, number | null]),
  ]);
}

function buildLineProfileCsv(samples: VtkLineProfileSample[]): string {
  return buildCsv([
    ['sample_index', 'point_id', 'distance', 'value', 'i', 'j', 'k', 'x', 'y', 'z'],
    ...samples.map(sample => [
      sample.sampleIndex,
      sample.pointId,
      sample.distance,
      sample.value,
      sample.gridIndex[0],
      sample.gridIndex[1],
      sample.gridIndex[2],
      sample.coordinate[0],
      sample.coordinate[1],
      sample.coordinate[2],
    ]),
  ]);
}

function buildHistogramCsv(histogram: VtkHistogramResult): string {
  return buildCsv([
    ['bin_min', 'bin_max', 'count'],
    ...histogram.bins.map(bin => [bin.min, bin.max, bin.count]),
  ]);
}

function buildPhaseFractionCsv(rows: VtkPhaseFractionRow[]): string {
  return buildCsv([
    ['timestep', 'field', 'fraction', 'point_count'],
    ...rows.map(row => [row.timestep, row.fieldName, row.fraction, row.pointCount]),
  ]);
}

function buildMassCheckCsv(result: VtkMassCheckResult): string {
  return buildCsv([
    ['timestep', 'mean', 'difference', 'relative_error_percent'],
    ...result.rows.map(row => [
      row.timestep,
      row.mean,
      row.difference,
      row.relativeErrorPercent,
    ]),
  ]);
}

function StatisticsGrid({ stats }: { stats: VtkSummaryStatistics | null }) {
  const rows = [
    ['count', stats?.count],
    ['invalid', stats?.invalidCount],
    ['min', stats?.min],
    ['max', stats?.max],
    ['mean', stats?.mean],
    ['std', stats?.standardDeviation],
    ['sum', stats?.sum],
  ];

  return (
    <div className="grid grid-cols-2 gap-1 text-[11px]">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center justify-between gap-2 rounded border px-2 py-1">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-mono">{formatAnalysisNumber(value as number | null | undefined)}</span>
        </div>
      ))}
    </div>
  );
}

function HistogramMiniChart({ histogram }: { histogram: VtkHistogramResult | null }) {
  if (!histogram) {
    return (
      <div className="flex h-20 items-center justify-center rounded border text-[11px] text-muted-foreground">
        scalar 데이터가 로드되면 히스토그램이 표시됩니다.
      </div>
    );
  }

  const maxCount = Math.max(1, ...histogram.bins.map(bin => bin.count));
  return (
    <div className="flex h-20 items-end gap-px rounded border px-2 py-2">
      {histogram.bins.map((bin, index) => (
        <div
          key={`${bin.min}-${index}`}
          className="min-w-0 flex-1 rounded-t bg-primary/70"
          title={`${formatAnalysisNumber(bin.min)} - ${formatAnalysisNumber(bin.max)}: ${bin.count}`}
          style={{ height: `${Math.max(2, (bin.count / maxCount) * 100)}%` }}
        />
      ))}
    </div>
  );
}

function LineProfileMiniChart({ samples }: { samples: VtkLineProfileSample[] }) {
  const validSamples = samples.filter(sample => sample.value !== null);
  if (validSamples.length < 2) {
    return (
      <div className="flex h-20 items-center justify-center rounded border text-[11px] text-muted-foreground">
        두 점을 선택하면 line profile이 표시됩니다.
      </div>
    );
  }

  const values = validSamples.map(sample => sample.value ?? 0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = validSamples.map((sample, index) => {
    const x = (index / (validSamples.length - 1)) * 100;
    const y = 100 - (((sample.value ?? min) - min) / span) * 100;
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg className="h-20 w-full rounded border bg-muted/20 p-1" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
    </svg>
  );
}

function TimeSeriesMiniChart<TRow extends { timestep: number }>({
  rows,
  getValue,
  emptyLabel,
}: {
  rows: TRow[];
  getValue: (row: TRow) => number | null;
  emptyLabel: string;
}) {
  const validRows = rows
    .map(row => ({ timestep: row.timestep, value: getValue(row) }))
    .filter((row): row is { timestep: number; value: number } => row.value !== null);
  if (validRows.length < 2) {
    return (
      <div className="flex h-16 items-center justify-center rounded border text-[11px] text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  const minTimestep = Math.min(...validRows.map(row => row.timestep));
  const maxTimestep = Math.max(...validRows.map(row => row.timestep));
  const minValue = Math.min(...validRows.map(row => row.value));
  const maxValue = Math.max(...validRows.map(row => row.value));
  const timestepSpan = maxTimestep - minTimestep || 1;
  const valueSpan = maxValue - minValue || 1;
  const points = validRows.map(row => {
    const x = ((row.timestep - minTimestep) / timestepSpan) * 100;
    const y = 100 - ((row.value - minValue) / valueSpan) * 100;
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg className="h-16 w-full rounded border bg-muted/20 p-1" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
    </svg>
  );
}

export function VtkResultViewer({
  resultId,
  fieldName,
  fieldsAvailable,
  onFieldChange,
  fullscreen = false,
  preferExternalTools = false,
  toolsPortalElement = null,
}: VtkResultViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<VtkScene | null>(null);
  const activePolyDataRef = useRef<VtkPolyDataInstance | null>(null);
  const activeLookupTableRef = useRef<VtkColorTransferFunctionInstance | null>(null);
  const hasRenderedRef = useRef(false);
  const lastReadyTimestepRef = useRef<number | null>(null);
  const previousTimestepBeforeMoveRef = useRef<number | null>(null);
  const handledFailedTimestepRef = useRef<number | null>(null);
  const [draftTimestep, setDraftTimestep] = useState<number | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderedModel, setRenderedModel] = useState<VtkRectilinearPointCloud | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [selectedColorMapId, setSelectedColorMapId] = useState(DEFAULT_VTK_COLOR_MAP_ID);
  const [customColorStops, setCustomColorStops] = useState<EditableVtkColorStop[]>(() => (
    createDefaultEditableColorStops()
  ));
  const [scalarRangeMode, setScalarRangeMode] = useState<ScalarRangeMode>('auto-current');
  const [manualRangeDraft, setManualRangeDraft] = useState({ min: '', max: '' });
  const [manualScalarRange, setManualScalarRange] = useState<[number, number] | null>(null);
  const [rangeValidationError, setRangeValidationError] = useState<string | null>(null);
  const [lock2dView, setLock2dView] = useState(true);
  const [selectedPointId, setSelectedPointId] = useState<number | null>(null);
  const [lineProfileMode, setLineProfileMode] = useState(false);
  const [lineStartPointId, setLineStartPointId] = useState<number | null>(null);
  const [lineEndPointId, setLineEndPointId] = useState<number | null>(null);
  const [lineSampleCountDraft, setLineSampleCountDraft] = useState('100');
  const [histogramBinCountDraft, setHistogramBinCountDraft] = useState('32');
  const [roiDraft, setRoiDraft] = useState<Record<keyof VtkRoiRange, string>>({
    iMin: '',
    iMax: '',
    jMin: '',
    jMax: '',
    kMin: '',
    kMax: '',
  });
  const [massThresholdDraft, setMassThresholdDraft] = useState('1');
  const nextCustomStopIdRef = useRef(DEFAULT_CUSTOM_COLOR_STOPS.length);
  const { toast } = useToast();

  const cache = useVtkTimestepCache({
    resultId,
    fieldName,
    enabled: true,
  });
  const { setCurrentTimestep, timesteps } = cache;

  const cachedAnalysisModels = useMemo<CachedVtkModel[]>(() => (
    cache.cachedContents
      .map(entry => {
        try {
          return {
            timestep: entry.timestep,
            model: buildRectilinearPointCloud(entry.data),
          };
        } catch {
          return null;
        }
      })
      .filter((entry): entry is CachedVtkModel => entry !== null)
  ), [cache.cachedContents]);

  const fieldOptions = useMemo(
    () => Array.from(new Set([fieldName, ...fieldsAvailable].filter(Boolean))),
    [fieldName, fieldsAvailable],
  );

  const currentSliderValue = draftTimestep ?? cache.currentTimestep ?? cache.firstTimestep ?? 0;
  const canUseTimeline = cache.timesteps.length > 0;
  const sortedCustomColorStops = useMemo(
    () => sortEditableColorStops(customColorStops),
    [customColorStops],
  );
  const customColorMapResult = useMemo(
    () => buildCustomColorMap(customColorStops),
    [customColorStops],
  );
  const activeColorMap = useMemo(() => {
    if (selectedColorMapId !== CUSTOM_VTK_COLOR_MAP_ID) {
      return getColorMapTemplate(selectedColorMapId);
    }

    return customColorMapResult.colorMap ?? getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID);
  }, [customColorMapResult.colorMap, selectedColorMapId]);
  const colorMapError = selectedColorMapId === CUSTOM_VTK_COLOR_MAP_ID
    ? customColorMapResult.error
    : null;
  const activeScalarName = renderedModel?.scalarName ?? fieldName;
  const activeScalarArray = useMemo(
    () => getScalarArray(renderedModel, activeScalarName),
    [activeScalarName, renderedModel],
  );
  const cachedGlobalScalarRange = useMemo(
    () => mergeScalarRanges(cachedAnalysisModels, activeScalarName),
    [activeScalarName, cachedAnalysisModels],
  );
  const appliedScalarRange = useMemo<[number, number] | null>(() => {
    if (scalarRangeMode === 'manual') {
      return manualScalarRange ?? activeScalarArray?.range ?? null;
    }
    if (scalarRangeMode === 'cached-global') {
      return cachedGlobalScalarRange ?? activeScalarArray?.range ?? null;
    }
    return activeScalarArray?.range ?? null;
  }, [activeScalarArray?.range, cachedGlobalScalarRange, manualScalarRange, scalarRangeMode]);
  const colorLegendRows = useMemo(
    () => getColorLegendRows(activeColorMap, appliedScalarRange),
    [activeColorMap, appliedScalarRange],
  );
  const colorMapGradient = useMemo(
    () => buildColorMapGradient(activeColorMap),
    [activeColorMap],
  );
  const histogramBinCount = parsePositiveInteger(histogramBinCountDraft, 32, 1, 128);
  const histogram = useMemo(
    () => computeHistogram(renderedModel, activeScalarName, appliedScalarRange, histogramBinCount),
    [activeScalarName, appliedScalarRange, histogramBinCount, renderedModel],
  );
  const gridIndexBounds = useMemo(
    () => getGridIndexBounds(renderedModel),
    [renderedModel],
  );
  const roiRange = useMemo(
    () => parseRoiRange(roiDraft),
    [roiDraft],
  );
  const roiStatistics = useMemo(
    () => computeRoiStatistics(renderedModel, activeScalarName, roiRange),
    [activeScalarName, renderedModel, roiRange],
  );
  const pointProbe = useMemo(
    () => (
      renderedModel && selectedPointId !== null
        ? buildPointProbeResult(
            renderedModel,
            selectedPointId,
            cache.currentTimestep,
            activeScalarName,
          )
        : null
    ),
    [activeScalarName, cache.currentTimestep, renderedModel, selectedPointId],
  );
  const lineSampleCount = parsePositiveInteger(lineSampleCountDraft, 100, 2, 500);
  const lineProfileSamples = useMemo(
    () => sampleLineProfile(
      renderedModel,
      activeScalarName,
      lineStartPointId,
      lineEndPointId,
      lineSampleCount,
    ),
    [activeScalarName, lineEndPointId, lineSampleCount, lineStartPointId, renderedModel],
  );
  const phaseFraction = useMemo(
    () => computePhaseFractions(cachedAnalysisModels, activeScalarName),
    [activeScalarName, cachedAnalysisModels],
  );
  const massThreshold = Math.max(0, parseFiniteNumber(massThresholdDraft) ?? 1);
  const massCheck = useMemo(
    () => computeMassCheck(
      cachedAnalysisModels,
      activeScalarName,
      cache.currentTimestep,
      massThreshold,
    ),
    [activeScalarName, cache.currentTimestep, cachedAnalysisModels, massThreshold],
  );
  const baseExportName = useMemo(() => (
    `pfm_${safeFilenameSegment(fieldName)}_timestep_${safeFilenameSegment(cache.currentTimestep)}`
  ), [cache.currentTimestep, fieldName]);
  const analysisScopeLabel = renderedModel?.sampled
    ? `분석은 렌더링 샘플 ${renderedModel.pointCount.toLocaleString()}개 기준입니다.`
    : '분석은 현재 로드된 point data 기준입니다.';
  const shouldUseExternalToolLayout = preferExternalTools || !!toolsPortalElement;
  const toolSectionClass = shouldUseExternalToolLayout
    ? 'space-y-3 text-xs'
    : 'grid gap-3 border-b px-4 py-3 text-xs max-md:px-3 lg:grid-cols-[220px_minmax(0,1fr)_320px]';
  const customColorStopClass = shouldUseExternalToolLayout
    ? 'grid grid-cols-[40px_minmax(0,1fr)_38px_28px] items-center gap-1.5'
    : 'grid grid-cols-[44px_minmax(120px,1fr)_44px_30px] items-center gap-2';
  const analysisSectionClass = shouldUseExternalToolLayout
    ? 'space-y-3 text-xs'
    : 'border-b px-4 py-3 text-xs max-md:px-3';
  const analysisTabsListClass = shouldUseExternalToolLayout
    ? 'grid h-auto w-full grid-cols-3'
    : 'grid h-auto w-full grid-cols-3 lg:grid-cols-6';
  const rangeTabLayoutClass = shouldUseExternalToolLayout
    ? 'space-y-3'
    : 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]';
  const rangeInputLayoutClass = shouldUseExternalToolLayout
    ? 'grid gap-2'
    : 'grid gap-2 sm:grid-cols-[180px_1fr_auto]';
  const twoColumnAnalysisClass = shouldUseExternalToolLayout
    ? 'space-y-3'
    : 'grid gap-3 lg:grid-cols-2';
  const exportButtonGridClass = shouldUseExternalToolLayout
    ? 'grid gap-2'
    : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-4';

  const commitTimestep = useCallback((value: number | null) => {
    const timestep = findNearestTimestep(timesteps, value);
    if (timestep === null) return;
    if (timestep !== cache.currentTimestep) {
      previousTimestepBeforeMoveRef.current = cache.currentTimestep;
      handledFailedTimestepRef.current = null;
    }
    setCurrentTimestep(timestep);
    setDraftTimestep(timestep);
  }, [cache.currentTimestep, setCurrentTimestep, timesteps]);

  useEffect(() => {
    setDraftTimestep(cache.currentTimestep);
  }, [cache.currentTimestep]);

  useEffect(() => {
    lastReadyTimestepRef.current = null;
    previousTimestepBeforeMoveRef.current = null;
    handledFailedTimestepRef.current = null;
  }, [fieldName, resultId]);

  useEffect(() => {
    if (cache.currentTimestep !== null && cache.currentEntry?.status === 'ready') {
      lastReadyTimestepRef.current = cache.currentTimestep;
      previousTimestepBeforeMoveRef.current = cache.currentTimestep;
      handledFailedTimestepRef.current = null;
    }
  }, [cache.currentEntry?.status, cache.currentTimestep]);

  useEffect(() => {
    const failedTimestep = cache.currentTimestep;
    if (failedTimestep === null || cache.currentEntry?.status !== 'error') return;
    if (handledFailedTimestepRef.current === failedTimestep) return;

    handledFailedTimestepRef.current = failedTimestep;

    const previousTimestep = previousTimestepBeforeMoveRef.current;
    const fallbackTimestep = previousTimestep !== null && previousTimestep !== failedTimestep
      ? previousTimestep
      : lastReadyTimestepRef.current;

    if (fallbackTimestep !== null && fallbackTimestep !== failedTimestep) {
      setCurrentTimestep(fallbackTimestep);
      setDraftTimestep(fallbackTimestep);
      toast({
        variant: 'destructive',
        title: '타임스텝 로드 실패',
        description: `${failedTimestep} 타임스텝을 불러오지 못해 ${fallbackTimestep} 타임스텝으로 돌아갔습니다.`,
      });
      return;
    }

    toast({
      variant: 'destructive',
      title: '타임스텝 로드 실패',
      description: `${failedTimestep} 타임스텝을 불러오지 못했습니다.`,
    });
  }, [cache.currentEntry?.status, cache.currentTimestep, setCurrentTimestep, toast]);

  useEffect(() => {
    setSelectedPointId(null);
    setLineStartPointId(null);
    setLineEndPointId(null);
  }, [cache.currentTimestep, fieldName]);

  useEffect(() => {
    setManualRangeDraft({ min: '', max: '' });
    setManualScalarRange(null);
    setRangeValidationError(null);
  }, [fieldName]);

  useEffect(() => {
    if (!gridIndexBounds) return;
    setRoiDraft(rangeToDraft(gridIndexBounds));
  }, [gridIndexBounds]);

  useEffect(() => {
    const range = activeScalarArray?.range;
    if (!range) return;
    setManualRangeDraft(prev => (
      prev.min || prev.max
        ? prev
        : { min: String(range[0]), max: String(range[1]) }
    ));
  }, [activeScalarArray?.range]);

  useEffect(() => {
    if (draftTimestep === null || draftTimestep === cache.currentTimestep) return;
    const timeout = window.setTimeout(() => {
      commitTimestep(draftTimestep);
    }, TIMESTEP_COMMIT_DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [cache.currentTimestep, commitTimestep, draftTimestep]);

  useEffect(() => {
    let cancelled = false;
    let cleanupScene: (() => void) | null = null;

    setSceneReady(false);

    void loadVtkRuntime()
      .then(runtime => {
        const container = containerRef.current;
        if (cancelled || !container) return;

        const genericRenderWindow = runtime.vtkGenericRenderWindow.newInstance({
          background: [0.025, 0.029, 0.035],
        });
        genericRenderWindow.setContainer(container);
        genericRenderWindow.resize();

        const mapper = runtime.vtkMapper.newInstance();
        const actor = runtime.vtkActor.newInstance();
        actor.setMapper(mapper);
        actor.getProperty().setPointSize?.(3);
        actor.getProperty().setRepresentationToPoints?.();

        const renderer = genericRenderWindow.getRenderer();

        sceneRef.current = { genericRenderWindow, mapper, actor, runtime, actorAdded: false };

        const resizeObserver = typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              genericRenderWindow.resize();
            })
          : null;
        resizeObserver?.observe(container);

        cleanupScene = () => {
          resizeObserver?.disconnect();
          if (sceneRef.current?.actorAdded) {
            renderer.removeActor(actor);
          }
          activePolyDataRef.current?.delete?.();
          activePolyDataRef.current = null;
          activeLookupTableRef.current?.delete?.();
          activeLookupTableRef.current = null;
          actor.delete?.();
          mapper.delete?.();
          genericRenderWindow.delete?.();
          sceneRef.current = null;
          hasRenderedRef.current = false;
          setSceneReady(false);
        };

        setSceneReady(true);
      })
      .catch(error => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'VTK.js renderer failed to load.';
        setRenderError(message);
        setSceneReady(false);
      });

    return () => {
      cancelled = true;
      cleanupScene?.();
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!sceneReady || !scene || !cache.currentContent) return;

    try {
      const model = buildRectilinearPointCloud(cache.currentContent);
      const polyData = createPolyData(model, scene.runtime);
      activePolyDataRef.current?.delete?.();
      activePolyDataRef.current = polyData;

      scene.mapper.setInputData(polyData);
      scene.mapper.setScalarVisibility(false);
      scene.actor.getProperty().setPointSize?.(model.sampled ? 2 : 3);

      const renderer = scene.genericRenderWindow.getRenderer();
      if (!scene.actorAdded) {
        renderer.addActor(scene.actor);
        scene.actorAdded = true;
      }
      if (!hasRenderedRef.current || lock2dView) {
        orientCameraToXzPlane(renderer, model);
        hasRenderedRef.current = true;
      }
      scene.genericRenderWindow.getRenderWindow().render();
      setRenderedModel(model);
      setRenderError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'VTK 데이터를 렌더링하지 못했습니다.';
      setRenderError(message);
      setRenderedModel(null);
    }
  }, [cache.currentContent, lock2dView, sceneReady]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!sceneReady || !scene || !renderedModel) return;

    applyColorMapToScene(scene, renderedModel, activeColorMap, activeLookupTableRef, appliedScalarRange);
    scene.genericRenderWindow.getRenderWindow().render();
  }, [activeColorMap, appliedScalarRange, renderedModel, sceneReady]);

  const handleTimelineMove = useCallback((delta: number) => {
    const timestep = moveTimestepByIndex(cache.timesteps, cache.currentTimestep, delta);
    if (timestep !== null) commitTimestep(timestep);
  }, [cache.currentTimestep, cache.timesteps, commitTimestep]);

  const handleResetCamera = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    orientCameraToXzPlane(scene.genericRenderWindow.getRenderer(), renderedModel);
    scene.genericRenderWindow.getRenderWindow().render();
  }, [renderedModel]);

  const handleFitCamera = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    fitCameraToScreen(scene.genericRenderWindow.getRenderer());
    scene.genericRenderWindow.getRenderWindow().render();
  }, []);

  const handleApplyManualRange = useCallback(() => {
    const min = parseFiniteNumber(manualRangeDraft.min);
    const max = parseFiniteNumber(manualRangeDraft.max);
    if (min === null || max === null) {
      setRangeValidationError('min/max는 숫자로 입력해야 합니다.');
      return;
    }
    if (min >= max) {
      setRangeValidationError('min은 max보다 작아야 합니다.');
      return;
    }
    setManualScalarRange([min, max]);
    setScalarRangeMode('manual');
    setRangeValidationError(null);
  }, [manualRangeDraft.max, manualRangeDraft.min]);

  const handleViewerClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container || !renderedModel) return;
    const projection = projectPointerToXzPlane(
      event.clientX,
      event.clientY,
      renderedModel.bounds,
      container.getBoundingClientRect(),
    );
    if (!projection) return;
    const nearest = findNearestPointId(renderedModel, projection.world);
    if (!nearest) return;

    setSelectedPointId(nearest.pointId);
    if (!lineProfileMode) return;

    setLineStartPointId(currentStart => {
      if (currentStart === null || lineEndPointId !== null) {
        setLineEndPointId(null);
        return nearest.pointId;
      }
      setLineEndPointId(nearest.pointId);
      return currentStart;
    });
  }, [lineEndPointId, lineProfileMode, renderedModel]);

  const handleDownloadPng = useCallback(async () => {
    const scene = sceneRef.current;
    if (scene) {
      try {
        const capturedImages = scene.genericRenderWindow
          .getRenderWindow()
          .captureImages?.('image/png', { resetCamera: false }) ?? [];
        const firstCapture = capturedImages[0];
        if (firstCapture) {
          const imageUrl = await firstCapture;
          const link = document.createElement('a');
          link.href = imageUrl;
          link.download = `${baseExportName}.png`;
          link.click();
          return;
        }
      } catch {
        // Fall back to the browser canvas below.
      }
      scene.genericRenderWindow.getRenderWindow().render();
    }

    const canvas = containerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${baseExportName}.png`;
    link.click();
  }, [baseExportName]);

  const handleExportScalarCsv = useCallback(() => {
    if (!renderedModel) return;
    downloadTextFile(`${baseExportName}_points.csv`, buildScalarPointCsv(renderedModel, activeScalarName));
  }, [activeScalarName, baseExportName, renderedModel]);

  const handleExportProbeCsv = useCallback(() => {
    if (!pointProbe) return;
    downloadTextFile(`${baseExportName}_point_probe.csv`, buildProbeCsv(pointProbe));
  }, [baseExportName, pointProbe]);

  const handleExportLineProfileCsv = useCallback(() => {
    if (lineProfileSamples.length === 0) return;
    downloadTextFile(`${baseExportName}_line_profile.csv`, buildLineProfileCsv(lineProfileSamples));
  }, [baseExportName, lineProfileSamples]);

  const handleExportRoiStatsCsv = useCallback(() => {
    downloadTextFile(
      `${baseExportName}_roi_statistics.csv`,
      buildStatsCsv(`${activeScalarName ?? 'scalar'} ROI`, roiStatistics),
    );
  }, [activeScalarName, baseExportName, roiStatistics]);

  const handleExportHistogramCsv = useCallback(() => {
    if (!histogram) return;
    downloadTextFile(`${baseExportName}_histogram.csv`, buildHistogramCsv(histogram));
  }, [baseExportName, histogram]);

  const handleExportPhaseFractionCsv = useCallback(() => {
    if (phaseFraction.rows.length === 0) return;
    downloadTextFile('pfm_phase_fraction_cached.csv', buildPhaseFractionCsv(phaseFraction.rows));
  }, [phaseFraction.rows]);

  const handleExportMassCheckCsv = useCallback(() => {
    if (!massCheck) return;
    downloadTextFile('pfm_mass_check_cached.csv', buildMassCheckCsv(massCheck));
  }, [massCheck]);

  const updateCustomColorStop = useCallback((
    id: string,
    patch: Partial<Pick<EditableVtkColorStop, 'color' | 'position'>>,
  ) => {
    setCustomColorStops(stops => stops.map(stop => (
      stop.id === id ? { ...stop, ...patch } : stop
    )));
  }, []);

  const addCustomColorStop = useCallback(() => {
    setCustomColorStops(stops => {
      const position = getNewStopPosition(stops);
      const nextId = nextCustomStopIdRef.current;
      nextCustomStopIdRef.current += 1;

      return [
        ...stops,
        {
          id: `custom-${nextId}`,
          position,
          color: '#00bcd4',
        },
      ];
    });
  }, []);

  const removeCustomColorStop = useCallback((id: string) => {
    setCustomColorStops(stops => (
      stops.length <= 2 ? stops : stops.filter(stop => stop.id !== id)
    ));
  }, []);

  const resetCustomColorStops = useCallback(() => {
    setCustomColorStops(createDefaultEditableColorStops());
    nextCustomStopIdRef.current = DEFAULT_CUSTOM_COLOR_STOPS.length;
  }, []);

  return (
    <div className="flex min-h-0 flex-col bg-background">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 max-md:px-3">
        {!shouldUseExternalToolLayout && (
          <Select value={fieldName} onValueChange={onFieldChange}>
            <SelectTrigger className="h-8 w-[180px] text-xs max-sm:w-full">
              <SelectValue placeholder="필드" />
            </SelectTrigger>
            <SelectContent>
              {fieldOptions.map(field => (
                <SelectItem key={field} value={field}>
                  {field}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <div className="flex min-w-[220px] flex-1 items-center gap-1.5 max-sm:min-w-full">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="-5 타임스텝"
            disabled={!canUseTimeline}
            onClick={() => handleTimelineMove(-VTK_TIMESTEP_CACHE_RADIUS)}
          >
            <ChevronFirst className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="-1 타임스텝"
            disabled={!canUseTimeline}
            onClick={() => handleTimelineMove(-1)}
          >
            <SkipBack className="h-4 w-4" />
          </Button>
          <Slider
            className="min-w-[140px] flex-1"
            min={cache.firstTimestep ?? 0}
            max={cache.lastTimestep ?? 0}
            step={1}
            value={[currentSliderValue]}
            disabled={!canUseTimeline}
            onValueChange={value => setDraftTimestep(value[0] ?? null)}
            onValueCommit={value => commitTimestep(value[0] ?? null)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="+1 타임스텝"
            disabled={!canUseTimeline}
            onClick={() => handleTimelineMove(1)}
          >
            <SkipForward className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="+5 타임스텝"
            disabled={!canUseTimeline}
            onClick={() => handleTimelineMove(VTK_TIMESTEP_CACHE_RADIUS)}
          >
            <ChevronLast className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="메타데이터 새로고침"
            onClick={() => void cache.refreshMetadata()}
            disabled={cache.metadataPending}
          >
            {cache.metadataPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCcw className="h-4 w-4" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="Top View (x-z 평면)"
            onClick={handleResetCamera}
          >
            <Camera className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="화면에 맞춤"
            onClick={handleFitCamera}
          >
            <Maximize className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="카메라 초기화"
            onClick={handleResetCamera}
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant={lock2dView ? 'secondary' : 'ghost'}
            size="icon"
            className="h-8 w-8"
            title={lock2dView ? 'Lock 2D View 켜짐' : 'Lock 2D View 꺼짐'}
            onClick={() => setLock2dView(value => !value)}
          >
            {lock2dView ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="PNG 저장"
            onClick={handleDownloadPng}
          >
            <Download className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs text-muted-foreground max-md:px-3">
        <span>타임스텝 {cache.currentTimestep ?? '-'} / {cache.totalTimesteps || '-'}</span>
        <span>캐시 {formatTimestepWindow(cache.cacheWindow)} · 로드 {cache.cachedTimesteps.length}/{cache.cacheWindow.length}</span>
        {renderedModel && (
          <span>
            포인트 {renderedModel.pointCount.toLocaleString()}
            {renderedModel.sampled ? ` / 원본 ${renderedModel.sourcePointCount.toLocaleString()}` : ''}
          </span>
        )}
      </div>

      {(() => {
        const toolPanel = (
          <>
      <div className={toolSectionClass}>
        <div className="space-y-1.5">
          <Label className="flex items-center gap-1.5 text-xs">
            <Palette className="h-3.5 w-3.5" />
            컬러맵
          </Label>
          <Select value={selectedColorMapId} onValueChange={setSelectedColorMapId}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="컬러맵" />
            </SelectTrigger>
            <SelectContent>
              {VTK_COLOR_MAP_TEMPLATES.map(colorMap => (
                <SelectItem key={colorMap.id} value={colorMap.id}>
                  {colorMap.name}
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM_VTK_COLOR_MAP_ID}>사용자 지정</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-[11px] leading-4 text-muted-foreground">{activeColorMap.description}</p>
        </div>

        <div className="min-w-0 space-y-1.5">
          {selectedColorMapId === CUSTOM_VTK_COLOR_MAP_ID ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">사용자 팔레트</Label>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="색상 스톱 추가"
                    onClick={addCustomColorStop}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="팔레트 초기화"
                    onClick={resetCustomColorStops}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="max-h-36 space-y-2 overflow-auto pr-1">
                {sortedCustomColorStops.map((stop, index) => (
                  <div
                    key={stop.id}
                    className={customColorStopClass}
                  >
                    <input
                      type="color"
                      value={stop.color}
                      aria-label={`색상 스톱 ${index + 1}`}
                      className="h-8 w-10 cursor-pointer rounded-md border border-input bg-background p-1"
                      onChange={event => updateCustomColorStop(stop.id, { color: event.target.value })}
                    />
                    <Slider
                      min={0}
                      max={100}
                      step={1}
                      value={[Math.round(stop.position * 100)]}
                      onValueChange={value => {
                        const percent = value[0] ?? 0;
                        updateCustomColorStop(stop.id, { position: percent / 100 });
                      }}
                    />
                    <span className="text-right font-mono text-[11px] text-muted-foreground">
                      {Math.round(stop.position * 100)}%
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title="색상 스톱 삭제"
                      disabled={customColorStops.length <= 2}
                      onClick={() => removeCustomColorStop(stop.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              {colorMapError ? (
                <p className="text-[11px] leading-4 text-destructive">{colorMapError}</p>
              ) : null}
            </>
          ) : (
            <div className="flex h-full min-h-[76px] items-center text-[11px] leading-4 text-muted-foreground">
              템플릿 색상은 현재 scalar 최솟값과 최댓값 사이에 선형으로 매핑됩니다.
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div
            className="h-3 rounded-sm border border-border"
            style={{ background: colorMapGradient }}
            aria-label="컬러맵 그라데이션"
          />
          {colorLegendRows.length > 0 ? (
            <div className="max-h-32 overflow-auto rounded-md border">
              <table className="w-full border-collapse text-[11px]">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b text-muted-foreground">
                    <th className="w-12 px-2 py-1 text-left font-medium">색상</th>
                    <th className="px-2 py-1 text-left font-medium">수치</th>
                  </tr>
                </thead>
                <tbody>
                  {colorLegendRows.map(row => (
                    <tr key={`${row.position}-${row.color}`} className="border-b last:border-0">
                      <td className="px-2 py-1">
                        <span
                          className="block h-4 w-8 rounded-sm border border-border"
                          style={{ backgroundColor: row.color }}
                        />
                      </td>
                      <td className="px-2 py-1 font-mono">{row.valueLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-md border px-2 py-2 text-[11px] leading-4 text-muted-foreground">
              scalar 범위가 로드되면 색상별 수치가 표시됩니다.
            </p>
          )}
        </div>
      </div>

      <div className={analysisSectionClass}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium">
            <Sigma className="h-3.5 w-3.5" />
            Analysis / Tools
          </div>
          <span className="text-[11px] text-muted-foreground">{analysisScopeLabel}</span>
        </div>

        <Tabs defaultValue="range" className="w-full">
          <TabsList className={analysisTabsListClass}>
            <TabsTrigger value="range" className="px-2 py-1.5 text-[11px]">Range</TabsTrigger>
            <TabsTrigger value="probe" className="px-2 py-1.5 text-[11px]">Probe</TabsTrigger>
            <TabsTrigger value="profile" className="px-2 py-1.5 text-[11px]">Profile</TabsTrigger>
            <TabsTrigger value="stats" className="px-2 py-1.5 text-[11px]">Stats</TabsTrigger>
            <TabsTrigger value="time" className="px-2 py-1.5 text-[11px]">Time</TabsTrigger>
            <TabsTrigger value="export" className="px-2 py-1.5 text-[11px]">Export</TabsTrigger>
          </TabsList>

          <TabsContent value="range" className="mt-3">
            <div className={rangeTabLayoutClass}>
              <div className={rangeInputLayoutClass}>
                <div className="space-y-1">
                  <Label className="text-[11px]">Range mode</Label>
                  <Select
                    value={scalarRangeMode}
                    onValueChange={value => {
                      setScalarRangeMode(value as ScalarRangeMode);
                      setRangeValidationError(null);
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Range mode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto-current">Auto Current</SelectItem>
                      <SelectItem value="cached-global">Cached Global</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Min</Label>
                    <Input
                      className="h-8 text-xs"
                      inputMode="decimal"
                      value={manualRangeDraft.min}
                      onChange={event => setManualRangeDraft(prev => ({ ...prev, min: event.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Max</Label>
                    <Input
                      className="h-8 text-xs"
                      inputMode="decimal"
                      value={manualRangeDraft.max}
                      onChange={event => setManualRangeDraft(prev => ({ ...prev, max: event.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex items-end">
                  <Button type="button" size="sm" className="h-8 text-xs" onClick={handleApplyManualRange}>
                    Apply
                  </Button>
                </div>
                {rangeValidationError ? (
                  <p className="sm:col-span-3 text-[11px] text-destructive">{rangeValidationError}</p>
                ) : null}
              </div>

              <div className="grid gap-1 text-[11px]">
                <div className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                  <span className="text-muted-foreground">current</span>
                  <span className="font-mono">
                    {formatAnalysisNumber(activeScalarArray?.range?.[0])}
                    {' - '}
                    {formatAnalysisNumber(activeScalarArray?.range?.[1])}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                  <span className="text-muted-foreground">cached global</span>
                  <span className="font-mono">
                    {formatAnalysisNumber(cachedGlobalScalarRange?.[0])}
                    {' - '}
                    {formatAnalysisNumber(cachedGlobalScalarRange?.[1])}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                  <span className="text-muted-foreground">applied</span>
                  <span className="font-mono">
                    {formatAnalysisNumber(appliedScalarRange?.[0])}
                    {' - '}
                    {formatAnalysisNumber(appliedScalarRange?.[1])}
                  </span>
                </div>
                <label className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                  <span className="text-muted-foreground">Lock 2D View</span>
                  <Switch checked={lock2dView} onCheckedChange={setLock2dView} />
                </label>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="probe" className="mt-3">
            <div className={shouldUseExternalToolLayout ? 'space-y-3' : 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]'}>
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Crosshair className="h-3.5 w-3.5" />
                  뷰어를 클릭하면 x-z 평면 기준 nearest point 값을 표시합니다.
                </div>
                {pointProbe ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="space-y-1 rounded border p-2">
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">point id</span>
                        <span className="font-mono">{pointProbe.pointId}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">i,j,k</span>
                        <span className="font-mono">{pointProbe.gridIndex.join(', ')}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">x,y,z</span>
                        <span className="font-mono">
                          {pointProbe.coordinate.map(formatAnalysisNumber).join(', ')}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">{pointProbe.scalarName ?? 'scalar'}</span>
                        <span className="font-mono">{formatAnalysisNumber(pointProbe.scalarValue)}</span>
                      </div>
                    </div>
                    <div className="max-h-32 overflow-auto rounded border">
                      <table className="w-full text-[11px]">
                        <tbody>
                          {pointProbe.values.map(value => (
                            <tr key={value.name} className="border-b last:border-0">
                              <td className="px-2 py-1 text-muted-foreground">{value.name}</td>
                              <td className="px-2 py-1 text-right font-mono">{formatAnalysisNumber(value.value)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="rounded border px-3 py-6 text-center text-[11px] text-muted-foreground">
                    뷰어를 클릭하여 값을 확인하세요.
                  </div>
                )}
              </div>
              <div className="flex items-start justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  disabled={!pointProbe}
                  onClick={handleExportProbeCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  Probe CSV
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="profile" className="mt-3">
            <div className={shouldUseExternalToolLayout ? 'space-y-3' : 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]'}>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2">
                    <Switch checked={lineProfileMode} onCheckedChange={setLineProfileMode} />
                    <span>Line Profile Mode</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <Label className="text-[11px]">samples</Label>
                    <Input
                      className="h-7 w-20 text-xs"
                      inputMode="numeric"
                      value={lineSampleCountDraft}
                      onChange={event => setLineSampleCountDraft(event.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setLineStartPointId(null);
                      setLineEndPointId(null);
                    }}
                  >
                    Clear
                  </Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">start point</span>
                    <span className="float-right font-mono">{lineStartPointId ?? '-'}</span>
                  </div>
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">end point</span>
                    <span className="float-right font-mono">{lineEndPointId ?? '-'}</span>
                  </div>
                </div>
                <LineProfileMiniChart samples={lineProfileSamples} />
              </div>
              <div className="space-y-2">
                <div className="max-h-28 overflow-auto rounded border">
                  <table className="w-full text-[11px]">
                    <thead className="sticky top-0 bg-background text-muted-foreground">
                      <tr className="border-b">
                        <th className="px-2 py-1 text-left font-medium">d</th>
                        <th className="px-2 py-1 text-right font-medium">value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineProfileSamples.slice(0, 10).map(sample => (
                        <tr key={sample.sampleIndex} className="border-b last:border-0">
                          <td className="px-2 py-1 font-mono">{formatAnalysisNumber(sample.distance)}</td>
                          <td className="px-2 py-1 text-right font-mono">{formatAnalysisNumber(sample.value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={lineProfileSamples.length === 0}
                  onClick={handleExportLineProfileCsv}
                >
                  <LineChart className="mr-1 h-3.5 w-3.5" />
                  Profile CSV
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="stats" className="mt-3">
            <div className={twoColumnAnalysisClass}>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-[11px]">Histogram bins</Label>
                  <Input
                    className="h-7 w-20 text-xs"
                    inputMode="numeric"
                    value={histogramBinCountDraft}
                    onChange={event => setHistogramBinCountDraft(event.target.value)}
                  />
                </div>
                <HistogramMiniChart histogram={histogram} />
                <StatisticsGrid stats={histogram?.statistics ?? null} />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={!histogram}
                  onClick={handleExportHistogramCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  Histogram CSV
                </Button>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {(['i', 'j', 'k'] as const).map(axis => (
                    <React.Fragment key={axis}>
                      <Input
                        className="h-7 text-xs"
                        aria-label={`${axis} min`}
                        inputMode="numeric"
                        value={roiDraft[`${axis}Min` as keyof VtkRoiRange]}
                        onChange={event => setRoiDraft(prev => ({
                          ...prev,
                          [`${axis}Min`]: event.target.value,
                        }))}
                      />
                      <Input
                        className="h-7 text-xs"
                        aria-label={`${axis} max`}
                        inputMode="numeric"
                        value={roiDraft[`${axis}Max` as keyof VtkRoiRange]}
                        onChange={event => setRoiDraft(prev => ({
                          ...prev,
                          [`${axis}Max`]: event.target.value,
                        }))}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        disabled={!gridIndexBounds}
                        onClick={() => {
                          if (gridIndexBounds) setRoiDraft(rangeToDraft(gridIndexBounds));
                        }}
                      >
                        {axis.toUpperCase()}
                      </Button>
                    </React.Fragment>
                  ))}
                </div>
                <StatisticsGrid stats={roiStatistics} />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={!roiStatistics}
                  onClick={handleExportRoiStatsCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  ROI CSV
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="time" className="mt-3">
            <div className={twoColumnAnalysisClass}>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Phase fraction</span>
                  <span className="text-[11px] text-muted-foreground">cached only</span>
                </div>
                <TimeSeriesMiniChart
                  rows={phaseFraction.rows}
                  getValue={row => row.fraction}
                  emptyLabel={phaseFraction.reason ?? '캐시된 phase fraction이 부족합니다.'}
                />
                {phaseFraction.reason ? (
                  <p className="text-[11px] text-muted-foreground">{phaseFraction.reason}</p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    {phaseFraction.rows.length}개 cached timestep 평균 fraction
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={phaseFraction.rows.length === 0}
                  onClick={handleExportPhaseFractionCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  Phase CSV
                </Button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Mass check</span>
                  <div className="flex items-center gap-1">
                    <Label className="text-[11px]">%</Label>
                    <Input
                      className="h-7 w-16 text-xs"
                      inputMode="decimal"
                      value={massThresholdDraft}
                      onChange={event => setMassThresholdDraft(event.target.value)}
                    />
                  </div>
                </div>
                <TimeSeriesMiniChart
                  rows={massCheck?.rows ?? []}
                  getValue={row => row.mean}
                  emptyLabel="캐시된 timestep 평균값이 부족합니다."
                />
                <div className="grid grid-cols-2 gap-1 text-[11px]">
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">status</span>
                    <span className="float-right font-medium">{massCheck?.status ?? 'unavailable'}</span>
                  </div>
                  <div className="rounded border px-2 py-1">
                    <span className="text-muted-foreground">error</span>
                    <span className="float-right font-mono">
                      {formatAnalysisNumber(massCheck?.relativeErrorPercent)}%
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">point-average 기준 cached timestep 비교입니다.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={!massCheck}
                  onClick={handleExportMassCheckCsv}
                >
                  <Download className="mr-1 h-3.5 w-3.5" />
                  Mass CSV
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="export" className="mt-3">
            <div className={exportButtonGridClass}>
              <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={handleDownloadPng}>
                <Download className="mr-1 h-3.5 w-3.5" />
                PNG
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={!renderedModel}
                onClick={handleExportScalarCsv}
              >
                <Download className="mr-1 h-3.5 w-3.5" />
                Scalar CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={!pointProbe}
                onClick={handleExportProbeCsv}
              >
                <Download className="mr-1 h-3.5 w-3.5" />
                Probe CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={lineProfileSamples.length === 0}
                onClick={handleExportLineProfileCsv}
              >
                <Download className="mr-1 h-3.5 w-3.5" />
                Line CSV
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </div>
          </>
        );

        if (toolsPortalElement) {
          return createPortal(toolPanel, toolsPortalElement);
        }

        return preferExternalTools ? null : toolPanel;
      })()}

      {(cache.metadataError || renderError) && (
        <div className="border-b p-3">
          {cache.metadataError ? (
            <ApiErrorNotice error={cache.metadataError} showDetails compact />
          ) : (
            <p className="text-xs text-destructive">{renderError}</p>
          )}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <div
          ref={containerRef}
          className={`${fullscreen ? 'h-[calc(100svh-8rem)] w-full' : 'h-[520px] w-full max-md:h-[420px] max-sm:h-[320px]'} ${lineProfileMode ? 'cursor-crosshair' : 'cursor-default'}`}
          onClick={handleViewerClick}
        />
        {(cache.metadataPending || cache.currentEntry?.status === 'loading') && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/50">
            <div className="flex items-center gap-2 rounded-md border bg-background/90 px-3 py-2 text-xs text-muted-foreground shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              VTK 데이터 로딩 중
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
