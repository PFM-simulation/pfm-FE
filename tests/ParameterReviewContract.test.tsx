import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { apiRequest } from '@/lib/apiClient';
import { confirmSimulationParameterReview } from '@/lib/api/simulations';
import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';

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
  const view = render(<ParameterPanel {...props} />);
  fireEvent.click(screen.getByRole('button', { name: /전체 파라미터 컨펌/ }));
  expect(bulk).toHaveBeenLastCalledWith(['IM', 'COOLRATE']);
  fireEvent.click(screen.getByRole('button', { name: /섹션 컨펌/ }));
  expect(bulk).toHaveBeenLastCalledWith(['IM']);
  fireEvent.click(screen.getByRole('button', { name: /\(IM\)/ }));
  expect(individual).toHaveBeenCalledWith('IM');
  view.rerender(<ParameterPanel {...props} isLoading />);
  expect((screen.getByRole('button', { name: /전체 파라미터 컨펌/ }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: /섹션 컨펌/ }) as HTMLButtonElement).disabled).toBe(true);
});
