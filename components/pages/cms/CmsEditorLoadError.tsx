'use client';

import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/cmsUtils';

interface CmsEditorLoadErrorProps {
  error: unknown;
  onRetry: () => void;
  onBack: () => void;
}

export function CmsEditorLoadError({
  error,
  onRetry,
  onBack,
}: CmsEditorLoadErrorProps) {
  return (
    <div role="alert" className="space-y-4 rounded-lg border border-destructive/30 bg-destructive/5 p-6">
      <div className="space-y-1">
        <p className="font-semibold">편집할 서버 데이터를 불러오지 못했습니다.</p>
        <p className="text-sm text-muted-foreground">
          {getErrorMessage(error, '서버 상태를 확인한 뒤 다시 시도해 주세요.')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onRetry}>다시 시도</Button>
        <Button type="button" variant="outline" onClick={onBack}>목록으로</Button>
      </div>
    </div>
  );
}
