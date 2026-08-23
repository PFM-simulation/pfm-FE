'use client';

import React, { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createCmsRecord, updateCmsRecord } from '@/lib/api/cms';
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
import type { TiptapAssetRequestKind, TiptapAssetRequestOptions } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import { CmsImage } from '@/components/cms/CmsImage';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import type { CmsAssetDto } from '@/lib/api/cms';
import {
  getCmsMediaUrl,
  getErrorMessage,
  resolveCmsAssetContentUrl,
  resolveCmsHtmlAssetUrls,
  stripUnsafeCmsHtmlImages,
} from '@/lib/cmsUtils';
import { invalidateCmsRecordFamily, useCmsRecordQuery } from '@/hooks/useCmsQueries';
import { useServerDraftReconciliation } from '@/hooks/useServerDraftReconciliation';
import { CmsDraftConflictAlert } from '@/components/pages/cms/CmsDraftConflictAlert';
import { CmsEditorLoadError } from '@/components/pages/cms/CmsEditorLoadError';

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
  const queryClient = useQueryClient();
  const popupQuery = useCmsRecordQuery<PopupRecord>('popups', popupId, !!popupId);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    link_url: '',
    is_active: false
  });
  const [newImageAsset, setNewImageAsset] = useState<CmsAssetDto | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState('');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [assetPicker, setAssetPicker] = useState<{
    target: 'editor' | 'popup-image';
    editor?: Editor;
    kind?: TiptapAssetRequestKind;
    initialFiles?: File[];
  } | null>(null);

  const { hasConflict, reloadServerDraft } = useServerDraftReconciliation({
    scopeKey: `popups:${popupId ?? 'new'}`,
    snapshot: popupId ? popupQuery.data : null,
    draft: { formData, newImageAsset, existingImageUrl },
    toDraft: (data) => data
      ? {
          formData: {
            title: data.title,
            content: data.content,
            link_url: data.link_url,
            is_active: data.is_active,
          },
          newImageAsset: null,
          existingImageUrl: getCmsMediaUrl(data, 'image_url', 'image_asset_id'),
        }
      : {
          formData: { title: '', content: '', link_url: '', is_active: false },
          newImageAsset: null,
          existingImageUrl: '',
        },
    applyDraft: (nextDraft) => {
      setFormData(nextDraft.formData);
      setNewImageAsset(nextDraft.newImageAsset);
      setExistingImageUrl(nextDraft.existingImageUrl);
    },
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleAssetRequest = useCallback((
    editor: Editor,
    kind: TiptapAssetRequestKind,
    options?: TiptapAssetRequestOptions,
  ) => {
    setAssetPicker({ target: 'editor', editor, kind, initialFiles: options?.files });
  }, []);

  const handleSelectCmsAsset = useCallback((asset: CmsAssetDto) => {
    if (!assetPicker) return;
    const assetUrl = asset.contentPath || resolveCmsAssetContentUrl(asset.assetId);

    if (assetPicker.target === 'popup-image') {
      setNewImageAsset(asset);
      setMessage('팝업 CMS 이미지가 선택되었습니다.');
      return;
    }

    if (!assetPicker.editor) return;
    if (assetPicker.kind === 'image') {
      assetPicker.editor.chain().focus().setImage({
        src: assetUrl,
        alt: asset.fileName,
        title: asset.fileName,
      }).run();
      setMessage('CMS 이미지가 본문에 추가되었습니다.');
      return;
    }

    assetPicker.editor
      .chain()
      .focus()
      .insertContent({
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: `Attachment: ${asset.fileName}`,
            marks: [{ type: 'link', attrs: { href: assetUrl } }],
          },
        ],
      })
      .run();
    setMessage('CMS 첨부파일이 본문에 추가되었습니다.');
  }, [assetPicker]);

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

      const finalData = {
        ...formData,
        ...imageData,
        content: stripUnsafeCmsHtmlImages(formData.content),
      };

      if (popupId) {
        await updateCmsRecord<PopupRecord>('popups', popupId, finalData);
        setMessage('팝업이 성공적으로 수정되었습니다.');
      } else {
        await createCmsRecord<PopupRecord>('popups', finalData);
        setMessage('새 팝업이 성공적으로 추가되었습니다.');
      }
      await invalidateCmsRecordFamily(queryClient, 'popups');
      setTimeout(onBack, 1000);
    } catch (error: unknown) {
      setMessage(`오류 발생: ${getErrorMessage(error)}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading || popupQuery.isLoading) return <p className="text-center p-8">Loading...</p>;

  if (popupId && popupQuery.isError) {
    return (
      <CmsEditorLoadError
        error={popupQuery.error}
        onRetry={() => void popupQuery.refetch()}
        onBack={onBack}
      />
    );
  }

  const popupPreviewImageUrl = newImageAsset
    ? resolveCmsAssetContentUrl(newImageAsset.assetId)
    : existingImageUrl;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{popupId ? '팝업 수정' : '새 팝업 추가'}</CardTitle>
          <CardDescription>팝업 내용을 입력하세요. &apos;Active&apos;로 체크된 팝업만 홈페이지에 표시됩니다.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CmsDraftConflictAlert hasConflict={hasConflict} onReload={reloadServerDraft} />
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
                onAssetRequest={handleAssetRequest}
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
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssetPicker({ target: 'popup-image' })}
              >
                CMS 이미지 선택
              </Button>
              {newImageAsset && <p className="text-xs text-muted-foreground">선택됨: {newImageAsset.fileName} (Asset #{newImageAsset.assetId})</p>}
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
      <CmsAssetPickerDialog
        open={assetPicker !== null}
        assetKind={assetPicker?.target === 'editor' && assetPicker.kind === 'attachment' ? 'any' : 'image'}
        initialFiles={assetPicker?.initialFiles}
        onOpenChange={(open) => !open && setAssetPicker(null)}
        onSelectAsset={handleSelectCmsAsset}
      />
    </>
  );
}
