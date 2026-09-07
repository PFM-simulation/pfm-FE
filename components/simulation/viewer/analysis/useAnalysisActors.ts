'use client';

import { useEffect, useRef } from 'react';
import type { VtkScene } from '../VtkResultViewer';
import type { VtkColorMapDefinition } from '../vtkColorMaps';
import { updateVtkLookupTable } from '../vtkLookupTable';
import type { AnalysisGeometry } from './analysisTypes';
import type { AnalysisWorkspaceController } from './useAnalysisWorkspace';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';

/** Each card owns its VTK resources; they never share/delete the base viewer's lookup table. */
export function useAnalysisActors(scene: VtkScene | null, controller: AnalysisWorkspaceController, colorMap: VtkColorMapDefinition, model?: VtkRectilinearPointCloud | null, baseRange?: [number, number] | null): void {
  const owned = useRef(new Map<string, { geometry: AnalysisGeometry; colorMap: VtkColorMapDefinition; rangeKey: string; dispose: () => void }>());
  useEffect(() => {
    const entries = owned.current;
    return () => { entries.forEach(entry => entry.dispose()); entries.clear(); if (scene && !scene.disposed) scene.actor.setVisibility?.(true); };
  }, [scene]);
  useEffect(() => {
    if (!scene?.ready || scene.disposed) return;
    const renderer = scene.genericRenderWindow.getRenderer();
    const active = controller.instances.filter(instance => instance.enabled && instance.visible && controller.outcomes[instance.id]?.result?.geometry);
    const ids = new Set(active.map(instance => instance.id));
    for (const [id, entry] of owned.current) if (!ids.has(id)) { entry.dispose(); owned.current.delete(id); }
    for (const instance of active) {
      const geometry = controller.outcomes[instance.id].result!.geometry!;
      const result = controller.outcomes[instance.id].result!;
      const fieldRange = instance.type === 'connectivity' ? null : result.derived?.range
        ?? (instance.field === model?.scalarName ? baseRange : model?.scalarArrays.find(field => field.name === instance.field)?.range)
        ?? Object.values(controller.outcomes).find(outcome => outcome.result?.derived?.name === instance.field)?.result?.derived?.range;
      const rangeKey = JSON.stringify(fieldRange);
      const existing = owned.current.get(instance.id);
      if (existing?.geometry === geometry && existing.colorMap === colorMap && existing.rangeKey === rangeKey) continue;
      existing?.dispose(); owned.current.delete(instance.id);
      const runtime = scene.runtime;
      const actor = runtime.vtkActor.newInstance(), mapper = runtime.vtkMapper.newInstance();
      const poly = runtime.vtkPolyData.newInstance(), points = runtime.vtkPoints.newInstance();
      points.setData(geometry.points, 3); poly.setPoints(points);
      if (geometry.vertices) poly.getVerts().setData(geometry.vertices);
      if (geometry.lines) poly.getLines().setData(geometry.lines);
      if (geometry.polygons) poly.getPolys().setData(geometry.polygons);
      mapper.setInputData(poly); actor.setMapper(mapper);
      const property = actor.getProperty();
      property.setLighting?.(false); property.setColor?.(0.1, 0.55, 0.95); property.setPointSize?.(instance.type === 'probe' ? 10 : 4); property.setLineWidth?.(2);
      let lookup: ReturnType<typeof updateVtkLookupTable> | null = null;
      let data: { delete?: () => void } | null = null;
      if (geometry.scalars?.length) {
        let min = Infinity, max = -Infinity;
        for (const value of geometry.scalars) if (Number.isFinite(value)) { min = Math.min(min, value); max = Math.max(max, value); }
        if (fieldRange) [min, max] = fieldRange;
        if (Number.isFinite(min)) {
          data = runtime.vtkDataArray.newInstance({ name: instance.field, values: geometry.scalars, numberOfComponents: 1 }) as { delete?: () => void };
          poly.getPointData().setScalars(data);
          lookup = updateVtkLookupTable(runtime.vtkColorTransferFunction, null, colorMap, [min, max > min ? max : min + 1]);
          mapper.setLookupTable(lookup); mapper.setScalarModeToUsePointData(); mapper.setColorModeToMapScalars(); mapper.setScalarVisibility(true); mapper.setUseLookupTableScalarRange(true);
        }
      } else mapper.setScalarVisibility(false);
      renderer.addActor(actor);
      owned.current.set(instance.id, { geometry, colorMap, rangeKey, dispose: () => {
        if (!scene.disposed) renderer.removeActor(actor);
        if (!actor.isDeleted?.()) actor.delete?.();
        if (!mapper.isDeleted?.()) mapper.delete?.();
        if (!poly.isDeleted?.()) poly.delete?.();
        if (!points.isDeleted?.()) points.delete?.();
        if (!lookup?.isDeleted?.()) lookup?.delete?.();
        data?.delete?.();
      } });
    }
    // Active extraction cards replace the original, preventing out-of-range points showing underneath.
    scene.actor.setVisibility?.(!active.some(instance => ['threshold', 'slice', 'connectivity', 'calculator', 'gradient'].includes(instance.type)));
    if (!scene.disposed) scene.genericRenderWindow.getRenderWindow().render();
  }, [baseRange, colorMap, controller.instances, controller.outcomes, model, scene]);
}
