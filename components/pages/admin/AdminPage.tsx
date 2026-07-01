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
import { getErrorMessage } from '@/lib/cmsUtils';
import { FilePickerButton } from '@/components/pages/cms/FilePickerButton';
import {
  buildCmsAttachmentPayloads,
  readCmsAttachmentFileAsDataUrl,
  readCmsImageFileAsDataUrl,
} from '@/lib/cmsFilePayload';
import { X } from 'lucide-react';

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

    static create(value?: unknown) {
      const node = super.create(value);
      const attachmentValue = value && typeof value === 'object'
        ? value as Partial<FileAttachmentValue>
        : {};
      const attachmentName = attachmentValue.name || 'attachment';
      const attachmentUrl = sanitizeFileAttachmentUrl(attachmentValue.dataUrl);

      node.setAttribute('contenteditable', 'false');
      node.dataset.fileName = attachmentName;
      node.dataset.fileType = attachmentValue.type || '';
      node.dataset.fileSize = String(attachmentValue.size || 0);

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

const ReactQuill = dynamic<ReactQuillProps>(
  async () => {
    const { default: RQ, Quill } = await import('react-quill-new');
    registerFileAttachmentBlot(Quill as unknown as QuillConstructorLike);
    return RQ;
  },
  {
    ssr: false,
    loading: () => <div className="h-64 w-full bg-muted animate-pulse rounded-md border" />
  }
) as ReactQuillComponent;

import 'react-quill-new/dist/quill.snow.css';

export function AdminPage({
  embedded = false,
  onOpenContentManagement,
}: AdminPageProps) {
  const [postType, setPostType] = useState<'notice' | 'gallery' | 'publication'>('notice');
  const [mounted, setMounted] = useState(false);

  const [title, setTitle] = useState('');
  const [titleKo, setTitleKo] = useState('');
  const [content, setContent] = useState('');
  const [contentKo, setContentKo] = useState('');

  const [author, setAuthor] = useState('Administrator');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const quillRef = useRef<ReactQuillInstance | null>(null);
  const quillRefKo = useRef<ReactQuillInstance | null>(null);
  const editorImageInputRef = useRef<HTMLInputElement | null>(null);
  const editorAttachmentInputRef = useRef<HTMLInputElement | null>(null);
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null);
  const noticeAttachmentInputRef = useRef<HTMLInputElement | null>(null);
  const pubImageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageEditorRef = useRef<QuillEditorLike | null>(null);
  const pendingAttachmentEditorRef = useRef<QuillEditorLike | null>(null);

  const [attachments, setAttachments] = useState<File[]>([]);
  const [thumbnail, setThumbnail] = useState<File | null>(null);
  const [pubData, setPubData] = useState({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  const [pubImage, setPubImage] = useState<File | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resetFileInputs = () => {
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
    if (noticeAttachmentInputRef.current) noticeAttachmentInputRef.current.value = '';
    if (pubImageInputRef.current) pubImageInputRef.current.value = '';
  };

  const resetForm = () => {
    setTitle(''); setTitleKo('');
    setContent(''); setContentKo('');
    setAuthor('Administrator'); setThumbnail(null); setAttachments([]); setPubImage(null);
    setPubData({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
    resetFileInputs();
  };

  const handlePubDataChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type } = e.target;
    setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value }));
  };
  const handlePubImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPubImage(e.target.files?.[0] ?? null);
  };
  const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setThumbnail(e.target.files?.[0] ?? null);
  };
  const handleAttachmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    if (selectedFiles.length > 0) {
      setAttachments(prev => [...prev, ...selectedFiles]);
    }
    e.target.value = '';
  };
  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleImageFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';

    const editor = pendingImageEditorRef.current;
    pendingImageEditorRef.current = null;

    if (!file || !editor) return;

    try {
      const dataUrl = await readCmsImageFileAsDataUrl(file, '본문 이미지');
      const range = editor.getSelection(true);
      const insertIndex = range?.index ?? 0;
      editor.insertEmbed(insertIndex, 'image', dataUrl, 'user');
      editor.setSelection?.(insertIndex + 1, 0, 'user');
      setMessage('본문 이미지가 추가되었습니다.');
    } catch (error: unknown) {
      setMessage(getErrorMessage(error));
    }
  }, []);

  const handleAttachmentFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';

    const editor = pendingAttachmentEditorRef.current;
    pendingAttachmentEditorRef.current = null;

    if (!file || !editor) return;

    try {
      const dataUrl = await readCmsAttachmentFileAsDataUrl(file, '본문 첨부파일');
      const range = editor.getSelection(true);
      const insertIndex = range?.index ?? 0;
      editor.insertEmbed(insertIndex, 'fileAttachment', {
        name: file.name,
        dataUrl,
        type: file.type,
        size: file.size,
      }, 'user');
      editor.setSelection?.(insertIndex + 1, 0, 'user');
      setMessage('본문 첨부파일이 추가되었습니다.');
    } catch (error: unknown) {
      setMessage(getErrorMessage(error));
    }
  }, []);

  const attachmentHandler = useCallback(function (this: QuillImageHandlerContext | undefined) {
    const activeEditor = this?.quill ?? (quillRef.current?.getEditor() as QuillEditorLike | undefined);
    if (!activeEditor || !editorAttachmentInputRef.current) {
      setMessage('첨부파일 선택기를 준비하지 못했습니다.');
      return;
    }

    pendingAttachmentEditorRef.current = activeEditor;
    editorAttachmentInputRef.current.value = '';
    editorAttachmentInputRef.current.click();
  }, []);

  const imageHandler = useCallback(function (this: QuillImageHandlerContext | undefined) {
    const activeEditor = this?.quill ?? (quillRef.current?.getEditor() as QuillEditorLike | undefined);
    if (!activeEditor || !editorImageInputRef.current) {
      setMessage('이미지 선택기를 준비하지 못했습니다.');
      return;
    }

    pendingImageEditorRef.current = activeEditor;
    editorImageInputRef.current.value = '';
    editorImageInputRef.current.click();
  }, []);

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
        const attachmentPayloads = await buildCmsAttachmentPayloads(attachments);

        await createCmsRecord('notices', {
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author,
          attachments: attachmentPayloads,
        });
      } else if (postType === 'gallery') {
        if (!thumbnail) throw new Error('대표 이미지는 필수입니다.');
        const thumbnailUrl = await readCmsImageFileAsDataUrl(thumbnail, '대표 이미지');

        await createCmsRecord('gallery', {
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author,
          thumbnail_url: thumbnailUrl,
        });
      } else if (postType === 'publication') {
        const imageUrl = pubImage
          ? await readCmsImageFileAsDataUrl(pubImage, '논문 썸네일 이미지')
          : null;

        await createCmsRecord('publications', {
          title,
          abstract: content,
          image_url: imageUrl,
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
          <div className="space-y-2">
            <Label htmlFor="pub-image-input"></Label>
            <FilePickerButton
              ref={pubImageInputRef}
              id="pub-image-input"
              accept="image/*"
              buttonText="썸네일 이미지 선택"
              onChange={handlePubImageChange}
            />
            {pubImage && <p className="text-xs text-muted-foreground">선택됨: {pubImage.name}</p>}
          </div>
          <div className="flex items-center space-x-2 pt-2"><Checkbox id="is_featured" checked={pubData.is_featured} onCheckedChange={(checked) => setPubData(prev => ({ ...prev, is_featured: !!checked }))} /><Label htmlFor="is_featured">Featured Publication으로 지정</Label></div>
        </div>
      );
    }
    return (
      <>
        <div className="space-y-2"><Label htmlFor="author">작성자</Label><Input id="author" value={author} onChange={(e) => setAuthor(e.target.value)} required /></div>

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
          <Label htmlFor="thumbnail-input"></Label>
          <FilePickerButton
            ref={thumbnailInputRef}
            id="thumbnail-input"
            accept="image/*"
            buttonText="대표 이미지 선택"
            onChange={handleThumbnailChange}
          />
          {thumbnail && <p className="text-xs text-muted-foreground">선택됨: {thumbnail.name}</p>}
        </div>}
        {postType === 'notice' && <div className="space-y-2 mt-4"><Label htmlFor="attachment-input"></Label>
          <FilePickerButton
            ref={noticeAttachmentInputRef}
            id="attachment-input"
            multiple
            buttonText="첨부파일 선택"
            onChange={handleAttachmentChange}
          />
          {attachments.length > 0 && <div className="mt-2 space-y-2"><p className="text-sm font-medium">선택된 파일:</p><ul className="list-disc list-inside text-sm text-muted-foreground">{attachments.map((file, index) => (<li key={`${file.name}-${index}`} className="flex items-center justify-between"><span>{file.name}</span><Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeAttachment(index)}><X className="h-4 w-4" /></Button></li>))}</ul></div>}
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
            ref={editorImageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImageFileChange}
          />
          <input
            ref={editorAttachmentInputRef}
            type="file"
            className="hidden"
            onChange={handleAttachmentFileChange}
          />
          <div className="mb-6">
            <ToggleGroup type="single" value={postType} onValueChange={(value) => { if (value === 'notice' || value === 'gallery' || value === 'publication') { setPostType(value); resetForm(); } }}>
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

      <style jsx global>{`
        .ql-container {
          font-size: 1rem; 
        }
        .ql-editor {
          min-height: 200px;
        }
        .ql-file-attachment {
          margin: 0.75rem 0;
          padding: 0.75rem;
          border: 1px solid hsl(var(--border));
          border-radius: 0.375rem;
          background: hsl(var(--muted) / 0.35);
        }
        .ql-file-attachment__link {
          color: hsl(var(--primary));
          text-decoration: underline;
          word-break: break-all;
        }
      `}</style>
    </div>
  );
}
