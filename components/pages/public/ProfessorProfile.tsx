'use client';

import { Mail, MapPin, Phone } from 'lucide-react';

import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { Badge } from '@/components/ui/badge';
import { getCmsMediaUrl } from '@/lib/cmsUtils';

export interface FacultyTimelineItem {
  period: string;
  description: string;
}

export interface FacultyProfileContent {
  name: string;
  title?: string;
  department?: string;
  profile_image_url?: string | null;
  profile_image_asset_id?: number | string | null;
  contact?: {
    phone?: string;
    email?: string;
    office?: string;
  };
  research_interests?: string[];
  education?: FacultyTimelineItem[];
  experience?: FacultyTimelineItem[];
  awards_and_honors?: FacultyTimelineItem[];
}

interface ProfessorProfileProps {
  profile: FacultyProfileContent;
  nameHeadingLevel?: 'h1' | 'h2';
}

function ProfileSection({
  title,
  items,
  headingLevel,
}: {
  title: string;
  items: FacultyTimelineItem[];
  headingLevel: 'h2' | 'h3';
}) {
  const Heading = headingLevel;

  return (
    <section>
      <Heading className="mb-6 border-b-2 border-primary/20 pb-2 text-3xl font-bold text-primary">
        {title}
      </Heading>
      <div className="space-y-4">
        {items.map((item, index) => (
          <div key={`${item.period}-${index}`} className="grid grid-cols-1 gap-x-4 md:grid-cols-4">
            <p className="text-sm text-muted-foreground md:col-span-1 md:text-right">{item.period}</p>
            <p className="md:col-span-3">{item.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ProfessorProfile({
  profile,
  nameHeadingLevel = 'h1',
}: ProfessorProfileProps) {
  const { t } = useLanguage();
  const NameHeading = nameHeadingLevel;
  const sectionHeadingLevel: 'h2' | 'h3' = nameHeadingLevel === 'h1' ? 'h2' : 'h3';
  const ResearchHeading = sectionHeadingLevel;
  const profileImageUrl = getCmsMediaUrl(profile, 'profile_image_url', 'profile_image_asset_id');
  const hasContact = Boolean(
    profile.contact?.phone || profile.contact?.email || profile.contact?.office,
  );

  return (
    <div className="space-y-16">
      <ScrollAnimation>
        <section className="flex flex-col items-start gap-12 md:flex-row md:gap-16">
          <CmsImage
            src={profileImageUrl}
            alt={profile.name}
            className="aspect-[3/4] h-auto w-full max-w-96 flex-shrink-0 rounded-lg border border-border object-cover shadow-md"
            width={384}
            sizes="(min-width: 640px) 384px, calc(100vw - 48px)"
            height={512}
          />
          <div className="w-full flex-1 space-y-4">
            <NameHeading className="pt-2 text-4xl font-bold text-gray-800 dark:text-white">
              {profile.name}
            </NameHeading>
            {profile.title && <p className="text-xl font-medium text-primary">{profile.title}</p>}
            {profile.department && <p className="text-muted-foreground">{profile.department}</p>}
            {hasContact && (
              <div className="space-y-3 border-t pt-4 text-sm">
                {profile.contact?.phone && (
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Phone className="h-4 w-4 text-primary" />
                    <span>{profile.contact.phone}</span>
                  </div>
                )}
                {profile.contact?.email && (
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Mail className="h-4 w-4 text-primary" />
                    <span>{profile.contact.email}</span>
                  </div>
                )}
                {profile.contact?.office && (
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <MapPin className="h-4 w-4 text-primary" />
                    <span>{profile.contact.office}</span>
                  </div>
                )}
              </div>
            )}
            {(profile.research_interests || []).length > 0 && (
              <div className="pt-2">
                <ResearchHeading className="mb-2 font-semibold">{t('people.profile.researchInterests')}</ResearchHeading>
                <div className="flex flex-wrap gap-2">
                  {(profile.research_interests || []).map((interest, index) => (
                    <Badge key={`${interest}-${index}`} variant="secondary">{interest}</Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </ScrollAnimation>

      {(profile.education || []).length > 0 && (
        <ScrollAnimation delay={100}>
          <ProfileSection
            title={t('people.profile.education')}
            items={profile.education || []}
            headingLevel={sectionHeadingLevel}
          />
        </ScrollAnimation>
      )}
      {(profile.experience || []).length > 0 && (
        <ScrollAnimation delay={200}>
          <ProfileSection
            title={t('people.profile.experience')}
            items={profile.experience || []}
            headingLevel={sectionHeadingLevel}
          />
        </ScrollAnimation>
      )}
      {(profile.awards_and_honors || []).length > 0 && (
        <ScrollAnimation delay={300}>
          <ProfileSection
            title={t('people.profile.awardsAndHonors')}
            items={profile.awards_and_honors || []}
            headingLevel={sectionHeadingLevel}
          />
        </ScrollAnimation>
      )}
    </div>
  );
}
