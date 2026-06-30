'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { CmsAssetUploadInput, getCmsAssetContentUrl } from '@/components/cms/CmsAssetUploadInput';
import { getCmsRecordData, updateCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import {
  getCmsMediaUrl,
  getErrorMessage,
  parseCmsAssetId,
} from '@/lib/cmsUtils';

interface EditGalleryPageProps {
  id: string;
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

export function EditGalleryPage({ id }: EditGalleryPageProps) {
  const postId = Number(id);
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [titleKo, setTitleKo] = useState('');
  const [content, setContent] = useState('');
  const [contentKo, setContentKo] = useState('');
  const [author, setAuthor] = useState('');
  const [thumbnailAssetId, setThumbnailAssetId] = useState('');
  const [legacyThumbnailUrl, setLegacyThumbnailUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const editorImageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageEditorRef = useRef<Editor | null>(null);

  useEffect(() => {
    const fetchPost = async () => {
      if (!postId) return;
      setLoading(true);
      try {
        const data = await getCmsRecordData<GalleryFormRecord>('gallery', postId);
        if (data) {
          setTitle(data.title);
          setTitleKo(data.title_ko || '');
          setContent(data.content);
          setContentKo(data.content_ko || '');
          setAuthor(data.author);
          setThumbnailAssetId(data.thumbnail_asset_id ? String(data.thumbnail_asset_id) : '');
          setLegacyThumbnailUrl(data.thumbnail_url || '');
        }
      } catch (error) {
        setMessage(`게시물 로딩 오류: ${getErrorMessage(error)}`);
      }
      setLoading(false);
    };
    fetchPost();
  }, [postId]);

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
      const sanitizeContent = (html: string) => html.replace(/(&nbsp;|&#160;|&#xA0;|\u00A0|&amp;nbsp;)/gi, ' ');
      const cleanContent = sanitizeContent(content);
      const cleanContentKo = sanitizeContent(contentKo);

      const trimmedThumbnailAssetId = thumbnailAssetId.trim();
      const parsedThumbnailAssetId = parseCmsAssetId(trimmedThumbnailAssetId);

      if (!parsedThumbnailAssetId) {
        throw new Error('대표 이미지 파일을 업로드해야 합니다.');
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
      setMessage('성공적으로 수정되었습니다.');
      setTimeout(() => router.push(`/board/gallery/${postId}`), 1000);
    } catch (err: unknown) {
      setMessage(`오류 발생: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <p className="text-center p-8">Loading editor...</p>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>갤러리 게시물 수정</CardTitle>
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
              <CmsAssetUploadInput
                id="thumbnail-asset-upload"
                label="대표 이미지 파일"
                accept="image/*"
                currentAssetId={thumbnailAssetId}
                currentUrl={getCmsMediaUrl({
                  thumbnail_asset_id: thumbnailAssetId,
                  thumbnail_url: legacyThumbnailUrl,
                }, 'thumbnail_url', 'thumbnail_asset_id')}
                previewAlt="Current thumbnail"
                onUploaded={(asset) => setThumbnailAssetId(String(asset.assetId))}
              />
            </div>
            <div className="flex justify-between items-center mt-8">
              <Button type="submit" disabled={loading}>{loading ? '수정 중...' : '수정 완료'}</Button>
              <Button type="button" variant="outline" onClick={() => router.push(`/board/gallery/${postId}`)}>취소</Button>
            </div>
            {message && <p className="pt-2 text-sm text-muted-foreground">{message}</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
