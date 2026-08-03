import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ParameterPanel } from './ParameterPanel';
import { getManualParameterIdentityKey } from './simulationParameterMappers';

const editableParams: ComponentProps<typeof ParameterPanel>['editableParams'] = {
  alloyType: 'aluminum',
  inputTemplate: 'al-si-baseline',
  inputTemplateVersion: 'template-v1',
  parameterDictionaryVersion: 'dictionary-v1',
  parameters: [
    { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
    { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
    { parameterName: 'Cooling rate', occurrence: 1, value: '6' },
  ],
};

const parameterPanelProps = {
  editableParams,
  inputTemplates: [{ inputTemplate: 'al-si-baseline', alloyType: 'aluminum' }],
  hasUnsavedChanges: true,
  validationErrorDetails: null,
  displayMissingFields: [],
  isLoading: false,
  warnings: [],
  onInputTemplateChange: vi.fn(),
  onCreateBlankParameters: vi.fn(),
  onImportHistoricalParameters: vi.fn(),
  onParameterValueChange: vi.fn(),
  onParameterListValueChange: vi.fn(),
  onSaveParameters: vi.fn(),
} satisfies ComponentProps<typeof ParameterPanel>;

function getCategoryTrigger(categoryName: string, parameterCount: number) {
  const parameterLabel = parameterCount === 1 ? 'parameter' : 'parameters';
  return screen.getByRole('button', {
    name: `${categoryName}, ${parameterCount} ${parameterLabel}`,
  });
}

describe('ParameterPanel', () => {
  it('renders runtime public parameter identities without catalog keys or trace input names', () => {
    const { container } = render(<ParameterPanel {...parameterPanelProps} />);

    expect(screen.getByRole('combobox', { name: 'Input template' })).toHaveValue('al-si-baseline');
    expect(screen.getByText('aluminum')).toBeInTheDocument();
    expect(getCategoryTrigger('Elements & Composition', 1)).toBeInTheDocument();
    expect(getCategoryTrigger('Process Conditions', 1)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Alloy element' })).toHaveValue('Al,Si');
    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('6');
    expect(screen.queryByText(/Alloy element \(occurrence/i)).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameter-list-0"]')).toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.0.value"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.AB1"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.contract"]')).not.toBeInTheDocument();
    expect(screen.queryByText('AB1')).not.toBeInTheDocument();
  });

  it('uses the selected template and public parameter identity for callbacks', () => {
    const onInputTemplateChange = vi.fn();
    const onParameterListValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        onInputTemplateChange={onInputTemplateChange}
        onParameterListValueChange={onParameterListValueChange}
      />,
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Input template' }), {
      target: { value: '' },
    });
    expect(onInputTemplateChange).toHaveBeenCalledWith('');

    const alloyElements = screen.getByRole('textbox', { name: 'Alloy element' });
    fireEvent.change(alloyElements, { target: { value: 'Al,Fe,Zn' } });
    expect(onParameterListValueChange)
      .toHaveBeenLastCalledWith('Alloy element', ['Al', 'Fe', 'Zn']);

    fireEvent.change(alloyElements, { target: { value: '' } });
    expect(onParameterListValueChange).toHaveBeenLastCalledWith('Alloy element', [null]);
  });

  it('keeps a known repeatable parameter as a comma-list input with one current value', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
          ],
        }}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Alloy element' })).toHaveValue('Al');
    expect(screen.getByText('Separate multiple values with commas (,).')).toBeInTheDocument();
  });

  it('omits null repeated values without leaving comma placeholders', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
            { parameterName: 'Alloy element', occurrence: 2, value: null },
            { parameterName: 'Alloy element', occurrence: 3, value: 'Fe' },
            { parameterName: 'Alloy element', occurrence: 4, value: null },
          ],
        }}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Alloy element' })).toHaveValue('Al,Fe');
  });

  it('offers the Lab TDB catalog next to the case default without touching the parameter payload', async () => {
    const user = userEvent.setup();
    const onTdbFileChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        templateDefaultTdbFile="Al2022_GIGA_pycalphad.TXT"
        thermodynamicDatabases={['Al2022_GIGA_pycalphad.TXT', 'NDFEB_minimal.TDB']}
        onTdbFileChange={onTdbFileChange}
      />,
    );

    const tdbSelect = screen.getByRole('combobox', { name: 'Thermodynamic database' });
    expect(tdbSelect).toHaveValue('');
    expect(screen.getByRole('option', { name: 'Use case default (Al2022_GIGA_pycalphad.TXT)' }))
      .toBeInTheDocument();

    // catalog 는 template/family 로 좁혀지지 않으므로 다른 family 의 파일도 선택할 수 있다.
    await user.selectOptions(tdbSelect, 'NDFEB_minimal.TDB');
    expect(onTdbFileChange).toHaveBeenCalledWith('NDFEB_minimal.TDB');

    await user.click(screen.getByRole('button', { name: 'Save parameters' }));
    expect(parameterPanelProps.onSaveParameters).toHaveBeenCalled();
  });

  it('renders the selected TDB file and clears it back to the case default', async () => {
    const user = userEvent.setup();
    const onTdbFileChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        thermodynamicDatabases={['Al2022_GIGA_pycalphad.TXT', 'NDFEB_minimal.TDB']}
        selectedTdbFile="NDFEB_minimal.TDB"
        onTdbFileChange={onTdbFileChange}
      />,
    );

    const tdbSelect = screen.getByRole('combobox', { name: 'Thermodynamic database' });
    expect(tdbSelect).toHaveValue('NDFEB_minimal.TDB');
    expect(screen.getByRole('option', { name: 'Use case default' })).toBeInTheDocument();

    await user.selectOptions(tdbSelect, '');
    expect(onTdbFileChange).toHaveBeenCalledWith(null);
  });

  it('keeps the TDB control usable while the catalog is loading or failed', () => {
    const { rerender } = render(
      <ParameterPanel
        {...parameterPanelProps}
        isLoadingThermodynamicDatabases
      />,
    );

    const loadingSelect = screen.getByRole('combobox', { name: 'Thermodynamic database' });
    expect(loadingSelect).toBeDisabled();
    expect(loadingSelect).toHaveAccessibleDescription(
      'Loading the Lab thermodynamic database list...',
    );

    rerender(
      <ParameterPanel
        {...parameterPanelProps}
        thermodynamicDatabaseError="랩서버 연동이 일시적으로 불가합니다"
      />,
    );

    // catalog 실패는 안내로만 노출하고 기본 TDB 실행 경로를 막지 않는다.
    const failedSelect = screen.getByRole('combobox', { name: 'Thermodynamic database' });
    expect(failedSelect).toBeEnabled();
    expect(failedSelect).toHaveAccessibleDescription('랩서버 연동이 일시적으로 불가합니다');
  });

  it('hides the TDB control until an official case is selected', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{ ...editableParams, inputTemplate: null }}
        isBlankTemplateSelected
      />,
    );

    expect(screen.queryByRole('combobox', { name: 'Thermodynamic database' })).not.toBeInTheDocument();
  });

  it('maps only indexed parameter validation errors to the matching public field', () => {
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          status: 422,
          message: 'Invalid parameters',
          details: {
            invalidFields: ['parameters[1].value', 'parameters.contract'],
            validationErrors: [
              { field: 'parameters[1].value', message: 'Check the second alloy element.' },
              { field: 'parameters.contract', message: 'Legacy contract.' },
            ],
          },
        }}
      />,
    );

    const alloyElements = screen.getByRole('textbox', { name: 'Alloy element' });
    expect(alloyElements).toHaveAttribute('aria-invalid', 'true');
    expect(alloyElements).toHaveAccessibleDescription(
      expect.stringContaining('Check the second alloy element.'),
    );
    expect(container.querySelector('input[name="parameters.contract"]')).not.toBeInTheDocument();
  });

  it('permits a partial template snapshot to be saved with null values', async () => {
    const user = userEvent.setup();
    const onSaveParameters = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: editableParams.parameters.map(parameter => ({ ...parameter, value: null })),
        }}
        onSaveParameters={onSaveParameters}
      />,
    );

    const saveButton = screen.getByRole('button', { name: /save|저장/i });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);
    expect(onSaveParameters).toHaveBeenCalledOnce();
  });

  it('keeps accordion keyboard focus while toggling a parameter category', async () => {
    const user = userEvent.setup();
    render(<ParameterPanel {...parameterPanelProps} autoFocusFirstParameter />);
    const trigger = getCategoryTrigger('Elements & Composition', 1);

    trigger.focus();
    await user.keyboard(' ');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveFocus();
  });

  it('disables saving until an official template has been selected', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          alloyType: null,
          inputTemplate: null,
          inputTemplateVersion: null,
          parameterDictionaryVersion: 'dictionary-v1',
          parameters: [],
        }}
      />,
    );

    expect(screen.getByRole('button', { name: /save|저장/i })).toBeDisabled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows the case default as a placeholder hint for a null parameter value', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          parameters: [
            { parameterName: 'Alloy element', occurrence: 1, value: 'Al' },
            { parameterName: 'Alloy element', occurrence: 2, value: 'Si' },
            { parameterName: 'Cooling rate', occurrence: 1, value: null },
          ],
        }}
        parameterDefaults={new Map([[getManualParameterIdentityKey({ parameterName: 'Cooling rate', occurrence: 1 }), '-5.0E+00']])}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveAttribute(
      'placeholder',
      '-5.0E+00',
    );
    expect(screen.getByText(/Case default: -5.0E\+00|케이스 기본값: -5.0E\+00/)).toBeInTheDocument();
  });

  it('shows guidance for an unresolved legacy matrix phase reference', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          status: 422,
          message: '구 시뮬레이션 파라미터 마이그레이션에 실패했습니다.',
          details: {
            invalidFields: ['parameters.matrixPhase'],
            validationErrors: [
              {
                field: 'parameters.matrixPhase',
                reason: 'matrix_phase_context_unresolved',
                message: '구 Matrix를 PHn 참조로 바꾸려면 phase 집합을 함께 지정해야 합니다.',
              },
            ],
          },
        }}
      />,
    );

    expect(screen.getByText(/Number of phases|"Number of phases"/i)).toBeInTheDocument();
  });

  it('groups Lab templates, one blank template, and one historical-record action', async () => {
    const user = userEvent.setup();
    const onInputTemplateChange = vi.fn();
    const onCreateBlankParameters = vi.fn();
    const onImportHistoricalParameters = vi.fn();
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          alloyType: null,
          inputTemplate: null,
          inputTemplateVersion: null,
          parameterDictionaryVersion: 'dictionary-v1',
          parameters: [],
        }}
        onInputTemplateChange={onInputTemplateChange}
        onCreateBlankParameters={onCreateBlankParameters}
        onImportHistoricalParameters={onImportHistoricalParameters}
      />,
    );

    const templateSelect = screen.getByRole('combobox', { name: 'Input template' });
    expect(Array.from(container.querySelectorAll('optgroup')).map(group => group.label)).toEqual([
      'Lab server templates',
      'Blank template',
      'Past experiment records',
    ]);
    expect(screen.getByRole('option', { name: 'al-si-baseline' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Load past experiment data|과거 실험 데이터 불러오기/ }))
      .toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Start with blank parameters|모든 파라미터를 비우고 시작/ }))
      .toBeInTheDocument();

    await user.selectOptions(templateSelect, 'al-si-baseline');
    await user.selectOptions(templateSelect, '__create-blank-template__');
    await user.selectOptions(templateSelect, '__import-historical-template__');

    expect(onInputTemplateChange).toHaveBeenCalledWith('al-si-baseline');
    expect(onImportHistoricalParameters).toHaveBeenCalledOnce();
    expect(onCreateBlankParameters).toHaveBeenCalledOnce();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows dictionary fields for the blank template without inventing a saveable template id', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          alloyType: null,
          inputTemplate: null,
          inputTemplateVersion: null,
          parameterDictionaryVersion: 'dictionary-v1',
          parameters: editableParams.parameters.map(parameter => ({
            ...parameter,
            value: null,
          })),
        }}
        isBlankTemplateSelected
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Input template' }))
      .toHaveValue('__create-blank-template__');
    expect(screen.getByRole('textbox', { name: 'Alloy element' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Cooling rate' })).toHaveValue('');
    expect(screen.getByRole('button', { name: /save|저장/i })).toBeDisabled();
  });
});
