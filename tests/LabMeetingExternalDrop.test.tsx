import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LabMeetingPage } from '@/components/pages/lab-meeting/LabMeetingPage';

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('@/lib/apiClient', () => ({ apiRequest }));
vi.mock('@/components/providers/AuthSessionProvider', () => ({
  useAuthSession: () => ({ user: { role: 'user' } }),
}));
vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({ language: 'en', t: (key: string) => key }),
}));

const folders = ['Source', 'Destination'].map((name) => ({
  name, folderId: name.toLowerCase(), parentFolderId: null, meetingDate: null, createdAt: '2026-11-23T00:00:00Z',
}));

function transfer(files: File[], isDirectory = false) {
  return {
    types: ['Files'], files, dropEffect: 'none',
    items: files.map(() => ({ kind: 'file', webkitGetAsEntry: () => ({ isDirectory }) })),
  };
}

function uploads() {
  return apiRequest.mock.calls.filter(([, options]) => options?.method === 'POST');
}

async function openFolder() {
  render(<LabMeetingPage />);
  await screen.findAllByRole('button', { name: 'Source' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Source' })[0]);
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith(expect.stringContaining('folder_id=source')));
  return screen.getByRole('region', { name: 'Source' });
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  apiRequest.mockImplementation(async (path: string, options?: { method: string }) => {
    if (options?.method === 'POST') return { fileId: 'uploaded' };
    return { items: path.includes('/folders') ? folders : [], page: 1, size: 100, total: path.includes('/folders') ? 2 : 0 };
  });
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Lab Meeting external file upload', () => {
  it('offers preview only for files with an available preview and downloads for every file', async () => {
    apiRequest.mockImplementation(async (path: string) => {
      if (path.includes('/folders')) return { items: folders, page: 1, size: 100, total: 2 };
      const items = [true, false].map((previewAvailable, index) => ({
        fileId: `file-${index}`, folderId: 'source', fileName: index ? 'archive.zip' : 'notes.hwpx',
        contentType: 'application/octet-stream', previewAvailable, sizeBytes: 100, createdAt: folders[0].createdAt,
      }));
      return { items, page: 1, size: 100, total: 2 };
    });
    await openFolder();
    await screen.findByText('archive.zip');
    expect(screen.getAllByRole('button', { name: 'labMeeting.openPreviewWindow' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'labMeeting.download' })).toHaveLength(2);
  });

  it.each(['notes.pdf', 'slides.PPTX', 'notes.hwp', 'notes.hwpx', 'archive.zip', 'README'])('uploads %s to the open folder and refreshes its list', async (name) => {
    const area = await openFolder();
    const file = new File(['content'], name);
    Object.defineProperty(file, 'size', { value: 100 * 1024 * 1024 + 1 });
    const dataTransfer = transfer([file]);
    fireEvent.dragEnter(area, { dataTransfer });
    expect(screen.getByRole('status').textContent).toContain('labMeeting.dropFileHere');
    fireEvent.dragOver(area, { dataTransfer });
    expect(dataTransfer.dropEffect).toBe('copy');
    fireEvent.drop(area, { dataTransfer });

    await waitFor(() => expect(uploads()).toHaveLength(1));
    expect(uploads()[0][1].body.get('folder_id')).toBe('source');
    expect(uploads()[0][1].body.get('file')).toBe(file);
    await waitFor(() => expect(apiRequest.mock.calls.filter(([path]) => path.includes('folder_id=source'))).toHaveLength(2));
    expect(screen.getByRole('status').textContent).toContain('labMeeting.externalDropHint');
  });

  it('keeps highlighting while crossing nested elements and clears it on exit', async () => {
    const area = await openFolder();
    const hint = screen.getByRole('status');
    const dataTransfer = transfer([new File(['pdf'], 'notes.pdf')]);
    fireEvent.dragEnter(area, { dataTransfer });
    fireEvent.dragEnter(hint, { dataTransfer });
    fireEvent.dragLeave(hint, { dataTransfer });
    expect(hint.textContent).toContain('labMeeting.dropFileHere');
    fireEvent.dragLeave(area, { dataTransfer });
    expect(hint.textContent).toContain('labMeeting.externalDropHint');
    expect(uploads()).toHaveLength(0);
  });

  it('rejects multiple files and folders without uploading a partial selection', async () => {
    const area = await openFolder();
    const file = new File(['pdf'], 'notes.pdf');
    fireEvent.drop(area, { dataTransfer: transfer([file, file]) });
    expect(screen.getByRole('alert').textContent).toBe('labMeeting.dropSingleFile');
    fireEvent.drop(area, { dataTransfer: transfer([file], true) });
    expect(screen.getByRole('alert').textContent).toBe('labMeeting.dropSingleFile');
    expect(uploads()).toHaveLength(0);
  });

  it('rejects empty files', async () => {
    const area = await openFolder();
    const file = new File([], 'notes.pdf');
    fireEvent.drop(area, { dataTransfer: transfer([file]) });
    await screen.findByRole('alert');
    expect(uploads()).toHaveLength(0);
  });

  it('shows server failure without automatic retry and permits a later explicit drop', async () => {
    const area = await openFolder();
    apiRequest.mockRejectedValueOnce(new Error('Upload failed'));
    const dataTransfer = transfer([new File(['pdf'], 'notes.pdf')]);
    fireEvent.drop(area, { dataTransfer });
    expect((await screen.findByRole('alert')).textContent).toContain('Upload failed');
    expect(uploads()).toHaveLength(1);
    await act(async () => {});
    fireEvent.drop(area, { dataTransfer });
    await waitFor(() => expect(uploads()).toHaveLength(2));
  });

  it('blocks duplicate drops and picker submissions while an upload is in flight', async () => {
    const area = await openFolder();
    let finish!: (value: unknown) => void;
    apiRequest.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const file = new File(['pdf'], 'notes.pdf');
    const dataTransfer = transfer([file]);
    fireEvent.drop(area, { dataTransfer });
    fireEvent.drop(area, { dataTransfer });
    fireEvent.change(screen.getByLabelText('labMeeting.upload'), { target: { files: [file] } });
    expect(uploads()).toHaveLength(1);
    await act(async () => { finish({ fileId: 'uploaded' }); });
  });

  it('keeps the destination visible if the user navigates while uploading to the source', async () => {
    const area = await openFolder();
    let finish!: (value: unknown) => void;
    apiRequest.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    fireEvent.drop(area, { dataTransfer: transfer([new File(['pdf'], 'notes.pdf')]) });
    fireEvent.click(screen.getByRole('button', { name: 'Destination' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith(expect.stringContaining('folder_id=destination')));
    await act(async () => { finish({ fileId: 'uploaded' }); });
    expect(screen.getByRole('region', { name: 'Destination' })).toBeTruthy();
    expect(apiRequest.mock.calls.filter(([path]) => path.includes('folder_id=source'))).toHaveLength(1);
    expect(uploads()[0][1].body.get('folder_id')).toBe('source');
  });

  it('prevents file navigation on a missed drop and ignores text drags', async () => {
    render(<LabMeetingPage />);
    const dataTransfer = transfer([new File(['pdf'], 'notes.pdf')]);
    expect(fireEvent.drop(window, { dataTransfer })).toBe(false);
    expect(dataTransfer.dropEffect).toBe('none');
    expect(fireEvent.drop(window, { dataTransfer: { types: ['text/plain'] } })).toBe(true);
    expect(uploads()).toHaveLength(0);
  });

  it('preserves mobile picker upload without a desktop drop target', async () => {
    vi.mocked(window.matchMedia).mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList);
    const area = await openFolder();
    const file = new File(['hwpx'], 'notes.hwpx');
    expect(screen.getByLabelText('labMeeting.upload').hasAttribute('accept')).toBe(false);
    expect(screen.queryByRole('status')).toBeNull();
    Object.defineProperty(file, 'size', { value: 100 * 1024 * 1024 + 1 });
    fireEvent.drop(area, { dataTransfer: transfer([file]) });
    expect(uploads()).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('labMeeting.upload'), { target: { files: [file] } });
    await waitFor(() => expect(uploads()).toHaveLength(1));
  });
});
