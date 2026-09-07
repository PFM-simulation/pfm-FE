'use client';

import { VtkOptimizationSettingsFields } from '../../viewer/VtkOptimizationSettingsFields';
import { useVtkRenderingCapabilities } from '../../viewer/useVtkRenderingCapabilities';
import { useWorkbenchSettings } from '../useWorkbenchSettings';

/** Reuses the viewer's persistent settings owner, including when no result is open. */
export function VisualizationSettings() {
  const controller = useWorkbenchSettings();
  const capabilities = useVtkRenderingCapabilities();
  const { settings } = controller;
  return <VtkOptimizationSettingsFields renderingCapabilities={capabilities} settings={{
    cacheCompressionMode: settings.vtkCacheCompressionMode,
    cacheRetentionPolicy: settings.vtkCacheRetentionPolicy,
    cacheStrategy: settings.vtkCacheStrategy,
    geometryDetail: settings.vtkGeometryDetail,
    indexedDbCacheSizeGiB: settings.vtkIndexedDbCacheSizeGiB,
    renderingBackend: settings.vtkRenderingBackend,
    renderResolutionScale: settings.vtkRenderResolutionScale,
  }}
    onCacheCompressionModeChange={controller.setVtkCacheCompressionMode}
    onCacheRetentionPolicyChange={controller.setVtkCacheRetentionPolicy}
    onCacheStrategyChange={controller.setVtkCacheStrategy}
    onGeometryDetailChange={controller.setVtkGeometryDetail}
    onIndexedDbCacheSizeGiBChange={controller.setVtkIndexedDbCacheSizeGiB}
    onRenderingBackendChange={controller.setVtkRenderingBackend}
    onRenderResolutionScaleChange={controller.setVtkRenderResolutionScale}
  />;
}
