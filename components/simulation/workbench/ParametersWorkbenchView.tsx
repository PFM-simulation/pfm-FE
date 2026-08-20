'use client';

import { useRef, type ReactNode } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  MessageSquareText,
  Play,
  SlidersHorizontal,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { PfmStatusCallout } from '@/components/simulation/results/ResultPresentation';
import { Button } from '@/components/ui/button';

interface ParametersWorkbenchViewProps {
  parameterPanel: ReactNode;
  inputFileCard: ReactNode;
  inputPayloadImportError: ReactNode;
  hasParameters: boolean;
  canStartSimulation: boolean;
  isLoading: boolean;
  isStartSimulationPending: boolean;
  isEditing: boolean;
  missingFields: string[];
  runBlockedReason?: string;
  onStartSimulation: () => void | Promise<void>;
  onCreateManualDraft: () => void | Promise<void>;
  onImportInputPayloadFile: (file: File) => void | Promise<void>;
  onShowChat: () => void;
}

export function ParametersWorkbenchView({
  parameterPanel,
  inputFileCard,
  inputPayloadImportError,
  hasParameters,
  canStartSimulation,
  isLoading,
  isStartSimulationPending,
  isEditing,
  missingFields,
  runBlockedReason,
  onStartSimulation,
  onCreateManualDraft,
  onImportInputPayloadFile,
  onShowChat,
}: ParametersWorkbenchViewProps) {
  const { t } = useOptionalLanguage();
  const inputPayloadFileRef = useRef<HTMLInputElement>(null);
  const blockedReason = runBlockedReason || (isEditing
    ? t('simulation2.parameters.runBlockedUnsaved')
    : missingFields.length > 0
      ? t('simulation2.parameters.runBlockedMissing')
      : t('simulation2.toolbar.startNeedsParametersTitle'));

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[var(--pfm-radius-panel,12px)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)]">
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 py-3 sm:px-4 lg:px-5">
        <div className="mx-auto grid min-w-0 w-full max-w-5xl gap-3 pb-3">
          {hasParameters ? (
            <>
              <PfmStatusCallout
                tone={canStartSimulation ? 'success' : 'warning'}
                icon={canStartSimulation ? CheckCircle2 : AlertCircle}
                title={canStartSimulation
                  ? t('simulation2.parameters.runReady')
                  : t('simulation2.parameters.runBlocked')}
                description={canStartSimulation ? undefined : blockedReason}
              />
              <div className="min-w-0 rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-3 sm:p-4">
                {parameterPanel}
              </div>
              {inputFileCard && (
                <div className="min-w-0 rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-3 sm:p-4">
                  {inputFileCard}
                </div>
              )}
            </>
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center rounded-[var(--pfm-radius-panel,12px)] border border-dashed border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-5 py-8 text-center">
              <SlidersHorizontal className="h-7 w-7 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold">{t('simulation2.parameters.emptyTitle')}</h2>
              <p className="mt-1 max-w-md text-sm leading-6 text-[var(--pfm-text-muted,#5d6b7c)]">
                {t('simulation2.parameters.emptyDescription')}
              </p>
              <div className="mt-4 flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
                <Button
                  type="button"
                  className="min-h-11 bg-[var(--pfm-primary,#07539a)] font-semibold text-white hover:brightness-95"
                  disabled={isLoading}
                  onClick={() => void onCreateManualDraft()}
                >
                  <SlidersHorizontal className="mr-2 h-4 w-4" aria-hidden="true" />
                  {t('simulation2.parameters.manualStart')}
                </Button>
                <input
                  ref={inputPayloadFileRef}
                  type="file"
                  accept=".txt,text/plain"
                  className="sr-only"
                  disabled={isLoading}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (file) void onImportInputPayloadFile(file);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 border-[var(--pfm-border,#d9e2ec)]"
                  disabled={isLoading}
                  onClick={() => inputPayloadFileRef.current?.click()}
                >
                  <FileUp className="mr-2 h-4 w-4" aria-hidden="true" />
                  {t('simulation2.parameters.inputFileSelect')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 border-[var(--pfm-border,#d9e2ec)]"
                  onClick={onShowChat}
                >
                  <MessageSquareText className="mr-2 h-4 w-4" aria-hidden="true" />
                  {t('simulation2.tabs.chat')}
                </Button>
              </div>
              {inputPayloadImportError && (
                <div className="mt-4 w-full max-w-xl text-left">
                  {inputPayloadImportError}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {hasParameters && (
        <div className="shrink-0 border-t border-[var(--pfm-border,#d9e2ec)] bg-[color:var(--pfm-surface,#fff)] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-4">
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {/* Run 버튼의 설명은 이 문단을 그대로 참조한다. 같은 문장을 sr-only 로 한 번 더 두면
                스크린리더가 문단과 버튼 설명으로 두 번 읽는다. */}
            <p
              id="pfm-parameters-run-reason"
              className={canStartSimulation ? 'text-xs' : 'break-words text-xs leading-5'}
              style={{
                color: canStartSimulation
                  ? 'var(--pfm-status-success, #166a4f)'
                  : 'var(--pfm-status-warning, #a15c07)',
              }}
            >
              {canStartSimulation ? t('simulation2.parameters.runReady') : blockedReason}
            </p>
            <Button
              type="button"
              className="min-h-11 w-full shrink-0 bg-[var(--pfm-primary,#07539a)] px-5 font-semibold text-white hover:brightness-95 sm:w-auto"
              disabled={isStartSimulationPending || !canStartSimulation}
              onClick={() => void onStartSimulation()}
              aria-describedby={!canStartSimulation ? 'pfm-parameters-run-reason' : undefined}
            >
              {isStartSimulationPending
                ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                : <Play className="mr-2 h-4 w-4" aria-hidden="true" />}
              {t('simulation2.toolbar.start')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
