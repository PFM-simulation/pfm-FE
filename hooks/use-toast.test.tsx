import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useToast } from './use-toast';

function ToastProbe() {
  const { toasts, toast } = useToast();

  return (
    <div>
      <button type="button" onClick={() => toast({ title: 'Saved' })}>
        Add toast
      </button>
      <output aria-label="toast-count">{toasts.length}</output>
      {toasts.map((item) => (
        <p key={item.id}>{item.title}</p>
      ))}
    </div>
  );
}

describe('useToast', () => {
  it('subscribes once and receives toast updates', () => {
    render(<ToastProbe />);

    expect(screen.getByLabelText('toast-count')).toHaveTextContent('0');
    fireEvent.click(screen.getByRole('button', { name: 'Add toast' }));

    expect(screen.getByLabelText('toast-count')).toHaveTextContent('1');
    expect(screen.getByText('Saved')).toBeInTheDocument();
  });
});
