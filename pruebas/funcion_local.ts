// Corre la función real; solo se simula la respuesta de la IA (no hay clave en las pruebas).
const real = globalThis.fetch;
let cortito = 0;
globalThis.fetch = ((u: any, o: any) => {
  if (!String(u).includes("api.groq.com")) return real(u, o);
  const m = JSON.parse(o.body).messages[1].content, texto = m[0].text as string;
  let r: any = { a: [["Arroz blanco cocido", 1.5, "taza", 240, "cocido", "media", "Rice, white, long-grain, regular, cooked", 130, 2.7, 28, .3], ["Pechuga de pollo a la plancha", 1, "filete", 180, "cocido", "alta", "Chicken, broilers or fryers, breast, meat only, cooked, roasted", 165, 31, 0, 3.6], ["Salsa criolla", 2, "cucharada", 40, "", "baja", "Relish, onion and tomato", 55, .8, 5, 3.5]],
    p: [["¿El pollo se cocinó con aceite?", ["Sin aceite"], ["1 cucharadita", "aceite", 5], ["1 cucharada", "aceite", 14]]] };
  // Con foto, la IA devuelve también lo que midió: dónde está, diámetro, cuánto tapa, alto, tamaño y mínimo/probable/máximo.
  if (m.length > 1) r = { r: "plato 26 cm, tenedor 19", a: [["Arroz blanco cocido", "plato", 26, 45, 2, 3, 200, 240, 300, 1.5, "taza", "cocido", "media", "Rice, white, long-grain, regular, cooked", 130, 2.7, 28, .3], ["Pechuga de pollo a la plancha", "plato", 26, 22, 2, 3, 150, 180, 230, 1, "filete", "cocido", "media", "Chicken, broilers or fryers, breast, meat only, cooked, roasted", 165, 31, 0, 3.6], ["Salsa criolla", "plato", 26, 8, 1, 2, 38, 40, 42, 2, "cucharada", "", "alta", "Relish, onion and tomato", 55, .8, 5, 3.5]], p: r.p };
  if (/banana/i.test(texto)) r = { a: [["Banana", 1, "unidad mediana", 118, "crudo", "alta", "Bananas, raw", 89, 1.1, 22.8, .3]], p: [] };
  if (/receta/i.test(texto)) r = { a: [["Fideos secos", 1, "paquete", 500, "crudo", "alta", "Pasta, dry, enriched", 371, 13, 75, 1.5], ["Crema de leche", 1, "pote", 200, "", "alta", "Cream, heavy", 336, 2, 3.8, 35.6], ["Pechuga de pollo", 2, "unidad", 400, "crudo", "media", "Chicken, breast, raw", 120, 22.5, 0, 2.6]], p: [] };
  if (/nada/i.test(texto)) r = { a: [], p: [] };
  // Mensajes reales de Groq (29/12/2026): límite por minuto y límite diario.
  const lim = (cual: string, falta: string) => Promise.resolve(Response.json({ error: { message: `Rate limit reached for model \`qwen/qwen3.8-27b\` in organization \`org_x\` service tier \`on_demand\` on ${cual}. Please try again in ${falta}. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing` } }, { status: 429 }));
  if (/falla/i.test(texto)) return lim("input tokens per minute (ITPM): Limit 7000, Used 4481, Requested 2986", "50.2s");
  if (/diario/i.test(texto)) return lim("tokens per day (TPD): Limit 200000, Used 199379, Requested 3233", "18m48.384s");
  if (/cortito/i.test(texto) && !cortito++) return lim("tokens per day (TPD): Limit 200000, Used 199379, Requested 3233", "47s");
  return new Promise((ok) => setTimeout(() => ok(Response.json({ choices: [{ message: { content: JSON.stringify(r) } }] })), 300));
}) as any;
await import("../supabase/functions/analizar/index.ts");
