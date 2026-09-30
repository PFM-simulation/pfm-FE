import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VtkResultViewer } from '@/components/simulation/viewer/VtkResultViewer';
import { VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';
import { refreshVisualization, subscribeVisualizationRefresh } from '@/components/simulation/viewer/visualizationRefresh';
import { resolveResultVisualizationFields } from '@/components/simulation/viewer/visualizationFields';

function Surface() {
  const [fields, setFields] = useState(['SI']);
  const [steps, setSteps] = useState<number[]>([]);
  useEffect(() => subscribeVisualizationRefresh('early-load', async () => {
    setFields(await resolveResultVisualizationFields({ resultId: 'early-load', jobId: 'job',
      simulationId: 'simulation', status: 'completed', completedAt: null, files: [], summary: { fields: ['SI'] } }, undefined, true));
  }), []);
  return <UIPreferencesProvider><VtkRequestCacheProvider>
    <button onClick={() => void refreshVisualization('early-load')}>Site refresh fixture</button>
    <output data-testid="catalog" data-fields={fields.join(',')} data-steps={steps.join(',')} />
    <div className="flex min-h-0 flex-col" style={{ height: '90dvh', width: '100%' }}>
      <VtkResultViewer resultId="early-load" jobStatus="completed" fieldName="SI"
        fieldsAvailable={fields} onFieldChange={() => undefined} renderingBackend="WebGL"
        prefetchTimesteps={false} onTimestepCatalogChange={setSteps} fillContainer />
    </div>
  </VtkRequestCacheProvider></UIPreferencesProvider>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
