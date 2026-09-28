import { createRoot } from 'react-dom/client';

import { IntegratedDataDownloadButton } from '@/components/simulation/viewer/downloads/IntegratedDataDownloadButton';

function Surface() {
  return <main className="mx-auto max-w-3xl space-y-4 p-8">
    <h1 className="text-xl font-semibold">데스크톱 시뮬레이션 도구</h1>
    <IntegratedDataDownloadButton jobId="job-1" jobLabel="Job 1 · SI" />
  </main>;
}

createRoot(document.getElementById('root')!).render(<Surface />);
