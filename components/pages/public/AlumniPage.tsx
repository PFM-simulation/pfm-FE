'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Building2, Calendar } from 'lucide-react';

import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  ALUMNI_GROUPS,
  getAlumniCategoryLabel,
} from '@/components/public-site/peopleCategories';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { collectAllCmsRecords } from '@/lib/api/cms';
import { resolveCmsAssetContentUrl } from '@/lib/cmsUtils';
import type { Alumni } from '@/types';

function getDegreeColor(degree: string): string {
  if (degree.trim() === 'Research Professor') {
    return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-300';
  }
  if (degree.includes('Ph.D.')) {
    return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300';
  }
  if (degree.includes('M.S.')) {
    return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
  }
  return 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300';
}

function sortAlumni(a: Alumni, b: Alumni): number {
  const yearA = Number.parseInt(a.graduation_year || '0', 10);
  const yearB = Number.parseInt(b.graduation_year || '0', 10);
  if (yearB !== yearA) return yearB - yearA;
  return (a.name || '').localeCompare(b.name || '');
}

export function AlumniPage() {
  const { t } = useLanguage();
  const [alumni, setAlumni] = useState<Alumni[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchAlumni = async () => {
      setLoading(true);
      setHasError(false);

      try {
        const data = await collectAllCmsRecords<Alumni>('alumni');
        if (active) setAlumni(data);
      } catch (error) {
        console.error('Failed to load CMS alumni', error);
        if (active) {
          setAlumni([]);
          setHasError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchAlumni();
    return () => {
      active = false;
    };
  }, []);

  const alumniGroups = ALUMNI_GROUPS.map((group) => ({
    ...group,
    members: alumni.filter((person) => group.matches(person.degree)).sort(sortAlumni),
  }));
  const hasVisibleAlumni = alumniGroups.some((group) => group.members.length > 0);
  const displayedGroups = activeFilter
    ? alumniGroups.filter((group) => group.key === activeFilter)
    : alumniGroups;

  if (loading) {
    return <div className="py-20 text-center text-muted-foreground">{t('alumni.loading')}</div>;
  }

  if (hasError) {
    return <div className="py-20 text-center text-destructive">{t('alumni.loadError')}</div>;
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-12 px-4 py-12 sm:px-8 lg:px-16">
      <ScrollAnimation>
        <div className="space-y-4 text-center">
          <h1 className="text-3xl font-bold text-primary sm:text-4xl">{t('alumni.header.title')}</h1>
          <p className="mx-auto max-w-2xl text-lg text-muted-foreground sm:text-xl">
            {t('alumni.header.desc')}
          </p>
        </div>
      </ScrollAnimation>

      <ScrollAnimation delay={100}>
        <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
          {alumniGroups.map((group) => group.members.length > 0 && (
            <button
              key={group.key}
              type="button"
              aria-pressed={activeFilter === group.key}
              className="min-h-11 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={() => setActiveFilter(activeFilter === group.key ? null : group.key)}
            >
              <Card className={`h-full text-center elegant-shadow transition-all duration-300 motion-reduce:transition-none ${activeFilter === group.key ? 'bg-primary/5 ring-2 ring-primary' : 'hover:bg-muted/50'}`}>
                <CardContent className="pt-6">
                  <div className="mb-1 text-3xl font-bold text-primary">{group.members.length}</div>
                  <p className="text-sm font-medium text-muted-foreground">{t(group.categoryLabelKey)}</p>
                </CardContent>
              </Card>
            </button>
          ))}
        </div>
      </ScrollAnimation>

      {displayedGroups.map((group) => group.members.length > 0 && (
        <ScrollAnimation key={group.key} delay={200}>
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <h2 className="text-2xl font-bold text-primary">{t(group.groupLabelKey)}</h2>
              <div className="h-px flex-grow bg-muted" />
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {group.members.map((person) => {
                const profileImageUrl = resolveCmsAssetContentUrl(person.image_asset_ids?.[0]);

                return (
                  <Card key={person.id} className="flex flex-col border-muted/60 transition-all duration-300 hover:shadow-lg">
                    <CardHeader className="pb-3">
                      <div className="flex items-start gap-4">
                        <CmsImage
                          src={profileImageUrl}
                          alt={person.name}
                          className="h-32 w-24 shrink-0 rounded-md border object-cover"
                          width={96}
                          height={128}
                        />
                        <div className="min-w-0 space-y-2">
                          <CardTitle className="text-xl font-bold">{person.name}</CardTitle>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge className={getDegreeColor(person.degree)}>
                              {getAlumniCategoryLabel(person.degree, t)}
                            </Badge>
                            <span className="flex items-center rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                              <Calendar className="mr-1 h-3 w-3" />
                              {t('alumni.classOf')} {person.graduation_year}
                            </span>
                          </div>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="flex-grow space-y-4">
                      {person.current_position && (
                        <div className="flex items-start gap-2 rounded-lg border border-primary/10 bg-primary/5 p-3 text-sm text-foreground/90">
                          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                          <span className="font-semibold">{person.current_position}</span>
                        </div>
                      )}

                      {person.thesis && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            <BookOpen className="h-3 w-3" />
                            {t('alumni.thesis')}
                          </div>
                          <p className="line-clamp-3 text-sm italic leading-relaxed text-muted-foreground" title={person.thesis}>
                            &quot;{person.thesis}&quot;
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </ScrollAnimation>
      ))}

      {!hasVisibleAlumni && (
        <div className="py-20 text-center text-muted-foreground">{t('alumni.empty')}</div>
      )}
    </div>
  );
}
