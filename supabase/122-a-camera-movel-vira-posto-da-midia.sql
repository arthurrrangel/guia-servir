/* =============================================================================
   122 · A CÂMERA MÓVEL VIRA POSTO DA MÍDIA

   02/12/2026. Só de Escalas.

   O Arthur: "Precisa implementar no sistema de escalas da multimidia a
   camera movel". Desde o domingo 15/11 a transmissão tem câmera móvel, além
   das duas câmeras de posição e da PTZ, e no áudio da liderança de novembro
   ela entrou como demanda nova da equipe. Não tinha posto: quem opera não
   aparecia na escala, não confirmava e não era cobrado.

   MEDIDO EM PRODUÇÃO em 02/12/2026, antes desta migração (lista pública
   `equipe_funcoes('midia')`):

       1 PROJEÇÃO · 2 ILUMINAÇÃO · 3 EDIÇÃO · 4 FOTO · 5 FILMAGEM · 6 HEAD ·
       7 TRANSMISSÃO (CORTE + PTZ) · 8 TRANSMISSÃO (SOM) · 9 CÂMERA 1 ·
       10 CÂMERA 2 · 11 FILMAGEM 2

   Nenhuma câmera móvel. Todos valem no domingo e no Follow (99).

   O QUE MUDA
     1 · posto novo CÂMERA MÓVEL, logo depois de CÂMERA 2: as câmeras da
         transmissão ficam juntas na escala e na mensagem. Os postos de
         depois (FILMAGEM 2) descem uma casa, sem trocar entre si. O resto
         copia a CÂMERA 2: acontece durante o culto (simultâneo), vale nos
         mesmos cultos e chega na mesma hora.
     2 · o posto entra no grupo do WhatsApp que já recebe a CÂMERA 2
         (Multimídia · Filmagem e Câmeras): sem isso, a parte dele só sairia
         no Multimídia · Geral.
     3 · ninguém fica habilitado no posto: quem opera é a liderança que
         marca, em Time (ou a própria pessoa, no link dela). Até lá o posto
         aparece vazio na escala.

   O QUE NÃO MUDA, DE PROPÓSITO
     · o sábado pequeno (19/11: só foto e filmagem). A lista dele não ganha o
       posto: no sábado pequeno a câmera móvel não serve, como as outras
       câmeras; no sábado de escala completa, serve.
     · "quem escolhe o posto" (113): nada é marcado como fechado aqui.

   O QUE O ROBÔ DO WHATSAPP FAZ DEPOIS. Vaga nova num culto já mandado é
   motivo de mensagem nova (`assinaturaDoEnvio`, lib/engine.ts). Na rodada
   seguinte a versão nova sai, do domingo já postado, no Multimídia · Geral e
   no Filmagem e Câmeras; do sábado pequeno já postado, só no Filmagem e
   Câmeras (a frase "não vamos precisar de..." ganha o posto). Nos outros
   seis grupos, nada (scripts/sabado-pequeno.test.mjs, bloco 8).

   O nome segue os vizinhos ("CÂMERA 1", "CÂMERA 2"). O líder renomeia em
   Postos sem perder nada: escalação, habilidade e grupo apontam para o id.

   O VIZINHO. CÂMERA 1, CÂMERA 2 e FILMAGEM 2 nasceram na tela de Postos, em
   produção: nenhuma migração os cria, e o banco reconstruído do repositório
   (scripts/banco-do-zero.sh) não os tem. Então o vizinho é o primeiro que
   existir e estiver ativo, nesta ordem: CÂMERA 2, CÂMERA 1, TRANSMISSÃO
   (SOM), TRANSMISSÃO (CORTE + PTZ). Em produção, a CÂMERA 2.

   RODAR DE NOVO NÃO FAZ NADA: o posto é achado pelo nome e não é recriado,
   a ordem não desce outra vez, o grupo não ganha o posto duas vezes.

   A CONFERÊNCIA, no mesmo bloco da mudança e dentro da transação: um posto
   só, na casa certa; a ordem dos outros igual à de antes; nenhum empate
   novo; todo grupo do vizinho com o posto, uma vez; ninguém habilitado nem
   escalado no posto; o sábado pequeno sem o posto; e a lista pública
   mostrando o posto com a descrição. Reprovar desfaz tudo.

   A RÉGUA. Como a 121: não depende da 118 à 121. Roda com o banco na 117 em
   diante e só entra na régua (`schema_versao`) quando a 121 estiver lá. Se
   elas rodarem depois, rode esta de novo: é idempotente.

   SEM `create temp table` (101): a foto de antes fica em variáveis. O EDITOR
   DO SUPABASE NÃO MOSTRA NOTICE: a última linha é um select com o resultado.

   ORDEM:  ... 117 → (118) → (119) → (120) → (121) → 122
   ============================================================================= */

