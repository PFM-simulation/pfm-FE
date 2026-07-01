'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createCmsRecord, getCmsRecordData, updateCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import { Checkbox } from '@/components/ui/checkbox';
import { Label as CheckboxLabel } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileUploadDialog } from '@/components/ui/file-upload-dialog';
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import { CmsImage } from '@/components/cms/CmsImage';
import { getUploadedCmsAssetUrl } from '@/lib/cmsAssetUpload';
import { getErrorMessage, resolveCmsHtmlAssetUrls } from '@/lib/cmsUtils';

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
}

export function EditPopupPage({ popupId, onBack }: EditPopupPageProps) {
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    image_url: '',
    link_url: '',
    is_active: false
  });

  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isImageUploadDialogOpen, setIsImageUploadDialogOpen] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [isImageUploading, setIsImageUploading] = useState(false);
  const [isPopupImageUploading, setIsPopupImageUploading] = useState(false);
  const pendingImageEditorRef = useRef<Editor | null>(null);

  useEffect(() => {
    if (popupId) {
      const fetchPopup = async () => {
        setLoading(true);
        const data = await getCmsRecordData<PopupRecord>('popups', popupId);
        if (data) {
          setFormData({
            title: data.title,
            content: data.content,
            image_url: data.image_url || '',
            link_url: data.link_url,
            is_active: data.is_active
          });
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

  const handleImageUploadDialogOpenChange = useCallback((open: boolean) => {
    setIsImageUploadDialogOpen(open);

    if (!open) {
      pendingImageEditorRef.current = null;
      setImageUploadError('');
    }
  }, []);

  const handleImageUpload = useCallback((editor: Editor) => {
    pendingImageEditorRef.current = editor;
    setImageUploadError('');
    setIsImageUploadDialogOpen(true);
  }, []);

  const handleConfirmImageUpload = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) {
      setImageUploadError('업로드할 이미지 파일을 선택하세요.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setImageUploadError('이미지 파일만 업로드할 수 있습니다.');
      return;
    }

    const pendingImageEditor = pendingImageEditorRef.current;
    if (!pendingImageEditor) {
      setImageUploadError('이미지를 삽입할 편집기를 찾을 수 없습니다.');
      return;
    }

    setIsImageUploading(true);
    setImageUploadError('');

    try {
      const uploadedAsset = await uploadCmsAsset(file);
      const imageUrl = getUploadedCmsAssetUrl(uploadedAsset);
      if (!imageUrl) throw new Error('업로드된 이미지 URL을 확인할 수 없습니다.');

      pendingImageEditor.chain().focus().setImage({ src: imageUrl }).run();
      handleImageUploadDialogOpenChange(false);
    } catch (error) {
      setImageUploadError(`이미지 업로드 실패: ${getErrorMessage(error)}`);
    } finally {
      setIsImageUploading(false);
    }
  }, [handleImageUploadDialogOpenChange]);

  const handlePopupImageFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsPopupImageUploading(true);
    setMessage('');

    try {
      const uploadedAsset = await uploadCmsAsset(file);
      const imageUrl = getUploadedCmsAssetUrl(uploadedAsset);
      if (!imageUrl) throw new Error('업로드된 이미지 URL을 확인할 수 없습니다.');

      setFormData(prev => ({ ...prev, image_url: imageUrl }));
      setMessage('팝업 이미지를 업로드했습니다.');
    } catch (error) {
      setMessage(`팝업 이미지 업로드 실패: ${getErrorMessage(error)}`);
    } finally {
      setIsPopupImageUploading(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const finalData = {
        ...formData,
        image_url: formData.image_url || null,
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

            <div className="space-y-2">
              <Label htmlFor="popup-image-file">Popup Image File</Label>
              {formData.image_url && (
                <CmsImage
                  src={formData.image_url}
                  alt={formData.title || 'Popup image'}
                  className="max-w-xs rounded-md border"
                />
              )}
              <Input
                id="popup-image-file"
                type="file"
                accept="image/*"
                disabled={isPopupImageUploading}
                onChange={handlePopupImageFileChange}
              />
              {isPopupImageUploading && <p className="text-sm text-muted-foreground">팝업 이미지를 업로드하는 중입니다.</p>}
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
            {formData.image_url && (
              <CmsImage
                src={formData.image_url}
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

      <FileUploadDialog
        open={isImageUploadDialogOpen}
        onOpenChange={handleImageUploadDialogOpenChange}
        title="이미지 업로드"
        description="로컬 이미지 파일을 업로드한 뒤 현재 편집 위치에 삽입합니다."
        label="이미지 파일"
        accept="image/*"
        onConfirm={handleConfirmImageUpload}
        isUploading={isImageUploading}
        error={imageUploadError}
        confirmLabel="삽입"
      />
    </>
  );
}
