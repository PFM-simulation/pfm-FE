import { useRef, useState } from 'react';

import { Calculator, Loader2, X } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  type PhaseCalculatorDatabase,
  type PossiblePhaseSelectionRequest,
} from '@/lib/api/phaseCalculator';
import { cn } from '@/lib/utils';

import type { CategorizedParameter } from './parameterCategories';
import {
  parseWeightFractionDraft,
  type WeightFractionValidationError,
} from './parameterNumericDraft';
import { ParameterReviewButton } from './ParameterReviewButton';
import { PERIODIC_ELEMENTS } from './periodicTableElements';
import { getManualParameterIdentityKey } from './simulationParameterMappers';
import type { EditableManualParameterValue } from './workflowTypes';
import styles from './ParameterPanel.module.css';

const ALLOY_ELEMENT_PARAMETER = 'Alloy element';
const ALLOY_COMPOSITION_PARAMETER = 'Weight fraction of alloy element';
const ALLOY_ELEMENT_COUNT_PARAMETER = 'Number of alloy elements';

interface PeriodicTableCompositionEditorProps {
  elementParameters: CategorizedParameter<EditableManualParameterValue>[];
  compositionParameters: CategorizedParameter<EditableManualParameterValue>[];
  countParameter?: CategorizedParameter<EditableManualParameterValue>;
  parameterDefaults: Map<string, string | null> | null;
  language: 'en' | 'ko';
  disabled: boolean;
  reviewRequiredParameterInputNames?: ReadonlySet<string>;
  reviewConfirmationLabel: string;
  reviewConfirmationPendingLabel: string;
  reviewPendingInputName: string | null;
  isReviewConfirmationDisabled?: boolean;
  invalidParameterIndexes: Set<number>;
  compositionValidationError: WeightFractionValidationError | null;
  database: PhaseCalculatorDatabase | null;
  isLoadingDatabaseMetadata?: boolean;
  databaseMetadataError?: string | null;
  isCalculatingPossiblePhases: boolean;
  onCalculatePossiblePhases: (request: PossiblePhaseSelectionRequest) => void;
  onParameterValueChange: (
    parameterName: string,
    occurrence: number,
    value: string | null,
  ) => void;
  onParameterListValueChange: (
    parameterName: string,
    values: (string | null)[],
  ) => void;
  onConfirmParameterReview: (inputName: string) => void | Promise<void>;
}

function getEffectiveValue(
  parameter: EditableManualParameterValue,
  defaults: Map<string, string | null> | null,
): string | null {
  return parameter.value ?? defaults?.get(getManualParameterIdentityKey(parameter)) ?? null;
}

function getActiveComponentCount(
  countParameter: CategorizedParameter<EditableManualParameterValue> | undefined,
  defaults: Map<string, string | null> | null,
): number | null {
  if (!countParameter) return null;
  const value = getEffectiveValue(countParameter.parameter, defaults);
  if (value === null || value.trim() === '') return null;
  const count = Number(value);
  return Number.isInteger(count) && count >= 0 ? count : null;
}

const PERIODIC_SYMBOL_BY_KEY = new Map(
  PERIODIC_ELEMENTS.map(element => [element.symbol.toUpperCase(), element.symbol]),
);
const AUTOMATIC_COMPONENT_KEYS = new Set(['VA', '/-']);

function getElementKey(symbol: string): string {
  return symbol.trim().toUpperCase();
}

function normalizeElementSymbol(
  symbol: string,
  parameterSymbolToElement: Map<string, string>,
): string {
  const trimmed = symbol.trim();
  const elementKey = parameterSymbolToElement.get(getElementKey(trimmed))
    ?? getElementKey(trimmed);
  return PERIODIC_SYMBOL_BY_KEY.get(elementKey) ?? trimmed;
}

