// Banco de pruebas de la IA con platos pesados (función "ensayo" de Supabase).
// APAGADO en Supabase desde el 29/12/2026: usa la misma clave de Groq que la app y le gastaba el cupo del día.
// Para volver a usarlo hay que decidirlo a mano: poner el hash del código privado y una fecha de vencimiento corta.
const HASH = "", VENCE = 0;
Deno.serve(async (req) => {
  const b = await req.json().catch(() => ({}));
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(b.t ?? ""))))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (!HASH || h !== HASH || Date.now() > VENCE) return Response.json({ estado: 0, error: "apagado" }, { status: 410 });
  const clave = Deno.env.get("GROQ_API_KEY") ?? "";
  const user: unknown[] = [{ type: "text", text: b.mensaje }]; let kb = 0;
  if (b.url) {
    const u0 = new URL(b.url); if (!["huggingface.co", "www.kaggle.com"].includes(u0.hostname)) return Response.json({ estado: 0, error: "sitio" });
    const f = await fetch(b.url, { headers: { "user-agent": "ComidasApp/1.0 (https://github.com/nachoromay/Comidas)" } });
    if (!f.ok) return Response.json({ estado: 0, error: "foto " + f.status });
    const u = new Uint8Array(await f.arrayBuffer()); kb = Math.round(u.length / 1024); let s = "";
    for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
    user.push({ type: "image_url", image_url: { url: "data:image/jpeg;base64," + btoa(s) } });
  }
  const t0 = Date.now();
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", signal: AbortSignal.timeout(60000), headers: { "content-type": "application/json", authorization: `Bearer ${clave}` },
    body: JSON.stringify({ model: "qwen/qwen3.8-27b", temperature: b.temp ?? 0.2, max_completion_tokens: 950, reasoning_effort: b.razonar ?? "none", ...(b.razonar ? { reasoning_format: "hidden" } : {}), messages: [{ role: "system", content: b.instrucciones }, { role: "user", content: user }] }) });
  const j = await r.json().catch(() => ({}));
  return Response.json({ estado: r.status, ms: Date.now() - t0, kb, e: j.usage?.prompt_tokens, s: j.usage?.completion_tokens, fin: j.choices?.[0]?.finish_reason, texto: j.choices?.[0]?.message?.content, error: j.error?.message, quedan: r.headers.get("x-ratelimit-remaining-requests") });
});
