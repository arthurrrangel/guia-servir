/* AS REGRAS DO ROBÔ E UMA SEMANA DE MENTIRA · 26/10/2026.

   Sem WhatsApp, sem rede, sem relógio de verdade. Primeiro as funções puras
   (regras.mjs); depois a rodada inteira (rodada.mjs) numa semana simulada:
   quinta 29/10 a domingo 01/11, com o Follow de sábado (19h) e o culto de
   domingo (10h), um WhatsApp de mentira que guarda o que "saiu" e um sistema
   de mentira que responde como /api/robo/grupos.

   02/12/2026: o reenvio até o dia do culto, na semana em que foi pedido
   (quinta 03/12 a domingo 06/12, com o estado que o robô gravou na quarta).

   Roda com `node testes/regras.test.mjs` (na pasta do robô). */

import * as R from '../regras.mjs';
import { executarRodada } from '../rodada.mjs';
import { CONFIG } from '../config.mjs';
import { matriz, paraPagina, paraTerminal } from '../qr.mjs';

/* a configuração da Mídia (o ministério que sai sozinho), com as regras gerais */
const MIDIA = R.configDoMinisterio(CONFIG, 'midia');

let falhas = 0, feitas = 0;
const ok = (c, rot, extra = '') => { feitas++; if (!c) { falhas++; console.log('  FALHOU:', rot, extra); } };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ============================================================ puras === */

/* hora de Brasília */
{
  const a = R.agoraSP(new Date('2026-10-29T22:58:00Z'));
  ok(a.data === '2026-10-29' && a.min === 19 * 60 + 58, 'agoraSP: 22:58 UTC é 19:58 em Brasília', JSON.stringify(a));
  const b = R.agoraSP(new Date('2026-10-30T02:30:00Z'));
  ok(b.data === '2026-10-29' && b.min === 23 * 60 + 30, 'agoraSP: depois da meia-noite UTC ainda é o dia anterior', JSON.stringify(b));
  ok(R.somaDias('2026-10-30', 2) === '2026-11-01' && R.somaDias('2026-11-01', -2) === '2026-10-30', 'somaDias atravessa o mês');
  ok(R.diasEntre('2026-10-29', '2026-11-01') === 3, 'diasEntre');
}
/* hora do culto e começo */
{
  ok(R.horaDoCulto('10h') === 600 && R.horaDoCulto('19h30') === 1170 && R.horaDoCulto('19h') === 1140, 'horaDoCulto lê 10h, 19h e 19h30');
  ok(R.horaDoCulto('') === null && R.horaDoCulto('19:30') === null && R.horaDoCulto(null) === null, 'horaDoCulto: sem hora conhecida é null');
  const ag = { data: '2026-10-31', min: 18 * 60 };
  ok(!R.cultoJaComecou('2026-10-31', '19h', ag) && R.cultoJaComecou('2026-10-31', '19h', { ...ag, min: 1140 }), 'cultoJaComecou na hora exata');
  ok(R.cultoJaComecou('2026-10-30', '19h', ag) && !R.cultoJaComecou('2026-11-01', '10h', ag), 'dia passado começou; dia futuro não');
  ok(!R.cultoJaComecou('2026-10-31', '', { ...ag, min: 1439 }), 'sem hora: não começou até o fim do dia');
}
/* rodadas devidas */
{
  const rod = CONFIG.rodadas;
  const ag = (min) => ({ data: '2026-10-29', min });
  ok(igual(R.rodadasDevidas(rod, ag(1197), {}, 90).map((r) => r.hhmm), []), 'às 19:57 a das 19:58 não é devida');
  ok(igual(R.rodadasDevidas(rod, ag(1198), {}, 90).map((r) => r.hhmm), ['19:58']), 'às 19:58 é');
  ok(igual(R.rodadasDevidas(rod, ag(1198 + 90), {}, 90).map((r) => r.hhmm), ['19:58']), 'no fim da tolerância ainda é');
  ok(igual(R.rodadasDevidas(rod, ag(1198 + 91), {}, 90).map((r) => r.hhmm), []), 'depois da tolerância não é mais');
  ok(igual(R.rodadasDevidas(rod, ag(1200), { '19:58': '2026-10-29' }, 90).map((r) => r.hhmm), []), 'a que já rodou hoje não roda de novo');
  ok(igual(R.rodadasDevidas(rod, ag(1200), { '19:58': '2026-10-28' }, 90).map((r) => r.hhmm), ['19:58']), 'a de ontem não conta');
}
/* quando a escala sai pela primeira vez, e de quem ela é */
{
  const m = R.momentoDaPrimeira('2026-10-31', CONFIG.rodadas, 2);
  ok(m === Date.parse('2026-10-29T19:58:00-03:00'), 'a do sábado 31/10 sai quinta 29/10 às 19:58', new Date(m).toISOString());
  const prim = { hhmm: '19:58', primeira: true }, manha = { hhmm: '09:00', primeira: false };
  ok(R.primeiraPermitida(2, prim, 2) && !R.primeiraPermitida(2, manha, 2), 'daqui a 2 dias: só na rodada da noite');
  ok(R.primeiraPermitida(1, manha, 2) && R.primeiraPermitida(0, manha, 2), 'a que ficou para trás sai em qualquer rodada');
  ok(!R.primeiraPermitida(3, prim, 2) && !R.primeiraPermitida(-1, prim, 2), 'fora da janela, nunca');
  ok(!R.primeiraPermitida(1, manha, 2, m, m + 1) && R.primeiraPermitida(1, manha, 2, m, m), 'hora de sair antes de o robô começar: não é dele');
}
/* nome de grupo */
{
  const nfd = 'Multimídia · Geral';
  ok(R.mesmoNome('Multimídia · Geral', nfd), 'acento composto e decomposto são o mesmo nome');
  ok(R.mesmoNome(' Multimídia  ·  Geral ', 'Multimídia · Geral'), 'espaços sobrando não importam');
  ok(!R.mesmoNome('Multimídia • Geral', 'Multimídia · Geral') && !R.mesmoNome('Multimídia · Geral 2', 'Multimídia · Geral'), 'outro ponto ou outro nome: diferente');
  ok(!R.mesmoNome('', '') && !R.mesmoNome(null, undefined), 'vazio nunca casa');
}
/* telefones brasileiros e quem está no grupo */
{
  ok(igual(R.variantesBR('5521988887777'), ['5521988887777', '552188887777']), 'celular com 9: também sem o 9');
  ok(igual(R.variantesBR('552188887777'), ['552188887777', '5521988887777']), 'celular sem o 9: também com o 9');
  ok(igual(R.variantesBR('552133334444'), ['552133334444']), 'fixo: só ele');
  ok(igual(R.variantesBR(''), []) && igual(R.variantesBR(null), []), 'vazio: nada');
  const part = [
    { id: '111111111111111@lid', phoneNumber: '552188887777@s.whatsapp.net' }, // conta antiga, sem o 9
    { id: '5521977776666@s.whatsapp.net' },                                    // grupo antigo, pelo número
    { id: '222222222222222@lid' },                                             // número escondido
  ];
  const r = R.mencoesNoGrupo(part, ['5521988887777', '5521977776666', '5521966665555']);
  ok(r[0].jid === '111111111111111@lid', 'acha pelo número do grupo "@lid", mesmo sem o 9 na conta', JSON.stringify(r[0]));
  ok(r[1].jid === '5521977776666@s.whatsapp.net', 'acha pelo número no grupo antigo');
  ok(r[2].jid === null, 'quem não está no grupo fica sem menção');
}
/* aplicar as menções */
{
  const mencoes = [{ nome: 'Ana', telefone: '552197654321' }, { nome: 'Bia', telefone: '5521976543210' }, { nome: 'Caio', telefone: '5521911112222' }];
  const texto = 'Falta confirmar: @5521976543210, @552197654321 e @5521911112222. Ver @5521999999999.';
  const res = R.aplicarMencoes(texto, mencoes, [
    { telefone: '552197654321', jid: '333@lid' }, { telefone: '5521976543210', jid: '444@lid' }, { telefone: '5521911112222', jid: null },
  ]);
  ok(res.texto === 'Falta confirmar: @444, @333 e Caio. Ver @5521999999999.', 'troca o número inteiro, nunca um pedaço; sem grupo vira o nome', res.texto);
  ok(igual(res.mentions, ['444@lid', '333@lid']), 'menciona só quem está no grupo, na ordem do texto', JSON.stringify(res.mentions));
  const dup = R.aplicarMencoes('@5521911112222 e @5521911112222', [{ nome: 'C', telefone: '5521911112222' }], [{ telefone: '5521911112222', jid: '9@lid' }]);
  ok(dup.texto === '@9 e @9' && igual(dup.mentions, ['9@lid']), 'a mesma pessoa duas vezes: uma menção só');
  const j = R.juntarCobrancas([{ texto: 'sábado', mentions: ['1@lid', '2@lid'] }, { texto: 'domingo', mentions: ['2@lid', '3@lid'] }]);
  ok(j.texto === 'sábado\n\ndomingo' && igual(j.mentions, ['1@lid', '2@lid', '3@lid']), 'duas cobranças viram uma mensagem');
}
/* o registro não leva nome nem telefone */
{
  const r = R.resumoSemDados('ESCALA\nAna Lima\n@5521988887777 e @111111111111111');
  ok(igual(r, { linhas: 3, caracteres: 49, mencoes: 2 }) && !JSON.stringify(r).match(/Ana|5521/), 'resumo só com números', JSON.stringify(r));
  const e = { envios: { '2026-09-01': {}, '2026-10-30': {} }, cobrancas: { '2026-09-01': {} } };
  R.podar(e, '2026-10-30', 30);
  ok(igual(Object.keys(e.envios), ['2026-10-30']) && igual(Object.keys(e.cobrancas), []), 'podar tira o que tem mais de 30 dias');
}
/* o plano de um dia */
{
  const grupos = { 'Grupo geral': 'G', 'Multimídia · Foto': 'F' };
  const resp = (linhas, extra = {}) => ({ ok: true, culto: { preenchidos: 3, hora: '19h' }, linhas, ...extra });
  const L = (gid, nome, ass, vazio = false) => ({ gid, nome, texto: vazio ? '' : `texto ${gid} ${ass}`, ass, vazio });
  let p = R.planoDoDia({ resposta: resp([L('geral', 'Grupo geral', 'a'), L('g2', 'Multimídia · Foto', 'b')]), estadoDoDia: {}, grupos, primeiraPermitida: true, comecou: false });
  ok(igual(p.acoes.map((a) => [a.tipo, a.grupo]), [['primeira', 'G'], ['primeira', 'F']]), 'primeira vez: as duas linhas');
  p = R.planoDoDia({ resposta: resp([L('geral', 'Grupo geral', 'a')]), estadoDoDia: {}, grupos, primeiraPermitida: false, comecou: false });
  ok(!p.acoes.length, 'primeira não permitida: nada');
  const est = { geral: { ass: 'a', situacao: 'postado', versao: 1 }, g2: { ass: 'b', situacao: 'postado', versao: 1 } };
  p = R.planoDoDia({ resposta: resp([L('geral', 'Grupo geral', 'a'), L('g2', 'Multimídia · Foto', 'b2')]), estadoDoDia: est, grupos, primeiraPermitida: false, comecou: false });
  ok(igual(p.acoes.map((a) => [a.tipo, a.grupo]), [['atualizacao', 'F']]), 'mudou só a Foto: só ela de novo');
  p = R.planoDoDia({ resposta: resp([L('g2', 'Multimídia · Foto', 'b9')]), estadoDoDia: { g2: { ass: 'b', situacao: 'postado', versao: 4 } }, grupos, primeiraPermitida: true, comecou: false });
  ok(!p.acoes.length && p.avisos[0]?.chave === 'versoes:g2', 'na quarta versão para de repor e avisa', JSON.stringify(p.avisos));
  p = R.planoDoDia({ resposta: resp([L('g2', 'Multimídia · Foto', 'b9')]), estadoDoDia: { g2: { ass: 'b', situacao: 'incerto', versao: 1 } }, grupos, primeiraPermitida: true, comecou: false });
  ok(!p.acoes.length && p.avisos[0]?.chave === 'incerto:g2', 'incerto não repete, avisa');
  p = R.planoDoDia({ resposta: resp([L('g2', 'Multimídia · Foto', 'x', true)]), estadoDoDia: { g2: { ass: 'b', situacao: 'postado', versao: 1 } }, grupos, primeiraPermitida: true, comecou: false });
  ok(!p.acoes.length && p.avisos[0]?.chave === 'vazio:g2', 'grupo que ficou vazio depois do envio: avisa, não manda');
  p = R.planoDoDia({ resposta: resp([L('g9', 'Multimídia · Outro', 'z')]), estadoDoDia: {}, grupos, primeiraPermitida: true, comecou: false });
  ok(!p.acoes.length && p.avisos[0]?.chave === 'semgrupo:Multimídia · Outro', 'linha fora da tabela: pula e avisa');
  p = R.planoDoDia({ resposta: resp([L('geral', 'Grupo geral', 'a')]), estadoDoDia: {}, grupos, primeiraPermitida: true, comecou: true });
  ok(!p.acoes.length, 'culto começou: nada');
  p = R.planoDoDia({ resposta: { ok: false }, estadoDoDia: {}, grupos, primeiraPermitida: true, comecou: false });
  ok(!p.acoes.length, 'resposta ruim: nada');
}
/* cobrar? */
{
  const cfg = { cobrancaDepoisDaEscalaH: 6, cobrancaIntervaloMinimoH: 6 };
  const t0 = Date.parse('2026-10-29T22:58:00Z');
  const resp = { ok: true, cobranca: { texto: 'x', pendentes: 2, mencoes: [] } };
  const est = { geral: { situacao: 'postado', em: new Date(t0).toISOString() } };
  ok(!R.deveCobrar({ resposta: resp, estadoDoDia: est, agoraMs: t0 + 5 * 3600000, cfg, comecou: false }), 'escala no grupo há menos de 6 h: não cobra');
  ok(R.deveCobrar({ resposta: resp, estadoDoDia: est, agoraMs: t0 + 7 * 3600000, cfg, comecou: false }), 'depois de 6 h: cobra');
  ok(!R.deveCobrar({ resposta: resp, estadoDoDia: est, agoraMs: t0 + 7 * 3600000, cfg, comecou: true }), 'culto começou: não cobra');
  ok(!R.deveCobrar({ resposta: { ok: true, cobranca: { texto: 'x', pendentes: 0 } }, estadoDoDia: est, agoraMs: t0 + 7 * 3600000, cfg, comecou: false }), 'ninguém faltando: não cobra');
  ok(!R.deveCobrar({ resposta: resp, estadoDoDia: {}, agoraMs: t0 + 7 * 3600000, cfg, comecou: false }), 'escala não postada pelo robô: não cobra');
  ok(!R.deveCobrar({ resposta: resp, estadoDoDia: est, cobranca: { em: new Date(t0 + 4 * 3600000).toISOString(), situacao: 'postado' }, agoraMs: t0 + 7 * 3600000, cfg, comecou: false }), 'cobrou há 3 h: espera');
  ok(!R.deveCobrar({ resposta: resp, estadoDoDia: est, cobranca: { situacao: 'incerto', em: new Date(t0).toISOString() }, agoraMs: t0 + 20 * 3600000, cfg, comecou: false }), 'cobrança incerta: parada até conferir');
}

