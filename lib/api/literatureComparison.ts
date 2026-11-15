import { apiRequest, authFetch, ApiError } from '../apiClient';
import type { ComparisonFrame } from './resultComparison';
import type { ViewerCameraState } from './workbenchState';

export const COMPARISON_IMAGE_MAX_BYTES = 1_048_576;
export const COMPARISON_IMAGE_MAX_WIDTH = 1600;
export const COMPARISON_IMAGE_MAX_HEIGHT = 1200;

export interface ImageCropRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LiteratureImageTransform {
  rotation: 0 | 90 | 180 | 270;
  crop: ImageCropRegion;
  zoom: number;
}

export interface LiteratureImageSource {
  title: string;
  url?: string | null;
  doi?: string | null;
  figure?: string | null;
  conditions?: string | null;
  scaleBar?: { length: number; unit: 'm' | 'mm' | 'um' | 'nm'; pixels?: number | null } | null;
}

/** The saved PNG is a rendered appearance. Original output identities remain separate. */
export interface ComparisonImageCapture {
  frame: ComparisonFrame & { expectedContentVersion: string; expectedPhysicalTime: number | null };
  overlay?: { fieldName: 'rP2'; contentVersion: string; threshold: number } | null;
  camera?: ViewerCameraState | null;
}

export interface ComparisonImage {
  assetId: string;
  resultId: string;
  kind: 'literature' | 'simulation';
  contentUrl: string;
  sha256: string;
  byteSize: number;
  width: number;
  height: number;
  source: LiteratureImageSource | null;
  capture: ComparisonImageCapture | null;
  createdAt: string;
}

export interface LiteratureComparisonSelection {
  simulationImageId: string;
  literatureImageId: string;
  simulationView: LiteratureImageTransform;
  literatureView: LiteratureImageTransform;
  conditionNote?: string | null;
}

export interface LiteratureComparisonWorkspace {
  schemaVersion: 'pfm.literature_comparison.v1';
  revision: number;
  updatedAt: string | null;
  status: 'empty' | 'current' | 'stale' | 'unavailable';
  selection: LiteratureComparisonSelection | null;
  simulationImage: ComparisonImage | null;
  literatureImage: ComparisonImage | null;
  message?: string | null;
}

export type ComparisonImageUpload =
  | { kind: 'literature'; imageDataUrl: string; source: LiteratureImageSource }
  | { kind: 'simulation'; imageDataUrl: string; capture: ComparisonImageCapture };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const isHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isPositiveInteger = (value: unknown, maximum: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= maximum;

function imagePath(assetId: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assetId)) {
    throw new Error('Check the saved comparison image identity.');
  }
  return `/api/v1/comparison-images/${assetId}/content`;
}

/** External source links are informational only and never receive API credentials. */
export function safeLiteratureUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function validSource(value: unknown): boolean {
  if (!isRecord(value) || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 500) return false;
  if (!(['url', 'doi', 'figure', 'conditions'] as const).every(key => value[key] == null || typeof value[key] === 'string')) return false;
  if (value.scaleBar == null) return true;
  const scale = value.scaleBar;
  return isRecord(scale) && typeof scale.length === 'number' && Number.isFinite(scale.length) && scale.length > 0
    && ['m', 'mm', 'um', 'nm'].includes(String(scale.unit))
    && (scale.pixels == null || typeof scale.pixels === 'number' && Number.isFinite(scale.pixels) && scale.pixels > 0);
}

function validCapture(value: unknown, resultId: string): boolean {
  if (!isRecord(value) || !isRecord(value.frame)) return false;
  const frame = value.frame;
  if (frame.resultId !== resultId || typeof frame.fieldName !== 'string' || !frame.fieldName
    || !['point', 'cell'].includes(String(frame.arrayAssociation))
    || !(frame.component === 'scalar' || frame.component === 'magnitude' || Number.isSafeInteger(frame.component) && Number(frame.component) >= 0)
    || !Number.isSafeInteger(frame.outputTimestep) || Number(frame.outputTimestep) < 0
    || !isHash(frame.expectedContentVersion)
    || !(frame.expectedPhysicalTime === null || typeof frame.expectedPhysicalTime === 'number' && Number.isFinite(frame.expectedPhysicalTime))) return false;
  if (value.overlay == null) return true;
  return isRecord(value.overlay) && value.overlay.fieldName === 'rP2' && isHash(value.overlay.contentVersion)
    && typeof value.overlay.threshold === 'number' && Number.isFinite(value.overlay.threshold)
    && value.overlay.threshold >= 0 && value.overlay.threshold <= 1;
}

function parseComparisonImage(value: unknown, resultId: string): ComparisonImage {
  if (!isRecord(value) || typeof value.assetId !== 'string' || value.resultId !== resultId
    || !['simulation', 'literature'].includes(String(value.kind)) || !isHash(value.sha256)
    || value.contentUrl !== imagePath(value.assetId)
    || !isPositiveInteger(value.byteSize, COMPARISON_IMAGE_MAX_BYTES)
    || !isPositiveInteger(value.width, COMPARISON_IMAGE_MAX_WIDTH)
    || !isPositiveInteger(value.height, COMPARISON_IMAGE_MAX_HEIGHT)
    || typeof value.createdAt !== 'string'
    || (value.kind === 'literature' && (!validSource(value.source) || value.capture !== null))
    || (value.kind === 'simulation' && (!validCapture(value.capture, resultId) || value.source !== null))) {
    throw new Error('Check the saved comparison image metadata.');
  }
  return value as unknown as ComparisonImage;
}

