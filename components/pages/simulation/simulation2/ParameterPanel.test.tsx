import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ParameterPanel } from './ParameterPanel';

const editableParams = {
  alloySystem: 'Al-Cu-Mg',
  composition: {
    solvent: 'Al',
    solutes: {
      Cu: 12.5,
      Mg: 2,
    },
  },
  gridSize: [128, 128, 64] as [number, number, number],
  coolingRate: 6,
  dimension: '3D',
  simulationType: 'spinodal',
  extraParameters: {
    seed: 42,
  },
};

const parameterPanelProps = {
  editableParams,
  hasUnsavedChanges: false,
  validationErrorDetails: null,
  displayMissingFields: [],
  getParameterInputClass: (_field: string, baseClass = '') => baseClass,
  isParameterFieldInvalid: () => false,
  manualParameterInputs: {
    seed: '42',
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
  onSimulationTypeChange: vi.fn(),
  onExtraParameterChange: vi.fn(),
  onExtraParameterRemove: vi.fn(),
  onSaveParameters: vi.fn(),
};

describe('ParameterPanel', () => {
  it('gives every visible field a stable, unique id, name, and accessible label', () => {
    const { container, rerender } = render(
      <form>
        <ParameterPanel {...parameterPanelProps} />
      </form>,
    );

    const visibleInputs = Array.from(container.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])'));
    const initialIds = visibleInputs.map((input) => input.id);
    const initialNames = visibleInputs.map((input) => input.name);

    expect(visibleInputs).toHaveLength(14);
    expect(initialIds.every(Boolean)).toBe(true);
    expect(initialNames.every(Boolean)).toBe(true);
    expect(new Set(initialIds)).toHaveProperty('size', initialIds.length);
    expect(new Set(initialNames)).toHaveProperty('size', initialNames.length);
    visibleInputs.forEach((input) => expect(input).toHaveAccessibleName());

    const simulationType = screen.getByRole('combobox', { name: 'Simulation type' });
    expect(simulationType).toHaveAttribute('id');
    expect(container.querySelector('select[name="simulationType"]')).toBeInTheDocument();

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

  it('associates missing fields and validation errors with their inputs', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        displayMissingFields={['cooling_rate', 'grid_size', 'parameters.seed']}
        isParameterFieldInvalid={field => field === 'dimension' || field === 'seed'}
      />,
    );

    const coolingRate = screen.getByRole('textbox', { name: 'Cooling rate' });
    const gridSize = screen.getByRole('textbox', { name: 'Grid size 1' });
    const dimension = screen.getByRole('textbox', { name: 'Dimension' });
    const extraParameter = screen.getByRole('textbox', { name: 'Extra parameters seed Value' });
    const alloySystem = screen.getByRole('textbox', { name: 'Alloy system' });

    expect(coolingRate).toHaveAttribute('aria-invalid', 'true');
    expect(gridSize).toHaveAttribute('aria-invalid', 'true');
    expect(dimension).toHaveAttribute('aria-invalid', 'true');
    expect(extraParameter).toHaveAttribute('aria-invalid', 'true');
    expect(extraParameter).toHaveAttribute('aria-describedby');
    expect(alloySystem).not.toHaveAttribute('aria-invalid', 'true');

    const describedBy = coolingRate.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent('cooling_rate');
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

  it('preserves structured extra values as JSON and associates invalid drafts', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{
          ...editableParams,
          extraParameters: {
            structured: {
              phases: ['LIQUID', 2],
              options: { adaptive: true },
            },
          },
        }}
        manualParameterInputs={{}}
        hasInvalidNumericDraft
        invalidExtraParameterKeys={['structured']}
      />,
    );

    const structuredValue = screen.getByRole('textbox', { name: 'Extra parameters structured Value' });
    expect(structuredValue).toHaveValue('{"phases":["LIQUID",2],"options":{"adaptive":true}}');
    expect(structuredValue).toHaveAttribute('aria-invalid', 'true');
    const describedBy = structuredValue.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent('structured fields require valid JSON');
  });

  it('shows a long extra-parameter key in a wrapping label connected to its value', () => {
    const longKey = 'interfacial_energy_anisotropy_coefficient_for_primary_phase';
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

    const keyCode = screen.getByText(longKey);
    const valueInput = screen.getByRole('textbox', {
      name: `Extra parameters ${longKey} Value`,
    });

    expect(keyCode.tagName).toBe('CODE');
    expect(keyCode).toHaveClass('whitespace-normal', 'break-all', '[overflow-wrap:anywhere]');
    expect(keyCode.closest('label')).toHaveAttribute('for', valueInput.id);
    expect(container.querySelector('input[name^="extraParameters."][name$=".key"]')).not.toBeInTheDocument();
    expect(valueInput).toHaveAttribute('name', 'extraParameters.0.value');
  });

  it('announces modified parameters and renders an absent optional value as blank', () => {
    render(
      <ParameterPanel
        {...parameterPanelProps}
        hasUnsavedChanges
        editableParams={{
          ...editableParams,
          extraParameters: { optionalValue: null },
        }}
        manualParameterInputs={{}}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Unsaved changes');
    expect(screen.getByText(/differ from the saved server parameters/i)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Extra parameters optionalValue Value' })).toHaveValue('');
  });
});
