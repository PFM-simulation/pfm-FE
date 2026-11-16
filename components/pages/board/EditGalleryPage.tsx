'use client';

import React, { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { updateCmsRecord } from '@/lib/api/cms';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import type { TiptapAssetRequestKind, TiptapAssetRequestOptions } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import { CmsImage } from '@/components/cms/CmsImage';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import type { CmsAssetDto } from '@/lib/api/cms';
import {
  getCmsMediaUrl,
  getErrorMessage,
  parseCmsAssetId,
  resolveCmsAssetContentUrl,
  stripUnsafeCmsHtmlImages,
} from '@/lib/cmsUtils';
import { invalidateCmsRecordFamily, useCmsRecordQuery } from '@/hooks/useCmsQueries';
import { useServerDraftReconciliation } from '@/hooks/useServerDraftReconciliation';
import { CmsDraftConflictAlert } from '@/components/pages/cms/CmsDraftConflictAlert';

interface EditGalleryPageProps {
  id: string;
  onBack?: () => void;
}

interface GalleryFormRecord {
  title: string;
  title_ko?: string;
  content: string;
  content_ko?: string;
  author: string;
  thumbnail_url?: string | null;
  thumbnail_asset_id?: number | string | null;
}

export function EditGalleryPage({ id, onBack }: EditGalleryPageProps) {
  const postId = Number(id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const postQuery = useCmsRecordQuery<GalleryFormRecord>('gallery', postId, !!postId);

  const [title, setTitle] = useState('');
  const [titleKo, setTitleKo] = useState('');
  const [content, setContent] = useState('');
  const [contentKo, setContentKo] = useState('');
  const [author, setAuthor] = useState('');
  const [thumbnailAssetId, setThumbnailAssetId] = useState('');
  const [legacyThumbnailUrl, setLegacyThumbnailUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [assetPicker, setAssetPicker] = useState<{
    target: 'editor' | 'thumbnail';
    editor?: Editor;
    kind?: TiptapAssetRequestKind;
    initialFiles?: File[];
  } | null>(null);

  const { hasConflict, reloadServerDraft } = useServerDraftReconciliation({
    scopeKey: `gallery:${postId}`,
    snapshot: postId ? postQuery.data : null,
    draft: { title, titleKo, content, contentKo, author, thumbnailAssetId, legacyThumbnailUrl },
    toDraft: (data) => data
      ? {
          title: data.title,
          titleKo: data.title_ko || '',
          content: data.content,
          contentKo: data.content_ko || '',
          author: data.author,
          thumbnailAssetId: data.thumbnail_asset_id ? String(data.thumbnail_asset_id) : '',
          legacyThumbnailUrl: data.thumbnail_url || '',
        }
      : {
          title: '', titleKo: '', content: '', contentKo: '', author: '',
          thumbnailAssetId: '', legacyThumbnailUrl: '',
        },
    applyDraft: (nextDraft) => {
      setTitle(nextDraft.title);
      setTitleKo(nextDraft.titleKo);
      setContent(nextDraft.content);
      setContentKo(nextDraft.contentKo);
      setAuthor(nextDraft.author);
      setThumbnailAssetId(nextDraft.thumbnailAssetId);
      setLegacyThumbnailUrl(nextDraft.legacyThumbnailUrl);
    },
  });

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

    if (assetPicker.target === 'thumbnail') {
      setThumbnailAssetId(String(asset.assetId));
      setLegacyThumbnailUrl('');
      setMessage('대표 CMS 이미지가 선택되었습니다.');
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
      const sanitizeContent = (html: string) => (
        stripUnsafeCmsHtmlImages(html).replace(/(&nbsp;|&#160;|&#xA0;|\u00A0|&amp;nbsp;)/gi, ' ')
      );
      const cleanContent = sanitizeContent(content);
      const cleanContentKo = sanitizeContent(contentKo);

      const trimmedThumbnailAssetId = thumbnailAssetId.trim();
      const parsedThumbnailAssetId = parseCmsAssetId(trimmedThumbnailAssetId);

      if (!parsedThumbnailAssetId) {
        throw new Error('대표 이미지 Asset ID는 필수이며, 양의 정수여야 합니다.');
      }

      const payload: Partial<GalleryFormRecord> = {
        title,
        title_ko: titleKo,
        content: cleanContent,
        content_ko: cleanContentKo,
        author,
        thumbnail_asset_id: parsedThumbnailAssetId,
      };

      await updateCmsRecord<GalleryFormRecord>('gallery', postId, payload);
      await invalidateCmsRecordFamily(queryClient, 'gallery');
      setMessage('성공적으로 수정되었습니다.');
      setTimeout(() => {
        if (onBack) {
          onBack();
          return;
        }

        router.push(`/board/gallery/${postId}`);
      }, 1000);
    } catch (err: unknown) {
      setMessage(`오류 발생: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  if (postQuery.isLoading) return <p className="text-center p-8">Loading editor...</p>;
  if (postQuery.error) return <p className="text-center p-8">{getErrorMessage(postQuery.error)}</p>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>갤러리 게시물 수정</CardTitle>
          <CardDescription>내용을 수정하고 파일을 관리하세요.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CmsDraftConflictAlert hasConflict={hasConflict} onReload={reloadServerDraft} />
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="author">작성자</Label>
              <Input id="author" value={author} onChange={(e) => setAuthor(e.target.value)} required />
            </div>

            <Tabs defaultValue="en" className="border p-4 rounded-md">
              <TabsList className="mb-4">
                <TabsTrigger value="en">English (Primary)</TabsTrigger>
                <TabsTrigger value="ko">Korean (Optional)</TabsTrigger>
              </TabsList>

              <TabsContent value="en" className="space-y-4">
                <div className="space-y-2">
                  <Label>Title (EN)</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label>Content (EN)</Label>
                  <TiptapEditor value={content} onChange={setContent} onAssetRequest={handleAssetRequest} />
                </div>
              </TabsContent>

              <TabsContent value="ko" className="space-y-4">
                <div className="space-y-2">
                  <Label>제목 (KO)</Label>
                  <Input value={titleKo} onChange={(e) => setTitleKo(e.target.value)} placeholder="한글 제목" />
                </div>
                <div className="space-y-2">
                  <Label>내용 (KO)</Label>
                  <TiptapEditor value={contentKo} onChange={setContentKo} onAssetRequest={handleAssetRequest} />
                </div>
              </TabsContent>
            </Tabs>

            <div className="space-y-2 mt-4">
              <Label htmlFor="thumbnail-asset-id">대표 이미지 Asset ID</Label>
              {(thumbnailAssetId || legacyThumbnailUrl) && (
                <div className="mt-2">
                  <p className="text-sm font-medium mb-2">현재 이미지:</p>
                  <CmsImage
                    src={getCmsMediaUrl({
                      thumbnail_asset_id: thumbnailAssetId,
                      thumbnail_url: legacyThumbnailUrl,
                    }, 'thumbnail_url', 'thumbnail_asset_id')}
                    alt="Current thumbnail"
                    sizes="320px"
                    className="rounded-md border max-w-xs"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAssetPicker({ target: 'thumbnail' })}
                >
                  CMS 이미지 선택
                </Button>
                <Input
                  id="thumbnail-asset-id"
                  inputMode="numeric"
                  value={thumbnailAssetId}
                  onChange={(e) => setThumbnailAssetId(e.target.value.replace(/\D/g, ''))}
                  placeholder="예: 12"
                  required
                  className="max-w-[180px]"
                />
              </div>
            </div>
            <div className="flex justify-between items-center mt-8">
              <Button type="submit" disabled={loading}>{loading ? '수정 중...' : '수정 완료'}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (onBack) {
                    onBack();
                    return;
                  }

                  router.push(`/board/gallery/${postId}`);
                }}
              >
                취소
              </Button>
            </div>
            {message && <p className="pt-2 text-sm text-muted-foreground">{message}</p>}
          </form>
        </CardContent>
      </Card>
      <CmsAssetPickerDialog
        open={assetPicker !== null}
        assetKind={assetPicker?.target === 'editor' && assetPicker.kind === 'attachment' ? 'any' : 'image'}
        initialFiles={assetPicker?.initialFiles}
        onOpenChange={(open) => !open && setAssetPicker(null)}
        onSelectAsset={handleSelectCmsAsset}
      />
    </div>
  );
}
