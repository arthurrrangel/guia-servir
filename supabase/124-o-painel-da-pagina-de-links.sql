/* =============================================================================
   124 · O PAINEL DA PÁGINA DE LINKS

   05/12/2026. Só do site da igreja (guiachurch.com/links) e da Administração
   das Demandas (guiaservir.com/demandas/admin/links).

   O pedido do Arthur: mudar a página da bio sem mexer em código (criar,
   editar, ordenar, desativar, agendar entrada e saída, campanhas, textos,
   imagens, regras de destaque) e ver as métricas. A 123 já conta visitas,
   cliques e inscrições; esta guarda o que o painel muda.

   O QUE ENTRA
     1 · public.links_itens: uma linha por link MUDADO ou CRIADO no painel.
         Os links do código (lib/links/padrao.ts) continuam lá; a linha
         guarda só a diferença (o painel manda só o que mudou), então o que
         vem do site (horário, endereço, WhatsApp) segue o site. `apagado`
         esconde; `ordem` é a posição dentro do grupo.
     2 · public.links_historico: quem mudou o quê e quando, com o antes e o
         depois. Nada se perde: "voltar ao padrão" apaga a linha e o
         histórico guarda o que ela dizia.
     3 · as funções do painel, pela MESMA porta das Demandas (o link pessoal
         ou o e-mail, `demandas.quem`), só para a administração (SO_ADMIN
         para o resto), como as da Virada (118) e do Follow Camp (110):
         links_painel, links_salvar, links_apagar, links_ordenar e
         links_metricas.
     4 · RLS ligada e nenhuma política nas duas tabelas: só as funções acima
         e a chave de serviço (o servidor da página) as alcançam.

   QUEM CONFERE O CONTEÚDO: a página (lib/links/itens.ts) confere cada campo
   de novo na leitura, e o que não passa é ignorado. Aqui a conferência é a
   de porta: id, tamanho, só as chaves conhecidas, endereço só https ou
   caminho da casa (nada de javascript:, http: ou //outro-site).

   Idempotente: pode rodar de novo sem estragar nada.
   ============================================================================= */

create table if not exists public.links_itens (
  id             text primary key check (id ~ '^[a-z0-9-]{1,48}$'),
  dados          jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and octet_length(dados::text) <= 4000),
  ordem          int check (ordem between 0 and 999),
  apagado        boolean not null default false,
  atualizado_em  timestamptz not null default now(),
  atualizado_por text
);

create table if not exists public.links_historico (
  id       bigint generated always as identity primary key,
  item_id  text not null,
  acao     text not null check (acao in ('salvou', 'ocultou', 'mostrou', 'voltou-ao-padrao', 'ordenou')),
  antes    jsonb,
  depois   jsonb,
  por      text,
  em       timestamptz not null default now()
);
create index if not exists links_historico_quando on public.links_historico (em desc);

alter table public.links_itens enable row level security;
alter table public.links_historico enable row level security;
revoke all on table public.links_itens, public.links_historico from public, anon, authenticated;
grant select on table public.links_itens to service_role;
grant select on table public.links_historico to service_role;

/* só as chaves que a página conhece; o resto do objeto é jogado fora */
create or replace function public.links_limpo(p jsonb)
returns jsonb language sql immutable set search_path = public as $fn$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(p) e
  where e.key = any (array['titulo', 'apoio', 'href', 'grupo', 'tipo', 'icone', 'imagem', 'prioridade', 'ativo',
                           'publicarEm', 'expirarEm', 'fixado', 'tema', 'evento', 'janela', 'janelaDestaque'])
$fn$;
revoke all on function public.links_limpo(jsonb) from public, anon, authenticated;

