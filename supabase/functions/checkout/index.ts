// Cria o pedido e a página de pagamento do Mercado Pago (Pix e cartão).
import { admin, cors, json, PRECOS, ORDEM, SITE, usuarioDo } from "../_shared/comum.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método inválido" }, 405);
  let corpo: { email?: string; pacote?: string; metodo?: string };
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

  const fnUrl0 = `${Deno.env.get("SUPABASE_URL")}/functions/v1/mp-webhook`;
  if (corpo.metodo === "pix") {
    // Pix direto: o QR Code aparece no nosso site.
    const r = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}`, "Content-Type": "application/json", "X-Idempotency-Key": pedido.id },
      body: JSON.stringify({
        transaction_amount: valor,
        description: `Palco Karaokê - Pacote ${pacote[0].toUpperCase() + pacote.slice(1)}`,
        payment_method_id: "pix",
        payer: { email },
        external_reference: pedido.id,
        notification_url: fnUrl0,
        date_of_expiration: new Date(Date.now() + 60 * 60 * 1000).toISOString().replace("Z", "-00:00"),
      }),
    });
    const pg = await r.json();
    const td = pg?.point_of_interaction?.transaction_data;
    if (!r.ok || !td?.qr_code) {
      console.error("MP pix", r.status, JSON.stringify(pg));
      return json({ erro: "Pix indisponível no momento. Tente pagar com cartão.", detalhe: pg?.message ?? null }, 502);
    }
    return json({ pix: { qr: td.qr_code, img: td.qr_code_base64, link: td.ticket_url }, pedido: pedido.id, token });
  }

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
