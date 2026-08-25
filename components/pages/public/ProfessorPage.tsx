'use client';

import {
  ProfessorProfile,
  type FacultyProfileContent,
} from '@/components/pages/public/ProfessorProfile';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useCmsPageContentQuery } from '@/hooks/useCmsQueries';

export function ProfessorPage() {
  const { t } = useLanguage();
  const profileQuery = useCmsPageContentQuery<FacultyProfileContent>('professor');
  const profile = profileQuery.data ?? null;

  if (profileQuery.isLoading) {
    return <p className="p-20 text-center text-muted-foreground">{t('people.profile.loading')}</p>;
  }

  if (profileQuery.isError || !profile) {
    return <p className="p-20 text-center text-destructive">{t('people.profile.loadError')}</p>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <ProfessorProfile profile={profile} />
    </div>
  );
}
