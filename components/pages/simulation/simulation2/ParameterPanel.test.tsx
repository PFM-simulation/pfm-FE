import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { LAB_SIMULATION_PARAMETER_CATEGORIES } from '@/lib/api/labSimulationParameterCatalog';

import { ParameterPanel } from './ParameterPanel';

const editableParams: ComponentProps<typeof ParameterPanel>['editableParams'] = {
  values: {
    nABT: 2,
    AB1: 'Al',
    AB2: 'Si',
    WFi: 0.07,
    TSTART: 900,
    VTK_DATA_LIST: ['phi', 'temperature'],
  },
};

const parameterPanelProps = {
  editableParams,
  hasUnsavedChanges: true,
  validationErrorDetails: null,
  displayMissingFields: [],
  manualParameterInputs: {
    nABT: '2',
    AB1: 'Al',
    AB2: 'Si',
    WFi: '0.07',
    TSTART: '900',
  },
  hasInvalidParameterDraft: false,
  invalidExtraParameterKeys: [],
  isLoading: false,
  warnings: [],
  onExtraParameterChange: vi.fn(),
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
  it('renders the twelve dictionary categories and no legacy typed controls', () => {
    const { container } = render(<ParameterPanel {...parameterPanelProps} />);

    LAB_SIMULATION_PARAMETER_CATEGORIES.forEach(category => {
      expect(screen.getByRole('button', {
        name: `${category.label}, ${category.parameters.length} parameters`,
      })).toBeInTheDocument();
    });
    expect(container.querySelector('input[name="parameters.nABT"]')).toBeInTheDocument();
    expect(container.querySelector('input[name="inputTemplate"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="alloySystem"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="dimension"]')).not.toBeInTheDocument();
    expect(screen.queryByText('Simulation type')).not.toBeInTheDocument();
  });

  it('uses exact dictionary keys for field names and change callbacks', async () => {
    const user = userEvent.setup();
    const onExtraParameterChange = vi.fn();
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        onExtraParameterChange={onExtraParameterChange}
      />,
    );

    await expandParameterCategory(user, 'Process Conditions');
    const input = container.querySelector<HTMLInputElement>('input[name="parameters.TSTART"]');
    expect(input).not.toBeNull();
    fireEvent.change(input!, { target: { value: '875' } });
    expect(onExtraParameterChange).toHaveBeenLastCalledWith('TSTART', '875');
  });

  it('drops missing-field paths that are not in the dictionary', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        displayMissingFields={['parameters.contract', 'parameters.IMORI']}
      />,
    );

    expect(screen.queryByText('parameters.contract')).not.toBeInTheDocument();
    expect(screen.getByText('IMORI')).toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.contract"]')).not.toBeInTheDocument();

    await expandParameterCategory(user, 'Domain & Grid');
    expect(container.querySelector('input[name="parameters.IMORI"]')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('associates only exact catalog validation paths with their input', async () => {
    const user = userEvent.setup();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        validationErrorDetails={{
          code: 'VALIDATION_ERROR',
          status: 422,
          message: 'Invalid parameters',
          details: {
            invalidFields: ['parameters.VM_Al', 'parameters.contract'],
            validationErrors: [
              { field: 'parameters.VM_Al', message: 'Check VM_Al.' },
              { field: 'parameters.contract', message: 'Legacy contract.' },
            ],
          },
        }}
      />,
    );

    await expandParameterCategory(user, 'Molar Volumes');
    const molarVolumeInputs = screen.getAllByRole(
      'textbox',
      { name: 'Molar volume of Al' },
    ) as HTMLInputElement[];
    const vmAl = molarVolumeInputs.find(input => input.name === 'parameters.VM_Al');
    const vmUpperAl = molarVolumeInputs.find(input => input.name === 'parameters.Vm_AL');
    expect(vmAl).toHaveAttribute('aria-invalid', 'true');
    expect(vmAl).toHaveAccessibleDescription(expect.stringContaining('Check VM_Al.'));
    expect(vmUpperAl).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('parameters.contract')).not.toBeInTheDocument();
    expect(screen.queryByText('Legacy contract.')).not.toBeInTheDocument();
  });

  it('preserves structured current values and links an invalid raw draft', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        hasInvalidParameterDraft
        invalidExtraParameterKeys={['VTK_DATA_LIST']}
        manualParameterInputs={{
          ...parameterPanelProps.manualParameterInputs,
          VTK_DATA_LIST: '[broken',
        }}
      />,
    );

    await expandParameterCategory(user, 'Output Configuration');
    const input = container.querySelector<HTMLInputElement>(
      'input[name="parameters.VTK_DATA_LIST"]',
    );
    expect(input).toHaveValue('[broken');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input?.getAttribute('aria-describedby')).toContain('draft-error');
  });

  it('allows a partial dictionary draft to be saved', async () => {
    const user = userEvent.setup();
    const onSaveParameters = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        editableParams={{ values: {} }}
        manualParameterInputs={{}}
        onSaveParameters={onSaveParameters}
      />,
    );

    const saveButton = screen.getByRole('button', { name: /save|저장/i });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);
    expect(onSaveParameters).toHaveBeenCalledOnce();
  });

  it('keeps accordion keyboard focus while toggling a category', async () => {
    const user = userEvent.setup();
    render(<ParameterPanel {...parameterPanelProps} />);
    const trigger = screen.getByRole('button', {
      name: `${LAB_SIMULATION_PARAMETER_CATEGORIES[1].label}, ${LAB_SIMULATION_PARAMETER_CATEGORIES[1].parameters.length} parameters`,
    });

    trigger.focus();
    await user.keyboard('{Enter}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveFocus();
    await user.keyboard(' ');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('drops parameter warnings outside the dictionary', () => {
    const { container } = render(
      <ParameterPanel
        {...parameterPanelProps}
        warnings={[{
          field: 'parameters.contract',
          message: 'Legacy value was discarded.',
        }]}
      />,
    );

    expect(screen.queryByText('Legacy value was discarded.')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.contract"]')).not.toBeInTheDocument();
  });
});
