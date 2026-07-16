import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import GlobalError from './error';
import GlobalLoading from './loading';

describe('global route boundaries', () => {
  it('announces loading without requiring motion', () => {
    const { container } = render(<GlobalLoading />);

    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: '화면을 준비하고 있습니다' })).toBeInTheDocument();
    container.querySelectorAll('.animate-pulse').forEach((skeleton) => {
      expect(skeleton).toHaveClass('motion-reduce:animate-none');
    });
  });

  it('offers retry and safe navigation for recoverable route errors', () => {
    const reset = vi.fn();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(<GlobalError error={Object.assign(new Error('network failed'), { digest: 'route-42' })} reset={reset} />);

    expect(screen.getByRole('alert')).toHaveTextContent('다시 시도');
    expect(screen.getByText('오류 식별자: route-42')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '홈으로 이동' })).toHaveAttribute('href', '/');
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(reset).toHaveBeenCalledTimes(1);

    consoleError.mockRestore();
  });
});
