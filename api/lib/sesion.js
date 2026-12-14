'use strict';
/**
 * Acceso único al panel: usuario y contraseña definidos como variables de la app en Azure
 * (PANEL_USUARIO, PANEL_CLAVE). La sesión es una cookie firmada que dura 1 hora sin actividad.
 * PANEL_CLAVE puede ser la contraseña tal cual o el «código» que genera /gestioninternaoj/clave
 * (pbkdf2$iteraciones$sal$hash): así nadie más que el dueño conoce la contraseña.
 */
const crypto = require('crypto');

const COOKIE = 'ojpanel';
const IDLE = 3600;               // segundos sin actividad antes de cerrar la sesión
const FAILS_IP = 5, FAILS_ALL = 40;

function secret() {
  const c = process.env.PANEL_CLAVE || '';
  const base = process.env.PANEL_SECRETO || (c + '|' + (process.env.GITHUB_TOKEN || ''));
  return crypto.createHash('sha256').update('ojpanel|' + base).digest();
}
const b64u = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
function sign(data) { return b64u(crypto.createHmac('sha256', secret()).update(data).digest()); }
function eq(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }

function issue(user) {
  const p = b64u(JSON.stringify({ u: user, e: Math.floor(Date.now() / 1000) + IDLE }));
  return p + '.' + sign(p);
}
function cookieHeader(value, maxAge) {
  return COOKIE + '=' + value + '; Path=/api/panel; HttpOnly; Secure; SameSite=Strict; Max-Age=' + maxAge;
}
function readCookie(req) {
  const raw = (req.headers && (req.headers.cookie || req.headers.Cookie)) || '';
  const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)').exec(raw);
  return m ? m[1] : '';
}
/** Usuario de la sesión o null. */
function check(req) {
  if (!process.env.PANEL_CLAVE) return null;
  const v = readCookie(req); const i = v.lastIndexOf('.');
  if (i < 1 || !eq(sign(v.slice(0, i)), v.slice(i + 1))) return null;
  try {
    const p = JSON.parse(Buffer.from(v.slice(0, i).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
    if (!p.e || p.e < Date.now() / 1000) return null;
    return p.u;
  } catch (e) { return null; }
}

function verifyPassword(pass) {
  const conf = process.env.PANEL_CLAVE || '';
  if (!conf) return false;
  const m = /^pbkdf2\$(\d{5,7})\$([A-Za-z0-9+/=_-]{16,})\$([A-Za-z0-9+/=_-]{40,})$/.exec(conf);
  if (m) {
    const salt = Buffer.from(m[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const want = Buffer.from(m[3].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const got = crypto.pbkdf2Sync(String(pass).normalize('NFC'), salt, Math.min(+m[1], 2000000), want.length, 'sha256');
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(pass), h(conf));
}

// límite de intentos (por instancia de la función; además cada intento fallido espera ~1 s)
const fails = [];
function ipOf(req) {
  const h = req.headers || {};
  return String(h['x-forwarded-for'] || h['x-client-ip'] || h['client-ip'] || '0').split(',')[0].trim().replace(/:\d+$/, '').slice(0, 64);
}
function locked(ip) {
  const now = Date.now();
  while (fails.length && now - fails[0].t > 3600e3) fails.shift();
  const mine = fails.filter((f) => f.ip === ip && now - f.t < 900e3);
  if (mine.length >= FAILS_IP) return Math.ceil((900e3 - (now - mine[mine.length - 1].t)) / 60e3);
  if (fails.length >= FAILS_ALL) return Math.ceil((3600e3 - (now - fails[0].t)) / 60e3);
  return 0;
}
function fail(ip) { fails.push({ ip, t: Date.now() }); }

async function login(req) {
  const ip = ipOf(req);
  const wait = locked(ip);
  if (wait) return { error: 'Demasiados intentos. Espere ' + wait + ' min y vuelva a intentar.' };
  const b = req.body || {};
  const user = String(b.usuario || '').trim().slice(0, 60), pass = String(b.clave || '').slice(0, 200);
  const want = process.env.PANEL_USUARIO || 'omodajaecoo';
  const ok = eq(user.toLowerCase(), want.toLowerCase()) & verifyPassword(pass);
  if (!ok) { fail(ip); await new Promise((r) => setTimeout(r, 700 + Math.random() * 600)); return { error: 'Usuario o contraseña incorrectos.' }; }
  return { user: want };
}

module.exports = { COOKIE, IDLE, issue, check, cookieHeader, login, verifyPassword, ipOf };
