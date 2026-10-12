import {
  type CSSProperties,
  useMemo,
  useState,
} from 'react';

import { Minus, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

import {
  getParameterSelectOptions,
  getParameterLabelWidth,
  type ParameterFieldSize,
} from './parameterFormLayout';
import { getParameterToggleState } from './parameterVisibility';
import { ParameterReviewButton } from './ParameterReviewButton';
import styles from './ParameterPanel.module.css';

export interface ParameterListFieldItem {
  inputName: string;
  originalIndex: number;
  value: string | null;
  defaultValue?: string | null;
  isInvalid: boolean;
  isReviewRequired: boolean;
  validationMessages: string[];
}

interface ParameterListFieldEditorProps {
  idPrefix: string;
  label: string;
  items: ParameterListFieldItem[];
  fieldSize: ParameterFieldSize;
  language: 'en' | 'ko';
  disabled: boolean;
  /** When provided, the caller owns the number of visible rows. */
  controlledVisibleCount?: number;
  fallbackValidationMessage: string;
  reviewConfirmationLabel: string;
  reviewConfirmationPendingLabel: string;
  reviewPendingInputName: string | null;
  isReviewConfirmationDisabled?: boolean;
  onValuesChange: (values: (string | null)[]) => void;
  onConfirmReview: (inputName: string) => void | Promise<void>;
  onFirstInputRef?: (element: HTMLInputElement | null, originalIndex: number) => void;
}

function getRequiredVisibleCount(items: ParameterListFieldItem[]): number {
  const lastPopulatedIndex = items.reduce((lastIndex, item, index) => (
    item.value?.trim() || item.isInvalid || item.isReviewRequired ? index : lastIndex
  ), -1);
  return Math.min(items.length, Math.max(1, lastPopulatedIndex + 1));
}

/**
 * Edits repeated canonical parameter rows without exposing a comma-delimited
 * transport format. Add/remove only changes rows already supplied by the API.
 */
export function ParameterListFieldEditor({
  idPrefix,
  label,
  items,
  fieldSize,
  language,
  disabled,
  controlledVisibleCount,
  fallbackValidationMessage,
  reviewConfirmationLabel,
  reviewConfirmationPendingLabel,
  reviewPendingInputName,
  isReviewConfirmationDisabled = false,
  onValuesChange,
  onConfirmReview,
  onFirstInputRef,
}: ParameterListFieldEditorProps) {
  const requiredVisibleCount = getRequiredVisibleCount(items);
  const groupLabelId = `${idPrefix}-label`;
  const [visibleCount, setVisibleCount] = useState(requiredVisibleCount);
  const visibleItems = useMemo(
    () => items.slice(0, Math.min(
      items.length,
      controlledVisibleCount ?? Math.max(visibleCount, requiredVisibleCount),
    )),
    [items, requiredVisibleCount, visibleCount, controlledVisibleCount],
  );
  const identityWidthStyle = {
    '--parameter-list-label-width': getParameterLabelWidth(
      `${label} ${visibleItems.length}`,
    ),
    '--parameter-label-width': getParameterLabelWidth(
      `${label} ${visibleItems.length}`,
    ),
  } as CSSProperties;

  const updateValueAtIndex = (itemIndex: number, value: string | null) => {
    const nextValues = items.map(item => item.value);
    nextValues[itemIndex] = value;
    onValuesChange(nextValues);
  };

  const removeValueAtIndex = (itemIndex: number) => {
    const nextValues = items.map(item => item.value);
    nextValues.splice(itemIndex, 1);
    while (nextValues.length < items.length) nextValues.push(null);
    onValuesChange(nextValues.slice(0, items.length));
    setVisibleCount(Math.max(1, visibleItems.length - 1));
  };

  return (
    <div
      className={styles.listParameterGroup}
      role="group"
      aria-labelledby={groupLabelId}
      style={identityWidthStyle}
    >
      <div className={styles.listParameterHeader}>
        <p
          id={groupLabelId}
          className="text-xs font-medium text-[var(--pfm-text-muted,#64748b)]"
        >
          {label}
        </p>
        {controlledVisibleCount === undefined && <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 px-2.5 text-xs"
          disabled={disabled || visibleItems.length >= items.length}
          onClick={() => setVisibleCount(Math.min(items.length, visibleItems.length + 1))}
        >
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          {language === 'ko' ? '추가' : 'Add'}
        </Button>}
      </div>

      <div className={styles.listParameterRows}>
        {visibleItems.map((item, itemIndex) => {
          const inputId = `${idPrefix}-${item.originalIndex}`;
          const inputNameId = `${inputId}-input-name`;
          const defaultValueId = `${inputId}-default`;
          const validationMessageId = `${inputId}-validation`;
          const showDefaultHint = item.value === null
            && item.defaultValue !== null
            && item.defaultValue !== undefined;
          const toggleState = getParameterToggleState(
            item.inputName,
            item.value,
            item.defaultValue,
          );
          const selectOptions = getParameterSelectOptions(
            item.inputName,
            item.value,
            item.defaultValue,
            language,
          );
          const effectiveSelectValue = item.value ?? item.defaultValue ?? '';
          const describedBy = [
            inputNameId,
            showDefaultHint ? defaultValueId : null,
            item.isInvalid ? validationMessageId : null,
          ].filter(Boolean).join(' ');

          return (
            <div
              key={item.inputName}
              className={styles.listParameterRow}
            >
              <div className={styles.listParameterIdentity}>
                <Label
                  htmlFor={inputId}
                  className={styles.parameterFieldLabel}
                  title={`${label} ${itemIndex + 1}`}
                >
                  <span className={styles.parameterFieldLabelText}>
                    {label} {itemIndex + 1}
                  </span>
                </Label>
                <p
                  id={inputNameId}
                  className={styles.parameterIdentityMeta}
                  title={`(${item.inputName})`}
                >
                  ({item.inputName})
                </p>
              </div>
              <div className={styles.parameterControlRow}>
                {toggleState ? (
                  <div className={cn(
                    styles.checkboxParameterControl,
                    styles.listParameterInput,
                  )} data-field-size={fieldSize}>
                    <Checkbox
                      id={inputId}
                      name={`parameters.${item.originalIndex}.value`}
                      className={cn(
                        'h-5 w-5',
                        item.isReviewRequired && styles.aiReviewControl,
                      )}
                      disabled={disabled}
                      checked={toggleState.isChecked}
                      aria-invalid={item.isInvalid || undefined}
                      aria-describedby={describedBy}
                      onCheckedChange={checked => updateValueAtIndex(
                        itemIndex,
                        checked === true
                          ? toggleState.checkedValue
                          : toggleState.uncheckedValue,
                      )}
                    />
                    <Label htmlFor={inputId} className="cursor-pointer text-xs font-semibold">
                      {toggleState.isChecked ? 'ON' : 'OFF'}
                    </Label>
                  </div>
                ) : selectOptions ? (
                  <Select
                    name={`parameters.${item.originalIndex}.value`}
                    value={effectiveSelectValue}
                    disabled={disabled}
                    onValueChange={value => updateValueAtIndex(itemIndex, value)}
                  >
                    <SelectTrigger
                      id={inputId}
                      aria-invalid={item.isInvalid || undefined}
                      aria-describedby={describedBy}
                      data-field-size={fieldSize}
                      className={cn(
                        styles.listParameterInput,
                        'h-8 px-2.5 text-[0.8125rem] [@media(pointer:coarse)]:h-11',
                        item.isReviewRequired && styles.aiReviewControl,
                        item.isInvalid && 'border-destructive focus:ring-destructive',
                      )}
                    >
                      <SelectValue
                        placeholder={showDefaultHint ? item.defaultValue ?? undefined : undefined}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {selectOptions.map(option => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={inputId}
                    name={`parameters.${item.originalIndex}.value`}
                    type="text"
                    inputMode="text"
                    disabled={disabled}
                    value={item.value ?? ''}
                    placeholder={showDefaultHint ? item.defaultValue ?? undefined : undefined}
                    onChange={event => updateValueAtIndex(
                      itemIndex,
                      event.target.value === '' ? null : event.target.value,
                    )}
                    ref={element => {
                      if (itemIndex === 0) onFirstInputRef?.(element, item.originalIndex);
                    }}
                    aria-invalid={item.isInvalid || undefined}
                    aria-describedby={describedBy}
                    data-field-size={fieldSize}
                    className={cn(
                      styles.listParameterInput,
                      'h-8 px-2.5 text-[0.8125rem] [@media(pointer:coarse)]:h-11',
                      item.isReviewRequired && styles.aiReviewControl,
                      item.isInvalid && 'border-destructive focus-visible:ring-destructive',
                    )}
                  />
                )}
                {item.isReviewRequired ? (
                  <ParameterReviewButton
                    disabled={disabled || isReviewConfirmationDisabled}
                    inputName={item.inputName}
                    isPending={reviewPendingInputName === item.inputName}
                    label={reviewConfirmationLabel}
                    pendingLabel={reviewConfirmationPendingLabel}
                    onConfirm={onConfirmReview}
                  />
                ) : null}
              </div>
              {controlledVisibleCount === undefined && <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-[var(--pfm-text-muted,#64748b)]"
                disabled={disabled || visibleItems.length <= 1}
                title={language === 'ko' ? `${label} 항목 삭제` : `Remove ${label} item`}
                aria-label={language === 'ko' ? `${label} ${itemIndex + 1} 삭제` : `Remove ${label} ${itemIndex + 1}`}
                onClick={() => removeValueAtIndex(itemIndex)}
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </Button>}
              {showDefaultHint ? (
                <p
                  id={defaultValueId}
                  className={styles.listParameterMessage}
                >
                  {language === 'ko'
                    ? `케이스 기본값: ${item.defaultValue}`
                    : `Case default: ${item.defaultValue}`}
                </p>
              ) : null}
              {item.isInvalid ? (
                <div
                  id={validationMessageId}
                  role="alert"
                  className={cn(styles.listParameterMessage, 'space-y-1 text-destructive')}
                >
                  {(item.validationMessages.length > 0
                    ? item.validationMessages
                    : [fallbackValidationMessage]
                  ).filter(Boolean).map(message => <p key={message}>{message}</p>)}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
