import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ChatSessionEntryGate } from '@/components/simulation/sessions/ChatSessionEntryGate';
import { WorkbenchHelpMenu } from '@/components/simulation/workbench/WorkbenchHelpMenu';

const { replace, listSessions, workspace, mobile, createSession, toast } = vi.hoisted(() => ({
  replace: vi.fn(), listSessions: vi.fn(), workspace: vi.fn(), mobile: vi.fn(), createSession: vi.fn(), toast: vi.fn(),
}));
vi.mock('@/components/simulation/sessions/sessionCreationService', () => ({ createNamedChatSession: createSession }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/chatSessions', () => ({ listChatSessions: listSessions }));
vi.mock('@/lib/api/workbenchState', () => ({ getViewerWorkspace: workspace }));
vi.mock('@/components/providers/LanguageProvider', () => ({
  useOptionalLanguage: () => ({ t: (key: string) => key }),
}));
vi.mock('@/components/simulation/workbench/useMobileWorkbenchPresentation', () => ({
  useMobileWorkbenchPresentation: mobile,
}));
vi.mock('@/components/simulation/workbench/WorkbenchTutorialDialog', () => ({
  WorkbenchTutorialDialog: ({ open }: { open: boolean }) => open ? <div role="dialog">연습</div> : null,
}));
vi.mock('@/components/simulation/workbench/WorkbenchHelpDescriptionDialog', () => ({
  WorkbenchHelpDescriptionDialog: ({ open }: { open: boolean }) => open ? <div role="dialog">설명</div> : null,
}));

beforeEach(() => {
  mobile.mockReturnValue(false);
  workspace.mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it.each([true, false])('opens the first session even with a saved workspace without a loading page (saved %s)', async saved => {
  if (saved) workspace.mockResolvedValue({ status: 'current', selection: { sessionId: 'saved' } });
  listSessions.mockResolvedValue({ items: [{ sessionId: 'latest' }, { sessionId: 'second' }, { sessionId: 'saved' }] });
  const view = render(<ChatSessionEntryGate />);
  expect(view.container.childNodes).toHaveLength(0);
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/simulation2?session=latest'));
  expect(workspace).not.toHaveBeenCalled();
  expect(view.container.childNodes).toHaveLength(0);
});

it('still supports retry, and creation only on request when there are no sessions', async () => {
  listSessions.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ items: [] });
  render(<ChatSessionEntryGate />);
  fireEvent.click(await screen.findByRole('button', { name: 'simulation2.sessionEntry.retry' }));
  const create = await screen.findByRole('button', { name: 'simulation2.sessionEntry.create' });
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(create);
  await screen.findByRole('dialog');
  expect(replace).not.toHaveBeenCalled();
});

it('keeps the desktop tutorial opt-in on first visit', async () => {
  const onChange = vi.fn();
  render(<WorkbenchHelpMenu onTutorialDisplayStateChange={onChange} />);
  expect(onChange).toHaveBeenLastCalledWith({ ready: true, blocking: false });
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.keyDown(screen.getByRole('button', { name: 'simulation2.help.open' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'simulation2.help.tutorial.menuLabel' }));
  expect(await screen.findByRole('dialog')).toBeTruthy();
  expect(onChange).toHaveBeenLastCalledWith({ ready: true, blocking: true });
});

it('opens mobile help only on request', () => {
  mobile.mockReturnValue(true);
  render(<WorkbenchHelpMenu />);
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'simulation2.help.description.menuLabel' }));
  expect(screen.getByRole('dialog').textContent).toBe('설명');
});


it.each(['created', 'unconfirmed'])('opens the session after creation, including publication partial success: %s', async publication => {
  listSessions.mockResolvedValue({ items: [] });
  createSession.mockResolvedValue({ session: { sessionId: 'new-session' }, publication });
  render(<ChatSessionEntryGate />);
  fireEvent.click(await screen.findByRole('button', { name: 'simulation2.sessionEntry.create' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '실험 세션' } });
  fireEvent.click(screen.getByRole('button', { name: 'simulation2.sessionCreate.submit' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/simulation2?session=new-session'));
  expect(createSession).toHaveBeenCalledWith('실험 세션', true, window.location.origin, expect.any(Function));
  expect(toast).toHaveBeenCalledTimes(publication === 'unconfirmed' ? 1 : 0);
});
