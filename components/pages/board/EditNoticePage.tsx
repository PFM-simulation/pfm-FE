'use client';

import React, { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { updateCmsRecord } from '@/lib/api/cms';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import type { TiptapAssetRequestKind, TiptapAssetRequestOptions } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import type { CmsAssetDto } from '@/lib/api/cms';
import {
  formatCmsAssetIdList,
  getErrorMessage,
  parseCmsAssetIdList,
  resolveCmsAssetContentUrl,
  stripUnsafeCmsHtmlImages,
} from '@/lib/cmsUtils';
import { invalidateCmsRecordFamily, useCmsRecordQuery } from '@/hooks/useCmsQueries';
import { useServerDraftReconciliation } from '@/hooks/useServerDraftReconciliation';
import { CmsDraftConflictAlert } from '@/components/pages/cms/CmsDraftConflictAlert';

interface Attachment { name: string; url: string; }

interface NoticeFormRecord {
  title: string;
  title_ko?: string;
  content: string;
  content_ko?: string;
  author: string;
  attachments?: Attachment[] | null;
  attachment_asset_ids?: Array<number | string> | null;
}

interface EditNoticePageProps {
  id: string;
  onBack?: () => void;
}

export function EditNoticePage({ id, onBack }: EditNoticePageProps) {
  const noticeId = Number(id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const noticeQuery = useCmsRecordQuery<NoticeFormRecord>('notices', noticeId, !!noticeId);

  const [title, setTitle] = useState('');
  const [titleKo, setTitleKo] = useState('');
  const [content, setContent] = useState('');
  const [contentKo, setContentKo] = useState('');
  const [author, setAuthor] = useState('');
  const [attachmentAssetIds, setAttachmentAssetIds] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [assetPicker, setAssetPicker] = useState<{
    editor: Editor;
    kind: TiptapAssetRequestKind;
    initialFiles?: File[];
  } | null>(null);
  const [attachmentAssetPickerOpen, setAttachmentAssetPickerOpen] = useState(false);

  const { hasConflict, reloadServerDraft } = useServerDraftReconciliation({
    scopeKey: `notices:${noticeId}`,
    snapshot: noticeId ? noticeQuery.data : null,
    draft: { title, titleKo, content, contentKo, author, attachmentAssetIds },
    toDraft: (data) => data
      ? {
          title: data.title,
          titleKo: data.title_ko || '',
          content: data.content,
          contentKo: data.content_ko || '',
          author: data.author,
          attachmentAssetIds: formatCmsAssetIdList(data.attachment_asset_ids),
        }
      : { title: '', titleKo: '', content: '', contentKo: '', author: '', attachmentAssetIds: '' },
    applyDraft: (nextDraft) => {
      setTitle(nextDraft.title);
      setTitleKo(nextDraft.titleKo);
      setContent(nextDraft.content);
      setContentKo(nextDraft.contentKo);
      setAuthor(nextDraft.author);
      setAttachmentAssetIds(nextDraft.attachmentAssetIds);
    },
  });

  const handleAssetRequest = useCallback((
    editor: Editor,
    kind: TiptapAssetRequestKind,
    options?: TiptapAssetRequestOptions,
  ) => {
    setAssetPicker({ editor, kind, initialFiles: options?.files });
  }, []);

  const handleSelectCmsAsset = useCallback((asset: CmsAssetDto) => {
    if (!assetPicker) return;
    const assetUrl = asset.contentPath || resolveCmsAssetContentUrl(asset.assetId);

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
            marks: [
              {
                type: 'link',
                attrs: { href: assetUrl },
              },
            ],
          },
        ],
      })
      .run();
    setMessage('CMS 첨부파일이 본문에 추가되었습니다.');
  }, [assetPicker]);

  const handleSelectAttachmentAsset = useCallback((asset: CmsAssetDto) => {
    const parsedCurrentIds = parseCmsAssetIdList(attachmentAssetIds) ?? [];
    if (parsedCurrentIds.includes(asset.assetId)) return;

    setAttachmentAssetIds([...parsedCurrentIds, asset.assetId].join('\n'));
    setMessage('CMS 첨부파일이 추가되었습니다.');
  }, [attachmentAssetIds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      // Sanitize content before saving
      const sanitizeContent = (html: string) => (
        stripUnsafeCmsHtmlImages(html).replace(/(&nbsp;|&#160;|&#xA0;|\u00A0|&amp;nbsp;)/gi, ' ')
      );
      const cleanContent = sanitizeContent(content);
      const cleanContentKo = sanitizeContent(contentKo);
      const parsedAttachmentAssetIds = parseCmsAssetIdList(attachmentAssetIds);
      if (!parsedAttachmentAssetIds) {
        throw new Error('첨부파일 Asset ID는 쉼표 또는 줄바꿈으로 구분한 양의 정수여야 합니다.');
      }

      await updateCmsRecord<NoticeFormRecord>('notices', noticeId, {
        title,
        title_ko: titleKo,
        content: cleanContent,
        content_ko: cleanContentKo,
        author,
        attachment_asset_ids: parsedAttachmentAssetIds,
      });
      await invalidateCmsRecordFamily(queryClient, 'notices');

      setMessage('성공적으로 수정되었습니다.');
      setTimeout(() => {
        if (onBack) {
          onBack();
          return;
        }

        router.push(`/board/news/${noticeId}`);
      }, 1500);
    } catch (err: unknown) {
      setMessage(`수정 중 오류 발생: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  if (noticeQuery.isLoading) return <p className="text-center p-8">Loading editor...</p>;
  if (noticeQuery.error) return <p className="text-center p-8">{getErrorMessage(noticeQuery.error)}</p>;

  const attachmentAssetLinks = (parseCmsAssetIdList(attachmentAssetIds) ?? [])
    .map((assetId) => ({
      assetId,
      url: resolveCmsAssetContentUrl(assetId),
    }))
    .filter((attachment): attachment is { assetId: number; url: string } => Boolean(attachment.url));

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>공지사항 수정</CardTitle>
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
              <Label htmlFor="attachment-asset-ids">첨부파일 Asset IDs</Label>
              {attachmentAssetLinks.length > 0 && (
                <div className="mt-2 space-y-2">
                  <p className="text-sm font-medium">현재 파일:</p>
                  <ul className="list-disc list-inside text-sm text-muted-foreground">
                    {attachmentAssetLinks.map(({ assetId, url }) => (
                      <li key={assetId} className="flex items-center justify-between gap-2">
                        <a href={url} target="_blank" rel="noopener noreferrer" className="truncate text-primary underline">Asset #{assetId}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Textarea
                id="attachment-asset-ids"
                value={attachmentAssetIds}
                onChange={(e) => setAttachmentAssetIds(e.target.value)}
                placeholder={'예:\n12\n13'}
                rows={3}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setAttachmentAssetPickerOpen(true)}
              >
                CMS 첨부 자산 선택
              </Button>
              <p className="text-xs text-muted-foreground">참조 스토리지 파일은 CMS asset으로 가져온 뒤 asset ID만 저장합니다.</p>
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

                  router.push(`/board/news/${noticeId}`);
                }}
              >
                취소
              </Button>
            </div>
            {message && <p className="pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>
      <CmsAssetPickerDialog
        open={assetPicker !== null}
        assetKind={assetPicker?.kind === 'image' ? 'image' : 'any'}
        initialFiles={assetPicker?.initialFiles}
        onOpenChange={(open) => !open && setAssetPicker(null)}
        onSelectAsset={handleSelectCmsAsset}
      />
      <CmsAssetPickerDialog
        open={attachmentAssetPickerOpen}
        assetKind="any"
        onOpenChange={setAttachmentAssetPickerOpen}
        onSelectAsset={handleSelectAttachmentAsset}
      />
    </div>
  );
}
