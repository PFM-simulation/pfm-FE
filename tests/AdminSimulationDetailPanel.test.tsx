import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import {
  ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME,
  AdminSimulationDetailPanel,
} from '@/components/pages/admin/adminSimulationDetailPanel';
import type { SimulationDetail } from '@/lib/api/admin';

afterEach(cleanup);

const simulation: SimulationDetail = {
  simulationId: 'simulation-one',
  title: 'Readable simulation',
  status: 'completed',
  chatSessionId: null,
  simulationType: 'manual',
  alloySystem: 'Al-Si',
  composition: null,
  parameters: {},
  isExecutable: true,
  missingFields: [],
  createdAt: '2026-09-28T00:00:00Z',
  updatedAt: '2026-09-28T00:00:00Z',
};

it('keeps the detail dialog height independent from its content height', () => {
  const classes = ADMIN_SIMULATION_DETAIL_DIALOG_CLASS_NAME.split(' ');

  expect(classes).toContain('h-[calc(100dvh-1rem)]');
  expect(classes).toContain('sm:h-[92dvh]');
  expect(classes).toContain('overflow-hidden');
});

it('separates overview, Jobs, and Results content into responsive detail tabs', () => {
  render(
    <AdminSimulationDetailPanel
      selectedSimulationId={simulation.simulationId}
      simulation={simulation}
      simulationError={null}
      isSimulationError={false}
      isSimulationLoading={false}
    >
      <div>Jobs content</div>
      <div>Results content</div>
    </AdminSimulationDetailPanel>,
  );

  expect(screen.getByText('Readable simulation')).toBeTruthy();
  expect(screen.queryByText('Jobs content')).toBeNull();

  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Jobs' }), { button: 0, ctrlKey: false });
  expect(screen.getByText('Jobs content')).toBeTruthy();

  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Results & Visualization' }), { button: 0, ctrlKey: false });
  expect(screen.getByText('Results content')).toBeTruthy();
});
