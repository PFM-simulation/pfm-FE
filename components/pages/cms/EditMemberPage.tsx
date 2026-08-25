import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createCmsRecord, updateCmsRecord } from '@/lib/api/cms';
import { CmsImage } from '@/components/cms/CmsImage';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import { useLanguage } from '@/components/providers/LanguageProvider';
import type { CmsAssetDto } from '@/lib/api/cms';
import { getCmsMediaUrl, getErrorMessage, resolveCmsAssetContentUrl } from '@/lib/cmsUtils';
import { invalidateCmsRecordFamily, useCmsRecordQuery } from '@/hooks/useCmsQueries';
import { useServerDraftReconciliation } from '@/hooks/useServerDraftReconciliation';
import { CmsDraftConflictAlert } from '@/components/pages/cms/CmsDraftConflictAlert';
import { CmsEditorLoadError } from '@/components/pages/cms/CmsEditorLoadError';

const MEMBER_POSITION_OPTIONS = [
  { value: 'Research Professor', labelKey: 'admin.cms.member.positionResearchProfessor' },
  { value: 'Postdoctoral Researcher', labelKey: 'admin.cms.member.positionPostdoc' },
  { value: 'Researcher', labelKey: 'admin.cms.member.positionResearcher' },
  { value: 'Ph.D. Student', labelKey: 'admin.cms.member.positionPhd' },
  { value: 'M.S. Student', labelKey: 'admin.cms.member.positionMs' },
  { value: 'Undergraduate Student', labelKey: 'admin.cms.member.positionUndergraduate' },
] as const;

interface MemberRecord {
  name: string;
  position: string;
  year?: string;
  research_focus?: string;
  email?: string;
  image_url?: string | null;
  image_asset_id?: number | string | null;
  education?: string[];
  awards?: string[];
  display_order?: number;
}

interface EditMemberPageProps {
  memberId?: number; // memberId가 없으면 '생성' 모드
  onBack: () => void;
}

interface MemberFormFeedback {
  translationKey: string;
  detail?: string;
}

