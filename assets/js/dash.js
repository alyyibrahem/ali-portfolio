(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  var content = null;
  var SEC_LABELS = { work: 'WORK — الشغل', ai: 'AI — الذكاء الاصطناعي', motion: 'MOTION — الموشن', contact: 'CONTACT — التواصل' };

  function toast(msg, isErr) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'toast' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.textContent = ''; }, 3200);
  }

  function api(path, opts) {
    opts = opts || {};
    opts.credentials = 'same-origin';
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        return d;
      });
    });
  }

  var CHUNK = 18 * 1024 * 1024;

  function humanSize(n) {
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' ميجا';
    if (n >= 1024) return Math.round(n / 1024) + ' كيلو';
    return n + ' بايت';
  }

  function errMsg(err) {
    var m = (err && err.message) || '';
    if (m === 'too large') return 'الملف أكبر من المسموح';
    if (m === 'unsupported type') return 'نوع الملف مش مدعوم — حوّله MP4 وجرب';
    if (m === 'unauthorized') return 'الجلسة انتهت، سجّل دخول تاني';
    if (m === 'empty file') return 'الملف فاضي';
    if (/failed to fetch|network|load failed/i.test(m)) return 'الشبكة قطعت أثناء الرفع — جرّب تاني';
    return m || 'حاول تاني';
  }

  /* Files under 18MB go in one request. Bigger videos are sliced into chunks
     and posted one by one, because a single KV value cannot hold them. */
  /* Pull a frame out of the chosen video in the browser, so every uploaded
     video gets a real poster instead of a blank box. */
  function posterFromVideo(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var vid = document.createElement('video');
      var settled = false;
      var timer = setTimeout(function () { finish(null); }, 15000);

      function finish(out) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { URL.revokeObjectURL(url); } catch (e) {}
        resolve(out || null);
      }

      function grab() {
        try {
          var w = 540;
          var h = Math.round((w * (vid.videoHeight || 16)) / (vid.videoWidth || 9)) || 960;
          var c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          c.getContext('2d').drawImage(vid, 0, 0, w, h);
          c.toBlob(function (b) { finish(b); }, 'image/jpeg', 0.85);
        } catch (e) { finish(null); }
      }

      vid.preload = 'auto';
      vid.muted = true;
      vid.playsInline = true;
      vid.setAttribute('playsinline', '');
      vid.addEventListener('loadeddata', function () {
        var at = Math.min(1.5, (vid.duration || 3) / 2);
        try { vid.currentTime = at; } catch (e) { grab(); }
        if (at <= 0) grab();
      });
      vid.addEventListener('seeked', grab);
      vid.addEventListener('error', function () { finish(null); });
      vid.src = url;
    });
  }

  function upload(file, onPct) {
    var report = typeof onPct === 'function' ? onPct : function () {};
    var type = file.type || '';

    if (file.size <= CHUNK) {
      var fd = new FormData();
      fd.append('file', file);
      report(30);
      return api('/api/media', { method: 'POST', body: fd }).then(function (d) {
        report(100);
        return d;
      });
    }

    var total = Math.ceil(file.size / CHUNK);
    var id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var done = 0;
    var chain = Promise.resolve();

    function send(i, attempt) {
      var blob = file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK));
      var q = '/api/media?chunk=1&id=' + id + '&i=' + i + '&n=' + total + '&cs=' + CHUNK +
        '&size=' + file.size + '&type=' + encodeURIComponent(type) +
        '&name=' + encodeURIComponent(file.name || '');
      return api(q, {
        method: 'POST',
        body: blob,
        headers: { 'content-type': 'application/octet-stream' },
      }).catch(function (err) {
        if (attempt > 0 && /failed to fetch|network|load failed/i.test((err && err.message) || '')) {
          return send(i, attempt - 1);
        }
        throw err;
      });
    }

    for (var i = 0; i < total; i++) {
      (function (i) {
        chain = chain.then(function () {
          return send(i, 1).then(function (d) {
            done++;
            report(Math.round((done / total) * 100));
            return d;
          });
        });
      })(i);
    }
    return chain;
  }

  /* ---------- login ---------- */
  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('#loginBtn');
    var pw = $('#pw').value;
    if (!pw) return;
    btn.disabled = true;
    $('#loginErr').textContent = '';
    api('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    }).then(function () {
      $('#pw').value = '';
      showApp();
    }).catch(function (err) {
      $('#loginErr').textContent = err.message === 'wrong password' ? 'الباسورد غلط.' :
        err.message === 'too many attempts' ? 'محاولات كتير، استنى شوية.' : 'مش قادر أدخل، جرب تاني.';
    }).then(function () { btn.disabled = false; });
  });

  $('#logoutBtn').addEventListener('click', function () {
    api('/api/logout', { method: 'POST' }).then(function () { location.reload(); });
  });

  /* ---------- tabs ---------- */
  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      $$('.tab').forEach(function (x) { x.classList.toggle('is-on', x === t); });
      $$('.pane').forEach(function (p) { p.classList.toggle('is-on', p.getAttribute('data-pane') === t.getAttribute('data-tab')); });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  /* ---------- render ---------- */
  function abs(u) {
    if (!u) return '';
    return /^(https?:|\/|data:|blob:)/.test(u) ? u : '/' + u;
  }

  function imgOr(sel, url, label) {
    var el = $(sel);
    if (!el) return;
    el.style.backgroundImage = url ? 'url("' + abs(url) + '")' : '';
    el.textContent = url ? '' : (label || 'مفيش صورة');
  }

  function renderProfile() {
    imgOr('#avatarPrev', content.profile.avatar, 'مفيش صورة');
    imgOr('#coverPrev', content.profile.cover, 'مفيش بانر');
  }

  function renderWork() {
    var box = $('#workList');
    box.innerHTML = '';
    if (!content.work.length) {
      box.innerHTML = '<p class="hint">مفيش صور لسه. اضغط «إضافة صور».</p>';
      return;
    }
    content.work.forEach(function (w, i) {
      var row = document.createElement('div');
      row.className = 'work-item';
      var img = document.createElement('img');
      img.src = abs(w.src); img.alt = '';
      var mid = document.createElement('div');
      mid.className = 'wi-t';
      var inp = document.createElement('input');
      inp.type = 'text'; inp.value = w.title || ''; inp.placeholder = 'اسم الشغل (اختياري)';
      inp.addEventListener('input', function () { w.title = inp.value; });
      mid.appendChild(inp);
      var acts = document.createElement('div');
      acts.className = 'wi-actions';
      acts.innerHTML =
        '<button class="icon-btn" type="button" data-up aria-label="فوق">↑</button>' +
        '<button class="icon-btn" type="button" data-down aria-label="تحت">↓</button>' +
        '<button class="icon-btn del" type="button" data-del aria-label="حذف">✕</button>';
      acts.querySelector('[data-up]').addEventListener('click', function () {
        if (i === 0) return;
        content.work.splice(i - 1, 0, content.work.splice(i, 1)[0]);
        renderWork();
      });
      acts.querySelector('[data-down]').addEventListener('click', function () {
        if (i === content.work.length - 1) return;
        content.work.splice(i + 1, 0, content.work.splice(i, 1)[0]);
        renderWork();
      });
      acts.querySelector('[data-del]').addEventListener('click', function () {
        var removed = content.work.splice(i, 1)[0];
        renderWork();
        if (removed && /^\/api\/media\//.test(removed.src)) {
          fetch(removed.src, { method: 'DELETE', credentials: 'same-origin' }).catch(function () {});
        }
      });
      row.appendChild(img); row.appendChild(mid); row.appendChild(acts);
      box.appendChild(row);
    });
  }

  function youtubeId(url) {
    if (!url) return '';
    var m = String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : (/^[A-Za-z0-9_-]{11}$/.test(url) ? url : '');
  }

  function renderVideos() {
    var box = $('#videoList');
    if (!box) return;
    box.innerHTML = '';
    var m = content.sections.motion;
    if (!Array.isArray(m.videos)) m.videos = [];
    if (!m.videos.length && m.video) m.videos = [{ src: m.video, title: '' }];
    var list = m.videos;
    list.forEach(function (v, i) {
      if (typeof v === 'string') list[i] = v = { src: v, title: '' };
    });
    if (!list.length) {
      box.innerHTML = '<p class="hint">مفيش فيديوهات لسه. اضغط «إضافة فيديو».</p>';
      return;
    }
    list.forEach(function (v, i) {
      var row = document.createElement('div');
      row.className = 'vitem';

      var prev = document.createElement('div');
      prev.className = 'vthumb';
      var id = youtubeId(v.src);
      if (id) {
        var thumb = document.createElement('img');
        thumb.alt = '';
        thumb.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
        prev.appendChild(thumb);
      } else if (v.poster) {
        var pi = document.createElement('img');
        pi.alt = '';
        pi.src = abs(v.poster);
        prev.appendChild(pi);
      } else if (v.src) {
        var el = document.createElement('video');
        el.src = abs(v.src); el.muted = true; el.playsInline = true; el.controls = true;
        prev.appendChild(el);
      } else {
        var ph = document.createElement('span');
        ph.textContent = '—';
        prev.appendChild(ph);
      }

      var body = document.createElement('div');
      body.className = 'vbody';

      var t = document.createElement('input');
      t.type = 'text'; t.value = v.title || ''; t.placeholder = 'اسم الفيديو (اختياري)';
      t.addEventListener('input', function () { v.title = t.value; });

      var u = document.createElement('input');
      u.type = 'url'; u.dir = 'ltr';
      u.value = /^https?:/.test(v.src || '') ? v.src : '';
      u.placeholder = 'https://www.youtube.com/shorts/…';
      u.addEventListener('change', function () {
        var next = u.value.trim();
        if (next !== v.src && !/^\/api\/media\//.test(next)) v.poster = '';
        v.src = next;
        renderVideos();
      });

      var acts = document.createElement('div');
      acts.className = 'wi-actions';
      acts.innerHTML =
        '<button class="icon-btn" type="button" data-up aria-label="فوق">↑</button>' +
        '<button class="icon-btn" type="button" data-down aria-label="تحت">↓</button>' +
        '<button class="icon-btn del" type="button" data-del aria-label="حذف">✕</button>';
      acts.querySelector('[data-up]').addEventListener('click', function () {
        if (i === 0) return;
        list.splice(i - 1, 0, list.splice(i, 1)[0]);
        renderVideos();
      });
      acts.querySelector('[data-down]').addEventListener('click', function () {
        if (i === list.length - 1) return;
        list.splice(i + 1, 0, list.splice(i, 1)[0]);
        renderVideos();
      });
      acts.querySelector('[data-del]').addEventListener('click', function () {
        var removed = list.splice(i, 1)[0];
        renderVideos();
        var src = removed && (typeof removed === 'string' ? removed : removed.src);
        if (src && /^\/api\/media\//.test(src)) {
          fetch(src, { method: 'DELETE', credentials: 'same-origin' }).catch(function () {});
        }
      });

      var up = document.createElement('label');
      up.className = 'btn btn--ghost file sm';
      up.innerHTML = '<span>رفع فيديو من الجهاز</span><input type="file" accept="video/*" hidden>';
      up.querySelector('input').addEventListener('change', function (e) {
        var input = e.target;
        var f = input.files && input.files[0];
        if (!f) return;
        var reset = function () { try { input.value = ''; } catch (err) {} };
        toast('بيرفع ' + humanSize(f.size) + '…');
        upload(f, function (p) { if (p < 100) toast('بيرفع… ' + p + '%'); })
          .then(function (d) {
            v.src = d.url;
            renderVideos();
            toast('اترفع ✓ — بجهّز صورة الغلاف…');
            return posterFromVideo(f).then(function (blob) {
              if (!blob) { toast('اترفع ✓ — اضغط حفظ التغييرات'); return; }
              var pf = new File([blob], 'poster.jpg', { type: 'image/jpeg' });
              return upload(pf).then(function (p) {
                v.poster = p.url;
                renderVideos();
                toast('اترفع ✓ — اضغط حفظ التغييرات');
              }).catch(function () { toast('اترفع ✓ — اضغط حفظ التغييرات'); });
            });
          })
          .then(reset, function (err) { reset(); toast('الرفع فشل: ' + errMsg(err), true); });
      });

      body.appendChild(t);
      body.appendChild(u);
      body.appendChild(acts);
      body.appendChild(up);
      row.appendChild(prev);
      row.appendChild(body);
      box.appendChild(row);
    });
  }

  var addVideoBtn = $('#videoAdd');
  if (addVideoBtn) addVideoBtn.addEventListener('click', function () {
    var m = content.sections.motion;
    if (!Array.isArray(m.videos)) m.videos = [];
    m.videos.push({ src: '', title: '' });
    renderVideos();
  });

  function renderTexts() {
    $('#tName').value = content.site.name || '';
    $('#tRole').value = content.site.role || '';
    $('#tEmail').value = content.site.email || '';
    $('#tInsta').value = content.site.instagram || '';
    $('#tYt').value = content.site.youtube || '';
  }

  function renderSections() {
    var box = $('#sectionEditors');
    box.innerHTML = '';
    Object.keys(content.sections).forEach(function (key) {
      var s = content.sections[key];
      var wrap = document.createElement('div');
      wrap.className = 'sec-block';
      var head = document.createElement('h3');
      head.innerHTML = '<span>' + (SEC_LABELS[key] || key) + '</span><span class="tag">' + key + '</span>';
      wrap.appendChild(head);

      var f1 = document.createElement('label');
      f1.className = 'field';
      f1.innerHTML = '<span>الكلمة العملاقة</span>';
      var i1 = document.createElement('input');
      i1.type = 'text'; i1.value = s.word || ''; i1.maxLength = 12;
      i1.addEventListener('input', function () { s.word = i1.value.toUpperCase(); i1.value = s.word; });
      f1.appendChild(i1);
      wrap.appendChild(f1);

      var f2 = document.createElement('label');
      f2.className = 'field';
      f2.innerHTML = '<span>السطر الصغير فوق</span>';
      var i2 = document.createElement('input');
      i2.type = 'text'; i2.value = s.kicker || '';
      i2.addEventListener('input', function () { s.kicker = i2.value; });
      f2.appendChild(i2);
      wrap.appendChild(f2);

      var f3 = document.createElement('label');
      f3.className = 'field';
      f3.innerHTML = '<span>الوصف</span>';
      var i3 = document.createElement('textarea');
      i3.value = s.text || '';
      i3.addEventListener('input', function () { s.text = i3.value; });
      f3.appendChild(i3);
      wrap.appendChild(f3);

      if (key === 'ai') {
        var row = document.createElement('div');
        row.className = 'media';
        var prev = document.createElement('div');
        prev.className = 'thumb-lg wide';
        prev.style.backgroundImage = s.image ? 'url("' + abs(s.image) + '")' : '';
        var lab = document.createElement('label');
        lab.className = 'btn btn--ghost file';
        lab.innerHTML = '<span>تغيير صورة السيكشن</span><input type="file" accept="image/*" hidden>';
        lab.querySelector('input').addEventListener('change', function (e) {
          var f = e.target.files[0]; if (!f) return;
          toast('بيرفع…');
          upload(f).then(function (d) {
            s.image = d.url;
            prev.style.backgroundImage = 'url("' + abs(d.url) + '")';
            toast('اترفعت ✓');
          }).catch(function () { toast('الرفع فشل', true); });
        });
        row.appendChild(prev); row.appendChild(lab);
        wrap.appendChild(row);
      }
      box.appendChild(wrap);
    });
  }

  function renderAll() {
    renderProfile(); renderWork(); renderVideos(); renderTexts(); renderSections();
  }

  /* ---------- uploads ---------- */
  $$('[data-upload]').forEach(function (input) {
    input.addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return;
      var which = input.getAttribute('data-upload');
      toast('بيرفع ' + humanSize(f.size) + '…');
      upload(f, function (p) { if (p < 100) toast('بيرفع… ' + p + '%'); }).then(function (d) {
        content.profile[which] = d.url;
        renderProfile();
        toast('اترفعت ✓ — متنساش تضغط حفظ');
      }).catch(function (err) { toast('الرفع فشل: ' + errMsg(err), true); });
      input.value = '';
    });
  });

  $$('[data-clear]').forEach(function (b) {
    b.addEventListener('click', function () {
      content.profile[b.getAttribute('data-clear')] = '';
      renderProfile();
      toast('اتشالت — متنساش تضغط حفظ');
    });
  });

  $('[data-work-add]').addEventListener('change', function (e) {
    var files = [].slice.call(e.target.files || []);
    if (!files.length) return;
    toast('بيرفع ' + files.length + ' صور…');
    var chain = Promise.resolve();
    files.forEach(function (f) {
      chain = chain.then(function () {
        return upload(f).then(function (d) {
          content.work.push({ id: 'w' + Date.now() + Math.random().toString(36).slice(2, 6), title: '', src: d.url, alt: '' });
        });
      });
    });
    chain.then(function () {
      renderWork();
      toast('اترفعت ✓ — متنساش تضغط حفظ');
    }).catch(function (err) { toast('الرفع فشل: ' + errMsg(err), true); });
    e.target.value = '';
  });

  ['tName:name', 'tRole:role', 'tEmail:email', 'tInsta:instagram', 'tYt:youtube'].forEach(function (pair) {
    var parts = pair.split(':');
    $('#' + parts[0]).addEventListener('input', function (e) {
      content.site[parts[1]] = e.target.value.trim();
    });
  });

  /* ---------- save ---------- */
  $('#saveBtn').addEventListener('click', function () {
    var btn = $('#saveBtn');
    btn.disabled = true;
    toast('بيحفظ…');
    api('/api/content', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(content),
    }).then(function (d) {
      content.updatedAt = d.updatedAt;
      var when = new Date(d.updatedAt);
      $('#savedAt').textContent = 'آخر حفظ: ' + when.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      toast('اتحفظ ✓ — هيظهر على الموقع خلال أقل من دقيقة');
    }).catch(function (e) {
      toast('الحفظ فشل: ' + e.message, true);
    }).then(function () { btn.disabled = false; });
  });

  /* ---------- boot ---------- */
  function showApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    api('/api/content').then(function (d) {
      content = d;
      renderAll();
      if (d.updatedAt) {
        var when = new Date(d.updatedAt);
        if (when.getTime() > 0) $('#savedAt').textContent = 'آخر حفظ: ' + when.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      }
    }).catch(function () { toast('مش قادر أجيب المحتوى', true); });
  }

  api('/api/session').then(function (d) { if (d.ok) showApp(); }).catch(function () {});
})();
