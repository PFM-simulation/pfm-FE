import { VtkModelPreparation } from '@/components/simulation/viewer/vtkModelPreparation';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, renderHook, waitFor } from '@testing-library/react';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import { getColorMapTemplate } from '@/components/simulation/viewer/vtkColorMaps';
import { buildRectilinearPointCloud } from '@/components/simulation/viewer/vtkRectilinearPointCloud';
import { buildCustomFieldPointCloud, encodeCustomFieldSelection, parseCustomFieldExpression } from '@/components/simulation/viewer/vtkCustomField';
import { buildInterfaceOverlayModel, interfaceIdColor } from '@/components/simulation/viewer/vtkInterfaceOverlay';
import { captureInterfacePngFrame, captureResultRenderedFrame } from '@/components/simulation/viewer/resultRenderedFrame';
import { InterfaceOverlayControl } from '@/components/simulation/viewer/InterfaceOverlayControl';
import { applyColorMapToScene, type VtkScene } from '@/components/simulation/viewer/VtkResultViewer';
import type { VtkColorTransferFunctionInstance } from '@/components/simulation/viewer/vtkLookupTable';
import { useVtkPlaybackBuffer } from '@/components/simulation/viewer/useVtkPlaybackBuffer';

const { cache } = vi.hoisted(() => ({ cache: { getContent: vi.fn() } }));
const { getContent } = cache;
vi.mock('@/components/simulation/viewer/VtkRequestCache', () => ({ useVtkRequestCache: () => cache }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useOptionalLanguage: () => ({ language: 'en' }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function model(field: string, values: string, time = 1, x = '0 1') {
  const content = `<VTKFile type="RectilinearGrid"><RectilinearGrid WholeExtent="0 1 0 1 0 0"><Piece Extent="0 1 0 1 0 0"><PointData><DataArray Name="${field}" type="Float64" format="ascii">${values}</DataArray></PointData><Coordinates><DataArray Name="x">${x}</DataArray><DataArray Name="y">0 1</DataArray><DataArray Name="z">0</DataArray></Coordinates></Piece></RectilinearGrid></VTKFile>`;
  return buildRectilinearPointCloud({ field, timestep: time, physical_time: time, physical_time_unit: 's', content,
    content_version: 'a'.repeat(64), filename: 'frame.vtr', content_encoding: 'utf-8', media_type: 'application/xml',
    size_bytes: content.length, piece_files: [], total_piece_files: 0 } as ResultFieldTimestepContentResponse);
}
const spec = { baseField: 'iPH1', interfaceField: 'rP2', threshold: 0.1 };

describe('RP2 interface display preserves scientific values', () => {
  it.each([false, true])('keeps the phase ID color bar visible with direct interface colors (mobile: %s)', mobile => {
    const overlay = buildInterfaceOverlayModel(model('iPH1', '1 2 3 3'), model('rP2', '0 0.05 0.2 0.3'), spec);
    const mapper = {
      setColorModeToDirectScalars: vi.fn(),
      setScalarModeToUsePointData: vi.fn(),
      setColorByArrayName: vi.fn(),
      setScalarVisibility: vi.fn(),
    };
    const scalarBarActor = {
      setScalarsToColors: vi.fn(),
      setGenerateTicks: vi.fn(),
      setAxisLabel: vi.fn(),
      setVisibility: vi.fn(),
    };
    const scene = { mapper, scalarBarActor, runtime: { vtkColorTransferFunction } } as unknown as VtkScene;
    const lookupRef: { current: VtkColorTransferFunctionInstance | null } = { current: null };
    try {
      applyColorMapToScene(scene, overlay, getColorMapTemplate('fast'), lookupRef, null, mobile);
      expect(mapper.setColorModeToDirectScalars).toHaveBeenCalledOnce();
      expect(mapper.setColorByArrayName).toHaveBeenCalledWith('interfaceDisplayRGBA');
      expect(scalarBarActor.setScalarsToColors).toHaveBeenCalledWith(lookupRef.current);
      expect(scalarBarActor.setAxisLabel).toHaveBeenCalledWith('iPH1');
      expect(scalarBarActor.setVisibility).toHaveBeenLastCalledWith(true);
      expect(scalarBarActor.setGenerateTicks).toHaveBeenCalledWith(expect.any(Function));
    } finally {
      lookupRef.current?.delete?.();
    }
  });

  it('masks only values above threshold, preserves categorical IDs and source arrays', () => {
    const base = model('iPH1', '1 2 3 3');
    const mask = model('rP2', '0 0.05 0.2 0.499969');
    const out = buildInterfaceOverlayModel(base, mask, spec);
    expect(out.scalars).toBe(base.scalars);
    expect(out.scalarRange).toEqual(base.scalarRange);
    expect(out.points).toBe(base.points);
    expect(Array.from(out.displayColors!)).toEqual([...interfaceIdColor(1), 255, ...interfaceIdColor(2), 255, 0, 0, 0, 255, 0, 0, 0, 255]);
    expect(out.scalarArrays.find(a => a.name === 'rP2')?.values).toBe(mask.scalars);
    expect(out.interfaceOverlay?.maskedPointCount).toBe(2);
    expect(base.displayColors).toBeUndefined();
    expect(buildInterfaceOverlayModel(base, mask, { ...spec, threshold: 0.5 }).interfaceOverlay?.maskedPointCount).toBe(0);
  });
  it('rejects different times, coordinates, association and invalid arrays', () => {
    const base = model('iPH1', '1 2 3 3');
    expect(() => buildInterfaceOverlayModel(base, model('rP2', '0 0 0 0', 2), spec)).toThrow(/time/);
    expect(() => buildInterfaceOverlayModel(base, model('rP2', '0 0 0 0', 1, '0 2'), spec)).toThrow(/coordinates/);
    const mask = model('rP2', '0 0 0 0');
    expect(() => buildInterfaceOverlayModel(base, { ...mask, dataMode: 'cell' }, spec)).toThrow(/association/);
    mask.scalars![1] = NaN;
    expect(() => buildInterfaceOverlayModel(base, mask, spec)).toThrow(/invalid/);
  });
  it.each(['iP1', 'iPH1'])('composes %s through the existing selected-field and supplemental-data path', baseField => {
    const parsed = parseCustomFieldExpression(`interface(${baseField},rP2,0.1)`, [baseField, 'rP2']);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw Error('parse');
    expect(parsed.spec.referencedFields).toEqual([baseField, 'rP2']);
    const base = model(baseField, '1 2 3 3');
    expect(buildCustomFieldPointCloud(base, [model('rP2', '0 0 0.3 0')], parsed.spec).scalarName).toBe(baseField);
    expect(() => buildCustomFieldPointCloud(base, [], parsed.spec)).toThrow(/rP2/);
  });
  it.each(['iP1', 'iPH1'])('captures the displayed %s interface PNG with both original source versions', baseField => {
    const selection = encodeCustomFieldSelection(`interface(${baseField},rP2,0.1)`);
    const overlaySpec = { ...spec, baseField };
    const displayed = buildInterfaceOverlayModel(model(baseField, '1 2 3 3'), model('rP2', '0 0.2 0 0'), overlaySpec);
    const source = { field: baseField, timestep: 1, physical_time: 1, content_version: 'a'.repeat(64) } as ResultFieldTimestepContentResponse;
    const mask = { field: 'rP2', timestep: 1, physical_time: 1, content_version: 'b'.repeat(64) } as ResultFieldTimestepContentResponse;

    expect(captureResultRenderedFrame('result', selection, source, displayed)).toBeNull();
    const frame = captureInterfacePngFrame('result', selection, source, displayed, overlaySpec, mask);
    expect(frame).toMatchObject({ selectionFieldName: selection, base: { fieldName: baseField, contentVersion: 'a'.repeat(64) },
      maskContentVersion: 'b'.repeat(64), threshold: 0.1 });
    expect(captureInterfacePngFrame('result', selection, source, displayed, overlaySpec, { ...mask, timestep: 2 })).toBeNull();
    expect(captureInterfacePngFrame('result', selection, source, displayed, { ...overlaySpec, threshold: 0.2 }, mask)).toBeNull();
    expect(captureInterfacePngFrame('result', selection, source, displayed, overlaySpec, { ...mask, content_version: '' })).toBeNull();
  });
  it.each(['interface(FE,rP2,0.1)', 'interface(iPH1,rP2,0.51)', 'interface(iPH1,rP2,NaN)', 'interface(iPH1,rP2,-1)'])('rejects invalid composition %s', expression => {
    expect(parseCustomFieldExpression(expression, ['iPH1', 'rP2', 'FE']).ok).toBe(false);
  });
});

it('applies threshold only on confirmation and disables invalid values', () => {
  const change = vi.fn();
  render(<InterfaceOverlayControl baseField="iPH1" enabled threshold={0.1} onFieldChange={change} />);
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '0.2' } });
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(change).toHaveBeenLastCalledWith(encodeCustomFieldSelection('interface(iPH1,rP2,0.2)'));
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '' } });
  expect((screen.getByRole('button', { name: 'Apply' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(change).toHaveBeenLastCalledWith('iPH1');
});

it('prefetches real source fields for playback and never sends the display expression to the server', async () => {
  getContent.mockResolvedValue({});
  const modelPreparation = new VtkModelPreparation();
  vi.spyOn(modelPreparation, 'prepare').mockResolvedValue({} as never);
  const { result } = renderHook(() => useVtkPlaybackBuffer({ resultId: 'r', currentTimestep: 0, modelPreparation,
    fieldName: encodeCustomFieldSelection('interface(iPH1,rP2,0.1)'), fieldsAvailable: ['iPH1', 'rP2'], timesteps: [0, 1], enabled: true }));
  await waitFor(() => expect(result.current.readyTimesteps.size).toBe(2));
  expect(getContent.mock.calls.map(c => c.slice(0, 3)).sort()).toEqual([
    ['r', 'iPH1', 0], ['r', 'iPH1', 1], ['r', 'rP2', 0], ['r', 'rP2', 1],
  ].sort());
});

it('does not mark a playback frame ready when its rP2 source fails', async () => {
  const modelPreparation = new VtkModelPreparation();
  vi.spyOn(modelPreparation, 'prepare').mockResolvedValue({} as never);
  getContent.mockImplementation(async (_result, field) => {
    if (field === 'rP2') throw new Error('missing frame');
    return {};
  });
  const { result } = renderHook(() => useVtkPlaybackBuffer({ resultId: 'r', currentTimestep: 0, modelPreparation,
    fieldName: encodeCustomFieldSelection('interface(iPH1,rP2,0.1)'), fieldsAvailable: ['iPH1', 'rP2'], timesteps: [0], enabled: true }));
  await waitFor(() => expect(result.current.isComplete).toBe(true));
  expect([...result.current.failedTimesteps]).toEqual([0]);
  expect(result.current.readyTimesteps.size).toBe(0);
});
