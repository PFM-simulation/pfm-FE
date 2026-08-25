'use client';

import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { CmsImage } from '@/components/cms/CmsImage';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import {
  isCmsPageNotFoundError,
  updateCmsPageContent,
} from '@/lib/api/cms';
import { getCmsMediaUrl, getErrorMessage, isCmsRecord } from '@/lib/cmsUtils';
import {
  invalidateCmsPageFamily,
  useAllCmsRecordsQuery,
  useCmsPagesQuery,
  useOptionalCmsPageContentQuery,
} from '@/hooks/useCmsQueries';
import { useCmsRecordDelete } from '@/components/pages/admin/useCmsRecordDelete';

type ContentView = 'members' | 'emeritus' | 'alumni' | 'pages' | 'popups';
type EditView =
  | { type: 'list' }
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

interface QueryErrorStateProps {
  error: unknown;
  title: string;
  isFetching: boolean;
  onRetry: () => void;
}

function QueryErrorState({
  error,
  title,
  isFetching,
  onRetry,
}: QueryErrorStateProps) {
  return (
    <div className="mb-4 space-y-2">
      <ApiErrorNotice error={error} title={title} audience="admin" showDetails compact />
      <Button type="button" variant="outline" size="sm" disabled={isFetching} onClick={onRetry}>
        {isFetching ? 'Retrying...' : 'Retry'}
      </Button>
    </div>
  );
}

