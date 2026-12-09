-- Microfone de Auditório: assinatura mensal (Mercado Pago Assinaturas).
alter table public.pedidos drop constraint pedidos_pacote_check;
alter table public.pedidos add constraint pedidos_pacote_check check (pacote in ('prata','ouro','diamante','auditorio'));
alter table public.pedidos add column mp_assinatura text unique;
alter table public.licencas drop constraint licencas_pacote_check;
alter table public.licencas alter column pacote drop not null;
alter table public.licencas add constraint licencas_pacote_check check (pacote is null or pacote in ('prata','ouro','diamante'));
alter table public.licencas add column mensal_ate timestamptz;
alter table public.licencas add column mp_assinatura text;
alter table public.licencas add constraint licencas_tem_algo check (pacote is not null or mp_assinatura is not null);
