import { sb, sesionLocal, leerDia, guardarMetas, guardarPeso, guardarPlato, exportar, analizar, conId, loQueDijoLaIA, pendientes, encolar, descartarPendiente, reintentarYa, enviar, alEnviar, leerBorrador, ponerBorrador, quitarBorrador, prepararFoto } from './datos.js';
import { SECCIONES, nombreTipo, minutos, tipoPorHora, repartir, atrasoMerienda, FACILES, porcion, ritmo, ajustar, preguntaCantidad } from './plan.js';
import { valores, sumar, f0, f1, f2, aNumero, fechaLocal, horaLocal, zonaLocal, nombreDia, uuid, textoLimite, rangoKcal } from './calculo.js';

const $ = (s, r = document) => r.querySelector(s);
const pantalla = $('#pantalla'), hoja = $('#hoja'), hoja2 = $('#hoja2'), aviso = $('#aviso'), archivo = $('#archivo');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (d, t = 24) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  camara: '<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>',
  lapiz: '<path d="M4 20l4.2-1L19 8.2a2 2 0 0 0 0-2.8l-.4-.4a2 2 0 0 0-2.8 0L5 15.8 4 20z"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  repetir: '<path d="M17 2.5l3.5 3.5L17 9.5"/><path d="M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5M7 21.5L3.5 18 7 14.5"/><path d="M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', mas: '<path d="M12 5v14M5 12h14"/>', menos: '<path d="M5 12h14"/>', plato: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>',
};

const E = { hoy: fechaLocal(), datos: null, pend: [], estado: 'cargando', error: '', borrador: null };
let ed = null;          // abierto: { modo:'comida'|'plato', etapa:'previa'|'editar', comida, preguntas, resueltas, imagen, texto, nueva, original }
let guardando = false;  // solo mientras se anota en el teléfono; el envío sigue solo
let tipoElegido = null; // sección desde la que tocaste "+"

// ═════════ Pantalla Hoy ═════════
function listaDelDia() {
  const m = new Map((E.datos?.comidas ?? []).map((c) => [c.id, { c, estado: 'guardada' }]));
  for (const p of E.pend) p.comida.tipo ??= tipoPorHora(+p.comida.hora.slice(0, 2) * 60 + +p.comida.hora.slice(3, 5));
  for (const p of E.pend) m.set(p.id, { c: p.comida, estado: 'pendiente', p });
  return [...m.values()].filter((x) => !x.c.borrada_en).sort((a, b) => new Date(b.c.momento) - new Date(a.c.momento));
}
const deHoy = (x) => x.c.fecha === E.hoy && x.c.alimentos.length;

function barra(valor, min, max, clase, nombre) {
  const tope = max * 1.12, pct = (v) => Math.min(100, (v / tope) * 100).toFixed(2);
  return `<div class="barra ${clase}" role="img" aria-label="${nombre}: ${f0(valor)} de ${f0(min)} a ${f0(max)}"><i class="zona" style="left:${pct(min)}%;width:${(pct(max) - pct(min)).toFixed(2)}%"></i><b style="width:${pct(valor)}%"></b></div>`;
}
const macrosDe = (alimentos) => { const t = sumar(alimentos); return `≈ ${f0(t.kcal)} kcal, ${f0(t.prot)} g prot.`; };

function resumen(t, m) {
  const faltaK = m.kcal - t.kcal, faltaP = m.prot - t.prot, enRango = t.kcal >= m.kcal_min, aviso = m.kcal + 300;
  const grande = (v, u, clase) => `<p class="cifra ${clase}"><span class="aprox" aria-label="aproximadamente">≈</span>${f0(v)}<small>${u}</small></p>`;
  return `<section class="resumen" id="resumen" data-kcal="${t.kcal}" data-prot="${t.prot}" data-carb="${t.carb}" data-gras="${t.gras}">
    ${enRango ? `<p class="lead">${t.kcal <= m.kcal_max ? 'Llegaste a la meta de calorías' : 'Ya pasaste la meta de calorías'}</p>${grande(t.kcal, 'kcal hoy', 'kcal')}` : `<p class="lead">Hoy te faltan</p>${grande(faltaK, 'kcal', 'kcal')}`}
    ${barra(t.kcal, m.kcal_min, m.kcal_max, 'kcal', 'Calorías')}
    <p class="meta"><span>Llevás ≈ ${f0(t.kcal)} de ${f0(m.kcal)}</span><span>Rango ${f0(m.kcal_min)}–${f0(m.kcal_max)}</span></p>
    ${faltaP > 0 ? grande(faltaP, 'g de proteína', 'prot') : `<p class="cifra prot listo">${ico(I.ok, 34)}<small>Proteína lista</small></p>`}
    ${barra(t.prot, m.prot_min, m.prot, 'prot', 'Proteína')}
    <p class="meta"><span>Llevás ≈ ${f1(t.prot)} de ${f0(m.prot)} g</span><span>Mínimo ${f0(m.prot_min)}</span></p>
    <div class="otros"><div><span>Carbohidratos</span><strong>≈ ${f1(t.carb)} <em>de ${f0(m.carb)} g</em></strong></div><div><span>Grasas</span><strong>≈ ${f1(t.gras)} <em>de ${f0(m.gras)} g</em></strong></div></div>
    ${t.kcal > aviso ? `<p class="cinta pend" id="aviso-exceso">Pasaste las ${f0(aviso)} kcal. Más no es más músculo: lo que sobra va sobre todo a grasa. Por hoy ya está.</p>` : ''}
  </section>`;
}

function seccion(s, items, plan, metas) {
  const p = plan?.secciones[s.id], suyos = items.filter((x) => x.c.tipo === s.id && x.c.fecha === E.hoy), con = suyos.filter((x) => x.c.alimentos.length);
  const chips = !suyos.length && p?.estado === 'falta' ? frecuentes(s.id).slice(0, 2) : [];
  const info = con.length ? macrosDe(con.flatMap((x) => x.c.alimentos)) : p?.estado === 'falta' && p.kcal > 0 ? `Sugerido: ${f0(p.kcal)} kcal, ${f0(p.prot)} g prot.` : p?.estado === 'salteada' ? 'Sin cargar' : '';
  return `<section class="grupo sec" id="sec-${s.id}"><header><div><h2>${s.nombre}</h2><span class="tenue">${info}</span></div><button class="agrega" data-a="mas-en" data-t="${s.id}" aria-label="Agregar a ${s.nombre}">${ico(I.mas, 22)}</button></header>
    ${suyos.length ? `<ul class="lista">${suyos.map(fila).join('')}</ul>` : ''}
    ${chips.length ? `<div class="chips">${chips.map((x) => `<button data-a="repetir" data-id="${x.id}" data-t="${s.id}">${ico(I.repetir, 18)}<span>${esc(x.nombre)}</span></button>`).join('')}</div>` : ''}</section>`;
}
/** Lo que más repetís en una sección: tus platos de esa sección y las comidas que cargaste más de una vez. */
function frecuentes(tipo) {
  const platos = (E.datos?.platos ?? []).filter((p) => p.tipo === tipo), rep = (E.datos?.recientes ?? []).filter((c) => c.tipo === tipo && c.veces >= 2);
  return [...rep, ...platos].sort((a, b) => (b.veces ?? 1) - (a.veces ?? 1)).map((x) => ({ id: x.id, nombre: x.porciones ? x.nombre : titulo(x) }));
}

