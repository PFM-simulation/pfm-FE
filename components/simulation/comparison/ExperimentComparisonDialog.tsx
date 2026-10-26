'use client';

import { useState, useSyncExternalStore } from 'react';
import { GitCompareArrows } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { SavedComparisonPanel } from './SavedComparisonPanel';
import { useMobileWorkbenchPresentation } from '../workbench/useMobileWorkbenchPresentation';
import type { ComparisonSeed } from './useComparisonSelection';

/** PC/mobile dialog; close/auth changes dispose memory, reopening revalidates the account's saved report. */
export function ExperimentComparisonDialog({ seed, getSeed }: { seed?: ComparisonSeed; getSeed?: () => ComparisonSeed | undefined }) {
  const mobile = useMobileWorkbenchPresentation();
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [openedEpoch, setOpenedEpoch] = useState<number | null>(null);
  const [openedSeed, setOpenedSeed] = useState<ComparisonSeed | undefined>();
  const open = openedEpoch === epoch;
  const openComparison = () => { setOpenedSeed(getSeed ? getSeed() : seed); setOpenedEpoch(epoch); };
  return <Dialog open={open} onOpenChange={value => { if (value) openComparison(); else { setOpenedEpoch(null); setOpenedSeed(undefined); } }}>
    <Button aria-label="시뮬레이션 비교" title="시뮬레이션 비교" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={openComparison}><GitCompareArrows className="h-4 w-4" aria-hidden="true" />{!mobile && <span>시뮬레이션 비교</span>}</Button>
    <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto p-4 sm:p-6">
      <DialogHeader><DialogTitle>시뮬레이션 간 비교</DialogTitle><DialogDescription>두 실행의 저장 입력과 원본 출력 통계를 같은 화면에서 확인합니다.</DialogDescription></DialogHeader>
      {open && <SavedComparisonPanel seed={openedSeed} />}
    </DialogContent>
  </Dialog>;
}
