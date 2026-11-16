/* Offline derivatives of public CMS paper images; never changes CMS records or originals. */
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'public/images/home-papers');

async function readPublic(url, json = false) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return json ? response.json() : Buffer.from(await response.arrayBuffer());
}

async function collectSources(origin) {
  const sources = new Map();
  let page = 1;
  while (true) {
    const result = await readPublic(`${origin}/api/v1/cms/popups?page=${page}&size=100`, true);
    for (const item of result.items) {
      if (item.data.is_active === true || item.data.is_active === 1) sources.set(item.data.image_asset_id, 'popup');
    }
    if (page * result.size >= result.total || !result.items.length) break;
    page += 1;
  }
  const home = await readPublic(`${origin}/api/v1/cms/pages/home`, true);
  for (const item of home.content.research_highlights ?? []) sources.set(item.image_asset_id, 'highlight');
  return [...sources].filter(([id]) => Number.isSafeInteger(Number(id)) && Number(id) > 0)
    .map(([id, kind]) => ({ url: `${origin}/api/v1/cms/assets/${id}/content`, kind }));
}

async function main() {
  const origins = process.argv.slice(2).map(value => new URL(value).origin);
  if (!origins.length) throw new Error('Pass the public CMS API origins to snapshot.');
  await mkdir(output, { recursive: true });
  const entries = [];
  for (const origin of origins) {
    for (const source of await collectSources(origin)) {
      const original = await readPublic(source.url);
      const sha256 = createHash('sha256').update(original).digest('hex');
      const metadata = await sharp(original).metadata();
      const variants = [];
      const widths = source.kind === 'popup' ? [160, 320, 640] : [320, 640, 960];
      for (const width of [...new Set(widths.map(value => Math.min(value, metadata.width)))]) {
        const filename = `${sha256.slice(0, 16)}-${width}.webp`;
        const { data, info } = await sharp(original).rotate().resize({ width, withoutEnlargement: true })
          .webp({ quality: 82, effort: 6 }).toBuffer({ resolveWithObject: true });
        await writeFile(path.join(output, filename), data);
        variants.push({ src: `/images/home-papers/${filename}`, width: info.width, height: info.height, bytes: data.length });
      }
      entries.push({ sourceUrl: source.url, sourceSha256: sha256, sourceBytes: original.length,
        sourceWidth: metadata.width, sourceHeight: metadata.height, variants });
      console.log(`${source.url}: ${original.length} -> ${variants.map(v => `${v.width}px/${v.bytes}B`).join(', ')}`);
    }
  }
  await writeFile(path.join(root, 'lib/homePaperThumbnails.json'), JSON.stringify(entries, null, 2) + '\n');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
