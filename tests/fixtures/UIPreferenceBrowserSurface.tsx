import { createRoot } from 'react-dom/client';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';
import { useWorkbenchSettings } from '@/components/simulation/workbench/useWorkbenchSettings';
import { RunProgressSection } from '@/components/simulation/workbench/RunProgressSection';
import analysisStyles from '@/components/simulation/viewer/analysis/AnalysisWorkspace.module.css';

function Controls() {
  const settings = useWorkbenchSettings();
  return <button id="enlarge" onClick={() => {
    settings.setUIPreference('uiFontSize', 20);
    settings.setUIPreference('uiFont', 'arial');
    settings.setUIPreference('scale', 1.25);
    settings.setUIPreference('iconSize', 26);
    settings.setUIPreference('monoFontSize', 18);
    settings.setUIPreference('monoFont', 'courier');
    settings.setUIPreference('density', 'comfortable');
    settings.setUIPreference('largeControls', true);
  }}>Apply preferences</button>;
}

createRoot(document.getElementById('root')!).render(<UIPreferencesProvider>
  {location.pathname === '/simulation2' && <Controls />}
  <main data-pfm-workbench="true" className="font-sans">
    <RunProgressSection simulationId={null} jobId={null} statusLabel="Ready"
      events={[]} isWorkflowPending={false} showRunProgress workflowError={null} />
    <pre id="mono">Job log 123.45</pre>
    <div className={analysisStyles.workspace}>
      <div id="analysis-body" className={analysisStyles.body}>
        <div className={analysisStyles.controls}><label>Threshold<input id="analysis-input" type="number" defaultValue="12" /></label></div>
      </div>
    </div>
  </main>
</UIPreferencesProvider>);
