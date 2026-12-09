-- Palco Karaokê: pedidos (compras), licenças, tela ativa (1 TV por conta) e cache de busca.

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  pacote text not null check (pacote in ('prata','ouro','diamante')),
  valor numeric(10,2) not null,
  user_id uuid references auth.users(id) on delete set null,
  token_ativacao text not null,
  status text not null default 'pendente' check (status in ('pendente','pago','ativado','recusado')),
  mp_payment_id text unique,
  criado_em timestamptz not null default now(),
  pago_em timestamptz
);
create index pedidos_email_idx on public.pedidos (lower(email));
alter table public.pedidos enable row level security;
-- Nenhuma política: só as funções do servidor (chave secreta) leem e escrevem pedidos.

create table public.licencas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pacote text not null check (pacote in ('prata','ouro','diamante')),
  atualizado_em timestamptz not null default now()
);
alter table public.licencas enable row level security;
create policy "dono le sua licenca" on public.licencas for select to authenticated
  using ((select auth.uid()) = user_id);
grant select on public.licencas to authenticated;

create table public.telas_ativas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  aparelho text not null,
  visto_em timestamptz not null default now()
);
alter table public.telas_ativas enable row level security;
create policy "dono ve sua tela" on public.telas_ativas for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono cria sua tela" on public.telas_ativas for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "dono troca sua tela" on public.telas_ativas for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.telas_ativas to authenticated;

create table public.busca_cache (
  q text primary key,
  resultado jsonb not null,
  criado_em timestamptz not null default now()
);
alter table public.busca_cache enable row level security;
-- Sem políticas: só a função de busca usa.

-- Acha o id de um usuário pelo e-mail. Só a chave secreta do servidor (service_role) pode chamar.
create or replace function public.usuario_por_email(p_email text) returns uuid
  language sql stable security definer set search_path = ''
  as $$ select id from auth.users where lower(email) = lower(p_email) limit 1 $$;
revoke all on function public.usuario_por_email(text) from public, anon, authenticated;
grant execute on function public.usuario_por_email(text) to service_role;

create index pedidos_user_idx on public.pedidos (user_id);
grant select, insert, update, delete on public.pedidos, public.licencas, public.telas_ativas, public.busca_cache to service_role;
