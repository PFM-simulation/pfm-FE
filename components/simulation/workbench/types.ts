import type { JobStatus } from '@/lib/api/jobs';
import type { SimulationStatus } from '@/lib/api/simulations';

export type WorkbenchTab = 'chat' | 'parameters' | 'results' | 'nodeMonitoring';

export type WorkbenchResultMode = 'explorer' | 'visualization';

export interface JobNode {
  id: string;
  title: string;
  status: JobStatus;
  createdAt?: string | null;
  updatedAt?: string | null;
  resultId?: string | null;
}

export interface SimulationNode {
  id: string;
  title: string;
  status: SimulationStatus;
  updatedAt?: string | null;
  jobs: JobNode[];
}

export interface ChatSessionNode {
  id: string;
  title: string;
  updatedAt?: string | null;
  simulation: SimulationNode | null;
}
