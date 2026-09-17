'use client';

import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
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
import { EditPageContentForm } from '@/components/pages/cms/EditPageContentForm';
import { EditHomePageForm } from '@/components/pages/cms/EditHomePageForm';
import { EditIntroductionPageForm } from '@/components/pages/cms/EditIntroductionPageForm';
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
import { AdminMobileListItem } from '@/components/pages/admin/AdminMobileListItem';

type ContentView = 'members' | 'emeritus' | 'alumni' | 'pages';
type EditView =
  | { type: 'list' }
  | { type: 'page'; key: string }
  | { type: 'member' | 'alumni'; id?: number }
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
  const membersHaveSnapshot = membersQuery.data !== undefined;
  const alumniHaveSnapshot = alumniQuery.data !== undefined;
  const pagesHaveSnapshot = pagesQuery.data !== undefined;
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
            ) {
              setActionFeedback(null);
              setContentView(v);
            }
          }} className="mb-6 flex flex-wrap justify-start">
            <ToggleGroupItem value="members">{t('admin.cms.tabs.members')}</ToggleGroupItem>
            <ToggleGroupItem value="emeritus">{t('admin.cms.tabs.emeritus')}</ToggleGroupItem>
            <ToggleGroupItem value="alumni">{t('admin.cms.tabs.alumni')}</ToggleGroupItem>
            <ToggleGroupItem value="pages">{t('admin.cms.tabs.pages')}</ToggleGroupItem>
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
                <h3 className="text-lg font-bold md:text-xl">{t('admin.cms.members.management')}</h3>
                <Button
                  disabled={!membersHaveSnapshot || deleteStates.members.pendingId !== null}
                  onClick={() => setEditView({ type: 'member' })}
                >
                  {t('admin.cms.members.add')}
                </Button>
              </div>
              <div className="md:space-y-2">
                {membersQuery.isLoading && <p>{t('admin.cms.members.loading')}</p>}
                {membersQuery.isSuccess && members.length === 0 && (
                  <p className="text-sm text-muted-foreground">{t('admin.cms.members.empty')}</p>
                )}
                {membersHaveSnapshot && members.map(member => {
                  const isDeleting = deleteStates.members.pendingId === member.id;
                  const hasPendingDelete = deleteStates.members.pendingId !== null;

                  return (
                    <div key={member.id} className="hidden items-center justify-between rounded-md border p-2 md:flex">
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
                {membersHaveSnapshot && members.map(member => {
                  const isDeleting = deleteStates.members.pendingId === member.id;
                  const hasPendingDelete = deleteStates.members.pendingId !== null;

                  return (
                    <div key={`mobile-${member.id}`} className="md:hidden">
                      <AdminMobileListItem
                        itemValue={`member-${member.id}`}
                        triggerLabel={`${member.name} details`}
                        summary={<p className="truncate font-medium">{member.name}</p>}
                        details={(
                          <dl className="grid gap-3 text-sm">
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-xs text-muted-foreground">Member ID</dt>
                              <dd className="font-mono text-xs">#{member.id}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Position</dt>
                              <dd className="mt-1">{member.position ? getMemberPositionLabel(member.position) : '-'}</dd>
                            </div>
                          </dl>
                        )}
                      >
                        <div className="flex justify-end gap-2 border-t pt-3">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-9 w-9"
                            disabled={hasPendingDelete}
                            aria-label={`${member.name} ${t('admin.cms.action.edit')}`}
                            title={t('admin.cms.action.edit')}
                            onClick={() => setEditView({ type: 'member', id: member.id })}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="destructive"
                            size="icon"
                            className="h-9 w-9"
                            disabled={hasPendingDelete}
                            aria-label={`${member.name} ${t('admin.cms.action.delete')}`}
                            title={t('admin.cms.action.delete')}
                            onClick={() => { void handleDeleteMember(member.id); }}
                          >
                            {isDeleting ? <span className="text-xs">…</span> : <Trash2 className="h-4 w-4" />}
                          </Button>
                        </div>
                      </AdminMobileListItem>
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
                  <h3 className="text-lg font-bold md:text-xl">{t('admin.cms.emeritus.management')}</h3>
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
                      className={`hidden grid-cols-1 gap-4 rounded-md border p-3 md:grid md:items-center ${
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
                {emeritusQuery.isSuccess && emeritusProfiles.map((profile, index) => {
                  const imageUrl = getCmsMediaUrl(
                    profile,
                    'profile_image_url',
                    'profile_image_asset_id',
                  );
                  const profileName = profile.name || t('admin.cms.emeritus.unnamedProfile');

                  return (
                    <div key={`mobile-emeritus-${index}`} className="md:hidden">
                      <AdminMobileListItem
                        itemValue={`emeritus-${index}`}
                        triggerLabel={`${profileName} details`}
                        summary={(
                          <div className="flex min-w-0 items-center gap-2">
                            {imageUrl && (
                              <CmsImage
                                src={imageUrl}
                                alt={`${profileName} ${t('admin.cms.emeritus.listImageAlt')}`}
                                className="h-9 w-9 shrink-0 rounded-md border object-cover"
                                width={36}
                                height={36}
                              />
                            )}
                            <p className="truncate font-medium">{profileName}</p>
                          </div>
                        )}
                        details={(
                          <dl className="grid gap-3 text-sm">
                            <div>
                              <dt className="text-xs text-muted-foreground">Title</dt>
                              <dd className="mt-1 break-words">{profile.title || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Department</dt>
                              <dd className="mt-1 break-words">{profile.department || '-'}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-xs text-muted-foreground">Display order</dt>
                              <dd>{index + 1}</dd>
                            </div>
                          </dl>
                        )}
                      >
                        <div className="flex justify-end gap-2 border-t pt-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-9 w-9"
                            disabled={emeritusSaving || index === 0}
                            aria-label={`${profileName} ${t('admin.cms.faculty.moveUp')}`}
                            title={t('admin.cms.faculty.moveUp')}
                            onClick={() => { void handleMoveEmeritus(index, -1); }}
                          >
                            <ArrowUp className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-9 w-9"
                            disabled={emeritusSaving || index === emeritusProfiles.length - 1}
                            aria-label={`${profileName} ${t('admin.cms.faculty.moveDown')}`}
                            title={t('admin.cms.faculty.moveDown')}
                            onClick={() => { void handleMoveEmeritus(index, 1); }}
                          >
                            <ArrowDown className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-9 w-9"
                            disabled={emeritusSaving}
                            aria-label={`${profileName} ${t('admin.cms.action.edit')}`}
                            title={t('admin.cms.action.edit')}
                            onClick={() => setEditView({ type: 'emeritus', index })}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="h-9 w-9"
                            disabled={emeritusSaving}
                            aria-label={`${profileName} ${t('admin.cms.action.delete')}`}
                            title={t('admin.cms.action.delete')}
                            onClick={() => { void handleDeleteEmeritus(index); }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </AdminMobileListItem>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {contentView === 'alumni' && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold md:text-xl">{t('admin.cms.alumni.management')}</h3>
                <Button
                  disabled={!alumniHaveSnapshot || deleteStates.alumni.pendingId !== null}
                  onClick={() => setEditView({ type: 'alumni' })}
                >
                  {t('admin.cms.alumni.add')}
                </Button>
              </div>
              <div className="md:space-y-2">
                {alumniQuery.isLoading && <p>{t('admin.cms.alumni.loading')}</p>}
                {alumniQuery.isSuccess && alumni.length === 0 && (
                  <p className="text-sm text-muted-foreground">{t('admin.cms.alumni.empty')}</p>
                )}
                {alumniHaveSnapshot && alumni.map(alum => {
                  const isDeleting = deleteStates.alumni.pendingId === alum.id;
                  const hasPendingDelete = deleteStates.alumni.pendingId !== null;

                  return (
                    <div key={alum.id} className="hidden items-center justify-between rounded-md border p-2 md:flex">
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
                {alumniHaveSnapshot && alumni.map(alum => {
                  const isDeleting = deleteStates.alumni.pendingId === alum.id;
                  const hasPendingDelete = deleteStates.alumni.pendingId !== null;

                  return (
                    <div key={`mobile-${alum.id}`} className="md:hidden">
                      <AdminMobileListItem
                        itemValue={`alumni-${alum.id}`}
                        triggerLabel={`${alum.name} details`}
                        summary={<p className="truncate font-medium">{alum.name}</p>}
                        details={(
                          <dl className="grid gap-3 text-sm">
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-xs text-muted-foreground">Alumni ID</dt>
                              <dd className="font-mono text-xs">#{alum.id}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Degree</dt>
                              <dd className="mt-1">{alum.degree ? getAlumniDegreeLabel(alum.degree) : '-'}</dd>
                            </div>
                          </dl>
                        )}
                      >
                        <div className="flex justify-end gap-2 border-t pt-3">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-9 w-9"
                            disabled={hasPendingDelete}
                            aria-label={`${alum.name} ${t('admin.cms.action.edit')}`}
                            title={t('admin.cms.action.edit')}
                            onClick={() => setEditView({ type: 'alumni', id: alum.id })}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="destructive"
                            size="icon"
                            className="h-9 w-9"
                            disabled={hasPendingDelete}
                            aria-label={`${alum.name} ${t('admin.cms.action.delete')}`}
                            title={t('admin.cms.action.delete')}
                            onClick={() => { void handleDeleteAlumni(alum.id); }}
                          >
                            {isDeleting ? <span className="text-xs">…</span> : <Trash2 className="h-4 w-4" />}
                          </Button>
                        </div>
                      </AdminMobileListItem>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          
          {contentView === 'pages' && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold md:text-xl">Page Content Management</h3>
              </div>
              <div className="md:space-y-2">
                {pagesQuery.isLoading && <p>Loading pages...</p>}
                {pagesHaveSnapshot && pages.map(page => (
                  // ⬇️ 이 부분을 수정하여 중복된 버튼을 제거합니다. ⬇️
                  <div key={page.page_key} className="hidden items-center justify-between rounded-md border p-2 md:flex">
                    <p className="font-semibold">
                      {/* 'home' 키는 'Home Page'로, 'introduction' 키는 'Introduction Page' 등으로 표시 */}
                      {getPageLabel(page)}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => setEditView({ type: 'page', key: page.page_key })}>Edit</Button>
                  </div>
                ))}
                {pagesHaveSnapshot && pages.map(page => (
                  <div key={`mobile-${page.page_key}`} className="md:hidden">
                    <AdminMobileListItem
                      itemValue={`page-${page.page_key}`}
                      triggerLabel={`${getPageLabel(page)} details`}
                      summary={<p className="truncate font-medium">{getPageLabel(page)}</p>}
                      details={(
                        <dl className="grid gap-3 text-sm">
                          <div>
                            <dt className="text-xs text-muted-foreground">Page key</dt>
                            <dd className="mt-1 break-all font-mono text-xs">{page.page_key}</dd>
                          </div>
                        </dl>
                      )}
                    >
                      <div className="flex justify-end border-t pt-3">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9"
                          aria-label={`${getPageLabel(page)} ${t('admin.cms.action.edit')}`}
                          title={t('admin.cms.action.edit')}
                          onClick={() => setEditView({ type: 'page', key: page.page_key })}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </div>
                    </AdminMobileListItem>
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
