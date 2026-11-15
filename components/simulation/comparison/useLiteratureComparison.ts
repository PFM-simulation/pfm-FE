'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import {
  getLiteratureComparison, listComparisonImages, saveLiteratureComparison, uploadComparisonImage,
  type ComparisonImage, type ComparisonImageUpload, type LiteratureComparisonSelection,
  type LiteratureComparisonWorkspace,
} from '@/lib/api/literatureComparison';
import { ORIGINAL_IMAGE_TRANSFORM } from './literatureImageTransform';

const emptySelection = (): LiteratureComparisonSelection => ({
  simulationImageId: '', literatureImageId: '',
  simulationView: structuredClone(ORIGINAL_IMAGE_TRANSFORM), literatureView: structuredClone(ORIGINAL_IMAGE_TRANSFORM),
});

/** One explicit operation at a time; close/account/result boundaries discard every late reply. */
export function useLiteratureComparison(resultId: string) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const scope = `${epoch}:${resultId}`;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const active = useRef<AbortController | null>(null);
  const [state, setState] = useState<{
    scope: string; workspace: LiteratureComparisonWorkspace | null; images: ComparisonImage[];
    selection: LiteratureComparisonSelection; busy: boolean; error: string | null; saved: boolean;
  }>({ scope, workspace: null, images: [], selection: emptySelection(), busy: false, error: null, saved: false });

  const operate = useCallback(async (operation: (signal: AbortSignal, current: () => boolean) => Promise<void>) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const current = () => !controller.signal.aborted && scopeRef.current === scope && getAuthSessionEpoch() === epoch;
    setState(previous => ({ ...previous, busy: true, error: null, saved: false }));
    try {
      await operation(controller.signal, current);
    } catch (error) {
      if (current()) setState(previous => ({ ...previous, error: error instanceof Error ? error.message : 'Reload the saved comparison and try again.' }));
    } finally {
      if (active.current === controller) active.current = null;
      if (current()) setState(previous => ({ ...previous, busy: false }));
    }
  }, [epoch, scope]);

  const reload = useCallback(() => operate(async (signal, current) => {
    const [workspace, images] = await Promise.all([getLiteratureComparison(resultId, signal), listComparisonImages(resultId, signal)]);
    if (current()) setState({ scope, workspace, images, selection: workspace.selection ?? emptySelection(), busy: true, error: null, saved: false });
  }), [operate, resultId, scope]);

  useEffect(() => {
    active.current?.abort();
    active.current = null;
    setState({ scope, workspace: null, images: [], selection: emptySelection(), busy: false, error: null, saved: false });
    void reload();
    return () => { active.current?.abort(); active.current = null; };
  }, [reload, scope]);

  const edit = useCallback((update: (selection: LiteratureComparisonSelection) => LiteratureComparisonSelection) => {
    if (active.current) return;
    setState(previous => ({ ...previous, selection: update(previous.selection), saved: false }));
  }, []);

  const upload = useCallback((prepare: (signal: AbortSignal) => Promise<ComparisonImageUpload>) => operate(async (signal, current) => {
    const body = await prepare(signal);
    if (!current()) return;
    const image = await uploadComparisonImage(resultId, body, signal);
    if (!current()) return;
    setState(previous => ({ ...previous,
      images: [...previous.images.filter(item => item.assetId !== image.assetId), image],
      selection: { ...previous.selection,
        ...(image.kind === 'simulation'
          ? { simulationImageId: image.assetId, simulationView: structuredClone(ORIGINAL_IMAGE_TRANSFORM) }
          : { literatureImageId: image.assetId, literatureView: structuredClone(ORIGINAL_IMAGE_TRANSFORM) }),
      },
    }));
  }), [operate, resultId]);

  const save = useCallback(() => {
    if (!state.workspace || state.scope !== scope || !state.selection.simulationImageId || !state.selection.literatureImageId) return Promise.resolve();
    return operate(async (signal, current) => {
      const workspace = await saveLiteratureComparison(resultId, state.workspace!.revision, state.selection, signal);
      if (current()) setState(previous => ({ ...previous, workspace, selection: workspace.selection ?? previous.selection, saved: true }));
    });
  }, [operate, resultId, scope, state]);

  return { ...state, images: state.scope === scope ? state.images : [], workspace: state.scope === scope ? state.workspace : null,
    reload, edit, upload, save };
}
