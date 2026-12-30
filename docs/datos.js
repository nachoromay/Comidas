// Supabase es la única fuente de verdad. IndexedDB guarda solo lo que todavía no se pudo enviar.
import { SUPABASE_URL, SUPABASE_CLAVE_PUBLICA } from './config.js';
import { uuid, LIMITES, textoLimite } from './calculo.js';

const CLAVE_SESION = 'comidas-sesion';
export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLAVE_PUBLICA, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: CLAVE_SESION },
});

/** Sesión guardada en el teléfono: sirve para no echarte al login por abrir la app sin internet. */
export function sesionLocal() {
  try { const s = JSON.parse(localStorage.getItem(CLAVE_SESION)); return s?.refresh_token && s.user?.id ? s : null; } catch { return null; }
}

export class ErrorDatos extends Error {
  constructor(tipo, mensaje, codigo) { super(mensaje); this.tipo = tipo; this.codigo = codigo; }   // tipo: 'red' | 'sesion' | 'rechazo'
}

async function rpc(nombre, args) {
  let r;
  try { r = await sb.rpc(nombre, args).abortSignal(AbortSignal.timeout(20000)); }
  catch (e) { throw new ErrorDatos('red', 'No hay conexión con Supabase.'); }
  if (!r.error) return r.data;
  if (r.status === 401 || r.error.code === 'PGRST301' || r.error.code === '42501') throw new ErrorDatos(sesionLocal() && !navigator.onLine ? 'red' : 'sesion', 'Tu sesión venció. Entrá de nuevo.');
  if (!r.status || r.status >= 500 || r.status === 408 || r.status === 429) throw new ErrorDatos('red', 'No hay conexión con Supabase.');
  throw new ErrorDatos('rechazo', r.error.message || 'Supabase rechazó el pedido.');
}

export const leerDia = (fecha) => rpc('leer_dia', { p_fecha: fecha });
export const guardarMetas = (m) => rpc('guardar_metas', { p: m });
export const guardarPeso = (fecha, kg) => rpc('guardar_peso', { p_fecha: fecha, p_kg: kg });
export async function guardarPlato(p) {
  const g = await rpc('guardar_plato', { p });
  if (g?.id !== p.id || g.version < p.version) throw new ErrorDatos('red', 'Supabase no confirmó el guardado.');
  return g;
}
export const exportar = () => rpc('exportar');

