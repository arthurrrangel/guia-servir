'use client';
import { sb } from './supabase';
/* `type` nos que são só tipo (02/10/2026): o Node que roda os testes tira os
   tipos mas mantém importação de valor, e `Estado` como valor não existe.
   Era o que impedia uma prova de ponta a ponta de importar este arquivo (o
   mesmo caso de lib/supabase.ts, 20/09/2026). */
import { addDias, hojeISO, type Estado, type Nivel, type Repertorio, type Status } from './engine';
import { comFormatoDoSabado, sabadoPequenoDe, type FormatoDoSabado } from './engine';
import { ordemDoBanco, type ItemOrdem } from './engine';
import type { MusicaDoBanco } from './ordem-do-culto';
import type { CandidatoDaVaga, ChamadaDoLider } from './chamadas';
import type { ComoFoiDaEquipe, PresencaDoLider } from './chegada';
import type { PedidoNaTela, RoboNaTela } from './robo-pedidos';
import { type DressCode, type RascunhoDoDress, ARMARIO as ARMARIO_DO_DRESS, caminhoNovoDaImagem, lerDressCode, uuidV4 } from './dress-code';
import { planoDeMover, type LinhaDaVaga, type PedidoDeMover } from './mover';
import { montarEstado, paraSalvarDia, linhasDaEquipe, DIAS_DE_HISTORICO } from './ponte';
import { ehDiaDeCulto } from './culto-extra';
import { planoDoDia, planoDoPlantao, type SlotDesejado, type LinhaAtual } from './escala-diff';

/* Ponte entre o banco e o objeto de estado que o motor entende.
   O motor nunca sabe que existe Supabase. */

export async function carregarEstado(equipeId: string, nomeEquipe = ''): Promise<Estado> {
  const s = sb();
  if (!s) throw new Error('sem conexão');
  /* A consulta mora em ponte.ts, junto do cron. Ver o cabeçalho de
     `linhasDaEquipe`: esta busca já existiu em duplicata e as duas cópias
     divergiram em silêncio. */
  const desde = addDias(hojeISO(), DIAS_DE_HISTORICO);
  return montarEstado(await linhasDaEquipe(s, equipeId, desde, nomeEquipe));
}

/* -------------------------------------------------------------- escrita --- */
/* 17/09/2026: era a RPC `salvar_dia`, uma transação só. Ela regrava o dia
   inteiro por upsert, e o gatilho BEFORE INSERT `fn_indisponivel` recusava
   quem já estava na vaga e avisou "não posso" depois de escalado (o caso do
   João Victor em 20/09: nada no dia salvava). Agora o dia é salvo em partes,
   só o que mudou, direto nas tabelas (o RLS já valia na RPC, que era
   `security invoker`). O plano é puro e testado em lib/escala-diff.ts. Se uma
   parte falhar, a tela recarrega do banco e mostra o motivo; nada fica
   "meio salvo" sem a pessoa ver. */
