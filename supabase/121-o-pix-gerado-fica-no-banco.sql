/* =============================================================================
   121 · O PIX GERADO FICA NO BANCO

   30/11/2026. Só do Follow Camp.

   O Arthur, depois da conferência com o extrato: "Temos que criar um
   controle mais reforçado pra isso", "pro sistema ser mais inteligente".

   O BURACO. A página pessoal gera o Pix no navegador (código FC27 no txid)
   e o banco só ficava sabendo dele quando a pessoa tocava em "Paguei". Quem
   pagava e não avisava sumia: o Pix caía na conta da igreja, sem o código no
   extrato da Stone, e ficava igual a uma oferta. Foi o caso de 30/11 (o
   código só apareceu no comprovante de quem pagou).

   A PARTIR DAQUI:
     · followcamp.pix_gerados: todo Pix que a página pessoal mostra, com o
       código, a ficha, o valor e a hora. Gravado na hora em que aparece na
       tela, antes de qualquer "Paguei";
     · fc27_pix_gerado e fc27_pix_cancelar (chave de serviço, pela rota da
       página pessoal): grava e cancela, sempre pelo token da ficha;
     · fc27_pix_pendente (chave de serviço): o último Pix gerado e não
       avisado, das últimas 48 horas, para a página perguntar "já pagou?" em
       qualquer aparelho;
     · fc27_pix_gerados (administração): a lista para conferir com o extrato,
       com o pagamento ligado pelo código quando a pessoa avisou.

   NADA AQUI CONFERE PAGAMENTO. Gerar um Pix não é pagar: o que entra no
   balanço continua sendo só o conferido no extrato.

   A RÉGUA. Como a 120: roda com o banco na 117 em diante e só entra na régua
   (`schema_versao`) quando a 120 estiver lá. É idempotente.

   ORDEM:  ... 117 → (118) → (119) → 120 → 121
   ============================================================================= */

do $tranca$
declare v_max int;
begin
  if to_regclass('public.schema_versao') is not null then
    select max(n) into v_max from public.schema_versao;
    if v_max is not null and v_max > 121 and to_regprocedure('public.exige_versao_ate(int)') is not null then
      perform public.exige_versao_ate(121);
    end if;
    if not exists (select 1 from public.schema_versao where n = 117) then
      raise exception 'FALTA A 117: rode antes a 117. Nada foi mudado.';
    end if;
  end if;
  if to_regclass('followcamp.leitores') is null then
    raise exception 'FALTA A 120: rode antes a 120 (supabase/120-o-balanco-do-follow-camp-para-os-lideres.sql). Nada foi mudado.';
  end if;
end $tranca$;

begin;

-- =========================================================================
-- 1 · o Pix que a página pessoal mostrou
-- =========================================================================
create table if not exists followcamp.pix_gerados (
  codigo       text primary key,
  ficha_id     uuid not null references followcamp.fichas(id) on delete cascade,
  valor        numeric(10,2) not null,
  meio         text not null default 'pixdireto',
  criado_em    timestamptz not null default now(),
  cancelado_em timestamptz,
  constraint pix_gerados_codigo_ok check (codigo ~ '^FC27[A-HJ-NP-Z2-9]{8}$'),
  constraint pix_gerados_valor_ok check (valor > 0 and valor <= 10000 and valor = round(valor, 2)),
  constraint pix_gerados_meio_ok check (meio in ('pixdireto', 'cartaoLink'))
);
create index if not exists pix_gerados_ficha on followcamp.pix_gerados (ficha_id, criado_em desc);
alter table followcamp.pix_gerados enable row level security;
revoke all on followcamp.pix_gerados from public, anon, authenticated;
comment on table followcamp.pix_gerados is
  '121 · todo Pix que a pagina pessoal mostrou (codigo FC27 no txid), gravado antes do Paguei. Gerar nao e pagar: nada aqui entra no balanco.';

/* a ficha viva do token, ou nulo */
create or replace function followcamp.ficha_do_token(p_token text)
returns uuid language sql stable security definer set search_path = followcamp, public as $fn$
  select f.id from followcamp.fichas f
   where p_token ~ '^[0-9a-f]{24}$' and f.token = p_token and f.cancelada_em is null
