# Ali Ibrahem — portfolio

Personal portfolio and a self-serve dashboard, hosted on Cloudflare Pages.

Live: https://ali-ibrahim.pages.dev/
Dashboard: https://ali-ibrahim.pages.dev/dashboard/

## Structure

```
index.html            the site (4 scenes: WORK / AI / MOTION / CONTACT)
dashboard/            the Arabic control panel (login protected)
assets/css/site.css   design system (palette, scenes, parallax)
assets/js/site.js     word fitting, parallax, work strip, video, content
assets/js/dash.js     dashboard logic
assets/img/           default images (avatar, cover, work samples)
functions/            Cloudflare Pages Functions (the API)
  api/content.js      GET public content, PUT (auth) to save
  api/login.js        password check, sets the session cookie
  api/logout.js       clears the session
  api/session.js      who am I
  api/media/          uploads (POST) and serve/delete (GET/DELETE)
  _lib/core.js        sessions, password hashing, default content
  _middleware.js      security headers, noindex on /dashboard
```

## How content works

The site is static. Everything editable lives in one JSON document:

- `DEFAULT_CONTENT` in `functions/_lib/core.js` is the fallback,
- once you save anything from the dashboard, the document is stored in the
  KV namespace bound as `PORTFOLIO`, and that copy wins.

Uploaded images and videos go to the same KV namespace under `media:<key>`
and are served from `/api/media/<key>`. Nothing uploaded ever touches this repo.

## Deploying

Direct upload (no build step):

```
npx wrangler pages deploy . --project-name ali-ibrahim --branch main
```

Secrets and bindings on the Pages project:

- `ADMIN_HASH` — `pbkdf2$<iterations>$<salt hex>$<hash hex>` (SHA-256, max 100000 iterations)
- `PORTFOLIO` — KV namespace binding used for content, sessions and media

## Notes

- Images: keep each upload under 24 MB; jpeg/png/webp/gif/avif/mp4/webm.
- The dashboard is Arabic, RTL, and built for a phone first.
