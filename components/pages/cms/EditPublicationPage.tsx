import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { getCmsRecordData, updateCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import { CmsImage } from '@/components/cms/CmsImage';
import { getUploadedCmsAssetUrl } from '@/lib/cmsAssetUpload';
import { getErrorMessage } from '@/lib/cmsUtils';

interface EditPublicationPageProps { publicationId: number; onBack: () => void; }

interface PublicationRecord {
  title: string;
  authors: string;
  journal: string;
  year: number;
  doi_link: string;
  abstract: string;
  image_url?: string | null;
  is_featured: boolean;
}

export function EditPublicationPage({ publicationId, onBack }: EditPublicationPageProps) {
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [pubData, setPubData] = useState({
    title: '',
    authors: '',
    journal: '',
    year: new Date().getFullYear(),
    doi_link: '',
    abstract: '',
    is_featured: false,
  });
  const [imageUrl, setImageUrl] = useState('');
  const [isImageUploading, setIsImageUploading] = useState(false);

  useEffect(() => {
    const fetchPublication = async () => {
      setLoading(true);
      setMessage('');
      try {
        const data = await getCmsRecordData<PublicationRecord>('publications', publicationId);
        if (data) {
          setPubData({
            title: data.title || '',
            authors: data.authors || '',
            journal: data.journal || '',
            year: data.year || 2024,
            doi_link: data.doi_link || '',
            abstract: data.abstract || '',
            is_featured: data.is_featured || false,
          });
          setImageUrl(data.image_url || '');
        }
      } catch (err: unknown) {
        setMessage(`오류: ${getErrorMessage(err)}`);
      } finally {
        setLoading(false);
      }
    };
    fetchPublication();
  }, [publicationId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setPubData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value }));
  };

  const handleImageFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsImageUploading(true);
    setMessage('');

    try {
      const uploadedAsset = await uploadCmsAsset(file);
      const uploadedImageUrl = getUploadedCmsAssetUrl(uploadedAsset);
      if (!uploadedImageUrl) throw new Error('업로드된 이미지 URL을 확인할 수 없습니다.');

      setImageUrl(uploadedImageUrl);
      setMessage('썸네일 이미지를 업로드했습니다.');
    } catch (err: unknown) {
      setMessage(`이미지 업로드 실패: ${getErrorMessage(err)}`);
    } finally {
      setIsImageUploading(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      await updateCmsRecord<PublicationRecord>('publications', publicationId, { ...pubData, image_url: imageUrl.trim() || null });

      setMessage('성공적으로 수정되었습니다.');
      setTimeout(onBack, 1000);
    } catch (err: unknown) {
      setMessage(`오류: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <p className="text-center p-8">Loading editor...</p>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Card>
        <CardHeader><CardTitle>Publication 수정</CardTitle><CardDescription>논문 정보를 수정하세요.</CardDescription></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2"><Label htmlFor="title">제목 (Title)</Label><Input id="title" name="title" value={pubData.title} onChange={handleChange} required /></div>
              <div className="space-y-2"><Label htmlFor="authors">저자 (Authors)</Label><Input id="authors" name="authors" value={pubData.authors} onChange={handleChange} required /></div>
              <div className="space-y-2"><Label htmlFor="journal">학술지 (Journal)</Label><Input id="journal" name="journal" value={pubData.journal} onChange={handleChange} /></div>
              <div className="space-y-2"><Label htmlFor="year">연도 (Year)</Label><Input id="year" name="year" type="number" value={pubData.year} onChange={handleChange} required /></div>
              <div className="space-y-2"><Label htmlFor="doi_link">DOI 링크</Label><Input id="doi_link" name="doi_link" value={pubData.doi_link} onChange={handleChange} /></div>
            </div>
            <div className="space-y-2"><Label>초록 (Abstract)</Label><Textarea name="abstract" value={pubData.abstract} onChange={handleChange} rows={6} /></div>
            <div className="space-y-2">
              <Label htmlFor="pub-image-file">썸네일 이미지 파일</Label>
              {imageUrl && <CmsImage src={imageUrl} alt="Current thumbnail" className="rounded-md border max-w-xs my-2" />}
              <Input id="pub-image-file" type="file" accept="image/*" disabled={isImageUploading} onChange={handleImageFileChange} />
              {isImageUploading && <p className="text-sm text-muted-foreground">썸네일 이미지를 업로드하는 중입니다.</p>}
            </div>
            <div className="flex items-center space-x-2 pt-2"><Checkbox id="is_featured" checked={pubData.is_featured} onCheckedChange={(checked) => setPubData(prev => ({ ...prev, is_featured: !!checked }))} /><Label htmlFor="is_featured">Featured Publication으로 지정</Label></div>
            
            <div className="flex justify-between items-center mt-8">
              <Button type="submit" disabled={loading}>{loading ? '수정 중...' : '수정 완료'}</Button>
              <Button type="button" variant="outline" onClick={onBack}>취소</Button>
            </div>
            {message && <p className="text-sm pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
