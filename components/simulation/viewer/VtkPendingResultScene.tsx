'use client';

import { useEffect, useRef, useState } from 'react';

import styles from './VtkPendingResultScene.module.css';

type PendingSceneState = 'loading' | 'ready' | 'fallback';

interface VtkDeletable {
  delete: () => void;
}

let pendingVtkRuntimePromise: Promise<{
  vtkActor: (typeof import('@kitware/vtk.js/Rendering/Core/Actor'))['default'];
  vtkCubeSource: (typeof import('@kitware/vtk.js/Filters/Sources/CubeSource'))['default'];
  vtkGenericRenderWindow: (typeof import('@kitware/vtk.js/Rendering/Misc/GenericRenderWindow'))['default'];
  vtkMapper: (typeof import('@kitware/vtk.js/Rendering/Core/Mapper'))['default'];
}> | null = null;

function loadPendingVtkRuntime() {
  if (!pendingVtkRuntimePromise) {
    pendingVtkRuntimePromise = Promise.all([
      import('@kitware/vtk.js/Rendering/Profiles/Geometry'),
      import('@kitware/vtk.js/Rendering/Core/Actor'),
      import('@kitware/vtk.js/Filters/Sources/CubeSource'),
      import('@kitware/vtk.js/Rendering/Misc/GenericRenderWindow'),
      import('@kitware/vtk.js/Rendering/Core/Mapper'),
    ]).then(([, actorModule, cubeSourceModule, genericRenderWindowModule, mapperModule]) => ({
      vtkActor: actorModule.default,
      vtkCubeSource: cubeSourceModule.default,
      vtkGenericRenderWindow: genericRenderWindowModule.default,
      vtkMapper: mapperModule.default,
    }));
  }

  return pendingVtkRuntimePromise;
}

export function VtkPendingResultScene() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sceneState, setSceneState] = useState<PendingSceneState>('loading');

  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let resizeScene: (() => void) | null = null;
    const vtkResources: VtkDeletable[] = [];

    const disposeScene = () => {
      resizeObserver?.disconnect();
      if (resizeScene) window.removeEventListener('resize', resizeScene);
      while (vtkResources.length > 0) vtkResources.pop()?.delete();
    };

    const initializeScene = async () => {
      try {
        const runtime = await loadPendingVtkRuntime();
        const container = containerRef.current;
        if (disposed || !container) return;

        const genericRenderWindow = runtime.vtkGenericRenderWindow.newInstance({
          background: [0.929, 0.945, 0.961],
          listenWindowResize: false,
        });
        vtkResources.push(genericRenderWindow);
        genericRenderWindow.setContainer(container);

        const cubeSource = runtime.vtkCubeSource.newInstance({
          xLength: 1.5,
          yLength: 1.5,
          zLength: 0.36,
          rotations: [-10, 18, 0],
        });
        const mapper = runtime.vtkMapper.newInstance();
        const actor = runtime.vtkActor.newInstance();
        vtkResources.push(cubeSource, mapper, actor);

        mapper.setInputConnection(cubeSource.getOutputPort());
        actor.setMapper(mapper);
        actor.getProperty().setColor(0.027, 0.325, 0.604);
        actor.getProperty().setAmbient(0.3);
        actor.getProperty().setDiffuse(0.72);
        actor.getProperty().setSpecular(0.22);
        actor.getProperty().setSpecularPower(18);
        actor.getProperty().setEdgeVisibility(true);
        actor.getProperty().setEdgeColor(0.012, 0.184, 0.361);

        const renderer = genericRenderWindow.getRenderer();
        const renderWindow = genericRenderWindow.getRenderWindow();
        renderer.addActor(actor);
        renderer.resetCamera();
        renderer.resetCameraClippingRange();

        resizeScene = () => {
          genericRenderWindow.resize();
          renderer.resetCamera();
          renderer.getActiveCamera().zoom(0.55);
          renderer.resetCameraClippingRange();
          renderWindow.render();
        };
        resizeScene();

        if (typeof ResizeObserver === 'function') {
          resizeObserver = new ResizeObserver(resizeScene);
          resizeObserver.observe(container);
        } else {
          window.addEventListener('resize', resizeScene);
        }

        if (!disposed) setSceneState('ready');
      } catch {
        disposeScene();
        if (!disposed) setSceneState('fallback');
      }
    };

    void initializeScene();

    return () => {
      disposed = true;
      disposeScene();
    };
  }, []);

  return (
    <div
      className={styles.scene}
      data-testid="vtk-pending-result-scene"
      data-vtk-state={sceneState}
      aria-hidden="true"
    >
      <div ref={containerRef} className={styles.vtkContainer} />
      <div className={styles.objectFallback} data-hidden={sceneState === 'ready' ? 'true' : 'false'} />
      <span className={styles.objectLabel}>CMSL</span>
    </div>
  );
}
