'use strict';
/**
 * OMODA | JAECOO · Panel de contenidos
 * Reglas para aplicar textos, imágenes y noticias sobre las páginas publicadas sin tocar el diseño.
 * Lo usan la función del panel (api/panel) y el paso de publicación (api/aplicar.js).
 * Es la misma lógica que tenía el panel en PHP (gestioninternaoj/lib.php) y que usa _build/cms.py.
 */

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', ntilde: 'ñ', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü', iexcl: '¡', iquest: '¿',
  laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', ndash: '–', mdash: '—', hellip: '…', middot: '·', deg: '°',
  ordm: 'º', ordf: 'ª', euro: '€', copy: '©', reg: '®', trade: '™', times: '×', bull: '•' };

function decode(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return Object.prototype.hasOwnProperty.call(ENT, e) ? ENT[e] : m;
  });
}
const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');
const plain = (s) => decode(String(s).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

/** La raya de «OMODA | JAECOO» siempre en rojo y sin partirse (misma regla que build.py). */
const BAR = /OMODA(?:\s|&nbsp;| )*\|(?:\s|&nbsp;| )*JAECOO/g;
function redBar(s) {
  return String(s).split(/(<[^>]+>)/).map((p, i) => (i % 2 ? p : p.replace(BAR, '<span class="oj-name">OMODA <span class="oj-bar">|</span> JAECOO</span>'))).join('');
}

function attrsOf(tag) {
  const a = {};
  const rx = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m;
  while ((m = rx.exec(tag))) a[m[1].toLowerCase()] = decode(m[2] != null ? m[2] : m[3] != null ? m[3] : m[4]);
  return a;
}

const LINK_OK = /^(https?:\/\/[^\s"<>]+|mailto:[^\s"<>]+|tel:\+?[0-9 ]+|[a-z0-9-]+\.html(#[a-z0-9-]+)?|\/[a-z0-9/-]*([?#][a-z0-9=&-]+)?|#[a-z0-9-]+)$/i;

/** Limpia lo que llega del editor: solo negrita, cursiva, saltos de línea y los enlaces/estilos que ya tenía el texto original. */
function cleanText(input, t) {
  if (t.plain) return plain(String(input).slice(0, 4000)).slice(0, 320);
  const def = String(t.default || '');
  const links = {}, spans = {};
  for (const tag of def.match(/<a\b[^>]*>/gi) || []) { const h = attrsOf(tag).href; if (h != null) links[h] = tag; }
  for (const tag of def.match(/<span\b[^>]*>/gi) || []) { const c = attrsOf(tag).class; if (c) spans[c] = true; }
  const inline = !!t.inline;
  const src = String(input).slice(0, 20000);
  const rx = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>|<|[^<]+/g;
  let out = '', m; const stack = []; let skip = null;
  while ((m = rx.exec(src))) {
    const tok = m[0];
    if (tok.startsWith('<!--')) continue;
    if (!m[2]) { if (!skip) out += escText(decode(tok).replace(/ /g, ' ')); continue; }
    const close = m[1] === '/', tag = m[2].toLowerCase();
    if (skip) { if (close && tag === skip) skip = null; continue; }
    if (['script', 'style', 'template', 'noscript', 'textarea', 'select', 'svg', 'iframe', 'object'].includes(tag)) { if (!close && !/\/\s*$/.test(m[3])) skip = tag; continue; }
    if (close) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === tag || (tag === 'strong' && stack[i].tag === 'b') || (tag === 'i' && stack[i].tag === 'em')) {
          while (stack.length > i) out += stack.pop().end;
          break;
        }
      }
      continue;
    }
    const a = attrsOf(m[3] || '');
    switch (tag) {
      case 'b': case 'strong': out += '<b>'; stack.push({ tag: 'b', end: '</b>' }); break;
      case 'i': case 'em': out += '<em>'; stack.push({ tag: 'em', end: '</em>' }); break;
      case 'br': out += inline ? ' ' : '<br>'; break;
      case 'div': case 'p': if (out !== '') out += inline ? ' ' : '<br>'; stack.push({ tag, end: '' }); break;
      case 'span': {
        const c = a.class || '';
        if (c && spans[c] && c !== 'oj-name' && c !== 'oj-bar') { out += '<span class="' + escAttr(c) + '">'; stack.push({ tag, end: '</span>' }); }
        else stack.push({ tag, end: '' });
        break;
      }
      case 'a': {
        const href = a.href;
        if (href != null && links[href]) { out += links[href]; stack.push({ tag, end: '</a>' }); break; }
        if (!inline && href && LINK_OK.test(href)) {
          const ext = /^https?:\/\//i.test(href);
          out += '<a href="' + escAttr(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>'; stack.push({ tag, end: '</a>' });
        } else stack.push({ tag, end: '' });
        break;
      }
      default: break;   // cualquier otra etiqueta se descarta y queda solo su texto
    }
  }
  while (stack.length) out += stack.pop().end;
  out = out.replace(/<(b|em)><\/\1>/g, '').replace(/\s+/g, ' ').replace(/^(\s|<br>)+|(\s|<br>)+$/g, '');
  return out.slice(0, 6000);
}

/** Enlaces y recursos con la forma del sitio publicado: modelos.html → /modelos, assets/… → /assets/… */
function prodLinks(s, routes) {
  if (!routes) return s;
  const names = Object.keys(routes).map((f) => f.replace(/\.html$/, '')).sort((a, b) => b.length - a.length).map((n) => n.replace(/[-]/g, '\\-'));
  if (names.length) {
    const rx = new RegExp('(href=)(["\'])(' + names.join('|') + ')\\.html([#?][^"\']*)?\\2', 'g');
    s = s.replace(rx, (m, h, q, n, rest) => h + q + routes[n + '.html'] + (rest || '') + q);
  }
  return s.replace(/((?:src|href|poster|srcset)=["'])((?:assets|files|3d)\/)/g, '$1/$2');
}

/** Posición del cierre del elemento abierto en from (cuenta anidados del mismo nombre). */
function findClose(html, tag, from) {
  let depth = 1;
  const rx = new RegExp('<(/?)(' + tag + ')(?=[\\s>/])[^>]*>', 'gi');
  rx.lastIndex = from;
  let m;
  while ((m = rx.exec(html))) {
    if (m[1] === '/') { if (--depth === 0) return m.index; }
    else if (!m[0].endsWith('/>')) depth++;
  }
  return -1;
}
/** Reemplaza el contenido de cada elemento con data-cms="key". Devuelve [html, veces]. */
function applyText(html, key, inner) {
  const needle = 'data-cms="' + key + '"';
  let pos = 0, n = 0, i;
  while ((i = html.indexOf(needle, pos)) >= 0) {
    const lt = html.lastIndexOf('<', i);
    const m = /^<([a-z0-9]+)/i.exec(html.slice(lt, lt + 12));
    if (lt < 0 || !m) { pos = i + 1; continue; }
    const gt = html.indexOf('>', i);
    const end = findClose(html, m[1], gt + 1);
    if (end < 0) { pos = i + 1; continue; }
    html = html.slice(0, gt + 1) + inner + html.slice(end);
    pos = gt + 1 + inner.length; n++;
  }
  return [html, n];
}
function applySeo(html, which, val) {
  const e = escAttr(val);
  if (which === 'title') {
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => '<title>' + e + '</title>');
    html = html.replace(/(<meta property="og:title" content=")[^"]*(")/, (m, a, b) => a + e + b);
  } else {
    html = html.replace(/(<meta name="description" content=")[^"]*(")/, (m, a, b) => a + e + b);
    html = html.replace(/(<meta property="og:description" content=")[^"]*(")/, (m, a, b) => a + e + b);
  }
  return html;
}
/** Valor que va dentro de la página para un texto: raya roja y enlaces del sitio publicado. */
function textHTML(value, routes) { return prodLinks(redBar(value), routes); }

// ---------------------------------------------------------------- imágenes
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function imgTag(a, src, eager) {
  const cls = ((a.class || '').split(/\s+/).filter((c) => c && c !== 'ph').join(' ') + ' pic').trim();
  const size = (a['data-size'] || 'x').split('x');
  const w = a['data-w'] || size[0] || '', h = a['data-h'] || size[1] || '';
  const alt = a['data-alt'] || a['aria-label'] || '';
  return '<img class="' + escAttr(cls) + '" src="' + escAttr(src) + '" alt="' + escAttr(alt) + '" width="' + escAttr(w) + '" height="' + escAttr(h) + '" style="' + escAttr(a.style || '') + '" ' +
    (eager ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async" data-id="' + escAttr(a['data-id'] || '') + '">';
}
/** Cambia en la página las referencias a la pieza id por url y convierte el recuadro PENDIENTE en foto. */
function swapImage(html, id, url) {
  const e = reEsc(id);
  let out = html.replace(new RegExp('/?assets/img/(?:piezas/' + e + '|panel/' + e + '-\\d+)\\.(?:webp|jpe?g|png|avif)(?:\\?v=\\d+)?', 'g'), url);
  out = out.replace(new RegExp('<figure\\b[^>]*\\bdata-id="' + e + '"[^>]*>[\\s\\S]*?</figure>', 'g'), (fig, off) => {
    const a = attrsOf(fig.slice(0, fig.indexOf('>')));
    if (!/(^|\s)ph(\s|$)/.test(a.class || '')) return fig;
    const before = out.slice(0, off), mi = before.indexOf('<main');
    const eager = mi >= 0 && !/<img\b[^>]*\bdata-id="/.test(before.slice(mi)) && !/\bsmall\b/.test(a.class || '');
    return imgTag(a, url, eager);
  });
  return out;
}

/** Tipo y medidas de una imagen a partir de sus primeros bytes (JPEG, PNG o WebP). */
function imageInfo(buf) {
  if (buf.length < 32) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return { type: 'png', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const k = buf.toString('ascii', 12, 16);
    if (k === 'VP8X') return { type: 'webp', w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (k === 'VP8L') { const b = buf.readUInt32LE(21); return { type: 'webp', w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
    if (k === 'VP8 ') return { type: 'webp', w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    return null;
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const mk = buf[i + 1];
      if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { type: 'jpg', w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      if (mk === 0xd8 || mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { i += 2; continue; }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}
/** Imagen que llega del panel como data URL (ya reducida y recodificada en el navegador). */
function decodeImage(dataUrl, maxBytes) {
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new UserError('Formato no admitido. Use JPG, PNG o WebP.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > maxBytes) throw new UserError('La imagen pesa demasiado. Pruebe con una de menor tamaño.');
  const info = imageInfo(buf);
  if (!info) throw new UserError('No se pudo leer la imagen. Expórtela de nuevo como JPG o PNG.');
  if (info.w < 200 || info.h < 200) throw new UserError('La imagen es demasiado pequeña (mínimo 200 px por lado).');
  if (info.w > 4000 || info.h > 4000) throw new UserError('La imagen es demasiado grande.');
  return { buf, ...info };
}

// ---------------------------------------------------------------- noticias de Nosotros
const NEWS_RX = /(<script type="application\/json" id="news-data">)([\s\S]*?)(<\/script>)/;
const NEWS_IMG = /^\/?assets\/img\/noticias\/[a-z0-9-]{4,60}\.(webp|jpg|png)(\?v=\d+)?$/;
function validDate(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const x = new Date(d + 'T00:00:00Z');
  return !isNaN(x) && x.toISOString().slice(0, 10) === d;
}
function cleanNews(items, cats) {
  if (!Array.isArray(items)) throw new UserError('No llegaron las noticias.');
  if (items.length > 120) throw new UserError('Máximo 120 noticias.');
  const t = (v, n) => plain(String(v == null ? '' : v).slice(0, 4000)).slice(0, n);
  return items.map((it, i) => {
    const k = i + 1;
    if (!it || typeof it !== 'object') throw new UserError('La noticia ' + k + ' no es válida.');
    const n = { c: String(it.c || ''), d: String(it.d || ''), t: t(it.t, 160), x: t(it.x, 400), img: String(it.img || ''), u: String(it.u || '').trim() };
    if (!n.t) throw new UserError('La noticia ' + k + ' no tiene título.');
    if (!cats.includes(n.c)) throw new UserError('La noticia ' + k + ' tiene una categoría no válida.');
    // Categorías extra (una noticia puede estar también en Ecuador, por ejemplo)
    const cx = Array.isArray(it.cx) ? it.cx.map(String).filter((x, j, a) => cats.includes(x) && x !== n.c && a.indexOf(x) === j) : [];
    if (cx.length) n.cx = cx;
    if (!validDate(n.d)) throw new UserError('La noticia ' + k + ' tiene una fecha no válida.');
    if (n.img && !n.img.startsWith('data:') && !NEWS_IMG.test(n.img)) n.img = '';
    if (n.u && !/^(https?:\/\/[^\s"<>]{3,400}|[a-z0-9-]+\.html(#[a-z0-9-]+)?|\/[a-z0-9/-]*(#[a-z0-9-]+)?)$/i.test(n.u)) throw new UserError('El enlace de la noticia ' + k + ' no es válido (debe empezar con https://).');
    return n;
  });
}
function applyNews(html, items, routes) {
  const list = items.map((n) => Object.assign({}, n, { img: n.img && routes ? '/' + n.img.replace(/^\//, '') : n.img, u: n.u && routes && routes[n.u.split('#')[0]] ? routes[n.u.split('#')[0]] + (n.u.includes('#') ? '#' + n.u.split('#')[1] : '') : n.u }));
  const blob = JSON.stringify(list).replace(/<\//g, '<\\/');
  if (!NEWS_RX.test(html)) return [html, 0];
  return [html.replace(NEWS_RX, (m, a, b, c) => a + blob + c), 1];
}

class UserError extends Error {}

module.exports = { decode, escText, escAttr, plain, redBar, attrsOf, cleanText, prodLinks, findClose, applyText, applySeo, textHTML,
  swapImage, imageInfo, decodeImage, cleanNews, applyNews, NEWS_RX, UserError };
