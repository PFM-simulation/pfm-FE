import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ParameterPanel } from '@/components/pages/simulation/simulation2/ParameterPanel';
import {
  applyManualParameterListValues,
  applySimulationInputPayloadToTemplateDraft,
  buildReplaceManualSimulationParametersBody,
  createManualSimulationParameterDraftFromTemplate,
  getManualParameterDisplayName,
} from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import type { EditableSimulationParameters } from '@/components/pages/simulation/simulation2/workflowTypes';
import type { SimulationInputTemplateDetail } from '@/lib/api/simulations';

afterEach(cleanup);

describe('backend manual parameter defaults', () => {
  const values: Array<[string, string | null]> = [
    ['PH1', 'LIQUID:L'], ['PH2', "'BCC_A2'"], ['NPHAT', '2'],
    ['MATRIX', 'PH1'], ['TEMGRADX', '12.0'], ['COOLRATE', '-3.0'],
  ];
  const template: SimulationInputTemplateDetail = {
    inputTemplate: 'test-template', alloyType: 'aluminum', dictionaryVersion: 'dictionary',
    inputTemplateVersion: 'version', tdbFile: 'test.tdb', parameterCount: values.length,
    unmappedInputNames: [],
    requestPayload: {
      simulationName: null, alloyType: 'aluminum', inputTemplate: 'test-template',
      inputTemplateVersion: 'version', tdbFile: 'test.tdb', parameterDictionaryVersion: 'dictionary',
      mpiNodes: [],
      parameters: values.map(([inputName, value]) => ({
        inputName, actualInputName: inputName, parameterLabel: null, value,
      })),
    },
  };

  it('preserves backend phase and temperature-gradient values in the draft and outgoing payload', () => {
    const draft = createManualSimulationParameterDraftFromTemplate(template);
    const body = buildReplaceManualSimulationParametersBody(draft);
    expect(body?.parameters.find(parameter => parameter.inputName === 'PH2')?.value).toBe("'BCC_A2'");
    expect(body?.parameters.find(parameter => parameter.inputName === 'TEMGRADX')?.value).toBe('12.0');
    expect(body?.parameters.find(parameter => parameter.inputName === 'COOLRATE')?.value).toBe('-3.0');
    expect(template.requestPayload.parameters[1].value).toBe("'BCC_A2'");

    const edited = applyManualParameterListValues(draft, 'Phase', ['LIQUID:L', 'BCC_A2']);
    expect(edited.parameters.find(parameter => parameter.inputName === 'PH2')?.value).toBe('BCC_A2');
  });

  it('preserves explicit imported values instead of applying new-draft defaults again', () => {
    const draft = createManualSimulationParameterDraftFromTemplate(template);
    const imported = applySimulationInputPayloadToTemplateDraft(draft, {
      dictionaryVersion: 'dictionary', parameterCount: values.length, unmappedInputNames: [],
      requestPayload: {
        parameterDictionaryVersion: 'dictionary', parameters: template.requestPayload.parameters,
      },
    });
    expect(imported?.parameters.find(parameter => parameter.inputName === 'PH2')?.value).toBe("'BCC_A2'");
    expect(imported?.parameters.find(parameter => parameter.inputName === 'TEMGRADX')?.value).toBe('12.0');
  });
});

