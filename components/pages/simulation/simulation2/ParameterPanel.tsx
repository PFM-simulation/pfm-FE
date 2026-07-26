import { useEffect, useId, useState } from 'react';

import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  normalizeApiError,
  type ValidationErrorItem,
} from '@/lib/api/errors';
import {
  extractLabSimulationParameterKeyFromValidationPath,
  LAB_SIMULATION_PARAMETER_CATEGORIES,
  type LabSimulationParameterKey,
} from '@/lib/api/labSimulationParameterCatalog';
import type { SimulationInputTemplateSummary } from '@/lib/api/simulations';
import { cn } from '@/lib/utils';

import type { EditableSimulationParameters, ManualParameterValue, WorkflowState } from './workflowTypes';
import { getCoreNumericDraftKey, isInvalidCoreNumericDraft } from './parameterNumericDraft';
import styles from './ParameterPanel.module.css';

const EMPTY_INPUT_TEMPLATE_VALUE = '__select_input_template__';
const GRID_PARAMETER_INDEX_BY_KEY: Partial<Record<LabSimulationParameterKey, number>> = {
  IMORI: 0,
  JMORI: 1,
  KMORI: 2,
};

function formatManualParameterValue(value: ManualParameterValue): string {
  if (typeof value === 'string') return value;
  if (value === null) return '';
  if (value !== null && typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function getRuntimeParameterIndexFromValidationPath(field: string): number | null {
  const match = /(?:^|\.)parameters(?:\.parameters)?(?:\.|\[)(\d+)(?:\.|\]|$)/.exec(field);
  if (!match) return null;

  const index = Number(match[1]);
  return Number.isInteger(index) && index >= 0 ? index : null;
}

interface RuntimeParameterFieldsProps {
  editableParams: EditableSimulationParameters;
  inputTemplates: SimulationInputTemplateSummary[];
  autoFocusFirstParameter: boolean;
  hasUnsavedChanges: boolean;
  validationInvalidFields: string[];
  validationErrors: ValidationErrorItem[];
  validationUserMessage: string;
  isLoading: boolean;
  isSubmissionLocked: boolean;
  onInputTemplateChange: (value: string) => void | Promise<void>;
  onRuntimeParameterValueChange: (
    parameterName: string,
    occurrence: number,
    value: string | null,
  ) => void;
  onSaveParameters: () => void | Promise<void>;
}

function RuntimeParameterFields({
  editableParams,
  inputTemplates,
  autoFocusFirstParameter,
  hasUnsavedChanges,
  validationInvalidFields,
  validationErrors,
  validationUserMessage,
  isLoading,
  isSubmissionLocked,
  onInputTemplateChange,
  onRuntimeParameterValueChange,
  onSaveParameters,
}: RuntimeParameterFieldsProps) {
  const { language, t } = useOptionalLanguage();
  const fieldIdPrefix = useId();
  const runtimeParameters = editableParams.runtimeParameters ?? [];
  const invalidParameterIndexes = new Set(
    [...validationInvalidFields, ...validationErrors.map(error => error.field)]
      .map(getRuntimeParameterIndexFromValidationPath)
      .filter((index): index is number => index !== null),
  );
  const currentTemplateIsListed = inputTemplates.some(
    template => template.inputTemplate === editableParams.inputTemplate,
  );

  return (
    <div className="space-y-4 text-sm">
      <div className="grid gap-3 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor={`${fieldIdPrefix}-runtime-template`} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.parameters.inputTemplate')}
          </Label>
          <select
            id={`${fieldIdPrefix}-runtime-template`}
            name="inputTemplate"
            value={editableParams.inputTemplate}
            disabled={isLoading || isSubmissionLocked}
            onChange={event => void onInputTemplateChange(event.target.value)}
            className="flex h-10 w-full rounded-[var(--pfm-radius-control,0.5rem)] border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11"
          >
            <option value="">{t('simulation2.parameters.selectInputTemplateOption')}</option>
            {!currentTemplateIsListed && editableParams.inputTemplate && (
              <option value={editableParams.inputTemplate}>{editableParams.inputTemplate}</option>
            )}
            {(['aluminum', 'ndfeb'] as const).map(alloyType => {
              const templates = inputTemplates.filter(template => template.alloyType === alloyType);
              if (templates.length === 0) return null;

              return (
                <optgroup key={alloyType} label={alloyType === 'aluminum' ? 'Aluminum' : 'NdFeB'}>
                  {templates.map(template => (
                    <option key={template.inputTemplate} value={template.inputTemplate}>
                      {template.inputTemplate}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </div>
        <dl className="min-w-32 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface,#fff)] px-3 py-2 text-xs">
          <dt className="text-[var(--pfm-text-muted,#64748b)]">
            {language === 'ko' ? '합금 계열' : 'Alloy family'}
          </dt>
          <dd className="mt-0.5 font-medium">{editableParams.alloyType ?? '—'}</dd>
        </dl>
      </div>

      <Accordion
        type="single"
        defaultValue="runtime-parameters"
        collapsible
        className="overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)]"
        aria-label="Simulation parameters"
      >
        <AccordionItem value="runtime-parameters" className="border-0 px-3">
          <AccordionTrigger
            aria-label={`Lab parameters, ${runtimeParameters.length} parameters`}
            className="min-h-11 gap-3 py-3 text-left text-sm hover:no-underline focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-2"
          >
            <span className="flex min-w-0 flex-1 items-center justify-between gap-3 pr-1">
              <span className="font-semibold">
                {language === 'ko' ? 'Lab 파라미터' : 'Lab parameters'}
              </span>
              <span className="shrink-0 text-xs font-normal text-[var(--pfm-text-muted,#64748b)]">
                {runtimeParameters.length} parameters
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent className="pt-1">
            <div className={cn('grid gap-3', styles.catalogParameterGrid)}>
              {runtimeParameters.map((parameter, index) => {
                const inputId = `${fieldIdPrefix}-runtime-parameter-${index}`;
                const errorId = `${inputId}-error`;
                const isInvalid = invalidParameterIndexes.has(index);
                const messages = Array.from(new Set(
                  validationErrors
                    .filter(error => getRuntimeParameterIndexFromValidationPath(error.field) === index)
                    .map(error => error.message.trim())
                    .filter(Boolean),
                ));

                return (
                  <div
                    key={`${parameter.parameterName}\u0000${parameter.occurrence}`}
                    className="min-w-0 space-y-1.5"
                  >
                    <Label
                      htmlFor={inputId}
                      className="min-w-0 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]"
                    >
                      {parameter.parameterName} ({language === 'ko' ? '순번' : 'occurrence'} {parameter.occurrence})
                    </Label>
                    <Input
                      id={inputId}
                      name={`parameters.${index}.value`}
                      type="text"
                      inputMode="text"
                      value={parameter.value ?? ''}
                      autoFocus={autoFocusFirstParameter && index === 0}
                      aria-invalid={isInvalid || undefined}
                      aria-describedby={isInvalid ? errorId : undefined}
                      onChange={event => onRuntimeParameterValueChange(
                        parameter.parameterName,
                        parameter.occurrence,
                        event.target.value === '' ? null : event.target.value,
                      )}
                      className={cn(
                        'h-9 text-sm [@media(pointer:coarse)]:h-11',
                        isInvalid && 'border-destructive focus-visible:ring-destructive',
                      )}
                    />
                    {isInvalid && (
                      <div id={errorId} role="alert" className="space-y-1 text-xs text-destructive">
                        {(messages.length > 0 ? messages : [validationUserMessage])
                          .filter(Boolean)
                          .map(message => <p key={message}>{message}</p>)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <div className="flex justify-end border-t border-[var(--pfm-border,#e2e8f0)] pt-4">
        <Button
          type="button"
          className="h-10 min-w-28 text-sm [@media(pointer:coarse)]:h-12"
          disabled={
            isLoading
            || isSubmissionLocked
            || !hasUnsavedChanges
            || !editableParams.inputTemplate
          }
          onClick={() => void onSaveParameters()}
        >
          {isLoading ? t('simulation2.parameters.saving') : t('simulation2.parameters.save')}
        </Button>
      </div>
    </div>
  );
}

interface EditableParameterFieldsProps {
  editableParams: EditableSimulationParameters;
  inputTemplates: SimulationInputTemplateSummary[];
  autoFocusAlloySystem: boolean;
  hasUnsavedChanges: boolean;
  displayMissingFields: string[];
  getParameterInputClass: (field: string, baseClass?: string) => string;
  isParameterFieldInvalid: (field: string) => boolean;
  validationInvalidFields: string[];
  validationErrors: ValidationErrorItem[];
  validationUserMessage: string;
  numericDraftDescriptionId: string;
  manualParameterInputs: Record<string, string>;
  hasInvalidNumericDraft: boolean;
  invalidExtraParameterKeys: string[];
  isLoading: boolean;
  isSubmissionLocked: boolean;
  mpiPartition: unknown[] | null;
  expectedProcessCount: number | null;
  onAlloySystemChange: (value: string) => void;
  onSolventChange: (value: string) => void;
  onSoluteElementChange: (previousElement: string, nextElement: string) => void;
  onSoluteWeightChange: (element: string, value: string) => void;
  onAddSolute: () => void;
  onRemoveSolute: (element: string) => void;
  onCoolingRateChange: (value: string) => void;
  onDimensionChange: (value: string) => void;
  onGridSizeChange: (index: number, value: string) => void;
  onInputTemplateChange: (value: EditableSimulationParameters['inputTemplate']) => void | Promise<void>;
  onSimulationTypeChange: (value: EditableSimulationParameters['simulationType']) => void;
  onExtraParameterChange: (key: LabSimulationParameterKey, rawValue: string) => void;
  onSaveParameters: () => void | Promise<void>;
}

function EditableParameterFields({
  editableParams,
  inputTemplates,
  autoFocusAlloySystem,
  hasUnsavedChanges,
  displayMissingFields,
  getParameterInputClass,
  isParameterFieldInvalid,
  validationInvalidFields,
  validationErrors,
  validationUserMessage,
  numericDraftDescriptionId,
  manualParameterInputs,
  hasInvalidNumericDraft,
  invalidExtraParameterKeys,
  isLoading,
  isSubmissionLocked,
  mpiPartition,
  expectedProcessCount,
  onAlloySystemChange,
  onSolventChange,
  onSoluteElementChange,
  onSoluteWeightChange,
  onAddSolute,
  onRemoveSolute,
  onCoolingRateChange,
  onDimensionChange,
  onGridSizeChange,
  onInputTemplateChange,
  onSimulationTypeChange,
  onExtraParameterChange,
  onSaveParameters,
}: EditableParameterFieldsProps) {
  const { t } = useOptionalLanguage();
  const fieldIdPrefix = useId();
  const [showAllMissingFields, setShowAllMissingFields] = useState(false);
  const [expandedParameterCategories, setExpandedParameterCategories] = useState<string[]>([
    LAB_SIMULATION_PARAMETER_CATEGORIES[0].id,
  ]);
  const soluteEntries = Object.entries(editableParams.composition.solutes);
  const getFieldId = (field: string) => `${fieldIdPrefix}-${field}`;
  const uniqueMissingFields = Array.from(new Set(displayMissingFields));
  const normalizeFieldPath = (field: string) => field
    .replace(/^(parameters|simulation)\./, '')
    .split('.')
    .filter(Boolean)
    .map(segment => segment.replace(/[^a-zA-Z0-9]/g, '').toLowerCase())
    .join('.');
  const getFieldAliases = (field: string) => {
    const aliases: Record<string, string[]> = {
      alloy_system: ['alloy_system', 'alloySystem'],
      composition: ['composition', 'composition.solvent', 'composition.solutes'],
      dimension: ['dimension'],
      input_template: ['input_template', 'inputTemplate'],
      simulation_type: ['simulation_type', 'simulationType'],
    };

    const catalogKey = extractLabSimulationParameterKeyFromValidationPath(field);
    if (catalogKey) {
      return [catalogKey, `parameters.${catalogKey}`];
    }

    return aliases[field] ?? [field];
  };
  const getMatchingMissingField = (field: string) => {
    const catalogKey = extractLabSimulationParameterKeyFromValidationPath(field);
    if (catalogKey) {
      return uniqueMissingFields.find(
        missingField => (
          extractLabSimulationParameterKeyFromValidationPath(missingField) === catalogKey
        ),
      );
    }

    const aliases = getFieldAliases(field).map(normalizeFieldPath);
    return uniqueMissingFields.find((missingField) => {
      const normalizedMissingField = normalizeFieldPath(missingField);
      return aliases.some(alias => (
        normalizedMissingField === alias
        || normalizedMissingField.startsWith(`${alias}.`)
        || alias.startsWith(`${normalizedMissingField}.`)
      ));
    });
  };
  const matchesValidationField = (candidate: string, field: string) => {
    const candidateCatalogKey = extractLabSimulationParameterKeyFromValidationPath(candidate);
    const fieldCatalogKey = extractLabSimulationParameterKeyFromValidationPath(field);
    if (candidateCatalogKey || fieldCatalogKey) {
      return candidateCatalogKey !== null && candidateCatalogKey === fieldCatalogKey;
    }

    const normalizedCandidate = normalizeFieldPath(candidate);
    return getFieldAliases(field)
      .map(normalizeFieldPath)
      .some(alias => (
        normalizedCandidate === alias
        || normalizedCandidate.startsWith(`${alias}.`)
        || alias.startsWith(`${normalizedCandidate}.`)
      ));
  };
  const getValidationMessages = (field: string) => Array.from(new Set(
    validationErrors
      .filter(item => matchesValidationField(item.field, field))
      .map(item => item.message.trim())
      .filter(Boolean),
  ));
  const isBackendValidationFieldInvalid = (field: string) => (
    validationInvalidFields.some(candidate => matchesValidationField(candidate, field))
    || validationErrors.some(item => matchesValidationField(item.field, field))
  );
  const getValidationMessageId = (field: string) => (
    getFieldId(`validation-${field.replace(/[^a-zA-Z0-9]+/g, '-')}`)
  );
  const renderValidationMessages = (field: string, className?: string) => {
    if (!isBackendValidationFieldInvalid(field)) return null;
    const messages = getValidationMessages(field);
    const visibleMessages = messages.length > 0 ? messages : [validationUserMessage];

    return (
      <div
        id={getValidationMessageId(field)}
        role="alert"
        className={cn('space-y-1 text-xs text-destructive', className)}
      >
        {visibleMessages.map(message => <p key={message}>{message}</p>)}
      </div>
    );
  };
  const isNumericFieldInvalid = (numericField?: string) => {
    if (!numericField) return false;
    const key = getCoreNumericDraftKey(numericField);
    const rawValue = manualParameterInputs[key];
    return rawValue !== undefined && isInvalidCoreNumericDraft(key, rawValue);
  };
  const getNumericFieldValue = (numericField: string, fallback: number | null) => (
    manualParameterInputs[getCoreNumericDraftKey(numericField)]
      ?? (fallback === null ? '' : String(fallback))
  );
  const getNumericInputClass = (field: string, numericField: string, baseClass: string) => cn(
    getParameterInputClass(field, baseClass),
    isNumericFieldInvalid(numericField) && 'border-destructive focus-visible:ring-destructive',
  );
  const getFieldAccessibilityProps = (field: string, numericField?: string, extraParameterKey?: string) => {
    const catalogKey = extractLabSimulationParameterKeyFromValidationPath(field);
    const missingField = getMatchingMissingField(field);
    const hasValidationError = (
      (!catalogKey && getFieldAliases(field).some(isParameterFieldInvalid))
      || isBackendValidationFieldInvalid(field)
    );
    const hasNumericDraftError = isNumericFieldInvalid(numericField);
    const hasExtraParameterDraftError = extraParameterKey
      ? invalidExtraParameterKeys.includes(extraParameterKey)
      : false;
    const describedBy = [
      missingField ? getFieldId(`missing-field-${uniqueMissingFields.indexOf(missingField)}`) : null,
      hasValidationError && isBackendValidationFieldInvalid(field)
        ? getValidationMessageId(field)
        : null,
      hasNumericDraftError || hasExtraParameterDraftError ? numericDraftDescriptionId : null,
    ].filter((id): id is string => Boolean(id));

    return {
      'aria-invalid': missingField || hasValidationError || hasNumericDraftError || hasExtraParameterDraftError ? true : undefined,
      'aria-describedby': describedBy.length > 0 ? describedBy.join(' ') : undefined,
    };
  };
  const getCatalogParameterNumericField = (key: LabSimulationParameterKey) => {
    if (key === 'COOLRATE') return 'coolingRate';
    const gridIndex = GRID_PARAMETER_INDEX_BY_KEY[key];
    return typeof gridIndex === 'number' ? `gridSize.${gridIndex}` : undefined;
  };
  const getCatalogParameterValue = (key: LabSimulationParameterKey) => {
    if (key === 'COOLRATE') {
      return getNumericFieldValue('coolingRate', editableParams.coolingRate);
    }

    const gridIndex = GRID_PARAMETER_INDEX_BY_KEY[key];
    if (typeof gridIndex === 'number') {
      return getNumericFieldValue(`gridSize.${gridIndex}`, editableParams.gridSize[gridIndex]);
    }

    const value = editableParams.extraParameters[key];
    return manualParameterInputs[key]
      ?? (value === undefined ? '' : formatManualParameterValue(value));
  };
  const getCatalogParameterAccessibilityProps = (key: LabSimulationParameterKey) => {
    const field = `parameters.${key}`;
    const keyDescriptionId = getFieldId(`catalog-${key}-key`);
    const accessibilityProps = getFieldAccessibilityProps(
      field,
      getCatalogParameterNumericField(key),
      key,
    );
    const describedBy = [
      keyDescriptionId,
      accessibilityProps['aria-describedby'],
    ].filter((id): id is string => Boolean(id));

    return {
      ...accessibilityProps,
      'aria-describedby': describedBy.join(' '),
    };
  };
  const getCatalogParameterInputClass = (key: LabSimulationParameterKey) => {
    const field = `parameters.${key}`;
    const numericField = getCatalogParameterNumericField(key);
    const isInvalid = Boolean(
      getMatchingMissingField(field)
      || isBackendValidationFieldInvalid(field)
      || (numericField && isNumericFieldInvalid(numericField))
      || invalidExtraParameterKeys.includes(key),
    );

    return cn(
      'h-9 min-w-0 text-sm [@media(pointer:coarse)]:h-11',
      isInvalid && 'border-destructive focus-visible:ring-destructive',
    );
  };
  const handleCatalogParameterChange = (
    key: LabSimulationParameterKey,
    rawValue: string,
  ) => {
    if (key === 'COOLRATE') {
      onCoolingRateChange(rawValue);
      return;
    }

    const gridIndex = GRID_PARAMETER_INDEX_BY_KEY[key];
    if (typeof gridIndex === 'number') {
      onGridSizeChange(gridIndex, rawValue);
      return;
    }

    onExtraParameterChange(key, rawValue);
  };
  const missingFieldPreviewCount = 4;
  const visibleMissingFields = showAllMissingFields
    ? uniqueMissingFields
    : uniqueMissingFields.slice(0, missingFieldPreviewCount);
  const hiddenMissingFields = showAllMissingFields
    ? []
    : uniqueMissingFields.slice(missingFieldPreviewCount);

  const inputTemplateAccessibility = getFieldAccessibilityProps('input_template');
  const invalidCatalogCategoryIds = LAB_SIMULATION_PARAMETER_CATEGORIES
    .filter(category => category.parameters.some(({ key }) => {
      const field = `parameters.${key}`;
      const numericField = getCatalogParameterNumericField(key);

      return Boolean(
        getMatchingMissingField(field)
        || isBackendValidationFieldInvalid(field)
        || (numericField && isNumericFieldInvalid(numericField))
        || invalidExtraParameterKeys.includes(key),
      );
    }))
    .map(category => category.id);
  const invalidCatalogCategorySignature = invalidCatalogCategoryIds.join('|');

  useEffect(() => {
    if (!invalidCatalogCategorySignature) return;

    setExpandedParameterCategories((currentCategories) => {
      const invalidCategories = invalidCatalogCategorySignature.split('|');
      const nextCategories = Array.from(new Set([
        ...currentCategories,
        ...invalidCategories,
      ]));

      return nextCategories.length === currentCategories.length
        ? currentCategories
        : nextCategories;
    });
  }, [invalidCatalogCategorySignature]);

  return (
    <div className="space-y-4 text-sm">
      <div className="rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-3 py-2 text-xs text-[var(--pfm-text-muted,#64748b)]">
        {hasUnsavedChanges
          ? t('simulation2.parameters.modifiedHint')
          : t('simulation2.parameters.appliedHint')}
      </div>

      {uniqueMissingFields.length > 0 && (
        <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
          <p>{t('simulation2.parameters.requiredPrefix')}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {visibleMissingFields.map((field) => (
              <li key={field} id={getFieldId(`missing-field-${uniqueMissingFields.indexOf(field)}`)}>{field}</li>
            ))}
          </ul>
          {hiddenMissingFields.map(field => (
            <span
              key={field}
              id={getFieldId(`missing-field-${uniqueMissingFields.indexOf(field)}`)}
              className="sr-only"
            >
              {field}
            </span>
          ))}
          {uniqueMissingFields.length > missingFieldPreviewCount && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-2 h-8 px-2 text-xs text-red-800 hover:bg-red-100 hover:text-red-950 [@media(pointer:coarse)]:h-11"
              onClick={() => setShowAllMissingFields(value => !value)}
              aria-expanded={showAllMissingFields}
            >
              {showAllMissingFields
                ? t('simulation2.parameters.missingShowLess')
                : `${t('simulation2.parameters.missingShowAll')} (${uniqueMissingFields.length})`}
            </Button>
          )}
        </div>
      )}

      {mpiPartition && (
        <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {t('simulation2.parameters.mpiDetected')} {mpiPartition.length}
          {t('simulation2.parameters.mpiNodesSuffix')}
          {typeof expectedProcessCount === 'number'
            ? `, ${t('simulation2.parameters.expectedProcesses')} ${expectedProcessCount}${t('simulation2.parameters.processSuffix')}`
            : ''}
          {t('simulation2.parameters.mpiRunSuffix')}
        </div>
      )}

      <div className={cn('grid gap-3', styles.twoColumnGrid)}>
        <div className="space-y-1.5">
          <Label htmlFor={getFieldId('input-template')} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.parameters.inputTemplate')}
          </Label>
          <Select
            name="inputTemplate"
            value={editableParams.inputTemplate || EMPTY_INPUT_TEMPLATE_VALUE}
            onValueChange={(value) => (
              onInputTemplateChange(
                value === EMPTY_INPUT_TEMPLATE_VALUE
                  ? ''
                  : value as EditableSimulationParameters['inputTemplate'],
              )
            )}
          >
            <SelectTrigger
              id={getFieldId('input-template')}
              className={cn(
                'h-9 border-[var(--pfm-border,#e2e8f0)] text-sm [@media(pointer:coarse)]:h-11',
                isBackendValidationFieldInvalid('input_template')
                && 'border-destructive focus-visible:ring-destructive',
              )}
              {...inputTemplateAccessibility}
              aria-invalid={
                inputTemplateAccessibility['aria-invalid']
                || undefined
              }
            >
              <SelectValue placeholder={t('simulation2.parameters.selectInputTemplate')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={EMPTY_INPUT_TEMPLATE_VALUE}>
                {t('simulation2.parameters.selectInputTemplateOption')}
              </SelectItem>
              <SelectGroup>
                <SelectLabel>Aluminum</SelectLabel>
                {inputTemplates
                  .filter(template => template.alloyType === 'aluminum')
                  .map(template => (
                    <SelectItem key={template.inputTemplate} value={template.inputTemplate}>
                      {template.inputTemplate}
                    </SelectItem>
                  ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>NdFeB</SelectLabel>
                {inputTemplates
                  .filter(template => template.alloyType === 'ndfeb')
                  .map(template => (
                    <SelectItem key={template.inputTemplate} value={template.inputTemplate}>
                      {template.inputTemplate}
                    </SelectItem>
                  ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {renderValidationMessages('input_template')}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={getFieldId('alloy-system')} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.parameters.alloySystem')}
          </Label>
          <Input
            id={getFieldId('alloy-system')}
            name="alloySystem"
            autoFocus={autoFocusAlloySystem}
            value={editableParams.alloySystem}
            onChange={(event) => onAlloySystemChange(event.target.value)}
            className={getParameterInputClass('alloy_system', 'h-9 text-sm [@media(pointer:coarse)]:h-11')}
            placeholder={t('simulation2.parameters.alloyPlaceholder')}
            {...getFieldAccessibilityProps('alloy_system')}
          />
          {renderValidationMessages('alloy_system')}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={getFieldId('solvent')} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.parameters.solvent')}
          </Label>
          <Input
            id={getFieldId('solvent')}
            name="composition.solvent"
            value={editableParams.composition.solvent}
            onChange={(event) => onSolventChange(event.target.value)}
            className={getParameterInputClass('composition.solvent', 'h-9 text-sm [@media(pointer:coarse)]:h-11')}
            placeholder={t('simulation2.parameters.solventPlaceholder')}
            {...getFieldAccessibilityProps('composition.solvent')}
          />
          {renderValidationMessages('composition.solvent')}
        </div>
      </div>

      <section className="space-y-3 rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3" aria-label={t('simulation2.parameters.composition')}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.parameters.composition')}
          </span>
          <Button type="button" variant="outline" size="sm" className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11" onClick={onAddSolute} disabled={isLoading}>
            <Plus className="mr-1 h-3.5 w-3.5" /> {t('simulation2.parameters.addElement')}
          </Button>
        </div>
        <p className="text-xs text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.parameters.weightFractionHint')}
        </p>
        <div className="space-y-2">
          {soluteEntries.map(([element, ratio], index) => {
            const elementInputId = getFieldId(`solute-${index}-element`);
            const ratioInputId = getFieldId(`solute-${index}-ratio`);
            const validationField = `composition.solutes.${element}`;
            const elementInputLabel = `${t('simulation2.parameters.composition')} ${index + 1} ${t('simulation2.parameters.parameterNamePlaceholder')}`;
            const ratioInputLabel = `${t('simulation2.parameters.composition')} ${element} ${t('simulation2.parameters.valuePlaceholder')}`;
            const removeElementLabel = `${t('simulation2.parameters.delete')} ${element}`;

            return (
              <div key={`solute-${index}`} className="grid grid-cols-[minmax(0,1fr)_minmax(4rem,6rem)_2.75rem] items-center gap-2">
                <Label htmlFor={elementInputId} className="sr-only">
                  {elementInputLabel}
                </Label>
                <Input
                  id={elementInputId}
                  name={`composition.solutes.${index}.element`}
                  value={element}
                  onChange={(event) => onSoluteElementChange(element, event.target.value)}
                  className={cn(getParameterInputClass(validationField), 'h-9 min-w-0 text-sm [@media(pointer:coarse)]:h-11')}
                  {...getFieldAccessibilityProps(validationField)}
                />
                <Label htmlFor={ratioInputId} className="sr-only">
                  {ratioInputLabel}
                </Label>
                <Input
                  id={ratioInputId}
                  name={`composition.solutes.${index}.ratio`}
                  type="text"
                  inputMode="text"
                  value={getNumericFieldValue(`composition.solutes.${element}`, ratio)}
                  onChange={(event) => onSoluteWeightChange(element, event.target.value)}
                  className={getNumericInputClass(validationField, validationField, 'h-9 min-w-0 text-right text-sm [@media(pointer:coarse)]:h-11')}
                  {...getFieldAccessibilityProps(validationField, validationField)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-destructive [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                  disabled={isLoading}
                  onClick={() => onRemoveSolute(element)}
                  title={removeElementLabel}
                  aria-label={removeElementLabel}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                {renderValidationMessages(validationField, 'col-span-3')}
              </div>
            );
          })}
        </div>
      </section>

      <div className={cn('grid gap-3', styles.twoColumnGrid)}>
        <div className="space-y-1.5">
          <Label htmlFor={getFieldId('dimension')} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.parameters.dimension')}
          </Label>
          <Input
            id={getFieldId('dimension')}
            name="dimension"
            value={editableParams.dimension}
            onChange={(event) => onDimensionChange(event.target.value)}
            className={getParameterInputClass('dimension', 'h-9 text-sm [@media(pointer:coarse)]:h-11')}
            {...getFieldAccessibilityProps('dimension')}
          />
          {renderValidationMessages('dimension')}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={getFieldId('simulation-type')} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.parameters.simulationType')}
          </Label>
          <Select
            name="simulationType"
            value={editableParams.simulationType}
            onValueChange={(value) => onSimulationTypeChange(value as EditableSimulationParameters['simulationType'])}
          >
            <SelectTrigger
              id={getFieldId('simulation-type')}
              className={cn(
                'h-9 border-[var(--pfm-border,#e2e8f0)] text-sm [@media(pointer:coarse)]:h-11',
                isBackendValidationFieldInvalid('simulation_type')
                && 'border-destructive focus-visible:ring-destructive',
              )}
              {...getFieldAccessibilityProps('simulation_type')}
            >
              <SelectValue placeholder={t('simulation2.parameters.selectSimulationType')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="spinodal">Spinodal</SelectItem>
              <SelectItem value="nucleation">Nucleation</SelectItem>
              <SelectItem value="growth">Growth</SelectItem>
            </SelectContent>
          </Select>
          {renderValidationMessages('simulation_type')}
        </div>
      </div>

      <Accordion
        type="multiple"
        value={expandedParameterCategories}
        onValueChange={setExpandedParameterCategories}
        className="overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)]"
        aria-label="Simulation parameters"
      >
        {LAB_SIMULATION_PARAMETER_CATEGORIES.map(category => (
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
              <div
                className={cn('grid gap-3', styles.catalogParameterGrid)}
              >
                  {category.parameters.map(({ key, label }) => {
                    const inputId = getFieldId(`catalog-${key}-value`);
                    const keyDescriptionId = getFieldId(`catalog-${key}-key`);
                    const field = `parameters.${key}`;
                    const gridIndex = GRID_PARAMETER_INDEX_BY_KEY[key];
                    const isGridParameter = typeof gridIndex === 'number';
                    const isKnownNumericParameter = isGridParameter || key === 'COOLRATE';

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
                          inputMode={
                            isGridParameter
                              ? 'numeric'
                              : isKnownNumericParameter
                                ? 'decimal'
                                : 'text'
                          }
                          pattern={isGridParameter ? '[0-9]*' : undefined}
                          value={getCatalogParameterValue(key)}
                          onChange={event => handleCatalogParameterChange(key, event.target.value)}
                          className={getCatalogParameterInputClass(key)}
                          {...getCatalogParameterAccessibilityProps(key)}
                        />
                        {renderValidationMessages(field)}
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
            || hasInvalidNumericDraft
          }
          onClick={() => void onSaveParameters()}
        >
          {isLoading ? t('simulation2.parameters.saving') : t('simulation2.parameters.save')}
        </Button>
      </div>
    </div>
  );
}

interface ParameterPanelProps {
  editableParams: EditableSimulationParameters;
  inputTemplates?: SimulationInputTemplateSummary[];
  autoFocusAlloySystem?: boolean;
  hasUnsavedChanges: boolean;
  validationErrorDetails: WorkflowState['errorDetails'] | null;
  displayMissingFields: string[];
  getParameterInputClass: (field: string, baseClass?: string) => string;
  isParameterFieldInvalid: (field: string) => boolean;
  manualParameterInputs: Record<string, string>;
  hasInvalidNumericDraft: boolean;
  invalidExtraParameterKeys: string[];
  isLoading: boolean;
  isTemplateLoading?: boolean;
  templateLoadError?: string | null;
  isSubmissionLocked?: boolean;
  mpiPartition: unknown[] | null;
  expectedProcessCount: number | null;
  warnings: WorkflowState['warnings'];
  onAlloySystemChange: (value: string) => void;
  onSolventChange: (value: string) => void;
  onSoluteElementChange: (previousElement: string, nextElement: string) => void;
  onSoluteWeightChange: (element: string, value: string) => void;
  onAddSolute: () => void;
  onRemoveSolute: (element: string) => void;
  onCoolingRateChange: (value: string) => void;
  onDimensionChange: (value: string) => void;
  onGridSizeChange: (index: number, value: string) => void;
  onInputTemplateChange: (value: EditableSimulationParameters['inputTemplate']) => void | Promise<void>;
  onSimulationTypeChange: (value: EditableSimulationParameters['simulationType']) => void;
  onExtraParameterChange: (key: LabSimulationParameterKey, rawValue: string) => void;
  onRuntimeParameterValueChange?: (
    parameterName: string,
    occurrence: number,
    value: string | null,
  ) => void;
  onSaveParameters: () => void | Promise<void>;
}

export function ParameterPanel({
  editableParams,
  inputTemplates = [],
  autoFocusAlloySystem = false,
  hasUnsavedChanges,
  validationErrorDetails,
  displayMissingFields,
  getParameterInputClass,
  isParameterFieldInvalid,
  manualParameterInputs,
  hasInvalidNumericDraft,
  invalidExtraParameterKeys,
  isLoading,
  isTemplateLoading = false,
  templateLoadError = null,
  isSubmissionLocked = false,
  mpiPartition,
  expectedProcessCount,
  warnings,
  onAlloySystemChange,
  onSolventChange,
  onSoluteElementChange,
  onSoluteWeightChange,
  onAddSolute,
  onRemoveSolute,
  onCoolingRateChange,
  onDimensionChange,
  onGridSizeChange,
  onInputTemplateChange,
  onSimulationTypeChange,
  onExtraParameterChange,
  onRuntimeParameterValueChange = () => {},
  onSaveParameters,
}: ParameterPanelProps) {
  const { language, t } = useOptionalLanguage();
  const numericDraftDescriptionId = useId();
  const normalizedValidationError = validationErrorDetails
    ? normalizeApiError(validationErrorDetails)
    : null;
  const validationInvalidFields = normalizedValidationError?.category === 'validation'
    ? normalizedValidationError.invalidFields
    : [];
  const validationErrors = normalizedValidationError?.category === 'validation'
    ? normalizedValidationError.validationErrors
    : [];
  const validationUserMessage = normalizedValidationError?.category === 'validation'
    ? normalizedValidationError.userMessage
    : '';

  const formatWarningValue = (value: unknown) => {
    if (typeof value === 'string') return value;
    if (value === null) return 'null';
    if (value === undefined) return '';
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }
    return String(value);
  };

  return (
    <section className={cn(styles.parameterContainer, 'min-w-0 w-full overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]')}>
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
        {warnings.length > 0 && (
          <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {language === 'ko' ? '파라미터 경고' : 'Parameter warnings'}
            </div>
            <ul className="mt-2 space-y-2">
              {warnings.map((warning, index) => (
                <li key={`${warning.field ?? 'parameter'}-${index}`} className="space-y-0.5">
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
          <ApiErrorNotice error={validationErrorDetails} showDetails compact />
        )}
        {hasInvalidNumericDraft && (
          <div id={numericDraftDescriptionId} className="rounded-[var(--pfm-radius-control,0.5rem)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
            {t('simulation2.parameters.numericDraftError')}
          </div>
        )}
        {templateLoadError && (
          <div
            className="rounded-[var(--pfm-radius-control,0.5rem)] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            role="alert"
          >
            {templateLoadError}
          </div>
        )}
        {isTemplateLoading && (
          <p className="text-xs text-[var(--pfm-text-muted,#64748b)]" role="status">
            {language === 'ko' ? '입력 템플릿을 불러오는 중입니다.' : 'Loading input template…'}
          </p>
        )}
        {editableParams.runtimeParameters ? (
          <RuntimeParameterFields
            editableParams={editableParams}
            inputTemplates={inputTemplates}
            autoFocusFirstParameter={autoFocusAlloySystem}
            hasUnsavedChanges={hasUnsavedChanges}
            validationInvalidFields={validationInvalidFields}
            validationErrors={validationErrors}
            validationUserMessage={validationUserMessage}
            isLoading={isLoading}
            isSubmissionLocked={isSubmissionLocked || isTemplateLoading}
            onInputTemplateChange={onInputTemplateChange}
            onRuntimeParameterValueChange={onRuntimeParameterValueChange}
            onSaveParameters={onSaveParameters}
          />
        ) : (
          <EditableParameterFields
            editableParams={editableParams}
            inputTemplates={inputTemplates}
            autoFocusAlloySystem={autoFocusAlloySystem}
            hasUnsavedChanges={hasUnsavedChanges}
            displayMissingFields={displayMissingFields}
            getParameterInputClass={getParameterInputClass}
            isParameterFieldInvalid={isParameterFieldInvalid}
            validationInvalidFields={validationInvalidFields}
            validationErrors={validationErrors}
            validationUserMessage={validationUserMessage}
            numericDraftDescriptionId={numericDraftDescriptionId}
            manualParameterInputs={manualParameterInputs}
            hasInvalidNumericDraft={hasInvalidNumericDraft}
            invalidExtraParameterKeys={invalidExtraParameterKeys}
            isLoading={isLoading}
            isSubmissionLocked={isSubmissionLocked || isTemplateLoading}
            mpiPartition={mpiPartition}
            expectedProcessCount={expectedProcessCount}
            onAlloySystemChange={onAlloySystemChange}
            onSolventChange={onSolventChange}
            onSoluteElementChange={onSoluteElementChange}
            onSoluteWeightChange={onSoluteWeightChange}
            onAddSolute={onAddSolute}
            onRemoveSolute={onRemoveSolute}
            onCoolingRateChange={onCoolingRateChange}
            onDimensionChange={onDimensionChange}
            onGridSizeChange={onGridSizeChange}
            onInputTemplateChange={onInputTemplateChange}
            onSimulationTypeChange={onSimulationTypeChange}
            onExtraParameterChange={onExtraParameterChange}
            onSaveParameters={onSaveParameters}
          />
        )}
      </div>
    </section>
  );
}