/* ===================================================== a semana de mentira === */

const JID = (n) => `120363${String(n).padStart(12, '0')}@g.us`;
const GRUPOS_WA = Object.fromEntries([...new Set(Object.values(MIDIA.grupos))].map((nome, i) => [nome, { jid: JID(i + 1), soAdmin: false, admin: true, participantes: 20 }]));
const PARTICIPANTES_GERAL = [
  { id: '111111111111111@lid', phoneNumber: '552188887777@s.whatsapp.net' },
  { id: '5521977776666@s.whatsapp.net' },
  { id: '222222222222222@lid' },
];

/* o sistema de mentira: Follow no sábado 31/10 (19h) e culto no domingo 01/11 (10h).
   `outra` troca a semana (as assinaturas, quem falta, a hora de cada culto e
   as linhas que são só a frase de quem não serve: `avisos[data][gid]`) */
function sistema(outra = {}) {
  const ass = outra.ass || { '2026-10-31': { geral: 's1', g1: 's1p', g2: 's1f' }, '2026-11-01': { geral: 'd1', g1: 'd1p', g2: 'd1f' } };
  const pend = outra.pend || { '2026-10-31': 2, '2026-11-01': 1 };
  const horas = outra.horas || { '2026-10-31': '19h' };
  const avisos = outra.avisos || {};
  const falhaEm = new Set();
  const lidos = [];
  const ler = async (data) => {
    lidos.push(data);
    if (falhaEm.has(data)) throw new Error('o sistema respondeu 503');
    const a = ass[data];
    if (!a) return { ok: true, data, culto: { existe: false, preenchidos: 0, postos: 0 }, linhas: [], cobranca: null };
    const hora = horas[data] || '10h';
    const mencoes = [{ nome: 'Ana', telefone: '5521988887777' }, { nome: 'Bia', telefone: '5521966665555' }].slice(0, pend[data]);
    const aviso = (gid) => !!avisos[data]?.[gid];
    return {
      ok: true, data, equipe: { slug: 'midia', nome: 'Mídia' },
      culto: { existe: true, evento: hora === '19h' ? 'Follow' : 'Culto', hora, postos: 5, preenchidos: 4 },
      linhas: [
        { gid: 'geral', nome: 'Grupo geral', texto: `ESCALA ${data} ${a.geral}`, ass: a.geral, vazio: false, aviso: false },
        { gid: 'g1', nome: 'Multimídia · Projeção', texto: `PROJEÇÃO ${data} ${a.g1}`, ass: a.g1, vazio: false, aviso: aviso('g1') },
        { gid: 'g2', nome: 'Multimídia · Foto', texto: `FOTO ${data} ${a.g2}`, ass: a.g2, vazio: false, aviso: aviso('g2') },
        { gid: 'g3', nome: 'Multimídia · Head', texto: '', ass: 'h', vazio: true, aviso: false },
      ],
      cobranca: pend[data] ? { texto: `${data}: falta confirmar ${mencoes.map((m) => '@' + m.telefone).join(' e ')}`, mencoes, pendentes: pend[data] } : null,
    };
  };
  return { ler, ass, pend, horas, avisos, falhaEm, lidos };
}

/* o WhatsApp de mentira: guarda o que saiu; `falhar` diz qual envio dá erro e de que fase */
function whatsapp() {
  const saiu = [];
  const w = {
    saiu, falhar: null, mapa: { ...GRUPOS_WA }, aberto: () => true, esperarAberto: async () => {},
    tentativas: 0,
    mapearGrupos: async (nomes) => Object.fromEntries(nomes.map((n) => [n, w.mapa[n] || { erro: 'não achei o grupo' }])),
    mencoesDoGrupo: async (jid, tels) => R.mencoesNoGrupo(PARTICIPANTES_GERAL, tels),
    postar: async (jid, texto, mentions) => {
      w.tentativas++;
      const f = w.falhar?.(w.tentativas, jid, texto);
      if (f) { const e = new Error('falha de mentira'); e.fase = f; throw e; }
      saiu.push({ jid, texto, mentions });
      return 'id' + w.tentativas;
    },
  };
  return w;
}
const nomeDoJid = (jid) => Object.entries(GRUPOS_WA).find(([, g]) => g.jid === jid)?.[0];

/* roda as rodadas de um dia, na hora certa de cada uma; `pular` deixa uma de fora (Mac dormindo) */
async function semana({ inicio, dias, sis = sistema(), wa = whatsapp(), pular = new Set(), antes = () => {}, ctx = {}, cfg = MIDIA }) {
  const estado = ctx.estado || { inicio, envios: {}, cobrancas: {}, rodadas: {} };
  const avisos = [];
  let pausadoEm = null;
  for (const dia of dias) {
    for (const rodada of CONFIG.rodadas) {
      const quando = Date.parse(`${dia}T${rodada.hhmm}:00-03:00`);
      if (pular.has(`${dia} ${rodada.hhmm}`)) continue;
      antes(dia, rodada.hhmm, sis, wa, estado);
      const agora = R.agoraSP(new Date(quando));
      const res = await executarRodada({
        wa, lerDia: sis.ler, rodada, agora, estado, cfg,
        avisar: (t, k) => avisos.push({ t, k, dia, hh: rodada.hhmm }), log: () => {},
        pausado: () => !!pausadoEm, pausar: (m) => { pausadoEm = m; }, espera: async () => {}, salvar: () => {},
        agoraMs: () => quando,
      });
      (ctx.resultados ||= []).push({ dia, hh: rodada.hhmm, ...res });
    }
  }
  return { estado, avisos, saiu: wa.saiu, sis, wa, pausadoEm: () => pausadoEm, ctx };
}
const DIAS = ['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'];
const resumo = (saiu) => saiu.map((m) => `${nomeDoJid(m.jid)} | ${m.texto.split('\n')[0].slice(0, 40)}`);

/* A · a semana normal, com o robô ligado desde segunda */
{
  const r = await semana({ inicio: '2026-10-26T18:00:00.000Z', dias: DIAS });
  const s = resumo(r.saiu);
  ok(s.length === 10, 'semana normal: 10 mensagens', JSON.stringify(s, null, 1));
  ok(igual(s.slice(0, 3), ['Multimídia · Geral | ESCALA 2026-10-31 s1', 'Multimídia · Projeção | PROJEÇÃO 2026-10-31 s1p', 'Multimídia · Foto | FOTO 2026-10-31 s1f']),
    'quinta 19:58: o Follow de sábado no geral e nos grupos, e nada no grupo vazio (Head)', JSON.stringify(s.slice(0, 3)));
  ok(s[3].startsWith('Multimídia · Geral | 2026-10-31: falta confirmar @1111'), 'sexta 12:00: a primeira cobrança do sábado', s[3]);
  ok(igual(s.slice(4, 7), ['Multimídia · Geral | ESCALA 2026-11-01 d1', 'Multimídia · Projeção | PROJEÇÃO 2026-11-01 d1p', 'Multimídia · Foto | FOTO 2026-11-01 d1f'])
    && s[7].startsWith('Multimídia · Geral | 2026-10-31: falta confirmar @1111') && !r.saiu[7].texto.includes('2026-11-01'),
    'sexta 19:58: o domingo nos grupos e a segunda cobrança do sábado', JSON.stringify(s.slice(4, 8)));
  ok(r.saiu[8].texto.startsWith('2026-10-31: falta') && r.saiu[8].texto.includes('\n\n2026-11-01: falta'), 'sábado 12:00: sábado e domingo numa cobrança só', r.saiu[8].texto);
  ok(s[9].startsWith('Multimídia · Geral | 2026-11-01: falta'), 'sábado 19:58: o Follow começou, cobra só o domingo', s[9]);
  const c = r.saiu[3];
  ok(c.texto === '2026-10-31: falta confirmar @111111111111111 e Bia', 'a cobrança marca quem está no grupo (pelo @lid) e escreve o nome de quem não está', c.texto);
  ok(igual(c.mentions, ['111111111111111@lid']), 'a menção vai com o endereço que o grupo usa', JSON.stringify(c.mentions));
  ok(r.saiu.every((m) => !/@55\d{10,11}/.test(m.texto)), 'nenhum telefone cru sai no grupo');
  ok(r.estado.envios['2026-10-31'].geral.situacao === 'postado' && r.estado.envios['2026-10-31'].g3 === undefined, 'estado: o geral postado; o grupo vazio sem registro');
  ok(r.estado.cobrancas['2026-10-31'].vezes === 3 && r.estado.cobrancas['2026-11-01'].vezes === 2, 'três cobranças do sábado e duas do domingo', JSON.stringify(r.estado.cobrancas));
  ok(r.ctx.resultados.every((x) => x.completa), 'todas as rodadas completas');
  ok(!r.saiu.some((m) => m.jid === GRUPOS_WA['Multimídia · Head'].jid), 'nada no Head (linha vazia)');
}

