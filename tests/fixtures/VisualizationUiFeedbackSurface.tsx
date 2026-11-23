import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import '@kitware/vtk.js/Rendering/Profiles/Geometry';
import vtkGenericRenderWindow from '@kitware/vtk.js/Rendering/Misc/GenericRenderWindow';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';
import vtkScalarBarActor from '@kitware/vtk.js/Rendering/Core/ScalarBarActor';
import vtkActor from '@kitware/vtk.js/Rendering/Core/Actor';
import vtkMapper from '@kitware/vtk.js/Rendering/Core/Mapper';
import vtkPolyData from '@kitware/vtk.js/Common/DataModel/PolyData';
import { createScalarBarAutoLayout } from '@/components/simulation/viewer/vtkScalarBarLayout';
import { ResultScaleBar } from '@/components/simulation/viewer/ResultScaleBar';
import { profileDirectionArrow } from '@/components/simulation/viewer/profileDirectionArrow';
import { paintResultScaleBar } from '@/lib/resultScaleBar';

const bar = { pixels: 75, coordinateLength: 20, label: '20 µm' };
function Surface() {
  const container = useRef<HTMLDivElement>(null);
  const scale = useRef<HTMLDivElement>(null);
  const moveLegend = useRef<(right: boolean) => void>(() => undefined);
  useEffect(() => {
    const scene = vtkGenericRenderWindow.newInstance({ background: [0.95, 0.95, 0.95] });
    scene.setContainer(container.current!);
    const renderer = scene.getRenderer();
    const lookup = vtkColorTransferFunction.newInstance(); lookup.addRGBPoint(0, 0, 0, 1); lookup.addRGBPoint(1, 1, 0, 0);
    const legend = vtkScalarBarActor.newInstance(); legend.setScalarsToColors(lookup); legend.setAxisLabel('FE');
    legend.setAxisTextStyle({ fontColor: '#132238' }); legend.setTickTextStyle({ fontColor: '#132238' });
    legend.setDrawNanAnnotation(false);
    legend.setBoxSize([0.5, 1.3]); legend.setBoxPosition([0.45, -0.65]);
    legend.setAxisTitlePixelOffset(6); legend.setTickLabelPixelOffset(6);
    legend.setAutoLayout(createScalarBarAutoLayout(legend as unknown as Parameters<typeof createScalarBarAutoLayout>[0]) as Parameters<typeof legend.setAutoLayout>[0]);
    renderer.addActor(legend);
    const arrow = profileDirectionArrow([0, 0, 0], [1, 0.4, 0]);
    const poly = vtkPolyData.newInstance(); poly.getPoints().setData(Float32Array.from([0, 0, 0, 1, 0.4, 0, ...arrow.points]), 3);
    poly.getLines().setData(Uint32Array.from([2, 0, 1]));
    poly.getPolys().setData(Uint32Array.from(arrow.polygons.map((value, index) => index % 4 === 0 ? value : value + 2)));
    const mapper = vtkMapper.newInstance(); mapper.setInputData(poly); mapper.setScalarVisibility(false);
    const actor = vtkActor.newInstance(); actor.setMapper(mapper); actor.getProperty().setColor(1, 0.35, 0); actor.getProperty().setAmbient(1); actor.getProperty().setDiffuse(0); actor.getProperty().setLineWidth(3);
    renderer.addActor(actor); renderer.resetCamera(); renderer.getActiveCamera().zoom(0.6);
    const render = () => { scene.resize(); scene.getRenderWindow().render(); };
    moveLegend.current = right => { legend.setBoxPosition([right ? 0.45 : -0.95, -0.65]); render(); };
    render(); window.addEventListener('resize', render);
    document.body.dataset.ready = 'true';
    return () => { window.removeEventListener('resize', render); scene.delete(); poly.delete(); actor.delete(); mapper.delete(); lookup.delete(); legend.delete(); };
  }, []);
  return <><nav><button onClick={() => moveLegend.current(false)}>왼쪽 컬러바</button><button onClick={() => moveLegend.current(true)}>오른쪽 컬러바</button>
    <button onClick={() => {
      const host = container.current!.getBoundingClientRect(), box = scale.current!.getBoundingClientRect();
      const canvas = document.querySelector<HTMLCanvasElement>('#export')!;
      canvas.width = host.width; canvas.height = host.height;
      paintResultScaleBar(canvas.getContext('2d')!, bar, 1, { left: box.left - host.left, top: box.top - host.top, width: box.width, height: box.height });
    }}>스케일 내보내기</button></nav>
    <div id="viewport" style={{ position: 'relative', height: 500, width: '100%' }}><div ref={container} style={{ width: '100%', height: '100%' }} /><ResultScaleBar bar={bar} elementRef={scale} /></div><canvas id="export" />
  </>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
