// Sugestões enquanto a pessoa digita (autocompletar do YouTube). Não gasta a cota da busca.
import { cors, json } from "../_shared/comum.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let c: { q?: string };
  try { c = await req.json(); } catch { return json({ itens: [] }); }
  const q = String(c.q ?? "").trim().slice(0, 80);
  if (q.length < 2) return json({ itens: [] });
  try {
    const u = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=pt-BR&gl=br&q=${encodeURIComponent(q)}`;
    const r = await fetch(u, { signal: AbortSignal.timeout(3000) });
    const tipo = r.headers.get("content-type") ?? "";
    const cs = /charset=([\w-]+)/i.exec(tipo)?.[1] ?? "utf-8";
    const texto = new TextDecoder(cs).decode(await r.arrayBuffer());
    const j = JSON.parse(texto);
    const itens = (Array.isArray(j?.[1]) ? j[1] : []).map((x: unknown) => String(x)).filter((x: string) => x.length < 100).slice(0, 8);
    return json({ itens });
  } catch (e) {
    console.error("sugerir", String(e));
    return json({ itens: [] });
  }
});
