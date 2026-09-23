import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ErrorModalProvider } from '@/components/common/ErrorModal';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert';

afterEach(cleanup);

describe('shared error modal presentation', () => {
  it('moves destructive alerts into the lower-right viewport and dismisses them', async () => {
    const pageClick = vi.fn();
    const { container } = render(
      <ErrorModalProvider>
        <main data-testid="page-content" onClick={pageClick}>
          <Alert variant="destructive" errorKey="SAVE_FAILED">
            <AlertTitle>저장 실패</AlertTitle>
            <AlertDescription>입력값을 확인해 주세요.</AlertDescription>
          </Alert>
        </main>
      </ErrorModalProvider>,
    );

    const modal = await screen.findByRole('alertdialog');
    const viewport = container.querySelector('[data-error-modal-viewport]');

    expect(viewport).not.toBeNull();
    expect(viewport?.className).toContain('bottom-');
    expect(viewport?.contains(modal)).toBe(true);
    expect(screen.getByTestId('page-content').contains(modal)).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /오류 알림 닫기/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(pageClick).not.toHaveBeenCalled();
  });

  it('collapses duplicate error keys while retaining non-error inline notices', async () => {
    render(
      <ErrorModalProvider>
        <Alert variant="destructive" errorKey="DUPLICATE_ERROR">
          <AlertTitle>첫 번째 오류</AlertTitle>
        </Alert>
        <Alert variant="destructive" errorKey="DUPLICATE_ERROR">
          <AlertTitle>중복 오류</AlertTitle>
        </Alert>
        <Alert>동기화 진행 중</Alert>
      </ErrorModalProvider>,
    );

    await waitFor(() => expect(screen.getAllByRole('alertdialog')).toHaveLength(1));
    expect(screen.getByText('첫 번째 오류')).toBeTruthy();
    expect(screen.queryByText('중복 오류')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('동기화 진행 중');
  });
});
