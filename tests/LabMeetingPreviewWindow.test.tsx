import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LabMeetingPreviewPage } from '@/components/pages/lab-meeting/LabMeetingPreviewPage';
import { useLabMeetingPreview } from '@/components/pages/lab-meeting/useLabMeetingPreview';

const state = vi.hoisted(() => ({ userId: 'user-1', preview: vi.fn() }));
vi.mock('@/lib/api/labMeetings', () => ({ previewLabMeetingFile: state.preview }));
vi.mock('@/components/providers/AuthSessionProvider', () => ({ useAuthSession: () => ({ user: { userId: state.userId } }) }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/pages/lab-meeting/LabMeetingSlidePreview', () => ({
  LabMeetingSlidePreview: ({ pdfUrl }: { pdfUrl: string }) => <div data-testid="slide" data-url={pdfUrl} />,
}));

const pdf = { blob: new Blob(['%PDF'], { type: 'application/pdf' }), filename: 'meeting.pdf', contentType: 'application/pdf' };
const createObjectURL = vi.fn(() => 'blob:preview');
const revokeObjectURL = vi.fn();

beforeEach(() => {
  state.userId = 'user-1';
  state.preview.mockReset().mockResolvedValue(pdf);
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Independent Lab Meeting preview window', () => {
  it('loads by file identity and releases its private PDF when the page closes', async () => {
    const { result, unmount } = renderHook(() => useLabMeetingPreview('file-1'));
    await waitFor(() => expect(result.current.url).toBe('blob:preview'));
    expect(state.preview).toHaveBeenCalledWith({ fileId: 'file-1', fileName: 'slides.pdf' });
    expect(result.current.filename).toBe('meeting.pdf');
    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('discards a response arriving after the window closes', async () => {
    let resolve!: (value: typeof pdf) => void;
    state.preview.mockReturnValue(new Promise<typeof pdf>(done => { resolve = done; }));
    const { unmount } = renderHook(() => useLabMeetingPreview('file-1'));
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
    state.preview.mockRejectedValue(new Error('File not found'));
    render(<LabMeetingPreviewPage fileId="missing-file" />);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('File not found'));
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('rejects non-PDF responses instead of rendering them', async () => {
    state.preview.mockResolvedValue({ ...pdf, contentType: 'text/html' });
    const { result } = renderHook(() => useLabMeetingPreview('file-1'));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.url).toBeNull();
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