export async function salvarDia(S: Estado, data: string, equipeId: string) {
  const s = sb()!;
  const p = paraSalvarDia(S, data, equipeId);
  if (!p) return;

  /* 1. o culto do dia.

     A DATA DEIXOU DE SER ÚNICA NA 54, E ESTA FUNÇÃO NÃO SOUBE — 20/09/2026.
     Até lá `cultos(data)` tinha unique completo e `.maybeSingle()` era
     seguro. A 54 trocou por um unique PARCIAL (`where evento is null`) para
     caber evento esporádico, e o unique dos eventos passou a ser
     `(data, equipe_id)`. Ou seja: o mesmo dia pode ter uma linha regular e
     uma linha de evento de cada equipe.

     Duas equipes marcando evento na mesma quinta faziam este `.maybeSingle()`
     receber duas linhas, devolver PGRST116 e estourar `salvarDia` — nenhuma
     das duas conseguia salvar a escala daquele dia, com um erro cru de
     PostgREST na tela. `lib/ponte.ts` já aplica o filtro de equipe na
     leitura (`.or('equipe_id.is.null,equipe_id.eq.<id>')`); aqui não
     aplicava. A própria 54 escreveu, em letras grandes, que "regra de acesso
     que só existe no navegador é regra que a próxima tela esquece". Este
     arquivo era a próxima tela. */
  /* `.maybeSingle()` SAIU DAQUI, E ESSA É A CORREÇÃO — 20/09/2026, tarde.

     A versão da manhã trocou o `.eq('data')` cru por `.eq('data').or(equipe)`
     e manteve `.maybeSingle()`, resolvendo o caso "duas equipes com evento na
     mesma quinta". Faltou o caso que o robô do mesmo dia passou a criar: uma
     data pode ter o evento DESTA equipe E uma linha regular, e aí `.or()`
     casa as duas, `.maybeSingle()` devolve PGRST116 e a tela do líder para de
     salvar aquele dia, para sempre, com um erro cru de PostgREST.

     Agora a escolha é explícita e do lado de cá: as candidatas vêm todas, e
     o evento DESTA equipe ganha do culto regular. É a mesma regra que
     `salvar_dia` passou a seguir na migração 61 e que `visao_geral()` já
     seguia desde a 60 — os três lados agora decidem igual.

     O `.order('id')` é cinto e suspensório, e o comentário anterior prometia
     demais. O esquema JÁ impede duas linhas igualmente elegíveis:
     `ux_cultos_data_regular` é unique em `data where evento is null`, e
     `ux_cultos_evento` é unique em `(data, equipe_id) where evento is not
     null` — então vem no máximo uma de cada tipo, e `escolher` decide entre
     os dois TIPOS, nunca entre linhas iguais. Conferido no banco: um segundo
     culto regular na mesma data é recusado, e um segundo evento da mesma
     equipe também.

     A ordem fica porque leitura sem ordem determinística é a semente do
     próximo defeito difícil, e não porque resolva algo hoje. Dizer qual das
     duas coisas é a verdadeira custa duas linhas e evita que o próximo leitor
     construa em cima de uma garantia que não existe. */
  const candidatas = () => s.from('cultos').select('id,evento,equipe_id,inicio')
    .eq('data', p.p_data)
    .or(`equipe_id.is.null,equipe_id.eq.${equipeId}`)
    .order('id');
  /* 119 · num dia de culto (domingo, sábado de Follow), o evento desta
     equipe COM HORA é um culto EXTRA, com escala própria (lib/culto-extra.ts):
     o dia grava no culto regular. Evento antigo sem hora num sábado (de antes
     da 98, sem regular ao lado) continua sendo o dia. Fora deles, a regra de
     sempre. */
  const diaDeCulto = ehDiaDeCulto(p.p_data);
  const escolher = (linhas: any[] | null) => {
    const l = linhas || [];
    if (diaDeCulto) {
      return (l.find(c => !c.evento)
        || l.find(c => c.evento && c.equipe_id === equipeId && !c.inicio))?.id as string | undefined;
    }
    return (l.find(c => c.evento && c.equipe_id === equipeId) || l.find(c => !c.evento))?.id as string | undefined;
  };

  let cultoId: string | undefined;
  {
    const { data: cs, error } = await candidatas();
    if (error) throw error;
    cultoId = escolher(cs);
    if (!cultoId) {
      const { data: novo, error: e2 } = await s.from('cultos').insert({ data: p.p_data }).select('id').single();
      if (e2) {
        /* outro líder criou o mesmo dia neste instante: busca de novo */
        const { data: cs2, error: e3 } = await candidatas();
        if (e3) throw e2;
        cultoId = escolher(cs2);
        if (!cultoId) throw e2;
      } else cultoId = novo.id;
    }
  }

  /* 2. o recado do dia deste ministério */
  {
    const { error } = await s.from('culto_obs')
      .upsert({ culto_id: cultoId, equipe_id: p.p_equipe, obs: p.p_obs }, { onConflict: 'culto_id,equipe_id' });
    if (error) throw error;
  }

  /* 3. as vagas: só o que mudou */
  const funcaoIds = S.funcoes.map(f => f.id!).filter(Boolean);
  {
    const { data: atuais, error } = await s.from('escalacoes')
      .select('id,funcao_id,voluntario_id,fixo,primeira_vez')
      .eq('culto_id', cultoId).in('funcao_id', funcaoIds);
    if (error) throw error;
    const plano = planoDoDia(p.p_slots as SlotDesejado[], (atuais || []) as LinhaAtual[]);

    const apagar = async () => {
      if (!plano.apagar.length) return;
      const { error: e } = await s.from('escalacoes').delete().in('id', plano.apagar);
      if (e) throw e;
    };
    const inserir = async () => {
      if (!plano.inserir.length) return;
      const { error: e } = await s.from('escalacoes').insert(plano.inserir.map(x => ({
        culto_id: cultoId, funcao_id: x.funcao_id, voluntario_id: x.voluntario_id,
        status: x.status, fixo: x.fixo, primeira_vez: x.primeira_vez,
      })));
      if (e) throw e;
    };

    /* 02/10/2026 · A PESSOA DE UM POSTO OCUPADO MUDA NA PRÓPRIA LINHA.
       Todas as vagas que mudam de pessoa vão numa instrução só (`upsert` por
       id): o banco aceita todas ou nenhuma, a vaga nunca fica vazia por causa
       de uma recusa, e duas pessoas trocando de lugar não tropeçam na regra
       de função simultânea (ela é conferida no fim da transação). Era DELETE
       + INSERT, com o INSERT primeiro desde 19/09, e esse INSERT estourava o
       unique (culto, função): toda troca de pessoa em posto ocupado caía com
       "Isso já está cadastrado". Ver lib/escala-diff.ts.

       `escalado_em` vai junto só para todas as linhas terem as mesmas chaves
       (o PostgREST monta a instrução com a união delas); o gatilho da 38
       regrava esse campo com o relógio do banco. */
    const trocar = async () => {
      if (!plano.trocar.length) return;
      const agora = new Date().toISOString();
      const { error: e } = await s.from('escalacoes').upsert(plano.trocar.map(x => ({
        id: x.id, culto_id: cultoId, funcao_id: x.funcao_id, voluntario_id: x.voluntario_id,
        status: x.status, respondido_em: null, fixo: x.fixo, primeira_vez: x.primeira_vez, escalado_em: agora,
      })), { onConflict: 'id' });
      if (e) throw e;
    };

    /* A ORDEM. DELETE e INSERT sobraram para posto que sumiu do dia e posto
       que ainda não tinha linha. Apagar vem primeiro só quando a pessoa do
       posto que sumiu entra em outro posto do dia (`apagarPrimeiro`); fora
       isso, apagar é o último passo, e uma recusa antes dele não esvazia nada. */
    if (plano.apagarPrimeiro) await apagar();
    await trocar();

    /* em paralelo: são updates por `id`, sem ordem entre si. Em série, um dia
       remontado com 9 postos custava 9 viagens de rede encadeadas — cerca de
       2 segundos num 4G ruim, só nesta linha. */
    const erros = (await Promise.all(plano.atualizar.map(async a => {
      const { id, ...patch } = a;
      const { error: e } = await s.from('escalacoes').update(patch).eq('id', id);
      return e;
    }))).filter(Boolean);
    if (erros.length) throw erros[0];

    await inserir();
    if (!plano.apagarPrimeiro) await apagar();
  }

  /* 4. o plantão */
  {
    const meus = S.voluntarios.map(v => v.id);
    const { data: atuais, error } = meus.length
      ? await s.from('plantoes').select('voluntario_id').eq('culto_id', cultoId).in('voluntario_id', meus)
      : { data: [], error: null };
    if (error) throw error;
    const plano = planoDoPlantao(p.p_plantao, (atuais || []).map((r: any) => r.voluntario_id as string));
    if (plano.apagar.length) {
      const { error: e } = await s.from('plantoes').delete().eq('culto_id', cultoId).in('voluntario_id', plano.apagar);
      if (e) throw e;
    }
    if (plano.inserir.length) {
      const { error: e } = await s.from('plantoes').insert(plano.inserir.map(v => ({ culto_id: cultoId, voluntario_id: v })));
      if (e) throw e;
    }
  }

  S.escalas[data].cultoId = cultoId;
}

