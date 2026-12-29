// El plan de nutrición: secciones del día, reparto, sugerencias y ajuste por peso. Sin pantalla, para poder probarlo.
export const SECCIONES = [
  { id: 'desayuno', nombre: 'Desayuno', hasta: 12.5 * 60, base: { kcal: 650, prot: 30, carb: 90, gras: 19 } },
  { id: 'almuerzo', nombre: 'Almuerzo', hasta: 16.5 * 60, base: { kcal: 950, prot: 45, carb: 135, gras: 25 } },
  { id: 'merienda', nombre: 'Merienda', hasta: 20.5 * 60, base: { kcal: 750, prot: 35, carb: 115, gras: 17 } },
  { id: 'snacks', nombre: 'Snacks', hasta: 24 * 60, base: { kcal: 350, prot: 10, carb: 50, gras: 12 } },
  { id: 'cena', nombre: 'Cena', hasta: 24 * 60, base: { kcal: 700, prot: 40, carb: 100, gras: 17 } },
];
export const nombreTipo = (id) => SECCIONES.find((s) => s.id === id)?.nombre ?? 'Snacks';
export const minutos = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
export function tipoPorHora(min) { return min < 240 ? 'snacks' : min < 750 ? 'desayuno' : min < 990 ? 'almuerzo' : min < 1200 ? 'merienda' : 'cena'; }
const N = ['kcal', 'prot', 'carb', 'gras'];

/**
 * Cuánto conviene comer en cada sección que queda. Lo que cuenta es el total del día:
 * si te salteás una, lo que falta se reparte entre las siguientes según su peso en el plan.
 */
export function repartir(metas, total, conComida, min) {
  const quedan = SECCIONES.filter((s) => !conComida.has(s.id) && min < s.hasta), r = {};
  for (const s of SECCIONES) r[s.id] = conComida.has(s.id) ? { estado: 'cargada' } : quedan.includes(s) ? { estado: 'falta' } : { estado: 'salteada' };
  let sobra = Math.max(0, metas.kcal - total.kcal);
  for (const s of quedan) {
    for (const k of N) {
      const suma = quedan.reduce((a, x) => a + x.base[k], 0);
      let v = Math.max(0, metas[k] - total[k]) * s.base[k] / suma;
      const base3400 = { kcal: 3400, prot: 160, carb: 490, gras: 90 }[k];
      v = Math.min(v, s.base[k] * metas[k] / base3400 * 1.5);                       // nadie recupera un día entero en una cena
      r[s.id][k] = k === 'kcal' ? Math.round(v / 10) * 10 : Math.round(v);
    }
    sobra -= r[s.id].kcal;
  }
  return { secciones: r, sinLugar: quedan.length ? Math.max(0, Math.round(sobra / 10) * 10) : 0 };
}

/** A la hora de la merienda, cuánto venís por debajo de lo que tocaba hasta el almuerzo. 0 si venís bien. */
export function atrasoMerienda(metas, total, conComida, min) {
  if (min < 15.5 * 60 || min >= 20.5 * 60 || conComida.has('merienda')) return 0;
  const tocaba = 1600 * metas.kcal / 3400, falta = tocaba - total.kcal;
  return falta > tocaba * 0.15 ? Math.round(falta / 10) * 10 : 0;
}

const it = (nombre, cantidad, medida, gramos, estado, usda_id, usda_nombre, kcal_100, prot_100, carb_100, gras_100) =>
  ({ nombre, cantidad, medida, gramos, estado, fuente: 'usda', usda_id, usda_nombre, confianza: 'alta', kcal_100, prot_100, carb_100, gras_100 });
const BANANA = it('Banana', 1, 'unidad', 115, 'crudo', 1105314, 'Bananas, ripe and slightly ripe, raw', 97, 0.74, 23, 0.29);
const avena = (n) => it('Avena', n, 'cucharada', n * 8, 'crudo', 2346396, 'Oats, whole grain, rolled, old fashioned', 379, 13.5, 68.7, 5.89);
// Valores de USDA FoodData Central (Foundation), copiados de la base el 29/12/2026.
export const FACILES = [
  { nombre: 'Batido de banana y avena', alimentos: [it('Leche entera', 1.5, 'vaso', 300, '', 746782, 'Milk, whole, 3.25% milkfat, with added vitamin D', 60, 3.27, 4.63, 3.2), BANANA, avena(5), it('Mantequilla de maní', 1, 'cucharada', 16, '', 2262072, 'Peanut butter, creamy', 589, 24, 22.7, 49.4)] },
  { nombre: 'Yogur griego con avena y banana', alimentos: [it('Yogur griego natural', 1, 'pote', 170, '', 2259794, 'Yogurt, Greek, plain, whole milk', 94.5, 8.78, 4.75, 4.39), avena(6), BANANA] },
  { nombre: '2 sándwiches de jamón y queso', alimentos: [it('Pan lactal', 4, 'rebanada', 112, '', 2758993, 'Bread, white, commercial', 263, 9.5, 50, 2.84), it('Jamón cocido', 3, 'feta', 60, '', 746952, 'Ham, sliced, restaurant', 121, 19.6, 2.36, 3.68), it('Queso', 2, 'feta', 40, '', 329370, 'Cheese, mozzarella, low moisture, part-skim', 298, 23.7, 4.44, 20.4)] },
];

