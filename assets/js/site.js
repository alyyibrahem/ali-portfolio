(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var scenes = [].slice.call(document.querySelectorAll('.scene'));
  var state = { work: [], active: 0, videos: [], reelBuilt: false };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }

  /* ---------- word fitting: never let type leave the frame ---------- */
  function fitScene(scene) {
    var word = $('.word', scene);
    if (!word) return;
    var ghosts = $$('.ghost', scene);
    word.style.fontSize = '100px';
    var w = word.getBoundingClientRect().width || 1;
    var target = Math.min(window.innerWidth * 0.94, 1500);
    var size = 100 * target / w;
    var max = Math.min(window.innerHeight * 0.42, 430);
    size = Math.max(42, Math.min(size, max));
    word.style.fontSize = size + 'px';
    ghosts.forEach(function (g) { g.style.fontSize = size + 'px'; });
  }
  function fitAll() { scenes.forEach(fitScene); }

  /* ---------- parallax: eased, one loop, one write per frame ---------- */
  var cur = scenes.map(function () { return 0; });
  var target = scenes.map(function () { return 0; });
  var running = false;

  function measure() {
    var vh = window.innerHeight;
    scenes.forEach(function (s, i) {
      var r = s.getBoundingClientRect();
      var p = (vh / 2 - (r.top + r.height / 2)) / vh;
      target[i] = Math.max(-1, Math.min(1, p));
    });
  }

  function loop() {
    var moving = false;
    scenes.forEach(function (s, i) {
      var t = target[i];
      var c = cur[i];
      if (Math.abs(t - c) > 0.0005) {
        c += (t - c) * (reduce ? 1 : 0.14);
        cur[i] = c;
        s.style.setProperty('--p', c.toFixed(4));
        moving = true;
      }
    });
    if (moving) requestAnimationFrame(loop);
    else running = false;
  }

  function onScroll() {
    measure();
    document.body.classList.toggle('scrolled', window.scrollY > 24);
    if (!running) { running = true; requestAnimationFrame(loop); }
  }

  /* ---------- work strip ---------- */
  function setActive(i, instant) {
    if (!state.work.length) return;
    state.active = Math.max(0, Math.min(i, state.work.length - 1));
    var item = state.work[state.active];
    var img = $('[data-work-img]');
    if (img) {
      if (instant) { img.src = item.src; }
      else {
        img.style.transition = 'opacity .3s cubic-bezier(.22,.61,.36,1)';
        img.style.opacity = '0';
        setTimeout(function () { img.src = item.src; img.alt = item.alt || ''; img.style.opacity = '1'; }, 200);
      }
    }
    $$('.thumb').forEach(function (b, n) { b.classList.toggle('is-active', n === state.active); });
  }

  function buildStrip() {
    var strip = $('[data-strip]');
    if (!strip || !state.work.length) return;
    strip.innerHTML = '';
    state.work.forEach(function (item, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      b.setAttribute('aria-label', item.title || ('Work ' + (i + 1)));
      var im = document.createElement('img');
      im.src = item.src; im.alt = ''; im.loading = 'lazy';
      b.appendChild(im);
      b.addEventListener('click', function () { setActive(i); });
      strip.appendChild(b);
    });
    setActive(0, true);
  }

  /* ---------- video helpers ---------- */
  function youtubeId(url) {
    if (!url) return '';
    var m = String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : (/^[A-Za-z0-9_-]{11}$/.test(url) ? url : '');
  }
  function videoSrc(v) {
    if (!v) return '';
    return typeof v === 'string' ? v : (v.src || '');
  }
  function videoTitle(v, i) {
    if (v && typeof v === 'object' && v.title) return v.title;
    return 'Reel ' + String(i + 1).padStart(2, '0');
  }

  function poster(id) {
    var img = document.createElement('img');
    img.className = 'reel-poster';
    img.alt = '';
    img.loading = 'lazy';
    img.src = 'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg';
    img.addEventListener('error', function () {
      if (img.dataset.fb) return;
      img.dataset.fb = '1';
      img.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
    });
    return img;
  }

  function media(src, opts) {
    opts = opts || {};
    var id = youtubeId(src);
    if (id) {
      var f = document.createElement('iframe');
      var q = '?autoplay=1&rel=0&modestbranding=1&playsinline=1&loop=1&playlist=' + id;
      if (opts.muted) q += '&mute=1&controls=0&iv_load_policy=3&disablekb=1';
      f.src = 'https://www.youtube-nocookie.com/embed/' + id + q;
      f.title = opts.title || 'Motion';
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.setAttribute('allowfullscreen', '');
      f.setAttribute('tabindex', '-1');
      return f;
    }
    var v = document.createElement('video');
    v.src = src;
    if (opts.poster) v.poster = opts.poster;
    v.autoplay = true; v.loop = true; v.playsInline = true;
    v.setAttribute('playsinline', '');
    if (opts.muted) { v.muted = true; v.setAttribute('muted', ''); }
    else { v.controls = true; }
    return v;
  }

  /* ---------- motion reel ---------- */
  function buildReel() {
    if (state.reelBuilt) return;
    var reel = $('[data-reel]');
    if (!reel) return;
    var list = state.videos.filter(function (v) { return videoSrc(v); });
    if (!list.length) return;
    state.reelBuilt = true;
    reel.innerHTML = '';
    list.forEach(function (v, i) {
      var src = videoSrc(v);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'reel-card';
      b.setAttribute('aria-label', 'Play ' + videoTitle(v, i));
      var fr = document.createElement('span');
      fr.className = 'reel-frame';
      var id = youtubeId(src);
      if (id) fr.appendChild(poster(id));
      else if (v && v.poster) {
        var ph = document.createElement('img');
        ph.className = 'reel-poster';
        ph.alt = '';
        ph.loading = 'lazy';
        ph.src = v.poster;
        fr.appendChild(ph);
      } else fr.appendChild(media(src, { muted: true, title: videoTitle(v, i) }));
      var play = document.createElement('span');
      play.className = 'reel-play';
      play.setAttribute('aria-hidden', 'true');
      play.textContent = '▶';
      fr.appendChild(play);
      var meta = document.createElement('span');
      meta.className = 'reel-meta';
      var n = document.createElement('i');
      n.textContent = String(i + 1).padStart(2, '0');
      var t = document.createElement('b');
      t.textContent = videoTitle(v, i);
      if (/[\u0600-\u06FF]/.test(t.textContent)) t.className = 'ar';
      meta.appendChild(n); meta.appendChild(t);
      b.appendChild(fr); b.appendChild(meta);
      b.addEventListener('click', function () { openLightbox(src, videoTitle(v, i), v && v.poster); });
      reel.appendChild(b);
    });
  }

  /* ---------- lightbox ---------- */
  var lb = $('[data-lightbox]'), lbFrame = $('[data-lb-frame]');
  function openLightbox(src, title, poster) {
    if (!lb || !lbFrame) return;
    lbFrame.innerHTML = '';
    lbFrame.appendChild(media(src, { muted: false, title: title, poster: poster }));
    var vid = lbFrame.querySelector('video');
    if (vid) {
      vid.muted = false;
      try {
        var pr = vid.play();
        if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    }
    lb.classList.add('is-open');
    document.body.classList.add('lb-open');
    var close = $('[data-lb-close]');
    if (close) close.focus();
  }
  function closeLightbox() {
    if (!lb || !lb.classList.contains('is-open')) return;
    lb.classList.remove('is-open');
    document.body.classList.remove('lb-open');
    setTimeout(function () { lbFrame.innerHTML = ''; }, 120);
  }
  if (lb) {
    lb.addEventListener('click', function (e) {
      if (e.target === lb || e.target.closest('[data-lb-close]')) closeLightbox();
    });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLightbox(); });
  }

  /* ---------- content ---------- */
  function setWord(sel, value) {
    var el = $(sel);
    if (!el || !value) return;
    var dot = el.querySelector('.dot');
    el.textContent = value;
    if (dot) el.appendChild(dot); else { var d = document.createElement('span'); d.className = 'dot'; d.textContent = '.'; el.appendChild(d); }
  }

  function hydrate(data) {
    if (!data) return;
    var site = data.site || {};
    var sections = data.sections || {};

    if (site.name) {
      $$('[data-name]').forEach(function (e) { e.textContent = site.name; });
      $$('[data-cname]').forEach(function (e) { e.textContent = site.name; });
      document.title = site.name + (site.role ? ' — ' + site.role : '');
    }
    if (site.role) $$('[data-crole]').forEach(function (e) { e.textContent = site.role; });
    if (site.instagram) $$('[data-instagram]').forEach(function (a) { a.href = site.instagram; });
    if (site.youtube) $$('[data-youtube]').forEach(function (a) { a.href = site.youtube; });
    if (site.email) {
      $$('[data-mail]').forEach(function (a) {
        a.hidden = false; a.href = 'mailto:' + site.email;
        a.innerHTML = 'Email <span>' + site.email + '</span>';
      });
    }
    if (data.profile && data.profile.avatar) {
      $$('[data-avatar]').forEach(function (im) { im.src = data.profile.avatar; });
    }
    if (data.profile && data.profile.cover) {
      $$('[data-cover]').forEach(function (im) { im.src = data.profile.cover; im.hidden = false; });
    }

    var map = { work: '.scene--work', ai: '.scene--ai', motion: '.scene--motion', contact: '.scene--contact' };
    Object.keys(map).forEach(function (k) {
      var s = sections[k]; if (!s) return;
      var scene = $(map[k]); if (!scene) return;
      if (s.word) {
        setWord(map[k] + ' .word', s.word);
        $$('[data-nav-word="' + k + '"]').forEach(function (e) {
          e.textContent = s.word.length <= 3 ? s.word.toUpperCase() : s.word.charAt(0) + s.word.slice(1).toLowerCase();
        });
      }
      var kick = $('[data-kicker]', scene); if (kick && s.kicker) kick.textContent = s.kicker;
      var note = $('[data-text]', scene); if (note && s.text) note.textContent = s.text;
    });

    var aiImg = $('[data-ai-img]');
    if (aiImg && sections.ai && sections.ai.image) aiImg.src = sections.ai.image;

    var m = sections.motion || {};
    state.videos = Array.isArray(m.videos) && m.videos.length ? m.videos : (m.video ? [m.video] : []);
    watchReel();

    if (Array.isArray(data.work) && data.work.length) {
      state.work = data.work.filter(function (w) { return w && w.src; });
      buildStrip();
    }
    fitAll();
  }

  /* build the reel just before the section is reached */
  function watchReel() {
    var scene = $('.scene--motion');
    if (!scene || state.reelBuilt) return;
    if (!('IntersectionObserver' in window)) { buildReel(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { buildReel(); io.disconnect(); }
      });
    }, { rootMargin: '600px 0px' });
    io.observe(scene);
  }

  /* ---------- mobile menu ---------- */
  var burger = $('[data-burger]'), menu = $('[data-menu]');
  function setMenu(open) {
    if (!menu || !burger) return;
    menu.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (burger) burger.addEventListener('click', function () { setMenu(!menu.classList.contains('is-open')); });
  if (menu) {
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  /* ---------- boot ---------- */
  var yearEl = $('[data-year]');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', function () { fitAll(); measure(); if (!running) { running = true; requestAnimationFrame(loop); } });

  function ready() {
    fitAll();
    measure();
    scenes.forEach(function (s, i) { cur[i] = target[i]; s.style.setProperty('--p', target[i].toFixed(4)); });
    document.body.classList.toggle('scrolled', window.scrollY > 24);
    watchReel();
    fetch('/api/content', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) hydrate(d); })
      .catch(function () { /* keep the baked-in defaults */ });
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', ready);
  else ready();
})();
