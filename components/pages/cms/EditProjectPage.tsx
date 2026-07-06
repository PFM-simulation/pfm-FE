import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getCmsRecordData, updateCmsRecord } from '@/lib/api/cms';
import { CmsImage } from '@/components/cms/CmsImage';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import type { CmsAssetDto } from '@/lib/api/cms';
import { getCmsMediaUrl, getErrorMessage, resolveCmsAssetContentUrl } from '@/lib/cmsUtils';

interface EditProjectPageProps { projectId: number; onBack: () => void; }

interface ProjectRecord {
  title: string;
  description: string;
  thumbnail_url?: string | null;
  thumbnail_asset_id?: number | string | null;
  status: string;
  pi: string;
  funding_agency: string;
  duration: string;
  objectives: string[];
  collaborators: string[];
}

export function EditProjectPage({ projectId, onBack }: EditProjectPageProps) {
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectData, setProjectData] = useState({
    status: 'Active',
    pi: '',
    funding_agency: '',
    duration: '',
    objectives: '',
    collaborators: ''
  });
  const [newThumbnailAsset, setNewThumbnailAsset] = useState<CmsAssetDto | null>(null);
  const [existingThumbnailUrl, setExistingThumbnailUrl] = useState('');
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);

  useEffect(() => {
    const fetchProject = async () => {
      const data = await getCmsRecordData<ProjectRecord>('projects', projectId);
      if (data) {
        setTitle(data.title || '');
        setDescription(data.description || '');
        setExistingThumbnailUrl(getCmsMediaUrl(data, 'thumbnail_url', 'thumbnail_asset_id'));
        setProjectData({
          status: data.status || 'Active',
          pi: data.pi || '',
          funding_agency: data.funding_agency || '',
          duration: data.duration || '',
          objectives: (data.objectives || []).join('\n'),
          collaborators: (data.collaborators || []).join('\n')
        });
      }
      setLoading(false);
    };
    fetchProject();
  }, [projectId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setProjectData(prev => ({ ...prev, [name]: value }));
  };

  const handleStatusChange = (value: string) => {
    setProjectData(prev => ({ ...prev, status: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const thumbnailData = newThumbnailAsset
        ? {
            thumbnail_asset_id: newThumbnailAsset.assetId,
          }
        : {};

      const finalUpdateData = {
        title,
        description,
        ...thumbnailData,
        ...projectData,
        objectives: projectData.objectives.split('\n').filter(line => line.trim() !== ''),
        collaborators: projectData.collaborators.split('\n').filter(line => line.trim() !== ''),
      };

      await updateCmsRecord<ProjectRecord>('projects', projectId, finalUpdateData);
      
      setMessage('성공적으로 수정되었습니다.');
      setTimeout(onBack, 1000);
    } catch (err: unknown) {
      setMessage(`오류: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <p className="text-center p-8">Loading project data...</p>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>프로젝트 수정</CardTitle>
          <CardDescription>프로젝트 정보를 수정하세요.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2"><Label htmlFor="title">프로젝트 제목 (Title)</Label><Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
            <div className="space-y-2">
              <Label htmlFor="thumbnail-input">썸네일 이미지</Label>
              {(newThumbnailAsset || existingThumbnailUrl) && (
                <CmsImage
                  src={newThumbnailAsset ? resolveCmsAssetContentUrl(newThumbnailAsset.assetId) : existingThumbnailUrl}
                  alt="Current thumbnail"
                  className="rounded-md border max-w-xs my-2"
                />
              )}
              <Button type="button" variant="outline" onClick={() => setAssetPickerOpen(true)}>
                CMS 이미지 선택
              </Button>
              {newThumbnailAsset && <p className="text-xs text-muted-foreground">선택됨: {newThumbnailAsset.fileName} (Asset #{newThumbnailAsset.assetId})</p>}
            </div>
            <div className="space-y-2"><Label htmlFor="description">요약 설명 (Description)</Label><Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2"><Label>상태 (Status)</Label><Select value={projectData.status} onValueChange={handleStatusChange}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Active">Active</SelectItem><SelectItem value="Completed">Completed</SelectItem><SelectItem value="Planning">Planning</SelectItem></SelectContent></Select></div>
              <div className="space-y-2"><Label htmlFor="duration">기간 (Duration)</Label><Input id="duration" name="duration" value={projectData.duration} onChange={handleChange} /></div>
              <div className="space-y-2"><Label htmlFor="pi">PI</Label><Input id="pi" name="pi" value={projectData.pi} onChange={handleChange} /></div>
              <div className="space-y-2"><Label htmlFor="funding_agency">Funding Agency</Label><Input id="funding_agency" name="funding_agency" value={projectData.funding_agency} onChange={handleChange} /></div>
            </div>
            <div className="space-y-2"><Label htmlFor="objectives">Research Objectives (한 줄에 하나씩)</Label><Textarea id="objectives" name="objectives" value={projectData.objectives} onChange={handleChange} rows={4} /></div>
            <div className="space-y-2"><Label htmlFor="collaborators">Collaborators (한 줄에 하나씩)</Label><Textarea id="collaborators" name="collaborators" value={projectData.collaborators} onChange={handleChange} rows={3} /></div>

            <div className="flex justify-between items-center mt-8">
              <Button type="submit" disabled={loading}>{loading ? '수정 중...' : '수정 완료'}</Button>
              <Button type="button" variant="outline" onClick={onBack}>취소</Button>
            </div>
            {message && <p className="text-sm pt-2">{message}</p>}
          </form>
        </CardContent>
      </Card>
      <CmsAssetPickerDialog
        open={assetPickerOpen}
        assetKind="image"
        onOpenChange={setAssetPickerOpen}
        onSelectAsset={setNewThumbnailAsset}
      />
    </div>
  );
}
