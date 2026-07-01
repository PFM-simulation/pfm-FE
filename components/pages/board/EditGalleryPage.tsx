'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { getCmsRecordData, updateCmsRecord } from '@/lib/api/cms';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import { CmsImage } from '@/components/cms/CmsImage';
import {
  getCmsMediaUrl,
  getErrorMessage,
  parseCmsAssetId,
} from '@/lib/cmsUtils';
import { readCmsImageFileAsDataUrl } from '@/lib/cmsFilePayload';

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

  const handleImageUpload = useCallback(async (editor: Editor) => {
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click();

    input.onchange = async () => {
      const file = input.files?.[0] ?? null;
      if (!file) return;

      try {
        const imageUrl = await readCmsImageFileAsDataUrl(file, '본문 이미지');
        editor.chain().focus().setImage({ src: imageUrl }).run();
        setMessage('본문 이미지가 추가되었습니다.');
      } catch (error: unknown) {
        setMessage(getErrorMessage(error));
      }
    };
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
                    className="rounded-md border max-w-xs"
                  />
                </div>
              )}
              <Input id="thumbnail-asset-id" inputMode="numeric" value={thumbnailAssetId} onChange={(e) => setThumbnailAssetId(e.target.value.replace(/\D/g, ''))} placeholder="예: 12" required />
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
