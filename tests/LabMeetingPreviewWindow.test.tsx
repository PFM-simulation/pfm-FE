import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LabMeetingPreviewPage } from '@/components/pages/lab-meeting/LabMeetingPreviewPage';
import { useLabMeetingPreview } from '@/components/pages/lab-meeting/useLabMeetingPreview';
import { ApiError } from '@/lib/apiClient';

const state = vi.hoisted(() => ({ userId: 'user-1', preview: vi.fn(), metadata: vi.fn(), download: vi.fn() }));
vi.mock('@/lib/api/labMeetings', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/api/labMeetings')>(),
  previewLabMeetingFile: state.preview, getLabMeetingFile: state.metadata, downloadLabMeetingFile: state.download,
}));
vi.mock('@/components/providers/AuthSessionProvider', () => ({ useAuthSession: () => ({ user: { userId: state.userId } }) }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/pages/lab-meeting/LabMeetingSlidePreview', () => ({
  LabMeetingSlidePreview: ({ pdfUrl, onError }: { pdfUrl: string; onError?: () => void }) =>
    <div data-testid="slide" data-url={pdfUrl}><button onClick={onError}>Fail rendering</button></div>,
}));

const pdf = { blob: new Blob(['%PDF'], { type: 'application/pdf' }), filename: 'meeting.pdf', contentType: 'application/pdf' };
const createObjectURL = vi.fn(() => 'blob:preview');
const revokeObjectURL = vi.fn();
const metadata = { fileId: 'file-1', fileName: 'meeting.hwpx', contentType: 'application/vnd.hancom.hwpx', previewAvailable: true };

beforeEach(() => {
  state.userId = 'user-1';
  state.preview.mockReset().mockResolvedValue(pdf);
  state.metadata.mockReset().mockResolvedValue(metadata);
  state.download.mockReset().mockResolvedValue({ ...pdf, filename: 'meeting.hwpx' });
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Independent Lab Meeting preview window', () => {
  it('loads by file identity and releases its private PDF when the page closes', async () => {
    const { result, unmount } = renderHook(() => useLabMeetingPreview('file-1'));
    await waitFor(() => expect(result.current.url).toBe('blob:preview'));
    expect(state.preview).toHaveBeenCalledWith(metadata);
    expect(result.current.filename).toBe('meeting.hwpx');
    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('discards a response arriving after the window closes', async () => {
    let resolve!: (value: typeof pdf) => void;
    state.preview.mockReturnValue(new Promise<typeof pdf>(done => { resolve = done; }));
    const { unmount } = renderHook(() => useLabMeetingPreview('file-1'));
    await waitFor(() => expect(state.preview).toHaveBeenCalledOnce());
    unmount();
    await act(async () => resolve(pdf));
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('clears an old account preview before loading for another account', async () => {
    const { result, rerender } = renderHook(() => useLabMeetingPreview('file-1'));
    await waitFor(() => expect(result.current.url).toBe('blob:preview'));
    state.userId = 'user-2';
    state.preview.mockReturnValue(new Promise(() => undefined));
    rerender();
    expect(result.current.url).toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('shows denied or deleted file errors without producing a blob', async () => {
    state.preview.mockRejectedValue(new ApiError(404, { error: { code: 'NOT_FOUND', message: 'File not found' } }));
    render(<LabMeetingPreviewPage fileId="missing-file" />);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('File not found'));
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'labMeeting.download' })).toBeNull();
  });

  it('downloads the original when metadata marks the file as unavailable', async () => {
    state.metadata.mockResolvedValue({ ...metadata, previewAvailable: false });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<LabMeetingPreviewPage fileId="file-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'labMeeting.download' }));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(state.preview).not.toHaveBeenCalled();
    expect(state.download).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'meeting.hwpx' }));
  });

  it('offers a download when an advertised preview becomes unavailable', async () => {
    state.preview.mockRejectedValue(new ApiError(503, { error: { code: 'PREVIEW_UNAVAILABLE', message: 'Unavailable' } }));
    render(<LabMeetingPreviewPage fileId="file-1" />);
    await screen.findByText('labMeeting.previewUnavailable');
    expect(screen.getByRole('button', { name: 'labMeeting.download' })).toBeTruthy();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('rejects non-PDF responses instead of rendering them', async () => {
    state.preview.mockResolvedValue({ ...pdf, contentType: 'text/html' });
    const { result } = renderHook(() => useLabMeetingPreview('file-1'));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.url).toBeNull();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('falls back to original download after PDF rendering fails', async () => {
    render(<LabMeetingPreviewPage fileId="file-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fail rendering' }));
    expect(screen.queryByTestId('slide')).toBeNull();
    expect(screen.getByRole('button', { name: 'labMeeting.download' })).toBeTruthy();
  });

  it('discards an original download response after account change', async () => {
    state.metadata.mockResolvedValue({ ...metadata, previewAvailable: false });
    let resolve!: (value: typeof pdf) => void;
    state.download.mockReturnValue(new Promise<typeof pdf>(done => { resolve = done; }));
    const { result, rerender } = renderHook(() => useLabMeetingPreview('file-1'));
    await waitFor(() => expect(result.current.unavailable).toBe(true));
    act(() => { void result.current.downloadOriginal(); });
    state.userId = 'user-2';
    rerender();
    await act(async () => resolve(pdf));
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('preserves the standalone presentation header and explicit fullscreen control', async () => {
    render(<LabMeetingPreviewPage fileId="file-1" />);
    await screen.findByTestId('slide');
    vi.useFakeTimers();
    const stage = screen.getByRole('region', { name: 'labMeeting.preview' });
    fireEvent.pointerDown(stage, { pointerType: 'touch' });
    const header = document.querySelector('[data-lab-preview-header]');
    expect(header?.className).toContain('translate-y-0');
    act(() => vi.advanceTimersByTime(2600));
    expect(header?.className).toContain('-translate-y-full');
    fireEvent.pointerDown(stage, { pointerType: 'touch' });
    expect(header?.className).toContain('translate-y-0');
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(stage, 'requestFullscreen', { value: requestFullscreen });
    fireEvent.click(screen.getByRole('button', { name: 'labMeeting.fullscreen' }));
    expect(requestFullscreen).toHaveBeenCalledOnce();
    const close = vi.spyOn(window, 'close').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'labMeeting.closePreview' }));
    expect(close).toHaveBeenCalledOnce();
  });
});