function verHoy() {
  const lista = listaDelDia(), m = E.datos?.ajustes, dia = lista.filter(deHoy), t = sumar(dia.flatMap((x) => x.c.alimentos));
  const nPend = E.pend.length, min = minutos(), conComida = new Set(lista.filter((x) => x.c.fecha === E.hoy).map((x) => x.c.tipo));
  const plan = m ? repartir(m, t, conComida, min) : null, otros = lista.filter((x) => x.c.fecha !== E.hoy);
  let arriba;
  if (!m && E.estado === 'cargando') arriba = `<section class="resumen"><p class="tenue">Buscando tus comidas en Supabase…</p></section>`;
  else if (!m) arriba = `<section class="resumen"><p class="tenue">${E.error ? esc(E.error) : 'Sin conexión. Tus comidas guardadas están en Supabase y aparecen cuando vuelva internet. Podés cargar igual: queda pendiente.'}</p><button class="chico" data-a="recargar">Reintentar</button></section>`;
  else arriba = resumen(t, m);
  const conError = m && E.estado !== 'ok' && E.estado !== 'cargando';
  pantalla.innerHTML = `<header class="cabeza"><div><h1>Hoy</h1><p>${esc(nombreDia(E.hoy))}</p></div><button class="redondo" data-a="ajustes" aria-label="Ajustes">${ico(I.ajustes)}</button></header>
    ${conError ? `<p class="cinta">Sin conexión con Supabase. Lo que cargues queda pendiente.</p>` : ''}
    ${nPend ? `<p class="cinta pend" id="cinta-pend">${nPend === 1 ? 'Hay 1 cambio pendiente' : `Hay ${nPend} cambios pendientes`} de enviar. Dejá la app abierta con internet.</p>` : ''}
    ${arriba}
    ${E.borrador ? `<section class="grupo aviso"><div class="fila"><div class="texto"><strong>Tenés ${E.borrador.modo === 'plato' ? 'un plato' : 'una comida'} sin terminar</strong><span class="tenue">Todavía no se guardó.</span></div></div><div class="dos"><button data-a="seguir-borrador" class="chico lleno">Seguir</button><button data-a="tirar-borrador" class="chico">Descartar</button></div></section>` : ''}
    ${m ? tarjetaPeso(m) + tarjetaMerienda(m, t, conComida, min) : ''}
    ${otros.length ? `<section class="grupo sec"><header><div><h2>Para revisar</h2></div></header><ul class="lista">${otros.map(fila).join('')}</ul></section>` : ''}
    ${SECCIONES.map((s) => seccion(s, lista, plan, m)).join('')}
    ${plan?.sinLugar > 150 ? `<p class="nota" id="sin-lugar">Aun así quedarían ≈ ${f0(plan.sinLugar)} kcal afuera. Si no llegás hoy, no lo compenses mañana: cuenta el promedio de la semana.</p>` : ''}
    <p class="nota">Son estimaciones a partir de fotos y medidas caseras, no valores exactos.</p>
    <nav class="abajo"><button class="principal" data-a="foto">${ico(I.camara, 26)}<span>Foto</span></button><button class="lateral" data-a="escribir" aria-label="Escribir lo que comiste">${ico(I.lapiz, 24)}</button><button class="lateral" data-a="ver-repetir" aria-label="Repetir una comida o usar un plato guardado">${ico(I.repetir, 24)}</button></nav>`;
}
function tarjetaMerienda(m, t, conComida, min) {
  const a = atrasoMerienda(m, t, conComida, min); if (!a) return '';
  return `<section class="grupo aviso" id="facil"><div class="fila"><div class="texto"><strong>Venís ≈ ${f0(a)} kcal abajo</strong><span class="tenue">Algo fácil para la merienda:</span></div></div><div class="chips col">${FACILES.map((f, i) => `<button data-a="facil" data-i="${i}"><span>${f.nombre}</span><small>${macrosDe(f.alimentos)}</small></button>`).join('')}</div></section>`;
}
function tarjetaPeso(m) {
  const r = ritmo(E.datos.pesos ?? [], E.hoy, m.ajustado_en); if (!r?.cambio) return '';
  const n = ajustar(m, r.cambio);
  return `<section class="grupo aviso" id="ajuste"><div class="fila"><div class="texto"><strong>${r.cambio > 0 ? 'Estás subiendo lento' : 'Estás subiendo rápido'}</strong><span class="tenue">${textoRitmo(r)} Te propongo ${r.cambio > 0 ? '+' : '−'}150 kcal por día, todo en carbohidratos: de ${f0(m.carb)} a ${f0(n.carb)} g.</span></div></div>
    <div class="dos"><button class="chico lleno" data-a="aceptar-ajuste">Cambiar a ${f0(n.kcal)}</button><button class="chico" data-a="dejar-igual">Dejar igual</button></div></section>`;
}
const textoRitmo = (r) => `${r.porSemana >= 0 ? 'Subís' : 'Bajás'} ≈ ${f2(Math.abs(r.porSemana))} kg por semana (promedio de ${r.semanas} semanas).`;

function titulo(c) {
  if (c.nombre) return c.nombre;
  const n = c.alimentos.map((a) => a.nombre);
  if (!n.length) return c.nota || 'Comida sin analizar';
  const min = (t) => (/^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  return n.slice(0, 3).map((t, i) => (i ? min(t) : t)).join(', ') + (n.length > 3 ? ` y ${n.length - 3} más` : '');
}
function fila({ c, estado, p }) {
  const chapa = estado === 'guardada' ? `<span class="chapa ok">${ico(I.ok, 14)}Guardado</span>` : `<span class="chapa pend">${ico(I.reloj, 14)}Pendiente</span>`;
  return `<li><button class="fila" data-a="abrir" data-id="${c.id}">
    ${c.foto ? `<img src="${esc(c.foto)}" alt="" width="52" height="52">` : ''}
    <span class="texto"><strong>${esc(titulo(c))}</strong>
      <span class="tenue">${c.alimentos.length ? macrosDe(c.alimentos) : esc(p?.limite ? textoLimite(p.limite) + ' Se reintenta solo.' : p?.error || 'Se analiza cuando vuelva internet')}</span>
      <span class="pie"><span>${c.fecha !== E.hoy ? esc(nombreDia(c.fecha)) + ', ' : ''}${esc(c.hora)}</span>${chapa}${c.revisar && c.alimentos.length ? '<span class="chapa rev">Para revisar</span>' : ''}</span>
      ${p?.error && c.alimentos.length ? `<span class="malo">${esc(p.error)}</span>` : ''}
    </span></button></li>`;
}

async function refrescarPend() { try { E.pend = await pendientes(); } catch (e) { console.error(e); } }
let pedido = 0;
async function cargar() {
  const n = ++pedido; E.hoy = fechaLocal();
  await refrescarPend(); pintar();
  try {
    const d = await leerDia(E.hoy);
    if (n !== pedido) return;
    E.datos = d; E.estado = 'ok'; E.error = '';
  } catch (e) {
    if (n !== pedido) return;
    if (e.tipo === 'sesion') return sinSesion();
    E.estado = 'sin'; E.error = e.tipo === 'rechazo' ? e.message : '';
  }
  await refrescarPend(); pintar(); enviar();
}
function pintar() { if (sesionLocal()) { const y = scrollY; verHoy(); scrollTo(0, y); } else verEntrada(); }
async function sinSesion() {
  const { data } = await sb.auth.getSession().catch(() => ({ data: {} }));
  if (data?.session) { E.estado = 'sin'; pintar(); return; }
  if (sesionLocal()) { E.estado = 'sin'; pintar(); return; }
  E.datos = null; cerrarTodo(); verEntrada('Tu sesión venció. Entrá de nuevo: lo pendiente sigue en este teléfono.');
}
/** Mantiene al día la lista de Repetir sin esperar a recargar. */
function contarReciente(g) {
  const firma = (c) => c.tipo + '|' + c.alimentos.map((a) => a.nombre.toLowerCase()).sort().join('|'), rs = E.datos.recientes ??= [], i = rs.findIndex((x) => firma(x) === firma(g)), estaba = E.datos.comidas.some((c) => c.id === g.id);
  if (g.borrada_en) { if (estaba && i >= 0 && --rs[i].veces < 1) rs.splice(i, 1); }
  else if (!estaba && !g.revisar) { const veces = i >= 0 ? rs.splice(i, 1)[0].veces + 1 : 1; rs.push({ ...g, veces }); rs.sort((a, b) => b.veces - a.veces || new Date(b.momento) - new Date(a.momento)); }
}
alEnviar({
  async cambio() { await refrescarPend(); pintar(); },
  async guardada(g) {
    if (E.datos) {
      contarReciente(g);
      const otras = E.datos.comidas.filter((c) => c.id !== g.id);
      if (!g.borrada_en && (g.fecha === E.hoy || g.revisar)) otras.push(g);
      E.datos = { ...E.datos, comidas: otras };
    }
    if (E.estado === 'sin') { E.estado = 'ok'; }
    await refrescarPend(); pintar();
    if (!E.datos) cargar();
  },
  sesion: sinSesion,
});

// ═════════ Entrada ═════════
function verEntrada(mensaje = '') {
  if ($('#entrar') && !mensaje) return;
  pantalla.innerHTML = `<form id="entrar" class="entrada"><img src="iconos/192.png" width="88" height="88" alt=""><h1>Comidas</h1>
    <p class="tenue" id="entrar-msj" role="alert">${esc(mensaje || 'Entrá con tu cuenta.')}</p>
    <div class="grupo campos"><label>Email<input name="email" type="email" autocomplete="username" autocapitalize="none" inputmode="email" required></label>
    <label>Contraseña<input name="clave" type="password" autocomplete="current-password" required></label></div>
    <button class="principal ancho">Entrar</button></form>`;
}
document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (ev.target.id === 'entrar') {
    const f = ev.target, b = $('button', f), m = $('#entrar-msj'); if (b.disabled) return;
    b.disabled = true; b.textContent = 'Entrando…';
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.clave.value });
    if (error) {
      b.disabled = false; b.textContent = 'Entrar'; m.className = 'malo';
      m.textContent = error.status === 400 ? 'El email o la contraseña no coinciden.' : error.status === 429 ? 'Demasiados intentos. Esperá unos minutos.' : 'No pude conectarme. Revisá internet y probá de nuevo.';
      return;
    }
    navigator.storage?.persist?.().catch(() => {});
    E.estado = 'cargando'; E.borrador = await traerBorrador(); cargar();
  }
  if (ev.target.id === 'form-metas') guardarForm(ev.target);
  if (ev.target.id === 'form-mano') agregarAMano(ev.target);
  if (ev.target.id === 'form-peso') anotarPeso(ev.target);
});

