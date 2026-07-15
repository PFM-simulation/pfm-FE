import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { CustomFieldSelector } from './CustomFieldSelector';
import { encodeCustomFieldSelection } from './vtkCustomField';

describe('CustomFieldSelector accessibility', () => {
  it('associates a rejected custom expression with its visible error', async () => {
    const user = userEvent.setup();

    render(
      <CustomFieldSelector
        selectedField={encodeCustomFieldSelection('unknown')}
        fieldsAvailable={['Mn', 'Si']}
        onFieldChange={vi.fn()}
      />,
    );

    const input = screen.getByRole('textbox', { name: 'Custom field' });
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    const error = screen.getByRole('alert');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', error.id);
    expect(error).toHaveTextContent('unknown');
  });
});