function parseView(value: unknown): value is LiteratureImageTransform {
  if (!isRecord(value) || !isRecord(value.crop)) return false;
  const crop = value.crop;
  return [0, 90, 180, 270].includes(Number(value.rotation)) && typeof value.rotation === 'number'
    && typeof value.zoom === 'number' && Number.isFinite(value.zoom) && value.zoom >= 1 && value.zoom <= 4
    && ['x', 'y', 'width', 'height'].every(key => typeof crop[key] === 'number' && Number.isFinite(crop[key]))
    && Number(crop.x) >= 0 && Number(crop.y) >= 0 && Number(crop.width) > 0 && Number(crop.height) > 0
    && Number(crop.x) + Number(crop.width) <= 1 + 1e-12 && Number(crop.y) + Number(crop.height) <= 1 + 1e-12;
}

function parseWorkspace(value: unknown, resultId: string): LiteratureComparisonWorkspace {
  if (!isRecord(value) || value.schemaVersion !== 'pfm.literature_comparison.v1'
    || !Number.isSafeInteger(value.revision) || Number(value.revision) < 0
    || !['empty', 'current', 'stale', 'unavailable'].includes(String(value.status))
    || !(value.updatedAt === null || typeof value.updatedAt === 'string')
    || !(value.message == null || typeof value.message === 'string')) {
    throw new Error('Check the saved literature comparison.');
  }
  if (value.selection !== null && (!isRecord(value.selection)
    || typeof value.selection.simulationImageId !== 'string' || typeof value.selection.literatureImageId !== 'string'
    || !parseView(value.selection.simulationView) || !parseView(value.selection.literatureView)
    || !(value.selection.conditionNote == null || typeof value.selection.conditionNote === 'string'))) {
    throw new Error('Check the saved image alignment.');
  }
  const simulationImage = value.simulationImage === null ? null : parseComparisonImage(value.simulationImage, resultId);
  const literatureImage = value.literatureImage === null ? null : parseComparisonImage(value.literatureImage, resultId);
  if ((simulationImage && simulationImage.kind !== 'simulation') || (literatureImage && literatureImage.kind !== 'literature')
    || (isRecord(value.selection) && ((simulationImage && value.selection.simulationImageId !== simulationImage.assetId)
      || (literatureImage && value.selection.literatureImageId !== literatureImage.assetId)))
    || (value.status === 'current' && (!value.selection || !simulationImage || !literatureImage))) {
    throw new Error('Check the comparison image bindings.');
  }
  return { ...value, simulationImage, literatureImage } as unknown as LiteratureComparisonWorkspace;
}

export async function listComparisonImages(resultId: string, signal: AbortSignal): Promise<ComparisonImage[]> {
  const response = await apiRequest<unknown>(`/api/v1/results/${encodeURIComponent(resultId)}/comparison-images`, { signal, cache: 'no-store' });
  if (!isRecord(response) || !Array.isArray(response.items) || response.items.length > 16) {
    throw new Error('Check the saved comparison image list.');
  }
  return response.items.map(item => parseComparisonImage(item, resultId));
}

export async function uploadComparisonImage(resultId: string, body: ComparisonImageUpload, signal: AbortSignal): Promise<ComparisonImage> {
  const response = await apiRequest<unknown>(`/api/v1/results/${encodeURIComponent(resultId)}/comparison-images`, {
    method: 'POST', body: JSON.stringify(body), signal, timeoutMs: 60_000,
  });
  return parseComparisonImage(response, resultId);
}

export async function getLiteratureComparison(resultId: string, signal: AbortSignal): Promise<LiteratureComparisonWorkspace> {
  return parseWorkspace(await apiRequest(`/api/v1/results/${encodeURIComponent(resultId)}/literature-comparison`, { signal, cache: 'no-store' }), resultId);
}

export async function saveLiteratureComparison(resultId: string, expectedRevision: number, selection: LiteratureComparisonSelection, signal: AbortSignal): Promise<LiteratureComparisonWorkspace> {
  return parseWorkspace(await apiRequest(`/api/v1/results/${encodeURIComponent(resultId)}/literature-comparison`, {
    method: 'PUT', body: JSON.stringify({ expectedRevision, selection }), signal, timeoutMs: 60_000,
  }), resultId);
}

/** Fetch only the protected fixed API path; bound bytes and verify the immutable hash. */
export async function fetchComparisonImage(image: ComparisonImage, signal: AbortSignal): Promise<Blob> {
  const response = await authFetch(imagePath(image.assetId), {
    signal, timeoutMs: 30_000, cache: 'no-store', credentials: 'omit', redirect: 'error', headers: { Accept: 'image/png' },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new ApiError(response.status, { error: { code: 'COMPARISON_IMAGE_UNAVAILABLE', message: 'Check access to the comparison image and reload.' } });
  }
  if (response.headers.get('Content-Type')?.split(';')[0] !== 'image/png' || !response.body) {
    await response.body?.cancel();
    throw new Error('Check the comparison image format.');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  const deadline = setTimeout(() => void reader.cancel(), 30_000);
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > image.byteSize || length > COMPARISON_IMAGE_MAX_BYTES) throw new Error('Check the comparison image size.');
      chunks.push(next.value);
    }
    if (signal.aborted) throw signal.reason;
    if (length !== image.byteSize) throw new Error('Reload the complete comparison image.');
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== image.sha256) throw new Error('The comparison image differs from its saved original. Reload its metadata.');
    return new Blob([bytes], { type: 'image/png' });
  } finally {
    clearTimeout(deadline);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
