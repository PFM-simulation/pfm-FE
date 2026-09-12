import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@kitware/vtk.js/Rendering/Profiles/Geometry';
import vtkGenericRenderWindow from '@kitware/vtk.js/Rendering/Misc/GenericRenderWindow';
import vtkActor from '@kitware/vtk.js/Rendering/Core/Actor';
import vtkMapper from '@kitware/vtk.js/Rendering/Core/Mapper';
import vtkPolyData from '@kitware/vtk.js/Common/DataModel/PolyData';
import vtkPoints from '@kitware/vtk.js/Common/Core/Points';
import vtkDataArray from '@kitware/vtk.js/Common/Core/DataArray';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';
import vtkScalarBarActor from '@kitware/vtk.js/Rendering/Core/ScalarBarActor';
import { createScalarBarAutoLayout } from '@/components/simulation/viewer/vtkScalarBarLayout';
import type { VtkScene } from '@/components/simulation/viewer/VtkResultViewer';
import { AnalysisWorkspace, AnalysisShortcuts } from '@/components/simulation/viewer/analysis/AnalysisWorkspace';
import { useAnalysisWorkspace } from '@/components/simulation/viewer/analysis/useAnalysisWorkspace';
import { useAnalysisActors } from '@/components/simulation/viewer/analysis/useAnalysisActors';
import { getColorMapTemplate, DEFAULT_VTK_COLOR_MAP_ID } from '@/components/simulation/viewer/vtkColorMaps';
import { analysisModel } from './analysisModel';
import type { ProbePhaseSource } from '@/components/simulation/viewer/analysis/probePhaseFractions';

const baseModel = analysisModel([Array.from({ length: 20 }, (_, index) => index), [0], Array.from({ length: 20 }, (_, index) => index)]);
const colorMap = getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID);
function Surface() {
  const [step, setStep] = useState(0);
  const [model, setModel] = useState(baseModel);
  const [scene, setScene] = useState<VtkScene | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  // Explicit synthetic phase contract for the UI/Worker fixture, not a production mapping.
  const phaseSources = useMemo<ProbePhaseSource[]>(() => ['LIQUID:L', 'FCC_A1'].map((phase, index) => ({
    definition: { phaseId: phase, phaseName: phase, fieldName: phase, arrayName: phase },
    status: 'ready',
    model: { ...model, scalarArrays: [{ name: phase, values: new Float32Array(model.pointCount).fill(index === 0 ? 0.25 : 0.75), range: [0, 1] }] },
  })), [model]);
  const controller = useAnalysisWorkspace(model, 'browser-fixture', step, phaseSources);
  useEffect(() => {
    const genericRenderWindow = vtkGenericRenderWindow.newInstance({ background: [0.9, 0.9, 0.9] });
    genericRenderWindow.setContainer(canvas.current!); genericRenderWindow.resize();
    const actor = vtkActor.newInstance(), mapper = vtkMapper.newInstance(), poly = vtkPolyData.newInstance(), points = vtkPoints.newInstance();
    points.setData(baseModel.points, 3); poly.setPoints(points);
    poly.getVerts().setData(Uint32Array.from(Array.from({ length: baseModel.pointCount }, (_, point) => [1, point]).flat()));
    mapper.setInputData(poly); actor.setMapper(mapper); actor.getProperty().setPointSize(3);
    const renderer = genericRenderWindow.getRenderer(); renderer.addActor(actor);
    const lookup = vtkColorTransferFunction.newInstance();
    lookup.addRGBPoint(0, 0, 0, 1); lookup.addRGBPoint(40, 1, 0, 0);
    const scalarBar = vtkScalarBarActor.newInstance();
    scalarBar.setScalarsToColors(lookup); scalarBar.setAxisLabel('Fe');
    scalarBar.setBoxPosition([-0.8, -0.7]); scalarBar.setBoxSize([0.2, 1.2]);
    scalarBar.setAxisTitlePixelOffset(6);
    scalarBar.setAutoLayout(createScalarBarAutoLayout(scalarBar as unknown as Parameters<typeof createScalarBarAutoLayout>[0]) as Parameters<typeof scalarBar.setAutoLayout>[0]);
    renderer.addActor(scalarBar);
    const camera = renderer.getActiveCamera(); camera.setPosition(10, -40, 10); camera.setFocalPoint(10, 0, 10); camera.setViewUp(0, 0, 1); camera.setParallelProjection(true);
    renderer.resetCamera(); genericRenderWindow.getRenderWindow().render();
    const current = { ready: true, disposed: false, actor, genericRenderWindow, runtime: { vtkActor, vtkMapper, vtkPolyData, vtkPoints, vtkDataArray, vtkColorTransferFunction } } as unknown as VtkScene;
    setScene(current);
    const resize = () => genericRenderWindow.resize(); window.addEventListener('resize', resize);
    return () => { current.disposed = true; window.removeEventListener('resize', resize); genericRenderWindow.delete(); };
  }, []);
  useAnalysisActors(scene, controller, colorMap);
  return <div style={{ display: 'flex', height: '100dvh', overflow: 'hidden' }}>
    <div style={{ position: 'relative', flex: 1, minWidth: 0 }}><div ref={canvas} style={{ width: '100%', height: '100%' }} />
      <div style={{ position: 'absolute', top: 5, right: 5 }}><AnalysisShortcuts controller={controller} expanded onExpandedChange={() => undefined} /></div>
      <button style={{ position: 'absolute', bottom: 5, left: 5 }} onClick={() => { setStep(value => value + 1); setModel({ ...baseModel, scalarArrays: baseModel.scalarArrays.map(field => ({ ...field, values: Float32Array.from(field.values, value => value + step + 1) })) }); }}>다음 timestep</button>
      <button style={{ position: 'absolute', bottom: 40, left: 5 }} onClick={() => controller.pick([1, 0, 2])}>Probe 위치 지정</button>
    </div>
    <aside style={{ width: 'min(330px, 65vw)', overflowY: 'auto', minWidth: 0, padding: 8 }}>
      <AnalysisWorkspace controller={controller} model={model} onLegacyReset={() => undefined}>{null}</AnalysisWorkspace>
    </aside>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
