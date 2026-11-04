import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useChatImage } from '@/components/simulation/sessions/useChatImage';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { notifyChatImagesDeleted } from '@/lib/chatImageEvents';
import type { ChatImage } from '@/lib/api/chatImages';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), validate: vi.fn() }));
vi.mock('@/lib/api/chatImages', () => ({ fetchChatImage: mocks.fetch, revalidateChatImage: mocks.validate }));
vi.mock('@/lib/chatImageStorage', () => ({
  getChatImageStorageScope: () => null, readStoredChatImage: async () => null,
  writeStoredChatImage: async () => undefined, deleteStoredChatImages: async () => undefined,
  resetChatImageStorage: () => undefined,
}));

const image: ChatImage = { assetId: 'graph', contentUrl: '/image', mimeType: 'image/png',
  byteSize: 3, width: 1000, height: 430, altText: 'Equilibrium fractions' };
let observe: IntersectionObserverCallback;
let complete: (blob: Blob) => void;
let fail: (error: Error) => void;
let requestSignal: AbortSignal;

function Surface({ expanded = false, metadata = image }: { expanded?: boolean; metadata?: ChatImage }) {
  const resource = useChatImage('chat', metadata, expanded);
  return <figure ref={resource.elementRef}>
    <output>{resource.status}</output>
    {/* The hook exposes an authenticated original Blob, not an optimizable public image. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {resource.objectUrl && <img alt="Graph" src={resource.objectUrl} />}
    <button onClick={resource.retry}>Retry</button>
  </figure>;
}

async function intersect(isIntersecting: boolean) {
  await act(async () => observe([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver));
}

beforeEach(() => {
  mocks.fetch.mockReset().mockImplementation((_image: ChatImage, signal: AbortSignal) => {
    requestSignal = signal;
    return new Promise<Blob>((resolve, reject) => { complete = resolve; fail = reject; });
  });
  mocks.validate.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { observe = callback; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal('URL', Object.assign(URL, {
    createObjectURL: vi.fn(() => 'blob:original'), revokeObjectURL: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  notifyAuthSessionChanged();
  vi.unstubAllGlobals();
});

describe('chat image download lifecycle', () => {
  it('finishes one download across transient viewport exits during a new reply', async () => {
    render(<Surface />);
    expect(mocks.fetch).not.toHaveBeenCalled();
    await intersect(true);
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    await intersect(false);
    expect(requestSignal.aborted).toBe(false);
    expect(screen.getByText('loading')).toBeTruthy();
    await intersect(true);
    await act(async () => complete(new Blob(['png'], { type: 'image/png' })));
    expect(screen.getByRole('img').getAttribute('src')).toBe('blob:original');
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('releases a finished offscreen image and reuses the cached bytes on return', async () => {
    render(<Surface />);
    await intersect(true);
    await intersect(false);
    await act(async () => complete(new Blob(['png'], { type: 'image/png' })));
    expect(screen.getByText('idle')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    await intersect(true);
    await waitFor(() => expect(screen.getByRole('img')).toBeTruthy());
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('still cancels an unfinished download when its component unmounts', async () => {
    const view = render(<Surface />);
    await intersect(true);
    view.unmount();
    expect(requestSignal.aborted).toBe(true);
    await act(async () => complete(new Blob(['png'], { type: 'image/png' })));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it.each(['logout', 'delete'])('never displays late bytes after %s during a viewport exit', async action => {
    render(<Surface />);
    await intersect(true);
    await intersect(false);
    act(() => action === 'logout' ? notifyAuthSessionChanged() : notifyChatImagesDeleted('chat'));
    expect(requestSignal.aborted).toBe(true);
    await act(async () => complete(new Blob(['png'], { type: 'image/png' })));
    await intersect(true);
    expect(screen.getByText('error')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('does not restart a visible download when expansion or equivalent metadata changes', async () => {
    const view = render(<Surface />);
    await intersect(true);
    const initialSignal = requestSignal;
    view.rerender(<Surface expanded metadata={{ ...image }} />);
    expect(initialSignal.aborted).toBe(false);
    await act(async () => complete(new Blob(['png'], { type: 'image/png' })));
    expect(screen.getByRole('img')).toBeTruthy();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('shows a real failure and accepts an explicit retry without reloading the page', async () => {
    render(<Surface />);
    await intersect(true);
    await act(async () => fail(new Error('Unavailable')));
    expect(screen.getByText('error')).toBeTruthy();
    act(() => screen.getByRole('button', { name: 'Retry' }).click());
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    await act(async () => complete(new Blob(['png'], { type: 'image/png' })));
    expect(screen.getByRole('img')).toBeTruthy();
  });
});
