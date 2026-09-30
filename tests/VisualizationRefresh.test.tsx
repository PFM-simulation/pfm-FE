// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { refreshVisualization, subscribeVisualizationRefresh } from '@/components/simulation/viewer/visualizationRefresh';

it('refreshes fields and mounted panes together and shares repeated clicks', async () => {
  let finish!: () => void;
  const fields = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const pane = vi.fn(async () => undefined);
  const other = vi.fn(async () => undefined);
  const cleanup = [subscribeVisualizationRefresh('one', fields), subscribeVisualizationRefresh('one', pane), subscribeVisualizationRefresh('other', other)];
  try {
    const first = refreshVisualization('one');
    expect(refreshVisualization('one')).toBe(first);
    await Promise.resolve();
    expect(fields).toHaveBeenCalledTimes(1);
    expect(pane).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    finish(); await first;
  } finally { cleanup.forEach(remove => remove()); }
  await refreshVisualization('one');
  expect(pane).toHaveBeenCalledTimes(1);
});