export async function analizar({ imagen = null, texto = '', nota = '', receta = false }) {
  let token;
  try { token = (await sb.auth.getSession()).data.session?.access_token; } catch { /* sin red */ }
  if (!token) throw new ErrorDatos(sesionLocal() ? 'red' : 'sesion', 'No hay conexión.');
  let r, j;
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/analizar`, {
      method: 'POST', signal: AbortSignal.timeout(140000),
      headers: { authorization: `Bearer ${token}`, apikey: SUPABASE_CLAVE_PUBLICA, 'content-type': 'application/json' },
      body: JSON.stringify({ imagen, texto, nota, receta }),
    });
    j = await r.json();
  } catch { throw new ErrorDatos('red', 'Se cortó la conexión.'); }
  if (r.ok) return { ...j, alimentos: j.alimentos.map(conId) };
  if (r.status === 401) throw new ErrorDatos('sesion', 'Tu sesión venció. Entrá de nuevo.');
  if (LIMITES.includes(j.error)) {
    const limite = { codigo: j.error, hasta: j.espera > 0 ? Date.now() + j.espera * 1000 : 0 };
    throw Object.assign(new ErrorDatos('ia', textoLimite(limite), j.error), { limite });
  }
  throw new ErrorDatos('ia', j.mensaje || 'Falló el análisis. Probá de nuevo.', j.error);
}
export const conId = (a) => ({ ...a, id: uuid() });

// ───────── Lo pendiente de enviar ─────────
let _bd;
function bd() {
  return _bd ??= new Promise((ok, mal) => {
    const p = indexedDB.open('comidas-pendientes', 1);
    p.onupgradeneeded = () => { p.result.createObjectStore('pendientes', { keyPath: 'id' }); p.result.createObjectStore('borrador', { keyPath: 'k' }); };
    p.onsuccess = () => { p.result.onversionchange = () => { p.result.close(); _bd = null; }; p.result.onclose = () => { _bd = null; }; ok(p.result); };
    p.onerror = () => { _bd = null; mal(p.error); };
  });
}
async function tx(almacen, modo, hacer) {
  const b = await bd();
  return new Promise((ok, mal) => {
    const t = b.transaction(almacen, modo); let res;
    const pedido = hacer(t.objectStore(almacen)); if (pedido) pedido.onsuccess = () => { res = pedido.result; };
    t.oncomplete = () => ok(res); t.onerror = t.onabort = () => mal(t.error || new Error('No se pudo escribir en el teléfono'));
  });
}
const mio = (x) => x.user === sesionLocal()?.user.id;
export const pendientes = async () => (await tx('pendientes', 'readonly', (s) => s.getAll())).filter(mio).sort((a, b) => a.creado - b.creado);
const ponerPendiente = (p) => tx('pendientes', 'readwrite', (s) => s.put(p));

/** Cambia o quita un pendiente solo si nadie lo tocó mientras se enviaba. */
async function siSigueIgual(id, version, nuevo) {
  const b = await bd();
  return new Promise((ok, mal) => {
    const t = b.transaction('pendientes', 'readwrite'), s = t.objectStore('pendientes'); let hecho = false;
    s.get(id).onsuccess = (e) => { const a = e.target.result; if (a && a.comida.version === version) { hecho = true; nuevo ? s.put(nuevo) : s.delete(id); } };
    t.oncomplete = () => ok(hecho); t.onerror = t.onabort = () => mal(t.error);
  });
}

export const leerBorrador = async () => { const b = await tx('borrador', 'readonly', (s) => s.get('actual')); return b && mio(b) ? b.datos : null; };
export const ponerBorrador = (datos) => tx('borrador', 'readwrite', (s) => s.put({ k: 'actual', user: sesionLocal()?.user.id, datos }));
export const quitarBorrador = () => tx('borrador', 'readwrite', (s) => s.delete('actual'));

/** Primero queda anotada en el teléfono y después se envía: si la app se cierra en el medio, no se pierde. */
export async function encolar(comida, extra = {}) {
  await ponerPendiente({ id: comida.id, user: sesionLocal()?.user.id, creado: Date.now(), comida, analizar: false, imagen: null, texto: '', error: '', desde: 0, ...extra });
}
export const descartarPendiente = (id) => tx('pendientes', 'readwrite', (s) => s.delete(id));
export async function reintentarYa(id) { const p = (await pendientes()).find((x) => x.id === id); if (p) await ponerPendiente({ ...p, desde: 0, error: '', limite: null }); }

const avisos = { cambio() {}, guardada() {}, sesion() {} };
export const alEnviar = (a) => Object.assign(avisos, a);

let enCurso = null, otraVuelta = false;
export function enviar() {
  if (enCurso) { otraVuelta = true; return enCurso; }
  const tarea = async () => { do { otraVuelta = false; await unaVuelta(); } while (otraVuelta); };
  enCurso = (navigator.locks ? navigator.locks.request('enviar-comidas', { ifAvailable: true }, (l) => (l ? tarea() : null)) : tarea())
    .catch((e) => console.error(e)).finally(() => { enCurso = null; });
  return enCurso;
}

async function unaVuelta() {
  for (let p of await pendientes()) {
    if (p.desde > Date.now()) continue;
    try {
      if (p.analizar) {
        const r = await analizar({ imagen: p.imagen, texto: p.texto, nota: p.comida.nota });
        if (!r.alimentos.length) throw new ErrorDatos('ia', 'La IA no encontró comida. Tocá para cargarla a mano.', 'vacia');
        const listo = { ...p, analizar: false, imagen: null, error: '', limite: null, comida: { ...p.comida, alimentos: r.alimentos, ...(p.imagen && { ia: loQueDijoLaIA(r.alimentos) }), revisar: true } };
        if (!(await siSigueIgual(p.id, p.comida.version, listo))) continue;
        p = listo; avisos.cambio();
      }
      const g = await rpc('guardar_comida', { p: p.comida });
      // Recién acá cuenta como guardada: Supabase devolvió la misma comida.
      if (g?.id !== p.id || g.version < p.comida.version || !g.alimentos?.length) throw new ErrorDatos('red', 'Supabase no confirmó el guardado.');
      await siSigueIgual(p.id, p.comida.version, null);
      avisos.guardada(g);
    } catch (e) {
      if (!(e instanceof ErrorDatos)) throw e;
      if (e.tipo === 'red') break;
      if (e.tipo === 'sesion') { avisos.sesion(); break; }
      const espera = { ocupada: 70e3, limite_dia: 1800e3, tope: 3600e3, sin_clave: 3600e3, clave: 3600e3, saldo: 3600e3, vacia: 1e12 }[e.codigo] ?? (e.tipo === 'ia' ? 120e3 : 600e3);
      await siSigueIgual(p.id, p.comida.version, { ...p, error: e.message, limite: e.limite ?? null, desde: e.limite?.hasta || Date.now() + espera });
      avisos.cambio();
    }
  }
}

/** Se guarda junto a la comida para que la app aprenda de lo que corregís. */
export const loQueDijoLaIA = (alimentos) => alimentos.map((a) => ({ id: a.id, nombre: a.nombre, usda_id: a.usda_id ?? null, gramos: a.gramos_ia ?? a.gramos }));

// ───────── Foto: se achica y se pasa a JPEG antes de salir del teléfono ─────────
export async function prepararFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error('No pude abrir esa foto. Probá con otra.'); });
    const aJpeg = (max, calidad) => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', calidad); c.width = c.height = 0; return d;
    };
    const imagen = aJpeg(1536, 0.8); let mini = aJpeg(320, 0.7);
    if (mini.length > 140000) mini = aJpeg(240, 0.5);
    if (!imagen.startsWith('data:image/jpeg')) throw new Error('No pude abrir esa foto. Probá con otra.');
    let guardable = aJpeg(768, 0.7); if (guardable.length > 500000) guardable = aJpeg(512, 0.6);      // la que queda guardada para aprender
    return { imagen, mini, guardable };
  } finally { URL.revokeObjectURL(url); }
}
