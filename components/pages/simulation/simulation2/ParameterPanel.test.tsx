import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ParameterPanel } from './ParameterPanel';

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
  onParameterValueChange: vi.fn(),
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
    expect(getCategoryTrigger('Elements & Composition', 2)).toBeInTheDocument();
    expect(getCategoryTrigger('Process Conditions', 1)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Alloy element (occurrence 1)' }))
      .toHaveValue('Al');
    expect(screen.getByRole('textbox', { name: 'Alloy element (occurrence 2)' }))
      .toHaveValue('Si');
    expect(screen.getByRole('textbox', { name: 'Cooling rate (occurrence 1)' }))
      .toHaveValue('6');
    expect(container.querySelector('input[name="parameters.0.value"]')).toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.AB1"]')).not.toBeInTheDocument();
    expect(container.querySelector('input[name="parameters.contract"]')).not.toBeInTheDocument();
    expect(screen.queryByText('AB1')).not.toBeInTheDocument();
  });

  it('uses the selected template and public parameter identity for callbacks', () => {
    const onInputTemplateChange = vi.fn();
    const onParameterValueChange = vi.fn();
    render(
      <ParameterPanel
        {...parameterPanelProps}
        onInputTemplateChange={onInputTemplateChange}
        onParameterValueChange={onParameterValueChange}
      />,
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Input template' }), {
      target: { value: '' },
    });
    expect(onInputTemplateChange).toHaveBeenCalledWith('');

    const secondAlloyElement = screen.getByRole('textbox', {
      name: 'Alloy element (occurrence 2)',
    });
    fireEvent.change(secondAlloyElement, { target: { value: 'Fe' } });
    expect(onParameterValueChange).toHaveBeenLastCalledWith('Alloy element', 2, 'Fe');

    fireEvent.change(secondAlloyElement, { target: { value: '' } });
    expect(onParameterValueChange).toHaveBeenLastCalledWith('Alloy element', 2, null);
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

    const secondAlloyElement = screen.getByRole('textbox', {
      name: 'Alloy element (occurrence 2)',
    });
    expect(secondAlloyElement).toHaveAttribute('aria-invalid', 'true');
    expect(secondAlloyElement).toHaveAccessibleDescription(
      expect.stringContaining('Check the second alloy element.'),
    );
    expect(screen.getByRole('textbox', { name: 'Alloy element (occurrence 1)' }))
      .not.toHaveAttribute('aria-invalid', 'true');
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
    render(<ParameterPanel {...parameterPanelProps} />);
    const trigger = getCategoryTrigger('Elements & Composition', 2);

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
});
