/* =============================================================================
   119 · O CULTO EXTRA NO DIA QUE JÁ TEM CULTO

   26/11/2026. Só de Escalas.

   O Arthur: "Adicione avulsamente no sistema a escala do dia 28 para o culto
   das mulheres as 10h da manhã" e "eu quero o sistema 100% para poder
   escalar as pessoas lá". O sábado 28/11 já tem o Follow, às 19h.

   ATÉ AQUI: evento só em dia sem culto (54, 98), porque a escala é UM DIA
   POR DATA e o evento da equipe ganhava do culto do dia na tela, no salvar
   e no robô (56, 61, 82b).

   A PARTIR DAQUI: evento num domingo ou sábado, COM HORA, é um culto a mais.
   A tela o guarda fora do dia por data (lib/culto-extra.ts, lib/ponte.ts) e
   o dia grava sempre no culto regular. Aqui, o banco acompanha:

     · `criar_evento`: aceita domingo e sábado quando tem hora; sem hora, a
       recusa de sempre (DIA_DE_CULTO). Fora deles, nada muda;
     · `culto_guarda`: a mesma regra direto na tabela, e o culto regular de
       domingo ou sábado nasce mesmo com um extra no dia (DIA_TEM_EVENTO
       fica só para os outros dias);
     · `salvar_dia` (o robô): em domingo e sábado grava no culto regular,
       nunca no extra (o evento com hora).

   Corpos extraídos da 98 (criar_evento, culto_guarda) e da 66 (salvar_dia);
   só os trechos marcados "119" mudam.

   A RÉGUA. A 118 (a reserva da Virada) ainda pode não ter rodado. Esta
   migração não depende dela: roda com o banco na 117 ou na 118, e só entra
   na régua (`schema_versao`) quando a 118 já estiver lá. Se a 118 rodar
   depois, rode esta de novo: ela é idempotente.

   ORDEM:  ... 117 → (118) → 119
   ============================================================================= */

do $tranca$
declare v_max int;
begin
  if to_regclass('public.schema_versao') is not null then
    select max(n) into v_max from public.schema_versao;
    if v_max is not null and v_max > 119 and to_regprocedure('public.exige_versao_ate(int)') is not null then
      perform public.exige_versao_ate(119);
    end if;
    if not exists (select 1 from public.schema_versao where n = 117) then
      raise exception 'FALTA A 117: rode antes a 117 (supabase/117-o-reenvio-da-ficha-nao-apaga-o-preco.sql). Nada foi mudado.';
    end if;
  end if;
  if to_regprocedure('public.criar_evento(uuid,date,text,time without time zone)') is null then
    raise exception 'FALTA A 54/98: criar_evento nao existe. Nada foi mudado.';
  end if;
end $tranca$;

begin;

