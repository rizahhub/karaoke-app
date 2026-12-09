// Busca karaokês no YouTube para quem tem licença. Guarda resultados por 7 dias para economizar a cota.
import { admin, cors, json, usuarioDo } from "../_shared/comum.ts";

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const user = await usuarioDo(req);
  if (!user) return json({ erro: "Entre na sua conta para buscar." }, 401);
  const db = admin();
  const { data: lic } = await db.from("licencas").select("pacote, mensal_ate").eq("user_id", user.id).maybeSingle();
  if (!lic || (!lic.pacote && !(lic.mensal_ate && new Date(lic.mensal_ate) > new Date()))) return json({ erro: "Sua conta não tem um pacote ativo." }, 403);
  let c: { q?: string };
  try { c = await req.json(); } catch { return json({ erro: "Dados inválidos" }, 400); }
  const q = String(c.q ?? "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 100);
  if (q.length < 2) return json({ itens: [] });

  const { data: cache } = await db.from("busca_cache").select("resultado, criado_em").eq("q", q).maybeSingle();
  if (cache && Date.now() - new Date(cache.criado_em).getTime() < 7 * 864e5) return json({ itens: cache.resultado });

  const chave = Deno.env.get("YT_API_KEY");
  if (!chave) return json({ semChave: true });
  const u = new URL("https://www.googleapis.com/youtube/v3/search");
  Object.entries({ part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "12", regionCode: "BR", relevanceLanguage: "pt", q: q + " karaoke", key: chave })
    .forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u);
  const j = await r.json();
  if (!r.ok) { console.error("YT", r.status, j?.error?.message); return json({ erro: "A busca está indisponível agora. Cole o link do vídeo." }, 502); }
  const itens = (j.items ?? []).map((i: any) => ({ id: i.id.videoId, titulo: decode(i.snippet.title), canal: decode(i.snippet.channelTitle) }));
  await db.from("busca_cache").upsert({ q, resultado: itens, criado_em: new Date().toISOString() });
  return json({ itens });
});