/* endereço que um link pode ter: caminho da casa ou https, sem espaço */
create or replace function public.links_endereco_ok(v jsonb)
returns boolean language sql immutable set search_path = public as $fn$
  select v is null or jsonb_typeof(v) = 'null'
      or (jsonb_typeof(v) = 'string'
          and char_length(v #>> '{}') <= 500
          and (v #>> '{}') ~ '^(https://[^/\s@]+\.[^/\s@]+(/\S*)?|/([^/\\\s]\S*)?)$')
$fn$;
revoke all on function public.links_endereco_ok(jsonb) from public, anon, authenticated;

create or replace function public.links_painel(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = demandas, public as $fn$
declare m demandas.membros;
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  return jsonb_build_object(
    'ok', true,
    'eu', m.nome,
    'agora', now(),
    'itens', coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.links_itens i), '[]'::jsonb),
    'historico', coalesce((select jsonb_agg(to_jsonb(h) order by h.em desc)
                             from (select * from public.links_historico order by em desc limit 30) h), '[]'::jsonb));
end $fn$;
revoke all on function public.links_painel(text) from public;
grant execute on function public.links_painel(text) to anon, authenticated;

create or replace function public.links_salvar(p_token text, p_id text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path = demandas, public as $fn$
declare m demandas.membros; v_antes jsonb; v_limpo jsonb;
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  if p_id is null or p_id !~ '^[a-z0-9-]{1,48}$' then return jsonb_build_object('ok', false, 'erro', 'ID_INVALIDO'); end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or octet_length(p_dados::text) > 4000 then
    return jsonb_build_object('ok', false, 'erro', 'DADOS_INVALIDOS'); end if;
  v_limpo := public.links_limpo(p_dados);
  if not public.links_endereco_ok(v_limpo -> 'href') or not public.links_endereco_ok(v_limpo -> 'imagem') then
    return jsonb_build_object('ok', false, 'erro', 'ENDERECO_INVALIDO'); end if;
  if v_limpo ? 'titulo' and (jsonb_typeof(v_limpo -> 'titulo') <> 'string'
                             or char_length(btrim(v_limpo ->> 'titulo')) not between 1 and 60) then
    return jsonb_build_object('ok', false, 'erro', 'TITULO_INVALIDO'); end if;
  select to_jsonb(i) into v_antes from public.links_itens i where i.id = p_id;
  insert into public.links_itens as i (id, dados, apagado, atualizado_em, atualizado_por)
  values (p_id, v_limpo, false, now(), left(m.nome, 80))
  on conflict (id) do update set dados = excluded.dados, apagado = false,
                                 atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  insert into public.links_historico (item_id, acao, antes, depois, por)
  values (p_id, 'salvou', v_antes, v_limpo, left(m.nome, 80));
  return jsonb_build_object('ok', true);
end $fn$;
revoke all on function public.links_salvar(text, text, jsonb) from public;
grant execute on function public.links_salvar(text, text, jsonb) to anon, authenticated;

/* ocultar, mostrar de novo, ou voltar ao padrão (apaga a linha: o link do código volta como era) */
create or replace function public.links_apagar(p_token text, p_id text, p_modo text)
returns jsonb language plpgsql security definer set search_path = demandas, public as $fn$
declare m demandas.membros; v_antes jsonb;
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  if p_id is null or p_id !~ '^[a-z0-9-]{1,48}$' then return jsonb_build_object('ok', false, 'erro', 'ID_INVALIDO'); end if;
  if p_modo is null or p_modo not in ('ocultar', 'mostrar', 'padrao') then return jsonb_build_object('ok', false, 'erro', 'MODO_INVALIDO'); end if;
  select to_jsonb(i) into v_antes from public.links_itens i where i.id = p_id;
  if p_modo = 'padrao' then
    delete from public.links_itens where id = p_id;
  else
    insert into public.links_itens as i (id, apagado, atualizado_em, atualizado_por)
    values (p_id, p_modo = 'ocultar', now(), left(m.nome, 80))
    on conflict (id) do update set apagado = excluded.apagado, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  end if;
  insert into public.links_historico (item_id, acao, antes, depois, por)
  values (p_id, case p_modo when 'ocultar' then 'ocultou' when 'mostrar' then 'mostrou' else 'voltou-ao-padrao' end,
          v_antes, (select to_jsonb(i) from public.links_itens i where i.id = p_id), left(m.nome, 80));
  return jsonb_build_object('ok', true);
end $fn$;
revoke all on function public.links_apagar(text, text, text) from public;
grant execute on function public.links_apagar(text, text, text) to anon, authenticated;

/* a ordem de um grupo inteiro: o 1º da lista é 0 */
create or replace function public.links_ordenar(p_token text, p_ids text[])
returns jsonb language plpgsql security definer set search_path = demandas, public as $fn$
declare m demandas.membros; k int;
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 100 then return jsonb_build_object('ok', false, 'erro', 'LISTA_INVALIDA'); end if;
  if exists (select 1 from unnest(p_ids) x where x is null or x !~ '^[a-z0-9-]{1,48}$') then
    return jsonb_build_object('ok', false, 'erro', 'ID_INVALIDO'); end if;
  for k in 1 .. cardinality(p_ids) loop
    insert into public.links_itens as i (id, ordem, atualizado_em, atualizado_por)
    values (p_ids[k], k - 1, now(), left(m.nome, 80))
    on conflict (id) do update set ordem = excluded.ordem, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  end loop;
  insert into public.links_historico (item_id, acao, depois, por)
  values (p_ids[1], 'ordenou', to_jsonb(p_ids), left(m.nome, 80));
  return jsonb_build_object('ok', true);
end $fn$;
revoke all on function public.links_ordenar(text, text[]) from public;
grant execute on function public.links_ordenar(text, text[]) to anon, authenticated;

/* as métricas (123) dos últimos N dias, em Brasília. Conta cliques e visitas, não pessoas. */
create or replace function public.links_metricas(p_token text, p_dias int default 30)
returns jsonb language plpgsql stable security definer set search_path = demandas, public as $fn$
declare m demandas.membros; d int := least(greatest(coalesce(p_dias, 30), 1), 365); desde timestamptz;
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  desde := now() - make_interval(days => d);
  return (
    with r as (select * from public.links_registros where criado_em > desde)
    select jsonb_build_object(
      'ok', true,
      'dias', d,
      'visitas', (select count(*) from r where tipo = 'visita'),
      'cliques', (select count(*) from r where tipo = 'clique'),
      'conversoes', (select count(*) from r where tipo = 'conversao'),
      'porLink', coalesce((select jsonb_agg(jsonb_build_object('id', item_id, 'cliques', n) order by n desc, item_id)
                             from (select item_id, count(*)::int n from r where tipo = 'clique' group by item_id) x), '[]'::jsonb),
      'porConversao', coalesce((select jsonb_agg(jsonb_build_object('id', item_id, 'n', n) order by n desc)
                                  from (select item_id, count(*)::int n from r where tipo = 'conversao' group by item_id) x), '[]'::jsonb),
      'porOrigem', coalesce((select jsonb_agg(jsonb_build_object('origem', origem, 'visitas', v, 'cliques', c) order by v desc, c desc, origem)
                               from (select origem, count(*) filter (where tipo = 'visita')::int v, count(*) filter (where tipo = 'clique')::int c
                                       from r group by origem) x), '[]'::jsonb),
      'porCampanha', coalesce((select jsonb_agg(jsonb_build_object('campanha', campanha, 'visitas', v, 'cliques', c, 'conversoes', cv) order by v desc, c desc, campanha)
                                 from (select campanha, count(*) filter (where tipo = 'visita')::int v, count(*) filter (where tipo = 'clique')::int c,
                                              count(*) filter (where tipo = 'conversao')::int cv
                                         from r where campanha is not null group by campanha) x), '[]'::jsonb),
      'porApp', coalesce((select jsonb_agg(jsonb_build_object('app', app, 'visitas', v) order by v desc, app)
                            from (select app, count(*)::int v from r where tipo = 'visita' group by app) x), '[]'::jsonb),
      'porDia', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'visitas', v, 'cliques', c) order by dia)
                            from (select (criado_em at time zone 'America/Sao_Paulo')::date dia,
                                         count(*) filter (where tipo = 'visita')::int v, count(*) filter (where tipo = 'clique')::int c
                                    from r group by 1) x), '[]'::jsonb),
      'porTopo', coalesce((select jsonb_agg(jsonb_build_object('topo', topo, 'cliques', n) order by n desc, topo)
                             from (select topo, count(*)::int n from r where tipo = 'clique' and topo is not null group by topo) x), '[]'::jsonb))
  );
