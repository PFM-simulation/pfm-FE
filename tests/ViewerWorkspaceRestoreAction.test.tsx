import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { ViewerWorkspaceRestoreAction } from '@/components/simulation/workbench/state/ViewerWorkspaceRestoreAction';

afterEach(cleanup);

it('shows PC restore feedback in a dialog without putting it in the toolbar', () => {
  const onRestore = vi.fn().mockResolvedValue(undefined);
  const feedback = '저장한 작업의 원본을 다시 확인해 주세요. '.repeat(12);
  const view = render(
    <div data-testid="toolbar">
      <ViewerWorkspaceRestoreAction isMobilePresentation={false} loading={false} saving={false}
        message={feedback} workspaceStatus="stale" onRestore={onRestore} />
      <button type="button">다른 버튼</button>
    </div>,
  );

  const toolbar = screen.getByTestId('toolbar');
  expect(toolbar.textContent).not.toContain(feedback);
  fireEvent.click(screen.getByRole('button', { name: '저장한 작업 열기' }));

  expect(onRestore).toHaveBeenCalledOnce();
  expect(within(screen.getByRole('dialog')).getByRole('status').textContent).toBe(feedback);
  expect(toolbar.textContent).not.toContain(feedback);
  expect(toolbar.querySelectorAll('button')).toHaveLength(2);
  expect(toolbar.querySelectorAll('button')[1]?.textContent).toBe('다른 버튼');

  view.rerender(
    <div data-testid="toolbar">
      <ViewerWorkspaceRestoreAction isMobilePresentation={false} loading saving={false}
        message={null} workspaceStatus="stale" onRestore={onRestore} />
      <button type="button">다른 버튼</button>
    </div>,
  );
  expect(within(screen.getByRole('dialog')).getByRole('status').textContent).toContain('확인하는 중');
});

it('keeps the mobile restore action and its existing status text', () => {
  const onRestore = vi.fn().mockResolvedValue(undefined);
  render(<ViewerWorkspaceRestoreAction isMobilePresentation loading={false} saving={false}
    message="저장 상태를 확인했습니다." workspaceStatus="current" onRestore={onRestore} />);

  fireEvent.click(screen.getByRole('button', { name: '저장한 작업 열기' }));
  expect(onRestore).toHaveBeenCalledOnce();
  expect(screen.getByRole('status').textContent).toBe('저장 상태를 확인했습니다.');
  expect(screen.queryByRole('dialog')).toBeNull();
});