/* MUDAR PESSOAS DE POSTO NO DIA MONTADO — 02/10/2026. O porquê e o plano
   moram em lib/mover.ts. Aqui: ler as duas vagas como o banco tem AGORA,
   conferir que é o que a tela mostrou, e regravar as duas numa instrução só
   (`upsert` por id: o banco aceita as duas linhas ou nenhuma). */
export async function moverNoDia(p: PedidoDeMover) {
  const s = sb()!;
  const { data: linhas, error } = await s.from('escalacoes')
    .select('id,funcao_id,voluntario_id,status,respondido_em,fixo,primeira_vez')
    .eq('culto_id', p.culto).in('funcao_id', [p.de, p.para]);
  if (error) throw error;
  const plano = planoDeMover(p, (linhas || []) as LinhaDaVaga[], new Date().toISOString());
  if (!plano.ok) throw new Error('ESCALA_MUDOU_AO_MOVER');
  const { error: e } = await s.from('escalacoes').upsert(plano.gravar, { onConflict: 'id' });
  if (e) throw e;
  /* a linha que ficou sem ninguém. Falhar aqui não desfaz nada do que já
     valeu: sobra uma linha vazia, que a tela lê como "precisa de alguém" e o
     próximo salvamento do dia apaga. Por isso o erro não sobe. */
  if (plano.limpar.length) {
    await s.from('escalacoes').delete().in('id', plano.limpar).is('voluntario_id', null);
  }
}

/* "ELE PODE SIM" — 02/10/2026. O líder que falou com a pessoa escala quem
   tinha marcado "não posso" no dia: primeiro sai a marca daquele dia (sem
   ela o banco recusa, `fn_indisponivel`), depois a escalação. Devolve quantas
   marcas saíram, para `devolverNaoPosso` repor se a escalação falhar: a
   pessoa não pode ficar sem o "não posso" e sem a escala. */
export async function tirarNaoPosso(voluntarioId: string, data: string): Promise<number> {
  const { data: r, error } = await sb()!.from('indisponibilidades')
    .delete().eq('voluntario_id', voluntarioId).eq('data', data).select('data');
  if (error) throw error;
  return r?.length || 0;
}
export async function devolverNaoPosso(voluntarioId: string, data: string) {
  try { await sb()!.from('indisponibilidades').insert({ voluntario_id: voluntarioId, data }); }
  catch { /* a melhor tentativa: o erro de quem chamou é o que a pessoa vê */ }
}

/* "MONTAR A ESCALA DESTE MÊS" CUSTAVA 28 SEGUNDOS NUM 4G RUIM — 20/09/2026.

   Em série, `salvarDia` por dia. Cada `salvarDia` já é uma cadeia de 6 a 9
   viagens encadeadas, então 14 cultos davam 128 viagens uma atrás da outra.
   Medido pela auditoria de performance, com RTT de 220 ms:

       4 cultos ->  38 viagens ->  8,4 s
       9 cultos ->  83 viagens -> 18,3 s
      14 cultos -> 128 viagens -> 28,2 s

   E não era atômico: cair na viagem 60 deixava meio mês gravado, que é
   exatamente o estado "mês parcial" que `decisaoDoRobo` depois se recusa a
   completar.

   Os dias são independentes entre si — cultos diferentes, linhas diferentes.
   Em paralelo, as 128 viagens viram 9 ondas: 28,2 s caem para ~2,4 s.

   `Promise.allSettled` e não `Promise.all`: com `all`, o primeiro erro
   abandona os outros dias no meio do caminho e a pessoa não fica sabendo
   quais gravaram. Aqui todos terminam, e o erro que sobe é o primeiro, com a
   data dentro dele — a tela recarrega do banco e mostra o que de fato ficou. */
export async function salvarDias(S: Estado, datas: string[], equipeId: string) {
  const r = await Promise.allSettled(datas.map(d => salvarDia(S, d, equipeId)));
  const ruim = r.map((x, i) => ({ x, d: datas[i] })).filter(o => o.x.status === 'rejected');
  if (ruim.length) {
    const e0: any = (ruim[0].x as PromiseRejectedResult).reason;
    const quais = ruim.map(o => o.d).join(', ');
    throw Object.assign(e0 instanceof Error ? e0 : new Error(String(e0?.message || e0)), {
      message: `${e0?.message || e0} (nao gravou: ${quais})`,
    });
  }
}

/* MARCAR "FUROU" PRECISA DIZER DE QUEM.

   Esta função gravava por (culto, função) e pronto. Nenhum gatilho barra um
   UPDATE que não muda a pessoa nem o culto, então ela SEMPRE dava certo — e
   dava certo inclusive quando a vaga já era de outra pessoa.

   O caso não é hipotético, é a rotina desta igreja: três dos quatro
   organizadores são admin geral e mexem nas mesmas áreas. O líder A abre a
   escala e vê a Maria em FOTO. O líder B troca para o João. O líder A toca em
   "furou" pensando na Maria — e o furo entra na ficha do João.

   Isso corrompe exatamente a coisa que o produto existe para tornar
   confiável: a ficha de compromisso, que `fichaDe()` monta "para o líder
   conversar com dado na mão em vez de com sensação".

   Agora a gravação diz de quem é a vaga que a tela acredita estar vendo. Se
   ninguém casar, a escala mudou por baixo e a pessoa é avisada em vez de
   marcar o nome errado. O `select('id')` está aí para isso: sem ele o
   PostgREST não devolve as linhas afetadas e não dá para saber se pegou. */
