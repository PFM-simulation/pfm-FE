import { createRoot } from 'react-dom/client';
import { VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import { VtkPlaybackDialog } from '@/components/simulation/viewer/VtkPlaybackDialog';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';
import type { VtkResultDataSource } from '@/components/simulation/viewer/vtkResultDataSource';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';

const timesteps = [0, 10, 20, 30];
async function start() {
  const data: ResultFieldTimestepContentResponse = await fetch('/frame.json').then(response => response.json());
  const requests: number[] = [];
  Object.assign(window, { requests });
  const source: VtkResultDataSource = {
    listTimesteps: async () => ({ total_timesteps: timesteps.length }),
    listTimestepLabels: async () => timesteps,
    getContent: async (_result, _field, timestep) => {
      requests.push(timestep);
      return { ...data, timestep, physical_time: timestep, physical_time_unit: 's' };
    },
  };
  createRoot(document.getElementById('root')!).render(<UIPreferencesProvider>
    <VtkRequestCacheProvider dataSource={source} cacheScopeKey="scrubbing-fixture">
      <VtkPlaybackDialog resultId="scrubbing-fixture" fieldName={data.field} fieldsAvailable={[data.field]}
        timesteps={timesteps} currentTimestep={0} />
    </VtkRequestCacheProvider>
  </UIPreferencesProvider>);
}
void start();
