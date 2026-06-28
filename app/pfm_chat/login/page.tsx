'use client';

import { LoginPage } from '@/components/pages/auth/LoginPage';
import { RedirectIfAuthenticated } from '@/components/pages/simulation/simulation2/pfmAuthGate';

export default function Admin() {
  return (
    <RedirectIfAuthenticated>
      <LoginPage />
    </RedirectIfAuthenticated>
  );
}