export async function mudarStatus(cultoId: string, funcaoId: string, voluntarioId: string, status: Status) {
  const s = sb()!;
  const { data, error } = await s.from('escalacoes')
    .update({ status, respondido_em: new Date().toISOString() })
    .eq('culto_id', cultoId).eq('funcao_id', funcaoId).eq('voluntario_id', voluntarioId)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('ESCALA_MUDOU_NO_POSTO');
}

/* ---------------------------------------------------------- voluntários --- */
/* Antes isto eram DOIS inserts a partir do navegador: a pessoa e, depois, as
   habilidades dela. O segundo não olhava o erro, então quando ele falhava a
   pessoa nascia sem função nenhuma e a tela dizia que ela tinha entrado no
   time. Também não havia validação: o caminho público exige nome com
   sobrenome e telefone de 10 a 13 dígitos, o caminho do líder aceitava
   qualquer coisa.

   Agora é a RPC `criar_voluntario` (migração 32), que grava identidade,
   vínculo e habilidades numa transação só e valida no banco. Mesmo idioma do
   `salvar_dia`. O mapa nome→id deixou de ser necessário: a função casa a
   função pelo nome dentro do SQL. */
export async function criarVoluntario(
  equipeId: string, nome: string, tel: string, limite: number, funcoes: Record<string, Nivel>,
) {
  const { data, error } = await sb()!.rpc('criar_voluntario', {
    p_equipe: equipeId, p_nome: nome, p_tel: tel, p_limite: limite, p_funcoes: funcoes,
  });
  if (error) throw error;
  const r = data as { ok: boolean; erro?: string; id?: string };
  if (!r?.ok) throw new Error(RECADO[r?.erro || ''] || r?.erro || 'não deu para cadastrar');
  return r.id as string;
}

/* o banco fala em código; a tela fala com gente. */
const RECADO: Record<string, string> = {
  NOME_INCOMPLETO: 'Escreva nome e sobrenome',
  TELEFONE_INVALIDO: 'Telefone precisa ter DDD e número',
  JA_CADASTRADO: 'Esse telefone já está no time',
};

export async function atualizarVoluntario(id: string, campos: Record<string, any>) {
  const { error } = await sb()!.from('voluntarios').update(campos).eq('id', id);
  if (error) throw error;
}

/* 76 · APAGAR O PIN DE ALGUÉM DA PRÓPRIA ÁREA.

   `pin_hash` não tem GRANT de UPDATE para `authenticated` e não vai ter: é
   credencial, e a 52 a tirou de tudo. Por isso é RPC `security definer`, com
   `lidera_equipe` escrito no corpo da função.

   O porquê deste botão existir está em `app/time/page.tsx`, junto do lugar
   onde o organizador o vê. */
export type PinLimpo = { ok: boolean; erro?: string; nome?: string; tinha_pin?: boolean };
export async function limparPinDe(id: string): Promise<PinLimpo> {
  const { data, error } = await sb()!.rpc('pin_limpar', { p_voluntario: id });
  if (error) throw error;
  return (data || { ok: false, erro: 'SEM_RESPOSTA' }) as PinLimpo;
}

export async function removerVoluntario(id: string) {
  const { error } = await sb()!.from('voluntarios').delete().eq('id', id);
  if (error) throw error;
}

/* Quando o LÍDER mexe no nível, ele está conferindo — por isso vai pela RPC,
   que grava confirmado = true. Nível que a pessoa declarou sozinha continua
   valendo como reserva até passar por aqui. */
export async function definirHabilidade(vid: string, funcaoId: string, nivel: Nivel | null) {
  const { error } = await sb()!.rpc('conferir_habilidade', {
    p_voluntario: vid, p_funcao: funcaoId, p_nivel: nivel,
  });
  if (error) throw error;
}

/* =============================================================================
   EVENTO ESPORÁDICO (migração 54)

   O que não está na programação fixa: o GUIA Empreendedor numa quinta, um
   ensaio geral num sábado. Depois de criado, o dia entra no mesmo fluxo de
   sempre — a tela mostra, "Montar" sorteia, as regras de disponibilidade e
   de teto valem igual.

   Vai por RPC e não por `insert` direto porque a regra ("o dia não pode ser
   no passado", "o ministério tem que ser seu", "não pode haver culto regular
   nessa data") mora no banco, onde vale para qualquer tela que venha depois.
   ============================================================================= */
export async function criarEvento(
  equipeId: string, data: string, nome: string, inicio?: string | null,
) {
  const { data: r, error } = await sb()!.rpc('criar_evento', {
    p_equipe: equipeId, p_data: data, p_nome: nome, p_inicio: inicio || null,
  });
  if (error) throw error;
  /* a RPC devolve `{ok:false, erro:'...'}` em vez de estourar, para o erro
     chegar como recado e não como stack. `aviseHumano` sabe traduzir. */
  if (!r?.ok) throw new Error(r?.erro || 'EVENTO_NAO_CRIADO');
  return r as { ok: true; id: string; data: string; nome: string };
}

