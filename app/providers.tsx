'use client';

import { ReactNode, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthSessionProvider } from '@/components/providers/AuthSessionProvider';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';
import { ErrorModalProvider } from '@/components/common/ErrorModal';
import { Toaster } from '@/components/ui/toaster';
import { shouldRetryApiRequest } from '@/lib/apiClient';
import './ui-preferences.css';

interface ProvidersProps {
  children: ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: shouldRetryApiRequest,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthSessionProvider>
        <LanguageProvider>
          <UIPreferencesProvider>
            <ErrorModalProvider>
              {children}
              <Toaster />
            </ErrorModalProvider>
          </UIPreferencesProvider>
        </LanguageProvider>
      </AuthSessionProvider>
    </QueryClientProvider>
  );
}
