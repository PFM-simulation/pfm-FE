import { useEffect, useId, useRef, useState } from 'react';

import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  normalizeApiError,
  type ValidationErrorItem,
} from '@/lib/api/errors';
import {
  calculatePossiblePhases,
  createPhaseCalculatorDatabaseFromCapabilities,
  orderPossiblePhasesForLiquidMatrix,
  type PossiblePhaseSelectionRequest,
} from '@/lib/api/phaseCalculator';
import {
  getThermodynamicDatabasePreview,
  type SimulationInputTemplateSummary,
  type ThermodynamicDatabaseCapabilitiesResponse,
} from '@/lib/api/simulations';
import { cn } from '@/lib/utils';

import type {
  EditableSimulationParameters,
  SimulationInputPayloadImportViewModel,
  WorkflowState,
} from './workflowTypes';
import {
  createParameterCategoryDictionary,
  groupCategorizedParametersByName,
} from './parameterCategories';
import type { WeightFractionValidationError } from './parameterNumericDraft';
import { PeriodicTableCompositionEditor } from './PeriodicTableCompositionEditor';
import {
  PossiblePhasesPanel,
  type PossiblePhaseCalculationState,
} from './PossiblePhasesPanel';
import { getManualParameterIdentityKey } from './simulationParameterMappers';
import styles from './ParameterPanel.module.css';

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
      ...(typeof record.reason === 'string' ? { reason: record.reason } : {}),
    }];
  });
}

function getParameterIndexFromValidationPath(field: string): number | null {
  const match = /(?:^|\.)parameters(?:\.|\[)(\d+)(?:\.|\]|$)/.exec(field);
  if (!match) return null;

  const index = Number(match[1]);
  return Number.isInteger(index) && index >= 0 ? index : null;
}

function getValidationMessages(
  errors: ValidationErrorItem[],
  index: number,
): string[] {
  return Array.from(new Set(
    errors
      .filter(error => getParameterIndexFromValidationPath(error.field) === index)
      .map(error => error.message.trim())
      .filter(Boolean),
  ));
}

function formatWarningValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null) return 'null';
  if (value === undefined) return '';
  try {
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  } catch {
    return String(value);
  }
}

const CREATE_BLANK_TEMPLATE_VALUE = '__create-blank-template__';
const IMPORT_HISTORICAL_TEMPLATE_VALUE = '__import-historical-template__';
const PHASE_COUNT_INPUT_NAME = 'NPHAT';

interface ParameterPanelProps {
  editableParams: EditableSimulationParameters;
  /** Canonical inputName identity -> selected-case default value for null-row placeholders. */
  parameterDefaults?: Map<string, string | null> | null;
  inputTemplates: SimulationInputTemplateSummary[];
  /** 선택한 case의 기본 TDB 파일명. template 상세를 아직 읽지 못했으면 null. */
  templateDefaultTdbFile?: string | null;
  /** Lab catalog의 exact TDB 파일명 목록. template/family 로 좁혀진 allowlist 가 아니다. */
  thermodynamicDatabases?: string[];
  isLoadingThermodynamicDatabases?: boolean;
  thermodynamicDatabaseError?: string | null;
  thermodynamicDatabaseCapabilities?: ThermodynamicDatabaseCapabilitiesResponse | null;
  isLoadingThermodynamicDatabaseCapabilities?: boolean;
  thermodynamicDatabaseCapabilitiesError?: string | null;
  /**
   * 사용자가 고른 exact TDB 파일명. `null` 이면 선택 case의 기본 TDB를 유지한다.
   * 이 값은 수동 파라미터 PUT 필드가 아니라 실행 작업 생성 시 전달되는 job control 이다.
   */
  selectedTdbFile?: string | null;
  isBlankTemplateSelected?: boolean;
  autoFocusFirstParameter?: boolean;
  /** 저장된 snapshot과 비교한 변경 여부를 편집 상태 배지로 표시한다. */
  hasUnsavedChanges: boolean;
  /** 상위 workflow가 계산한 조성 validation 결과. 편집 필드의 오류 표시에만 사용한다. */
  compositionValidationError: WeightFractionValidationError | null;
  validationErrorDetails: WorkflowState['errorDetails'] | null;
  inputPayloadImportResult?: SimulationInputPayloadImportViewModel | null;
  inputPayloadImportErrorDetails?: WorkflowState['errorDetails'] | null;
  displayMissingFields: string[];
  isLoading: boolean;
  /** 현재 Job status가 `running`일 때만 모든 파라미터 입력을 잠그는지 여부. */
  isEditingLocked?: boolean;
  warnings: WorkflowState['warnings'];
  onInputTemplateChange: (inputTemplate: string) => void | Promise<void>;
  onTdbFileChange?: (tdbFile: string | null) => void;
  onCreateBlankParameters: () => void | Promise<void>;
  onImportHistoricalParameters: () => void;
  onImportInputPayloadFile: (file: File) => void | Promise<void>;
  onParameterValueChange: (
    parameterName: string,
    occurrence: number,
    value: string | null,
  ) => void;
  onParameterListValueChange: (
    parameterName: string,
    values: (string | null)[],
  ) => void;
}

