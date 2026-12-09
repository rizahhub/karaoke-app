// Confere com o Mercado Pago se a assinatura mensal da conta continua em dia.
import { admin, conferirAssinatura, cors, json, usuarioDo } from "../_shared/comum.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const user = await usuarioDo(req);
  if (!user) return json({ erro: "Entre na sua conta." }, 401);
  const db = admin();
  const { data: lic } = await db.from("licencas").select("mp_assinatura, mensal_ate").eq("user_id", user.id).maybeSingle();
  if (!lic?.mp_assinatura) return json({ mensal_ate: null });
  const a = await conferirAssinatura(db, lic.mp_assinatura);
  const { data: novo } = await db.from("licencas").select("mensal_ate").eq("user_id", user.id).maybeSingle();
  return json({ mensal_ate: novo?.mensal_ate ?? null, status: a?.status ?? null });
});
