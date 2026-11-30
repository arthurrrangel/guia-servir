/* O balanço do Follow Camp para os líderes (30/11/2026, migração 120). Roda
   com `npm test`.

   O que este arquivo protege, em ordem de quanto custa errar:

     1. O QUE SAI DO BANCO. fc27_balanco manda só as chaves do balanço, e a
        lista de chaves é uma só dos dois lados (lib/followcamp-balanco.ts e a
        120). Nada de CPF, saúde, alergia, nascimento, telefone, responsável,
        contato de emergência, link pessoal, código, quem pagou, observação ou
        comprovante, nem no nome de uma coluna. A conferência da 120 prova o
        mesmo no banco, com dado de verdade; aqui é o contrato, sem banco.
     2. O DINHEIRO. "Recebido" é só o conferido, "a conferir" é o avisado, e
        recebido + a conferir + falta fecha com o total. Desistência e
        pagamento sem ficha ficam fora da conta, mas não somem.
     3. QUEM VÊ. A tela do líder só chama fc27_balanco; a lista de acesso é do
        painel da administração, e os nomes dos parâmetros batem com o banco
        (o PostgREST acha a função pelo nome de cada parâmetro).
     4. FORA DA BUSCA E NO DOMÍNIO CERTO. robots, cabeçalho noindex, e o
        balanço mora só no guiaservir.com, o único domínio da lista de volta
        do login no Supabase. */
import { readFileSync } from 'node:fs';
import {
  estadoDe, linhasDoBalanco, totaisDoBalanco, noFiltro, chaveDeBusca,
  CHAVES_DA_FICHA, CHAVES_DO_PAGAMENTO, ROTULO_ESTADO, ROTULO_FORMA_NO_BALANCO,
} from '../lib/followcamp-balanco.ts';
import { FORMAS } from '../lib/followcamp-painel.ts';
import config from '../next.config.mjs';

let mal = 0, feitas = 0;
const ok = (cond, queixa) => { feitas++; if (!cond) { mal++; console.error(`MAL  ${queixa}`); } };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* --------------------------------------------------------------- o dado --- */
const ficha = (id, campista, extra = {}) => ({
  id, campista, irmao: false, valor: 697, pagamento: 'pix', parcelas: null,
  recebida_em: '2026-10-10T12:00:00Z', cancelada_em: null, ...extra,
});
let n = 0;
const pag = (ficha_id, valor, conferido, pago_em = '2026-11-10', extra = {}) => ({
  id: `p${++n}`, ficha_id, campista: 'x', valor, forma: 'pix_direto', conferido, pago_em,
  criado_em: `${pago_em}T15:00:00Z`, ...extra,
});
const FICHAS = [
  ficha('f6', 'Élio', { pagamento: 'carne' }),
  ficha('f3', 'Caio'),
  ficha('f1', 'Ágata Souza'),
  ficha('f5', 'Eva', { pagamento: 'carne', cancelada_em: '2026-11-01T10:00:00Z' }),
  ficha('f2', 'bruno lima', { valor: '627.30', pagamento: 'carne', irmao: true }),
  ficha('f4', 'Davi', { valor: null }),
];
const PAGAMENTOS = [
  pag('f1', 697, true, '2026-10-12'),
  pag('f2', 100, true, '2026-11-02'),
  pag('f2', '50.00', false, '2026-11-20'),
  pag('f4', 50, true),
  pag('f5', 100, true),
  pag(null, 30, false, '2026-11-25', { campista: 'Pai de alguém' }),
  pag('f6', 697, false, '2026-11-28'),
];
const NOV = '2026-11-30T15:00:00Z';
const JAN = '2027-01-05T15:00:00Z';   /* depois de 03/01: o carnê vence */

/* -------------------------------------------------- 1. o que sai do banco --- */
const SQL = readFileSync('supabase/120-o-balanco-do-follow-camp-para-os-lideres.sql', 'utf8');
const semComentario = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
const corpoDe = (nome) => {
  const i = SQL.indexOf(`create or replace function public.${nome}(`);
  const j = SQL.indexOf('end $fn$;', i);
  return i < 0 || j < 0 ? '' : semComentario(SQL.slice(i, j));
};
const BALANCO = corpoDe('fc27_balanco');
ok(BALANCO.length > 500, 'achei o corpo de fc27_balanco na 120');

