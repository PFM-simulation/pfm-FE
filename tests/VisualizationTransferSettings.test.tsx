import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VtkOptimizationSettingsFields } from '@/components/simulation/viewer/VtkOptimizationSettingsFields';
import { readWorkbenchSettings, writeWorkbenchSettings, DEFAULT_WORKBENCH_SETTINGS, WORKBENCH_SETTINGS_STORAGE_KEY } from '@/components/simulation/workbench/workbenchSettingsStorage';
import { getVisualizationTransferGzip, setVisualizationTransferGzip } from '@/lib/api/visualizationTransferSettings';
import { act, renderHook } from '@testing-library/react';
import { useWorkbenchSettingsState } from '@/components/simulation/workbench/useWorkbenchSettings';

afterEach(() => { cleanup(); localStorage.clear(); setVisualizationTransferGzip(true); });
it('defaults missing and legacy storage compression preferences to server gzip', () => {
  expect(readWorkbenchSettings().vtkTransferGzip).toBe(true);
  for (const mode of ['off', 'conservative', 'balanced', 'maximum'] as const) {
    localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify({ version: 8, vtkCacheCompressionMode: mode }));
    writeWorkbenchSettings(readWorkbenchSettings());
    expect(getVisualizationTransferGzip()).toBe(true);
    expect(JSON.parse(localStorage.getItem(WORKBENCH_SETTINGS_STORAGE_KEY)!)).toMatchObject({ version: 9, vtkTransferGzip: true });
  }
});
it('replaces storage compression with two download choices and warns on identity', () => {
  function Fixture() {
    const [enabled, setEnabled] = useState(true);
    return <VtkOptimizationSettingsFields renderingCapabilities={{ status: 'ready', webgl: true, webgpu: false, webGpuUnavailableReason: 'api-unavailable' }}
      settings={{ transferGzip: enabled, cacheRetentionPolicy: 'retain-across-results', cacheStrategy: 'next-first', geometryDetail: 'balanced', indexedDbCacheSizeGiB: 4, renderingBackend: 'auto', renderResolutionScale: 1 }}
      onTransferGzipChange={value => { setEnabled(value); writeWorkbenchSettings({ ...DEFAULT_WORKBENCH_SETTINGS, vtkTransferGzip: value }); }}
      onCacheRetentionPolicyChange={vi.fn()} onCacheStrategyChange={vi.fn()} onGeometryDetailChange={vi.fn()}
      onIndexedDbCacheSizeGiBChange={vi.fn()} onRenderingBackendChange={vi.fn()} onRenderResolutionScaleChange={vi.fn()} />;
  }
  render(<Fixture />);
  const select = screen.getByRole('combobox', { name: 'gzip 압축 다운로드' });
  expect(select.querySelectorAll('option')).toHaveLength(2);
  fireEvent.change(select, { target: { value: 'original' } });
  expect(screen.getByRole('alert').textContent).toContain('로딩이 매우 오래 걸릴 수');
  expect(getVisualizationTransferGzip()).toBe(false);
  expect(readWorkbenchSettings().vtkTransferGzip).toBe(false);
  fireEvent.change(select, { target: { value: 'gzip' } });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(getVisualizationTransferGzip()).toBe(true);
});

it('restores the transport choice, synchronizes tabs, and survives denied storage writes', () => {
  localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify({ version: 9, vtkTransferGzip: false }));
  const { result } = renderHook(useWorkbenchSettingsState);
  expect(result.current.settings.vtkTransferGzip).toBe(false);
  expect(getVisualizationTransferGzip()).toBe(false);
  localStorage.clear();
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: null })));
  expect(result.current.settings.vtkTransferGzip).toBe(true);
  const denied = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
  try {
    act(() => result.current.setVtkTransferGzip(false));
    expect(result.current.settings.vtkTransferGzip).toBe(false);
    expect(getVisualizationTransferGzip()).toBe(false);
  } finally { denied.mockRestore(); }
});

it.each([null, 'false', 0, {}, []])('recovers malformed transfer value %j to gzip', value => {
  localStorage.setItem(WORKBENCH_SETTINGS_STORAGE_KEY, JSON.stringify({ version: 9, vtkTransferGzip: value }));
  expect(readWorkbenchSettings().vtkTransferGzip).toBe(true);
});
