import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParameterListFieldEditor, type ParameterListFieldItem } from '@/components/pages/simulation/simulation2/ParameterListFieldEditor';

afterEach(cleanup);

const rows = (values: Array<string | null>): ParameterListFieldItem[] => values.map((value, index) => ({
  inputName: `PH${index + 1}`, originalIndex: index, value, isInvalid: false,
  isReviewRequired: false, validationMessages: [],
}));
const props = {
  idPrefix: 'phases', label: 'Phase', fieldSize: 'wide' as const, language: 'ko' as const,
  disabled: false, fallbackValidationMessage: '상 값을 입력하세요.',
  reviewConfirmationLabel: '확인', reviewConfirmationPendingLabel: '확인 중',
  reviewPendingInputName: null, onValuesChange: vi.fn(), onConfirmReview: vi.fn(),
};

describe('generated repeated parameter visibility', () => {
  it('adds the next row on the first click after an LLM update expands the phase list', () => {
    const view = render(<ParameterListFieldEditor {...props} items={rows(['LIQUID:L', null, null, null])} />);
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    view.rerender(<ParameterListFieldEditor {...props} items={rows(['LIQUID:L', 'FCC_A1', 'DIAMOND_A4', null])} />);
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(screen.getAllByRole('textbox')).toHaveLength(4);
  });

  it('reveals an empty invalid row so the user can correct the server error', () => {
    const items = rows(['LIQUID:L', null, null]);
    items[2] = { ...items[2], isInvalid: true, validationMessages: ['PH3 값을 확인하세요.'] };
    render(<ParameterListFieldEditor {...props} items={items} />);
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    expect(screen.getByRole('textbox', { name: 'Phase 3' }).getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('PH3 값을 확인하세요.')).toBeTruthy();
  });

  it('retains the active-phase visibility limit without clearing inactive values', () => {
    const items = rows(['1', '2', '3']);
    const onValuesChange = vi.fn();
    render(<ParameterListFieldEditor {...props} items={items} controlledVisibleCount={2} onValuesChange={onValuesChange} />);
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: '추가' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Phase 2' }), { target: { value: '4' } });
    expect(onValuesChange).toHaveBeenCalledWith(['1', '4', '3']);
  });
});
