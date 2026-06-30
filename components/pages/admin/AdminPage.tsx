'use client';

import React, { useState, useRef, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { CmsAssetUploadInput, getCmsAssetContentUrl } from '@/components/cms/CmsAssetUploadInput';
import { createCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import { TiptapEditor } from '@/components/ui/tiptap-editor';
import type { Editor } from '@tiptap/react';
import { X } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getErrorMessage,
  parseCmsAssetId,
} from '@/lib/cmsUtils';

type Attachment = { assetId: number; name: string; url: string };

interface AdminPageProps {
  embedded?: boolean;
  onOpenContentManagement?: () => void;
}

export function AdminPage({
  embedded = false,
  onOpenContentManagement,
}: AdminPageProps) {
  const [postType, setPostType] = useState<'notice' | 'gallery' | 'publication' | 'project'>('notice');

  // States
  const [title, setTitle] = useState('');
  const [titleKo, setTitleKo] = useState('');
  const [content, setContent] = useState('');
  const [contentKo, setContentKo] = useState('');

  const [author, setAuthor] = useState('Administrator');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const editorImageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageEditorRef = useRef<Editor | null>(null);

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [thumbnailAssetId, setThumbnailAssetId] = useState('');
  const [pubData, setPubData] = useState({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  const [publicationImageAssetId, setPublicationImageAssetId] = useState('');
  const [editorResetKey, setEditorResetKey] = useState(0);

  const resetForm = () => {
    setTitle(''); setTitleKo('');
    setContent(''); setContentKo('');
    setAuthor('Administrator'); setThumbnailAssetId(''); setAttachments([]); setPublicationImageAssetId('');
    setPubData({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
    setEditorResetKey(prev => prev + 1);
  };

  // Handlers
  const handlePubDataChange = (e: React.ChangeEvent<HTMLInputElement>) => { const { name, value, type } = e.target; setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value })); };
  const removeAttachment = (index: number) => { setAttachments(attachments.filter((_, i) => i !== index)); };

  const addUploadedAttachment = (asset: { assetId: number; fileName: string }) => {
    setAttachments(prev => [
      ...prev,
      {
        assetId: asset.assetId,
        name: asset.fileName,
        url: getCmsAssetContentUrl(asset),
      },
    ]);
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
      const editor = pendingImageEditorRef.current;
      if (!editor || !imageUrl) {
        throw new Error('업로드한 이미지 URL을 에디터에 삽입할 수 없습니다.');
      }
      editor.chain().focus().setImage({ src: imageUrl }).run();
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
      if (postType === 'notice') {
        await createCmsRecord('notices', {
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author,
          attachment_asset_ids: attachments.map(attachment => attachment.assetId),
        });
      } else if (postType === 'gallery') {
        const parsedThumbnailAssetId = parseCmsAssetId(thumbnailAssetId);
        if (!parsedThumbnailAssetId) throw new Error('대표 이미지 파일을 업로드해야 합니다.');

        await createCmsRecord('gallery', {
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author,
          thumbnail_asset_id: parsedThumbnailAssetId,
        });
      } else if (postType === 'publication') {
        const parsedImageAssetId = parseCmsAssetId(publicationImageAssetId);
        await createCmsRecord('publications', {
          title,
          abstract: content,
          image_asset_id: parsedImageAssetId,
          ...pubData,
        });
      }

      setMessage('게시물이 성공적으로 등록되었습니다!');
      resetForm();
    } catch (err: unknown) {
      setMessage(`오류 발생: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const renderPostForm = () => {
    if (postType === 'publication') {
      return (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2"><Label htmlFor="title">제목 (Title)</Label><Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="authors">저자 (Authors)</Label><Input id="authors" name="authors" value={pubData.authors} onChange={handlePubDataChange} required /></div>
            <div className="space-y-2"><Label htmlFor="journal">학술지 (Journal)</Label><Input id="journal" name="journal" value={pubData.journal} onChange={handlePubDataChange} /></div>
            <div className="space-y-2"><Label htmlFor="year">연도 (Year)</Label><Input id="year" name="year" type="number" value={pubData.year} onChange={handlePubDataChange} required /></div>
            <div className="space-y-2"><Label htmlFor="doi_link">DOI 링크</Label><Input id="doi_link" name="doi_link" value={pubData.doi_link} onChange={handlePubDataChange} /></div>
          </div>
          <div className="space-y-2"><Label>초록 (Abstract)</Label><Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={6} /></div>
          <CmsAssetUploadInput
            id="publication-image-upload"
            label="썸네일 이미지 파일"
            accept="image/*"
            currentAssetId={publicationImageAssetId}
            onUploaded={(asset) => setPublicationImageAssetId(String(asset.assetId))}
          />
          <div className="flex items-center space-x-2 pt-2"><Checkbox id="is_featured" checked={pubData.is_featured} onCheckedChange={(checked) => setPubData(prev => ({ ...prev, is_featured: !!checked }))} /><Label htmlFor="is_featured">Featured Publication으로 지정</Label></div>
        </div>
      );
    }
    return (
      <>
        <div className="space-y-2"><Label htmlFor="author">작성자</Label><Input id="author" value={author} onChange={(e) => setAuthor(e.target.value)} required /></div>

        {/* Tabs for English and Korean */}
        <Tabs defaultValue="en" className="border p-4 rounded-md mt-4">
          <TabsList className="mb-4">
            <TabsTrigger value="en">English (Primary)</TabsTrigger>
            <TabsTrigger value="ko">Korean (Optional)</TabsTrigger>
          </TabsList>

          <TabsContent value="en" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title (EN)</Label>
              <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title in English" required />
            </div>
            <div className="space-y-2">
              <Label>Content (EN)</Label>
              <TiptapEditor
                key={`content-en-${editorResetKey}`}
                value={content}
                onChange={setContent}
                onImageUpload={handleImageUpload}
              />
            </div>
          </TabsContent>

          <TabsContent value="ko" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title_ko">제목 (KO)</Label>
              <Input id="title_ko" value={titleKo} onChange={(e) => setTitleKo(e.target.value)} placeholder="한글 제목" />
            </div>
            <div className="space-y-2">
              <Label>내용 (KO)</Label>
              <TiptapEditor
                key={`content-ko-${editorResetKey}`}
                value={contentKo}
                onChange={setContentKo}
                onImageUpload={handleImageUpload}
              />
            </div>
          </TabsContent>
        </Tabs>

        {postType === 'gallery' && (
          <div className="mt-4">
            <CmsAssetUploadInput
              id="thumbnail-asset-upload"
              label="대표 이미지 파일 (필수)"
              accept="image/*"
              currentAssetId={thumbnailAssetId}
              onUploaded={(asset) => setThumbnailAssetId(String(asset.assetId))}
            />
          </div>
        )}
        {postType === 'notice' && <div className="space-y-2 mt-4">
          <CmsAssetUploadInput
            id="notice-attachment-upload"
            label="첨부파일"
            helperText="파일을 선택하면 CMS asset으로 업로드되고 공지사항 첨부 목록에 추가됩니다."
            showPreview={false}
            onUploaded={addUploadedAttachment}
          />
          {attachments.length > 0 && <div className="mt-2 space-y-2"><p className="text-sm font-medium">추가된 파일:</p><ul className="list-disc list-inside text-sm text-muted-foreground">{attachments.map((file, index) => (<li key={index} className="flex items-center justify-between gap-2"><a href={file.url} target="_blank" rel="noopener noreferrer" className="truncate text-primary underline">{file.name}</a><Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => removeAttachment(index)}><X className="h-4 w-4" /></Button></li>))}</ul></div>}
        </div>}
      </>
    );
  };

  const pageClassName = embedded
    ? 'mx-auto max-w-4xl'
    : 'max-w-4xl mx-auto px-4 py-8';

  return (
    <div className={pageClassName}>
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>게시물 관리</CardTitle>
              <CardDescription>공지사항, 갤러리, 논문, 프로젝트를 등록합니다.</CardDescription>
            </div>
            {onOpenContentManagement && (
              <Button variant="link" onClick={onOpenContentManagement}>
                콘텐츠 관리 탭으로 →
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-6">
            <ToggleGroup type="single" value={postType} onValueChange={(value) => { if (value === 'notice' || value === 'gallery' || value === 'publication' || value === 'project') { setPostType(value); resetForm(); } }}>
              <ToggleGroupItem value="notice">공지사항</ToggleGroupItem>
              <ToggleGroupItem value="gallery">갤러리</ToggleGroupItem>
              <ToggleGroupItem value="publication">Publication</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <form onSubmit={handleSubmit} className="space-y-6">
            <input
              ref={editorImageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleEditorImageFileChange}
            />
            {renderPostForm()}
            <Button type="submit" disabled={loading} className="mt-8">{loading ? '제출 중...' : '게시물 등록'}</Button>
            {message && <p className="text-sm text-muted-foreground pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>

    </div>
  );
}
