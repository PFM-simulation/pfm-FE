'use client';

import { useEffect, useState } from 'react';

import { EmeritusProfessorProfile } from '@/components/pages/public/EmeritusProfessorProfile';
import type { FacultyProfileContent } from '@/components/pages/public/ProfessorProfile';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { getOptionalCmsPageContent } from '@/lib/api/cms';

interface EmeritusPageContent {
  profiles?: FacultyProfileContent[];
}

export function EmeritusPage() {
  const { t } = useLanguage();
  const [profiles, setProfiles] = useState<FacultyProfileContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchProfiles = async () => {
      setLoading(true);
      setHasError(false);

      try {
        const data = await getOptionalCmsPageContent<EmeritusPageContent>('emeritus');
        if (active) setProfiles(Array.isArray(data?.profiles) ? data.profiles : []);
      } catch (error) {
        console.error('Failed to load CMS emeritus profiles', error);
        if (active) {
          setProfiles([]);
          setHasError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchProfiles();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <p className="p-20 text-center text-muted-foreground">{t('emeritus.loading')}</p>;
  }

  if (hasError) {
    return <p className="p-20 text-center text-destructive">{t('emeritus.loadError')}</p>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:px-6 lg:px-8">
      <ScrollAnimation>
        <div className="space-y-4 text-center">
          <h1 className="text-3xl font-bold text-primary sm:text-4xl">{t('emeritus.header.title')}</h1>
          <p className="text-lg text-muted-foreground sm:text-xl">{t('emeritus.header.desc')}</p>
        </div>
      </ScrollAnimation>

      {profiles.length === 0 ? (
        <div className="py-20 text-center text-muted-foreground">{t('emeritus.empty')}</div>
      ) : (
        <div className="space-y-20">
          {profiles.map((profile, index) => (
            <article
              key={`${profile.name}-${index}`}
              className={index === 0 ? undefined : 'border-t border-border pt-20'}
            >
              <EmeritusProfessorProfile profile={profile} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
