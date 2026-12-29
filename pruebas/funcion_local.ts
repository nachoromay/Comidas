// Corre la función real; solo se simula la respuesta de la IA (no hay clave en las pruebas).
const real = globalThis.fetch;
const al = (nombre: string, cantidad: number, medida: string, gramos: number, estado: string, usda: string, k: number, p: number, c: number, g: number, confianza = "media") => ({ nombre, cantidad, medida, gramos, estado, usda, confianza, kcal_100: k, prot_100: p, carb_100: c, gras_100: g });
globalThis.fetch = ((u: any, o: any) => {
  if (!String(u).includes("api.groq.com")) return real(u, o);
  const m = JSON.parse(o.body).messages[1].content, texto = m[0].text as string;
  let r: any = { alimentos: [al("Arroz blanco cocido", 1.5, "taza", 240, "cocido", "Rice, white, long-grain, regular, cooked", 130, 2.7, 28, .3), al("Pechuga de pollo a la plancha", 1, "filete", 180, "cocido", "Chicken, broilers or fryers, breast, meat only, cooked, roasted", 165, 31, 0, 3.6, "alta"), al("Salsa criolla", 2, "cucharada", 40, "", "Relish, onion and tomato", 55, .8, 5, 3.5, "baja")],
    preguntas: [{ texto: "¿El pollo se cocinó con aceite?", opciones: [{ texto: "Sin aceite", alimento: null }, { texto: "1 cucharadita", alimento: al("Aceite de oliva", 1, "cucharadita", 5, "", "Oil, olive", 884, 0, 0, 100) }, { texto: "1 cucharada", alimento: al("Aceite de oliva", 1, "cucharada", 14, "", "Oil, olive", 884, 0, 0, 100) }] }] };
  if (/banana/i.test(texto)) r = { alimentos: [al("Banana", 1, "unidad mediana", 118, "crudo", "Bananas, raw", 89, 1.1, 22.8, .3, "alta")], preguntas: [] };
  if (/nada/i.test(texto)) r = { alimentos: [], preguntas: [] };
  if (/falla/i.test(texto)) return Promise.resolve(new Response("{}", { status: 429 }));
  return new Promise((ok) => setTimeout(() => ok(Response.json({ choices: [{ message: { content: JSON.stringify(r) } }] })), 300));
}) as any;
await import("../supabase/functions/analizar/index.ts");
