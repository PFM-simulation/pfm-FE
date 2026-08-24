'use client';

import { useEffect, useState } from 'react';

import {
  ProfessorProfile,
  type FacultyProfileContent,
} from '@/components/pages/public/ProfessorProfile';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { getCmsPageContent } from '@/lib/api/cms';

export function ProfessorPage() {
  const { t } = useLanguage();
  const [profile, setProfile] = useState<FacultyProfileContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchProfile = async () => {
      setLoading(true);
      setHasError(false);

      try {
        const data = await getCmsPageContent<FacultyProfileContent>('professor');
        if (active) setProfile(data);
      } catch (error) {
        console.error('Failed to load CMS professor profile', error);
        if (active) {
          setProfile(null);
          setHasError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchProfile();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <p className="p-20 text-center text-muted-foreground">{t('people.profile.loading')}</p>;
  }

  if (hasError || !profile) {
    return <p className="p-20 text-center text-destructive">{t('people.profile.loadError')}</p>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <ProfessorProfile profile={profile} />
    </div>
  );
}