export function ParameterPanel({
  editableParams,
  parameterDefaults = null,
  inputTemplates,
  templateDefaultTdbFile = null,
  thermodynamicDatabases = [],
  isLoadingThermodynamicDatabases = false,
  thermodynamicDatabaseError = null,
  thermodynamicDatabaseCapabilities = null,
  isLoadingThermodynamicDatabaseCapabilities = false,
  thermodynamicDatabaseCapabilitiesError = null,
  selectedTdbFile = null,
  isBlankTemplateSelected = false,
  autoFocusFirstParameter = false,
  hasUnsavedChanges,
  compositionValidationError,
  validationErrorDetails,
  inputPayloadImportResult = null,
  inputPayloadImportErrorDetails = null,
  displayMissingFields,
  isLoading,
  isEditingLocked = false,
  warnings,
  onInputTemplateChange,
  onTdbFileChange,
  onCreateBlankParameters,
  onImportHistoricalParameters,
  onImportInputPayloadFile,
  onParameterValueChange,
  onParameterListValueChange,
}: ParameterPanelProps) {
  const { language, t } = useOptionalLanguage();
  const fieldIdPrefix = useId();
  const inputPayloadFileRef = useRef<HTMLInputElement>(null);
  const parameterCategoryScrollerRef = useRef<HTMLDivElement>(null);
  const lastAutoFocusedTemplateRef = useRef<string | null>(null);
  const lastParameterCategoryTemplateRef = useRef<string | null>(null);
  const activeParameterCategoryIdRef = useRef<string | null>(null);
  const phaseCategoryTriggerRef = useRef<HTMLButtonElement>(null);
  const shouldFocusPhaseCategoryTriggerRef = useRef(false);
  const phaseCalculationRequestRef = useRef(0);
  const listParameterNamesRef = useRef(new Set<string>());
  const activeListParameterNamesRef = useRef(new Set<string>());
  const [listInputDrafts, setListInputDrafts] = useState<Record<string, string>>({});
  const [phaseCalculation, setPhaseCalculation] = useState<PossiblePhaseCalculationState>({
    status: 'idle',
  });
  const [selectedParameterCategoryId, setSelectedParameterCategoryId] = useState<string | null>(
    null,
  );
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
  const hasMatrixPhaseContextUnresolvedError = validationErrors.some(
    error => error.reason === 'matrix_phase_context_unresolved',
  );
  const validationParameterIndexes = new Set(
    [...validationInvalidFields, ...validationErrors.map(error => error.field)]
      .map(getParameterIndexFromValidationPath)
      .filter((index): index is number => index !== null),
  );
  const selectedTemplate = isBlankTemplateSelected
    ? CREATE_BLANK_TEMPLATE_VALUE
    : editableParams.inputTemplate ?? '';
  const hasTemplate = !!editableParams.inputTemplate;
  const shouldShowParameterFields = hasTemplate
    || ((isBlankTemplateSelected || !!inputPayloadImportResult)
      && editableParams.parameters.length > 0);
  const parameterCategoryDictionary = createParameterCategoryDictionary(editableParams.parameters);
  const parameterGroups = Array.from(parameterCategoryDictionary.values())
    .map(category => ({
      ...category,
      parameters: category.parameters.filter(
        ({ parameter }) => parameter.inputName !== PHASE_COUNT_INPUT_NAME,
      ),
    }))
    .filter(category => category.parameters.length > 0);
  const firstParameterCategoryId = parameterGroups[0]?.id ?? null;
  const firstInputParameterCategoryId = parameterGroups.find(category => (
    category.parameters.some(({ originalIndex }) => originalIndex === 0)
  ))?.id ?? null;
  const isSelectedParameterCategoryAvailable = selectedParameterCategoryId !== null
    && parameterGroups.some(category => category.id === selectedParameterCategoryId);
  const activeParameterCategoryId = isSelectedParameterCategoryAvailable
    ? selectedParameterCategoryId
    : firstParameterCategoryId;
  const templateLabel = language === 'ko' ? '입력 템플릿' : 'Input template';
  const alloyTypeLabel = language === 'ko' ? '합금 계열' : 'Alloy family';
  const templateChoiceHelpId = `${fieldIdPrefix}-template-choice-help`;
  const inputPayloadHelpId = `${fieldIdPrefix}-input-payload-help`;
  const tdbFileHelpId = `${fieldIdPrefix}-tdb-file-help`;
  const tdbFileDefaultOptionLabel = templateDefaultTdbFile
    ? `${t('simulation2.parameters.tdbFileCaseDefault')} (${templateDefaultTdbFile})`
    : t('simulation2.parameters.tdbFileCaseDefault');
  const effectiveTdbFile = selectedTdbFile ?? templateDefaultTdbFile;
  const phaseCalculatorDatabase = thermodynamicDatabaseCapabilities
    && thermodynamicDatabaseCapabilities.tdbFile.toLocaleLowerCase()
      === effectiveTdbFile?.toLocaleLowerCase()
    ? createPhaseCalculatorDatabaseFromCapabilities(thermodynamicDatabaseCapabilities)
    : null;
  const phaseAlloySignature = JSON.stringify(
    [effectiveTdbFile, editableParams.parameters
      .filter(parameter => (
        parameter.parameterName === 'Number of alloy elements'
        || parameter.parameterName === 'Alloy element'
        || parameter.parameterName === 'Weight fraction of alloy element'
      ))
      .map(parameter => [
        parameter.parameterName,
        parameter.occurrence,
        parameter.value ?? parameterDefaults?.get(getManualParameterIdentityKey(parameter)) ?? null,
      ])],
  );

  useEffect(() => {
    if (selectedParameterCategoryId === activeParameterCategoryId) return;
    setSelectedParameterCategoryId(activeParameterCategoryId);
  }, [activeParameterCategoryId, selectedParameterCategoryId]);

  useEffect(() => {
    const scroller = parameterCategoryScrollerRef.current;
    if (!scroller) return;

    const scrollCategoryTabsFromVerticalWheel = (event: WheelEvent) => {
      if (
        event.ctrlKey
        || event.deltaY === 0
        || Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ) {
        return;
      }

      const maximumScrollLeft = scroller.scrollWidth - scroller.clientWidth;
      if (maximumScrollLeft <= 0) return;

      const horizontalDelta = event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? event.deltaY * 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? event.deltaY * scroller.clientWidth
          : event.deltaY;
      const currentScrollLeft = scroller.scrollLeft;
      const canScrollInWheelDirection = horizontalDelta > 0
        ? currentScrollLeft < maximumScrollLeft
        : horizontalDelta < 0 && currentScrollLeft > 0;

      // 경계에서는 기본 세로 스크롤을 유지해 페이지 이동을 불필요하게 가로막지 않는다.
      if (!canScrollInWheelDirection) return;

      const nextScrollLeft = Math.min(
        maximumScrollLeft,
        Math.max(0, currentScrollLeft + horizontalDelta),
      );

      event.preventDefault();
      scroller.scrollLeft = nextScrollLeft;
    };

    scroller.addEventListener('wheel', scrollCategoryTabsFromVerticalWheel, {
      passive: false,
    });

    return () => {
      scroller.removeEventListener('wheel', scrollCategoryTabsFromVerticalWheel);
    };
  }, [shouldShowParameterFields]);

  useEffect(() => {
    activeParameterCategoryIdRef.current = activeParameterCategoryId;
    if (
      activeParameterCategoryId !== 'phases'
      || !shouldFocusPhaseCategoryTriggerRef.current
    ) return;

    shouldFocusPhaseCategoryTriggerRef.current = false;
    phaseCategoryTriggerRef.current?.focus();
  }, [activeParameterCategoryId]);

  useEffect(() => {
    const inputTemplate = editableParams.inputTemplate;
    if (!inputTemplate) {
      lastParameterCategoryTemplateRef.current = null;
      return;
    }
    if (
      firstParameterCategoryId === null
      || lastParameterCategoryTemplateRef.current === inputTemplate
    ) return;

    lastParameterCategoryTemplateRef.current = inputTemplate;
    setSelectedParameterCategoryId(
      autoFocusFirstParameter
        ? firstInputParameterCategoryId ?? firstParameterCategoryId
        : firstParameterCategoryId,
    );
  }, [
    autoFocusFirstParameter,
    editableParams.inputTemplate,
    firstInputParameterCategoryId,
    firstParameterCategoryId,
  ]);

  useEffect(() => {
    phaseCalculationRequestRef.current += 1;
    setPhaseCalculation({ status: 'idle' });
  }, [phaseAlloySignature]);

  const handleCalculatePossiblePhases = async (request: PossiblePhaseSelectionRequest) => {
    const calculationInitiator = typeof document !== 'undefined'
      && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const calculationInitiatorOwnedFocus = calculationInitiator !== null
      && calculationInitiator !== document.body;
    let didFocusMoveAfterCalculationStarted = false;
    const trackCalculationFocusMove = (event: FocusEvent) => {
      if (
        event.target instanceof HTMLElement
        && event.target !== calculationInitiator
        && event.target !== document.body
      ) {
        didFocusMoveAfterCalculationStarted = true;
      }
    };
    if (calculationInitiatorOwnedFocus) {
      document.addEventListener('focusin', trackCalculationFocusMove, true);
    }
    const openPhaseCalculationResult = () => {
      if (
        activeParameterCategoryIdRef.current !== 'elements-composition'
        || didFocusMoveAfterCalculationStarted
        || phaseCategoryTriggerRef.current === null
      ) {
        shouldFocusPhaseCategoryTriggerRef.current = false;
        return;
      }
      shouldFocusPhaseCategoryTriggerRef.current = calculationInitiatorOwnedFocus;
      setSelectedParameterCategoryId('phases');
    };
    const requestId = phaseCalculationRequestRef.current + 1;
    phaseCalculationRequestRef.current = requestId;
    setPhaseCalculation({ status: 'loading' });
    try {
      const preview = await getThermodynamicDatabasePreview(request.database);
      const result = await calculatePossiblePhases({
        ...request,
        database_content: preview.content,
      });
      if (phaseCalculationRequestRef.current !== requestId) return;

      const orderedPhases = orderPossiblePhasesForLiquidMatrix(result.possible_phases);
      const hasPhaseParameters = editableParams.parameters.some(
        parameter => parameter.parameterName === 'Phase',
      );
      const matrixPhaseParameter = editableParams.parameters.find(
        parameter => parameter.parameterName === 'Initial matrix phase',
      );
      if (!hasPhaseParameters || !matrixPhaseParameter) {
        throw new Error(
          language === 'ko'
            ? '선택한 입력 템플릿에 Phase와 Initial matrix phase 파라미터가 모두 필요합니다.'
            : 'The input template must define Phase and Initial matrix phase.',
        );
      }

      const orderedResult = { ...result, possible_phases: orderedPhases };
      onParameterListValueChange('Phase', orderedPhases.map(phase => phase.name));
      onParameterValueChange(
        'Initial matrix phase',
        matrixPhaseParameter.occurrence,
        'PH1',
      );
      setPhaseCalculation({ status: 'success', result: orderedResult });
      openPhaseCalculationResult();
    } catch (error) {
      if (phaseCalculationRequestRef.current !== requestId) return;
      setPhaseCalculation({
        status: 'error',
        message: error instanceof Error
          ? error.message
          : (language === 'ko'
              ? '가능한 상 계산에 실패했습니다.'
              : 'Possible phase calculation failed.'),
      });
      openPhaseCalculationResult();
    } finally {
      if (calculationInitiatorOwnedFocus) {
        document.removeEventListener('focusin', trackCalculationFocusMove, true);
      }
    }
  };

  const handleTemplateSelection = (value: string) => {
    if (value === IMPORT_HISTORICAL_TEMPLATE_VALUE) {
      onImportHistoricalParameters();
      return;
    }
    if (value === CREATE_BLANK_TEMPLATE_VALUE) {
      void onCreateBlankParameters();
      return;
    }
    void onInputTemplateChange(value);
  };

  const handleInputPayloadFileChange = (file: File | undefined) => {
    if (!file) return;
    void onImportInputPayloadFile(file);
  };

  const focusFirstParameterForTemplate = (
    element: HTMLInputElement | null,
    originalIndex: number,
  ) => {
    if (
      !element
      || !autoFocusFirstParameter
      || originalIndex !== 0
      || !editableParams.inputTemplate
      || lastAutoFocusedTemplateRef.current === editableParams.inputTemplate
    ) {
      return;
    }

    lastAutoFocusedTemplateRef.current = editableParams.inputTemplate;
    element.focus();
  };

  return (
    <section
      className={cn(
        styles.parameterContainer,
        'min-h-full min-w-0 w-full bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]',
      )}
    >
      <Tabs
        value={activeParameterCategoryId ?? ''}
        onValueChange={setSelectedParameterCategoryId}
        orientation="horizontal"
        className={styles.parameterCategoryTabs}
      >
        {shouldShowParameterFields && (
          <div
            ref={parameterCategoryScrollerRef}
            className={styles.parameterCategoryTabScroller}
          >
            <TabsList
              className={styles.parameterCategoryTabList}
              aria-label={language === 'ko'
                ? '시뮬레이션 파라미터 카테고리'
                : 'Simulation parameter categories'}
            >
              {parameterGroups.map((category) => {
                const categoryLabel = category.label[language === 'ko' ? 'ko' : 'en'];
                const parameterCountLabel = language === 'ko'
                  ? `${category.parameters.length}개 필드`
                  : `${category.parameters.length} ${category.parameters.length === 1 ? 'field' : 'fields'}`;
                const hasValidationError = category.parameters.some(
                  ({ originalIndex }) => validationParameterIndexes.has(originalIndex),
                );
                const reviewLabel = language === 'ko' ? '검토 필요' : 'Needs review';

                return (
                  <TabsTrigger
                    ref={category.id === 'phases' ? phaseCategoryTriggerRef : undefined}
                    key={category.id}
                    value={category.id}
                    className={styles.parameterCategoryTabTrigger}
                    data-invalid={hasValidationError ? 'true' : undefined}
                    aria-label={[
                      categoryLabel,
                      parameterCountLabel,
                      ...(hasValidationError ? [reviewLabel] : []),
                    ].join(', ')}
                  >
                    <span
                      className={styles.parameterCategoryNumber}
                      aria-hidden="true"
                    >
                      {category.number === null
                        ? '—'
                        : String(category.number).padStart(2, '0')}
                    </span>
                    <span className={styles.parameterCategoryTabLabel}>{categoryLabel}</span>
                    <span
                      className={styles.parameterCategoryFieldCount}
                      aria-hidden="true"
                    >
                      {parameterCountLabel}
                    </span>
                    {hasValidationError && (
                      <AlertTriangle
                        className={styles.parameterCategoryErrorIcon}
                        aria-hidden="true"
                      />
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>
        )}

        <div className={styles.parameterBody}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--pfm-border,#e2e8f0)] pb-3">
        <h3 className="text-sm font-semibold tracking-tight">{t('simulation2.parameters.editorTitle')}</h3>
        <div
          className={cn(
            'inline-flex min-h-6 items-center gap-1.5 rounded-full px-2 text-xs font-medium',
            hasUnsavedChanges
              ? 'bg-[var(--pfm-status-warning-soft,#fef3c7)] text-[var(--pfm-status-warning,#a15c07)]'
              : 'bg-[var(--pfm-status-success-soft,#e7f6ef)] text-[var(--pfm-status-success,#166a4f)]',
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
        <div className="grid gap-3 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3">
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${fieldIdPrefix}-template`} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
                {templateLabel}
              </Label>
              <select
                id={`${fieldIdPrefix}-template`}
                name="inputTemplate"
                value={selectedTemplate}
                disabled={isLoading || isEditingLocked}
                aria-describedby={templateChoiceHelpId}
                onChange={event => handleTemplateSelection(event.target.value)}
                className="flex h-10 w-full rounded-[var(--pfm-radius-control,0.5rem)] border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11"
              >
                <option value="">
                  {language === 'ko' ? '템플릿을 선택하세요' : 'Choose a template'}
                </option>
                <optgroup label={language === 'ko' ? 'Lab 서버 기본 템플릿' : 'Lab server templates'}>
                  {inputTemplates.map(template => (
                    <option key={template.inputTemplate} value={template.inputTemplate}>
                      {template.inputTemplate}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={language === 'ko' ? '빈 템플릿' : 'Blank template'}>
                  <option value={CREATE_BLANK_TEMPLATE_VALUE}>
                    {language === 'ko' ? '모든 파라미터를 비우고 시작' : 'Start with blank parameters'}
                  </option>
                </optgroup>
                <optgroup label={language === 'ko' ? '과거 실험 기록' : 'Past experiment records'}>
                  <option value={IMPORT_HISTORICAL_TEMPLATE_VALUE}>
                    {language === 'ko' ? '과거 실험 데이터 불러오기' : 'Load past experiment data'}
                  </option>
                </optgroup>
              </select>
              <p id={templateChoiceHelpId} className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
                {language === 'ko'
                  ? 'Lab 기본값, 빈 파라미터, 과거 Job 기록 중 하나를 선택하세요.'
                  : 'Choose Lab defaults, blank parameters, or a template from a past job.'}
              </p>
            </div>
            <dl className="min-w-32 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface,#fff)] px-3 py-2 text-xs">
              <dt className="text-[var(--pfm-text-muted,#64748b)]">{alloyTypeLabel}</dt>
              <dd className="mt-0.5 font-medium text-[var(--pfm-text,#0f172a)]">
                {editableParams.alloyType ?? '—'}
              </dd>
            </dl>
          </div>

          {hasTemplate && (
            <div className="min-w-0 space-y-1.5 border-t border-[var(--pfm-border,#e2e8f0)] pt-3">
              <Label htmlFor={`${fieldIdPrefix}-tdb-file`} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
                {t('simulation2.parameters.tdbFile')}
              </Label>
              <select
                id={`${fieldIdPrefix}-tdb-file`}
                name="tdbFile"
                value={selectedTdbFile ?? ''}
                disabled={isLoading || isEditingLocked || isLoadingThermodynamicDatabases}
                aria-describedby={tdbFileHelpId}
                onChange={event => onTdbFileChange?.(event.target.value || null)}
                className="flex h-10 w-full rounded-[var(--pfm-radius-control,0.5rem)] border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11"
              >
                <option value="">{tdbFileDefaultOptionLabel}</option>
                {thermodynamicDatabases.map(fileName => (
                  <option key={fileName} value={fileName}>{fileName}</option>
                ))}
              </select>
              <p id={tdbFileHelpId} className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
                {thermodynamicDatabaseError
                  ? thermodynamicDatabaseError
                  : isLoadingThermodynamicDatabases
                    ? t('simulation2.parameters.tdbFileLoading')
                    : t('simulation2.parameters.tdbFileHelp')}
              </p>
            </div>
          )}
        </div>

        <div className="grid gap-3 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--pfm-text,#0f172a)]">
              {t('simulation2.parameters.inputFileTitle')}
            </p>
            <p id={inputPayloadHelpId} className="mt-1 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.parameters.inputFileHelp')}
            </p>
          </div>
          <input
            ref={inputPayloadFileRef}
            type="file"
            accept=".txt,text/plain"
            className="sr-only"
            disabled={isLoading || isEditingLocked}
            aria-describedby={inputPayloadHelpId}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              handleInputPayloadFileChange(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-10 shrink-0"
            disabled={isLoading || isEditingLocked}
            onClick={() => inputPayloadFileRef.current?.click()}
          >
            <FileUp className="mr-2 h-4 w-4" aria-hidden="true" />
            {isLoading
              ? t('simulation2.parameters.inputFileImporting')
              : t('simulation2.parameters.inputFileSelect')}
          </Button>

          {inputPayloadImportResult && (
            <div className="min-w-0 rounded-[var(--pfm-radius-control,0.5rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-success,#166a4f)_30%,transparent)] bg-[var(--pfm-status-success-soft,#e7f6ef)] px-3 py-2 text-xs leading-5 text-[var(--pfm-status-success,#166a4f)] sm:col-span-2" role="status">
              <p className="font-semibold break-all">{inputPayloadImportResult.fileName}</p>
              <p>
                {language === 'ko'
                  ? `${inputPayloadImportResult.parameterCount}개 파라미터 중 ${inputPayloadImportResult.mappedParameterCount}개 값을 불러왔습니다.`
                  : `Imported ${inputPayloadImportResult.mappedParameterCount} values across ${inputPayloadImportResult.parameterCount} parameters.`}
              </p>
              {!hasTemplate && (
                <p className="mt-1">{t('simulation2.parameters.inputFileNeedsTemplate')}</p>
              )}
              {inputPayloadImportResult.unmappedInputNames.length > 0 && (
                <p className="mt-1 break-words">
                  {t('simulation2.parameters.inputFileUnmapped')}: {' '}
                  {inputPayloadImportResult.unmappedInputNames.join(', ')}
                </p>
              )}
            </div>
          )}

          {inputPayloadImportErrorDetails && (
            <div className="min-w-0 sm:col-span-2">
              <ApiErrorNotice error={inputPayloadImportErrorDetails} compact />
            </div>
          )}
        </div>

        {warnings.length > 0 && (
          <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-warning,#a15c07)_30%,transparent)] bg-[var(--pfm-status-warning-soft,#fef3c7)] px-3 py-2 text-xs text-[var(--pfm-status-warning,#a15c07)]" role="status">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {language === 'ko' ? '파라미터 경고' : 'Parameter warnings'}
            </div>
            <ul className="mt-2 space-y-2">
              {warnings.map((warning, index) => (
                <li key={`${warning.field ?? 'parameter'}-${index}`}>
                  <p>{warning.message}</p>
                  {(warning.field || warning.from !== undefined || warning.to !== undefined) && (
                    <p className="break-words text-[var(--pfm-status-warning,#a15c07)]">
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

        {validationErrorDetails && <ApiErrorNotice error={validationErrorDetails} compact />}

        {hasMatrixPhaseContextUnresolvedError && (
          <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-warning,#a15c07)_30%,transparent)] bg-[var(--pfm-status-warning-soft,#fef3c7)] px-3 py-2 text-xs text-[var(--pfm-status-warning,#a15c07)]" role="alert">
            {language === 'ko'
              ? '구 Matrix phase를 현재 phase 참조로 바꾸려면 Phase 값을 먼저 지정해주세요.'
              : 'To resolve the legacy Matrix phase reference, set the Phase values first.'}
          </div>
        )}

        {displayMissingFields.length > 0 && (
          <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-warning,#a15c07)_30%,transparent)] bg-[var(--pfm-status-warning-soft,#fef3c7)] px-3 py-2 text-xs text-[var(--pfm-status-warning,#a15c07)]">
            <p className="font-semibold">
              {language === 'ko' ? '저장 전 확인이 필요한 항목' : 'Items requiring review before saving'}
            </p>
            <p className="mt-1 break-words">{displayMissingFields.join(', ')}</p>
          </div>
        )}

        {!shouldShowParameterFields ? (
          <div className="rounded-[var(--pfm-radius-control,0.5rem)] border border-dashed border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-3 py-4 text-sm leading-6 text-[var(--pfm-text-muted,#64748b)]">
            {language === 'ko'
              ? '입력 템플릿 드롭다운에서 새로 만들거나 과거 Job 입력을 불러오세요.'
              : 'Use the input template dropdown to create new parameters or load input from a past job.'}
          </div>
        ) : (
          <>
            {parameterGroups.map((category) => {
              const parameterNameGroups = groupCategorizedParametersByName(category.parameters);

              return (
                <TabsContent
                  key={category.id}
                  value={category.id}
                  className={styles.parameterCategoryContent}
                >
                    {category.id === 'elements-composition' ? (
                      <PeriodicTableCompositionEditor
                        elementParameters={category.parameters.filter(
                          ({ parameter }) => parameter.parameterName === 'Alloy element',
                        )}
                        compositionParameters={category.parameters.filter(
                          ({ parameter }) => parameter.parameterName === 'Weight fraction of alloy element',
                        )}
                        countParameter={category.parameters.find(
                          ({ parameter }) => parameter.parameterName === 'Number of alloy elements',
                        )}
                        parameterDefaults={parameterDefaults}
                        language={language}
                        disabled={isLoading || isEditingLocked}
                        invalidParameterIndexes={validationParameterIndexes}
                        compositionValidationError={compositionValidationError}
                        database={phaseCalculatorDatabase}
                        isLoadingDatabaseMetadata={isLoadingThermodynamicDatabaseCapabilities}
                        databaseMetadataError={thermodynamicDatabaseCapabilitiesError}
                        isCalculatingPossiblePhases={phaseCalculation.status === 'loading'}
                        onCalculatePossiblePhases={request => {
                          void handleCalculatePossiblePhases(request);
                        }}
                        onParameterValueChange={onParameterValueChange}
                        onParameterListValueChange={onParameterListValueChange}
                      />
                    ) : (
                      <>
                        <div className={cn('grid gap-3', styles.catalogParameterGrid)}>
                        {parameterNameGroups.map((parameterNameGroup) => {
                        if (
                          parameterNameGroup.parameterName === 'Phase'
                          || parameterNameGroup.parameters.length > 1
                        ) {
                          listParameterNamesRef.current.add(parameterNameGroup.parameterName);
                        }
                        const isListParameter = listParameterNamesRef.current.has(
                          parameterNameGroup.parameterName,
                        );
                        const firstParameter = parameterNameGroup.parameters[0];
                        const groupId = `${fieldIdPrefix}-parameter-group-${firstParameter.originalIndex}`;

                        if (isListParameter) {
                          const inputId = `${groupId}-list`;
                          const descriptionId = `${inputId}-description`;
                          const validationMessageId = `${inputId}-validation`;
                          const invalidParameters = parameterNameGroup.parameters.filter(({
                            originalIndex,
                          }) => validationParameterIndexes.has(originalIndex));
                          const isBackendInvalid = invalidParameters.length > 0;
                          const validationMessages = invalidParameters.flatMap(({
                            originalIndex,
                          }) => getValidationMessages(validationErrors, originalIndex));
                          const listValue = parameterNameGroup.parameters
                            .flatMap(({ parameter }) => (
                              parameter.value === null ? [] : [parameter.value]
                            ))
                            .join(',');
                          const listDefaultValue = parameterDefaults
                            ? parameterNameGroup.parameters
                              .flatMap(({ parameter }) => {
                                const defaultValue = parameterDefaults.get(
                                  getManualParameterIdentityKey(parameter),
                                );
                                return defaultValue === null || defaultValue === undefined
                                  ? []
                                  : [defaultValue];
                              })
                              .join(',')
                            : '';
                          const showListDefaultHint = listValue === '' && listDefaultValue !== '';

                          return (
                            <div
                              key={parameterNameGroup.parameterName}
                              className="min-w-0 space-y-1.5"
                            >
                              <Label
                                htmlFor={inputId}
                                className="block min-w-0 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]"
                              >
                                {parameterNameGroup.parameterName}
                              </Label>
                              <Input
                                id={inputId}
                                name={`parameter-list-${firstParameter.originalIndex}`}
                                type="text"
                                inputMode="text"
                                disabled={isLoading || isEditingLocked}
                                value={activeListParameterNamesRef.current.has(
                                  parameterNameGroup.parameterName,
                                )
                                  ? listInputDrafts[parameterNameGroup.parameterName] ?? listValue
                                  : listValue}
                                placeholder={showListDefaultHint ? listDefaultValue : undefined}
                                onFocus={() => {
                                  activeListParameterNamesRef.current.add(
                                    parameterNameGroup.parameterName,
                                  );
                                  setListInputDrafts(current => ({
                                    ...current,
                                    [parameterNameGroup.parameterName]: listValue,
                                  }));
                                }}
                                onChange={(event) => {
                                  const nextListValue = event.target.value;
                                  setListInputDrafts(current => ({
                                    ...current,
                                    [parameterNameGroup.parameterName]: nextListValue,
                                  }));
                                  const nextValues = nextListValue === ''
                                    ? [null]
                                    : nextListValue
                                      .split(',')
                                      .map(value => value === '' ? null : value);
                                  onParameterListValueChange(
                                    parameterNameGroup.parameterName,
                                    nextValues,
                                  );
                                }}
                                onBlur={() => {
                                  activeListParameterNamesRef.current.delete(
                                    parameterNameGroup.parameterName,
                                  );
                                  setListInputDrafts(current => ({
                                    ...current,
                                    [parameterNameGroup.parameterName]: listValue,
                                  }));
                                }}
                                ref={element => focusFirstParameterForTemplate(
                                  element,
                                  firstParameter.originalIndex,
                                )}
                                aria-invalid={isBackendInvalid || undefined}
                                aria-describedby={isBackendInvalid
                                  ? `${descriptionId} ${validationMessageId}`
                                  : descriptionId}
                                className={cn(
                                  'h-9 text-sm [@media(pointer:coarse)]:h-11',
                                  isBackendInvalid && 'border-destructive focus-visible:ring-destructive',
                                )}
                              />
                              <p
                                id={descriptionId}
                                className="text-[0.6875rem] leading-4 text-[var(--pfm-text-muted,#64748b)]"
                              >
                                {language === 'ko'
                                  ? '여러 값은 쉼표(,)로 구분하세요.'
                                  : 'Separate multiple values with commas (,).'}
                              </p>
                              {showListDefaultHint && (
                                <p className="text-[0.6875rem] leading-4 text-[var(--pfm-text-muted,#94a3b8)]">
                                  {language === 'ko'
                                    ? `케이스 기본값: ${listDefaultValue}`
                                    : `Case default: ${listDefaultValue}`}
                                </p>
                              )}
                              {isBackendInvalid && (
                                <div
                                  id={validationMessageId}
                                  role="alert"
                                  className="space-y-1 text-xs text-destructive"
                                >
                                  {Array.from(new Set(
                                    (validationMessages.length > 0
                                      ? validationMessages
                                      : [validationUserMessage]
                                    ).filter(Boolean),
                                  )).map(message => <p key={message}>{message}</p>)}
                                </div>
                              )}
                            </div>
                          );
                        }

                        const { parameter, originalIndex } = firstParameter;
                        const inputId = `${fieldIdPrefix}-parameter-${originalIndex}`;
                        const descriptionId = `${inputId}-description`;
                        const validationMessageId = `${inputId}-validation`;
                        const isBackendInvalid = validationParameterIndexes.has(originalIndex);
                        const validationMessages = getValidationMessages(
                          validationErrors,
                          originalIndex,
                        );
                        const defaultValue = parameterDefaults?.get(
                          getManualParameterIdentityKey(parameter),
                        );
                        const showDefaultHint = parameter.value === null
                          && defaultValue !== null
                          && defaultValue !== undefined;

                        return (
                          <div key={parameterNameGroup.parameterName} className="min-w-0 space-y-1.5">
                            <Label
                              htmlFor={inputId}
                              className="min-w-0 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]"
                            >
                              {parameterNameGroup.parameterName}
                            </Label>
                            <Input
                              id={inputId}
                              name={`parameters.${originalIndex}.value`}
                              type="text"
                              inputMode="text"
                              disabled={isLoading || isEditingLocked}
                              value={parameter.value ?? ''}
                              placeholder={showDefaultHint ? defaultValue : undefined}
                              onChange={event => onParameterValueChange(
                                parameter.parameterName,
                                parameter.occurrence,
                                event.target.value === '' ? null : event.target.value,
                              )}
                              ref={element => focusFirstParameterForTemplate(
                                element,
                                originalIndex,
                              )}
                              aria-invalid={isBackendInvalid || undefined}
                              aria-describedby={isBackendInvalid
                                ? `${descriptionId} ${validationMessageId}`
                                : (showDefaultHint ? descriptionId : undefined)}
                              className={cn(
                                'h-9 text-sm [@media(pointer:coarse)]:h-11',
                                isBackendInvalid && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            {showDefaultHint && (
                              <p
                                id={descriptionId}
                                className="text-[0.6875rem] leading-4 text-[var(--pfm-text-muted,#94a3b8)]"
                              >
                                {language === 'ko'
                                  ? `케이스 기본값: ${defaultValue}`
                                  : `Case default: ${defaultValue}`}
                              </p>
                            )}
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
                        {category.id === 'phases' && phaseCalculation.status !== 'idle' && (
                          <div className="mt-3">
                            <PossiblePhasesPanel language={language} state={phaseCalculation} />
                          </div>
                        )}
                      </>
                    )}
                </TabsContent>
              );
            })}
          </>
        )}

          </div>
        </div>
      </Tabs>
    </section>
  );
}
