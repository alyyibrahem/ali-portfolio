import { json, isAuthed, MAX_UPLOAD, newToken } from '../../_lib/core.js';

const ALLOWED = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

export async function onRequestPost(context) {
  if (!(await isAuthed(context))) return json({ error: 'unauthorized' }, 401);

  let form;
  try { form = await context.request.formData(); } catch { return json({ error: 'invalid form' }, 400); }
  const file = form.get('file');
  if (!file || typeof file === 'string') return json({ error: 'no file' }, 400);
  if (file.size > MAX_UPLOAD) return json({ error: 'too large', max: MAX_UPLOAD }, 413);

  const type = file.type || 'application/octet-stream';
  const ext = ALLOWED[type];
  if (!ext) return json({ error: 'unsupported type', type }, 415);

  const key = 'm-' + Date.now().toString(36) + '-' + newToken(6) + '.' + ext;
  const buf = await file.arrayBuffer();
  await context.env.PORTFOLIO.put(key, buf, {
    metadata: { type, name: file.name || '', size: file.size },
  });

  return json({ ok: true, key, url: '/api/media/' + key, type, size: file.size });
}
