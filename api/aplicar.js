#!/usr/bin/env node
'use strict';
/**
 * Paso de publicación (GitHub Actions, antes de subir la web a Azure):
 *   node api/aplicar.js
 * Vuelve a aplicar sobre las páginas todo lo editado en el panel (gestioninternaoj/datos/*.json).
 * Así, si se sube una versión nueva de la web desde GitHub Desktop, los textos, fotos y noticias
 * cambiados en el panel no se pierden. Nunca detiene la publicación: si algo falla, avisa y sigue.
 */
const fs = require('fs');
const path = require('path');
const C = require('./lib/contenido');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const rd = (p, d) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')); } catch (e) { return d; } };

try {
  const schema = rd('gestioninternaoj/app/esquema.json', null);
  if (!schema) { console.log('aplicar: no hay esquema del panel; no se cambia nada.'); process.exit(0); }
  const routes = schema.routes || null;
  const textos = rd('gestioninternaoj/datos/textos.json', {});
  const imgs = rd('gestioninternaoj/datos/imagenes.json', {});
  const news = rd('gestioninternaoj/datos/noticias.json', null);
  let nT = 0, nI = 0, nN = 0, files = 0;
  for (const fn of fs.readdirSync(ROOT).filter((f) => /^[a-z0-9-]+\.html$/.test(f))) {
    const fp = path.join(ROOT, fn);
    let h = fs.readFileSync(fp, 'utf8');
    const before = h;
    for (const k of Object.keys(textos)) {
      const v = String(textos[k]);
      if (k.startsWith('seo:')) {
        const [, file, which] = k.split(':');
        if (file === fn) { h = C.applySeo(h, which === 'title' ? 'title' : 'desc', v); nT++; }
      } else if (h.includes('data-cms="' + k + '"')) {
        const t = schema.texts[k];
        const clean = t ? C.cleanText(v, t) : v;
        const r = C.applyText(h, k, C.textHTML(clean, routes)); h = r[0]; nT += r[1];
      }
    }
    for (const id of Object.keys(imgs)) {
      const u = imgs[id] && imgs[id].url;
      if (!u || !/^\/assets\/img\/panel\/[A-Z0-9-]+-\d+\.(webp|jpg|png)$/.test(u) || !fs.existsSync(path.join(ROOT, u))) continue;
      if (!h.includes('data-id="' + id + '"') && !h.includes('/' + id + '.') && !h.includes('/' + id + '-')) continue;
      const n = C.swapImage(h, id, u); if (n !== h) { h = n; nI++; }
    }
    if (Array.isArray(news) && schema.news && schema.news.page === fn) {
      const r = C.applyNews(h, news, routes); h = r[0]; nN += r[1];
    }
    if (h !== before) { fs.writeFileSync(fp, h); files++; }
  }
  console.log('aplicar: ' + files + ' páginas actualizadas con el panel (textos ' + nT + ', imágenes ' + nI + ', noticias ' + (nN ? 'sí' : 'no') + ').');
} catch (e) {
  console.log('aplicar: aviso, no se pudieron reaplicar los cambios del panel: ' + e.message);
}
