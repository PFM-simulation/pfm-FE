import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { apiRequest } from '@/lib/apiClient';
import { confirmSimulationParameterReview } from '@/lib/api/simulations';
import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';
import { ParametersWorkbenchView } from '@/components/simulation/workbench/ParametersWorkbenchView';
import { ParameterDiagnosticsSummary } from '@/components/pages/simulation/simulation2/ParameterDiagnosticsSummary';
import {
  buildReplaceManualSimulationParametersBody,
  buildSimulationInputPreviewBody,
  getEditableCanonicalSimulationParameters,
  getParameterDiagnosticsSummary,
  getReviewRequiredParameterInputNames,
} from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import {
  PARAMETER_DIAGNOSTIC_SOURCES,
  PARAMETER_DIAGNOSTIC_STATUSES,
  parseSimulationParameterDiagnostic,
  type ParameterDiagnosticSource,
  type ParameterDiagnosticStatus,
} from '@/lib/api/parameterDiagnostics';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('sends single and bulk identities in the new request body without renaming them', async () => {
  const response = { simulationId: 'sim', parameters: { parameters: [] } };
  vi.mocked(apiRequest).mockResolvedValue(response);
  expect(await confirmSimulationParameterReview('sim', ['AB1'])).toEqual(response);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/simulations/sim/parameters/review-confirmation',
    { method: 'PUT', body: '{"inputNames":["AB1"]}' });
  await confirmSimulationParameterReview('sim', ['AB1', 'AB2', 'AB1']);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/simulations/sim/parameters/review-confirmation',
    { method: 'PUT', body: '{"inputNames":["AB1","AB2"]}' });
  vi.mocked(apiRequest).mockRejectedValue({ status: 409, code: 'CONFLICT' });
  await expect(confirmSimulationParameterReview('sim', ['AB1', 'AB2'])).rejects.toMatchObject({ status: 409 });
});

it('separates individual, section and all confirmation and disables requests while busy', () => {
  const individual = vi.fn(), bulk = vi.fn();
  const parameter = (inputName: string, parameterName: string) => ({ inputName, actualInputName: inputName,
    parameterLabel: parameterName, parameterName, occurrence: 1, value: '10' });
  const props = {
    editableParams: { alloyType: null, inputTemplate: 'test', inputTemplateVersion: null, parameterDictionaryVersion: null,
      parameters: [parameter('IM', 'Grid points in X direction'), parameter('JM', 'Grid points in Y direction'), parameter('COOLRATE', 'Cooling rate')] },
    activeParameterSectionId: 'domain-grid', parameterSectionIdPrefix: 'review-test', inputTemplates: [],
    hasUnsavedChanges: false, compositionValidationError: null, validationErrorDetails: null, isLoading: false, warnings: [],
    reviewRequiredParameterInputNames: new Set(['IM', 'COOLRATE']),
    onInputTemplateChange: vi.fn(), onCreateBlankParameters: vi.fn(), onImportHistoricalParameters: vi.fn(), onImportInputPayloadFile: vi.fn(),
    onParameterValueChange: vi.fn(), onParameterListValueChange: vi.fn(), onConfirmParameterReview: individual, onConfirmParameterReviews: bulk,
  };
  const surface = (busy = false, dirty = false) => <ParametersWorkbenchView layoutPersistenceEnabled={false} parameterNavigation={() => null}
    parameterPanel={<ParameterPanel {...props} isLoading={busy} hasUnsavedChanges={dirty} />} inputPayloadImportError={null} hasParameters isLoading={busy}
    isSaveParametersDisabled={false} isSaveParametersPending={false} onSaveParameters={vi.fn()}
    onCreateManualDraft={vi.fn()} onImportInputPayloadFile={vi.fn()} onShowChat={vi.fn()}
    onConfirmAllParameters={() => bulk([...props.reviewRequiredParameterInputNames])} reviewParameterCount={2} />;
  const view = render(surface());
  const confirmAll = screen.getByRole('button', { name: /전체 파라미터 컨펌/ });
  expect(confirmAll.nextElementSibling?.textContent).toContain('파라미터 저장');
  fireEvent.click(screen.getByRole('button', { name: /전체 파라미터 컨펌/ }));
  expect(bulk).toHaveBeenLastCalledWith(['IM', 'COOLRATE']);
  fireEvent.click(screen.getByRole('button', { name: /섹션 컨펌/ }));
  expect(bulk).toHaveBeenLastCalledWith(['IM']);
  fireEvent.click(screen.getByRole('button', { name: /\(IM\)/ }));
  expect(individual).toHaveBeenCalledWith('IM');
  view.rerender(surface(true));
  expect((screen.getByRole('button', { name: /전체 파라미터 컨펌/ }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: /섹션 컨펌/ }) as HTMLButtonElement).disabled).toBe(true);
  view.rerender(surface(false, true));
  expect((screen.getByRole('button', { name: /섹션 컨펌/ }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: /\(IM\)/ }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('textbox', { name: 'Grid points in X direction' }) as HTMLInputElement).disabled).toBe(false);
});

