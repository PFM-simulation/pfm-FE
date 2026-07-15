import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { GeneratedInputFileCard } from './GeneratedInputFileCard';

describe('GeneratedInputFileCard', () => {
  it('exposes an accessible disclosure and labelled editor', async () => {
    const user = userEvent.setup();
    render(
      <GeneratedInputFileCard
        content="initial input"
        onSaveContent={vi.fn()}
      />,
    );

    const disclosure = screen.getByRole('button', { name: /AA_PFM_input\.TXT/ });
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(disclosure).toHaveAttribute('aria-controls');
    expect(disclosure).not.toContainElement(screen.getByRole('button', { name: '다운로드' }));

    disclosure.focus();
    await user.keyboard('{Enter}');
    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: /AA_PFM_input\.TXT/ })).toHaveAttribute(
      'id',
      disclosure.getAttribute('aria-controls'),
    );
    await user.click(screen.getByRole('button', { name: '편집' }));

    const editor = screen.getByRole('textbox', { name: 'AA_PFM_input.TXT 내용' });
    expect(editor).toHaveAttribute('id');
    expect(editor).toHaveAttribute('name', 'generatedInputContent');
    expect(editor).toHaveClass('h-[clamp(8rem,35svh,20rem)]', 'max-h-[55svh]');
    expect(editor).toHaveValue('initial input');
  });

  it('preserves the local draft while collapsed and saves it explicitly', async () => {
    const user = userEvent.setup();
    const onSaveContent = vi.fn();
    render(
      <GeneratedInputFileCard
        content="initial input"
        onSaveContent={onSaveContent}
      />,
    );

    const disclosure = screen.getByRole('button', { name: /AA_PFM_input\.TXT/ });
    await user.click(screen.getByRole('button', { name: '편집' }));
    const editor = screen.getByRole('textbox', { name: 'AA_PFM_input.TXT 내용' });
    await user.clear(editor);
    await user.type(editor, 'edited input');

    await user.click(disclosure);
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    await user.click(disclosure);
    expect(screen.getByRole('textbox', { name: 'AA_PFM_input.TXT 내용' })).toHaveValue('edited input');

    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(onSaveContent).toHaveBeenCalledWith('edited input');
    expect(screen.getByRole('button', { name: '편집' })).toHaveFocus();
  });

  it('provides coarse-pointer targets for every header action', () => {
    render(
      <GeneratedInputFileCard
        content="initial input"
        onSaveContent={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /AA_PFM_input\.TXT/ })).toHaveClass(
      '[@media(pointer:coarse)]:min-h-11',
    );

    for (const name of ['다운로드', '클립보드에 복사', '편집']) {
      expect(screen.getByRole('button', { name })).toHaveClass(
        '[@media(pointer:coarse)]:h-11',
        '[@media(pointer:coarse)]:w-11',
      );
    }
  });

  it('reports clipboard rejection without an unhandled promise', async () => {
    const user = userEvent.setup();
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });

    try {
      render(
        <GeneratedInputFileCard
          content="initial input"
          onSaveContent={vi.fn()}
        />,
      );

      await user.click(screen.getByRole('button', { name: '클립보드에 복사' }));
      expect(await screen.findByRole('status')).toHaveTextContent('클립보드에 복사하지 못했습니다.');
      expect(screen.getByRole('button', { name: '클립보드 복사 실패. 다시 시도' })).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});