end $fn$;
revoke all on function public.links_metricas(text, int) from public;
grant execute on function public.links_metricas(text, int) to anon, authenticated;

/* inventário da porta pública (77) */
do $porta$ begin
  if to_regclass('public.porta_publica') is null then
    raise notice 'PULEI o inventario: este banco nao tem porta_publica (falta a 77).';
    return;
  end if;
  insert into public.porta_publica (funcao, motivo, n) values
    ('links_painel(p_token text)', 'o painel da pagina de links: os links mudados no painel e o historico, so para a administracao das Demandas (124).', 124),
    ('links_salvar(p_token text, p_id text, p_dados jsonb)', 'a administracao cria ou muda um link da pagina de links; endereco so https ou caminho da casa (124).', 124),
    ('links_apagar(p_token text, p_id text, p_modo text)', 'a administracao oculta, mostra ou volta ao padrao um link da pagina de links (124).', 124),
    ('links_ordenar(p_token text, p_ids text[])', 'a administracao reordena um grupo da pagina de links (124).', 124),
    ('links_metricas(p_token text, p_dias integer)', 'as metricas da pagina de links (123), sem dado pessoal, so para a administracao (124).', 124)
  on conflict (funcao) do update set motivo = excluded.motivo, n = excluded.n;
end $porta$;

comment on table public.links_itens is
  'guiachurch.com/links (124): o que o painel mudou ou criou. A diferença sobre lib/links/padrao.ts. Só pelas funções links_* e pela chave de serviço.';
