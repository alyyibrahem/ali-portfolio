import { json, cookie, SESSION_COOKIE, SESSION_TTL, verifyPassword, createSession, clientIp, rateLimit } from '../_lib/core.js';

export async function onRequestPost(context) {
  const ip = clientIp(context.request);
  const ok = await rateLimit(context.env, ip, 'login', 8, 600);
  if (!ok) return json({ error: 'too many attempts' }, 429);

  let body = {};
  try { body = await context.request.json(); } catch {}
  const password = (body && body.password) || '';
  if (!password) return json({ error: 'missing password' }, 400);

  const hash = context.env.ADMIN_HASH;
  if (!hash) return json({ error: 'not configured' }, 503);

  const good = await verifyPassword(password, hash);
  if (!good) return json({ error: 'wrong password' }, 401);

  const sid = await createSession(context);
  return json({ ok: true }, 200, { 'set-cookie': cookie(SESSION_COOKIE, sid, SESSION_TTL) });
}
