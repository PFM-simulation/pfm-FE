import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest, getRequiredPfmApiBaseUrl } from '../apiClient';
import {
  cancelJob,
  createJobMonitorWebSocketUrl,
  getHistoricalJobInputFile,
  getHistoricalJobInputPayload,
  getJob,
  listJobEvents,
  listHistoricalJobInputs,
  listSimulationJobs,
  submitSimulationJob,
} from './jobs';

vi.mock('../apiClient', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'http://pfm.test'),
}));

describe('jobs API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRequiredPfmApiBaseUrl).mockReturnValue('http://pfm.test');
  });

  it('lists jobs for a simulation with encoded id and sync query', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] });

    await listSimulationJobs('sim/1', { sync: false });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim%2F1/jobs?sync=false');
  });

  it('gets jobs and events with encoded job id', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] });

    await getJob('job 1', { sync: true });
    await listJobEvents('job/1', { sync: false });

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/jobs/job%201?sync=true');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/jobs/job%2F1/events?sync=false');
  });

  it('passes job read timeout options without adding them to the query string', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] });

    await getJob('job 1', { sync: false }, { timeoutMs: 10000 });
    await listJobEvents('job/1', { sync: false }, { timeoutMs: 10000 });

    expect(apiRequest).toHaveBeenNthCalledWith(
      1,
      '/api/v1/jobs/job%201?sync=false',
      { timeoutMs: 10000 },
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      2,
      '/api/v1/jobs/job%2F1/events?sync=false',
      { timeoutMs: 10000 },
    );
  });

  it('submits a simulation job with required autoVisualization body', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ jobId: 'job-1', status: 'submitted' });

    await submitSimulationJob('sim/1', {
      title: 'Cooling comparison',
      description: 'Baseline',
      autoVisualization: false,
      mpiNodes: [],
    } as unknown as Parameters<typeof submitSimulationJob>[1]);

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim%2F1/jobs', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Cooling comparison',
        description: 'Baseline',
        autoVisualization: false,
        mpiNodes: [],
      }),
    });
  });

  it('trims title and omits empty description from the simulation job body', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ jobId: 'job-1', status: 'submitted' });

    await submitSimulationJob('sim/1', {
      title: '   Cooling comparison   ',
      autoVisualization: false,
      description: '   ',
    });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim%2F1/jobs', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Cooling comparison',
        description: null,
        autoVisualization: false,
      }),
    });
  });

  it('omits optional tdbFile when empty and excludes undefined parameters', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ jobId: 'job-1', status: 'submitted' });

    await submitSimulationJob('sim/1', {
      title: 'Cooling comparison',
      autoVisualization: false,
      tdbFile: '   ',
    });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim%2F1/jobs', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Cooling comparison',
        autoVisualization: false,
      }),
    });
  });

  it('serializes an exact TDB override only at job submission', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ jobId: 'job-1', status: 'submitted' });

    await submitSimulationJob('sim/1', {
      title: 'Cooling comparison',
      autoVisualization: false,
      tdbFile: ' AlSi.TDB ',
    });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/simulations/sim%2F1/jobs', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Cooling comparison',
        autoVisualization: false,
        tdbFile: 'AlSi.TDB',
      }),
    });
  });

  it('lists reusable jobs and reads their input file and canonical payload', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await listHistoricalJobInputs({ page: 2, pageSize: 100, title: 'cooling' });
    await getHistoricalJobInputFile('job/1');
    await getHistoricalJobInputPayload('job/1');

    expect(apiRequest).toHaveBeenNthCalledWith(
      1,
      '/api/v1/job-inputs?page=2&pageSize=100&title=cooling',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      2,
      '/api/v1/jobs/job%2F1/input',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      3,
      '/api/v1/jobs/job%2F1/input-payload',
    );
  });

  it('passes through a historical input payload with a null template version and a non-catalog alloy type', async () => {
    const response = {
      jobId: 'job-1',
      title: 'Cooling comparison',
      description: null,
      inputTemplate: 'retired_case_v0',
      alloyType: 'legacy_alloy',
      dictionaryVersion: 'dictionary-v1',
      inputTemplateVersion: null,
      tdbFile: 'Al2022_GIGA_pycalphad.TXT',
      parameterCount: 1,
      requestPayload: {
        simulationName: null,
        alloyType: 'legacy_alloy',
        inputTemplate: 'retired_case_v0',
        inputTemplateVersion: null,
        tdbFile: 'Al2022_GIGA_pycalphad.TXT',
        parameterDictionaryVersion: 'dictionary-v1',
        parameters: [{ parameterName: 'Cooling rate', occurrence: 1, value: '-10' }],
        mpiNodes: [],
      },
      unmappedInputNames: [],
    };
    vi.mocked(apiRequest).mockResolvedValue(response);

    await expect(getHistoricalJobInputPayload('job-1')).resolves.toEqual(response);
  });

  it('cancels a job through the cancel endpoint', async () => {
    const response = {
      jobId: 'job 1',
      status: 'cancelled' as const,
      cancelledAt: '2026-05-15T00:21:00.000Z',
    };
    vi.mocked(apiRequest).mockResolvedValue(response);

    await expect(cancelJob('job 1')).resolves.toEqual(response);

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/jobs/job%201/cancel', {
      method: 'POST',
    });
  });

  it('preserves stop_pending as a non-terminal cancel response', async () => {
    const response = {
      jobId: 'job-1',
      status: 'stop_pending' as const,
      cancelledAt: null,
    };
    vi.mocked(apiRequest).mockResolvedValue(response);

    await expect(cancelJob('job-1')).resolves.toEqual(response);
  });

  it('builds an encoded job monitor WebSocket URL without exposing the token elsewhere', () => {
    expect(createJobMonitorWebSocketUrl('job 1', {
      accessToken: 'unit-test-access-token-not-a-credential',
      sync: false,
    })).toBe(
      'ws://pfm.test/api/v1/jobs/job%201/monitor/ws?accessToken=unit-test-access-token-not-a-credential&sync=false',
    );
  });

  it('uses wss for an https API origin', () => {
    vi.mocked(getRequiredPfmApiBaseUrl).mockReturnValue('https://pfm.test');

    expect(createJobMonitorWebSocketUrl('job/1', {
      accessToken: 'unit-test-access-token-not-a-credential',
      sync: true,
    })).toBe(
      'wss://pfm.test/api/v1/jobs/job%2F1/monitor/ws?accessToken=unit-test-access-token-not-a-credential&sync=true',
    );
  });

});
