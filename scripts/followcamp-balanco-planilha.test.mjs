/* O Excel do balanço do Follow Camp (30/11/2026). Roda com `npm test`.

   O que este arquivo protege, em ordem de quanto custa errar:

     1. SÓ O QUE O BALANÇO JÁ TEM. A planilha lê só os campos do contrato da
        120. Mesmo que um dia a função do banco mande CPF, saúde, link
        pessoal, código ou observação, nada disso vai para o arquivo.
     2. O DINHEIRO. Os totais do arquivo são os da tela (totaisDoBalanco):
        recebido, a conferir, falta e total, por campista, por mês e no
        resumo. Desistência e pagamento sem ficha aparecem, fora da conta.
     3. O ARQUIVO. Zip íntegro (CRC conferido com conta independente), XML bem
        formado, as quatro abas, dinheiro como número, data como data, e
        nome de campista nunca vira fórmula.
     4. A TELA. O botão existe e só carrega a planilha quando alguém pede. */
import { readFileSync } from 'node:fs';
import { planilhaDoBalanco, nomeDoExcelDoBalanco } from '../lib/followcamp-balanco-planilha.ts';
import { linhasDoBalanco, totaisDoBalanco } from '../lib/followcamp-balanco.ts';

let mal = 0, feitas = 0;
const ok = (cond, queixa) => { feitas++; if (!cond) { mal++; console.error(`MAL  ${queixa}`); } };

/* --------------------------------------------------------------- o dado --- */
const SEGREDOS = ['123.456.789-00', 'asma-grave', 'tok3n5ecreto', 'FC27SEGREDO9', 'observacao-secreta', '(21) 99999-0000', 'Mae Secreta'];
const ficha = (id, campista, extra = {}) => ({
  id, campista, irmao: false, valor: 697, pagamento: 'pix', parcelas: null,
  recebida_em: '2026-10-10T12:00:00Z', cancelada_em: null,
  /* o que a 120 NÃO manda; se um dia mandar, não pode ir para o arquivo */
  responsavel_cpf: SEGREDOS[0], saude: SEGREDOS[1], token: SEGREDOS[2], responsavel_whats: SEGREDOS[5], responsavel_nome: SEGREDOS[6],
  ...extra,
});
let n = 0;
const pag = (ficha_id, valor, conferido, pago_em = '2026-11-10', extra = {}) => ({
  id: `p${++n}`, ficha_id, campista: 'x', valor, forma: 'pix_direto', conferido, pago_em,
  criado_em: `${pago_em}T15:00:00Z`, codigo: SEGREDOS[3], observacao: SEGREDOS[4], quem_pagou: SEGREDOS[6], ...extra,
});
const INJECAO = '=HYPERLINK("http://golpe","clique")';
const FICHAS = [
  ficha('f6', 'Élio', { pagamento: 'carne' }),
  ficha('f3', 'Caio'),
  ficha('f1', 'Ágata Souza'),
  ficha('f5', 'Eva', { pagamento: 'carne', cancelada_em: '2026-11-01T10:00:00Z' }),
  ficha('f2', 'bruno lima', { valor: '627.30', pagamento: 'carne', irmao: true }),
  ficha('f4', 'Davi', { valor: null }),
  ficha('f7', INJECAO),
];
const PAGAMENTOS = [
  pag('f1', 697, true, '2026-10-12', { campista: 'Ágata Souza' }),
  pag('f2', 100, true, '2026-11-02', { campista: 'bruno lima' }),
  pag('f2', '50.00', false, '2026-11-20', { campista: 'bruno lima', forma: 'link_stone' }),
  pag('f4', 50, true, '2026-11-10', { campista: 'Davi' }),
  pag('f5', 100, true, '2026-11-10', { campista: 'Eva' }),
  pag(null, 30, false, '2026-11-25', { campista: 'Pai de alguém' }),
  pag('f6', 697, false, '2026-11-28', { campista: 'Élio' }),
];
const NOV = '2026-11-30T23:15:00Z';
const DADOS = { eu: 'lider@exemplo.com', agora: NOV, fichas: FICHAS, pagamentos: PAGAMENTOS };