{
  const entre = (s, de, ate) => { const i = s.indexOf(de); const j = s.indexOf(ate, i); return i < 0 || j < 0 ? '' : s.slice(i + de.length, j); };
  const chaves = (s) => [...s.matchAll(/'(\w+)',\s/g)].map(m => m[1]);
  const daFicha = chaves(entre(BALANCO, "'fichas', coalesce((", 'from followcamp.fichas f)'));
  const doPagamento = chaves(entre(BALANCO, "'pagamentos', coalesce((", 'where g.apagado_em is null'));
  ok(igual(daFicha, [...CHAVES_DA_FICHA]), `as chaves da ficha no banco são as da tela: ${daFicha}`);
  ok(igual(doPagamento, [...CHAVES_DO_PAGAMENTO]), `as chaves do pagamento no banco são as da tela: ${doPagamento}`);

  /* a conferência da 120 confere as mesmas listas, com dado de verdade */
  const lista = (nome) => {
    const m = new RegExp(`${nome} text\\[\\] := array\\[([^\\]]*)\\]`).exec(SQL);
    return m ? m[1].split(',').map(x => x.trim().replace(/'/g, '')) : null;
  };
  ok(igual(lista('v_so_ficha'), [...CHAVES_DA_FICHA]), 'a conferência da 120 usa a mesma lista de chaves da ficha');
  ok(igual(lista('v_so_pagamento'), [...CHAVES_DO_PAGAMENTO]), 'a conferência da 120 usa a mesma lista de chaves do pagamento');

  /* cada coluna lida, uma a uma: nada fora do balanço */
  const PODE = {
    f: new Set(['id', 'campista', 'irmao', 'valor', 'pagamento', 'parcelas', 'recebida_em', 'cancelada_em']),
    g: new Set(['id', 'ficha_id', 'campista', 'valor', 'forma', 'conferido', 'pago_em', 'criado_em', 'apagado_em']),
  };
  const lidas = [...BALANCO.matchAll(/\b([fg])\.(\w+)/g)].map(m => [m[1], m[2]]);
  ok(lidas.length >= 18, `o corpo lê as colunas pelo apelido (${lidas.length})`);
  const fora = lidas.filter(([t, c]) => !PODE[t].has(c)).map(([t, c]) => `${t}.${c}`);
  ok(fora.length === 0, `fc27_balanco lê coluna que não é do balanço: ${fora.join(', ')}`);

  /* nem o nome de um dado sensível aparece na função */
  const PROIBIDO = /cpf|saude|alerg|nascimento|idade|whats|telefone|responsavel|parentesco|emergencia|quem_pagou|observa|comprovante|codigo|stone_pedido|referente|(?<!p_)token|camisa|sexo|motivo/i;
  const achado = PROIBIDO.exec(BALANCO.replace(/demandas\.quem\(p_token\)/g, ''));
  ok(!achado, `fc27_balanco fala de dado que não é do balanço: ${achado?.[0]}`);
  ok(!/\bselect\s+\*|\bf\.\*|\bg\.\*|to_jsonb\(\s*[fg]\s*\)|row_to_json/i.test(BALANCO), 'nada de select * nem to_jsonb(linha inteira)');
  /* o irmão vai como sim ou não: o nome dele é dado de outro menor */
  ok(/'irmao', nullif\(btrim\(coalesce\(f\.irmao, ''\)\), ''\) is not null,/.test(BALANCO), 'o irmão sai como sim ou não, nunca o nome');

  /* quem abre: a lista (pelo login) ou a administração */
  ok(/v_quem := followcamp\.leitor_atual\(\)/.test(BALANCO) && /m\.papel = 'admin'/.test(BALANCO), 'abre para a lista ou para a administração, e mais ninguém');
  ok(/'SEM_LOGIN'/.test(BALANCO) && /'SEM_ACESSO'/.test(BALANCO), 'sem login e fora da lista têm resposta própria');
  ok(/where g\.apagado_em is null/.test(BALANCO), 'pagamento apagado não entra no balanço');

  /* as portas: o grant, e a lista que ninguém de fora lê */
  for (const [fn, args] of [['fc27_balanco', 'text'], ['fc27_leitores', 'text'], ['fc27_leitor_incluir', 'text, text, text'], ['fc27_leitor_tirar', 'text, text']]) {
    ok(SQL.includes(`revoke all on function public.${fn}(${args}) from public;`) && SQL.includes(`grant execute on function public.${fn}(${args}) to anon, authenticated;`),
      `${fn}: revoke do public e grant só para anon e authenticated`);
  }
  ok(SQL.includes('revoke all on followcamp.leitores from public, anon, authenticated;') && SQL.includes('alter table followcamp.leitores enable row level security;'),
    'a lista de líderes não se lê nem se escreve de fora');
  ok(SQL.includes('revoke all on function followcamp.leitor_atual() from public, anon, authenticated;'), 'o ajudante leitor_atual() não é porta');
  ok(!/grant[^;]*\bon\s+(table\s+)?followcamp\.leitores\b/i.test(semComentario(SQL)) && !/grant[^;]*followcamp\.leitor_atual/i.test(semComentario(SQL)),
    'nenhum grant na lista de líderes nem no ajudante');
  for (const corpo of ['fc27_leitores', 'fc27_leitor_incluir', 'fc27_leitor_tirar'].map(corpoDe)) {
    ok(/m\.papel <> 'admin' then return jsonb_build_object\('ok', false, 'erro', 'SO_ADMIN'\)/.test(corpo), 'a lista de acesso é só da administração (SO_ADMIN)');
  }

  /* o inventário da porta pública (77): toda função aberta à internet está nele */
  for (const assinatura of ['fc27_balanco(p_token text)', 'fc27_leitores(p_token text)',
    'fc27_leitor_incluir(p_token text, p_email text, p_nome text)', 'fc27_leitor_tirar(p_token text, p_email text)']) {
    ok(SQL.includes(`('${assinatura}',`), `${assinatura} está no inventário da porta pública`);
  }
  ok(/raise exception 'CONF120_DESFAZ'/.test(SQL) && /OK 120/.test(SQL), 'a 120 tem a conferência que se desfaz');
}

/* --------------------------------------------------------- 2. o dinheiro --- */
{
  const c = (valor, pagamentos, pagamento = 'pix', agora = NOV) =>
    estadoDe(linhasDoBalanco({ agora, fichas: [ficha('x', 'X', { valor, pagamento })], pagamentos: pagamentos.map(([v, conf]) => pag('x', v, conf)) })[0].conta);
  ok(c(697, [[697, true]]) === 'pago', 'conferido cobrindo o total: pago');
  ok(c(697, [[697, false]]) === 'pagando', 'tudo avisado e nada conferido: pagando, não pago');
  ok(c(697, [[100, true]]) === 'pagando', 'parte conferida: pagando');
  ok(c(697, []) === 'nada', 'nada pago nem avisado');
  ok(c(null, [[50, true]]) === 'sem_valor', 'valor a confirmar');
  ok(c(697, [[100, true]], 'carne', JAN) === 'vencido', 'carnê com falta depois de 03/01: vencido');
  ok(c(697, [[697, false]], 'carne', JAN) === 'pagando', 'carnê todo avisado depois de 03/01: não vence (falta zero)');
  ok(c(697, [], 'pix', JAN) === 'nada', 'à vista não vence pelo prazo do carnê');
  ok(Object.keys(ROTULO_ESTADO).length === 5 && Object.values(ROTULO_ESTADO).every(Boolean), 'todo estado tem rótulo');
  ok(FORMAS.every(f => ROTULO_FORMA_NO_BALANCO[f]), `toda forma de pagamento tem rótulo no balanço: ${FORMAS.filter(f => !ROTULO_FORMA_NO_BALANCO[f])}`);

  const linhas = linhasDoBalanco({ agora: NOV, fichas: FICHAS, pagamentos: PAGAMENTOS });
  ok(igual(linhas.map(l => l.ficha.campista), ['Ágata Souza', 'bruno lima', 'Caio', 'Davi', 'Élio']),
    `só as inscrições vivas, em ordem de nome sem ligar para acento e maiúscula: ${linhas.map(l => l.ficha.campista)}`);
  const bruno = linhas.find(l => l.ficha.id === 'f2');
  ok(bruno.ultimo === '2026-11-20' && bruno.pagamentos.length === 2, `o último pagamento, conferido ou não: ${bruno.ultimo}`);
  ok(bruno.conta.total === 62730 && bruno.conta.pago === 10000 && bruno.conta.conferindo === 5000 && bruno.conta.falta === 47730,
    `a conta em centavos: ${JSON.stringify(bruno.conta)}`);
  ok(linhas.find(l => l.ficha.id === 'f3').ultimo === null, 'sem pagamento, sem data');

  const t = totaisDoBalanco(linhas, PAGAMENTOS);
  ok(t.inscritos === 5 && t.pagantes === 4 && t.semPagamento === 1 && t.pagos === 1 && t.semValor === 1 && t.noCarne === 2 && t.vencidos === 0,
    `as contagens: ${JSON.stringify(t)}`);
  ok(t.total === 271830 && t.recebido === 84700 && t.aConferir === 74700 && t.falta === 117430, `os valores: ${JSON.stringify(t)}`);
  /* recebido + a conferir + falta = total, tirando o que pagou quem está com o valor a confirmar */
  const davi = linhas.find(l => l.ficha.id === 'f4').conta;
  ok(t.recebido - davi.pago + t.aConferir - davi.conferindo + t.falta === t.total, 'recebido + a conferir + falta fecha com o total');
  ok(t.fora.quantos === 2 && t.fora.recebido === 10000 && t.fora.aConferir === 3000,
    `desistência e pagamento sem ficha ficam fora da conta, mas aparecem: ${JSON.stringify(t.fora)}`);

  const jan = linhasDoBalanco({ agora: JAN, fichas: FICHAS, pagamentos: PAGAMENTOS });
  const tj = totaisDoBalanco(jan, PAGAMENTOS);
  const em = (f) => jan.filter(l => noFiltro(l, f)).map(l => l.ficha.id).sort().join(',');
  ok(tj.vencidos === 1 && jan.find(l => l.ficha.id === 'f2').estado === 'vencido', 'em janeiro, o carnê com falta vence');
  ok(em('todos') === 'f1,f2,f3,f4,f6', `filtro todos: ${em('todos')}`);
  ok(em('pagando') === 'f2,f4,f6', `filtro pagando: quem pagou parte, vencido ou com o valor a confirmar: ${em('pagando')}`);
  ok(em('pagos') === 'f1', `filtro pagos: ${em('pagos')}`);
  ok(em('nada') === 'f3', `filtro não pagou: ${em('nada')}`);
  ok(em('vencidos') === 'f2', `filtro carnê vencido: ${em('vencidos')}`);
  ok(jan.filter(l => noFiltro(l, 'nada')).length === tj.semPagamento, 'o número do filtro "não pagou" é o mesmo do resumo');
  /* pagos, pagando e não pagou repartem a lista: cada inscrição cai em um só */
  for (const [quando, ls] of [['novembro', linhasDoBalanco({ agora: NOV, fichas: FICHAS, pagamentos: PAGAMENTOS })], ['janeiro', jan]]) {
    ok(ls.every(l => ['pagos', 'pagando', 'nada'].filter(f => noFiltro(l, f)).length === 1),
      `em ${quando}, cada inscrição cai em um filtro só (pagos, pagando, não pagou)`);
  }

  ok(chaveDeBusca('  Élio ÇAPÃO ') === 'elio capao' && chaveDeBusca('Ágata').includes(chaveDeBusca('aga')), 'a busca ignora acento, maiúscula e espaço');
  ok(linhasDoBalanco({ agora: NOV, fichas: [], pagamentos: [] }).length === 0
    && totaisDoBalanco([], []).total === 0, 'balanço vazio não quebra');
}

/* ------------------------------------------------------------ 3. quem vê --- */
{
  const TELA = readFileSync('components/followcamp/Balanco.tsx', 'utf8');
  const chamadas = [...TELA.matchAll(/\.rpc\(\s*'(\w+)'/g)].map(m => m[1]);
  ok(igual(chamadas, ['fc27_balanco']), `a tela do líder só chama fc27_balanco: ${chamadas}`);
  ok(!/followcamp-painel-api|fc27_painel|fc27_leitor/.test(TELA), 'a tela do líder não importa nada do painel da administração');
  ok(/emailRedirectTo:\s*`\$\{window\.location\.origin\}\/followcamp\/balanco`/.test(TELA), 'o link do e-mail volta para o balanço');

  /* os nomes dos parâmetros: o PostgREST acha a função por eles */
  const paramsDoSql = (fn) => {
    const m = new RegExp(`create or replace function public\\.${fn}\\(([^)]*)\\)`).exec(SQL);
    return m ? m[1].split(',').map(p => p.trim().split(/\s+/)[0]) : [];
  };
  const API = readFileSync('lib/followcamp-painel-api.ts', 'utf8');
  const paramsDoTs = (fonte, fn) => {
    const m = new RegExp(`rpc(?:<[^(]*>)?\\(\\s*'${fn}',\\s*\\{([^}]*)\\}`).exec(fonte);
    return m ? m[1].split(',').map(p => p.trim().split(':')[0].trim()).filter(Boolean) : null;
  };
  ok(igual(paramsDoTs(TELA, 'fc27_balanco'), paramsDoSql('fc27_balanco')), 'a tela chama fc27_balanco com os parâmetros do banco');
  for (const fn of ['fc27_leitores', 'fc27_leitor_incluir', 'fc27_leitor_tirar']) {
    ok(igual(paramsDoTs(API, fn), paramsDoSql(fn)), `o painel chama ${fn} com os parâmetros do banco: ${paramsDoTs(API, fn)} x ${paramsDoSql(fn)}`);
  }
}

/* ------------------------------------- 4. fora da busca e no domínio certo --- */
{
  const PAGINA = readFileSync('app/(sistema)/followcamp/balanco/page.tsx', 'utf8');
  ok(/robots:\s*\{\s*index:\s*false,\s*follow:\s*false/.test(PAGINA), 'a página pede para não ser indexada');
  const ROBOTS = readFileSync('app/robots.ts', 'utf8');
  ok(/disallow:\s*\[[\s\S]*'\/followcamp\/balanco'[\s\S]*\]/.test(ROBOTS), 'o robots.txt não deixa rastrear o balanço');

  const cabecalhos = await config.headers();
  const h = cabecalhos.find(x => x.source === '/followcamp/balanco');
  ok(h && h.headers.some(x => /x-robots-tag/i.test(x.key) && /noindex/.test(x.value)), 'o cabeçalho manda não indexar o balanço');

  const regras = await config.redirects();
  const SERVIR = 'https://guiaservir.com/followcamp/balanco';
  const doBalanco = regras.filter(r => r.source === '/followcamp/balanco');
  const hosts = doBalanco.map(r => r.has?.[0]?.value || '');
  ok(doBalanco.length === 2 && doBalanco.every(r => r.destination === SERVIR && r.permanent === false)
    && hosts.some(v => /guiachurch/.test(v)) && hosts.some(v => /guiafollow/.test(v)),
    `fora do Servir, o balanço volta para o guiaservir.com (307): ${JSON.stringify(doBalanco)}`);
  ok(!doBalanco.some(r => /guiaservir/.test(r.has?.[0]?.value || '')), 'no guiaservir.com o balanço não redireciona (senão daria laço)');
  const iFollow = regras.findIndex(r => r.source === '/followcamp/balanco' && /guiafollow/.test(r.has?.[0]?.value || ''));
  const iGeral = regras.findIndex(r => r.source === '/followcamp/:resto+' && /guiafollow/.test(r.has?.[0]?.value || ''));
  ok(iFollow >= 0 && iGeral >= 0 && iFollow < iGeral, 'no guiafollow.com, a regra do balanço vem antes da regra geral do /followcamp');
}

console.log(`followcamp-balanco: ${feitas - mal}/${feitas} ${mal ? 'FALHOU' : 'ok'}`);
process.exit(mal ? 1 : 0);
