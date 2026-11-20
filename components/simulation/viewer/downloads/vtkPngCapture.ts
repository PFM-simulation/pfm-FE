import { resultScaleBar, paintResultScaleBar } from '@/lib/resultScaleBar';
import { getVtkPhaseIdDisplayRange, isVtkPhaseIdField, type VtkColorMapDefinition } from '../vtkColorMaps';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import { createRenderableScalarRange } from '../vtkAnalysis';
import { updateVtkLookupTable, updateVtkPhaseIdLookupTable } from '../vtkLookupTable';

export interface VtkPngCaptureSettings {
  coordinateUnit?: string | null;
  width: number;
  height: number;
  camera: { position: number[]; focalPoint: number[]; viewUp: number[]; parallelProjection: boolean; parallelScale: number; viewAngle: number };
  colorMap: VtkColorMapDefinition;
  scalarRange: [number, number] | null;
  renderMode: 'points' | 'wireframe' | 'surface';
}

function waitForCapture<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); };
    const abort = () => { cleanup(); reject(signal.reason ?? new DOMException('Cancelled', 'AbortError')); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('PNG 생성 시간이 초과되었습니다.')); }, 30_000);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) { abort(); return; }
    promise.then(value => { cleanup(); resolve(value); }, error => { cleanup(); reject(error); });
  });
}

/** A dedicated renderer captures the selected field without moving the visible viewer. */
export async function captureVtkFieldPng(model: VtkRectilinearPointCloud, settings: VtkPngCaptureSettings, timestep: number, signal: AbortSignal): Promise<Blob> {
  await import('@kitware/vtk.js/Rendering/Profiles/Geometry');
  const [{ default: vtkGenericRenderWindow }, { default: vtkActor }, { default: vtkMapper }, { default: vtkPolyData }, { default: vtkDataArray }, { default: vtkColorTransferFunction }] = await Promise.all([
    import('@kitware/vtk.js/Rendering/Misc/GenericRenderWindow'), import('@kitware/vtk.js/Rendering/Core/Actor'), import('@kitware/vtk.js/Rendering/Core/Mapper'),
    import('@kitware/vtk.js/Common/DataModel/PolyData'), import('@kitware/vtk.js/Common/Core/DataArray'), import('@kitware/vtk.js/Rendering/Core/ColorTransferFunction'),
  ]);
  signal.throwIfAborted();
  const container = document.createElement('div');
  Object.assign(container.style, { position: 'fixed', left: '-100000px', top: '0', width: `${settings.width}px`, height: `${settings.height}px`, pointerEvents: 'none' });
  container.setAttribute('aria-hidden', 'true'); document.body.appendChild(container);
  const window = vtkGenericRenderWindow.newInstance({ background: [1, 1, 1] });
  const actor = vtkActor.newInstance(), mapper = vtkMapper.newInstance(), poly = vtkPolyData.newInstance();
  const isPhaseId = isVtkPhaseIdField(model.scalarName);
  const range = createRenderableScalarRange(isPhaseId
    ? getVtkPhaseIdDisplayRange(model.scalarRange)
    : settings.scalarRange ?? model.scalarRange) ?? [0, 1];
  const lookup = isPhaseId && model.scalars
    ? updateVtkPhaseIdLookupTable(vtkColorTransferFunction, null, range, model.scalars)
    : updateVtkLookupTable(vtkColorTransferFunction, null, settings.colorMap, range);
  const array = vtkDataArray.newInstance({ name: model.scalarName ?? 'scalar', values: model.scalars ?? new Float32Array(model.pointCount) });
  try {
    window.setContainer(container); window.resize();
    poly.getPoints().setData(model.points, 3); poly.getPointData().setScalars(array);
    const mode = model.surfaceCellCount ? settings.renderMode : 'points';
    if (mode === 'points') {
      const vertices = new Uint32Array(model.pointCount * 2);
      for (let index = 0; index < model.pointCount; index++) { vertices[index * 2] = 1; vertices[index * 2 + 1] = index; }
      poly.getVerts().setData(vertices); actor.getProperty().setRepresentationToPoints(); actor.getProperty().setPointSize(model.sampled ? 2 : 3);
    } else {
      poly.getPolys().setData(model.surfaceCells);
      if (mode === 'wireframe') actor.getProperty().setRepresentationToWireframe();
      else actor.getProperty().setRepresentationToSurface();
    }
    actor.getProperty().setLighting(false); mapper.setInputData(poly); mapper.setLookupTable(lookup); mapper.setScalarRange(range);
    mapper.setScalarModeToUsePointData(); mapper.setColorModeToMapScalars(); actor.setMapper(mapper);
    const renderer = window.getRenderer(); renderer.addActor(actor);
    const camera = renderer.getActiveCamera();
    camera.setPosition(settings.camera.position[0], settings.camera.position[1], settings.camera.position[2]);
    camera.setFocalPoint(settings.camera.focalPoint[0], settings.camera.focalPoint[1], settings.camera.focalPoint[2]);
    camera.setViewUp(settings.camera.viewUp[0], settings.camera.viewUp[1], settings.camera.viewUp[2]);
    camera.setParallelProjection(settings.camera.parallelProjection); camera.setParallelScale(settings.camera.parallelScale); camera.setViewAngle(settings.camera.viewAngle);
    renderer.resetCameraClippingRange();
    const capture = window.getRenderWindow().captureImages('image/png', { resetCamera: false })[0];
    window.getRenderWindow().render();
    const source = await waitForCapture(capture, signal);
    signal.throwIfAborted();
    if (!source?.startsWith('data:image/png')) throw new Error('PNG 이미지를 생성하지 못했습니다.');
    const image = new Image(); image.src = source; await waitForCapture(image.decode(), signal);
    signal.throwIfAborted();
    const canvas = document.createElement('canvas'); canvas.width = settings.width; canvas.height = settings.height;
    const context = canvas.getContext('2d'); if (!context) throw new Error('PNG 이미지를 생성하지 못했습니다.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.fillStyle = 'rgba(255,255,255,0.9)'; context.fillRect(0, 0, canvas.width, 50);
    context.fillStyle = '#132238'; context.font = '14px sans-serif';
    context.fillText(`${model.scalarName} · timestep ${timestep}`, 12, 20);
    context.font = '12px sans-serif'; context.fillText(`range ${range[0]} ~ ${range[1]} · ${model.sampled ? 'sampled ' : ''}${model.pointCount}/${model.sourcePointCount}`, 12, 39);
    const bar = resultScaleBar({ width: settings.width, height: settings.height, ...settings.camera }, settings.coordinateUnit);
    if (bar) paintResultScaleBar(context, bar);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('PNG 이미지를 생성하지 못했습니다.')), 'image/png'));
    signal.throwIfAborted(); return blob;
  } finally {
    window.delete(); actor.delete(); mapper.delete(); poly.delete(); array.delete(); lookup.delete?.(); container.remove();
  }
}
