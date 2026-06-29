'use client';

import { AdminPage } from '@/components/pages/admin/AdminPage';
import { LoginPage } from '@/components/pages/auth/LegacyLoginPage';
import { useCmsAdminUser } from '@/hooks/useCmsAdminUser';

export default function Admin() {
  const { adminUser, loading } = useCmsAdminUser();

  if (loading) {
    return <div className="h-[80vh] w-full flex items-center justify-center">Loading...</div>;
  }

  return adminUser ? <AdminPage /> : <LoginPage />;
}