/* B · a escala muda depois do envio: a versão nova vai só onde mudou, até o limite */
{
  const r = await semana({
    inicio: '2026-10-26T18:00:00.000Z', dias: ['2026-10-29', '2026-10-30'],
    antes: (dia, hh, sis) => {
      if (dia === '2026-10-30' && hh === '09:00') { sis.ass['2026-10-31'].geral = 's2'; sis.ass['2026-10-31'].g2 = 's2f'; }
      if (dia === '2026-10-30' && hh === '12:00') { sis.ass['2026-10-31'].g2 = 's3f'; }
      if (dia === '2026-10-30' && hh === '19:58') { sis.ass['2026-10-31'].g2 = 's4f'; }
    },
  });
  const s = resumo(r.saiu);
  ok(igual(s.slice(3, 5), ['Multimídia · Geral | ESCALA 2026-10-31 s2', 'Multimídia · Foto | FOTO 2026-10-31 s2f']), 'sexta 09:00: geral e Foto de novo, Projeção não', JSON.stringify(s));
  ok(s.filter((x) => x.includes('FOTO 2026-10-31')).length === 4, 'Foto: quatro versões (a primeira e três trocas)', JSON.stringify(s));
  ok(r.estado.envios['2026-10-31'].g2.versao === 4, 'a quarta versão gravada');
  /* a quinta troca não sai: passa do limite e avisa */
  const sis = r.sis;
  sis.ass['2026-10-31'].g2 = 's5f';
  const antes = r.saiu.length;
  const res = await executarRodada({
    wa: r.wa, lerDia: sis.ler, rodada: CONFIG.rodadas[0], agora: R.agoraSP(new Date('2026-10-31T12:00:00Z')), estado: r.estado, cfg: MIDIA,
    avisar: (t, k) => r.avisos.push({ t, k }), log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {},
    agoraMs: () => Date.parse('2026-10-31T12:00:00Z'),
  });
  ok(r.saiu.length === antes && res.completa, 'a quinta versão não sai');
  ok(r.avisos.some((a) => a.k === '2026-10-31:versoes:g2'), 'e o Arthur é avisado');
}

/* C · marco zero: escala cuja hora de sair veio antes de o robô começar não é dele */
{
  const r = await semana({ inicio: '2026-10-30T23:30:00.000Z', dias: DIAS }); /* sexta 20:30, depois das duas horas de sair */
  ok(r.saiu.length === 0, 'robô ligado sexta 20:30: não manda sábado nem domingo, nem cobra', JSON.stringify(resumo(r.saiu)));
  const r2 = await semana({ inicio: '2026-10-29T22:00:00.000Z', dias: DIAS }); /* quinta 19:00 */
  ok(resumo(r2.saiu)[0] === 'Multimídia · Geral | ESCALA 2026-10-31 s1', 'robô ligado quinta 19:00: manda o sábado às 19:58');
  const r3 = await semana({ inicio: '2026-10-30T12:00:00.000Z', dias: DIAS }); /* sexta 09:00 */
  ok(!resumo(r3.saiu).some((x) => x.includes('2026-10-31')) && resumo(r3.saiu).some((x) => x.includes('ESCALA 2026-11-01')),
    'robô ligado sexta 09:00: o sábado fica com quem já mandava; o domingo é dele', JSON.stringify(resumo(r3.saiu)));
}

/* D · Mac dormindo na quinta 19:58: o sábado sai na sexta 09:00 */
{
  const r = await semana({ inicio: '2026-10-26T18:00:00.000Z', dias: ['2026-10-29', '2026-10-30'], pular: new Set(['2026-10-29 19:58']) });
  const s = resumo(r.saiu);
  ok(igual(s.slice(0, 3), ['Multimídia · Geral | ESCALA 2026-10-31 s1', 'Multimídia · Projeção | PROJEÇÃO 2026-10-31 s1p', 'Multimídia · Foto | FOTO 2026-10-31 s1f']), 'a rodada das 09:00 manda o que ficou para trás', JSON.stringify(s));
  ok(!s.slice(0, 3).some((x) => x.includes('2026-11-01')), 'e não adianta o domingo');
}

/* E · falhas no envio */
{
  /* "antes": nada saiu; a rodada para e a próxima tentativa manda o resto sem repetir */
  const wa = whatsapp();
  wa.falhar = (n) => (n === 2 ? 'antes' : null);
  const sis = sistema();
  const estado = { inicio: '2026-10-26T18:00:00.000Z', envios: {}, cobrancas: {}, rodadas: {} };
  const rodar = (iso) => executarRodada({
    wa, lerDia: sis.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(iso),
  });
  const r1 = await rodar('2026-10-29T22:58:00Z');
  ok(!r1.completa && wa.saiu.length === 1, 'falha antes do envio: rodada incompleta, só o geral saiu', JSON.stringify(r1));
  const r2 = await rodar('2026-10-29T23:03:00Z');
  ok(r2.completa && igual(resumo(wa.saiu), ['Multimídia · Geral | ESCALA 2026-10-31 s1', 'Multimídia · Projeção | PROJEÇÃO 2026-10-31 s1p', 'Multimídia · Foto | FOTO 2026-10-31 s1f']),
    'a nova tentativa manda Projeção e Foto, sem repetir o geral', JSON.stringify(resumo(wa.saiu)));
}
{
  /* "durante": pode ter saído; fica incerto, não repete, o resto sai */
  const wa = whatsapp();
  wa.falhar = (n) => (n === 2 ? 'durante' : null);
  const avisos = [];
  const sis = sistema();
  const estado = { inicio: '2026-10-26T18:00:00.000Z', envios: {}, cobrancas: {}, rodadas: {} };
  const rodar = (iso) => executarRodada({
    wa, lerDia: sis.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    avisar: (t, k) => avisos.push(k), log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(iso),
  });
  const r1 = await rodar('2026-10-29T22:58:00Z');
  ok(!r1.completa && estado.envios['2026-10-31'].g1.situacao === 'incerto', 'envio incerto: gravado como incerto');
  await rodar('2026-10-29T23:03:00Z');
  ok(igual(resumo(wa.saiu), ['Multimídia · Geral | ESCALA 2026-10-31 s1', 'Multimídia · Foto | FOTO 2026-10-31 s1f']), 'a Projeção incerta não sai de novo; a Foto sai', JSON.stringify(resumo(wa.saiu)));
  ok(avisos.includes('2026-10-31:incerto:g1'), 'e o aviso de conferir a Projeção');
  /* conferido "não saiu": libera para a próxima rodada */
  delete estado.envios['2026-10-31'].g1;
  await rodar('2026-10-30T12:00:00Z');
  ok(resumo(wa.saiu).filter((x) => x.includes('PROJEÇÃO 2026-10-31')).length === 1, 'depois de conferido, a Projeção sai uma vez', JSON.stringify(resumo(wa.saiu)));
}
{
  /* "recusado": o WhatsApp devolveu erro; o robô pausa e nada mais sai */
  const r = await semana({
    inicio: '2026-10-26T18:00:00.000Z', dias: DIAS,
    wa: Object.assign(whatsapp(), {}),
    antes: (dia, hh, sis, wa) => { if (dia === '2026-10-29') wa.falhar = (n) => (n === 2 ? 'recusado' : null); },
  });
  ok(r.saiu.length === 1 && !!r.pausadoEm(), 'recusa na segunda mensagem: o robô se pausa e nada mais sai a semana toda', JSON.stringify(resumo(r.saiu)));
  ok(r.avisos.some((a) => String(a.k).startsWith('recusado:')), 'com aviso de recusa');
}
{
  /* o sistema fora num dia: os outros seguem e a rodada fica incompleta */
  const sis = sistema();
  sis.falhaEm.add('2026-10-31');
  const r = await semana({ inicio: '2026-10-26T18:00:00.000Z', dias: ['2026-10-30'], sis });
  const s = resumo(r.saiu);
  ok(!s.some((x) => x.includes('2026-10-31')) && s.some((x) => x.includes('ESCALA 2026-11-01')), 'sábado fora do ar não segura o domingo', JSON.stringify(s));
  ok(r.ctx.resultados.every((x) => !x.completa), 'e cada rodada fica incompleta para tentar de novo');
}
{
  /* grupo que sumiu do WhatsApp ou só deixa admin escrever: pula e avisa, o resto sai */
  const wa = whatsapp();
  wa.mapa = { ...GRUPOS_WA, 'Multimídia · Foto': undefined, 'Multimídia · Projeção': { ...GRUPOS_WA['Multimídia · Projeção'], soAdmin: true, admin: false } };
  const r = await semana({ inicio: '2026-10-26T18:00:00.000Z', dias: ['2026-10-29'], wa });
  ok(igual(resumo(r.saiu), ['Multimídia · Geral | ESCALA 2026-10-31 s1']), 'só o geral sai', JSON.stringify(resumo(r.saiu)));
  ok(r.avisos.some((a) => a.k === '2026-10-31:alvo:Multimídia · Foto') && r.avisos.some((a) => a.k === '2026-10-31:admin:Multimídia · Projeção'), 'com os dois avisos');
}
{
  /* pausado no meio da rodada: para na hora */
  const wa = whatsapp();
  let pausa = false;
  const orig = wa.postar;
  wa.postar = async (...a) => { const id = await orig(...a); pausa = true; return id; };
  const sis = sistema();
  const estado = { inicio: '2026-10-26T18:00:00.000Z', envios: {}, cobrancas: {}, rodadas: {} };
  const res = await executarRodada({
    wa, lerDia: sis.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date('2026-10-29T22:58:00Z')), estado, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => pausa, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse('2026-10-29T22:58:00Z'),
  });
  ok(wa.saiu.length === 1 && res.motivo === 'pausado', 'PAUSADO no meio: só a mensagem que já tinha saído', JSON.stringify(res));
}
{
  /* intervalo entre mensagens: uma pausa entre cada duas, nenhuma antes da primeira */
  let pausas = 0;
  const wa = whatsapp();
  const sis = sistema();
  await executarRodada({
    wa, lerDia: sis.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date('2026-10-29T22:58:00Z')),
    estado: { inicio: '2026-10-26T18:00:00.000Z', envios: {}, cobrancas: {}, rodadas: {} }, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async (faixa) => { pausas++; ok(igual(faixa, CONFIG.intervaloEntreMensagensS), 'a pausa usa a faixa da configuração'); },
    salvar: () => {}, agoraMs: () => Date.parse('2026-10-29T22:58:00Z'),
  });
  ok(pausas === wa.saiu.length - 1, 'uma pausa entre cada duas mensagens', `${pausas} pausas, ${wa.saiu.length} mensagens`);
}
{
  /* sem conexão: não lê nada, rodada incompleta */
  const wa = whatsapp();
  wa.aberto = () => false;
  wa.esperarAberto = async () => { throw new Error('não conectou'); };
  const sis = sistema();
  const res = await executarRodada({
    wa, lerDia: sis.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date('2026-10-29T22:58:00Z')),
    estado: { inicio: '2026-10-26T18:00:00.000Z', envios: {}, cobrancas: {}, rodadas: {} }, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.now(),
  });
  ok(!res.completa && wa.saiu.length === 0 && sis.lidos.length === 0, 'sem conexão: nada lido, nada mandado, tenta de novo');
}

