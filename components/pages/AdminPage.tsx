'use client';

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/lib/supabaseClient';
import { X } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from 'next/navigation';
import { getErrorMessage } from '@/lib/cmsUtils';

type ReactQuillComponent = typeof import('react-quill-new').default;
type ReactQuillInstance = InstanceType<ReactQuillComponent>;
type ReactQuillProps = React.ComponentProps<ReactQuillComponent>;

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

const sanitizeForStorage = (filename: string) => {
  const cleaned = filename.replace(/[^a-zA-Z0-9._-]/g, '');
  if (cleaned.indexOf('.') === -1) {
    const extension = filename.split('.').pop();
    return `${cleaned}.${extension}`;
  }
  return cleaned;
};

export function AdminPage() {
  const router = useRouter();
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

  const [attachments, setAttachments] = useState<File[]>([]);
  const [thumbnail, setThumbnail] = useState<File | null>(null);
  const [pubData, setPubData] = useState({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });
  const [pubImage, setPubImage] = useState<File | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resetForm = () => {
    setTitle(''); setTitleKo('');
    setContent(''); setContentKo('');
    setAuthor('Administrator'); setThumbnail(null); setAttachments([]); setPubImage(null);
    setPubData({ year: new Date().getFullYear(), authors: '', journal: '', doi_link: '', is_featured: false });

    // Manual DOM manipulation for file inputs as they are uncontrolled
    const thumbInput = document.getElementById('thumbnail-input') as HTMLInputElement; if (thumbInput) thumbInput.value = '';
    const attachInput = document.getElementById('attachment-input') as HTMLInputElement; if (attachInput) attachInput.value = '';
    const pubImageInput = document.getElementById('pub-image-input') as HTMLInputElement; if (pubImageInput) pubImageInput.value = '';
  };

  // Handlers
  const handlePubDataChange = (e: React.ChangeEvent<HTMLInputElement>) => { const { name, value, type } = e.target; setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value })); };
  const handlePubImageChange = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0]) setPubImage(e.target.files[0]); };
  const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0]) setThumbnail(e.target.files[0]); };
  const handleAttachmentChange = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files) setAttachments(Array.from(e.target.files)); };
  const removeAttachment = (index: number) => { setAttachments(attachments.filter((_, i) => i !== index)); };

  // Image Handler
  const imageHandler = useCallback(() => {
    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click();

    input.onchange = async () => {
      if (input.files && input.files.length > 0) {
        const file = input.files[0];
        setLoading(true);
        setMessage('이미지 업로드 중...');

        const filePath = `public/images/${Date.now()}_${sanitizeForStorage(file.name)}`;
        const { error: uploadError } = await supabase.storage.from('notice-attachments').upload(filePath, file);

        if (uploadError) {
          setMessage(`이미지 업로드 오류: ${uploadError.message}`);
          setLoading(false);
          return;
        }

        const { data: urlData } = supabase.storage.from('notice-attachments').getPublicUrl(filePath);

        // Insert into editor
        const editor = quillRef.current?.getEditor();
        if (editor) {
          const range = editor.getSelection(true);
          editor.insertEmbed(range?.index || 0, 'image', urlData.publicUrl);
        }

        setMessage('이미지 업로드 완료. (영문 탭 에디터에 삽입됨)');
        setLoading(false);
      }
    };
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
      const uploadedAttachments: { name: string; url: string }[] = [];
        for (const file of attachments) {
          const filePath = `public/files/${Date.now()}_${sanitizeForStorage(file.name)}`;
          const { error } = await supabase.storage.from('notice-attachments').upload(filePath, file);
          if (error) throw error;
          const { data: urlData } = supabase.storage.from('notice-attachments').getPublicUrl(filePath);
          uploadedAttachments.push({ name: file.name, url: urlData.publicUrl });
        }

        await supabase.from('notices').insert([{
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author, attachments: uploadedAttachments
        }]);
      } else if (postType === 'gallery') {
        if (!thumbnail) throw new Error('대표 이미지는 필수입니다.');
        const thumbPath = `public/gallery/thumbnails/${Date.now()}_${sanitizeForStorage(thumbnail.name)}`;
        const { error } = await supabase.storage.from('notice-attachments').upload(thumbPath, thumbnail);
        if (error) throw error;
        const { data: thumbUrlData } = supabase.storage.from('notice-attachments').getPublicUrl(thumbPath);

        await supabase.from('gallery').insert([{
          title, title_ko: titleKo,
          content, content_ko: contentKo,
          author, thumbnail_url: thumbUrlData.publicUrl
        }]);
      } else if (postType === 'publication') {
        let imageUrl = null;
        if (pubImage) {
          const imagePath = `public/publication-images/${Date.now()}_${sanitizeForStorage(pubImage.name)}`;
          const { error } = await supabase.storage.from('publication-images').upload(imagePath, pubImage);
          if (error) throw error;
          const { data: imageUrlData } = supabase.storage.from('publication-images').getPublicUrl(imagePath);
          imageUrl = imageUrlData.publicUrl;
        }
        await supabase.from('publications').insert([{ title, abstract: content, image_url: imageUrl, ...pubData }]);
      }

      setMessage('게시물이 성공적으로 등록되었습니다!');
      resetForm();
    } catch (err: unknown) {
      setMessage(`오류 발생: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.reload();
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
          <div className="space-y-2"><Label htmlFor="pub-image-input">썸네일 이미지</Label><Input id="pub-image-input" type="file" accept="image/*" onChange={handlePubImageChange} /></div>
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

        {postType === 'gallery' && <div className="space-y-2 mt-4"><Label htmlFor="thumbnail-input">대표 이미지 (필수)</Label><Input id="thumbnail-input" type="file" accept="image/*" onChange={handleThumbnailChange} required /></div>}
        {postType === 'notice' && <div className="space-y-2 mt-4"><Label htmlFor="attachment-input">첨부파일</Label><Input id="attachment-input" type="file" multiple onChange={handleAttachmentChange} />
          {attachments.length > 0 && <div className="mt-2 space-y-2"><p className="text-sm font-medium">선택된 파일:</p><ul className="list-disc list-inside text-sm text-muted-foreground">{attachments.map((file, index) => (<li key={index} className="flex items-center justify-between"><span>{file.name}</span><Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeAttachment(index)}><X className="h-4 w-4" /></Button></li>))}</ul></div>}
        </div>}
      </>
    );
  };

  if (!mounted) {
    return <div className="p-8 text-center text-muted-foreground">Loading Editor...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>게시물 관리</CardTitle>
              <CardDescription>공지사항, 갤러리, 논문, 프로젝트를 등록합니다.</CardDescription>
            </div>
            <div className="flex items-center space-x-2">
              <Button variant="link" onClick={() => router.push('/cmsl20042')}>콘텐츠 관리 페이지로 →</Button>
              <Button variant="outline" onClick={handleLogout}>로그아웃</Button>
            </div>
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
