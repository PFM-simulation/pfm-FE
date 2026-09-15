'use client';

import { useRef, type ReactNode } from 'react';
import { usePersistentWorkbenchDisclosure } from './usePersistentWorkbenchDisclosure';
import { WORKBENCH_DISCLOSURE_KEYS } from './workbenchPreferencesStorage';
import {
  CheckCircle2,
  FileUp,
  Loader2,
  MessageSquareText,
  SlidersHorizontal,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ParameterNavigationRenderProps {
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}

interface ParametersWorkbenchViewProps {
  layoutPersistenceEnabled?: boolean;
  parameterNavigation: (props: ParameterNavigationRenderProps) => ReactNode;
  parameterPanel: ReactNode;
  inputPayloadImportError: ReactNode;
  hasParameters: boolean;
  isLoading: boolean;
  isSaveParametersDisabled: boolean;
  isSaveParametersPending: boolean;
  saveParametersBlockedReason?: string;
  onSaveParameters: () => void | Promise<void>;
  onConfirmAllParameters?: () => void | Promise<void>;
  reviewParameterCount?: number;
  isConfirmParametersDisabled?: boolean;
  onCreateManualDraft: () => void | Promise<void>;
  onImportInputPayloadFile: (file: File) => void | Promise<void>;
  onShowChat: () => void;
}

export function ParametersWorkbenchView({
  layoutPersistenceEnabled = true,
  parameterNavigation,
  parameterPanel,
  inputPayloadImportError,
  hasParameters,
  isLoading,
  isSaveParametersDisabled,
  isSaveParametersPending,
  saveParametersBlockedReason,
  onSaveParameters,
  onConfirmAllParameters,
  reviewParameterCount = 0,
  isConfirmParametersDisabled = false,
  onCreateManualDraft,
  onImportInputPayloadFile,
  onShowChat,
}: ParametersWorkbenchViewProps) {
  const { t, language } = useOptionalLanguage();
  const inputPayloadFileRef = useRef<HTMLInputElement>(null);
  const [isParameterNavigationExpanded, setIsParameterNavigationExpanded] = usePersistentWorkbenchDisclosure(
    WORKBENCH_DISCLOSURE_KEYS.parameterNavigation, true, layoutPersistenceEnabled,
  );
  const isParameterNavigationCollapsed = !isParameterNavigationExpanded;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)]">
      <div className="min-h-0 flex-1 overflow-hidden">
        {hasParameters ? (
          <div
            className={cn(
              'grid h-full min-h-0 min-w-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] bg-[var(--pfm-surface,#fff)] md:grid-rows-1',
              isParameterNavigationCollapsed
                ? 'md:grid-cols-[3.75rem_minmax(0,1fr)]'
                : 'md:grid-cols-[9rem_minmax(0,1fr)]',
            )}
          >
            <aside className="min-h-0 overflow-hidden border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] md:border-b-0 md:border-r">
              {parameterNavigation({
                collapsed: isParameterNavigationCollapsed,
                onCollapsedChange: collapsed => setIsParameterNavigationExpanded(!collapsed),
              })}
            </aside>
            <div className="min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-y-contain">
              {parameterPanel}
            </div>
          </div>
        ) : (
          <div className="flex h-full min-h-full flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-[var(--pfm-surface,#fff)] px-5 py-8 text-center">
            <SlidersHorizontal className="h-7 w-7 text-primary" aria-hidden="true" />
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
        <div className="shrink-0 border-t border-[var(--pfm-border,#d9e2ec)] bg-[color:var(--pfm-surface,#fff)] px-[var(--page-gutter)] py-[var(--spacing-sm)]">
          <div className="flex w-full flex-col gap-[var(--spacing-xs)] sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1 empty:hidden">
              {isSaveParametersDisabled && saveParametersBlockedReason && (
                <p
                  id="pfm-parameters-save-reason"
                  className="break-words text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]"
                >
                  {saveParametersBlockedReason}
                </p>
              )}
            </div>
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto sm:shrink-0">
              {onConfirmAllParameters && <Button type="button" variant="outline"
                className="min-w-0 flex-1 whitespace-normal px-2 text-xs sm:flex-none sm:px-4 sm:text-sm"
                disabled={isLoading || isConfirmParametersDisabled || reviewParameterCount === 0}
                title={language === 'ko' ? '서버에 저장된 검토 대상을 확인합니다. 미저장 값은 저장하지 않습니다.' : 'Confirms saved parameters. Unsaved edits are not saved.'}
                onClick={() => void onConfirmAllParameters()}>
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {language === 'ko' ? '전체 파라미터 컨펌' : 'Confirm all parameters'} ({reviewParameterCount})
              </Button>}
              <Button
                type="button"
                className="min-w-0 flex-1 shrink-0 whitespace-normal px-3 font-medium sm:flex-none"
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