const canonical = (parameters: Array<Record<string, unknown>>) => ({
  contract: 'lab_parameter_dictionary_v2', alloyType: 'aluminum', inputTemplate: 'example',
  inputTemplateVersion: 'v1', parameterDictionaryVersion: 'v2', parameters,
});
const assessed = (inputName: string, value: string | null, status: ParameterDiagnosticStatus,
  source: ParameterDiagnosticSource = 'AI', generationStatus = 'AI_GENERATED') => ({
  inputName, actualInputName: inputName, parameterLabel: null, value, generationStatus,
  diagnostic: { status, source, reasonCode: 'ASSESSMENT', message: `${inputName}의 실험 조건을 확인해 주세요.` },
});

it('keeps the full dictionary while counting only server-assessed actions and real populated values', () => {
  const snapshot = canonical([
    assessed('NABT', '3', 'SET', 'USER'), assessed('AB4', null, 'INACTIVE'),
    assessed('WF4', null, 'INACTIVE'), assessed('IMORI', null, 'REQUIRED_MISSING'),
    assessed('DXL', 'not-a-number', 'INVALID'), assessed('COOLRATE', '-10', 'REVIEW_REQUIRED', 'REFERENCE', 'UNCHANGED'),
    assessed('OUTPUT', null, 'OPTIONAL_UNSET'), assessed('TSTART', null, 'UNKNOWN'),
    assessed('PH1', 'LIQUID:L', 'SET', 'THERMODYNAMIC'),
    { inputName: 'LEGACY', actualInputName: 'LEGACY', parameterLabel: null, value: null, generationStatus: 'AI_GENERATED' },
    ...Array.from({ length: 250 }, (_, index) => assessed(`UNUSED_${index}`, null, 'INACTIVE')),
  ]);
  const editable = getEditableCanonicalSimulationParameters(snapshot)!;
  expect(editable.parameters).toHaveLength(260);
  const summary = getParameterDiagnosticsSummary(snapshot)!;
  expect(summary).toMatchObject({ totalCount: 260, setValueCount: 4, inactiveCount: 252, optionalUnsetCount: 1, unknownCount: 2 });
  expect(summary.groups.map(group => [group.status, group.rows.map(row => row.inputName)])).toEqual([
    ['REQUIRED_MISSING', ['IMORI']], ['REVIEW_REQUIRED', ['COOLRATE']], ['INVALID', ['DXL']],
  ]);
  expect([...getReviewRequiredParameterInputNames(snapshot)]).toEqual(['COOLRATE']);
  render(<ParameterDiagnosticsSummary summary={summary} hasUnsavedChanges={false} language="ko" />);
  expect(screen.getByText('전체 항목 260개 · 값 설정 4개')).toBeTruthy();
  for (const text of ['추가 입력 필요 (1)', '값 검토 필요 (1)', '수정 필요 (1)', '참고값', 'COOLRATE의 실험 조건을 확인해 주세요.']) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(screen.queryByText('AB4')).toBeNull();
  expect(screen.queryByText('UNUSED_1')).toBeNull();
  expect(screen.getByText(/비워 둘 수 있는 선택 항목 1개/)).toBeTruthy();
});

