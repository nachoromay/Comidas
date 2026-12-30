// Función "analizar": exige sesión iniciada, permite 20 análisis por día y guarda las claves solo como secretos.
import { analizar, ErrorIA, hastaMedianoche, TOPE_DIARIO, validarEntrada } from "./logica.ts";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info", "access-control-allow-methods": "POST, OPTIONS" };
const responder = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, "content-type": "application/json" } });
const fallo = (estado: number, codigo: string, mensaje: string, extra = {}) => responder(estado, { error: codigo, mensaje, ...extra });

const URL_BD = Deno.env.get("SUPABASE_URL")!;
function claveDe(nueva: string, vieja: string): string {
  try { const v = JSON.parse(Deno.env.get(nueva) ?? "{}"); const k = v.default ?? Object.values(v)[0]; if (k) return k as string; } catch { /* sigue con la vieja */ }
  return Deno.env.get(vieja) ?? "";
}
const PUBLICA = claveDe("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
const SERVIDOR = claveDe("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");

async function rpc(nombre: string, args: unknown) {
  const h: Record<string, string> = { apikey: SERVIDOR, "content-type": "application/json" };
  if (SERVIDOR.startsWith("eyJ")) h.authorization = `Bearer ${SERVIDOR}`;
  const r = await fetch(`${URL_BD}/rest/v1/rpc/${nombre}`, { method: "POST", headers: h, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${nombre}: ${r.status} ${(await r.text()).slice(0, 300)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function usuario(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization") ?? "";
  if (!/^Bearer eyJ/.test(auth)) return null;
  const r = await fetch(`${URL_BD}/auth/v1/user`, { headers: { authorization: auth, apikey: PUBLICA } });
  if (!r.ok) { await r.body?.cancel(); return null; }
  const u = await r.json();
  return u?.id && u.role === "authenticated" && !u.is_anonymous ? u.id : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return fallo(405, "metodo", "Método no permitido.");
  let user: string | null = null, descontado = false;
  try {
    user = await usuario(req);
    if (!user) return fallo(401, "sesion", "Iniciá sesión para analizar.");
    if (Number(req.headers.get("content-length") ?? 0) > 2_500_000) return fallo(413, "tamano", "La foto es demasiado grande.");
    const entrada = validarEntrada(await req.json().catch(() => null));
    if (typeof entrada === "string") return fallo(400, "pedido", entrada);

    const claves = { claude: Deno.env.get("ANTHROPIC_API_KEY") || undefined, groq: Deno.env.get("GROQ_API_KEY") || undefined };
    if (!claves.claude && !claves.groq) return fallo(503, "sin_clave", "Todavía no hay una clave de IA cargada en Supabase.");

    const quedan = await rpc("usar_analisis", { p_user: user, p_tope: TOPE_DIARIO });
    if (quedan < 0) return fallo(429, "tope", `Ya usaste los ${TOPE_DIARIO} análisis de hoy. Podés cargar la comida a mano.`, { espera: hastaMedianoche() });
    descontado = true;
    // Si no se puede leer lo aprendido, se analiza igual, sin ajuste.
    const pistas = entrada.imagen && !entrada.receta ? await rpc("pistas", { p_user: user }).catch((e) => { console.error(e); return []; }) : [];
    const r = await analizar(claves, fetch, (q) => rpc("buscar_usda", { p_consulta: q }), entrada, pistas);
    return responder(200, { ...r, quedan });
  } catch (e) {
    // Si la IA falló, ese intento no te descuenta del día.
    if (descontado && user) await rpc("devolver_analisis", { p_user: user }).catch((x) => console.error(x));
    if (e instanceof ErrorIA) return fallo(e.espera ? 429 : 502, e.codigo, e.message, e.espera ? { espera: e.espera } : {});
    console.error(e);
    return fallo(500, "interno", "Falló el análisis. Probá de nuevo.");
  }
});
