import { useState, type ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { LAB_SIMULATION_PARAMETER_CATEGORIES } from '@/lib/api/labSimulationParameterCatalog';

import { ParameterPanel } from './ParameterPanel';

const editableParams: ComponentProps<typeof ParameterPanel>['editableParams'] = {
  alloySystem: 'Al-Cu-Mg',
  inputTemplate: 'benchmark_5comp',
  composition: {
    solvent: 'Al',
    solutes: {
      Cu: 0.125,
      Mg: 0.02,
    },
  },
  gridSize: [128, 128, 64] as [number, number, number],
  coolingRate: 6,
  dimension: '3D',
  simulationType: 'spinodal',
  extraParameters: {
    TSTART: 900,
    M_BASIC: 42,
    Vm_AL: 1.1,
    VM_Al: 2.2,
  },
};

const parameterPanelProps = {
  editableParams,
  inputTemplates: [
    { inputTemplate: 'alfemnsi_recycle', alloyType: 'aluminum' as const },
    { inputTemplate: 'alsi_dendritic', alloyType: 'aluminum' as const },
    { inputTemplate: 'alsi_eutectic', alloyType: 'aluminum' as const },
    { inputTemplate: 'benchmark_5comp', alloyType: 'aluminum' as const },
    { inputTemplate: '3d_surface_nucleation', alloyType: 'ndfeb' as const },
    { inputTemplate: 'spot_nucleation', alloyType: 'ndfeb' as const },
    { inputTemplate: 'surface_nucleation', alloyType: 'ndfeb' as const },
  ],
  hasUnsavedChanges: false,
  validationErrorDetails: null,
  displayMissingFields: [],
  getParameterInputClass: (_field: string, baseClass = '') => baseClass,
  isParameterFieldInvalid: () => false,
  manualParameterInputs: {
    TSTART: '900',
    M_BASIC: '42',
    Vm_AL: '1.1',
    VM_Al: '2.2',
  },
  hasInvalidNumericDraft: false,
  invalidExtraParameterKeys: [],
  isLoading: false,
  mpiPartition: null,
  expectedProcessCount: null,
  warnings: [],
  onAlloySystemChange: vi.fn(),
  onSolventChange: vi.fn(),
  onSoluteElementChange: vi.fn(),
  onSoluteWeightChange: vi.fn(),
  onAddSolute: vi.fn(),
  onRemoveSolute: vi.fn(),
  onCoolingRateChange: vi.fn(),
  onDimensionChange: vi.fn(),
  onGridSizeChange: vi.fn(),
  onInputTemplateChange: vi.fn(),
  onSimulationTypeChange: vi.fn(),
  onExtraParameterChange: vi.fn(),
  onRuntimeParameterValueChange: vi.fn(),
  onSaveParameters: vi.fn(),
} satisfies ComponentProps<typeof ParameterPanel>;

async function expandParameterCategory(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
) {
  const category = LAB_SIMULATION_PARAMETER_CATEGORIES.find(item => item.label === label);
  if (!category) throw new Error(`Unknown parameter category: ${label}`);
  const trigger = screen.getByRole('button', {
    name: `${category.label}, ${category.parameters.length} parameters`,
  });
  if (trigger.getAttribute('aria-expanded') !== 'true') {
    await user.click(trigger);
  }
}

describe('ParameterPanel', () => {
  it('renders the backend template snapshot as exact string-or-null runtime inputs', () => {
    const onRuntimeParameterValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          alloyType: 'aluminum',
          inputTemplate: 'alsi_dendritic',
          inputTemplateVersion: 'template-v1',
          parameterDictionaryVersion: 'dictionary-v1',
          runtimeParameters: [
            {
              parameterName: 'Cooling rate',
              occurrence: 1,
              value: '1.0D-3',
            },
            {
              parameterName: 'Phase',
              occurrence: 1,
              value: null,
            },
          ],
        }}
        hasUnsavedChanges
        onRuntimeParameterValueChange={onRuntimeParameterValueChange}
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Input template' })).toHaveValue(
      'alsi_dendritic',
    );
    const coolingInput = screen.getByRole('textbox', {
      name: 'Cooling rate (occurrence 1)',
    });
    expect(coolingInput).toHaveValue('1.0D-3');
    const phaseInput = screen.getByRole('textbox', {
      name: 'Phase (occurrence 1)',
    });
    expect(phaseInput).toHaveValue('');

    fireEvent.change(phaseInput, { target: { value: "'LIQUID:L'" } });
    expect(onRuntimeParameterValueChange).toHaveBeenCalledWith(
      'Phase',
      1,
      "'LIQUID:L'",
    );

    fireEvent.change(coolingInput, { target: { value: '' } });
    expect(onRuntimeParameterValueChange).toHaveBeenLastCalledWith(
      'Cooling rate',
      1,
      null,
    );
    expect(screen.getByRole('button', { name: 'Save parameters' })).toBeEnabled();
  });

  it('gives every visible field a stable, unique id, name, and accessible label', () => {
    const { container, rerender } = render(
      <form>
        <ParameterPanel {...parameterPanelProps} />
      </form>,
    );

    const visibleInputs = Array.from(container.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])'));
    const initialIds = visibleInputs.map((input) => input.id);
    const initialNames = visibleInputs.map((input) => input.name);

    expect(visibleInputs).toHaveLength(11);
    expect(initialIds.every(Boolean)).toBe(true);
    expect(initialNames.every(Boolean)).toBe(true);
    expect(new Set(initialIds)).toHaveProperty('size', initialIds.length);
    expect(new Set(initialNames)).toHaveProperty('size', initialNames.length);
    visibleInputs.forEach((input) => expect(input).toHaveAccessibleName());

    const simulationType = screen.getByRole('combobox', { name: 'Simulation type' });
    expect(simulationType).toHaveAttribute('id');
    expect(container.querySelector('select[name="simulationType"]')).toBeInTheDocument();
    const inputTemplate = screen.getByRole('combobox', { name: 'Input template' });
    expect(inputTemplate).toHaveAttribute('id');
    expect(container.querySelector('select[name="inputTemplate"]')).toBeInTheDocument();

    container.querySelectorAll<HTMLLabelElement>('label').forEach((label) => {
      expect(label.htmlFor).not.toBe('');
      expect(container.querySelector(`[id="${label.htmlFor}"]`)).toBeInTheDocument();
    });

    rerender(
      <form>
        <ParameterPanel {...parameterPanelProps} />
      </form>,
    );

    expect(
      Array.from(container.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])')).map(
        (input) => input.id,
      ),
    ).toEqual(initialIds);
  });

  it('allows partial save without an input template and exposes all seven grouped cases', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{ ...editableParams, inputTemplate: '' }}
        hasUnsavedChanges
      />,
    );

    expect(screen.getByRole('button', { name: 'Save parameters' })).toBeEnabled();
    expect(screen.queryByText(/select a Lab input case before saving/i)).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Input template' }))
      .not.toHaveAttribute('aria-invalid');

    rerender(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={editableParams}
        hasUnsavedChanges
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Input template' }));
    expect(screen.getAllByRole('option')).toHaveLength(8);
    expect(screen.getByRole('option', { name: 'Select' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'alsi_dendritic' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'surface_nucleation' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Save parameters' })).toBeEnabled();
  });

  it('keeps the focused solute input mounted when its element value changes in place', () => {
    function ControlledParameterPanel() {
      const [params, setParams] = useState(editableParams);

      const handleSoluteElementChange = (previousElement: string, nextElement: string) => {
        setParams((currentParams) => ({
          ...currentParams,
          composition: {
            ...currentParams.composition,
            solutes: Object.fromEntries(
              Object.entries(currentParams.composition.solutes).map(([element, ratio]) => [
                element === previousElement ? nextElement : element,
                ratio,
              ]),
            ),
          },
        }));
      };

      return (
        <ParameterPanel
          {...parameterPanelProps}
          editableParams={params}
          onSoluteElementChange={handleSoluteElementChange}
        />
      );
    }

    render(<ControlledParameterPanel />);

    const elementInput = screen.getByRole('textbox', {
      name: 'Composition 1 Parameter name',
    });
    elementInput.focus();

    fireEvent.change(elementInput, { target: { value: 'Zn' } });

    expect(screen.getByRole('textbox', { name: 'Composition 1 Parameter name' })).toBe(elementInput);
    expect(elementInput).toHaveValue('Zn');
    expect(elementInput).toHaveFocus();
  });

  it('associates exact catalog missing fields and validation errors with their inputs', async () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        displayMissingFields={['parameters.COOLRATE', 'parameters.IMORI', 'parameters.M_BASIC']}
        isParameterFieldInvalid={field => field === 'dimension'}
      />,
    );

    const coolingRate = await screen.findByRole('textbox', { name: 'Cooling rate' });
    const gridSize = await screen.findByRole('textbox', {
      name: 'Number of grid points in X direction',
    });
    const dimension = screen.getByRole('textbox', { name: 'Dimension' });
    const basicOutputInterval = await screen.findByRole('textbox', {
      name: 'Basic output interval',
    });
    const alloySystem = screen.getByRole('textbox', { name: 'Alloy system' });

    expect(coolingRate).toHaveAttribute('aria-invalid', 'true');
    expect(gridSize).toHaveAttribute('aria-invalid', 'true');
    expect(dimension).toHaveAttribute('aria-invalid', 'true');
    expect(basicOutputInterval).toHaveAttribute('aria-invalid', 'true');
    expect(basicOutputInterval).toHaveAccessibleDescription(/M_BASIC/);
    expect(alloySystem).not.toHaveAttribute('aria-invalid', 'true');

    const describedBy = coolingRate.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(describedBy!.split(' ').some(id => (
      document.getElementById(id)?.textContent?.includes('COOLRATE')
    ))).toBe(true);
  });

  it('maps 422 fields and messages to only the matching controls', async () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          status: 422,
          message: 'Invalid parameters.',
          details: {
            invalidFields: [
              'parameters.inputTemplate',
              'parameters.composition.solutes.Cu',
              'parameters.IMORI',
            ],
            validationErrors: [
              {
                field: 'parameters.inputTemplate',
                sourceField: 'body.parameters.input_template',
                message: 'Choose an input template.',
              },
              {
                field: 'parameters.composition.solutes.Cu',
                message: 'Cu must be a weight fraction.',
              },
              {
                field: 'parameters.IMORI',
                message: 'The first grid size must be positive.',
              },
            ],
          },
        }}
      />,
    );

    const inputTemplate = screen.getByRole('combobox', { name: 'Input template' });
    const solvent = screen.getByRole('textbox', { name: 'Base element' });
    const cuRatio = screen.getByRole('textbox', { name: 'Composition Cu Value' });
    const mgRatio = screen.getByRole('textbox', { name: 'Composition Mg Value' });
    const firstGridSize = await screen.findByRole('textbox', {
      name: 'Number of grid points in X direction',
    });
    const secondGridSize = screen.getByRole('textbox', {
      name: 'Number of grid points in Y direction',
    });

    expect(inputTemplate).toHaveAttribute('aria-invalid', 'true');
    expect(inputTemplate).toHaveAccessibleDescription('Choose an input template.');
    expect(cuRatio).toHaveAttribute('aria-invalid', 'true');
    expect(cuRatio).toHaveAccessibleDescription('Cu must be a weight fraction.');
    expect(firstGridSize).toHaveAttribute('aria-invalid', 'true');
    expect(firstGridSize).toHaveAccessibleDescription(/The first grid size must be positive/);
    expect(solvent).not.toHaveAttribute('aria-invalid');
    expect(mgRatio).not.toHaveAttribute('aria-invalid');
    expect(secondGridSize).not.toHaveAttribute('aria-invalid');
  });

  it('does not mark fields from upstream 502 diagnostic details', async () => {
    const user = userEvent.setup();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'UPSTREAM_LAB_ERROR',
          status: 502,
          message: 'Lab runtime unavailable.',
          details: {
            invalidFields: ['parameters.inputTemplate', 'parameters.IMORI'],
            validationErrors: [
              {
                field: 'parameters.IMORI',
                message: 'This is upstream diagnostic data.',
              },
            ],
          },
        }}
      />,
    );

    await expandParameterCategory(user, 'Domain & Grid');

    expect(screen.getByRole('combobox', { name: 'Input template' }))
      .not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('textbox', { name: 'Number of grid points in X direction' }))
      .not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('This is upstream diagnostic data.')).not.toBeInTheDocument();
  });

  it('shows backend parameter warnings with corrected values', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        warnings={[
          {
            field: 'cooling_rate',
            message: 'Cooling rate was clamped to the supported range.',
            from: -200,
            to: -100,
          },
        ]}
      />,
    );

    expect(screen.getByText('Cooling rate was clamped to the supported range.')).toBeInTheDocument();
    expect(screen.getByText(/-200/)).toBeInTheDocument();
    expect(screen.getByText(/-100/)).toBeInTheDocument();
  });

  it('preserves structured catalog values as JSON and associates invalid drafts', async () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          extraParameters: {
            VTK_DATA_LIST: {
              phases: ['LIQUID', 2],
              options: { adaptive: true },
            },
          },
        }}
        manualParameterInputs={{}}
        hasInvalidNumericDraft
        invalidExtraParameterKeys={['VTK_DATA_LIST']}
      />,
    );

    const structuredValue = await screen.findByRole('textbox', {
      name: 'Data included in VTK output',
    });
    expect(structuredValue).toHaveValue('{"phases":["LIQUID",2],"options":{"adaptive":true}}');
    expect(structuredValue).toHaveAttribute('aria-invalid', 'true');
    expect(structuredValue).toHaveAccessibleDescription(/VTK_DATA_LIST/);
    expect(structuredValue).toHaveAccessibleDescription(/structured fields require valid JSON/);
  });

  it('shows a long backend key as secondary text connected to its catalog input', async () => {
    const user = userEvent.setup();
    const longKey = 'DIFFUSION_SLOWDOWN_TRIGGER_PFRACTION';
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          extraParameters: {
            [longKey]: 0.125,
          },
        }}
        manualParameterInputs={{}}
      />,
    );

    await expandParameterCategory(user, 'Diffusion');

    const keyCode = screen.getByText(longKey);
    const valueInput = screen.getByRole('textbox', {
      name: 'Phase fraction threshold for diffusion slowdown',
    });

    expect(keyCode.tagName).toBe('CODE');
    expect(keyCode).toHaveClass('break-all', '[overflow-wrap:anywhere]');
    expect(valueInput).toHaveAccessibleDescription(longKey);
    expect(container.querySelector('input[name^="extraParameters."]')).not.toBeInTheDocument();
    expect(valueInput).toHaveAttribute('name', `parameters.${longKey}`);
  });

  it('announces modified parameters and renders an absent optional catalog value as blank', async () => {
    const user = userEvent.setup();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        hasUnsavedChanges
        editableParams={{
          ...editableParams,
          extraParameters: { TEMP_PROFILE_FILE: null },
        }}
        manualParameterInputs={{}}
      />,
    );

    await expandParameterCategory(user, 'Process Conditions');

    expect(screen.getByRole('status')).toHaveTextContent('Unsaved changes');
    expect(screen.getByText(/differ from the saved server parameters/i)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Temperature profile file' })).toHaveValue('');
  });

  it('renders all twelve catalog categories with exact English labels', () => {
    render(<ParameterPanel {...parameterPanelProps} />);

    expect(screen.getAllByRole('button', { name: /\d+ parameters$/ })).toHaveLength(12);
    LAB_SIMULATION_PARAMETER_CATEGORIES.forEach((category) => {
      expect(screen.getByRole('button', {
        name: `${category.label}, ${category.parameters.length} parameters`,
      })).toBeInTheDocument();
    });
  });

  it('connects an open catalog category region to its actual trigger id', () => {
    render(<ParameterPanel {...parameterPanelProps} />);

    const trigger = screen.getByRole('button', {
      name: 'Elements & Composition, 4 parameters',
    });
    const controlledRegionId = trigger.getAttribute('aria-controls');
    expect(controlledRegionId).toBeTruthy();

    const region = document.getElementById(controlledRegionId!);
    if (!region) throw new Error('Expected the open accordion region to exist');
    expect(region).toHaveAttribute('role', 'region');
    const labelledBy = region.getAttribute('aria-labelledby');

    expect(labelledBy).toBe(trigger.id);
    expect(document.getElementById(labelledBy!)).toBe(trigger);
  });

  it('collapses and expands a category with the keyboard while retaining trigger focus', async () => {
    const user = userEvent.setup();
    render(<ParameterPanel {...parameterPanelProps} />);

    const trigger = screen.getByRole('button', {
      name: 'Elements & Composition, 4 parameters',
    });
    trigger.focus();

    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Enter}');

    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.keyboard(' ');

    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('uses exact backend keys in input names and existing callbacks for cooling and grid values', async () => {
    const user = userEvent.setup();
    const onCoolingRateChange = vi.fn();
    const onGridSizeChange = vi.fn();
    const onExtraParameterChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        onCoolingRateChange={onCoolingRateChange}
        onGridSizeChange={onGridSizeChange}
        onExtraParameterChange={onExtraParameterChange}
      />,
    );

    await expandParameterCategory(user, 'Process Conditions');
    fireEvent.change(screen.getByRole('textbox', { name: 'Cooling rate' }), {
      target: { value: '25' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Forced starting temperature' }), {
      target: { value: '950' },
    });

    await expandParameterCategory(user, 'Domain & Grid');
    fireEvent.change(screen.getByRole('textbox', {
      name: 'Number of grid points in X direction',
    }), {
      target: { value: '256' },
    });

    expect(screen.getByRole('textbox', { name: 'Cooling rate' }))
      .toHaveAttribute('name', 'parameters.COOLRATE');
    expect(screen.getByRole('textbox', { name: 'Forced starting temperature' }))
      .toHaveAttribute('name', 'parameters.TSTART');
    expect(screen.getByRole('textbox', { name: 'Number of grid points in X direction' }))
      .toHaveAttribute('name', 'parameters.IMORI');
    expect(onCoolingRateChange).toHaveBeenCalledWith('25');
    expect(onGridSizeChange).toHaveBeenCalledWith(0, '256');
    expect(onExtraParameterChange).toHaveBeenCalledWith('TSTART', '950');
  });

  it('keeps duplicate labels distinguishable by their exact backend key descriptions', async () => {
    const user = userEvent.setup();
    render(<ParameterPanel {...parameterPanelProps} />);

    await expandParameterCategory(user, 'Molar Volumes');

    const aluminumMolarVolumes = screen.getAllByRole('textbox', {
      name: 'Molar volume of Al',
    });
    expect(aluminumMolarVolumes).toHaveLength(2);
    expect(aluminumMolarVolumes[0]).toHaveAccessibleDescription('Vm_AL');
    expect(aluminumMolarVolumes[1]).toHaveAccessibleDescription('VM_Al');
    expect(aluminumMolarVolumes[0]).toHaveAttribute('name', 'parameters.Vm_AL');
    expect(aluminumMolarVolumes[1]).toHaveAttribute('name', 'parameters.VM_Al');
  });

  it('matches catalog validation paths case-sensitively and opens the invalid category', async () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          status: 422,
          message: 'Invalid parameters.',
          details: {
            invalidFields: ['parameters.Vm_AL'],
            validationErrors: [
              {
                field: 'parameters.Vm_AL',
                message: 'Lowercase-m key is invalid.',
              },
            ],
          },
        }}
      />,
    );

    const categoryTrigger = screen.getByRole('button', {
      name: 'Molar Volumes, 4 parameters',
    });
    expect(categoryTrigger).toHaveAttribute('aria-expanded', 'true');

    const aluminumMolarVolumes = await screen.findAllByRole('textbox', {
      name: 'Molar volume of Al',
    });
    const lowerCaseKeyInput = aluminumMolarVolumes.find(
      input => input.getAttribute('name') === 'parameters.Vm_AL',
    );
    const upperCaseKeyInput = aluminumMolarVolumes.find(
      input => input.getAttribute('name') === 'parameters.VM_Al',
    );

    expect(lowerCaseKeyInput).toHaveAttribute('aria-invalid', 'true');
    expect(lowerCaseKeyInput).toHaveAccessibleDescription(/Lowercase-m key is invalid/);
    expect(upperCaseKeyInput).not.toHaveAttribute('aria-invalid');
    expect(upperCaseKeyInput).not.toHaveAccessibleDescription(/Lowercase-m key is invalid/);
  });

  it('anchors a nested validation path to its outer catalog parameter key', async () => {
    const user = userEvent.setup();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          status: 422,
          message: 'Invalid parameters.',
          details: {
            invalidFields: ['parameters.VTK_DATA_LIST.Vm_AL'],
            validationErrors: [
              {
                field: 'parameters.VTK_DATA_LIST.Vm_AL',
                message: 'The nested VTK data list value is invalid.',
              },
            ],
          },
        }}
      />,
    );

    const outputCategoryTrigger = screen.getByRole('button', {
      name: 'Output Configuration, 19 parameters',
    });
    const molarVolumeCategoryTrigger = screen.getByRole('button', {
      name: 'Molar Volumes, 4 parameters',
    });
    const vtkDataListInput = await screen.findByRole('textbox', {
      name: 'Data included in VTK output',
    });

    expect(outputCategoryTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(molarVolumeCategoryTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(vtkDataListInput).toHaveAttribute('aria-invalid', 'true');
    expect(vtkDataListInput).toHaveAccessibleDescription(
      /The nested VTK data list value is invalid/,
    );

    await expandParameterCategory(user, 'Molar Volumes');

    const molarVolumeInput = screen.getAllByRole('textbox', {
      name: 'Molar volume of Al',
    }).find(input => input.getAttribute('name') === 'parameters.Vm_AL');

    expect(molarVolumeInput).not.toHaveAttribute('aria-invalid');
    expect(molarVolumeInput).not.toHaveAccessibleDescription(
      /The nested VTK data list value is invalid/,
    );
  });

  it('does not render arbitrary catalog key add or remove controls', async () => {
    const user = userEvent.setup();
    const { container } = render(<ParameterPanel {...parameterPanelProps} />);
    await expandParameterCategory(user, 'Output Configuration');

    expect(container.querySelector('input[name="newExtraParameter.key"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="newExtraParameter.value"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name^="extraParameters."]')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete M_BASIC' })).not.toBeInTheDocument();
  });
});
