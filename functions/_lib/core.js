// shared helpers for the portfolio API (Pages Functions)
export const SESSION_COOKIE = 'pf_sid';
export const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days
export const CONTENT_KEY = 'content';
export const MAX_UPLOAD = 24 * 1024 * 1024;

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extra,
    },
  });
}

export function getCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  const parts = raw.split(';');
  for (const p of parts) {
    const i = p.indexOf('=');
    if (i < 0) continue;
    if (p.slice(0, i).trim() === name) return decodeURIComponent(p.slice(i + 1).trim());
  }
  return '';
}

export function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

const enc = new TextEncoder();

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function fromHex(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

export async function pbkdf2(password, saltHex, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(saltHex), iterations, hash: 'SHA-256' },
    key,
    256
  );
  return toHex(bits);
}

// stored format: pbkdf2$<iterations>$<salthex>$<hashhex>
export async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [scheme, iter, salt, hash] = stored.split('$');
  if (scheme !== 'pbkdf2' || !iter || !salt || !hash) return false;
  const got = await pbkdf2(password, salt, parseInt(iter, 10));
  if (got.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

export function newToken(bytes = 32) {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return toHex(b);
}

export async function isAuthed(context) {
  const sid = getCookie(context.request, SESSION_COOKIE);
  if (!sid || sid.length < 32) return false;
  const v = await context.env.PORTFOLIO.get('sess:' + sid);
  return v === '1';
}

export async function createSession(context) {
  const sid = newToken();
  await context.env.PORTFOLIO.put('sess:' + sid, '1', { expirationTtl: SESSION_TTL });
  return sid;
}

export async function destroySession(context) {
  const sid = getCookie(context.request, SESSION_COOKIE);
  if (sid) await context.env.PORTFOLIO.delete('sess:' + sid);
}

export function clientIp(request) {
  return request.headers.get('cf-connecting-ip') || 'unknown';
}

export async function rateLimit(env, ip, bucket, limit, windowSec) {
  const key = `rl:${bucket}:${ip}`;
  const raw = await env.PORTFOLIO.get(key);
  const n = raw ? parseInt(raw, 10) : 0;
  if (n >= limit) return false;
  await env.PORTFOLIO.put(key, String(n + 1), { expirationTtl: windowSec });
  return true;
}

export const DEFAULT_CONTENT = {
  site: {
    name: 'Ali Ibrahem',
    role: 'AI Art & Visual Direction',
    email: '',
    instagram: 'https://instagram.com/3liai_',
    youtube: 'https://www.youtube.com/@qahewgy',
  },
  profile: { avatar: 'assets/img/avatar.jpg', cover: 'assets/img/cover.jpg' },
  sections: {
    work: { word: 'WORK', kicker: 'Selected work · 01', text: 'A few frames from the last year — posters, stills and short loops.' },
    ai: { word: 'AI', kicker: 'AI visuals · 02', text: 'Images and worlds built with AI, directed like a set.', image: 'assets/img/still-1.jpg' },
    motion: {
      word: 'MOTION',
      kicker: 'Motion · 03',
      text: 'Sound, type and movement, cut into one loop.',
      video: 'https://www.youtube.com/shorts/dN80ZjVvArM',
      videos: [
        { src: 'https://www.youtube.com/shorts/dN80ZjVvArM', title: 'Reel 01' },
        { src: 'https://www.youtube.com/shorts/nv4V68gq-dk', title: 'Reel 02' },
        { src: 'https://www.youtube.com/shorts/eld27O_mQiM', title: 'Reel 03' },
      ],
    },
    contact: { word: 'CONTACT', kicker: 'Contact · 04', text: 'Open for commissions, collaborations and direction work.' },
  },
  work: [
    { id: 'w1', title: 'Honey & Cloves', src: 'assets/img/work-1.jpg', alt: 'Gold line-art cup with cloves on black' },
    { id: 'w2', title: 'Light or Dark', src: 'assets/img/work-2.jpg', alt: 'Light versus dark roast in gold line art' },
    { id: 'w3', title: 'Bitter or Sour', src: 'assets/img/work-3.jpg', alt: 'Gold typography on black' },
    { id: 'w4', title: 'Night Study', src: 'assets/img/still-2.jpg', alt: 'AI still, low light study' },
  ],
  updatedAt: new Date(0).toISOString(),
};
