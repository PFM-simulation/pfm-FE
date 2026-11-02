import { useState } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { FeedbackBoardDialog } from '@/components/pages/simulation/feedback/FeedbackBoardDialog';
import { useFeedbackIssueNavigation } from '@/components/pages/simulation/feedback/useFeedbackIssueNavigation';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); window.history.replaceState(null, ''); });

describe('feedback board modal', () => {
  it('loads only on opening and returns focus to the current page on close', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [], page: 1, size: 100, total: 0 });
    const popup = vi.spyOn(window, 'open');
    function Surface() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>피드백 열기</button><FeedbackBoardDialog user={{ userId: 'owner', role: 'kmu_cmsl' }} open={open} onOpenChange={setOpen} /></>;
    }
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Surface /></QueryClientProvider>);
    expect(apiRequest).not.toHaveBeenCalled();
    const opener = screen.getByRole('button', { name: '피드백 열기' });
    opener.focus();
    fireEvent.click(opener);
    expect(await screen.findByRole('dialog', { name: '연구자 피드백 게시판' })).toBeTruthy();
    expect(await screen.findByText('열린 이슈가 없습니다.')).toBeTruthy();
    expect(popup).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('keeps modal issue navigation out of the host browser history', () => {
    window.history.replaceState({ host: 'workspace', __pfmFeedbackIssueId: 'old-page-issue' }, '');
    const push = vi.spyOn(window.history, 'pushState');
    const back = vi.spyOn(window.history, 'back');
    const hook = renderHook(() => useFeedbackIssueNavigation('local'));
    expect(hook.result.current.selectedIssueId).toBeNull();
    act(() => hook.result.current.openIssue('modal-issue'));
    expect(hook.result.current.selectedIssueId).toBe('modal-issue');
    act(() => window.dispatchEvent(new PopStateEvent('popstate', { state: { __pfmFeedbackIssueId: 'other-page' } })));
    expect(hook.result.current.selectedIssueId).toBe('modal-issue');
    act(() => hook.result.current.closeIssue());
    expect(hook.result.current.selectedIssueId).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();
    expect(window.history.state.host).toBe('workspace');
  });
});