/** Medidas caseras de lo que más se repite, en gramos ya cocidos y servidos. Aproximadas: porciones típicas de USDA redondeadas. */
const MEDIDAS = [
  [/s[áa]ndwich|empanada|ensalada|sopa|guiso|tarta|pizza|wrap|taco|nugget|alita|arroz con leche|con pan\b/i, null],
  [/milanesa/i, 'milanesa', 130], [/arroz/i, 'taza', 160], [/fideo|pasta|spag|espagu|tallar[ií]n|macarr|penne|mo[ñn]ito|fettu|[ñn]oqui|raviol/i, 'taza', 140],
  [/lenteja|garbanzo|poroto|alubia|frijol/i, 'taza', 170], [/pur[ée]/i, 'taza', 210], [/quinoa|cusc[uú]s/i, 'taza', 170], [/avena cocida|porridge/i, 'taza', 235],
  [/(muslo|pata|contramuslo).*pollo|pollo.*(muslo|pata)/i, 'pata muslo', 150], [/pechuga|suprema|pollo/i, 'pechuga', 170],
  [/bife|churrasco|entrecot|lomo|carne asada/i, 'bife', 170], [/salm[oó]n|merluza|pescado|filet/i, 'filete', 150], [/huevo/i, 'huevo', 50],
];
/** Lo que más calorías suma en el plato: conviene preguntar cuánto fue, porque ahí un error pesa más. */
export function preguntaCantidad(alimentos) {
  const a = alimentos.filter((x) => x.gramos > 0).reduce((m, x) => (!m || x.gramos * x.kcal_100 > m.gramos * m.kcal_100 ? x : m), null);
  if (!a) return null;
  const m = a.estado === 'crudo' ? null : MEDIDAS.find(([re]) => re.test(a.nombre)), suelta = /^(g|gr|gramos?|ml)$/i.test(a.medida);
  if (!m?.[1] && (suelta || !(a.cantidad > 0))) return null;
  const unidad = m?.[1] ?? a.medida, gramos = m?.[1] ? m[2] : Math.round(a.gramos / a.cantidad * 10) / 10;
  return { id: a.id, nombre: a.nombre, unidad, gramos, opciones: [0.5, 1, 1.5, 2] };
}

/** Porción de un plato que rinde varias. */
export const porcion = (alimentos, factor) => alimentos.map((a) => ({ ...a, cantidad: Math.max(0.01, Math.round(a.cantidad * factor * 100) / 100), gramos: Math.max(0.1, Math.round(a.gramos * factor * 10) / 10) }));

const DIA = 864e5, dia = (f) => Math.round(Date.parse(f + 'T12:00:00Z') / DIA);
/**
 * Ritmo de suba con promedios semanales (un peso suelto cambia por agua y comida).
 * Compara esta semana con la de hace 2, o hace 3 si hay datos. Pide al menos 2 pesajes por semana.
 */
export function ritmo(pesos, hoy, ajustadoEn) {
  const h = dia(hoy), semana = (atras) => { const v = pesos.filter((p) => { const d = h - dia(p.fecha); return d >= atras && d < atras + 7; }).map((p) => +p.kg); return v.length >= 2 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const ahora = semana(0), h2 = semana(14), h3 = semana(21);
  if (ahora === null || (h2 === null && h3 === null)) return null;
  const semanas = h3 !== null ? 3 : 2, r = Math.round((ahora - (h3 ?? h2)) / semanas * 100) / 100;
  const esperar = ajustadoEn && h - dia(ajustadoEn) < 21;                              // después de un cambio, 3 semanas para ver el efecto
  return { porSemana: r, semanas, promedio: Math.round(ahora * 10) / 10, cambio: esperar ? 0 : r < 0.2 ? 150 : r > 0.4 ? -150 : 0, esperar: !!esperar };
}
/** El ajuste va entero a los carbohidratos (4 kcal por gramo). */
export const ajustar = (m, cambio) => ({ ...m, kcal: m.kcal + cambio, carb: m.carb + Math.round(cambio / 4) });
