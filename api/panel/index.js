'use strict';
/**
 * OMODA | JAECOO · Panel de contenidos (Azure Static Web Apps, función /api/panel/{accion})
 *
 * Cada cambio se guarda como un commit en el repositorio de la web (GITHUB_REPO, rama GITHUB_RAMA):
 * se actualizan las páginas .html y los datos del panel (gestioninternaoj/datos/*.json). GitHub Actions
 * vuelve a publicar la web sola en 2 a 4 minutos. El diseño nunca se toca: solo textos, imágenes y noticias.
 *
 * Variables de la app en Azure: GITHUB_TOKEN, PANEL_CLAVE (obligatorias); PANEL_USUARIO, GITHUB_REPO, GITHUB_RAMA (opcionales).
 */
const C = require('../lib/contenido');
const G = require('../lib/github');
const A = require('../lib/sesion');

const DATA = 'gestioninternaoj/datos/';
const SCHEMA = 'gestioninternaoj/app/esquema.json';
const MAX_IMG = 8 * 1024 * 1024;
const TZ = 'America/Guayaquil';

function json(text, fallback) { if (text == null) return fallback; try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : fallback; } catch (e) { return fallback; } }
const pretty = (v) => JSON.stringify(v, null, 1) + '\n';
const short = (s, n) => { s = C.plain(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const isPage = (f) => /^[a-z0-9-]+\.html$/.test(f);

let schemaCache = { sha: '', text: '', obj: null };
async function schemaAt(ctx) {
  const t = await ctx.read(SCHEMA);
  if (!t) throw new C.UserError('Falta gestioninternaoj/app/esquema.json en el repositorio. Publique el paquete completo de la web.');
  if (schemaCache.text !== t) schemaCache = { sha: ctx.sha, text: t, obj: JSON.parse(t) };
  return schemaCache.obj;
}

function imageState(schema, imgs) {
  const o = {};
  for (const id of Object.keys(schema.images || {})) {
    const i = schema.images[id], m = imgs[id];
    o[id] = m ? { url: m.url, orig: !!i.src } : { url: i.src ? '/' + i.src.replace(/^\//, '') : null, orig: false };
  }
  return o;
}

// ---------------------------------------------------------------- acciones
async function estado() {
  const h = await G.head();
  const ctx = { sha: h.sha, read: (p) => G.read(p, h.sha) };
  const [schema, textos, imgs, news] = await Promise.all([schemaAt(ctx), ctx.read(DATA + 'textos.json'), ctx.read(DATA + 'imagenes.json'), ctx.read(DATA + 'noticias.json')]);
  return { schema, textos: json(textos, {}), imagenes: imageState(schema, json(imgs, {})), noticias: Array.isArray(json(news, null)) ? JSON.parse(news) : (schema.news ? schema.news.default : []),
    sha: h.sha, max_upload: 30 * 1024 * 1024, usuario: process.env.PANEL_USUARIO || 'omodajaecoo' };
}

async function texto(body) {
  const items = Array.isArray(body.items) ? body.items.slice(0, 200) : [];
  if (!items.length) throw new C.UserError('No hay cambios para guardar.');
  return G.transaction(async (ctx) => {
    const schema = await schemaAt(ctx);
    const routes = schema.routes || null;
    const textos = json(await ctx.read(DATA + 'textos.json'), {});
    const res = {}, pages = new Set(), work = [];
    for (const it of items) {
      const k = String(it.k || '');
      if (!/^(t[0-9a-f]{10}|seo:[a-z0-9-]+\.html:(title|desc))$/.test(k)) continue;
      const t = schema.texts[k];
      if (!t) throw new C.UserError('Un texto ya no existe en la web. Recargue el panel e intente de nuevo.');
      const value = it.reset ? String(t.default) : C.cleanText(String(it.v == null ? '' : it.v), t);
      if (!C.plain(value)) throw new C.UserError('El texto no puede quedar vacío.');
      work.push({ k, t, value });
      t.pages.forEach((p) => isPage(p) && pages.add(p));
      if (it.reset || value === t.default) delete textos[k]; else textos[k] = value;
      res[k] = { value };
    }
    if (!work.length) throw new C.UserError('No hay cambios válidos para guardar.');
    const files = [], missing = [];
    const html = {};
    await Promise.all([...pages].map(async (p) => { html[p] = await ctx.read(p); }));
    const found = {};
    for (const p of pages) {
      let h = html[p]; if (h == null) continue; const before = h;
      for (const w of work) {
        if (!w.t.pages.includes(p)) continue;
        if (w.k.startsWith('seo:')) { if (w.k.split(':')[1] === p) { h = C.applySeo(h, w.k.endsWith(':title') ? 'title' : 'desc', w.value); found[w.k] = 1; } continue; }
        const r = C.applyText(h, w.k, C.textHTML(w.value, routes)); h = r[0]; if (r[1]) found[w.k] = 1;
      }
      if (h !== before) files.push({ path: p, text: h });
    }
    for (const w of work) if (!found[w.k]) missing.push(w.k);
    if (missing.length === work.length && !files.length) throw new C.UserError('No se encontró ese texto en las páginas publicadas. Puede que la web se haya actualizado: recargue el panel.');
    files.push({ path: DATA + 'textos.json', text: pretty(textos) });
    const first = work[0];
    const what = items.some((i) => i.reset) ? 'Restauró texto original' : 'Cambió texto';
    return { message: 'Panel: ' + what + (work.length > 1 ? 's (' + work.length + ')' : '') + '\n\n' + work.map((w) => '- ' + short(w.value, 90)).join('\n'),
      files, res, missing, first: first.k };
  });
}

function ratioWarn(info, w, h) {
  if (!info.w || !info.h) return '';
  const r1 = info.w / info.h, r2 = w / h;
  if (Math.abs(r1 - r2) / r1 > 0.04) return 'La proporción de la foto (' + w + ' × ' + h + ') no es la del espacio (' + info.w + ' × ' + info.h + '): la web la recortará para que encaje. Revise que no se corte nada importante.';
  if (w < info.w * 0.9) return 'La foto mide ' + w + ' px de ancho y el espacio pide ' + info.w + ' px: puede verse menos nítida.';
  return '';
}

async function imagen(body) {
  const id = String(body.id || '');
  if (!/^[A-Z0-9-]{2,20}$/.test(id)) throw new C.UserError('Esa imagen no se puede cambiar desde el panel.');
  const img = C.decodeImage(body.data, MAX_IMG);
  const path = 'assets/img/panel/' + id + '-' + Date.now() + '.' + img.type, url = '/' + path;
  return G.transaction(async (ctx) => {
    const schema = await schemaAt(ctx);
    const info = schema.images[id];
    if (!info) throw new C.UserError('Esa imagen no se puede cambiar desde el panel.');
    const imgs = json(await ctx.read(DATA + 'imagenes.json'), {});
    const files = [{ path, base64: img.buf.toString('base64') }];
    if (imgs[id] && /^\/assets\/img\/panel\/[A-Z0-9-]+-\d+\.(webp|jpg|png)$/.test(imgs[id].url)) files.push({ path: imgs[id].url.slice(1), remove: true });
    const pages = (info.pages || []).filter(isPage);
    const html = await Promise.all(pages.map((p) => ctx.read(p)));
    pages.forEach((p, i) => { if (html[i] == null) return; const n = C.swapImage(html[i], id, url); if (n !== html[i]) files.push({ path: p, text: n }); });
    imgs[id] = { url, w: img.w, h: img.h, fecha: new Date().toISOString() };
    files.push({ path: DATA + 'imagenes.json', text: pretty(imgs) });
    return { message: 'Panel: Cambió imagen ' + id, files, url, w: img.w, h: img.h, orig: !!info.src, warn: ratioWarn(info, img.w, img.h) };
  });
}

async function imagenOriginal(body) {
  const id = String(body.id || '');
  if (!/^[A-Z0-9-]{2,20}$/.test(id)) throw new C.UserError('Esa imagen no se puede restaurar.');
  return G.transaction(async (ctx) => {
    const schema = await schemaAt(ctx);
    const info = schema.images[id];
    const imgs = json(await ctx.read(DATA + 'imagenes.json'), {});
    if (!info || !info.src || !imgs[id]) throw new C.UserError('No hay una imagen original guardada para esta pieza.');
    const url = '/' + info.src.replace(/^\//, '');
    const files = [];
    if (/^\/assets\/img\/panel\/[A-Z0-9-]+-\d+\.(webp|jpg|png)$/.test(imgs[id].url)) files.push({ path: imgs[id].url.slice(1), remove: true });
    const pages = (info.pages || []).filter(isPage);
    const html = await Promise.all(pages.map((p) => ctx.read(p)));
    pages.forEach((p, i) => { if (html[i] == null) return; const n = C.swapImage(html[i], id, url); if (n !== html[i]) files.push({ path: p, text: n }); });
    delete imgs[id];
    files.push({ path: DATA + 'imagenes.json', text: pretty(imgs) });
    return { message: 'Panel: Restauró imagen original ' + id, files, url };
  });
}

const NEWS_FILE = /^\/?assets\/img\/noticias\/n-\d{8}-[a-f0-9]{8}\.(webp|jpg|png)$/;
async function noticias(body) {
  return G.transaction(async (ctx) => {
    const schema = await schemaAt(ctx);
    const info = schema.news;
    if (!info || !isPage(info.page)) throw new C.UserError('La página de noticias no está disponible.');
    const items = C.cleanNews(body.items, info.cats || []);
    const files = [];
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '');
    let nuevas = 0;
    for (const n of items) {
      if (!n.img.startsWith('data:')) continue;
      if (++nuevas > 12) throw new C.UserError('Suba como máximo 12 fotos nuevas por vez.');
      const img = C.decodeImage(n.img, MAX_IMG);
      const path = 'assets/img/noticias/n-' + day + '-' + require('crypto').randomBytes(4).toString('hex') + '.' + img.type;
      files.push({ path, base64: img.buf.toString('base64') });
      n.img = path;
    }
    const prevText = await ctx.read(DATA + 'noticias.json');
    const prev = Array.isArray(json(prevText, null)) ? JSON.parse(prevText) : (info.default || []);
    const keep = new Set(items.map((n) => n.img.replace(/^\//, '')));
    for (const p of prev) { const f = String(p.img || '').replace(/^\//, ''); if (NEWS_FILE.test(f) && !keep.has(f)) { files.push({ path: f, remove: true }); keep.add(f); } }
    const page = await ctx.read(info.page);
    if (page == null) throw new C.UserError('No se encontró la página de Nosotros.');
    const r = C.applyNews(page, items, schema.routes || null);
    if (!r[1]) throw new C.UserError('La página de Nosotros no tiene el bloque de noticias.');
    if (r[0] !== page) files.push({ path: info.page, text: r[0] });
    files.push({ path: DATA + 'noticias.json', text: pretty(items) });
    return { message: 'Panel: Actualizó noticias (' + items.length + ' publicadas)', files, noticias: items };
  });
}

async function registro() {
  const list = await G.commits('gestioninternaoj/datos', 60).catch((e) => { if (e.status === 404 || e.status === 409) return []; throw e; });
  return { registro: list.map((c) => {
    const msg = String(c.commit.message || ''), lines = msg.split('\n');
    return { fecha: c.commit.author && c.commit.author.date, accion: lines[0].replace(/^Panel:\s*/, ''), detalle: lines.slice(2).join(' ').replace(/^- /, '').replace(/\s+- /g, ' · ').slice(0, 200) };
  }) };
}

async function publicacion(q) {
  const sha = String(q.sha || '');
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new C.UserError('Falta la versión.');
  try {
    const r = await G.runs(sha);
    const run = (r.workflow_runs || [])[0];
    if (!run) return { estado: 'en_cola' };
    if (run.status !== 'completed') return { estado: 'publicando' };
    return { estado: run.conclusion === 'success' ? 'listo' : 'error' };
  } catch (e) {
    if (e.perm) return { estado: 'desconocido' };   // el token no tiene permiso para leer Actions: el panel solo avisa el tiempo estimado
    throw e;
  }
}

// ---------------------------------------------------------------- entrada
function reply(context, status, data, cookie) {
  context.res = {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff',
      ...(cookie ? { 'Set-Cookie': cookie } : {}) },
    body: JSON.stringify(data),
  };
}

module.exports = async function (context, req) {
  const accion = String((req.params && req.params.accion) || '').toLowerCase();
  const method = String(req.method || 'GET').toUpperCase();
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  if (Buffer.isBuffer(body)) { try { body = JSON.parse(body.toString()); } catch (e) { body = {}; } }
  req.body = body && typeof body === 'object' ? body : {};
  try {
    if (method === 'POST' && (req.headers || {})['x-oj'] !== '1') return reply(context, 403, { error: 'Solicitud no permitida.' });
    if (accion === 'acceso' && method === 'POST') {
      if (!process.env.PANEL_CLAVE || !process.env.GITHUB_TOKEN) return reply(context, 503, { error: 'El panel aún no está activado: falta configurar sus variables en Azure (PANEL_CLAVE y GITHUB_TOKEN).' });
      const r = await A.login(req);
      if (r.error) return reply(context, 401, { error: r.error });
      context.log('panel: inicio de sesión desde ' + A.ipOf(req));
      return reply(context, 200, { ok: true }, A.cookieHeader(A.issue(r.user), A.IDLE));
    }
    if (accion === 'salir') return reply(context, 200, { ok: true }, A.cookieHeader('', 0));
    const user = A.check(req);
    if (!user) return reply(context, 401, { error: 'La sesión terminó. Vuelva a ingresar.', login: true });
    const renew = A.cookieHeader(A.issue(user), A.IDLE);
    let out;
    if (method === 'GET' && accion === 'estado') out = await estado();
    else if (method === 'GET' && accion === 'registro') out = await registro();
    else if (method === 'GET' && accion === 'publicacion') out = await publicacion(req.query || {});
    else if (method === 'POST' && accion === 'texto') out = await texto(req.body);
    else if (method === 'POST' && accion === 'imagen') out = await imagen(req.body);
    else if (method === 'POST' && accion === 'imagen-original') out = await imagenOriginal(req.body);
    else if (method === 'POST' && accion === 'noticias') out = await noticias(req.body);
    else return reply(context, 404, { error: 'Acción desconocida.' }, renew);
    if (out && out.sha) context.log('panel: ' + accion + ' publicado en ' + out.sha);
    return reply(context, 200, Object.assign({ ok: true }, out), renew);
  } catch (e) {
    if (e instanceof C.UserError) return reply(context, 400, { error: e.message });
    context.log.error ? context.log.error('panel: ' + (e.stack || e.message)) : context.log('panel error: ' + (e.stack || e.message));
    if (e.config) return reply(context, 503, { error: e.message });
    if (e.perm) return reply(context, 503, { error: 'El token de GitHub no tiene permiso para leer o escribir en el repositorio de la web. Hay que revisar GITHUB_TOKEN en Azure.' });
    if (e.status === 422) return reply(context, 409, { error: 'Otro cambio se publicó al mismo tiempo. Intente guardar de nuevo.' });
    return reply(context, 500, { error: 'No se pudo guardar en GitHub. Intente de nuevo en un momento.' });
  }
};
