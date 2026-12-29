// Corre la función real; solo se simula la respuesta de la IA (no hay clave en las pruebas).
const real = globalThis.fetch;
globalThis.fetch = ((u: any, o: any) => {
  if (!String(u).includes("api.groq.com")) return real(u, o);
  const m = JSON.parse(o.body).messages[1].content, texto = m[0].text as string;
  let r: any = { a: [["Arroz blanco cocido", 1.5, "taza", 240, "cocido", "media", "Rice, white, long-grain, regular, cooked", 130, 2.7, 28, .3], ["Pechuga de pollo a la plancha", 1, "filete", 180, "cocido", "alta", "Chicken, broilers or fryers, breast, meat only, cooked, roasted", 165, 31, 0, 3.6], ["Salsa criolla", 2, "cucharada", 40, "", "baja", "Relish, onion and tomato", 55, .8, 5, 3.5]],
    p: [["¿El pollo se cocinó con aceite?", ["Sin aceite"], ["1 cucharadita", "aceite", 5], ["1 cucharada", "aceite", 14]]] };
  if (/banana/i.test(texto)) r = { a: [["Banana", 1, "unidad mediana", 118, "crudo", "alta", "Bananas, raw", 89, 1.1, 22.8, .3]], p: [] };
  if (/receta/i.test(texto)) r = { a: [["Fideos secos", 1, "paquete", 500, "crudo", "alta", "Pasta, dry, enriched", 371, 13, 75, 1.5], ["Crema de leche", 1, "pote", 200, "", "alta", "Cream, heavy", 336, 2, 3.8, 35.6], ["Pechuga de pollo", 2, "unidad", 400, "crudo", "media", "Chicken, breast, raw", 120, 22.5, 0, 2.6]], p: [] };
  if (/nada/i.test(texto)) r = { a: [], p: [] };
  if (/falla/i.test(texto)) return Promise.resolve(new Response("{}", { status: 429 }));
  return new Promise((ok) => setTimeout(() => ok(Response.json({ choices: [{ message: { content: JSON.stringify(r) } }] })), 300));
}) as any;
await import("../supabase/functions/analizar/index.ts");
