import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { CmslClusterLoginPage } from '@/components/pages/cmsl-cluster/CmslClusterLoginPage';
import { LanguageProvider } from '@/components/providers/LanguageProvider';

describe('CmslClusterLoginPage', () => {
  it('does not submit an authentication request before the Cluster contract is connected', async () => {
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <CmslClusterLoginPage />
      </LanguageProvider>,
    );

    await user.type(screen.getByLabelText('Username'), 'researcher');
    await user.type(screen.getByLabelText('Password'), 'not-a-real-password');
    await user.type(screen.getByLabelText('Authenticator code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Cluster authentication is not connected in this frontend.');
  });
});
