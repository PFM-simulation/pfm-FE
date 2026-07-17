import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TiptapEditor } from './tiptap-editor';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('TiptapEditor accessibility', () => {
  it('registers StarterKit extensions once and exposes named editor controls', async () => {
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    render(
      <TiptapEditor
        value="<p>테스트 본문</p>"
        onChange={vi.fn()}
        onAssetRequest={vi.fn()}
      />,
    );

    const toolbar = await screen.findByRole('toolbar', { name: '본문 서식 도구' });
    expect(toolbar).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '리치 텍스트 본문 편집기' })).toHaveAttribute(
      'aria-multiline',
      'true',
    );

    const boldButton = screen.getByRole('button', { name: '굵게' });
    expect(boldButton).toHaveAttribute('title', '굵게');
    expect(boldButton).toHaveAttribute('aria-pressed');
    expect(boldButton).toHaveClass(
      '[@media(pointer:coarse)]:h-11',
      '[@media(pointer:coarse)]:w-11',
    );
    expect(screen.getByRole('button', { name: '이미지 선택' })).toHaveAttribute(
      'title',
      '이미지 선택',
    );

    await waitFor(() => {
      const duplicateWarnings = consoleWarn.mock.calls.filter((call) => (
        call.some((value) => /duplicate extension names|\blink\b.*\bunderline\b/i.test(String(value)))
      ));
      expect(duplicateWarnings).toHaveLength(0);
    });
  });

  it('keeps every toolbar action keyboard reachable', async () => {
    const user = userEvent.setup();

    render(
      <TiptapEditor
        value="<p>테스트 본문</p>"
        onChange={vi.fn()}
      />,
    );

    const headingOne = await screen.findByRole('button', { name: '제목 1' });
    const headingTwo = screen.getByRole('button', { name: '제목 2' });

    await user.tab();
    expect(headingOne).toHaveFocus();
    await user.tab();
    expect(headingTwo).toHaveFocus();
  });
});
