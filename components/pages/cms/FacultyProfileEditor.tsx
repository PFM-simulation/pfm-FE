'use client';

import { ImagePlus, Plus, Trash2, X } from 'lucide-react';

import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getCmsMediaUrl } from '@/lib/cmsUtils';

export interface FacultyTimelineItem {
  period: string;
  description: string;
  [key: string]: unknown;
}

export interface FacultyProfileContent {
  name?: string;
  title?: string;
  department?: string;
  profile_image_asset_id?: number | string | null;
  profile_image_url?: string | null;
  contact?: {
    phone?: string;
    email?: string;
    office?: string;
    [key: string]: unknown;
  };
  research_interests?: string[];
  education?: FacultyTimelineItem[];
  experience?: FacultyTimelineItem[];
  awards_and_honors?: FacultyTimelineItem[];
  [key: string]: unknown;
}

interface FacultyProfileEditorProps {
  profileId: string;
  profile: FacultyProfileContent;
  onChange: (profile: FacultyProfileContent) => void;
  onSelectImage: () => void;
  onRemoveImage: () => void;
}

type TimelineField = 'education' | 'experience' | 'awards_and_honors';

const TIMELINE_FIELDS: Array<{ field: TimelineField; labelKey: string }> = [
  { field: 'education', labelKey: 'admin.cms.faculty.education' },
  { field: 'experience', labelKey: 'admin.cms.faculty.experience' },
  { field: 'awards_and_honors', labelKey: 'admin.cms.faculty.awardsAndHonors' },
];

/**
 * Edits the shared professor/emeritus profile contract without rebuilding the
 * source object, so CMS fields unknown to this UI remain intact.
 */
