import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SidebarDownloadDialog } from '@/components/simulation/viewer/downloads/SidebarDownloadDialog';
import { useSidebarDownload } from '@/components/simulation/viewer/downloads/useSidebarDownload';
import { createIntegratedDataSource } from '@/components/simulation/viewer/downloads/integratedDataSource';
import { createVtkDataSources } from '@/components/simulation/viewer/downloads/vtkDataSources';
import { createOriginalVtkSource } from '@/components/simulation/viewer/downloads/vtkOriginalSource';
import { VtkRequestCache } from '@/components/simulation/viewer/VtkRequestCache';
import { createDefaultAnalysisConfig } from '@/components/simulation/viewer/analysis/analysisRegistry';
import type { VtkDownloadSettings } from '@/components/simulation/viewer/downloads/vtkDownloadTypes';
import { getColorMapTemplate, DEFAULT_VTK_COLOR_MAP_ID } from '@/components/simulation/viewer/vtkColorMaps';

const steps = [10, 30, 70];
const fieldName = new URLSearchParams(location.search).get('field') === 'rP2' ? 'rP2' : 'TEMP';
// Larger local fixture exercises multiple transferable Worker chunks; production APIs are unused.
const gridSize = new URLSearchParams(location.search).get("gridSize") === "32" ? 32 : 3;
const coordinates = Array.from({ length: gridSize }, (_, index) => index).join(" ");
const cache = new VtkRequestCache(undefined, undefined, {
  listTimesteps: async () => ({ total_timesteps: steps.length }), listTimestepLabels: async () => steps,
  getContent: async (_id, field, timestep) => {
    const content = `<?xml version="1.0"?><VTKFile type="RectilinearGrid" version="0.1" byte_order="LittleEndian"><RectilinearGrid WholeExtent="0 ${gridSize - 1} 0 0 0 ${gridSize - 1}"><Piece Extent="0 ${gridSize - 1} 0 0 0 ${gridSize - 1}"><PointData Scalars="${field}"><DataArray type="Float32" Name="${field}" format="ascii">${Array.from({ length: gridSize * gridSize }, (_, index) => timestep + index).join(' ')}</DataArray></PointData><Coordinates><DataArray type="Float32" format="ascii">${coordinates}</DataArray><DataArray type="Float32" format="ascii">0</DataArray><DataArray type="Float32" format="ascii">${coordinates}</DataArray></Coordinates></Piece></RectilinearGrid></VTKFile>`;
    return { field, timestep, physical_time: timestep / 1000, filename: `${field}.vtr`, content, content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: content.length, piece_files: [], total_piece_files: 0 };
  },
});
const settings: VtkDownloadSettings = { jobId: 'job-1', resultId: 'result', field: 'TEMP', primaryField: 'TEMP', availableFields: ['TEMP'], customField: null, supplementalFields: [], maxPoints: 200000,
  instances: [{ id: 'probe-1', type: 'probe', field: 'TEMP', enabled: true, visible: true, collapsed: false, source: { kind: 'original' }, config: { ...createDefaultAnalysisConfig(null, 'TEMP'), coordinate: [1, 0, 1] } },
    { id: 'profile-1', type: 'profile', field: 'TEMP', enabled: true, visible: true, collapsed: false, source: { kind: 'original' }, config: createDefaultAnalysisConfig(null, 'TEMP') },
    ...['', 'TEMP'].map((field, index) => ({ id: index ? 'statistics-ready' : 'statistics-unready', type: 'statistics' as const, field, enabled: false, visible: false, collapsed: true, source: { kind: 'original' as const }, config: createDefaultAnalysisConfig(null, field) })),
  ], probeCoordinate: null,
  profile: { start: [0, 0, 0], end: [2, 0, 2], resolution: 3, pattern: 'sample-uniformly' }, roi: null, histogram: { bins: 4, range: null }, massThreshold: 1, display: {},
  capture: { width: 320, height: 240, camera: { position: [1, -10, 1], focalPoint: [1, 0, 1], viewUp: [0, 0, 1], parallelProjection: true, parallelScale: 2, viewAngle: 30 }, colorMap: getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID), scalarRange: null, renderMode: 'points' },
};
function Surface() {
  const [owner, setOwner] = useState('job-1');
  const controller = useSidebarDownload(owner, () => [createIntegratedDataSource(owner), ...createVtkDataSources(cache,
    { ...settings, jobId: owner, field: fieldName, primaryField: fieldName, availableFields: [fieldName], instances: fieldName === 'rP2' ? [] : settings.instances }),
    createOriginalVtkSource(cache, 'result', fieldName)]);
  return <main style={{ padding: 24 }}>
    <h1>시각화 · Job 다운로드</h1>
    <p>현재 화면 timestep: 30</p>
    <button onClick={() => controller.show(fieldName === 'rP2' ? 'scalar:csv' : undefined)}>데이터 다운로드</button>
    <button onClick={() => setOwner('job-2')}>작업 변경</button>
    <SidebarDownloadDialog controller={controller} contextLabel={`작업 ${owner} · ${fieldName} · 오른쪽 사이드바`} />
  </main>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