-- =========================================================================
-- 1 · criar_evento: domingo e sábado aceitam evento COM HORA
-- =========================================================================
create or replace function public.criar_evento(
  p_equipe uuid, p_data date, p_nome text, p_inicio time default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare v_id uuid; v_nome text := btrim(coalesce(p_nome, '')); v_ocupa text;
begin
  if not lidera_equipe(p_equipe) then
    return jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
  end if;
  if p_data is null then
    return jsonb_build_object('ok', false, 'erro', 'FALTA_DATA');
  end if;
  if length(v_nome) < 2 then
    return jsonb_build_object('ok', false, 'erro', 'FALTA_NOME');
  end if;
  if p_data < current_date then
    return jsonb_build_object('ok', false, 'erro', 'DATA_NO_PASSADO');
  end if;

  /* O LIMITE DO MODELO, DITO EM VOZ ALTA (a 54 explica inteiro): a escala é
     UM DIA POR DATA. Evento em dia de culto precisaria de dois conjuntos de
     postos na mesma data, e o modelo não sabe dizer isso. */
  /* 98: todo sábado é Follow (Arthur, 30/09/2026); antes, o primeiro
     sábado do mês ficava de fora e recebia evento */
  /* 119 · EVENTO EM DIA DE CULTO, COM HORA, É UM CULTO A MAIS (26/11/2026).
     O Arthur pediu o Culto das Mulheres no sábado do Follow, às 10h. A tela
     guarda esse culto FORA do dia por data (lib/culto-extra.ts), e o dia
     grava sempre no culto regular (salvar_dia, abaixo, e lib/db.ts). Então o
     limite acima deixa de valer QUANDO o evento tem hora: é ela que separa
     os dois cultos. Sem hora, a recusa de sempre. Fora de domingo e sábado,
     nada muda. */
  if extract(dow from p_data) in (0, 6) and p_inicio is null then
    return jsonb_build_object('ok', false, 'erro', 'DIA_DE_CULTO');
  end if;
  if extract(dow from p_data) not in (0, 6)
     and exists (select 1 from cultos c where c.data = p_data and c.evento is null) then
    return jsonb_build_object('ok', false, 'erro', 'JA_TEM_CULTO');
  end if;

  /* e o mesmo limite vale entre dois EVENTOS, que era o buraco da 54 */
  select c.evento into v_ocupa from cultos c
   where c.data = p_data and c.equipe_id = p_equipe and c.evento is not null limit 1;
  if v_ocupa is not null then
    return jsonb_build_object('ok', false, 'erro', 'JA_TEM_EVENTO', 'ocupa', v_ocupa);
  end if;

  insert into cultos (data, evento, equipe_id, inicio)
       values (p_data, v_nome, p_equipe, p_inicio)
    returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'data', p_data, 'nome', v_nome);
exception
  /* a checagem acima resolve o caso normal; esta pega a CORRIDA, dois
     organizadores da mesma área cadastrando no mesmo segundo */
  when unique_violation then
    return jsonb_build_object('ok', false, 'erro', 'JA_TEM_EVENTO',
      'ocupa', (select c.evento from cultos c
                 where c.data = p_data and c.equipe_id = p_equipe
                   and c.evento is not null limit 1));
  when check_violation then
    return jsonb_build_object('ok', false, 'erro', 'REGRA', 'regra', SQLERRM);
end $fn$;

