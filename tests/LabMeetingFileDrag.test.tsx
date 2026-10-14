import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LabMeetingPage } from '@/components/pages/lab-meeting/LabMeetingPage';

const state = vi.hoisted(() => {
  const source = { folderId: 'source', parentFolderId: null, name: 'Source', meetingDate: null, createdAt: '2026-10-13T00:00:00Z' };
  const destination = { ...source, folderId: 'destination', name: 'Destination' };
  const file = { fileId: 'file-1', folderId: source.folderId, meetingDate: null, uploaderAccountId: 'user-1',
    fileName: 'slides.pdf', contentType: 'application/pdf', sizeBytes: 1024, createdAt: '2026-10-13T00:00:00Z',
    downloadPath: '/content', previewPath: '/preview' };
  return { source, destination, file, workspace: {
    folders: [source, destination], files: [file], selectedFolder: source, selectedFile: null,
    previewUrl: null, previewError: null, loadingFolders: false, loadingFiles: false,
    loadingPreview: false, pendingAction: false, error: null,
    selectFolder: vi.fn(), selectFile: vi.fn(), createFolder: vi.fn(), uploadFile: vi.fn(),
    downloadFile: vi.fn(), refreshFolders: vi.fn(), refreshFiles: vi.fn(),
    deleteFolder: vi.fn(), deleteFile: vi.fn(), moveFile: vi.fn().mockResolvedValue(undefined),
  } };
});

vi.mock('@/components/providers/AuthSessionProvider', () => ({ useAuthSession: () => ({ user: { role: 'user' } }) }));
vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({ language: 'en', t: (key: string) => ({
    'labMeeting.moveFile': 'Move file', 'labMeeting.moveTargets': 'Move to folder',
    'labMeeting.dragFileHint': 'Drag onto a folder', 'labMeeting.cancel': 'Cancel',
  }[key] ?? key) }),
}));
vi.mock('@/components/pages/lab-meeting/useLabMeetingWorkspace', () => ({
  useLabMeetingWorkspace: () => state.workspace,
}));

beforeEach(() => {
  state.workspace.moveFile.mockClear();
});

afterEach(() => {
  cleanup();
  delete (document as Document & { elementFromPoint?: unknown }).elementFromPoint;
});

describe('Lab Meeting file drag', () => {
  it.each(['mouse', 'touch'])('moves a file dropped on another folder with %s', async (pointerType) => {
    const target = document.createElement('div');
    target.dataset.labDropFolderId = state.destination.folderId;
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => target });
    render(<LabMeetingPage />);

    const handle = screen.getByRole('button', { name: 'Move file: slides.pdf' });
    fireEvent.pointerDown(handle, { pointerId: 1, pointerType, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 1, pointerType, clientX: 30, clientY: 30 });
    expect(screen.getByRole('region', { name: 'Move to folder' })).toBeTruthy();
    fireEvent.pointerUp(window, { pointerId: 1, pointerType, clientX: 30, clientY: 30 });

    await waitFor(() => expect(state.workspace.moveFile).toHaveBeenCalledExactlyOnceWith(state.file, 'destination'));
  });

  it('does not save a drag released outside a folder', () => {
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => null });
    render(<LabMeetingPage />);
    const handle = screen.getByRole('button', { name: 'Move file: slides.pdf' });
    fireEvent.pointerDown(handle, { pointerId: 2, pointerType: 'touch', button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 2, pointerType: 'touch', clientX: 30, clientY: 30 });
    fireEvent.pointerUp(window, { pointerId: 2, pointerType: 'touch', clientX: 30, clientY: 30 });
    expect(state.workspace.moveFile).not.toHaveBeenCalled();
  });

  it('offers the same destination to keyboard users', async () => {
    render(<LabMeetingPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Move file: slides.pdf' }), { detail: 0 });
    fireEvent.click(within(screen.getByRole('region', { name: 'Move to folder' })).getByRole('button', { name: 'Destination' }));
    await waitFor(() => expect(state.workspace.moveFile).toHaveBeenCalledExactlyOnceWith(state.file, 'destination'));
  });
});
