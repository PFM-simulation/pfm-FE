'use client';

import { AdminPage2 } from '@/components/pages/admin/AdminPage2';
import { LoginPage } from '@/components/pages/auth/LegacyLoginPage';
import { useCmsAdminUser } from '@/hooks/useCmsAdminUser';

export default function Admin2() {
  const { adminUser, loading } = useCmsAdminUser();

  if (loading) {
    return <div className="h-[80vh] w-full flex items-center justify-center">Loading...</div>;
  }

  return adminUser ? <AdminPage2 /> : <LoginPage />;
}
