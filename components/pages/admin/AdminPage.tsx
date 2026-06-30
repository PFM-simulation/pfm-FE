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
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CmsAssetIdField } from '@/components/pages/cms/CmsAssetIdField';
import {
  getErrorMessage,
  parseCmsAssetId,
  parseCmsAssetIdList,
  resolveCmsAssetContentUrl,
} from '@/lib/cmsUtils';

type ReactQuillComponent = typeof import('react-quill-new').default;
type ReactQuillInstance = InstanceType<ReactQuillComponent>;
type ReactQuillProps = React.ComponentProps<ReactQuillComponent>;
type QuillEditorLike = {
  getSelection: (focus?: boolean) => { index: number } | null;
  insertEmbed: (index: number, type: string, value: unknown, source?: string) => void;
  setSelection?: (index: number, length?: number, source?: string) => void;
};
type QuillImageHandlerContext = {
  quill?: QuillEditorLike;
};
type FileAttachmentValue = {
  name: string;
  dataUrl: string;
  type: string;
  size: number;
};
type QuillConstructorLike = {
  import: (path: string) => unknown;
  register: (definition: unknown, overwrite?: boolean) => void;
  imports?: Record<string, unknown>;
};

const MAX_EMBEDDED_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_EMBEDDED_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const UNSAFE_ATTACHMENT_URL = 'about:blank';

function sanitizeFileAttachmentUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return UNSAFE_ATTACHMENT_URL;
  const trimmedValue = value.trim();

  try {
    const parsedUrl = new URL(trimmedValue);
    if (parsedUrl.protocol !== 'data:') return UNSAFE_ATTACHMENT_URL;
  } catch {
    return UNSAFE_ATTACHMENT_URL;
  }

  return /^data:[^,]*;base64,/i.test(trimmedValue)
    ? trimmedValue
    : UNSAFE_ATTACHMENT_URL;
}

function formatFileSizeLimit(sizeBytes: number): string {
  return `${Math.floor(sizeBytes / 1024 / 1024)}MB`;
}

interface AdminPageProps {
  embedded?: boolean;
  onOpenContentManagement?: () => void;
}

function registerFileAttachmentBlot(Quill: QuillConstructorLike) {
  if (Quill.imports?.['formats/fileAttachment']) return;

  const BlockEmbed = Quill.import('blots/block/embed') as {
    new(...args: unknown[]): object;
    create: (value?: unknown) => HTMLElement;
  };

  class FileAttachmentBlot extends BlockEmbed {
    static blotName = 'fileAttachment';
    static tagName = 'DIV';
    static className = 'ql-file-attachment';

    static create(value: FileAttachmentValue) {
      const node = super.create(value);
      const attachmentName = value.name || 'attachment';
      const attachmentUrl = sanitizeFileAttachmentUrl(value.dataUrl);

      node.setAttribute('contenteditable', 'false');
      node.dataset.fileName = attachmentName;
      node.dataset.fileType = value.type || '';
      node.dataset.fileSize = String(value.size || 0);

      const link = document.createElement('a');
      link.href = attachmentUrl;
      link.download = attachmentName;
      link.rel = 'noopener noreferrer';
      link.className = 'ql-file-attachment__link';
      link.textContent = `Attachment: ${attachmentName}`;
      node.appendChild(link);

      return node;
    }

    static value(node: HTMLElement): FileAttachmentValue {
      const link = node.querySelector('a');
      return {
        name: node.dataset.fileName || link?.textContent?.replace(/^Attachment:\s*/, '') || 'attachment',
        dataUrl: sanitizeFileAttachmentUrl(link?.getAttribute('href') || ''),
        type: node.dataset.fileType || '',
        size: Number(node.dataset.fileSize || 0),
      };
    }
  }

  Quill.register(FileAttachmentBlot, true);
}

