// Depois de pagar, o comprador cria a senha e a conta é ligada ao pacote.
import { admin, concedeLicenca, conferirAssinatura, cors, json } from "../_shared/comum.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let c: { pedido?: string; token?: string; senha?: string; so_status?: boolean };
  try { c = await req.json(); } catch { return json({ erro: "Dados inválidos" }, 400); }
  if (!c.pedido || !c.token || !/^[0-9a-f-]{36}$/i.test(c.pedido)) return json({ erro: "Link inválido" }, 400);
  const db = admin();
  let { data: p } = await db.from("pedidos").select("*").eq("id", c.pedido).maybeSingle();
  if (!p || p.token_ativacao !== c.token) return json({ erro: "Link inválido" }, 404);
  if (p.pacote === "auditorio" && p.mp_assinatura && p.status === "pendente") {
    await conferirAssinatura(db, p.mp_assinatura);
    ({ data: p } = await db.from("pedidos").select("*").eq("id", c.pedido).single());
  }
  const { data: existente } = await db.rpc("usuario_por_email", { p_email: p.email });
  if (c.so_status) return json({ status: p.status, email: p.email, pacote: p.pacote, tem_conta: !!existente });
  if (p.status === "pendente" || p.status === "recusado") return json({ erro: "O pagamento ainda não foi confirmado.", status: p.status }, 409);

  let userId = p.user_id ?? existente;
  if (!userId) {
    const senha = String(c.senha ?? "");
    if (senha.length < 6) return json({ erro: "A senha precisa ter pelo menos 6 caracteres." }, 400);
    const { data, error } = await db.auth.admin.createUser({ email: p.email, password: senha, email_confirm: true });
    if (error) return json({ erro: "Não foi possível criar a conta." }, 500);
    userId = data.user.id;
  }
  if (p.pacote === "auditorio") {
    if (p.user_id !== userId) await db.from("pedidos").update({ user_id: userId }).eq("id", p.id);
    const a = await conferirAssinatura(db, p.mp_assinatura);
    if (!a?.ate) return json({ erro: "A assinatura ainda não foi confirmada.", status: p.status }, 409);
  } else await concedeLicenca(db, userId, p.pacote, p.id);
  await db.from("pedidos").update({ status: "ativado", user_id: userId }).eq("id", p.id);
  return json({ ok: true, email: p.email, pacote: p.pacote });
});
