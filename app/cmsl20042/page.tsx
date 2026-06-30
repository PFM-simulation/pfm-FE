import { redirect } from 'next/navigation';

<<<<<<< HEAD
import { AdminPage2 } from '@/components/pages/AdminPage2';
import { LoginPage } from '@/components/pages/LegacyLoginPage';
import { useCmsAdminUser } from '@/hooks/useCmsAdminUser';

export default function Admin2() {
  const { adminUser, loading } = useCmsAdminUser();

  if (loading) {
    return <div className="h-[80vh] w-full flex items-center justify-center">Loading...</div>;
  }

  return adminUser ? <AdminPage2 /> : <LoginPage />;
=======
export default function AdminContentRedirect() {
  redirect('/cmsl20043?tab=cms-content');
>>>>>>> origin/dev
}
