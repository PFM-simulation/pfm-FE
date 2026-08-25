'use client';

import { useRef } from 'react';

import { CmsAssetBrowser, CmsAssetKind } from '@/components/pages/cms/CmsAssetBrowser';
import { useLanguage } from '@/components/providers/LanguageProvider';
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
  browserAriaLabel?: string;
  assetKind?: CmsAssetKind;
  initialFiles?: File[];
  onOpenChange: (open: boolean) => void;
  onSelectAsset: (asset: CmsAssetDto) => void;
}

export function CmsAssetPickerDialog({
  open,
  title,
  description,
  browserAriaLabel,
  assetKind = 'any',
  initialFiles,
  onOpenChange,
  onSelectAsset,
}: CmsAssetPickerDialogProps) {
  const { t } = useLanguage();
  const openerRef = useRef<HTMLElement | null>(null);
  const resolvedTitle = title ?? t('admin.cms.assets.pickerTitle');
  const resolvedDescription = description ?? t('admin.cms.assets.pickerDescription');

  const restoreOpenerFocus = () => {
    const opener = openerRef.current;
    openerRef.current = null;
    queueMicrotask(() => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    });
  };

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) restoreOpenerFocus();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[calc(100dvh-1rem)] min-h-0 w-[calc(100vw-1rem)] max-w-[96vw] flex-col gap-0 overflow-hidden p-0 [@media(pointer:coarse)]:[&>button]:h-11 [@media(pointer:coarse)]:[&>button]:w-11 sm:max-h-[92dvh] sm:max-w-[1280px]"
        onOpenAutoFocus={() => {
          if (document.activeElement instanceof HTMLElement) {
            openerRef.current = document.activeElement;
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreOpenerFocus();
        }}
      >
        <DialogHeader className="shrink-0 border-b px-4 py-4 pr-12 sm:px-6">
          <DialogTitle>{resolvedTitle}</DialogTitle>
          <DialogDescription>{resolvedDescription}</DialogDescription>
        </DialogHeader>
        <div
          aria-label={browserAriaLabel ?? t('admin.cms.assets.pickerRegion')}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 [scrollbar-gutter:stable] sm:px-6"
          role="region"
          tabIndex={0}
        >
          <CmsAssetBrowser
            mode="select"
            assetKind={assetKind}
            initialFiles={initialFiles}
            onSelectAsset={(asset) => {
              onSelectAsset(asset);
              handleOpenChange(false);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
