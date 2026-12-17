import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { parseChatImages, fetchChatImage, revalidateChatImage, type ChatImage } from '@/lib/api/chatImages';
import { sendChatSessionMessage, getChatSessionMessages } from '@/lib/api/chatSessions';
import { parseChatSessionEvent } from '@/lib/api/resourceEvents';
import { mapApiChatMessages, reconcilePostedChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';
import { ChatOriginalImage } from '@/components/simulation/sessions/ChatOriginalImage';

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn(), authFetch: vi.fn() }));
vi.mock('@/lib/apiClient', async importOriginal => ({ ...await importOriginal<object>(), ...mocks }));
vi.mock('@/components/simulation/sessions/useChatImage', () => ({ useChatImage: () => ({
  elementRef: { current: null }, status: 'ready', objectUrl: 'blob:authenticated-original', retry: vi.fn(),
}) }));
const image: ChatImage = {
  assetId: 'ed92d8b0-8bed-4718-95fd-50c1a5012e1f',
  contentUrl: '/api/v1/chat-images/ed92d8b0-8bed-4718-95fd-50c1a5012e1f/content',
  mimeType: 'image/png', byteSize: 3, width: 800, height: 600, altText: 'Phase diagram',
};
const user = { messageId: 'user', role: 'user' as const, content: 'Plot', status: 'completed' as const, createdAt: '2026-09-16T00:00:00Z', images: [] };
const assistant = { ...user, messageId: 'assistant', role: 'assistant' as const, content: '', images: [image] };
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe('backend chat image contract', () => {
  it('preserves image-only POST, history and WebSocket responses as completed replies', async () => {
    mocks.apiRequest.mockResolvedValueOnce({ userMessage: user, assistantMessage: assistant, simulationDraft: null });
    const posted = await sendChatSessionMessage('session', { content: 'Plot' });
    const messages = reconcilePostedChatMessages([], 'client', posted.userMessage, posted.assistantMessage);
    expect(messages[0].assistantResponseMissing).toBe(false);
    expect(messages[1].images).toEqual([image]);
    mocks.apiRequest.mockResolvedValueOnce({ items: [user, assistant] });
    expect((await getChatSessionMessages('session')).items[1].images).toEqual([image]);
    const event = parseChatSessionEvent({ type: 'updated', channel: 'messages', resourceId: 'session', sequence: 1,
      occurredAt: user.createdAt, data: { items: [user, assistant] } }, 'session');
    expect(event.data).toEqual({ items: [user, assistant] });
    expect(mapApiChatMessages([user, assistant])[0].assistantResponseMissing).toBe(false);
  });
  it('normalizes legacy text responses and accepts empty alt text', () => {
    expect(parseChatImages(undefined, 'images')).toEqual([]);
    expect(parseChatImages([{ ...image, altText: '' }], 'images')?.[0].altText).toBe('');
  });
  it.each([{ mimeType: 'image/jpeg' }, { byteSize: 180001 }, { width: 1601 }, { height: 1201 },
    { altText: null }, { contentUrl: 'https://untrusted.invalid/image.png' }])('rejects invalid metadata %j', patch => {
    expect(() => parseChatImages([{ ...image, ...patch }], 'images')).toThrow();
  });
  it('uses the same-origin API proxy for both the download and access recheck', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.cmsl-kookmin.com');
    const headers = { 'Content-Type': 'image/png', 'Content-Length': '3' };
    mocks.authFetch.mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { headers }));
    mocks.authFetch.mockResolvedValueOnce(new Response(null, { headers }));
    const signal = new AbortController().signal;
    await fetchChatImage(image, signal);
    await revalidateChatImage(image, signal);
    const options = { cache: 'no-store', credentials: 'omit', redirect: 'error' };
    expect(mocks.authFetch.mock.calls.slice(-2)).toEqual([
      [image.contentUrl, expect.objectContaining(options)],
      [image.contentUrl, expect.objectContaining({ ...options, method: 'HEAD' })],
    ]);
  });

  it('accepts a proxied HEAD without Content-Length for an already verified image', async () => {
    mocks.authFetch.mockResolvedValueOnce(new Response(null, { headers: { 'Content-Type': image.mimeType } }));
    await expect(revalidateChatImage(image, new AbortController().signal)).resolves.toBeUndefined();
  });
  it.each(['0', '4', 'invalid'])('rejects a mismatching cached image length %s', async length => {
    mocks.authFetch.mockResolvedValueOnce(new Response(null, {
      headers: { 'Content-Type': image.mimeType, 'Content-Length': length },
    }));
    await expect(revalidateChatImage(image, new AbortController().signal)).rejects.toThrow('metadata');
  });
  it('rejects loss of access on HEAD even without length metadata', async () => {
    mocks.authFetch.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(revalidateChatImage(image, new AbortController().signal)).rejects.toThrow();
  });
  it('downloads the original through authenticated transport without caching', async () => {
    mocks.authFetch.mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), {
      headers: { 'Content-Type': 'image/png', 'Content-Length': '3' },
    }));
    const blob = await fetchChatImage(image, new AbortController().signal);
    expect(blob.size).toBe(3);
    expect(blob.type).toBe('image/png');
    expect(mocks.authFetch).toHaveBeenCalledWith(expect.stringContaining(image.contentUrl), expect.objectContaining({ cache: 'no-store', redirect: 'error' }));
  });
  it.each([401, 403, 404, 503])('rejects inaccessible images (%i) without displaying bytes', async status => {
    mocks.authFetch.mockResolvedValueOnce(new Response(null, { status }));
    await expect(fetchChatImage(image, new AbortController().signal)).rejects.toThrow();
  });
  it('rejects truncated originals', async () => {
    mocks.authFetch.mockResolvedValueOnce(new Response(new Uint8Array([1, 2]), {
      headers: { 'Content-Type': 'image/png' },
    }));
    await expect(fetchChatImage(image, new AbortController().signal)).rejects.toThrow('incomplete');
  });
  it('renders the authenticated Blob with responsive dimensions and alternate text', () => {
    render(<ChatOriginalImage sessionId="session" image={image} />);
    const rendered = screen.getByRole('img', { name: image.altText });
    expect(rendered.getAttribute('src')).toBe('blob:authenticated-original');
    expect(rendered.className).toContain('max-w-full');
    expect(rendered.getAttribute('width')).toBe('800');
  });
});
