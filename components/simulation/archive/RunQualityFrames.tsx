'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { MAX_QUALITY_FRAMES } from '@/lib/api/resultQualityAssessments';
import { Button } from '@/components/ui/button';

function frameKey(frame: ResultRenderedFrame) {
  return JSON.stringify([
    frame.resultId,
    frame.fieldName,
    frame.arrayAssociation,
    frame.component,
    frame.outputTimestep,
  ]);
}

export function useQualityFrameSelection(sessionId?: string | null, resultId?: string | null) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const scope = JSON.stringify([epoch, sessionId, resultId]);
  const [selection, setSelection] = useState<{ scope: string; frames: ResultRenderedFrame[] } | null>(null);
  useEffect(() => {
    setSelection((existing) => (existing?.scope === scope ? existing : null));
  }, [scope]);
  const frames = selection?.scope === scope ? selection.frames : null;
  return {
    frames,
    add: (frame: ResultRenderedFrame) => {
      if (
        !sessionId ||
        frame.resultId !== resultId ||
        frame.sourceKind !== 'original' ||
        !frame.contentVersion ||
        getAuthSessionEpoch() !== epoch
      )
        return;
      setSelection((existing) => {
        const current = existing?.scope === scope ? existing.frames : [];
        const key = frameKey(frame);
        if (!current.some((f) => frameKey(f) === key) && current.length >= MAX_QUALITY_FRAMES) return existing;
        return {
          scope,
          frames: [...current.filter((f) => frameKey(f) !== key), { ...frame }].sort(
            (a, b) => a.outputTimestep - b.outputTimestep
          ),
        };
      });
    },
    remove: (key: string) =>
      setSelection((existing) =>
        existing?.scope === scope
          ? { scope, frames: existing.frames.filter((f) => frameKey(f) !== key) }
          : existing
      ),
    clear: () => setSelection({ scope, frames: [] }),
  };
}
export type FrameSelection = ReturnType<typeof useQualityFrameSelection>;

function frameLabel(f: ResultRenderedFrame) {
  return `${f.fieldName} · ${f.arrayAssociation}/${f.component} · #${f.outputTimestep}${f.physicalTime === null ? '' : ` · ${f.physicalTime} s`}`;
}

export function RunQualityFrames({
  opened,
  selection,
  en,
  disabled,
}: {
  opened: ResultRenderedFrame[];
  selection: FrameSelection;
  en: boolean;
  disabled: boolean;
}) {
  const pinned = selection.frames;
  return (
    <section className="space-y-2 rounded border p-3 text-sm">
      <h4 className="font-semibold">{en ? 'Collect original frames' : '원본 프레임 모으기'}</h4>
      <p className="text-xs text-muted-foreground">
        {en
          ? 'Add original outputs, then close this panel and move to another timestep. You can compare up to 16 saved samples.'
          : '보이는 출력을 담고 창을 닫아 다른 시간으로 이동하세요. 최대 16개의 저장 표본을 함께 평가할 수 있습니다.'}
      </p>
      {opened.map((f) => {
        const prior = pinned?.find((item) => frameKey(item) === frameKey(f));
        const same = prior?.contentVersion === f.contentVersion && prior?.physicalTime === f.physicalTime;
        return (
          <div key={frameKey(f)} className="flex flex-wrap items-center justify-between gap-2">
            <span className="break-all">{frameLabel(f)}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || same || (!prior && pinned?.length >= MAX_QUALITY_FRAMES)}
              onClick={() => selection.add(f)}
            >
              {prior && !same
                ? en
                  ? 'Replace changed version'
                  : '변경된 버전으로 교체'
                : en
                  ? 'Add displayed frame'
                  : '표시된 출력 담기'}
            </Button>
          </div>
        );
      })}
      {pinned !== null && (
        <div className="space-y-2 border-t pt-2">
          <p>
            {en ? 'Collected frames' : '담은 프레임'} ({pinned.length}/{MAX_QUALITY_FRAMES})
          </p>
          <ul className="space-y-1">
            {pinned.map((f) => (
              <li key={frameKey(f)} className="flex flex-wrap items-center justify-between gap-2">
                <span className="break-all">{frameLabel(f)}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => selection.remove(frameKey(f))}
                  className="min-h-9 underline"
                >
                  {en ? 'Remove' : '목록에서 제거'}
                </button>
              </li>
            ))}
          </ul>
          {pinned.length > 0 && (
            <button type="button" disabled={disabled} onClick={selection.clear} className="min-h-9 underline">
              {en ? 'Clear all frames' : '담은 프레임 모두 지우기'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
