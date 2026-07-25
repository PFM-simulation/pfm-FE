import { useId, useState } from 'react';

import { AlertTriangle, CheckCircle2 } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  normalizeApiError,
  type ValidationErrorItem,
} from '@/lib/api/errors';
import {
  extractLabSimulationParameterKeyFromValidationPath,
  LAB_SIMULATION_PARAMETER_CATEGORIES,
  type LabSimulationParameterKey,
} from '@/lib/api/labSimulationParameterCatalog';
import { cn } from '@/lib/utils';

import type {
  EditableSimulationParameters,
  ManualParameterValue,
  WorkflowState,
} from './workflowTypes';
import styles from './ParameterPanel.module.css';

function formatManualParameterValue(value: ManualParameterValue | undefined): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function getValidationMessages(
  errors: ValidationErrorItem[],
  key: LabSimulationParameterKey,
): string[] {
  return Array.from(new Set(
    errors
      .filter(error => extractLabSimulationParameterKeyFromValidationPath(error.field) === key)
      .map(error => error.message.trim())
      .filter(Boolean),
  ));
}

function getRawValidationFields(
  details: Record<string, unknown> | undefined,
): string[] {
  if (!Array.isArray(details?.invalidFields)) return [];
  return details.invalidFields.filter((field): field is string => typeof field === 'string');
}

function getRawValidationErrors(
  details: Record<string, unknown> | undefined,
): ValidationErrorItem[] {
  if (!Array.isArray(details?.validationErrors)) return [];
  return details.validationErrors.flatMap((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return [];
    const record = item as Record<string, unknown>;
    if (typeof record.field !== 'string' || typeof record.message !== 'string') return [];
    return [{
      field: record.field,
      message: record.message,
      ...(typeof record.sourceField === 'string' ? { sourceField: record.sourceField } : {}),
    }];
  });
}

function isVisibleParameterWarning(field: string | undefined): boolean {
  if (!field) return true;

  const hasParameterSegment = field
    .split('.')
    .map(segment => segment.trim())
    .includes('parameters');

  return !hasParameterSegment
    || extractLabSimulationParameterKeyFromValidationPath(field) !== null;
}

interface ParameterPanelProps {
  editableParams: EditableSimulationParameters;
  autoFocusFirstParameter?: boolean;
  hasUnsavedChanges: boolean;
  validationErrorDetails: WorkflowState['errorDetails'] | null;
  displayMissingFields: string[];
  manualParameterInputs: Record<string, string>;
  hasInvalidParameterDraft: boolean;
  invalidExtraParameterKeys: string[];
  isLoading: boolean;
  isSubmissionLocked?: boolean;
  warnings: WorkflowState['warnings'];
  onExtraParameterChange: (key: LabSimulationParameterKey, rawValue: string) => void;
  onSaveParameters: () => void | Promise<void>;
}

