import { json, isAuthed, CONTENT_KEY, DEFAULT_CONTENT } from '../_lib/core.js';

export async function onRequestGet(context) {
  const raw = await context.env.PORTFOLIO.get(CONTENT_KEY);
  if (!raw) return json(DEFAULT_CONTENT);
  try {
    return json(JSON.parse(raw));
  } catch {
    return json(DEFAULT_CONTENT);
  }
}

export async function onRequestPut(context) {
  if (!(await isAuthed(context))) return json({ error: 'unauthorized' }, 401);
  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  if (!body || typeof body !== 'object' || !body.site || !body.sections || !Array.isArray(body.work)) {
    return json({ error: 'invalid content' }, 400);
  }
  const text = JSON.stringify(body);
  if (text.length > 200000) return json({ error: 'too large' }, 413);
  body.updatedAt = new Date().toISOString();
  await context.env.PORTFOLIO.put(CONTENT_KEY, JSON.stringify(body));
  return json({ ok: true, updatedAt: body.updatedAt });
}
