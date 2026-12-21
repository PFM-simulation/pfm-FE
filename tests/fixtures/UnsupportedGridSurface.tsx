import { createRoot } from 'react-dom/client';
import { RunQualityDialog } from '@/components/simulation/archive/RunQualityDialog';
import { RunQualityBadge } from '@/components/simulation/run-quality/RunQualityBadge';
import { ExperimentQualityReports } from '@/components/pages/simulation/feedback/ExperimentQualityReports';

sessionStorage.setItem('access_token', 'unsupported-grid-local-fixture');
createRoot(document.getElementById('root')!).render(<main className="min-w-0 space-y-4 p-4">
  <div className="flex flex-wrap gap-2"><span>done</span><RunQualityBadge resultId="fixture" /></div>
  <RunQualityDialog sessionId="session" resultId="fixture" />
  <ExperimentQualityReports formId="form" rowId="row" />
</main>);
