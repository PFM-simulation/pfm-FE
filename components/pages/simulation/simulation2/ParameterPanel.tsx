import {
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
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
import {
  createParameterFormLayout,
  getParameterLabelWidth,
  getParameterSelectOptions,
} from './parameterFormLayout';
import type { WeightFractionValidationError } from './parameterNumericDraft';
import { ParameterListFieldEditor } from './ParameterListFieldEditor';
import { ParameterDiagnosticsSummary } from './ParameterDiagnosticsSummary';
import type { ParameterDiagnosticsSummaryViewModel } from './parameterDiagnostics';
import { controlledByProfile, type ThermalProfile } from '@/lib/thermalProfile';
import { ThermalProfileEditor } from './ThermalProfileEditor';
import { ParameterProfilePanel, type ParameterProfilePreviewMode } from './ParameterProfilePanel';
import { ParameterReviewButton } from './ParameterReviewButton';
import { PeriodicTableCompositionEditor } from './PeriodicTableCompositionEditor';
import {
  getParameterSectionPanelId,
  getParameterSectionTabId,
  PARAMETER_INPUT_SETUP_SECTION_ID,
  PARAMETER_PROFILE_SECTION_ID,
} from './ParameterSectionTabs';
import { createParameterProfileDocument } from './parameterProfile';
import {
  getActiveParameterPhaseCount,
  getConditionallyHiddenParameterInputNames,
  getParameterToggleState,
  isPhaseCountControlledParameter,
} from './parameterVisibility';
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
  parameterDiagnostics?: ParameterDiagnosticsSummaryViewModel | null;
  activeParameterSectionId: string;
  parameterSectionIdPrefix: string;
  inputFileContent?: string | null;
  isInputPreviewLoading?: boolean;
  inputPreviewError?: unknown | null;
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
  /** API가 AI 생성 또는 검토 필요 상태로 표시한 canonical identity. */
  reviewRequiredParameterInputNames?: ReadonlySet<string>;
  reviewPendingInputName?: string | null;
  /** 상위 workflow가 계산한 조성 validation 결과. 편집 필드의 오류 표시에만 사용한다. */
  compositionValidationError: WeightFractionValidationError | null;
  validationErrorDetails: WorkflowState['errorDetails'] | null;
  inputPayloadImportResult?: SimulationInputPayloadImportViewModel | null;
  inputPayloadImportErrorDetails?: WorkflowState['errorDetails'] | null;
  isLoading: boolean;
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
  onThermalProfileChange?: (profile: ThermalProfile | null) => void;
  chatProfileText?: string;
  profileSessionKey?: string;
  onParameterListValueChange: (
    parameterName: string,
    values: (string | null)[],
  ) => void;
  onConfirmParameterReview: (inputName: string) => void | Promise<void>;
  onConfirmParameterReviews?: (inputNames: string[]) => void | Promise<void>;
}

