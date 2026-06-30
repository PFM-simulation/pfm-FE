'use client';

import React, { useId, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';

import { CmsImage } from '@/components/cms/CmsImage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { uploadCmsAsset, type CmsAssetDto } from '@/lib/api/cms';
import {
  getErrorMessage,
  resolveCmsAssetContentUrl,
  resolveCmsAssetUrl,
} from '@/lib/cmsUtils';

interface CmsAssetUploadInputProps {
  id?: string;
  label: string;
  accept?: string;
  helperText?: string;
  disabled?: boolean;
  currentAssetId?: number | string | null;
  currentUrl?: string | null;
  previewAlt?: string;
  showPreview?: boolean;
  onUploaded: (asset: CmsAssetDto) => void;
}

export function getCmsAssetContentUrl(asset: Pick<CmsAssetDto, 'assetId'>): string {
  return resolveCmsAssetContentUrl(asset.assetId);
}

export function CmsAssetUploadInput({
  id,
  label,
  accept,
  helperText,
  disabled = false,
  currentAssetId,
  currentUrl,
  previewAlt = 'CMS asset preview',
  showPreview = true,
  onUploaded,
}: CmsAssetUploadInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');

  const previewUrl =
    resolveCmsAssetContentUrl(currentAssetId) ||
    resolveCmsAssetUrl(currentUrl);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;

    setIsUploading(true);
    setUploadMessage('');
    try {
      const asset = await uploadCmsAsset(file);
      onUploaded(asset);
      setUploadMessage(`${asset.fileName} 업로드 완료`);
    } catch (error: unknown) {
      setUploadMessage(`업로드 실패: ${getErrorMessage(error)}`);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>{label}</Label>
      {showPreview && previewUrl && (
        <CmsImage
          src={previewUrl}
          alt={previewAlt}
          className="max-h-48 max-w-xs rounded-md border object-contain"
          width={320}
          height={192}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={inputId}
          type="file"
          accept={accept}
          disabled={disabled || isUploading}
          onChange={handleFileChange}
          className="sr-only"
        />
        {disabled || isUploading ? (
          <Button type="button" variant="outline" disabled className="gap-2">
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {isUploading ? '업로드 중' : '파일 선택'}
          </Button>
        ) : (
          <Button variant="outline" asChild className="gap-2">
            <Label htmlFor={inputId} className="cursor-pointer">
              <Upload className="h-4 w-4" />
              파일 선택
            </Label>
          </Button>
        )}
      </div>
      {helperText && <p className="text-xs text-muted-foreground">{helperText}</p>}
      {currentAssetId && (
        <p className="text-xs text-muted-foreground">현재 Asset ID: {currentAssetId}</p>
      )}
      {uploadMessage && <p className="text-xs text-muted-foreground">{uploadMessage}</p>}
    </div>
  );
}
