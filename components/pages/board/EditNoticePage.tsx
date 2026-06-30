'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { CmsAssetUploadInput, getCmsAssetContentUrl } from '@/components/cms/CmsAssetUploadInput';
import { getCmsRecordData, updateCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import { X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import { getErrorMessage } from '@/lib/cmsUtils';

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
}

export function EditNoticePage({ id }: EditNoticePageProps) {
  const noticeId = Number(id);
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [titleKo, setTitleKo] = useState('');
  const [content, setContent] = useState('');
  const [contentKo, setContentKo] = useState('');
  const [author, setAuthor] = useState('');
  const [existingAttachments, setExistingAttachments] = useState<Attachment[]>([]);
  const [attachmentAssetIds, setAttachmentAssetIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const editorImageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageEditorRef = useRef<Editor | null>(null);

  useEffect(() => {
    const fetchNotice = async () => {
      if (!noticeId) return;
      setLoading(true);
      const data = await getCmsRecordData<NoticeFormRecord>('notices', noticeId);
      if (data) {
        setTitle(data.title);
        setTitleKo(data.title_ko || '');
        setContent(data.content);
        setContentKo(data.content_ko || '');
        setAuthor(data.author);
        setExistingAttachments(data.attachments || []);
        setAttachmentAssetIds(
          (data.attachment_asset_ids || [])
            .map(assetId => Number(assetId))
            .filter(assetId => Number.isSafeInteger(assetId) && assetId > 0),
        );
      }
      setLoading(false);
    };
    fetchNotice();
  }, [noticeId]);

  const removeExistingAttachment = (index: number) => {
    setExistingAttachments(existingAttachments.filter((_, i) => i !== index));
  };

  const removeAttachmentAsset = (assetId: number) => {
    setAttachmentAssetIds(prev => prev.filter(currentAssetId => currentAssetId !== assetId));
  };

  const addAttachmentAsset = (asset: { assetId: number }) => {
    setAttachmentAssetIds(prev => (
      prev.includes(asset.assetId) ? prev : [...prev, asset.assetId]
    ));
    setMessage('');
  };

  const handleImageUpload = useCallback((editor: Editor) => {
    pendingImageEditorRef.current = editor;
    editorImageInputRef.current?.click();
  }, []);

  const handleEditorImageFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;

    setLoading(true);
    setMessage('');
    try {
      const asset = await uploadCmsAsset(file);
      const imageUrl = getCmsAssetContentUrl(asset);
      if (!imageUrl || !pendingImageEditorRef.current) {
        throw new Error('업로드한 이미지를 에디터에 삽입할 수 없습니다.');
      }
      pendingImageEditorRef.current.chain().focus().setImage({ src: imageUrl }).run();
    } catch (error: unknown) {
      setMessage(`이미지 업로드 오류: ${getErrorMessage(error)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      // Sanitize content before saving
      const sanitizeContent = (html: string) => html.replace(/(&nbsp;|&#160;|&#xA0;|\u00A0|&amp;nbsp;)/gi, ' ');
      const cleanContent = sanitizeContent(content);
      const cleanContentKo = sanitizeContent(contentKo);

      await updateCmsRecord<NoticeFormRecord>('notices', noticeId, {
        title,
        title_ko: titleKo,
        content: cleanContent,
        content_ko: cleanContentKo,
        author,
        attachment_asset_ids: attachmentAssetIds,
        attachments: existingAttachments,
      });

      setMessage('성공적으로 수정되었습니다.');
      setTimeout(() => router.push(`/board/news/${noticeId}`), 1500);
    } catch (err: unknown) {
      setMessage(`수정 중 오류 발생: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <p className="text-center p-8">Loading editor...</p>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>공지사항 수정</CardTitle>
          <CardDescription>내용을 수정하고 파일을 관리하세요.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <input
              ref={editorImageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleEditorImageFileChange}
            />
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
                  <TiptapEditor value={content} onChange={setContent} onImageUpload={handleImageUpload} />
                </div>
              </TabsContent>

              <TabsContent value="ko" className="space-y-4">
                <div className="space-y-2">
                  <Label>제목 (KO)</Label>
                  <Input value={titleKo} onChange={(e) => setTitleKo(e.target.value)} placeholder="한글 제목" />
                </div>
                <div className="space-y-2">
                  <Label>내용 (KO)</Label>
                  <TiptapEditor value={contentKo} onChange={setContentKo} onImageUpload={handleImageUpload} />
                </div>
              </TabsContent>
            </Tabs>

            <div className="space-y-2 mt-4">
              <Label>첨부파일</Label>
              {existingAttachments.length > 0 && (
                <div className="mt-2 space-y-2">
                  <p className="text-sm font-medium">기존 URL 파일:</p>
                  <ul className="list-disc list-inside text-sm text-muted-foreground">
                    {existingAttachments.map((file, index) => (
                      <li key={index} className="flex items-center justify-between gap-2">
                        <a href={file.url} target="_blank" rel="noopener noreferrer" className="truncate text-primary underline">{file.name}</a>
                        <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => removeExistingAttachment(index)}><X className="h-4 w-4" /></Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {attachmentAssetIds.length > 0 && (
                <div className="mt-2 space-y-2">
                  <p className="text-sm font-medium">업로드된 파일:</p>
                  <ul className="list-disc list-inside text-sm text-muted-foreground">
                    {attachmentAssetIds.map(assetId => (
                      <li key={assetId} className="flex items-center justify-between gap-2">
                        <a href={getCmsAssetContentUrl({ assetId })} target="_blank" rel="noopener noreferrer" className="truncate text-primary underline">
                          Asset #{assetId}
                        </a>
                        <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => removeAttachmentAsset(assetId)}><X className="h-4 w-4" /></Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <CmsAssetUploadInput
                label="새 첨부파일"
                helperText="파일을 선택하면 CMS asset으로 업로드되고 저장 시 공지사항에 연결됩니다."
                showPreview={false}
                onUploaded={addAttachmentAsset}
              />
            </div>
            <div className="flex justify-between items-center mt-8">
              <Button type="submit" disabled={loading}>{loading ? '수정 중...' : '수정 완료'}</Button>
              <Button type="button" variant="outline" onClick={() => router.push(`/board/news/${noticeId}`)}>취소</Button>
            </div>
            {message && <p className="pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
