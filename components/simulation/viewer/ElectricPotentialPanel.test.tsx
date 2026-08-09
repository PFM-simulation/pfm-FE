import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runElectricPotentialAnalysis } from './electricPotentialSource';
import { ElectricPotentialPanel } from './ElectricPotentialPanel';

vi.mock('./electricPotentialSource', () => ({
  runElectricPotentialAnalysis: vi.fn(),
}));

const completedState = {
  outputTimestep: 10000,
  physicalTime: null,
  status: 'completed' as const,
  createdAt: '2026-08-07T00:00:00Z',
  updatedAt: '2026-08-07T00:00:01Z',
  startedAt: null,
  completedAt: '2026-08-07T00:00:01Z',
  errorCode: null,
  errorMessage: null,
};

describe('ElectricPotentialPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(runElectricPotentialAnalysis).mockResolvedValue(completedState);
  });

  it('renders only the electrochemical potential energy conversion button', () => {
    const { container } = render(
      <ElectricPotentialPanel resultId="result-1" timestep={10000} onConverted={vi.fn()} />,
    );

    expect(screen.getByRole('button', {
      name: 'convert to electrochemical potential energy',
    })).toBeInTheDocument();
    expect(container.children).toHaveLength(1);
    expect(container.querySelector('img, section, figure')).toBeNull();
  });

  it('disables conversion until a result and current timestep exist', () => {
    render(<ElectricPotentialPanel resultId="result-1" timestep={null} onConverted={vi.fn()} />);

    expect(screen.getByRole('button', {
      name: 'convert to electrochemical potential energy',
    })).toBeDisabled();
    expect(runElectricPotentialAnalysis).not.toHaveBeenCalled();
  });

  it('runs the current timestep and hands it to the existing viewer', async () => {
    const onConverted = vi.fn();
    render(
      <ElectricPotentialPanel
        resultId="result-1"
        timestep={10000}
        onConverted={onConverted}
      />,
    );

    fireEvent.click(screen.getByRole('button', {
      name: 'convert to electrochemical potential energy',
    }));

    await waitFor(() => expect(onConverted).toHaveBeenCalledWith(10000));
    expect(runElectricPotentialAnalysis).toHaveBeenCalledWith(
      'result-1',
      10000,
      expect.objectContaining({
        priority: 'high',
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it('restores keyboard focus after conversion completes', async () => {
    let resolveConversion!: (value: typeof completedState) => void;
    vi.mocked(runElectricPotentialAnalysis).mockImplementation(() => new Promise(resolve => {
      resolveConversion = resolve;
    }));
    render(
      <ElectricPotentialPanel
        resultId="result-1"
        timestep={10000}
        onConverted={vi.fn()}
      />,
    );
    const button = screen.getByRole('button', {
      name: 'convert to electrochemical potential energy',
    });

    button.focus();
    fireEvent.click(button);
    expect(button).toBeDisabled();

    await act(async () => {
      resolveConversion(completedState);
    });

    await waitFor(() => expect(button).toHaveFocus());
  });
});
