'use client';

import { ArrowRight, Loader2, MessageSquareText } from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import type { LabMeetingFolder } from '@/lib/api/labMeetings';

/** PC·모바일에서 같은 Proposals 공유 자료로 진입하는 전체 너비 카드다. */
export function LabMeetingSharedBoardCard({ folder, loading, pending, selected, onOpen }: {
  folder: LabMeetingFolder | null;
  loading: boolean;
  pending: boolean;
  selected: boolean;
  onOpen: (folderId: string) => void;
}) {
  const { t } = useLanguage();

  return (
    <button type="button" aria-label={t('labMeeting.sharedBoard')}
      aria-current={selected ? 'page' : undefined}
      data-lab-drop-folder-id={folder?.folderId}
      disabled={loading || pending || !folder}
      onClick={() => { if (folder) onOpen(folder.folderId); }}
      className={`mb-6 flex min-h-24 w-full items-center gap-4 rounded-xl border p-4 text-left shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:p-5 ${selected ? 'border-blue-300 bg-blue-50' : 'border-blue-200 bg-white hover:border-blue-400 hover:bg-blue-50'}`}>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
        <MessageSquareText className="h-6 w-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold text-slate-900">{t('labMeeting.sharedBoard')}</span>
        <span className="mt-1 block text-sm text-slate-600">
          {loading ? t('common.loading') : t(folder ? 'labMeeting.sharedBoardDescription' : 'labMeeting.sharedBoardUnavailable')}
        </span>
      </span>
      {loading ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-blue-700" aria-hidden="true" />
        : <ArrowRight className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />}
    </button>
  );
}