/* ------------------------------------------------------- abrir o arquivo --- */
const TAB = (() => { const t = []; for (let k = 0; k < 256; k++) { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
const crc = b => { let c = 0xffffffff; for (const x of b) c = TAB[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const abrir = bytes => {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const arqs = {};
  let o = 0, crcOk = true;
  while (dv.getUint32(o, true) === 0x04034b50) {
    const metodo = dv.getUint16(o + 8, true), c = dv.getUint32(o + 14, true), tam = dv.getUint32(o + 18, true);
    const nl = dv.getUint16(o + 26, true), el = dv.getUint16(o + 28, true);
    const nome = new TextDecoder().decode(bytes.subarray(o + 30, o + 30 + nl));
    const dados = bytes.subarray(o + 30 + nl + el, o + 30 + nl + el + tam);
    if (metodo !== 0 || crc(dados) !== c) crcOk = false;
    arqs[nome] = new TextDecoder().decode(dados);
    o += 30 + nl + el + tam;
  }
  return { arqs, crcOk, central: dv.getUint32(o, true) === 0x02014b50 };
};
const bemFormado = xml => {
  const pilha = [];
  for (const m of xml.replace(/<\?xml[^>]*\?>/, '').matchAll(/<(\/?)([A-Za-z_][\w:.-]*)[^>]*?(\/?)>/g)) {
    if (m[3]) continue;
    if (!m[1]) pilha.push(m[2]);
    else if (pilha.pop() !== m[2]) return false;
  }
  return pilha.length === 0 && !/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;)/.test(xml);
};
const desfaz = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const sstDe = xml => [...xml.matchAll(/<si><t xml:space="preserve">([\s\S]*?)<\/t><\/si>/g)].map(m => desfaz(m[1]));
/** as células de uma aba: 'B7' -> { t, f, v } com o texto já resolvido */
const celulas = (xml, sst) => {
  const m = {};
  for (const x of xml.matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const [, r, atr, corpo = ''] = x;
    const t = (/ t="(\w+)"/.exec(atr) || [])[1];
    const f = (/<f>([\s\S]*?)<\/f>/.exec(corpo) || [])[1];
    const v = (/<v>([\s\S]*?)<\/v>/.exec(corpo) || [])[1];
    m[r] = { t, f: f == null ? null : desfaz(f), v: v == null ? null : t === 's' ? sst[Number(v)] : t === 'str' ? desfaz(v) : Number(v) };
  }
  return m;
};
const linhaCom = (cs, texto, coluna = null) => { for (const [r, c] of Object.entries(cs)) if (c.v === texto && (!coluna || r.replace(/\d+$/, '') === coluna)) return Number(r.replace(/^[A-Z]+/, '')); return -1; };
const naLinha = (cs, linha) => Object.fromEntries(Object.entries(cs).filter(([r]) => Number(r.replace(/^[A-Z]+/, '')) === linha).map(([r, c]) => [r.replace(/\d+$/, ''), c]));
const reais = c => Math.round(c) / 100;

/* ------------------------------------------------------------ 3. o arquivo --- */
const bytes = planilhaDoBalanco(DADOS);
const { arqs, crcOk, central } = abrir(bytes);
ok(crcOk && central, 'zip íntegro: CRC de cada parte confere e o diretório central está no fim');
for (const [nome, xml] of Object.entries(arqs)) ok(bemFormado(xml), `XML bem formado: ${nome}`);
const nomesDasAbas = [...arqs['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m => desfaz(m[1]));
ok(JSON.stringify(nomesDasAbas) === JSON.stringify(['Resumo', 'Campistas', 'Pagamentos', 'Mês a mês']), `as quatro abas, nesta ordem: ${nomesDasAbas}`);
const sst = sstDe(arqs['xl/sharedStrings.xml']);
const [resumo, campistas, pagamentos, meses] = [1, 2, 3, 4].map(i => celulas(arqs[`xl/worksheets/sheet${i}.xml`], sst));

/* ------------------------------------------------- 1. só o que o balanço tem --- */
const tudo = Object.values(arqs).join('\n');
for (const s of SEGREDOS) ok(!tudo.includes(s) && !sst.some(x => x.includes(s)), `o arquivo não leva o que o balanço não mostra: ${s}`);

/* ------------------------------------------------------------- 2. o dinheiro --- */
const linhas = linhasDoBalanco(DADOS);
const t = totaisDoBalanco(linhas, PAGAMENTOS);
ok(t.total === 271830 + 69700 && t.recebido === 84700 && t.aConferir === 74700 && t.falta === 117430 + 69700, `as contas de referência: ${JSON.stringify(t)}`);
{
  /* o resumo, com os números da tela */
  const valorDoItem = rot => { const r = linhaCom(resumo, rot); return r < 0 ? undefined : naLinha(resumo, r).C?.v; };
  ok(valorDoItem('Inscritos') === 6, `resumo: inscritos ${valorDoItem('Inscritos')}`);
  ok(valorDoItem('Total das inscrições') === reais(t.total), 'resumo: total das inscrições');
  ok(valorDoItem('Recebido (conferido)') === reais(t.recebido), 'resumo: recebido é só o conferido');
  ok(valorDoItem('A conferir') === reais(t.aConferir), 'resumo: a conferir');
  ok(valorDoItem('Falta pagar') === reais(t.falta), 'resumo: falta pagar');
  ok(valorDoItem('Pago') === 1 && valorDoItem('Pagando') === 2 && valorDoItem('Não pagou') === 2, 'resumo: a situação dos inscritos');
  ok(valorDoItem('Valor a confirmar') === 1, 'resumo: a inscrição sem valor aparece');
  ok(valorDoItem('Carnê vencido') === undefined, 'resumo: carnê vencido só aparece quando tem');
  ok(valorDoItem('2 pagamentos') === 100 && valorDoItem('A conferir, fora da conta') === 30, 'resumo: desistência e sem ficha, fora da conta');
  const total = naLinha(resumo, linhaCom(resumo, 'Total'));
  ok(total.C?.v === reais(t.recebido) && /^SUM\(C\d+:C\d+\)$/.test(total.C?.f || ''), `resumo: o total por forma fecha com o recebido (${total.C?.v}, ${total.C?.f})`);
  const pix = naLinha(resumo, linhaCom(resumo, 'Pix direto'));
  ok(pix.C?.v === 847, 'resumo: recebido por forma (Pix direto)');
  ok(resumo.B2?.v?.includes('30/11/2026 às 20:15') && resumo.B2?.v?.includes('lider@exemplo.com'), `resumo: a posição na hora de Brasília e quem baixou: ${resumo.B2?.v}`);
}
{
  /* cada campista: a linha do total são as somas da tela, com a fórmula */
  const cab = naLinha(campistas, 4);
  const col = titulo => Object.entries(cab).find(([, c]) => c.v === titulo)?.[0];
  const r = linhaCom(campistas, 'Total das inscrições ativas');
  const tot = naLinha(campistas, r);
  for (const [titulo, v] of [['Total', t.total], ['Recebido', t.recebido], ['A conferir', t.aConferir], ['Falta', t.falta]]) {
    const c = tot[col(titulo)];
    ok(c?.v === reais(v) && new RegExp(`^SUM\\(${col(titulo)}5:${col(titulo)}10\\)$`).test(c?.f || ''), `campistas: total de ${titulo} = ${reais(v)} (${c?.v}, ${c?.f})`);
  }
  const de = nome => naLinha(campistas, linhaCom(campistas, nome));
  ok(de('bruno lima')[col('Situação')]?.v === 'Pagando' && de('bruno lima')[col('Irmão')]?.v === 'Sim' && de('bruno lima')[col('Como paga')]?.v === 'Carnê',
    'campistas: situação, irmão e carnê');
  ok(de('bruno lima')[col('Falta')]?.v === 477.3 && de('bruno lima')[col('Pagamentos')]?.v === 2, 'campistas: falta e número de pagamentos');
  ok(de('Davi')[col('Total')]?.v === 'a confirmar' && de('Davi')[col('Recebido')]?.v === 50, 'campistas: valor a confirmar mostra o que já entrou');
  ok(de('Ágata Souza')[col('% recebido')]?.v === 1, 'campistas: % recebido como número');
  const ultimo = de('bruno lima')[col('Último pagamento')]?.v;
  ok(ultimo === 46346, `campistas: último pagamento como data do Excel (20/11/2026 = 46346): ${ultimo}`);
  ok(de('Eva')[col('Situação')]?.v === 'Desistiu' && linhaCom(campistas, 'Eva') === 11 && r === 13, `campistas: a desistência com pagamento vem no fim, antes do total (${linhaCom(campistas, 'Eva')}, ${r})`);
  ok(de('Eva')[col('Total')]?.v == null && de('Eva')[col('Recebido')]?.v === 100, 'campistas: a desistência mostra só o que entrou');
  const inj = Object.values(campistas).find(c => c.v === INJECAO);
  ok(inj && inj.t === 's' && !Object.values(campistas).some(c => (c.f || '').includes('HYPERLINK')), 'campistas: nome com "=" é texto, nunca fórmula');
}
{
  /* o livro dos pagamentos */
  const cab = naLinha(pagamentos, 4);
  const col = titulo => Object.entries(cab).find(([, c]) => c.v === titulo)?.[0];
  const datas = Array.from({ length: PAGAMENTOS.length }, (_, i) => naLinha(pagamentos, 5 + i)[col('Data')]?.v);
  ok(datas.every((d, i) => i === 0 || d >= datas[i - 1]), `pagamentos: em ordem de data: ${datas}`);
  const conta = nome => naLinha(pagamentos, linhaCom(pagamentos, nome))[col('Conta')]?.v;
  ok(conta('Pai de alguém') === 'Fora (sem ficha)' && conta('Eva') === 'Fora (desistência)' && conta('Davi') === 'Inscrição', 'pagamentos: o que está fora da conta diz por quê');
  const forma = naLinha(pagamentos, 7)[col('Forma')]?.v;
  ok(forma === 'Pix direto' || forma === 'Link da Stone', `pagamentos: a forma com o nome do painel: ${forma}`);
  const r = linhaCom(pagamentos, 'Total', 'B');
  const tot = naLinha(pagamentos, r)[col('Valor')];
  ok(tot?.v === 1724 && /^SUM\(/.test(tot?.f || ''), `pagamentos: o total soma tudo, com a fórmula: ${tot?.v}`);
  const conf = naLinha(pagamentos, linhaCom(pagamentos, 'Conferido', 'B'))[col('Valor')];
  ok(conf?.v === 947 && /SUMIFS/.test(conf?.f || ''), `pagamentos: conferido com SUMIFS: ${conf?.v}`);
  const lancado = naLinha(pagamentos, 5)[col('Lançado em')]?.v;
  ok(Math.abs(lancado - (46307 + 12 / 24)) < 1e-6, `pagamentos: lançado em com a hora de Brasília (12/10/2026 12:00): ${lancado}`);
}
{
  /* mês a mês: só as inscrições ativas, e o acumulado fecha com o recebido */
  ok(meses.A5?.v === 'Outubro de 2026' && meses.A6?.v === 'Novembro de 2026', `mês a mês: os meses por extenso: ${meses.A5?.v}, ${meses.A6?.v}`);
  ok(meses.C5?.v === 697 && meses.C6?.v === 150 && meses.D6?.v === 747 && meses.B6?.v === 4, 'mês a mês: recebido, a conferir e pagamentos de novembro');
  ok(meses.E6?.v === reais(t.recebido) && meses.E6?.f === 'E5+C6', 'mês a mês: o acumulado chega ao recebido, com a fórmula');
  const tot = naLinha(meses, linhaCom(meses, 'Total'));
  ok(tot.C?.v === reais(t.recebido) && tot.D?.v === reais(t.aConferir) && tot.B?.v === 5, 'mês a mês: os totais');
}
{
  /* um mês sem pagamento no meio aparece zerado */
  const d = { ...DADOS, pagamentos: [pag('f1', 100, true, '2026-09-05', { campista: 'Ágata Souza' }), pag('f3', 100, true, '2026-11-05', { campista: 'Caio' })] };
  const m = celulas(abrir(planilhaDoBalanco(d)).arqs['xl/worksheets/sheet4.xml'], sstDe(abrir(planilhaDoBalanco(d)).arqs['xl/sharedStrings.xml']));
  ok(m.A6?.v === 'Outubro de 2026' && m.C6?.v === 0 && m.E7?.v === 200, 'mês a mês: mês sem pagamento no meio aparece zerado');
}
{
  /* depois de 03/01: o carnê com valor em aberto vence, como na tela */
  const j = abrir(planilhaDoBalanco({ ...DADOS, agora: '2027-01-05T15:00:00Z' }));
  const s2 = sstDe(j.arqs['xl/sharedStrings.xml']);
  const r = celulas(j.arqs['xl/worksheets/sheet1.xml'], s2);
  ok(naLinha(r, linhaCom(r, 'Carnê vencido')).C?.v === 1, 'depois de 03/01: o carnê vencido aparece no resumo');
}
{
  /* sem nada ainda: o arquivo abre e diz isso */
  const v = abrir(planilhaDoBalanco({ eu: 'x', agora: NOV, fichas: [], pagamentos: [] }));
  ok(v.crcOk && v.central && Object.values(v.arqs).every(bemFormado), 'vazio: o arquivo abre');
  const s2 = sstDe(v.arqs['xl/sharedStrings.xml']);
  ok(s2.includes('Nenhuma inscrição ainda.') && s2.includes('Nenhum pagamento ainda.'), 'vazio: as abas dizem que não tem nada');
}
ok(nomeDoExcelDoBalanco(new Date('2026-12-01T02:00:00Z')) === 'follow-camp-balanco-2026-11-30.xlsx', 'o nome do arquivo leva o dia de Brasília');

/* ---------------------------------------------------------------- 4. a tela --- */
{
  const TELA = readFileSync('components/followcamp/Balanco.tsx', 'utf8');
  ok(/>\s*\{baixando \? 'Montando o Excel…' : 'Baixar Excel'\}/.test(TELA), 'a tela tem o botão Baixar Excel');
  ok(/import\('@\/lib\/followcamp-balanco-planilha'\)/.test(TELA) && !/^import .*followcamp-balanco-planilha/m.test(TELA), 'a planilha só carrega quando alguém pede');
  ok(/planilhaDoBalanco\(d\)/.test(TELA) && !/rpc\('fc27_painel'/.test(TELA), 'o Excel sai dos dados do balanço, nunca do painel');
}

console.log(`followcamp-balanco-planilha: ${feitas - mal}/${feitas} ${mal ? 'FALHOU' : 'ok'}`);
process.exit(mal ? 1 : 0);
