import { analizar, conValores, elegirUsda, limpiarItem, limpiarRespuesta, validarEntrada, ErrorIA } from "../supabase/functions/analizar/logica.ts";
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
const A = (usda: string, o = {}) => ({ nombre: "Arroz blanco cocido", cantidad: 1, medida: "taza", gramos: 160, estado: "cocido", confianza: "media", usda, kcal_100: 130, prot_100: 2.7, carb_100: 28, gras_100: .3, ...o });
const buena = JSON.stringify({ alimentos: [A("Rice, white, long-grain, regular, cooked"), A("", { nombre: "Salsa rara" })], preguntas: [1, 2, 3].map((n) => ({ texto: "¿Aceite? " + n, opciones: [{ texto: "Nada", alimento: null }, { texto: "1 cucharada", alimento: { nombre: "Aceite de oliva", cantidad: 1, medida: "cucharada", gramos: 14, estado: "", confianza: "media", usda: "Oil, olive", kcal_100: 884, prot_100: 0, carb_100: 0, gras_100: 100 } }] })) });
const buscar = () => Promise.resolve(base as any);
const pide = (resps: (string | number)[], ver?: (u: string, b: any, h: any) => void) => { let i = 0; return ((u: string, o: any) => { ver?.(u, JSON.parse(o.body), o.headers); const r = resps[i++]; if (typeof r === "number") return Promise.resolve(new Response("{}", { status: r })); return Promise.resolve(Response.json(u.includes("groq") ? { choices: [{ message: { content: r } }] } : { content: [{ type: "thinking", thinking: "" }, { type: "text", text: r }] })); }) as any; };
let r = await analizar({ groq: "k" }, pide([buena], (u, b) => ok("Groq: modelo y JSON", u.includes("groq") && b.model === "qwen/qwen3.8-27b" && b.response_format.type === "json_object")), buscar, { imagen: "/9j/AA", texto: "", nota: "" });
ok("usda y estimado marcados", r.alimentos[0].fuente === "usda" && r.alimentos[0].kcal_100 === 130 && r.alimentos[1].fuente === "estimado");
ok("máximo 2 preguntas y opción con aceite USDA", r.preguntas.length === 2 && r.preguntas[0].opciones[1].alimento.usda_id === 8 && r.preguntas[0].opciones[0].alimento === null);
r = await analizar({ claude: "k", groq: "k" }, pide([buena], (u, b, h) => ok("Con clave de Claude usa claude-sonnet-5-6", u.includes("anthropic") && b.model === "claude-sonnet-5-6" && h["x-api-key"] === "k")), buscar, { imagen: null, texto: "arroz", nota: "" });
r = await analizar({ groq: "k" }, pide(["perdón, no sé", buena]), buscar, { imagen: null, texto: "arroz", nota: "" }); ok("reintenta una vez si no es JSON", r.alimentos.length === 2);
for (const [resps, cod] of [[["x", "y"], "respuesta"], [[429], "ocupada"], [[401], "clave"]] as any) { let c = ""; try { await analizar({ groq: "k" }, pide(resps), buscar, { imagen: null, texto: "a", nota: "" }); } catch (e) { c = (e as ErrorIA).codigo; } ok("error " + cod, c === cod); }
ok("sin comida -> lista vacía", limpiarRespuesta('{"alimentos":[],"preguntas":[]}').alimentos.length === 0);
Deno.exit(mal ? 1 : 0);