it.each(PARAMETER_DIAGNOSTIC_STATUSES)('uses modern %s independent of provenance and old generation status', status => {
  for (const source of PARAMETER_DIAGNOSTIC_SOURCES) {
    for (const generationStatus of ['AI_GENERATED', 'REVIEW_REQUIRED', 'USER_CREATED', 'UNCHANGED']) {
      const snapshot = canonical([assessed('IMORI', '500', status, source, generationStatus)]);
      expect(getEditableCanonicalSimulationParameters(snapshot)?.parameters[0].value).toBe('500');
      expect([...getReviewRequiredParameterInputNames(snapshot)]).toEqual(status === 'REVIEW_REQUIRED' ? ['IMORI'] : []);
      expect(parseSimulationParameterDiagnostic(snapshot.parameters[0].diagnostic)?.source).toBe(source);
    }
  }
});

it('never confirms an empty proposal and retains populated legacy review compatibility without inventing missing errors', () => {
  for (const value of [null, '', '  ']) {
    expect([...getReviewRequiredParameterInputNames(canonical([assessed('IM', value, 'REVIEW_REQUIRED')]))]).toEqual([]);
  }
  const snapshot = canonical([
    { inputName: 'IM', parameterLabel: null, value: '0', generationStatus: 'AI_GENERATED' },
    { inputName: 'JM', parameterLabel: null, value: null, generationStatus: 'REVIEW_REQUIRED' },
  ]);
  expect([...getReviewRequiredParameterInputNames(snapshot)]).toEqual(['IM']);
  expect(getParameterDiagnosticsSummary(snapshot)?.groups[0].rows).toEqual([]);
  expect(getParameterDiagnosticsSummary(snapshot)?.groups[1].rows.map(row => row.inputName)).toEqual(['IM']);
  expect(getParameterDiagnosticsSummary(canonical([snapshot.parameters[1]]))).toBeNull();
});

it.each([
  null, {}, { status: 'REVIEW_REQUIRED', source: 'AI', reasonCode: 'X', message: null },
  { status: 'NOT_SUPPORTED', source: 'AI', reasonCode: 'X', message: 'reason' },
  { status: 'REVIEW_REQUIRED', source: 'OTHER', reasonCode: 'X', message: 'reason' },
  { status: 'REVIEW_REQUIRED', source: 'AI', reasonCode: 'x'.repeat(129), message: 'reason' },
  { status: 'REVIEW_REQUIRED', source: 'AI', reasonCode: 'X', message: 'x'.repeat(1001) },
  { status: 'REVIEW_REQUIRED', source: 'AI', reasonCode: ' ', message: 'reason' },
])('keeps values readable when optional diagnostics are unusable: %j', diagnostic => {
  const snapshot = canonical([{ ...assessed('IMORI', '500', 'REVIEW_REQUIRED'), diagnostic }]);
  expect(parseSimulationParameterDiagnostic(diagnostic)).toBeNull();
  expect(getEditableCanonicalSimulationParameters(snapshot)?.parameters[0].value).toBe('500');
  expect(getParameterDiagnosticsSummary(snapshot)?.unknownCount).toBe(1);
  expect([...getReviewRequiredParameterInputNames(snapshot)]).toEqual([]);
});

it('keeps diagnostics separate from editor persistence, manual PUT, and preview; local edits cannot change the saved assessment', () => {
  const snapshot = canonical([assessed('IMORI', '500', 'REVIEW_REQUIRED', 'REFERENCE')]);
  const editable = getEditableCanonicalSimulationParameters(snapshot)!;
  const summary = getParameterDiagnosticsSummary(snapshot)!;
  expect(editable.parameters[0]).not.toHaveProperty('diagnostic');
  expect(editable.parameters[0]).not.toHaveProperty('generationStatus');
  editable.parameters[0].value = '250';
  const expected = [{ inputName: 'IMORI', actualInputName: 'IMORI', parameterLabel: null, value: '250' }];
  expect(buildReplaceManualSimulationParametersBody(editable)?.parameters).toEqual(expected);
  expect(buildSimulationInputPreviewBody(editable, { simulationTitle: null })?.parameters).toEqual(expected);
  expect(summary.groups[1].rows[0].value).toBe('500');
  render(<ParameterDiagnosticsSummary summary={summary} hasUnsavedChanges language="ko" />);
  expect(screen.getByText('500')).toBeTruthy();
  expect(screen.getByText(/편집한 값을 먼저 저장하면/)).toBeTruthy();
});
