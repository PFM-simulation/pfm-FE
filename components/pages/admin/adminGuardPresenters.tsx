import type { ReactNode } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export function AdminRouteLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">
      Loading PFM admin console...
    </div>
  );
}

export function AdminGuardLoading() {
  return (
    <div
      aria-label="Loading PFM admin permissions"
      className="flex min-h-[50vh] items-center justify-center"
      role="status"
    >
      <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

export function AdminGuardMessage({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-xl items-center px-4 py-12">
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="mt-2 space-y-4">
          <p>{description}</p>
          {action}
        </AlertDescription>
      </Alert>
    </div>
  );
}
