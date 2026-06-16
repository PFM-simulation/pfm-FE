import { Suspense } from 'react';
import { AdminPage3 } from '@/components/pages/AdminPage3';
import { AdminRouteLoading } from '@/components/pages/adminGuardPresenters';

export default function Admin3() {
  return (
    <Suspense fallback={<AdminRouteLoading />}>
      <AdminPage3 />
    </Suspense>
  );
}
