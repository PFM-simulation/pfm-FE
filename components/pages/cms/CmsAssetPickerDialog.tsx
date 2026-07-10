'use client';

import { CmsAssetBrowser, CmsAssetKind } from '@/components/pages/cms/CmsAssetBrowser';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { CmsAssetDto } from '@/lib/api/cms';

interface CmsAssetPickerDialogProps {
  open: boolean;
  title?: string;
  description?: string;
  assetKind?: CmsAssetKind;
  initialFiles?: File[];
  onOpenChange: (open: boolean) => void;
  onSelectAsset: (asset: CmsAssetDto) => void;
}

export function CmsAssetPickerDialog({
  open,
  title = 'CMS 자산 선택',
  description = '로컬 파일을 CMS에 업로드하거나 기존 CMS 자산을 선택합니다.',
  assetKind = 'any',
  initialFiles,
  onOpenChange,
  onSelectAsset,
}: CmsAssetPickerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-[96vw] overflow-hidden sm:max-w-[1280px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="overflow-y-auto pr-1">
          <CmsAssetBrowser
            mode="select"
            assetKind={assetKind}
            initialFiles={initialFiles}
            onSelectAsset={(asset) => {
              onSelectAsset(asset);
              onOpenChange(false);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
