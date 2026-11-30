'use client';

import { useLanguage } from '@/components/providers/LanguageProvider';

/**
 * 랩 실행 계약을 검증하는 동안 보호된 PFM IDE 진입점을 유지한다.
 * 이 화면은 서버 접속이나 사용자 코드 실행 요청을 보내지 않는다.
 */
export function PfmIdePage() {
  const { t } = useLanguage();

  return (
    <main className="min-h-[calc(100dvh-64px)] bg-slate-50 px-3 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-2xl rounded-xl border bg-white p-5 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-blue-700">PFM Tools</p>
        <h1 className="mt-1 text-3xl font-bold">PFM IDE</h1>
        <p role="status" className="mt-4 text-sm leading-6 text-slate-700">{t('pfmIde.webIdePending')}</p>
      </div>
    </main>
  );
}
