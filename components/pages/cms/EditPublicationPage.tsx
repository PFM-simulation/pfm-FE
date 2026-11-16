import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { updateCmsRecord } from '@/lib/api/cms';
import { CmsImage } from '@/components/cms/CmsImage';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import type { CmsAssetDto } from '@/lib/api/cms';
import { getCmsMediaUrl, getErrorMessage, resolveCmsAssetContentUrl } from '@/lib/cmsUtils';
import { invalidateCmsRecordFamily, useCmsRecordQuery } from '@/hooks/useCmsQueries';
import { useServerDraftReconciliation } from '@/hooks/useServerDraftReconciliation';
import { CmsDraftConflictAlert } from '@/components/pages/cms/CmsDraftConflictAlert';
import { CmsEditorLoadError } from '@/components/pages/cms/CmsEditorLoadError';

interface EditPublicationPageProps { publicationId: number; onBack: () => void; }

interface PublicationRecord {
  title: string;
  authors: string;
  journal: string;
  year: number;
  doi_link: string;
  abstract: string;
  image_url?: string | null;
  image_asset_id?: number | string | null;
  is_featured: boolean;
}

export function EditPublicationPage({ publicationId, onBack }: EditPublicationPageProps) {
  const queryClient = useQueryClient();
  const publicationQuery = useCmsRecordQuery<PublicationRecord>('publications', publicationId);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [pubData, setPubData] = useState({
    title: '',
    authors: '',
    journal: '',
    year: new Date().getFullYear(),
    doi_link: '',
    abstract: '',
    is_featured: false,
  });
  const [newImageAsset, setNewImageAsset] = useState<CmsAssetDto | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);

  const { hasConflict, reloadServerDraft } = useServerDraftReconciliation({
    scopeKey: `publications:${publicationId}`,
    snapshot: publicationQuery.data,
    draft: { pubData, newImageAsset, existingImageUrl },
    toDraft: (data) => ({
      pubData: {
        title: data.title || '',
        authors: data.authors || '',
        journal: data.journal || '',
        year: data.year || 2024,
        doi_link: data.doi_link || '',
        abstract: data.abstract || '',
        is_featured: data.is_featured || false,
      },
      newImageAsset: null,
      existingImageUrl: getCmsMediaUrl(data, 'image_url', 'image_asset_id'),
    }),
    applyDraft: (nextDraft) => {
      setPubData(nextDraft.pubData);
      setNewImageAsset(nextDraft.newImageAsset);
      setExistingImageUrl(nextDraft.existingImageUrl);
    },
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const imageData = newImageAsset
        ? {
            image_asset_id: newImageAsset.assetId,
          }
        : {};

      await updateCmsRecord<PublicationRecord>('publications', publicationId, {
        ...pubData,
        ...imageData,
      });
      await invalidateCmsRecordFamily(queryClient, 'publications');

      setMessage('성공적으로 수정되었습니다.');
      setTimeout(onBack, 1000);
    } catch (err: unknown) {
      setMessage(`오류: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading || publicationQuery.isLoading) return <p className="text-center p-8">Loading editor...</p>;

  if (publicationQuery.isError) {
    return (
      <CmsEditorLoadError
        error={publicationQuery.error}
        onRetry={() => void publicationQuery.refetch()}
        onBack={onBack}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Card>
        <CardHeader><CardTitle>Publication 수정</CardTitle><CardDescription>논문 정보를 수정하세요.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <CmsDraftConflictAlert hasConflict={hasConflict} onReload={reloadServerDraft} />
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2"><Label htmlFor="title">제목 (Title)</Label><Input id="title" name="title" value={pubData.title} onChange={handleChange} required /></div>
              <div className="space-y-2"><Label htmlFor="authors">저자 (Authors)</Label><Input id="authors" name="authors" value={pubData.authors} onChange={handleChange} required /></div>
              <div className="space-y-2"><Label htmlFor="journal">학술지 (Journal)</Label><Input id="journal" name="journal" value={pubData.journal} onChange={handleChange} /></div>
              <div className="space-y-2"><Label htmlFor="year">연도 (Year)</Label><Input id="year" name="year" type="number" value={pubData.year} onChange={handleChange} required /></div>
              <div className="space-y-2"><Label htmlFor="doi_link">DOI 링크</Label><Input id="doi_link" name="doi_link" value={pubData.doi_link} onChange={handleChange} /></div>
            </div>
            <div className="space-y-2"><Label>초록 (Abstract)</Label><Textarea name="abstract" value={pubData.abstract} onChange={handleChange} rows={6} /></div>
            <div className="space-y-2">
              <Label htmlFor="pub-image-input">썸네일 이미지</Label>
              {(newImageAsset || existingImageUrl) && (
                <CmsImage
                  src={newImageAsset ? resolveCmsAssetContentUrl(newImageAsset.assetId) : existingImageUrl}
                  alt="Current thumbnail"
                  sizes="320px"
                  className="rounded-md border max-w-xs my-2"
                />
              )}
              <Button type="button" variant="outline" onClick={() => setAssetPickerOpen(true)}>
                CMS 이미지 선택
              </Button>
              {newImageAsset && <p className="text-xs text-muted-foreground">선택됨: {newImageAsset.fileName} (Asset #{newImageAsset.assetId})</p>}
            </div>
            <div className="flex items-center space-x-2 pt-2"><Checkbox id="is_featured" checked={pubData.is_featured} onCheckedChange={(checked) => setPubData(prev => ({ ...prev, is_featured: !!checked }))} /><Label htmlFor="is_featured">Featured Publication으로 지정</Label></div>
            
            <div className="flex justify-between items-center mt-8">
              <Button type="submit" disabled={loading}>{loading ? '수정 중...' : '수정 완료'}</Button>
              <Button type="button" variant="outline" onClick={onBack}>취소</Button>
            </div>
            {message && <p className="text-sm pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>
      <CmsAssetPickerDialog
        open={assetPickerOpen}
        assetKind="image"
        onOpenChange={setAssetPickerOpen}
        onSelectAsset={setNewImageAsset}
      />
    </div>
  );
}