export function ParameterPanel({
  editableParams,
  autoFocusFirstParameter = false,
  hasUnsavedChanges,
  validationErrorDetails,
  displayMissingFields,
  manualParameterInputs,
  hasInvalidParameterDraft,
  invalidExtraParameterKeys,
  isLoading,
  isSubmissionLocked = false,
  warnings,
  onExtraParameterChange,
  onSaveParameters,
}: ParameterPanelProps) {
  const { language, t } = useOptionalLanguage();
  const fieldIdPrefix = useId();
  const draftErrorId = `${fieldIdPrefix}-draft-error`;
  const [expandedParameterCategories, setExpandedParameterCategories] = useState<string[]>([
    LAB_SIMULATION_PARAMETER_CATEGORIES[0].id,
  ]);
  const normalizedValidationError = validationErrorDetails
    ? normalizeApiError(validationErrorDetails)
    : null;
  const validationInvalidFields = [
    ...(normalizedValidationError?.category === 'validation'
      ? normalizedValidationError.invalidFields
      : []),
    ...getRawValidationFields(validationErrorDetails?.details),
  ];
  const validationErrors = [
    ...(normalizedValidationError?.category === 'validation'
      ? normalizedValidationError.validationErrors
      : []),
    ...getRawValidationErrors(validationErrorDetails?.details),
  ];
  const validationUserMessage = normalizedValidationError?.category === 'validation'
    ? normalizedValidationError.userMessage
    : validationErrorDetails?.message ?? '';
  const visibleWarnings = warnings.filter(warning => (
    isVisibleParameterWarning(warning.field)
  ));
  const missingParameterKeys = Array.from(new Set(
    displayMissingFields
      .map(extractLabSimulationParameterKeyFromValidationPath)
      .filter((key): key is LabSimulationParameterKey => key !== null),
  ));
  const validationParameterKeys = new Set(
    [
      ...validationInvalidFields,
      ...validationErrors.map(error => error.field),
    ]
      .map(extractLabSimulationParameterKeyFromValidationPath)
      .filter((key): key is LabSimulationParameterKey => key !== null),
  );

  const formatWarningValue = (value: unknown) => {
    if (typeof value === 'string') return value;
    if (value === null) return 'null';
    if (value === undefined) return '';
    try {
      return typeof value === 'object' ? JSON.stringify(value) : String(value);
    } catch {
      return String(value);
    }
  };

  return (
    <section
      className={cn(
        styles.parameterContainer,
        'min-w-0 w-full overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--pfm-border,#e2e8f0)] pb-3">
        <h3 className="text-sm font-semibold tracking-tight">{t('simulation2.parameters.editorTitle')}</h3>
        <div
          className={cn(
            'inline-flex min-h-6 items-center gap-1.5 rounded-full px-2 text-xs font-medium',
            hasUnsavedChanges
              ? 'bg-amber-50 text-amber-800'
              : 'bg-emerald-50 text-emerald-700',
          )}
          role="status"
          aria-live="polite"
        >
          {hasUnsavedChanges ? (
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {hasUnsavedChanges
            ? t('simulation2.parameters.modifiedParameters')
            : t('simulation2.parameters.appliedParameters')}
        </div>
      </div>

      <div className="space-y-3 pt-4">
        {visibleWarnings.length > 0 && (
          <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {language === 'ko' ? '파라미터 경고' : 'Parameter warnings'}
            </div>
            <ul className="mt-2 space-y-2">
              {visibleWarnings.map((warning, index) => (
                <li key={`${warning.field ?? 'parameter'}-${index}`}>
                  <p>{warning.message}</p>
                  {(warning.field || warning.from !== undefined || warning.to !== undefined) && (
                    <p className="break-words text-amber-800">
                      {warning.field && <span className="font-medium">{warning.field}</span>}
                      {warning.field && (warning.from !== undefined || warning.to !== undefined) ? ': ' : ''}
                      {warning.from !== undefined && <span>{formatWarningValue(warning.from)}</span>}
                      {warning.from !== undefined && warning.to !== undefined ? ' → ' : ''}
                      {warning.to !== undefined && <span>{formatWarningValue(warning.to)}</span>}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {validationErrorDetails && (
          <ApiErrorNotice error={validationErrorDetails} compact />
        )}

        {hasInvalidParameterDraft && (
          <div
            id={draftErrorId}
            className="rounded-[var(--pfm-radius-control,0.5rem)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            role="alert"
          >
            {t('simulation2.parameters.numericDraftError')}
          </div>
        )}

        {missingParameterKeys.length > 0 && (
          <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <p className="font-semibold">
              {language === 'ko' ? '입력이 필요한 파라미터' : 'Parameters requiring input'}
            </p>
            <p className="mt-1 break-words">{missingParameterKeys.join(', ')}</p>
          </div>
        )}

        <Accordion
          type="multiple"
          value={expandedParameterCategories}
          onValueChange={setExpandedParameterCategories}
          className="overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)]"
          aria-label="Simulation parameters"
        >
          {LAB_SIMULATION_PARAMETER_CATEGORIES.map((category, categoryIndex) => (
            <AccordionItem
              key={category.id}
              value={category.id}
              className={cn(
                styles.parameterCategoryItem,
                'border-[var(--pfm-border,#e2e8f0)] px-3 last:border-b-0',
              )}
            >
              <AccordionTrigger
                aria-label={`${category.label}, ${category.parameters.length} parameters`}
                className={cn(
                  styles.parameterCategoryTrigger,
                  'min-h-11 gap-3 py-3 text-left text-sm hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-2',
                )}
              >
                <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-1">
                  <span className="min-w-0 font-semibold">{category.label}</span>
                  <span className="shrink-0 text-xs font-normal text-[var(--pfm-text-muted,#64748b)]">
                    {category.parameters.length} parameters
                  </span>
                </span>
              </AccordionTrigger>
              <AccordionContent className="pt-1">
                <div className={cn('grid gap-3', styles.catalogParameterGrid)}>
                  {category.parameters.map(({ key, label }, parameterIndex) => {
                    const inputId = `${fieldIdPrefix}-${key}`;
                    const keyDescriptionId = `${inputId}-key`;
                    const validationMessageId = `${inputId}-validation`;
                    const isMissing = missingParameterKeys.includes(key);
                    const isDraftInvalid = invalidExtraParameterKeys.includes(key);
                    const isBackendInvalid = validationParameterKeys.has(key);
                    const isInvalid = isMissing || isDraftInvalid || isBackendInvalid;
                    const validationMessages = getValidationMessages(validationErrors, key);
                    const describedBy = [
                      keyDescriptionId,
                      isDraftInvalid ? draftErrorId : null,
                      isBackendInvalid ? validationMessageId : null,
                    ].filter(Boolean).join(' ');

                    return (
                      <div key={key} className="min-w-0 space-y-1.5">
                        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                          <Label
                            htmlFor={inputId}
                            className="min-w-0 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]"
                          >
                            {label}
                          </Label>
                          <code
                            id={keyDescriptionId}
                            className="max-w-full break-all rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-inset,#f1f5f9)] px-1.5 py-0.5 font-mono text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)] [overflow-wrap:anywhere]"
                          >
                            {key}
                          </code>
                        </div>
                        <Input
                          id={inputId}
                          name={`parameters.${key}`}
                          type="text"
                          inputMode="text"
                          value={manualParameterInputs[key] ?? formatManualParameterValue(editableParams.values[key])}
                          onChange={event => onExtraParameterChange(key, event.target.value)}
                          autoFocus={autoFocusFirstParameter && categoryIndex === 0 && parameterIndex === 0}
                          aria-invalid={isInvalid || undefined}
                          aria-describedby={describedBy}
                          className={cn(
                            'h-9 text-sm [@media(pointer:coarse)]:h-11',
                            isInvalid && 'border-destructive focus-visible:ring-destructive',
                          )}
                        />
                        {isBackendInvalid && (
                          <div
                            id={validationMessageId}
                            role="alert"
                            className="space-y-1 text-xs text-destructive"
                          >
                            {(validationMessages.length > 0
                              ? validationMessages
                              : [validationUserMessage]
                            ).filter(Boolean).map(message => <p key={message}>{message}</p>)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <div className="flex justify-end border-t border-[var(--pfm-border,#e2e8f0)] pt-4">
          <Button
            type="button"
            className="h-10 min-w-28 text-sm [@media(pointer:coarse)]:h-12"
            disabled={
              isLoading
              || isSubmissionLocked
              || !hasUnsavedChanges
              || hasInvalidParameterDraft
            }
            onClick={() => void onSaveParameters()}
          >
            {isLoading ? t('simulation2.parameters.saving') : t('simulation2.parameters.save')}
          </Button>
        </div>
      </div>
    </section>
  );
}
