import { extra, paraPruebas, preguntarGrasa, analizar, conValores, elegirUsda, limpiarItem, limpiarRespuesta, validarEntrada, ErrorIA, hastaMedianoche, leerLimite, factorPara } from "../supabase/functions/analizar/logica.ts";
// @ts-ignore: es JavaScript de la app
import { textoLimite } from "../docs/calculo.js";
let mal = 0; const ok = (n: string, c: boolean) => { console.log((c ? "ok   " : "FALLA") + " " + n); if (!c) mal++; };
const F = (fdc_id: number, nombre: string, estado: string, kcal: number, prot: number, carb: number, gras: number) => ({ fdc_id, nombre, estado, kcal, prot, carb, gras });
const base = [
  F(1, "Rice, white, long-grain, regular, raw, enriched", "crudo", 365, 7.13, 79.95, .66),
  F(2, "Rice, white, long-grain, regular, enriched, cooked", "cocido", 130, 2.69, 28.17, .28),
  F(3, "Chicken, broilers or fryers, breast, meat only, cooked, roasted", "cocido", 165, 31.02, 0, 3.57),
  F(4, "Chicken, broilers or fryers, drumstick, meat only, cooked, braised", "cocido", 156, 23.9, 0, 5.7),
  F(5, "Fish, tuna, light, canned in water, drained solids", "", 90, 19, .08, .94),
  F(6, "Fish, tuna, light, canned in oil, drained solids", "", 198, 29.13, 0, 8.21),
  F(7, "Eggs, Grade A, Large, egg whole", "", 148, 12.4, .96, 9.96),
  F(8, "Oil, olive, extra virgin", "", 884, 0, 0, 100),
  F(9, "Anchovies, canned in olive oil, with salt, drained", "", 206, 26.9, 0, 11),
  F(10, "Peppers, banana or Hungarian wax, seeded, raw", "crudo", 23.9, .72, 5, .3),
  F(11, "Bananas, ripe and slightly ripe, raw", "crudo", 97, .74, 23, .29),
];
const it = (usda: string, estado: any, k: number, p: number, c: number, g: number) => ({ nombre: "x", cantidad: 1, medida: "taza", gramos: 100, confianza: "alta" as const, usda, estado, kcal_100: k, prot_100: p, carb_100: c, gras_100: g });
const id = (x: any) => elegirUsda(x, base)?.fdc_id ?? null;
ok("arroz cocido -> cocido", id(it("Rice, white, long-grain, regular, cooked", "cocido", 130, 2.7, 28, .3)) === 2);
ok("arroz crudo -> crudo", id(it("Rice, white, long-grain, regular, raw", "crudo", 360, 7, 79, .7)) === 1);
ok("arroz 'cocido' con valores de crudo -> estimado", id(it("Rice, white, cooked", "cocido", 360, 7, 79, .7)) === null);
ok("pechuga -> pechuga", id(it("Chicken, broilers or fryers, breast, meat only, cooked, roasted", "cocido", 165, 31, 0, 3.6)) === 3);
ok("atún al agua", id(it("Fish, tuna, light, canned in water, drained solids", "", 100, 22, 0, 1)) === 5);
ok("atún al aceite", id(it("Fish, tuna, light, canned in oil, drained", "", 190, 27, 0, 8)) === 6);
ok("huevo frito no usa huevo sin aclarar", id(it("Egg, whole, cooked, fried", "cocido", 196, 13.6, .8, 14.8)) === null);
ok("aceite de oliva", id(it("Oil, olive", "", 884, 0, 0, 100)) === 8);
ok("banana no es ají", id(it("Bananas, raw", "crudo", 89, 1.1, 22.8, .3)) === 11);
ok("milanesa -> estimado", id(it("Beef, breaded cutlet, fried", "cocido", 270, 18, 14, 15)) === null);
ok("macros mandan si las kcal no cierran", limpiarItem({ nombre: "a", gramos: 10, prot_100: 20, carb_100: 20, gras_100: 10, kcal_100: 5 })!.kcal_100 === 250);
ok("descarta sin gramos", limpiarItem({ nombre: "a", gramos: "", prot_100: 1, carb_100: 1, gras_100: 1, kcal_100: 5 }) === null);
ok("valida JPEG", typeof validarEntrada({ imagen: "iVBORw0KGgo=" }) === "string" && typeof validarEntrada({ imagen: "/9j/4AAQ" }) === "object");
paraPruebas(() => Promise.resolve());
const A = (usda: string, n = "Arroz blanco cocido") => [n, 1, "taza", 160, "cocido", "media", usda, 130, 2.7, 28, .3];
const buena = JSON.stringify({ a: [A("Rice, white, long-grain, regular, cooked"), A("", "Salsa rara")], p: [1, 2, 3].map((n) => ["¿Aceite? " + n, ["Nada"], ["2 cucharadas", "aceite", 28], ["algo", "inventado", 5]]) });
const buscar = () => Promise.resolve(base as any);
const pide = (resps: (string | number)[], ver?: (u: string, b: any, h: any) => void) => { let i = 0; return ((u: string, o: any) => { ver?.(u, JSON.parse(o.body), o.headers); const r = resps[i++]; if (typeof r === "number") return Promise.resolve(new Response("{}", { status: r })); return Promise.resolve(Response.json(u.includes("groq") ? { choices: [{ message: { content: r } }] } : { content: [{ type: "thinking", thinking: "" }, { type: "text", text: r }] })); }) as any; };
let r = await analizar({ groq: "k" }, pide([buena, buena], (u, b) => ok("Groq: modelo y JSON", u.includes("groq") && b.model === "qwen/qwen3.8-27b" && b.max_completion_tokens < 1000)), buscar, { imagen: "/9j/AA", texto: "", nota: "" });
ok("usda y estimado marcados", r.alimentos[0].fuente === "usda" && r.alimentos[0].kcal_100 === 130 && r.alimentos[1].fuente === "estimado");
ok("máximo 2 preguntas y opción con aceite USDA", r.preguntas.length === 2 && r.preguntas[0].opciones.length === 2 && r.preguntas[0].opciones[1].alimento.usda_id === 8 && r.preguntas[0].opciones[1].alimento.cantidad === 2 && r.preguntas[0].opciones[1].alimento.medida === "cucharada" && r.preguntas[0].opciones[0].alimento === null);
r = await analizar({ claude: "k", groq: "k" }, pide([buena], (u, b, h) => ok("Con clave de Claude usa claude-sonnet-5-6", u.includes("anthropic") && b.model === "claude-sonnet-5-6" && h["x-api-key"] === "k")), buscar, { imagen: null, texto: "arroz", nota: "" });
r = await analizar({ groq: "k" }, pide(["perdón, no sé", buena]), buscar, { imagen: null, texto: "arroz", nota: "" }); ok("reintenta una vez si no es JSON", r.alimentos.length === 2);
{ let n = 0; const p429 = ((_u: string) => { n++; return Promise.resolve(n < 3 ? new Response('{"error":{"message":"Please try again in 10.3s."}}', { status: 429 }) : Response.json({ choices: [{ message: { content: buena } }] })); }) as any;
  r = await analizar({ groq: "k" }, p429, buscar, { imagen: null, texto: "a", nota: "" }); ok("si Groq pide esperar, espera y reintenta solo", n === 3 && r.alimentos.length === 2); }
