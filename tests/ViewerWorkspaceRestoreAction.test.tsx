import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ViewerWorkspaceRestoreAction } from '@/components/simulation/workbench/state/ViewerWorkspaceRestoreAction';
import type { ViewerSnapshotsController } from '@/components/simulation/workbench/state/useViewerSnapshots';

afterEach(cleanup);
const model = (): ViewerSnapshotsController => ({
  accountEpoch: 1, items: [], busy: false, message: null, load: vi.fn(), open: vi.fn().mockResolvedValue(false),
  create: vi.fn(), update: vi.fn(), remove: vi.fn(), dismiss: vi.fn(),
});

it('refreshes the personal list, distinguishes empty and failed states and disables while busy', () => {
  const snapshots = model();
  const view = render(<ViewerWorkspaceRestoreAction loading snapshots={snapshots} />);
  const button = screen.getByRole('button', {name: '저장한 작업 열기'});
  expect(button).toHaveProperty('disabled', true);
  view.rerender(<ViewerWorkspaceRestoreAction loading={false} snapshots={snapshots} />);
  fireEvent.click(button);
  expect(snapshots.load).toHaveBeenCalledOnce();
  expect(screen.getByText('저장한 작업이 없습니다.')).toBeTruthy();
  view.rerender(<ViewerWorkspaceRestoreAction loading={false} snapshots={{...snapshots, message: '원본 확인 필요'}} />);
  expect(screen.getByRole('alert').textContent).toContain('원본 확인 필요');
  expect(screen.queryByText('저장한 작업이 없습니다.')).toBeNull();
});

it('keeps the narrow viewer toolbar button icon-only with an accessible name', () => {
  const snapshots = model();
  render(<ViewerWorkspaceRestoreAction loading={false} snapshots={snapshots} compact />);
  const button = screen.getByRole('button', { name: '저장한 작업 열기' });
  expect(button.textContent).toBe('');
  fireEvent.click(button);
  expect(snapshots.load).toHaveBeenCalledOnce();
});

it('keeps a failed selection open and closes only after a successful selection', async () => {
  const snapshots = model();
  snapshots.items = [{snapshotId: 'saved', name: '3차', revision: 1, updatedAt: '2026-12-19T00:00:00Z'}];
  render(<ViewerWorkspaceRestoreAction loading={false} snapshots={snapshots} />);
  fireEvent.click(screen.getByRole('button', {name: '저장한 작업 열기'}));
  fireEvent.click(screen.getByText('3차'));
  await waitFor(() => expect(snapshots.open).toHaveBeenCalledWith(snapshots.items[0]));
  expect(screen.getByRole('dialog')).toBeTruthy();
  vi.mocked(snapshots.open).mockResolvedValue(true);
  fireEvent.click(screen.getByText('3차'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});