/* =============================================================================
   119 · O CULTO EXTRA (lib/culto-extra.ts): posto a posto, pelo id do culto.

   Não passa por `salvarDia`, que é do dia por data e reescreve o dia inteiro
   por diferença. Aqui cada toque grava uma linha só, no culto certo:
   · pessoa nova no posto: a linha entra (ou troca de pessoa) "falta
     confirmar", fixa (o extra não tem sorteio);
   · a mesma pessoa de novo: nada muda (a situação fica como está);
   · ninguém: a linha sai.
   As regras do banco valem igual: só quem lidera o ministério (RLS de
   `escalacoes`), a mesma pessoa em dois postos simultâneos do MESMO culto é
   recusada (`tg_conflito`, por culto) e quem avisou que não pode na data
   também (`fn_indisponivel`).
   ============================================================================= */
export async function salvarPostoDoExtra(cultoId: string, funcaoId: string, voluntarioId: string | null) {
  const s = sb()!;
  if (!voluntarioId) {
    const { error } = await s.from('escalacoes').delete().eq('culto_id', cultoId).eq('funcao_id', funcaoId);
    if (error) throw error;
    return;
  }
  const { data: atual, error: e1 } = await s.from('escalacoes').select('id,voluntario_id')
    .eq('culto_id', cultoId).eq('funcao_id', funcaoId).maybeSingle();
  if (e1) throw e1;
  if (atual?.voluntario_id === voluntarioId) return;
  if (atual?.id) {
    const { error } = await s.from('escalacoes')
      .update({ voluntario_id: voluntarioId, status: 'pendente', respondido_em: null, fixo: true })
      .eq('id', atual.id);
    if (error) throw error;
    return;
  }
  const { error } = await s.from('escalacoes').insert({
    culto_id: cultoId, funcao_id: funcaoId, voluntario_id: voluntarioId,
    status: 'pendente', fixo: true, primeira_vez: false,
  });
  if (error) throw error;
}

export async function salvarRecadoDoExtra(cultoId: string, equipeId: string, obs: string) {
  const { error } = await sb()!.from('culto_obs')
    .upsert({ culto_id: cultoId, equipe_id: equipeId, obs }, { onConflict: 'culto_id,equipe_id' });
  if (error) throw error;
}

export async function apagarEvento(cultoId: string) {
  const { data: r, error } = await sb()!.rpc('apagar_evento', { p_id: cultoId });
  if (error) throw error;
  if (!r?.ok) throw new Error(r?.erro || 'EVENTO_NAO_APAGADO');
}

/* =============================================================================
   O REPERTÓRIO DO CULTO (migração 100) — 01/10/2026.

   Grava SÓ o setlist, por RPC: `salvarDia` reescreve o dia inteiro por
   diferença, e um link colado não tem por que passar por perto das
   escalações. A RPC confere quem lidera o ministério (a mesma política de
   `culto_obs`) e o banco recusa link que não seja de playlist das três
   plataformas, com `{ok:false, erro}` em vez de estourar.
   ============================================================================= */
export async function salvarRepertorio(cultoId: string, equipeId: string, rep: Repertorio) {
  const { data: r, error } = await sb()!.rpc('salvar_repertorio', {
    p_culto: cultoId, p_equipe: equipeId, p_repertorio: rep,
  });
  if (error) throw error;
  if (!r?.ok) throw new Error(r?.erro || 'REPERTORIO_NAO_SALVO');
}

/* =============================================================================
   108 · QUEM É DE FORA DA LISTA NO POSTO ("Guest") — 02/10/2026.

   Um posto por vez, por RPC: com nome, o posto passa a ser dessa pessoa de
   fora (quem estava escalado nele sai, na mesma transação); sem nome, o texto
   sai. O banco confere quem lidera e o texto. Escalar alguém da lista no
   posto tira o texto sozinho (gatilho da 108).
   ============================================================================= */
export async function salvarConvidado(cultoId: string, funcaoId: string, nome: string | null) {
  const { data: r, error } = await sb()!.rpc('salvar_convidado', {
    p_culto: cultoId, p_funcao: funcaoId, p_nome: nome,
  });
  if (error) throw error;
  if (!r?.ok) throw new Error(r?.erro || 'CONVIDADO_NAO_SALVO');
}

/* =============================================================================
   105 · A ORDEM DO CULTO — 02/10/2026.

   Grava SÓ a ordem, por RPC, como o repertório. Vai junto a ordem que a tela
   tinha (`antes`): se outro líder salvou no meio, o banco responde MUDOU com
   a ordem dele, e esta função devolve essa ordem para a tela mostrar, em vez
   de gravar por cima. Os outros recusos voltam como erro, com o código.
   ============================================================================= */
export type ResultadoDaOrdem = { ok: true; ordem: ItemOrdem[] } | { ok: false; mudou: ItemOrdem[] };
export async function salvarOrdem(cultoId: string, equipeId: string, ordem: ItemOrdem[], antes: ItemOrdem[]): Promise<ResultadoDaOrdem> {
  const { data: r, error } = await sb()!.rpc('salvar_ordem', {
    p_culto: cultoId, p_equipe: equipeId, p_ordem: ordem, p_antes: antes,
  });
  if (error) throw error;
  if (r?.ok) return { ok: true, ordem: ordemDoBanco(r.ordem) };
  if (r?.erro === 'MUDOU') return { ok: false, mudou: ordemDoBanco(r.ordem) };
  throw new Error(r?.erro || 'ORDEM_NAO_SALVA');
}

/** o banco de músicas do ministério, que nasce das ordens já montadas (105;
    com a 111, também o compasso, o tempo e a letra de cada música) */
export async function musicasDoMinisterio(equipeId: string): Promise<MusicaDoBanco[]> {
  const { data, error } = await sb()!.rpc('musicas_do_ministerio', { p_equipe: equipeId });
  if (error) throw error;
  return ((data || []) as MusicaDoBanco[]).filter(m => typeof m?.titulo === 'string' && !!m.titulo);
}

