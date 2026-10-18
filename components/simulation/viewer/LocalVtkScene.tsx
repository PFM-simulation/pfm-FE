'use client';

import { useEffect, useRef, useState } from 'react';

import type { LocalVtkGeometry } from './localVtkFiles';
import { DEFAULT_VTK_COLOR_MAP_ID, getColorMapTemplate } from './vtkColorMaps';
import { updateVtkLookupTable } from './vtkLookupTable';
import { localVtkFieldValues } from './localVtkSeries';

interface LocalVtkSceneProps {
  geometry: LocalVtkGeometry[];
  active: boolean;
  onError: (message: string) => void;
  fieldKey: string;
  component: number;
  onReady: () => void;
  datasetVersion: number;
}

interface VtkDisposable {
  delete: () => void;
}

/** Owns the vtk.js scene for local geometry and releases GPU resources when hidden. */
export function LocalVtkScene({ geometry, active, onError, fieldKey, component, onReady, datasetVersion }: LocalVtkSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<{ datasetVersion: number; position: number[]; focalPoint: number[]; viewUp: number[]; parallelScale: number; parallelProjection: boolean } | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!active || geometry.length === 0) return undefined;
    let disposed = false;
    let observer: ResizeObserver | null = null;
    let windowResize: (() => void) | null = null;
    const resources: VtkDisposable[] = [];
    let captureCamera: (() => void) | null = null;
    const release = () => {
      captureCamera?.(); captureCamera = null;
      observer?.disconnect();
      if (windowResize) window.removeEventListener('resize', windowResize);
      while (resources.length > 0) resources.pop()?.delete();
    };

    const initialize = async () => {
      try {
        const [, actorModule, mapperModule, polyDataModule, arrayModule, transferModule, windowModule] = await Promise.all([
          import('@kitware/vtk.js/Rendering/Profiles/Geometry'),
          import('@kitware/vtk.js/Rendering/Core/Actor'),
          import('@kitware/vtk.js/Rendering/Core/Mapper'),
          import('@kitware/vtk.js/Common/DataModel/PolyData'),
          import('@kitware/vtk.js/Common/Core/DataArray'),
          import('@kitware/vtk.js/Rendering/Core/ColorTransferFunction'),
          import('@kitware/vtk.js/Rendering/Misc/GenericRenderWindow'),
        ]);
        const container = containerRef.current;
        if (disposed || !container) return;
        const scene = windowModule.default.newInstance({ background: [0.02, 0.043, 0.078], listenWindowResize: false });
        resources.push(scene);
        scene.setContainer(container);
        const renderer = scene.getRenderer();
        const selected = geometry.map(item => localVtkFieldValues(item, fieldKey, component));
        let minimum = Infinity, maximum = -Infinity;
        for (const field of selected) for (const value of field?.values ?? []) {
          minimum = Math.min(minimum, value); maximum = Math.max(maximum, value);
        }

        for (const [index, item] of geometry.entries()) {
          const data = polyDataModule.default.newInstance();
          data.getPoints().setData(item.points, 3);
          data.getPolys().setData(item.polys);
          data.getLines().setData(item.lines);
          data.getVerts().setData(item.verts);
          const mapper = mapperModule.default.newInstance();
          const actor = actorModule.default.newInstance();
          resources.push(data, mapper, actor);
          mapper.setInputData(data);
          actor.setMapper(mapper);
          actor.getProperty().setColor(0.25, 0.64, 0.94);
          actor.getProperty().setAmbient(0.25);
          actor.getProperty().setDiffuse(0.75);

          const field = selected[index];
          if (field && field.values.length > 0) {
            actor.getProperty().setLighting(false);
            const array = arrayModule.default.newInstance({ name: fieldKey, values: field.values, numberOfComponents: 1 });
            resources.push(array);
            if (field.association === 'cell') data.getCellData().setScalars(array);
            else data.getPointData().setScalars(array);
            const scalarMax = minimum === maximum ? minimum + 1 : maximum;
            const colorMap = updateVtkLookupTable(
              transferModule.default,
              null,
              getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID),
              [minimum, scalarMax],
            );
            resources.push(colorMap);
            mapper.setLookupTable(colorMap);
            if (field.association === 'cell') mapper.setScalarModeToUseCellFieldData();
            else mapper.setScalarModeToUsePointFieldData();
            mapper.setColorByArrayName(fieldKey);
            mapper.setScalarRange(minimum, scalarMax);
            mapper.setScalarVisibility(true);
          } else {
            mapper.setScalarVisibility(false);
          }
          if (item.polys.length === 0 && item.lines.length === 0) actor.getProperty().setPointSize(4);
          renderer.addActor(actor);
        }

        const resize = () => {
          if (disposed) return;
          scene.resize();
          scene.getRenderWindow().render();
        };
        const camera = renderer.getActiveCamera();
        const saved = cameraRef.current;
        if (saved?.datasetVersion === datasetVersion) {
          camera.setPosition(saved.position[0], saved.position[1], saved.position[2]);
          camera.setFocalPoint(saved.focalPoint[0], saved.focalPoint[1], saved.focalPoint[2]);
          camera.setViewUp(saved.viewUp[0], saved.viewUp[1], saved.viewUp[2]);
          camera.setParallelScale(saved.parallelScale);
          camera.setParallelProjection(saved.parallelProjection);
        } else {
          const bounds = renderer.computeVisiblePropBounds();
          const spans = [bounds[1] - bounds[0], bounds[3] - bounds[2], bounds[5] - bounds[4]];
          const flatAxis = spans.findIndex(span => span === 0);
          if (flatAxis >= 0) {
            // Look onto XY/XZ/YZ planes rather than along their edge.
            camera.setFocalPoint(0, 0, 0);
            camera.setPosition(flatAxis === 0 ? 1 : 0, flatAxis === 1 ? -1 : 0, flatAxis === 2 ? 1 : 0);
            camera.setViewUp(0, flatAxis === 2 ? 1 : 0, flatAxis === 2 ? 0 : 1);
          }
          renderer.resetCamera();
        }
        captureCamera = () => { cameraRef.current = {
          datasetVersion, position: [...camera.getPosition()], focalPoint: [...camera.getFocalPoint()],
          viewUp: [...camera.getViewUp()], parallelScale: camera.getParallelScale(), parallelProjection: camera.getParallelProjection(),
        }; };
        renderer.resetCameraClippingRange();
        resize();
        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(resize);
          observer.observe(container);
        } else {
          windowResize = resize;
          window.addEventListener('resize', resize);
        }
        if (!disposed) { setIsReady(true); onReady(); }
      } catch (error) {
        release();
        if (!disposed) onError(error instanceof Error ? error.message : 'VTK 화면을 만들지 못했습니다.');
      }
    };

    setIsReady(false);
    void initialize();
    return () => {
      disposed = true;
      release();
    };
  }, [active, geometry, fieldKey, component, onError, onReady, datasetVersion]);

  return <div ref={containerRef} className="h-full w-full" data-vtk-ready={isReady ? 'true' : 'false'} aria-label="VTK 시각화 화면" />;
}