// ═════════ Hojas ═════════
function abrir(h, html) { h.innerHTML = html; h.hidden = false; h.scrollTop = 0; document.body.classList.add('con-hoja'); }
function cerrar(h) { h.hidden = true; h.innerHTML = ''; if (hoja.hidden && hoja2.hidden) document.body.classList.remove('con-hoja'); }
function cerrarTodo() { cerrar(hoja2); hoja2.className = ''; cerrar(hoja); ed = null; }
const barraHoja = (izq, tit, der = '<span></span>') => `<header class="barra-hoja">${izq}<h2>${tit}</h2>${der}</header>`;
const btnCancelar = (a, t = 'Cancelar') => `<button class="enlace" data-a="${a}">${t}</button>`;

let relojAviso;
function avisar(texto, accion) {
  clearTimeout(relojAviso);
  aviso.innerHTML = `<span>${esc(texto)}</span>${accion ? `<button data-a="${accion.a}" data-id="${esc(accion.id)}">${esc(accion.t)}</button>` : ''}`;
  aviso.hidden = false; relojAviso = setTimeout(() => { aviso.hidden = true; }, accion ? 9000 : 3500);
}

// ═════════ Cargar una comida ═════════
function comidaNueva(foto = null, tipo = tipoElegido) {
  const d = new Date(); tipoElegido = null;
  return { id: uuid(), nombre: null, tipo: tipo ?? tipoPorHora(minutos(d)), momento: d.toISOString(), fecha: fechaLocal(d), hora: horaLocal(d), zona: zonaLocal(), nota: '', foto, revisar: false, borrada_en: null, version: Date.now(), alimentos: [] };
}
async function traerBorrador() { const b = await leerBorrador().catch(() => null); if (b) { b.modo ??= 'comida'; if (b.modo === 'comida') b.comida.tipo ??= tipoPorHora(minutos()); } return b; }
let relojBorrador;
function anotar(ya = false) {
  clearTimeout(relojBorrador); if (!ed) return;
  const hacer = () => { if (ed) ponerBorrador(ed).catch((e) => console.error(e)); };
  if (ya) hacer(); else relojBorrador = setTimeout(hacer, 400);
}
async function olvidar() { clearTimeout(relojBorrador); E.borrador = null; await quitarBorrador().catch(() => {}); }

archivo.addEventListener('change', async () => {
  const f = archivo.files[0]; archivo.value = ''; if (!f) return;
  try {
    const { imagen, mini, guardable } = await prepararFoto(f);
    ed = { modo: 'comida', etapa: 'previa', comida: { ...comidaNueva(mini), foto_ia: guardable }, imagen, texto: '', preguntas: [], resueltas: {}, nueva: true };
    anotar(true); verPrevia();
  } catch (e) { avisar(e.message); }
});

const elegirTipo = () => `<div class="tipos" role="group" aria-label="Sección">${SECCIONES.map((s) => `<button data-a="tipo" data-t="${s.id}" aria-pressed="${ed.comida.tipo === s.id}">${s.nombre}</button>`).join('')}</div>`;
function verPrevia(error = '', limite = null) {
  ed.limite = limite;
  if (ed.modo === 'plato') return verReceta(error);
  const conFoto = !!ed.imagen, sinCupo = limite && limite.codigo !== 'ocupada';   // por minuto son segundos: conviene reintentar
  abrir(hoja, `${barraHoja(btnCancelar('cancelar'), 'Nueva comida')}
    <div class="cuerpo">${elegirTipo()}${conFoto ? `<img class="foto" src="${ed.imagen}" alt="Foto de la comida">` : ''}
      <label class="etiqueta" for="previa-texto">${conFoto ? 'Nota (opcional)' : '¿Qué comiste y cuánto?'}</label>
      <textarea id="previa-texto" rows="${conFoto ? 2 : 4}" maxlength="${conFoto ? 500 : 1000}" placeholder="${conFoto ? 'Por ejemplo: con una cucharada de aceite' : 'Por ejemplo: dos tazas de arroz, una lata de atún al agua y una banana'}">${esc(conFoto ? ed.comida.nota : ed.texto)}</textarea>
      ${error ? `<p class="malo" role="alert">${esc(error)}</p>` : ''}</div>
    <footer class="pie-hoja">${sinCupo ? '<button class="principal ancho" data-a="a-mano">Cargar a mano</button>' : '<button class="principal ancho" data-a="analizar">Analizar</button>'}
      <div class="dos">${sinCupo ? '<button class="chico" data-a="analizar">Analizar de nuevo</button>' : '<button class="chico" data-a="a-mano">Cargar a mano</button>'}<button class="chico" data-a="dejar-pendiente">Más tarde</button></div></footer>`);
  if (!conFoto) $('#previa-texto').focus();
}
function verReceta(error = '') {
  abrir(hoja, `${barraHoja(btnCancelar('cancelar'), 'Nueva receta')}
    <div class="cuerpo"><label class="etiqueta" for="re-nombre">Nombre</label><input class="solo" id="re-nombre" maxlength="80" value="${esc(ed.comida.nombre)}" placeholder="Fideos con crema y pollo">
      <label class="etiqueta" for="previa-texto">Ingredientes de toda la receta</label>
      <textarea id="previa-texto" rows="5" maxlength="1000" placeholder="Por ejemplo: 1 paquete de fideos, 2 pechugas, 1 pote de crema, 1 cebolla, 2 cucharadas de aceite">${esc(ed.texto)}</textarea>
      ${error ? `<p class="malo" role="alert">${esc(error)}</p>` : ''}</div>
    <footer class="pie-hoja"><button class="principal ancho" data-a="analizar">Calcular</button><button class="chico" data-a="a-mano">Cargar a mano</button></footer>`);
  if (!ed.comida.nombre) $('#re-nombre').focus();
}
function leerPrevia() { if ($('#re-nombre')) ed.comida.nombre = $('#re-nombre').value.trim(); const v = $('#previa-texto')?.value.trim() ?? ''; if (ed.imagen) ed.comida.nota = v.slice(0, 500); else { ed.texto = v; if (ed.modo === 'comida') ed.comida.nota = v.slice(0, 500); } anotar(true); }

async function hacerAnalisis() {
  leerPrevia();
  if (!ed.imagen && !ed.texto) return verPrevia(ed.modo === 'plato' ? 'Escribí los ingredientes.' : 'Escribí qué comiste.');
  if (ed.limite) verPrevia();                                                   // vuelve a los botones normales
  const b = $('[data-a="analizar"]'), mio = ed, plato = ed.modo === 'plato'; b.disabled = true; b.innerHTML = '<i class="gira"></i>Analizando…'; for (const x of hoja.querySelectorAll('.pie-hoja .chico')) x.hidden = true;
  const paciencia = setTimeout(() => { if (b.isConnected) b.innerHTML = '<i class="gira"></i>La IA gratis está ocupada, espero…'; }, 12000);
  try {
    const r = await analizar({ imagen: ed.imagen, texto: ed.texto, nota: ed.imagen ? ed.comida.nota : '', receta: plato });
    if (ed !== mio) return;
    if (!r.alimentos.length) return verPrevia(ed.imagen ? 'No encontré comida en la foto. Sacá otra o cargala a mano.' : 'No encontré comida en el texto. Escribilo con más detalle.');
    Object.assign(ed, { etapa: 'editar', preguntas: r.preguntas, resueltas: {}, quedan: r.quedan, cuanto: ed.imagen && !/\d\s*(g|gr|gramos|kg)\b/i.test(ed.comida.nota) ? preguntaCantidad(r.alimentos) : null }); ed.comida.alimentos = r.alimentos; if (ed.imagen) ed.comida.ia = loQueDijoLaIA(r.alimentos);
    anotar(true); verEditor();
  } catch (e) {
    if (ed !== mio) return;
    if (e.tipo === 'red') return plato ? verPrevia('Sin conexión. Probá de nuevo o cargala a mano.') : dejarPendiente();
    if (e.tipo === 'sesion') return sinSesion();
    verPrevia(e.message, e.limite);
  } finally { clearTimeout(paciencia); }
}
async function dejarPendiente() {
  leerPrevia();
  if (!ed.imagen && !ed.texto) return verPrevia('Escribí qué comiste.');
  const { comida, imagen, texto } = ed, limite = ed.limite?.hasta > Date.now() ? ed.limite : null;
  try { await encolar({ ...comida, version: Date.now() }, { analizar: true, imagen, texto, ...(limite && { limite, desde: limite.hasta, error: textoLimite(limite) }) }); }
  catch { return verPrevia('El teléfono no me dejó guardarla. No cierres esta pantalla y probá de nuevo.'); }
  await olvidar(); cerrarTodo(); await refrescarPend(); pintar();
  avisar(limite ? 'Pendiente. Se analiza sola cuando se renueve el límite, con la app abierta.' : 'Pendiente. Se analiza y se guarda cuando haya internet.'); enviar();
}

