import type { ReactNode } from 'react';

import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LanguageProvider, useOptionalLanguage } from './LanguageProvider';

describe('LanguageProvider translations', () => {
  it('preserves intentional empty translations and only falls back for missing keys', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <LanguageProvider>{children}</LanguageProvider>
    );
    const { result } = renderHook(() => useOptionalLanguage(), { wrapper });

    expect(result.current.t('simulation2.vtk.phaseFractionRowsPrefix')).toBe('');
    expect(result.current.t('simulation2.parameters.processSuffix')).toBe('');
    expect(result.current.t('missing.translation.key')).toBe('missing.translation.key');
  });
});
