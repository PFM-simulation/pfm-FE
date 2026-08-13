import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ProfileResolutionControl } from './ProfileResolutionControl';

function renderControl(overrides: Partial<Parameters<typeof ProfileResolutionControl>[0]> = {}) {
  const props: Parameters<typeof ProfileResolutionControl>[0] = {
    idPrefix: 'profile-test',
    draft: '100',
    appliedResolution: 100,
    samplingPattern: 'sample-uniformly',
    metrics: {
      sampleCount: 101,
      intervalCount: 100,
      segmentLength: 10,
      targetSpacing: 0.1,
      uniqueSupportPointCount: 12,
      samplingMethod: 'cell-interpolated',
    },
    samplingMethod: 'cell-interpolated',
    renderedModelSampled: false,
    onDraftChange: vi.fn(),
    onApply: vi.fn(),
    onSamplingPatternChange: vi.fn(),
    ...overrides,
  };

  render(<ProfileResolutionControl {...props} />);
  return props;
}

describe('ProfileResolutionControl', () => {
  it('explains ParaView uniform Resolution and automatic point interpolation', () => {
    renderControl();

    expect(screen.getByRole('spinbutton', { name: 'Resolution' })).toHaveValue(100);
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('0.1')).toBeInTheDocument();
    expect(screen.getByText('Interpolated point data')).toBeInTheDocument();
    expect(screen.getByText('Number of uniform line segments. Sample points = Resolution + 1.')).toBeInTheDocument();
  });

  it('applies a valid Resolution on Enter and rejects an out-of-range draft', () => {
    const validProps = renderControl({ draft: '250', appliedResolution: 100 });
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Resolution' }), { key: 'Enter' });
    expect(validProps.onApply).toHaveBeenCalledWith(250);

    const invalidProps = renderControl({
      idPrefix: 'profile-invalid',
      draft: '501',
      appliedResolution: 100,
    });
    const inputs = screen.getAllByRole('spinbutton', { name: 'Resolution' });
    expect(inputs[1]).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Choose a value from 1 to 500.')).toBeInTheDocument();
    fireEvent.keyDown(inputs[1], { key: 'Enter' });
    expect(invalidProps.onApply).not.toHaveBeenCalled();
  });

  it('switches to a grid-derived pattern and hides the Uniform-only input', () => {
    const props = renderControl();

    expect(screen.getByRole('group', { name: 'Sampling pattern' })).toHaveAttribute(
      'data-orientation',
      'vertical',
    );
    fireEvent.click(screen.getByRole('radio', { name: 'At Cell Boundaries' }));
    expect(props.onSamplingPatternChange).toHaveBeenCalledWith('sample-at-cell-boundaries');

    renderControl({
      idPrefix: 'profile-boundaries',
      samplingPattern: 'sample-at-cell-boundaries',
      metrics: {
        sampleCount: 8,
        intervalCount: 4,
        segmentLength: 10,
        targetSpacing: null,
        uniqueSupportPointCount: 5,
        samplingMethod: 'containing-cell',
      },
      samplingMethod: 'containing-cell',
    });

    expect(screen.getAllByText('grid-derived')).toHaveLength(1);
    expect(screen.getAllByText('Containing-cell data')).toHaveLength(1);
    expect(screen.getAllByText(/both sides of every crossed cell boundary/i)).toHaveLength(1);
    expect(screen.getAllByRole('spinbutton', { name: 'Resolution' })).toHaveLength(1);
  });

  it('applies presets and identifies reduced-model fallback', () => {
    const props = renderControl({
      samplingMethod: 'nearest-point',
      renderedModelSampled: true,
    });

    fireEvent.click(screen.getByRole('button', { name: '250' }));
    expect(props.onDraftChange).toHaveBeenCalledWith('250');
    expect(props.onApply).toHaveBeenCalledWith(250);
    expect(screen.getByText(/values use the nearest point/i)).toBeInTheDocument();
  });

  it('does not report a fallback before a render model is available', () => {
    renderControl({
      samplingMethod: null,
      renderedModelSampled: false,
      metrics: {
        sampleCount: 101,
        intervalCount: 100,
        segmentLength: null,
        targetSpacing: null,
        uniqueSupportPointCount: 0,
        samplingMethod: null,
      },
    });

    expect(screen.getAllByText('-')).toHaveLength(3);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