/* =============================================================================
   111 · O QUE A ORDEM ACEITA, E A LETRA NO ARMÁRIO — 05/10/2026.

   A tela pergunta ao PRÓPRIO banco se ele aceita um item com compasso,
   segundos e letra (`ordem_valida`, a regra do CHECK). Sem a 111 no banco a
   resposta é falso, e a tela fica como era: duração em minutos, sem
   compasso e sem letra, para ninguém digitar o que o banco recusaria. A
   pergunta é feita uma vez por página; se a rede falhar, ela é feita de novo
   na próxima vez, em vez de travar o "não" para sempre.
   ============================================================================= */
const SONDA_DA_111: ItemOrdem[] = [{
  t: 'musica', titulo: 'sonda', compasso: '4/4', seg: 61,
  letra: '00000000-0000-4000-8000-000000000000/00000000-0000-4000-8000-000000000000.pdf',
}];
let aceitaExtras: Promise<boolean> | null = null;
export function ordemAceitaExtras(): Promise<boolean> {
  if (!aceitaExtras) {
    aceitaExtras = (async () => {
      const s = sb();
      if (!s) return false;
      const { data, error } = await s.rpc('ordem_valida', { p: SONDA_DA_111 });
      if (error) {
        /* sem a função ou sem permissão, a resposta é "não" e fica; erro de
           rede não diz nada sobre o banco, e a próxima pergunta vale */
        if (!/PGRST202|42883|42501/.test(`${(error as any).code || ''} ${error.message || ''}`)) aceitaExtras = null;
        return false;
      }
      return data === true;
    })().catch(() => { aceitaExtras = null; return false; });
  }
  return aceitaExtras;
}

/** Envia o PDF da letra para o armário e devolve o caminho que vai na ordem.
    `caminho` é o da pasta do ministério (`caminhoNovoDaLetra`): o Storage só
    deixa gravar ali quem lidera esse ministério (política da 111), e nunca
    por cima de um arquivo que já existe. O erro volta com um código que a
    tela traduz: LETRA_GRANDE, LETRA_NAO_PDF, LETRA_SEM_PERMISSAO, LETRA_REDE. */
export async function enviarLetra(caminho: string, arquivo: Blob): Promise<string> {
  /* O TIPO VAI NO ARQUIVO, NÃO NA OPÇÃO. Com um arquivo (Blob), o
     storage-js manda um formulário, e o Storage lê o tipo da PARTE do
     formulário, que é o `type` do próprio arquivo: o `contentType` abaixo é
     ignorado nesse caminho (storage-js 2.7, `uploadOrUpdate`). PDF que o
     celular entrega sem tipo iria como `application/octet-stream`, e o
     armário (só `application/pdf`) recusaria um PDF bom. O conteúdo já foi
     conferido (`conferirConteudoDoPdf`); aqui ele ganha o rótulo certo. */
  const pdf = arquivo.slice(0, arquivo.size, 'application/pdf');
  const { error } = await sb()!.storage.from('letras').upload(caminho, pdf, {
    contentType: 'application/pdf', upsert: false, cacheControl: '31536000',
  });
  if (!error) return caminho;
  const e = error as any;
  const st = Number(e.statusCode || e.status || 0);
  const txt = `${e.error || ''} ${e.message || ''}`;
  if (st === 413 || /too large|maximum allowed size|exceeded/i.test(txt)) throw new Error('LETRA_GRANDE');
  if (/mime|content type|invalid_mime/i.test(txt)) throw new Error('LETRA_NAO_PDF');
  if (st === 403 || st === 401 || /row-level security|unauthorized|not allowed|permission/i.test(txt)) throw new Error('LETRA_SEM_PERMISSAO');
  throw new Error('LETRA_REDE');
}

/* =============================================================================
   116 · O DRESS CODE DO LOUVOR — 26/10/2026.

   Gravar é `salvar_dress_code`: o banco confere a liderança, o Louvor e o
   formato, e devolve MUDOU (com o que está lá) se outra pessoa gravou depois
   que a tela abriu. As imagens vão para o armário `dress-code`, na pasta do
   ministério, ANTES de gravar: o dress code só aponta para arquivo que já
   está lá. A imagem gerada por IA vem pela rota do servidor (o gerador
   custa, e quem conta é o banco).
   ============================================================================= */
export type ResultadoDoDress = { ok: true; dress: DressCode | null } | { ok: false; erro: string; atual?: DressCode | null };

export async function salvarDressCode(cultoId: string, equipeId: string, rascunho: RascunhoDoDress | null, antes: DressCode | null): Promise<ResultadoDoDress> {
  const p_dress = rascunho && {
    combinacoes: rascunho.combinacoes.map(c => ({ cores: c.cores.map(k => ({ hex: k.hex.toLowerCase(), nome: k.nome.trim() })) })),
    estilo: rascunho.estilo, orientacoes: rascunho.orientacoes.replace(/\r\n?/g, '\n').trim(),
    imagens: rascunho.imagens.map(i => (i.ia ? { caminho: i.caminho, ia: true } : { caminho: i.caminho })),
  };
  const { data: r, error } = await sb()!.rpc('salvar_dress_code', { p_culto: cultoId, p_equipe: equipeId, p_dress, p_antes: antes });
  if (error) throw error;
  const o = (r || {}) as any;
  if (o.ok === true) return { ok: true, dress: lerDressCode(o.dress) };
  return { ok: false, erro: String(o.erro || 'FALHA'), atual: o.erro === 'MUDOU' ? lerDressCode(o.atual) : undefined };
}

