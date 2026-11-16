import { createRoot } from 'react-dom/client';
import { LiteratureComparisonDialog } from '@/components/simulation/comparison/LiteratureComparisonDialog';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { resultId, simulationImage } from './literatureComparison';
import image from './literatureImage.json';

/** Real comparison components and API adapters; only the upstream HTTP service is a browser fixture. */
function LiteratureComparisonSurface() {
  return <main className="mx-auto max-w-6xl p-4">
    <LiteratureComparisonDialog resultId={resultId} canCapture capture={async () => ({ kind: 'simulation', imageDataUrl: image.dataUrl, capture: simulationImage.capture! })} />
    <button className="ml-3" onClick={() => notifyAuthSessionChanged()}>Test account boundary</button>
  </main>;
}
createRoot(document.getElementById('root')!).render(<LiteratureComparisonSurface />);
