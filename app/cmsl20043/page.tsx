import { Suspense } from 'react';
import { AdminPage3 } from '@/components/pages/admin/AdminPage3';

export default function Admin3() {
  return (
    <Suspense fallback={null}>
      <AdminPage3 />
    </Suspense>
  );
}
