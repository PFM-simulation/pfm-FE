import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';
import { WorkbenchSettingsDialog } from '@/components/simulation/workbench/WorkbenchSettingsDialog';
import { getResultFieldTimestepContent } from '@/lib/api/results';
import { getDohyenDerivedOutputContent } from '@/lib/api/resultDerivedOutputs';

function Surface() {
  const [loaded, setLoaded] = useState('');
  return <UIPreferencesProvider>
    <WorkbenchSettingsDialog presentation="page" initialCategory="visualization" />
    <button onClick={async () => {
      setLoaded('loading');
      try {
        const normal = await getResultFieldTimestepContent('fixture', 'SI', 0);
        const derived = await getDohyenDerivedOutputContent('fixture', 0);
        setLoaded(normal.content === derived.content ? normal.content : 'mismatch');
      } catch (error) { setLoaded(String(error)); }
    }}>Download fixture</button>
    <output data-testid="download">{loaded}</output>
  </UIPreferencesProvider>;
}

createRoot(document.getElementById('root')!).render(<Surface />);
