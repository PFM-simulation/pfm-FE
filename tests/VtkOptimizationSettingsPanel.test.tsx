import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VtkOptimizationSettingsPanel } from '@/components/simulation/viewer/VtkOptimizationSettingsPanel';

afterEach(cleanup);

describe('VtkOptimizationSettingsPanel trigger', () => {
  it('uses the Viewer settings label and gear icon', () => {
    render(
      <VtkOptimizationSettingsPanel
        renderingCapabilities={{
          status: 'ready',
          webgl: true,
          webgpu: false,
          webGpuUnavailableReason: 'api-unavailable',
        }}
        settings={{
          cacheCompressionMode: 'balanced',
          cacheRetentionPolicy: 'retain-across-results',
          cacheStrategy: 'next-first',
          geometryDetail: 'balanced',
          indexedDbCacheSizeGiB: 4,
          renderingBackend: 'auto',
          renderResolutionScale: 1,
        }}
        onCacheCompressionModeChange={vi.fn()}
        onCacheRetentionPolicyChange={vi.fn()}
        onCacheStrategyChange={vi.fn()}
        onGeometryDetailChange={vi.fn()}
        onIndexedDbCacheSizeGiBChange={vi.fn()}
        onRenderingBackendChange={vi.fn()}
        onRenderResolutionScaleChange={vi.fn()}
      />,
    );

    const trigger = screen.getByRole('button', { name: '뷰어 설정' });
    expect(trigger.querySelector('svg.lucide-settings')).toBeTruthy();
    expect(trigger.querySelector('svg.lucide-gauge')).toBeNull();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '시각화 설정' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '시각화 설정' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getAllByRole('combobox')).toHaveLength(7);
    expect(document.querySelector('[data-mobile-detail="true"]')).toBeTruthy();
  });
});
