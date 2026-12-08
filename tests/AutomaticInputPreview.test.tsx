import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '@/lib/apiClient';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { previewSimulationInput, type SimulationInputPreviewBody } from '@/lib/api/simulations';

vi.mock('@/lib/apiClient', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/apiClient')>(),
  apiRequest: vi.fn(),
}));

const body: SimulationInputPreviewBody = {
  simulationId: 'owned-simulation', simulationName: 'ExistingInput', alloyType: 'aluminum',
  inputTemplate: 'alsi_dendritic', inputTemplateVersion: 'b'.repeat(64),
  parameterDictionaryVersion: 'a'.repeat(64), tdbFile: null, mpiNodes: [],
  parameters: [{ inputName: 'TUNDER', actualInputName: 'TUNDER', parameterLabel: null, value: '12.5D0' }],
};
const invalid = () => new ApiError(422, { error: {
  code: 'SIMULATION_INPUT_VALIDATION_ERROR', message: 'Removed input; use null',
  details: { reason: 'ignored_by_input_reader', invalidFields: ['parameters.0.value'], retryable: false },
} });

beforeEach(() => {
  notifyAuthSessionChanged();
  vi.mocked(apiRequest).mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('automatic input preview requests', () => {
  it.each([375, 1440])('does not resend identical 422 input on %spx state refreshes', async width => {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    const error = invalid();
    vi.mocked(apiRequest).mockRejectedValue(error);
    const first = previewSimulationInput(body, { refreshRevision: 0 });
    const repeated = previewSimulationInput(structuredClone(body), { refreshRevision: 0 });
    const results = await Promise.allSettled([first, repeated]);
    expect(results).toEqual([{ status: 'rejected', reason: error }, { status: 'rejected', reason: error }]);
    await expect(previewSimulationInput(structuredClone(body), { refreshRevision: 0 })).rejects.toBe(error);
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(error.details?.invalidFields).toEqual(['parameters.0.value']);
  });

  it('retries after null correction or an explicit refresh revision', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(invalid()).mockResolvedValue({ preview: 'rendered' });
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).rejects.toBeInstanceOf(ApiError);
    const corrected = { ...body, parameters: [{ ...body.parameters[0], value: null }] };
    await expect(previewSimulationInput(corrected, { refreshRevision: 0 })).resolves.toEqual({ preview: 'rendered' });
    await expect(previewSimulationInput(body, { refreshRevision: 1 })).resolves.toEqual({ preview: 'rendered' });
    expect(apiRequest).toHaveBeenCalledTimes(3);
    expect(JSON.parse(vi.mocked(apiRequest).mock.calls[1][1]!.body as string).parameters[0].value).toBeNull();
  });

  it.each([401, 403, 409, 500, 503])('does not retain %s failures', async status => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError(status, { error: { code: 'FAILED', message: 'Failure' } }))
      .mockResolvedValue({ preview: 'recovered' });
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).rejects.toBeInstanceOf(ApiError);
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).resolves.toEqual({ preview: 'recovered' });
    expect(apiRequest).toHaveBeenCalledTimes(2);
  });

  it('shares in-flight work but does not cache successful previews', async () => {
    let complete!: (value: { preview: string }) => void;
    vi.mocked(apiRequest).mockReturnValueOnce(new Promise(resolve => { complete = resolve; }))
      .mockResolvedValue({ preview: 'new' });
    const first = previewSimulationInput(body, { refreshRevision: 0 });
    const second = previewSimulationInput(body, { refreshRevision: 0 });
    expect(apiRequest).toHaveBeenCalledTimes(1);
    complete({ preview: 'first' });
    expect(await Promise.all([first, second])).toEqual([{ preview: 'first' }, { preview: 'first' }]);
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).resolves.toEqual({ preview: 'new' });
    expect(apiRequest).toHaveBeenCalledTimes(2);
  });

  it('clears private failure state when the login session changes', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(invalid()).mockResolvedValue({ preview: 'new session' });
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).rejects.toBeInstanceOf(ApiError);
    notifyAuthSessionChanged();
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).resolves.toEqual({ preview: 'new session' });
    expect(apiRequest).toHaveBeenCalledTimes(2);
  });

  it('leaves explicit uncached calls available after an automatic validation error', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(invalid()).mockResolvedValue({ preview: 'explicit' });
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).rejects.toBeInstanceOf(ApiError);
    await expect(previewSimulationInput(body)).resolves.toEqual({ preview: 'explicit' });
    expect(apiRequest).toHaveBeenCalledTimes(2);
  });

  it('never shares private failure state on the server', async () => {
    vi.stubGlobal('window', undefined);
    vi.mocked(apiRequest).mockRejectedValue(invalid());
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).rejects.toBeInstanceOf(ApiError);
    await expect(previewSimulationInput(body, { refreshRevision: 0 })).rejects.toBeInstanceOf(ApiError);
    expect(apiRequest).toHaveBeenCalledTimes(2);
  });
});
