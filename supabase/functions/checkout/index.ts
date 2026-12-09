// Cria o pedido e a página de pagamento do Mercado Pago (Pix e cartão).
import { admin, cors, json, PRECOS, ORDEM, SITE, usuarioDo } from "../_shared/comum.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método inválido" }, 405);
  let corpo: { email?: string; pacote?: string };
  try { corpo = await req.json(); } catch { return json({ erro: "Dados inválidos" }, 400); }
  const pacote = String(corpo.pacote ?? "");
  if (!PRECOS[pacote]) return json({ erro: "Pacote inválido" }, 400);

  const db = admin();
  const user = await usuarioDo(req);
  let email = String(corpo.email ?? "").trim().toLowerCase();
  let valor = PRECOS[pacote];
  if (user) {
    email = user.email!.toLowerCase();
    const { data: lic } = await db.from("licencas").select("pacote").eq("user_id", user.id).maybeSingle();
    if (lic) {
      if (ORDEM.indexOf(lic.pacote) >= ORDEM.indexOf(pacote)) return json({ erro: "Você já tem esse pacote ou um melhor." }, 400);
      valor = PRECOS[pacote] - PRECOS[lic.pacote]; // upgrade paga só a diferença
    }
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return json({ erro: "E-mail inválido" }, 400);

  const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
  const { data: pedido, error } = await db.from("pedidos")
    .insert({ email, pacote, valor, user_id: user?.id ?? null, token_ativacao: token })
    .select("id").single();
  if (error) return json({ erro: "Não foi possível criar o pedido" }, 500);

  const volta = (s: string) => `${SITE}?pedido=${pedido.id}&t=${token}&r=${s}`;
  const fnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/mp-webhook`;
  const mp = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}`, "Content-Type": "application/json", "X-Idempotency-Key": pedido.id },
    body: JSON.stringify({
      items: [{ id: pacote, title: `Palco Karaokê - Pacote ${pacote[0].toUpperCase() + pacote.slice(1)}`, quantity: 1, unit_price: valor, currency_id: "BRL" }],
      payer: { email },
      external_reference: pedido.id,
      notification_url: fnUrl,
      back_urls: { success: volta("ok"), pending: volta("pendente"), failure: volta("falhou") },
      auto_return: "approved",
      statement_descriptor: "PALCOKARAOKE",
    }),
  });
  const pref = await mp.json();
  if (!mp.ok || !pref.init_point) { console.error("MP", mp.status, pref); return json({ erro: "Pagamento indisponível no momento" }, 502); }
  return json({ url: pref.init_point, pedido: pedido.id, token });
});
