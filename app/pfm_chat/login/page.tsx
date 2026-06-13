'use client';

import { LoginPage } from '@/components/pages/LoginPage';
import { RedirectIfAuthenticated } from '@/components/pages/simulation2/pfmAuthGate';

export default function Admin() {
  return (
    <RedirectIfAuthenticated>
      <LoginPage />
    </RedirectIfAuthenticated>
  );
}