/* F · grava antes de mandar: o que está no disco na hora do envio já diz "incerto" */
{
  const wa = whatsapp();
  const sis = sistema();
  const estado = { inicio: '2026-10-26T18:00:00.000Z', envios: {}, cobrancas: {}, rodadas: {} };
  let disco = null;
  const visto = [];
  const orig = wa.postar;
  wa.postar = async (...a) => { visto.push(JSON.parse(JSON.stringify(disco))); return orig(...a); };
  const rodar = (iso, extra = {}) => executarRodada({
    wa, lerDia: sis.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {},
    salvar: () => { disco = JSON.parse(JSON.stringify(estado)); }, agoraMs: () => Date.parse(iso), ...extra,
  });
  await rodar('2026-10-29T22:58:00Z');
  ok(visto[0]?.envios['2026-10-31']?.geral?.situacao === 'incerto' && /parou no meio/.test(visto[0].envios['2026-10-31'].geral.erro),
    'na hora do envio, o disco já diz "incerto" (se o Mac desligar, não repete)', JSON.stringify(visto[0]?.envios));
  ok(disco.envios['2026-10-31'].geral.situacao === 'postado' && disco.envios['2026-10-31'].g1.situacao === 'postado', 'depois de sair, "postado" no disco');
  /* o processo "morre" no meio do envio da Foto: o que sobra é o disco daquele instante */
  const morto = visto[2];
  ok(morto.envios['2026-10-31'].g2.situacao === 'incerto', 'Foto marcada incerta antes de sair');
  const wa2 = whatsapp();
  const avisos = [];
  const res = await executarRodada({
    wa: wa2, lerDia: sis.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date('2026-10-29T23:05:00Z')), estado: morto, cfg: MIDIA,
    avisar: (t, k) => avisos.push(k), log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {},
    agoraMs: () => Date.parse('2026-10-29T23:05:00Z'),
  });
  ok(res.completa && wa2.saiu.length === 0 && avisos.includes('2026-10-31:incerto:g2'), 'depois de religar: não repete a Foto, avisa para conferir', JSON.stringify(resumo(wa2.saiu)));
}
{
  /* sem conseguir gravar, nada sai */
  const wa = whatsapp();
  const sis = sistema();
  const avisos = [];
  const res = await executarRodada({
    wa, lerDia: sis.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date('2026-10-29T22:58:00Z')),
    estado: { inicio: '2026-10-26T18:00:00.000Z', envios: {}, cobrancas: {}, rodadas: {} }, cfg: MIDIA,
    avisar: (t, k) => avisos.push(k), log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {},
    salvar: () => { throw new Error('ENOSPC: disco cheio'); }, agoraMs: () => Date.parse('2026-10-29T22:58:00Z'),
  });
  ok(!res.completa && res.motivo === 'gravar' && wa.saiu.length === 0 && avisos.includes('gravar'), 'disco sem gravar: nada sai, e avisa', JSON.stringify(res));
}
{
  /* "antes" numa troca: volta a versão anterior gravada, e a troca sai na próxima tentativa */
  const wa = whatsapp();
  const sis = sistema();
  const estado = { inicio: '2026-10-26T18:00:00.000Z', envios: {}, cobrancas: {}, rodadas: {} };
  const rodar = (iso, rod = CONFIG.rodadas[2]) => executarRodada({
    wa, lerDia: sis.ler, rodada: rod, agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(iso),
  });
  await rodar('2026-10-29T22:58:00Z');
  sis.ass['2026-10-31'].g2 = 's2f';
  wa.falhar = (n, jid, texto) => (texto.includes('s2f') ? 'antes' : null);
  await rodar('2026-10-30T12:00:00Z', CONFIG.rodadas[0]);
  ok(estado.envios['2026-10-31'].g2.situacao === 'postado' && estado.envios['2026-10-31'].g2.ass === 's1f' && estado.envios['2026-10-31'].g2.versao === 1,
    '"antes" na troca: fica a versão anterior, não "incerto"', JSON.stringify(estado.envios['2026-10-31'].g2));
  wa.falhar = null;
  await rodar('2026-10-30T12:05:00Z', CONFIG.rodadas[0]);
  ok(estado.envios['2026-10-31'].g2.ass === 's2f' && estado.envios['2026-10-31'].g2.versao === 2 && resumo(wa.saiu).filter((x) => x.includes('FOTO 2026-10-31 s2f')).length === 1,
    'e a troca sai na tentativa seguinte, uma vez', JSON.stringify(estado.envios['2026-10-31'].g2));
}
{
  /* um dia sem leitura: a cobrança espera, e sai uma só, juntada, na tentativa seguinte */
  const r = await semana({ inicio: '2026-10-26T18:00:00.000Z', dias: ['2026-10-29', '2026-10-30'] });
  const sis = r.sis;
  sis.falhaEm.add('2026-11-01');
  const antes = r.saiu.length;
  const rodar = (iso) => executarRodada({
    wa: r.wa, lerDia: sis.ler, rodada: CONFIG.rodadas[1], agora: R.agoraSP(new Date(iso)), estado: r.estado, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(iso),
  });
  const r1 = await rodar('2026-10-31T15:00:00Z');
  ok(!r1.completa && r.saiu.length === antes, 'sábado 12:00 com o domingo fora do ar: a cobrança espera', JSON.stringify(resumo(r.saiu.slice(antes))));
  sis.falhaEm.clear();
  const r2 = await rodar('2026-10-31T15:05:00Z');
  ok(r2.completa && r.saiu.length === antes + 1 && r.saiu[antes].texto.includes('2026-10-31') && r.saiu[antes].texto.includes('2026-11-01'),
    'e sai uma só, com os dois dias, na tentativa seguinte', JSON.stringify(resumo(r.saiu.slice(antes))));
}
/* os grupos presos ao endereço do primeiro encontro */
{
  const m1 = { A: { jid: 'a@g.us' }, B: { jid: 'b@g.us' }, C: { erro: 'não achei o grupo' } };
  const p1 = R.conferirFixos(m1, {});
  ok(igual(p1.fixos, { A: 'a@g.us', B: 'b@g.us' }) && !p1.trocados.length && p1.mapa.A.jid === 'a@g.us', 'primeiro encontro: guarda os endereços');
  const p2 = R.conferirFixos({ A: { jid: 'a@g.us' }, B: { jid: 'x@g.us' }, C: { jid: 'c@g.us' } }, p1.fixos);
  ok(p2.mapa.A.jid === 'a@g.us' && !p2.mapa.B.jid && /não é mais o mesmo/.test(p2.mapa.B.erro) && igual(p2.trocados, ['B']), 'outro grupo com o nome B: não posta nele', JSON.stringify(p2.mapa.B));
  ok(p2.fixos.B === 'b@g.us' && p2.fixos.C === 'c@g.us', 'o endereço antigo continua guardado; o novo grupo C entra');
}

