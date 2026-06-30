'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createCmsRecord, getCmsRecordData, updateCmsRecord } from '@/lib/api/cms';
import { Checkbox } from '@/components/ui/checkbox';
import { Label as CheckboxLabel } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import { CmsImage } from '@/components/cms/CmsImage';
import { CmsAssetIdField } from '@/components/pages/cms/CmsAssetIdField';
import {
  getCmsMediaUrl,
  getErrorMessage,
  parseCmsAssetId,
  resolveCmsAssetContentUrl,
  resolveCmsHtmlAssetUrls,
} from '@/lib/cmsUtils';

interface EditPopupPageProps {
  popupId?: number;
  onBack: () => void;
}

interface PopupRecord {
  title: string;
  content: string;
  link_url: string;
  is_active: boolean;
  image_url?: string | null;
  image_asset_id?: number | string | null;
}

export function EditPopupPage({ popupId, onBack }: EditPopupPageProps) {
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    image_asset_id: '',
    link_url: '',
    is_active: false
  });
  const [legacyImageUrl, setLegacyImageUrl] = useState('');

  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    if (popupId) {
      const fetchPopup = async () => {
        setLoading(true);
        const data = await getCmsRecordData<PopupRecord>('popups', popupId);
        if (data) {
          setFormData({
            title: data.title,
            content: data.content,
            image_asset_id: data.image_asset_id ? String(data.image_asset_id) : '',
            link_url: data.link_url,
            is_active: data.is_active
          });
          setLegacyImageUrl(data.image_url || '');
        }
        setLoading(false);
      };
      fetchPopup();
    } else {
      setLoading(false);
    }
  }, [popupId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleImageUpload = useCallback(async (editor: Editor) => {
    const assetId = window.prompt('삽입할 CMS 이미지 Asset ID를 입력하세요.');
    const imageUrl = resolveCmsAssetContentUrl(assetId);
    if (!imageUrl) {
      setMessage('이미지 Asset ID는 양의 정수여야 합니다.');
      return;
    }
    editor.chain().focus().setImage({ src: imageUrl }).run();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const parsedImageAssetId = formData.image_asset_id.trim()
        ? parseCmsAssetId(formData.image_asset_id)
        : null;
      if (formData.image_asset_id.trim() && !parsedImageAssetId) {
        throw new Error('Popup Image Asset ID는 양의 정수여야 합니다.');
      }

      const finalData = {
        ...formData,
        image_asset_id: parsedImageAssetId,
      };

      if (popupId) {
        await updateCmsRecord<PopupRecord>('popups', popupId, finalData);
        setMessage('팝업이 성공적으로 수정되었습니다.');
      } else {
        await createCmsRecord<PopupRecord>('popups', finalData);
        setMessage('새 팝업이 성공적으로 추가되었습니다.');
      }
      setTimeout(onBack, 1000);
    } catch (error: unknown) {
      setMessage(`오류 발생: ${getErrorMessage(error)}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <p className="text-center p-8">Loading...</p>;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{popupId ? '팝업 수정' : '새 팝업 추가'}</CardTitle>
          <CardDescription>팝업 내용을 입력하세요. &apos;Active&apos;로 체크된 팝업만 홈페이지에 표시됩니다.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Title (필수)</Label>
              <Input name="title" value={formData.title} onChange={handleChange} required />
            </div>

            <div className="space-y-2">
              <Label>Content (내용 및 이미지)</Label>
              <TiptapEditor
                value={formData.content || ''}
                onChange={(content) => setFormData(prev => ({ ...prev, content }))}
                onImageUpload={handleImageUpload}
              />
            </div>

            <div className="space-y-2">
              <Label>Link URL (클릭 시 이동할 주소)</Label>
              <Input name="link_url" value={formData.link_url || ''} onChange={handleChange} placeholder="https://..." />
            </div>

            <CmsAssetIdField
              id="popup-image-asset-id"
              label="Popup Image Asset ID"
              value={formData.image_asset_id || ''}
              onChange={(value) => setFormData(prev => ({ ...prev, image_asset_id: value }))}
              previewAlt={formData.title || 'Popup image'}
              description={
                legacyImageUrl && !formData.image_asset_id
                  ? `Legacy image fallback: ${getCmsMediaUrl({ image_url: legacyImageUrl }, 'image_url', 'image_asset_id')}`
                  : undefined
              }
            />

            <div className="flex items-center space-x-2 pt-2">
              <Checkbox id="is_active" checked={formData.is_active} onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_active: !!checked }))} />
              <CheckboxLabel htmlFor="is_active">이 팝업을 홈페이지에 표시 (Active)</CheckboxLabel>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button type="button" variant="outline" onClick={onBack}>목록으로</Button>
              <Button type="button" variant="secondary" onClick={() => setIsPreviewOpen(true)}>미리보기</Button>
              <Button type="submit" disabled={loading}>{loading ? '저장 중...' : '저장'}</Button>
            </div>
            {message && <p className="text-sm text-center pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>

      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent className="w-auto max-w-[90vw] sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{formData.title || '제목 없음'}</DialogTitle>
          </DialogHeader>

          <div className="py-4 prose prose-sm dark:prose-invert max-w-none">
            {getCmsMediaUrl({
              image_asset_id: formData.image_asset_id,
              image_url: legacyImageUrl,
            }, 'image_url', 'image_asset_id') && (
              <CmsImage
                src={getCmsMediaUrl({
                  image_asset_id: formData.image_asset_id,
                  image_url: legacyImageUrl,
                }, 'image_url', 'image_asset_id')}
                alt={formData.title || 'Popup image'}
                className="mb-4 max-h-64 w-full rounded-md object-cover"
              />
            )}
            <div dangerouslySetInnerHTML={{ __html: resolveCmsHtmlAssetUrls(formData.content) }} />
          </div>

          <DialogFooter className="sm:justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setIsPreviewOpen(false)}>
              오늘 하루 보지 않기
            </Button>
            <Button type="button" onClick={() => setIsPreviewOpen(false)} disabled={!formData.link_url}>
              자세히 보기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
