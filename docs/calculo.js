// Cuentas con enteros para que den exactamente lo mismo que la base de datos.
const r = Math.round;
export const kcalDe = (gramos, por100) => Math.floor((r(gramos * 10) * r(por100 * 10) + 5000) / 10000);
export const macroDe = (gramos, por100) => Math.floor((r(gramos * 10) * r(por100 * 100) + 5000) / 10000) / 10;

export function valores(a) {
  return { kcal: kcalDe(a.gramos, a.kcal_100), prot: macroDe(a.gramos, a.prot_100), carb: macroDe(a.gramos, a.carb_100), gras: macroDe(a.gramos, a.gras_100) };
}
export function sumar(alimentos) {
  let k = 0, p = 0, c = 0, g = 0;
  for (const a of alimentos) { const v = valores(a); k += v.kcal; p += r(v.prot * 10); c += r(v.carb * 10); g += r(v.gras * 10); }
  return { kcal: k, prot: p / 10, carb: c / 10, gras: g / 10 };
}
/** Rango de calorías cuando la IA dudó del peso. Los errores de varios alimentos se compensan en parte: no se suman los extremos. */
export function rangoKcal(alimentos) {
  let k = 0, menos = 0, mas = 0;
  for (const a of alimentos) { const v = kcalDe(a.gramos, a.kcal_100); k += v; if (a.rango) { menos += (v - kcalDe(a.rango[0], a.kcal_100)) ** 2; mas += (kcalDe(a.rango[1], a.kcal_100) - v) ** 2; } }
  return menos + mas > 0 ? { min: r((k - Math.sqrt(menos)) / 10) * 10, max: r((k + Math.sqrt(mas)) / 10) * 10 } : null;
}
const n0 = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
export const f0 = (n) => n0.format(n), f1 = (n) => n1.format(n), f2 = (n) => n2.format(n);
export const aNumero = (s) => { const t = String(s).trim().replace(',', '.'); return t === '' ? NaN : Number(t); };

const p2 = (n) => String(n).padStart(2, '0');
export const fechaLocal = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const horaLocal = (d = new Date()) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const zonaLocal = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const nombreDia = (f) => new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(f + 'T12:00:00'));
export const uuid = () => crypto.randomUUID();

/** Los tres límites que frenan el análisis. `hasta` es la hora (en ms) en la que se puede volver a analizar. */
export const LIMITES = ['ocupada', 'limite_dia', 'tope'];
export function falta(ms) {
  const s = Math.max(1, Math.ceil(ms / 1000)); if (s <= 90) return `${s} ${s === 1 ? 'segundo' : 'segundos'}`;
  const m = Math.ceil(s / 60), h = Math.floor(m / 60); return !h ? `${m} minutos` : m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}
export function textoLimite({ codigo, hasta }, ahora = Date.now()) {
  const cual = { ocupada: 'Límite por minuto de la IA gratis.', limite_dia: 'Límite diario de la IA gratis.', tope: 'Ya usaste tus 20 análisis de hoy.' }[codigo];
  if (!hasta) return `${cual} No sé cuánto falta: probá más tarde.`;
  if (hasta <= ahora) return `${cual} Ya podés probar de nuevo.`;
  return `${cual} ${codigo === 'ocupada' ? 'Faltan' : 'Vas a poder analizar de nuevo en'} ${falta(hasta - ahora)}${hasta - ahora > 90e3 ? ` (a las ${horaLocal(new Date(hasta))})` : ''}.`;
}
