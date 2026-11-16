/* Snapshot public page media only. Never fetch authenticated files or rewrite CMS documents. */
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'public/images/thumbnails');
const cache = path.join(os.tmpdir(), 'pfm-public-image-sources');
const sources = new Set();
const skipped = [];
const resources = ['notices', 'gallery', 'publications', 'projects', 'members', 'alumni', 'popups'];
const failures = [];
const checkpoint = path.join(cache, 'checkpoint.json');

async function fetchPublic(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

/** Gather only public CMS asset references and same-repository images, never arbitrary remote hosts. */
function collectReferences(value, origin, key = '') {
  if (key.endsWith('asset_id') || key.endsWith('asset_ids')) {
    const ids = Array.isArray(value) ? value : String(value ?? '').split(/[,\s]+/);
    for (const id of ids) if (/^\d+$/.test(String(id)) && Number(id) > 0) sources.add(`${origin}/api/v1/cms/assets/${id}/content`);
  }
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\/api\/v1\/cms\/assets\/\d+\/content/g)) sources.add(origin + match[0]);
    for (const match of value.matchAll(/\/images\/[\w./-]+\.(?:png|jpe?g|webp|gif|avif)/gi)) sources.add(match[0]);
  } else if (Array.isArray(value)) {
    for (const item of value) collectReferences(item, origin);
  } else if (value && typeof value === 'object') {
    for (const [field, child] of Object.entries(value)) collectReferences(child, origin, field);
  }
}

async function collectCms(origin) {
  const pages = await (await fetchPublic(`${origin}/api/v1/cms/pages`)).json();
  collectReferences(pages.items, origin);
  for (const resource of resources) {
    for (let page = 1; ; page += 1) {
      const result = await (await fetchPublic(`${origin}/api/v1/cms/${resource}?page=${page}&size=100`)).json();
      collectReferences(result.items, origin);
      if (page * result.size >= result.total || !result.items.length) break;
    }
  }
}

async function collectLocalReferences(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, item.name);
    if (item.isDirectory()) await collectLocalReferences(filename);
    else if (/\.(?:tsx?|css)$/.test(item.name)) collectReferences(await readFile(filename, 'utf8'), '');
  }
}

async function generate(sourceUrl) {
  let original;
  if (sourceUrl.startsWith('/images/')) {
    const filename = path.resolve(root, 'public', '.' + sourceUrl);
    if (!filename.startsWith(path.join(root, 'public') + path.sep)) throw new Error('Image path escapes public');
    try { original = await readFile(filename); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      skipped.push({ sourceUrl, reason: 'missing local source' }); return null;
    }
  } else {
    const response = await fetchPublic(sourceUrl);
    if (!response.headers.get('content-type')?.startsWith('image/')) {
      await response.body?.cancel();
      skipped.push({ sourceUrl, reason: 'not an image' }); return null;
    }
    original = Buffer.from(await response.arrayBuffer());
  }
  const sourceSha256 = createHash('sha256').update(original).digest('hex');
  const metadata = await sharp(original).metadata();
  if (metadata.format === 'svg' || (metadata.pages ?? 1) > 1) {
    skipped.push({ sourceUrl, reason: 'vector or animated image preserved' }); return null;
  }
  await writeFile(path.join(cache, sourceSha256), original);
  const orientedWidth = metadata.autoOrient?.width ?? metadata.width;
  const variants = [];
  for (const width of [...new Set([160, 320, 640, 1280, 1920].map(size => Math.min(size, orientedWidth)))]) {
    const { data, info } = await sharp(original).rotate().resize({ width, withoutEnlargement: true })
      .webp({ quality: 82, effort: 4 }).toBuffer({ resolveWithObject: true });
    // Small sources can already be smaller than a WebP conversion at native resolution.
    if (data.length >= original.length) continue;
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 20);
    const filename = `${hash}-${info.width}.webp`;
    await writeFile(path.join(output, filename), data);
    variants.push({ src: `/images/thumbnails/${filename}`, width: info.width, height: info.height, bytes: data.length });
  }
  if (!variants.length) { skipped.push({ sourceUrl, reason: 'original already smaller' }); return null; }
  // Native-size original remains a candidate when conversion would increase its byte size.
  if (variants.at(-1).width < orientedWidth && orientedWidth <= 1920) {
    variants.push({ src: sourceUrl, width: orientedWidth, height: metadata.autoOrient?.height ?? metadata.height, bytes: original.length });
  }
  return { sourceUrl, sourceSha256, sourceBytes: original.length, sourceWidth: metadata.width,
    sourceHeight: metadata.height, variants };
}

async function main() {
  const resume = process.argv.includes('--resume');
  const origins = process.argv.slice(2).filter(value => value !== '--resume').map(value => new URL(value).origin);
  if (!origins.length) throw new Error('Pass public CMS API origins.');
  await mkdir(output, { recursive: true });
  await mkdir(cache, { recursive: true });
  for (const origin of origins) await collectCms(origin);
  await collectLocalReferences(path.join(root, 'components'));
  await collectLocalReferences(path.join(root, 'app'));
  const urls = [...sources].filter(url => url.startsWith('https://') || url.startsWith('/images/')).sort();
  const entries = [];
  const previous = resume ? JSON.parse(await readFile(checkpoint, 'utf8').catch(() => '[]')) : [];
  const previousBySource = new Map(previous.map(item => [item.sourceUrl, item]));
  let done = 0;
  // Bound image decoding and server traffic to three sources at a time.
  for (let i = 0; i < urls.length; i += 3) {
    const batch = await Promise.all(urls.slice(i, i + 3).map(async source => {
      if (previousBySource.has(source)) return previousBySource.get(source);
      try { return await generate(source); } catch (error) {
        failures.push({ sourceUrl: source, reason: error.message });
        console.error(`Failed ${source}: ${error.message}`); return null;
      }
    }));
    entries.push(...batch.filter(Boolean)); done += batch.length;
    await writeFile(checkpoint, JSON.stringify(entries, null, 2) + '\n');
    console.log(`${done}/${urls.length} sources; ${entries.length} optimized`);
  }
  await writeFile(path.join(root, 'lib/publicImageThumbnails.json'), JSON.stringify(entries, null, 2) + '\n');
  await writeFile(path.join(cache, 'skipped.json'), JSON.stringify(skipped, null, 2) + '\n');
  console.log(JSON.stringify({ sources: urls.length, optimized: entries.length, skipped, failures, cache }, null, 2));
  if (failures.length) process.exitCode = 1;
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
