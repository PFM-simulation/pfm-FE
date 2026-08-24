'use client';

import { useEffect, useState } from 'react';
import { Calendar, GraduationCap, Mail } from 'lucide-react';

import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { MemberDetailModal } from '@/components/public-site/MemberDetailModal';
import {
  getMemberPositionLabel,
  MEMBER_GROUPS,
} from '@/components/public-site/peopleCategories';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { collectAllCmsRecords } from '@/lib/api/cms';
import { getCmsMediaUrl } from '@/lib/cmsUtils';
import type { Member } from '@/types';

function getPositionColor(position: string): string {
  if (position === 'Research Professor') {
    return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-300';
  }
  if (position === 'Postdoctoral Researcher') {
    return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300';
  }
  if (position === 'Researcher') {
    return 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900 dark:text-cyan-300';
  }
  if (position === 'Ph.D. Student') {
    return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300';
  }
  if (position === 'M.S. Student') {
    return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
  }
  return 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300';
}

export function MembersPage() {
  const { language, t } = useLanguage();
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchMembers = async () => {
      setLoading(true);
      setHasError(false);

      try {
        const data = await collectAllCmsRecords<Member>('members');
        if (active) {
          setMembers([...data].sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99)));
        }
      } catch (error) {
        console.error('Failed to load CMS members', error);
        if (active) {
          setMembers([]);
          setHasError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchMembers();
    return () => {
      active = false;
    };
  }, []);

  const renderResearchFocus = (focus: string) => {
    const topics = focus.split(' / ').map((topic) => topic.trim()).filter(Boolean);
    if (topics.length <= 2) return focus;

    return (
      <span>
        {topics.slice(0, 2).join(' / ')}
        <span className="ml-1 text-xs font-bold text-primary">
          +{topics.length - 2}{language === 'ko' ? t('members.more') : ` ${t('members.more')}`}
        </span>
      </span>
    );
  };

  const memberGroups = MEMBER_GROUPS.map((group) => ({
    ...group,
    members: members.filter((member) => member.position === group.position),
  }));
  const hasVisibleMembers = memberGroups.some((group) => group.members.length > 0);
  const displayedGroups = activeFilter
    ? memberGroups.filter((group) => group.position === activeFilter)
    : memberGroups;

  if (loading) {
    return <p className="p-12 text-center text-muted-foreground">{t('members.loading')}</p>;
  }

  if (hasError) {
    return <p className="p-12 text-center text-destructive">{t('members.loadError')}</p>;
  }

  return (
    <>
      <div className="mx-auto max-w-[1400px] space-y-12 px-4 py-8 sm:px-8 lg:px-16">
        <ScrollAnimation>
          <div className="space-y-4 text-center">
            <h1 className="text-3xl font-bold text-primary sm:text-4xl">{t('members.header.title')}</h1>
            <p className="text-lg text-muted-foreground sm:text-xl">{t('members.header.desc')}</p>
          </div>
        </ScrollAnimation>

        <ScrollAnimation delay={100}>
          <div className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 xl:grid-cols-6">
            {memberGroups.map((group) => group.members.length > 0 && (
              <button
                key={group.position}
                type="button"
                aria-pressed={activeFilter === group.position}
                className="min-h-11 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                onClick={() => setActiveFilter(activeFilter === group.position ? null : group.position)}
              >
                <Card className={`h-full text-center elegant-shadow transition-all duration-300 motion-reduce:transition-none ${activeFilter === group.position ? 'ring-2 ring-primary' : 'hover:bg-muted/50'}`}>
                  <CardContent className="pt-4 sm:pt-6">
                    <div className="mb-1 text-2xl font-bold text-primary sm:mb-2 sm:text-3xl">
                      {group.members.length}
                    </div>
                    <p className="text-xs text-muted-foreground sm:text-sm">{t(group.groupLabelKey)}</p>
                  </CardContent>
                </Card>
              </button>
            ))}
          </div>
        </ScrollAnimation>

        {displayedGroups.map((group) => group.members.length > 0 && (
          <ScrollAnimation key={group.position} delay={200}>
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-primary sm:text-2xl">{t(group.groupLabelKey)}</h2>
              <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
                {group.members.map((member) => {
                  const detailsLabel = language === 'ko'
                    ? `${member.name} ${t('members.openDetails')}`
                    : `${t('members.openDetails')} ${member.name}`;

                  return (
                    <button
                      key={member.id}
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={detailsLabel}
                      className="rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      onClick={() => setSelectedMember(member)}
                    >
                      <Card className="h-full elegant-shadow smooth-transition hover:shadow-lg motion-reduce:transition-none">
                        <CardContent className="p-4">
                          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:gap-6 sm:text-left">
                            <CmsImage
                              src={getCmsMediaUrl(member, 'image_url', 'image_asset_id')}
                              alt={member.name}
                              className="h-40 w-32 flex-shrink-0 rounded-md border object-cover sm:h-48 sm:w-36"
                              width={144}
                              height={192}
                            />
                            <div className="flex h-full w-full flex-col justify-between">
                              <div>
                                <Badge className={`${getPositionColor(member.position)} mb-2`}>
                                  {getMemberPositionLabel(member.position, t)}
                                </Badge>
                                <CardTitle>{member.name}</CardTitle>
                                <div className="mt-1 flex items-center justify-center gap-1 text-sm text-muted-foreground sm:justify-start">
                                  <Calendar className="h-4 w-4" />
                                  {member.year}
                                </div>
                              </div>

                              <div className="mt-3">
                                <h3 className="mb-1 flex items-center justify-center gap-2 text-sm font-medium text-primary sm:justify-start">
                                  <GraduationCap className="h-4 w-4" />
                                  {t('members.research')}
                                </h3>
                                <p className="text-sm leading-snug text-muted-foreground">
                                  {renderResearchFocus(member.research_focus)}
                                </p>
                              </div>

                              <div className="mt-3 border-t pt-3">
                                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground sm:justify-start">
                                  <Mail className="h-4 w-4" />
                                  <span>{member.email}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </button>
                  );
                })}
              </div>
            </div>
          </ScrollAnimation>
        ))}

        {!hasVisibleMembers && (
          <div className="py-20 text-center text-muted-foreground">{t('members.empty')}</div>
        )}
      </div>

      <MemberDetailModal member={selectedMember} onClose={() => setSelectedMember(null)} />
    </>
  );
}
