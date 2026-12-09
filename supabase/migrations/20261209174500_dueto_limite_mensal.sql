-- Microfone de Auditório: 10 celulares no dueto por mês, +10 por R$ 5 (pedido 'extra10').
alter table public.pedidos drop constraint pedidos_pacote_check;
alter table public.pedidos add constraint pedidos_pacote_check check (pacote in ('prata','ouro','diamante','auditorio','extra10'));
create table public.dueto_aparelhos (
  user_id uuid not null references auth.users(id) on delete cascade,
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  aparelho text not null check (length(aparelho) between 8 and 64),
  criado_em timestamptz not null default now(),
  primary key (user_id, mes, aparelho)
);
alter table public.dueto_aparelhos enable row level security;
create policy "dono ve seus aparelhos" on public.dueto_aparelhos for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono registra aparelho" on public.dueto_aparelhos for insert to authenticated with check ((select auth.uid()) = user_id);
grant select, insert on public.dueto_aparelhos to authenticated;
create table public.dueto_extras (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  mes text not null,
  qtd int not null default 10,
  pedido_id uuid unique references public.pedidos(id) on delete cascade,
  criado_em timestamptz not null default now()
);
create index dueto_extras_user_idx on public.dueto_extras (user_id, mes);
alter table public.dueto_extras enable row level security;
create policy "dono ve seus extras" on public.dueto_extras for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.dueto_extras to authenticated;
grant select, insert, update, delete on public.dueto_aparelhos, public.dueto_extras to service_role;
