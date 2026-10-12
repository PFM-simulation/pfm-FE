import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LabMeetingPage } from '@/components/pages/lab-meeting/LabMeetingPage';

const state = vi.hoisted(() => {
  const folder = { folderId: 'folder-id', name: 'October meeting', meetingDate: '2026-10-13', createdAt: '2026-10-13T00:00:00Z' };
  const file = { fileId: 'file-id', meetingDate: folder.meetingDate, uploaderAccountId: 'owner-id',
    fileName: 'slides.pdf', contentType: 'application/pdf', sizeBytes: 1024, createdAt: '2026-10-13T00:00:00Z',
    downloadPath: '/content', previewPath: '/preview' };
  return {
    role: 'ADMIN', folder, file,
    workspace: {
      folders: [folder], files: [file], selectedFolder: null as typeof folder | null,
      selectedFile: null, previewUrl: null, previewError: null,
      loadingFolders: false, loadingFiles: false, loadingPreview: false, pendingAction: false, error: null,
      selectFolder: vi.fn(), selectFile: vi.fn(), createFolder: vi.fn(), uploadFile: vi.fn(),
      downloadFile: vi.fn(), refreshFolders: vi.fn(), refreshFiles: vi.fn(),
      deleteFolder: vi.fn().mockResolvedValue(undefined), deleteFile: vi.fn().mockResolvedValue(undefined),
    },
  };
});

vi.mock('@/components/providers/AuthSessionProvider', () => ({
  useAuthSession: () => ({ user: { role: state.role } }),
}));
vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({ language: 'en', t: (key: string) => ({
    'labMeeting.deleteFolder': 'Delete folder',
    'labMeeting.deleteFile': 'Delete file',
    'labMeeting.delete': 'Delete permanently',
  }[key] ?? key) }),
}));
vi.mock('@/components/pages/lab-meeting/useLabMeetingWorkspace', () => ({
  useLabMeetingWorkspace: () => state.workspace,
}));

beforeEach(() => {
  state.role = 'ADMIN';
  state.workspace.selectedFolder = null;
  state.workspace.deleteFolder.mockClear();
  state.workspace.deleteFile.mockClear();
});

afterEach(() => cleanup());

describe('Lab Meeting deletion', () => {
  it('asks an administrator before deleting a folder and its files', async () => {
    render(<LabMeetingPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete folder: October meeting' }));
    expect(state.workspace.deleteFolder).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
    await waitFor(() => expect(state.workspace.deleteFolder).toHaveBeenCalledWith(state.folder));
  });

  it('asks an administrator before deleting a file', async () => {
    state.workspace.selectedFolder = state.folder;
    render(<LabMeetingPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete file' }));
    expect(state.workspace.deleteFile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
    await waitFor(() => expect(state.workspace.deleteFile).toHaveBeenCalledWith(state.file));
  });

  it('does not offer deletion to a non-admin user', () => {
    state.role = 'USER';
    state.workspace.selectedFolder = state.folder;
    render(<LabMeetingPage />);
    expect(screen.queryByRole('button', { name: 'Delete folder' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete file' })).toBeNull();
  });
});
