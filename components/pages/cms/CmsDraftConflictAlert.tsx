'use client';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function CmsDraftConflictAlert({
  hasConflict,
  onReload,
}: {
  hasConflict: boolean;
  onReload: () => void;
}) {
  if (!hasConflict) return null;

  return (
    <Alert>
      <AlertTitle>Server content changed</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>Your unsaved draft was preserved. Reload to replace it with the latest server content.</span>
        <Button type="button" variant="outline" size="sm" onClick={onReload}>
          Reload server content
        </Button>
      </AlertDescription>
    </Alert>
  );
}
