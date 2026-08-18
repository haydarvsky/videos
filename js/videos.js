/* ===== المكتبةُ المرئية: العرضُ والتصفيةُ والبحثُ ونافذةُ المشاهدة ===== */
(function () {
  'use strict';

  var AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  /* تطبيعٌ للبحثِ العربي: إسقاطُ التشكيلِ وتوحيدُ الألفِ والياءِ والتاءِ المربوطة */
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[ً-ْٰـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[‌-‏]/g, '')
      .replace(/\s+/g, ' ').trim();
  }

  var elGrid = document.getElementById('grid'),
    elChips = document.getElementById('chips'),
    elCount = document.getElementById('count'),
    elEmpty = document.getElementById('empty'),
    elQ = document.getElementById('q'),
    elClearQ = document.getElementById('clearQ'),
    sheet = document.getElementById('sheet'),
    sheetInner = document.getElementById('sheetInner');

  var ALL = [], CATS = [], cat = '', q = '', lastFocus = null;

  /* الغلاف: مخصَّصٌ إن رُفِع، وإلا فمن يوتيوب — مع سقوطٍ إلى hqdefault */
  function coverSrc(v) {
    return v.cover ? v.cover : 'https://i.ytimg.com/vi/' + encodeURIComponent(v.id) + '/maxresdefault.jpg';
  }
  var FALLBACK = "this.dataset.fb?this.replaceWith(Object.assign(new Image(),{src:'img/logo-dark.svg',alt:'',style:'width:46%;height:auto;margin:auto;opacity:.5;object-fit:contain'})):(this.dataset.fb=1,this.src='https://i.ytimg.com/vi/'+this.dataset.v+'/hqdefault.jpg')";

  fetch('data/videos.json', { cache: 'no-cache' })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      ALL = (d.videos || []).filter(function (v) { return !v.hidden && v.id; })
        .sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      CATS = d.cats || [];
      chips(); readHash(); render();
    })
    .catch(function () {
      elGrid.innerHTML = '<div class="empty"><b>تعذَّر تحميلُ المكتبة</b>أعِدْ تحديثَ الصفحة بعد قليل.</div>';
    });

  function chips() {
    var counts = {};
    ALL.forEach(function (v) { (v.cats || []).forEach(function (c) { counts[c] = (counts[c] || 0) + 1; }); });
    var keys = CATS.filter(function (c) { return counts[c]; });
    Object.keys(counts).forEach(function (c) { if (keys.indexOf(c) < 0) keys.push(c); });
    if (!keys.length) return;
    elChips.innerHTML = '<button class="chip" type="button" data-c="" aria-pressed="true">الكلّ <b>' + arNum(ALL.length) + '</b></button>'
      + keys.map(function (k) {
        return '<button class="chip" type="button" data-c="' + esc(k) + '" aria-pressed="false">' + esc(k) + ' <b>' + arNum(counts[k]) + '</b></button>';
      }).join('');
    elChips.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      cat = b.dataset.c || '';
      syncChips(); writeHash(); render();
    });
  }
  function syncChips() {
    [].forEach.call(elChips.children, function (c) { c.setAttribute('aria-pressed', String((c.dataset.c || '') === cat)); });
  }

  function cardHtml(v, i) {
    var cats = (v.cats || []).map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('');
    return '<button class="vcard' + (v.featured ? ' big' : '') + '" type="button" data-id="' + esc(v.id) + '" data-in style="--d:' + (Math.min(i, 8) * 55) + 'ms">'
      + '<div class="thumb">'
      + '<img src="' + esc(coverSrc(v)) + '" alt="غلافُ «' + esc(v.title) + '»" loading="lazy" decoding="async"'
      + ' data-v="' + esc(v.id) + '" onerror="' + FALLBACK + '">'
      + '<span class="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></span>'
      + (v.duration ? '<span class="dur">' + esc(v.duration) + '</span>' : '')
      + '</div>'
      + '<div class="vbody">'
      + (cats ? '<div class="cats">' + cats + '</div>' : '')
      + '<h3>' + esc(v.title) + '</h3>'
      + (v.desc ? '<p class="tl">' + esc(v.desc) + '</p>' : '')
      + '<span class="go">شاهدِ المقطع <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></span>'
      + '</div></button>';
  }

  function match(v) {
    if (cat && (v.cats || []).indexOf(cat) < 0) return false;
    if (!q) return true;
    return norm(v.title + ' ' + (v.desc || '') + ' ' + (v.cats || []).join(' ')).indexOf(q) > -1;
  }

  function render() {
    var shown = ALL.filter(match);
    elGrid.innerHTML = shown.map(cardHtml).join('');
    elEmpty.hidden = shown.length > 0;
    elCount.textContent = shown.length
      ? arNum(shown.length) + ' ' + (shown.length === 1 ? 'مقطع' : (shown.length === 2 ? 'مقطعان' : (shown.length <= 10 ? 'مقاطع' : 'مقطعاً')))
      + (cat ? ' في «' + cat + '»' : '')
      + (q ? ' مطابقةٌ للبحث' : '')
      : '';
    reveal();
  }

  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' }) : null;

  function reveal() {
    var fresh = document.querySelectorAll('main [data-in]:not(.in)');
    if (!io) { [].forEach.call(fresh, function (el) { el.classList.add('in'); }); return; }
    [].forEach.call(fresh, function (el) { io.observe(el); });
    setTimeout(function () { [].forEach.call(fresh, function (el) { el.classList.add('in'); }); }, 2600);
  }

  /* ---------- البحث ---------- */
  var qt = null;
  elQ.addEventListener('input', function () {
    elClearQ.hidden = !elQ.value;
    clearTimeout(qt);
    qt = setTimeout(function () { q = norm(elQ.value); render(); }, 140);
  });
  elClearQ.addEventListener('click', function () {
    elQ.value = ''; q = ''; elClearQ.hidden = true; render(); elQ.focus();
  });
  elQ.addEventListener('keydown', function (e) { if (e.key === 'Escape' && elQ.value) elClearQ.click(); });

  /* ---------- الرابطُ المباشر ---------- */
  function readHash() {
    var h = decodeURIComponent((location.hash || '').replace(/^#/, ''));
    if (!h) return;
    var m = /^v=(.+)$/.exec(h);
    if (m) { var v = byId(m[1]); if (v) { setTimeout(function () { open(v, null); }, 60); return; } }
    if (h && h !== 'الكلّ') { cat = h; syncChips(); }
  }
  function writeHash() {
    var t = cat ? '#' + encodeURIComponent(cat) : ' ';
    history.replaceState(null, '', cat ? t : location.pathname + location.search);
  }
  function byId(id) { for (var i = 0; i < ALL.length; i++) if (ALL[i].id === id) return ALL[i]; return null; }

  /* ---------- نافذةُ المشاهدة ---------- */
  elGrid.addEventListener('click', function (e) {
    var c = e.target.closest('.vcard'); if (!c) return;
    var v = byId(c.dataset.id); if (v) open(v, c);
  });

  function open(v, trigger) {
    lastFocus = trigger || null;
    var src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(v.id)
      + '?autoplay=1&rel=0&modestbranding=1&playsinline=1&hl=ar';
    var cats = (v.cats || []).map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('');
    sheetInner.innerHTML =
      '<div class="player"><iframe src="' + esc(src) + '" title="' + esc(v.title) + '"'
      + ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"'
      + ' referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>'
      + '<div class="body">'
      + (cats ? '<div class="cats">' + cats + '</div>' : '')
      + '<h2 id="sheetTitle">' + esc(v.title) + '</h2>'
      + (v.desc ? '<p class="about">' + esc(v.desc) + '</p>' : '')
      + '<div class="acts">'
      + '<a class="yt" href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener">'
      + 'شاهدْ على يوتيوب<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></a>'
      + '<button class="cp" type="button" data-copy="' + esc(v.id) + '">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h10v10H9z"/><path d="M5 15V5h10"/></svg>'
      + '<span>انسخْ رابطَ المقطع</span></button>'
      + '</div></div>';

    sheet.classList.add('open');
    document.body.style.overflow = 'hidden';
    history.replaceState(null, '', '#v=' + encodeURIComponent(v.id));
    var cl = sheet.querySelector('.close'); if (cl) cl.focus();
  }

  function close() {
    sheet.classList.remove('open');
    sheetInner.innerHTML = '';           /* يوقفُ التشغيلَ بإزالةِ الإطار */
    document.body.style.overflow = '';
    writeHash();
    if (lastFocus) lastFocus.focus();
  }

  sheet.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) close(); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet.classList.contains('open')) close(); });

  sheetInner.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]'); if (!b) return;
    var url = 'https://www.youtube.com/watch?v=' + b.dataset.copy;
    var lab = b.querySelector('span');
    var done = function () {
      if (!lab) return;
      var old = lab.textContent; lab.textContent = 'نُسِخ ✓';
      setTimeout(function () { lab.textContent = old; }, 1500);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, done); else done();
  });

  /* ترويسةٌ تدخلُ مع الخطوط */
  var headIns = document.querySelectorAll('.head [data-in]');
  var started = false;
  function enterHead() {
    [].forEach.call(headIns, function (el) { el.classList.add('in'); });
    var r = document.querySelector('.head .rule'); if (r) r.classList.add('in');
    setTimeout(function () { [].forEach.call(headIns, function (el) { el.style.setProperty('--d', '0ms'); }); }, 1400);
  }
  function startOnce() { if (started) return; started = true; requestAnimationFrame(enterHead); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(startOnce);
  setTimeout(startOnce, 900);

  /* شريطُ التقدّم */
  var bar = document.querySelector('.progress i'), ticking = false;
  addEventListener('scroll', function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      var max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min((scrollY || 0) / max, 1) : 0) + ')';
      ticking = false;
    });
  }, { passive: true });
})();
