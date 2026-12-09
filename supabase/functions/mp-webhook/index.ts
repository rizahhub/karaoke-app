// Recebe o aviso do Mercado Pago, confere o pagamento e libera o pacote.
import { admin, concedeLicenca, conferirAssinatura } from "../_shared/comum.ts";

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function assinaturaOk(req: Request, dataId: string) {
  const segredo = Deno.env.get("MP_WEBHOOK_SECRET");
  if (!segredo) return true; // sem segredo configurado, confiamos só na consulta abaixo à API do Mercado Pago
  const sig = req.headers.get("x-signature") ?? "";
  const partes = Object.fromEntries(sig.split(",").map((p) => p.trim().split("=", 2)));
  if (!partes.ts || !partes.v1) return false;
  const reqId = req.headers.get("x-request-id");
  let manifesto = "";
  if (dataId) manifesto += `id:${dataId.toLowerCase()};`;
  if (reqId) manifesto += `request-id:${reqId};`;
  manifesto += `ts:${partes.ts};`;
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const calc = hex(await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(manifesto)));
  if (calc.length !== partes.v1.length) return false;
  let d = 0; for (let i = 0; i < calc.length; i++) d |= calc.charCodeAt(i) ^ partes.v1.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  let corpo: Record<string, any> = {};
  try { corpo = await req.json(); } catch { /* alguns avisos vêm só na URL */ }
  const tipo = corpo.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const dataId = String(corpo?.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (!dataId || !["payment", "subscription_preapproval", "subscription_authorized_payment"].includes(tipo)) return new Response("ignorado", { status: 200 });
  if (!(await assinaturaOk(req, dataId))) return new Response("assinatura inválida", { status: 401 });
  if (tipo === "subscription_preapproval") { await conferirAssinatura(admin(), dataId); return new Response("ok"); }
  if (tipo === "subscription_authorized_payment") {
    const r = await fetch(`https://api.mercadopago.com/authorized_payments/${encodeURIComponent(dataId)}`, { headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}` } });
    const ap = r.ok ? await r.json() : null;
    if (ap?.preapproval_id) await conferirAssinatura(admin(), String(ap.preapproval_id));
    return new Response("ok");
  }

  // Nunca confiamos no aviso: buscamos o pagamento direto no Mercado Pago.
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, {
    headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}` },
  });
  if (!r.ok) return new Response("pagamento não encontrado", { status: 200 });
  const pg = await r.json();
  const db = admin();
  const { data: pedido } = await db.from("pedidos").select("*").eq("id", pg.external_reference).maybeSingle();
  if (!pedido) return new Response("pedido desconhecido", { status: 200 });

  if (pg.status === "rejected" || pg.status === "cancelled") {
    if (pedido.status === "pendente") await db.from("pedidos").update({ status: "recusado" }).eq("id", pedido.id);
    return new Response("ok");
  }
  if (pg.status !== "approved") return new Response("ok");
  if (Number(pg.transaction_amount) + 0.001 < Number(pedido.valor) || pg.currency_id !== "BRL") {
    console.error("valor divergente", pedido.id, pg.transaction_amount);
    return new Response("valor divergente", { status: 200 });
  }
  if (pedido.status === "pendente" || pedido.status === "recusado") {
    await db.from("pedidos").update({ status: "pago", mp_payment_id: String(pg.id), pago_em: new Date().toISOString() }).eq("id", pedido.id);
  }
  // Quem já tem conta (upgrade ou recompra) recebe o pacote na hora.
  let userId = pedido.user_id;
  if (!userId) {
    const { data } = await db.rpc("usuario_por_email", { p_email: pedido.email });
    userId = data ?? null;
  }
  if (userId) {
    await concedeLicenca(db, userId, pedido.pacote, pedido.id);
    await db.from("pedidos").update({ status: "ativado", user_id: userId }).eq("id", pedido.id);
  }
  return new Response("ok");
});