export function FacultyProfileEditor({
  profileId,
  profile,
  onChange,
  onSelectImage,
  onRemoveImage,
}: FacultyProfileEditorProps) {
  const { t } = useLanguage();
  const imageUrl = getCmsMediaUrl(profile, 'profile_image_url', 'profile_image_asset_id');
  const contact = profile.contact ?? {};
  const researchInterests = Array.isArray(profile.research_interests)
    ? profile.research_interests
    : [];

  const updateTextField = (field: 'name' | 'title' | 'department', value: string) => {
    onChange({ ...profile, [field]: value });
  };

  const updateContactField = (field: 'phone' | 'email' | 'office', value: string) => {
    onChange({
      ...profile,
      contact: {
        ...contact,
        [field]: value,
      },
    });
  };

  const updateResearchInterest = (index: number, value: string) => {
    const nextResearchInterests = [...researchInterests];
    nextResearchInterests[index] = value;
    onChange({ ...profile, research_interests: nextResearchInterests });
  };

  const removeResearchInterest = (index: number) => {
    onChange({
      ...profile,
      research_interests: researchInterests.filter((_, itemIndex) => itemIndex !== index),
    });
  };

  const updateTimelineItem = (
    timelineField: TimelineField,
    index: number,
    itemField: 'period' | 'description',
    value: string,
  ) => {
    const timelineItems = Array.isArray(profile[timelineField])
      ? [...profile[timelineField]]
      : [];
    const currentItem = timelineItems[index] ?? { period: '', description: '' };
    timelineItems[index] = { ...currentItem, [itemField]: value };
    onChange({ ...profile, [timelineField]: timelineItems });
  };

  const addTimelineItem = (timelineField: TimelineField) => {
    const timelineItems = Array.isArray(profile[timelineField])
      ? profile[timelineField]
      : [];
    onChange({
      ...profile,
      [timelineField]: [...timelineItems, { period: '', description: '' }],
    });
  };

  const removeTimelineItem = (timelineField: TimelineField, index: number) => {
    const timelineItems = Array.isArray(profile[timelineField])
      ? profile[timelineField]
      : [];
    onChange({
      ...profile,
      [timelineField]: timelineItems.filter((_, itemIndex) => itemIndex !== index),
    });
  };

  return (
    <div className="space-y-6">
      <section className="space-y-4" aria-labelledby={`${profileId}-basic-heading`}>
        <h4 id={`${profileId}-basic-heading`} className="font-semibold">
          {t('admin.cms.faculty.basicInfo')}
        </h4>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${profileId}-name`}>{t('admin.cms.faculty.name')} *</Label>
            <Input
              id={`${profileId}-name`}
              value={profile.name ?? ''}
              onChange={(event) => updateTextField('name', event.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${profileId}-title`}>{t('admin.cms.faculty.title')}</Label>
            <Input
              id={`${profileId}-title`}
              value={profile.title ?? ''}
              onChange={(event) => updateTextField('title', event.target.value)}
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor={`${profileId}-department`}>{t('admin.cms.faculty.department')}</Label>
            <Input
              id={`${profileId}-department`}
              value={profile.department ?? ''}
              onChange={(event) => updateTextField('department', event.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby={`${profileId}-image-heading`}>
        <h4 id={`${profileId}-image-heading`} className="font-semibold">
          {t('admin.cms.faculty.profileImage')}
        </h4>
        {imageUrl && (
          <CmsImage
            src={imageUrl}
            alt={t('admin.cms.faculty.imagePreviewAlt')}
            className="h-32 w-32 rounded-md border object-cover"
            width={128}
            height={128}
          />
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onSelectImage}>
            <ImagePlus className="mr-2 h-4 w-4" aria-hidden="true" />
            {imageUrl
              ? t('admin.cms.faculty.replaceImage')
              : t('admin.cms.faculty.selectImage')}
          </Button>
          {imageUrl && (
            <Button type="button" variant="outline" onClick={onRemoveImage}>
              <X className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('admin.cms.faculty.removeImage')}
            </Button>
          )}
        </div>
      </section>

      <section className="space-y-4" aria-labelledby={`${profileId}-contact-heading`}>
        <h4 id={`${profileId}-contact-heading`} className="font-semibold">
          {t('admin.cms.faculty.contact')}
        </h4>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor={`${profileId}-phone`}>{t('admin.cms.faculty.phone')}</Label>
            <Input
              id={`${profileId}-phone`}
              value={contact.phone ?? ''}
              onChange={(event) => updateContactField('phone', event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${profileId}-email`}>{t('admin.cms.faculty.email')}</Label>
            <Input
              id={`${profileId}-email`}
              type="email"
              value={contact.email ?? ''}
              onChange={(event) => updateContactField('email', event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${profileId}-office`}>{t('admin.cms.faculty.office')}</Label>
            <Input
              id={`${profileId}-office`}
              value={contact.office ?? ''}
              onChange={(event) => updateContactField('office', event.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby={`${profileId}-interests-heading`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 id={`${profileId}-interests-heading`} className="font-semibold">
            {t('admin.cms.faculty.researchInterests')}
          </h4>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange({
              ...profile,
              research_interests: [...researchInterests, ''],
            })}
          >
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            {t('admin.cms.faculty.addInterest')}
          </Button>
        </div>
        {researchInterests.map((interest, index) => (
          <div key={`${profileId}-interest-${index}`} className="flex items-center gap-2">
            <Input
              aria-label={`${t('admin.cms.faculty.researchInterest')} ${index + 1}`}
              value={interest}
              onChange={(event) => updateResearchInterest(index, event.target.value)}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`${t('admin.cms.faculty.removeInterest')} ${index + 1}`}
              onClick={() => removeResearchInterest(index)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ))}
      </section>

      {TIMELINE_FIELDS.map(({ field, labelKey }) => {
        const timelineItems = Array.isArray(profile[field]) ? profile[field] : [];

        return (
          <section
            key={field}
            className="space-y-3"
            aria-labelledby={`${profileId}-${field}-heading`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 id={`${profileId}-${field}-heading`} className="font-semibold">
                {t(labelKey)}
              </h4>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addTimelineItem(field)}
              >
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                {t('admin.cms.faculty.addTimelineItem')}
              </Button>
            </div>
            {timelineItems.map((item, index) => (
              <div
                key={`${profileId}-${field}-${index}`}
                className="grid grid-cols-1 gap-2 rounded-md border p-3 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] md:items-end"
              >
                <div className="space-y-2">
                  <Label htmlFor={`${profileId}-${field}-${index}-period`}>
                    {t('admin.cms.faculty.period')}
                  </Label>
                  <Input
                    id={`${profileId}-${field}-${index}-period`}
                    value={item.period ?? ''}
                    onChange={(event) => updateTimelineItem(field, index, 'period', event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${profileId}-${field}-${index}-description`}>
                    {t('admin.cms.faculty.description')}
                  </Label>
                  <Input
                    id={`${profileId}-${field}-${index}-description`}
                    value={item.description ?? ''}
                    onChange={(event) => updateTimelineItem(field, index, 'description', event.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${t('admin.cms.faculty.removeTimelineItem')} ${index + 1}`}
                  onClick={() => removeTimelineItem(field, index)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
