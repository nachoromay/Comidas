import { sb, sesionLocal, leerDia, guardarAjustes, exportar, analizar, conId, pendientes, encolar, descartarPendiente, reintentarYa, enviar, alEnviar, leerBorrador, ponerBorrador, quitarBorrador, prepararFoto } from './datos.js';
import { valores, sumar, f0, f1, f2, aNumero, fechaLocal, horaLocal, zonaLocal, nombreDia, uuid } from './calculo.js';

const $ = (s, r = document) => r.querySelector(s);
const pantalla = $('#pantalla'), hoja = $('#hoja'), hoja2 = $('#hoja2'), aviso = $('#aviso'), archivo = $('#archivo');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (d, t = 24) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  camara: '<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>',
  lapiz: '<path d="M4 20l4.2-1L19 8.2a2 2 0 0 0 0-2.8l-.4-.4a2 2 0 0 0-2.8 0L5 15.8 4 20z"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', mas: '<path d="M12 5v14M5 12h14"/>', menos: '<path d="M5 12h14"/>', plato: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>',
};

const E = { hoy: fechaLocal(), datos: null, pend: [], estado: 'cargando', error: '', borrador: null };
let ed = null;          // comida abierta: { etapa:'previa'|'editar', comida, preguntas, resueltas, imagen, texto, nueva, original }
let ocupado = false;

// ═════════ Pantalla Hoy ═════════
function listaDelDia() {
  const m = new Map((E.datos?.comidas ?? []).map((c) => [c.id, { c, estado: 'guardada' }]));
  for (const p of E.pend) m.set(p.id, { c: p.comida, estado: 'pendiente', p });
  return [...m.values()].filter((x) => !x.c.borrada_en).sort((a, b) => new Date(b.c.momento) - new Date(a.c.momento));
}
const deHoy = (x) => x.c.fecha === E.hoy && x.c.alimentos.length;

function barra(valor, min, max, clase, nombre) {
  const tope = max * 1.12, pct = (v) => Math.min(100, (v / tope) * 100).toFixed(2);
  return `<div class="barra ${clase}" role="img" aria-label="${nombre}: ${f0(valor)} de ${f0(min)} a ${f0(max)}"><i class="zona" style="left:${pct(min)}%;width:${(pct(max) - pct(min)).toFixed(2)}%"></i><b style="width:${pct(valor)}%"></b></div>`;
}
function resta(v, min, max, u) {
  if (v < min) return `Faltan ≈ ${f0(min - v)} ${u}`;
  if (v <= max) return 'Estás en la meta';
  return `Pasaste la meta por ≈ ${f0(v - max)} ${u}`;
}

