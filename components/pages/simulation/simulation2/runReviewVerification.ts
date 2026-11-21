import { getChatSession, type ChatSessionDetail } from '@/lib/api/chatSessions';
import { getSimulation, type SimulationDetail } from '@/lib/api/simulations';
import { executionInputSnapshot } from './executionPreparation';

type RunReviewSource = Pick<
  SimulationDetail,
  'parameters' | 'isExecutable' | 'executionPreparation' | 'missingFields'
> & { simulationId: string | null };

/** Compare the saved inputs and preparation used by Job submission, not display diagnostics. */
export function createRunReviewSnapshot(source: RunReviewSource): string {
  const preparation = source.executionPreparation;
  return JSON.stringify({
    simulationId: source.simulationId,
    input: executionInputSnapshot(source.parameters),
    isExecutable: source.isExecutable,
    missingFields: [...source.missingFields].sort(),
    preparation: preparation == null || preparation.state === 'not_required' ? null : {
      state: preparation.state,
      snapshotFingerprint: preparation.snapshotFingerprint,
      preparationId: preparation.preparationId,
      tdbFile: preparation.tdbFile,
      mpiNodes: preparation.mpiNodes,
      requiredReviewInputNames: [...preparation.requiredReviewInputNames].sort(),
    },
  });
}

/** An unrelated Job event must not invalidate a review; retry an overlapping read. */
export async function readStableRunReviewDetails(
  simulationId: string,
  chatSessionId: string,
  getSimulationEventRevision: () => number,
): Promise<{ simulationDetail: SimulationDetail; chatSessionDetail: ChatSessionDetail } | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const revision = getSimulationEventRevision();
    const [simulationDetail, chatSessionDetail] = await Promise.all([
      getSimulation(simulationId),
      getChatSession(chatSessionId),
    ]);
    if (getSimulationEventRevision() === revision) return { simulationDetail, chatSessionDetail };
  }
  return null;
}