/* G · pedido do Arthur: mandar a escala de domingo já na segunda (--mandar-agora) */
{
  ok(igual(R.datasDaRodada('2026-10-26', 2, {}, []), ['2026-10-26', '2026-10-27', '2026-10-28']), 'datas da rodada: só a janela');
  ok(igual(R.datasDaRodada('2026-10-26', 2, { '2026-11-01': { geral: {} }, '2026-10-20': { geral: {} }, '2026-11-30': { geral: {} } }, ['2026-10-31', '2026-10-01', 'x']),
    ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-31', '2026-11-01']), 'mais as já postadas à frente e a pedida; nada do passado nem além da vigia');
  const sis = sistema();
  const wa = whatsapp();
  const estado = { inicio: '2026-10-26T20:38:54.000Z', envios: {}, cobrancas: {}, rodadas: {} };
  const avisos = [];
  const rodar = (iso, rodada, antecipar = []) => executarRodada({
    wa, lerDia: sis.ler, rodada, agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA, antecipar,
    avisar: (t, k) => avisos.push(k), log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {},
    agoraMs: () => Date.parse(iso),
  });
  const PEDIDO = { hhmm: 'pedido', primeira: false, cobrar: false };
  const r0 = await rodar('2026-10-26T21:00:00Z', PEDIDO, ['2026-11-01']);
  ok(r0.completa && igual(resumo(wa.saiu), ['Multimídia · Geral | ESCALA 2026-11-01 d1', 'Multimídia · Projeção | PROJEÇÃO 2026-11-01 d1p', 'Multimídia · Foto | FOTO 2026-11-01 d1f']),
    'segunda 18:00: o domingo sai no geral e nos grupos, sem cobrança e sem o sábado', JSON.stringify(resumo(wa.saiu)));
  /* a semana segue: terça a escala de domingo muda e a troca sai na rodada seguinte */
  sis.ass['2026-11-01'].g2 = 'd2f';
  for (const dia of ['2026-10-27', '2026-10-28']) for (const rod of CONFIG.rodadas) await rodar(`${dia}T${rod.hhmm}:00-03:00`, rod);
  const ateQuarta = resumo(wa.saiu).slice(3);
  ok(igual(ateQuarta, ['Multimídia · Foto | FOTO 2026-11-01 d2f']), 'a troca do domingo sai na terça 09:00, mesmo fora da janela de 2 dias', JSON.stringify(ateQuarta));
  ok(!wa.saiu.some((m) => m.texto.includes('falta confirmar')), 'e nenhuma cobrança do domingo antes de sexta');
  for (const rod of CONFIG.rodadas) await rodar(`2026-10-29T${rod.hhmm}:00-03:00`, rod);
  for (const rod of CONFIG.rodadas) await rodar(`2026-10-30T${rod.hhmm}:00-03:00`, rod);
  const s2 = resumo(wa.saiu).slice(4);
  ok(s2.filter((x) => x.includes('ESCALA 2026-11-01')).length === 0, 'sexta 19:58 não manda o domingo de novo', JSON.stringify(s2));
  ok(s2.filter((x) => x.includes('ESCALA 2026-10-31')).length === 1, 'o sábado sai na quinta 19:58, como sempre');
  const cob = wa.saiu.filter((m) => m.texto.includes('falta confirmar'));
  ok(cob.length === 2 && cob[0].texto.includes('2026-10-31') && cob[0].texto.includes('2026-11-01'), 'a cobrança do domingo começa na sexta 12:00 (janela de 2 dias), junto com a do sábado', JSON.stringify(cob.map((m) => m.texto.slice(0, 40))));
  /* pedido de dia que já começou: nada */
  const antes = wa.saiu.length;
  await rodar('2026-11-01T14:00:00Z', PEDIDO, ['2026-11-01']);
  ok(wa.saiu.length === antes, 'pedido depois de o culto começar: nada sai');
}

/* H · vários ministérios no mesmo estado (26/10: "Para todos os ministérios") */
{
  const e = { inicio: 'x', envios: { '2026-11-01': { geral: { situacao: 'postado' } } }, cobrancas: {}, rodadas: {} };
  ok(R.visaoDoMinisterio(e, 'midia', 'midia') === e, 'a Mídia continua no topo do estado (nada muda de lugar)');
  const v = R.visaoDoMinisterio(e, 'louvor', 'midia');
  v.envios['2026-11-01'] = { geral: { situacao: 'postado', grupo: 'Louvor · Equipe' } };
  v.cobrancas['2026-11-01'] = { vezes: 1 };
  ok(e.equipes.louvor.envios['2026-11-01'].geral.grupo === 'Louvor · Equipe' && e.equipes.louvor.cobrancas['2026-11-01'].vezes === 1,
    'o que a rodada grava na visão do Louvor fica em estado.equipes.louvor');
  ok(e.envios['2026-11-01'].geral.grupo === undefined, 'e não mistura com a Mídia (o "geral" de cada um é outro grupo)');
  ok(R.visaoDoMinisterio(e, 'louvor', 'midia').envios === e.equipes.louvor.envios, 'a segunda visão é a mesma');
  ok(v.inicio === 'x', 'a visão leva o começo do robô');
  const c = R.configDoMinisterio(CONFIG, 'louvor');
  ok(c.equipe === 'louvor' && c.grupos['Grupo geral'] === 'Louvor · Equipe' && !c.automatico && !c.grupoDaCobranca && c.diasDeVigia === CONFIG.diasDeVigia,
    'a configuração do Louvor: os grupos dele, sem cobrança, com as regras gerais');
  ok(R.configDoMinisterio(CONFIG, 'kids') === null, 'ministério fora da tabela: nada');
  const base = { principal: 'aa', ministerios: { aa: { automatico: true, grupos: { 'Grupo geral': 'A' }, grupoDaCobranca: 'A' }, bb: { grupos: { 'Grupo geral': 'B' } } } };
  ok(igual(R.conferirConfig(base), []), 'configuração boa: nenhum erro');
  const erros = (m) => R.conferirConfig({ ...base, ministerios: { ...base.ministerios, ...m } }).join(' | ');
  ok(/está em aa e em bb/.test(erros({ bb: { grupos: { 'Grupo geral': 'A' } } })), 'o mesmo grupo em dois ministérios: erro');
  ok(/só o ministério principal/.test(erros({ bb: { automatico: true, grupos: { 'Grupo geral': 'B' }, grupoDaCobranca: 'B' } })), 'outro ministério automático: erro');
  ok(/grupo da cobrança/.test(erros({ aa: { automatico: true, grupos: { 'Grupo geral': 'A' }, grupoDaCobranca: 'Z' } })), 'cobrança fora dos grupos: erro');
  ok(/sem grupos/.test(erros({ bb: { grupos: {} } })) && /sem grupo/.test(erros({ bb: { grupos: { x: '' } } })), 'ministério sem grupo ou linha vazia: erro');
  ok(/nome inválido/.test(erros({ 'B B': { grupos: { 'Grupo geral': 'C' } } })), 'ministério com nome fora do padrão do sistema: erro');
  ok(/principal/.test(R.conferirConfig({ ...base, principal: 'zz' }).join()), 'principal fora da lista: erro');
  /* podar: todos os ministérios, os pedidos velhos e a fila */
  const p = {
    envios: { '2026-09-01': {}, '2026-10-30': {} }, cobrancas: {}, rodadas: {},
    equipes: { louvor: { envios: { '2026-09-01': {}, '2026-10-29': {} }, cobrancas: { '2026-09-01': {} } } },
    pedidos: { velho: { em: '2026-10-27T10:00:00.000Z' }, novo: { em: '2026-10-29T10:00:00.000Z' }, torto: {} },
    relatos: Array.from({ length: 25 }, (_, i) => ({ id: 'r' + i })),
  };
  R.podar(p, '2026-10-30', 30);
  ok(igual(Object.keys(p.equipes.louvor.envios), ['2026-10-29']) && igual(Object.keys(p.equipes.louvor.cobrancas), []), 'podar tira o velho dos outros ministérios também');
  ok(igual(Object.keys(p.pedidos), ['novo']), 'e os pedidos do botão com mais de 2 dias', JSON.stringify(Object.keys(p.pedidos)));
  ok(p.relatos.length === 20 && p.relatos[0].id === 'r5', 'a fila de relatos guarda os 20 mais novos');
}

/* o estado gravado em 26/10 (só a Mídia, no topo) é lido como estava */
{
  const velho = { inicio: '2026-10-26T20:38:54.000Z', envios: { '2026-11-01': { geral: { situacao: 'postado', ass: 'x' } } }, cobrancas: { '2026-10-31': { vezes: 1 } }, rodadas: { '19:58': '2026-10-26' } };
  const n = R.normalizarEstado(velho);
  ok(n.envios === velho.envios && n.cobrancas === velho.cobrancas && n.rodadas === velho.rodadas && n.inicio === velho.inicio, 'o estado antigo fica onde estava (nada muda de lugar)');
  ok(igual(n.equipes, {}) && igual(n.pedidos, {}) && igual(n.relatos, []), 'e ganha o que falta, vazio');
  ok(igual(R.normalizarEstado({ relatos: 'torto' }).relatos, []), 'fila torta vira vazia');
}

/* I · o relatório de cada grupo e o resultado do pedido, como a tela mostra */
{
  const linhas = [
    { gid: 'geral', nome: 'Grupo geral', texto: 'a', ass: 'a1', vazio: false },
    { gid: 'g1', nome: 'Multimídia · Projeção', texto: 'b', ass: 'b1', vazio: false },
    { gid: 'g2', nome: 'Multimídia · Foto', texto: 'c', ass: 'c2', vazio: false },
    { gid: 'g3', nome: 'Multimídia · Head', texto: '', ass: 'h', vazio: true },
    { gid: 'g4', nome: 'Multimídia · Áudio', texto: 'd', ass: 'd1', vazio: false },
    { gid: 'g5', nome: 'Multimídia · Edição', texto: 'e', ass: 'e1', vazio: false },
    { gid: 'g6', nome: 'Multimídia · Transmissão', texto: 'f', ass: 'f1', vazio: false },
    { gid: 'g7', nome: 'Multimídia · Iluminação', texto: 'g', ass: 'g9', vazio: false },
  ];
  const desde = '2026-10-30T22:00:00.000Z';
  const estadoDoDia = {
    geral: { ass: 'a1', situacao: 'postado', em: '2026-10-30T22:01:00.000Z', versao: 1 },
    g1: { ass: 'b1', situacao: 'postado', em: '2026-10-29T22:58:00.000Z', versao: 1 },
    g2: { ass: 'c2', situacao: 'postado', em: '2026-10-30T22:02:00.000Z', versao: 2 },
    g5: { ass: 'e1', situacao: 'incerto', em: '2026-10-30T22:03:00.000Z', versao: 1 },
    g7: { ass: 'g1', situacao: 'postado', em: '2026-10-29T22:58:00.000Z', versao: 4 },
  };
  const rel = R.relatorioDoDia({ resposta: { linhas }, estadoDoDia, grupos: MIDIA.grupos, desde, motivos: { g6: 'só administrador escreve no grupo, e o número da igreja não é' } });
  ok(rel[0].linha === 'Grupo geral' && rel[0].ass === 'a1' && rel[1].linha === 'Multimídia · Projeção' && !('linha' in rel[3]), 'o mandado e o que já estava levam a linha e a assinatura (o pulado, não)', JSON.stringify(rel.slice(0, 4)));
  ok(igual(rel.map((g) => `${g.nome}:${g.situacao}${g.detalhe ? ':' + g.detalhe : ''}`), [
    'Multimídia · Geral:postado', 'Multimídia · Projeção:ja_estava', 'Multimídia · Foto:postado:versão nova',
    'Multimídia · Áudio:pulado:sem grupo do WhatsApp no robô', 'Multimídia · Edição:incerto',
    'Multimídia · Transmissão:pulado:só administrador escreve no grupo, e o número da igreja não é',
    'Multimídia · Iluminação:pulado:mudou depois de 4 versões; mande à mão se precisar',
  ]), 'cada grupo com o que aconteceu (o vazio fica de fora)', JSON.stringify(rel));
  const ok1 = R.resultadoDoPedido({ completa: true }, { grupos: rel, avisos: ['x'] });
  ok(ok1.status === 'enviado' && ok1.resultado.resumo === 'Mandado em 2 grupos; 1 já tinha; 1 para conferir; 3 não mandados.', 'o resumo conta cada situação', ok1.resultado.resumo);
  ok(igual(ok1.resultado.avisos, ['x']), 'os avisos do dia vão junto');
  const nada = R.resultadoDoPedido({ completa: true }, { grupos: [{ nome: 'A', situacao: 'ja_estava' }, { nome: 'B', situacao: 'ja_estava' }] });
  ok(nada.status === 'enviado' && nada.resultado.resumo === 'Nada novo: a escala já estava nos 2 grupos.', 'tudo já estava: nada novo', nada.resultado.resumo);
  ok(R.resultadoDoPedido({ completa: true }, { grupos: [{ nome: 'A', situacao: 'postado' }] }).resultado.resumo === 'Mandado em 1 grupo.', 'um grupo, no singular');
  const f = (r, dia) => { const x = R.resultadoDoPedido(r, dia); return `${x.status}|${x.resultado.resumo}`; };
  ok(/^falhou\|O culto deste dia já começou/.test(f({ completa: true }, { comecou: true, grupos: [] })), 'culto começado: falhou, com o motivo');
  ok(/^falhou\|Este dia não tem escala/.test(f({ completa: true }, { semEscala: true })), 'sem escala: falhou');
  ok(/^falhou\|Não consegui ler a escala/.test(f({ completa: false, motivo: 'leitura' }, { erro: 'leitura' })), 'sistema fora: falhou');
  ok(/^falhou\|Não terminou \(sem conexão com o WhatsApp\)\. Peça de novo/.test(f({ completa: false, motivo: 'sem conexão' }, undefined)), 'sem conexão: falhou, pede de novo');
  ok(f({ completa: false, motivo: 'durante' }, { grupos: [{ nome: 'A', situacao: 'postado' }, { nome: 'B', situacao: 'incerto' }] })
    === 'falhou|Não terminou (uma mensagem ficou incerta): mandado em 1 grupo; 1 para conferir. Peça de novo em alguns minutos; o que já saiu não repete.', 'parou no meio: o que saiu e o que faltou');
  ok(/^falhou\|O robô foi pausado no meio \(mandado em 1 grupo\)/.test(f({ completa: true, motivo: 'pausado' }, { grupos: [{ nome: 'A', situacao: 'postado' }] })), 'pausado no meio');
  ok(/^falhou\|O WhatsApp recusou/.test(f({ completa: true, motivo: 'recusado' }, { grupos: [] })), 'recusado: falhou e avisa o Arthur');
  ok(/^falhou\|Nenhuma linha deste dia tem grupo/.test(f({ completa: true }, { grupos: [] })), 'nenhuma linha com grupo: falhou');
  const muitos = R.resultadoDoPedido({ completa: true }, { grupos: Array.from({ length: 40 }, (_, i) => ({ nome: 'G' + i, situacao: 'postado' })), avisos: Array.from({ length: 15 }, () => 'a') });
  ok(muitos.resultado.grupos.length === 30 && muitos.resultado.avisos.length === 10, 'no máximo 30 grupos e 10 avisos (o limite do sistema)');
}

/* J · o pedido do botão é de um dia só: não manda o que ficou para trás em outro */
{
  const sis = sistema();
  const wa = whatsapp();
  const estado = { inicio: '2026-10-26T20:38:54.000Z', envios: {}, cobrancas: {}, rodadas: {} };
  const iso = '2026-10-30T21:00:00-03:00';
  const r = await executarRodada({
    wa, lerDia: sis.ler, rodada: { hhmm: 'pedido', primeira: false, cobrar: false }, agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    soDatas: ['2026-11-01'], avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {},
    agoraMs: () => Date.parse(iso),
  });
  ok(r.completa && igual(resumo(wa.saiu), ['Multimídia · Geral | ESCALA 2026-11-01 d1', 'Multimídia · Projeção | PROJEÇÃO 2026-11-01 d1p', 'Multimídia · Foto | FOTO 2026-11-01 d1f']),
    'sexta 21:00, pedido do domingo: só o domingo, e não o sábado que ficou para trás', JSON.stringify(resumo(wa.saiu)));
  ok(igual(sis.lidos, ['2026-11-01']), 'e nem lê o sábado', JSON.stringify(sis.lidos));
  ok(igual(Object.keys(r.relatorio), ['2026-11-01']) && r.relatorio['2026-11-01'].grupos.every((g) => g.situacao === 'postado') && r.relatorio['2026-11-01'].grupos.length === 3,
    'o relatório do dia: três grupos mandados agora', JSON.stringify(r.relatorio));
  const r2 = await executarRodada({
    wa, lerDia: sis.ler, rodada: { hhmm: 'pedido', primeira: false, cobrar: false }, agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    soDatas: ['2026-11-01', '2026-10-01', 'x', '2026-12-31'], avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {},
    agoraMs: () => Date.parse(iso) + 60000,
  });
  ok(wa.saiu.length === 3 && r2.relatorio['2026-11-01'].grupos.every((g) => g.situacao === 'ja_estava') && Object.keys(r2.relatorio).length === 1,
    'o mesmo pedido de novo: nada sai, tudo "já estava"; data passada, torta ou além da vigia fica de fora', JSON.stringify(r2.relatorio));
  /* um ministério sem grupo da cobrança, numa rodada que cobra: não cobra */
  const sis2 = sistema();
  const wa2 = whatsapp();
  const semCobranca = { ...MIDIA, grupoDaCobranca: undefined };
  const est2 = { inicio: '2026-10-26T20:38:54.000Z', envios: {}, cobrancas: {}, rodadas: {} };
  for (const hh of ['19:58']) await executarRodada({ wa: wa2, lerDia: sis2.ler, rodada: CONFIG.rodadas[2], agora: R.agoraSP(new Date(`2026-10-29T${hh}:00-03:00`)), estado: est2, cfg: semCobranca, avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(`2026-10-29T${hh}:00-03:00`) });
  const lg = [];
  await executarRodada({ wa: wa2, lerDia: sis2.ler, rodada: CONFIG.rodadas[1], agora: R.agoraSP(new Date('2026-10-30T12:00:00-03:00')), estado: est2, cfg: semCobranca, avisar: () => {}, log: (...x) => lg.push(x.join(' ')), pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse('2026-10-30T12:00:00-03:00') });
  ok(!wa2.saiu.some((m) => m.texto.includes('falta confirmar')) && lg.some((x) => /não tem grupo da cobrança/.test(x)), 'sem grupo da cobrança: a cobrança não sai, e fica no registro');
}

/* o QR do pareamento: cores fixas no terminal (preto sobre branco) e a página do navegador */
{
  const m = [[true, false], [false, true]];
  ok(paraTerminal(m, 0) === '\x1b[30;47m\u2580\u2584\x1b[0m', 'terminal: meio bloco de cima e de baixo, com as cores escritas', JSON.stringify(paraTerminal(m, 0)));
  const t = paraTerminal(m, 2).split('\n');
  ok(t.length === 3 && t.every((l) => l.startsWith('\x1b[30;47m') && l.endsWith('\x1b[0m')) && t[0].includes('      '), 'terminal: margem branca em volta', JSON.stringify(t));
  const p = paraPagina(m);
  ok(p.includes('http-equiv="refresh"') && p.includes('viewBox="0 0 100 100"') && (p.match(/h10v10h-10z/g) || []).length === 2, 'página: SVG com um quadrado por módulo escuro e recarga sozinha');
  ok(!/97297-6946/.test(paraTerminal(m)) && /97297-6946/.test(p), 'a página diz qual celular usar');
  let real = null;
  try { real = matriz('2@robo-guia-teste,abc,def,ghi'); } catch { /* sem a biblioteca (no repositório) */ }
  if (real) {
    ok(real.length >= 21 && real.every((l) => l.length === real.length), 'QR de verdade: quadrado', String(real.length));
    ok([0, 1, 2, 3, 4, 5, 6].every((c) => real[0][c]) && real[0][7] === false, 'QR de verdade: o quadrado de canto no lugar');
  } else {
    console.log('  (qrcode-terminal não instalado aqui: QR de verdade pulado)');
  }
}

/* a configuração: só os grupos da tabela de 08/10, nunca outro */
{
  ok(igual(R.conferirConfig(CONFIG), []), 'a configuração do robô confere', JSON.stringify(R.conferirConfig(CONFIG)));
  const midia = new Set([...Object.values(MIDIA.grupos), MIDIA.grupoDaCobranca]);
  ok([...midia].every((g) => g.startsWith('Multimídia · ')) && midia.size === 8, 'Mídia: os oito grupos da Multimídia', JSON.stringify([...midia]));
  const TABELA_DE_08_10 = [
    'Louvor · Equipe', 'Louvor · Banda', 'Louvor · Vocal', 'Louvor · Dirigentes', 'Louvor · Som e Palco',
    'Multimídia · Geral', 'Multimídia · Projeção', 'Multimídia · Iluminação', 'Multimídia · Edição', 'Multimídia · Foto',
    'Multimídia · Filmagem e Câmeras', 'Multimídia · Head', 'Multimídia · Transmissão', 'GUI> | CONNECT/DIACONIA',
  ];
  ok(igual([...R.todosOsGrupos(CONFIG)].sort(), [...TABELA_DE_08_10].sort()), 'todos os destinos são os 14 grupos da tabela de 08/10', JSON.stringify(R.todosOsGrupos(CONFIG)));
  ok(!R.todosOsGrupos(CONFIG).some((g) => /L[IÍ]DERES|Claudio/i.test(g)), 'nunca LÍDERES GUIA nem o privado do Claudio');
  ok(igual(Object.entries(CONFIG.ministerios).filter(([, m]) => m.automatico).map(([k]) => k), ['midia']), 'só a Mídia sai sozinha (o Arthur desligou o Louvor em 16/10)');
  ok(igual(Object.keys(CONFIG.ministerios), ['midia', 'louvor', 'servico']), 'Mídia, Louvor e Connect (servico); Kids e Livraria não têm grupo na tabela');
  ok(CONFIG.numeroDaIgreja === '5521972976946', 'o número da igreja');
  ok(CONFIG.rodadas.filter((r) => r.primeira).length === 1, 'uma rodada só manda a primeira vez');
}

/* ============================================ o reenvio até o dia do culto ===
   02/12/2026. O Arthur mandou pelo botão, na quarta à noite, o Follow de
   sábado 05/12 e o domingo 06/12, e pediu: "disparar amanha novamente sexta
   e sabado ate o dia do culto da multimidia". A semana de mentira abaixo é
   essa: o estado é o que o robô gravou na quarta (23:22 e 23:27 de Brasília,
   que em UTC já é dia 03), e o sábado do Follow é pequeno (a Projeção só
   recebeu a frase de quem não serve). */

const DEZ = {
  ass: { '2026-12-05': { geral: 'f1', g1: 'f1p', g2: 'f1f' }, '2026-12-06': { geral: 'c1', g1: 'c1p', g2: 'c1f' } },
  pend: { '2026-12-05': 1, '2026-12-06': 1 },
  horas: { '2026-12-05': '19h', '2026-12-06': '10h' },
  avisos: { '2026-12-05': { g1: true } },
};
const copia = (x) => JSON.parse(JSON.stringify(x));
const sistemaDez = (mudar = {}) => sistema({ ...copia(DEZ), ...mudar });
/* o que o robô gravou na quarta 02/12 à noite, pelo botão */
const estadoDeQuarta = () => {
  const dia = (data, em) => Object.fromEntries(Object.entries(DEZ.ass[data]).map(([gid, ass]) => [gid, {
    ass, em, versao: 1, grupo: { geral: 'Multimídia · Geral', g1: 'Multimídia · Projeção', g2: 'Multimídia · Foto' }[gid], id: 'x', situacao: 'postado',
  }]));
  return {
    inicio: '2026-10-26T20:38:54.000Z', cobrancas: {}, rodadas: {},
    envios: { '2026-12-05': dia('2026-12-05', '2026-12-03T02:22:08.000Z'), '2026-12-06': dia('2026-12-06', '2026-12-03T02:27:10.000Z') },
  };
};
const SEMANA_DEZ = ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
const ehCobranca = (m) => m.texto.includes('falta confirmar');

/* as peças puras */
{
  const cfg = { reenvio: { sempre: false, datas: ['2026-12-05'] }, reenvioDiasAntes: 3, reenvioAteHorasAntes: 3 };
  ok(R.reenvioLigado(cfg, '2026-12-05') && !R.reenvioLigado(cfg, '2026-12-06'), 'reenvio: só as datas pedidas');
  ok(R.reenvioLigado({ reenvio: { sempre: true } }, '2027-03-07') && !R.reenvioLigado({}, '2026-12-05') && !R.reenvioLigado({ reenvio: null }, '2026-12-05')
    && !R.reenvioLigado({ reenvio: { sempre: 'sim', datas: '2026-12-05' } }, '2026-12-05'), 'reenvio: `sempre` vale para tudo; sem configuração (ou torta) não reenvia nada');
  const meio = { hhmm: '12:00', reenviar: true }, manha = { hhmm: '09:00' };
  const ag = (min) => ({ data: 'x', min });
  const q = (extra) => R.reenviarNestaRodada({ cfg, rodada: meio, data: '2026-12-05', diasAte: 2, hora: '19h', agora: ag(720), ...extra });
  ok(q({}) && !q({ rodada: manha }) && !q({ data: '2026-12-06' }), 'reenvio: só na rodada marcada e só na escala pedida');
  ok(q({ diasAte: 3 }) && !q({ diasAte: 4 }) && !q({ diasAte: -1 }), 'reenvio: de 3 dias antes em diante, nunca depois do dia');
  ok(q({ diasAte: 0 }) && q({ diasAte: 0, hora: '15h' }) && !q({ diasAte: 0, hora: '14h59' }) && !q({ diasAte: 0, hora: '13h' }),
    'reenvio no dia do culto: só com 3 horas de folga');
  ok(q({ diasAte: 0, hora: '' }) && q({ diasAte: 1, hora: '13h' }), 'sem hora conhecida, ou na véspera, a folga não conta');
  /* o dia é o de Brasília, não o de UTC */
  const quarta = { em: '2026-12-03T02:22:08.000Z', situacao: 'postado' };
  ok(R.ultimaVezNoGrupo(quarta) === '2026-12-02', 'mandado às 23:22 de quarta (já dia 03 em UTC): o dia é 02/12', R.ultimaVezNoGrupo(quarta));
  ok(R.ultimaVezNoGrupo({ ...quarta, reenvio: { em: '2026-12-03T15:00:20.000Z', vezes: 1 } }) === '2026-12-03', 'com reenvio, vale o mais novo');
  ok(R.ultimaVezNoGrupo({ ...quarta, reenvio: { em: '2026-12-03T15:00:20.000Z', vezes: 0, incerto: 'x' } }) === '2026-12-03', 'o reenvio incerto também conta: não se tenta duas vezes no dia');
  ok(R.ultimaVezNoGrupo({}) === null && R.ultimaVezNoGrupo({ em: 'lixo' }) === null && R.ultimaVezNoGrupo(undefined) === null, 'sem hora (ou hora torta): nulo, sem estourar');
  /* o plano */
  const grupos = { 'Grupo geral': 'G', 'Multimídia · Foto': 'F', 'Multimídia · Projeção': 'P' };
  const resp = { ok: true, culto: { preenchidos: 3, hora: '19h' }, linhas: [
    { gid: 'geral', nome: 'Grupo geral', texto: 't', ass: 'a', vazio: false, aviso: false },
    { gid: 'g1', nome: 'Multimídia · Projeção', texto: 'não vamos precisar', ass: 'p', vazio: false, aviso: true },
    { gid: 'g2', nome: 'Multimídia · Foto', texto: 't2', ass: 'b', vazio: false, aviso: false },
  ] };
  const est = () => ({ geral: { ...quarta, ass: 'a', versao: 1 }, g1: { ...quarta, ass: 'p', versao: 1 }, g2: { ...quarta, ass: 'b', versao: 1 } });
  const plano = (extra) => R.planoDoDia({ resposta: resp, estadoDoDia: est(), grupos, primeiraPermitida: false, comecou: false, reenviar: true, hoje: '2026-12-03', ...extra });
  ok(igual(plano({}).acoes.map((a) => [a.tipo, a.grupo]), [['reenvio', 'G'], ['reenvio', 'F']]), 'plano: reenvia o geral e a Foto; a frase de quem não serve (Projeção) não sai de novo', JSON.stringify(plano({}).acoes));
  ok(!plano({ reenviar: false }).acoes.length && !plano({ hoje: null }).acoes.length, 'plano: fora da rodada do reenvio, ou sem o dia, nada');
  ok(!plano({ hoje: '2026-12-02' }).acoes.length, 'plano: no mesmo dia da postagem, nada');
  ok(!plano({ comecou: true }).acoes.length, 'plano: culto começou, nada');
  /* o sistema de antes de 02/12 não manda `aviso`: sem o campo, a linha conta como escala */
  const semCampo = { ...resp, linhas: resp.linhas.map(({ aviso, ...l }) => l) };
  ok(plano({ resposta: semCampo }).acoes.length === 3, 'plano: resposta sem o campo `aviso` (sistema antigo) reenvia as três linhas');
  const e2 = est(); e2.geral.reenvio = { em: '2026-12-03T15:00:20.000Z', vezes: 1 }; e2.g2.situacao = 'incerto';
  const p2 = plano({ estadoDoDia: e2 });
  ok(!p2.acoes.length && p2.avisos[0]?.chave === 'incerto:g2', 'plano: quem já recebeu hoje fica para amanhã; envio incerto continua parado', JSON.stringify(p2));
  const e3 = est(); e3.g2.versao = 4; e3.geral.ass = 'antiga'; e3.geral.versao = 4;
  const p3 = plano({ estadoDoDia: e3 });
  ok(igual(p3.acoes.map((a) => [a.tipo, a.grupo]), [['reenvio', 'F']]) && p3.avisos[0]?.chave === 'versoes:geral',
    'plano: o reenvio não conta versão (a Foto na 4ª versão sai de novo); a escala que mudou além do limite continua parada', JSON.stringify(p3));
}

/* W · a semana do pedido: quinta, sexta e sábado ao meio-dia, e mais nada */
{
  const r = await semana({ dias: SEMANA_DEZ, sis: sistemaDez(), ctx: { estado: estadoDeQuarta() } });
  const escalas = r.saiu.filter((m) => !ehCobranca(m));
  const s = resumo(escalas);
  const CINCO = ['Multimídia · Geral | ESCALA 2026-12-05 f1', 'Multimídia · Foto | FOTO 2026-12-05 f1f',
    'Multimídia · Geral | ESCALA 2026-12-06 c1', 'Multimídia · Projeção | PROJEÇÃO 2026-12-06 c1p', 'Multimídia · Foto | FOTO 2026-12-06 c1f'];
  ok(igual(s, [...CINCO, ...CINCO, ...CINCO]), 'a semana do pedido: as duas escalas saem de novo três vezes (quinta, sexta e sábado), 15 mensagens', JSON.stringify(s, null, 1));
  ok(!s.some((x) => x.includes('PROJEÇÃO 2026-12-05')), 'a frase de quem não serve no sábado (Projeção) não sai de novo');
  const e5 = r.estado.envios['2026-12-05'], e6 = r.estado.envios['2026-12-06'];
  ok(e5.geral.reenvio.vezes === 3 && e5.g2.reenvio.vezes === 3 && e6.geral.reenvio.vezes === 3 && e6.g1.reenvio.vezes === 3 && e6.g2.reenvio.vezes === 3, 'três reenvios gravados em cada grupo', JSON.stringify([e5, e6]));
  ok(e5.g1.reenvio === undefined, 'nenhum reenvio gravado na Projeção do sábado');
  ok(e5.geral.reenvio.em === '2026-12-05T15:00:00.000Z' && e6.geral.reenvio.em === '2026-12-05T15:00:00.000Z', 'o último de cada escala: sábado ao meio-dia (domingo de manhã não sai)', `${e5.geral.reenvio.em} ${e6.geral.reenvio.em}`);
  ok(e5.geral.em === '2026-12-03T02:22:08.000Z' && e5.geral.versao === 1 && e5.geral.ass === 'f1' && e5.geral.situacao === 'postado' && e5.geral.id === 'x',
    'o registro da postagem fica como estava: hora, versão, assinatura e código', JSON.stringify(e5.geral));
  ok(r.ctx.resultados.every((x) => x.completa) && !r.avisos.length, 'todas as rodadas completas, nenhum aviso', JSON.stringify(r.avisos));
  /* a cobrança é a de sempre: o reenvio não a segura nem a apressa */
  const semReenvio = await semana({ dias: SEMANA_DEZ, sis: sistemaDez(), ctx: { estado: estadoDeQuarta() }, cfg: { ...MIDIA, reenvio: undefined } });
  ok(semReenvio.saiu.every(ehCobranca) && semReenvio.saiu.length === 6, 'sem o reenvio, a mesma semana tem só as 6 cobranças', JSON.stringify(resumo(semReenvio.saiu)));
  ok(igual(r.saiu.filter(ehCobranca).map((m) => m.texto), semReenvio.saiu.map((m) => m.texto)) && igual(r.estado.cobrancas, semReenvio.estado.cobrancas),
    'com o reenvio, as cobranças são as mesmas, nas mesmas horas', JSON.stringify(r.estado.cobrancas));
  ok(igual(r.estado.cobrancas['2026-12-05'].vezes, 5) && igual(r.estado.cobrancas['2026-12-06'].vezes, 4), 'cinco cobranças do sábado e quatro do domingo, como antes', JSON.stringify(r.estado.cobrancas));
}

/* W2 · a ordem dentro da rodada do meio-dia: as escalas, depois a cobrança */
{
  const wa = whatsapp();
  const estado = estadoDeQuarta();
  const iso = '2026-12-04T12:00:00-03:00';
  const lg = [];
  const res = await executarRodada({
    wa, lerDia: sistemaDez().ler, rodada: CONFIG.rodadas[1], agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    avisar: () => {}, log: (...x) => lg.push(x.join(' ')), pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(iso),
  });
  ok(res.completa && wa.saiu.length === 6 && wa.saiu.slice(0, 5).every((m) => !ehCobranca(m)) && ehCobranca(wa.saiu[5]), 'sexta 12:00: cinco escalas e, por último, uma cobrança', JSON.stringify(resumo(wa.saiu)));
  ok(wa.saiu[5].texto.includes('2026-12-05') && wa.saiu[5].texto.includes('2026-12-06'), 'a cobrança junta os dois cultos, como sempre');
  ok(lg.filter((x) => / reenvio → /.test(x)).length === 5 && lg.some((x) => x.startsWith('2026-12-05 reenvio → Multimídia · Geral: postado')), 'o registro diz "reenvio" em cada grupo', JSON.stringify(lg));
  ok(!lg.join('\n').match(/Ana|Bia|5521/), 'e não leva nome nem telefone');
}

/* X · a escala muda de manhã: o grupo que já recebeu a versão nova hoje não recebe o reenvio */
{
  const r = await semana({
    dias: ['2026-12-04'], sis: sistemaDez(), ctx: { estado: estadoDeQuarta() },
    antes: (dia, hh, sis) => { if (hh === '09:00') { sis.ass['2026-12-06'].geral = 'c2'; sis.ass['2026-12-06'].g2 = 'c2f'; } },
  });
  const s = resumo(r.saiu.filter((m) => !ehCobranca(m)));
  ok(igual(s.slice(0, 2), ['Multimídia · Geral | ESCALA 2026-12-06 c2', 'Multimídia · Foto | FOTO 2026-12-06 c2f']), 'sexta 09:00: a versão nova do domingo no geral e na Foto', JSON.stringify(s));
  ok(igual(s.slice(2), ['Multimídia · Geral | ESCALA 2026-12-05 f1', 'Multimídia · Foto | FOTO 2026-12-05 f1f', 'Multimídia · Projeção | PROJEÇÃO 2026-12-06 c1p']),
    'sexta 12:00: o sábado inteiro de novo e, do domingo, só a Projeção (geral e Foto já viram a escala hoje)', JSON.stringify(s));
  const e6 = r.estado.envios['2026-12-06'];
  ok(e6.geral.versao === 2 && e6.geral.reenvio === undefined && e6.g1.reenvio.vezes === 1, 'a versão nova conta versão; o reenvio, não', JSON.stringify(e6));
}

/* Y · Mac fora do ar ao meio-dia: a das 19:58 manda o que faltou, e só isso */
{
  const r = await semana({ dias: ['2026-12-03', '2026-12-04'], sis: sistemaDez(), ctx: { estado: estadoDeQuarta() }, pular: new Set(['2026-12-03 12:00']) });
  const quinta = r.ctx.resultados.findIndex((x) => x.dia === '2026-12-03' && x.hh === '19:58');
  ok(quinta === 1, 'quinta: rodaram a das 09:00 e a das 19:58');
  const e5 = r.estado.envios['2026-12-05'], e6 = r.estado.envios['2026-12-06'];
  ok(r.saiu.filter((m) => !ehCobranca(m)).length === 10, 'quinta 19:58 (o meio-dia não rodou) e sexta 12:00: dez escalas', JSON.stringify(resumo(r.saiu)));
  ok(e5.geral.reenvio.vezes === 2 && e6.g1.reenvio.vezes === 2 && e5.geral.reenvio.em === '2026-12-04T15:00:00.000Z', 'dois reenvios por grupo: quinta à noite e sexta ao meio-dia', JSON.stringify(e5.geral));
  /* sábado: o Follow começa às 19h; às 19:58 só o domingo ainda pode */
  const r2 = await semana({ dias: ['2026-12-05'], sis: sistemaDez(), ctx: { estado: estadoDeQuarta() }, pular: new Set(['2026-12-05 12:00']) });
  ok(igual(resumo(r2.saiu.filter((m) => !ehCobranca(m))), ['Multimídia · Geral | ESCALA 2026-12-06 c1', 'Multimídia · Projeção | PROJEÇÃO 2026-12-06 c1p', 'Multimídia · Foto | FOTO 2026-12-06 c1f']),
    'sábado sem a rodada do meio-dia: às 19:58 só o domingo sai de novo (o Follow já começou)', JSON.stringify(resumo(r2.saiu)));
}

/* Z · falhas no reenvio */
{
  /* "antes": não saiu; o registro volta ao que era e a nova tentativa manda */
  const wa = whatsapp();
  wa.falhar = (n) => (n === 2 ? 'antes' : null);
  const estado = estadoDeQuarta();
  const sis = sistemaDez();
  const rodar = (iso, rod = CONFIG.rodadas[1]) => executarRodada({
    wa, lerDia: sis.ler, rodada: rod, agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(iso),
  });
  const r1 = await rodar('2026-12-03T12:00:00-03:00');
  ok(!r1.completa && r1.motivo === 'antes' && wa.saiu.length === 1 && estado.envios['2026-12-05'].g2.reenvio === undefined && estado.envios['2026-12-05'].g2.situacao === 'postado',
    'reenvio que não saiu: rodada incompleta, e o registro da Foto volta a ser o de antes', JSON.stringify(estado.envios['2026-12-05'].g2));
  wa.falhar = null;
  const r2 = await rodar('2026-12-03T12:05:00-03:00');
  ok(r2.completa && resumo(wa.saiu.filter((m) => !ehCobranca(m))).length === 5 && resumo(wa.saiu).filter((x) => x === 'Multimídia · Geral | ESCALA 2026-12-05 f1').length === 1,
    'a nova tentativa manda o que faltou, sem repetir o geral', JSON.stringify(resumo(wa.saiu)));
}
{
  /* "durante": pode ter saído. Não repete hoje, não trava o grupo, e amanhã sai de novo */
  const wa = whatsapp();
  wa.falhar = (n) => (n === 2 ? 'durante' : null);
  const estado = estadoDeQuarta();
  const sis = sistemaDez();
  const avisos = [];
  const rodar = (iso, rod = CONFIG.rodadas[1]) => executarRodada({
    wa, lerDia: sis.ler, rodada: rod, agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    avisar: (t, k) => avisos.push({ t, k }), log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(iso),
  });
  const r1 = await rodar('2026-12-03T12:00:00-03:00');
  const foto = () => estado.envios['2026-12-05'].g2;
  ok(!r1.completa && r1.motivo === 'durante' && foto().situacao === 'postado' && foto().ass === 'f1f' && foto().versao === 1 && foto().reenvio.vezes === 0 && !!foto().reenvio.incerto,
    'reenvio incerto: o grupo continua "postado" (a escala de antes está lá) e só o reenvio de hoje fica incerto', JSON.stringify(foto()));
  ok(avisos.some((a) => a.k === 'incerto:2026-12-05 Multimídia · Foto (reenvio)' && /Reenvio INCERTO/.test(a.t) && /Não repito hoje/.test(a.t)), 'com aviso próprio: não repete hoje', JSON.stringify(avisos));
  wa.falhar = null;
  await rodar('2026-12-03T12:05:00-03:00');
  await rodar('2026-12-03T19:58:00-03:00', CONFIG.rodadas[2]);
  ok(resumo(wa.saiu).filter((x) => x.startsWith('Multimídia · Foto | FOTO 2026-12-05')).length === 0, 'a Foto do sábado não é tentada de novo no mesmo dia, nem na rodada da noite', JSON.stringify(resumo(wa.saiu)));
  ok(resumo(wa.saiu.filter((m) => !ehCobranca(m))).length === 4, 'os outros quatro saem na nova tentativa', JSON.stringify(resumo(wa.saiu)));
  /* a escala muda à noite: o grupo não ficou travado, a versão nova sai */
  sis.ass['2026-12-05'].g2 = 'f2f';
  await rodar('2026-12-04T09:00:00-03:00', CONFIG.rodadas[0]);
  ok(foto().ass === 'f2f' && foto().versao === 2 && foto().reenvio === undefined, 'o reenvio incerto não trava o grupo: a troca do dia seguinte sai', JSON.stringify(foto()));
  /* e, sem troca, amanhã o reenvio sai normalmente */
  const estado2 = estadoDeQuarta();
  estado2.envios['2026-12-05'].g2.reenvio = { em: '2026-12-03T15:00:30.000Z', vezes: 0, incerto: 'tempo esgotado' };
  const wa2 = whatsapp();
  await executarRodada({
    wa: wa2, lerDia: sistemaDez().ler, rodada: CONFIG.rodadas[1], agora: R.agoraSP(new Date('2026-12-04T12:00:00-03:00')), estado: estado2, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse('2026-12-04T12:00:00-03:00'),
  });
  const f2 = estado2.envios['2026-12-05'].g2;
  ok(f2.reenvio.vezes === 1 && f2.reenvio.incerto === undefined && resumo(wa2.saiu).includes('Multimídia · Foto | FOTO 2026-12-05 f1f'), 'no dia seguinte ao reenvio incerto, a Foto recebe de novo', JSON.stringify(f2));
}
{
  /* grava antes de mandar: na hora do reenvio, o disco já diz que ele foi tentado hoje */
  const wa = whatsapp();
  const estado = estadoDeQuarta();
  let disco = null;
  const visto = [];
  const orig = wa.postar;
  wa.postar = async (...a) => { visto.push(JSON.parse(JSON.stringify(disco))); return orig(...a); };
  const iso = '2026-12-03T12:00:00-03:00';
  await executarRodada({
    wa, lerDia: sistemaDez().ler, rodada: CONFIG.rodadas[1], agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {},
    salvar: () => { disco = JSON.parse(JSON.stringify(estado)); }, agoraMs: () => Date.parse(iso),
  });
  const g = visto[0].envios['2026-12-05'].geral;
  ok(g.situacao === 'postado' && g.reenvio.vezes === 0 && /parou no meio/.test(g.reenvio.incerto) && g.reenvio.em === '2026-12-03T15:00:00.000Z',
    'na hora do reenvio, o disco já diz que ele foi tentado hoje (se o Mac desligar, não repete)', JSON.stringify(g));
  /* o processo "morre" ali: ao religar no mesmo dia, o geral do sábado não sai de novo */
  const wa2 = whatsapp();
  await executarRodada({
    wa: wa2, lerDia: sistemaDez().ler, rodada: CONFIG.rodadas[1], agora: R.agoraSP(new Date('2026-12-03T12:10:00-03:00')), estado: visto[0], cfg: MIDIA,
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse('2026-12-03T12:10:00-03:00'),
  });
  ok(!resumo(wa2.saiu).includes('Multimídia · Geral | ESCALA 2026-12-05 f1') && resumo(wa2.saiu.filter((m) => !ehCobranca(m))).length === 4,
    'depois de religar: o geral do sábado não repete; os outros quatro saem', JSON.stringify(resumo(wa2.saiu)));
  ok(disco.envios['2026-12-05'].geral.reenvio.vezes === 1 && disco.envios['2026-12-05'].geral.reenvio.incerto === undefined, 'e, quando sai, o disco guarda o reenvio feito');
}
{
  /* "recusado": o WhatsApp devolveu erro no reenvio; o robô se pausa */
  const r = await semana({
    dias: SEMANA_DEZ, sis: sistemaDez(), ctx: { estado: estadoDeQuarta() },
    wa: Object.assign(whatsapp(), { falhar: (n) => (n === 2 ? 'recusado' : null) }),
  });
  ok(r.saiu.length === 1 && !!r.pausadoEm() && r.avisos.some((a) => String(a.k).startsWith('recusado:')), 'recusa no reenvio: o robô se pausa e nada mais sai', JSON.stringify(resumo(r.saiu)));
  ok(r.estado.envios['2026-12-05'].g2.situacao === 'postado', 'e o grupo recusado não vira "incerto": a escala de antes continua valendo');
}

/* V · o que o reenvio não toca */
{
  /* o botão (e o --mandar-agora) não reenvia: grupo que já tem a escala continua "já estava" */
  const wa = whatsapp();
  const estado = estadoDeQuarta();
  const iso = '2026-12-03T12:00:00-03:00';
  const res = await executarRodada({
    wa, lerDia: sistemaDez().ler, rodada: { hhmm: 'pedido', primeira: false, cobrar: false }, agora: R.agoraSP(new Date(iso)), estado, cfg: MIDIA, soDatas: ['2026-12-05'],
    avisar: () => {}, log: () => {}, pausado: () => false, pausar: () => {}, espera: async () => {}, salvar: () => {}, agoraMs: () => Date.parse(iso),
  });
  ok(res.completa && wa.saiu.length === 0 && res.relatorio['2026-12-05'].grupos.every((g) => g.situacao === 'ja_estava'), 'o pedido do botão não reenvia: tudo "já estava"', JSON.stringify(res.relatorio));
  /* a rodada da manhã não reenvia */
  const r9 = await semana({ dias: ['2026-12-03'], sis: sistemaDez(), ctx: { estado: estadoDeQuarta() }, pular: new Set(['2026-12-03 12:00', '2026-12-03 19:58']) });
  ok(r9.saiu.length === 0, 'às 09:00 nada sai de novo');
  /* escala fora das datas pedidas: a semana de sempre, sem uma mensagem a mais */
  const classica = await semana({ inicio: '2026-10-26T18:00:00.000Z', dias: DIAS });
  ok(classica.saiu.length === 10 && Object.values(classica.estado.envios).every((d) => Object.values(d).every((x) => x.reenvio === undefined)), 'semana fora das datas do pedido: as 10 mensagens de sempre, nenhum reenvio');
  /* culto ao meio-dia e meia: perto demais, não sai de novo no dia */
  const perto = await semana({ dias: ['2026-12-05'], sis: sistemaDez({ horas: { '2026-12-05': '14h30', '2026-12-06': '10h' } }), ctx: { estado: estadoDeQuarta() } });
  ok(!resumo(perto.saiu).some((x) => x.includes('ESCALA 2026-12-05')) && resumo(perto.saiu).some((x) => x.includes('ESCALA 2026-12-06')), 'culto a 2h30 da rodada: essa escala não sai de novo; a do dia seguinte sai', JSON.stringify(resumo(perto.saiu)));
  /* escala mandada muito antes: o reenvio só começa 3 dias antes do culto */
  const cedo = estadoDeQuarta();
  const r4 = await semana({ dias: ['2026-12-01', '2026-12-02', '2026-12-03'], sis: sistemaDez({ pend: {} }), ctx: { estado: (() => {
    for (const d of Object.values(cedo.envios)) for (const x of Object.values(d)) x.em = '2026-11-30T15:00:00.000Z';
    return cedo;
  })() } });
  const s4 = resumo(r4.saiu);
  ok(igual(s4.slice(0, 2), ['Multimídia · Geral | ESCALA 2026-12-05 f1', 'Multimídia · Foto | FOTO 2026-12-05 f1f']) && r4.estado.envios['2026-12-05'].geral.reenvio.em === '2026-12-03T15:00:00.000Z'
    && r4.estado.envios['2026-12-05'].geral.reenvio.vezes === 2 && r4.estado.envios['2026-12-06'].geral.reenvio.vezes === 1,
    'escala mandada na segunda: o sábado só sai de novo de quarta (3 dias antes) em diante, e o domingo de quinta', JSON.stringify(s4));
  ok(r4.ctx.resultados.length === 9 && r4.saiu.length === 7 && r4.ctx.resultados.every((x) => x.completa), 'três dias, nove rodadas, sete mensagens', JSON.stringify(s4));
}

/* S · `sempre`: toda semana, sem lista de datas (só com o sim do Arthur) */
{
  const cfg = { ...MIDIA, reenvio: { sempre: true } };
  const r = await semana({ inicio: '2026-10-26T18:00:00.000Z', dias: DIAS, cfg });
  const s = resumo(r.saiu.filter((m) => !ehCobranca(m)));
  const SAB = ['Multimídia · Geral | ESCALA 2026-10-31 s1', 'Multimídia · Projeção | PROJEÇÃO 2026-10-31 s1p', 'Multimídia · Foto | FOTO 2026-10-31 s1f'];
  const DOM = ['Multimídia · Geral | ESCALA 2026-11-01 d1', 'Multimídia · Projeção | PROJEÇÃO 2026-11-01 d1p', 'Multimídia · Foto | FOTO 2026-11-01 d1f'];
  ok(igual(s, [...SAB, ...SAB, ...DOM, ...SAB, ...DOM]),
    'semana normal com reenvio: quinta 19:58 o sábado; sexta 12:00 o sábado de novo; sexta 19:58 o domingo; sábado 12:00 os dois de novo', JSON.stringify(s, null, 1));
  const classica = await semana({ inicio: '2026-10-26T18:00:00.000Z', dias: DIAS });
  ok(igual(r.saiu.filter(ehCobranca).map((m) => m.texto), classica.saiu.filter(ehCobranca).map((m) => m.texto)) && igual(r.estado.cobrancas, classica.estado.cobrancas),
    'e as cobranças da semana são exatamente as de antes', JSON.stringify(r.estado.cobrancas));
}

/* a configuração do reenvio */
{
  ok(igual(MIDIA.reenvio, { sempre: false, datas: ['2026-12-05', '2026-12-06'] }), 'Mídia: reenvio só das duas escalas do pedido de 02/12 (toda semana, só com o sim do Arthur)', JSON.stringify(MIDIA.reenvio));
  ok(igual(CONFIG.rodadas.filter((r) => r.reenviar).map((r) => r.hhmm), ['12:00', '19:58']) && !CONFIG.rodadas[0].reenviar, 'o reenvio sai às 12:00; a das 19:58 só o que faltou; a das 09:00 nunca');
  ok(Object.entries(CONFIG.ministerios).every(([k, m]) => k === 'midia' || m.reenvio === undefined), 'Louvor e Connect não têm reenvio');
  ok(CONFIG.reenvioDiasAntes === 3 && CONFIG.reenvioAteHorasAntes === 3, 'de 3 dias antes do culto, e com 3 horas de folga no dia');
  const com = (mudar) => { const c = copia(CONFIG); mudar(c); return R.conferirConfig(c); };
  ok(com((c) => { c.ministerios.louvor.reenvio = { sempre: true }; }).some((e) => /louvor: o reenvio diário só existe/.test(e)), 'reenvio num ministério que não sai sozinho: erro');
  ok(com((c) => { c.ministerios.midia.reenvio = { datas: ['05/12'] }; }).some((e) => /datas do reenvio/.test(e)), 'data torta: erro');
  ok(com((c) => { c.ministerios.midia.reenvio = ['2026-12-05']; }).some((e) => /\{ sempre, datas \}/.test(e)), 'reenvio que não é objeto: erro');
  ok(com((c) => { for (const r of c.rodadas) delete r.reenviar; }).some((e) => /rodada marcada "reenviar"/.test(e)), 'reenvio sem rodada marcada: erro (ficaria escrito sem nunca acontecer)');
  ok(igual(com((c) => { delete c.ministerios.midia.reenvio; }), []), 'sem reenvio: a configuração confere');
}

console.log(`robô do WhatsApp, regras e semana simulada: ${feitas - falhas}/${feitas}`);
if (falhas) process.exit(1);