// ═════════ Corregir ═════════
/** "1,5 tazas", "2 unidades medianas", "200 g" */
const plural = (w) => (/^(g|gr|kg|ml|l)$/i.test(w) || /s$/i.test(w) ? w : /[aeiouáéó]$/i.test(w) ? w + 's' : /z$/i.test(w) ? w.slice(0, -1) + 'ces' : /ión$/i.test(w) ? w.slice(0, -2) + 'ones' : w + 'es');
const cuanto = (a) => `${f2(a.cantidad)} ${a.cantidad > 1 ? (/ de /.test(a.medida) ? a.medida.replace(/^\S+/, plural) : a.medida.split(' ').map(plural).join(' ')) : a.medida}`;
const sinMiles = (n) => f1(n).replace(/\./g, '');
function verEditor() {
  if (ed.modo === 'plato') return verPlato();
  const c = ed.comida, y = hoja.scrollTop, seguia = !hoja.hidden && $('#editor');
  abrir(hoja, `${barraHoja(btnCancelar('cancelar'), ed.nueva ? 'Revisá la comida' : 'Editar comida')}
    <div class="cuerpo" id="editor">${elegirTipo()}
      ${c.foto ? `<img class="foto baja" src="${esc(ed.imagen || c.foto)}" alt="Foto de la comida">` : ''}
      ${verCuanto()}${ed.preguntas.map((p, i) => `<fieldset class="pregunta"><legend>${esc(p.texto)}</legend><div class="opciones">${p.opciones.map((o, j) => `<button data-a="responder" data-p="${i}" data-o="${j}" aria-pressed="${ed.resueltas[i]?.o === j}">${esc(o.texto)}</button>`).join('')}</div></fieldset>`).join('')}
      ${listaAlimentos('No hay alimentos. Agregá al menos uno para poder guardar.')}
      <div class="grupo campos"><label>Cuándo<input id="ed-cuando" type="datetime-local" value="${c.fecha}T${c.hora}" required></label>
      <label>Nota<input id="ed-nota" maxlength="500" value="${esc(c.nota)}" placeholder="Opcional"></label></div>
      ${ed.nueva ? '' : `<button class="chico" data-a="a-plato">Guardar como plato para repetir</button><button class="chico peligro" data-a="borrar">Borrar comida</button>`}
    </div>
    <footer class="pie-hoja"><div class="total" id="ed-total"></div><button class="principal ancho" data-a="guardar">Guardar</button></footer>`);
  if (seguia) hoja.scrollTop = y;
  totalEditor();
}
/** "¿Cuánto pollo comiste?": un toque corrige lo que más calorías suma. Se puede saltear. */
function verCuanto() {
  const q = ed.cuanto; if (!q || !ed.comida.alimentos.some((a) => a.id === q.id)) return '';
  const u = (n) => `${{ 0.5: '½', 1: '1', 1.5: '1½', 2: '2' }[n]} ${n > 1 ? (/ de /.test(q.unidad) ? q.unidad.replace(/^\S+/, plural) : q.unidad.split(' ').map(plural).join(' ')) : q.unidad}`;
  return `<fieldset class="pregunta" id="cuanto"><legend>¿Cuánto comiste de ${esc(q.nombre[0].toLowerCase() + q.nombre.slice(1))}?</legend><div class="opciones cuatro">${q.opciones.map((n) => `<button data-a="cuanto" data-n="${n}" aria-pressed="${q.n === n}">${esc(u(n))}<small>≈ ${f0(q.gramos * n)} g</small></button>`).join('')}</div><button class="saltear" data-a="saltear-cuanto">${q.n ? 'Volver a lo que midió la foto' : 'Saltear'}</button></fieldset>`;
}
const listaAlimentos = (vacio) => `<h3>Alimentos</h3>
      ${ed.comida.alimentos.length ? `<ul class="grupo alimentos">${ed.comida.alimentos.map(filaAlimento).join('')}</ul>` : `<p class="tenue sangria">${vacio}</p>`}
      <button class="chico suma" data-a="agregar">${ico(I.mas, 20)}Agregar alimento</button>`;
function verPlato() {
  const c = ed.comida, y = hoja.scrollTop, seguia = !hoja.hidden && $('#editor');
  abrir(hoja, `${barraHoja(btnCancelar('cancelar'), ed.nueva ? 'Nuevo plato' : 'Editar plato')}
    <div class="cuerpo" id="editor">
      <div class="grupo campos"><label>Nombre<input id="pl-nombre" maxlength="80" value="${esc(c.nombre)}" placeholder="Desayuno de siempre"></label></div>
      <div class="grupo campos sep"><div class="renglon"><span>Rinde</span><div class="paso"><button data-a="rinde-menos" aria-label="Menos porciones">${ico(I.menos, 18)}</button><span class="cant" id="pl-rinde">${rinde(c.porciones)}</span><button data-a="rinde-mas" aria-label="Más porciones">${ico(I.mas, 18)}</button></div></div></div>
      <h3>Lo como en</h3>${elegirTipo()}
      ${listaAlimentos('Agregá los ingredientes.')}
      <p class="malo" id="pl-error" role="alert"></p>
      ${ed.nueva ? '' : '<button class="chico peligro" data-a="borrar-plato">Borrar plato</button>'}
    </div>
    <footer class="pie-hoja"><div class="total" id="ed-total"></div><button class="principal ancho" data-a="guardar-plato">Guardar plato</button></footer>`);
  if (seguia) hoja.scrollTop = y;
  totalEditor();
}
const rinde = (n) => `${f2(n)} ${n === 1 ? 'porción' : 'porciones'}`;
function filaAlimento(a) {
  const v = valores(a);
  const origen = a.fuente === 'usda' ? `<span class="chapa usda" title="${esc(a.usda_nombre)}">USDA</span>` : a.fuente === 'manual' ? '<span class="chapa">A mano</span>' : '<span class="chapa est">Estimado</span>';
  const extra = (a.estado === 'crudo' && ed.modo === 'plato' ? '<span class="chapa">En crudo</span>' : '') + (a.gramos_ia && a.gramos_ia !== a.gramos && ed.nueva ? '<span class="chapa ok aprendido">Ajustado por tus correcciones</span>' : '') + (a.confianza === 'baja' ? '<span class="chapa baja">Revisá la cantidad</span>' : '');
  return `<li data-id="${a.id}"><div class="linea"><strong>${esc(a.nombre)}</strong><button class="quitar" data-a="quitar" aria-label="Quitar ${esc(a.nombre)}">${ico(I.x, 18)}</button></div>
    <div class="linea ajuste"><div class="paso"><button data-a="menos" aria-label="Menos ${esc(a.nombre)}">${ico(I.menos, 18)}</button><span class="cant">${esc(cuanto(a))}</span><button data-a="mas" aria-label="Más ${esc(a.nombre)}">${ico(I.mas, 18)}</button></div>
    <label class="gr"><input inputmode="decimal" data-gramos value="${sinMiles(a.gramos)}" aria-label="Gramos de ${esc(a.nombre)}"> g</label></div>
    <div class="linea"><span class="vals">${textoValores(v)}</span><span class="chapas">${origen}${extra}</span></div>${a.rango ? `<span class="rango tenue">Puede ser entre ${f0(a.rango[0])} y ${f0(a.rango[1])} g</span>` : ''}</li>`;
}
const textoValores = (v) => `≈ ${f0(v.kcal)} kcal, ${f1(v.prot)} g prot.`;
function totalEditor() {
  const plato = ed.modo === 'plato', t = sumar(plato ? porcion(ed.comida.alimentos, 1 / ed.comida.porciones) : ed.comida.alimentos), z = $('#ed-total'); if (!z) return;
  const d = plato ? null : rangoKcal(ed.comida.alimentos);
  z.innerHTML = `<strong>≈ ${f0(t.kcal)} kcal${plato && ed.comida.porciones !== 1 ? ' <small>por porción</small>' : d ? ` <small>entre ${f0(d.min)} y ${f0(d.max)}</small>` : ''}</strong><span>${f1(t.prot)} g prot., ${f1(t.carb)} g carb., ${f1(t.gras)} g grasa</span>`;
  const b = $('.pie-hoja .principal', hoja); if (b) b.disabled = !ed.comida.alimentos.length;
}
function actualizarFila(a, tocaGramos = true) {
  const li = $(`li[data-id="${a.id}"]`, hoja); if (!li) return;
  delete a.rango; delete a.gramos_ia; $('.rango', li)?.remove(); $('.aprendido', li)?.remove();                                    // lo corregiste vos: ya no hay duda
  $('.cant', li).textContent = cuanto(a); $('.vals', li).textContent = textoValores(valores(a));
  if (tocaGramos) { const i = $('[data-gramos]', li); i.value = sinMiles(a.gramos); i.classList.remove('mal'); }
  totalEditor(); anotar();
}
const red1 = (n) => Math.round(n * 10) / 10, red2 = (n) => Math.round(n * 100) / 100;
function mover(a, signo) {
  const porUnidad = a._u ??= a.gramos / a.cantidad || 1, base = a.cantidad;
  const paso = /^(g|gr|gramos?|ml)$/i.test(a.medida) ? 10 : signo > 0 ? (base < 1 ? 0.25 : 0.5) : (base <= 1 ? 0.25 : 0.5);
  const n = red2(Math.max(paso === 10 ? 10 : 0.25, base + signo * paso)), g = red1(porUnidad * n);
  if (g > (ed.modo === 'plato' ? 20000 : 5000)) return; a.cantidad = n; a.gramos = g; actualizarFila(a);
}
hoja.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.matches('[data-gramos]')) {
    const a = ed.comida.alimentos.find((x) => x.id === t.closest('li').dataset.id), g = aNumero(t.value), bien = g > 0 && g <= (ed.modo === 'plato' ? 20000 : 5000);
    t.classList.toggle('mal', !bien); if (!bien) return;
    const porUnidad = a._u ??= a.gramos / a.cantidad || 1;
    a.gramos = red1(g); a.cantidad = Math.max(0.01, red2(g / porUnidad)); actualizarFila(a, false);
  }
  if (t.id === 'pl-nombre' || t.id === 're-nombre') { ed.comida.nombre = t.value; anotar(); }
  if (t.id === 'ed-nota') { ed.comida.nota = t.value; anotar(); }
  if (t.id === 'ed-cuando' && t.value) {
    const d = new Date(t.value); if (isNaN(d)) return;
    Object.assign(ed.comida, { momento: d.toISOString(), fecha: fechaLocal(d), hora: horaLocal(d), zona: zonaLocal() }); anotar();
  }
});

