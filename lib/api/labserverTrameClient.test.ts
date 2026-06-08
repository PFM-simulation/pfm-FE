import { describe, expect, it, vi } from 'vitest';

import { LabserverTrameClient } from './labserverTrameClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('LabserverTrameClient', () => {
  it('builds PNG and interactive viewer URLs against the gateway base', () => {
    const client = new LabserverTrameClient({ gatewayBaseUrl: 'https://gw.example.com/' });
    expect(client.pngViewerUrl('viz_1')).toBe('https://gw.example.com/api/v1/trame/viewer/viz_1');
    expect(client.interactiveViewerUrl('viz_1')).toBe(
      'https://gw.example.com/api/v1/trame/viewer/viz_1?mode=trame',
    );
  });

  it('uses viewerBaseUrl for browser-loaded URLs and gatewayBaseUrl for fetch requests', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ field: 'TEMP' })) as unknown as typeof fetch;
    const client = new LabserverTrameClient({
      gatewayBaseUrl: '/internal-lab-gateway',
      viewerBaseUrl: 'https://gw.example.com/',
      fetchImpl,
    });

    expect(client.pngViewerUrl('viz_1')).toBe('https://gw.example.com/api/v1/trame/viewer/viz_1');
    expect(client.interactiveViewerUrl('viz_1')).toBe(
      'https://gw.example.com/api/v1/trame/viewer/viz_1?mode=trame',
    );

    await client.getViewState('viz_1');

    expect(fetchImpl).toHaveBeenCalledWith(
      '/internal-lab-gateway/api/v1/trame/api/v1/sessions/viz_1/view-state',
      expect.any(Object),
    );
  });

  it('setField/setColormap/setTimestep POST to the correct session endpoints', async () => {
    const calls: { url: string; method?: string; body?: string }[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method, body: init?.body as string });
      return jsonResponse({ ok: true });
    }) as unknown as typeof fetch;

    const client = new LabserverTrameClient({ gatewayBaseUrl: 'https://gw', fetchImpl });
    await client.setField('viz_1', 'TEMP');
    await client.setColormap('viz_1', 'viridis');
    await client.setTimestep('viz_1', 7);

    expect(calls[0].url).toBe('https://gw/api/v1/trame/api/v1/sessions/viz_1/field');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].body).toBe(JSON.stringify({ field: 'TEMP' }));
    expect(calls[1].url).toBe('https://gw/api/v1/trame/api/v1/sessions/viz_1/colormap');
    expect(calls[2].body).toBe(JSON.stringify({ timestep: 7 }));
  });

  it('resolveViewerMode returns interactive on 200', async () => {
    const fetchImpl = vi.fn(async () => new Response('<html></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    })) as unknown as typeof fetch;

    const client = new LabserverTrameClient({ gatewayBaseUrl: 'https://gw', fetchImpl });
    const resolution = await client.resolveViewerMode('viz_1');
    expect(resolution.mode).toBe('interactive');
    expect(resolution.iframeUrl).toContain('?mode=trame');
  });

  it('resolveViewerMode falls back to png on 503', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ detail: 'trame disabled' }, 503)) as unknown as typeof fetch;

    const client = new LabserverTrameClient({ gatewayBaseUrl: 'https://gw', fetchImpl });
    const resolution = await client.resolveViewerMode('viz_1');
    expect(resolution.mode).toBe('png');
    expect(resolution.fallbackReason?.status).toBe(503);
    expect(resolution.fallbackReason?.kind).toBe('feature_unavailable');
  });

  it('pollExportJob resolves once the job reaches a terminal status', async () => {
    let call = 0;
    const fetchImpl = vi.fn(async () => {
      call += 1;
      if (call < 3) return jsonResponse({ job_id: 'exp_1', status: 'running', progress: 0.5 });
      return jsonResponse({ job_id: 'exp_1', status: 'completed', progress: 1 });
    }) as unknown as typeof fetch;

    const client = new LabserverTrameClient({ gatewayBaseUrl: 'https://gw', fetchImpl });
    const updates: string[] = [];
    const finished = await client.pollExportJob('exp_1', {
      intervalMs: 1,
      onUpdate: (j) => updates.push(j.status),
    });

    expect(finished.status).toBe('completed');
    expect(updates).toContain('running');
    expect(updates[updates.length - 1]).toBe('completed');
  });

  it('classifies a 400 response as a user_input error', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ detail: 'bad field' }, 400)) as unknown as typeof fetch;
    const client = new LabserverTrameClient({ gatewayBaseUrl: 'https://gw', fetchImpl });

    await expect(client.getViewState('viz_1')).rejects.toMatchObject({
      kind: 'user_input',
      status: 400,
    });
  });
});
