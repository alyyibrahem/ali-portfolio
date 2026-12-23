import { json, isAuthed } from '../_lib/core.js';

export async function onRequestGet(context) {
  return json({ ok: await isAuthed(context) });
}
