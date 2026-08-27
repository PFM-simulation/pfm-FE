import type { SimulationStatus } from '@/lib/api/simulations';

export type SimulationStatusFilter = SimulationStatus | 'all';

export const SIMULATION_STATUS_FILTERS: readonly SimulationStatusFilter[] = [
  'all',
  'draft',
  'ready',
  'queued',
  'running',
  'completed',
  'failed',
];

export const SIMULATION_STATUS_COLOR_META: Record<
  SimulationStatusFilter,
  { controlClassName: string; dotClassName: string }
> = {
  all: {
    controlClassName: 'border-slate-300 bg-slate-50 text-slate-700',
    dotClassName: 'bg-slate-500',
  },
  draft: {
    controlClassName: 'border-slate-300 bg-slate-50 text-slate-600',
    dotClassName: 'bg-slate-400',
  },
  ready: {
    controlClassName: 'border-cyan-200 bg-cyan-50 text-cyan-700',
    dotClassName: 'bg-cyan-500',
  },
  queued: {
    controlClassName: 'border-amber-200 bg-amber-50 text-amber-700',
    dotClassName: 'bg-amber-500',
  },
  running: {
    controlClassName: 'border-blue-200 bg-blue-50 text-blue-700',
    dotClassName: 'bg-blue-500',
  },
  completed: {
    controlClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClassName: 'bg-emerald-500',
  },
  failed: {
    controlClassName: 'border-rose-200 bg-rose-50 text-rose-700',
    dotClassName: 'bg-rose-500',
  },
};

export function isSimulationStatusFilter(value: string): value is SimulationStatusFilter {
  return (SIMULATION_STATUS_FILTERS as readonly string[]).includes(value);
}