export function AdminPage2({
  embedded = false,
}: AdminPage2Props) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [contentView, setContentView] = useState<ContentView>('members');
  const [editView, setEditView] = useState<EditView>({ type: 'list' });
  const [emeritusSaving, setEmeritusSaving] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<CmsActionFeedback | null>(null);
  const { canDeleteRecord, deleteRecord, deleteStates } = useCmsRecordDelete();
  const listIsVisible = editView.type === 'list';
  const membersQuery = useAllCmsRecordsQuery<ManagedMember & { display_order?: number }>(
    'members', {}, listIsVisible && contentView === 'members',
  );
  const alumniQuery = useAllCmsRecordsQuery<ManagedAlumni>(
    'alumni', {}, listIsVisible && contentView === 'alumni',
  );
  const emeritusQuery = useOptionalCmsPageContentQuery<EmeritusPageContent>(
    'emeritus', listIsVisible && contentView === 'emeritus',
  );
  const pagesQuery = useCmsPagesQuery(listIsVisible && contentView === 'pages');
  const popupsQuery = useAllCmsRecordsQuery<ManagedPopup>(
    'popups', {}, listIsVisible && contentView === 'popups',
  );
  const members = useMemo(() => [...(membersQuery.data ?? [])]
    .sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99)), [membersQuery.data]);
  const alumni = useMemo(() => [...(alumniQuery.data ?? [])]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()), [alumniQuery.data]);
  const pages = useMemo(() => (pagesQuery.data ?? []).reduce<ManagedPage[]>((items, page) => {
    if (page.pageKey === 'emeritus') return items;
    items.push({
      page_key: page.pageKey,
      title: isCmsRecord(page.content) && typeof page.content.title === 'string'
        ? page.content.title
        : null,
    });
    return items;
  }, []), [pagesQuery.data]);
  const popups = useMemo(() => [...(popupsQuery.data ?? [])]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()), [popupsQuery.data]);

  const membersHaveSnapshot = membersQuery.data !== undefined;
  const alumniHaveSnapshot = alumniQuery.data !== undefined;
  const pagesHaveSnapshot = pagesQuery.data !== undefined;
  const popupsHaveSnapshot = popupsQuery.data !== undefined;
  const emeritusContent = emeritusQuery.data ?? { profiles: [] };
  const emeritusProfiles = Array.isArray(emeritusContent.profiles)
    ? emeritusContent.profiles
    : [];

  const handleDeleteMember = async (id: number) => {
    if (!canDeleteRecord('members')) return;
    if (!window.confirm(t('admin.cms.members.deleteConfirm'))) return;
    await deleteRecord('members', id);
  };

  const saveEmeritusProfiles = async (
    profiles: NonNullable<EmeritusPageContent['profiles']>,
    successTranslationKey: string,
  ) => {
    setEmeritusSaving(true);
    setActionFeedback(null);
    try {
      const nextContent: EmeritusPageContent = {
        ...emeritusContent,
        profiles,
      };
      const savedPage = await updateCmsPageContent<EmeritusPageContent>('emeritus', nextContent);
      const savedContent = savedPage.content ?? nextContent;
      await invalidateCmsPageFamily(queryClient, 'emeritus', savedContent);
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
    await saveEmeritusProfiles(
      emeritusProfiles.filter((_, profileIndex) => profileIndex !== index),
      'admin.cms.emeritus.deleteSuccess',
    );
  };

  const handleMoveEmeritus = async (index: number, offset: -1 | 1) => {
    const profiles = [...emeritusProfiles];
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= profiles.length) return;

    [profiles[index], profiles[targetIndex]] = [profiles[targetIndex], profiles[index]];
    await saveEmeritusProfiles(profiles, 'admin.cms.emeritus.orderSaveSuccess');
  };

  const handleDeleteAlumni = async (id: number) => {
    if (!canDeleteRecord('alumni')) return;
    if (!window.confirm(t('admin.cms.alumni.deleteConfirm'))) return;
    await deleteRecord('alumni', id);
  };

  const handleDeletePopup = async (id: number) => {
    if (!canDeleteRecord('popups')) return;
    if (!window.confirm(t('admin.cms.popups.deleteConfirm'))) return;
    await deleteRecord('popups', id);
  };

  const handleBackToList = () => {
    setEditView({ type: 'list' });
  };

  const pageClassName = embedded
    ? 'mx-auto max-w-4xl'
    : 'max-w-4xl mx-auto px-4 py-8';
  const listPageClassName = `${pageClassName} space-y-4`;

  const getPageLabel = (page: ManagedPage) => {
    if (page.page_key === 'home') return t('admin.cms.pages.home');
    if (page.page_key === 'introduction') return t('admin.cms.pages.introduction');
    if (page.page_key === 'professor') return t('admin.cms.pages.professor');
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

  if (editView.type === 'emeritus' && emeritusQuery.isSuccess) {
    return (
      <div className={pageClassName}>
        <EditEmeritusProfessorPage
          pageContent={emeritusContent}
          profileIndex={editView.index}
          onBack={handleBackToList}
          onSaved={(nextContent) => {
            void invalidateCmsPageFamily(queryClient, 'emeritus', nextContent);
            setEditView({ type: 'list' });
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
              setActionFeedback(null);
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
                <Button
                  disabled={!membersHaveSnapshot || deleteStates.members.pendingId !== null}
                  onClick={() => setEditView({ type: 'member' })}
                >
                  {t('admin.cms.members.add')}
                </Button>
              </div>
              {membersQuery.isError && (
                <QueryErrorState
                  error={membersQuery.error}
                  title={membersHaveSnapshot
                    ? 'Members could not be refreshed. Showing the last loaded list.'
                    : 'Members could not be loaded.'}
                  isFetching={membersQuery.isFetching}
                  onRetry={() => { void membersQuery.refetch(); }}
                />
              )}
              {deleteStates.members.error !== null && (
                <div className="mb-4">
                  <ApiErrorNotice
                    error={deleteStates.members.error}
                    title="The member could not be deleted."
                    audience="admin"
                    showDetails
                    compact
                  />
                </div>
              )}
              <div className="space-y-2">
                {membersQuery.isLoading && <p>{t('admin.cms.members.loading')}</p>}
                {membersQuery.isSuccess && members.length === 0 && (
                  <p className="text-sm text-muted-foreground">{t('admin.cms.members.empty')}</p>
                )}
                {membersHaveSnapshot && members.map(member => {
                  const isDeleting = deleteStates.members.pendingId === member.id;
                  const hasPendingDelete = deleteStates.members.pendingId !== null;

                  return (
                    <div key={member.id} className="flex items-center justify-between p-2 border rounded-md">
                      <div><p className="font-semibold">{member.name} {member.position && <span className="text-sm text-muted-foreground">({getMemberPositionLabel(member.position)})</span>}</p></div>
                      <div className="space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => setEditView({ type: 'member', id: member.id })}
                        >
                          {t('admin.cms.action.edit')}
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => { void handleDeleteMember(member.id); }}
                        >
                          {isDeleting ? `${t('admin.cms.action.delete')}...` : t('admin.cms.action.delete')}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {contentView === 'emeritus' && (
            <div>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="text-xl font-bold">{t('admin.cms.emeritus.management')}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t('admin.cms.emeritus.description')}
                  </p>
                </div>
                <Button
                  className="shrink-0"
                  onClick={() => setEditView({ type: 'emeritus' })}
                  disabled={!emeritusQuery.isSuccess || emeritusSaving}
                >
                  {t('admin.cms.emeritus.add')}
                </Button>
              </div>

              {emeritusQuery.isError && (
                <QueryErrorState
                  error={emeritusQuery.error}
                  title={t('admin.cms.content.loadError')}
                  isFetching={emeritusQuery.isFetching}
                  onRetry={() => { void emeritusQuery.refetch(); }}
                />
              )}

              <div className="space-y-3">
                {emeritusQuery.isLoading && <p>{t('admin.cms.emeritus.loading')}</p>}
                {emeritusQuery.isSuccess && emeritusProfiles.length === 0 && (
                  <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                    {t('admin.cms.emeritus.empty')}
                  </p>
                )}
                {emeritusQuery.isSuccess && emeritusProfiles.map((profile, index) => {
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
                          onClick={() => { void handleMoveEmeritus(index, -1); }}
                          disabled={emeritusSaving || index === 0}
                        >
                          {t('admin.cms.faculty.moveUp')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => { void handleMoveEmeritus(index, 1); }}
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
                          onClick={() => { void handleDeleteEmeritus(index); }}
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
                <Button
                  disabled={!alumniHaveSnapshot || deleteStates.alumni.pendingId !== null}
                  onClick={() => setEditView({ type: 'alumni' })}
                >
                  {t('admin.cms.alumni.add')}
                </Button>
              </div>
              {alumniQuery.isError && (
                <QueryErrorState
                  error={alumniQuery.error}
                  title={alumniHaveSnapshot
                    ? 'Alumni could not be refreshed. Showing the last loaded list.'
                    : 'Alumni could not be loaded.'}
                  isFetching={alumniQuery.isFetching}
                  onRetry={() => { void alumniQuery.refetch(); }}
                />
              )}
              {deleteStates.alumni.error !== null && (
                <div className="mb-4">
                  <ApiErrorNotice
                    error={deleteStates.alumni.error}
                    title="The alumni record could not be deleted."
                    audience="admin"
                    showDetails
                    compact
                  />
                </div>
              )}
              <div className="space-y-2">
                {alumniQuery.isLoading && <p>{t('admin.cms.alumni.loading')}</p>}
                {alumniQuery.isSuccess && alumni.length === 0 && (
                  <p className="text-sm text-muted-foreground">{t('admin.cms.alumni.empty')}</p>
                )}
                {alumniHaveSnapshot && alumni.map(alum => {
                  const isDeleting = deleteStates.alumni.pendingId === alum.id;
                  const hasPendingDelete = deleteStates.alumni.pendingId !== null;

                  return (
                    <div key={alum.id} className="flex items-center justify-between p-2 border rounded-md">
                      <div><p className="font-semibold">{alum.name} {alum.degree && <span className="text-sm text-muted-foreground">({getAlumniDegreeLabel(alum.degree)})</span>}</p></div>
                      <div className="space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => setEditView({ type: 'alumni', id: alum.id })}
                        >
                          {t('admin.cms.action.edit')}
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => { void handleDeleteAlumni(alum.id); }}
                        >
                          {isDeleting ? `${t('admin.cms.action.delete')}...` : t('admin.cms.action.delete')}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          
          {contentView === 'pages' && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">Page Content Management</h3>
              </div>
              {pagesQuery.isError && (
                <QueryErrorState
                  error={pagesQuery.error}
                  title={pagesHaveSnapshot
                    ? 'Page contents could not be refreshed. Showing the last loaded list.'
                    : 'Page contents could not be loaded.'}
                  isFetching={pagesQuery.isFetching}
                  onRetry={() => { void pagesQuery.refetch(); }}
                />
              )}
              <div className="space-y-2">
                {pagesQuery.isLoading && <p>Loading pages...</p>}
                {pagesQuery.isSuccess && pages.length === 0 && (
                  <p className="text-sm text-muted-foreground">No page contents are available.</p>
                )}
                {pagesHaveSnapshot && pages.map(page => (
                  // ⬇️ 이 부분을 수정하여 중복된 버튼을 제거합니다. ⬇️
                  <div key={page.page_key} className="flex items-center justify-between p-2 border rounded-md">
                    <p className="font-semibold">
                      {/* 'home' 키는 'Home Page'로, 'introduction' 키는 'Introduction Page' 등으로 표시 */}
                      {getPageLabel(page)}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => setEditView({ type: 'page', key: page.page_key })}>Edit</Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {contentView === 'popups' && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">Popup Management</h3>
                <Button
                  disabled={!popupsHaveSnapshot || deleteStates.popups.pendingId !== null}
                  onClick={() => setEditView({ type: 'popup' })}
                >
                  Add New Popup
                </Button>
              </div>
              {popupsQuery.isError && (
                <QueryErrorState
                  error={popupsQuery.error}
                  title={popupsHaveSnapshot
                    ? 'Popups could not be refreshed. Showing the last loaded list.'
                    : 'Popups could not be loaded.'}
                  isFetching={popupsQuery.isFetching}
                  onRetry={() => { void popupsQuery.refetch(); }}
                />
              )}
              {deleteStates.popups.error !== null && (
                <div className="mb-4">
                  <ApiErrorNotice
                    error={deleteStates.popups.error}
                    title="The popup could not be deleted."
                    audience="admin"
                    showDetails
                    compact
                  />
                </div>
              )}
              <div className="space-y-2">
                {popupsQuery.isLoading && <p>Loading popups...</p>}
                {popupsQuery.isSuccess && popups.length === 0 && (
                  <p className="text-sm text-muted-foreground">No popups have been registered.</p>
                )}
                {popupsHaveSnapshot && popups.map(popup => {
                  const isDeleting = deleteStates.popups.pendingId === popup.id;
                  const hasPendingDelete = deleteStates.popups.pendingId !== null;

                  return (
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
                            {popup.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2 sm:justify-end">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => setEditView({ type: 'popup', id: popup.id })}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => { void handleDeletePopup(popup.id); }}
                        >
                          {isDeleting ? 'Deleting...' : 'Delete'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
