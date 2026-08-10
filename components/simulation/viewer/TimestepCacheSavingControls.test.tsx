import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { TimestepCacheSavingControls } from './TimestepCacheSavingControls';

describe('TimestepCacheSavingControls', () => {
  it('commits the interval and multiplier independently', () => {
    const onIntervalChange = vi.fn();
    const onMultiplierChange = vi.fn();
    render(
      <TimestepCacheSavingControls
        interval={1}
        multiplier={5}
        maxMultiplier={100}
        onIntervalChange={onIntervalChange}
        onMultiplierChange={onMultiplierChange}
      />,
    );

    const intervalInput = screen.getByRole('spinbutton', { name: 'Interval' });
    const multiplierInput = screen.getByRole('spinbutton', { name: 'Multiplier' });
    fireEvent.change(intervalInput, { target: { value: '3' } });
    fireEvent.keyDown(intervalInput, { key: 'Enter' });
    fireEvent.change(multiplierInput, { target: { value: '9' } });
    fireEvent.blur(multiplierInput);

    expect(onIntervalChange).toHaveBeenCalledWith(3);
    expect(onMultiplierChange).toHaveBeenCalledWith(9);
  });

  it('clamps a multiplier that exceeds the supported cache window maximum', () => {
    const onMultiplierChange = vi.fn();
    render(
      <TimestepCacheSavingControls
        interval={1}
        multiplier={5}
        maxMultiplier={100}
        onIntervalChange={vi.fn()}
        onMultiplierChange={onMultiplierChange}
      />,
    );

    const multiplierInput = screen.getByRole('spinbutton', { name: 'Multiplier' });
    fireEvent.change(multiplierInput, { target: { value: '101' } });
    fireEvent.blur(multiplierInput);

    expect(multiplierInput).toHaveValue(100);
    expect(onMultiplierChange).toHaveBeenCalledWith(100);
    expect(screen.getByRole('status')).toHaveTextContent('100');
    expect(screen.getByText(/200 MiB/)).toBeInTheDocument();
  });

  it('reports invalid keyboard input without changing the cache preference', () => {
    const onIntervalChange = vi.fn();
    render(
      <TimestepCacheSavingControls
        interval={1}
        multiplier={5}
        maxMultiplier={100}
        onIntervalChange={onIntervalChange}
        onMultiplierChange={vi.fn()}
      />,
    );

    const intervalInput = screen.getByRole('spinbutton', { name: 'Interval' });
    fireEvent.change(intervalInput, { target: { value: '0' } });
    fireEvent.keyDown(intervalInput, { key: 'Enter' });

    expect(intervalInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(onIntervalChange).not.toHaveBeenCalled();
  });
});
