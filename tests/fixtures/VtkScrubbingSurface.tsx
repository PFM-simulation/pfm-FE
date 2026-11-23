import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VtkTimestepTimeline } from '@/components/simulation/viewer/VtkTimestepTimeline';
import { VtkModelPreparation } from '@/components/simulation/viewer/vtkModelPreparation';
import { buildRectilinearPointCloud } from '@/components/simulation/viewer/vtkRectilinearPointCloud';

Object.assign(window, { VtkModelPreparation, buildRectilinearPointCloud });
const timesteps = Array.from({ length: 101 }, (_, index) => index * 10);
function Surface() {
  const [current, setCurrent] = useState(0);
  const [commits, setCommits] = useState(0);
  return <div style={{ width: '95vw', padding: '10px' }}>
    <VtkTimestepTimeline timestepLabel="Timestep" physicalTimeLabel="Physical time"
      currentTimestep={current} timesteps={timesteps}
      physicalTimeEntries={timesteps.map(timestep => ({ timestep, physicalTime: timestep / 100 }))}
      physicalTimeStatus="ready" physicalTimeProgressLabel="" physicalTimeUnavailableLabel="Unavailable"
      onTimestepChange={timestep => { setCurrent(timestep); setCommits(previous => previous + 1); }} />
    <output data-testid="commits">{commits}</output><output data-testid="current">{current}</output>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