do $tranca$
declare v_max int;
begin
  if to_regclass('public.schema_versao') is not null then
    select max(n) into v_max from public.schema_versao;
    if v_max is not null and v_max > 122 and to_regprocedure('public.exige_versao_ate(int)') is not null then
      perform public.exige_versao_ate(122);
    end if;
    if not exists (select 1 from public.schema_versao where n = 117) then
      raise exception 'FALTA A 117: rode antes a 117 (supabase/117-o-reenvio-da-ficha-nao-apaga-o-preco.sql). Nada foi mudado.';
    end if;
  end if;
  if to_regprocedure('public.equipe_funcoes(text)') is null then
    raise exception 'FALTA A LISTA PUBLICA DE POSTOS (equipe_funcoes, 09/14): nada foi mudado.';
  end if;
end $tranca$;

begin;

-- =========================================================================
-- o posto, a ordem, o grupo do WhatsApp e a conferência, num bloco só
-- =========================================================================
do $posto$
declare
  /* com `c_` na frente: em plpgsql NOME e nome são o mesmo identificador, e
     `nome` é coluna de funcoes */
  c_posto   constant text := 'CÂMERA MÓVEL';
  /* o vizinho: o primeiro destes que existir e estiver ativo (ver o cabeçalho) */
  c_vizinhos constant text[] := array['CÂMERA 2', 'CÂMERA 1', 'TRANSMISSÃO (SOM)', 'TRANSMISSÃO (CORTE + PTZ)'];
  v_eq      uuid;
  v_viz     funcoes%rowtype;
  v_novo    funcoes%rowtype;
  v_id      uuid;
  v_criado  boolean := false;
  v_desceu  int := 0;
  v_grupos  jsonb;
  v_entrou  int := 0;
  /* a foto de antes */
  v_antes   text;
  v_empates int;
  /* a conferência */
  falhas    text[] := '{}';
  v_n       int;
  v_agora   text;
  v_seguinte text;
