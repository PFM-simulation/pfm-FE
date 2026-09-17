'use client';

import { useMemo, useState } from 'react';
import { FilePlus2, Loader2, Pencil, Trash2 } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { EditPopupPage } from '@/components/pages/cms/EditPopupPage';
import { AdminMobileListItem } from '@/components/pages/admin/AdminMobileListItem';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAllCmsRecordsQuery } from '@/hooks/useCmsQueries';
import { isCmsPublicationPopupActive } from '@/lib/cmsPublicationPopups';
import { useCmsRecordDelete } from './useCmsRecordDelete';

interface ManagedPopup {
  id: number;
  title: string;
  is_active: boolean | 0 | 1;
}

type PopupPanelView =
  | { type: 'list' }
  | { type: 'editor'; id?: number };

/** Owns the top-level publication popup administration flow on every viewport. */
export function AdminPublicationPopupsPanel() {
  const { t } = useLanguage();
  const [view, setView] = useState<PopupPanelView>({ type: 'list' });
  const { canDeleteRecord, deleteRecord, deleteStates } = useCmsRecordDelete();
  const popupsQuery = useAllCmsRecordsQuery<ManagedPopup>(
    'popups',
    {},
    view.type === 'list',
  );
  const popups = useMemo(() => [...(popupsQuery.data ?? [])]
    .sort((left, right) => (
      new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
    )), [popupsQuery.data]);
  const hasSnapshot = popupsQuery.data !== undefined;
  const pendingDeleteId = deleteStates.popups.pendingId;

  const handleDelete = async (id: number) => {
    if (!canDeleteRecord('popups')) return;
    if (!window.confirm(t('admin.cms.popups.deleteConfirm'))) return;
    await deleteRecord('popups', id);
  };

  if (view.type === 'editor') {
    return (
      <div className="mx-auto max-w-4xl">
        <EditPopupPage
          popupId={view.id}
          onBack={() => setView({ type: 'list' })}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Card>
        <CardHeader className="flex-col items-start gap-3 space-y-0 sm:flex-row sm:justify-between sm:gap-4">
          <div className="space-y-1.5">
            <CardTitle>{t('admin.cms.popups.management')}</CardTitle>
            <CardDescription>{t('admin.cms.popups.editorDescription')}</CardDescription>
          </div>
          <Button
            className="h-9 w-9 shrink-0 p-0 sm:w-auto sm:px-3"
            disabled={!hasSnapshot || pendingDeleteId !== null}
            aria-label={t('admin.cms.popups.add')}
            title={t('admin.cms.popups.add')}
            onClick={() => setView({ type: 'editor' })}
          >
            <FilePlus2 aria-hidden="true" className="h-4 w-4" />
            <span className="hidden sm:inline">{t('admin.cms.popups.add')}</span>
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {popupsQuery.isError && (
            <div className="space-y-2">
              <ApiErrorNotice
                error={popupsQuery.error}
                title={t('admin.cms.content.loadError')}
                audience="admin"
                showDetails
                compact
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={popupsQuery.isFetching}
                onClick={() => { void popupsQuery.refetch(); }}
              >
                {popupsQuery.isFetching ? 'Retrying...' : 'Retry'}
              </Button>
            </div>
          )}

          {deleteStates.popups.error && (
            <ApiErrorNotice
              error={deleteStates.popups.error}
              title={t('admin.cms.content.deleteError')}
              audience="admin"
              showDetails
              compact
            />
          )}

          <div className="md:space-y-2">
            {popupsQuery.isLoading && <p>{t('admin.cms.popups.loading')}</p>}
            {popupsQuery.isSuccess && popups.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('admin.cms.popups.empty')}</p>
            )}
            {hasSnapshot && popups.map((popup) => {
              const isDeleting = pendingDeleteId === popup.id;
              const hasPendingDelete = pendingDeleteId !== null;

              return (
                <div
                  key={popup.id}
                  className="hidden grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-md border p-3 md:grid md:gap-3"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <span className="block max-w-[28rem] whitespace-normal break-words text-base font-semibold leading-6">
                      {popup.title}
                    </span>
                    <Badge
                      variant={isCmsPublicationPopupActive(popup.is_active) ? 'default' : 'outline'}
                      className="mt-1 shrink-0"
                    >
                      {isCmsPublicationPopupActive(popup.is_active)
                        ? t('admin.cms.popups.active')
                        : t('admin.cms.popups.inactive')}
                    </Badge>
                  </div>
                  <div className="flex shrink-0 justify-end gap-1 sm:gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 w-9 p-0 sm:w-auto sm:px-3"
                      disabled={hasPendingDelete}
                      aria-label={t('admin.cms.action.edit')}
                      title={t('admin.cms.action.edit')}
                      onClick={() => setView({ type: 'editor', id: popup.id })}
                    >
                      <Pencil aria-hidden="true" className="h-4 w-4" />
                      <span className="hidden sm:inline">{t('admin.cms.action.edit')}</span>
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="h-9 w-9 p-0 sm:w-auto sm:px-3"
                      disabled={hasPendingDelete}
                      aria-label={t('admin.cms.action.delete')}
                      title={t('admin.cms.action.delete')}
                      onClick={() => { void handleDelete(popup.id); }}
                    >
                      {isDeleting ? (
                        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      )}
                      <span className="hidden sm:inline">
                        {isDeleting
                          ? `${t('admin.cms.action.delete')}...`
                          : t('admin.cms.action.delete')}
                      </span>
                    </Button>
                  </div>
                </div>
              );
            })}
            {hasSnapshot && popups.map((popup) => {
              const isDeleting = pendingDeleteId === popup.id;
              const hasPendingDelete = pendingDeleteId !== null;
              const isActive = isCmsPublicationPopupActive(popup.is_active);

              return (
                <div key={`mobile-${popup.id}`} className="md:hidden">
                  <AdminMobileListItem
                    itemValue={`popup-${popup.id}`}
                    triggerLabel={`${popup.title} details`}
                    summary={(
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate font-medium">{popup.title}</p>
                        <Badge variant={isActive ? 'default' : 'outline'}>
                          {isActive ? t('admin.cms.popups.active') : t('admin.cms.popups.inactive')}
                        </Badge>
                      </div>
                    )}
                    details={(
                      <dl className="grid gap-3 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-xs text-muted-foreground">Popup ID</dt>
                          <dd className="font-mono text-xs">#{popup.id}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-xs text-muted-foreground">Status</dt>
                          <dd>{isActive ? t('admin.cms.popups.active') : t('admin.cms.popups.inactive')}</dd>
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
                        aria-label={t('admin.cms.action.edit')}
                        title={t('admin.cms.action.edit')}
                        onClick={() => setView({ type: 'editor', id: popup.id })}
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="destructive"
                        size="icon"
                        className="h-9 w-9"
                        disabled={hasPendingDelete}
                        aria-label={t('admin.cms.action.delete')}
                        title={t('admin.cms.action.delete')}
                        onClick={() => { void handleDelete(popup.id); }}
                      >
                        {isDeleting ? (
                          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </AdminMobileListItem>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
