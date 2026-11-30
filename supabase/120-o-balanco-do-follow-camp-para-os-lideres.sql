/* =============================================================================
   120 · O BALANÇO DO FOLLOW CAMP PARA OS LÍDERES

   30/11/2026. Só do Follow Camp.

   O Arthur: "Preciso conseguir separar o sistema financeiro do follow para
   saber todos os pagantes pois preciso dar acesso para os lideres desse
   balanço" e "Monte separadamente esse base de dados dos pagantes e depois
   me passa oq precisa tipo email deles para eles terem o login e conseguirem
   visualizar".

   ATÉ AQUI: o painel do Follow Camp (110, 114) é da administração (SO_ADMIN)
   e mostra a ficha inteira: CPF, saúde, alergia, telefones, link pessoal,
   comprovante. Não dá para abrir para líder.

   A PARTIR DAQUI, uma porta separada e só de leitura:
     · followcamp.leitores: os e-mails dos líderes que veem o balanço. A
       administração inclui e tira pelo painel;
     · fc27_balanco(): para quem entrou com um e-mail da lista (o login por
       e-mail do Supabase, o mesmo das Demandas) ou para a administração.
       Devolve SÓ o balanço: o nome do campista, o valor, como paga, os
       pagamentos (valor, forma, data, conferido ou não). Nada de CPF, saúde,
       alergia, nascimento, telefone, responsável, contato de emergência,
       link pessoal, código do pagamento, quem pagou, observação ou
       comprovante;
     · fc27_leitores, fc27_leitor_incluir, fc27_leitor_tirar: a lista, só para
       a administração (o mesmo SO_ADMIN do painel).

   NÃO É UMA CÓPIA DOS DADOS. O balanço sai das mesmas tabelas do painel:
   uma cópia ficaria velha no primeiro Pix e espalharia dado de menor de
   idade por mais um lugar.

   QUEM É O LÍDER: o e-mail do login (`auth.jwt()`), em minúsculas dos dois
   lados, como em `demandas.quem`. Este projeto do Supabase exige confirmar o
   e-mail antes do primeiro login (conferido no painel em 30/11), e o login
   por link já confirma: o e-mail do JWT é de quem abriu a caixa de entrada.

   A RÉGUA. Como a 119: não depende da 118 nem da 119. Roda com o banco na
   117, 118 ou 119, e só entra na régua (`schema_versao`) quando a 119 estiver
   lá. Se a 118 e a 119 rodarem depois, rode esta de novo: é idempotente.

   ORDEM:  ... 117 → (118) → (119) → 120
   ============================================================================= */

do $tranca$
declare v_max int;
begin
  if to_regclass('public.schema_versao') is not null then
    select max(n) into v_max from public.schema_versao;
    if v_max is not null and v_max > 120 and to_regprocedure('public.exige_versao_ate(int)') is not null then
      perform public.exige_versao_ate(120);
    end if;
    if not exists (select 1 from public.schema_versao where n = 117) then
      raise exception 'FALTA A 117: rode antes a 117 (supabase/117-o-reenvio-da-ficha-nao-apaga-o-preco.sql). Nada foi mudado.';
    end if;
  end if;
  if to_regclass('followcamp.fichas') is null or to_regprocedure('demandas.quem(text)') is null then
    raise exception 'FALTA A 110/114: o Follow Camp ou a porta das Demandas nao existe. Nada foi mudado.';
  end if;
end $tranca$;

begin;

