import { useId, useState } from 'react';

import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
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
import { LAB_INPUT_TEMPLATE_GROUPS } from '@/lib/api/simulations';
import { cn } from '@/lib/utils';

import type { EditableSimulationParameters, ManualParameterValue, WorkflowState } from './workflowTypes';
import { getCoreNumericDraftKey, isInvalidCoreNumericDraft } from './parameterNumericDraft';
import styles from './ParameterPanel.module.css';

const EMPTY_INPUT_TEMPLATE_VALUE = '__select_input_template__';

function formatManualParameterValue(key: string, value: ManualParameterValue): string {
  if (typeof value === 'string') return value;
  if (value === null) return '';
  if (key === 'phases' || key === 'mpiPartition') {
    return Array.isArray(value) ? value.join(', ') : String(value ?? '');
  }
  if (value !== null && typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

interface EditableParameterFieldsProps {
  editableParams: EditableSimulationParameters;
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
  onInputTemplateChange: (value: EditableSimulationParameters['inputTemplate']) => void;
  onSimulationTypeChange: (value: EditableSimulationParameters['simulationType']) => void;
  onExtraParameterChange: (key: string, rawValue: string) => void;
  onExtraParameterRemove: (key: string) => void;
  onSaveParameters: () => void | Promise<void>;
}

function EditableParameterFields({
  editableParams,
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
  onExtraParameterRemove,
  onSaveParameters,
}: EditableParameterFieldsProps) {
  const { t } = useOptionalLanguage();
  const fieldIdPrefix = useId();
  const [extraParameterKey, setExtraParameterKey] = useState('');
  const [extraParameterValue, setExtraParameterValue] = useState('');
  const [showAllMissingFields, setShowAllMissingFields] = useState(false);
  const soluteEntries = Object.entries(editableParams.composition.solutes);
  const extraParameterEntries = Object.entries(editableParams.extraParameters ?? {});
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
      cooling_rate: ['cooling_rate', 'coolingRate'],
      dimension: ['dimension'],
      grid_size: ['grid_size', 'gridSize'],
      input_template: ['input_template', 'inputTemplate'],
      simulation_type: ['simulation_type', 'simulationType'],
    };

    if (field.startsWith('extraParameters.')) {
      const parameterKey = field.slice('extraParameters.'.length);
      return [field, parameterKey, `parameters.${parameterKey}`];
    }

    return aliases[field] ?? [field];
  };
  const getMatchingMissingField = (field: string) => {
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
    const missingField = getMatchingMissingField(field);
    const hasValidationError = (
      getFieldAliases(field).some(isParameterFieldInvalid)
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
  const missingFieldPreviewCount = 4;
  const visibleMissingFields = showAllMissingFields
    ? uniqueMissingFields
    : uniqueMissingFields.slice(0, missingFieldPreviewCount);
  const hiddenMissingFields = showAllMissingFields
    ? []
    : uniqueMissingFields.slice(missingFieldPreviewCount);

  const handleAddExtraParameter = () => {
    const normalizedKey = extraParameterKey.trim();
    if (!normalizedKey) {
      return;
    }
    onExtraParameterChange(normalizedKey, extraParameterValue);
    setExtraParameterKey('');
    setExtraParameterValue('');
  };
  const inputTemplateHintId = getFieldId('input-template-required');
  const inputTemplateAccessibility = getFieldAccessibilityProps('input_template');
  const inputTemplateDescribedBy = [
    inputTemplateAccessibility['aria-describedby'],
    !editableParams.inputTemplate ? inputTemplateHintId : null,
  ].filter((id): id is string => Boolean(id)).join(' ') || undefined;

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
                !editableParams.inputTemplate
                || inputTemplateAccessibility['aria-invalid']
                || undefined
              }
              aria-describedby={inputTemplateDescribedBy}
            >
              <SelectValue placeholder={t('simulation2.parameters.selectInputTemplate')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={EMPTY_INPUT_TEMPLATE_VALUE}>
                {t('simulation2.parameters.selectInputTemplateOption')}
              </SelectItem>
              <SelectGroup>
                <SelectLabel>Aluminum</SelectLabel>
                {LAB_INPUT_TEMPLATE_GROUPS.aluminum.map(template => (
                  <SelectItem key={template} value={template}>{template}</SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>NdFeB</SelectLabel>
                {LAB_INPUT_TEMPLATE_GROUPS.ndfeb.map(template => (
                  <SelectItem key={template} value={template}>{template}</SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {!editableParams.inputTemplate && (
            <p id={inputTemplateHintId} className="text-xs text-amber-700">
              {t('simulation2.parameters.inputTemplateRequired')}
            </p>
          )}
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
          <Label htmlFor={getFieldId('cooling-rate')} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {t('simulation2.parameters.coolingRate')}
          </Label>
          <Input
            id={getFieldId('cooling-rate')}
            name="coolingRate"
            type="text"
            inputMode="text"
            value={getNumericFieldValue('coolingRate', editableParams.coolingRate)}
            onChange={(event) => onCoolingRateChange(event.target.value)}
            className={getNumericInputClass('cooling_rate', 'coolingRate', 'h-9 text-sm [@media(pointer:coarse)]:h-11')}
            {...getFieldAccessibilityProps('cooling_rate', 'coolingRate')}
          />
          {renderValidationMessages('cooling_rate')}
        </div>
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
        <fieldset className="min-w-0 space-y-1.5">
          <legend className="text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.parameters.gridSize')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {editableParams.gridSize.map((value, index) => {
              const validationField = `gridSize.${index}`;

              return (
                <div key={index} className="min-w-0 space-y-1.5">
                  <Input
                    id={getFieldId(`grid-size-${index}`)}
                    name={`gridSize.${index}`}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={getNumericFieldValue(validationField, value)}
                    onChange={(event) => onGridSizeChange(index, event.target.value)}
                    className={getNumericInputClass(validationField, validationField, 'h-9 min-w-0 text-sm [@media(pointer:coarse)]:h-11')}
                    aria-label={`${t('simulation2.parameters.gridSize')} ${index + 1}`}
                    {...getFieldAccessibilityProps(validationField, validationField)}
                  />
                  {renderValidationMessages(validationField)}
                </div>
              );
            })}
          </div>
        </fieldset>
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

      <fieldset className="min-w-0 space-y-3 rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3">
        <legend className="px-1 text-xs font-semibold text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.parameters.extraParameters')}
        </legend>
        {extraParameterEntries.length > 0 ? (
          <div className="space-y-2">
            {extraParameterEntries.map(([key, value], index) => {
              const valueInputId = getFieldId(`extra-${index}-value`);
              const valueInputLabel = `${t('simulation2.parameters.extraParameters')} ${key} ${t('simulation2.parameters.valuePlaceholder')}`;
              const removeParameterLabel = `${t('simulation2.parameters.delete')} ${key}`;

              return (
                <div key={key} className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem]">
                  <Label
                    htmlFor={valueInputId}
                    className="col-span-2 min-h-9 min-w-0 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-inset,#f1f5f9)] px-3 py-2 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)] sm:col-span-1 sm:col-start-1 sm:row-start-1"
                  >
                    <span className="sr-only">{valueInputLabel}</span>
                    <code aria-hidden="true" className="block whitespace-normal break-all font-mono [overflow-wrap:anywhere]">
                      {key}
                    </code>
                  </Label>
                  <Input
                    id={valueInputId}
                    name={`extraParameters.${index}.value`}
                    value={manualParameterInputs[key] ?? formatManualParameterValue(key, value)}
                    onChange={(event) => onExtraParameterChange(key, event.target.value)}
                    className={cn(
                      getParameterInputClass(key, 'col-start-1 row-start-2 h-9 min-w-0 text-sm [@media(pointer:coarse)]:h-11 sm:col-start-2 sm:row-start-1'),
                      invalidExtraParameterKeys.includes(key) && 'border-destructive focus-visible:ring-destructive',
                    )}
                    {...getFieldAccessibilityProps(`extraParameters.${key}`, undefined, key)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="col-start-2 row-start-2 h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-destructive [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 sm:col-start-3 sm:row-start-1"
                    onClick={() => onExtraParameterRemove(key)}
                    disabled={isLoading}
                    title={removeParameterLabel}
                    aria-label={removeParameterLabel}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  {renderValidationMessages(
                    `extraParameters.${key}`,
                    'col-span-2 col-start-1 row-start-3 sm:col-start-2 sm:row-start-2',
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.parameters.noExtraParameters')}</p>
        )}
        <div className={cn('grid items-center gap-2', styles.extraParameterGrid)}>
          <Label htmlFor={getFieldId('new-extra-key')} className="sr-only">
            {t('simulation2.parameters.parameterNamePlaceholder')}
          </Label>
          <Input
            id={getFieldId('new-extra-key')}
            name="newExtraParameter.key"
            value={extraParameterKey}
            onChange={(event) => setExtraParameterKey(event.target.value)}
            className="h-9 min-w-0 text-sm [@media(pointer:coarse)]:h-11"
            placeholder={t('simulation2.parameters.parameterNamePlaceholder')}
          />
          <Label htmlFor={getFieldId('new-extra-value')} className="sr-only">
            {t('simulation2.parameters.valuePlaceholder')}
          </Label>
          <Input
            id={getFieldId('new-extra-value')}
            name="newExtraParameter.value"
            value={extraParameterValue}
            onChange={(event) => setExtraParameterValue(event.target.value)}
            className="h-9 min-w-0 text-sm [@media(pointer:coarse)]:h-11"
            placeholder={t('simulation2.parameters.valuePlaceholder')}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn('h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11', styles.extraParameterAdd)}
            onClick={handleAddExtraParameter}
            disabled={isLoading || !extraParameterKey.trim()}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> {t('simulation2.parameters.add')}
          </Button>
        </div>
      </fieldset>

      <div className="flex justify-end border-t border-[var(--pfm-border,#e2e8f0)] pt-4">
        <Button
          type="button"
          className="h-10 min-w-28 text-sm [@media(pointer:coarse)]:h-12"
          disabled={
            isLoading
            || isSubmissionLocked
            || !hasUnsavedChanges
            || hasInvalidNumericDraft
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

interface ParameterPanelProps {
  editableParams: EditableSimulationParameters;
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
  onInputTemplateChange: (value: EditableSimulationParameters['inputTemplate']) => void;
  onSimulationTypeChange: (value: EditableSimulationParameters['simulationType']) => void;
  onExtraParameterChange: (key: string, rawValue: string) => void;
  onExtraParameterRemove: (key: string) => void;
  onSaveParameters: () => void | Promise<void>;
}

export function ParameterPanel({
  editableParams,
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
  onExtraParameterRemove,
  onSaveParameters,
}: ParameterPanelProps) {
  const { language, t } = useOptionalLanguage();
  const validationDescriptionId = useId();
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
          <div id={validationDescriptionId}>
            <ApiErrorNotice error={validationErrorDetails} showDetails compact />
          </div>
        )}
        {hasInvalidNumericDraft && (
          <div id={numericDraftDescriptionId} className="rounded-[var(--pfm-radius-control,0.5rem)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
            {t('simulation2.parameters.numericDraftError')}
          </div>
        )}
        <EditableParameterFields
          editableParams={editableParams}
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
          isSubmissionLocked={isSubmissionLocked}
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
          onExtraParameterRemove={onExtraParameterRemove}
          onSaveParameters={onSaveParameters}
        />
      </div>
    </section>
  );
}
