import { json, cookie, SESSION_COOKIE, destroySession } from '../_lib/core.js';

export async function onRequestPost(context) {
  await destroySession(context);
  return json({ ok: true }, 200, { 'set-cookie': cookie(SESSION_COOKIE, '', 0) });
}
