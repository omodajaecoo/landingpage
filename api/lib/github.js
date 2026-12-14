'use strict';
/**
 * Acceso mínimo a la API de GitHub (sin dependencias): leer archivos de la rama y publicar
 * varios cambios como un solo commit. Si otra edición llegó antes, se reintenta desde cero.
 */
const API = process.env.GITHUB_API || 'https://api.github.com';

function cfg() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw Object.assign(new Error('Falta la variable GITHUB_TOKEN en la configuración de Azure.'), { config: true });
  const repo = process.env.GITHUB_REPO || 'omodajaecoo/landingpage';
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw Object.assign(new Error('GITHUB_REPO no es válido (formato dueño/repositorio).'), { config: true });
  return { token, repo, branch: process.env.GITHUB_RAMA || 'main' };
}

async function gh(method, path, body, accept) {
  const c = cfg();
  const r = await fetch(API + '/repos/' + c.repo + path, {
    method,
    headers: { Authorization: 'Bearer ' + c.token, Accept: accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'omodajaecoo-panel', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (accept === 'raw') return r;
  const txt = await r.text();
  let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
  if (!r.ok) {
    const err = new Error('GitHub respondió ' + r.status + (j && j.message ? ': ' + j.message : ''));
    err.status = r.status;
    if (r.status === 401) { err.config = true; err.message = 'El token de GitHub (GITHUB_TOKEN) no es válido o venció.'; }
    if (r.status === 403 || r.status === 404) err.perm = true;
    throw err;
  }
  return j;
}

async function head() {
  const c = cfg();
  const ref = await gh('GET', '/git/ref/heads/' + encodeURIComponent(c.branch));
  const commit = await gh('GET', '/git/commits/' + ref.object.sha);
  return { sha: ref.object.sha, tree: commit.tree.sha };
}

/** Texto de un archivo en un commit (null si no existe). */
async function read(path, ref) {
  const c = cfg();
  const r = await fetch(API + '/repos/' + c.repo + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(ref), {
    headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github.raw', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'omodajaecoo-panel' },
  });
  if (r.status === 404) return null;
  if (r.status === 401) throw Object.assign(new Error('El token de GitHub (GITHUB_TOKEN) no es válido o venció.'), { config: true });
  if (!r.ok) throw Object.assign(new Error('No se pudo leer ' + path + ' en GitHub (' + r.status + ').'), { status: r.status, perm: r.status === 403 });
  return await r.text();
}

/** Lista de archivos de una carpeta (nombres). */
async function list(dir, ref) {
  try {
    const j = await gh('GET', '/contents/' + dir.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(ref));
    return Array.isArray(j) ? j.map((x) => x.name) : [];
  } catch (e) { if (e.status === 404) return []; throw e; }
}

/**
 * Ejecuta work(ctx) sobre la última versión de la rama y publica lo que devuelva como un commit.
 * ctx.read(path) lee (con caché) en esa versión. work devuelve { message, files: [{path, text}|{path, base64}|{path, remove:true}], result }.
 */
async function transaction(work, tries = 4) {
  const c = cfg();
  for (let n = 1; ; n++) {
    const h = await head();
    const cache = new Map();
    const ctx = { sha: h.sha, read: (p) => { if (!cache.has(p)) cache.set(p, read(p, h.sha)); return cache.get(p); }, list: (d) => list(d, h.sha) };
    const out = await work(ctx);
    if (!out || !out.files || !out.files.length) return Object.assign({ sha: null }, out);
    const tree = [];
    for (const f of out.files) {
      if (f.remove) tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null });
      else if (f.base64 != null) {
        const b = await gh('POST', '/git/blobs', { content: f.base64, encoding: 'base64' });
        tree.push({ path: f.path, mode: '100644', type: 'blob', sha: b.sha });
      } else tree.push({ path: f.path, mode: '100644', type: 'blob', content: f.text });
    }
    const t = await gh('POST', '/git/trees', { base_tree: h.tree, tree });
    const who = { name: 'Panel de contenidos', email: 'panel@omodajaecoo.ec', date: new Date().toISOString() };
    const cm = await gh('POST', '/git/commits', { message: out.message, tree: t.sha, parents: [h.sha], author: who, committer: who });
    try {
      await gh('PATCH', '/git/refs/heads/' + encodeURIComponent(c.branch), { sha: cm.sha, force: false });
      return Object.assign({}, out, { sha: cm.sha, files: undefined });
    } catch (e) {
      if (e.status === 422 && n < tries) { await new Promise((r) => setTimeout(r, 300 * n)); continue; }   // alguien publicó antes: se rehace sobre lo nuevo
      throw e;
    }
  }
}

async function commits(path, n) {
  return gh('GET', '/commits?sha=' + encodeURIComponent(cfg().branch) + '&path=' + encodeURIComponent(path) + '&per_page=' + (n || 60));
}
async function runs(sha) {
  return gh('GET', '/actions/runs?head_sha=' + encodeURIComponent(sha) + '&per_page=5');
}

module.exports = { cfg, gh, head, read, list, transaction, commits, runs };