describe('ParameterPanel validation presentation', () => {
  it('keeps one grain/cycle input per active phase, including empty values and phase-count changes', () => {
    const values: Array<[string, string | null]> = [
      ['NPHAT', '2'], ['PH1', 'LIQUID:L'], ['PH2', 'FCC_A1'], ['PH3', null],
      ['NG1', '1'], ['NG2', null], ['NG3', '7'],
      ['CYCLE1', '1'], ['CYCLE2', null], ['CYCLE3', '5'],
    ];
    const draft: EditableSimulationParameters = {
      alloyType: 'aluminum', inputTemplate: 'test-template', inputTemplateVersion: null,
      parameterDictionaryVersion: 'test-dictionary',
      parameters: values.map(([inputName, value]) => ({
        inputName, value, actualInputName: inputName, parameterLabel: null,
        parameterName: getManualParameterDisplayName({ inputName, parameterLabel: null }),
        occurrence: Number(/\d+$/.exec(inputName)?.[0] ?? 1),
      })),
    };
    const onListChange = vi.fn();
    const panel = (editableParams: EditableSimulationParameters) => (
      <ParameterPanel
        editableParams={editableParams} activeParameterSectionId="grains"
        parameterSectionIdPrefix="phase-count" inputTemplates={[]}
        hasUnsavedChanges compositionValidationError={null} validationErrorDetails={null}
        isLoading={false} warnings={[]}
        onInputTemplateChange={vi.fn()} onCreateBlankParameters={vi.fn()}
        onImportHistoricalParameters={vi.fn()} onImportInputPayloadFile={vi.fn()}
        onParameterValueChange={vi.fn()} onParameterListValueChange={onListChange}
        onConfirmParameterReview={vi.fn()}
      />
    );
    const { rerender } = render(panel(draft));
    expect(screen.getAllByRole('textbox')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /추가|Add|삭제|Remove/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Number of grain orientations for phase 2'), {
      target: { value: '3' },
    });
    expect(onListChange).toHaveBeenCalledWith('Number of grain orientations for phase', ['1', '3', '7']);

    const expanded = applyManualParameterListValues(draft, 'Phase', ['LIQUID:L', 'FCC_A1', 'BCC_A2']);
    rerender(panel(expanded));
    expect(screen.getAllByRole('textbox')).toHaveLength(6);
    expect((screen.getByLabelText('Number of grain orientations for phase 3') as HTMLInputElement).value).toBe('7');

    rerender(panel(applyManualParameterListValues(expanded, 'Phase', ['LIQUID:L'])));
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(draft.parameters.find(parameter => parameter.inputName === 'CYCLE3')?.value).toBe('5');
  });

  it('omits the raw missing-field summary while retaining the individual input error', () => {
    const { container } = render(
      <ParameterPanel
        editableParams={{
          alloyType: null,
          inputTemplate: 'test-template',
          inputTemplateVersion: null,
          parameterDictionaryVersion: null,
          parameters: [{
            inputName: 'IM', actualInputName: null, parameterLabel: 'Grid points in X direction',
            parameterName: 'Grid points in X direction', occurrence: 1, value: null,
          }],
        }}
        activeParameterSectionId="domain-grid"
        parameterSectionIdPrefix="test-parameters"
        inputTemplates={[]}
        hasUnsavedChanges
        compositionValidationError={null}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          message: '입력값을 확인하세요.',
          status: 422,
          details: {
            invalidFields: Array.from({ length: 260 }, (_, index) => `parameters.${index}.value`),
            validationErrors: [{ field: 'parameters.0.value', message: '양의 정수를 입력하세요.' }],
          },
        }}
        isLoading={false}
        warnings={[]}
        onInputTemplateChange={vi.fn()}
        onCreateBlankParameters={vi.fn()}
        onImportHistoricalParameters={vi.fn()}
        onImportInputPayloadFile={vi.fn()}
        onParameterValueChange={vi.fn()}
        onParameterListValueChange={vi.fn()}
        onConfirmParameterReview={vi.fn()}
      />,
    );

    expect(screen.queryByText('저장 전 확인이 필요한 항목')).toBeNull();
    expect(container.textContent).not.toMatch(/parameters\.\d+\.value/);
    expect(screen.getByText('양의 정수를 입력하세요.').closest('[role="alert"]')?.id)
      .toBe('test-parameters-parameter-0-validation');
    expect(container.querySelector('[name="parameters.0.value"]')?.getAttribute('aria-invalid')).toBe('true');
  });
});
