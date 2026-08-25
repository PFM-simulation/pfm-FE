'use client';

import React, { useMemo, useState } from 'react';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EditMemberPage } from '@/components/pages/cms/EditMemberPage';
import { EditAlumniPage } from '@/components/pages/cms/EditAlumniPage';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Badge } from '@/components/ui/badge';
import { EditPageContentForm } from '@/components/pages/cms/EditPageContentForm';
import { EditHomePageForm } from '@/components/pages/cms/EditHomePageForm';
import { EditIntroductionPageForm } from '@/components/pages/cms/EditIntroductionPageForm';
import { EditPopupPage } from '@/components/pages/cms/EditPopupPage';
import { isCmsRecord } from '@/lib/cmsUtils';
import {
  useAllCmsRecordsQuery,
  useCmsPagesQuery,
} from '@/hooks/useCmsQueries';
import { useCmsRecordDelete } from '@/components/pages/admin/useCmsRecordDelete';

type ContentView = 'members' | 'alumni' | 'pages' | 'popups';
type EditView =
  | { type: null; key?: undefined; id?: undefined }
  | { type: 'page'; key: string; id?: undefined }
  | { type: 'member' | 'alumni' | 'popup'; id?: number; key?: undefined };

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
  const [contentView, setContentView] = useState<ContentView>('members');
  const [editView, setEditView] = useState<EditView>({ type: null });
  const { canDeleteRecord, deleteRecord, deleteStates } = useCmsRecordDelete();
  const listIsVisible = editView.type === null;
  const membersQuery = useAllCmsRecordsQuery<ManagedMember & { display_order?: number }>(
    'members', {}, listIsVisible && contentView === 'members',
  );
  const alumniQuery = useAllCmsRecordsQuery<ManagedAlumni>(
    'alumni', {}, listIsVisible && contentView === 'alumni',
  );
  const pagesQuery = useCmsPagesQuery(listIsVisible && contentView === 'pages');
  const popupsQuery = useAllCmsRecordsQuery<ManagedPopup>(
    'popups', {}, listIsVisible && contentView === 'popups',
  );
  const members = useMemo(() => [...(membersQuery.data ?? [])]
    .sort((a, b) => (a.display_order ?? 99) - (b.display_order ?? 99)), [membersQuery.data]);
  const alumni = useMemo(() => [...(alumniQuery.data ?? [])]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()), [alumniQuery.data]);
  const pages = useMemo(() => (pagesQuery.data ?? []).map<ManagedPage>((page) => ({
    page_key: page.pageKey,
    title: isCmsRecord(page.content) && typeof page.content.title === 'string'
      ? page.content.title
      : null,
  })), [pagesQuery.data]);
  const popups = useMemo(() => [...(popupsQuery.data ?? [])]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()), [popupsQuery.data]);

  const membersHaveSnapshot = membersQuery.data !== undefined;
  const alumniHaveSnapshot = alumniQuery.data !== undefined;
  const pagesHaveSnapshot = pagesQuery.data !== undefined;
  const popupsHaveSnapshot = popupsQuery.data !== undefined;

  const handleDeleteMember = async (id: number) => {
    if (!canDeleteRecord('members')) return;
    if (!window.confirm('정말로 이 멤버를 삭제하시겠습니까?')) return;
    await deleteRecord('members', id);
  };

  const handleDeleteAlumni = async (id: number) => {
    if (!canDeleteRecord('alumni')) return;
    if (!window.confirm('정말로 이 졸업생을 삭제하시겠습니까?')) return;
    await deleteRecord('alumni', id);
  };

  const handleDeletePopup = async (id: number) => {
    if (!canDeleteRecord('popups')) return;
    if (!window.confirm('정말로 이 팝업을 삭제하시겠습니까?')) return;
    await deleteRecord('popups', id);
  };

  const handleBackToList = () => {
    setEditView({ type: null });
  };

  const pageClassName = embedded
    ? 'mx-auto max-w-4xl'
    : 'max-w-4xl mx-auto px-4 py-8';
  const listPageClassName = `${pageClassName} space-y-4`;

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
              <CardTitle>콘텐츠 관리</CardTitle>
              <CardDescription>홈페이지, 멤버, 졸업생 등 정적 콘텐츠를 관리합니다.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ToggleGroup type="single" value={contentView} onValueChange={(v) => {
            if (v === 'members' || v === 'alumni' || v === 'pages' || v === 'popups') setContentView(v);
          }} className="mb-6">
            <ToggleGroupItem value="members">Members</ToggleGroupItem>
            <ToggleGroupItem value="alumni">Alumni</ToggleGroupItem>
            <ToggleGroupItem value="pages">Page Contents</ToggleGroupItem>
            <ToggleGroupItem value="popups">Popups</ToggleGroupItem>
          </ToggleGroup>

          {contentView === 'members' && (
             <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">Members Management</h3>
                <Button
                  disabled={!membersHaveSnapshot || deleteStates.members.pendingId !== null}
                  onClick={() => setEditView({ type: 'member' })}
                >
                  Add New Member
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
                {membersQuery.isLoading && <p>Loading members...</p>}
                {membersQuery.isSuccess && members.length === 0 && (
                  <p className="text-sm text-muted-foreground">No members have been registered.</p>
                )}
                {membersHaveSnapshot && members.map(member => {
                  const isDeleting = deleteStates.members.pendingId === member.id;
                  const hasPendingDelete = deleteStates.members.pendingId !== null;

                  return (
                    <div key={member.id} className="flex items-center justify-between p-2 border rounded-md">
                      <div><p className="font-semibold">{member.name} <span className="text-sm text-muted-foreground">({member.position})</span></p></div>
                      <div className="space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => setEditView({ type: 'member', id: member.id })}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => { void handleDeleteMember(member.id); }}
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

          {contentView === 'alumni' && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">Alumni Management</h3>
                <Button
                  disabled={!alumniHaveSnapshot || deleteStates.alumni.pendingId !== null}
                  onClick={() => setEditView({ type: 'alumni' })}
                >
                  Add New Alumni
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
                {alumniQuery.isLoading && <p>Loading alumni...</p>}
                {alumniQuery.isSuccess && alumni.length === 0 && (
                  <p className="text-sm text-muted-foreground">No alumni have been registered.</p>
                )}
                {alumniHaveSnapshot && alumni.map(alum => {
                  const isDeleting = deleteStates.alumni.pendingId === alum.id;
                  const hasPendingDelete = deleteStates.alumni.pendingId !== null;

                  return (
                    <div key={alum.id} className="flex items-center justify-between p-2 border rounded-md">
                      <div><p className="font-semibold">{alum.name} <span className="text-sm text-muted-foreground">({alum.degree})</span></p></div>
                      <div className="space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => setEditView({ type: 'alumni', id: alum.id })}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={hasPendingDelete}
                          onClick={() => { void handleDeleteAlumni(alum.id); }}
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
                      {page.page_key === 'home' ? 'Home Page' : 
                       page.page_key === 'introduction' ? 'Introduction Page' : 
                       (page.title || page.page_key)}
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