const limpiar = (alimentos) => alimentos.map(({ _u, rango, gramos_ia, kcal, prot, carb, gras, ...a }) => a);
async function guardar() {
  if (guardando) return;
  const mal = $('[data-gramos].mal', hoja); if (mal) { mal.focus(); return avisar('Revisá los gramos marcados en rojo.'); }
  guardando = true; const b = $('[data-a="guardar"]', hoja); b.disabled = true; b.textContent = 'Guardando…';
  const comida = { ...ed.comida, revisar: false, version: Math.max(Date.now(), ed.comida.version + 1), alimentos: limpiar(ed.comida.alimentos) };
  try { await encolar(comida); }
  catch (e) { b.disabled = false; b.textContent = 'Guardar'; console.error(e); return avisar('No se guardó: el teléfono no tiene espacio. Dejá esta pantalla abierta y probá de nuevo.'); }
  finally { guardando = false; }                     // antes quedaba trabado hasta 12 s esperando a Supabase
  await olvidar(); cerrarTodo(); await refrescarPend(); pintar();
  await terminarEnvio(comida, 'Guardado');
}
/** Dice "Guardado" solo si Supabase lo confirmó; si no, "Pendiente". */
async function terminarEnvio(comida, hecho, accion) {
  await Promise.race([enviar(), new Promise((r) => setTimeout(r, 12000))]);
  const p = (await pendientes()).find((x) => x.id === comida.id);
  await refrescarPend(); pintar();
  if (!p) avisar(hecho, accion); else avisar(p.error ? 'Pendiente: ' + p.error : 'Pendiente. Se envía solo cuando haya conexión.', accion);
}
async function cambiarBorrada(comida, borrada) {
  const { alimentos, veces, ia, foto_ia, ...resto } = comida;
  const n = { ...resto, borrada_en: borrada ? new Date().toISOString() : null, version: Math.max(Date.now(), comida.version + 1), alimentos: limpiar(alimentos) };
  await encolar(n); await refrescarPend(); pintar(); return n;
}
const borradas = new Map();
async function borrar() {
  const id = ed.comida.id, x = listaDelDia().find((y) => y.c.id === id), c = x?.c ?? ed.original; cerrarTodo(); await olvidar();
  const accion = { a: 'deshacer', id, t: 'Deshacer' };
  if (x?.p?.analizar) { borradas.set(id, { p: x.p }); await descartarPendiente(id); await refrescarPend(); pintar(); return avisar('Comida borrada', accion); }
  const n = await cambiarBorrada(c, true); borradas.set(id, { c: n }); avisar('Borrando…', accion);
  await terminarEnvio(n, 'Comida borrada', accion);
}
async function deshacer(id) {
  const b = borradas.get(id); if (!b) return; borradas.delete(id); aviso.hidden = true;
  if (b.quitar) { const n = await cambiarBorrada(b.quitar, true); return terminarEnvio(n, 'Listo, la saqué'); }
  if (b.plato) { await mandarPlato({ ...b.plato, borrado_en: null }); pintar(); return avisar('Plato recuperado'); }
  if (b.p) { await encolar(b.p.comida, { ...b.p }); await refrescarPend(); pintar(); enviar(); return avisar('Comida recuperada'); }
  const n = await cambiarBorrada(b.c, false); await terminarEnvio(n, 'Comida recuperada y guardada');
}

