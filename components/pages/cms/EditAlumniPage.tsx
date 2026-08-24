import React, { useState, useEffect } from 'react';
import { CmsImage } from '@/components/cms/CmsImage';
import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { createCmsRecord, getCmsRecordData, updateCmsRecord } from '@/lib/api/cms';
import type { CmsAssetDto } from '@/lib/api/cms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { getErrorMessage, resolveCmsAssetContentUrl } from '@/lib/cmsUtils';

const ALUMNI_DEGREE_OPTIONS = [
  { value: 'Research Professor', labelKey: 'admin.cms.alumni.degreeResearchProfessor' },
  { value: 'Ph.D.', labelKey: 'admin.cms.alumni.degreePhd' },
  { value: 'M.S.', labelKey: 'admin.cms.alumni.degreeMs' },
] as const;

interface EditAlumniPageProps {
  alumniId?: number;
  onBack: () => void;
}

interface AlumniRecord {
  name: string;
  degree: string;
  graduation_year: string;
  thesis: string | null;
  current_position: string | null;
  achievements: string[];
  image_asset_ids?: Array<number | string>;
}

export function EditAlumniPage({ alumniId, onBack }: EditAlumniPageProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [loading, setLoading] = useState(Boolean(alumniId));
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [imageAssetId, setImageAssetId] = useState<number | string | null>(null);
  const [selectedImageAsset, setSelectedImageAsset] = useState<CmsAssetDto | null>(null);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  
  const [formData, setFormData] = useState({
    name: '',
    degree: 'M.S.',
    graduation_year: '',
    thesis: '',
    current_position: '',
    achievements: ''
  });

  // 데이터 불러오기 로직 (MembersPage 스타일과 일치)
  useEffect(() => {
    const fetchAlumni = async () => {
      if (!alumniId) return;

      setLoading(true);
      setLoadFailed(false);
      setLoadError('');
      try {
        const data = await getCmsRecordData<AlumniRecord>('alumni', alumniId);
        if (data) {
          setFormData({
            name: data.name || '',
            degree: data.degree || '',
            graduation_year: data.graduation_year || '',
            thesis: data.thesis || '',
            current_position: data.current_position || '',
            achievements: (data.achievements || []).join('\n')
          });
          setImageAssetId(Array.isArray(data.image_asset_ids) ? (data.image_asset_ids[0] ?? null) : null);
        }
      } catch (error: unknown) {
        console.error("Error fetching alumni detail:", error);
        setLoadFailed(true);
        setLoadError(getErrorMessage(error));
      }
      setLoading(false);
    };

    fetchAlumni();
  }, [alumniId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const payload = {
      name: formData.name,
      degree: formData.degree,
      graduation_year: formData.graduation_year,
      thesis: formData.thesis || null,
      current_position: formData.current_position || null,
      achievements: formData.achievements 
        ? formData.achievements.split('\n').filter(line => line.trim() !== '') 
        : [],
      image_asset_ids: imageAssetId === null ? [] : [imageAssetId],
    };

    try {
      if (alumniId) {
        await updateCmsRecord<AlumniRecord>('alumni', alumniId, payload);
      } else {
        await createCmsRecord<AlumniRecord>('alumni', payload);
      }

      toast({
        title: t('admin.cms.alumni.saveSuccessTitle'),
        description: t('admin.cms.alumni.saveSuccessDescription'),
      });
      onBack();
    } catch (err: unknown) {
      console.error("Error saving alumni:", err);
      toast({
        variant: "destructive",
        title: t('admin.cms.alumni.saveErrorTitle'),
        description: getErrorMessage(err, t('admin.cms.alumni.saveErrorDescription'))
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading && alumniId) {
    return <p className="p-8 text-center">{t('common.loading')}</p>;
  }

  if (loadFailed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t('admin.cms.alumni.editTitle')}</CardTitle>
          <CardDescription>{t('admin.cms.alumni.loadError')} {loadError}</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-end">
          <Button type="button" variant="outline" onClick={onBack}>
            {t('admin.cms.action.backToList')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            {alumniId ? t('admin.cms.alumni.editTitle') : t('admin.cms.alumni.addTitle')}
          </CardTitle>
          <CardDescription>{t('admin.cms.alumni.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">{t('admin.cms.alumni.name')} *</Label>
              <Input 
                id="name" 
                name="name" 
                value={formData.name} 
                onChange={handleChange} 
                required 
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="graduation_year">{t('admin.cms.alumni.graduationYear')} *</Label>
              <Input 
                id="graduation_year" 
                name="graduation_year" 
                value={formData.graduation_year} 
                onChange={handleChange} 
                placeholder={t('admin.cms.alumni.graduationYearPlaceholder')}
                required 
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t('admin.cms.alumni.degree')} *</Label>
            <Select
              value={formData.degree}
              onValueChange={(degree) => setFormData((previous) => ({ ...previous, degree }))}
              required
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {!ALUMNI_DEGREE_OPTIONS.some((option) => option.value === formData.degree) && formData.degree && (
                  <SelectItem value={formData.degree}>
                    {formData.degree} ({t('admin.cms.action.existingValue')})
                  </SelectItem>
                )}
                {ALUMNI_DEGREE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{t(option.labelKey)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="current_position">{t('admin.cms.alumni.currentPosition')}</Label>
            <Input 
              id="current_position" 
              name="current_position" 
              value={formData.current_position} 
              onChange={handleChange} 
              placeholder={t('admin.cms.alumni.currentPositionPlaceholder')}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="thesis">{t('admin.cms.alumni.thesis')}</Label>
            <Textarea 
              id="thesis" 
              name="thesis" 
              value={formData.thesis} 
              onChange={handleChange} 
              placeholder={t('admin.cms.alumni.thesisPlaceholder')}
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="achievements">{t('admin.cms.alumni.achievements')}</Label>
            <Textarea 
              id="achievements" 
              name="achievements" 
              value={formData.achievements} 
              onChange={handleChange} 
              placeholder={t('admin.cms.alumni.achievementsPlaceholder')}
              rows={3}
            />
          </div>

          <div className="space-y-3">
            <Label>{t('admin.cms.alumni.profileImage')}</Label>
            {imageAssetId !== null && (
              <CmsImage
                src={resolveCmsAssetContentUrl(imageAssetId)}
                alt={t('admin.cms.alumni.imagePreviewAlt')}
                className="h-32 w-32 rounded-md border object-cover"
                width={128}
                height={128}
              />
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setAssetPickerOpen(true)}>
                {imageAssetId !== null
                  ? t('admin.cms.alumni.replaceImage')
                  : t('admin.cms.alumni.selectImage')}
              </Button>
              {imageAssetId !== null && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setImageAssetId(null);
                    setSelectedImageAsset(null);
                  }}
                >
                  {t('admin.cms.alumni.removeImage')}
                </Button>
              )}
            </div>
            {selectedImageAsset && (
              <p className="text-xs text-muted-foreground">
                {t('admin.cms.alumni.selectedImage')} {selectedImageAsset.fileName} (Asset #{selectedImageAsset.assetId})
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onBack}>
              {t('admin.action.cancel')}
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? t('admin.cms.action.saving') : t('admin.cms.alumni.save')}
            </Button>
          </div>
          </form>
        </CardContent>
      </Card>
      <CmsAssetPickerDialog
        open={assetPickerOpen}
        title={t('admin.cms.alumni.imagePickerTitle')}
        description={t('admin.cms.alumni.imagePickerDescription')}
        browserAriaLabel={t('admin.cms.alumni.imagePickerRegion')}
        assetKind="image"
        onOpenChange={setAssetPickerOpen}
        onSelectAsset={(asset) => {
          setSelectedImageAsset(asset);
          setImageAssetId(asset.assetId);
        }}
      />
    </>
  );
}
