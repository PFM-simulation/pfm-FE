import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, createApiErrorFromResponse } from '@/lib/apiClient';
import { getSimulationInputTemplate, previewSimulationInput } from '@/lib/api/simulations';
import {
  buildSimulationInputPreviewBody,
  canPreviewSavedSimulationInput,
  getEditableCanonicalSimulationParameters,
  getStoredTemplateSimulationId,
} from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import { parameterSnapshot } from './fixtures/parameterContract';

vi.mock('@/lib/apiClient', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/apiClient')>(),
  apiRequest: vi.fn(),
}));
beforeEach(() => vi.mocked(apiRequest).mockReset());

describe('stored runtime input preview context', () => {
  const stored = parameterSnapshot([['COOLRATE', '-20.0D0']]);
  const editable = getEditableCanonicalSimulationParameters(stored)!;

  it('passes the simulation identity without accepting client release provenance', async () => {
    const body = buildSimulationInputPreviewBody(editable, {
      simulationTitle: 'Al Fe', simulationId: 'owned-simulation',
    })!;
    await previewSimulationInput({ ...body, runtimeReleaseId: 'forged' } as typeof body);
    const [, request] = vi.mocked(apiRequest).mock.calls[0];
    const serialized = JSON.parse(request!.body as string);
    expect(serialized.simulationId).toBe('owned-simulation');
    expect(serialized.parameters[0].value).toBe('-20.0D0');
    expect(serialized).not.toHaveProperty('runtimeReleaseId');
    expect(serialized).not.toHaveProperty('_runtimeReleaseId');
  });

  it('keeps standalone previews on the existing request contract', async () => {
    await previewSimulationInput(buildSimulationInputPreviewBody(editable, { simulationTitle: null })!);
    expect(JSON.parse(vi.mocked(apiRequest).mock.calls[0][1]!.body as string))
      .not.toHaveProperty('simulationId');
  });

  it('does not retry unrelated validation failures without simulationId', async () => {
    const error = new ApiError(422, { error: {
      code: 'VALIDATION_ERROR', message: 'Invalid request',
      details: { validationErrors: [{ sourceField: 'body.parameters.0.value', reason: 'value_error' }] },
    } });
    vi.mocked(apiRequest).mockRejectedValueOnce(error);

    await expect(previewSimulationInput(buildSimulationInputPreviewBody(editable, {
      simulationTitle: 'Al Fe', simulationId: 'owned-simulation',
    })!)).rejects.toBe(error);
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('retries without simulationId when the API forbids only that field', async () => {
    const error = await createApiErrorFromResponse(new Response(JSON.stringify({ detail: [{
      type: 'extra_forbidden', loc: ['body', 'simulationId'], msg: 'Extra inputs are not permitted',
      input: 'owned-simulation',
    }] }), { status: 422 }));
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(error)
      .mockResolvedValue({ preview: 'AA_PFM_input.TXT' });

    const body = buildSimulationInputPreviewBody(editable, {
      simulationTitle: 'Al Fe', simulationId: 'owned-simulation',
    })!;
    await expect(previewSimulationInput(body)).resolves.toEqual({ preview: 'AA_PFM_input.TXT' });
    await expect(previewSimulationInput(body)).resolves.toEqual({ preview: 'AA_PFM_input.TXT' });

    const requests = vi.mocked(apiRequest).mock.calls.map(([, options]) => JSON.parse(options!.body as string));
    expect(requests).toHaveLength(3);
    expect(requests[0].simulationId).toBe('owned-simulation');
    expect(requests[1]).not.toHaveProperty('simulationId');
    expect(requests[2]).not.toHaveProperty('simulationId');
    expect(requests[1].parameters).toEqual(requests[0].parameters);
  });

  it('requests the owning simulation template separately from the live catalog', async () => {
    await getSimulationInputTemplate('aluminum-default', 'simulation/one');
    await getSimulationInputTemplate('aluminum-default');
    expect(vi.mocked(apiRequest).mock.calls.map(([path]) => path)).toEqual([
      '/api/v1/simulation-input-templates/aluminum-default?simulationId=simulation%2Fone',
      '/api/v1/simulation-input-templates/aluminum-default',
    ]);
  });

  it('uses the stored template while editing values in the same contract', () => {
    const changedValues = { ...editable, parameters: [{ ...editable.parameters[0], value: '-50' }] };
    expect(getStoredTemplateSimulationId(changedValues, stored, 'owned-simulation'))
      .toBe('owned-simulation');
  });

  it.each([
    { inputTemplate: 'another-case' },
    { inputTemplateVersion: 'new-template' },
    { parameterDictionaryVersion: 'new-dictionary' },
    { alloyType: 'ndfeb' as const },
    { parameters: [] },
  ])('keeps a deliberate new template choice separate: %j', changes => {
    expect(getStoredTemplateSimulationId({ ...editable, ...changes }, stored, 'owned-simulation'))
      .toBeNull();
  });

  it('does not infer a saved context from a title or an absent snapshot', () => {
    expect(getStoredTemplateSimulationId(editable, {}, 'owned-simulation')).toBeNull();
    expect(getStoredTemplateSimulationId(editable, stored, null)).toBeNull();
  });
});

describe('saved input review before execution approval', () => {
  const stored = parameterSnapshot([['COOLRATE', '-20']]);

  it('allows a populated canonical draft awaiting only LLM execution validation', () => {
    expect(canPreviewSavedSimulationInput(stored, ['llmValidation'])).toBe(true);
    expect(canPreviewSavedSimulationInput(stored, [])).toBe(true);
  });

  it.each([['parameters.0.value'], ['PH1'], ['llmValidation', 'parameters.0.value']])(
    'keeps actual missing input requirements blocking: %j', (...missing) => {
      expect(canPreviewSavedSimulationInput(stored, missing)).toBe(false);
    },
  );

  it('does not render an empty skeleton or noncanonical input', () => {
    expect(canPreviewSavedSimulationInput(parameterSnapshot([['COOLRATE', null]]), [])).toBe(false);
    expect(canPreviewSavedSimulationInput({}, [])).toBe(false);
  });

  it.each(['REQUIRED_MISSING', 'INVALID'])('honors server diagnostic %s even without a missing path', status => {
    const parameters = [{ ...(stored.parameters as Array<Record<string, unknown>>)[0],
      diagnostic: { status, source: 'USER', reasonCode: 'INPUT_INVALID', message: '검증 필요' } }];
    expect(canPreviewSavedSimulationInput({ ...stored, parameters }, ['llmValidation'])).toBe(false);
  });
});
