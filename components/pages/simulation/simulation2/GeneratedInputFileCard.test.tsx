import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { GeneratedInputFileCard } from './GeneratedInputFileCard';

describe('GeneratedInputFileCard', () => {
  it('exposes the Lab submission request preview as a read-only disclosure', async () => {
    const user = userEvent.setup();
    render(<GeneratedInputFileCard content="server generated input" />);

    const disclosure = screen.getByRole('button', { name: /lab-simulation-request\.json/ });
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /Download Lab submission request preview/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit|save|copy/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    await user.click(disclosure);

    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: /lab-simulation-request\.json/ })).toHaveTextContent('server generated input');
    expect(screen.getByText(/selects the TDB and materializes the runtime package/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('keeps both preview actions large enough for coarse pointers', () => {
    render(<GeneratedInputFileCard content="server generated input" />);

    expect(screen.getByRole('button', { name: /lab-simulation-request\.json/ })).toHaveClass(
      '[@media(pointer:coarse)]:min-h-11',
    );
    expect(screen.getByRole('button', { name: /Download Lab submission request preview/ })).toHaveClass(
      '[@media(pointer:coarse)]:h-11',
      '[@media(pointer:coarse)]:w-11',
    );
  });
});