// ═════════ Repetir, platos y recetas ═════════
function verMas(tipo) {
  tipoElegido = tipo;
  hoja2.className = 'abajo-hoja';
  abrir(hoja2, `<div class="fondo" data-a="cerrar-mas"></div><div class="menu" role="dialog" aria-label="Agregar a ${nombreTipo(tipo)}"><h2>${nombreTipo(tipo)}</h2>
    <button data-a="foto">${ico(I.camara)}<span>Foto</span></button><button data-a="escribir">${ico(I.lapiz)}<span>Escribir</span></button><button data-a="ver-repetir">${ico(I.repetir)}<span>Repetir o usar un plato</span></button>
    <button class="chico" data-a="cerrar-mas">Cancelar</button></div>`);
}
function cerrarMas() { cerrar(hoja2); hoja2.className = ''; }
function verRepetir() {
  const tipo = tipoElegido ?? tipoPorHora(minutos()); tipoElegido = tipo; cerrarMas();
  const platos = E.datos?.platos ?? [], rec = E.datos?.recientes ?? [], primero = (a, b) => (b.tipo === tipo) - (a.tipo === tipo);
  const uno = (x, nombre, alimentos, editar) => `<li class="doble"><button class="fila" data-a="repetir" data-id="${x.id}">${x.foto ? `<img src="${esc(x.foto)}" alt="" width="52" height="52">` : ''}<span class="texto"><strong>${esc(nombre)}</strong><span class="tenue">${macrosDe(alimentos)}${x.veces > 1 ? `, ${x.veces} veces` : ''}</span></span></button>${editar ? `<button class="lado" data-a="editar-plato" data-id="${x.id}" aria-label="Editar ${esc(nombre)}">${ico(I.lapiz, 20)}</button>` : ''}</li>`;
  abrir(hoja, `${barraHoja(btnCancelar('cerrar-hoja', 'Cerrar'), 'Repetir')}<div class="cuerpo" id="repetir">
    <div class="tipos" role="group" aria-label="Agregar a">${SECCIONES.map((s) => `<button data-a="tipo-repetir" data-t="${s.id}" aria-pressed="${tipo === s.id}">${s.nombre}</button>`).join('')}</div>
    <p class="tenue sangria">Tocá uno y queda cargado. Después podés cambiar cantidades.</p>
    <h3>Mis platos y recetas</h3>${platos.length ? `<ul class="grupo lista">${[...platos].sort(primero).map((p) => uno(p, p.nombre, porcion(p.alimentos, 1 / p.porciones), true)).join('')}</ul>` : '<p class="tenue sangria">Todavía no hay. Guardá una receta una vez y después la cargás con un toque.</p>'}
    <button class="chico" data-a="nueva-receta">${ico(I.mas, 20)}Nueva receta</button>
    <h3>Lo que comiste últimamente</h3>${rec.length ? `<ul class="grupo lista">${[...rec].sort(primero).map((c) => uno(c, titulo(c), c.alimentos)).join('')}</ul>` : '<p class="tenue sangria">Acá aparecen tus comidas cuando cargues la primera.</p>'}
  </div>`);
}
/** Un toque: copia la comida o una porción del plato, con hora de ahora y un ID nuevo. */
async function repetir(id, tipo) {
  if (guardando) return;
  const plato = E.datos?.platos.find((p) => p.id === id), x = plato ?? E.datos?.recientes.find((c) => c.id === id); if (!x) return;
  const alimentos = limpiar(plato ? porcion(plato.alimentos, 1 / plato.porciones) : x.alimentos).map(conId);
  const comida = { ...comidaNueva(x.foto ?? null, tipo), nombre: x.nombre || null, alimentos };
  guardando = true;
  try { await encolar(comida); } catch (e) { console.error(e); return avisar('No se guardó: el teléfono no tiene espacio.'); } finally { guardando = false; }
  cerrarTodo(); await refrescarPend(); pintar(); borradas.set(comida.id, { quitar: comida });
  await terminarEnvio(comida, `Guardado en ${nombreTipo(comida.tipo)}`, { a: 'deshacer', id: comida.id, t: 'Deshacer' });
}
const platoNuevo = (o = {}) => ({ id: uuid(), nombre: '', tipo: null, porciones: 1, foto: null, version: Date.now(), alimentos: [], ...o });
function abrirPlato(comida, nueva, etapa = 'editar') { cerrarMas(); ed = { modo: 'plato', etapa, comida, imagen: null, texto: '', preguntas: [], resueltas: {}, nueva, original: nueva ? null : structuredClone(comida) }; etapa === 'previa' ? verReceta() : verEditor(); }
async function mandarPlato(p) {
  const g = await guardarPlato({ id: p.id, nombre: p.nombre, tipo: p.tipo, porciones: p.porciones, foto: p.foto ?? null, borrado_en: p.borrado_en ?? null, version: Math.max(Date.now(), p.version + 1), alimentos: limpiar(p.alimentos) });
  E.datos.platos = [...E.datos.platos.filter((x) => x.id !== g.id), ...(g.borrado_en ? [] : [g])].sort((a, b) => a.nombre.localeCompare(b.nombre)); return g;
}
async function guardarEsePlato() {
  const c = ed.comida, err = $('#pl-error'); c.nombre = $('#pl-nombre').value.trim();
  if (!c.nombre) { err.textContent = 'Ponele un nombre al plato.'; $('#pl-nombre').focus(); return; }
  if ($('[data-gramos].mal', hoja)) { err.textContent = 'Revisá los gramos marcados en rojo.'; return; }
  const b = $('[data-a="guardar-plato"]'), mio = ed; b.disabled = true; b.textContent = 'Guardando…';
  try { await mandarPlato(c); await olvidar(); if (ed === mio) { cerrarTodo(); pintar(); verRepetir(); } avisar('Plato guardado'); }
  catch (e) { if (ed !== mio) return; b.disabled = false; b.textContent = 'Guardar plato'; err.textContent = e.tipo === 'red' ? 'No se guardó: no hay conexión. Dejá esto abierto y probá de nuevo.' : 'No se guardó. ' + e.message; }
}

// ═════════ Agregar un alimento ═════════
function verAgregar(modo = 'texto', error = '', valor = '') {
  hoja2.className = '';
  const texto = `<label class="etiqueta" for="ag-texto">Qué y cuánto</label><input class="solo" id="ag-texto" maxlength="300" value="${esc(valor)}" placeholder="Por ejemplo: 200 g de arroz cocido">
    ${error ? `<p class="malo" role="alert">${esc(error)}</p>` : ''}<button class="principal ancho" data-a="ag-buscar">Buscar valores</button><button class="chico" data-a="ag-mano">Cargar los valores a mano</button>`;
  const campo = (n, t, u, extra = '') => `<label>${t}<span class="con-u"><input name="${n}" inputmode="decimal" ${extra} required>${u}</span></label>`;
  const mano = `<form id="form-mano"><div class="grupo campos"><label>Alimento<input name="nombre" maxlength="120" required></label>${campo('gramos', 'Cuánto comiste', 'g')}</div>
    <h3>Valores cada 100 g</h3><div class="grupo campos">${campo('kcal', 'Calorías', 'kcal')}${campo('prot', 'Proteína', 'g')}${campo('carb', 'Carbohidratos', 'g')}${campo('gras', 'Grasas', 'g')}</div>
    <p class="malo" role="alert" id="mano-error">${esc(error)}</p><button class="principal ancho">Agregar</button><button type="button" class="chico" data-a="ag-texto">Buscar los valores por mí</button></form>`;
  abrir(hoja2, `${barraHoja(btnCancelar('ag-cerrar'), 'Agregar alimento')}<div class="cuerpo">${modo === 'texto' ? texto : mano}</div>`);
  $(modo === 'texto' ? '#ag-texto' : '[name=nombre]', hoja2).focus();
}
async function buscarAlimento() {
  const v = $('#ag-texto').value.trim(); if (!v) return verAgregar('texto', 'Escribí qué querés agregar.');
  const b = $('[data-a="ag-buscar"]'), mio = ed; b.disabled = true; b.innerHTML = '<i class="gira"></i>Buscando…';
  try {
    const r = await analizar({ texto: v, receta: ed.modo === 'plato' }); if (ed !== mio || hoja2.hidden) return;
    if (!r.alimentos.length) return verAgregar('texto', 'No lo reconocí. Escribilo de otra forma o cargalo a mano.', v);
    ed.comida.alimentos.push(...r.alimentos); cerrar(hoja2); document.body.classList.add('con-hoja'); anotar(true); verEditor();
  } catch (e) { if (ed !== mio || hoja2.hidden) return; verAgregar('texto', e.tipo === 'red' ? 'Sin conexión no puedo buscarlo. Podés cargarlo a mano.' : e.message, v); }
}
function agregarAMano(f) {
  const n = Object.fromEntries(['gramos', 'kcal', 'prot', 'carb', 'gras'].map((k) => [k, aNumero(f[k].value)])), err = $('#mano-error');
  const en = (v, a, b) => v >= a && v <= b;
  if (!f.nombre.value.trim()) return void (err.textContent = 'Falta el nombre.');
  if (!(n.gramos > 0 && n.gramos <= 5000)) return void (err.textContent = 'Los gramos tienen que estar entre 1 y 5.000.');
  if (!en(n.kcal, 0, 950)) return void (err.textContent = 'Las calorías cada 100 g tienen que estar entre 0 y 950.');
  if (![n.prot, n.carb, n.gras].every((x) => en(x, 0, 100)) || n.prot + n.carb + n.gras > 101) return void (err.textContent = 'Proteína, carbohidratos y grasas no pueden sumar más de 100 g.');
  ed.comida.alimentos.push(conId({ nombre: f.nombre.value.trim(), cantidad: red1(n.gramos), medida: 'g', gramos: red1(n.gramos), estado: '', fuente: 'manual', usda_id: null, usda_nombre: null, confianza: 'alta', kcal_100: red1(n.kcal), prot_100: red2(n.prot), carb_100: red2(n.carb), gras_100: red2(n.gras) }));
  cerrar(hoja2); document.body.classList.add('con-hoja'); anotar(true); verEditor();
}