function verHoy() {
  const lista = listaDelDia(), aj = E.datos?.ajustes, t = sumar(lista.filter(deHoy).flatMap((x) => x.c.alimentos));
  const nPend = E.pend.length, sinDatos = !E.datos;
  let arriba;
  if (sinDatos && E.estado === 'cargando') arriba = `<section class="resumen"><p class="cifra apagada">…</p><p class="tenue">Buscando tus comidas en Supabase</p></section>`;
  else if (sinDatos) arriba = `<section class="resumen"><p class="tenue">${E.error ? esc(E.error) : 'Sin conexión. Tus comidas guardadas están en Supabase y aparecen cuando vuelva internet.'}</p><button class="chico" data-a="recargar">Reintentar</button></section>`;
  else arriba = `<section class="resumen" id="resumen" data-kcal="${t.kcal}" data-prot="${t.prot}" data-carb="${t.carb}" data-gras="${t.gras}">
      <p class="cifra kcal"><span class="aprox" aria-label="aproximadamente">≈</span>${f0(t.kcal)}<small>kcal</small></p>
      ${barra(t.kcal, aj.kcal_min, aj.kcal_max, 'kcal', 'Calorías')}
      <p class="meta"><span>${resta(t.kcal, aj.kcal_min, aj.kcal_max, 'kcal')}</span><span>Meta ${f0(aj.kcal_min)}–${f0(aj.kcal_max)}</span></p>
      <p class="cifra prot"><span class="aprox" aria-hidden="true">≈</span>${f1(t.prot)}<small>g de proteína</small></p>
      ${barra(t.prot, aj.prot_min, aj.prot_max, 'prot', 'Proteína')}
      <p class="meta"><span>${resta(t.prot, aj.prot_min, aj.prot_max, 'g')}</span><span>Meta ${f0(aj.prot_min)}–${f0(aj.prot_max)}</span></p>
      <dl class="otros"><div><dt>Carbohidratos</dt><dd>≈ ${f1(t.carb)} g</dd></div><div><dt>Grasas</dt><dd>≈ ${f1(t.gras)} g</dd></div></dl>
    </section>`;
  const conError = E.datos && E.estado !== 'ok' && E.estado !== 'cargando';
  pantalla.innerHTML = `<header class="cabeza"><div><h1>Hoy</h1><p>${esc(nombreDia(E.hoy))}</p></div><button class="redondo" data-a="ajustes" aria-label="Ajustes">${ico(I.ajustes)}</button></header>
    ${conError ? `<p class="cinta">Sin conexión con Supabase. Lo que cargues queda pendiente.</p>` : ''}
    ${nPend ? `<p class="cinta pend" id="cinta-pend">${nPend === 1 ? 'Hay 1 cambio pendiente' : `Hay ${nPend} cambios pendientes`} de enviar. Dejá la app abierta con internet.</p>` : ''}
    ${arriba}
    ${E.borrador ? `<section class="grupo"><div class="fila"><div class="texto"><strong>Tenés una comida sin terminar</strong><span class="tenue">Todavía no se guardó.</span></div></div><div class="dos"><button data-a="seguir-borrador" class="chico lleno">Seguir</button><button data-a="tirar-borrador" class="chico">Descartar</button></div></section>` : ''}
    <h2>Comidas</h2>
    ${lista.length ? `<ul class="grupo lista">${lista.map(fila).join('')}</ul>` : `<div class="grupo vacio">${ico(I.plato, 40)}<p>${sinDatos ? 'Podés cargar comidas igual: se envían cuando vuelva internet.' : 'Todavía no cargaste nada hoy. Sacale una foto a lo próximo que comas.'}</p></div>`}
    <p class="nota">Son estimaciones a partir de fotos y medidas caseras, no valores exactos.</p>
    <nav class="abajo"><button class="principal" data-a="foto">${ico(I.camara, 26)}<span>Foto de la comida</span></button><button class="lateral" data-a="escribir" aria-label="Escribir lo que comiste">${ico(I.lapiz, 24)}</button></nav>`;
}
function titulo(c) {
  const n = c.alimentos.map((a) => a.nombre);
  if (!n.length) return c.nota || 'Comida sin analizar';
  const min = (t) => (/^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  return n.slice(0, 3).map((t, i) => (i ? min(t) : t)).join(', ') + (n.length > 3 ? ` y ${n.length - 3} más` : '');
}
function fila({ c, estado, p }) {
  const t = sumar(c.alimentos), otroDia = c.fecha !== E.hoy;
  const chapa = estado === 'guardada' ? `<span class="chapa ok">${ico(I.ok, 14)}Guardado</span>` : `<span class="chapa pend">${ico(I.reloj, 14)}Pendiente</span>`;
  return `<li><button class="fila" data-a="abrir" data-id="${c.id}">
    ${c.foto ? `<img src="${esc(c.foto)}" alt="" width="60" height="60">` : `<span class="sinfoto">${ico(I.plato, 28)}</span>`}
    <span class="texto"><strong>${esc(titulo(c))}</strong>
      <span class="tenue">${c.alimentos.length ? `≈ ${f0(t.kcal)} kcal, ${f1(t.prot)} g de proteína` : esc(p?.error || 'Se analiza cuando vuelva internet')}</span>
      <span class="pie"><span>${otroDia ? esc(nombreDia(c.fecha)) + ', ' : ''}${esc(c.hora)}</span>${chapa}${c.revisar && c.alimentos.length ? '<span class="chapa rev">Para revisar</span>' : ''}</span>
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
alEnviar({
  async cambio() { await refrescarPend(); pintar(); },
  async guardada(g) {
    if (E.datos) {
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
    E.estado = 'cargando'; E.borrador = await leerBorrador().catch(() => null); cargar();
  }
  if (ev.target.id === 'form-metas') guardarMetas(ev.target);
  if (ev.target.id === 'form-mano') agregarAMano(ev.target);
});

// ═════════ Hojas ═════════
function abrir(h, html) { h.innerHTML = html; h.hidden = false; h.scrollTop = 0; document.body.classList.add('con-hoja'); }
function cerrar(h) { h.hidden = true; h.innerHTML = ''; if (hoja.hidden && hoja2.hidden) document.body.classList.remove('con-hoja'); }
function cerrarTodo() { cerrar(hoja2); cerrar(hoja); ed = null; }
const barraHoja = (izq, tit, der = '<span></span>') => `<header class="barra-hoja">${izq}<h2>${tit}</h2>${der}</header>`;
const btnCancelar = (a, t = 'Cancelar') => `<button class="enlace" data-a="${a}">${t}</button>`;

let relojAviso;
function avisar(texto, accion) {
  clearTimeout(relojAviso);
  aviso.innerHTML = `<span>${esc(texto)}</span>${accion ? `<button data-a="${accion.a}" data-id="${esc(accion.id)}">${esc(accion.t)}</button>` : ''}`;
  aviso.hidden = false; relojAviso = setTimeout(() => { aviso.hidden = true; }, accion ? 9000 : 3500);
}

// ═════════ Cargar una comida ═════════
function comidaNueva(foto = null) {
  const d = new Date();
  return { id: uuid(), momento: d.toISOString(), fecha: fechaLocal(d), hora: horaLocal(d), zona: zonaLocal(), nota: '', foto, revisar: false, borrada_en: null, version: Date.now(), alimentos: [] };
}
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
    const { imagen, mini } = await prepararFoto(f);
    ed = { etapa: 'previa', comida: comidaNueva(mini), imagen, texto: '', preguntas: [], resueltas: {}, nueva: true };
    anotar(true); verPrevia();
  } catch (e) { avisar(e.message); }
});

function verPrevia(error = '') {
  const conFoto = !!ed.imagen;
  abrir(hoja, `${barraHoja(btnCancelar('cancelar'), 'Nueva comida')}
    <div class="cuerpo">${conFoto ? `<img class="foto" src="${ed.imagen}" alt="Foto de la comida">` : ''}
      <label class="etiqueta" for="previa-texto">${conFoto ? 'Nota (opcional)' : '¿Qué comiste y cuánto?'}</label>
      <textarea id="previa-texto" rows="${conFoto ? 2 : 4}" maxlength="${conFoto ? 500 : 1000}" placeholder="${conFoto ? 'Por ejemplo: con una cucharada de aceite' : 'Por ejemplo: dos tazas de arroz, una lata de atún al agua y una banana'}">${esc(conFoto ? ed.comida.nota : ed.texto)}</textarea>
      ${error ? `<p class="malo" role="alert">${esc(error)}</p>` : ''}</div>
    <footer class="pie-hoja"><button class="principal ancho" data-a="analizar">Analizar</button>
      <div class="dos"><button class="chico" data-a="a-mano">Cargar a mano</button><button class="chico" data-a="dejar-pendiente">Más tarde</button></div></footer>`);
  if (!conFoto) $('#previa-texto').focus();
}
function leerPrevia() { const v = $('#previa-texto')?.value.trim() ?? ''; if (ed.imagen) ed.comida.nota = v.slice(0, 500); else { ed.texto = v; ed.comida.nota = v.slice(0, 500); } anotar(true); }

async function hacerAnalisis() {
  leerPrevia();
  if (!ed.imagen && !ed.texto) return verPrevia('Escribí qué comiste.');
  const b = $('[data-a="analizar"]'), mio = ed; b.disabled = true; b.innerHTML = '<i class="gira"></i>Analizando…'; $('.pie-hoja .dos', hoja).hidden = true;
  try {
    const r = await analizar({ imagen: ed.imagen, texto: ed.texto, nota: ed.imagen ? ed.comida.nota : '' });
    if (ed !== mio) return;
    if (!r.alimentos.length) return verPrevia(ed.imagen ? 'No encontré comida en la foto. Sacá otra o cargala a mano.' : 'No encontré comida en el texto. Escribilo con más detalle.');
    Object.assign(ed, { etapa: 'editar', preguntas: r.preguntas, resueltas: {}, quedan: r.quedan }); ed.comida.alimentos = r.alimentos;
    anotar(true); verEditor();
  } catch (e) {
    if (ed !== mio) return;
    if (e.tipo === 'red') return dejarPendiente();
    if (e.tipo === 'sesion') return sinSesion();
    verPrevia(e.message);
  }
}
async function dejarPendiente() {
  leerPrevia();
  if (!ed.imagen && !ed.texto) return verPrevia('Escribí qué comiste.');
  const { comida, imagen, texto } = ed;
  try { await encolar({ ...comida, version: Date.now() }, { analizar: true, imagen, texto }); }
  catch { return verPrevia('El teléfono no me dejó guardarla. No cierres esta pantalla y probá de nuevo.'); }
  await olvidar(); cerrarTodo(); await refrescarPend(); pintar();
  avisar('Pendiente. Se analiza y se guarda cuando haya internet.'); enviar();
}

// ═════════ Corregir ═════════
const CONF = { alta: 'Confianza alta', media: 'Confianza media', baja: 'Confianza baja' };
function verEditor() {
  const c = ed.comida, y = hoja.scrollTop, seguia = !hoja.hidden && $('#editor');
  const abiertas = ed.preguntas.map((p, i) => [p, i]);
  abrir(hoja, `${barraHoja(btnCancelar('cancelar'), ed.nueva ? 'Revisá la comida' : 'Editar comida')}
    <div class="cuerpo" id="editor">
      ${c.foto ? `<img class="foto baja" src="${esc(ed.imagen || c.foto)}" alt="Foto de la comida">` : ''}
      ${abiertas.map(([p, i]) => `<fieldset class="pregunta"><legend>${esc(p.texto)}</legend><div class="opciones">${p.opciones.map((o, j) => `<button data-a="responder" data-p="${i}" data-o="${j}" aria-pressed="${ed.resueltas[i]?.o === j}">${esc(o.texto)}</button>`).join('')}</div></fieldset>`).join('')}
      <h3>Alimentos</h3>
      ${c.alimentos.length ? `<ul class="grupo alimentos">${c.alimentos.map(filaAlimento).join('')}</ul>` : '<p class="tenue sangria">No hay alimentos. Agregá al menos uno para poder guardar.</p>'}
      <button class="chico suma" data-a="agregar">${ico(I.mas, 20)}Agregar alimento</button>
      <div class="grupo campos"><label>Cuándo<input id="ed-cuando" type="datetime-local" value="${c.fecha}T${c.hora}" required></label>
      <label>Nota<input id="ed-nota" maxlength="500" value="${esc(c.nota)}" placeholder="Opcional"></label></div>
      ${ed.nueva ? '' : `<button class="chico peligro" data-a="borrar">Borrar comida</button>`}
    </div>
    <footer class="pie-hoja"><div class="total" id="ed-total"></div><button class="principal ancho" data-a="guardar">Guardar</button></footer>`);
  if (seguia) hoja.scrollTop = y;
  totalEditor();
}
function filaAlimento(a) {
  const v = valores(a);
  const origen = a.fuente === 'usda' ? `<span class="chapa usda" title="${esc(a.usda_nombre)}">USDA</span>` : a.fuente === 'manual' ? '<span class="chapa">A mano</span>' : '<span class="chapa est">Estimado</span>';
  return `<li data-id="${a.id}"><div class="linea"><strong>${esc(a.nombre)}</strong><button class="quitar" data-a="quitar" aria-label="Quitar ${esc(a.nombre)}">${ico(I.x, 18)}</button></div>
    <div class="linea ajuste"><div class="paso"><button data-a="menos" aria-label="Menos ${esc(a.nombre)}">${ico(I.menos, 18)}</button><span class="cant">${f2(a.cantidad)} ${esc(a.medida)}</span><button data-a="mas" aria-label="Más ${esc(a.nombre)}">${ico(I.mas, 18)}</button></div>
    <label class="gr"><input inputmode="decimal" data-gramos value="${f1(a.gramos)}" aria-label="Gramos de ${esc(a.nombre)}"> g</label></div>
    <div class="linea"><span class="vals">${textoValores(v)}</span></div>
    <div class="linea chapas">${origen}${a.estado ? `<span class="chapa">${a.estado === 'crudo' ? 'Crudo' : 'Cocido'}</span>` : ''}${a.fuente === 'manual' ? '' : `<span class="chapa ${a.confianza}">${CONF[a.confianza]}</span>`}</div></li>`;
}
const textoValores = (v) => `≈ ${f0(v.kcal)} kcal, ${f1(v.prot)} g prot., ${f1(v.carb)} g carb., ${f1(v.gras)} g grasa`;
function totalEditor() {
  const t = sumar(ed.comida.alimentos), z = $('#ed-total'); if (!z) return;
  z.innerHTML = `<strong>≈ ${f0(t.kcal)} kcal</strong><span>${f1(t.prot)} g prot., ${f1(t.carb)} g carb., ${f1(t.gras)} g grasa</span>`;
  const b = $('[data-a="guardar"]', hoja); if (b) b.disabled = !ed.comida.alimentos.length;
}
function actualizarFila(a, tocaGramos = true) {
  const li = $(`li[data-id="${a.id}"]`, hoja); if (!li) return;
  $('.cant', li).textContent = `${f2(a.cantidad)} ${a.medida}`; $('.vals', li).textContent = textoValores(valores(a));
  if (tocaGramos) { const i = $('[data-gramos]', li); i.value = f1(a.gramos); i.classList.remove('mal'); }
  totalEditor(); anotar();
}
const red1 = (n) => Math.round(n * 10) / 10, red2 = (n) => Math.round(n * 100) / 100;
function mover(a, signo) {
  const porUnidad = a._u ??= a.gramos / a.cantidad || 1, base = a.cantidad;
  const paso = /^(g|gr|gramos?|ml)$/i.test(a.medida) ? 10 : signo > 0 ? (base < 1 ? 0.25 : 0.5) : (base <= 1 ? 0.25 : 0.5);
  const n = red2(Math.max(paso === 10 ? 10 : 0.25, base + signo * paso)), g = red1(porUnidad * n);
  if (g > 5000) return; a.cantidad = n; a.gramos = g; actualizarFila(a);
}
hoja.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.matches('[data-gramos]')) {
    const a = ed.comida.alimentos.find((x) => x.id === t.closest('li').dataset.id), g = aNumero(t.value), bien = g > 0 && g <= 5000;
    t.classList.toggle('mal', !bien); if (!bien) return;
    const porUnidad = a._u ??= a.gramos / a.cantidad || 1;
    a.gramos = red1(g); a.cantidad = Math.max(0.01, red2(g / porUnidad)); actualizarFila(a, false);
  }
  if (t.id === 'ed-nota') { ed.comida.nota = t.value; anotar(); }
  if (t.id === 'ed-cuando' && t.value) {
    const d = new Date(t.value); if (isNaN(d)) return;
    Object.assign(ed.comida, { momento: d.toISOString(), fecha: fechaLocal(d), hora: horaLocal(d), zona: zonaLocal() }); anotar();
  }
});

async function guardar() {
  if (ocupado) return;
  const mal = $('[data-gramos].mal', hoja); if (mal) { mal.focus(); return avisar('Revisá los gramos marcados en rojo.'); }
  ocupado = true; const b = $('[data-a="guardar"]', hoja); b.disabled = true; b.textContent = 'Guardando…';
  const comida = { ...ed.comida, revisar: false, version: Math.max(Date.now(), ed.comida.version + 1), alimentos: ed.comida.alimentos.map(({ _u, kcal, prot, carb, gras, ...a }) => a) };
  try { await encolar(comida); }
  catch (e) { ocupado = false; b.disabled = false; b.textContent = 'Guardar'; console.error(e); return avisar('No se guardó: el teléfono no tiene espacio. Dejá esta pantalla abierta y probá de nuevo.'); }
  await olvidar(); cerrarTodo(); await refrescarPend(); pintar();
  await terminarEnvio(comida, 'Guardado'); ocupado = false;
}
/** Dice "Guardado" solo si Supabase lo confirmó; si no, "Pendiente". */
async function terminarEnvio(comida, hecho, accion) {
  await Promise.race([enviar(), new Promise((r) => setTimeout(r, 12000))]);
  const p = (await pendientes()).find((x) => x.id === comida.id);
  await refrescarPend(); pintar();
  if (!p) avisar(hecho, accion); else avisar(p.error ? 'Pendiente: ' + p.error : 'Pendiente. Se envía solo cuando haya conexión.', accion);
}
async function cambiarBorrada(comida, borrada) {
  const { alimentos, ...resto } = comida;
  const n = { ...resto, borrada_en: borrada ? new Date().toISOString() : null, version: Math.max(Date.now(), comida.version + 1), alimentos: alimentos.map(({ _u, kcal, prot, carb, gras, ...a }) => a) };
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
  if (b.p) { await encolar(b.p.comida, { ...b.p }); await refrescarPend(); pintar(); enviar(); return avisar('Comida recuperada'); }
  const n = await cambiarBorrada(b.c, false); await terminarEnvio(n, 'Comida recuperada y guardada');
}

// ═════════ Agregar un alimento ═════════
function verAgregar(modo = 'texto', error = '', valor = '') {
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
    const r = await analizar({ texto: v }); if (ed !== mio || hoja2.hidden) return;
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
    <h3>Metas por día</h3>${a ? `<form id="form-metas"><div class="grupo campos">${campo('kcal_min', 'Calorías, desde', 'kcal')}${campo('kcal_max', 'Calorías, hasta', 'kcal')}${campo('prot_min', 'Proteína, desde', 'g')}${campo('prot_max', 'Proteína, hasta', 'g')}</div>
      <p id="metas-msj" class="tenue sangria" role="status"></p><button class="chico lleno">Guardar metas</button></form>` : '<p class="tenue sangria">Necesitás internet para ver y cambiar las metas.</p>'}
    <h3>Tus datos</h3><div id="zona-exportar">${zonaExportar()}</div>
    <h3>Cuenta</h3><div class="grupo"><p class="fila solo-texto">${esc(s?.user.email)}</p></div><button class="chico peligro" data-a="salir">Cerrar sesión</button></div>`);
}
const zonaExportar = (msj = '') => copia
  ? `<p class="tenue sangria">Copia lista: ${copia.n} ${copia.n === 1 ? 'comida' : 'comidas'}. Elegí dónde guardarla.</p><div class="dos"><button class="chico lleno" data-a="bajar" data-f="json">JSON (completa)</button><button class="chico lleno" data-a="bajar" data-f="csv">CSV (para Excel)</button></div>`
  : `<button class="chico lleno" data-a="exportar">Exportar mis datos</button>${msj ? `<p class="malo">${esc(msj)}</p>` : ''}`;
