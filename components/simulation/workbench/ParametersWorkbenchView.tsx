'use client';

import { useRef, type ReactNode } from 'react';
import {
  FileUp,
  Loader2,
  MessageSquareText,
  Play,
  SlidersHorizontal,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';

interface ParametersWorkbenchViewProps {
  parameterNavigation: ReactNode;
  parameterPanel: ReactNode;
  inputPayloadImportError: ReactNode;
  hasParameters: boolean;
  canStartSimulation: boolean;
  isLoading: boolean;
  isSaveParametersDisabled: boolean;
  isSaveParametersPending: boolean;
  saveParametersBlockedReason?: string;
  isStartSimulationPending: boolean;
  isEditing: boolean;
  missingFields: string[];
  runBlockedReason?: string;
  onStartSimulation: () => void | Promise<void>;
  onSaveParameters: () => void | Promise<void>;
  onCreateManualDraft: () => void | Promise<void>;
  onImportInputPayloadFile: (file: File) => void | Promise<void>;
  onShowChat: () => void;
}

export function ParametersWorkbenchView({
  parameterNavigation,
  parameterPanel,
  inputPayloadImportError,
  hasParameters,
  canStartSimulation,
  isLoading,
  isSaveParametersDisabled,
  isSaveParametersPending,
  saveParametersBlockedReason,
  isStartSimulationPending,
  isEditing,
  missingFields,
  runBlockedReason,
  onStartSimulation,
  onSaveParameters,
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
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)]">
      <div className="min-h-0 flex-1 overflow-hidden">
        {hasParameters ? (
          <div className="grid h-full min-h-0 min-w-0 grid-cols-[10rem_minmax(0,1fr)] bg-[var(--pfm-surface,#fff)] max-md:grid-cols-1 max-md:grid-rows-[auto_minmax(0,1fr)]">
            <aside className="min-h-0 overflow-hidden border-r border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] max-md:border-b max-md:border-r-0">
              {parameterNavigation}
            </aside>
            <div className="min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-y-contain">
              {parameterPanel}
            </div>
          </div>
        ) : (
          <div className="flex h-full min-h-full flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-[var(--pfm-surface,#fff)] px-5 py-8 text-center">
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

      {hasParameters && (
        <div className="shrink-0 border-t border-[var(--pfm-border,#d9e2ec)] bg-[color:var(--pfm-surface,#fff)] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-4">
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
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
              {isSaveParametersDisabled && saveParametersBlockedReason && (
                <p
                  id="pfm-parameters-save-reason"
                  className="break-words text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]"
                >
                  {saveParametersBlockedReason}
                </p>
              )}
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Button
                type="button"
                className="min-h-11 flex-1 shrink-0 px-5 font-semibold sm:flex-none"
                disabled={isSaveParametersDisabled}
                onClick={() => void onSaveParameters()}
                aria-describedby={isSaveParametersDisabled && saveParametersBlockedReason
                  ? 'pfm-parameters-save-reason'
                  : undefined}
              >
                {isSaveParametersPending
                  ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  : null}
                {isSaveParametersPending
                  ? t('simulation2.parameters.saving')
                  : t('simulation2.parameters.save')}
              </Button>
              <Button
                type="button"
                className="min-h-11 flex-1 shrink-0 bg-[var(--pfm-primary,#07539a)] px-5 font-semibold text-white hover:brightness-95 sm:flex-none"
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
        </div>
      )}
    </div>
  );
}
