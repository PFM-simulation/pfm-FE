import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  AdminGuardLoading,
  AdminGuardMessage,
  AdminRouteLoading,
} from './adminGuardPresenters';

describe('admin guard presenters', () => {
  it('renders the route suspense fallback copy', () => {
    render(<AdminRouteLoading />);

    expect(screen.getByText('Loading PFM admin console...')).toBeInTheDocument();
  });

  it('renders the permission loading state as a status region', () => {
    render(<AdminGuardLoading />);

    expect(screen.getByRole('status', { name: 'Loading PFM admin permissions' })).toBeInTheDocument();
  });

  it('renders guard messages with optional action content', () => {
    render(
      <AdminGuardMessage
        title="Admin permission required"
        description="This console requires a PFM account with admin role."
        action={<button type="button">Go to PFM login</button>}
      />,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Admin permission required')).toBeInTheDocument();
    expect(screen.getByText('This console requires a PFM account with admin role.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to PFM login' })).toBeInTheDocument();
  });
});
