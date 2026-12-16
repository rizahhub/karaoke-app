import { createClient } from "npm:@supabase/supabase-js@2.119.2";

export const PRECOS_CHEIOS: Record<string, number> = { prata: 37, ouro: 57, diamante: 77 };
// Promoção de fim de ano: Microfone Desodorante por R$ 23 até 31/12/2026 (horário de Brasília). Depois volta sozinho ao preço cheio.
export const PROMO_FIM = Date.parse("2027-01-01T03:00:00Z");
export const PRECOS: Record<string, number> = Date.now() < PROMO_FIM ? { ...PRECOS_CHEIOS, prata: 23 } : PRECOS_CHEIOS;
export const NOMES: Record<string, string> = { prata: "Microfone Desodorante", ouro: "Microfone de Fio", diamante: "Microfone sem Fio", auditorio: "Microfone de Auditório" };
export const MENSAL = 79; // Microfone de Auditório, por mês
export const EXTRA10 = 5; // +10 celulares no dueto do mês
export const mesSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
export const ORDEM = ["prata", "ouro", "diamante"];
export const SITE = Deno.env.get("SITE_URL") ?? "https://palcokaraoke.com.br/";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (dados: unknown, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const admin = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

/** Usuário dono do token enviado pelo site, ou null. */
export async function usuarioDo(req: Request) {
  const t = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!t) return null;
  const { data, error } = await admin().auth.getUser(t);
  return error ? null : data.user;
}

/** Dá a licença ao usuário, sem nunca rebaixar o pacote. */
export async function concedeLicenca(db: ReturnType<typeof admin>, userId: string, pacote: string, pedidoId?: string) {
  if (pacote === "extra10") {
    const { error } = await db.from("dueto_extras").upsert({ user_id: userId, mes: mesSP(), qtd: 10, pedido_id: pedidoId }, { onConflict: "pedido_id", ignoreDuplicates: true });
    if (error) throw error;
    return;
  }
  const { data: atual } = await db.from("licencas").select("pacote").eq("user_id", userId).maybeSingle();
  if (atual && ORDEM.indexOf(atual.pacote) >= ORDEM.indexOf(pacote)) return;
  const { error } = await db.from("licencas").upsert({ user_id: userId, pacote, atualizado_em: new Date().toISOString() });
  if (error) throw error;
}

/** Consulta a assinatura no Mercado Pago e, se estiver em dia, libera o mês para a conta. */
export async function conferirAssinatura(db: ReturnType<typeof admin>, id: string) {
  const r = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}` },
  });
  if (!r.ok) { console.error("MP preapproval", r.status, await r.text()); return null; }
  const a = await r.json();
  const { data: pedido } = await db.from("pedidos").select("*").eq("mp_assinatura", id).maybeSingle();
  if (!pedido) return null;
  let userId = pedido.user_id;
  if (!userId) { const { data } = await db.rpc("usuario_por_email", { p_email: pedido.email }); userId = data ?? null; }
  const emDia = a.status === "authorized" && Number(a.auto_recurring?.transaction_amount) + 0.001 >= MENSAL && a.auto_recurring?.currency_id === "BRL";
  if (!emDia) {
    if (pedido.status === "pendente" && (a.status === "cancelled")) await db.from("pedidos").update({ status: "recusado" }).eq("id", pedido.id);
    return { status: a.status, ate: null, userId };
  }
  // Vale até a próxima cobrança, com 3 dias de folga para o cartão passar.
  const prox = a.next_payment_date ? new Date(a.next_payment_date).getTime() : Date.now() + 30 * 864e5;
  const ate = new Date(Math.max(prox, Date.now()) + 3 * 864e5).toISOString();
  if (pedido.status === "pendente" || pedido.status === "recusado") {
    await db.from("pedidos").update({ status: "pago", pago_em: new Date().toISOString() }).eq("id", pedido.id);
  }
  if (userId) {
    const { error } = await db.from("licencas").upsert({ user_id: userId, mensal_ate: ate, mp_assinatura: id, atualizado_em: new Date().toISOString() });
    if (error) console.error("licenca mensal", error.message);
    await db.from("pedidos").update({ status: "ativado", user_id: userId }).eq("id", pedido.id).in("status", ["pago", "ativado"]);
  }
  return { status: a.status, ate, userId };
}