// 1. Dynamic import for ReactQuill to avoid SSR issues
const ReactQuill = dynamic<ReactQuillProps>(
  async () => {
    const { default: RQ, Quill } = await import('react-quill-new');
    registerFileAttachmentBlot(Quill as unknown as QuillConstructorLike);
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
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageEditorRef = useRef<QuillEditorLike | null>(null);
  const pendingAttachmentEditorRef = useRef<QuillEditorLike | null>(null);

  const [attachmentAssetIds, setAttachmentAssetIds] = useState('');
  const [thumbnailAssetId, setThumbnailAssetId] = useState('');
  const [pubData, setPubData] = useState({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  const [pubImageAssetId, setPubImageAssetId] = useState('');
  const [projectData, setProjectData] = useState({
    status: 'Active',
    pi: '',
    funding_agency: '',
    duration: '',
    objectives: '',
    collaborators: '',
  });
  const [projectThumbnailAssetId, setProjectThumbnailAssetId] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  const resetForm = () => {
    setTitle(''); setTitleKo('');
    setContent(''); setContentKo('');
    setAuthor('Administrator'); setThumbnailAssetId(''); setAttachmentAssetIds(''); setPubImageAssetId('');
    setPubData({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
    setProjectData({ status: 'Active', pi: '', funding_agency: '', duration: '', objectives: '', collaborators: '' });
    setProjectThumbnailAssetId('');
  };

  // Handlers
  const handlePubDataChange = (e: React.ChangeEvent<HTMLInputElement>) => { const { name, value, type } = e.target; setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value })); };
  const handleProjectDataChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { const { name, value } = e.target; setProjectData(prev => ({ ...prev, [name]: value })); };

  const handleImageFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';

    const editor = pendingImageEditorRef.current;
    pendingImageEditorRef.current = null;

    if (!file || !editor) return;

    if (!file.type.startsWith('image/')) {
      setMessage('Only image files can be attached to the editor.');
      return;
    }

    if (file.size > MAX_EMBEDDED_IMAGE_BYTES) {
      setMessage(`Image files must be ${formatFileSizeLimit(MAX_EMBEDDED_IMAGE_BYTES)} or smaller.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') {
        setMessage('Could not read the selected image file.');
        return;
      }

      const range = editor.getSelection(true);
      const insertIndex = range?.index ?? 0;
      editor.insertEmbed(insertIndex, 'image', dataUrl, 'user');
      editor.setSelection?.(insertIndex + 1, 0, 'user');
      setMessage('Image attached from local file.');
    };
    reader.onerror = () => {
      setMessage('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  }, []);

  const handleAttachmentFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';

    const editor = pendingAttachmentEditorRef.current;
    pendingAttachmentEditorRef.current = null;

    if (!file || !editor) return;

    if (file.size > MAX_EMBEDDED_ATTACHMENT_BYTES) {
      setMessage(`Attachment files must be ${formatFileSizeLimit(MAX_EMBEDDED_ATTACHMENT_BYTES)} or smaller.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') {
        setMessage('Could not read the selected attachment file.');
        return;
      }

      const range = editor.getSelection(true);
      const insertIndex = range?.index ?? 0;
      editor.insertEmbed(insertIndex, 'fileAttachment', {
        name: file.name,
        dataUrl,
        type: file.type,
        size: file.size,
      }, 'user');
      editor.setSelection?.(insertIndex + 1, 0, 'user');
      setMessage('File attached to the editor.');
    };
    reader.onerror = () => {
      setMessage('Could not read the selected attachment file.');
    };
    reader.readAsDataURL(file);
  }, []);

  const attachmentHandler = useCallback(function (this: QuillImageHandlerContext | undefined) {
    const activeEditor = this?.quill ?? (quillRef.current?.getEditor() as QuillEditorLike | undefined);
    if (!activeEditor || !attachmentInputRef.current) {
      setMessage('File attachment picker is not ready.');
      return;
    }

    pendingAttachmentEditorRef.current = activeEditor;
    attachmentInputRef.current.value = '';
    attachmentInputRef.current.click();
  }, []);

  // Image Handler
  const imageHandler = useCallback(function (this: QuillImageHandlerContext | undefined) {
    const activeEditor = this?.quill ?? (quillRef.current?.getEditor() as QuillEditorLike | undefined);
    if (activeEditor && imageInputRef.current) {
      pendingImageEditorRef.current = activeEditor;
      imageInputRef.current.value = '';
      imageInputRef.current.click();
      return;
    }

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
      handlers: { link: attachmentHandler, image: imageHandler },
    },
  }), [attachmentHandler, imageHandler]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      if (postType === 'notice') {
        const parsedAttachmentAssetIds = parseCmsAssetIdList(attachmentAssetIds);
        if (!parsedAttachmentAssetIds) throw new Error('첨부파일 Asset ID는 쉼표 또는 줄바꿈으로 구분한 양의 정수여야 합니다.');

        await createCmsRecord('notices', {
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author,
          attachment_asset_ids: parsedAttachmentAssetIds,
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
        const parsedImageAssetId = pubImageAssetId.trim()
          ? parseCmsAssetId(pubImageAssetId)
          : null;
        if (pubImageAssetId.trim() && !parsedImageAssetId) throw new Error('논문 이미지 Asset ID는 양의 정수여야 합니다.');

        await createCmsRecord('publications', {
          title,
          abstract: content,
          image_asset_id: parsedImageAssetId,
          ...pubData,
        });
      } else if (postType === 'project') {
        const parsedThumbnailAssetId = projectThumbnailAssetId.trim()
          ? parseCmsAssetId(projectThumbnailAssetId)
          : null;
        if (projectThumbnailAssetId.trim() && !parsedThumbnailAssetId) throw new Error('프로젝트 썸네일 Asset ID는 양의 정수여야 합니다.');

        await createCmsRecord('projects', {
          title,
          description: content,
          thumbnail_asset_id: parsedThumbnailAssetId,
          ...projectData,
          objectives: projectData.objectives.split('\n').filter(line => line.trim() !== ''),
          collaborators: projectData.collaborators.split('\n').filter(line => line.trim() !== ''),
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
          <CmsAssetIdField
            id="pub-image-asset-id"
            label="썸네일 이미지 Asset ID"
            value={pubImageAssetId}
            onChange={setPubImageAssetId}
            previewAlt="Publication thumbnail"
          />
          <div className="flex items-center space-x-2 pt-2"><Checkbox id="is_featured" checked={pubData.is_featured} onCheckedChange={(checked) => setPubData(prev => ({ ...prev, is_featured: !!checked }))} /><Label htmlFor="is_featured">Featured Publication으로 지정</Label></div>
        </div>
      );
    }

    if (postType === 'project') {
      return (
        <div className="space-y-4">
          <div className="space-y-2"><Label htmlFor="project-title">프로젝트 제목</Label><Input id="project-title" value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
          <div className="space-y-2"><Label htmlFor="project-description">요약 설명</Label><Textarea id="project-description" value={content} onChange={(e) => setContent(e.target.value)} rows={4} /></div>
          <CmsAssetIdField
            id="project-thumbnail-asset-id"
            label="프로젝트 썸네일 Asset ID"
            value={projectThumbnailAssetId}
            onChange={setProjectThumbnailAssetId}
            previewAlt="Project thumbnail"
          />
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2"><Label htmlFor="project-status">상태</Label><Input id="project-status" name="status" value={projectData.status} onChange={handleProjectDataChange} /></div>
            <div className="space-y-2"><Label htmlFor="project-duration">기간</Label><Input id="project-duration" name="duration" value={projectData.duration} onChange={handleProjectDataChange} /></div>
            <div className="space-y-2"><Label htmlFor="project-pi">PI</Label><Input id="project-pi" name="pi" value={projectData.pi} onChange={handleProjectDataChange} /></div>
            <div className="space-y-2"><Label htmlFor="project-funding-agency">Funding Agency</Label><Input id="project-funding-agency" name="funding_agency" value={projectData.funding_agency} onChange={handleProjectDataChange} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="project-objectives">Research Objectives (한 줄에 하나씩)</Label><Textarea id="project-objectives" name="objectives" value={projectData.objectives} onChange={handleProjectDataChange} rows={4} /></div>
          <div className="space-y-2"><Label htmlFor="project-collaborators">Collaborators (한 줄에 하나씩)</Label><Textarea id="project-collaborators" name="collaborators" value={projectData.collaborators} onChange={handleProjectDataChange} rows={3} /></div>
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
        {postType === 'notice' && <div className="space-y-2 mt-4"><Label htmlFor="attachment-asset-ids">첨부파일 Asset IDs</Label>
          <Textarea
            id="attachment-asset-ids"
            value={attachmentAssetIds}
            onChange={(e) => setAttachmentAssetIds(e.target.value)}
            placeholder={'예:\n12\n13'}
            rows={3}
          />
          <p className="text-xs text-muted-foreground">참조 스토리지 파일은 CMS asset으로 먼저 가져온 뒤 asset ID만 저장합니다.</p>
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
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImageFileChange}
          />
          <input
            ref={attachmentInputRef}
            type="file"
            className="hidden"
            onChange={handleAttachmentFileChange}
          />
          <div className="mb-6">
            <ToggleGroup type="single" value={postType} onValueChange={(value) => { if (value === 'notice' || value === 'gallery' || value === 'publication' || value === 'project') { setPostType(value); resetForm(); } }}>
              <ToggleGroupItem value="notice">공지사항</ToggleGroupItem>
              <ToggleGroupItem value="gallery">갤러리</ToggleGroupItem>
              <ToggleGroupItem value="publication">Publication</ToggleGroupItem>
              <ToggleGroupItem value="project">Project</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <form onSubmit={handleSubmit} className="space-y-6">
            {renderPostForm()}
            <Button type="submit" disabled={loading} className="mt-8">{loading ? '제출 중...' : '게시물 등록'}</Button>
            {message && <p className="text-sm text-muted-foreground pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>

      {/* Scope styles for Quill content output if needed globally, but here just for editor */}
      <style jsx global>{`
        .ql-container {
          font-size: 1rem; 
        }
        .ql-editor {
          min-height: 200px;
        }
      `}</style>
    </div>
  );
}
