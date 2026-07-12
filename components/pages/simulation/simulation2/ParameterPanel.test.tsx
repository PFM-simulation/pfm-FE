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
  manualParameterInputs: {
    seed: '42',
  },
  isLoading: false,
  mpiPartition: null,
  expectedProcessCount: null,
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

    expect(visibleInputs).toHaveLength(15);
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
});
