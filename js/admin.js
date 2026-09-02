/* ===== لوحةُ تحكّم المكتبةِ المرئية ===== */
(function () {
  'use strict';

  var OWNER = 'haydarvsky', REPO = 'videos', BRANCH = 'main';
  var TOKEN_KEY = 'vd_token', DATA_PATH = 'data/videos.json';
  var DEFAULT_CATS = ['الثقافة والأدب', 'التعليم والتدريب', 'التنضيد والتصميم'];

  var MOCK = /[?&]mock=1/.test(location.search);
  var gh = null;
  var state = { videos: [], cats: DEFAULT_CATS.slice(), pending: {}, deletes: [], editing: null, dirty: false };

  var el = {};
  ['gate', 'app', 'token', 'tokenSave', 'tryMock', 'who', 'save', 'dirty', 'mock', 'rows', 'newBtn',
    'edTitle', 'url', 'fetchBtn', 'title', 'desc', 'catbox', 'newCat', 'addCat', 'duration',
    'drop', 'file', 'fname', 'coverBtns', 'dropCover',
    'featured', 'hidden', 'apply', 'cancel', 'del', 'thumbPrev', 'pcard', 'status']
    .forEach(function (k) { el[k] = document.getElementById(k); });

  var AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function say(m, k) {
    el.status.textContent = m; el.status.className = 'status show' + (k ? ' ' + k : '');
    if (k) setTimeout(function () { el.status.className = 'status'; }, 5200);
  }
  function markDirty(v) { state.dirty = v; el.dirty.hidden = !v; el.save.disabled = !v; }

  /* معرّفُ يوتيوب من أيِّ صيغةِ رابط */
  function ytId(s) {
    s = String(s || '').trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    var m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/|shorts\/|v\/))([A-Za-z0-9_-]{11})/);
    return m ? m[1] : '';
  }
  function ytThumb(id) { return 'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg'; }

  /* ---------- الإقلاع ---------- */
  function boot() {
    if (MOCK) return startMock();
    var t = (localStorage.getItem(TOKEN_KEY) || localStorage.getItem('hv_token'));
    if (!t) { el.gate.hidden = false; return; }
    connect(t);
  }
  function startMock() {
    el.mock.hidden = false; el.app.hidden = false;
    el.who.textContent = 'تجربةٌ محلّية — لا يُنشَرُ شيء';
    fetch(DATA_PATH, { cache: 'no-cache' }).then(function (r) { return r.json(); })
      .then(function (d) { take(d); })
      .catch(function () { take(null); });
  }
  function take(d) {
    state.videos = (d && d.videos) || [];
    state.cats = (d && d.cats && d.cats.length) ? d.cats.slice() : DEFAULT_CATS.slice();
    state.videos.forEach(function (v) {
      (v.cats || []).forEach(function (c) { if (state.cats.indexOf(c) < 0) state.cats.push(c); });
    });
    renderRows(); blankForm();
  }
  function connect(token) {
    gh = new GhApi({ owner: OWNER, repo: REPO, branch: BRANCH, token: token });
    say('جارٍ التحقّقُ من الرمز…');
    gh.check().then(function (info) {
      if (!info.canPush) throw new Error('الرمزُ لا يملكُ صلاحيةَ الكتابة');
      localStorage.setItem(TOKEN_KEY, token);
      el.gate.hidden = true; el.app.hidden = false;
      el.who.textContent = (info.user ? info.user + ' · ' : '') + info.repo;
      say('متّصل ✓', 'ok');
      return gh.readText(DATA_PATH).then(function (r) { take(r ? JSON.parse(r.text) : null); });
    }).catch(function (e) {
      el.gate.hidden = false; el.app.hidden = true;
      say('تعذّرَ الاتصال: ' + e.message, 'bad');
    });
  }

  /* ---------- القائمة ---------- */
  function renderRows() {
    if (!state.videos.length) { el.rows.innerHTML = '<p class="hint">لا مقطعَ بعد — ابدأْ بـ«مقطعٌ جديد».</p>'; return; }
    el.rows.innerHTML = state.videos.map(function (v, i) {
      return '<div class="row' + (state.editing === i ? ' sel' : '') + (v.hidden ? ' hid' : '') + '" draggable="true" data-i="' + i + '">'
        + '<span class="grip" title="اسحبْ للترتيب">⠿</span>'
        + '<img class="th" src="' + esc(coverOf(v)) + '" alt="" loading="lazy"'
        + ' onerror="this.src=\'https://i.ytimg.com/vi/' + esc(v.id) + '/hqdefault.jpg\'">'
        + '<span class="tx"><b>' + esc(v.title || '(بلا عنوان)') + '</b>'
        + '<i class="catmini">' + esc((v.cats || []).join(' · ') || '—') + (v.duration ? ' · ' + esc(v.duration) : '') + '</i></span>'
        + '<span class="acts">'
        + '<button class="icobtn star' + (v.featured ? ' star-on' : '') + '" data-act="feat" title="بطاقةٌ عريضة">'
        + '<svg viewBox="0 0 24 24" ' + (v.featured ? 'fill="currentColor" stroke="none"' : '') + '><path d="M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8z"/></svg></button>'
        + '<button class="icobtn" data-act="hide" title="' + (v.hidden ? 'أظهرْ' : 'أخفِ') + '">'
        + (v.hidden
          ? '<svg viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 5.3A8 8 0 0 1 21 12a17 17 0 0 1-2.2 2.8M6.2 6.6A16 16 0 0 0 3 12a8 8 0 0 0 11 6.6"/></svg>'
          : '<svg viewBox="0 0 24 24"><path d="M3 12s3.6-6 9-6 9 6 9 6-3.6 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/></svg>')
        + '</button>'
        + '<button class="icobtn" data-act="edit" title="عدّلْ"><svg viewBox="0 0 24 24"><path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button>'
        + '<button class="icobtn del" data-act="del" title="احذفْ"><svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13"/></svg></button>'
        + '</span></div>';
    }).join('');
  }
  function coverOf(v) {
    if (!v.cover) return v.id ? ytThumb(v.id) : '';
    var p = state.pending[v.cover];
    return p && p.base64 ? 'data:image/jpeg;base64,' + p.base64 : v.cover;
  }

  el.rows.addEventListener('click', function (e) {
    var row = e.target.closest('.row'); if (!row) return;
    var i = +row.dataset.i, btn = e.target.closest('[data-act]'), act = btn && btn.dataset.act;
    if (act === 'feat') { state.videos.forEach(function (v, k) { v.featured = (k === i) ? !v.featured : false; }); markDirty(true); renderRows(); return; }
    if (act === 'hide') { state.videos[i].hidden = !state.videos[i].hidden; markDirty(true); renderRows(); return; }
    if (act === 'del') {
      var v = state.videos[i];
      if (!confirm('حذفُ «' + (v.title || '') + '» من المكتبة؟')) return;
      if (v.cover && !/^https?:/.test(v.cover)) state.deletes.push(v.cover);
      state.videos.splice(i, 1); order(); state.editing = null; markDirty(true); renderRows(); blankForm(); return;
    }
    edit(i);
  });

  var dragI = null;
  el.rows.addEventListener('dragstart', function (e) { var r = e.target.closest('.row'); if (!r) return; dragI = +r.dataset.i; r.classList.add('drag'); });
  el.rows.addEventListener('dragover', function (e) {
    e.preventDefault(); var r = e.target.closest('.row'); if (!r) return;
    [].forEach.call(el.rows.children, function (c) { c.classList.remove('over'); }); r.classList.add('over');
  });
  el.rows.addEventListener('drop', function (e) {
    e.preventDefault(); var r = e.target.closest('.row'); if (!r || dragI == null) return;
    var m = state.videos.splice(dragI, 1)[0]; state.videos.splice(+r.dataset.i, 0, m);
    order(); dragI = null; markDirty(true); renderRows();
  });
  el.rows.addEventListener('dragend', function () { [].forEach.call(el.rows.children, function (c) { c.classList.remove('drag', 'over'); }); dragI = null; });
  function order() { state.videos.forEach(function (v, i) { v.order = i; }); }

  /* ---------- المحرّر ---------- */
  var draft = null, cats = [];

  function blank() {
    return { id: '', title: '', desc: '', cats: [], cover: '', duration: '', featured: false, hidden: false, order: state.videos.length };
  }
  function blankForm() { state.editing = null; draft = blank(); fill(); renderRows(); }
  function edit(i) { state.editing = i; draft = JSON.parse(JSON.stringify(state.videos[i])); fill(); renderRows(); }

  function fill() {
    el.edTitle.textContent = state.editing == null ? 'مقطعٌ جديد' : 'تعديلُ مقطع';
    el.del.hidden = state.editing == null;
    el.url.value = draft.id ? 'https://www.youtube.com/watch?v=' + draft.id : '';
    el.title.value = draft.title || '';
    el.desc.value = draft.desc || '';
    el.duration.value = draft.duration || '';
    el.featured.checked = !!draft.featured;
    el.hidden.checked = !!draft.hidden;
    cats = (draft.cats || []).slice();
    renderCats();
    showCover();
    preview();
  }

  function renderCats() {
    el.catbox.innerHTML = state.cats.map(function (c, i) {
      return '<label><input type="checkbox" value="' + esc(c) + '"' + (cats.indexOf(c) > -1 ? ' checked' : '') + '>' + esc(c) + '</label>';
    }).join('');
  }
  el.catbox.addEventListener('change', function (e) {
    var inp = e.target.closest('input'); if (!inp) return;
    var v = inp.value, k = cats.indexOf(v);
    if (inp.checked && k < 0) cats.push(v);
    if (!inp.checked && k > -1) cats.splice(k, 1);
    markDirty(true); preview();
  });
  el.addCat.addEventListener('click', function () {
    var c = el.newCat.value.trim(); if (!c) return;
    if (state.cats.indexOf(c) < 0) state.cats.push(c);
    if (cats.indexOf(c) < 0) cats.push(c);
    el.newCat.value = ''; renderCats(); markDirty(true); preview();
    say('أُضيفَ تصنيفُ «' + c + '»', 'ok');
  });
  el.newCat.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); el.addCat.click(); } });

  /* جلبُ العنوانِ والغلافِ من يوتيوب */
  function fetchMeta() {
    var id = ytId(el.url.value);
    if (!id) { el.url.classList.add('err'); say('رابطُ يوتيوب غيرُ مفهوم', 'bad'); return; }
    el.url.classList.remove('err');
    draft.id = id; showCover(); preview();
    say('جارٍ جلبُ بياناتِ المقطع…');
    var u = 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id);
    fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        var t = String(d.title || '').replace(/\s*[-–|]\s*حيدر المعاتيق\s*$/, '').trim();
        if (t && !el.title.value.trim()) el.title.value = t;
        markDirty(true); preview();
        say('جُلِبَ العنوانُ والغلاف ✓ — اكتبِ النبذةَ واختر التصنيفات', 'ok');
      })
      .catch(function () {
        preview();
        say('أُخِذَ الغلافُ من يوتيوب، لكنِ العنوانُ لم يُجلَبْ — اكتبْه يدوياً', 'bad');
      });
  }
  el.fetchBtn.addEventListener('click', fetchMeta);
  el.url.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); fetchMeta(); } });
  el.url.addEventListener('input', function () {
    var id = ytId(el.url.value);
    if (id && id !== draft.id) { draft.id = id; showCover(); preview(); markDirty(true); }
  });
  /* لصقٌ مباشرٌ يجلبُ فوراً */
  el.url.addEventListener('paste', function () { setTimeout(function () { if (ytId(el.url.value)) fetchMeta(); }, 30); });

  /* ---------- الغلاف ---------- */
  function showCover() {
    var custom = !!draft.cover;
    el.fname.hidden = !custom;
    el.fname.textContent = custom ? 'غلافٌ مخصَّص: ' + draft.cover : '';
    el.drop.classList.toggle('has', custom);
    el.coverBtns.hidden = !custom;
  }
  el.drop.addEventListener('click', function () { el.file.click(); });
  el.drop.addEventListener('dragover', function (e) { e.preventDefault(); el.drop.classList.add('on'); });
  el.drop.addEventListener('dragleave', function () { el.drop.classList.remove('on'); });
  el.drop.addEventListener('drop', function (e) {
    e.preventDefault(); el.drop.classList.remove('on');
    var f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) takeCover(f);
  });
  el.file.addEventListener('change', function () { if (el.file.files[0]) takeCover(el.file.files[0]); });
  el.dropCover.addEventListener('click', function () {
    if (draft.cover && !/^https?:/.test(draft.cover)) state.deletes.push(draft.cover);
    draft.cover = ''; showCover(); markDirty(true); preview();
    say('عادَ غلافُ يوتيوب', 'ok');
  });

  function takeCover(f) {
    read();
    var id = draft.id || ('v' + Date.now());
    ImgTools.compress(f, { maxEdge: 1280, quality: 0.86, type: 'image/jpeg' })
      .then(function (r) {
        var path = 'covers/' + id + '.jpg';
        state.pending[path] = { base64: r.base64 };
        draft.cover = path;
        showCover(); markDirty(true); preview();
        say('جُهِّزَ الغلافُ (' + ImgTools.fmtSize(r.size) + ') — يُرفَعُ مع الحفظ', 'ok');
      })
      .catch(function () { say('تعذّرَ تجهيزُ الصورة', 'bad'); });
  }

  /* ---------- المعاينة ---------- */
  function read() {
    draft.id = ytId(el.url.value) || draft.id;
    draft.title = el.title.value.trim();
    draft.desc = el.desc.value.trim();
    draft.duration = el.duration.value.trim();
    draft.cats = cats.slice();
    draft.featured = el.featured.checked;
    draft.hidden = el.hidden.checked;
  }
  function preview() {
    read();
    var src = coverOf(draft);
    el.thumbPrev.innerHTML = src
      ? '<img src="' + esc(src) + '" alt="" onerror="this.src=\'https://i.ytimg.com/vi/' + esc(draft.id) + '/hqdefault.jpg\'">'
      + (draft.duration ? '<span class="badge">' + esc(draft.duration) + '</span>' : '')
      : '<span class="ph">ألصقْ رابطَ يوتيوب ليظهرَ الغلاف</span>';
    el.pcard.innerHTML =
      (draft.cats.length ? '<div class="k">' + esc(draft.cats.join(' · ')) + '</div>' : '')
      + '<h4>' + esc(draft.title || 'اسمُ المقطع') + '</h4>'
      + (draft.desc ? '<p class="t">' + esc(draft.desc.slice(0, 220)) + (draft.desc.length > 220 ? '…' : '') + '</p>' : '')
      + (draft.id ? '<div class="m" dir="ltr">youtube.com/watch?v=' + esc(draft.id) + '</div>' : '');
  }
  ['title', 'desc', 'duration'].forEach(function (k) { el[k].addEventListener('input', preview); });
  el.featured.addEventListener('change', preview);
  el.hidden.addEventListener('change', preview);

  /* ---------- الإثبات ---------- */
  el.apply.addEventListener('click', function () {
    read();
    if (!draft.id) { el.url.classList.add('err'); el.url.focus(); say('رابطُ يوتيوب مطلوب', 'bad'); return; }
    if (!draft.title) { el.title.classList.add('err'); el.title.focus(); say('اسمُ المقطعِ مطلوب', 'bad'); return; }
    el.url.classList.remove('err'); el.title.classList.remove('err');
    var dup = -1;
    state.videos.forEach(function (v, i) { if (v.id === draft.id && i !== state.editing) dup = i; });
    if (dup > -1) { say('هذا المقطعُ موجودٌ في القائمة أصلاً', 'bad'); edit(dup); return; }
    if (draft.featured) state.videos.forEach(function (v) { v.featured = false; });
    if (state.editing == null) { state.videos.push(draft); state.editing = state.videos.length - 1; }
    else state.videos[state.editing] = draft;
    order(); markDirty(true); renderRows();
    draft = JSON.parse(JSON.stringify(state.videos[state.editing]));
    el.edTitle.textContent = 'تعديلُ مقطع'; el.del.hidden = false;
    say('أُثبِتَ في القائمة — اضغطْ «حفظٌ ونشر» ليظهرَ في المكتبة', 'ok');
  });
  el.cancel.addEventListener('click', blankForm);
  el.newBtn.addEventListener('click', blankForm);
  el.del.addEventListener('click', function () {
    if (state.editing == null) return;
    var v = state.videos[state.editing];
    if (!confirm('حذفُ «' + (v.title || '') + '»؟')) return;
    if (v.cover && !/^https?:/.test(v.cover)) state.deletes.push(v.cover);
    state.videos.splice(state.editing, 1); order(); state.editing = null; markDirty(true); renderRows(); blankForm();
  });

  /* ---------- الحفظُ ---------- */
  el.save.addEventListener('click', function () {
    if (MOCK) {
      say('وضعُ التجربة: كان سيُنشَرُ ' + arNum(Object.keys(state.pending).length + 1) + ' ملفاً و'
        + arNum(state.videos.length) + ' مقطعاً', 'ok');
      markDirty(false); return;
    }
    if (!gh) return;
    el.save.disabled = true; order();
    var payload = { updated: new Date().toISOString().slice(0, 10), cats: state.cats, videos: state.videos };
    var files = [{ path: DATA_PATH, text: JSON.stringify(payload, null, 2) + '\n' }];
    Object.keys(state.pending).forEach(function (p) {
      var v = state.pending[p];
      files.push(v.base64 != null ? { path: p, base64: v.base64 } : { path: p, text: v.text });
    });
    gh.commit({
      message: 'المكتبةُ المرئية: تحديثُ البيانات' + (files.length > 1 ? ' ورفعُ ' + (files.length - 1) + ' غلافاً' : ''),
      files: files, deletes: state.deletes.slice(),
      onProgress: function (p) {
        if (p.stage === 'upload') say('رفعُ الملفات… ' + arNum(p.done) + '/' + arNum(p.total));
        else if (p.stage === 'tree') say('بناءُ الشجرة…');
        else if (p.stage === 'commit') say('تسجيلُ الالتزام…');
      }
    }).then(function () {
      state.pending = {}; state.deletes = []; markDirty(false);
      say('نُشِرَ ✓ تظهرُ المكتبةُ المحدَّثةُ بعد نحوِ دقيقة', 'ok');
    }).catch(function (e) {
      el.save.disabled = false; say('فشلَ النشر: ' + e.message, 'bad');
    });
  });

  addEventListener('beforeunload', function (e) { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });

  el.tokenSave.addEventListener('click', function () {
    var t = el.token.value.trim(); if (!t) { el.token.classList.add('err'); return; }
    el.token.classList.remove('err'); connect(t);
  });
  el.token.addEventListener('keydown', function (e) { if (e.key === 'Enter') el.tokenSave.click(); });
  el.tryMock.addEventListener('click', function () { location.search = '?mock=1'; });

  boot();
})();
