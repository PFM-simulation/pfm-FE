'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { CmsImage } from '@/components/cms/CmsImage';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  collectAllCmsRecords,
  deleteCmsRecord,
  getOptionalCmsPageContent,
  isCmsPageNotFoundError,
  listCmsPages,
  updateCmsPageContent,
} from '@/lib/api/cms';
import { EditMemberPage } from '@/components/pages/cms/EditMemberPage';
import { EditAlumniPage } from '@/components/pages/cms/EditAlumniPage';
import {
  EditEmeritusProfessorPage,
  type EmeritusPageContent,
} from '@/components/pages/cms/EditEmeritusProfessorPage';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Badge } from '@/components/ui/badge';
import { EditPageContentForm } from '@/components/pages/cms/EditPageContentForm';
import { EditHomePageForm } from '@/components/pages/cms/EditHomePageForm';
import { EditIntroductionPageForm } from '@/components/pages/cms/EditIntroductionPageForm';
import { EditPopupPage } from '@/components/pages/cms/EditPopupPage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { getCmsMediaUrl, getErrorMessage, isCmsRecord } from '@/lib/cmsUtils';

type ContentView = 'members' | 'emeritus' | 'alumni' | 'pages' | 'popups';
type EditView =
  | { type: null }
  | { type: 'page'; key: string }
  | { type: 'member' | 'alumni' | 'popup'; id?: number }
  | { type: 'emeritus'; index?: number };

interface ManagedMember {
  id: number;
  name: string;
  position?: string | null;
}

interface ManagedAlumni {
  id: number;
  name: string;
  degree?: string | null;
}

interface ManagedPage {
  page_key: string;
  title?: string | null;
}

interface ManagedPopup {
  id: number;
  title: string;
  is_active: boolean;
}

interface AdminPage2Props {
  embedded?: boolean;
}

interface CmsActionFeedback {
  translationKey: string;
  detail?: string;
  isError?: boolean;
}

