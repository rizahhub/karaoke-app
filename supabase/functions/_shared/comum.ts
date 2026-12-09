import { createClient } from "npm:@supabase/supabase-js@2.119.2";

export const PRECOS: Record<string, number> = { prata: 37, ouro: 57, diamante: 77 };
export const NOMES: Record<string, string> = { prata: "Microfone Desodorante", ouro: "Microfone de Fio", diamante: "Microfone sem Fio" };
export const ORDEM = ["prata", "ouro", "diamante"];
export const SITE = Deno.env.get("SITE_URL") ?? "https://rizahhub.github.io/karaoke-app/";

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
export async function concedeLicenca(db: ReturnType<typeof admin>, userId: string, pacote: string) {
  const { data: atual } = await db.from("licencas").select("pacote").eq("user_id", userId).maybeSingle();
  if (atual && ORDEM.indexOf(atual.pacote) >= ORDEM.indexOf(pacote)) return;
  const { error } = await db.from("licencas").upsert({ user_id: userId, pacote, atualizado_em: new Date().toISOString() });
  if (error) throw error;
}
