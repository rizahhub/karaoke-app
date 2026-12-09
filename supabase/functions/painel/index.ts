// Painel da dona do Palco Karaokê: lista vendas e faz devoluções (dinheiro + acesso).
import { admin, cors, json, ORDEM, usuarioDo } from "../_shared/comum.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const user = await usuarioDo(req);
  if (!user) return json({ erro: "Entre na sua conta." }, 401);
  const db = admin();
  const { data: adm } = await db.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!adm) return json({ erro: "Acesso negado." }, 403);

  let c: { acao?: string; pedido?: string };
  try { c = await req.json(); } catch { return json({ erro: "Dados inválidos" }, 400); }

  if (c.acao === "listar") {
    const { data, error } = await db.from("pedidos")
      .select("id, email, pacote, valor, status, criado_em, pago_em, mp_payment_id")
      .in("status", ["pago", "ativado", "devolvido"])
      .order("pago_em", { ascending: false, nullsFirst: false })
      .limit(500);
    if (error) return json({ erro: "Falha ao ler as vendas." }, 500);
    return json({ vendas: data });
  }

  if (c.acao === "devolver") {
    if (!c.pedido || !/^[0-9a-f-]{36}$/i.test(c.pedido)) return json({ erro: "Pedido inválido" }, 400);
    const { data: p } = await db.from("pedidos").select("*").eq("id", c.pedido).maybeSingle();
    if (!p || !["pago", "ativado"].includes(p.status)) return json({ erro: "Essa venda não pode ser devolvida." }, 400);
    if (p.pacote === "auditorio") {
      // Assinatura: cancela as próximas cobranças e corta o acesso mensal na hora.
      const r = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(p.mp_assinatura)}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (!r.ok) { const rj = await r.json().catch(() => ({})); console.error("MP cancel", r.status, JSON.stringify(rj)); return json({ erro: "O Mercado Pago não aceitou o cancelamento: " + (rj?.message ?? r.status) }, 502); }
      await db.from("pedidos").update({ status: "devolvido" }).eq("id", p.id);
      if (p.user_id) {
        const { data: lic } = await db.from("licencas").select("pacote").eq("user_id", p.user_id).maybeSingle();
        if (lic?.pacote) await db.from("licencas").update({ mensal_ate: null, mp_assinatura: null }).eq("user_id", p.user_id);
        else await db.from("licencas").delete().eq("user_id", p.user_id);
      }
      return json({ ok: true, assinatura: true });
    }
    if (!p.mp_payment_id) return json({ erro: "Venda sem pagamento registrado." }, 400);

    // 1) Devolve o dinheiro pelo Mercado Pago (valor total).
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(p.mp_payment_id)}/refunds`, {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}`, "Content-Type": "application/json", "X-Idempotency-Key": "refund-" + p.id },
      body: "{}",
    });
    const rj = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("MP refund", r.status, JSON.stringify(rj));
      return json({ erro: "O Mercado Pago não aceitou a devolução: " + (rj?.message ?? r.status) }, 502);
    }
    await db.from("pedidos").update({ status: "devolvido" }).eq("id", p.id);

    // 2) Ajusta o acesso: fica o maior pacote das compras que não foram devolvidas.
    if (p.pacote === "extra10") { await db.from("dueto_extras").delete().eq("pedido_id", p.id); return json({ ok: true }); }
    if (p.user_id) {
      const { data: outros } = await db.from("pedidos").select("pacote").eq("user_id", p.user_id).in("status", ["pago", "ativado"]);
      const melhor = (outros ?? []).map((o) => o.pacote).filter((x) => ORDEM.includes(x)).sort((a, b) => ORDEM.indexOf(b) - ORDEM.indexOf(a))[0];
      if (melhor) await db.from("licencas").upsert({ user_id: p.user_id, pacote: melhor, atualizado_em: new Date().toISOString() });
      else {
        const { data: lic } = await db.from("licencas").select("mp_assinatura").eq("user_id", p.user_id).maybeSingle();
        if (lic?.mp_assinatura) await db.from("licencas").update({ pacote: null }).eq("user_id", p.user_id);
        else await db.from("licencas").delete().eq("user_id", p.user_id);
      }
    }
    return json({ ok: true });
  }
  return json({ erro: "Ação inválida" }, 400);
});
