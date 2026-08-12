import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runElectricPotentialAnalysis } from './electricPotentialSource';
import { ElectricPotentialPanel } from './ElectricPotentialPanel';

const hasCachedContentMock = vi.fn();

vi.mock('./electricPotentialSource', () => ({
  ELECTRIC_POTENTIAL_FIELD: 'ElectricPotential_V',
  ELECTRIC_POTENTIAL_SOURCE_FIELD: 'iP1',
  runElectricPotentialAnalysis: vi.fn(),
}));

vi.mock('./VtkRequestCache', () => ({
  useVtkRequestCache: () => ({
    hasContent: hasCachedContentMock,
  }),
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

function renderPanel(overrides: Partial<Parameters<typeof ElectricPotentialPanel>[0]> = {}) {
  const props: Parameters<typeof ElectricPotentialPanel>[0] = {
    resultId: 'result-1',
    timestep: 10000,
    fieldsAvailable: ['phase', 'iP1'],
    paneIndex: 0,
    isElectricPotentialActive: false,
    onConversionStateChange: vi.fn(),
    ...overrides,
  };

  render(<ElectricPotentialPanel {...props} />);
  return props;
}

describe('ElectricPotentialPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasCachedContentMock.mockReturnValue(false);
    vi.mocked(runElectricPotentialAnalysis).mockResolvedValue(completedState);
  });

  it('renders only the explicit conversion action without a result dialog', () => {
    renderPanel();

    expect(screen.getByRole('button', {
      name: 'Convert to Electro Chemical Potential Energy',
    })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('requires the exact iP1 source field and a current timestep', () => {
    const { rerender } = render(
      <ElectricPotentialPanel
        resultId="result-1"
        timestep={10000}
        fieldsAvailable={['phase', 'ip1']}
        paneIndex={0}
        isElectricPotentialActive={false}
        onConversionStateChange={vi.fn()}
      />,
    );
    const button = screen.getByRole('button', {
      name: 'Convert to Electro Chemical Potential Energy',
    });

    expect(button).toBeDisabled();

    rerender(
      <ElectricPotentialPanel
        resultId="result-1"
        timestep={null}
        fieldsAvailable={['iP1']}
        paneIndex={0}
        isElectricPotentialActive={false}
        onConversionStateChange={vi.fn()}
      />,
    );
    expect(button).toBeDisabled();
    expect(runElectricPotentialAnalysis).not.toHaveBeenCalled();
  });

  it('reports processing and completion for the existing viewer pane', async () => {
    let resolveConversion!: (value: typeof completedState) => void;
    vi.mocked(runElectricPotentialAnalysis).mockImplementation(() => new Promise(resolve => {
      resolveConversion = resolve;
    }));
    const onConversionStateChange = vi.fn();
    renderPanel({ paneIndex: 2, onConversionStateChange });
    const button = screen.getByRole('button', {
      name: 'Convert to Electro Chemical Potential Energy',
    });

    button.focus();
    fireEvent.click(button);

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(onConversionStateChange).toHaveBeenCalledWith({
      paneIndex: 2,
      resultId: 'result-1',
      timestep: 10000,
      status: 'processing',
    });
    expect(runElectricPotentialAnalysis).toHaveBeenCalledWith(
      'result-1',
      10000,
      expect.objectContaining({
        priority: 'high',
        signal: expect.any(AbortSignal),
      }),
    );

    await act(async () => {
      resolveConversion(completedState);
    });

    expect(onConversionStateChange).toHaveBeenLastCalledWith({
      paneIndex: 2,
      resultId: 'result-1',
      timestep: 10000,
      status: 'completed',
    });
    await waitFor(() => expect(button).toHaveFocus());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the loaded Dohyen field for the active viewer pane', () => {
    renderPanel({ isElectricPotentialActive: true });

    expect(screen.getByRole('button', {
      name: 'convert to previous field',
    })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loaded Dohyen field: ElectricPotential_V',
    );
  });

  it('restores the previous field without starting another Dohyen analysis', () => {
    const onConversionStateChange = vi.fn();
    renderPanel({
      fieldsAvailable: ['phase'],
      isElectricPotentialActive: true,
      onConversionStateChange,
    });

    fireEvent.click(screen.getByRole('button', {
      name: 'convert to previous field',
    }));

    expect(onConversionStateChange).toHaveBeenCalledWith({
      paneIndex: 0,
      resultId: 'result-1',
      timestep: 10000,
      status: 'restore',
    });
    expect(runElectricPotentialAnalysis).not.toHaveBeenCalled();
  });

  it('reactivates cached ElectricPotential content without repeating the analysis POST', () => {
    hasCachedContentMock.mockReturnValue(true);
    const onConversionStateChange = vi.fn();
    renderPanel({ onConversionStateChange });

    fireEvent.click(screen.getByRole('button', {
      name: 'Convert to Electro Chemical Potential Energy',
    }));

    expect(hasCachedContentMock).toHaveBeenCalledWith(
      'result-1',
      'ElectricPotential_V',
      10000,
      true,
    );
    expect(onConversionStateChange).toHaveBeenCalledWith({
      paneIndex: 0,
      resultId: 'result-1',
      timestep: 10000,
      status: 'activate-cached',
    });
    expect(runElectricPotentialAnalysis).not.toHaveBeenCalled();
  });
});
