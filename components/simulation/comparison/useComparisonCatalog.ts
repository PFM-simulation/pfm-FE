'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { OutputDiscoveryPage } from '@/lib/api/resultComparison';

/** Paged observation lists cancel stale owners and never synthesize output labels. */
export function useComparisonCatalog<T>(loader: ((offset: number, signal: AbortSignal) => Promise<OutputDiscoveryPage<T>>) | null) {
  const [state, setState] = useState<{ owner: typeof loader; items: T[]; next: number | null; loading: boolean; error: string | null }>({ owner: null, items: [], next: null, loading: false, error: null });
  const controller = useRef<AbortController | null>(null);
  const load = useCallback(async (offset = 0) => {
    if (!loader) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setState(previous => ({ owner: loader, items: offset && previous.owner === loader ? previous.items : [], next: null, loading: true, error: null }));
    try {
      const page = await loader(offset, abort.signal);
      if (abort.signal.aborted) return;
      if (page.nextOffset !== null && page.nextOffset <= offset) throw new Error('목록의 다음 위치를 확인해 주세요. 목록을 다시 불러올 수 있습니다.');
      setState(previous => ({ owner: loader, items: [...(offset && previous.owner === loader ? previous.items : []), ...page.items], next: page.nextOffset, loading: false, error: null }));
    } catch (error) {
      if (!abort.signal.aborted) setState(previous => ({ ...previous, loading: false, next: offset || null, error: error instanceof Error ? error.message : '목록을 다시 불러와 주세요.' }));
    }
  }, [loader]);
  useEffect(() => { void load(); return () => controller.current?.abort(); }, [load]);
  const current = state.owner === loader ? state : { items: [] as T[], next: null, loading: !!loader, error: null };
  return { ...current, load, loadMore: () => current.next !== null && load(current.next) };
}
