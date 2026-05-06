import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoginPage } from './LoginPage';

describe('PFM LoginPage', () => {
  it('does not link to the Supabase password reset flow', () => {
    render(<LoginPage />);

    expect(screen.queryByRole('link', { name: /비밀번호/ })).not.toBeInTheDocument();
    expect(
      screen.getByText('계정 또는 비밀번호 변경은 관리자에게 문의해 주세요.'),
    ).toBeInTheDocument();
  });
});
