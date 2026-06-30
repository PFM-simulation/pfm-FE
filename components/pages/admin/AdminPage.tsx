'use client';

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { createCmsRecord } from '@/lib/api/cms';
import { X } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
<<<<<<< HEAD:components/pages/AdminPage.tsx
import { useRouter } from 'next/navigation';
import { getErrorMessage } from '@/lib/cmsUtils';
import styles from './admin/AdminPage/AdminPage.module.css';
=======
import {
  getErrorMessage,
  parseCmsAssetId,
  resolveCmsAssetContentUrl,
} from '@/lib/cmsUtils';
>>>>>>> origin/dev:components/pages/admin/AdminPage.tsx

type ReactQuillComponent = typeof import('react-quill-new').default;
type ReactQuillInstance = InstanceType<ReactQuillComponent>;
type ReactQuillProps = React.ComponentProps<ReactQuillComponent>;
type Attachment = { name: string; url: string };
type QuillImageHandlerContext = {
  quill?: {
    getSelection: (focus?: boolean) => { index: number } | null;
    insertEmbed: (index: number, type: string, value: string) => void;
  };
};

interface AdminPageProps {
  embedded?: boolean;
  onOpenContentManagement?: () => void;
}

// 1. Dynamic import for ReactQuill to avoid SSR issues
const ReactQuill = dynamic<ReactQuillProps>(
  async () => {
    const { default: RQ } = await import('react-quill-new');

    // Register modules only on client side
    if (typeof window !== 'undefined') {
      try {
        const { default: ImageResize } = await import('quill-image-resize-module-react');
        RQ.Quill.register('modules/imageResize', ImageResize);
      } catch (e) {
        console.error('Failed to load ImageResize module', e);
      }
    }

    return RQ; // Ensure we return the component itself
  },
  {
    ssr: false,
    loading: () => <div className="h-64 w-full bg-muted animate-pulse rounded-md border" />
  }
) as ReactQuillComponent; // Keep the dynamic component aligned with the package ref type.

// Import styles (make sure this is compatible with your setup, otherwise might need copy to global)
import 'react-quill-new/dist/quill.snow.css';