export function AdminPage2({
  embedded = false,
}: AdminPage2Props) {
  const { t } = useLanguage();
  const [contentView, setContentView] = useState<ContentView>('members');
  const [editView, setEditView] = useState<EditView>({ type: null });

  const [members, setMembers] = useState<ManagedMember[]>([]);
  const [emeritusContent, setEmeritusContent] = useState<EmeritusPageContent | null>(null);
  const [emeritusSaving, setEmeritusSaving] = useState(false);
  const [alumni, setAlumni] = useState<ManagedAlumni[]>([]);
  const [pages, setPages] = useState<ManagedPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<CmsActionFeedback | null>(null);
  const [popups, setPopups] = useState<ManagedPopup[]>([]);

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const data = await collectAllCmsRecords<ManagedMember & { display_order?: number }>('members');
      setMembers(data.sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99)));
    } catch (error) {
      console.error('Failed to load CMS members', error);
      setMembers([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAlumni = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const data = await collectAllCmsRecords<ManagedAlumni>('alumni');
      setAlumni(data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    } catch (error) {
      console.error('Failed to load CMS alumni', error);
      setAlumni([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchEmeritus = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const content = await getOptionalCmsPageContent<EmeritusPageContent>('emeritus');
      setEmeritusContent(content ?? { profiles: [] });
    } catch (error) {
      console.error('Failed to load CMS emeritus profiles', error);
      setEmeritusContent(null);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  
  const fetchPages = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const data = await listCmsPages();
      const mappedPages = data.reduce<ManagedPage[]>((acc, page) => {
        if (page.pageKey === 'emeritus') return acc;

        acc.push({
          page_key: page.pageKey,
          title: isCmsRecord(page.content) && typeof page.content.title === 'string'
            ? page.content.title
            : null,
        });

        return acc;
      }, []);
      setPages(mappedPages);
    } catch (error) {
      console.error('Failed to load CMS pages', error);
      setPages([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPopups = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const data = await collectAllCmsRecords<ManagedPopup>('popups');
      setPopups(data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    } catch (error) {
      console.error('Failed to load CMS popups', error);
      setPopups([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setActionFeedback(null);
    if (contentView === 'members') fetchMembers();
    if (contentView === 'emeritus') fetchEmeritus();
    if (contentView === 'alumni') fetchAlumni();
    if (contentView === 'pages') fetchPages();
    if (contentView === 'popups') fetchPopups();
  }, [contentView, fetchMembers, fetchEmeritus, fetchAlumni, fetchPages, fetchPopups]);

  const handleDeleteMember = async (id: number) => {
    if (!window.confirm(t('admin.cms.members.deleteConfirm'))) return;

    try {
      await deleteCmsRecord('members', id);
      setActionFeedback({ translationKey: 'admin.cms.members.deleteSuccess' });
      await fetchMembers();
    } catch (error: unknown) {
      setActionFeedback({
        translationKey: 'admin.cms.content.deleteError',
        detail: getErrorMessage(error),
        isError: true,
      });
    }
  };

  const saveEmeritusProfiles = async (
    profiles: NonNullable<EmeritusPageContent['profiles']>,
    successTranslationKey: string,
  ) => {
    if (!emeritusContent) return false;

    setEmeritusSaving(true);
    setActionFeedback(null);
    try {
      const nextContent: EmeritusPageContent = {
        ...emeritusContent,
        profiles,
      };
      const savedPage = await updateCmsPageContent<EmeritusPageContent>(
        'emeritus',
        nextContent,
      );
      setEmeritusContent(savedPage.content ?? nextContent);
      setActionFeedback({ translationKey: successTranslationKey });
      return true;
    } catch (error: unknown) {
      setActionFeedback({
        translationKey: isCmsPageNotFoundError(error)
          ? 'admin.cms.emeritus.pageUnavailable'
          : 'admin.cms.emeritus.saveError',
        detail: isCmsPageNotFoundError(error) ? undefined : getErrorMessage(error),
        isError: true,
      });
      return false;
    } finally {
      setEmeritusSaving(false);
    }
  };

  const handleDeleteEmeritus = async (index: number) => {
    if (!window.confirm(t('admin.cms.emeritus.deleteConfirm'))) return;

    const profiles = Array.isArray(emeritusContent?.profiles)
      ? emeritusContent.profiles
      : [];
    await saveEmeritusProfiles(
      profiles.filter((_, profileIndex) => profileIndex !== index),
      'admin.cms.emeritus.deleteSuccess',
    );
  };

  const handleMoveEmeritus = async (index: number, offset: -1 | 1) => {
    const profiles = Array.isArray(emeritusContent?.profiles)
      ? [...emeritusContent.profiles]
      : [];
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= profiles.length) return;

    [profiles[index], profiles[targetIndex]] = [profiles[targetIndex], profiles[index]];
    await saveEmeritusProfiles(profiles, 'admin.cms.emeritus.orderSaveSuccess');
  };

  const handleDeleteAlumni = async (id: number) => {
    if (!window.confirm(t('admin.cms.alumni.deleteConfirm'))) return;

    try {
      await deleteCmsRecord('alumni', id);
      setActionFeedback({ translationKey: 'admin.cms.alumni.deleteSuccess' });
      await fetchAlumni();
    } catch (error: unknown) {
      setActionFeedback({
        translationKey: 'admin.cms.content.deleteError',
        detail: getErrorMessage(error),
        isError: true,
      });
    }
  };

  const handleDeletePopup = async (id: number) => {
    if (!window.confirm(t('admin.cms.popups.deleteConfirm'))) return;

    try {
      await deleteCmsRecord('popups', id);
      setActionFeedback({ translationKey: 'admin.cms.popups.deleteSuccess' });
      await fetchPopups();
    } catch (error: unknown) {
      setActionFeedback({
        translationKey: 'admin.cms.content.deleteError',
        detail: getErrorMessage(error),
        isError: true,
      });
    }
  };

  const handleBackToList = () => {
    setEditView({ type: null });
    if (contentView === 'members') fetchMembers();
    if (contentView === 'emeritus') fetchEmeritus();
    if (contentView === 'alumni') fetchAlumni();
    if (contentView === 'pages') fetchPages();
    if (contentView === 'popups') fetchPopups();
  };

  const pageClassName = embedded
    ? 'mx-auto max-w-4xl'
    : 'max-w-4xl mx-auto px-4 py-8';
  const listPageClassName = `${pageClassName} space-y-4`;

  const getPageLabel = (page: ManagedPage) => {
    if (page.page_key === 'home') return t('admin.cms.pages.home');
    if (page.page_key === 'introduction') return t('admin.cms.pages.introduction');
    if (page.page_key === 'professor') return t('admin.cms.pages.professor');
    if (page.page_key === 'emeritus') return t('admin.cms.pages.emeritus');
    return page.title || page.page_key;
  };

  const getMemberPositionLabel = (position?: string | null) => {
    if (position === 'Research Professor') return t('admin.cms.member.positionResearchProfessor');
    if (position === 'Postdoctoral Researcher') return t('admin.cms.member.positionPostdoc');
    if (position === 'Researcher') return t('admin.cms.member.positionResearcher');
    if (position === 'Ph.D. Student') return t('admin.cms.member.positionPhd');
    if (position === 'M.S. Student') return t('admin.cms.member.positionMs');
    if (position === 'Undergraduate Student') return t('admin.cms.member.positionUndergraduate');
    return position ?? '';
  };

  const getAlumniDegreeLabel = (degree?: string | null) => {
    if (degree === 'Research Professor') return t('admin.cms.alumni.degreeResearchProfessor');
    if (degree === 'Ph.D.') return t('admin.cms.alumni.degreePhd');
    if (degree === 'M.S.') return t('admin.cms.alumni.degreeMs');
    return degree ?? '';
  };

  const emeritusProfiles = Array.isArray(emeritusContent?.profiles)
    ? emeritusContent.profiles
    : [];

  if (editView.type === 'page' && editView.key === 'home') {
    return (
      <div className={pageClassName}>
        <EditHomePageForm onBack={handleBackToList} />
      </div>
    );
  }

  if (editView.type === 'page' && editView.key === 'introduction') {
    return (
      <div className={pageClassName}>
        <EditIntroductionPageForm onBack={handleBackToList} />
      </div>
    );
  }
  
  if (editView.type === 'page') {
    return (
      <div className={pageClassName}>
         <EditPageContentForm pageKey={editView.key as string} onBack={handleBackToList} />
      </div>
    );
  }

  if (editView.type === 'member') {
    return (
      <div className={pageClassName}>
         <EditMemberPage memberId={editView.id} onBack={handleBackToList} />
      </div>
    );
  }

  if (editView.type === 'alumni') {
    return (
      <div className={pageClassName}>
         <EditAlumniPage alumniId={editView.id} onBack={handleBackToList} />
      </div>
    );
  }

  if (editView.type === 'emeritus' && emeritusContent) {
    return (
      <div className={pageClassName}>
        <EditEmeritusProfessorPage
          pageContent={emeritusContent}
          profileIndex={editView.index}
          onBack={handleBackToList}
          onSaved={(nextContent) => {
            setEmeritusContent(nextContent);
            setEditView({ type: null });
            setActionFeedback({ translationKey: 'admin.cms.emeritus.saveSuccess' });
          }}
        />
      </div>
    );
  }

  if (editView.type === 'popup') {
    return (
      <div className={pageClassName}>
         <EditPopupPage popupId={editView.id} onBack={handleBackToList} />
      </div>
    );
  }

  return (
    <div className={listPageClassName}>
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>{t('admin.cms.content.title')}</CardTitle>
              <CardDescription>{t('admin.cms.content.description')}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ToggleGroup type="single" value={contentView} onValueChange={(v) => {
            if (
              v === 'members'
              || v === 'emeritus'
              || v === 'alumni'
              || v === 'pages'
              || v === 'popups'
            ) {
              setContentView(v);
            }
          }} className="mb-6 flex flex-wrap justify-start">
            <ToggleGroupItem value="members">{t('admin.cms.tabs.members')}</ToggleGroupItem>
            <ToggleGroupItem value="emeritus">{t('admin.cms.tabs.emeritus')}</ToggleGroupItem>
            <ToggleGroupItem value="alumni">{t('admin.cms.tabs.alumni')}</ToggleGroupItem>
            <ToggleGroupItem value="pages">{t('admin.cms.tabs.pages')}</ToggleGroupItem>
            <ToggleGroupItem value="popups">{t('admin.cms.tabs.popups')}</ToggleGroupItem>
          </ToggleGroup>

          {actionFeedback && (
            <p
              className="mb-4 rounded-md border bg-muted/30 px-3 py-2 text-sm"
              role={actionFeedback.isError ? 'alert' : 'status'}
            >
              {t(actionFeedback.translationKey)}{actionFeedback.detail ? ` ${actionFeedback.detail}` : ''}
            </p>
          )}

          {contentView === 'members' && (
             <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">{t('admin.cms.members.management')}</h3>
                <Button onClick={() => setEditView({ type: 'member' })}>{t('admin.cms.members.add')}</Button>
              </div>
              <div className="space-y-2">
                {loading ? (
                  <p>{t('admin.cms.members.loading')}</p>
                ) : loadFailed ? (
                  <p role="alert">{t('admin.cms.content.loadError')}</p>
                ) : members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('admin.cms.members.empty')}</p>
                ) : members.map(member => (
                  <div key={member.id} className="flex items-center justify-between p-2 border rounded-md">
                    <div><p className="font-semibold">{member.name} {member.position && <span className="text-sm text-muted-foreground">({getMemberPositionLabel(member.position)})</span>}</p></div>
                    <div className="space-x-2"><Button variant="outline" size="sm" onClick={() => setEditView({ type: 'member', id: member.id })}>{t('admin.cms.action.edit')}</Button><Button variant="destructive" size="sm" onClick={() => handleDeleteMember(member.id)}>{t('admin.cms.action.delete')}</Button></div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {contentView === 'emeritus' && (
            <div>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="text-xl font-bold">{t('admin.cms.emeritus.management')}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t('admin.cms.emeritus.description')}</p>
                </div>
                <Button
                  className="shrink-0"
                  onClick={() => setEditView({ type: 'emeritus' })}
                  disabled={loading || loadFailed || emeritusSaving || !emeritusContent}
                >
                  {t('admin.cms.emeritus.add')}
                </Button>
              </div>
              <div className="space-y-3">
                {loading ? (
                  <p>{t('admin.cms.emeritus.loading')}</p>
                ) : loadFailed ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <p role="alert">{t('admin.cms.content.loadError')}</p>
                    <Button type="button" variant="outline" size="sm" onClick={fetchEmeritus}>
                      {t('admin.cms.action.retry')}
                    </Button>
                  </div>
                ) : emeritusProfiles.length === 0 ? (
                  <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                    {t('admin.cms.emeritus.empty')}
                  </p>
                ) : emeritusProfiles.map((profile, index) => {
                  const imageUrl = getCmsMediaUrl(
                    profile,
                    'profile_image_url',
                    'profile_image_asset_id',
                  );

                  return (
                    <div
                      key={`emeritus-${index}`}
                      className={`grid grid-cols-1 gap-4 rounded-md border p-3 md:items-center ${
                        imageUrl
                          ? 'md:grid-cols-[auto_minmax(0,1fr)_auto]'
                          : 'md:grid-cols-[minmax(0,1fr)_auto]'
                      }`}
                    >
                      {imageUrl && (
                        <CmsImage
                          src={imageUrl}
                          alt={`${profile.name ?? ''} ${t('admin.cms.emeritus.listImageAlt')}`.trim()}
                          className="h-20 w-20 rounded-md border object-cover"
                          width={80}
                          height={80}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="break-words font-semibold">
                          {profile.name || t('admin.cms.emeritus.unnamedProfile')}
                        </p>
                        {profile.title && (
                          <p className="break-words text-sm text-muted-foreground">{profile.title}</p>
                        )}
                        {profile.department && (
                          <p className="break-words text-sm text-muted-foreground">{profile.department}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 md:justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleMoveEmeritus(index, -1)}
                          disabled={emeritusSaving || index === 0}
                        >
                          {t('admin.cms.faculty.moveUp')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleMoveEmeritus(index, 1)}
                          disabled={emeritusSaving || index === emeritusProfiles.length - 1}
                        >
                          {t('admin.cms.faculty.moveDown')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditView({ type: 'emeritus', index })}
                          disabled={emeritusSaving}
                        >
                          {t('admin.cms.action.edit')}
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDeleteEmeritus(index)}
                          disabled={emeritusSaving}
                        >
                          {t('admin.cms.action.delete')}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {contentView === 'alumni' && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">{t('admin.cms.alumni.management')}</h3>
                <Button onClick={() => setEditView({ type: 'alumni' })}>{t('admin.cms.alumni.add')}</Button>
              </div>
              <div className="space-y-2">
                {loading ? (
                  <p>{t('admin.cms.alumni.loading')}</p>
                ) : loadFailed ? (
                  <p role="alert">{t('admin.cms.content.loadError')}</p>
                ) : alumni.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('admin.cms.alumni.empty')}</p>
                ) : alumni.map(alum => (
                  <div key={alum.id} className="flex items-center justify-between p-2 border rounded-md">
                    <div><p className="font-semibold">{alum.name} {alum.degree && <span className="text-sm text-muted-foreground">({getAlumniDegreeLabel(alum.degree)})</span>}</p></div>
                    <div className="space-x-2"><Button variant="outline" size="sm" onClick={() => setEditView({ type: 'alumni', id: alum.id })}>{t('admin.cms.action.edit')}</Button><Button variant="destructive" size="sm" onClick={() => handleDeleteAlumni(alum.id)}>{t('admin.cms.action.delete')}</Button></div>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {contentView === 'pages' && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">{t('admin.cms.pages.management')}</h3>
              </div>
              <div className="space-y-2">
                {loading ? (
                  <p>{t('admin.cms.pages.loading')}</p>
                ) : loadFailed ? (
                  <p role="alert">{t('admin.cms.content.loadError')}</p>
                ) : pages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('admin.cms.pages.empty')}</p>
                ) : pages.map(page => (
                  <div key={page.page_key} className="flex items-center justify-between p-2 border rounded-md">
                    <p className="font-semibold">{getPageLabel(page)}</p>
                    <Button variant="outline" size="sm" onClick={() => setEditView({ type: 'page', key: page.page_key })}>{t('admin.cms.action.edit')}</Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {contentView === 'popups' && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">{t('admin.cms.popups.management')}</h3>
                <Button onClick={() => setEditView({ type: 'popup' })}>{t('admin.cms.popups.add')}</Button>
              </div>
              <div className="space-y-2">
                {loading ? (
                  <p>{t('admin.cms.popups.loading')}</p>
                ) : loadFailed ? (
                  <p role="alert">{t('admin.cms.content.loadError')}</p>
                ) : popups.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('admin.cms.popups.empty')}</p>
                ) : popups.map(popup => (
                  <div
                    key={popup.id}
                    className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-start">
                        <span className="block max-w-full whitespace-normal break-words text-sm font-semibold leading-6 sm:max-w-[28rem] sm:text-base">
                          {popup.title}
                        </span>
                        <Badge variant={popup.is_active ? 'default' : 'outline'} className="shrink-0 sm:mt-1">
                          {popup.is_active ? t('admin.cms.popups.active') : t('admin.cms.popups.inactive')}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2 sm:justify-end">
                      <Button variant="outline" size="sm" onClick={() => setEditView({ type: 'popup', id: popup.id })}>{t('admin.cms.action.edit')}</Button>
                      <Button variant="destructive" size="sm" onClick={() => handleDeletePopup(popup.id)}>{t('admin.cms.action.delete')}</Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
