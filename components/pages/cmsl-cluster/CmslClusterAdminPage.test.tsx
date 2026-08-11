import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CmslClusterAdminPage } from '@/components/pages/cmsl-cluster/CmslClusterAdminPage';
import { LanguageProvider } from '@/components/providers/LanguageProvider';

describe('CmslClusterAdminPage', () => {
  it('keeps user data and mutation controls unavailable without the Cluster admin contract', () => {
    render(
      <LanguageProvider>
        <CmslClusterAdminPage />
      </LanguageProvider>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Cluster user administration is not connected.');
    expect(screen.getByText('Cluster user data is unavailable until the service is connected.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create user' })).toBeDisabled();
  });
});
