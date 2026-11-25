import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminSimulationsPanel } from '@/components/pages/admin/adminSimulationsPanel';
import { AdminSimulationJobsPanel } from '@/components/pages/admin/adminSimulationJobsPanel';
import { AdminSimulationDetailPanel, ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME } from '@/components/pages/admin/adminSimulationDetailPanel';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import type { JobDetail } from '@/lib/api/admin';

const idle = { error: null, isError: false, isLoading: false, isFetching: false };
const noop = () => undefined;
const stamp = '2026-11-25T00:00:00Z';
const simulation = { simulationId: 'simulation', title: 'Administrator control fixture', owner: { userId: 'owner', name: 'Other owner' },
  status: 'running' as const, mpiNodes: ['i019', 'i023'], runningNodes: ['i019', 'i023'], createdAt: stamp, lastExecutedAt: stamp };
const initialJob = { jobId: 'job', simulationId: 'simulation', status: 'running', labJobId: 'lab', mpiNodes: ['i019:2', 'i023:4'],
  mpiProcesses: 6, submittedAt: stamp, parameterSnapshot: null, finalParameterSnapshot: null } as JobDetail;
function Surface() {
  const [open, setOpen] = useState(false);
  const [job, setJob] = useState(initialJob);
  const [stopped, setStopped] = useState(false);
  return <main className="p-2 sm:p-6">
    <AdminSimulationsPanel ownerUserId="" requestPage={1} requestSize={20} simulationStatus="all"
      simulations={{ ...idle, data: { items: [simulation] } }} onOwnerUserIdChange={noop} onPageChange={noop}
      onSelectSimulation={() => setOpen(true)} onSizeChange={noop} onStatusChange={noop} />
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className={ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME}>
        <DialogTitle className="sr-only">Simulation detail</DialogTitle>
        <DialogDescription className="sr-only">Administrator controls</DialogDescription>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <AdminSimulationDetailPanel selectedSimulationId="simulation" simulation={{ ...simulation, chatSessionId: null,
            simulationType: null, alloySystem: null, composition: null, parameters: {}, isExecutable: true,
            missingFields: [], updatedAt: stamp }} simulationError={null} isSimulationError={false} isSimulationLoading={false}>
            <AdminSimulationJobsPanel {...{ jobs: { ...idle, data: { items: [job] } }, jobEvents: { ...idle, data: { items: [] } },
              selectedJob: { ...idle, data: job }, selectedJobId: 'job', selectedJobStatus: job.status,
              selectedJobIsActive: true, canCancelSelectedJob: job.status === 'running', cancelJob: idle, syncJob: idle,
              isSyncPending: false, liveUpdates: { connectionError: null, connectionState: 'idle' as const },
              onRefresh: noop, onSyncJob: noop, onSelectJob: noop, onCancelJob: () => setStopped(true),
              onCheckpointChanged: state => setJob(previous => ({ ...previous, status: state.status })),
            }} />
            <div>Results</div>
          </AdminSimulationDetailPanel>
          {stopped && <p role="status">Stop confirmation requested for job</p>}
        </div>
      </DialogContent>
    </Dialog>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
