'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { getCmsRecordData, updateCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import { X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import { FileUploadDialog } from '@/components/ui/file-upload-dialog';
import type { Editor } from '@tiptap/react';
import { getUploadedCmsAssetUrl } from '@/lib/cmsAssetUpload';
import { getErrorMessage } from '@/lib/cmsUtils';

interface Attachment { name: string; url: string; }

interface NoticeFormRecord {
  title: string;
  title_ko?: string;
  content: string;
  content_ko?: string;
  author: string;
  attachments?: Attachment[] | null;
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
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isImageUploadDialogOpen, setIsImageUploadDialogOpen] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [isImageUploading, setIsImageUploading] = useState(false);
  const [isAttachmentUploading, setIsAttachmentUploading] = useState(false);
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
      }
      setLoading(false);
    };
    fetchNotice();
  }, [noticeId]);

  const removeExistingAttachment = (index: number) => {
    setExistingAttachments(existingAttachments.filter((_, i) => i !== index));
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

  const handleAttachmentFilesChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    setIsAttachmentUploading(true);
    setMessage('');

    try {
      const uploadedAssets = await Promise.all(files.map(file => uploadCmsAsset(file)));
      const uploadedAttachments = uploadedAssets.map((asset) => ({
        name: asset.fileName,
        url: getUploadedCmsAssetUrl(asset),
      }));

      if (uploadedAttachments.some(attachment => !attachment.url)) {
        throw new Error('업로드된 파일 URL을 확인할 수 없습니다.');
      }

      setExistingAttachments(prev => [...prev, ...uploadedAttachments]);
      setMessage(`${uploadedAttachments.length}개 파일을 업로드했습니다.`);
    } catch (error) {
      setMessage(`첨부파일 업로드 실패: ${getErrorMessage(error)}`);
    } finally {
      setIsAttachmentUploading(false);
      event.target.value = '';
    }
  };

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
              <Label htmlFor="notice-edit-attachments">첨부파일 업로드</Label>
              {existingAttachments.length > 0 && (
                <div className="mt-2 space-y-2">
                  <p className="text-sm font-medium">현재 파일:</p>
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
              <Input id="notice-edit-attachments" type="file" multiple disabled={isAttachmentUploading} onChange={handleAttachmentFilesChange} />
              {isAttachmentUploading && <p className="text-sm text-muted-foreground">첨부파일을 업로드하는 중입니다.</p>}
            </div>
            <div className="flex justify-between items-center mt-8">
              <Button type="submit" disabled={loading}>{loading ? '수정 중...' : '수정 완료'}</Button>
              <Button type="button" variant="outline" onClick={() => router.push(`/board/news/${noticeId}`)}>취소</Button>
            </div>
            {message && <p className="pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>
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
    </div>
  );
}
