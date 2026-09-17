'use client';

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  createCmsRecord,
  deleteCmsRecord,
  type CmsRecord,
  type CmsResourceName,
} from '@/lib/api/cms';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from '@/components/ui/badge';
import { getErrorMessage, resolveCmsAssetContentUrl, stripUnsafeCmsHtmlImages } from '@/lib/cmsUtils';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import { AdminMobileListItem } from '@/components/pages/admin/AdminMobileListItem';
import type { CmsAssetDto } from '@/lib/api/cms';
import { EditGalleryPage } from '@/components/pages/board/EditGalleryPage';
import { EditNoticePage } from '@/components/pages/board/EditNoticePage';
import { EditPublicationPage } from '@/components/pages/cms/EditPublicationPage';
import { Edit, FileImage, Paperclip, RefreshCw, Trash2, X } from 'lucide-react';
import { invalidateCmsRecordFamily, useAllCmsRecordsQuery } from '@/hooks/useCmsQueries';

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
  url: string;
  type: string;
  size: number;
};
type AdminEditorAssetRequestKind = 'image' | 'attachment';
type AdminPostType = 'notice' | 'gallery' | 'publication';
type AdminPostResourceName = Extract<CmsResourceName, 'notices' | 'gallery' | 'publications'>;
type QuillConstructorLike = {
  import: (path: string) => unknown;
  register: (definition: unknown, overwrite?: boolean) => void;
  imports?: Record<string, unknown>;
};

const UNSAFE_ATTACHMENT_URL = 'about:blank';

function sanitizeFileAttachmentUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return UNSAFE_ATTACHMENT_URL;
  const trimmedValue = value.trim();

  if (trimmedValue.startsWith('/api/v1/cms/assets/')) {
    return trimmedValue;
  }

  try {
    const parsedUrl = new URL(trimmedValue);
    const isCmsAssetUrl = parsedUrl.pathname.startsWith('/api/v1/cms/assets/');
    if (!isCmsAssetUrl) return UNSAFE_ATTACHMENT_URL;
  } catch {
    return UNSAFE_ATTACHMENT_URL;
  }

  return trimmedValue.includes('/api/v1/cms/assets/') ? trimmedValue : UNSAFE_ATTACHMENT_URL;
}

function isEditorImageFile(file: File): boolean {
  return file.type.toLowerCase().startsWith('image/')
    || /\.(avif|bmp|gif|heic|jpe?g|png|svg|tiff?|webp)$/i.test(file.name);
}

function getDataTransferFiles(dataTransfer: DataTransfer | null): File[] {
  if (!dataTransfer) return [];

  const files = Array.from(dataTransfer.files ?? []);
  const itemFiles = Array.from(dataTransfer.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file));
  const fileMap = new Map<string, File>();

  [...files, ...itemFiles].forEach((file) => {
    fileMap.set(`${file.name}:${file.size}:${file.type}:${file.lastModified}`, file);
  });

  return Array.from(fileMap.values());
}

function getEditorAssetRequest(files: File[]): {
  kind: AdminEditorAssetRequestKind;
  files: File[];
} | null {
  if (files.length === 0) return null;

  const imageFiles = files.filter(isEditorImageFile);
  if (imageFiles.length > 0) {
    return { kind: 'image', files: imageFiles };
  }

  return { kind: 'attachment', files };
}

function htmlHasUnmanagedImages(dataTransfer: DataTransfer | null): boolean {
  const html = dataTransfer?.getData('text/html') ?? '';
  if (!html) return false;

  const srcMatches = html.matchAll(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi);
  for (const match of srcMatches) {
    const src = match[1] || match[2] || match[3] || '';
    if (src && !src.includes('/api/v1/cms/assets/')) {
      return true;
    }
  }

  return false;
}

interface AdminPageProps {
  embedded?: boolean;
}