-- =========================================================================
-- 2 · culto_guarda: a mesma regra direto na tabela
-- =========================================================================
CREATE OR REPLACE FUNCTION public.culto_guarda()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_tem_culto boolean;
begin
  /* QUEM ESTE GUARDA PEGA (a explicação inteira está na 54).

     `current_setting('role')` e não `current_user`: dentro de uma função
     `security definer`, `current_user` é o DONO da função, nunca quem
     chamou. O GUC `role` é a assinatura do PostgREST, que faz `set role
     authenticated` antes de cada requisição, e volta a `none` no `reset
     role` — então manutenção legítima não é travada. */
  if coalesce(current_setting('role', true), '') <> 'authenticated' then
    return case when TG_OP = 'DELETE' then old else new end;
  end if;

  if TG_OP = 'DELETE' then
    if old.evento is null and not lidera_tudo() then
      raise exception 'CULTO_REGULAR_SO_ORGANIZADOR_GERAL: apagar o culto de % derruba a escala de todos os ministerios.', old.data
        using errcode = 'insufficient_privilege';
    end if;
    if old.evento is not null and not lidera_equipe(old.equipe_id) then
      raise exception 'EVENTO_DE_OUTRO_MINISTERIO: % nao e do seu ministerio.', old.evento
        using errcode = 'insufficient_privilege';
    end if;
    return old;
  end if;

  if TG_OP = 'UPDATE' then
    /* ================================================================ 69 ===
       A LINHA QUE O DELETE E O INSERT TÊM E O UPDATE NÃO TINHA.

       Os dois outros ramos recusam mexer em evento de outro ministério com
       esta mesma condição, escrita com estas mesmas palavras. O UPDATE
       vigiava só TRANSIÇÕES (virar evento, deixar de ser, trocar de dono) —
       e mudar o conteúdo de um evento alheio não é transição nenhuma.

       Medido em 21/09/2026: o organizador do Louvor enxergava 3 cultos e
       escrevia em 7, apagando a observação interna dos eventos do Kids, da
       Livraria, da Mídia e do Connect. */
    if old.evento is not null and not lidera_equipe(old.equipe_id) then
      raise exception 'EVENTO_DE_OUTRO_MINISTERIO: % nao e do seu ministerio.', old.evento
        using errcode = 'insufficient_privilege';
    end if;

    /* A TRANSIÇÃO é o que se nega. Virar evento, deixar de ser evento, ou
       trocar de dono: cada uma exige quem de direito. */
    if old.evento is null and new.evento is not null and not lidera_tudo() then
      raise exception 'CULTO_REGULAR_NAO_VIRA_EVENTO: o culto de % e da igreja inteira.', old.data
        using errcode = 'insufficient_privilege';
    end if;
    if old.evento is not null and new.evento is null and not lidera_tudo() then
      raise exception 'EVENTO_NAO_VIRA_CULTO_REGULAR: isso transformaria % num culto da igreja.', old.evento
        using errcode = 'insufficient_privilege';
    end if;
    if old.equipe_id is distinct from new.equipe_id
       and not (lidera_equipe(old.equipe_id) and lidera_equipe(new.equipe_id)) then
      raise exception 'EVENTO_NAO_TROCA_DE_DONO: so quem lidera os dois ministerios.'
        using errcode = 'insufficient_privilege';
    end if;

    /* ================================================================ 56 ===
       E O CONTEÚDO DO CULTO REGULAR TAMBÉM, QUE ERA O BURACO.

       Vigiar só a transição deixava de fora o caso mais simples e mais
       provável: o líder do Louvor mudando a data ou o horário do domingo.
       `escalacoes.culto_id` aponta para esta linha, então isso arrasta a
       escala de todos os ministérios daquele dia.

       Evento continua livre para o dono: `criar_evento`/`apagar_evento` já
       exigem `lidera_equipe`, e a linha acima protege a troca de dono.

       Não listo coluna por coluna de propósito. Coluna nova em `cultos` é
       do domingo da igreja até prova em contrário, e a lista fechada seria
       a primeira coisa a ficar para trás — foi assim que `tipos` deixou 15
       postos sumirem por meses (migração 53). */
    /* 69 · A LISTA FECHADA VIROU A LINHA INTEIRA.

       O comentário acima diz, em 20/09: "Não listo coluna por coluna de
       propósito [...] a lista fechada seria a primeira coisa a ficar para
       trás". E logo abaixo listava quatro colunas. `ensaio_em` já tinha
       ficado de fora: `update cultos set ensaio_em = '2030-01-01'` passava.

       `old is distinct from new` compara a linha toda. Coluna nova em
       `cultos` passa a ser protegida no dia em que nasce, sem ninguém
       lembrar.

       ================================================================ 78 ===
       E A FRASE QUE VINHA AQUI ERA FALSA. Estava escrito: "o `on conflict do
       update set data = excluded.data` de `salvar_dia` continua passando,
       porque ali nada muda de verdade." Não continua. Era raciocínio, não
       medição, e custou a função principal do app.

       `cultos.tipo` é `GENERATED ALWAYS`. Num gatilho BEFORE, o Postgres
       ainda não calculou as colunas geradas: `new.tipo` é sempre NULL
       enquanto `old.tipo` vem preenchido. Então `old is distinct from new` é
       VERDADE em toda atualização de `cultos`, inclusive na que não muda
       nada.

       Medido em 21/09, como o organizador do Louvor, num domingo que já
       estava no calendário:

           salvar_dia(louvor, 2026-10-04, ...)
             -> CULTO_REGULAR_SO_ORGANIZADOR_GERAL: mudar o culto de
                2026-10-04 muda a escala de todos os ministerios daquele dia.

       Quer dizer: com a 69 aplicada e sem esta, NENHUM organizador de área
       consegue salvar a escala de domingo nenhum. Só quem organiza a igreja
       inteira. O app inteiro é isso.

       A comparação passa a tirar as colunas GERADAS dos dois lados, e a
       lista vem do catálogo — não escrita à mão, pelo mesmo motivo que a
       linha inteira entrou no lugar das quatro colunas. E é correta por
       construção: coluna gerada é função das outras, então se as outras são
       iguais, ela é igual. */
    if old.evento is null and not lidera_tudo()
       and (to_jsonb(old) - colunas_geradas('public.cultos'::regclass))
           is distinct from
           (to_jsonb(new) - colunas_geradas('public.cultos'::regclass)) then
      raise exception 'CULTO_REGULAR_SO_ORGANIZADOR_GERAL: mudar o culto de % muda a escala de todos os ministerios daquele dia.', old.data
        using errcode = 'insufficient_privilege';
    end if;

    return new;
  end if;

  /* ------------------------------------------------------------ INSERT --- */
  if new.evento is not null then
    if new.equipe_id is null then
      raise exception 'EVENTO_SEM_MINISTERIO: evento e de um ministerio so.'
        using errcode = 'not_null_violation';
    end if;
    if not lidera_equipe(new.equipe_id) then
      raise exception 'EVENTO_DE_OUTRO_MINISTERIO: % nao e do seu ministerio.', new.evento
        using errcode = 'insufficient_privilege';
    end if;
    if new.data < current_date then
      raise exception 'DATA_NO_PASSADO: % ja passou.', new.data
        using errcode = 'check_violation';
    end if;
    /* DIA DE CULTO NÃO RECEBE EVENTO (a 54 explica os dois lados). A regra é
       sobre o CALENDÁRIO e não sobre o que já existe, porque o culto regular
       só nasce quando o líder salva o domingo. */
    /* 119 · com hora, o evento em domingo ou sábado é um culto a mais (ver
       `criar_evento`). Sem hora, a recusa de sempre. */
    if extract(dow from new.data) = 0 and new.inicio is null then
      raise exception 'DIA_DE_CULTO: % e domingo, e domingo ja tem culto. Evento esporadico e para dia sem culto.', new.data
        using errcode = 'check_violation';
    end if;
    /* 98: todo sábado é Follow (Arthur, 30/09/2026). Até aqui o primeiro
       sábado do mês ficava de fora (`day > 7`) e recebia evento. */
    if extract(dow from new.data) = 6 and new.inicio is null then
      raise exception 'DIA_DE_CULTO: % e sabado de Follow. Evento esporadico e para dia sem culto.', new.data
        using errcode = 'check_violation';
    end if;
    if extract(dow from new.data) not in (0, 6) then
      select exists (select 1 from cultos c where c.data = new.data and c.evento is null)
        into v_tem_culto;
      if v_tem_culto then
        raise exception 'JA_TEM_CULTO: % ja tem culto marcado.', new.data
          using errcode = 'check_violation';
      end if;
    end if;

    /* ================================================================ 56 ===
       UM DIA É UM DIA, E ISSO PRECISA SER DITO ANTES DO ÍNDICE.

       O índice único abaixo é quem garante de verdade. Esta checagem existe
       só para a frase: violação de índice chega na tela como
       `23505 duplicate key value violates unique constraint "ux_..."`, que
       não diz a ninguém o que fazer. Aqui a pessoa lê o nome do evento que
       já está lá e entende que precisa escolher outro dia. */
    if exists (select 1 from cultos c
                where c.data = new.data and c.equipe_id = new.equipe_id
                  and c.evento is not null) then
      raise exception 'JA_TEM_EVENTO: % ja tem "%" marcado para este ministerio, e a escala e um dia por data.',
        new.data, (select c.evento from cultos c
                    where c.data = new.data and c.equipe_id = new.equipe_id
                      and c.evento is not null limit 1)
        using errcode = 'unique_violation';
    end if;

  elsif not sou_lider() then
    raise exception 'SEM_PERMISSAO' using errcode = 'insufficient_privilege';

  else
    /* ================================================================ 69 ===
       O RECÍPROCO DE `JA_TEM_CULTO`, QUE FALTAVA.

       O ramo do evento, logo acima, recusa criar evento em dia que já tem
       culto regular. Não havia o contrário: criar CULTO REGULAR num dia que
       já tem evento passava, e o dia ficava com dois.

       É exatamente o culto fantasma que a migração 61 existe para consertar,
       entrando por outra porta: `idDoCulto` (lib/ponte.ts) e `salvar_dia`
       preferem o evento, então a escala fica gravada numa linha e a tela
       aponta para a outra. A 56 já escreveu a regra — "um dia é um dia" — e
       aplicou num sentido só. */
    /* 119 · em domingo e sábado o evento COM HORA é um culto a mais, e o
       culto da igreja daquele dia nasce normalmente ao lado dele */
    if exists (select 1 from cultos c where c.data = new.data and c.evento is not null
                and not (extract(dow from new.data) in (0, 6) and c.inicio is not null)) then
      raise exception 'DIA_TEM_EVENTO: % ja tem "%" marcado. Um dia e um dia: ou o culto da igreja, ou o evento.',
        new.data, (select c.evento from cultos c
                    where c.data = new.data and c.evento is not null
                    order by c.id limit 1)
        using errcode = 'unique_violation';
    end if;
  end if;
  return new;
