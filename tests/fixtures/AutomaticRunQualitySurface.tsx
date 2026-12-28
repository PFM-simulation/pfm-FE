import { createRoot } from 'react-dom/client';
import { RunQualityDialog } from '@/components/simulation/archive/RunQualityDialog';
import { RunQualityBadge } from '@/components/simulation/run-quality/RunQualityBadge';
sessionStorage.setItem('access_token', 'automatic-quality-local-fixture');
createRoot(document.getElementById('root')!).render(<main className="p-4"><div className="mb-4 flex gap-2"><span>done</span><RunQualityBadge jobId="job" /></div><RunQualityDialog sessionTitle="Al-10Si-1.0Mg_case4" sessionId="session" resultId="fixture" /></main>);