// ═════════ Ajustes y copia de tus datos ═════════
let copia = null;
function verAjustes() {
  const a = E.datos?.ajustes, s = sesionLocal();
  const campo = (n, t, u) => `<label>${t}<span class="con-u"><input name="${n}" inputmode="numeric" value="${a[n]}" required>${u}</span></label>`;
  abrir(hoja, `${barraHoja('<span></span>', 'Ajustes', btnCancelar('cerrar-hoja', 'Listo'))}<div class="cuerpo">
    <h3>Peso</h3>${a ? `<div id="zona-peso">${zonaPeso()}</div>` : '<p class="tenue sangria">Necesitás internet para anotar tu peso.</p>'}
    <h3>Metas por día</h3>${a ? `<form id="form-metas"><div class="grupo campos">${campo('kcal', 'Calorías', 'kcal')}${campo('prot', 'Proteína', 'g')}${campo('prot_min', 'Proteína mínima', 'g')}${campo('carb', 'Carbohidratos', 'g')}${campo('gras', 'Grasas', 'g')}${campo('gras_min', 'Grasas mínimas', 'g')}</div>
      <p id="metas-msj" class="tenue sangria" role="status">El rango es la meta ±150 kcal: hoy ${f0(a.kcal_min)}–${f0(a.kcal_max)}.</p><button class="chico lleno">Guardar metas</button></form>` : '<p class="tenue sangria">Necesitás internet para ver y cambiar las metas.</p>'}
    <h3>Tus datos</h3><div id="zona-exportar">${zonaExportar()}</div>
    <h3>Cuenta</h3><div class="grupo"><p class="fila solo-texto">${esc(s?.user.email)}</p></div><button class="chico peligro" data-a="salir">Cerrar sesión</button></div>`);
}
function zonaPeso() {
  const p = E.datos.pesos ?? [], r = ritmo(p, E.hoy, E.datos.ajustes.ajustado_en);
  const estado = r ? `${textoRitmo(r)} ${r.esperar ? 'Cambiaste la meta hace poco: espero 3 semanas para volver a opinar.' : r.cambio ? 'En Hoy tenés una propuesta.' : 'Buen ritmo, no toques nada.'}` : 'Pesate 2 o 3 veces por semana, a la mañana. Con 2 semanas de datos te digo si conviene ajustar.';
  return `<form id="form-peso"><div class="grupo campos"><label>Hoy<span class="con-u"><input name="kg" inputmode="decimal" placeholder="79,5" required>kg</span></label></div><p class="tenue sangria" id="peso-msj" role="status">${estado}</p><button class="chico lleno">Guardar peso</button></form>
    ${p.length ? `<ul class="grupo lista pesos">${p.slice(0, 6).map((x) => `<li><span>${esc(nombreDia(x.fecha))}</span><strong>${f1(x.kg)} kg</strong><button class="quitar" data-a="quitar-peso" data-f="${x.fecha}" aria-label="Quitar el peso del ${esc(nombreDia(x.fecha))}">${ico(I.x, 18)}</button></li>`).join('')}</ul>` : ''}`;
}
async function anotarPeso(f) {
  const kg = red1(aNumero(f.kg.value)), m = $('#peso-msj');
  if (!(kg >= 30 && kg <= 250)) { m.className = 'malo'; m.textContent = 'Escribí tu peso en kilos, por ejemplo 79,5.'; return; }
  m.className = 'tenue sangria'; m.textContent = 'Guardando…';
  try { E.datos.pesos = await guardarPeso(E.hoy, kg); pintar(); $('#zona-peso').innerHTML = zonaPeso(); avisar('Peso guardado'); }
  catch (e) { m.className = 'malo'; m.textContent = 'No se guardó. ' + e.message; }
}
async function cambiarMetas(cambio) {
  const a = E.datos.ajustes, n = cambio ? ajustar(a, cambio) : a;
  try { E.datos.ajustes = await guardarMetas({ kcal: n.kcal, prot: n.prot, prot_min: n.prot_min, carb: n.carb, gras: n.gras, gras_min: n.gras_min, ajustado_en: E.hoy }); pintar(); avisar(cambio ? `Meta nueva: ${f0(n.kcal)} kcal` : 'Listo, queda igual'); }
  catch (e) { avisar('No se guardó. ' + e.message); }
}
const zonaExportar = (msj = '') => copia
  ? `<p class="tenue sangria">Copia lista: ${copia.n} ${copia.n === 1 ? 'comida' : 'comidas'}. Elegí dónde guardarla.</p><div class="dos"><button class="chico lleno" data-a="bajar" data-f="json">JSON (completa)</button><button class="chico lleno" data-a="bajar" data-f="csv">CSV (para Excel)</button></div>`
  : `<button class="chico lleno" data-a="exportar">Exportar mis datos</button>${msj ? `<p class="malo">${esc(msj)}</p>` : ''}`;
