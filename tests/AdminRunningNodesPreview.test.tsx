import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ContextInformationDisclosure } from '@/components/simulation/workbench/ContextInformationDisclosure';
import { useAdminRunningNodesPreview } from '@/components/simulation/workbench/useAdminRunningNodesPreview';
import { getAdminSimulationRunningNodes } from '@/lib/api/admin';
import { apiRequest } from '@/lib/apiClient';
import { getRunningJobNodeNames } from '@/components/pages/simulation/simulation2/workflowMappers';

vi.mock('@/lib/apiClient', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn(),
}));

function Preview({ enabled }: { enabled: boolean }) {
  const preview = useAdminRunningNodesPreview({
    simulationId: 'selected-simulation', ownerUserId: 'owner', enabled,
  });
  return (
    <ContextInformationDisclosure onPreviewOpen={preview.load} previewLabel="시각화 정보">
      <p>{preview.status === 'loading' ? '확인 중...' : preview.nodes.join(', ') || '실행 중인 노드가 없습니다.'}</p>
    </ContextInformationDisclosure>
  );
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('admin Simulation running nodes preview', () => {
  it('projects distinct confirmed nodes from running Jobs for the owner view', () => {
    expect(getRunningJobNodeNames([
      { status: 'running', mpiNodes: ['i003:5', 'i004:2'] },
      { status: 'running', mpiNodes: ['i003:1'] },
      { status: 'completed', mpiNodes: ['i005:4'] },
      { status: 'pending', mpiNodes: [] },
    ])).toEqual(['i003', 'i004']);
  });

  it('reads a later filtered page and returns the selected Simulation nodes', async () => {
    vi.mocked(apiRequest)
      .mockResolvedValueOnce({ items: Array.from({ length: 100 }, (_, index) => ({ simulationId: `other-${index}`, runningNodes: [] })) })
      .mockResolvedValueOnce({ items: [{ simulationId: 'selected-simulation', runningNodes: ['i003', 'i004'] }] });

    const nodes = await getAdminSimulationRunningNodes('selected-simulation', 'owner');

    expect(nodes).toEqual(['i003', 'i004']);
    expect(apiRequest).toHaveBeenNthCalledWith(1,
      '/api/v1/admin/simulations?status=running&userId=owner&page=1&size=100', {});
    expect(apiRequest).toHaveBeenNthCalledWith(2,
      '/api/v1/admin/simulations?status=running&userId=owner&page=2&size=100', {});
  });

  it('loads only when the PC administrator hovers or focuses the info button', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [{ simulationId: 'selected-simulation', runningNodes: ['i003'] }] });
    const view = render(<Preview enabled={false} />);
    const button = screen.getByRole('button', { name: '시각화 정보' });
    fireEvent.mouseEnter(button.parentElement!);
    expect(apiRequest).not.toHaveBeenCalled();

    view.rerender(<Preview enabled />);
    expect(apiRequest).not.toHaveBeenCalled();
    fireEvent.mouseEnter(button.parentElement!);
    await waitFor(() => expect(screen.getByText('i003')).toBeTruthy());
    expect(apiRequest).toHaveBeenCalledTimes(1);

    fireEvent.focus(button);
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
  });
});
