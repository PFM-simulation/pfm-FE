import { fireEvent, render, screen } from '@testing-library/react';
import { useMemo, useRef, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { useApplyCssVariables } from './useCssVariables';

function CssVariableProbe({
  value,
}: {
  value: string | null;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const variables = useMemo(
    () => ({
      '--probe-color': value,
    }),
    [value],
  );

  useApplyCssVariables(ref, variables);

  return <div ref={ref} data-testid="probe" />;
}

function UpdatingProbe() {
  const [value, setValue] = useState<string | null>('red');

  return (
    <>
      <button type="button" onClick={() => setValue(null)}>
        Clear
      </button>
      <CssVariableProbe value={value} />
    </>
  );
}

describe('useApplyCssVariables', () => {
  it('applies CSS custom properties to the referenced element', () => {
    render(<CssVariableProbe value="blue" />);

    expect(screen.getByTestId('probe')).toHaveStyle('--probe-color: blue');
  });

  it('removes a CSS custom property when the value becomes null', async () => {
    render(<UpdatingProbe />);

    const probe = screen.getByTestId('probe');
    expect(probe).toHaveStyle('--probe-color: red');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(probe.style.getPropertyValue('--probe-color')).toBe('');
  });
});
