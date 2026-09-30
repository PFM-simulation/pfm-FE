import { request as requestHttp } from 'node:http';
import { request as requestHttps } from 'node:https';
import { Readable } from 'node:stream';

/** Only the two binary visualization chunk contracts require an undecoded upstream body. */
export function isVisualizationChunkPath(pathname: string): boolean {
  return /^\/api\/v1\/results\/[^/]+\/(?:fields\/[^/]+\/timesteps\/[^/]+|derived-outputs\/dohyen\/[^/]+)\/content\/[1-9]\d*$/.test(pathname);
}

/**
 * Node Fetch decodes Content-Encoding automatically. Forward raw chunk bytes instead
 * so the API server's gzip reaches the browser without decompression/recompression.
 * The caller owns cancellation/deadlines; redirects are returned without following them.
 */
export function requestVisualizationChunk(
  url: string,
  options: { method: 'GET' | 'HEAD'; headers: Headers; signal: AbortSignal },
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      reject(new Error('Unsupported visualization transport protocol'));
      return;
    }
    const requestHeaders = new Headers(options.headers);
    // no-transform alone cannot prevent an intermediary decoding gzip for identity
    // requests. Negotiate the exact representation selected by the content query.
    requestHeaders.set('accept-encoding', target.searchParams.get('gzip') === 'true' ? 'gzip' : 'identity');

    const request = target.protocol === 'https:' ? requestHttps : requestHttp;
    const upstream = request(target, {
      method: options.method,
      headers: Object.fromEntries(requestHeaders.entries()),
      signal: options.signal,
    }, response => {
      const headers = new Headers();
      for (let index = 0; index < response.rawHeaders.length; index += 2) {
        headers.append(response.rawHeaders[index], response.rawHeaders[index + 1]);
      }
      const status = response.statusCode ?? 502;
      const hasBody = options.method !== 'HEAD' && ![204, 205, 304].includes(status);
      const body = hasBody ? Readable.toWeb(response) as ReadableStream<Uint8Array> : null;
      if (!hasBody) response.resume();
      resolve(new Response(body, { status, headers }));
    });
    upstream.on('error', reject);
    upstream.end();
  });
}
