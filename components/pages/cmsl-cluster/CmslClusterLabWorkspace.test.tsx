import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { CmslClusterLabWorkspace } from './CmslClusterLabWorkspace';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import type { AuthUser } from '@/lib/auth';

const elevatedUser: AuthUser = {
  userId: 'user-1',
  loginId: 'cmsl-admin',
  email: 'lab@example.com',
  emailVerified: true,
  emailVerifiedAt: '2026-08-05T00:00:00Z',
  name: 'Lab Admin',
  role: 'kmu_cmsl',
  status: 'active',
};

function renderWorkspace() {
  return render(
    <LanguageProvider>
      <CmslClusterLabWorkspace user={elevatedUser} />
    </LanguageProvider>,
  );
}

describe('CmslClusterLabWorkspace', () => {
  it('uses a non-terminal SSH and email-verification mock flow', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    expect(screen.queryByText(/terminal/i)).not.toBeInTheDocument();
    const connectButton = screen.getByRole('button', { name: 'Verify and connect' });
    expect(connectButton).toBeDisabled();

    await user.type(screen.getByLabelText('SSH account'), 'cmsl');
    await user.type(screen.getByLabelText('SSH password'), 'not-a-real-secret');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(screen.getByLabelText('Email verification code'), '123456');
    await user.click(connectButton);

    expect(screen.getByText('Mock connected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start experiment' })).toBeEnabled();
    const folderPath = screen.getByLabelText('Folder path');
    await user.clear(folderPath);
    await user.type(folderPath, '/home/cmsl/custom-run/outputs');
    expect(folderPath).toHaveValue('/home/cmsl/custom-run/outputs');
  });

  it('offers folder-timeline and single-file visualization modes', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    expect(screen.getByRole('tab', { name: 'Output timeline', selected: true })).toBeInTheDocument();
    expect(screen.getByLabelText('Timestep')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Single PVTR file' }));

    expect(screen.getAllByText(/phase_000320\.pvtr/).length).toBeGreaterThan(0);
    expect(screen.getByText('Existing VTK.js viewer mount point')).toBeInTheDocument();
  });

  it('reuses the existing VTK cache preference capacity', () => {
    renderWorkspace();

    expect(screen.getByText(/Total steps/)).toHaveTextContent('11');
    expect(screen.getByText('VtkResultViewer reuse')).toBeInTheDocument();
  });
});