-- =========================================================================
-- 1 · quem vê o balanço
-- =========================================================================
create table if not exists followcamp.leitores (
  email        text primary key,
  nome         text,
  incluido_em  timestamptz not null default now(),
  incluido_por text,
  constraint leitores_email_ok check (
    email = lower(btrim(email)) and length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  constraint leitores_nome_ok check (nome is null or length(btrim(nome)) between 1 and 80)
);
alter table followcamp.leitores enable row level security;
revoke all on followcamp.leitores from public, anon, authenticated;
comment on table followcamp.leitores is
  '120 · os e-mails dos lideres que veem o balanco do Follow Camp (fc27_balanco). So a administracao inclui e tira, pelo painel.';

/* o e-mail do login, quando está na lista; senão, nulo */
create or replace function followcamp.leitor_atual()
returns text language sql stable security definer set search_path = followcamp, public as $fn$
  select l.email
    from followcamp.leitores l
   where l.email = lower(nullif(btrim(coalesce(auth.jwt() ->> 'email', '')), ''))
$fn$;
revoke all on function followcamp.leitor_atual() from public, anon, authenticated;

-- =========================================================================
-- 2 · o balanço, só leitura
-- =========================================================================
create or replace function public.fc27_balanco(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = demandas, followcamp, public as $fn$
declare v_quem text; m demandas.membros;
begin
  v_quem := followcamp.leitor_atual();
  if v_quem is null then
    /* a administração também vê: pelo link pessoal das Demandas ou pelo e-mail */
    m := demandas.quem(p_token);
    if m.id is not null and m.papel = 'admin' then
      v_quem := coalesce(nullif(btrim(m.nome), ''), 'Administração');
    end if;
  end if;
  if v_quem is null then
    return jsonb_build_object('ok', false, 'erro',
      case when nullif(btrim(coalesce(auth.jwt() ->> 'email', '')), '') is null then 'SEM_LOGIN' else 'SEM_ACESSO' end);
  end if;
  /* as chaves abaixo são TODAS as que saem: nenhuma coluna a mais */
  return jsonb_build_object(
    'ok', true,
    'eu', v_quem,
    'agora', now(),
    'fichas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id,
               'campista', f.campista,
               'irmao', nullif(btrim(coalesce(f.irmao, '')), '') is not null,
               'valor', f.valor,
               'pagamento', f.pagamento,
               'parcelas', f.parcelas,
               'recebida_em', f.recebida_em,
               'cancelada_em', f.cancelada_em)
             order by f.campista)
        from followcamp.fichas f), '[]'::jsonb),
    'pagamentos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id,
               'ficha_id', g.ficha_id,
               'campista', coalesce(f.campista, g.campista),
               'valor', g.valor,
               'forma', g.forma,
               'conferido', g.conferido,
               'pago_em', g.pago_em,
               'criado_em', g.criado_em)
             order by g.pago_em, g.criado_em)
        from followcamp.pagamentos g
        left join followcamp.fichas f on f.id = g.ficha_id
       where g.apagado_em is null), '[]'::jsonb));
end $fn$;
revoke all on function public.fc27_balanco(text) from public;
grant execute on function public.fc27_balanco(text) to anon, authenticated;

