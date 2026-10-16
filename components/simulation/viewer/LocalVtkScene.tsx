'use client';

import { useEffect, useRef, useState } from 'react';

import type { LocalVtkGeometry } from './localVtkFiles';
import { DEFAULT_VTK_COLOR_MAP_ID, getColorMapTemplate } from './vtkColorMaps';
import { updateVtkLookupTable } from './vtkLookupTable';

interface LocalVtkSceneProps {
  geometry: LocalVtkGeometry[];
  active: boolean;
  onError: (message: string) => void;
}

interface VtkDisposable {
  delete: () => void;
}

/** Owns the vtk.js scene for local geometry and releases GPU resources when hidden. */
export function LocalVtkScene({ geometry, active, onError }: LocalVtkSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!active || geometry.length === 0) return undefined;
    let disposed = false;
    let observer: ResizeObserver | null = null;
    let windowResize: (() => void) | null = null;
    const resources: VtkDisposable[] = [];
    const release = () => {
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
        const scalarRanges = new Map<string, { minimum: number; maximum: number }>();
        for (const item of geometry) {
          if (!item.scalars || !item.scalarName) continue;
          const range = scalarRanges.get(item.scalarName) ?? { minimum: Infinity, maximum: -Infinity };
          for (const value of item.scalars) {
            range.minimum = Math.min(range.minimum, value);
            range.maximum = Math.max(range.maximum, value);
          }
          scalarRanges.set(item.scalarName, range);
        }

        for (const item of geometry) {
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

          if (item.scalars && item.scalarName) {
            actor.getProperty().setLighting(false);
            const array = arrayModule.default.newInstance({ name: item.scalarName, values: item.scalars, numberOfComponents: 1 });
            data.getPointData().setScalars(array);
            const { minimum, maximum } = scalarRanges.get(item.scalarName)!;
            const scalarMax = minimum === maximum ? minimum + 1 : maximum;
            const colorMap = updateVtkLookupTable(
              transferModule.default,
              null,
              getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID),
              [minimum, scalarMax],
            );
            resources.push(colorMap);
            mapper.setLookupTable(colorMap);
            mapper.setScalarModeToUsePointFieldData();
            mapper.setColorByArrayName(item.scalarName);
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
        renderer.resetCamera();
        renderer.resetCameraClippingRange();
        resize();
        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(resize);
          observer.observe(container);
        } else {
          windowResize = resize;
          window.addEventListener('resize', resize);
        }
        if (!disposed) setIsReady(true);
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
  }, [active, geometry, onError]);

  return <div ref={containerRef} className="h-full w-full" data-vtk-ready={isReady ? 'true' : 'false'} aria-label="VTK 시각화 화면" />;
}
