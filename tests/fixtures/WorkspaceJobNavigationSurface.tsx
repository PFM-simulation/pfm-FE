import { useState } from 'react';
import { useWorkspaceJobNavigation, type WorkspaceJobNavigationRequest } from '@/components/pages/simulation/simulation2/useWorkspaceJobNavigation';
import { PfmWorkbenchLayout } from '@/components/simulation/workbench/PfmWorkbenchLayout/PfmWorkbenchLayout';
import { SimulationTreeSidebar } from '@/components/simulation/workbench/SimulationTreeSidebar';
import { WorkbenchTabs } from '@/components/simulation/workbench/WorkbenchTabs';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';
import type { WorkbenchTab } from '@/components/simulation/workbench/types';
import type { SimulationJobResultsState } from '@/components/simulation/sessions/useSimulationJobResults';
import type { JobSummary } from '@/lib/api/jobs';

const noop = () => undefined;
const jobs: JobSummary[] = ['Job one', 'Job without result'].map((title, index) => ({
  jobId: `job-${index + 1}`, title, status: 'completed', description: null, mpiNodes: [], mpiProcesses: 1,
  submittedAt: '2026-09-17T00:00:00Z', startedAt: null, finishedAt: null,
}));
const jobIds = new Set(jobs.map(job => job.jobId));
const snapshot = { simulationId: 'simulation', items: jobs, selectionGeneration: 0, requestSeq: 0 };
const results = { ...snapshot, items: [] };
const sharedJobs: SimulationJobResultsState = {
  simulation: null, jobs, results: [], jobsSnapshot: snapshot, resultsSnapshot: results,
  jobsError: null, resultsError: null, jobsLoading: false, resultsLoading: false, error: null, loading: false,
  getSimulationEventRevision: () => 0, readJobs: async () => snapshot, refreshJobs: async () => snapshot,
  refreshResults: async () => results, refresh: async () => {}, refreshJobsAfterMutation: async () => snapshot,
  refreshResultsAfterMutation: async () => results, refreshAfterMutation: async () => {},
  syncResultForJob: async () => ({ result: null, snapshot: results }),
};

/** Real workspace tree/shell and selection hook; the result stage is a read-only selection probe. */
export function WorkspaceJobNavigationSurface() {
  const [tab, setTab] = useState<WorkbenchTab>('chat');
  const [signal, setSignal] = useState(0);
  const [targetJobId, setTargetJobId] = useState<string | null>('job-1');
  const [request, setRequest] = useState<WorkspaceJobNavigationRequest | null>(null);
  const mobile = useMobileWorkbenchPresentation() === true;
  const viewedJobId = useWorkspaceJobNavigation({ request, setRequest, sessionId: 'session', simulationId: 'simulation',
    jobIds, hasJobsSnapshot: true, isRestoring: false, activeTab: tab, targetJobId, onSelectJob: setTargetJobId, onUnavailableJob: noop });

  return <PfmWorkbenchLayout sidebarEdgeRevealEnabled={false} contextPanelEnabled={false} disclosurePersistenceEnabled={false}
    sidebarSelectionSignal={signal} toolbarActions={null} contextPanel={null}
    sidebar={<SimulationTreeSidebar currentSessionId="session" currentSimulationId="simulation" currentSimulationTitle="Simulation"
      currentSimulationStatus="completed" currentJobId={viewedJobId} jobResults={sharedJobs}
      onSelectSession={noop} onNewSession={noop} onCancelJob={noop}
      onSelectJob={(sessionId, simulationId, job) => {
        setRequest({ requestId: signal + 1, sessionId, simulationId, jobId: job.id });
        setTab('results'); setSignal(value => value + 1);
      }} />}>
    {slots => <WorkbenchTabs activeTab={tab} onTabChange={setTab} simulationStatus="completed" isMobilePresentation={mobile}
      mobileTitle="Workspace Job navigation" showNodeMonitoringTab navigationLeadingAction={slots.navigationLeadingAction}
      navigationTrailingActions={slots.navigationTrailingActions}
      chatView={<div>Chat</div>} parameterView={null} nodeMonitoringView={null} resultFooter={null}
      visualizationView={<div className="p-3"><p data-opened-job={targetJobId ?? ''}>{targetJobId ?? 'No Job'}</p>
        <button type="button" onClick={() => setTargetJobId(null)}>Clear opened Job</button></div>} />}
  </PfmWorkbenchLayout>;
}
