import React, { useState } from 'react';

import { CmsImage } from '@/components/cms/CmsImage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { importCmsAsset } from '@/lib/api/cms';
import {
  getErrorMessage,
  parseCmsAssetId,
  resolveCmsAssetContentUrl,
} from '@/lib/cmsUtils';

interface CmsAssetIdFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  previewAlt: string;
  required?: boolean;
  showPreview?: boolean;
  description?: string;
}

/**
 * Admin CMS form control for the confirmed MySQL CMS asset contract.
 * It accepts an existing asset id, or imports a server-side reference file path
 * through `/api/v1/admin/cms/assets` and writes the returned asset id.
 */
export function CmsAssetIdField({
  id,
  label,
  value,
  onChange,
  previewAlt,
  required = false,
  showPreview = true,
  description = '참조 스토리지 파일을 가져오거나 이미 생성된 CMS asset ID를 입력합니다.',
}: CmsAssetIdFieldProps) {
  const [sourceRelativePath, setSourceRelativePath] = useState('');
  const [contentType, setContentType] = useState('');
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState('');

  const previewUrl = resolveCmsAssetContentUrl(value);
  const parsedAssetId = parseCmsAssetId(value);

  const handleImport = async () => {
    const trimmedPath = sourceRelativePath.trim();
    if (!trimmedPath) {
      setMessage('sourceRelativePath를 입력하세요.');
      return;
    }

    setImporting(true);
    setMessage('');

    try {
      const asset = await importCmsAsset({
        sourceRelativePath: trimmedPath,
        ...(contentType.trim() ? { contentType: contentType.trim() } : {}),
      });

      onChange(String(asset.assetId));
      setMessage(`Asset #${asset.assetId} (${asset.fileName})을 가져왔습니다.`);
    } catch (error: unknown) {
      setMessage(`Asset 가져오기 실패: ${getErrorMessage(error)}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
          placeholder="예: 12"
          required={required}
        />
        <p className="text-xs text-muted-foreground">{description}</p>
        {value && !parsedAssetId && (
          <p className="text-xs text-destructive">Asset ID는 양의 정수여야 합니다.</p>
        )}
      </div>

      {showPreview && previewUrl && (
        <CmsImage
          src={previewUrl}
          alt={previewAlt}
          className="max-h-48 w-auto rounded-md border object-contain"
        />
      )}

      <div className="grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
        <Input
          value={sourceRelativePath}
          onChange={(event) => setSourceRelativePath(event.target.value)}
          placeholder="member-photos/public/profile.jpg"
        />
        <Input
          value={contentType}
          onChange={(event) => setContentType(event.target.value)}
          placeholder="image/jpeg"
        />
        <Button type="button" variant="outline" onClick={handleImport} disabled={importing}>
          {importing ? '가져오는 중...' : 'Asset 가져오기'}
        </Button>
      </div>

      {message && <p className="text-xs text-muted-foreground">{message}</p>}
    </div>
  );
}