export function AdminPage({
  embedded = false,
  onOpenContentManagement,
}: AdminPageProps) {
  const [postType, setPostType] = useState<'notice' | 'gallery' | 'publication' | 'project'>('notice');
  const [mounted, setMounted] = useState(false);

  // States
  const [title, setTitle] = useState('');
  const [titleKo, setTitleKo] = useState('');
  const [content, setContent] = useState('');
  const [contentKo, setContentKo] = useState('');

  const [author, setAuthor] = useState('Administrator');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  // Refs
  const quillRef = useRef<ReactQuillInstance | null>(null);
  const quillRefKo = useRef<ReactQuillInstance | null>(null);

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [thumbnailAssetId, setThumbnailAssetId] = useState('');
  const [pubData, setPubData] = useState({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  const [pubImageUrl, setPubImageUrl] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  const resetForm = () => {
    setTitle(''); setTitleKo('');
    setContent(''); setContentKo('');
    setAuthor('Administrator'); setThumbnailAssetId(''); setAttachments([]); setAttachmentName(''); setAttachmentUrl(''); setPubImageUrl('');
    setPubData({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  };

  // Handlers
  const handlePubDataChange = (e: React.ChangeEvent<HTMLInputElement>) => { const { name, value, type } = e.target; setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value })); };
  const removeAttachment = (index: number) => { setAttachments(attachments.filter((_, i) => i !== index)); };
  const addAttachment = () => {
    const name = attachmentName.trim();
    const url = attachmentUrl.trim();
    if (!name || !url) {
      setMessage('첨부파일 이름과 URL을 모두 입력하세요.');
      return;
    }
    setAttachments(prev => [...prev, { name, url }]);
    setAttachmentName('');
    setAttachmentUrl('');
    setMessage('');
  };

  // Image Handler
  const imageHandler = useCallback(function (this: QuillImageHandlerContext | undefined) {
    const assetId = window.prompt('삽입할 CMS 이미지 Asset ID를 입력하세요.');
    const imageUrl = resolveCmsAssetContentUrl(assetId);
    if (!imageUrl) {
      setMessage('이미지 Asset ID는 양의 정수여야 합니다.');
      return;
    }
    const editor = this?.quill ?? quillRef.current?.getEditor();
    if (editor) {
      const range = editor.getSelection(true);
      editor.insertEmbed(range?.index || 0, 'image', imageUrl);
    }
  }, []);

  // Modules Configuration
  const modules = useMemo(() => ({
    toolbar: {
      container: [
        [{ 'header': [1, 2, 3, false] }],
        ['bold', 'italic', 'underline', 'strike'],
        [{ 'align': [] }],
        [{ 'list': 'ordered' }, { 'list': 'bullet' }],
        ['link', 'image'],
        ['clean']
      ],
      handlers: { image: imageHandler },
    },
    imageResize: {
      parchment: null, // Let module handle parchment
      modules: ['Resize', 'DisplaySize', 'Toolbar']
    }
  }), [imageHandler]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      if (postType === 'notice') {
        await createCmsRecord('notices', {
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author, attachments
        });
      } else if (postType === 'gallery') {
        const parsedThumbnailAssetId = parseCmsAssetId(thumbnailAssetId);
        if (!parsedThumbnailAssetId) throw new Error('대표 이미지 Asset ID는 양의 정수여야 합니다.');

        await createCmsRecord('gallery', {
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author,
          thumbnail_asset_id: parsedThumbnailAssetId,
        });
      } else if (postType === 'publication') {
        const imageUrl = pubImageUrl.trim() || null;
        await createCmsRecord('publications', { title, abstract: content, image_url: imageUrl, ...pubData });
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
          <div className="space-y-2"><Label htmlFor="pub-image-url">썸네일 이미지 URL</Label><Input id="pub-image-url" type="url" value={pubImageUrl} onChange={(e) => setPubImageUrl(e.target.value)} placeholder="https://..." /></div>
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
              {mounted && (
                <div className="bg-background">
                  <ReactQuill
                    ref={quillRef}
                    theme="snow"
                    value={content}
                    onChange={setContent}
                    modules={modules}
                    className="min-h-[200px]"
                  />
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="ko" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title_ko">제목 (KO)</Label>
              <Input id="title_ko" value={titleKo} onChange={(e) => setTitleKo(e.target.value)} placeholder="한글 제목" />
            </div>
            <div className="space-y-2">
              <Label>내용 (KO)</Label>
              {mounted && (
                <div className="bg-background">
                  <ReactQuill
                    ref={quillRefKo}
                    theme="snow"
                    value={contentKo}
                    onChange={setContentKo}
                    modules={modules}
                    className="min-h-[200px]"
                  />
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>

        {postType === 'gallery' && <div className="space-y-2 mt-4"><Label htmlFor="thumbnail-asset-id">대표 이미지 Asset ID (필수)</Label><Input id="thumbnail-asset-id" inputMode="numeric" value={thumbnailAssetId} onChange={(e) => setThumbnailAssetId(e.target.value.replace(/\D/g, ''))} placeholder="예: 12" required /></div>}
        {postType === 'notice' && <div className="space-y-2 mt-4"><Label>첨부파일 URL</Label>
          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
            <Input value={attachmentName} onChange={(e) => setAttachmentName(e.target.value)} placeholder="파일명" />
            <Input type="url" value={attachmentUrl} onChange={(e) => setAttachmentUrl(e.target.value)} placeholder="https://..." />
            <Button type="button" variant="outline" onClick={addAttachment}>추가</Button>
          </div>
          {attachments.length > 0 && <div className="mt-2 space-y-2"><p className="text-sm font-medium">추가된 파일:</p><ul className="list-disc list-inside text-sm text-muted-foreground">{attachments.map((file, index) => (<li key={index} className="flex items-center justify-between gap-2"><a href={file.url} target="_blank" rel="noopener noreferrer" className="truncate text-primary underline">{file.name}</a><Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => removeAttachment(index)}><X className="h-4 w-4" /></Button></li>))}</ul></div>}
        </div>}
      </>
    );
  };

  if (!mounted) {
    return <div className="p-8 text-center text-muted-foreground">Loading Editor...</div>;
  }

  const pageClassName = embedded
    ? 'mx-auto max-w-4xl'
    : 'max-w-4xl mx-auto px-4 py-8';

  return (
<<<<<<< HEAD:components/pages/AdminPage.tsx
    <div className={`max-w-4xl mx-auto px-4 py-8 ${styles.quillScope}`}>
=======
    <div className={pageClassName}>
>>>>>>> origin/dev:components/pages/admin/AdminPage.tsx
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
            {renderPostForm()}
            <Button type="submit" disabled={loading} className="mt-8">{loading ? '제출 중...' : '게시물 등록'}</Button>
            {message && <p className="text-sm text-muted-foreground pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
