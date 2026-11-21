import { beforeEach, expect, it, vi } from 'vitest';

const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/apiClient', () => ({ apiRequest: request, ApiError: class extends Error {} }));

import { convertSimulationInputPayload, getSimulationParameterDictionary } from '@/lib/api/simulations';

beforeEach(() => request.mockReset());

it('binds dictionary lookup to the selected simulation without exposing private release metadata', async () => {
  request.mockResolvedValue({ dictionaryVersion: 'pinned' });
  await getSimulationParameterDictionary('simulation/a?b');
  expect(request).toHaveBeenCalledWith('/api/v1/simulation-parameter-dictionary?simulationId=simulation%2Fa%3Fb', { cache: 'no-store' });
  expect(request.mock.calls[0][1]).not.toHaveProperty('body');
});

it('keeps a dictionary lookup without a selected simulation read only', async () => {
  await getSimulationParameterDictionary();
  expect(request).toHaveBeenCalledWith('/api/v1/simulation-parameter-dictionary', { cache: 'no-store' });
});

it('sends the selected draft as import context without accepting a private release from the UI', async () => {
  request.mockResolvedValue({ dictionaryVersion: 'a'.repeat(64), parameterCount: 1,
    requestPayload: { parameterDictionaryVersion: 'a'.repeat(64), parameters: [
      { inputName: 'COOLRATE', actualInputName: 'COOLRATE', parameterLabel: null, value: '-10.0D0' },
    ] }, unmappedInputNames: [] });
  await convertSimulationInputPayload('COOLRATE=-10.0D0', 'simulation-1');
  expect(request).toHaveBeenCalledWith('/api/v1/simulation-input-payloads', {
    method: 'POST', body: JSON.stringify({ content: 'COOLRATE=-10.0D0', simulationId: 'simulation-1' }),
  });
});
