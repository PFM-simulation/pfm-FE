import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { BugReportButton } from '@/components/simulation/workbench/BugReportButton';

describe('BugReportButton', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('uses the current language for the visible label and title', async () => {
    render(
      <LanguageProvider>
        <BugReportButton />
      </LanguageProvider>,
    );

    const englishLink = screen.getByRole('link', { name: /bug report/i });
    expect(englishLink).toHaveAttribute('title', 'Open bug report Google Form in a new tab');
  });

  it('uses Korean when the saved app language is Korean', async () => {
    localStorage.setItem('app-language', 'ko');

    render(
      <LanguageProvider>
        <BugReportButton />
      </LanguageProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('link', { name: '버그 리포트' })).toHaveAttribute(
        'title',
        '새 탭에서 버그 리포트 Google Form 열기',
      );
    });
  });
});
