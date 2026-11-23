import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LabMeetingPage } from '@/components/pages/lab-meeting/LabMeetingPage';

const api = vi.hoisted(() => ({
  folders: vi.fn(), files: vi.fn(), upload: vi.fn(), openPreview: vi.fn(),
}));
vi.mock('@/components/providers/AuthSessionProvider', () => ({ useAuthSession: () => ({ user: { role: 'admin' } }) }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useLanguage: () => ({ language: 'ko', t: (key: string) => ({
  'labMeeting.sharedBoard': '공유 게시판', 'labMeeting.upload': '파일 업로드',
  'labMeeting.openPreviewWindow': '미리보기', 'labMeeting.deleteFolder': '폴더 삭제',
}[key] ?? key) }) }));
vi.mock('@/lib/api/labMeetings', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/api/labMeetings')>(),
  listLabMeetingFolders: api.folders, listLabMeetingFiles: api.files, uploadLabMeetingFile: api.upload,
}));
vi.mock('@/components/pages/lab-meeting/openLabMeetingPreviewWindow', () => ({ openLabMeetingPreviewWindow: api.openPreview }));

const board = { folderId: 'nas-proposals-id', name: 'Proposals', parentFolderId: null, meetingDate: null,
  isSharedBoard: true, createdAt: '2026-11-23T00:00:00Z' };
const regular = { ...board, folderId: 'meeting-id', name: '10/13', isSharedBoard: false };
const file = { fileId: 'nas-file-id', folderId: board.folderId, fileName: '공유 자료.pdf', contentType: 'application/pdf',
  sizeBytes: 128, uploaderAccountId: null, meetingDate: null, createdAt: board.createdAt,
  previewAvailable: true, previewPath: '/preview', downloadPath: '/content' };

beforeEach(() => {
  vi.clearAllMocks();
  api.folders.mockResolvedValue({ items: [board, regular], page: 1, size: 100, total: 2 });
  api.files.mockResolvedValue({ items: [file], page: 1, size: 100, total: 1 });
  api.upload.mockResolvedValue(file);
  api.openPreview.mockReturnValue(true);
});
afterEach(cleanup);

describe('Lab Meeting shared board', () => {
  it('places the shared board between the Lab Meeting title and regular folders without a duplicate Proposals tile', async () => {
    render(<LabMeetingPage />);
    const entry = await screen.findByRole('button', { name: '공유 게시판' });
    await waitFor(() => expect((entry as HTMLButtonElement).disabled).toBe(false));
    const title = screen.getByRole('heading', { name: 'Lab Meeting' });
    const folder = screen.getAllByRole('button', { name: '10/13' })[0];
    expect(title.compareDocumentPosition(entry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(entry.compareDocumentPosition(folder) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Proposals' })).toBeNull();
    expect(entry.getAttribute('data-lab-drop-folder-id')).toBe(board.folderId);
  });

  it('opens the existing Proposals file IDs and previews while protecting the fixed board root from deletion', async () => {
    render(<LabMeetingPage />);
    const entry = screen.getByRole('button', { name: '공유 게시판' });
    await waitFor(() => expect((entry as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(entry);
    expect(await screen.findByText(file.fileName)).not.toBeNull();
    expect(api.files).toHaveBeenCalledWith(1, board.folderId);
    expect(screen.getByRole('heading', { name: '공유 게시판' })).not.toBeNull();
    expect(screen.queryByRole('button', { name: '폴더 삭제' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '미리보기' }));
    expect(api.openPreview).toHaveBeenCalledWith(file.fileId);
  });

  it('uploads into the same board folder using the existing authenticated file flow', async () => {
    render(<LabMeetingPage />);
    const entry = screen.getByRole('button', { name: '공유 게시판' });
    await waitFor(() => expect((entry as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(entry);
    await screen.findByText(file.fileName);
    const upload = new File(['%PDF-1.4\n%%EOF'], '새 공유 자료.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('파일 업로드', { selector: 'input' }), { target: { files: [upload] } });
    await waitFor(() => expect(api.upload).toHaveBeenCalledWith(board.folderId, upload));
  });

  it('does not guess the shared board from an ordinary folder display name', async () => {
    api.folders.mockResolvedValue({ items: [{ ...regular, name: 'Proposals' }], page: 1, size: 100, total: 1 });
    render(<LabMeetingPage />);
    await screen.findAllByRole('button', { name: 'Proposals' });
    expect((screen.getByRole('button', { name: '공유 게시판' }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.files).not.toHaveBeenCalled();
  });
});
