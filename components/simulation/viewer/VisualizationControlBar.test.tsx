import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { VisualizationControlBar } from './VisualizationControlBar';

const handlers = {
  onFieldChange: vi.fn(),
  onColormapChange: vi.fn(),
  onTimestepCommit: vi.fn(),
  onCameraAction: vi.fn(),
  onScreenshotDownload: vi.fn(),
};

function renderControlBar(
  overrides: Partial<ComponentProps<typeof VisualizationControlBar>> = {},
) {
  return render(
    <VisualizationControlBar
      fieldsAvailable={['phase', 'temperature']}
      selectedField="phase"
      selectedColormap="coolwarm"
      currentTimestep={2}
      totalTimesteps={10}
      disabled={false}
      pendingAction={null}
      error={null}
      {...handlers}
      {...overrides}
    />,
  );
}

describe('VisualizationControlBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('emits field and colormap change intents without calling the API itself', async () => {
    const user = userEvent.setup();
    renderControlBar();

    const comboboxes = screen.getAllByRole('combobox');
    await user.click(comboboxes[0]);
    await user.click(await screen.findByRole('option', { name: 'temperature' }));

    await user.click(comboboxes[1]);
    await user.click(await screen.findByRole('option', { name: 'viridis' }));

    expect(handlers.onFieldChange).toHaveBeenCalledWith('temperature');
    expect(handlers.onColormapChange).toHaveBeenCalledWith('viridis');
  });

  it('validates timestep range before committing a timestep', async () => {
    const user = userEvent.setup();
    renderControlBar();

    const timestepInput = screen.getByRole('textbox');
    await user.clear(timestepInput);
    await user.type(timestepInput, '20');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(screen.getByText('Enter an integer timestep between 0 and 9 inclusive.')).toBeInTheDocument();
    expect(handlers.onTimestepCommit).not.toHaveBeenCalled();

    await user.clear(timestepInput);
    await user.type(timestepInput, '7');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(handlers.onTimestepCommit).toHaveBeenCalledWith(7);
  });

  it('emits camera and screenshot actions as user intents', async () => {
    const user = userEvent.setup();
    renderControlBar();

    await user.click(screen.getByTitle('Reset camera'));
    await user.click(screen.getByTitle('Rotate camera left'));
    await user.click(screen.getByTitle('Zoom in'));
    await user.click(screen.getByTitle('Download PNG screenshot'));

    expect(handlers.onCameraAction).toHaveBeenNthCalledWith(1, 'camera-reset');
    expect(handlers.onCameraAction).toHaveBeenNthCalledWith(2, 'rotate-left');
    expect(handlers.onCameraAction).toHaveBeenNthCalledWith(3, 'zoom-in');
    expect(handlers.onScreenshotDownload).toHaveBeenCalledTimes(1);
  });

  it('locks every control while disabled or pending', async () => {
    const user = userEvent.setup();
    renderControlBar({ disabled: true });

    const buttons = screen.getAllByRole('button');
    buttons.forEach((button) => {
      expect(button).toBeDisabled();
    });

    const comboboxes = screen.getAllByRole('combobox');
    comboboxes.forEach((combobox) => {
      expect(combobox).toBeDisabled();
    });

    await user.click(screen.getByTitle('Reset camera'));
    expect(handlers.onCameraAction).not.toHaveBeenCalled();
  });

  it('shows the pending action spinner and inline action error without closing the viewer surface', () => {
    renderControlBar({
      pendingAction: 'screenshot',
      error: '스크린샷 다운로드에 실패했습니다.',
    });

    expect(screen.getByText('스크린샷 다운로드에 실패했습니다.')).toBeInTheDocument();
    expect(within(screen.getByTitle('Download PNG screenshot')).getByText('PNG')).toBeInTheDocument();
  });
});
