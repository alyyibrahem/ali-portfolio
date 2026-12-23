import { json, isAuthed } from '../../_lib/core.js';

function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!m) return null;
  let start;
  let end;
  if (m[1] === '') {
    const n = parseInt(m[2], 10);
    if (!(n > 0)) return null;
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] === '' ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
  }
  if (!(start >= 0) || !(end >= start) || start >= size) return null;
  return { start, end };
}

async function metaOf(context, key) {
  const item = await context.env.PORTFOLIO.getWithMetadata(key, 'arrayBuffer');
  return item || null;
}

function headersFor(type, size, range) {
  const h = {
    'content-type': type,
    'accept-ranges': 'bytes',
    'content-length': String(range ? range.end - range.start + 1 : size),
    'cache-control': 'public, max-age=31536000, immutable',
  };
  if (range) h['content-range'] = 'bytes ' + range.start + '-' + range.end + '/' + size;
  return h;
}

/* Videos uploaded in chunks have no single KV value: stream the chunks that
   cover the requested byte range so the browser can play and seek. */
function chunkStream(context, meta, range) {
  const cs = meta.chunkSize;
  const start = range ? range.start : 0;
  const end = range ? range.end : meta.size - 1;
  const first = Math.floor(start / cs);
  const last = Math.floor(end / cs);
  let i = first;
  return new ReadableStream({
    async pull(controller) {
      if (i > last) { controller.close(); return; }
      const idx = i++;
      const buf = await context.env.PORTFOLIO.get('c-' + meta.uploadId + '-' + idx, 'arrayBuffer');
      if (!buf) { controller.error(new Error('missing chunk')); return; }
      const base = idx * cs;
      const from = Math.max(0, start - base);
      const to = Math.min(buf.byteLength, end - base + 1);
      if (to <= from) { controller.close(); return; }
      controller.enqueue(new Uint8Array(buf, from, to - from));
    },
  });
}

export async function onRequestGet(context) {
  const key = context.params.key;
  if (!key || key.indexOf('/') >= 0) return new Response('not found', { status: 404 });
  const item = await metaOf(context, key);
  const meta = (item && item.metadata) || {};

  if (meta.chunks && meta.uploadId) {
    const size = meta.size || 0;
    if (!size) return new Response('not found', { status: 404 });
    const range = parseRange(context.request.headers.get('range'), size);
    if (context.request.headers.get('range') && !range) {
      return new Response('range not satisfiable', {
        status: 416,
        headers: { 'content-range': 'bytes */' + size },
      });
    }
    return new Response(chunkStream(context, meta, range), {
      status: range ? 206 : 200,
      headers: headersFor(meta.type || 'video/mp4', size, range),
    });
  }

  if (!item || !item.value) return new Response('not found', { status: 404 });
  const body = item.value;
  return new Response(body, {
    headers: {
      'content-type': meta.type || 'application/octet-stream',
      'content-length': String(body.byteLength || 0),
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}

export async function onRequestHead(context) {
  const key = context.params.key;
  if (!key || key.indexOf('/') >= 0) return new Response(null, { status: 404 });
  const item = await metaOf(context, key);
  const meta = (item && item.metadata) || {};
  const size = meta.chunks ? (meta.size || 0) : ((item && item.value && item.value.byteLength) || 0);
  if (!size) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 200,
    headers: {
      'content-type': meta.type || 'application/octet-stream',
      'content-length': String(size),
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}

export async function onRequestDelete(context) {
  if (!(await isAuthed(context))) return json({ error: 'unauthorized' }, 401);
  const key = context.params.key;
  if (!key || key.indexOf('/') >= 0) return json({ error: 'bad key' }, 400);
  const item = await metaOf(context, key);
  const meta = (item && item.metadata) || {};
  if (meta.chunks && meta.uploadId) {
    for (let i = 0; i < meta.chunks; i++) {
      await context.env.PORTFOLIO.delete('c-' + meta.uploadId + '-' + i);
    }
  }
  await context.env.PORTFOLIO.delete(key);
  return json({ ok: true });
}
