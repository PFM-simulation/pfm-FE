'use client';

import { useMemo, useState } from 'react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { EditPopupPage } from '@/components/pages/cms/EditPopupPage';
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

/** Owns the desktop-only top-level publication popup administration flow. */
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
      <div className="mx-auto hidden max-w-4xl lg:block">
        <EditPopupPage
          popupId={view.id}
          onBack={() => setView({ type: 'list' })}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto hidden max-w-4xl lg:block">
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle>{t('admin.cms.popups.management')}</CardTitle>
            <CardDescription>{t('admin.cms.popups.editorDescription')}</CardDescription>
          </div>
          <Button
            className="shrink-0"
            disabled={!hasSnapshot || pendingDeleteId !== null}
            onClick={() => setView({ type: 'editor' })}
          >
            {t('admin.cms.popups.add')}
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

          <div className="space-y-2">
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
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-md border p-3"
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
                  <div className="flex shrink-0 justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={hasPendingDelete}
                      onClick={() => setView({ type: 'editor', id: popup.id })}
                    >
                      {t('admin.cms.action.edit')}
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={hasPendingDelete}
                      onClick={() => { void handleDelete(popup.id); }}
                    >
                      {isDeleting
                        ? `${t('admin.cms.action.delete')}...`
                        : t('admin.cms.action.delete')}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
