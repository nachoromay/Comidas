// Imitación local de Supabase para probar: el inicio de sesión y la API son simulados,
// pero la base (Postgres), los permisos, las funciones SQL y la función "analizar" son las reales.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createHmac, createHash, randomBytes, randomUUID } from 'node:crypto'; import pg from 'pg';
const raiz = path.resolve(import.meta.dirname, '..'), pool = new pg.Pool({ host: '/tmp/pgc', port: 5544, user: 'postgres', database: 'comidas' });
const SECRETO = randomBytes(32), b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
export const control = { duracion: 3600, cortar: 0, guardados: 0, caido: false, demora: 0, registro: [] };
const firmar = (c) => { const t = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(c); return t + '.' + createHmac('sha256', SECRETO).update(t).digest('base64url'); };
const SERVICIO = firmar({ role: 'service_role', exp: 4e9 });
function leer(tok) { const [h, c, f] = (tok || '').split('.'); if (!f || createHmac('sha256', SECRETO).update(h + '.' + c).digest('base64url') !== f) return null; const j = JSON.parse(Buffer.from(c, 'base64url')); return j.exp > Date.now() / 1000 ? j : null; }
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version, content-profile, accept-profile', 'access-control-allow-methods': '*' };
const hash = (s) => createHash('sha256').update(s).digest('hex');
async function sesion(u) { const exp = Math.floor(Date.now() / 1000) + control.duracion, refresh = randomBytes(16).toString('hex'); await pool.query('insert into auth.sesiones values ($1,$2)', [refresh, u.id]);
  const user = { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  return { access_token: firmar({ sub: u.id, role: 'authenticated', email: u.email, aud: 'authenticated', exp }), token_type: 'bearer', expires_in: control.duracion, expires_at: exp, refresh_token: refresh, user }; }
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), trozos = []; for await (const t of req) trozos.push(t); const cuerpo = Buffer.concat(trozos);
  const out = (e, j) => { res.writeHead(e, { ...cors, 'content-type': 'application/json' }); res.end(j === undefined ? '' : JSON.stringify(j)); };
  if (req.method === 'OPTIONS') return out(204);
  if (u.pathname === '/_control') { Object.assign(control, JSON.parse(cuerpo || '{}')); return out(200, control); }
  if (control.caido) return req.socket.destroy();
  try {
    const tok = (req.headers.authorization || '').replace('Bearer ', ''), c = leer(tok);
    if (u.pathname === '/auth/v1/token') { const b = JSON.parse(cuerpo);
      const q = u.searchParams.get('grant_type') === 'password' ? await pool.query('select * from auth.users where email=$1 and clave_hash=$2', [b.email, hash(b.password)])
        : await pool.query('with s as (delete from auth.sesiones where refresh=$1 returning user_id) select x.* from auth.users x join s on s.user_id=x.id', [b.refresh_token]);
      return q.rows[0] ? out(200, await sesion(q.rows[0])) : out(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); }
    if (u.pathname === '/auth/v1/user') return c ? out(200, { id: c.sub, email: c.email, role: c.role, aud: 'authenticated' }) : out(401, { msg: 'invalid JWT' });
    if (u.pathname === '/auth/v1/logout') return out(204);
    if (u.pathname.startsWith('/functions/v1/')) { const r = await fetch('http://localhost:8001/', { method: req.method, headers: { authorization: req.headers.authorization || '', 'content-type': 'application/json' }, body: cuerpo }); const t = await r.text(); res.writeHead(r.status, { ...cors, 'content-type': 'application/json' }); return res.end(t); }
    if (u.pathname.startsWith('/rest/v1/')) {
      if (control.demora && u.pathname.endsWith('/guardar_comida')) await new Promise((r) => setTimeout(r, control.demora));
      if (tok && !tok.startsWith('sb_') && !c) return out(401, { code: 'PGRST301', message: 'JWT expired' });
      const rol = c?.role ?? 'anon', cli = await pool.connect();
      try { await cli.query('begin'); await cli.query(`set local role ${rol}`); await cli.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify(c ?? { role: 'anon' })]);
        const n = u.pathname.replace('/rest/v1/', ''); let j;
        if (n.startsWith('rpc/')) { const a = JSON.parse(cuerpo.length ? cuerpo : '{}'), k = Object.keys(a), f = n.slice(4).replace(/\W/g, '');
          const q = await cli.query(`select ${f === 'buscar_usda' ? 'coalesce(jsonb_agg(to_jsonb(x)),\'[]\')' : 'to_jsonb(x)'} j from public.${f}(${k.map((x, i) => `${x.replace(/\W/g, '')} => $${i + 1}`).join(',')}) x`, k.map((x) => (typeof a[x] === 'object' ? JSON.stringify(a[x]) : a[x]))); j = q.rows[0].j;
          if (f === 'guardar_comida') { control.guardados++; control.registro.push(a.p.id); }
        } else j = (await cli.query(`select * from public.${n.replace(/\W/g, '')}`)).rows;
        await cli.query('commit');
        if (n === 'rpc/guardar_comida' && control.cortar > 0) { control.cortar--; return req.socket.destroy(); }   // se guardó, pero el teléfono nunca se entera
        return out(200, j);
      } catch (e) { await cli.query('rollback'); return out(e.code === '42501' ? (rol === 'anon' ? 401 : 403) : 400, { code: e.code, message: e.message }); } finally { cli.release(); }
    }
    out(404, {});
  } catch (e) { console.error(e); out(500, { message: String(e) }); }
}).listen(54321);
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const CLAVE = 'sb_publishable_local';
http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.startsWith('/comidas')) p = p.slice(8); if (p === '/' || p === '') p = '/index.html';
  const f = path.join(raiz, 'docs', path.normalize(p)); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  let d = fs.readFileSync(f); if (/config\.js$|index\.html$/.test(f)) d = d.toString().replace('https://ogqasnnpnmblullywxsq.supabase.co', 'http://localhost:54321').replace(/sb_publishable_\w+/, CLAVE);
  res.writeHead(200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream' }); res.end(d); }).listen(8080);
fs.writeFileSync('/tmp/servicio.jwt', SERVICIO); console.log('listo');
