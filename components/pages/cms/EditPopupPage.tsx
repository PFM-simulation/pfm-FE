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
import { FilePickerButton } from '@/components/pages/cms/FilePickerButton';
import {
  getCmsMediaUrl,
  getErrorMessage,
  resolveCmsHtmlAssetUrls,
} from '@/lib/cmsUtils';
import { readCmsImageFileAsDataUrl } from '@/lib/cmsFilePayload';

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
    link_url: '',
    is_active: false
  });
  const [newImage, setNewImage] = useState<File | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState('');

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
            link_url: data.link_url,
            is_active: data.is_active
          });
          setExistingImageUrl(getCmsMediaUrl(data, 'image_url', 'image_asset_id'));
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
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click();

    input.onchange = async () => {
      const file = input.files?.[0] ?? null;
      if (!file) return;

      try {
        const imageUrl = await readCmsImageFileAsDataUrl(file, '팝업 본문 이미지');
        editor.chain().focus().setImage({ src: imageUrl }).run();
        setMessage('본문 이미지가 추가되었습니다.');
      } catch (error: unknown) {
        setMessage(getErrorMessage(error));
      }
    };
  }, []);

  const handlePopupImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setNewImage(event.target.files?.[0] ?? null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const imageData = newImage
        ? {
            image_url: await readCmsImageFileAsDataUrl(newImage, 'Popup Image'),
            image_asset_id: null,
          }
        : {};

      const finalData = {
        ...formData,
        ...imageData,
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

  const popupPreviewImageUrl = existingImageUrl;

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

            <div className="space-y-2">
              <Label htmlFor="popup-image-input">Popup Image</Label>
              {popupPreviewImageUrl && (
                <CmsImage
                  src={popupPreviewImageUrl}
                  alt={formData.title || 'Popup image'}
                  className="max-h-48 w-auto rounded-md border object-contain"
                />
              )}
              <FilePickerButton
                id="popup-image-input"
                accept="image/*"
                buttonText="이미지 선택"
                onChange={handlePopupImageChange}
              />
              {newImage && <p className="text-xs text-muted-foreground">선택됨: {newImage.name}</p>}
            </div>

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
            {popupPreviewImageUrl && (
              <CmsImage
                src={popupPreviewImageUrl}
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
