import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(), validate: vi.fn(), read: vi.fn(), write: vi.fn(), remove: vi.fn(), reset: vi.fn(),
}));
vi.mock('@/lib/api/chatImages', () => ({ fetchChatImage: mocks.fetch, revalidateChatImage: mocks.validate }));
vi.mock('@/lib/chatImageStorage', () => ({
  getChatImageStorageScope: () => ({ databaseName: 'session' }),
  readStoredChatImage: mocks.read, writeStoredChatImage: mocks.write,
  deleteStoredChatImages: mocks.remove, resetChatImageStorage: mocks.reset,
}));
const image = { assetId: 'asset', byteSize: 3, mimeType: 'image/png' as const,
  contentUrl: '/image', width: 1, height: 1, altText: '' };

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  mocks.read.mockReset().mockResolvedValue(null);
  mocks.fetch.mockReset().mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  mocks.validate.mockReset().mockResolvedValue(undefined);
  mocks.write.mockReset().mockResolvedValue(undefined);
  mocks.remove.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:image'), revokeObjectURL: vi.fn() }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('chat image session cache', () => {
  it('retains an unused original beyond two minutes without downloading it again', async () => {
    const { acquireChatImage } = await import('@/lib/chatImageCache');
    const first = acquireChatImage('chat', image, 0, vi.fn());
    await first.originalUrl;
    first.release();
    await vi.advanceTimersByTimeAsync(600_000);
    const second = acquireChatImage('chat', image, 0, vi.fn());
    await second.originalUrl;
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.validate).toHaveBeenCalledTimes(1);
    second.release();
  });
  it('restores a stored original after module reload and checks access without GET', async () => {
    const firstModule = await import('@/lib/chatImageCache');
    const first = firstModule.acquireChatImage('chat', image, 0, vi.fn());
    await first.originalUrl;
    first.release();
    const stored = mocks.write.mock.calls[0][3];
    vi.resetModules();
    mocks.read.mockResolvedValue(stored);
    const secondModule = await import('@/lib/chatImageCache');
    const second = secondModule.acquireChatImage('chat', image, 0, vi.fn());
    await second.originalUrl;
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.validate).toHaveBeenCalledTimes(1);
    second.release();
  });
  it('removes persisted bytes when restored-image access is denied', async () => {
    mocks.read.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    mocks.validate.mockRejectedValue(new Error('Denied'));
    const { acquireChatImage } = await import('@/lib/chatImageCache');
    await expect(acquireChatImage('chat', image, 0, vi.fn()).originalUrl).rejects.toThrow('Denied');
    expect(mocks.remove).toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it('invalidates displayed and persisted resources at logout', async () => {
    const { acquireChatImage } = await import('@/lib/chatImageCache');
    const { notifyAuthSessionChanged } = await import('@/lib/authSessionEvents');
    const invalidate = vi.fn();
    const lease = acquireChatImage('chat', image, 0, invalidate);
    await lease.originalUrl;
    notifyAuthSessionChanged();
    expect(lease.isValid()).toBe(false);
    expect(invalidate).toHaveBeenCalled();
    expect(mocks.reset).toHaveBeenCalled();
  });
  it('removes a deleted conversation from both cache layers', async () => {
    const { acquireChatImage } = await import('@/lib/chatImageCache');
    const { notifyChatImagesDeleted } = await import('@/lib/chatImageEvents');
    const lease = acquireChatImage('chat', image, 0, vi.fn());
    await lease.originalUrl;
    notifyChatImagesDeleted('chat');
    expect(lease.isValid()).toBe(false);
    expect(mocks.remove).toHaveBeenCalledWith({ databaseName: 'session' }, 'chat');
  });
  it('does not display a late download after logout and passes an aborted signal to storage', async () => {
    let complete: (blob: Blob) => void;
    mocks.fetch.mockImplementation(() => new Promise<Blob>(resolve => { complete = resolve; }));
    const { acquireChatImage } = await import('@/lib/chatImageCache');
    const { notifyAuthSessionChanged } = await import('@/lib/authSessionEvents');
    const lease = acquireChatImage('chat', image, 0, vi.fn());
    const rejected = expect(lease.originalUrl).rejects.toThrow('Image access ended');
    await Promise.resolve();
    notifyAuthSessionChanged();
    complete(new Blob(['png'], { type: 'image/png' }));
    await rejected;
    expect(mocks.write.mock.calls[0][4].aborted).toBe(true);
    expect(lease.isValid()).toBe(false);
  });
});