$fn$;
revoke all on function followcamp.ficha_do_token(text) from public, anon, authenticated;

-- =========================================================================
-- 2 · a página pessoal grava, cancela e pergunta (chave de serviço)
-- =========================================================================
create or replace function public.fc27_pix_gerado(p jsonb)
returns jsonb language plpgsql security definer set search_path = followcamp, public as $fn$
declare
  v_ficha uuid := followcamp.ficha_do_token(p ->> 'token');
  v_codigo text := upper(replace(coalesce(p ->> 'codigo', ''), '-', ''));
  v_meio text := coalesce(nullif(p ->> 'meio', ''), 'pixdireto');
  v_valor numeric;
  v_dono uuid;
begin
  if v_ficha is null then return jsonb_build_object('ok', false, 'erro', 'LINK_INVALIDO'); end if;
  if v_codigo !~ '^FC27[A-HJ-NP-Z2-9]{8}$' then return jsonb_build_object('ok', false, 'erro', 'CODIGO_INVALIDO'); end if;
  if v_meio not in ('pixdireto', 'cartaoLink') then return jsonb_build_object('ok', false, 'erro', 'MEIO_INVALIDO'); end if;
  begin
    v_valor := (p ->> 'valor')::numeric;
  exception when others then v_valor := null;
  end;
  if v_valor is null or v_valor <= 0 or v_valor > 10000 or v_valor <> round(v_valor, 2) then
    return jsonb_build_object('ok', false, 'erro', 'VALOR_INVALIDO');
  end if;
  insert into followcamp.pix_gerados (codigo, ficha_id, valor, meio) values (v_codigo, v_ficha, v_valor, v_meio)
  on conflict (codigo) do nothing;
  /* o mesmo código duas vezes é a mesma tela; de outra ficha, nunca */
  select ficha_id into v_dono from followcamp.pix_gerados where codigo = v_codigo;
  if v_dono is distinct from v_ficha then return jsonb_build_object('ok', false, 'erro', 'CODIGO_DE_OUTRA_FICHA'); end if;
  return jsonb_build_object('ok', true);
end $fn$;

create or replace function public.fc27_pix_cancelar(p jsonb)
returns jsonb language plpgsql security definer set search_path = followcamp, public as $fn$
declare v_ficha uuid := followcamp.ficha_do_token(p ->> 'token');
begin
  if v_ficha is null then return jsonb_build_object('ok', false, 'erro', 'LINK_INVALIDO'); end if;
  update followcamp.pix_gerados set cancelado_em = now()
   where codigo = upper(replace(coalesce(p ->> 'codigo', ''), '-', '')) and ficha_id = v_ficha and cancelado_em is null;
  return jsonb_build_object('ok', true);
end $fn$;

/* o último Pix gerado e não avisado (nem cancelado) das últimas 48 horas */
create or replace function public.fc27_pix_pendente(p_token text)
returns jsonb language plpgsql stable security definer set search_path = followcamp, public as $fn$
declare v_ficha uuid := followcamp.ficha_do_token(p_token); x followcamp.pix_gerados;
begin
  if v_ficha is null then return jsonb_build_object('ok', false, 'erro', 'LINK_INVALIDO'); end if;
  select * into x from followcamp.pix_gerados g
   where g.ficha_id = v_ficha and g.cancelado_em is null and g.criado_em > now() - interval '48 hours'
     and not exists (select 1 from followcamp.pagamentos pg where pg.codigo = g.codigo and pg.apagado_em is null)
   order by g.criado_em desc limit 1;
  return jsonb_build_object('ok', true, 'pix', case when x.codigo is null then null else
    jsonb_build_object('codigo', x.codigo, 'valor', x.valor, 'meio', x.meio, 'criado_em', x.criado_em) end);
end $fn$;

do $g$ begin
  execute 'revoke all on function public.fc27_pix_gerado(jsonb) from public, anon, authenticated';
  execute 'revoke all on function public.fc27_pix_cancelar(jsonb) from public, anon, authenticated';
  execute 'revoke all on function public.fc27_pix_pendente(text) from public, anon, authenticated';
  execute 'grant execute on function public.fc27_pix_gerado(jsonb) to service_role';
  execute 'grant execute on function public.fc27_pix_cancelar(jsonb) to service_role';
  execute 'grant execute on function public.fc27_pix_pendente(text) to service_role';
