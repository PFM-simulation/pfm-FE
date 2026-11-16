import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LabMeetingPage } from '@/components/pages/lab-meeting/LabMeetingPage';

const state = vi.hoisted(() => {
  const folder = { folderId: 'folder-id', name: 'October meeting', meetingDate: '2026-10-13', parentFolderId: null, createdAt: '2026-10-13T00:00:00Z' };
  const file = { fileId: 'file-id', meetingDate: folder.meetingDate, uploaderAccountId: 'owner-id',
    fileName: 'slides.pdf', contentType: 'application/pdf', sizeBytes: 1024, createdAt: '2026-10-13T00:00:00Z',
    downloadPath: '/content', previewPath: '/preview' };
  return {
    role: 'admin', folder, file,
    workspace: {
      folders: [folder], files: [file], selectedFolder: null as typeof folder | null,
      selectedFile: null as typeof file | null, previewUrl: null, previewError: null,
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
    'labMeeting.addFolderHere': 'Add folder to this directory',
    'labMeeting.folderName': 'Folder name',
    'labMeeting.create': 'Create',
  }[key] ?? key) }),
}));
vi.mock('@/components/pages/lab-meeting/useLabMeetingWorkspace', () => ({
  useLabMeetingWorkspace: () => state.workspace,
}));

beforeEach(() => {
  state.role = 'admin';
  state.workspace.selectedFolder = null;
  state.workspace.selectedFile = null;
  state.workspace.folders = [state.folder];
  state.workspace.deleteFolder.mockClear();
  state.workspace.deleteFile.mockClear();
  state.workspace.createFolder.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Lab Meeting deletion', () => {
  it('asks an administrator before deleting a folder and its files', async () => {
    render(<LabMeetingPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete folder: October meeting' }));
    expect(state.workspace.deleteFolder).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
    await waitFor(() => expect(state.workspace.deleteFolder).toHaveBeenCalledWith(state.folder));
  });

  it('shows child folders inside the selected folder', () => {
    const child = { ...state.folder, folderId: 'child-id', name: '10/13', parentFolderId: state.folder.folderId };
    state.workspace.folders = [state.folder, child];
    state.workspace.selectedFolder = state.folder;
    render(<LabMeetingPage />);
    fireEvent.click(screen.getByRole('button', { name: '10/13' }));
    expect(state.workspace.selectFolder).toHaveBeenCalledWith('child-id');
  });

  it('places the selected-directory folder action between delete and upload and opens its dialog', async () => {
    state.workspace.selectedFolder = state.folder;
    const { container } = render(<LabMeetingPage />);
    const actionLabels = Array.from(container.querySelectorAll('button')).map((button) => button.textContent?.trim());
    expect(actionLabels.indexOf('Delete folder')).toBeLessThan(actionLabels.indexOf('Add folder to this directory'));
    expect(actionLabels.indexOf('Add folder to this directory')).toBeLessThan(actionLabels.indexOf('labMeeting.upload'));

    fireEvent.click(screen.getByRole('button', { name: 'Add folder to this directory' }));
    fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Nested notes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(state.workspace.createFolder).toHaveBeenCalledWith('Nested notes'));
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
    state.role = 'user';
    state.workspace.selectedFolder = state.folder;
    render(<LabMeetingPage />);
    expect(screen.queryByRole('button', { name: 'Delete folder' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete file' })).toBeNull();
  });

  it('opens the presentation in a separate browsing context without a preview dialog', () => {
    state.workspace.selectedFolder = state.folder;
    const replace = vi.fn();
    const childWindow = { opener: window, location: { replace } };
    const open = vi.spyOn(window, 'open').mockReturnValue(childWindow as unknown as Window);
    render(<LabMeetingPage />);
    fireEvent.click(screen.getByRole('button', { name: 'labMeeting.openPreviewWindow' }));
    expect(open).toHaveBeenCalledWith('about:blank', '_blank', 'popup,width=1280,height=800');
    expect(replace).toHaveBeenCalledWith('/lab-meeting/preview/file-id');
    expect(childWindow.opener).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(state.workspace.selectFile).not.toHaveBeenCalled();
  });

  it('reports a blocked popup while keeping the folder explorer available', () => {
    state.workspace.selectedFolder = state.folder;
    vi.spyOn(window, 'open').mockReturnValue(null);
    render(<LabMeetingPage />);
    fireEvent.click(screen.getByRole('button', { name: 'labMeeting.openPreviewWindow' }));
    expect(screen.getByRole('alert').textContent).toBe('labMeeting.previewWindowBlocked');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('slides.pdf')).toBeTruthy();
  });
});
