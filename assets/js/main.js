(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hoverable = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function embed(id, autoplay) {
    return 'https://www.youtube-nocookie.com/embed/' + id +
      '?autoplay=' + (autoplay ? 1 : 0) + '&mute=1&loop=1&playlist=' + id +
      '&controls=1&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3';
  }

  function play(card) {
    if (card.classList.contains('live')) return;
    var id = card.getAttribute('data-id');
    var f = document.createElement('iframe');
    f.src = embed(id, true);
    f.title = card.getAttribute('data-title') || 'Video';
    f.loading = 'lazy';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    f.setAttribute('allowfullscreen', '');
    f.addEventListener('load', function () { card.classList.add('ready'); });
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    card.appendChild(f);
    card.classList.add('live');
  }

  function stop(card) {
    var f = card.querySelector('iframe');
    if (f) f.remove();
    card.classList.remove('live');
    card.classList.remove('ready');
  }

  function videoCard(v) {
    var el = document.createElement('article');
    el.className = 'card';
    el.setAttribute('data-id', v.id);
    el.setAttribute('data-title', v.title || '');
    el.innerHTML =
      '<img class="poster" src="' + v.poster + '" alt="' + (v.alt || '') + '" loading="lazy" decoding="async" width="405" height="720">' +
      '<button class="play" type="button" aria-label="Play ' + (v.title || 'video') + '"></button>' +
      '<a class="yt" href="https://www.youtube.com/shorts/' + v.id + '" target="_blank" rel="noopener" aria-label="Open on YouTube">↗</a>' +
      '<div class="meta">' +
        '<div class="kicker">' + (v.kicker || '') + '</div>' +
        '<div class="ctitle">' + (v.title || '') + '</div>' +
        '<div class="car" lang="ar" dir="rtl">' + (v.ar || '') + '</div>' +
      '</div>';
    el.querySelector('.play').addEventListener('click', function (e) {
      e.preventDefault();
      play(el);
    });
    if (hoverable && !reduce) {
      el.addEventListener('mouseenter', function () { play(el); });
      el.addEventListener('mouseleave', function () { stop(el); });
    }
    return el;
  }

  function stillCard(s) {
    var fig = document.createElement('figure');
    fig.className = 'still';
    fig.innerHTML =
      '<img src="' + s.src + '" alt="' + (s.alt || '') + '" loading="lazy" decoding="async" width="1280" height="720">' +
      '<figcaption>' + (s.caption || '') + '</figcaption>';
    return fig;
  }

  function render(data) {
    var rail = document.getElementById('work-grid');
    var grid = document.getElementById('still-grid');
    (data.videos || []).forEach(function (v) { rail.appendChild(videoCard(v)); });
    (data.stills || []).forEach(function (s) { grid.appendChild(stillCard(s)); });
    reveal();
    observeCards();
  }

  function observeCards() {
    var cards = [].slice.call(document.querySelectorAll('.card'));
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var c = en.target;
        if (hoverable) {
          if (en.intersectionRatio > 0.75 && !c.dataset.userPlayed) {
            c.querySelector('.poster').style.opacity = '1';
          }
          return;
        }
        if (en.intersectionRatio >= 0.9) {
          if (!c._t) c._t = setTimeout(function () { play(c); c._t = null; }, 500);
        } else if (en.intersectionRatio < 0.35) {
          if (c._t) { clearTimeout(c._t); c._t = null; }
          stop(c);
        }
      });
    }, { threshold: [0, 0.35, 0.75, 0.9, 1] });
    cards.forEach(function (c) { io.observe(c); });
  }

  function reveal() {
    var items = [].slice.call(document.querySelectorAll('.reveal'));
    if (!('IntersectionObserver' in window) || reduce) {
      items.forEach(function (i) { i.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (i) { io.observe(i); });
  }

  function applyProfile(p) {
    if (!p) return;
    var av = document.getElementById('avatar');
    var cv = document.getElementById('hero-cover');
    var nm = document.querySelector('.name');
    if (p.name && nm) { nm.textContent = p.name; }
    if (av) {
      var ini = av.querySelector('span');
      if (ini && p.initials) ini.textContent = p.initials;
      if (p.avatar) {
        var a = new Image();
        a.alt = p.name || 'Profile photo';
        a.decoding = 'async';
        a.onload = function () {
          av.innerHTML = '';
          av.appendChild(a);
          av.classList.remove('is-empty');
        };
        a.onerror = function () { av.classList.add('is-empty'); };
        a.src = p.avatar;
      }
    }
    if (cv && p.cover) {
      var c = new Image();
      c.alt = '';
      c.decoding = 'async';
      c.onload = function () {
        var lab = cv.querySelector('.cover-label');
        if (lab) lab.remove();
        cv.appendChild(c);
        cv.classList.remove('is-empty');
      };
      c.onerror = function () { cv.classList.add('is-empty'); };
      c.src = p.cover;
    }
  }

  // safety net: never leave the page blank if the data fetch stalls
  setTimeout(function () {
    document.querySelectorAll('.reveal').forEach(function (i) { i.classList.add('in'); });
  }, 1200);

  fetch('assets/data/settings.json', { cache: 'no-cache' })
    .then(function (r) { return r.json(); })
    .then(function (d) { applyProfile(d.profile || d); })
    .catch(function (e) { console.warn('settings.json failed', e); });

  fetch('assets/data/work.json', { cache: 'no-cache' })
    .then(function (r) { return r.json(); })
    .then(render)
    .catch(function (e) {
      console.warn('work.json failed', e);
      reveal();
    });
})();
