(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var scenes = [].slice.call(document.querySelectorAll('.scene'));
  var state = { work: [], active: 0 };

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

  /* ---------- parallax ---------- */
  var ticking = false;
  function frame() {
    ticking = false;
    var vh = window.innerHeight;
    scenes.forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (r.bottom < -80 || r.top > vh + 80) return;
      var p = (vh / 2 - (r.top + r.height / 2)) / vh;
      p = Math.max(-1, Math.min(1, p));
      s.style.setProperty('--p', p.toFixed(3));
    });
    var mid = vh * 0.5, current = null;
    scenes.forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) current = s;
    });
    if (current) document.body.setAttribute('data-theme', current.getAttribute('data-theme') || 'light');
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }

  /* ---------- work strip ---------- */
  function setActive(i, instant) {
    if (!state.work.length) return;
    state.active = Math.max(0, Math.min(i, state.work.length - 1));
    var item = state.work[state.active];
    var img = $('[data-work-img]');
    if (img) {
      if (instant) { img.src = item.src; }
      else {
        img.style.transition = 'opacity .25s ease';
        img.style.opacity = '0';
        setTimeout(function () { img.src = item.src; img.alt = item.alt || ''; img.style.opacity = '1'; }, 180);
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

  /* ---------- video ---------- */
  function youtubeId(url) {
    if (!url) return '';
    var m = String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : (/^[A-Za-z0-9_-]{11}$/.test(url) ? url : '');
  }
  function buildVideo(src) {
    var box = $('[data-video-frame]');
    if (!box) return;
    box.innerHTML = '';
    if (!src) return;
    var id = youtubeId(src);
    if (id) {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + id +
        '?autoplay=1&mute=1&loop=1&playlist=' + id + '&controls=0&modestbranding=1&playsinline=1&rel=0&iv_load_policy=3';
      f.title = 'Motion reel';
      f.allow = 'autoplay; encrypted-media; picture-in-picture';
      f.setAttribute('allowfullscreen', '');
      f.loading = 'lazy';
      box.appendChild(f);
    } else {
      var v = document.createElement('video');
      v.src = src; v.autoplay = true; v.muted = true; v.loop = true; v.playsInline = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      box.appendChild(v);
    }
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
    if (sections.motion) buildVideo(sections.motion.video);

    if (Array.isArray(data.work) && data.work.length) {
      state.work = data.work.filter(function (w) { return w && w.src; });
      buildStrip();
    }
    fitAll();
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
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', function () { fitAll(); frame(); });

  function ready() {
    fitAll();
    frame();
    fetch('/api/content', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) hydrate(d); })
      .catch(function () { /* keep the baked-in defaults */ });
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', ready);
  else ready();

  if (!reduce) {
    // slow drift on the ghosts, so the page never feels static
    var t0 = performance.now();
    (function drift(t) {
      var k = Math.min(1, (t - t0) / 1400);
      document.documentElement.style.setProperty('--drift', k.toFixed(3));
      requestAnimationFrame(drift);
    })(t0);
  }
})();