exception when undefined_object then null;
end $g$;

-- =========================================================================
-- 3 · a lista da administração, para conferir com o extrato
-- =========================================================================
create or replace function public.fc27_pix_gerados(p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = demandas, followcamp, public as $fn$
declare m demandas.membros;
begin
  m := demandas.quem(p_token);
  if m.id is null then return jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO'); end if;
  if m.papel <> 'admin' then return jsonb_build_object('ok', false, 'erro', 'SO_ADMIN'); end if;
  return jsonb_build_object('ok', true, 'gerados', coalesce((
    select jsonb_agg(jsonb_build_object(
             'codigo', g.codigo, 'ficha_id', g.ficha_id, 'campista', f.campista, 'valor', g.valor, 'meio', g.meio,
             'criado_em', g.criado_em, 'cancelado_em', g.cancelado_em,
             'pagamento_id', (select pg.id from followcamp.pagamentos pg
                               where pg.codigo = g.codigo and pg.apagado_em is null order by pg.criado_em limit 1))
           order by g.criado_em desc)
      from followcamp.pix_gerados g join followcamp.fichas f on f.id = g.ficha_id
     where g.criado_em > now() - interval '90 days'), '[]'::jsonb));
end $fn$;
revoke all on function public.fc27_pix_gerados(text) from public;
grant execute on function public.fc27_pix_gerados(text) to anon, authenticated;

do $porta$ begin
  if to_regclass('public.porta_publica') is null then
    raise notice 'PULEI o inventario: este banco nao tem porta_publica (falta a 77).';
    return;
  end if;
  insert into porta_publica (funcao, motivo, n) values
    ('fc27_pix_gerados(p_token text)',
     'a administracao ve os Pix que a pagina pessoal gerou, para conferir com o extrato; SO_ADMIN para o resto (121).', 121)
  on conflict (funcao) do update set motivo = excluded.motivo, n = excluded.n;
end $porta$;

-- =========================================================================
-- 4 · A CONFERÊNCIA (tudo que ela monta é desfeito)
-- =========================================================================
do $conf$
declare
  falhas text[] := '{}';
  r jsonb; v_tok text := 'c121c121c121c121c121c121'; v_tok2 text := 'c121c121c121c121c121c122';
  v_f uuid; v_f2 uuid; v_adm demandas.membros; s_conf uuid;
begin
  begin
    insert into followcamp.fichas (campista, token, valor, pagamento) values ('CONF121 Campista', v_tok, 697, 'carne') returning id into v_f;
    insert into followcamp.fichas (campista, token, valor, pagamento) values ('CONF121 Outra', v_tok2, 697, 'carne') returning id into v_f2;

    /* 1 · grava pelo token, com o código como a tela mostra (com hífen) */
    r := public.fc27_pix_gerado(jsonb_build_object('token', v_tok, 'codigo', 'FC27-ABCD2345', 'valor', 50, 'meio', 'pixdireto'));
    if (r ->> 'ok') is distinct from 'true' or not exists (select 1 from followcamp.pix_gerados where codigo = 'FC27ABCD2345' and ficha_id = v_f and valor = 50) then
      falhas := falhas || ('nao gravou o Pix gerado: ' || r::text); end if;
    /* 2 · de novo, a mesma tela: ok e sem linha a mais */
    r := public.fc27_pix_gerado(jsonb_build_object('token', v_tok, 'codigo', 'FC27ABCD2345', 'valor', 50));
    if (r ->> 'ok') is distinct from 'true' or (select count(*) from followcamp.pix_gerados where codigo = 'FC27ABCD2345') <> 1 then
      falhas := falhas || 'o mesmo codigo duas vezes nao e a mesma tela'::text; end if;
    /* 3 · o código de uma ficha nunca vai para outra */
    if (public.fc27_pix_gerado(jsonb_build_object('token', v_tok2, 'codigo', 'FC27ABCD2345', 'valor', 50)) ->> 'erro') is distinct from 'CODIGO_DE_OUTRA_FICHA' then
      falhas := falhas || 'outra ficha tomou o codigo'::text; end if;
    /* 4 · o que não passa */
    if (public.fc27_pix_gerado(jsonb_build_object('token', 'ffffffffffffffffffffffff', 'codigo', 'FC27ABCD2346', 'valor', 50)) ->> 'erro') is distinct from 'LINK_INVALIDO'
       or (public.fc27_pix_gerado(jsonb_build_object('token', v_tok, 'codigo', 'FC27ABCD234I', 'valor', 50)) ->> 'erro') is distinct from 'CODIGO_INVALIDO'
       or (public.fc27_pix_gerado(jsonb_build_object('token', v_tok, 'codigo', 'FC27ABCD2347', 'valor', 0)) ->> 'erro') is distinct from 'VALOR_INVALIDO'
       or (public.fc27_pix_gerado(jsonb_build_object('token', v_tok, 'codigo', 'FC27ABCD2347', 'valor', 50.001)) ->> 'erro') is distinct from 'VALOR_INVALIDO'
       or (public.fc27_pix_gerado(jsonb_build_object('token', v_tok, 'codigo', 'FC27ABCD2347', 'valor', 50, 'meio', 'boleto')) ->> 'erro') is distinct from 'MEIO_INVALIDO' then
      falhas := falhas || 'gravou Pix gerado que nao devia'::text; end if;

    /* 5 · o pendente: o último, e some quando a pessoa avisa */
    perform public.fc27_pix_gerado(jsonb_build_object('token', v_tok, 'codigo', 'FC27ABCD2348', 'valor', 120));
    update followcamp.pix_gerados set criado_em = now() - interval '1 minute' where codigo = 'FC27ABCD2345';
    r := public.fc27_pix_pendente(v_tok);
    if (r -> 'pix' ->> 'codigo') is distinct from 'FC27ABCD2348' then
      falhas := falhas || ('o pendente nao e o ultimo gerado: ' || r::text); end if;
    insert into followcamp.pagamentos (pago_em, ficha_id, campista, referente, forma, valor, codigo, conferido, origem)
      values (current_date, v_f, 'CONF121 Campista', 'parcela', 'pix_direto', 120, 'FC27ABCD2348', false, 'site');
    r := public.fc27_pix_pendente(v_tok);
    if (r -> 'pix' ->> 'codigo') is distinct from 'FC27ABCD2345' then
      falhas := falhas || ('o avisado continuou pendente: ' || r::text); end if;
    /* 6 · cancelar tira do pendente; mais de 48 horas também */
    perform public.fc27_pix_cancelar(jsonb_build_object('token', v_tok, 'codigo', 'FC27-ABCD2345'));
    if (public.fc27_pix_pendente(v_tok) -> 'pix') <> 'null'::jsonb then
      falhas := falhas || 'o cancelado continuou pendente'::text; end if;
    perform public.fc27_pix_gerado(jsonb_build_object('token', v_tok, 'codigo', 'FC27ABCD2349', 'valor', 60));
    update followcamp.pix_gerados set criado_em = now() - interval '49 hours' where codigo = 'FC27ABCD2349';
    if (public.fc27_pix_pendente(v_tok) -> 'pix') <> 'null'::jsonb then
      falhas := falhas || 'Pix de mais de 48 horas continuou pendente'::text; end if;
    if (public.fc27_pix_pendente('ffffffffffffffffffffffff') ->> 'erro') is distinct from 'LINK_INVALIDO' then
      falhas := falhas || 'pendente abriu para link que nao existe'::text; end if;

    /* 7 · a administração vê, com o pagamento ligado pelo código */
    select * into v_adm from demandas.membros where papel = 'admin' and ativo limit 1;
    if v_adm.id is null then
      insert into demandas.setores (nome, slug, atende) values ('CONF121 Setor', 'conf121-setor', false) returning id into s_conf;
      insert into demandas.membros (nome, papel, setor_id, token) values ('CONF121 Admin', 'admin', s_conf, 'CONF121ADM') returning * into v_adm;
    end if;
    perform set_config('request.jwt.claims', case when v_adm.token is null
      then jsonb_build_object('email', coalesce(v_adm.auth_email, v_adm.email), 'role', 'authenticated')::text else '' end, true);
    r := public.fc27_pix_gerados(v_adm.token);
    if (r ->> 'ok') is distinct from 'true'
       or not exists (select 1 from jsonb_array_elements(r -> 'gerados') e where e ->> 'codigo' = 'FC27ABCD2348' and e ->> 'pagamento_id' is not null)
       or not exists (select 1 from jsonb_array_elements(r -> 'gerados') e where e ->> 'codigo' = 'FC27ABCD2345' and e ->> 'pagamento_id' is null and e ->> 'cancelado_em' is not null) then
      falhas := falhas || ('a administracao nao viu a lista certa: ' || left(r::text, 300)); end if;
    perform set_config('request.jwt.claims', '{"email":"conf121-fora@exemplo.invalid","role":"authenticated"}', true);
    if (public.fc27_pix_gerados(null) ->> 'ok') = 'true' then
      falhas := falhas || 'a lista abriu para quem nao e administracao'::text; end if;

    /* 8 · nada disto se alcança de fora */
    if has_table_privilege('anon', 'followcamp.pix_gerados', 'select') or has_table_privilege('authenticated', 'followcamp.pix_gerados', 'select')
       or has_function_privilege('anon', 'public.fc27_pix_gerado(jsonb)', 'execute') or has_function_privilege('authenticated', 'public.fc27_pix_gerado(jsonb)', 'execute')
       or has_function_privilege('anon', 'public.fc27_pix_cancelar(jsonb)', 'execute') or has_function_privilege('anon', 'public.fc27_pix_pendente(text)', 'execute')
       or has_function_privilege('anon', 'followcamp.ficha_do_token(text)', 'execute') then
      falhas := falhas || 'o Pix gerado se alcanca de fora sem a chave de servico'::text; end if;

    raise exception 'CONF121_DESFAZ';
  exception when others then
    if sqlerrm <> 'CONF121_DESFAZ' then
      falhas := falhas || ('o cenario nao montou: ' || sqlerrm)::text;
    end if;
  end;

  if exists (select 1 from followcamp.fichas where campista like 'CONF121%')
     or exists (select 1 from followcamp.pix_gerados where codigo like 'FC27ABCD234%')
     or exists (select 1 from demandas.membros where nome = 'CONF121 Admin') then
    falhas := falhas || 'o cenario de teste ficou no banco'::text; end if;

  if array_length(falhas, 1) > 0 then
    raise exception E'121 REPROVOU:\n  - %', array_to_string(falhas, E'\n  - ');
  end if;
  raise notice 'OK 121 · conferencia: o Pix gerado grava pelo token, uma vez, nunca em outra ficha; o pendente e o ultimo nao avisado das ultimas 48 horas; cancelar tira; a administracao ve com o pagamento ligado; nada se alcanca de fora. Cenario desfeito.';
end $conf$;

do $sonda$ begin
  if to_regclass('public.schema_sonda') is not null then
    insert into public.schema_sonda (n, caso, alvo, procura) values
      (121, '121 · o Pix gerado é gravado pelo token da ficha', 'fc27_pix_gerado', 'ficha_do_token'),
      (121, '121 · o código de uma ficha nunca vai para outra', 'fc27_pix_gerado', 'CODIGO_DE_OUTRA_FICHA'),
      (121, '121 · a lista dos Pix gerados é só da administração', 'fc27_pix_gerados', 'SO_ADMIN')
    on conflict (n, caso) do update set alvo = excluded.alvo, procura = excluded.procura;
  end if;
end $sonda$;

/* só entra na régua com a 120 lá (ver o cabeçalho) */
insert into public.schema_versao (n, arquivo)
  select 121, '121-o-pix-gerado-fica-no-banco.sql'
   where exists (select 1 from public.schema_versao where n = 120)
  on conflict (n) do nothing;

commit;

notify pgrst, 'reload schema';

/* o que o editor mostra: só números */
select '121' as versao,
       exists (select 1 from public.schema_versao where n = 121) as na_regua,
       (select count(*) from followcamp.pix_gerados) as pix_gerados,
       (select count(*) from testar_porta_publica() where not passou) as porta_reprovada,
       (select count(*) from schema_versao_conferir() where not passou) as sondas_reprovadas;
