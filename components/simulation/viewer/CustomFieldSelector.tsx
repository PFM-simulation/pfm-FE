'use client';

import { useEffect, useId, useMemo, useState } from 'react';

import { Layers } from 'lucide-react';
import { MobileViewerChoice } from './MobileViewerChoice';
import { useMobileWorkbenchPresentation } from '../workbench/useMobileWorkbenchPresentation';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { cn } from '@/lib/utils';
import { InterfaceOverlayControl } from './InterfaceOverlayControl';
import { parseInterfaceOverlay } from './vtkInterfaceOverlay';

import {
  CUSTOM_FIELD_SELECTION_PREFIX,
  getCustomFieldExpression,
  isCustomFieldSelection,
  parseCustomFieldExpression,
} from './vtkCustomField';

const CUSTOM_FIELD_OPTION_VALUE = `${CUSTOM_FIELD_SELECTION_PREFIX}option`;

interface CustomFieldSelectorProps {
  selectedField: string | null;
  fieldsAvailable: string[];
  onFieldChange: (field: string) => void;
  className?: string;
  triggerClassName?: string;
  inputClassName?: string;
  compact?: boolean;
  mobileDialog?: boolean;
}

function getUniqueFields(fieldsAvailable: string[], selectedField: string | null): string[] {
  return Array.from(new Set([
    ...(selectedField && !isCustomFieldSelection(selectedField) ? [selectedField] : []),
    ...fieldsAvailable,
  ].map(field => field.trim()).filter(Boolean)));
}

export function CustomFieldSelector({
  selectedField,
  fieldsAvailable,
  onFieldChange,
  className,
  triggerClassName,
  inputClassName,
  compact = false,
  mobileDialog = false,
}: CustomFieldSelectorProps) {
  const isMobile = useMobileWorkbenchPresentation();
  const { t } = useOptionalLanguage();
  const overlay = parseInterfaceOverlay(getCustomFieldExpression(selectedField) ?? '', fieldsAvailable);
  const displayedField = overlay?.baseField ?? selectedField;
  const fieldControlId = useId();
  const validationErrorId = `${fieldControlId}-expression-error`;
  const fieldOptions = useMemo(
    () => getUniqueFields(fieldsAvailable, displayedField),
    [fieldsAvailable, displayedField],
  );
  const selectedCustomExpression = overlay ? null : getCustomFieldExpression(selectedField);
  const [isEditingCustomField, setIsEditingCustomField] = useState(selectedCustomExpression !== null);
  const [expressionDraft, setExpressionDraft] = useState(selectedCustomExpression ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);
  const selectValue = selectedCustomExpression !== null
    ? CUSTOM_FIELD_OPTION_VALUE
    : displayedField && fieldOptions.includes(displayedField)
      ? displayedField
      : fieldOptions[0] ?? CUSTOM_FIELD_OPTION_VALUE;

  useEffect(() => {
    if (selectedCustomExpression === null) {
      setIsEditingCustomField(false);
      return;
    }

    setIsEditingCustomField(true);
    setExpressionDraft(selectedCustomExpression);
    setValidationError(null);
  }, [selectedCustomExpression]);

  const applyCustomField = () => {
    const result = parseCustomFieldExpression(expressionDraft, fieldsAvailable);
    if (result.ok === false) {
      setValidationError(result.error);
      return;
    }

    setExpressionDraft(result.spec.expression);
    setValidationError(null);
    onFieldChange(result.spec.encodedFieldName);
  };

  const customEditor = isEditingCustomField ? (
        <div className={compact ? 'space-y-1' : 'grid gap-1.5'}>
          <div className={compact ? 'grid grid-cols-[minmax(0,1fr)_48px] gap-1' : 'grid grid-cols-[minmax(0,1fr)_56px] gap-1.5'}>
            <Input
              id={`${fieldControlId}-expression`}
              name="visualizationFieldExpression"
              className={cn('font-mono text-xs [@media(pointer:coarse)]:h-11', inputClassName)}
              value={expressionDraft}
              aria-label={t('simulation2.customField.option')}
              aria-invalid={validationError ? true : undefined}
              aria-describedby={validationError ? validationErrorId : undefined}
              placeholder="Mn+2Si"
              onChange={event => {
                setExpressionDraft(event.target.value);
                if (validationError) setValidationError(null);
              }}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyCustomField();
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              className={compact
                ? 'h-8 px-2 text-xs [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11'
                : 'h-8 text-xs [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11'}
              onClick={applyCustomField}
            >
              {t('simulation2.customField.apply')}
            </Button>
          </div>
          {validationError ? (
            <p id={validationErrorId} role="alert" className="text-[0.6875rem] leading-4 text-destructive">{validationError}</p>
          ) : null}
        </div>
      ) : null;

  const overlayControl = displayedField && /^(iP1|iPH1)$/i.test(displayedField)
    && fieldsAvailable.some(field => field.toLowerCase() === 'rp2')
    ? <InterfaceOverlayControl baseField={displayedField} enabled={Boolean(overlay)}
      threshold={overlay?.threshold ?? 0.1} onFieldChange={onFieldChange} /> : null;

  if (mobileDialog && isMobile) {
    return <MobileViewerChoice label={t('simulation2.context.field')} icon={<Layers aria-hidden="true" />}
      value={isEditingCustomField ? CUSTOM_FIELD_OPTION_VALUE : selectValue}
      options={[...fieldOptions.map(field => ({ value: field, label: field })), { value: CUSTOM_FIELD_OPTION_VALUE, label: t('simulation2.customField.option') }]}
      keepOpenValue={CUSTOM_FIELD_OPTION_VALUE}
      onValueChange={value => {
        if (value === CUSTOM_FIELD_OPTION_VALUE) { setIsEditingCustomField(true); return; }
        setIsEditingCustomField(false);
        setValidationError(null);
        onFieldChange(value);
      }}>
      {customEditor}
      {overlayControl}
    </MobileViewerChoice>;
  }

  return (
    <div className={cn('space-y-1.5', className)}>
      <Select
        name="visualizationField"
        value={selectValue}
        onValueChange={value => {
          if (value === CUSTOM_FIELD_OPTION_VALUE) {
            setIsEditingCustomField(true);
            return;
          }

          setIsEditingCustomField(false);
          setValidationError(null);
          onFieldChange(value);
        }}
      >
        <SelectTrigger
          id={`${fieldControlId}-select`}
          className={triggerClassName}
          aria-label={t('simulation2.context.field')}
        >
          <SelectValue placeholder="field" />
        </SelectTrigger>
        <SelectContent>
          {fieldOptions.map(field => (
            <SelectItem key={field} value={field}>
              {field}
            </SelectItem>
          ))}
          <SelectItem value={CUSTOM_FIELD_OPTION_VALUE}>{t('simulation2.customField.option')}</SelectItem>
        </SelectContent>
      </Select>

      {customEditor}
      {overlayControl}
    </div>
  );
}
