import { createRoot } from 'react-dom/client';
import { VtkResultViewer } from '@/components/simulation/viewer/VtkResultViewer';
import { VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';

declare global {
  interface Window {
    earlyLoadMetrics: {
      start: number;
      requests: Array<{ path: string; at: number }>;
      renders: Array<{ timestep: number; at: number }>;
    };
  }
}

// Measure actual transport dispatch and the viewer callback after renderActiveVtkScene succeeds.
const metrics = window.earlyLoadMetrics = { start: performance.now(), requests: [], renders: [] } as Window['earlyLoadMetrics'];
const originalFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const path = String(input);
  if (path.includes('/api/v1/')) metrics.requests.push({ path, at: performance.now() - metrics.start });
  return originalFetch(input, init);
};
const known = new URLSearchParams(location.search).has('known');
createRoot(document.getElementById('root')!).render(
  <UIPreferencesProvider><VtkRequestCacheProvider>
    <div style={{ height: '100dvh', width: '100%', overflow: 'hidden' }}>
      <VtkResultViewer resultId="early-load" jobStatus="failed" fieldName="SI"
        fieldsAvailable={['SI']} initialTimestep={known ? 160 : null}
        onFieldChange={() => undefined} renderingBackend="WebGL" prefetchTimesteps={false}
        onCurrentTimestepRendered={timestep => metrics.renders.push({ timestep, at: performance.now() - metrics.start })}
        fillContainer />
    </div>
  </VtkRequestCacheProvider></UIPreferencesProvider>,
);
