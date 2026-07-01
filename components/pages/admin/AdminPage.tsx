'use client';

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { createCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import { X } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CmsImage } from '@/components/cms/CmsImage';
import { FileUploadDialog } from '@/components/ui/file-upload-dialog';
import { getUploadedCmsAssetUrl } from '@/lib/cmsAssetUpload';
import {
  getErrorMessage,
  parseCmsAssetId,
  resolveCmsAssetContentUrl,
} from '@/lib/cmsUtils';
import styles from './AdminPage/AdminPage.module.css';

type ReactQuillComponent = typeof import('react-quill-new').default;
type ReactQuillInstance = InstanceType<ReactQuillComponent>;
type ReactQuillProps = React.ComponentProps<ReactQuillComponent>;
type Attachment = { name: string; url: string };
type QuillImageEditor = {
  getSelection: (focus?: boolean) => { index: number } | null;
  insertEmbed: (index: number, type: string, value: string) => void;
};
type QuillImageHandlerContext = {
  quill?: QuillImageEditor;
};
type PendingImageInsert = {
  editor: QuillImageEditor;
  index: number;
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
  const pendingImageInsertRef = useRef<PendingImageInsert | null>(null);

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [thumbnailAssetId, setThumbnailAssetId] = useState('');
  const [pubData, setPubData] = useState({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  const [pubImageUrl, setPubImageUrl] = useState('');
  const [isImageUploadDialogOpen, setIsImageUploadDialogOpen] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [isImageUploading, setIsImageUploading] = useState(false);
  const [isAttachmentUploading, setIsAttachmentUploading] = useState(false);
  const [isThumbnailUploading, setIsThumbnailUploading] = useState(false);
  const [isPublicationImageUploading, setIsPublicationImageUploading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resetForm = () => {
    setTitle(''); setTitleKo('');
    setContent(''); setContentKo('');
    setAuthor('Administrator'); setThumbnailAssetId(''); setAttachments([]); setPubImageUrl('');
    setPubData({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  };

  // Handlers
  const handlePubDataChange = (e: React.ChangeEvent<HTMLInputElement>) => { const { name, value, type } = e.target; setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value })); };
  const removeAttachment = (index: number) => { setAttachments(attachments.filter((_, i) => i !== index)); };

  // Image Handler
  const imageHandler = useCallback(function (this: QuillImageHandlerContext | undefined) {
    const editor = this?.quill ?? quillRef.current?.getEditor();

    if (!editor) {
      setMessage('이미지를 삽입할 편집기를 찾을 수 없습니다.');
      return;
    }

    const range = editor.getSelection(true);
    pendingImageInsertRef.current = {
      editor,
      index: range?.index ?? 0,
    };
    setImageUploadError('');
    setIsImageUploadDialogOpen(true);
  }, []);

  const handleImageUploadDialogOpenChange = useCallback((open: boolean) => {
    setIsImageUploadDialogOpen(open);

    if (!open) {
      pendingImageInsertRef.current = null;
      setImageUploadError('');
    }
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

    const pendingImageInsert = pendingImageInsertRef.current;
    if (!pendingImageInsert) {
      setImageUploadError('이미지를 삽입할 편집기를 찾을 수 없습니다.');
      return;
    }

    setIsImageUploading(true);
    setImageUploadError('');

    try {
      const uploadedAsset = await uploadCmsAsset(file);
      const imageUrl = getUploadedCmsAssetUrl(uploadedAsset);
      if (!imageUrl) throw new Error('업로드된 이미지 URL을 확인할 수 없습니다.');

      pendingImageInsert.editor.insertEmbed(pendingImageInsert.index, 'image', imageUrl);
      setMessage('');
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

      setAttachments(prev => [...prev, ...uploadedAttachments]);
      setMessage(`${uploadedAttachments.length}개 파일을 업로드했습니다.`);
    } catch (error) {
      setMessage(`첨부파일 업로드 실패: ${getErrorMessage(error)}`);
    } finally {
      setIsAttachmentUploading(false);
      event.target.value = '';
    }
  };

  const handleThumbnailFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsThumbnailUploading(true);
    setMessage('');

    try {
      const uploadedAsset = await uploadCmsAsset(file);
      setThumbnailAssetId(String(uploadedAsset.assetId));
      setMessage('대표 이미지를 업로드했습니다.');
    } catch (error) {
      setMessage(`대표 이미지 업로드 실패: ${getErrorMessage(error)}`);
    } finally {
      setIsThumbnailUploading(false);
      event.target.value = '';
    }
  };

  const handlePublicationImageFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsPublicationImageUploading(true);
    setMessage('');

    try {
      const uploadedAsset = await uploadCmsAsset(file);
      const imageUrl = getUploadedCmsAssetUrl(uploadedAsset);
      if (!imageUrl) throw new Error('업로드된 이미지 URL을 확인할 수 없습니다.');

      setPubImageUrl(imageUrl);
      setMessage('썸네일 이미지를 업로드했습니다.');
    } catch (error) {
      setMessage(`썸네일 이미지 업로드 실패: ${getErrorMessage(error)}`);
    } finally {
      setIsPublicationImageUploading(false);
      event.target.value = '';
    }
  };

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
          <div className="space-y-2">
            <Label htmlFor="pub-image-file">썸네일 이미지 파일</Label>
            {pubImageUrl && <CmsImage src={pubImageUrl} alt={title || 'Publication thumbnail'} className="max-w-xs rounded-md border" />}
            <Input id="pub-image-file" type="file" accept="image/*" disabled={isPublicationImageUploading} onChange={handlePublicationImageFileChange} />
            {isPublicationImageUploading && <p className="text-sm text-muted-foreground">썸네일 이미지를 업로드하는 중입니다.</p>}
          </div>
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

        {postType === 'gallery' && <div className="space-y-2 mt-4">
          <Label htmlFor="thumbnail-file">대표 이미지 파일 (필수)</Label>
          {thumbnailAssetId && (
            <div className="space-y-2">
              <CmsImage src={resolveCmsAssetContentUrl(thumbnailAssetId)} alt={title || 'Gallery thumbnail'} className="max-w-xs rounded-md border" />
              <p className="text-xs text-muted-foreground">업로드된 Asset ID: {thumbnailAssetId}</p>
            </div>
          )}
          <Input id="thumbnail-file" type="file" accept="image/*" disabled={isThumbnailUploading} onChange={handleThumbnailFileChange} />
          {isThumbnailUploading && <p className="text-sm text-muted-foreground">대표 이미지를 업로드하는 중입니다.</p>}
        </div>}
        {postType === 'notice' && <div className="space-y-2 mt-4"><Label htmlFor="notice-attachments">첨부파일 업로드</Label>
          <Input id="notice-attachments" type="file" multiple disabled={isAttachmentUploading} onChange={handleAttachmentFilesChange} />
          {isAttachmentUploading && <p className="text-sm text-muted-foreground">첨부파일을 업로드하는 중입니다.</p>}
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
    <div className={`${pageClassName} ${styles.quillScope}`}>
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
      <FileUploadDialog
        open={isImageUploadDialogOpen}
        onOpenChange={handleImageUploadDialogOpenChange}
        title="CMS 이미지 업로드"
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
