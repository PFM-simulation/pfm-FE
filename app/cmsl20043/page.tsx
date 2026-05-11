import { Suspense } from 'react';
import { AdminPage3 } from '@/components/pages/AdminPage3';

function Admin3Loading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">
      Loading PFM admin console...
    </div>
  );
}

export default function Admin3() {
  return (
    <Suspense fallback={<Admin3Loading />}>
      <AdminPage3 />
    </Suspense>
  );
}
