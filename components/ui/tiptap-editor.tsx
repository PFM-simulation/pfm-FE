'use client';

import React, { useCallback, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import type { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import { Button } from '@/components/ui/button';
import { Bold, Italic, Underline as UnderlineIcon, Strikethrough, List, ListOrdered, Paperclip, Image as ImageIcon, AlignLeft, AlignCenter, AlignRight, Heading1, Heading2, Heading3 } from 'lucide-react';
import { resolveCmsHtmlAssetUrls, stripUnsafeCmsHtmlImages } from '@/lib/cmsUtils';

interface MenuBarProps {
  editor: Editor | null;
  onAssetRequest?: (kind: TiptapAssetRequestKind) => void;
}

export type TiptapAssetRequestKind = 'image' | 'attachment';
export interface TiptapAssetRequestOptions {
  files?: File[];
  source?: 'toolbar' | 'paste' | 'drop';
}

function isImageFile(file: File): boolean {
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

function getAssetRequestFromFiles(files: File[]): {
  kind: TiptapAssetRequestKind;
  files: File[];
} | null {
  if (files.length === 0) return null;

  const imageFiles = files.filter(isImageFile);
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

const MenuBar = ({ editor, onAssetRequest }: MenuBarProps) => {
  if (!editor) return null;

  return (
    <div
      aria-label="본문 서식 도구"
      className="flex flex-wrap gap-1 border-b bg-muted/30 p-2"
      role="toolbar"
    >
      <Button
        aria-label="제목 1"
        aria-pressed={editor.isActive('heading', { level: 1 })}
        title="제목 1"
        type="button"
        variant={editor.isActive('heading', { level: 1 }) ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 className="h-4 w-4" />
      </Button>
      <Button
        aria-label="제목 2"
        aria-pressed={editor.isActive('heading', { level: 2 })}
        title="제목 2"
        type="button"
        variant={editor.isActive('heading', { level: 2 }) ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="h-4 w-4" />
      </Button>
      <Button
        aria-label="제목 3"
        aria-pressed={editor.isActive('heading', { level: 3 })}
        title="제목 3"
        type="button"
        variant={editor.isActive('heading', { level: 3 }) ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 className="h-4 w-4" />
      </Button>
      <div aria-hidden="true" className="mx-1 h-8 w-px bg-border" />
      <Button
        aria-label="굵게"
        aria-pressed={editor.isActive('bold')}
        title="굵게"
        type="button"
        variant={editor.isActive('bold') ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" />
      </Button>
      <Button
        aria-label="기울임"
        aria-pressed={editor.isActive('italic')}
        title="기울임"
        type="button"
        variant={editor.isActive('italic') ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" />
      </Button>
      <Button
        aria-label="밑줄"
        aria-pressed={editor.isActive('underline')}
        title="밑줄"
        type="button"
        variant={editor.isActive('underline') ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon className="h-4 w-4" />
      </Button>
      <Button
        aria-label="취소선"
        aria-pressed={editor.isActive('strike')}
        title="취소선"
        type="button"
        variant={editor.isActive('strike') ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="h-4 w-4" />
      </Button>
      <div aria-hidden="true" className="mx-1 h-8 w-px bg-border" />
      <Button
        aria-label="왼쪽 정렬"
        aria-pressed={editor.isActive({ textAlign: 'left' })}
        title="왼쪽 정렬"
        type="button"
        variant={editor.isActive({ textAlign: 'left' }) ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
      >
        <AlignLeft className="h-4 w-4" />
      </Button>
      <Button
        aria-label="가운데 정렬"
        aria-pressed={editor.isActive({ textAlign: 'center' })}
        title="가운데 정렬"
        type="button"
        variant={editor.isActive({ textAlign: 'center' }) ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
      >
        <AlignCenter className="h-4 w-4" />
      </Button>
      <Button
        aria-label="오른쪽 정렬"
        aria-pressed={editor.isActive({ textAlign: 'right' })}
        title="오른쪽 정렬"
        type="button"
        variant={editor.isActive({ textAlign: 'right' }) ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().setTextAlign('right').run()}
      >
        <AlignRight className="h-4 w-4" />
      </Button>
      <div aria-hidden="true" className="mx-1 h-8 w-px bg-border" />
      <Button
        aria-label="글머리 기호 목록"
        aria-pressed={editor.isActive('bulletList')}
        title="글머리 기호 목록"
        type="button"
        variant={editor.isActive('bulletList') ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="h-4 w-4" />
      </Button>
      <Button
        aria-label="번호 매기기 목록"
        aria-pressed={editor.isActive('orderedList')}
        title="번호 매기기 목록"
        type="button"
        variant={editor.isActive('orderedList') ? 'secondary' : 'ghost'}
        size="icon"
        className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-4 w-4" />
      </Button>
      <div aria-hidden="true" className="mx-1 h-8 w-px bg-border" />
      {onAssetRequest && (
        <>
          <Button
            aria-label="첨부파일 선택"
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            onClick={() => onAssetRequest('attachment')}
            title="첨부파일 선택"
          >
            <Paperclip className="h-4 w-4" />
          </Button>
          <Button
            aria-label="이미지 선택"
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            onClick={() => onAssetRequest('image')}
            title="이미지 선택"
          >
            <ImageIcon className="h-4 w-4" />
          </Button>
        </>
      )}
    </div>
  );
};

interface TiptapEditorProps {
  value: string;
  onChange: (html: string) => void;
  onAssetRequest?: (
    editor: Editor,
    kind: TiptapAssetRequestKind,
    options?: TiptapAssetRequestOptions,
  ) => void;
}

export function TiptapEditor({
  value,
  onChange,
  onAssetRequest,
}: TiptapEditorProps) {
  const editorContent = resolveCmsHtmlAssetUrls(value);
  const editorRef = useRef<Editor | null>(null);
  const strippingUnsafeImageRef = useRef(false);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false },
      }),
      Image.configure({ inline: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
    ],
    content: editorContent,
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      const strippedHtml = stripUnsafeCmsHtmlImages(html);
      if (html !== strippedHtml && !strippingUnsafeImageRef.current) {
        strippingUnsafeImageRef.current = true;
        editor.commands.setContent(strippedHtml, { emitUpdate: false });
        strippingUnsafeImageRef.current = false;
      }
      onChange(strippedHtml);
    },
    editorProps: {
      attributes: {
        'aria-label': '리치 텍스트 본문 편집기',
        'aria-multiline': 'true',
        class: 'prose prose-sm dark:prose-invert max-w-none min-h-[420px] p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        role: 'textbox',
      },
      handlePaste: (_view, event) => {
        const currentEditor = editorRef.current;
        const fileRequest = getAssetRequestFromFiles(getDataTransferFiles(event.clipboardData));
        if (fileRequest) {
          event.preventDefault();
          if (currentEditor) {
            onAssetRequest?.(currentEditor, fileRequest.kind, {
              files: fileRequest.files,
              source: 'paste',
            });
          }
          return true;
        }

        if (htmlHasUnmanagedImages(event.clipboardData)) {
          event.preventDefault();
          if (currentEditor) {
            onAssetRequest?.(currentEditor, 'image', { source: 'paste' });
          }
          return true;
        }

        return false;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const currentEditor = editorRef.current;
        const fileRequest = getAssetRequestFromFiles(getDataTransferFiles(event.dataTransfer));
        if (!fileRequest) return false;

        event.preventDefault();
        if (currentEditor) {
          onAssetRequest?.(currentEditor, fileRequest.kind, {
            files: fileRequest.files,
            source: 'drop',
          });
        }
        return true;
      },
    },
  });
  editorRef.current = editor;

  const handleAssetRequest = useCallback((kind: TiptapAssetRequestKind) => {
    if (editor && onAssetRequest) {
      onAssetRequest(editor, kind, { source: 'toolbar' });
    }
  }, [editor, onAssetRequest]);

  return (
    <div className="border rounded-md overflow-hidden bg-background">
      <MenuBar
        editor={editor}
        onAssetRequest={onAssetRequest ? handleAssetRequest : undefined}
      />
      <EditorContent editor={editor} />
    </div>
  );
}
