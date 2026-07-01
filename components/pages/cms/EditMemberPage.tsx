import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createCmsRecord, getCmsRecordData, updateCmsRecord, uploadCmsAsset } from '@/lib/api/cms';
import { CmsImage } from '@/components/cms/CmsImage';
import { getUploadedCmsAssetUrl } from '@/lib/cmsAssetUpload';
import { getErrorMessage } from '@/lib/cmsUtils';

interface MemberRecord {
  name: string;
  position: string;
  year?: string;
  research_focus?: string;
  email?: string;
  image_url?: string | null;
  education?: string[];
  awards?: string[];
  display_order?: number;
}

interface EditMemberPageProps {
  memberId?: number; // memberId가 없으면 '생성' 모드
  onBack: () => void;
}

export function EditMemberPage({ memberId, onBack }: EditMemberPageProps) {
  const [formData, setFormData] = useState({
    name: '', position: 'M.S. Student', year: '', research_focus: '', email: '',
    education: '', awards: '', display_order: 99
  });
  const [imageUrl, setImageUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isImageUploading, setIsImageUploading] = useState(false);

  useEffect(() => {
    if (memberId) { // 수정 모드일 때만 데이터 로드
      const fetchMember = async () => {
        setLoading(true);
        const data = await getCmsRecordData<MemberRecord>('members', memberId);
        if (data) {
          setFormData({
            name: data.name || '',
            position: data.position || 'M.S. Student',
            year: data.year || '',
            research_focus: data.research_focus || '',
            email: data.email || '',
            education: (data.education || []).join('\n'),
            awards: (data.awards || []).join('\n'),
            display_order: data.display_order || 99
          });
          setImageUrl(data.image_url || '');
        }
        setLoading(false);
      };
      fetchMember();
    } else {
      setLoading(false); // 생성 모드이므로 로딩할 데이터 없음
    }
  }, [memberId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value }));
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
      setMessage('프로필 이미지를 업로드했습니다.');
    } catch (error: unknown) {
      setMessage(`프로필 이미지 업로드 실패: ${getErrorMessage(error)}`);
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
      const finalData = {
        ...formData,
        image_url: imageUrl.trim() || null,
        education: formData.education.split('\n').filter(line => line.trim() !== ''),
        awards: formData.awards.split('\n').filter(line => line.trim() !== ''),
      };

      if (memberId) { // Update
        await updateCmsRecord<MemberRecord>('members', memberId, finalData);
        setMessage('멤버 정보가 성공적으로 수정되었습니다.');
      } else { // Insert
        await createCmsRecord<MemberRecord>('members', finalData);
        setMessage('새 멤버가 성공적으로 추가되었습니다.');
      }
      setTimeout(onBack, 1000); // 1초 후 목록으로 돌아가기
    } catch (error: unknown) {
      setMessage(`오류 발생: ${getErrorMessage(error)}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <p className="text-center p-8">Loading...</p>;

  return (
    <div>
      <Card>
        <CardHeader>
          <CardTitle>{memberId ? '멤버 정보 수정' : '새 멤버 추가'}</CardTitle>
          <CardDescription>멤버의 상세 정보를 입력해주세요.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Name</Label><Input name="name" value={formData.name} onChange={handleChange} required /></div>
              <div className="space-y-2"><Label>Position</Label><Select value={formData.position} onValueChange={(val) => setFormData(p => ({...p, position: val}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Research Professor">Research Professor</SelectItem><SelectItem value="Postdoctoral Researcher">Postdoctoral Researcher</SelectItem><SelectItem value="Ph.D. Student">Ph.D. Student</SelectItem><SelectItem value="M.S. Student">M.S. Student</SelectItem><SelectItem value="Undergraduate Student">Undergraduate Student</SelectItem></SelectContent></Select></div>
              <div className="space-y-2"><Label>Year</Label><Input name="year" value={formData.year} onChange={handleChange} /></div>
              <div className="space-y-2"><Label>Email</Label><Input name="email" type="email" value={formData.email} onChange={handleChange} /></div>
            </div>
            <div className="space-y-2"><Label>Research Focus</Label><Input name="research_focus" value={formData.research_focus} onChange={handleChange} /></div>
            <div className="space-y-2"><Label>Display Order (낮을수록 위)</Label><Input name="display_order" type="number" value={formData.display_order} onChange={handleChange} /></div>
            <div className="space-y-2"><Label>Education (한 줄에 하나씩)</Label><Textarea name="education" value={formData.education} onChange={handleChange} rows={3} /></div>
            <div className="space-y-2"><Label>Awards (한 줄에 하나씩)</Label><Textarea name="awards" value={formData.awards} onChange={handleChange} rows={3} /></div>
            <div className="space-y-2"><Label htmlFor="profile-image-file">Profile Image File</Label>{imageUrl && <CmsImage src={imageUrl} alt="Current" className="w-24 h-24 object-cover rounded-md border" width={96} height={96} />}<Input id="profile-image-file" type="file" accept="image/*" disabled={isImageUploading} onChange={handleImageFileChange} />{isImageUploading && <p className="text-sm text-muted-foreground">프로필 이미지를 업로드하는 중입니다.</p>}</div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onBack}>목록으로</Button><Button type="submit" disabled={loading}>{loading ? '저장 중...' : '저장'}</Button></div>
            {message && <p className="text-sm text-center pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