/** Sobe uma imagem já preparada (lib/dress-code-imagem.ts) e devolve o caminho. */
export async function enviarImagemDoDress(equipeId: string, blob: Blob, ext: 'webp' | 'jpg' | 'png'): Promise<string> {
  const tipo = ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg';
  const caminho = caminhoNovoDaImagem(equipeId, ext, uuidV4());
  /* o tipo vai no próprio arquivo (o storage-js ignora a opção num Blob; ver enviarLetra) */
  const arquivo = blob.slice(0, blob.size, tipo);
  const { error } = await sb()!.storage.from(ARMARIO_DO_DRESS).upload(caminho, arquivo, { contentType: tipo, upsert: false, cacheControl: '31536000' });
  if (!error) return caminho;
  const e = error as any;
  const st = Number(e.statusCode || e.status || 0);
  const txt = `${e.error || ''} ${e.message || ''}`;
  /* o armário ainda não existe (a 116 não foi aplicada): dito com palavras,
     e não como se fosse a internet */
  if (/bucket not found/i.test(txt) || Number(e.statusCode) === 404) throw new Error('IMAGEM_SEM_ARMARIO');
  if (st === 413 || /too large|maximum allowed size|exceeded/i.test(txt)) throw new Error('IMAGEM_GRANDE');
  if (/mime|content type|invalid_mime/i.test(txt)) throw new Error('IMAGEM_FORMATO');
  if (st === 403 || st === 401 || /row-level security|unauthorized|not allowed|permission/i.test(txt)) throw new Error('IMAGEM_SEM_PERMISSAO');
  throw new Error('IMAGEM_REDE');
}

/** A imagem de inspiração gerada por IA (a rota /api/dress-code/gerar). */
export async function gerarInspiracao(equipeId: string, rascunho: RascunhoDoDress, combinacao: number): Promise<{ ok: true; caminho: string; restam: number | null } | { ok: false; erro: string }> {
  const { data } = await sb()!.auth.getSession();
  const jwt = data.session?.access_token;
  if (!jwt) return { ok: false, erro: 'SEM_LOGIN' };
  const r = await fetch('/api/dress-code/gerar', {
    method: 'POST', headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
    body: JSON.stringify({ equipe: equipeId, combinacao, rascunho: { combinacoes: rascunho.combinacoes, estilo: rascunho.estilo, orientacoes: rascunho.orientacoes } }),
  }).catch(() => null);
  if (!r) return { ok: false, erro: 'REDE' };
  const j = await r.json().catch(() => null);
  if (j?.ok && typeof j.caminho === 'string') return { ok: true, caminho: j.caminho, restam: typeof j.restam === 'number' ? j.restam : null };
  return { ok: false, erro: String(j?.erro || 'FALHA') };
}

/* =============================================================================
   106 · CHAMAR QUEM PODE COBRIR A VAGA — 02/10/2026.

   Quatro RPCs do líder. Quem confere tudo (quem lidera, a vaga aberta, as
   regras do sorteio, os tetos) é o banco; aqui só se leva e traz. Os recusos
   do banco voltam como `{ ok: false, erro }`, e a tela diz o que fazer.
   ============================================================================= */
export async function chamadasDoDia(equipeId: string, data: string): Promise<ChamadaDoLider[]> {
  const { data: r, error } = await sb()!.rpc('chamadas_do_dia', { p_equipe: equipeId, p_data: data });
  if (error) throw error;
  return (r || []) as ChamadaDoLider[];
}
export async function chamarCandidatos(cultoId: string, funcaoId: string): Promise<CandidatoDaVaga[]> {
  const { data: r, error } = await sb()!.rpc('chamar_candidatos', { p_culto: cultoId, p_funcao: funcaoId });
  if (error) throw error;
  return (r || []) as CandidatoDaVaga[];
}
export async function chamarParaCobrir(cultoId: string, funcaoId: string, voluntarios: string[]) {
  const { data: r, error } = await sb()!.rpc('chamar_para_cobrir', { p_culto: cultoId, p_funcao: funcaoId, p_voluntarios: voluntarios });
  if (error) throw error;
  return r as { ok: boolean; erro?: string; chamadas?: string[]; recusados?: { voluntario_id: string; motivo: string }[] };
}
export async function cancelarChamadas(cultoId: string, funcaoId: string) {
  const { data: r, error } = await sb()!.rpc('cancelar_chamadas', { p_culto: cultoId, p_funcao: funcaoId });
  if (error) throw error;
  return r as { ok: boolean; erro?: string; canceladas?: number };
}

/* =============================================================================
   107 · A CHEGADA E O COMO FOI (02/10/2026). Mesmo jeito da 106: quem decide
   (quem pode marcar, até quando, quem lê) é o banco; aqui só se leva e traz.
   ============================================================================= */
export async function presencasDoDia(equipeId: string, data: string): Promise<PresencaDoLider[]> {
  const { data: r, error } = await sb()!.rpc('presencas_do_dia', { p_equipe: equipeId, p_data: data });
  if (error) throw error;
  return (r || []) as PresencaDoLider[];
}
export async function marcarChegada(cultoId: string, voluntarioId: string, chegou: boolean) {
  const { data: r, error } = await sb()!.rpc('marcar_chegada', { p_culto: cultoId, p_voluntario: voluntarioId, p_chegou: chegou });
  if (error) throw error;
  return r as { ok: boolean; erro?: string; chegou_em?: string | null; marcado_por?: string | null };
}
export async function comoFoiDaEquipe(equipeId: string, de: string, ate: string): Promise<ComoFoiDaEquipe[]> {
  const { data: r, error } = await sb()!.rpc('como_foi_da_equipe', { p_equipe: equipeId, p_de: de, p_ate: ate });
  if (error) throw error;
  return (r || []) as ComoFoiDaEquipe[];
}

/* O ROBÔ DO WHATSAPP, VISTO PELA LIDERANÇA (115, 26/10/2026). As duas
   funções conferem `lidera_equipe` no banco. `null` = não há o que mostrar:
   a 115 ainda não rodou, sem conexão de líder, ou o banco recusou; a tela
   esconde o bloco do robô e o "Mandar nos grupos" segue como antes. */
