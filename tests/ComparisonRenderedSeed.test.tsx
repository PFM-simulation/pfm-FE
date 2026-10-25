import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { comparisonSeedFromRenderedFrame } from '@/components/simulation/comparison/comparisonSeed';
import { useComparisonSelection } from '@/components/simulation/comparison/useComparisonSelection';

vi.mock('@/lib/api/results', () => ({ listSimulationResults: vi.fn(async () => ({ items: [] })) }));
vi.mock('@/lib/api/resultComparison', () => ({ discoverComparisonFields: vi.fn(async () => ({ items: [], nextOffset: null })), discoverComparisonTimesteps: vi.fn(async () => ({ items: [], nextOffset: null })) }));
afterEach(cleanup);
const seed = { simulationId: 'simulation', resultId: 'result', fieldName: 'pfrac_LIQUID:L', outputTimestep: 10 };
const frame = { resultId: 'result', fieldName: 'pfrac_LIQUID:L', outputTimestep: 10, arrayAssociation: 'cell' as const, component: 0,
  contentVersion: 'a'.repeat(64), physicalTime: 0.5, sourceKind: 'original' as const };

it('starts from the exact rendered association/component/source while allowing colon-bearing field names', () => {
  const pinned = comparisonSeedFromRenderedFrame(seed, frame);
  expect(pinned).toMatchObject({ arrayAssociation: 'cell', component: 0, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: 0.5 });
  const hook = renderHook(() => useComparisonSelection(pinned));
  expect(hook.result.current.frame).toMatchObject({ fieldName: 'pfrac_LIQUID:L', arrayAssociation: 'cell', expectedContentVersion: frame.contentVersion });
  act(() => hook.result.current.setTime(20));
  expect(hook.result.current.frame).toMatchObject({ outputTimestep: 20 });
  expect(hook.result.current.frame).not.toHaveProperty('expectedContentVersion');
});

it.each([{ outputTimestep: 11 }, { fieldName: 'TEMP' }, { resultId: 'other' }, { contentVersion: '' }])('does not attach a pending or mismatching render %j', change => {
  expect(comparisonSeedFromRenderedFrame(seed, { ...frame, ...change })).toEqual(seed);
});
