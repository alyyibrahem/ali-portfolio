import { json, isAuthed } from '../../_lib/core.js';

export async function onRequestGet(context) {
  const key = context.params.key;
  if (!key || key.indexOf('/') >= 0) return new Response('not found', { status: 404 });
  const item = await context.env.PORTFOLIO.getWithMetadata(key, 'arrayBuffer');
  if (!item || !item.value) return new Response('not found', { status: 404 });
  const meta = item.metadata || {};
  return new Response(item.value, {
    headers: {
      'content-type': meta.type || 'application/octet-stream',
      'content-length': String(item.value.byteLength || 0),
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}

export async function onRequestDelete(context) {
  if (!(await isAuthed(context))) return json({ error: 'unauthorized' }, 401);
  const key = context.params.key;
  if (!key || key.indexOf('/') >= 0) return json({ error: 'bad key' }, 400);
  await context.env.PORTFOLIO.delete(key);
  return json({ ok: true });
}