export async function roboSituacao(equipeId: string, data: string): Promise<{ robo: RoboNaTela; pedidos: PedidoNaTela[] } | null> {
  const s = sb();
  if (!s) return null;
  const { data: r, error } = await s.rpc('robo_situacao', { p_equipe: equipeId, p_data: data });
  if (error) {
    if (/PGRST202|42883|42501/.test(`${(error as any).code || ''} ${error.message || ''}`)) return null;
    throw error;
  }
  if (!r || (r as any).ok !== true) return null;
  return { robo: (r as any).robo as RoboNaTela, pedidos: ((r as any).pedidos || []) as PedidoNaTela[] };
}

export async function roboPedir(equipeId: string, data: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  const s = sb();
  if (!s) return { ok: false, erro: 'SEM_CONEXAO' };
  const { data: r, error } = await s.rpc('robo_pedir', { p_equipe: equipeId, p_data: data });
  if (error) throw error;
  return (r as any)?.ok === true ? { ok: true } : { ok: false, erro: String((r as any)?.erro || 'FALHA') };
}

export async function salvarConfig(equipeId: string, dados: any) {
  const { error } = await sb()!.from('config').upsert({ equipe_id: equipeId, dados }, { onConflict: 'equipe_id' });
  if (error) throw error;
}

/* 19/11/2026 · O FORMATO DE UM SÁBADO (o cartão do dia, na Escala): escala
   completa ou só os postos da escala pequena. A escolha mora em
   `config.dados.sabadoPequeno.dias`, e a configuração vai inteira para o
   banco; por isso lê a linha de agora antes de gravar, e não a que a tela
   carregou: uma mudança dos Ajustes em outra aba não se perde aqui. */
export async function salvarFormatoDoSabado(equipeId: string, data: string, formato: FormatoDoSabado) {
  const s = sb()!;
  const { data: linha, error } = await s.from('config').select('dados').eq('equipe_id', equipeId).maybeSingle();
  if (error) throw error;
  const dados = linha?.dados && typeof linha.dados === 'object' ? linha.dados as Record<string, any> : {};
  const sp = sabadoPequenoDe({ config: dados } as any);
  if (!sp) throw new Error('SABADO_PEQUENO_DESLIGADO');
  const { error: e2 } = await s.from('config')
    .upsert({ equipe_id: equipeId, dados: { ...dados, sabadoPequeno: comFormatoDoSabado(sp, data, formato) } }, { onConflict: 'equipe_id' });
  if (e2) throw e2;
}

/* Era um update ou insert por função, em série, e nenhum deles olhava o erro:
   cair no meio deixava a lista de postos da área pela metade e a tela dizia
   "Salvo". Agora é a RPC `salvar_funcoes` (migração 32): uma transação, e ela
   ainda recusa explicitamente função de outro ministério em vez de deixar a
   RLS fazer a linha sumir em silêncio. */
export async function salvarFuncoes(equipeId: string, funcoes: { id?: string; nome: string; simultanea: boolean; ordem: number; ativa: boolean; exigeSexo?: 'M' | 'F' }[]) {
  /* a RPC fala a língua do banco (exige_sexo), o motor fala a da tela
     (exigeSexo). A tradução mora aqui, que é a fronteira. `null` é
     explícito: sem ele, tirar a exigência de um posto não apagaria nada. */
  const p_funcoes = funcoes.map(f => ({
    id: f.id, nome: f.nome, simultanea: f.simultanea, ordem: f.ordem, ativa: f.ativa,
    exige_sexo: f.exigeSexo || null,
  }));
  const { error } = await sb()!.rpc('salvar_funcoes', { p_equipe: equipeId, p_funcoes });
  if (error) throw error;
}

export async function removerFuncao(id: string) {
  const { error } = await sb()!.from('funcoes').delete().eq('id', id);
  if (error) throw error;
}

/* -------------------------------------------------------------- líderes --- */
export type LinhaLider = { email: string; equipe_id: string | null };

/* equipe_id null = organiza todos os ministérios. Preenchido = só aquele.
   A mesma pessoa pode aparecer duas vezes, uma por ministério. */
export async function listarLideres(): Promise<LinhaLider[]> {
  const { data, error } = await sb()!.from('lideres').select('email,equipe_id').order('email');
  if (error) throw error;
  return (data || []) as LinhaLider[];
}
export async function addLider(email: string, equipeId: string | null) {
  const { error } = await sb()!.from('lideres')
    .insert({ email: email.trim().toLowerCase(), equipe_id: equipeId });
  if (error) throw error;
}
export async function removerLider(email: string, equipeId: string | null) {
  let q = sb()!.from('lideres').delete().eq('email', email);
  q = equipeId ? q.eq('equipe_id', equipeId) : q.is('equipe_id', null);
  const { error } = await q;
  if (error) throw error;
}
/* 18/09/2026: quem organiza nunca teve senha, entrava só pelo link do
   email. A senha é da conta de quem está logado (Supabase Auth), não de um
   ministério: por isso não passa por RLS nem por tabela nossa. Quem chegou
   pelo link de acesso pode criar a senha aqui mesmo, sem outro email. */
export async function definirMinhaSenha(senha: string) {
  const { error } = await sb()!.auth.updateUser({ password: senha });
  if (error) throw error;
}

/* quem organiza TUDO é quem pode dar e tirar acesso */
export async function souOrganizadorGeral(): Promise<boolean> {
  const { data, error } = await sb()!.rpc('lidera_tudo');
  if (error) return false;
  return !!data;
}

/* o líder confere o nível que a pessoa declarou no auto-cadastro */
export async function conferirVoluntario(id: string) {
  const { error } = await sb()!.rpc('conferir_voluntario', { p_id: id });
  if (error) throw error;
}