-- =========================================================================
-- 3 · a lista, só para a administração
-- =========================================================================
create or replace function public.fc27_leitores(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = demandas, followcamp, public as $fn$
declare m demandas.membros;
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  return jsonb_build_object('ok', true, 'leitores', coalesce((
    select jsonb_agg(jsonb_build_object('email', l.email, 'nome', l.nome,
                                        'incluido_em', l.incluido_em, 'incluido_por', l.incluido_por)
           order by lower(coalesce(l.nome, l.email)), l.email)
      from followcamp.leitores l), '[]'::jsonb));
end $fn$;
revoke all on function public.fc27_leitores(text) from public;
grant execute on function public.fc27_leitores(text) to anon, authenticated;

create or replace function public.fc27_leitor_incluir(p_token text, p_email text, p_nome text default null)
returns jsonb language plpgsql security definer set search_path = demandas, followcamp, public as $fn$
declare
  m demandas.membros;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_nome text := nullif(btrim(coalesce(p_nome, '')), '');
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  if length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('ok', false, 'erro', 'EMAIL_INVALIDO');
  end if;
  if v_nome is not null and length(v_nome) > 80 then
    return jsonb_build_object('ok', false, 'erro', 'NOME_INVALIDO');
  end if;
  insert into followcamp.leitores (email, nome, incluido_por) values (v_email, v_nome, m.nome)
  on conflict (email) do update set nome = coalesce(excluded.nome, followcamp.leitores.nome);
  return jsonb_build_object('ok', true, 'email', v_email);
end $fn$;
revoke all on function public.fc27_leitor_incluir(text, text, text) from public;
grant execute on function public.fc27_leitor_incluir(text, text, text) to anon, authenticated;

create or replace function public.fc27_leitor_tirar(p_token text, p_email text)
returns jsonb language plpgsql security definer set search_path = demandas, followcamp, public as $fn$
declare m demandas.membros;
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  delete from followcamp.leitores where email = lower(btrim(coalesce(p_email, '')));
  if not found then return jsonb_build_object('ok', false, 'erro', 'NAO_ACHEI'); end if;
  return jsonb_build_object('ok', true);
end $fn$;
revoke all on function public.fc27_leitor_tirar(text, text) from public;
grant execute on function public.fc27_leitor_tirar(text, text) to anon, authenticated;

-- =========================================================================
-- 4 · inventário da porta pública (77)
-- =========================================================================
do $porta$ begin
  if to_regclass('public.porta_publica') is null then
    raise notice 'PULEI o inventario: este banco nao tem porta_publica (falta a 77).';
    return;
  end if;
  insert into porta_publica (funcao, motivo, n) values
    ('fc27_balanco(p_token text)',
     'o balanco do Follow Camp, so leitura: lider com e-mail em followcamp.leitores (pelo login) ou a administracao. Sem login responde SEM_LOGIN, fora da lista SEM_ACESSO, e nunca leva CPF, saude, telefone, link pessoal ou comprovante (120).', 120),
    ('fc27_leitores(p_token text)',
     'a administracao ve quem tem acesso ao balanco do Follow Camp; SO_ADMIN para o resto (120).', 120),
    ('fc27_leitor_incluir(p_token text, p_email text, p_nome text)',
     'a administracao da acesso ao balanco do Follow Camp a um e-mail; SO_ADMIN para o resto (120).', 120),
    ('fc27_leitor_tirar(p_token text, p_email text)',
     'a administracao tira o acesso ao balanco do Follow Camp; SO_ADMIN para o resto (120).', 120)
  on conflict (funcao) do update set motivo = excluded.motivo, n = excluded.n;
end $porta$;

-- =========================================================================
-- 5 · A CONFERÊNCIA (tudo que ela monta é desfeito)
-- =========================================================================
do $conf$
declare
  falhas text[] := '{}';
  r jsonb; v_chaves text[]; v_adm demandas.membros; v_tok text; s_conf uuid;
  v_so_ficha text[] := array['id','campista','irmao','valor','pagamento','parcelas','recebida_em','cancelada_em'];
  v_so_pagamento text[] := array['id','ficha_id','campista','valor','forma','conferido','pago_em','criado_em'];
begin
  begin
    perform set_config('demandas.membro', '', true);
    insert into followcamp.leitores (email, nome) values ('conf120@exemplo.invalid', 'Conf 120');

    /* 1 · sem login: nada */
    perform set_config('request.jwt.claims', '', true);
    r := public.fc27_balanco(null);
    if r ->> 'erro' is distinct from 'SEM_LOGIN' then
      falhas := falhas || ('sem login abriu ou respondeu outra coisa: ' || r::text); end if;

    /* 2 · e-mail fora da lista: nada */
    perform set_config('request.jwt.claims', '{"email":"conf120-fora@exemplo.invalid","role":"authenticated"}', true);
    r := public.fc27_balanco(null);
    if r ->> 'erro' is distinct from 'SEM_ACESSO' then
      falhas := falhas || ('e-mail fora da lista abriu: ' || r::text); end if;

    /* 3 · e-mail da lista, escrito com maiúscula (o JWT traz o que a pessoa digitou) */
    perform set_config('request.jwt.claims', '{"email":" Conf120@Exemplo.INVALID ","role":"authenticated"}', true);
    r := public.fc27_balanco(null);
    if (r ->> 'ok') is distinct from 'true' then
      falhas := falhas || ('o lider da lista nao abriu: ' || r::text);
    else
      /* 4 · só as chaves do balanço, nem uma a mais */
      select coalesce(array_agg(distinct k), '{}') into v_chaves
        from jsonb_array_elements(r -> 'fichas') e, jsonb_object_keys(e) k;
      if not (v_chaves <@ v_so_ficha) then
        falhas := falhas || ('a ficha do balanco leva chave a mais: ' || array_to_string(v_chaves, ', ')); end if;
      select coalesce(array_agg(distinct k), '{}') into v_chaves
        from jsonb_array_elements(r -> 'pagamentos') e, jsonb_object_keys(e) k;
      if not (v_chaves <@ v_so_pagamento) then
        falhas := falhas || ('o pagamento do balanco leva chave a mais: ' || array_to_string(v_chaves, ', ')); end if;
      /* o irmão sai como sim ou não: o nome dele é dado de outro menor */
      if exists (select 1 from jsonb_array_elements(r -> 'fichas') e where jsonb_typeof(e -> 'irmao') <> 'boolean') then
        falhas := falhas || 'o balanco leva o nome do irmao, e nao sim ou nao'::text; end if;
      /* 5 · a conta é a das tabelas */
      if jsonb_array_length(r -> 'fichas') <> (select count(*) from followcamp.fichas) then
        falhas := falhas || 'o balanco nao tem todas as fichas'::text; end if;
      if jsonb_array_length(r -> 'pagamentos') <> (select count(*) from followcamp.pagamentos where apagado_em is null) then
        falhas := falhas || 'o balanco nao tem todos os pagamentos (ou tem apagado)'::text; end if;
    end if;

    /* 6 · o lider nao mexe na lista */
    if (public.fc27_leitores(null) ->> 'ok') = 'true' then
      falhas := falhas || 'o lider viu a lista de acesso'::text; end if;
    if (public.fc27_leitor_incluir(null, 'outro120@exemplo.invalid', null) ->> 'ok') = 'true' then
      falhas := falhas || 'o lider deu acesso a outro e-mail'::text; end if;
    if (public.fc27_leitor_tirar(null, 'conf120@exemplo.invalid') ->> 'ok') = 'true' then
      falhas := falhas || 'o lider tirou um acesso'::text; end if;

    /* 7 · a administração mexe na lista e vê o balanço */
    perform set_config('request.jwt.claims', '', true);
    select * into v_adm from demandas.membros where papel = 'admin' and ativo limit 1;
    if v_adm.id is null then
      insert into demandas.setores (nome, slug, atende) values ('CONF120 Setor', 'conf120-setor', false) returning id into s_conf;
      insert into demandas.membros (nome, papel, setor_id, token) values ('CONF120 Admin', 'admin', s_conf, 'CONF120ADM')
        returning * into v_adm;
    end if;
    v_tok := v_adm.token;
    if v_tok is null then
      perform set_config('request.jwt.claims',
        jsonb_build_object('email', coalesce(v_adm.auth_email, v_adm.email), 'role', 'authenticated')::text, true);
    end if;
    r := public.fc27_leitor_incluir(v_tok, '  Lider.Conf120@Exemplo.invalid ', ' Lider Conf ');
    if (r ->> 'ok') is distinct from 'true'
       or (select nome from followcamp.leitores where email = 'lider.conf120@exemplo.invalid') is distinct from 'Lider Conf' then
      falhas := falhas || ('a administracao nao deu acesso (ou nao gravou em minusculas): ' || r::text); end if;
    if (public.fc27_leitor_incluir(v_tok, 'sem-arroba', null) ->> 'erro') is distinct from 'EMAIL_INVALIDO' then
      falhas := falhas || 'e-mail sem arroba entrou na lista'::text; end if;
    r := public.fc27_leitores(v_tok);
    if (r ->> 'ok') is distinct from 'true' or jsonb_array_length(r -> 'leitores') < 2 then
      falhas := falhas || ('a administracao nao viu a lista: ' || r::text); end if;
    if (public.fc27_balanco(v_tok) ->> 'ok') is distinct from 'true' then
      falhas := falhas || 'a administracao nao viu o balanco'::text; end if;
    if (public.fc27_leitor_tirar(v_tok, 'LIDER.conf120@exemplo.invalid') ->> 'ok') is distinct from 'true'
       or (public.fc27_leitor_tirar(v_tok, 'lider.conf120@exemplo.invalid') ->> 'erro') is distinct from 'NAO_ACHEI' then
      falhas := falhas || 'tirar o acesso nao funcionou (ou tirou duas vezes)'::text; end if;

    /* 8 · a lista não se lê nem se escreve de fora, e o ajudante não é porta */
    if has_table_privilege('anon', 'followcamp.leitores', 'select')
       or has_table_privilege('authenticated', 'followcamp.leitores', 'select')
       or has_table_privilege('authenticated', 'followcamp.leitores', 'insert') then
      falhas := falhas || 'a lista de lideres se le ou se escreve de fora'::text; end if;
    if has_function_privilege('anon', 'followcamp.leitor_atual()', 'execute')
       or has_function_privilege('authenticated', 'followcamp.leitor_atual()', 'execute') then
      falhas := falhas || 'leitor_atual() ficou aberta para a internet'::text; end if;

    raise exception 'CONF120_DESFAZ';
  exception when others then
    if sqlerrm <> 'CONF120_DESFAZ' then
      falhas := falhas || ('o cenario nao montou: ' || sqlerrm)::text;
    end if;
  end;

  if exists (select 1 from followcamp.leitores where email like '%conf120@exemplo.invalid')
     or exists (select 1 from demandas.membros where nome = 'CONF120 Admin') then
    falhas := falhas || 'o cenario de teste ficou no banco'::text; end if;

  if array_length(falhas, 1) > 0 then
    raise exception E'120 REPROVOU:\n  - %', array_to_string(falhas, E'\n  - ');
  end if;
  raise notice 'OK 120 · conferencia: sem login e fora da lista nao abrem; o lider da lista abre (com maiuscula no e-mail), so com as chaves do balanco e todas as fichas e pagamentos; so a administracao mexe na lista; a lista e o ajudante nao se alcancam de fora. Cenario desfeito.';
end $conf$;

do $sonda$ begin
  if to_regclass('public.schema_sonda') is not null then
    insert into public.schema_sonda (n, caso, alvo, procura) values
      (120, '120 · o balanço só abre para líder da lista ou para a administração', 'fc27_balanco', 'leitor_atual()'),
      (120, '120 · sem login o balanço responde SEM_LOGIN', 'fc27_balanco', 'SEM_LOGIN'),
      (120, '120 · a lista de líderes é só da administração', 'fc27_leitor_incluir', 'SO_ADMIN')
    on conflict (n, caso) do update set alvo = excluded.alvo, procura = excluded.procura;
  end if;
end $sonda$;

/* só entra na régua com a 119 lá (ver o cabeçalho) */
insert into public.schema_versao (n, arquivo)
  select 120, '120-o-balanco-do-follow-camp-para-os-lideres.sql'
   where exists (select 1 from public.schema_versao where n = 119)
  on conflict (n) do nothing;

commit;

notify pgrst, 'reload schema';

/* o que o editor mostra: só números */
select '120' as versao,
       exists (select 1 from public.schema_versao where n = 120) as na_regua,
       (select count(*) from followcamp.leitores) as lideres_com_acesso,
       (select count(*) from followcamp.fichas where cancelada_em is null) as fichas_vivas,
       (select count(*) from testar_porta_publica() where not passou) as porta_reprovada,
       (select count(*) from schema_versao_conferir() where not passou) as sondas_reprovadas;
