import { defaultUrlTransform, type UrlTransform } from 'react-markdown';

const PNG_DATA_PREFIX = 'data:image/png;base64,';
const MAX_PNG_BASE64_LENGTH = 240_000;
const MAX_PNG_WIDTH = 1600;
const MAX_PNG_HEIGHT = 1200;

/** Bound inline chart decoding; scientific provenance is verified by Worker, not by this UI. */
function isBoundedPng(url: string): boolean {
  if (!url.startsWith(PNG_DATA_PREFIX)) return false;

  const payload = url.slice(PNG_DATA_PREFIX.length);
  if (!payload.length || payload.length > MAX_PNG_BASE64_LENGTH || payload.length % 4 !== 0) return false;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) return false;

  try {
    const decoded = atob(payload);
    const signature = '\x89PNG\r\n\x1a\n';
    if (decoded.length < 33 || !decoded.startsWith(signature)) return false;
    if (decoded.slice(8, 16) !== '\x00\x00\x00\x0dIHDR') return false;

    const bytes = Uint8Array.from(decoded.slice(16, 24), character => character.charCodeAt(0));
    const dimensions = new DataView(bytes.buffer);
    const width = dimensions.getUint32(0);
    const height = dimensions.getUint32(4);

    return width > 0 && width <= MAX_PNG_WIDTH && height > 0 && height <= MAX_PNG_HEIGHT;
  } catch {
    return false;
  }
}

/** Allow bounded PNG data only on images; links retain react-markdown's default scheme policy. */
export const transformChatMarkdownUrl: UrlTransform = (url, key, node) => {
  if (key === 'src' && node.tagName === 'img' && isBoundedPng(url)) return url;

  return defaultUrlTransform(url);
};
