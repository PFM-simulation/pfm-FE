import { ApiError, authFetch, getPfmApiBaseUrl } from '../apiClient';

export interface ChatImage {
  assetId: string;
  contentUrl: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  byteSize: number;
  width: number;
  height: number;
  altText: string | null;
}

const ASSET_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CHAT_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function imageContentPath(assetId: string): string {
  if (!ASSET_ID_PATTERN.test(assetId)) throw new Error('Invalid chat image asset ID.');
  return `/api/v1/chat-images/${assetId}/content`;
}

/** HTTP and WebSocket snapshots share the same optional, original-image contract. */
export function parseChatImages(value: unknown, field: string): ChatImage[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 4) throw new Error(`${field} must be an image array.`);

  const images = value.map((raw, index): ChatImage => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${field}[${index}] is invalid.`);
    const image = raw as Record<string, unknown>;
    const { assetId, contentUrl, mimeType, byteSize, width, height, altText } = image;
    if (typeof assetId !== 'string' || contentUrl !== imageContentPath(assetId)) {
      throw new Error(`${field}[${index}] has an invalid content path.`);
    }
    if (typeof mimeType !== 'string' || !IMAGE_MIME_TYPES.has(mimeType)) {
      throw new Error(`${field}[${index}] has an unsupported image type.`);
    }
    for (const [name, number, maximum] of [
      ['byteSize', byteSize, CHAT_IMAGE_MAX_BYTES], ['width', width, 32_000_000], ['height', height, 32_000_000],
    ] as const) {
      if (typeof number !== 'number' || !Number.isSafeInteger(number) || number <= 0 || number > maximum) {
        throw new Error(`${field}[${index}].${name} is invalid.`);
      }
    }
    if ((width as number) * (height as number) > 32_000_000) throw new Error(`${field}[${index}] has too many pixels.`);
    if (altText != null && (typeof altText !== 'string' || altText.length > 1000)) {
      throw new Error(`${field}[${index}].altText is invalid.`);
    }
    return { assetId, contentUrl, mimeType: mimeType as ChatImage['mimeType'],
      byteSize: byteSize as number, width: width as number, height: height as number,
      altText: (altText ?? null) as string | null };
  });
  if (new Set(images.map(image => image.assetId)).size !== images.length) {
    throw new Error(`${field} contains duplicate image IDs.`);
  }
  if (images.reduce((total, image) => total + image.byteSize, 0) > 40 * 1024 * 1024) {
    throw new Error(`${field} exceeds the message image byte limit.`);
  }
  return images;
}

/** Only the configured API origin can receive bearer credentials; never follow an image URL or redirect. */
function originalImageUrl(assetId: string): string {
  const path = imageContentPath(assetId);
  const configured = getPfmApiBaseUrl();
  if (!configured) return path;
  const base = new URL(configured);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('Invalid PFM API origin.');
  }
  return `${base.origin}${path}`;
}

/** Download one bounded original with the existing auth refresh flow and a deadline covering the body. */
export async function fetchChatImage(image: ChatImage, signal: AbortSignal): Promise<Blob> {
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  if (signal.aborted) abort();
  else signal.addEventListener('abort', abort, { once: true });
  const deadline = setTimeout(() => controller.abort(new DOMException('Image download timed out', 'TimeoutError')), 45_000);
  try {
    const response = await authFetch(originalImageUrl(image.assetId), {
      signal: controller.signal, timeoutMs: 30_000, cache: 'no-store', credentials: 'omit',
      redirect: 'error', headers: { Accept: image.mimeType },
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new ApiError(response.status, { error: { code: 'CHAT_IMAGE_UNAVAILABLE', message: 'Chat image is unavailable.' } });
    }
    const mimeType = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    const length = response.headers.get('Content-Length');
    if (mimeType !== image.mimeType || (length !== null && Number(length) !== image.byteSize) || !response.body) {
      await response.body?.cancel();
      throw new Error('Chat image response does not match its metadata.');
    }
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    let byteSize = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        byteSize += value.byteLength;
        if (byteSize > image.byteSize || byteSize > CHAT_IMAGE_MAX_BYTES) throw new Error('Chat image exceeds its byte limit.');
        chunks.push(value);
      }
      if (controller.signal.aborted) throw controller.signal.reason;
      if (byteSize !== image.byteSize) throw new Error('Chat image download is incomplete.');
      return new Blob(chunks, { type: image.mimeType });
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  } finally {
    clearTimeout(deadline);
    signal.removeEventListener('abort', abort);
  }
}

/** Recheck access to an already downloaded original without transferring its bytes again. */
export async function revalidateChatImage(image: ChatImage, signal: AbortSignal): Promise<void> {
  const response = await authFetch(originalImageUrl(image.assetId), {
    method: 'HEAD', signal, timeoutMs: 15_000, cache: 'no-store', credentials: 'omit',
    redirect: 'error', headers: { Accept: image.mimeType },
  });
  await response.body?.cancel();
  if (!response.ok) {
    throw new ApiError(response.status, { error: { code: 'CHAT_IMAGE_UNAVAILABLE', message: 'Chat image is unavailable.' } });
  }
  if (response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== image.mimeType
    || Number(response.headers.get('Content-Length')) !== image.byteSize) {
    throw new Error('Chat image response does not match its metadata.');
  }
}

export function chatImageFilename(image: ChatImage): string {
  const extension = image.mimeType === 'image/jpeg' ? 'jpg' : image.mimeType.split('/')[1];
  return `${image.assetId}.${extension}`;
}