ok("extra desconocido -> no se inventa", extra("ketchup raro", 10, "1 cucharada") === null && extra("Mantequilla de maní", 16, "1 cucharada")!.kcal_100 === 589);
for (const [resps, cod] of [[["x", "y"], "respuesta"], [[429], "ocupada"], [[401], "clave"]] as any) { let c = ""; try { await analizar({ groq: "k" }, pide(resps), buscar, { imagen: null, texto: "a", nota: "" }); } catch (e) { c = (e as ErrorIA).codigo; } ok("error " + cod, c === cod); }
const co = limpiarItem({ nombre: "Pollo", gramos: 100, estado: "cocido", prot_100: 31, carb_100: 0, gras_100: 4, kcal_100: 165 })!;
ok("pregunta por aceite, salsa o crema si la IA no lo hizo", preguntarGrasa({ alimentos: [co], preguntas: [] }, "").preguntas.length === 1);
ok("no repite la pregunta ni insiste si la nota lo aclara", preguntarGrasa({ alimentos: [co], preguntas: [{ texto: "¿Con aceite?" }] }, "").preguntas.length === 1 && preguntarGrasa({ alimentos: [co], preguntas: [] }, "sin aceite").preguntas.length === 0);
ok("fruta o yogur: no pregunta", preguntarGrasa({ alimentos: [{ ...co, estado: "crudo" }], preguntas: [] }, "").preguntas.length === 0);
r = await analizar({ groq: "k" }, pide([buena], (_u, b) => ok("receta: avisa que va en crudo", b.messages[1].content[0].text.includes("crudo"))), buscar, { imagen: null, texto: "500 g de fideos", nota: "", receta: true }); ok("receta: sin preguntas", r.preguntas.length === 0);
{ // Respuestas reales de Groq del 29/12/2026
  const x = limpiarRespuesta('{"a":[["Porridge de avena",1,"taza",250,"cocido","media","Oatmeal, cooked with water",71,2.5,12,1.5],["Banana",1,"unidad",115,"crudo","alta","Bananas, raw",89,1.1,22.8,0.3]]],"p":[["¿Con qué líquido se cocinó la avena?",["Solo agua"],["Con leche","leche",120]]]}');
  ok("rescata una respuesta real con un corchete de más", x.alimentos.length === 2 && x.preguntas[0].opciones[1].alimento.gramos === 120);
  const y = limpiarRespuesta('{"a":[["Papas fritas",1,"porción",150,"frito","media","Potatoes, french fries, fried, without salt",312,3.4,41,17],["Milanesa de pollo",1,"unidad",130,"frito","media","Chicken, broilers or fryers, breast, meat only, cooked, fried",270,20,13,15]],"p":[["¿Se agregó aceite?",["No, ya está"],["1 cucharada","aceite",14]]]}');
  ok("'frito' cuenta como cocido y la milanesa no usa pollo asado", y.alimentos[0].estado === "cocido" && elegirUsda(y.alimentos[1], base) === null && y.preguntas.length === 1);
  let roto = ""; try { limpiarRespuesta('{"a":[["Arroz",1'); } catch { roto = "sí"; } ok("respuesta cortada -> error, no datos a medias", roto === "sí");
}
ok("no pregunta por aceite en la avena", preguntarGrasa({ alimentos: [{ ...co, nombre: "Porridge de avena" }], preguntas: [] }, "").preguntas.length === 0);
ok("sin comida -> lista vacía", limpiarRespuesta('{"a":[],"p":[]}').alimentos.length === 0);
{ // Límites: mensajes reales de Groq del 29/12/2026
  const m = (c: string, f: string) => `{"error":{"message":"Rate limit reached for model on ${c}. Please try again in ${f}. Need more tokens? Upgrade at https://console.groq.com/settings/billing"}}`;
  const dia = m("tokens per day (TPD): Limit 200000, Used 199379, Requested 3233", "18m48.384s"), min = m("input tokens per minute (ITPM): Limit 7000, Used 4481, Requested 2986", "4.002857142s");
  const l = leerLimite(dia); ok("límite diario: 18m48s", l.diario && Math.round(l.espera) === 1128);
  const n = leerLimite(min); ok("límite por minuto: 4 s", !n.diario && Math.round(n.espera) === 4);
  ok("lee horas y milisegundos", leerLimite(m("requests per day (RPD): Limit 100", "1h2m3s")).espera === 3723 && Math.abs(leerLimite(m("requests per minute (RPM)", "630ms")).espera - .63) < 1e-9);
  ok("sin tiempo en el texto usa retry-after", leerLimite("{}", "33").espera === 33 && !leerLimite("{}", "33").diario);
  const cae = async (cuerpo: string) => { let v = 0; try { await analizar({ groq: "k" }, (() => { v++; return Promise.resolve(new Response(cuerpo, { status: 429 })); }) as any, buscar, { imagen: null, texto: "a", nota: "" }); } catch (e) { return { v, e: e as ErrorIA }; } return { v, e: null as any }; };
  let x = await cae(dia); ok("diario: no insiste, código y espera", x.v === 1 && x.e.codigo === "limite_dia" && x.e.espera === 1129 && x.e.message.includes("diario"));
  x = await cae(min); ok("por minuto: insiste 2 veces y avisa", x.v === 3 && x.e.codigo === "ocupada" && x.e.espera === 5 && x.e.message.includes("minuto"));
  ok("el tope propio se renueva a la medianoche de Madrid", hastaMedianoche(new Date("2026-12-29T18:40:00Z")) === 4 * 3600 + 20 * 60 && hastaMedianoche(new Date("2026-12-29T23:00:00Z")) === 86400);
  const T = (codigo: string, s: number) => textoLimite({ codigo, hasta: 1e12 + s * 1000 }, 1e12);
  ok("textos de los tres límites", /por minuto.*Faltan 41 segundos\.$/.test(T("ocupada", 41)) && /diario.*19 minutos \(a las \d\d:\d\d\)/.test(T("limite_dia", 1129)) && /20 análisis.*4 h 20 min/.test(T("tope", 15600)), T("limite_dia", 1129));
}
{ // Fotos: respuestas reales del 30/12/2026
  const f = (a: string) => limpiarRespuesta(`{"r":"plato 26 cm","a":[${a}],"p":[]}`).alimentos[0];
  const pata = f('["Pata de pollo","plato",26,12,4,2,110,140,180,1,"unidad","cocido","media","Chicken, broilers or fryers, leg, meat only, cooked, roasted",209,26,0,11]');
  ok("foto: lee gramos, valores y rango", pata.gramos === 140 && pata.kcal_100 === 209 && pata.estado === "cocido" && pata.cantidad === 1 && pata.medida === "unidad" && pata.usda.startsWith("Chicken") && pata.rango?.join() === "95,220", pata.rango);
  const corta = f('["Pata de pollo","plato",27,12,6,3,110,140,180,1,"cocido","media","Chicken, broilers or fryers, leg, meat only, cooked, roasted",209,26,0,11]');
  ok("foto: si falta la medida no corre las calorías de lugar", corta.kcal_100 === 209 && corta.gras_100 === 11 && corta.estado === "cocido" && corta.medida === "porción");
  const sinConf = f('["Pan con mermelada","plato",26,18,1.5,2,45,55,70,1,"rebanada","","Pan, white, enriched, with marmalade",260,9,48,3.5]');
  ok("foto: si falta la confianza tampoco", sinConf.kcal_100 === 260 && sinConf.medida === "rebanada" && sinConf.estado === "" && sinConf.usda.startsWith("Pan"));
  const bandeja = limpiarRespuesta('{"r":"plato 26 cm","a":[["Avena","plato",26,40,3,3,120,140,160,1,"taza","cocido","media","Buckwheat, cooked",343,13,71,3.3],"Salchichas","plato",26,20,3,3,150,180,220,5,"unidades","cocido","media","Sausage, pork, cooked",293,15,12,25],"Pan","plato",26,30,4,3,90,110,140,1,"unidad","cocido","media","Bread, white, enriched",265,9,49,3.2],"Cheesecake","mesa",10,100,5,3,130,160,200,1,"porcion","","media","Cheesecake, baked",300,8,27,22]],"p":[["¿Con cuánto aceite se cocinó la milanesa?",["Sin aceite"],["1 cucharadita","aceite",5],["1 cucharada","aceite",14]]]}');
  ok("foto: corchetes comidos -> no se pierde ningún alimento", bandeja.alimentos.map((a) => a.nombre + a.gramos).join() === "Avena140,Salchichas180,Pan110,Cheesecake160" && bandeja.preguntas.length === 1, bandeja.alimentos.length);
  const pure = limpiarRespuesta('{"r":"plato 25 cm","a":[["Puré de papa","plato",25,10,1,1,15,25,40,1,"cucharada","cocido","media","Potato, puree, prepared without butter or milk",88,2.1,17.4,0.2]]},"p":[["¿Con cuánto aceite o manteca se cocinó el puré?",["Sin aceite"],["1 cucharadita","aceite",5]]]}');
  ok("foto: llave de más -> igual lee la comida y la pregunta", pure.alimentos[0].gramos === 25 && pure.preguntas.length === 1);
  ok("foto: si está segura no hay rango", f('["Banana","mesa",18,100,3,3,110,115,125,1,"unidad","crudo","alta","Bananas, raw",89,1.1,23,0.3]').rango === undefined);
  ok("foto: sin comida", limpiarRespuesta('{"r":"","a":[],"p":[]}').alimentos.length === 0);
  // dos lecturas
  const M = '{"r":"plato 26 cm","a":[["Pollo","plato",26,15,2,2,80,100,130,1,"unidad","cocido","media","",200,30,0,8.9]],"p":[]}', C = '{"a":[["Pollo",1,"unidad",180,"cocido","media","",200,30,0,8.9]],"p":[]}';
  const vistas: string[] = []; const ia = (falla = false) => ((_u: string, o: any) => { const i = JSON.parse(o.body).messages[0].content as string, mide = i.includes("perito"); vistas.push(mide ? "mide" : "común");
    if (falla && !mide) return Promise.resolve(new Response('{"error":{"message":"on tokens per day (TPD). Please try again in 18m48s."}}', { status: 429 }));
    return Promise.resolve(Response.json({ choices: [{ message: { content: mide ? M : C } }] })); }) as any;
  let r = await analizar({ groq: "k" }, ia(), buscar, { imagen: "data:image/jpeg;base64,AAAA", texto: "", nota: "" });
  ok("foto: promedia las dos lecturas (100×1,2 y 180 -> 150)", vistas.join() === "mide,común" && r.alimentos.length === 1 && r.alimentos[0].gramos === 150, [vistas, r.alimentos[0].gramos]);
  ok("foto: el rango se mueve con el promedio", r.alimentos[0].rango?.join() === "105,240", r.alimentos[0].rango);
  r = await analizar({ groq: "k" }, ia(true), buscar, { imagen: "data:image/jpeg;base64,AAAA", texto: "", nota: "" });
  ok("foto: si la segunda lectura no tiene cupo, sirve la primera", r.alimentos[0].gramos === 120);
  vistas.length = 0; await analizar({ groq: "k" }, ia(), buscar, { imagen: null, texto: "pollo", nota: "" }); ok("texto: una sola lectura, con las instrucciones de siempre", vistas.join() === "común");
}
{ // Aprender de las correcciones
  const P = (d: number[], nombre = "arroz blanco cocido", usda_id: number | null = 1) => [{ nombre, usda_id, d }], a = { nombre: "Arroz blanco", usda_id: 1 }, ln = Math.log;
  ok("sin correcciones no ajusta", factorPara(a, []) === 1);
  ok("ajusta de a poco: 1 corrección +50% -> +20%", Math.abs(factorPara(a, P([ln(1.5)])) - 1.2) < .01, factorPara(a, P([ln(1.5)])));
  ok("con más correcciones parejas ajusta más", factorPara(a, P([ln(1.5), ln(1.4), ln(1.5), ln(1.6)])) > 1.3);
  ok("si acertó la mayoría, no toca", factorPara(a, P([0, 0, 0, ln(1.5)])) === 1);
  ok("si erra para los dos lados, no toca", factorPara(a, P([ln(1.5), ln(.6), ln(1.4)])) === 1);
  ok("nunca más del doble ni menos de la mitad", factorPara(a, P(Array(12).fill(ln(9)))) === 2 && factorPara(a, P(Array(12).fill(ln(.05)))) === .5);
  ok("otro alimento no se contagia", factorPara({ nombre: "Pechuga de pollo", usda_id: 2 }, P([ln(1.5), ln(1.5)])) === 1);
  ok("mismo alimento con otro nombre: por USDA", factorPara({ nombre: "Pollo grillado", usda_id: 7 }, P([ln(.7), ln(.7)], "pechuga a la plancha", 7)) < .85);
}
Deno.exit(mal ? 1 : 0);