begin
  select id into v_eq from equipes where slug = 'midia';
  if v_eq is null then
    raise exception '122: nao achei o ministerio da Midia (equipes.slug = midia). Nada foi mudado.';
  end if;

  select * into v_viz from funcoes
   where equipe_id = v_eq and ativa and nome = any (c_vizinhos)
   order by array_position(c_vizinhos, nome) limit 1;
  if v_viz.id is null then
    raise exception '122: nao achei na Midia nenhum posto ativo da transmissao (%). Nada foi mudado.', array_to_string(c_vizinhos, ', ');
  end if;

  /* a foto de antes: a sequência dos outros postos e os empates de ordem */
  select string_agg(nome, ' · ' order by ordem, nome) into v_antes
    from funcoes where equipe_id = v_eq and nome <> c_posto;
  select count(*) - count(distinct ordem) into v_empates
    from funcoes where equipe_id = v_eq and ativa and nome <> c_posto;

  select id into v_id from funcoes where equipe_id = v_eq and nome = c_posto;

  if v_id is null then
    update funcoes set ordem = ordem + 1
     where equipe_id = v_eq and ordem > v_viz.ordem;
    get diagnostics v_desceu = row_count;

    insert into funcoes (equipe_id, nome, simultanea, ordem, ativa, tipos, chegada, relata, descricao)
    values (v_eq, c_posto, true, v_viz.ordem + 1, true,
            v_viz.tipos, v_viz.chegada, false,
            'Câmera da transmissão sem posição fixa: anda pelo salão e manda a imagem ao vivo para o corte. É diferente da FILMAGEM, que grava para depois.')
    returning id into v_id;
    v_criado := true;
  end if;

  /* o grupo guarda a chave que a tela de Ajustes grava: o id do posto
     (components/escalas/GruposPorArea.tsx). Grupo que conhece o vizinho pelo
     nome (gravado à mão) também ganha a móvel. Só quando o posto nasce
     agora: rodada de novo, o grupo é de quem o arrumou em Ajustes. */
  if v_criado then
    select jsonb_agg(
             case
               when jsonb_typeof(g -> 'funcoes') = 'array'
                and ((g -> 'funcoes') ? v_viz.id::text or (g -> 'funcoes') ? v_viz.nome)
                and not ((g -> 'funcoes') ? v_id::text)
               then jsonb_set(g, '{funcoes}', (g -> 'funcoes') || to_jsonb(v_id::text))
               else g
             end order by x.pos)
      into v_grupos
      from config c,
           jsonb_array_elements(case when jsonb_typeof(c.dados -> 'grupos') = 'array' then c.dados -> 'grupos' else '[]'::jsonb end) with ordinality as x(g, pos)
     where c.equipe_id = v_eq and jsonb_typeof(c.dados -> 'grupos') = 'array';

    if v_grupos is not null then
      update config set dados = jsonb_set(dados, '{grupos}', v_grupos)
       where equipe_id = v_eq and dados -> 'grupos' is distinct from v_grupos;
    end if;
  end if;
  select count(*) into v_entrou
    from config c, jsonb_array_elements(case when jsonb_typeof(c.dados -> 'grupos') = 'array' then c.dados -> 'grupos' else '[]'::jsonb end) x(g)
   where c.equipe_id = v_eq and jsonb_typeof(c.dados -> 'grupos') = 'array'
     and jsonb_typeof(g -> 'funcoes') = 'array' and (g -> 'funcoes') ? v_id::text;

  raise notice '122 · posto %: % depois de % (% posto(s) desceram uma casa); grupos do WhatsApp com a camera movel: %',
    case when v_criado then 'criado' else 'ja existia' end, v_id, v_viz.nome, v_desceu, v_entrou;

  -- =======================================================================
  -- CONFERÊNCIA, no mesmo bloco e na mesma transação. Reprovar desfaz tudo.
  -- =======================================================================
  select * into v_viz  from funcoes where id = v_viz.id;
  select * into v_novo from funcoes where equipe_id = v_eq and nome = c_posto;

  select count(*) into v_n from funcoes where equipe_id = v_eq and nome = c_posto;
  if v_n <> 1 then falhas := falhas || format('%s aparece %s vez(es) na Midia', c_posto, v_n); end if;

  if v_novo.id is not null then
    /* estas valem para o posto que ESTA migração criou. Rodada de novo, o
       líder pode ter mexido nele em Postos (desativado, trocado os cultos),
       e isso é dele */
    if v_criado then
      if not v_novo.ativa then falhas := falhas || 'o posto nasceu inativo'::text; end if;
      if not v_novo.simultanea then falhas := falhas || 'o posto nao e simultaneo'::text; end if;
      if v_novo.tipos is distinct from v_viz.tipos then
        falhas := falhas || format('tipos %s, o vizinho (%s) tem %s', v_novo.tipos, v_viz.nome, v_viz.tipos); end if;
      if v_novo.chegada is distinct from v_viz.chegada then
        falhas := falhas || format('chegada diferente da do vizinho (%s)', v_viz.nome); end if;
      if coalesce(v_novo.descricao, '') = '' then falhas := falhas || 'posto sem descricao'::text; end if;
      if v_novo.ordem <> v_viz.ordem + 1 then
        falhas := falhas || format('ordem %s, esperada %s', v_novo.ordem, v_viz.ordem + 1); end if;

      /* o posto logo depois do vizinho, contando só os ativos */
      select nome into v_seguinte from funcoes
       where equipe_id = v_eq and ativa and (ordem, nome) > (v_viz.ordem, v_viz.nome)
       order by ordem, nome limit 1;
      if v_seguinte is distinct from c_posto then
        falhas := falhas || format('depois de %s vem %s', v_viz.nome, coalesce(v_seguinte, 'nada')); end if;

      /* ninguém habilitado nem escalado no posto que acabou de nascer */
      if exists (select 1 from habilidades where funcao_id = v_novo.id) then
        falhas := falhas || 'ja tem gente habilitada no posto'::text; end if;
      if exists (select 1 from escalacoes where funcao_id = v_novo.id) then
        falhas := falhas || 'ja tem escalacao no posto'::text; end if;

      /* a lista pública (porta de entrada e link da equipe) mostra o posto */
      if not exists (select 1 from equipe_funcoes('midia') p
                      where p.nome = c_posto and coalesce(p.descricao, '') <> '') then
        falhas := falhas || 'a lista publica da Midia nao mostra o posto'::text; end if;
    end if;
  end if;

  /* a ordem dos outros postos: a mesma sequência de antes */
  select string_agg(nome, ' · ' order by ordem, nome) into v_agora
    from funcoes where equipe_id = v_eq and nome <> c_posto;
  if v_antes is distinct from v_agora then
    falhas := falhas || format('a ordem dos outros postos mudou: antes %s, agora %s', v_antes, v_agora); end if;

  /* nenhum empate novo de ordem entre os ativos (o posto novo incluído) */
  if v_criado and (select count(*) - count(distinct ordem) from funcoes where equipe_id = v_eq and ativa) > v_empates then
    falhas := falhas || 'a ordem ganhou empate'::text; end if;

  /* todo grupo que leva o vizinho leva a móvel (no posto que nasce agora) */
  select case when v_criado then count(*) else 0 end into v_n
    from config c, jsonb_array_elements(case when jsonb_typeof(c.dados -> 'grupos') = 'array' then c.dados -> 'grupos' else '[]'::jsonb end) x(g)
   where c.equipe_id = v_eq and jsonb_typeof(c.dados -> 'grupos') = 'array'
     and jsonb_typeof(g -> 'funcoes') = 'array'
     and ((g -> 'funcoes') ? v_viz.id::text or (g -> 'funcoes') ? v_viz.nome)
     and not ((g -> 'funcoes') ? v_novo.id::text);
  if v_n > 0 then falhas := falhas || format('%s grupo(s) do vizinho (%s) sem a camera movel', v_n, v_viz.nome); end if;

  /* e nenhum grupo leva a móvel duas vezes */
  select count(*) into v_n
    from config c, jsonb_array_elements(case when jsonb_typeof(c.dados -> 'grupos') = 'array' then c.dados -> 'grupos' else '[]'::jsonb end) x(g)
   where c.equipe_id = v_eq and jsonb_typeof(c.dados -> 'grupos') = 'array'
     and jsonb_typeof(g -> 'funcoes') = 'array'
     and (select count(*) from jsonb_array_elements_text(g -> 'funcoes') k where k = v_novo.id::text) > 1;
  if v_n > 0 then falhas := falhas || format('%s grupo(s) com a camera movel repetida', v_n); end if;

  /* o sábado pequeno não ganhou o posto: nem na lista do ministério, nem em
     sábado nenhum já escolhido */
  if v_criado and exists (
       select 1 from config c
        where c.equipe_id = v_eq
          and ((jsonb_typeof(c.dados #> '{sabadoPequeno,postos}') = 'array'
                and (c.dados #> '{sabadoPequeno,postos}') ? v_novo.id::text)
            or (jsonb_typeof(c.dados #> '{sabadoPequeno,dias}') = 'object'
                and exists (select 1 from jsonb_each(c.dados #> '{sabadoPequeno,dias}') d
                             where jsonb_typeof(d.value) = 'array' and d.value ? v_novo.id::text)))) then
    falhas := falhas || 'o sabado pequeno ganhou o posto'::text; end if;

  if array_length(falhas, 1) > 0 then
    raise exception E'122 REPROVOU:\n  - %', array_to_string(falhas, E'\n  - ');
  end if;
  raise notice 'OK 122 · conferencia: % logo depois de %, ordem dos outros igual, grupo do vizinho com o posto, ninguem habilitado, sabado pequeno como estava.', c_posto, v_viz.nome;
end $posto$;

/* só entra na régua com a 121 lá (ver o cabeçalho) */
insert into public.schema_versao (n, arquivo)
  select 122, '122-a-camera-movel-vira-posto-da-midia.sql'
   where exists (select 1 from public.schema_versao where n = 121)
  on conflict (n) do nothing;

commit;

/* o que o editor mostra: a lista da Mídia e os grupos da câmera móvel */
select '122' as versao,
       exists (select 1 from public.schema_versao where n = 122) as na_regua,
       (select string_agg(f.ordem || ' ' || f.nome, ' · ' order by f.ordem, f.nome)
          from funcoes f join equipes e on e.id = f.equipe_id
         where e.slug = 'midia' and f.ativa) as postos_da_midia,
       (select string_agg(g ->> 'nome', ', ')
          from config c join equipes e on e.id = c.equipe_id,
               jsonb_array_elements(case when jsonb_typeof(c.dados -> 'grupos') = 'array'
                                         then c.dados -> 'grupos' else '[]'::jsonb end) x(g)
         where e.slug = 'midia'
           and (g -> 'funcoes') ? (select f.id::text from funcoes f join equipes e2 on e2.id = f.equipe_id
                                    where e2.slug = 'midia' and f.nome = 'CÂMERA MÓVEL')) as grupos_com_a_camera_movel,
       (select count(*) from habilidades h join funcoes f on f.id = h.funcao_id join equipes e on e.id = f.equipe_id
         where e.slug = 'midia' and f.nome = 'CÂMERA MÓVEL') as habilitados;
