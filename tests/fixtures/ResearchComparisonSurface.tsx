import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { HistoricalExperimentImportDialog } from '@/components/pages/simulation/simulation2/HistoricalExperimentImportDialog';
import { ExperimentComparisonDialog } from '@/components/simulation/comparison/ExperimentComparisonDialog';
import { AnalysisEvidenceContext } from '@/components/simulation/evidence/AnalysisEvidenceContext';
import { AnalysisEvidenceEntry } from '@/components/simulation/evidence/AnalysisEvidenceEntry';
import { AnalysisEvidenceDesktopHost, AnalysisEvidenceMobileHost } from '@/components/simulation/evidence/AnalysisEvidencePanel';
import { useAnalysisEvidence } from '@/components/simulation/evidence/useAnalysisEvidence';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';

const reveal = () => undefined;
const navigate = async () => undefined;

/** Production comparison and evidence lifecycle; only API transport is a browser fixture. */
function ResearchComparisonSurface() {
  const mobile = useMobileWorkbenchPresentation() === true;
  const [historyOpen, setHistoryOpen] = useState(false);
  const evidence = useAnalysisEvidence('session', navigate, reveal);

  return <AnalysisEvidenceContext.Provider value={evidence}>
    <main className="mx-auto h-screen max-w-5xl p-4">
      <div className="mb-4 flex gap-3">
        <ExperimentComparisonDialog />
        <AnalysisEvidenceEntry messageId="analysis-message" receipt={{ status: 'recorded' }} />
        <button type="button" onClick={() => setHistoryOpen(true)}>지난 입력</button>
      </div>
      <div className="h-[75dvh]">
        <AnalysisEvidenceDesktopHost mobile={mobile}>
          <label>편집 중 값<input className="block border p-2" aria-label="편집 중 값" defaultValue="saved-local-edit" /></label>
        </AnalysisEvidenceDesktopHost>
      </div>
      <AnalysisEvidenceMobileHost mobile={mobile} />
      <HistoricalExperimentImportDialog open={historyOpen} onOpenChange={setHistoryOpen} onImport={navigate} onSelectFallbackTemplate={navigate} />
    </main>
  </AnalysisEvidenceContext.Provider>;
}

createRoot(document.getElementById('root')!).render(<ResearchComparisonSurface />);
