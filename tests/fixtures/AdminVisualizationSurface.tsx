import { createRoot } from 'react-dom/client';
import { UIPreferencesProvider } from '@/components/providers/UIPreferencesProvider';
import { VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import { AdminSimulationResultsPanel } from '@/components/pages/admin/adminSimulationResultsPanel';
import { AdminSimulationJobsPanel } from '@/components/pages/admin/adminSimulationJobsPanel';
import { ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME, AdminSimulationDetailPanel } from '@/components/pages/admin/adminSimulationDetailPanel';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const idle = { error: null, isError: false, isFetching: false, isLoading: false };
const stamp = '2026-09-28T00:00:00Z';
const summary = { resultId: 'admin-result', jobId: 'admin-job', status: 'completed' as const, createdAt: stamp };
const noop = () => undefined;
const parameters = { contract: 'lab_parameter_dictionary_v2', alloyType: 'aluminum', parameters: [
  { inputName: 'COOLRATE', parameterLabel: 'Cooling rate', value: '-2.500D+01' },
  { inputName: 'IMORI', parameterLabel: 'Grid points', value: '128' },
] };
const job = { jobId: 'admin-job', title: 'Historical run', description: null, status: 'completed' as const,
  mpiNodes: [], mpiProcesses: 1, submittedAt: stamp, startedAt: stamp, finishedAt: stamp,
  simulationId: 'simulation', resultId: 'admin-result', labJobId: 'lab-job', progress: 100,
  currentStep: 'completed', errorMessage: null, parameterSnapshot: parameters,
  finalParameterSnapshot: { ...parameters, parameters: [{ inputName: 'IMORI', value: '256' }] },
  inputFile: { filename: 'lab-simulation-request.json', path: null, summary: null, content: '{"internalPayload":"must-not-be-displayed"}' },
};

createRoot(document.getElementById('root')!).render(
  <UIPreferencesProvider>
    <Dialog open>
      <DialogContent className={ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME}>
        <DialogTitle className="sr-only">Simulation detail</DialogTitle>
        <DialogDescription className="sr-only">Read-only simulation information</DialogDescription>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
          <AdminSimulationDetailPanel selectedSimulationId="simulation" simulation={{
            simulationId: 'simulation', title: 'Chrome visualization verification', status: 'completed',
            chatSessionId: null, simulationType: 'manual', alloySystem: 'Al-Si', composition: null,
            parameters, isExecutable: true, missingFields: [], createdAt: stamp, updatedAt: stamp,
          }} simulationError={null} isSimulationError={false} isSimulationLoading={false}>
            <AdminSimulationJobsPanel canCancelSelectedJob={false} cancelJob={idle} syncJob={idle}
              isSyncPending={false} jobEvents={{ ...idle, data: { items: [] } }} jobs={{ ...idle, data: { items: [job] } }}
              selectedJob={{ ...idle, data: job }} selectedJobId={job.jobId} selectedJobIsActive={false}
              liveUpdates={{ connectionError: null, connectionState: 'idle' }} onRefresh={noop}
              onCancelJob={noop} onSelectJob={noop} onSyncJob={noop} />
            <VtkRequestCacheProvider cacheScopeKey="admin-result">
              <AdminSimulationResultsPanel results={{ ...idle, data: { items: [summary] } }}
                selectedResult={{ ...idle, data: { ...summary, simulationId: 'simulation', completedAt: stamp,
                  files: [], summary: { fields: ['SI'], jobStatus: 'completed' } } }}
                selectedResultId="admin-result" selectedFieldName="SI" fallbackFieldNames={['SI']}
                resultFields={{ ...idle, data: { resultId: 'admin-result', fields: ['SI'], items: [],
                  totalFiles: 2, totalSizeBytes: null, catalogStatus: 'ready' } }} resultFieldItems={[]}
                fieldFiles={idle} fieldFileFilters={{ page: '1', size: '20', timestep: '', fromTimestep: '', toTimestep: '' }}
                onFieldFileFiltersChange={noop} onLoadFieldFiles={noop} onLoadFields={noop}
                onRefreshResults={noop} onSelectResult={noop} />
            </VtkRequestCacheProvider>
          </AdminSimulationDetailPanel>
        </div>
      </DialogContent>
    </Dialog>
  </UIPreferencesProvider>,
);