interface ManagedPostData {
  title?: string | null;
  title_ko?: string | null;
  author?: string | null;
  authors?: string | null;
  journal?: string | null;
  year?: number | string | null;
  is_featured?: boolean | null;
  is_pinned?: boolean | null;
}

type ManagedPost = CmsRecord<ManagedPostData>;
type EditPostView =
  | { type: null; id?: undefined }
  | { type: AdminPostType; id: number };

const POST_RESOURCE_BY_TYPE: Record<AdminPostType, AdminPostResourceName> = {
  notice: 'notices',
  gallery: 'gallery',
  publication: 'publications',
};

const POST_TYPE_BY_RESOURCE: Record<AdminPostResourceName, AdminPostType> = {
  notices: 'notice',
  gallery: 'gallery',
  publications: 'publication',
};

const POST_TYPE_LABEL: Record<AdminPostType, string> = {
  notice: 'Notice',
  gallery: 'Gallery',
  publication: 'Publication',
};

function formatPostDate(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('ko-KR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getPostTitle(post: ManagedPost): string {
  return post.title || post.title_ko || `Untitled #${post.id}`;
}

function getPostMeta(post: ManagedPost): string {
  if (post.resource === 'publications') {
    return [
      post.authors,
      post.journal,
      post.year ? String(post.year) : null,
    ].filter(Boolean).join(' · ') || 'No publication metadata';
  }

  return [
    post.author ? `Author: ${post.author}` : null,
    `Created: ${formatPostDate(post.created_at)}`,
  ].filter(Boolean).join(' · ');
}

function sortManagedPosts(postType: AdminPostType, posts: ManagedPost[]): ManagedPost[] {
  return [...posts].sort((a, b) => {
    if (postType === 'publication') {
      const yearDiff = Number(b.year ?? 0) - Number(a.year ?? 0);
      if (yearDiff !== 0) return yearDiff;
    }

    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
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
      const attachmentUrl = sanitizeFileAttachmentUrl(attachmentValue.url);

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
        url: sanitizeFileAttachmentUrl(link?.getAttribute('href') || ''),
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
    loading: () => <div className="h-[420px] w-full bg-muted animate-pulse rounded-md border" />
  }
) as ReactQuillComponent;

import 'react-quill-new/dist/quill.snow.css';

export function AdminPage({
  embedded = false,
}: AdminPageProps) {
  const queryClient = useQueryClient();
  const [postType, setPostType] = useState<AdminPostType>('notice');
  const [mounted, setMounted] = useState(false);

  const [title, setTitle] = useState('');
  const [titleKo, setTitleKo] = useState('');
  const [content, setContent] = useState('');
  const [contentKo, setContentKo] = useState('');

  const [author, setAuthor] = useState('Administrator');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [postsActionLoading, setPostsActionLoading] = useState(false);
  const [postsMessage, setPostsMessage] = useState('');
  const [editPostView, setEditPostView] = useState<EditPostView>({ type: null });

  const quillRef = useRef<ReactQuillInstance | null>(null);
  const quillRefKo = useRef<ReactQuillInstance | null>(null);
  const pendingImageEditorRef = useRef<QuillEditorLike | null>(null);
  const pendingAttachmentEditorRef = useRef<QuillEditorLike | null>(null);

  const [attachments, setAttachments] = useState<CmsAssetDto[]>([]);
  const [thumbnail, setThumbnail] = useState<CmsAssetDto | null>(null);
  const [pubData, setPubData] = useState({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  const [pubImage, setPubImage] = useState<CmsAssetDto | null>(null);
  const [assetPickerTarget, setAssetPickerTarget] = useState<
    | 'editor-image'
    | 'editor-attachment'
    | 'notice-attachments'
    | 'gallery-thumbnail'
    | 'publication-image'
    | null
  >(null);
  const [assetPickerInitialFiles, setAssetPickerInitialFiles] = useState<File[] | undefined>();
  const selectedPostResource = POST_RESOURCE_BY_TYPE[postType];
  const postsQuery = useAllCmsRecordsQuery<ManagedPostData>(
    selectedPostResource,
    {},
    mounted && editPostView.type === null,
  );
  const managedPosts = useMemo(
    () => sortManagedPosts(postType, postsQuery.data ?? []),
    [postType, postsQuery.data],
  );
  const postsLoading = postsActionLoading || postsQuery.isFetching;

  useEffect(() => {
    setMounted(true);
  }, []);

  const resetForm = () => {
    setTitle(''); setTitleKo('');
    setContent(''); setContentKo('');
    setAuthor('Administrator'); setThumbnail(null); setAttachments([]); setPubImage(null);
    setPubData({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  };

  const handlePubDataChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type } = e.target;
    setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value }));
  };
  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleBackToPostList = useCallback(() => {
    setEditPostView({ type: null });
  }, []);

  const handleDeletePost = useCallback(async (post: ManagedPost) => {
    const confirmed = window.confirm(`${getPostTitle(post)} 게시물을 삭제하시겠습니까?`);
    if (!confirmed) return;

    setPostsActionLoading(true);
    setPostsMessage('');

    try {
      await deleteCmsRecord(post.resource, post.id);
      await invalidateCmsRecordFamily(queryClient, post.resource);
      setPostsMessage('게시물이 삭제되었습니다.');
    } catch (error: unknown) {
      setPostsMessage(`게시물 삭제 중 오류가 발생했습니다: ${getErrorMessage(error)}`);
    } finally {
      setPostsActionLoading(false);
    }
  }, [queryClient]);

  const openEditorAssetPicker = useCallback((
    editor: QuillEditorLike,
    kind: AdminEditorAssetRequestKind,
    files?: File[],
  ) => {
    if (kind === 'image') {
      pendingImageEditorRef.current = editor;
      setAssetPickerTarget('editor-image');
    } else {
      pendingAttachmentEditorRef.current = editor;
      setAssetPickerTarget('editor-attachment');
    }
    setAssetPickerInitialFiles(files);
  }, []);

  const attachmentHandler = useCallback(function (this: QuillImageHandlerContext | undefined) {
    const activeEditor = this?.quill ?? (quillRef.current?.getEditor() as QuillEditorLike | undefined);
    if (!activeEditor) {
      setMessage('첨부파일을 삽입할 편집기를 준비하지 못했습니다.');
      return;
    }

    openEditorAssetPicker(activeEditor, 'attachment');
  }, [openEditorAssetPicker]);

  const imageHandler = useCallback(function (this: QuillImageHandlerContext | undefined) {
    const activeEditor = this?.quill ?? (quillRef.current?.getEditor() as QuillEditorLike | undefined);
    if (!activeEditor) {
      setMessage('이미지를 삽입할 편집기를 준비하지 못했습니다.');
      return;
    }

    openEditorAssetPicker(activeEditor, 'image');
  }, [openEditorAssetPicker]);

  const handleQuillFileIntent = useCallback((
    files: File[],
    editorRef: React.RefObject<ReactQuillInstance | null>,
  ): boolean => {
    const request = getEditorAssetRequest(files);
    if (!request) return false;

    const activeEditor = editorRef.current?.getEditor() as QuillEditorLike | undefined;
    if (!activeEditor) {
      setMessage('파일을 삽입할 편집기를 준비하지 못했습니다.');
      return true;
    }

    openEditorAssetPicker(activeEditor, request.kind, request.files);
    return true;
  }, [openEditorAssetPicker]);

  const handleQuillPaste = useCallback((
    event: React.ClipboardEvent<HTMLDivElement>,
    editorRef: React.RefObject<ReactQuillInstance | null>,
  ) => {
    if (handleQuillFileIntent(getDataTransferFiles(event.clipboardData), editorRef)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (htmlHasUnmanagedImages(event.clipboardData)) {
      event.preventDefault();
      event.stopPropagation();
      const activeEditor = editorRef.current?.getEditor() as QuillEditorLike | undefined;
      if (!activeEditor) {
        setMessage('이미지를 삽입할 편집기를 준비하지 못했습니다.');
        return;
      }
      openEditorAssetPicker(activeEditor, 'image');
    }
  }, [handleQuillFileIntent, openEditorAssetPicker]);

  const handleQuillDrop = useCallback((
    event: React.DragEvent<HTMLDivElement>,
    editorRef: React.RefObject<ReactQuillInstance | null>,
  ) => {
    if (handleQuillFileIntent(getDataTransferFiles(event.dataTransfer), editorRef)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, [handleQuillFileIntent]);

  const handleContentChange = useCallback((html: string) => {
    setContent(stripUnsafeCmsHtmlImages(html));
  }, []);

  const handleContentKoChange = useCallback((html: string) => {
    setContentKo(stripUnsafeCmsHtmlImages(html));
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

  const handleSelectCmsAsset = useCallback((asset: CmsAssetDto) => {
    const assetUrl = asset.contentPath || resolveCmsAssetContentUrl(asset.assetId);

    if (assetPickerTarget === 'editor-image') {
      const editor = pendingImageEditorRef.current;
      pendingImageEditorRef.current = null;
      if (!editor) return;

      const range = editor.getSelection(true);
      const insertIndex = range?.index ?? 0;
      editor.insertEmbed(insertIndex, 'image', assetUrl, 'user');
      editor.setSelection?.(insertIndex + 1, 0, 'user');
      setMessage('CMS 이미지가 본문에 추가되었습니다.');
      return;
    }

    if (assetPickerTarget === 'editor-attachment') {
      const editor = pendingAttachmentEditorRef.current;
      pendingAttachmentEditorRef.current = null;
      if (!editor) return;

      const range = editor.getSelection(true);
      const insertIndex = range?.index ?? 0;
      editor.insertEmbed(insertIndex, 'fileAttachment', {
        name: asset.fileName,
        url: assetUrl,
        type: asset.contentType,
        size: asset.sizeBytes,
      }, 'user');
      editor.setSelection?.(insertIndex + 1, 0, 'user');
      setMessage('CMS 첨부파일이 본문에 추가되었습니다.');
      return;
    }

    if (assetPickerTarget === 'notice-attachments') {
      setAttachments((previousAssets) => {
        if (previousAssets.some((item) => item.assetId === asset.assetId)) return previousAssets;
        return [...previousAssets, asset];
      });
      return;
    }

    if (assetPickerTarget === 'gallery-thumbnail') {
      setThumbnail(asset);
      return;
    }

    if (assetPickerTarget === 'publication-image') {
      setPubImage(asset);
    }
  }, [assetPickerTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      const cleanContent = stripUnsafeCmsHtmlImages(content);
      const cleanContentKo = stripUnsafeCmsHtmlImages(contentKo);

      if (postType === 'notice') {
        await createCmsRecord('notices', {
          title, title_ko: titleKo,
          content: cleanContent, content_ko: cleanContentKo,
          author,
          attachment_asset_ids: attachments.map((asset) => asset.assetId),
        });
      } else if (postType === 'gallery') {
        if (!thumbnail) throw new Error('대표 이미지는 필수입니다. CMS 자산을 선택해 주세요.');

        await createCmsRecord('gallery', {
          title, title_ko: titleKo,
          content: cleanContent, content_ko: cleanContentKo,
          author,
          thumbnail_asset_id: thumbnail.assetId,
        });
      } else if (postType === 'publication') {
        await createCmsRecord('publications', {
          title,
          abstract: cleanContent,
          image_asset_id: pubImage?.assetId ?? null,
          ...pubData,
        });
      }

      setMessage('게시물이 성공적으로 등록되었습니다!');
      resetForm();
      await invalidateCmsRecordFamily(queryClient, selectedPostResource);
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
            <Label>썸네일 이미지</Label>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAssetPickerTarget('publication-image')}
            >
              <FileImage className="mr-2 h-4 w-4" />
              CMS 이미지 선택
            </Button>
            {pubImage && <p className="text-xs text-muted-foreground">선택됨: {pubImage.fileName} (Asset #{pubImage.assetId})</p>}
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
                <div
                  className="bg-background"
                  onPasteCapture={(event) => handleQuillPaste(event, quillRef)}
                  onDropCapture={(event) => handleQuillDrop(event, quillRef)}
                >
                  <ReactQuill
                    ref={quillRef}
                    theme="snow"
                    value={content}
                    onChange={handleContentChange}
                    modules={modules}
                    className="min-h-[420px]"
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
                <div
                  className="bg-background"
                  onPasteCapture={(event) => handleQuillPaste(event, quillRefKo)}
                  onDropCapture={(event) => handleQuillDrop(event, quillRefKo)}
                >
                  <ReactQuill
                    ref={quillRefKo}
                    theme="snow"
                    value={contentKo}
                    onChange={handleContentKoChange}
                    modules={modules}
                    className="min-h-[420px]"
                  />
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>

        {postType === 'gallery' && <div className="space-y-2 mt-4">
          <Label>대표 이미지</Label>
          <Button
            type="button"
            variant="outline"
            onClick={() => setAssetPickerTarget('gallery-thumbnail')}
          >
            <FileImage className="mr-2 h-4 w-4" />
            CMS 이미지 선택
          </Button>
          {thumbnail && <p className="text-xs text-muted-foreground">선택됨: {thumbnail.fileName} (Asset #{thumbnail.assetId})</p>}
        </div>}
        {postType === 'notice' && <div className="space-y-2 mt-4"><Label>첨부파일</Label>
          <Button
            type="button"
            variant="outline"
            onClick={() => setAssetPickerTarget('notice-attachments')}
          >
            <Paperclip className="mr-2 h-4 w-4" />
            CMS 자산 선택
          </Button>
          {attachments.length > 0 && <div className="mt-2 space-y-2"><p className="text-sm font-medium">선택된 파일:</p><ul className="list-disc list-inside text-sm text-muted-foreground">{attachments.map((asset, index) => (<li key={asset.assetId} className="flex items-center justify-between"><span>{asset.fileName} (Asset #{asset.assetId})</span><Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeAttachment(index)}><X className="h-4 w-4" /></Button></li>))}</ul></div>}
        </div>}
      </>
    );
  };

  const renderManagedPostList = () => {
    if (postsLoading) {
      return <p className="py-6 text-center text-sm text-muted-foreground">게시물 목록을 불러오는 중입니다...</p>;
    }

    if (managedPosts.length === 0) {
      return <p className="py-6 text-center text-sm text-muted-foreground">등록된 게시물이 없습니다.</p>;
    }

    return (
      <div className="md:space-y-2">
        {managedPosts.map((post) => {
          const editType = POST_TYPE_BY_RESOURCE[post.resource as AdminPostResourceName];

          return (
            <div
              key={`${post.resource}-${post.id}`}
              className="hidden gap-3 rounded-md border p-3 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-start"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-words text-sm font-semibold sm:text-base">{getPostTitle(post)}</p>
                  <Badge variant="outline">#{post.id}</Badge>
                  {post.resource === 'notices' && post.is_pinned && (
                    <Badge>Pinned</Badge>
                  )}
                  {post.resource === 'publications' && post.is_featured && (
                    <Badge>Featured</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{getPostMeta(post)}</p>
              </div>
              <div className="flex shrink-0 gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditPostView({ type: editType, id: post.id })}
                >
                  <Edit className="mr-2 h-4 w-4" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => void handleDeletePost(post)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </Button>
              </div>
            </div>
          );
        })}
        {managedPosts.map((post) => {
          const editType = POST_TYPE_BY_RESOURCE[post.resource as AdminPostResourceName];
          const highlighted = (post.resource === 'notices' && post.is_pinned)
            || (post.resource === 'publications' && post.is_featured);

          return (
            <div key={`mobile-${post.resource}-${post.id}`} className="md:hidden">
              <AdminMobileListItem
                itemValue={`${post.resource}-${post.id}`}
                triggerLabel={`${getPostTitle(post)} details`}
                summary={(
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-medium">{getPostTitle(post)}</p>
                    {highlighted && <Badge>{post.resource === 'notices' ? 'Pinned' : 'Featured'}</Badge>}
                  </div>
                )}
                details={(
                  <dl className="grid gap-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-xs text-muted-foreground">Post ID</dt>
                      <dd className="font-mono text-xs">#{post.id}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Type</dt>
                      <dd className="mt-1">{POST_TYPE_LABEL[editType]}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Details</dt>
                      <dd className="mt-1 break-words">{getPostMeta(post)}</dd>
                    </div>
                  </dl>
                )}
              >
                <div className="flex justify-end gap-2 border-t pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9"
                    aria-label={`Edit ${getPostTitle(post)}`}
                    title="Edit"
                    onClick={() => setEditPostView({ type: editType, id: post.id })}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="h-9 w-9"
                    aria-label={`Delete ${getPostTitle(post)}`}
                    title="Delete"
                    onClick={() => void handleDeletePost(post)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </AdminMobileListItem>
            </div>
          );
        })}
      </div>
    );
  };

  if (!mounted) {
    return <div className="p-8 text-center text-muted-foreground">Loading Editor...</div>;
  }

  const pageClassName = embedded
    ? 'mx-auto max-w-5xl space-y-4'
    : 'max-w-5xl mx-auto px-4 py-8 space-y-4';

  if (editPostView.type === 'notice') {
    return <EditNoticePage id={String(editPostView.id)} onBack={handleBackToPostList} />;
  }

  if (editPostView.type === 'gallery') {
    return <EditGalleryPage id={String(editPostView.id)} onBack={handleBackToPostList} />;
  }

  if (editPostView.type === 'publication') {
    return <EditPublicationPage publicationId={editPostView.id} onBack={handleBackToPostList} />;
  }

  return (
    <div className={pageClassName}>
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>게시물 관리</CardTitle>
              <CardDescription>공지사항, 갤러리, 논문, 프로젝트를 등록합니다.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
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

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>{POST_TYPE_LABEL[postType]} List</CardTitle>
              <CardDescription>등록된 게시물을 확인하고 수정하거나 삭제할 수 있습니다.</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void postsQuery.refetch()}
              disabled={postsLoading}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${postsLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {postsMessage && <p className="text-sm text-muted-foreground">{postsMessage}</p>}
          {postsQuery.error && (
            <p className="text-sm text-destructive">{getErrorMessage(postsQuery.error)}</p>
          )}
          {renderManagedPostList()}
        </CardContent>
      </Card>

      <CmsAssetPickerDialog
        open={assetPickerTarget !== null}
        assetKind={
          assetPickerTarget === 'editor-image'
          || assetPickerTarget === 'gallery-thumbnail'
          || assetPickerTarget === 'publication-image'
            ? 'image'
            : 'any'
        }
        initialFiles={assetPickerInitialFiles}
        onOpenChange={(open) => {
          if (!open) {
            setAssetPickerTarget(null);
            setAssetPickerInitialFiles(undefined);
            pendingImageEditorRef.current = null;
            pendingAttachmentEditorRef.current = null;
          }
        }}
        onSelectAsset={handleSelectCmsAsset}
      />

      <style jsx global>{`
        .ql-container {
          font-size: 1rem;
        }
        .ql-editor {
          min-height: 420px;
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
