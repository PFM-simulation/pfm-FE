import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  createSimulation,
  getSimulation,
  getSimulationInputPreview,
  getThermodynamicDatabaseCapabilities,
  getThermodynamicDatabasePreview,
  getThermodynamicDatabases,
  getSimulationInputTemplate,
  getSimulationParameterDictionary,
  listSimulationInputTemplates,
  listSimulationJobs,
  listSimulationResults,
  listSimulations,
  replaceManualSimulationParameters,
  submitSimulationJob,
  updateSimulation,
} from './simulations';

vi.mock('../apiClient', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'http://pfm.test'),
}));

describe('simulations API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists simulations with query params', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [], page: 1, size: 20, total: 0 });

    await listSimulations({ status: 'ready', page: 1, size: 20 });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations?status=ready&page=1&size=20');
  });

  it('creates simulations with optional chat-session and historical-source ids', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ simulationId: 'sim 1' });

    await createSimulation({ title: 'Manual' });
    await createSimulation({ title: 'Chat-linked', chatSessionId: 'session-1' });
    await createSimulation({ title: 'Imported', chatSessionId: 'session-1', sourceJobId: 'job-1' });
    await getSimulation('sim/1');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulations', {
      method: 'POST',
      body: JSON.stringify({ title: 'Manual' }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/simulations', {
      method: 'POST',
      body: JSON.stringify({ title: 'Chat-linked', chatSessionId: 'session-1' }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/simulations', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Imported',
        chatSessionId: 'session-1',
        sourceJobId: 'job-1',
      }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(4, '/api/v1/simulations/sim%2F1');
  });

  it('keeps PATCH as an opaque legacy typed-snapshot boundary', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ simulationId: 'sim-1' });
    const legacyParameters = {
      contract: { kind: 'typed' },
      coolingRate: 5,
      unknownLegacyField: 42,
    };

    await updateSimulation('sim/1', { parameters: legacyParameters });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim%2F1', {
      method: 'PATCH',
      body: JSON.stringify({ parameters: legacyParameters }),
    });
  });

  it('does not normalize or discard the latest manual dictionary snapshot on detail reads', async () => {
    const manualSnapshot = {
      contract: 'lab_parameter_dictionary_v1',
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: 'template-v1',
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
        { parameterName: 'Phase', occurrence: 2, value: null },
      ],
    };
    vi.mocked(apiRequest).mockResolvedValue({
      simulationId: 'sim-1',
      title: 'Manual',
      status: 'ready',
      chatSessionId: null,
      simulationType: null,
      alloySystem: null,
      composition: null,
      parameters: manualSnapshot,
      isExecutable: true,
      missingFields: [],
      createdAt: '2026-07-25T00:00:00Z',
      updatedAt: '2026-07-25T00:00:00Z',
    });

    const detail = await getSimulation('sim-1');

    expect(detail.parameters).toEqual(manualSnapshot);
  });

  it('gets the dynamic Lab parameter dictionary and input templates', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await getSimulationParameterDictionary();
    await listSimulationInputTemplates();
    await getSimulationInputTemplate('Al Si/template');
    await getThermodynamicDatabases();
    await getThermodynamicDatabaseCapabilities('NI ALLOY/SHORT.tdb');
    await getThermodynamicDatabasePreview('NI ALLOY/SHORT.tdb');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulation-parameter-dictionary');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/simulation-input-templates');
    expect(apiRequest).toHaveBeenNthCalledWith(
      3,
      '/api/v1/simulation-input-templates/Al%20Si%2Ftemplate',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(4, '/api/v1/thermodynamic-databases');
    expect(apiRequest).toHaveBeenNthCalledWith(
      5,
      '/api/v1/thermodynamic-databases/NI%20ALLOY%2FSHORT.tdb/capabilities',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      6,
      '/api/v1/thermodynamic-databases/NI%20ALLOY%2FSHORT.tdb/preview',
    );
  });

  it('replaces the full manual snapshot through PUT without leaking inputName metadata', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ simulationId: 'sim-1' });

    await replaceManualSimulationParameters('sim/1', {
      alloyType: 'aluminum',
      inputTemplate: 'alsi_dendritic',
      inputTemplateVersion: null,
      parameterDictionaryVersion: 'dictionary-v1',
      parameters: [
        {
          parameterName: 'Cooling rate',
          occurrence: 1,
          value: '5.0E+00',
          inputName: 'COOLRATE',
        } as never,
        { parameterName: 'Phase', occurrence: 2, value: null },
      ],
    });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim%2F1/parameters', {
      method: 'PUT',
      body: JSON.stringify({
        alloyType: 'aluminum',
        inputTemplate: 'alsi_dendritic',
        inputTemplateVersion: null,
        parameterDictionaryVersion: 'dictionary-v1',
        parameters: [
          { parameterName: 'Cooling rate', occurrence: 1, value: '5.0E+00' },
          { parameterName: 'Phase', occurrence: 2, value: null },
        ],
      }),
    });
  });

  it('fetches input preview and submits jobs', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await getSimulationInputPreview('sim 1');
    await submitSimulationJob('sim 1', {
      title: 'Manual run',
      autoVisualization: false,
    });

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulations/sim%201/input-preview');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/simulations/sim%201/jobs', {
      method: 'POST',
      body: JSON.stringify({ title: 'Manual run', autoVisualization: false }),
    });
  });

  it('keeps job/result wrapper exports compatible', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] });

    await listSimulationJobs('sim 1', { sync: false });
    await listSimulationResults('sim 1');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulations/sim%201/jobs?sync=false');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/simulations/sim%201/results');
  });
});
