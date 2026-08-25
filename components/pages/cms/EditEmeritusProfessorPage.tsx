'use client';

import { useState, type FormEvent } from 'react';

import { CmsAssetPickerDialog } from '@/components/pages/cms/CmsAssetPickerDialog';
import { EmeritusFacultyProfileEditor } from '@/components/pages/cms/EmeritusFacultyProfileEditor';
import {
  type FacultyProfileContent,
} from '@/components/pages/cms/FacultyProfileEditor';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  isCmsPageNotFoundError,
  updateCmsPageContent,
  type CmsAssetDto,
} from '@/lib/api/cms';
import { getErrorMessage } from '@/lib/cmsUtils';

export interface EmeritusPageContent {
  profiles?: FacultyProfileContent[];
  [key: string]: unknown;
}

interface EditEmeritusProfessorPageProps {
  pageContent: EmeritusPageContent;
  profileIndex?: number;
  onBack: () => void;
  onSaved: (pageContent: EmeritusPageContent) => void;
}

interface FormFeedback {
  translationKey: string;
  detail?: string;
}

const createEmptyProfile = (): FacultyProfileContent => ({
  name: '',
  contact: {},
  research_interests: [],
  education: [],
  awards_and_honors: [],
});

/**
 * Adds or edits one profile inside the ordered emeritus CMS page document.
 * The source page/profile objects are spread when saving so fields unknown to
 * this form are not removed.
 */
export function EditEmeritusProfessorPage({
  pageContent,
  profileIndex,
  onBack,
  onSaved,
}: EditEmeritusProfessorPageProps) {
  const { t } = useLanguage();
  const existingProfiles = Array.isArray(pageContent.profiles) ? pageContent.profiles : [];
  const isEditing = profileIndex !== undefined;
  const [profile, setProfile] = useState<FacultyProfileContent>(() => {
    if (profileIndex === undefined) return createEmptyProfile();
    return existingProfiles[profileIndex] ?? createEmptyProfile();
  });
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FormFeedback | null>(null);

  const handleSelectImage = (asset: CmsAssetDto) => {
    setProfile((current) => {
      const nextProfile = {
        ...current,
        profile_image_asset_id: asset.assetId,
      };
      delete nextProfile.profile_image_url;
      return nextProfile;
    });
    setAssetPickerOpen(false);
  };

  const handleRemoveImage = () => {
    setProfile((current) => {
      const nextProfile = { ...current };
      delete nextProfile.profile_image_asset_id;
      delete nextProfile.profile_image_url;
      return nextProfile;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    if (!profile.name?.trim()) {
      setFeedback({ translationKey: 'admin.cms.emeritus.nameRequired' });
      return;
    }

    setSaving(true);
    try {
      const nextProfile = {
        ...profile,
        name: profile.name.trim(),
      };
      const nextProfiles = [...existingProfiles];

      if (profileIndex === undefined) {
        nextProfiles.push(nextProfile);
      } else {
        nextProfiles[profileIndex] = nextProfile;
      }

      const nextPageContent: EmeritusPageContent = {
        ...pageContent,
        profiles: nextProfiles,
      };
      const savedPage = await updateCmsPageContent<EmeritusPageContent>(
        'emeritus',
        nextPageContent,
      );

      onSaved(savedPage.content ?? nextPageContent);
    } catch (error: unknown) {
      setFeedback({
        translationKey: isCmsPageNotFoundError(error)
          ? 'admin.cms.emeritus.pageUnavailable'
          : 'admin.cms.emeritus.saveError',
        detail: isCmsPageNotFoundError(error) ? undefined : getErrorMessage(error),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            {isEditing
              ? t('admin.cms.emeritus.editTitle')
              : t('admin.cms.emeritus.addTitle')}
          </CardTitle>
          <CardDescription>{t('admin.cms.emeritus.formDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <EmeritusFacultyProfileEditor
              profileId="emeritus-profile"
              profile={profile}
              onChange={setProfile}
              onSelectImage={() => setAssetPickerOpen(true)}
              onRemoveImage={handleRemoveImage}
            />

            {feedback && (
              <p className="rounded-md border bg-muted/30 px-3 py-2 text-sm" role="alert">
                {t(feedback.translationKey)}{feedback.detail ? ` ${feedback.detail}` : ''}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={onBack} disabled={saving}>
                {t('admin.action.cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t('admin.cms.action.saving') : t('admin.cms.action.save')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <CmsAssetPickerDialog
        open={assetPickerOpen}
        title={t('admin.cms.faculty.imagePickerTitle')}
        description={t('admin.cms.faculty.imagePickerDescription')}
        browserAriaLabel={t('admin.cms.faculty.imagePickerRegion')}
        assetKind="image"
        onOpenChange={setAssetPickerOpen}
        onSelectAsset={handleSelectImage}
      />
    </>
  );
}