export function EditMemberPage({ memberId, onBack }: EditMemberPageProps) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const memberQuery = useCmsRecordQuery<MemberRecord>('members', memberId, !!memberId);
  const [formData, setFormData] = useState({
    name: '', position: 'M.S. Student', year: '', research_focus: '', email: '',
    education: '', awards: '', display_order: 99
  });
  const [newImageAsset, setNewImageAsset] = useState<CmsAssetDto | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<MemberFormFeedback | null>(null);

  const { hasConflict, reloadServerDraft } = useServerDraftReconciliation({
    scopeKey: `members:${memberId ?? 'new'}`,
    snapshot: memberId ? memberQuery.data : null,
    draft: { formData, newImageAsset, existingImageUrl },
    toDraft: (data) => data
      ? {
          formData: {
            name: data.name || '',
            position: data.position || 'M.S. Student',
            year: data.year || '',
            research_focus: data.research_focus || '',
            email: data.email || '',
            education: (data.education || []).join('\n'),
            awards: (data.awards || []).join('\n'),
            display_order: data.display_order ?? 99,
          },
          newImageAsset: null,
          existingImageUrl: getCmsMediaUrl(data, 'image_url', 'image_asset_id'),
        }
      : {
          formData: {
            name: '', position: 'M.S. Student', year: '', research_focus: '', email: '',
            education: '', awards: '', display_order: 99,
          },
          newImageAsset: null,
          existingImageUrl: '',
        },
    applyDraft: (nextDraft) => {
      setFormData(nextDraft.formData);
      setNewImageAsset(nextDraft.newImageAsset);
      setExistingImageUrl(nextDraft.existingImageUrl);
    },
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'number' ? parseInt(value, 10) || 0 : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      const imageData = newImageAsset
        ? {
            image_asset_id: newImageAsset.assetId,
          }
        : {};

      const finalData = {
        ...formData,
        ...imageData,
        education: formData.education.split('\n').filter(line => line.trim() !== ''),
        awards: formData.awards.split('\n').filter(line => line.trim() !== ''),
      };

      if (memberId) { // Update
        await updateCmsRecord<MemberRecord>('members', memberId, finalData);
        setFeedback({ translationKey: 'admin.cms.member.updateSuccess' });
      } else { // Insert
        await createCmsRecord<MemberRecord>('members', finalData);
        setFeedback({ translationKey: 'admin.cms.member.createSuccess' });
      }
      await invalidateCmsRecordFamily(queryClient, 'members');
      setTimeout(onBack, 1000); // 1초 후 목록으로 돌아가기
    } catch (error: unknown) {
      setFeedback({
        translationKey: 'admin.cms.member.saveError',
        detail: getErrorMessage(error),
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading || memberQuery.isLoading) {
    return <p className="p-8 text-center">{t('common.loading')}</p>;
  }

  if (memberId && memberQuery.isError) {
    return (
      <CmsEditorLoadError
        error={memberQuery.error}
        onRetry={() => void memberQuery.refetch()}
        onBack={onBack}
      />
    );
  }

  return (
    <div>
      <Card>
        <CardHeader>
          <CardTitle>
            {memberId ? t('admin.cms.member.editTitle') : t('admin.cms.member.addTitle')}
          </CardTitle>
          <CardDescription>{t('admin.cms.member.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CmsDraftConflictAlert hasConflict={hasConflict} onReload={reloadServerDraft} />
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="member-name">{t('admin.cms.member.name')}</Label><Input id="member-name" name="name" value={formData.name} onChange={handleChange} required /></div>
              <div className="space-y-2">
                <Label>{t('admin.cms.member.position')}</Label>
                <Select value={formData.position} onValueChange={(val) => setFormData(p => ({...p, position: val}))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {!MEMBER_POSITION_OPTIONS.some((option) => option.value === formData.position) && formData.position && (
                      <SelectItem value={formData.position}>
                        {formData.position} ({t('admin.cms.action.existingValue')})
                      </SelectItem>
                    )}
                    {MEMBER_POSITION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{t(option.labelKey)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label htmlFor="member-year">{t('admin.cms.member.year')}</Label><Input id="member-year" name="year" value={formData.year} onChange={handleChange} /></div>
              <div className="space-y-2"><Label htmlFor="member-email">{t('admin.cms.member.email')}</Label><Input id="member-email" name="email" type="email" value={formData.email} onChange={handleChange} /></div>
            </div>
            <div className="space-y-2"><Label htmlFor="member-research-focus">{t('admin.cms.member.researchFocus')}</Label><Input id="member-research-focus" name="research_focus" value={formData.research_focus} onChange={handleChange} /></div>
            <div className="space-y-2"><Label htmlFor="member-display-order">{t('admin.cms.member.displayOrder')}</Label><Input id="member-display-order" name="display_order" type="number" value={formData.display_order} onChange={handleChange} /></div>
            <div className="space-y-2"><Label htmlFor="member-education">{t('admin.cms.member.education')}</Label><Textarea id="member-education" name="education" value={formData.education} onChange={handleChange} rows={3} /></div>
            <div className="space-y-2"><Label htmlFor="member-awards">{t('admin.cms.member.awards')}</Label><Textarea id="member-awards" name="awards" value={formData.awards} onChange={handleChange} rows={3} /></div>
            <div className="space-y-2">
              <Label>{t('admin.cms.member.profileImage')}</Label>
              {(newImageAsset || existingImageUrl) && (
                <CmsImage
                  src={newImageAsset ? resolveCmsAssetContentUrl(newImageAsset.assetId) : existingImageUrl}
                  alt={t('admin.cms.member.imagePreviewAlt')}
                  className="w-24 h-24 object-cover rounded-md border"
                  width={96}
                  height={96}
                />
              )}
              <Button type="button" variant="outline" onClick={() => setAssetPickerOpen(true)}>
                {(newImageAsset || existingImageUrl)
                  ? t('admin.cms.member.replaceImage')
                  : t('admin.cms.member.selectImage')}
              </Button>
              {newImageAsset && <p className="text-xs text-muted-foreground">{t('admin.cms.member.selectedImage')} {newImageAsset.fileName} (Asset #{newImageAsset.assetId})</p>}
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onBack}>{t('admin.cms.action.backToList')}</Button><Button type="submit" disabled={loading}>{loading ? t('admin.cms.action.saving') : t('admin.cms.action.save')}</Button></div>
            {feedback && (
              <p className="pt-2 text-center text-sm" role="status">
                {t(feedback.translationKey)}{feedback.detail ? ` ${feedback.detail}` : ''}
              </p>
            )}
          </form>
        </CardContent>
      </Card>
      <CmsAssetPickerDialog
        open={assetPickerOpen}
        title={t('admin.cms.member.imagePickerTitle')}
        description={t('admin.cms.member.imagePickerDescription')}
        browserAriaLabel={t('admin.cms.member.imagePickerRegion')}
        assetKind="image"
        onOpenChange={setAssetPickerOpen}
        onSelectAsset={setNewImageAsset}
      />
    </div>
  );
}