export function ParameterPanel({
  editableParams,
  parameterDiagnostics = null,
  activeParameterSectionId,
  parameterSectionIdPrefix,
  inputFileContent = null,
  isInputPreviewLoading = false,
  inputPreviewError = null,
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
  reviewRequiredParameterInputNames,
  reviewPendingInputName = null,
  compositionValidationError,
  validationErrorDetails,
  inputPayloadImportResult = null,
  inputPayloadImportErrorDetails = null,
  isLoading,
  warnings,
  onInputTemplateChange,
  onTdbFileChange,
  onCreateBlankParameters,
  onImportHistoricalParameters,
  onImportInputPayloadFile,
  onParameterValueChange,
  onThermalProfileChange, chatProfileText, profileSessionKey,
  onParameterListValueChange,
  onConfirmParameterReview,
  onConfirmParameterReviews,
}: ParameterPanelProps) {
  const { language, t } = useOptionalLanguage();
  const [profilePreviewMode, setProfilePreviewMode] = useState<ParameterProfilePreviewMode>('markdown');
  const reviewConfirmationLabel = t('simulation2.parameters.confirmAiReview');
  const reviewConfirmationPendingLabel = t('simulation2.parameters.confirmingAiReview');
  const fieldIdPrefix = parameterSectionIdPrefix;
  const inputPayloadFileRef = useRef<HTMLInputElement>(null);
  const lastAutoFocusedTemplateRef = useRef<string | null>(null);
  const phaseCalculationRequestRef = useRef(0);
  const [phaseCalculation, setPhaseCalculation] = useState<PossiblePhaseCalculationState>({
    status: 'idle',
  });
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
  const activePhaseCount = getActiveParameterPhaseCount(editableParams.parameters, parameterDefaults);
  const conditionallyHiddenParameterInputNames = getConditionallyHiddenParameterInputNames(
    editableParams.parameters,
    parameterDefaults,
  );
  const parameterGroups = Array.from(parameterCategoryDictionary.values())
    .map(category => ({
      ...category,
      parameters: category.parameters.filter(
        ({ parameter }) => parameter.inputName !== PHASE_COUNT_INPUT_NAME,
      ),
    }))
    .filter(category => category.parameters.length > 0);
  const activeParameterGroup = parameterGroups.find(
    category => category.id === activeParameterSectionId,
  ) ?? null;
  const templateLabel = language === 'ko' ? '입력 템플릿' : 'Input template';
  const alloyTypeLabel = language === 'ko' ? '합금 계열' : 'Alloy family';
  const templateChoiceHelpId = `${fieldIdPrefix}-template-choice-help`;
  const inputPayloadHelpId = `${fieldIdPrefix}-input-payload-help`;
  const tdbFileHelpId = `${fieldIdPrefix}-tdb-file-help`;
  const tdbFileDefaultOptionLabel = templateDefaultTdbFile
    ? `${t('simulation2.parameters.tdbFileCaseDefault')} (${templateDefaultTdbFile})`
    : t('simulation2.parameters.tdbFileCaseDefault');
  const effectiveTdbFile = selectedTdbFile ?? templateDefaultTdbFile;
  const parameterProfileDocument = useMemo(() => createParameterProfileDocument({
    alloyType: editableParams.alloyType,
    inputTemplate: editableParams.inputTemplate,
    language,
    parameterDefaults,
    parameters: editableParams.parameters,
    thermodynamicDatabase: effectiveTdbFile ?? null,
  }), [
    editableParams.alloyType,
    editableParams.inputTemplate,
    editableParams.parameters,
    effectiveTdbFile,
    language,
    parameterDefaults,
  ]);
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
    phaseCalculationRequestRef.current += 1;
    setPhaseCalculation({ status: 'idle' });
  }, [phaseAlloySignature]);

  const handleCalculatePossiblePhases = async (request: PossiblePhaseSelectionRequest) => {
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
        'min-w-0 w-full bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]',
      )}
    >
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

          <div className="space-y-3 bg-white pt-3">
        {parameterDiagnostics && <ParameterDiagnosticsSummary summary={parameterDiagnostics}
          hasUnsavedChanges={hasUnsavedChanges} language={language} />}
        {activeParameterSectionId === PARAMETER_INPUT_SETUP_SECTION_ID && (
        <div
          id={getParameterSectionPanelId(fieldIdPrefix, PARAMETER_INPUT_SETUP_SECTION_ID)}
          role="tabpanel"
          aria-labelledby={getParameterSectionTabId(fieldIdPrefix, PARAMETER_INPUT_SETUP_SECTION_ID)}
          className="overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] shadow-[0_1px_3px_rgb(15_23_42/0.08)]"
        >
          <div className={styles.sectionHeader}>
            <span className={styles.sectionHeaderTitle}>
              {language === 'ko' ? '입력 설정' : 'Input setup'}
            </span>
            <span className={styles.sectionHeaderMeta}>
              {language === 'ko' ? '템플릿 · TDB · 파일' : 'Template · TDB · File'}
            </span>
          </div>
          <div className="grid gap-3 p-4">
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${fieldIdPrefix}-template`} className="text-xs text-[var(--pfm-text-muted,#64748b)]">
                {templateLabel}
              </Label>
              <select
                id={`${fieldIdPrefix}-template`}
                name="inputTemplate"
                value={selectedTemplate}
                disabled={isLoading}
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
                <optgroup label={language === 'ko' ? '과거 시뮬레이션 기록' : 'Past simulation records'}>
                  <option value={IMPORT_HISTORICAL_TEMPLATE_VALUE}>
                    {language === 'ko' ? '과거 시뮬레이션 데이터 불러오기' : 'Load past simulation data'}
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
                disabled={isLoading || isLoadingThermodynamicDatabases}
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
          {onThermalProfileChange && (
            <ThermalProfileEditor
              key={JSON.stringify([profileSessionKey, editableParams?.inputTemplate, editableParams?.thermalProfile])}
              value={editableParams?.thermalProfile}
              parameters={editableParams?.parameters ?? []}
              defaults={parameterDefaults}
              chatText={chatProfileText}
              disabled={isLoading || !editableParams?.inputTemplate}
              ko={language === 'ko'}
              onChange={onThermalProfileChange}
            />
          )}
          <div className="grid gap-3 border-t border-[var(--pfm-border,#e2e8f0)] pt-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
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
            className="sr-only"
            disabled={isLoading}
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
            disabled={isLoading}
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
          </div>
        </div>
        )}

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

        {activeParameterSectionId === PARAMETER_PROFILE_SECTION_ID && (
          <ParameterProfilePanel
            document={parameterProfileDocument}
            previewMode={profilePreviewMode}
            onPreviewModeChange={setProfilePreviewMode}
            inputPreview={{ content: inputFileContent, isLoading: isInputPreviewLoading, error: inputPreviewError, hasUnsavedChanges }}
            panelId={getParameterSectionPanelId(
              fieldIdPrefix,
              PARAMETER_PROFILE_SECTION_ID,
            )}
            tabId={getParameterSectionTabId(
              fieldIdPrefix,
              PARAMETER_PROFILE_SECTION_ID,
            )}
          />
        )}

        {activeParameterSectionId !== PARAMETER_INPUT_SETUP_SECTION_ID
          && activeParameterSectionId !== PARAMETER_PROFILE_SECTION_ID
          && (!shouldShowParameterFields ? (
          <div
            id={getParameterSectionPanelId(fieldIdPrefix, activeParameterSectionId)}
            role="tabpanel"
            aria-labelledby={getParameterSectionTabId(fieldIdPrefix, activeParameterSectionId)}
            className="rounded-[var(--pfm-radius-control,0.5rem)] border border-dashed border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-3 py-4 text-sm leading-6 text-[var(--pfm-text-muted,#64748b)]"
          >
            {language === 'ko'
              ? '입력 템플릿 드롭다운에서 새로 만들거나 과거 Job 입력을 불러오세요.'
              : 'Use the input template dropdown to create new parameters or load input from a past job.'}
          </div>
        ) : activeParameterGroup ? (
          <div
            id={getParameterSectionPanelId(fieldIdPrefix, activeParameterGroup.id)}
            role="tabpanel"
            aria-labelledby={getParameterSectionTabId(fieldIdPrefix, activeParameterGroup.id)}
            className="overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#e2e8f0)] shadow-[0_1px_3px_rgb(15_23_42/0.08)]"
          >
            {[activeParameterGroup].map((category) => {
              const categoryLabel = category.label[language === 'ko' ? 'ko' : 'en'];
              const sectionReviewInputNames = (parameterCategoryDictionary.get(category.id)?.parameters ?? category.parameters)
                .filter(({ parameter }) => reviewRequiredParameterInputNames?.has(parameter.inputName))
                .map(({ parameter }) => parameter.inputName);
              const visibleCategoryParameters = category.parameters.filter(({
                parameter,
                originalIndex,
              }) => (
                !conditionallyHiddenParameterInputNames.has(parameter.inputName.toUpperCase())
                || validationParameterIndexes.has(originalIndex)
              ));
              const parameterCountLabel = language === 'ko'
                ? `${visibleCategoryParameters.length}개 필드`
                : `${visibleCategoryParameters.length} ${visibleCategoryParameters.length === 1 ? 'field' : 'fields'}`;
              const parameterNameGroups = groupCategorizedParametersByName(
                visibleCategoryParameters,
              );
              const parameterFormLayout = createParameterFormLayout(
                category.id,
                parameterNameGroups,
                language,
              );

              return (
                <div
                  key={category.id}
                  className="border-[var(--pfm-border,#e2e8f0)] last:border-b-0"
                >
                  <div
                    className={styles.sectionHeader}
                  >
                    <span className={styles.sectionHeaderTitle}>
                      {categoryLabel}
                    </span>
                    <span className={styles.sectionHeaderMeta}>
                      {parameterCountLabel}
                    </span>
                  </div>
                  <div className={styles.sectionContent}>
                    {onConfirmParameterReviews && <Button type="button" variant="outline" size="sm" className="mb-3"
                      disabled={isLoading || hasUnsavedChanges || Boolean(reviewPendingInputName) || !sectionReviewInputNames.length}
                      onClick={() => { void onConfirmParameterReviews(sectionReviewInputNames); }}>
                      <CheckCircle2 className="h-4 w-4" />{language === 'ko' ? '섹션 컨펌' : 'Confirm section'} ({sectionReviewInputNames.length})
                    </Button>}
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
                        reviewRequiredParameterInputNames={reviewRequiredParameterInputNames}
                        reviewConfirmationLabel={reviewConfirmationLabel}
                        reviewConfirmationPendingLabel={reviewConfirmationPendingLabel}
                        reviewPendingInputName={reviewPendingInputName}
                        isReviewConfirmationDisabled={hasUnsavedChanges}
                        disabled={isLoading}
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
                        onConfirmParameterReview={onConfirmParameterReview}
                      />
                    ) : (
                      <>
                        <div className={styles.catalogParameterGrid}>
                        {parameterFormLayout.map((layoutItem) => {
                        if (layoutItem.kind === 'section') {
                          return (
                            <h3
                              key={`parameter-section-${layoutItem.id}`}
                              className={styles.parameterSubsectionHeader}
                            >
                              {layoutItem.label}
                            </h3>
                          );
                        }

                        const { fieldSize, parameterGroup: parameterNameGroup } = layoutItem;
                        const fieldWidthStyle = {
                          '--parameter-label-width': getParameterLabelWidth(
                            parameterNameGroup.parameterName,
                          ),
                        } as CSSProperties;
                        const isPhaseCountControlled = parameterNameGroup.parameters.every(
                          ({ parameter }) => isPhaseCountControlledParameter(parameter.inputName),
                        );
                        const isListParameter = isPhaseCountControlled
                          || parameterNameGroup.parameterName === 'Phase'
                          || parameterNameGroup.parameters.length > 1;
                        const firstParameter = parameterNameGroup.parameters[0];
                        const groupId = `${fieldIdPrefix}-parameter-group-${firstParameter.originalIndex}`;

                        if (isListParameter) {
                          const items = parameterNameGroup.parameters.map(({
                            parameter,
                            originalIndex,
                          }) => ({
                            inputName: parameter.inputName,
                            originalIndex,
                            value: parameter.value,
                            defaultValue: parameterDefaults?.get(
                              getManualParameterIdentityKey(parameter),
                            ),
                            isInvalid: validationParameterIndexes.has(originalIndex),
                            validationMessages: getValidationMessages(
                              validationErrors,
                              originalIndex,
                            ),
                            isReviewRequired: reviewRequiredParameterInputNames?.has(
                              parameter.inputName,
                            ) ?? false,
                          }));
                          const itemsIdentity = items.map(item => item.inputName).join('\u0001');

                          return (
                            <ParameterListFieldEditor
                              key={`${parameterNameGroup.parameterName}:${itemsIdentity}`}
                              idPrefix={`${groupId}-list`}
                              label={parameterNameGroup.parameterName}
                              items={items}
                              fieldSize={fieldSize}
                              language={language}
                              disabled={isLoading}
                              controlledVisibleCount={isPhaseCountControlled ? activePhaseCount : undefined}
                              fallbackValidationMessage={validationUserMessage}
                              reviewConfirmationLabel={reviewConfirmationLabel}
                              reviewConfirmationPendingLabel={reviewConfirmationPendingLabel}
                              reviewPendingInputName={reviewPendingInputName}
                              isReviewConfirmationDisabled={hasUnsavedChanges}
                              onValuesChange={values => onParameterListValueChange(
                                parameterNameGroup.parameterName,
                                values,
                              )}
                              onConfirmReview={onConfirmParameterReview}
                              onFirstInputRef={focusFirstParameterForTemplate}
                            />
                          );
                        }

                        const { parameter, originalIndex } = firstParameter;
                        const inputId = `${fieldIdPrefix}-parameter-${originalIndex}`;
                        const dtoInputNameId = `${inputId}-dto-input-name`;
                        const descriptionId = `${inputId}-description`;
                        const validationMessageId = `${inputId}-validation`;
                        const thermalOverride = !!editableParams?.thermalProfile && controlledByProfile.has(parameter.inputName);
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
                        const toggleState = getParameterToggleState(
                          parameter.inputName,
                          parameter.value,
                          defaultValue,
                        );
                        const selectOptions = getParameterSelectOptions(
                          parameter.inputName,
                          parameter.value,
                          defaultValue,
                          language,
                        );
                        const effectiveSelectValue = parameter.value ?? defaultValue ?? '';
                        const isReviewRequired = reviewRequiredParameterInputNames?.has(
                          parameter.inputName,
                        ) ?? false;
                        const fieldDescriptionIds = isBackendInvalid
                          ? `${dtoInputNameId} ${showDefaultHint ? `${descriptionId} ` : ''}${validationMessageId}`
                          : `${dtoInputNameId}${showDefaultHint ? ` ${descriptionId}` : ''}`;

                        return (
                          <div
                            key={parameterNameGroup.parameterName}
                            className={styles.catalogParameterField}
                            data-field-size={fieldSize}
                            data-review-required={isReviewRequired || undefined}
                            style={fieldWidthStyle}
                          >
                            <Label
                              htmlFor={inputId}
                              className={styles.parameterFieldLabel}
                              title={parameterNameGroup.parameterName}
                            >
                              <span className={styles.parameterFieldLabelText}>
                                {parameterNameGroup.parameterName}
                                {thermalOverride && (language === 'ko' ? ' · 열처리표 우선' : ' · Profile override')}
                              </span>
                            </Label>
                            <div className={styles.parameterControlRow}>
                              {toggleState ? (
                                <div className={styles.checkboxParameterControl}>
                                  <Checkbox
                                    id={inputId}
                                    name={`parameters.${originalIndex}.value`}
                                    className={cn(
                                      'h-5 w-5',
                                      isReviewRequired && styles.aiReviewControl,
                                    )}
                                    disabled={isLoading || thermalOverride}
                                    checked={toggleState.isChecked}
                                    aria-invalid={isBackendInvalid || undefined}
                                    aria-describedby={fieldDescriptionIds}
                                    onCheckedChange={checked => onParameterValueChange(
                                      parameter.parameterName,
                                      parameter.occurrence,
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
                                  name={`parameters.${originalIndex}.value`}
                                  value={effectiveSelectValue}
                                  disabled={isLoading || thermalOverride}
                                  onValueChange={value => onParameterValueChange(
                                    parameter.parameterName,
                                    parameter.occurrence,
                                    value,
                                  )}
                                >
                                  <SelectTrigger
                                    id={inputId}
                                    aria-invalid={isBackendInvalid || undefined}
                                    aria-describedby={fieldDescriptionIds}
                                    className={cn(
                                      'h-8 px-2.5 text-[0.8125rem] [@media(pointer:coarse)]:h-11',
                                      isReviewRequired && styles.aiReviewControl,
                                      isBackendInvalid && 'border-destructive focus:ring-destructive',
                                    )}
                                  >
                                    <SelectValue placeholder={showDefaultHint ? defaultValue : undefined} />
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
                                  name={`parameters.${originalIndex}.value`}
                                  type="text"
                                  inputMode="text"
                                  disabled={isLoading || thermalOverride}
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
                                  aria-describedby={fieldDescriptionIds}
                                  className={cn(
                                    'h-8 px-2.5 text-[0.8125rem] [@media(pointer:coarse)]:h-11',
                                    isReviewRequired && styles.aiReviewControl,
                                    isBackendInvalid && 'border-destructive focus-visible:ring-destructive',
                                  )}
                                />
                              )}
                              {isReviewRequired ? (
                                <ParameterReviewButton
                                  disabled={isLoading || hasUnsavedChanges}
                                  inputName={parameter.inputName}
                                  isPending={reviewPendingInputName === parameter.inputName}
                                  label={reviewConfirmationLabel}
                                  pendingLabel={reviewConfirmationPendingLabel}
                                  onConfirm={onConfirmParameterReview}
                                />
                              ) : null}
                            </div>
                            <p
                              id={dtoInputNameId}
                              className={styles.parameterIdentityMeta}
                              title={`(${parameter.inputName})`}
                            >
                              ({parameter.inputName})
                            </p>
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
                  </div>
                </div>
              );
            })}
          </div>
        ) : null)}

          </div>
        </div>
    </section>
  );
}