end $function$;

-- =========================================================================
-- 3 · salvar_dia (o robô): em domingo e sábado, sempre o culto regular
-- =========================================================================
CREATE OR REPLACE FUNCTION public.salvar_dia(p_equipe uuid, p_data date, p_obs text, p_slots jsonb, p_plantao uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_culto uuid; r record;
begin
  if p_equipe is null then raise exception 'salvar_dia sem ministerio'; end if;

  /* ---- AS SEIS ÚNICAS LINHAS QUE ESTA MIGRAÇÃO MUDA (61) --------------

     O EVENTO DESTA EQUIPE VEM PRIMEIRO. Sem esta busca, uma data que tem
     evento e não tem culto regular não conflitava com o índice parcial, e o
     `insert` abaixo criava uma SEGUNDA linha regular naquela data — culto
     fantasma, escala gravada no lugar errado, e a tela do líder travada
     naquele dia por `.maybeSingle()` recebendo duas linhas. */
  select c.id into v_culto
    from cultos c
   where c.data = p_data and c.evento is not null and c.equipe_id = p_equipe
     /* 119 · em domingo e sábado, o evento COM HORA é um culto a mais: o dia
        é o culto regular */
     and not (extract(dow from p_data) in (0, 6) and c.inicio is not null)
   order by c.id
   limit 1;

  if v_culto is null then
    insert into cultos (data) values (p_data)
      on conflict (data) where evento is null do update set data = excluded.data
      returning id into v_culto;
    if v_culto is null then
      select id into v_culto from cultos where data = p_data and evento is null;
    end if;
  end if;

  /* ===================================================================
     66 · A ÚNICA ADIÇÃO DESTE ARQUIVO: A JANELA ENTRE LER E ESCREVER.

     `salvar_dia` APAGA a escala da equipe naquele culto e regrava. O robô
     (`app/api/cron/route.ts:328`) é o único chamador, e ele só chega aqui
     depois de decidir que NENHUM dia do mês tem gente (`decisaoDoRobo`). O
     comentário da rota diz, com todas as letras, que a gravação por cima só
     é segura por causa dessa decisão.

     O furo é que a decisão foi tomada ANTES. Entre a leitura do estado e o
     `salvar_dia` do último dia passam `gerarMes` (medido: 206 ms no Louvor,
     6,5 s num caso de 40 postos) e um ida-e-volta ao banco POR DIA, em
     série. Medido no Louvor: ~850 ms de janela. Quem salvar pela tela dentro
     dela é apagado, e a rota responde HTTP 200 com zero falhas — inclusive
     quando a linha apagada estava `fixo = true` e `confirmado`, que é a
     promessa de "não mexe".

     E a janela não cai às 3 da manhã, como seis comentários deste
     repositório diziam: `vercel.json` agenda `0 12 * * *`, que é 09:00 em
     Brasília. Às 9h do dia 26 o líder ESTÁ no app.

     A guarda vai aqui dentro, e não na rota, porque aqui ela é conferida
     DENTRO da transação que escreve: não existe janela entre conferir e
     gravar. A condição é idêntica à que a rota usa (`montados`): escalação
     desta equipe COM voluntário. Vaga sem gente não conta, igual lá.

     Consequência assumida: o robô passa a recusar o dia em vez de
     sobrescrevê-lo, o erro entra em `errosDoDia`, e o líder é avisado. O dia
     fica com o que ELE pôs, que é o que ele queria.
     =================================================================== */
  if exists (select 1 from escalacoes e
               join funcoes f on f.id = e.funcao_id
              where e.culto_id = v_culto and f.equipe_id = p_equipe
                and e.voluntario_id is not null) then
    raise exception 'Alguem montou % enquanto eu trabalhava, e eu nao passo por cima: o dia ficou como essa pessoa deixou.', p_data
      using errcode = 'raise_exception';
  end if;

  insert into culto_obs (culto_id, equipe_id, obs)
    values (v_culto, p_equipe, coalesce(p_obs, ''))
  on conflict (culto_id, equipe_id) do update set obs = excluded.obs;

  for r in
    select (x ->> 'funcao_id')::uuid fid,
           (x ->> 'voluntario_id')::uuid vid,
           coalesce(x ->> 'status', 'pendente')::status_escala st,
           coalesce((x ->> 'fixo')::boolean, false) fx,
           coalesce((x ->> 'primeira_vez')::boolean, false) pv
      from jsonb_array_elements(coalesce(p_slots, '[]'::jsonb)) x
  loop
    if not exists (select 1 from funcoes where id = r.fid and equipe_id = p_equipe) then
      raise exception 'funcao de outro ministerio'; end if;
    if not exists (select 1 from voluntarios where id = r.vid and equipe_id = p_equipe) then
      raise exception 'voluntario de outro ministerio'; end if;

    insert into escalacoes (culto_id, funcao_id, voluntario_id, status, fixo, primeira_vez)
      values (v_culto, r.fid, r.vid, r.st, r.fx, r.pv)
    on conflict (culto_id, funcao_id) do update
      set voluntario_id = excluded.voluntario_id,
          fixo          = excluded.fixo,
          primeira_vez  = excluded.primeira_vez,
          status        = case when escalacoes.voluntario_id is distinct from excluded.voluntario_id
                               then excluded.status else escalacoes.status end,
          respondido_em = case when escalacoes.voluntario_id is distinct from excluded.voluntario_id
                               then null else escalacoes.respondido_em end;
  end loop;

  delete from escalacoes e using funcoes f
   where f.id = e.funcao_id and e.culto_id = v_culto and f.equipe_id = p_equipe
     and not exists (select 1 from jsonb_array_elements(coalesce(p_slots,'[]'::jsonb)) x
                      where (x ->> 'funcao_id')::uuid = e.funcao_id);

  delete from plantoes p using voluntarios v
   where p.voluntario_id = v.id and p.culto_id = v_culto and v.equipe_id = p_equipe
     and not (p.voluntario_id = any (coalesce(p_plantao, '{}'::uuid[])));

  insert into plantoes (culto_id, voluntario_id)
  select v_culto, v.id from unnest(coalesce(p_plantao, '{}'::uuid[])) x
    join voluntarios v on v.id = x and v.equipe_id = p_equipe
  on conflict do nothing;

  return v_culto;
end $function$;

-- =========================================================================
-- A CONFERÊNCIA (tudo que ela monta é desfeito)
-- =========================================================================
do $conf$
declare
  falhas text[] := '{}';
  v_sab date; v_eq uuid; v_r jsonb; v_extra uuid; v_regular uuid; v_dia uuid;
  montou boolean := false;
begin
  /* um sábado no futuro sem culto nenhum: a conferência não encosta em dado real */
  select min(d)::date into v_sab from generate_series(current_date + 7, current_date + 800, '1 day') d
   where extract(dow from d) = 6 and not exists (select 1 from cultos c where c.data = d::date);

  begin
    insert into equipes (nome, slug, ordem) values ('CONF119 Teste', 'conf119-teste', 999) returning id into v_eq;
    insert into lideres (email, equipe_id) values ('conf119@exemplo.invalid', v_eq);
    montou := true;
    set local role authenticated;
    perform set_config('request.jwt.claims', '{"email":"conf119@exemplo.invalid","role":"authenticated"}', true);

    /* 1 · sem hora, o sábado continua recusado (pela tabela e pela função) */
    begin
      insert into cultos (data, evento, equipe_id) values (v_sab, 'CONF119 direto', v_eq);
      falhas := falhas || format('o guarda aceitou evento SEM HORA no sabado %s', v_sab)::text;
    exception when others then
      if position('DIA_DE_CULTO' in sqlerrm) = 0 then
        falhas := falhas || ('o guarda recusou o evento sem hora por outro motivo: ' || sqlerrm)::text; end if;
    end;
    v_r := public.criar_evento(v_eq, v_sab, 'CONF119 sem hora', null);
    if coalesce(v_r->>'erro', '') <> 'DIA_DE_CULTO' then
      falhas := falhas || format('criar_evento aceitou o sabado %s sem hora: %s', v_sab, v_r::text); end if;

    /* 2 · com hora, entra como culto a mais */
    v_r := public.criar_evento(v_eq, v_sab, 'CONF119 Culto das Mulheres', '10:00');
    if coalesce((v_r->>'ok')::boolean, false) is not true then
      falhas := falhas || format('criar_evento recusou o culto extra com hora: %s', v_r::text);
    else
      v_extra := (v_r->>'id')::uuid;
    end if;

    /* 3 · e o culto regular do sábado nasce ao lado dele */
    begin
      insert into cultos (data) values (v_sab) returning id into v_regular;
    exception when others then
      falhas := falhas || ('o culto regular do sabado nao nasceu ao lado do extra: ' || sqlerrm)::text;
    end;
    reset role;

    /* 4 · o robô (salvar_dia) grava no regular, nunca no extra */
    if v_regular is not null then
      v_dia := public.salvar_dia(v_eq, v_sab, 'CONF119', '[]'::jsonb, '{}'::uuid[]);
      if v_dia is distinct from v_regular then
        falhas := falhas || format('salvar_dia gravou em %s, e o regular e %s (o extra e %s)', v_dia, v_regular, v_extra); end if;
    end if;
    raise exception 'CONF119_DESFAZ';
  exception when others then
    if sqlerrm <> 'CONF119_DESFAZ' then
      falhas := falhas || ('o cenario nao montou: ' || sqlerrm)::text;
    end if;
  end;

  if exists (select 1 from equipes where slug = 'conf119-teste')
     or exists (select 1 from lideres where email = 'conf119@exemplo.invalid') then
    falhas := falhas || 'o cenario de teste ficou no banco'::text; end if;

  if array_length(falhas, 1) > 0 then
    raise exception E'119 REPROVOU:\n  - %', array_to_string(falhas, E'\n  - ');
  end if;
  raise notice 'OK 119 · conferencia: no sabado % o evento sem hora e recusado (tabela e funcao), o culto extra com hora entra, o culto regular nasce ao lado e o salvar_dia grava no regular. Cenario desfeito.', to_char(v_sab, 'DD/MM/YYYY');
end $conf$;

do $sonda$ begin
  if to_regclass('public.schema_sonda') is not null then
    insert into public.schema_sonda (n, caso, alvo, procura) values
      (119, '119 · criar_evento aceita o culto extra com hora', 'criar_evento', 'p_inicio is null'),
      (119, '119 · o guarda aceita evento com hora em dia de culto', 'culto_guarda', 'new.inicio is null'),
      (119, '119 · salvar_dia grava no culto regular em dia de culto', 'salvar_dia', 'c.inicio is not null')
    on conflict (n, caso) do update set alvo = excluded.alvo, procura = excluded.procura;
  end if;
end $sonda$;

/* só entra na régua com a 118 lá (ver o cabeçalho) */
insert into public.schema_versao (n, arquivo)
  select 119, '119-o-culto-extra-no-dia-de-culto.sql'
   where exists (select 1 from public.schema_versao where n = 118)
  on conflict (n) do nothing;

commit;

notify pgrst, 'reload schema';

/* o que o editor mostra */
select '119' as versao,
       exists (select 1 from public.schema_versao where n = 119) as na_regua,
       (select count(*) from cultos c where c.evento is not null and c.data >= current_date
          and extract(dow from c.data) in (0, 6)) as cultos_extras_futuros;