function aCsv(d) {
  const n = (v) => String(v ?? '').replace('.', ','), t = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const filas = [['fecha', 'hora', 'seccion', 'zona', 'comida_id', 'nota', 'alimento', 'cantidad', 'medida', 'gramos', 'estado', 'origen', 'usda_id', 'usda_nombre', 'kcal_100g', 'proteina_100g', 'carbohidratos_100g', 'grasas_100g', 'kcal', 'proteina', 'carbohidratos', 'grasas'].join(';')];
  for (const c of d.comidas) for (const a of c.alimentos) filas.push([c.fecha, c.hora, c.tipo, t(c.zona), c.id, t(c.nota), t(a.nombre), n(a.cantidad), t(a.medida), n(a.gramos), a.estado, a.fuente, a.usda_id ?? '', t(a.usda_nombre), n(a.kcal_100), n(a.prot_100), n(a.carb_100), n(a.gras_100), n(a.kcal), n(a.prot), n(a.carb), n(a.gras)].join(';'));
  return '\ufeff' + filas.join('\r\n') + '\r\n';
}
async function bajar(formato) {
  const nombre = `comidas-${fechaLocal()}.${formato}`, tipo = formato === 'json' ? 'application/json' : 'text/csv';
  const f = new File([formato === 'json' ? JSON.stringify(copia.d, null, 2) : aCsv(copia.d)], nombre, { type: tipo });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(f), l = document.createElement('a'); l.href = u; l.download = nombre; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function guardarForm(f) {
  const claves = ['kcal', 'prot', 'prot_min', 'carb', 'gras', 'gras_min'], v = Object.fromEntries(claves.map((k) => [k, Math.round(aNumero(f[k].value))])), m = $('#metas-msj');
  const lim = { kcal: [1500, 7000, 'Calorías'], prot: [40, 400, 'Proteína'], carb: [50, 1200, 'Carbohidratos'], gras: [20, 300, 'Grasas'], prot_min: [10, 500, 'Proteína mínima'], gras_min: [10, 300, 'Grasas mínimas'] };
  const fuera = claves.find((k) => !(v[k] >= lim[k][0] && v[k] <= lim[k][1])), macros = 4 * v.prot + 4 * v.carb + 9 * v.gras;
  const err = fuera ? `${lim[fuera][2]}: tiene que estar entre ${f0(lim[fuera][0])} y ${f0(lim[fuera][1])}.` : v.prot_min > v.prot || v.gras_min > v.gras ? 'El mínimo no puede ser mayor que la meta.' : Math.abs(macros - v.kcal) > v.kcal * 0.05 ? `No cierra: esos gramos suman ≈ ${f0(macros)} kcal y pusiste ${f0(v.kcal)}.` : '';
  if (err) { m.className = 'malo'; m.textContent = err; return; }
  m.className = 'tenue sangria'; m.textContent = 'Guardando…';
  try { E.datos.ajustes = await guardarMetas(v); m.textContent = 'Guardado'; pintar(); }
  catch (e) { m.className = 'malo'; m.textContent = 'No se guardó. ' + e.message; }
}

// ═════════ Toques ═════════
const acciones = {
  recargar: () => { E.estado = 'cargando'; cargar(); },
  foto: () => { if (!hoja2.hidden) cerrarMas(); else tipoElegido = null; archivo.click(); },
  'mas-en': (b) => verMas(b.dataset.t), 'cerrar-mas': () => { tipoElegido = null; cerrarMas(); },
  'ver-repetir': () => { if (hoja2.hidden) tipoElegido = null; verRepetir(); },
  'tipo-repetir': (b) => { tipoElegido = b.dataset.t; const y = hoja.scrollTop; verRepetir(); hoja.scrollTop = y; },
  repetir: (b) => { const t = b.dataset.t ?? tipoElegido; tipoElegido = null; return repetir(b.dataset.id, t); },
  tipo: (b) => { const t = b.dataset.t; ed.comida.tipo = ed.modo === 'plato' && ed.comida.tipo === t ? null : t; for (const x of hoja.querySelectorAll('[data-a="tipo"]')) x.setAttribute('aria-pressed', x.dataset.t === ed.comida.tipo); anotar(); },
  facil: (b) => { ed = { modo: 'comida', etapa: 'editar', comida: { ...comidaNueva(null, 'merienda'), nombre: FACILES[b.dataset.i].nombre, alimentos: FACILES[b.dataset.i].alimentos.map(conId) }, imagen: null, texto: '', preguntas: [], resueltas: {}, nueva: true }; anotar(true); verEditor(); },
  'nueva-receta': () => abrirPlato(platoNuevo({ tipo: tipoElegido }), true, 'previa'),
  'editar-plato': (b) => abrirPlato(structuredClone(E.datos.platos.find((p) => p.id === b.dataset.id)), false),
  'a-plato': () => { const c = ed.original; if (!E.datos) return avisar('Necesitás internet para guardar platos.'); abrirPlato(platoNuevo({ nombre: titulo(c).slice(0, 80), tipo: c.tipo, foto: c.foto, alimentos: limpiar(ed.comida.alimentos).map(conId) }), true); },
  'guardar-plato': guardarEsePlato,
  'borrar-plato': async () => { const p = ed.original; try { await mandarPlato({ ...p, borrado_en: new Date().toISOString() }); } catch (e) { return avisar('No se borró. ' + e.message); } borradas.set(p.id, { plato: { ...p, version: Date.now() } }); await olvidar(); cerrarTodo(); pintar(); avisar('Plato borrado', { a: 'deshacer', id: p.id, t: 'Deshacer' }); },
  'rinde-menos': () => { ed.comida.porciones = Math.max(1, ed.comida.porciones - 1); $('#pl-rinde').textContent = rinde(ed.comida.porciones); totalEditor(); anotar(); },
  'rinde-mas': () => { ed.comida.porciones = Math.min(50, ed.comida.porciones + 1); $('#pl-rinde').textContent = rinde(ed.comida.porciones); totalEditor(); anotar(); },
  'aceptar-ajuste': () => cambiarMetas(ritmo(E.datos.pesos, E.hoy, E.datos.ajustes.ajustado_en).cambio), 'dejar-igual': () => cambiarMetas(0),
  'quitar-peso': async (b) => { if (!confirm('¿Quitar ese peso?')) return; try { await guardarPeso(b.dataset.f, null); E.datos.pesos = E.datos.pesos.filter((x) => x.fecha !== b.dataset.f); pintar(); $('#zona-peso').innerHTML = zonaPeso(); } catch (e) { avisar('No se pudo quitar. ' + e.message); } },
  escribir: () => { if (!hoja2.hidden) cerrarMas(); else tipoElegido = null; ed = { modo: 'comida', etapa: 'previa', comida: comidaNueva(), imagen: null, texto: '', preguntas: [], resueltas: {}, nueva: true }; verPrevia(); },
  analizar: hacerAnalisis, 'dejar-pendiente': dejarPendiente, guardar, borrar,
  'a-mano': () => { leerPrevia(); ed.etapa = 'editar'; anotar(true); verEditor(); verAgregar('mano'); },
  abrir: async (b) => {
    const x = listaDelDia().find((y) => y.c.id === b.dataset.id); if (!x) return;
    if (x.p?.analizar) {
      if (navigator.onLine && x.p.error && x.p.desde < Date.now() + 1e11 && !(x.p.limite?.hasta > Date.now())) { await reintentarYa(x.c.id); avisar('Reintentando…'); await enviar(); await refrescarPend(); pintar(); if (!E.pend.some((p) => p.id === x.c.id && p.analizar)) return; }
      ed = { modo: 'comida', etapa: 'editar', comida: structuredClone(x.c), imagen: x.p.imagen, texto: x.p.texto, preguntas: [], resueltas: {}, nueva: false, original: x.c };
    } else ed = { modo: 'comida', etapa: 'editar', comida: structuredClone(x.c), imagen: null, texto: '', preguntas: [], resueltas: {}, nueva: false, original: x.c };
    if (x.c.revisar && x.c.foto && x.c.alimentos.length) ed.cuanto = preguntaCantidad(ed.comida.alimentos);
    verEditor();
  },
  cancelar: async () => {
    const tocada = ed.nueva ? ed.imagen || ed.comida.alimentos.length || $('#previa-texto')?.value.trim() || ed.comida.nombre : JSON.stringify(ed.comida) !== JSON.stringify(ed.original);
    if (tocada && !confirm(ed.nueva ? `¿Descartar ${ed.modo === 'plato' ? 'este plato' : 'esta comida'}?` : '¿Descartar los cambios?')) return;
    cerrarTodo(); await olvidar(); pintar();
  },
  responder: (b) => {
    const p = +b.dataset.p, o = +b.dataset.o, antes = ed.resueltas[p], al = ed.comida.alimentos;
    if (antes?.id) { const i = al.findIndex((a) => a.id === antes.id); if (i >= 0) al.splice(i, 1); }
    const nuevo = ed.preguntas[p].opciones[o].alimento ? conId(ed.preguntas[p].opciones[o].alimento) : null;
    if (nuevo) al.push(nuevo); ed.resueltas[p] = { o, id: nuevo?.id }; anotar(true); verEditor();
  },
  cuanto: (b) => {
    const q = ed.cuanto, a = ed.comida.alimentos.find((x) => x.id === q.id), n = +b.dataset.n;
    q.antes ??= { cantidad: a.cantidad, medida: a.medida, gramos: a.gramos, confianza: a.confianza, rango: a.rango }; q.n = n;
    Object.assign(a, { cantidad: n, medida: q.unidad, gramos: red1(q.gramos * n), confianza: 'alta', _u: q.gramos }); delete a.rango; delete a.gramos_ia; anotar(true); verEditor();
  },
  'saltear-cuanto': () => {
    const q = ed.cuanto, a = ed.comida.alimentos.find((x) => x.id === q.id);
    if (q.n) { Object.assign(a, q.antes); delete a._u; if (!a.rango) delete a.rango; q.n = null; q.antes = undefined; } else ed.cuanto = null;
    anotar(true); verEditor();
  },
  quitar: (b) => { const id = b.closest('li').dataset.id; ed.comida.alimentos = ed.comida.alimentos.filter((a) => a.id !== id); anotar(true); verEditor(); },
  menos: (b) => mover(ed.comida.alimentos.find((a) => a.id === b.closest('li').dataset.id), -1),
  mas: (b) => mover(ed.comida.alimentos.find((a) => a.id === b.closest('li').dataset.id), 1),
  agregar: () => verAgregar(), 'ag-cerrar': () => { cerrar(hoja2); document.body.classList.add('con-hoja'); }, 'ag-buscar': buscarAlimento, 'ag-mano': () => verAgregar('mano'), 'ag-texto': () => verAgregar('texto'),
  deshacer: (b) => deshacer(b.dataset.id),
  'seguir-borrador': () => { ed = E.borrador; ed.preguntas ??= []; ed.resueltas ??= {}; ed.etapa === 'previa' ? verPrevia() : verEditor(); },
  'tirar-borrador': async () => { if (confirm('¿Descartar la comida sin terminar?')) { await olvidar(); pintar(); } },
  ajustes: () => { copia = null; verAjustes(); }, 'cerrar-hoja': () => { tipoElegido = null; cerrarTodo(); pintar(); },
  exportar: async (b) => {
    b.disabled = true; b.textContent = 'Preparando…'; let m = '';
    try { const d = await exportar(); copia = { d, n: d.comidas.length }; } catch (e) { m = e.message; }
    const z = $('#zona-exportar'); if (z) z.innerHTML = zonaExportar(m);
  },
  bajar: (b) => bajar(b.dataset.f),
  salir: async () => {
    const n = E.pend.length;
    if (!confirm(n ? `Tenés ${n} sin enviar. Quedan en este teléfono hasta que vuelvas a entrar. ¿Cerrar sesión igual?` : '¿Cerrar sesión?')) return;
    await sb.auth.signOut({ scope: 'local' }); E.datos = null; E.pend = []; E.borrador = null; cerrarTodo(); verEntrada('Cerraste sesión.');
  },
};
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return;
  Promise.resolve(acciones[b.dataset.a]?.(b)).catch((e) => { console.error(e); avisar('Algo falló. Probá de nuevo.'); });
});

// ═════════ Arranque y reintentos ═════════
let ultima = 0;
function volver() { if (document.visibilityState !== 'visible' || !sesionLocal()) return; if (Date.now() - ultima < 1500) return; ultima = Date.now(); cargar(); navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); }
addEventListener('online', () => { ultima = 0; volver(); });
addEventListener('offline', () => { if (sesionLocal()) { E.estado = 'sin'; pintar(); } });
document.addEventListener('visibilitychange', volver);
setInterval(() => { if (document.visibilityState === 'visible' && E.pend.length && sesionLocal()) enviar(); }, 20000);
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && !$('#entrar')) setTimeout(sinSesion, 0); });

if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller; let recargo = false;
  navigator.serviceWorker.register('sw.js').catch((e) => console.error(e));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && !recargo && !ed && hoja.hidden) { recargo = true; location.reload(); } });
}
(async () => {
  if (!sesionLocal()) return verEntrada();
  E.borrador = await traerBorrador();
  ultima = Date.now(); await cargar();
})();
