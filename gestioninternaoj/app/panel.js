/* OMODA | JAECOO · Panel de contenidos
   Edita textos e imágenes de las páginas publicadas. El diseño no se toca: cada campo
   corresponde a un elemento marcado con data-cms (texto) o data-id (imagen). */
(function () {
  'use strict';
  var app = document.getElementById('app');
  if (!app) return;
  var ROOT = app.getAttribute('data-root') || '/';
  var API = app.getAttribute('data-api') || '/api/panel';
  var DEMO = !!window.OJ_DEMO;
  var PREV = {};   // fotos subidas en esta sesión (para la vista previa mientras la web se publica)

  var S = { pend: [], schema: null, textos: {}, imgs: {}, page: 0, dirty: {}, saving: false, device: 'd', q: '', news: [], draft: null };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plain(h) { var d = document.createElement('div'); d.innerHTML = String(h).replace(/<br\s*\/?>/gi, ' '); return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  function el(tag, attrs, html) { var e = document.createElement(tag); if (attrs) for (var k in attrs) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); } if (html != null) e.innerHTML = html; return e; }
  function ojName(text) { return esc(text).replace(/OMODA\s*\|\s*JAECOO/g, '<span class="oj-name">OMODA <span class="oj-bar">|</span> JAECOO</span>'); }
  var BAR = /OMODA(?:\s|&nbsp;| )*\|(?:\s|&nbsp;| )*JAECOO/g;
  function redBar(h) { return String(h).split(/(<[^>]+>)/).map(function (p, i) { return i % 2 ? p : p.replace(BAR, '<span class="oj-name">OMODA <span class="oj-bar">|</span> JAECOO</span>'); }).join(''); }

  // ---------------------------------------------------------------- API (real o demostración)
  function req(method, a, body, query) {
    if (DEMO) return Demo.req(method, a, body);
    var o = { method: method, credentials: 'same-origin', headers: { 'X-OJ': '1' } };
    if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(API + '/' + a + (query ? '?' + query : ''), o).then(function (r) {
      return r.json().catch(function () { return { error: r.status === 404 ? 'El panel todavía no está activo en el hosting (falta publicar la carpeta api).' : 'Respuesta inesperada del servidor (' + r.status + ').' }; }).then(function (j) {
        if (r.status === 401 && j.login) { expired(); throw Object.assign(new Error(j.error), { login: true }); }
        if (!r.ok || j.error) throw new Error(j.error || ('Error ' + r.status));
        return j;
      });
    });
  }
  function src_(u) { return !u ? '' : (/^(blob|data):|^\//.test(u) ? u : ROOT + u); }

  // ---------------------------------------------------------------- estructura
  app.innerHTML =
    '<header class="top">' +
      '<a class="top-logo" href="' + esc(ROOT) + '" target="_blank" rel="noopener" title="Abrir el sitio"><img src="' + esc(ROOT) + 'assets/img/logos/omodajaecoo-negro.svg" alt="OMODA | JAECOO" width="3874" height="232"></a>' +
      '<span class="top-t">Panel de contenidos</span><span class="pub" id="pub" role="status" hidden></span>' +
      '<nav class="top-act">' +
        '<button type="button" class="lnk" data-act="registro">Cambios recientes</button>' +
        '<button type="button" class="lnk" data-act="clave">Contraseña</button>' +
        '<button type="button" class="lnk" data-act="salir">Salir</button>' +
      '</nav>' +
    '</header>' +
    '<div class="grid">' +
      '<aside class="side">' +
        '<label class="search"><span class="sr">Buscar un texto</span><input type="search" id="q" placeholder="Buscar un texto en todo el sitio" autocomplete="off"></label>' +
        '<div id="pages" class="pages" role="list"></div>' +
      '</aside>' +
      '<section class="ed" id="ed" aria-live="polite"><p class="mute loading">Cargando contenidos…</p></section>' +
      '<section class="pv" id="pv">' +
        '<div class="pv-bar"><span class="pv-t">Vista previa</span>' +
          '<div class="seg" role="group" aria-label="Tamaño de pantalla"><button type="button" data-dev="d" aria-pressed="true">Escritorio</button><button type="button" data-dev="m" aria-pressed="false">Celular</button></div>' +
          '<a class="lnk" id="pvopen" href="#" target="_blank" rel="noopener">Abrir página</a>' +
          '<button type="button" class="lnk pv-close" data-act="pv-close">Cerrar</button></div>' +
        '<div class="pv-frame"><iframe id="frame" title="Vista previa de la página"></iframe></div>' +
        '<p class="pv-help">Haga clic sobre un texto o una imagen de la vista previa para editarlo.</p>' +
      '</section>' +
    '</div>' +
    '<button type="button" class="pv-open btn sm" data-act="pv-show">Ver vista previa</button>' +
    '<div class="savebar" id="savebar" hidden><span id="savecount"></span><button type="button" class="btn line sm" data-act="discard-all">Descartar</button><button type="button" class="btn sm" data-act="save-all">Guardar y publicar</button></div>' +
    '<div class="toast" id="toast" role="status" hidden></div>' +
    '<dialog id="dlg"></dialog>';

  var frame = $('#frame'), ed = $('#ed');
  /** En «Escritorio» la página se dibuja a 1280 px y se reduce para caber en la columna, como en una pantalla real. */
  function fit() {
    var box = $('.pv-frame'), W = box.clientWidth - 28, H = box.clientHeight - 28;
    if (S.device === 'm' || W <= 0) { frame.style.cssText = ''; box.style.justifyItems = ''; return; }
    var k = Math.min(1, W / 1280);
    frame.style.cssText = 'width:1280px;height:' + (H / k) + 'px;transform:scale(' + k + ');transform-origin:0 0;margin:0 ' + (-(1280 - 1280 * k)) + 'px ' + (-(H / k - H)) + 'px 0;transition:none';
    box.style.justifyItems = 'start';
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe($('.pv-frame'));

  // ---------------------------------------------------------------- carga
  function load() {
    return req('GET', 'estado').then(function (j) {
      S.schema = j.schema; S.textos = j.textos || {}; S.imgs = j.imagenes || {}; S.news = j.noticias || []; S.draft = null; S.maxUpload = j.max_upload || 31457280;
      var h = (location.hash || '').replace('#', '');
      var i = S.schema.pages.findIndex(function (p, k) { return k > 0 && p.file === h; });
      S.page = h === 'sitio' ? 0 : (i > 0 ? i : 1);
      if (h === 'noticias' && S.schema.news) { S.page = S.schema.pages.findIndex(isNewsPage); S.newsOnly = true; }
      renderPages(); renderPage();
      showApp();
    }).catch(function (e) { if (!e.login) { showApp(); ed.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; } });
  }

  function textVal(k) { return Object.prototype.hasOwnProperty.call(S.textos, k) ? S.textos[k] : S.schema.texts[k].default; }
  function pageCount(p) { var n = 0; p.sections.forEach(function (s) { n += s.fields.length; }); return n + (p.seo || []).length + (isNewsPage(p) ? S.news.length : 0); }
  function isNewsPage(p) { return !p.global && S.schema.news && S.schema.news.page === p.file; }

  function renderPages() {
    var box = $('#pages'); box.innerHTML = '';
    S.schema.pages.forEach(function (p, i) {
      var b = el('button', { type: 'button', class: 'pg' + (i === S.page && !S.newsOnly ? ' on' : '') + (p.global ? ' glob' : ''), 'data-i': i, role: 'listitem' },
        '<span>' + ojName(p.name) + '</span><small>' + pageCount(p) + '</small>');
      box.appendChild(b);
      if (p.global && S.schema.news) box.appendChild(el('button', { type: 'button', class: 'pg pg-news' + (S.newsOnly ? ' on' : ''), role: 'listitem' }, '<span>Noticias</span><small>' + newsList().length + '</small>'));
    });
  }

  // ---------------------------------------------------------------- página
  function fieldHTML(f, si, fi) {
    if (f.type === 'img') {
      var im = S.schema.images[f.id] || {}, st = S.imgs[f.id] || {};
      var src = PREV[f.id] || src_(st.url);
      var where = im.pages && im.pages.length > 1 ? '<span class="rep">Se usa en ' + im.pages.length + ' páginas</span>' : '';
      return '<div class="fld img" data-img="' + esc(f.id) + '" tabindex="-1">' +
        '<div class="thumb' + (im.cut ? ' cut' : '') + '" style="aspect-ratio:' + (im.w || 16) + '/' + (im.h || 9) + '">' +
          (src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : '<span class="phx"><b>Pendiente</b>' + esc(f.id) + '</span>') + '</div>' +
        '<div class="img-info"><div class="lbl">Imagen' + (f.variant ? ' · versión ' + esc(f.variant) : '') + ' <code>' + esc(f.id) + '</code>' + where + '</div>' +
          '<p class="mute small">' + esc(im.desc || '') + '</p>' +
          '<p class="small">Medida ideal: <b>' + (im.w || '?') + ' × ' + (im.h || '?') + ' px</b>' + (im.cut ? ' · PNG o WebP sin fondo' : ' · JPG, PNG o WebP') + '</p>' +
          '<div class="acts"><label class="btn sm">Cambiar imagen<input type="file" accept="image/jpeg,image/png,image/webp" data-up="' + esc(f.id) + '" hidden></label>' +
          (st.orig ? '<button type="button" class="lnk" data-act="img-orig" data-id="' + esc(f.id) + '">Restaurar original</button>' : '') + '</div>' +
          '<div class="prog" hidden><i></i></div></div></div>';
    }
    var t = S.schema.texts[f.k]; if (!t) return '';
    var v = textVal(f.k), changed = Object.prototype.hasOwnProperty.call(S.textos, f.k);
    var rep = t.pages.length > 1 ? '<span class="rep" title="Al guardar cambia en todas">Se repite en ' + t.pages.length + ' páginas</span>' : '';
    var tag = /^h[1-6]$/.test(t.tag) ? ' t-h' : (t.inline ? ' t-in' : '');
    return '<div class="fld txt' + (changed ? ' changed' : '') + '" data-k="' + esc(f.k) + '">' +
      '<div class="lbl">' + esc(t.label) + rep + (changed ? '<span class="tagc">Editado</span>' : '') + '</div>' +
      '<div class="box' + tag + '" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="' + (t.inline ? 'false' : 'true') + '" aria-label="' + esc(t.label) + '">' + v + '</div>' +
      '<div class="acts"><button type="button" class="btn sm" data-act="save" hidden>Guardar</button><button type="button" class="lnk" data-act="discard" hidden>Descartar</button>' +
      (changed ? '<button type="button" class="lnk" data-act="reset">Restaurar original</button>' : '') + '</div></div>';
  }
  function seoHTML(k) {
    var t = S.schema.texts[k]; if (!t) return '';
    var v = textVal(k), max = /title$/.test(k) ? 60 : 155, changed = Object.prototype.hasOwnProperty.call(S.textos, k);
    return '<div class="fld txt seo' + (changed ? ' changed' : '') + '" data-k="' + esc(k) + '"><div class="lbl">' + esc(t.label) + (changed ? '<span class="tagc">Editado</span>' : '') + '</div>' +
      '<textarea class="box" rows="' + (max > 60 ? 3 : 1) + '" maxlength="320" data-max="' + max + '">' + esc(v) + '</textarea>' +
      '<div class="acts"><span class="cnt small mute"></span><button type="button" class="btn sm" data-act="save" hidden>Guardar</button><button type="button" class="lnk" data-act="discard" hidden>Descartar</button>' +
      (changed ? '<button type="button" class="lnk" data-act="reset">Restaurar original</button>' : '') + '</div></div>';
  }

  function renderPage(focus) {
    var p = S.schema.pages[S.page];
    if (S.newsOnly && isNewsPage(p)) {
      ed.innerHTML = '<div class="ed-head"><h1>Noticias</h1><p class="mute">Se muestran al final de la página Nosotros. Agregue, edite o elimine noticias y elija su categoría; luego presione «Guardar y publicar noticias».</p></div>' + newsHTML();
      ed.scrollTop = 0; location.hash = 'noticias'; loadFrame(p.file, frameFile === p.file); updBar(); return;
    }
    S.newsOnly = false;
    var h = '<div class="ed-head"><h1>' + ojName(p.name) + '</h1>' +
      '<p class="mute">' + (p.global ? 'Menú superior, pie de página y avisos: lo que cambie aquí se actualiza en todas las páginas.' :
        'Las secciones están en el mismo orden que en la página. Solo se editan textos e imágenes: el diseño se mantiene.') + '</p></div>';
    p.sections.forEach(function (s, si) {
      h += '<details class="sec" open data-si="' + si + '"><summary><span class="n">' + String(si + 1).padStart(2, '0') + '</span><span class="st">' + ojName(s.label) + '</span><small>' + s.fields.length + '</small></summary><div class="fields">';
      s.fields.forEach(function (f, fi) { h += fieldHTML(f, si, fi); });
      h += '</div></details>';
      if (isNewsPage(p) && (s.label === 'Noticias' || si === p.sections.length - 1) && h.indexOf('data-news-sec') < 0) h += newsHTML();
    });
    if (p.seo && p.seo.length) {
      h += '<details class="sec seo-sec"><summary><span class="n">G</span><span class="st">Cómo aparece en Google</span><small>2</small></summary><div class="fields">' +
        '<div class="serp"><b id="serp-t"></b><span class="url">omodajaecoo.ec/' + (p.file === 'index.html' ? '' : esc(p.file)) + '</span><span id="serp-d"></span></div>' +
        p.seo.map(seoHTML).join('') + '</div></details>';
    }
    ed.innerHTML = h; ed.scrollTop = 0;
    // reaplicar cambios sin guardar de esta página
    $$('.fld.txt', ed).forEach(function (f) {
      var k = f.getAttribute('data-k');
      if (S.dirty[k] != null) { var b = $('.box', f); if (b.tagName === 'TEXTAREA') b.value = S.dirty[k]; else b.innerHTML = S.dirty[k]; markDirty(f, true); }
    });
    updSeo(); $$('textarea.box', ed).forEach(count); updBar();
    location.hash = S.page === 0 ? 'sitio' : p.file;
    loadFrame(p.file, frameFile === p.file);
    if (focus) setTimeout(function () { focusField(focus); }, 30);
  }

  function updSeo() {
    var p = S.schema.pages[S.page]; if (!p.seo || !p.seo.length) return;
    var t = $('[data-k="' + p.seo[0] + '"] .box', ed), d = $('[data-k="' + p.seo[1] + '"] .box', ed);
    if ($('#serp-t')) $('#serp-t').textContent = t ? t.value : '';
    if ($('#serp-d')) $('#serp-d').textContent = d ? d.value : '';
  }
  function count(ta) { var c = ta.parentNode.querySelector('.cnt'), m = +ta.getAttribute('data-max'); if (c) { c.textContent = ta.value.length + ' / ' + m + ' caracteres recomendados'; c.classList.toggle('over', ta.value.length > m); } }

  // ---------------------------------------------------------------- vista previa
  var frameFile = '';
  function loadFrame(file, keepScroll) {
    var y = 0;
    try { y = keepScroll ? frame.contentWindow.scrollY : 0; } catch (e) { }
    frameFile = file;
    $('#pvopen').href = ROOT + (file === 'index.html' ? '' : file);
    frame.onload = function () { prepFrame(); if (y) try { frame.contentWindow.scrollTo(0, y); } catch (e) { } };
    frame.src = ROOT + file + (DEMO ? '' : '?panel=' + Date.now());
  }
  function fdoc() { try { return frame.contentDocument; } catch (e) { return null; } }
  function prepFrame() {
    var d = fdoc(); if (!d || !d.body) return;
    var st = d.createElement('style');
    st.textContent = '[data-cms],[data-id]{cursor:pointer}[data-cms]:hover,[data-id]:hover{outline:2px dashed #67b0c4;outline-offset:3px}.ojp-sel{outline:2px solid #2f7a8e!important;outline-offset:3px}.notice{display:none!important}#cookie:not(.ojp-show){display:none!important}';
    d.head.appendChild(st);
    if (DEMO) Demo.paint(d);
    else paintSaved(d);
    Object.keys(S.dirty).forEach(function (k) { livePaint(k, S.dirty[k]); });
    if (frameFile === (S.schema.news || {}).page) setTimeout(newsPreview, 50);
    d.addEventListener('click', function (ev) {
      var nc = ev.target.closest('[data-news]');
      var t = nc ? null : ev.target.closest('[data-cms],[data-id]');
      var a = ev.target.closest('a,button,summary,label');
      if ((a && !ev.target.closest('.chip,#moreBtn')) || t || nc) { ev.preventDefault(); ev.stopPropagation(); }
      if (nc) return jumpNews(+nc.getAttribute('data-news'));
      if (!t) return;
      var k = t.getAttribute('data-cms'), id = t.getAttribute('data-id');
      jumpTo(k ? { k: k } : { id: id });
    }, true);
    d.addEventListener('submit', function (ev) { ev.preventDefault(); }, true);
  }
  /** La web publicada tarda unos minutos en actualizarse: la vista previa muestra ya lo guardado. */
  function paintSaved(d) {
    Object.keys(S.textos).forEach(function (k) {
      if (/^seo:/.test(k)) return;
      Array.prototype.forEach.call(d.querySelectorAll('[data-cms="' + k + '"]'), function (e) { e.innerHTML = redBar(S.textos[k]); });
    });
    Object.keys(PREV).forEach(function (id) {
      if (!/^[A-Z0-9-]+$/.test(id)) return;
      Array.prototype.forEach.call(d.querySelectorAll('img[data-id="' + id + '"]'), function (e) {
        e.src = PREV[id]; e.removeAttribute('srcset');
        var pic = e.parentNode; if (pic && pic.tagName === 'PICTURE') Array.prototype.forEach.call(pic.querySelectorAll('source'), function (x) { x.srcset = PREV[id]; });
      });
    });
  }
  function frameEls(sel) { var d = fdoc(); return d ? Array.prototype.slice.call(d.querySelectorAll(sel)) : []; }
  function highlight(sel) {
    frameEls('.ojp-sel').forEach(function (e) { e.classList.remove('ojp-sel'); });
    var els = frameEls(sel); if (!els.length) return;
    frameEls('#cookie').forEach(function (c) { c.classList.toggle('ojp-show', els.some(function (e) { return c.contains(e); })); });
    els.forEach(function (e) { e.classList.add('ojp-sel'); });
    var vis = els.find(function (e) { return e.getClientRects().length; });
    if (vis) vis.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function livePaint(k, v) {
    if (/^seo:/.test(k)) return;
    frameEls('[data-cms="' + k + '"]').forEach(function (e) { e.innerHTML = redBar(v); e.classList.add('ojp-sel'); });
  }

  /** Lleva al campo (puede estar en otra página o en «Todo el sitio»). */
  function jumpTo(f) {
    var sel = f.k ? '[data-k="' + f.k + '"]' : '[data-img="' + f.id + '"]';
    if ($(sel, ed)) return focusField(sel);
    var target = S.schema.pages.findIndex(function (p) { return p.sections.some(function (s) { return s.fields.some(function (x) { return f.k ? x.k === f.k : x.id === f.id; }); }); });
    if (target < 0) return toast('Ese elemento no es editable.');
    S.page = target; renderPages(); renderPage(sel);
  }
  function jumpNews(i) {
    var pi = S.schema.pages.findIndex(function (p) { return isNewsPage(p); });
    var go = function () { var it = $('.news-item[data-ni="' + i + '"]', ed); if (!it) return; $$('.fld.sel', ed).forEach(function (x) { x.classList.remove('sel'); }); it.classList.add('sel'); it.scrollIntoView({ block: 'center', behavior: 'smooth' }); highlight('[data-news="' + i + '"]'); };
    if (pi !== S.page || !S.newsOnly) { S.page = pi; S.newsOnly = true; renderPages(); renderPage(); setTimeout(go, 60); } else go();
  }
  function focusField(sel) {
    var f = $(sel, ed); if (!f) return;
    var det = f.closest('details'); if (det) det.open = true;
    $$('.fld.sel', ed).forEach(function (x) { x.classList.remove('sel'); });
    f.classList.add('sel');
    f.scrollIntoView({ block: 'center', behavior: 'smooth' });
    var b = $('.box', f); if (b) b.focus({ preventScroll: true }); else f.focus({ preventScroll: true });
    highlightFor(f);
  }
  function highlightFor(f) {
    var k = f.getAttribute('data-k'), id = f.getAttribute('data-img'), ni = f.getAttribute('data-ni');
    if (ni != null) highlight('[data-news="' + ni + '"]');
    else if (k && !/^seo:/.test(k)) highlight('[data-cms="' + k + '"]');
    else if (id) highlight('[data-id="' + id + '"]');
  }

  // ---------------------------------------------------------------- edición de textos
  function boxVal(f) { var b = $('.box', f); return b.tagName === 'TEXTAREA' ? b.value : b.innerHTML; }
  function norm(h) { return String(h).replace(/&nbsp;| /g, ' ').replace(/<br\s*\/?>/gi, '<br>').replace(/\s+/g, ' ').replace(/^(\s|<br>)+|(\s|<br>)+$/g, ''); }
  function markDirty(f, on) {
    f.classList.toggle('dirty', on);
    $$('[data-act="save"],[data-act="discard"]', f).forEach(function (b) { b.hidden = !on; });
    updBar();
  }
  function onInput(f) {
    var k = f.getAttribute('data-k'), v = boxVal(f);
    var same = norm(v) === norm(textVal(k));
    if (same) delete S.dirty[k]; else S.dirty[k] = v;
    markDirty(f, !same);
    livePaint(k, same ? textVal(k) : v);
    if (/^seo:/.test(k)) { updSeo(); count($('.box', f)); }
  }
  function updBar() {
    var n = Object.keys(S.dirty).length + (S.draft ? 1 : 0);
    $('#savebar').hidden = !n;
    $('#savecount').textContent = n === 1 ? '1 cambio sin publicar' : n + ' cambios sin publicar';
  }
  function save(keys, reset) {
    if (S.saving || !keys.length) return Promise.resolve();
    var items = keys.map(function (k) { return reset ? { k: k, reset: true } : { k: k, v: S.dirty[k] }; });
    S.saving = true; document.body.classList.add('busy');
    return req('POST', 'texto', { items: items }).then(function (j) {
      Object.keys(j.res || {}).forEach(function (k) {
        var r = j.res[k];
        if (reset || norm(r.value) === norm(S.schema.texts[k].default)) delete S.textos[k]; else S.textos[k] = r.value;
        delete S.dirty[k];
      });
      var n = Object.keys(j.res || {}).length;
      published(j);
      toast(reset ? 'Texto original restaurado. Se verá en la web en unos minutos.' : (n === 1 ? 'Cambio guardado. Se verá en la web en unos minutos.' : n + ' cambios guardados. Se verán en la web en unos minutos.'));
      var sc = ed.scrollTop; renderPage(); ed.scrollTop = sc; renderPages(); updBar();
    }).catch(function (e) { toast(e.message, true); }).then(function () { S.saving = false; document.body.classList.remove('busy'); });
  }

  ed.addEventListener('input', function (ev) { var f = ev.target.closest('.fld.txt'); if (f) onInput(f); });
  ed.addEventListener('focusin', function (ev) {
    var f = ev.target.closest('.fld'); if (!f) return;
    $$('.fld.sel', ed).forEach(function (x) { if (x !== f) x.classList.remove('sel'); });
    f.classList.add('sel'); highlightFor(f);
  });
  ed.addEventListener('keydown', function (ev) {
    var b = ev.target.closest('[contenteditable]'); if (!b) return;
    if (ev.key === 'Enter') {
      ev.preventDefault();
      if (!b.classList.contains('t-in') && !b.classList.contains('t-h')) document.execCommand('insertLineBreak');
    }
    if ((ev.ctrlKey || ev.metaKey) && /^[uU]$/.test(ev.key)) ev.preventDefault();   // sin subrayado: no está en la línea gráfica
  });
  ed.addEventListener('paste', function (ev) {
    var b = ev.target.closest('[contenteditable]'); if (!b) return;
    ev.preventDefault();
    var t = (ev.clipboardData || window.clipboardData).getData('text/plain').replace(/\r/g, '');
    if (b.classList.contains('t-in') || b.classList.contains('t-h')) t = t.replace(/\n+/g, ' ');
    document.execCommand('insertText', false, t);
  });
  ed.addEventListener('change', function (ev) {
    var i = ev.target.closest('input[data-up]'); if (!i || !i.files[0]) return;
    upload(i.getAttribute('data-up'), i.files[0], i.closest('.fld')); i.value = '';
  });


  // ---------------------------------------------------------------- noticias de Nosotros
  function newsTouch2() { var sc = ed.scrollTop; renderPage(); ed.scrollTop = sc; updBar(); newsPreview(); }
  function newsList() { return S.draft || S.news; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function newsHTML() {
    var L = newsList(), cats = S.schema.news.cats;
    var order = L.map(function (n, i) { return i; }).sort(function (a, b) { return String(L[b].d).localeCompare(String(L[a].d)); });
    var h = '<details class="sec news-sec" open data-news-sec><summary><span class="n">N</span><span class="st">Lista de noticias</span><small>' + L.length + '</small></summary><div class="fields">' +
      '<div class="fld news-tools"><button type="button" class="btn sm" data-act="news-add">Agregar noticia</button><span class="mute small">En la web se ordenan de la más reciente a la más antigua. Foto ideal: 1200 × 750 px.</span></div>';
    order.forEach(function (i) {
      var n = L[i], src = PREV[n.img] || src_(n.img);
      h += '<div class="fld news-item" data-ni="' + i + '" tabindex="-1"><div class="ni-grid">' +
        '<div class="thumb" style="aspect-ratio:1200/750">' + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : '<span class="phx"><b>Sin foto</b>1200 × 750</span>') + '</div>' +
        '<div class="ni-f">' +
          '<label>Título<input data-nf="t" maxlength="160" value="' + esc(n.t) + '"></label>' +
          '<label>Resumen<textarea data-nf="x" rows="2" maxlength="400">' + esc(n.x) + '</textarea></label>' +
          '<div class="catf"><span class="cat-l">Categoría</span><div class="cats" role="radiogroup" aria-label="Categoría de la noticia">' + cats.map(function (c) { return '<button type="button" role="radio" class="cat" data-cat="' + esc(c) + '" aria-checked="' + (c === n.c) + '">' + esc(c) + '</button>'; }).join('') + '</div></div>' +
          '<div class="catf"><span class="cat-l">También en (opcional)</span><div class="cats" aria-label="Otras categorías de la noticia">' + cats.filter(function (c) { return c !== n.c; }).map(function (c) { return '<button type="button" role="checkbox" class="cat" data-cx="' + esc(c) + '" aria-checked="' + ((n.cx || []).indexOf(c) >= 0) + '">' + esc(c) + '</button>'; }).join('') + '</div></div>' +
          '<label class="datef">Fecha<input type="date" data-nf="d" value="' + esc(n.d) + '" required></label>' +
          '<label>Enlace (opcional)<input data-nf="u" value="' + esc(n.u || '') + '" placeholder="https://… (un enlace de YouTube se ve como video en la tarjeta; también nota completa o redes)"></label>' +
          '<div class="acts"><label class="btn sm line">' + (n.img ? 'Cambiar foto' : 'Subir foto') + '<input type="file" accept="image/jpeg,image/png,image/webp" data-nup hidden></label>' +
          (n.img ? '<button type="button" class="lnk" data-act="news-noimg">Quitar foto</button>' : '') +
          '<button type="button" class="btn sm line del" data-act="news-del">Eliminar noticia</button></div>' +
          '<div class="prog" hidden><i></i></div>' +
        '</div></div></div>';
    });
    if (!L.length) h += '<div class="fld"><p class="mute">No hay noticias. La sección mostrará «Aún no hay noticias en esta categoría».</p></div>';
    return h + '<div class="fld acts news-save"' + (S.draft ? '' : ' hidden') + '><button type="button" class="btn sm" data-act="news-save">Guardar y publicar noticias</button><button type="button" class="lnk" data-act="news-discard">Descartar cambios</button></div></div></details>';
  }
  function newsTouch(rerender) {
    if (!S.draft) S.draft = JSON.parse(JSON.stringify(S.news));
    var b = $('.news-save', ed); if (b) b.hidden = false;
    updBar(); newsPreview();
    if (rerender) { var sc = ed.scrollTop; var sec = $('[data-news-sec]', ed); if (sec) { var t = document.createElement('div'); t.innerHTML = newsHTML(); sec.replaceWith(t.firstChild); } ed.scrollTop = sc; }
  }
  function newsPreview() {
    try { var w = frame.contentWindow; if (w && w.ojNews) w.ojNews(newsList().map(function (n) { var o = JSON.parse(JSON.stringify(n)); if (o.img) o.img = PREV[o.img] || src_(o.img); return o; })); } catch (e) { }
  }
  function saveNews() {
    if (!S.draft) return Promise.resolve();
    var bad = S.draft.findIndex(function (n) { return !String(n.t).trim() || !/^\d{4}-\d{2}-\d{2}$/.test(n.d) || S.schema.news.cats.indexOf(n.c) < 0; });
    if (bad >= 0) { var nb = S.draft[bad]; toast('Revise la noticia «' + (nb.t || 'sin título') + '»: ' + (S.schema.news.cats.indexOf(nb.c) < 0 ? 'elija su categoría (Ecuador, Global, Lanzamientos, Eventos o Posventa).' : 'falta el título o la fecha.'), true); jumpNews(bad); return Promise.resolve(); }
    S.saving = true; document.body.classList.add('busy');
    return req('POST', 'noticias', { items: S.draft }).then(function (j) {
      S.draft.forEach(function (n, i) { if (/^data:/.test(n.img) && j.noticias[i]) PREV[j.noticias[i].img] = n.img; });
      S.news = j.noticias; S.draft = null; published(j); toast('Noticias guardadas. Se verán en la web en unos minutos.');
      var sc = ed.scrollTop; renderPage(); ed.scrollTop = sc; renderPages();
    }).catch(function (e) { toast(e.message, true); }).then(function () { S.saving = false; document.body.classList.remove('busy'); });
  }
  ed.addEventListener('input', function (ev) {
    var f = ev.target.closest('[data-nf]'); if (!f) return;
    var i = +f.closest('.news-item').getAttribute('data-ni');
    newsTouch(false); S.draft[i][f.getAttribute('data-nf')] = f.value; newsPreview();
  });
  ed.addEventListener('change', function (ev) {
    var f = ev.target.closest('[data-nf]');
    if (f && f.tagName === 'SELECT') { var i0 = +f.closest('.news-item').getAttribute('data-ni'); newsTouch(false); S.draft[i0].c = f.value; newsPreview(); return; }
    var up = ev.target.closest('input[data-nup]'); if (!up || !up.files[0]) return;
    var item = up.closest('.news-item'), i = +item.getAttribute('data-ni'), file = up.files[0]; up.value = '';
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast('Formato no admitido. Use JPG, PNG o WebP.', true);
    var bar = $('.prog', item); bar.hidden = false; item.classList.add('up');
    var done = function (j) {
      bar.hidden = true; item.classList.remove('up');
      newsTouch(false); S.draft[i].img = j.url; newsTouch(true);
      toast(j.warn ? 'Foto lista. ' + j.warn + ' Recuerde «Guardar y publicar noticias».' : 'Foto lista. Recuerde «Guardar y publicar noticias».', !!j.warn);
    };
    if (DEMO) return Demo.newsImage(file).then(done);
    shrink(file, 1600, false).then(function (r) {
      var warn = Math.abs(r.w / r.h - 1.6) / 1.6 > 0.04 ? 'La foto (' + r.w + ' × ' + r.h + ') no tiene la proporción 8:5 del espacio (1200 × 750): la web la recortará.' : (r.w < 1080 ? 'La foto mide ' + r.w + ' px de ancho; se recomiendan 1200 px.' : '');
      done({ url: r.data, warn: warn });
    }).catch(function (e) { bar.hidden = true; item.classList.remove('up'); toast(e.message, true); });
  });

  // ---------------------------------------------------------------- imágenes
  /** Reduce y vuelve a codificar la foto en el navegador (quita datos ocultos y baja el peso). */
  function shrink(file, max, alpha) {
    return new Promise(function (ok, bad) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return bad(new Error('Formato no admitido. Use JPG, PNG o WebP.'));
      if (file.size > S.maxUpload) return bad(new Error('La imagen pesa ' + (file.size / 1048576).toFixed(1) + ' MB. El máximo es ' + (S.maxUpload / 1048576).toFixed(0) + ' MB.'));
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        URL.revokeObjectURL(url);
        var w = im.naturalWidth, h = im.naturalHeight;
        if (w < 200 || h < 200) return bad(new Error('La imagen es demasiado pequeña (mínimo 200 px por lado).'));
        var k = Math.min(1, max / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k);
        var c = document.createElement('canvas'); c.width = W; c.height = H;
        var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, W, H);
        var data = c.toDataURL('image/webp', alpha ? 0.9 : 0.84);
        if (!/^data:image\/webp/.test(data)) data = alpha || file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
        if (data.length > 10.5 * 1048576) data = c.toDataURL('image/jpeg', 0.8);
        ok({ data: data, w: W, h: H });
      };
      im.onerror = function () { URL.revokeObjectURL(url); bad(new Error('No se pudo leer la imagen. Expórtela de nuevo como JPG o PNG.')); };
      im.src = url;
    });
  }
  function upload(id, file, f) {
    var bar = $('.prog', f); bar.hidden = false; f.classList.add('up');
    var done = function () { bar.hidden = true; f.classList.remove('up'); };
    if (DEMO) return Demo.upload(id, file).then(function (j) { done(); afterImg(id, j); });
    var info = S.schema.images[id] || {};
    shrink(file, 2560, !!info.cut || file.type !== 'image/jpeg').then(function (r) {
      var x = new XMLHttpRequest();
      x.open('POST', API + '/imagen'); x.setRequestHeader('X-OJ', '1'); x.setRequestHeader('Content-Type', 'application/json');
      x.upload.onprogress = function (e) { if (e.lengthComputable) $('i', bar).style.width = (e.loaded / e.total * 100) + '%'; };
      x.onload = function () {
        done(); var j = {}; try { j = JSON.parse(x.responseText); } catch (e) { }
        if (x.status === 401) return expired();
        if (x.status !== 200 || j.error) return toast(j.error || 'No se pudo subir la imagen (' + x.status + ').', true);
        PREV[id] = r.data; published(j); afterImg(id, j);
      };
      x.onerror = function () { done(); toast('Se perdió la conexión al subir la imagen.', true); };
      x.send(JSON.stringify({ id: id, data: r.data }));
    }).catch(function (e) { done(); toast(e.message, true); });
  }
  function afterImg(id, j) {
    S.imgs[id] = { url: j.url, orig: j.orig != null ? j.orig : true };
    if (!DEMO) S.imgs[id].orig = true;
    toast(j.warn ? 'Imagen guardada. ' + j.warn : 'Imagen guardada. Se verá en la web en unos minutos.', !!j.warn);
    var sc = ed.scrollTop; renderPage('[data-img="' + id + '"]'); ed.scrollTop = sc;
  }

  // ---------------------------------------------------------------- acciones
  document.addEventListener('click', function (ev) {
    var pg = ev.target.closest('.pg:not(.pg-news)');
    if (pg) { S.newsOnly = false; S.page = +pg.getAttribute('data-i'); S.q = ''; $('#q').value = ''; renderPages(); renderPage(); document.body.classList.remove('pv-on'); return; }
    var hit = ev.target.closest('.hit');
    if (hit) { var o = JSON.parse(hit.getAttribute('data-f')); if (o.ni != null) { $('#q').value = ''; S.q = ''; renderPages(); return jumpNews(o.ni); } S.page = o.p; $('#q').value = ''; S.q = ''; renderPages(); renderPage(o.k ? '[data-k="' + o.k + '"]' : '[data-img="' + o.id + '"]'); return; }
    var dv = ev.target.closest('[data-dev]');
    if (dv) { S.device = dv.getAttribute('data-dev'); $$('[data-dev]').forEach(function (b) { b.setAttribute('aria-pressed', b === dv); }); $('#pv').classList.toggle('mob', S.device === 'm'); fit(); return; }
    var ct = ev.target.closest('.cat[data-cat]');
    if (ct) { var ci = +ct.closest('.news-item').getAttribute('data-ni'); newsTouch(false); S.draft[ci].c = ct.getAttribute('data-cat'); if (S.draft[ci].cx) S.draft[ci].cx = S.draft[ci].cx.filter(function (c) { return c !== S.draft[ci].c; }); newsTouch(true); return; }
    var cx = ev.target.closest('.cat[data-cx]');
    if (cx) { var xi = +cx.closest('.news-item').getAttribute('data-ni'); newsTouch(false); var v = cx.getAttribute('data-cx'), arr = (S.draft[xi].cx || []).filter(function (c) { return c !== v; }); if (cx.getAttribute('aria-checked') !== 'true') arr.push(v); S.draft[xi].cx = arr; cx.setAttribute('aria-checked', arr.indexOf(v) >= 0); newsPreview(); return; }
    var nj = ev.target.closest('.pg-news');
    if (nj) { S.q = ''; $('#q').value = ''; S.page = S.schema.pages.findIndex(isNewsPage); S.newsOnly = true; renderPages(); renderPage(); document.body.classList.remove('pv-on'); setTimeout(function () { highlight('#noticias'); }, 900); return; }
    var b = ev.target.closest('[data-act]'); if (!b) return;
    var act = b.getAttribute('data-act'), f = b.closest('.fld');
    if (act === 'save') save([f.getAttribute('data-k')]);
    else if (act === 'discard') { var k = f.getAttribute('data-k'); delete S.dirty[k]; var bx = $('.box', f); if (bx.tagName === 'TEXTAREA') bx.value = textVal(k); else bx.innerHTML = textVal(k); markDirty(f, false); livePaint(k, textVal(k)); updSeo(); }
    else if (act === 'reset') confirmDlg('¿Restaurar el texto original?', plain(S.schema.texts[f.getAttribute('data-k')].default), 'Restaurar y publicar', function () { save([f.getAttribute('data-k')], true); });
    else if (act === 'save-all') { var nd = !!S.draft; save(Object.keys(S.dirty)).then(function () { if (nd) return saveNews(); }); }
    else if (act === 'news-save') saveNews();
    else if (act === 'news-discard') { S.draft = null; newsTouch2(); }
    else if (act === 'news-add') { newsTouch(false); S.draft.push({ c: '', d: today(), t: 'Nueva noticia', x: '', img: '', u: '' }); newsTouch(true); var ni = S.draft.length - 1; setTimeout(function () { var it = $('.news-item[data-ni="' + ni + '"]', ed); if (it) { it.scrollIntoView({ block: 'center' }); var inp = $('input[data-nf="t"]', it); inp.focus(); inp.select(); } }, 30); }
    else if (act === 'news-del') { var di = +b.closest('.news-item').getAttribute('data-ni'); confirmDlg('¿Eliminar esta noticia?', newsList()[di].t, 'Eliminar', function () { newsTouch(false); S.draft.splice(di, 1); newsTouch(true); toast('Noticia quitada. Recuerde «Guardar y publicar noticias».'); }); }
    else if (act === 'news-noimg') { var ri = +b.closest('.news-item').getAttribute('data-ni'); newsTouch(false); S.draft[ri].img = ''; newsTouch(true); }
    else if (act === 'discard-all') { S.dirty = {}; S.draft = null; var sc = ed.scrollTop; renderPage(); ed.scrollTop = sc; updBar(); loadFrame(frameFile, true); }
    else if (act === 'img-orig') { var id = b.getAttribute('data-id'); confirmDlg('¿Restaurar la imagen original?', 'Se vuelve a publicar la foto que había antes del primer cambio.', 'Restaurar', function () {
        (DEMO ? Demo.restore(id) : req('POST', 'imagen-original', { id: id }))
          .then(function (j) { delete PREV[id]; published(j); S.imgs[id] = { url: j.url, orig: false }; toast('Imagen original restaurada. Se verá en la web en unos minutos.'); var sc = ed.scrollTop; renderPage(); ed.scrollTop = sc; })
          .catch(function (e) { toast(e.message, true); }); }); }
    else if (act === 'salir') { if ((Object.keys(S.dirty).length || S.draft) && !confirm('Hay cambios sin publicar. ¿Salir de todas formas?')) return; if (DEMO) location.href = 'demo-acceso.html'; else req('POST', 'salir', {}).catch(function () { }).then(function () { location.reload(); }); }
    else if (act === 'clave') pwDlg();
    else if (act === 'registro') logDlg();
    else if (act === 'pv-show') document.body.classList.add('pv-on');
    else if (act === 'pv-close') document.body.classList.remove('pv-on');
    else if (act === 'dlg-close') $('#dlg').close();
  });

  // ---------------------------------------------------------------- búsqueda
  $('#q').addEventListener('input', function () {
    S.q = this.value.trim(); var box = $('#pages');
    if (S.q.length < 2) return renderPages();
    var q = S.q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), hits = [], seen = {};
    S.schema.pages.forEach(function (p, pi) { p.sections.forEach(function (s) { s.fields.forEach(function (f) {
      var txt = f.type === 'img' ? f.id + ' ' + (S.schema.images[f.id] || {}).desc : plain(textVal(f.k));
      var id = (f.k || f.id); if (seen[id]) return;
      if (txt.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').indexOf(q) >= 0) { seen[id] = 1; hits.push({ p: pi, k: f.k, id: f.id, t: txt, page: p.name, sec: s.label }); }
    }); }); });
    if (S.schema.news) { var npi = S.schema.pages.findIndex(isNewsPage); newsList().forEach(function (n, i) { var tx = n.t + ' ' + n.x; if (tx.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').indexOf(q) >= 0) hits.push({ p: npi, ni: i, t: n.t, page: S.schema.pages[npi].name, sec: 'Noticias' }); }); }
    box.innerHTML = '<p class="small mute hits-n">' + (hits.length ? hits.length + (hits.length === 1 ? ' resultado' : ' resultados') : 'Sin resultados') + '</p>' +
      hits.slice(0, 80).map(function (h) { return '<button type="button" class="hit" data-f="' + esc(JSON.stringify({ p: h.p, k: h.k, id: h.id, ni: h.ni })) + '"><b>' + ojName(h.t.slice(0, 90)) + '</b><small>' + ojName(h.page) + ' · ' + ojName(h.sec) + '</small></button>'; }).join('');
  });

  // ---------------------------------------------------------------- diálogos
  var dlg = $('#dlg');
  function openDlg(html) { dlg.innerHTML = html + '<button type="button" class="lnk dlg-x" data-act="dlg-close">Cerrar</button>'; if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); }
  function confirmDlg(title, text, ok, cb) {
    openDlg('<h2>' + esc(title) + '</h2><p class="mute">' + ojName(text) + '</p><div class="acts"><button type="button" class="btn" id="dlg-ok">' + esc(ok) + '</button><button type="button" class="btn line" data-act="dlg-close">Cancelar</button></div>');
    $('#dlg-ok').onclick = function () { dlg.close(); cb(); };
  }
  function pwDlg() {
    openDlg('<h2>Cambiar contraseña</h2><p>La contraseña del panel se guarda en la configuración de Azure, no en la web.</p>' +
      '<ol class="small"><li>Abra <a href="/gestioninternaoj/clave.html" target="_blank" rel="noopener">el generador de código</a>, escriba la contraseña nueva y copie el código que aparece.</li>' +
      '<li>Envíe ese código a quien administra Azure en AYASA para que lo pegue en la variable <b>PANEL_CLAVE</b>.</li>' +
      '<li>Desde ese momento entra con la contraseña nueva. Las sesiones abiertas se cierran solas.</li></ol>' +
      '<p class="mute small">El código no revela la contraseña: nadie más necesita conocerla.</p>');
  }
  function logDlg() {
    req('GET', 'registro').then(function (j) {
      var rows = (j.registro || []).map(function (r) { var d = new Date(r.fecha); return '<tr><td>' + esc(d.toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' })) + '</td><td>' + esc(r.accion) + '</td><td>' + ojName(r.detalle || '') + '</td></tr>'; }).join('');
      openDlg('<h2>Cambios recientes</h2><div class="scroll"><table><thead><tr><th>Fecha</th><th>Acción</th><th>Detalle</th></tr></thead><tbody>' + (rows || '<tr><td colspan="3" class="mute">Aún no hay cambios.</td></tr>') + '</tbody></table></div>');
    }).catch(function (e) { toast(e.message, true); });
  }

  var tt;
  function toast(m, warn) { var t = $('#toast'); t.innerHTML = ojName(m); t.className = 'toast' + (warn ? ' warn' : ''); t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, warn ? 9000 : 3500); }
  function expired() {
    if (!S.schema) return showLogin();
    openDlg('<h2>La sesión terminó</h2><p class="mute">Por seguridad la sesión se cierra tras 1 hora sin actividad.' + (Object.keys(S.dirty).length ? ' Los cambios que no publicó no se guardaron.' : '') + '</p><div class="acts"><a class="btn" href="/gestioninternaoj">Ingresar de nuevo</a></div>');
  }
  window.addEventListener('beforeunload', function (e) { if (Object.keys(S.dirty).length || S.draft) { e.preventDefault(); e.returnValue = ''; } });

  // ---------------------------------------------------------------- publicación en la web (GitHub Actions → Azure, 2 a 4 minutos)
  var pollT;
  function published(j) {
    if (!j || !j.sha) return;
    S.pend.push({ sha: j.sha, t: Date.now() }); pubShow(); clearTimeout(pollT); pollT = setTimeout(poll, 15000);
  }
  function pubShow(txt, ok) {
    var p = $('#pub'); if (!p) return;
    if (!S.pend.length && !txt) { p.hidden = true; return; }
    p.hidden = false; p.className = 'pub' + (ok ? ' ok' : '');
    p.textContent = txt || 'Publicando en la web…';
  }
  function poll() {
    var last = S.pend[S.pend.length - 1]; if (!last) return;
    req('GET', 'publicacion', null, 'sha=' + last.sha).then(function (j) {
      if (j.estado === 'listo') { S.pend = []; pubShow('Web actualizada', true); setTimeout(function () { if (!S.pend.length) pubShow(); }, 8000); loadFrame(frameFile, true); return; }
      if (j.estado === 'error') { S.pend = []; pubShow('La publicación falló: revise GitHub Actions'); return; }
      if (j.estado === 'desconocido' && Date.now() - last.t > 300000) { S.pend = []; pubShow('Ya debería verse en la web', true); setTimeout(function () { if (!S.pend.length) pubShow(); }, 8000); return; }
      pollT = setTimeout(poll, 15000);
    }).catch(function () { pollT = setTimeout(poll, 30000); });
  }

  // ---------------------------------------------------------------- acceso
  var login = document.getElementById('login');
  function showLogin() {
    document.body.className = 'login'; app.hidden = true; if (login) { login.hidden = false; var u = login.querySelector('input'); if (u) u.focus(); }
  }
  function showApp() { document.body.className = 'app'; app.hidden = false; if (login) login.hidden = true; fit(); }
  if (login) $('#loginf').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var fd = new FormData(this), e = $('#loginerr'), btn = this.querySelector('button');
    e.hidden = true; btn.disabled = true;
    fetch(API + '/acceso', { method: 'POST', credentials: 'same-origin', headers: { 'X-OJ': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: fd.get('usuario'), clave: fd.get('clave') }) })
      .then(function (r) { return r.json().catch(function () { return { error: r.status === 404 ? 'El panel todavía no está activo en el hosting.' : 'Respuesta inesperada del servidor (' + r.status + ').' }; }); })
      .then(function (j) { btn.disabled = false; if (j.error) { e.textContent = j.error; e.hidden = false; return; } $('#loginf').reset(); load(); })
      .catch(function () { btn.disabled = false; e.textContent = 'Sin conexión. Intente de nuevo.'; e.hidden = false; });
  });

  window.OJPanel = { S: S, redBar: redBar, esc: esc, plain: plain };
  (DEMO ? Demo.ready() : Promise.resolve()).then(function () { if (DEMO) { showApp(); } return load(); });
})();
