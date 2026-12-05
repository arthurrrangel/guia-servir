/* =============================================================================
   123 · A PÁGINA DE LINKS NO LUGAR DO LINKTREE

   05/12/2026. Só do site da igreja (guiachurch.com/links).

   O Arthur pediu uma página própria no domínio da igreja para a bio do
   Instagram, no lugar do Linktree, com métricas: acessos, cliques por link,
   CTR, origem, campanha e as inscrições que vieram dela. Esta migração é só
   a contagem. A página funciona sem ela (não grava e não quebra nada).

   O QUE ENTRA
     1 · public.links_registros: uma linha por visita, clique ou inscrição
         (lib/links-banco.ts). Só rótulos: o tipo, o id do link, a origem
         ("instagram", "whatsapp", "bio"...), a campanha, o tipo de aparelho
         e o app. NENHUM dado pessoal: sem IP, sem user-agent, sem
         identificador, sem cookie. Conta cliques e visitas, não pessoas.
     2 · RLS ligada e nenhuma política: só a chave de serviço (o servidor)
         lê e grava. A chave pública do navegador não alcança a tabela.
     3 · duas vistas para o painel, com security_invoker (valem as regras de
         quem consulta, então também só para a chave de serviço):
         links_por_dia (Brasília) e links_ctr_30d (cliques ÷ visitas).

   O QUE NÃO ENTRA, DE PROPÓSITO
     · os links em si: moram no código (lib/links/padrao.ts) até o painel de
       administração existir; a tabela deles vem com ele.
     · poda automática: não há dado pessoal. Quando passar de um ano:
       delete from public.links_registros where criado_em < now() - interval '400 days';

   Idempotente: pode rodar de novo sem estragar nada.
   ============================================================================= */

create table if not exists public.links_registros (
  id          bigint generated always as identity primary key,
  criado_em   timestamptz not null default now(),
  tipo        text not null check (tipo in ('visita', 'clique', 'conversao')),
  item_id     text check (item_id ~ '^[a-z0-9-]{1,48}$'),
  origem      text not null check (origem ~ '^[a-z0-9-]{1,32}$'),
  campanha    text check (campanha ~ '^[a-z0-9-]{1,32}$'),
  dispositivo text not null check (dispositivo in ('celular', 'tablet', 'computador')),
  app         text not null check (app in ('instagram', 'facebook', 'whatsapp', 'navegador')),
  topo        text check (topo ~ '^[a-z0-9-]{1,32}$'),
  constraint links_registros_clique_tem_item check (tipo = 'visita' or item_id is not null)
);

create index if not exists links_registros_quando on public.links_registros (criado_em desc);
create index if not exists links_registros_item on public.links_registros (item_id, criado_em desc) where item_id is not null;

alter table public.links_registros enable row level security;
revoke all on table public.links_registros from public, anon, authenticated;
grant select, insert on table public.links_registros to service_role;

create or replace view public.links_por_dia with (security_invoker = true) as
select (criado_em at time zone 'America/Sao_Paulo')::date as dia,
       tipo, item_id, origem, campanha, app,
       count(*)::int as total
from public.links_registros
group by 1, 2, 3, 4, 5, 6;

create or replace view public.links_ctr_30d with (security_invoker = true) as
with visitas as (
  select count(*)::numeric as n
  from public.links_registros
  where tipo = 'visita' and criado_em > now() - interval '30 days'
), cliques as (
  select item_id, count(*)::int as n
  from public.links_registros
  where tipo = 'clique' and criado_em > now() - interval '30 days'
  group by item_id
)
select c.item_id,
       c.n as cliques,
       v.n::int as visitas,
       case when v.n > 0 then round(100 * c.n / v.n, 1) end as ctr_pct
from cliques c cross join visitas v;

revoke all on table public.links_por_dia, public.links_ctr_30d from public, anon, authenticated;
grant select on table public.links_por_dia, public.links_ctr_30d to service_role;

comment on table public.links_registros is
  'guiachurch.com/links (123): visitas, cliques e inscrições da página de links. Sem dado pessoal. Só a chave de serviço.';
