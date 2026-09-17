import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FeedbackBoardPage } from '@/components/pages/simulation/feedback/FeedbackBoardPage';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={queryClient}><FeedbackBoardPage user={{ userId: 'researcher-one', role: new URLSearchParams(location.search).get('role') ?? 'kmu_cmsl' }} /></QueryClientProvider>);