function splitLegacyListValue(value: string): string[] {
  return value
    .split(/[,;]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

export function PeriodicTableCompositionEditor({
  elementParameters,
  compositionParameters,
  countParameter,
  parameterDefaults,
  language,
  disabled,
  reviewRequiredParameterInputNames,
  reviewConfirmationLabel,
  reviewConfirmationPendingLabel,
  reviewPendingInputName,
  isReviewConfirmationDisabled = false,
  invalidParameterIndexes,
  compositionValidationError,
  database,
  isLoadingDatabaseMetadata = false,
  databaseMetadataError = null,
  isCalculatingPossiblePhases,
  onCalculatePossiblePhases,
  onParameterValueChange,
  onParameterListValueChange,
  onConfirmParameterReview,
}: PeriodicTableCompositionEditorProps) {
  const activeCompositionDraftKeysRef = useRef(new Set<string>());
  const [compositionInputDrafts, setCompositionInputDrafts] = useState<Record<string, string>>({});
  const parameterSymbolToElement = new Map(
    Object.entries(database?.parameterElementSymbols ?? {}).map(([element, parameterSymbol]) => [
      getElementKey(parameterSymbol),
      getElementKey(element),
    ]),
  );
  const activeComponentCount = getActiveComponentCount(countParameter, parameterDefaults);
  const activeElementParameters = activeComponentCount === null
    ? elementParameters
    : elementParameters.filter(({ parameter }) => parameter.occurrence <= activeComponentCount);
  const activeCompositionCount = activeComponentCount === null
    ? null
    : Math.max(activeComponentCount - 1, 0);
  const activeCompositionParameters = activeCompositionCount === null
    ? compositionParameters
    : compositionParameters.filter(({ parameter }) => parameter.occurrence <= activeCompositionCount);
  const selectedElementParameters = activeElementParameters.flatMap(({ parameter, originalIndex }) => {
    const value = getEffectiveValue(parameter, parameterDefaults);
    if (!value) return [];
    return splitLegacyListValue(value).map(symbol => ({
      symbol: normalizeElementSymbol(symbol, parameterSymbolToElement),
      elementOriginalIndex: originalIndex,
      elementInputName: parameter.inputName,
    }));
  }).slice(0, activeComponentCount ?? undefined);
  const flattenedCompositionParameters = activeCompositionParameters.flatMap(({
    parameter,
    originalIndex,
  }) => {
    const value = getEffectiveValue(parameter, parameterDefaults);
    if (!value) return [{ value: null, originalIndex, inputName: parameter.inputName }];
    return splitLegacyListValue(value).map(item => ({
      value: item,
      originalIndex,
      inputName: parameter.inputName,
    }));
  }).slice(0, activeCompositionCount ?? undefined);
  const seenElementKeys = new Set<string>();
  const uniqueSelectedElementParameters = selectedElementParameters.flatMap((entry) => {
    const elementKey = getElementKey(entry.symbol);
    if (
      !elementKey
      || AUTOMATIC_COMPONENT_KEYS.has(elementKey)
      || seenElementKeys.has(elementKey)
    ) return [];
    seenElementKeys.add(elementKey);
    return [entry];
  });
  const selectedEntries = uniqueSelectedElementParameters.map((entry, selectedIndex) => {
    const compositionParameter = selectedIndex === 0
      ? null
      : flattenedCompositionParameters[selectedIndex - 1] ?? null;
    return {
      ...entry,
      isBase: selectedIndex === 0,
      composition: compositionParameter?.value ?? null,
      compositionOriginalIndex: compositionParameter?.originalIndex ?? null,
      compositionInputName: compositionParameter?.inputName ?? null,
    };
  });
  const selectedSymbols = selectedEntries.map(entry => entry.symbol);
  const isCountReviewRequired = countParameter !== undefined
    && reviewRequiredParameterInputNames?.has(countParameter.parameter.inputName) === true;
  const selectedSymbolSet = new Set(selectedSymbols.map(getElementKey));
  const supportedElementSet = new Set<string>((database?.supportedElements ?? []).map(getElementKey));
  const requiredElementSet = new Set<string>((database?.requiredElements ?? []).map(getElementKey));
  const minimumComponents = database?.minimumComponents ?? 2;
  const maximumComponents = database?.maximumComponents ?? 0;
  const hasUnsupportedSelection = selectedSymbols.some(
    symbol => !supportedElementSet.has(getElementKey(symbol)),
  );
  const missingRequiredElements = [...requiredElementSet].filter(
    element => !selectedSymbolSet.has(element),
  );
  const soluteCompositionValues = selectedEntries.slice(1).map((entry) => {
    const draftKey = getElementKey(entry.symbol);
    return activeCompositionDraftKeysRef.current.has(draftKey)
      ? compositionInputDrafts[draftKey] ?? ''
      : entry.composition;
  });
  const parsedSoluteCompositions = soluteCompositionValues.map(value => (
    value === null || value === '' ? null : parseWeightFractionDraft(value)
  ));
  const soluteCompositionTotal = parsedSoluteCompositions.reduce(
    (sum, value) => sum + (value ?? 0),
    0,
  );
  const hasCompleteSoluteComposition = parsedSoluteCompositions.length > 0
    && parsedSoluteCompositions.every(value => value !== null && value > 0);
  const canCalculatePossiblePhases = database !== null
    && selectedEntries.length >= minimumComponents
    && !hasUnsupportedSelection
    && missingRequiredElements.length === 0
    && selectedEntries.length <= maximumComponents
    && compositionParameters.length >= selectedEntries.length - 1
    && hasCompleteSoluteComposition
    && soluteCompositionTotal < 1
    && !compositionValidationError;
  const isUsingCaseDefaults = selectedEntries.length > 0 && activeElementParameters.some(
    ({ parameter }) => parameter.value === null
      && parameterDefaults?.get(getManualParameterIdentityKey(parameter)) !== null
      && parameterDefaults?.get(getManualParameterIdentityKey(parameter)) !== undefined,
  );

  const emitSelection = (symbols: string[], soluteCompositions: (string | null)[]) => {
    const normalizedSymbols = symbols.map(symbol => (
      database?.parameterElementSymbols[getElementKey(symbol)]
      ?? normalizeElementSymbol(symbol, parameterSymbolToElement)
    ));
    onParameterListValueChange(
      ALLOY_ELEMENT_PARAMETER,
      normalizedSymbols.length > 0 ? normalizedSymbols : [null],
    );
    if (compositionParameters.length > 0) {
      onParameterListValueChange(
        ALLOY_COMPOSITION_PARAMETER,
        soluteCompositions.length > 0 ? soluteCompositions : [null],
      );
    }
    if (countParameter) {
      onParameterValueChange(
        ALLOY_ELEMENT_COUNT_PARAMETER,
        countParameter.parameter.occurrence,
        String(symbols.length),
      );
    }
  };

  const toggleElement = (symbol: string) => {
    const symbolKey = getElementKey(symbol);
    const selectedIndex = selectedSymbols.findIndex(
      selectedSymbol => getElementKey(selectedSymbol) === symbolKey,
    );
    if (selectedIndex >= 0) {
      const remainingEntries = selectedEntries.filter((_, index) => index !== selectedIndex);
      emitSelection(
        remainingEntries.map(entry => entry.symbol),
        remainingEntries.slice(1).map(entry => entry.composition),
      );
      return;
    }

    if (!supportedElementSet.has(symbolKey) || selectedSymbols.length >= maximumComponents) return;

    emitSelection(
      [...selectedSymbols, symbol],
      [...selectedEntries.slice(1).map(entry => entry.composition), null],
    );
  };

  const calculatePhases = () => {
    if (!canCalculatePossiblePhases) return;
    onCalculatePossiblePhases({
      database: database!.databaseId,
      phase_catalog: database!.phaseCatalog,
      alloy_system: selectedSymbols.join('-'),
      composition: Object.fromEntries(
        selectedEntries.slice(1).map((entry, index) => [
          entry.symbol.toUpperCase(),
          Number((((parsedSoluteCompositions[index] ?? 0) * 100).toPrecision(12))),
        ]),
      ),
      composition_basis: 'weight_percent',
    });
  };

  const setBaseElement = (selectedIndex: number) => {
    if (selectedIndex <= 0 || selectedIndex >= selectedEntries.length) return;
    const nextEntries = [
      selectedEntries[selectedIndex],
      ...selectedEntries.filter((_, index) => index !== selectedIndex),
    ];
    emitSelection(
      nextEntries.map(entry => entry.symbol),
      nextEntries.slice(1).map(entry => entry.isBase ? null : entry.composition),
    );
  };

  const updateComposition = (selectedIndex: number, value: string) => {
    const compositions = selectedEntries.slice(1).map((entry, soluteIndex) => (
      soluteIndex === selectedIndex - 1 ? (value === '' ? null : value) : entry.composition
    ));
    emitSelection(selectedSymbols, compositions);
  };

  const beginCompositionEdit = (key: string, value: string | null) => {
    activeCompositionDraftKeysRef.current.add(key);
    setCompositionInputDrafts(current => ({
      ...current,
      [key]: value ?? '',
    }));
  };

  const endCompositionEdit = (key: string) => {
    activeCompositionDraftKeysRef.current.delete(key);
    setCompositionInputDrafts((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[var(--pfm-text,#0f172a)]">
            {language === 'ko' ? '주기율표에서 합금 원소 선택' : 'Select alloy elements'}
          </p>
          <p className="mt-1 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
            {language === 'ko'
              ? '첫 번째 원소는 기준 원소이며, 나머지 원소의 조성만 입력합니다.'
              : 'The first element is the base; enter compositions only for the remaining solutes.'}
          </p>
          <p className="mt-1 text-[0.6875rem] leading-4 text-[var(--pfm-text-muted,#64748b)]">
            {language === 'ko'
              ? (isLoadingDatabaseMetadata
                  ? '선택한 TDB의 원소·상 메타데이터를 불러오는 중입니다.'
                  : database
                  ? `${database.databaseId} 지원 원소: ${database.supportedElements.join(', ')} (최대 ${maximumComponents}개)`
                  : databaseMetadataError || '선택한 TDB의 원소·상 메타데이터를 불러오지 못했습니다.')
              : (isLoadingDatabaseMetadata
                  ? 'Loading element and phase metadata for the selected TDB.'
                  : database
                  ? `${database.databaseId}: ${database.supportedElements.join(', ')} (up to ${maximumComponents} elements)`
                  : databaseMetadataError || 'Could not load element and phase metadata for the selected TDB.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {isCountReviewRequired && countParameter ? (
            <ParameterReviewButton
              disabled={disabled || isReviewConfirmationDisabled}
              inputName={countParameter.parameter.inputName}
              isPending={reviewPendingInputName === countParameter.parameter.inputName}
              label={reviewConfirmationLabel}
              pendingLabel={reviewConfirmationPendingLabel}
              onConfirm={onConfirmParameterReview}
            />
          ) : null}
          <span className="rounded-full bg-[var(--pfm-primary-soft,#e8f1fb)] px-2.5 py-1 text-xs font-semibold text-[var(--pfm-primary,#07539a)]">
            {language === 'ko' ? `${selectedEntries.length}개 선택` : `${selectedEntries.length} selected`}
          </span>
        </div>
      </div>

      <div className={styles.periodicTableScroller}>
        <div
          className={styles.periodicTableGrid}
          role="group"
          aria-label={language === 'ko' ? '합금 원소 주기율표' : 'Periodic table for alloy elements'}
        >
          {PERIODIC_ELEMENTS.map(element => {
            const elementKey = getElementKey(element.symbol);
            const selected = selectedSymbolSet.has(elementKey);
            const supported = supportedElementSet.has(elementKey);
            const elementDisabled = disabled
              || (!selected && (!supported || selectedEntries.length >= maximumComponents));
            return (
              <button
                key={element.atomicNumber}
                type="button"
                className={cn(styles.periodicElement, selected && styles.periodicElementSelected)}
                style={{
                  gridColumn: element.group,
                  gridRow: element.period,
                }}
                data-category={element.category}
                aria-pressed={selected}
                aria-label={language === 'ko'
                  ? `${element.symbol} (${element.name}) ${selected ? '선택 해제' : '선택'}`
                  : `${selected ? 'Remove' : 'Select'} ${element.symbol} (${element.name})`}
                title={supported
                  ? `${element.atomicNumber} · ${element.name}`
                  : (language === 'ko' ? '현재 계산 미지원' : 'Currently unsupported')}
                disabled={elementDisabled}
                onClick={() => toggleElement(element.symbol)}
              >
                <span className={styles.atomicNumber}>{element.atomicNumber}</span>
                <span className={styles.elementSymbol}>{element.symbol}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-[var(--pfm-primary,#07539a)] bg-[var(--pfm-surface,#fff)]" />
          {language === 'ko' ? '선택 가능' : 'Available'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--pfm-primary,#07539a)]" />
          {language === 'ko' ? '선택됨' : 'Selected'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--pfm-surface-inset,#eef3f8)] opacity-60" />
          {language === 'ko' ? '현재 미지원' : 'Unsupported'}
        </span>
      </div>

      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-[var(--pfm-radius-control,0.5rem)] border border-[color:color-mix(in_srgb,var(--pfm-primary,#07539a)_30%,transparent)] bg-[var(--pfm-primary-soft,#e8f1fb)] p-2.5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-[var(--pfm-primary,#07539a)] text-xs font-bold text-white">
          VA
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--pfm-text,#0f172a)]">
            {language === 'ko' ? 'Vacancy 구성요소' : 'Vacancy component'}
          </p>
          <p className="mt-0.5 text-[0.6875rem] leading-4 text-[var(--pfm-text-muted,#64748b)]">
            {language === 'ko'
              ? 'PyCalphad 상 모델 계산에 항상 포함되며 조성은 입력하지 않습니다.'
              : 'Always included in the PyCalphad phase model; no bulk composition is entered.'}
          </p>
        </div>
        <span className="whitespace-nowrap text-[0.6875rem] font-semibold text-[var(--pfm-primary,#07539a)]">
          {language === 'ko' ? '자동 포함' : 'Automatic'}
        </span>
      </div>

      <section
        className="rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3"
        aria-label={language === 'ko' ? '선택 원소 조성' : 'Selected element compositions'}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-[var(--pfm-text,#0f172a)]">
            {language === 'ko' ? '선택 원소 및 조성' : 'Selected elements and composition'}
          </h4>
          {isUsingCaseDefaults && (
            <span className="text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)]">
              {language === 'ko' ? '케이스 기본값 적용 중' : 'Using case defaults'}
            </span>
          )}
        </div>

        {selectedEntries.length === 0 ? (
          <p className="mt-3 rounded-md border border-dashed border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-3 py-4 text-center text-xs text-[var(--pfm-text-muted,#64748b)]">
            {language === 'ko' ? '주기율표에서 원소를 선택하세요.' : 'Select an element from the periodic table.'}
          </p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {selectedEntries.map((entry, index) => {
              const compositionDraftKey = getElementKey(entry.symbol);
              const displayedComposition = activeCompositionDraftKeysRef.current.has(
                compositionDraftKey,
              )
                ? compositionInputDrafts[compositionDraftKey] ?? ''
                : entry.composition;
              const hasInvalidDraft = !entry.isBase
                && displayedComposition !== null
                && displayedComposition !== ''
                && parseWeightFractionDraft(displayedComposition) === null;
              const isInvalid = hasInvalidDraft
                || invalidParameterIndexes.has(entry.elementOriginalIndex)
                || (entry.compositionOriginalIndex !== null
                  && invalidParameterIndexes.has(entry.compositionOriginalIndex));
              const isElementReviewRequired = reviewRequiredParameterInputNames?.has(
                entry.elementInputName,
              ) === true;
              const isCompositionReviewRequired = entry.compositionInputName !== null
                && reviewRequiredParameterInputNames?.has(entry.compositionInputName) === true;
              const inputId = `alloy-composition-${index}`;
              const dtoInputNameId = `${inputId}-dto-input-name`;
              return (
                <div
                  key={`${entry.symbol}-${index}`}
                  className="grid grid-cols-[4.25rem_minmax(0,1fr)_2.75rem] items-end gap-2 rounded-md border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-2"
                >
                  <div className="space-y-1">
                    <div className={cn(
                      'flex h-7 items-center justify-center rounded-md border border-transparent bg-[var(--pfm-primary-soft,#e8f1fb)] font-semibold text-[var(--pfm-primary,#07539a)]',
                      isElementReviewRequired && styles.aiReviewControl,
                    )}>
                      {entry.symbol}
                    </div>
                    <button
                      type="button"
                      className={cn(
                        'flex h-6 w-full items-center justify-center rounded border px-1 text-[0.625rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)]',
                        entry.isBase
                          ? 'border-[var(--pfm-status-warning,#a15c07)] bg-[var(--pfm-status-warning-soft,#fef3c7)] text-[var(--pfm-status-warning,#a15c07)]'
                          : 'border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text-muted,#64748b)] hover:border-[var(--pfm-primary,#07539a)] hover:text-[var(--pfm-primary,#07539a)]',
                      )}
                      aria-label={entry.isBase
                        ? (language === 'ko'
                            ? `${entry.symbol} 기준 원소`
                            : `${entry.symbol} is the base element`)
                        : (language === 'ko'
                            ? `${entry.symbol}을 기준 원소로 설정`
                            : `Set ${entry.symbol} as base element`)}
                      disabled={disabled || entry.isBase}
                      onClick={() => setBaseElement(index)}
                    >
                      {entry.isBase ? 'BAL' : (language === 'ko' ? '기준' : 'Set base')}
                    </button>
                  </div>
                  {entry.isBase ? (
                    <div className="min-w-0 self-center">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-semibold text-[var(--pfm-text,#0f172a)]">
                          {language === 'ko' ? '기준 원소' : 'Base element'}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)]">
                        {language === 'ko' ? '잔량 자동 계산' : 'Balance calculated automatically'}
                      </p>
                    </div>
                  ) : (
                    <div className="min-w-0 space-y-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <label
                          htmlFor={inputId}
                          className="min-w-0 flex-1 truncate text-[0.6875rem] text-[var(--pfm-text-muted,#64748b)]"
                        >
                          {language === 'ko' ? '조성 (중량 분율)' : 'Composition (weight fraction)'}
                        </label>
                      </div>
                      <div className={styles.parameterControlRow}>
                        <Input
                          id={inputId}
                          type="text"
                          inputMode="decimal"
                          value={displayedComposition ?? ''}
                          aria-label={language === 'ko'
                            ? `${entry.symbol} 조성`
                            : `${entry.symbol} composition`}
                          aria-describedby={entry.compositionInputName
                            ? dtoInputNameId
                            : undefined}
                          aria-invalid={isInvalid || undefined}
                          placeholder={language === 'ko' ? '예: 0.005, 0.5%, 5e-3' : 'e.g. 0.005, 0.5%, 5e-3'}
                          disabled={disabled || compositionParameters.length === 0}
                          onFocus={() => beginCompositionEdit(
                            compositionDraftKey,
                            entry.composition,
                          )}
                          onChange={(event) => {
                            const nextValue = event.target.value;
                            setCompositionInputDrafts(current => ({
                              ...current,
                              [compositionDraftKey]: nextValue,
                            }));
                            updateComposition(index, nextValue);
                          }}
                          onBlur={() => endCompositionEdit(compositionDraftKey)}
                          className={cn(
                            'h-9 text-sm [@media(pointer:coarse)]:h-11',
                            isCompositionReviewRequired && styles.aiReviewControl,
                            isInvalid && 'border-destructive focus-visible:ring-destructive',
                          )}
                        />
                        {isCompositionReviewRequired && entry.compositionInputName ? (
                          <ParameterReviewButton
                            disabled={disabled || isReviewConfirmationDisabled}
                            inputName={entry.compositionInputName}
                            isPending={reviewPendingInputName === entry.compositionInputName}
                            label={reviewConfirmationLabel}
                            pendingLabel={reviewConfirmationPendingLabel}
                            onConfirm={onConfirmParameterReview}
                          />
                        ) : null}
                      </div>
                      {entry.compositionInputName && (
                        <p
                          id={dtoInputNameId}
                          className="break-all font-mono text-[0.625rem] leading-4 text-[var(--pfm-text-muted,#94a3b8)]"
                        >
                          ({entry.compositionInputName})
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    {isElementReviewRequired ? (
                      <ParameterReviewButton
                        disabled={disabled || isReviewConfirmationDisabled}
                        inputName={entry.elementInputName}
                        isPending={reviewPendingInputName === entry.elementInputName}
                        label={reviewConfirmationLabel}
                        pendingLabel={reviewConfirmationPendingLabel}
                        onConfirm={onConfirmParameterReview}
                      />
                    ) : null}
                    <button
                      type="button"
                      className="inline-flex h-9 items-center justify-center rounded-md text-[var(--pfm-text-muted,#64748b)] hover:bg-[var(--pfm-surface-inset,#eef3f8)] hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] disabled:opacity-50"
                      aria-label={language === 'ko'
                        ? `${entry.symbol} 제거`
                        : `Remove ${entry.symbol}`}
                      disabled={disabled}
                      onClick={() => toggleElement(entry.symbol)}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {compositionValidationError && (
          <p className="mt-2 text-xs text-destructive" role="alert">
            {compositionValidationError === 'sum'
              ? (language === 'ko'
                  ? '첨가 원소 조성의 합은 1보다 작아야 합니다.'
                  : 'The sum of solute compositions must be less than 1.')
              : (language === 'ko'
                  ? '0~1 중량 분율, E/D 지수 표기 또는 % 값을 입력하세요.'
                  : 'Use a 0–1 weight fraction, E/D notation, or an explicit percent value.')}
          </p>
        )}

        {selectedEntries.length > 0 && !compositionValidationError && (
          <p
            className={cn(
              'mt-2 rounded-md px-3 py-2 text-xs',
              hasCompleteSoluteComposition && soluteCompositionTotal < 1
                ? 'bg-[var(--pfm-status-success-soft,#e7f6ef)] text-[var(--pfm-status-success,#166a4f)]'
                : 'bg-[var(--pfm-status-warning-soft,#fef3c7)] text-[var(--pfm-status-warning,#a15c07)]',
            )}
            role="status"
          >
            {database === null
              ? (language === 'ko'
                  ? '선택한 TDB의 계산 메타데이터를 확인할 수 없습니다.'
                  : 'Calculation metadata is unavailable for the selected TDB.')
              : missingRequiredElements.length > 0
                ? (language === 'ko'
                    ? `이 TDB의 필수 원소를 선택해 주세요: ${missingRequiredElements.join(', ')}`
                    : `Select the required elements for this TDB: ${missingRequiredElements.join(', ')}`)
              : selectedEntries.length < minimumComponents
              ? (language === 'ko'
                  ? `가능한 상 계산에는 원소가 ${minimumComponents}개 이상 필요합니다.`
                  : `At least ${minimumComponents} elements are required for phase calculation.`)
              : !hasCompleteSoluteComposition
                ? (language === 'ko'
                    ? '모든 첨가 원소의 조성을 입력해 주세요.'
                    : 'Enter a composition for every solute.')
                : (language === 'ko'
                    ? `${selectedEntries[0].symbol} balance 자동 계산: ${((1 - soluteCompositionTotal) * 100).toLocaleString('ko-KR', { maximumFractionDigits: 4 })} wt%`
                    : `${selectedEntries[0].symbol} balance: ${((1 - soluteCompositionTotal) * 100).toLocaleString('en-US', { maximumFractionDigits: 4 })} wt%`)}
          </p>
        )}

        {compositionParameters.length === 0 && selectedEntries.length > 0 && (
          <p className="mt-2 text-xs text-[var(--pfm-status-warning,#a15c07)]" role="status">
            {language === 'ko'
              ? '현재 파라미터 사전에 조성 항목이 없어 원소만 선택할 수 있습니다.'
              : 'The current parameter dictionary has no composition field; only elements can be selected.'}
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-3">
        {(hasUnsupportedSelection || database === null) && (
          <p className="min-w-0 flex-1 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
            {hasUnsupportedSelection
              ? (language === 'ko'
                  ? '현재 TDB가 지원하지 않는 원소를 제거한 뒤 계산해 주세요.'
                  : 'Remove elements unsupported by the selected TDB before calculating.')
              : (language === 'ko'
                  ? '선택한 TDB의 메타데이터를 먼저 불러와야 합니다.'
                  : 'Metadata for the selected TDB must be loaded first.')}
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          className="ml-auto h-10 shrink-0 gap-2 [@media(pointer:coarse)]:h-12"
          disabled={disabled || isCalculatingPossiblePhases || !canCalculatePossiblePhases}
          onClick={calculatePhases}
        >
          {isCalculatingPossiblePhases ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Calculator className="h-4 w-4" aria-hidden="true" />
          )}
          {isCalculatingPossiblePhases
            ? (language === 'ko' ? '계산 중...' : 'Calculating...')
            : (language === 'ko' ? '가능한 상 찾기' : 'Find possible phases')}
        </Button>
      </div>
    </div>
  );
}