export function aCsv(d) {
  const n = (v) => String(v ?? '').replace('.', ','), t = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const filas = [['fecha', 'hora', 'zona', 'comida_id', 'nota', 'alimento', 'cantidad', 'medida', 'gramos', 'estado', 'origen', 'usda_id', 'usda_nombre', 'kcal_100g', 'proteina_100g', 'carbohidratos_100g', 'grasas_100g', 'kcal', 'proteina', 'carbohidratos', 'grasas'].join(';')];
  for (const c of d.comidas) for (const a of c.alimentos) filas.push([c.fecha, c.hora, t(c.zona), c.id, t(c.nota), t(a.nombre), n(a.cantidad), t(a.medida), n(a.gramos), a.estado, a.fuente, a.usda_id ?? '', t(a.usda_nombre), n(a.kcal_100), n(a.prot_100), n(a.carb_100), n(a.gras_100), n(a.kcal), n(a.prot), n(a.carb), n(a.gras)].join(';'));
  return '\ufeff' + filas.join('\r\n') + '\r\n';
}
async function bajar(formato) {
  const nombre = `comidas-${fechaLocal()}.${formato}`, tipo = formato === 'json' ? 'application/json' : 'text/csv';
  const f = new File([formato === 'json' ? JSON.stringify(copia.d, null, 2) : aCsv(copia.d)], nombre, { type: tipo });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(f), l = document.createElement('a'); l.href = u; l.download = nombre; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function guardarMetas(f) {
  const v = Object.fromEntries(['kcal_min', 'kcal_max', 'prot_min', 'prot_max'].map((k) => [k, Math.round(aNumero(f[k].value))])), m = $('#metas-msj');
  const err = !(v.kcal_min >= 500 && v.kcal_max <= 10000) ? 'Las calorías tienen que estar entre 500 y 10.000.' : !(v.prot_min >= 10 && v.prot_max <= 500) ? 'La proteína tiene que estar entre 10 y 500 g.' : v.kcal_min > v.kcal_max || v.prot_min > v.prot_max ? '"Desde" no puede ser mayor que "hasta".' : '';
  if (err) { m.className = 'malo'; m.textContent = err; return; }
  m.className = 'tenue sangria'; m.textContent = 'Guardando…';
  try { E.datos.ajustes = await guardarAjustes(v); m.textContent = 'Guardado'; pintar(); }
  catch (e) { m.className = 'malo'; m.textContent = 'No se guardó. ' + e.message; }
}

// ═════════ Toques ═════════
const acciones = {
  recargar: () => { E.estado = 'cargando'; cargar(); },
  foto: () => archivo.click(),
  escribir: () => { ed = { etapa: 'previa', comida: comidaNueva(), imagen: null, texto: '', preguntas: [], resueltas: {}, nueva: true }; verPrevia(); },
  analizar: hacerAnalisis, 'dejar-pendiente': dejarPendiente, guardar, borrar,
  'a-mano': () => { leerPrevia(); ed.etapa = 'editar'; anotar(true); verEditor(); verAgregar('mano'); },
  abrir: async (b) => {
    const x = listaDelDia().find((y) => y.c.id === b.dataset.id); if (!x) return;
    if (x.p?.analizar) {
      if (navigator.onLine && x.p.error && x.p.desde < Date.now() + 1e11) { await reintentarYa(x.c.id); avisar('Reintentando…'); await enviar(); await refrescarPend(); pintar(); if (!E.pend.some((p) => p.id === x.c.id && p.analizar)) return; }
      ed = { etapa: 'editar', comida: structuredClone(x.c), imagen: x.p.imagen, texto: x.p.texto, preguntas: [], resueltas: {}, nueva: false, original: x.c };
    } else ed = { etapa: 'editar', comida: structuredClone(x.c), imagen: null, texto: '', preguntas: [], resueltas: {}, nueva: false, original: x.c };
    verEditor();
  },
  cancelar: async () => {
    const tocada = ed.nueva ? ed.imagen || ed.comida.alimentos.length || $('#previa-texto')?.value.trim() : JSON.stringify(ed.comida) !== JSON.stringify(ed.original);
    if (tocada && !confirm(ed.nueva ? '¿Descartar esta comida?' : '¿Descartar los cambios?')) return;
    cerrarTodo(); await olvidar(); pintar();
  },
  responder: (b) => {
    const p = +b.dataset.p, o = +b.dataset.o, antes = ed.resueltas[p], al = ed.comida.alimentos;
    if (antes?.id) { const i = al.findIndex((a) => a.id === antes.id); if (i >= 0) al.splice(i, 1); }
    const nuevo = ed.preguntas[p].opciones[o].alimento ? conId(ed.preguntas[p].opciones[o].alimento) : null;
    if (nuevo) al.push(nuevo); ed.resueltas[p] = { o, id: nuevo?.id }; anotar(true); verEditor();
  },
  quitar: (b) => { const id = b.closest('li').dataset.id; ed.comida.alimentos = ed.comida.alimentos.filter((a) => a.id !== id); anotar(true); verEditor(); },
  menos: (b) => mover(ed.comida.alimentos.find((a) => a.id === b.closest('li').dataset.id), -1),
  mas: (b) => mover(ed.comida.alimentos.find((a) => a.id === b.closest('li').dataset.id), 1),
  agregar: () => verAgregar(), 'ag-cerrar': () => { cerrar(hoja2); document.body.classList.add('con-hoja'); }, 'ag-buscar': buscarAlimento, 'ag-mano': () => verAgregar('mano'), 'ag-texto': () => verAgregar('texto'),
  deshacer: (b) => deshacer(b.dataset.id),
  'seguir-borrador': () => { ed = E.borrador; ed.etapa === 'previa' ? verPrevia() : verEditor(); },
  'tirar-borrador': async () => { if (confirm('¿Descartar la comida sin terminar?')) { await olvidar(); pintar(); } },
  ajustes: () => { copia = null; verAjustes(); }, 'cerrar-hoja': () => { cerrarTodo(); pintar(); },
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
  E.borrador = await leerBorrador().catch(() => null);
  ultima = Date.now(); await cargar();
})();
