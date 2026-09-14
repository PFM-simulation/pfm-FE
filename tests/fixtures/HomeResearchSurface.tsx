import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomePublicationPopup } from '@/components/pages/public/HomePublicationPopup';
import { LanguageProvider, useLanguage } from '@/components/providers/LanguageProvider';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

/** Public-page fixture uses the production popup, query adapter, translations, and storage. */
function Surface() {
  const { toggleLanguage } = useLanguage();
  return <>
    <header style={{ height: 60, padding: '16px 24px', background: 'white', color: '#193b65' }}>
      <strong>CMSL</strong><button style={{ float: 'right' }} onClick={toggleLanguage}>한국어 / English</button>
    </header>
    <main style={{ minHeight: '150vh', background: '#152c43', color: 'white', padding: '140px 8vw' }}>
      <h1 style={{ fontSize: 36 }}>Computational Materials Science Laboratory</h1>
      <p>Materials science · Phase-field modeling · Research</p>
      <HomePublicationPopup />
    </main>
  </>;
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}><LanguageProvider><Surface /></LanguageProvider></QueryClientProvider>,
);
