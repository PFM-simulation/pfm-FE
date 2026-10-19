'use client';

import { useEffect, useState } from 'react';
import { Bookmark, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import type { ViewerWorkspaceCapture } from './ViewerWorkspaceContext';
import type { ViewerSnapshotsController } from './useViewerSnapshots';

export function ViewerSnapshotsDialog({ controller, capture, canSave, compact }: {
  controller: ViewerSnapshotsController;
  capture: () => ViewerWorkspaceCapture | null;
  canSave: boolean;
  compact: boolean;
}) {
  const { t } = useOptionalLanguage();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  useEffect(() => { setOpen(false); setName(''); }, [controller.accountEpoch]);
  const changeOpen = (value: boolean) => {
    setOpen(value); setName('');
    if (value) void controller.load(); else controller.dismiss();
  };
  return <>
    <Button variant="outline" size="sm" className="shrink-0 gap-1.5" aria-label={t('simulation2.snapshots.title')} title={t('simulation2.snapshots.title')} onClick={() => changeOpen(true)}>
      <Bookmark className="h-4 w-4" aria-hidden="true" />{!compact && <span>{t('simulation2.snapshots.title')}</span>}
    </Button>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] min-w-0 max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>{t('simulation2.snapshots.title')}</DialogTitle><DialogDescription>{t('simulation2.snapshots.description')}</DialogDescription></DialogHeader>
        <form className="flex min-w-0 flex-wrap gap-2" onSubmit={event => { event.preventDefault(); const current = capture(); if (current) void controller.create(name, current).then(saved => { if (saved) setName(''); }); }}>
          <Input aria-label={t('simulation2.snapshots.name')} placeholder={t('simulation2.snapshots.name')} maxLength={100} value={name} onChange={event => setName(event.target.value)} className="min-w-0 flex-1 basis-40" disabled={controller.busy} />
          <Button type="submit" disabled={!canSave || controller.busy || !name.trim() || controller.items.length >= 20}>{t('simulation2.snapshots.create')}</Button>
        </form>
        <Button variant="outline" disabled={controller.busy} onClick={() => void controller.load()}>{controller.busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}{t('simulation2.snapshots.refresh')}</Button>
        {controller.message && <p role="status" className="break-words text-sm">{controller.message}</p>}
        {controller.items.length >= 20 && <p className="text-sm">{t('simulation2.snapshots.limit')}</p>}
        {!controller.busy && !controller.items.length && <p className="text-sm text-muted-foreground">{t('simulation2.snapshots.empty')}</p>}
        <ul className="min-w-0 space-y-3">
          {controller.items.map(item => <li key={item.snapshotId} className="min-w-0 rounded-md border p-3">
            <p className="break-words font-medium">{item.name}</p>
            <time dateTime={item.updatedAt} className="break-words text-xs text-muted-foreground">{new Date(item.updatedAt).toLocaleString()}</time>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={controller.busy} onClick={() => void controller.open(item).then(restored => { if (restored) changeOpen(false); })}>{t('simulation2.snapshots.open')}</Button>
              <Button size="sm" variant="outline" disabled={controller.busy || !canSave} onClick={() => { const current = capture(); if (current) void controller.update(item, current); }}>{t('simulation2.snapshots.update')}</Button>
              <Button size="sm" variant="outline" disabled={controller.busy} onClick={() => void controller.remove(item)}>{t('simulation2.snapshots.delete')}</Button>
            </div>
          </li>)}
        </ul>
      </DialogContent>
    </Dialog>
  </>;
}
