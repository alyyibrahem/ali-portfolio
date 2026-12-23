import { json, isAuthed, MAX_UPLOAD, newToken } from '../../_lib/core.js';

/* Images go up in one request. Videos can be far larger than a KV value (25 MiB),
   so the dashboard slices them into chunks and posts them one by one; the last
   chunk writes a small manifest that the GET handler stitches back together. */
const CHUNK_MAX = 18 * 1024 * 1024;
const MAX_VIDEO = 200 * 1024 * 1024;
const MAX_CHUNKS = 64;

const IMAGE_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};
const VIDEO_EXT = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
};

const NAME_TYPE = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', qt: 'video/mp4',
  webm: 'video/webm', '3gp': 'video/3gpp', mkv: 'video/webm',
};

function extOf(name) {
  const m = /\.([a-z0-9]{2,5})$/i.exec(String(name || ''));
  return m ? m[1].toLowerCase() : '';
}

/* Phones (Samsung gallery, Files app, cloud providers) often hand over an empty
   or non-standard mime type, so never trust it alone: fall back to the file
   name and then to the first bytes of the file itself. */
function sniff(buf) {
  const b = new Uint8Array(buf.slice(0, 16));
  if (b.length >= 12 && String.fromCharCode(b[4], b[5], b[6], b[7]) === 'ftyp') {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]).toLowerCase();
    if (brand.indexOf('qt') === 0) return 'video/mp4';
    return 'video/mp4';
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b.length >= 12 && String.fromCharCode(b[0], b[1], b[2], b[3]) === 'RIFF' &&
      String.fromCharCode(b[8], b[9], b[10], b[11]) === 'WEBP') return 'image/webp';
  return '';
}

function resolveType(declared, name, buf) {
  let d = String(declared || '').toLowerCase().split(';')[0].trim();
  if (d === 'video/quicktime' || d === 'video/x-m4v' || d === 'video/m4v') d = 'video/mp4';
  if (d === 'video/x-matroska') d = 'video/webm';
  if (IMAGE_EXT[d] || VIDEO_EXT[d]) return d;
  const byName = NAME_TYPE[extOf(name)];
  if (byName) return byName;
  return sniff(buf);
}

export async function onRequestPost(context) {
  if (!(await isAuthed(context))) return json({ error: 'unauthorized' }, 401);

  const url = new URL(context.request.url);
  if (url.searchParams.get('chunk') === '1') return chunk(context, url);

  let form;
  try { form = await context.request.formData(); } catch { return json({ error: 'invalid form' }, 400); }
  const file = form.get('file');
  if (!file || typeof file === 'string') return json({ error: 'no file' }, 400);
  if (file.size > MAX_UPLOAD) return json({ error: 'too large', max: MAX_UPLOAD }, 413);
  if (!file.size) return json({ error: 'empty file' }, 400);

  const buf = await file.arrayBuffer();
  const type = resolveType(file.type, file.name, buf);
  const ext = IMAGE_EXT[type] || VIDEO_EXT[type];
  if (!ext) return json({ error: 'unsupported type', type: file.type || '', name: file.name || '' }, 415);

  const key = 'm-' + Date.now().toString(36) + '-' + newToken(6) + '.' + ext;
  await context.env.PORTFOLIO.put(key, buf, {
    metadata: { type, name: file.name || '', size: file.size },
  });

  return json({ ok: true, key, url: '/api/media/' + key, type, size: file.size });
}

async function chunk(context, url) {
  const id = url.searchParams.get('id') || '';
  const i = parseInt(url.searchParams.get('i'), 10);
  const n = parseInt(url.searchParams.get('n'), 10);
  const cs = parseInt(url.searchParams.get('cs'), 10) || CHUNK_MAX;
  const size = parseInt(url.searchParams.get('size'), 10);
  const name = url.searchParams.get('name') || '';
  const declared = url.searchParams.get('type') || '';

  if (!/^[a-z0-9]{6,40}$/.test(id)) return json({ error: 'bad upload id' }, 400);
  if (!(n > 0) || n > MAX_CHUNKS || !(i >= 0) || i >= n) return json({ error: 'bad chunk index' }, 400);
  if (cs > CHUNK_MAX) return json({ error: 'chunk too large', max: CHUNK_MAX }, 413);
  if (!(size > 0) || size > MAX_VIDEO) return json({ error: 'too large', max: MAX_VIDEO }, 413);

  let buf;
  try { buf = await context.request.arrayBuffer(); } catch { return json({ error: 'bad chunk body' }, 400); }
  if (!buf.byteLength) return json({ error: 'empty chunk' }, 400);
  if (buf.byteLength > CHUNK_MAX) return json({ error: 'chunk too large', max: CHUNK_MAX }, 413);

  const type = resolveType(declared, name, buf);
  const ext = VIDEO_EXT[type];
  if (!ext) return json({ error: 'unsupported type', type: declared, name }, 415);

  await context.env.PORTFOLIO.put('c-' + id + '-' + i, buf, { metadata: { type } });

  if (i < n - 1) return json({ ok: true, part: i + 1, total: n });

  const key = 'm-' + Date.now().toString(36) + '-' + newToken(6) + '.' + ext;
  await context.env.PORTFOLIO.put(key, JSON.stringify({ chunks: n, size, chunkSize: cs }), {
    metadata: { type, name, size, chunks: n, chunkSize: cs, uploadId: id },
  });
  return json({ ok: true, key, url: '/api/media/' + key, type, size });
}
