/* O extrato da Stone contra os avisos do Follow Camp (30/11/2026). Roda com
   `npm test`. Nenhum dado real: nomes e valores inventados.

   O que este arquivo protege, em ordem de quanto custa errar:

     1. NUNCA CONFIRMAR O QUE NÃO É 100%. Só confirma aviso do site, com
        código, Pix direto, com UMA linha do extrato só dele (mesmo valor,
        nome da ficha, na janela do aviso). Nome diferente, duas linhas,
        linha disputada, hora longe, maquininha, débito, link do cartão,
        lançamento sem código: tudo vai para olhar ou fica sem par.
     2. NUNCA CONTAR DUAS VEZES. A linha que um pagamento já conferido usa
        (pela observação ou pela janela) não serve para outro aviso; a
        observação que a conferência grava é reconhecida na próxima.
     3. PIX SEM CÓDIGO NÃO ENTRA. O Pix gerado sem aviso e o Pix de gente
        das fichas só aparecem como candidatos, fora do culto, fora da
        maquininha e de pelo menos a parcela mínima do site.
     4. O ARQUIVO. O .xlsx da Stone é lido com e sem compressão, com o
        cabeçalho em qualquer das primeiras linhas; o que não é extrato da
        Stone é recusado.
     5. A TELA. O painel confirma só a lista "confirmar", refeita com o banco
        de agora, e nunca lança candidato sozinho. */
import { readFileSync } from 'node:fs';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import {
  lerXlsx, linhasDaStone, juntarExtratos, conferir, centavosDaStone, quandoDaStone, noCulto, notaDoNome, bancoCurto,
  ePixRecebido, JANELA_ANTES, JANELA_DEPOIS,
} from '../lib/followcamp-extrato.ts';
import { planilha, crc32 } from '../lib/xlsx.ts';

let mal = 0, feitas = 0;
const ok = (cond, queixa) => { feitas++; if (!cond) { mal++; console.error(`MAL  ${queixa}`); } };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ------------------------------------------------- um extrato de mentira --- */
const CAB = ['Movimentação', 'Tipo', 'Valor', 'Saldo antes', 'Saldo depois', 'Tarifa', 'Data', 'Nosso Número', 'Situação', 'Destino',
  'Destino Documento', 'Destino Instituição', 'Destino Agência', 'Destino Conta', 'Origem', 'Origem Documento', 'Origem Instituição', 'Origem Agência', 'Origem Conta'];
let saldo = 1000;
const L = (data, valor, origem, banco = 'NU PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO', tipo = 'Pix', mov = null) => {
  const v = Number(valor.replace(/\./g, '').replace(',', '.'));
  const credito = mov ? mov === 'Crédito' : v > 0;
  saldo += v;
  return [credito ? 'Crédito' : 'Débito', tipo, valor, 'R$ 0,00', `R$ ${saldo.toFixed(2)}`, 'Grátis', data, '', credito ? 'Recebido' : 'Enviado',
    'IGREJA DE TESTE', '00.000.000/0001-00', 'Stone Instituição de Pagamento S.A.', '0001', '0000000-0', origem, '***.000.000-**', banco, 'Desconhecido', 'Desconhecido'];
};
const LINHAS = [
  /* L1 */ L('24/11/2026 20:52', '50,00', 'ANA PAULA TESTE'),
  /* L2 */ L('29/11/2026 10:40', '60,00', 'Marcos Teste Lima', 'ITAÚ UNIBANCO S.A.'),
  /* L3 */ L('24/11/2026 21:00', '70,00', 'Outra Pessoa Qualquer'),
  /* L4 */ L('24/11/2026 21:10', '80,00', 'Bruno Costa Exemplo'),
  /* L5 */ L('24/11/2026 21:14', '80,00', 'BRUNO COSTA EXEMPLO', 'Banco Inter S.A.'),
  /* L6 */ L('24/11/2026 21:20', '90,00', 'Prado Fernandes'),
  /* L7 */ L('24/11/2026 21:30', '100,00', 'MAQUININHA', 'Stone', 'Transação'),
  /* L8 */ L('24/11/2026 22:00', '-120,00', 'IGREJA DE TESTE'),
  /* L9 */ L('24/11/2026 18:00', '130,00', 'Duda Ramos'),
  /* L10 */ L('25/11/2026 09:00', '50,00', 'ANA PAULA TESTE'),
  /* L11 */ L('26/11/2026 10:00', '55,00', 'Elisa Fernandes Prado'),
  /* L12 */ L('26/11/2026 14:05', '75,00', 'Duda Ramos'),
  /* L13 */ L('28/11/2026 19:00', '85,00', 'Bruno Costa Exemplo'),
  /* L14 */ L('26/11/2026 14:50', '95,00', 'Bruno Costa Exemplo'),
  /* L15 */ L('27/11/2026 12:00', '150,00', 'Carla Exemplo Costa'),
  /* L16 */ L('27/11/2026 12:30', '30,00', 'Carla Exemplo Costa'),
  /* L17 */ L('29/11/2026 11:00', '200,00', 'Carla Exemplo Costa'),
  /* L18 */ L('01/10/2026 10:00', '300,00', 'Duda Ramos'),
  /* L19 */ L('27/11/2026 16:00', '1.234,56', "D'Ávila & Cia <Teste>", 'BANCO SEM NOME CONHECIDO S.A.'),
];
const rowsDoExtrato = [CAB, ...LINHAS];

/* o .xlsx como a Stone manda: com compressão (deflate) e como o nosso escritor faz (sem) */
const semCompressao = planilha([{ nome: 'Extrato', larguras: CAB.map(() => 18), linhas: rowsDoExtrato }], { titulo: 'Extrato' });
function partes(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  let o = 0;
  while (dv.getUint32(o, true) === 0x04034b50) {
    const tam = dv.getUint32(o + 18, true), nl = dv.getUint16(o + 26, true), el = dv.getUint16(o + 28, true);
    out.push({ nome: new TextDecoder().decode(bytes.subarray(o + 30, o + 30 + nl)), dados: bytes.subarray(o + 30 + nl + el, o + 30 + nl + el + tam) });
    o += 30 + nl + el + tam;
  }
  return out;
}
function zipComDeflate(arqs) {
  const blocos = [], central = [];
  let pos = 0;
  for (const a of arqs) {
    const nome = new TextEncoder().encode(a.nome), comp = deflateRawSync(a.dados), crc = crc32(a.dados);
    const loc = Buffer.alloc(30 + nome.length);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(8, 8); loc.writeUInt32LE(crc, 14);
    loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(a.dados.length, 22); loc.writeUInt16LE(nome.length, 26); Buffer.from(nome).copy(loc, 30);
    const cen = Buffer.alloc(46 + nome.length);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(a.dados.length, 24); cen.writeUInt16LE(nome.length, 28); cen.writeUInt32LE(pos, 42); Buffer.from(nome).copy(cen, 46);
    blocos.push(loc, comp); central.push(cen); pos += loc.length + comp.length;
  }
  const cd = Buffer.concat(central), fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arqs.length, 8); fim.writeUInt16LE(arqs.length, 10); fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(pos, 16);
  return new Uint8Array(Buffer.concat([...blocos, cd, fim]));
}
const comDeflate = zipComDeflate(partes(semCompressao));
const inflar = b => inflateRawSync(b);

/* ----------------------------------------------------------- 4. o arquivo --- */
const lidoA = await lerXlsx(semCompressao, () => { throw new Error('não devia descompactar'); });
const lidoB = await lerXlsx(comDeflate, inflar);
ok(igual(lidoA, rowsDoExtrato), 'lê o .xlsx sem compressão, célula por célula');
ok(igual(lidoB, rowsDoExtrato), 'lê o .xlsx com deflate, como a Stone manda');
ok(lidoB[19][14] === "D'Ávila & Cia <Teste>", `acento, apóstrofo, & e < voltam inteiros: ${lidoB[19]?.[14]}`);
let recusou = false;
try { await lerXlsx(new TextEncoder().encode('isto não é um zip, é texto qualquer com mais de vinte e dois bytes'), inflar); } catch (e) { recusou = e.message === 'NAO_E_XLSX'; }
ok(recusou, 'arquivo que não é .xlsx é recusado (NAO_E_XLSX)');
const extrato = linhasDaStone(lidoB);
ok(extrato?.length === LINHAS.length, `todas as linhas viram lançamentos: ${extrato?.length}`);
ok(linhasDaStone([['Nome', 'Valor'], ['x', '1,00']]) === null, 'planilha que não é o extrato da Stone: null');
ok(linhasDaStone([['Extrato da conta'], [], CAB, LINHAS[0]])?.length === 1, 'o cabeçalho pode vir depois de linhas de título');
{
  const l1 = extrato[0];
  ok(l1.quando === '2026-11-24T20:52' && l1.t === Date.UTC(2026, 10, 24, 23, 52), `a hora é a de Brasília (UTC-3): ${l1.quando} ${new Date(l1.t).toISOString()}`);
  ok(l1.valor === 5000 && l1.credito && l1.pagador === 'ANA PAULA TESTE' && ePixRecebido(l1), 'valor em centavos, crédito, Pix, quem pagou');
  ok(extrato[7].credito === false && extrato[7].valor === 12000 && !ePixRecebido(extrato[7]), 'débito: valor positivo, mas não é Pix recebido');
  ok(!ePixRecebido(extrato[6]), 'maquininha (Transação) não é Pix recebido');
  ok(extrato[18].valor === 123456, 'R$ 1.234,56 vira 123456 centavos');
}
ok(juntarExtratos([extrato.slice(0, 5), extrato.slice(3, 8)]).length === 8, 'dois extratos que se cruzam viram um, sem linha repetida');

/* ------------------------------------------------------ as peças da regra --- */
for (const [txt, c] of [['50,00', 5000], ['-8.755,00', -875500], ['R$ 1.234,56', 123456], ['50', 5000], ['12.5', 1250], ['0,29', 29], ['abc', null], ['', null]]) {
  ok(centavosDaStone(txt) === c, `centavosDaStone(${JSON.stringify(txt)}) = ${c}: ${centavosDaStone(txt)}`);
}
ok(quandoDaStone('30/11/2026 14:22')?.quando === '2026-11-30T14:22', 'data do extrato em texto');
ok(quandoDaStone(String(46356 + (14 * 60 + 22) / 1440))?.quando === '2026-11-30T14:22', 'data do extrato como número do Excel');
ok(quandoDaStone('') === null && quandoDaStone('ontem') === null && quandoDaStone('30/13/2026 10:00') === null, 'data que não é data: null');
for (const [q, esperado] of [
  ['2026-11-29T08:59', false], ['2026-11-29T09:00', true], ['2026-11-29T13:45', true], ['2026-11-29T13:46', false],
  ['2026-11-28T18:29', false], ['2026-11-28T18:30', true], ['2026-11-28T22:30', true], ['2026-11-28T22:31', false],
  ['2026-11-27T20:00', false], ['2026-11-30T10:00', false],
]) ok(noCulto(q) === esperado, `culto em ${q}: ${esperado}`);
for (const [a, b, n] of [
  ['MARCIA COSTA DA SILVA', 'Márcia Costa', 3], ['Carla Exemplo Costa', 'Bruno Costa Exemplo', 2], ['João Silva', 'João Pereira', 1],
  ['Maria Souza', 'Ana Souza Lima', 0], ['', 'Ana', 0], ['Ana de Souza', 'Ana da Souza', 3],
]) ok(notaDoNome(a, b) === n, `nota do nome (${a} x ${b}) = ${n}: ${notaDoNome(a, b)}`);
ok(bancoCurto('NU PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO') === 'Nubank' && bancoCurto('ITAÚ UNIBANCO S.A.') === 'Itaú'
  && bancoCurto('Banco Inter S.A.') === 'Inter' && bancoCurto('BANCO SEM NOME CONHECIDO S.A.') === 'BANCO SEM NOME CONHECIDO S.A.', 'o nome curto do banco');
ok(JANELA_ANTES === 15 && JANELA_DEPOIS === 10, 'a janela do aviso: 15 min antes, 10 depois');

/* ------------------------------------------------------- as fichas e avisos --- */
const FICHAS = [
  { id: 'f1', campista: 'Ana Paula Teste', responsavel_nome: 'Marcos Teste Lima', emergencia_nome: null, cancelada_em: null, recebida_em: '2026-11-01T12:00:00Z' },
  { id: 'f2', campista: 'Bruno Costa Exemplo', responsavel_nome: null, emergencia_nome: 'Carla Exemplo Costa', cancelada_em: null, recebida_em: '2026-11-01T12:00:00Z' },
  { id: 'f3', campista: 'Duda Ramos', responsavel_nome: null, emergencia_nome: null, cancelada_em: null, recebida_em: '2026-11-20T12:00:00Z' },
  { id: 'f4', campista: 'Elisa Fernandes Prado', responsavel_nome: null, emergencia_nome: null, cancelada_em: null, recebida_em: '2026-11-01T12:00:00Z' },
  { id: 'f5', campista: 'Fabio Prado Fernandes', responsavel_nome: null, emergencia_nome: null, cancelada_em: null, recebida_em: '2026-11-01T12:00:00Z' },
];
const nomeDe = id => FICHAS.find(f => f.id === id).campista;
/* `quando` na hora de Brasília → instante UTC */
const utc = q => new Date(`${q}:30-03:00`).toISOString();
let n = 0;
const aviso = (ficha_id, valor, quando, extra = {}) => ({
  id: `a${++n}`, ficha_id, campista: nomeDe(ficha_id), quem_pagou: null, valor, forma: 'pix_direto', codigo: `FC27ABCD${'23456789'[n % 8]}${'ABCDEFGH'[n % 8]}${'JKLMNPQR'[n % 8]}${'23456789'[(n + 3) % 8]}`,
  conferido: false, origem: 'site', criado_em: utc(quando), pago_em: quando.slice(0, 10), observacao: null, ...extra,
});
const A = {
  confirma: aviso('f1', 50, '2026-11-24T20:53'),
  culto: aviso('f1', 60, '2026-11-29T10:41'),
  outroNome: aviso('f2', 70, '2026-11-24T21:01'),
  duas: aviso('f2', 80, '2026-11-24T21:15'),
  disputaA: aviso('f4', 90, '2026-11-24T21:21'),
  disputaB: aviso('f5', 90, '2026-11-24T21:22'),
  maquininha: aviso('f3', 100, '2026-11-24T21:31'),
  debito: aviso('f3', 120, '2026-11-24T22:01'),
  longe: aviso('f3', 130, '2026-11-24T19:00'),
  repetido: aviso('f1', 50, '2026-11-25T09:01'),
  janela: aviso('f4', 55, '2026-11-26T10:02'),
  link: aviso('f2', 697, '2026-11-26T11:00', { forma: 'link_stone' }),
  semCodigo: aviso('f3', 64, '2026-11-26T11:00', { origem: 'manual', codigo: null }),
  depois: aviso('f3', 66, '2026-12-05T10:00'),
};
const CONFERIDOS = [
  /* usou L10 e diz na observação */
  { ...aviso('f1', 50, '2026-11-25T09:01'), id: 'c1', conferido: true, observacao: 'Conferido no extrato da Stone: Pix de R$ 50,00 em 25/11 09:00, de Ana Paula Teste (Nubank).' },
  /* usou L11 e não diz: a janela acha */
  { ...aviso('f4', 55, '2026-11-26T10:01'), id: 'c2', conferido: true, observacao: 'conferido' },
];
const GERADOS = [
  { codigo: 'FC27GERAD222', ficha_id: 'f3', campista: 'Duda Ramos', valor: 75, meio: 'pixdireto', criado_em: utc('2026-11-26T14:00'), cancelado_em: null, pagamento_id: null },
  { codigo: 'FC27GERAD333', ficha_id: 'f2', campista: 'Bruno Costa Exemplo', valor: 85, meio: 'pixdireto', criado_em: utc('2026-11-28T18:00'), cancelado_em: null, pagamento_id: null },
  { codigo: 'FC27GERAD444', ficha_id: 'f2', campista: 'Bruno Costa Exemplo', valor: 95, meio: 'pixdireto', criado_em: utc('2026-11-26T15:00'), cancelado_em: null, pagamento_id: null },
  { codigo: 'FC27GERAD555', ficha_id: 'f3', campista: 'Duda Ramos', valor: 75, meio: 'pixdireto', criado_em: utc('2026-11-26T14:00'), cancelado_em: utc('2026-11-26T14:01'), pagamento_id: null },
];
const r = conferir(extrato, FICHAS, [...Object.values(A), ...CONFERIDOS], GERADOS, new Date('2026-11-30T23:00:00Z'));
const ondeEsta = a => (r.confirmar.some(c => c.pagamento.id === a.id) ? 'confirmar'
  : r.olhar.some(c => c.pagamento.id === a.id) ? 'olhar' : r.semPar.some(c => c.pagamento.id === a.id) ? 'semPar' : 'sumiu');
const motivoDe = a => (r.olhar.find(c => c.pagamento.id === a.id) || r.semPar.find(c => c.pagamento.id === a.id))?.motivo || '';

/* ------------------------------------------- 1. nunca confirmar o que não é 100% --- */
ok(igual(r.confirmar.map(c => c.pagamento.id).sort(), [A.confirma.id, A.culto.id].sort()), `só confirma os dois avisos que batem 100%: ${r.confirmar.map(c => c.pagamento.campista + ' ' + c.pagamento.valor)}`);
{
  const c = r.confirmar.find(x => x.pagamento.id === A.confirma.id);
  ok(c?.linha.quando === '2026-11-24T20:52' && c?.minutos === 2, `a linha certa, um minuto e meio antes do aviso: ${c?.linha.quando} ${c?.minutos}`);
  ok(c?.observacao === 'Conferido no extrato da Stone: Pix de R$ 50,00 em 24/11 20:52, de Ana Paula Teste (Nubank). Conferência automática de 30/11.',
    `a observação diz a linha do extrato: ${c?.observacao}`);
  ok(r.confirmar.every(x => x.observacao.length <= 300), 'a observação cabe nos 300 caracteres do banco');
}
ok(ondeEsta(A.culto) === 'confirmar', 'aviso com código em horário de culto confirma (como o de 30/11 às 10h40)');
ok(ondeEsta(A.outroNome) === 'olhar' && /nome/.test(motivoDe(A.outroNome)), `nome de quem pagou diferente: olhar (${motivoDe(A.outroNome)})`);
ok(ondeEsta(A.duas) === 'olhar' && /2 Pix/.test(motivoDe(A.duas)), `duas linhas possíveis: olhar (${motivoDe(A.duas)})`);
ok(ondeEsta(A.disputaA) === 'olhar' && ondeEsta(A.disputaB) === 'olhar' && /outro aviso/.test(motivoDe(A.disputaA)), 'uma linha para dois avisos: os dois para olhar');
ok(ondeEsta(A.maquininha) === 'semPar', 'maquininha nunca confirma');
ok(ondeEsta(A.debito) === 'semPar', 'débito nunca confirma');
ok(ondeEsta(A.longe) === 'olhar' && /longe/.test(motivoDe(A.longe)), `Pix do mesmo nome longe da hora do aviso: olhar (${motivoDe(A.longe)})`);
ok(ondeEsta(A.link) === 'olhar' && /link/.test(motivoDe(A.link)), 'pagamento pelo link do cartão: olhar');
ok(ondeEsta(A.semCodigo) === 'olhar' && /código/.test(motivoDe(A.semCodigo)), 'lançamento sem o código do site: olhar');
ok(ondeEsta(A.depois) === 'semPar' && /vai só até 29\/11 11:00: exporte de novo/.test(motivoDe(A.depois)), `aviso depois do fim do extrato: exporte de novo (${motivoDe(A.depois)})`);
ok(!r.olhar.concat(r.semPar).some(x => CONFERIDOS.some(c => c.id === x.pagamento.id)), 'pagamento já conferido nem entra na conta');

/* ------------------------------------------------- 2. nunca contar duas vezes --- */
ok(ondeEsta(A.repetido) === 'semPar', 'a linha que a observação de um conferido cita não serve para outro aviso');
ok(ondeEsta(A.janela) === 'semPar', 'a linha que um conferido usou pela janela não serve para outro aviso');
{
  /* depois de confirmar, a observação gravada é reconhecida: um segundo aviso igual não pega a mesma linha */
  const ja = r.confirmar.map(c => ({ ...c.pagamento, conferido: true, observacao: c.observacao }));
  const de2 = aviso('f1', 50, '2026-11-24T20:54');
  const r2 = conferir(extrato, FICHAS, [...ja, ...CONFERIDOS, de2], [], new Date());
  ok(r2.confirmar.length === 0 && r2.semPar.some(x => x.pagamento.id === de2.id), 'o que a conferência grava, a próxima reconhece');
}

/* ----------------------------------------------------- 3. Pix sem código não entra --- */
{
  const g = r.gerados.map(x => x.gerado.codigo);
  ok(igual(g, ['FC27GERAD222']), `Pix gerado sem aviso: só o que tem par depois da hora e fora do culto (${g})`);
  const l = r.gerados[0]?.linhas[0];
  ok(l?.quando === '2026-11-26T14:05' && l?.minutos === 5 && l?.nota >= 2, 'o par do gerado: 5 minutos depois, mesmo nome');
  const sc = r.semCodigo.map(x => `${x.linha.quando} ${x.linha.valor} ${x.ficha.id}`);
  ok(igual(sc, ['2026-11-26T14:50 9500 f2', '2026-11-27T12:00 15000 f2']), `Pix sem código de gente da ficha: só o que passa em tudo (${sc})`);
  ok(!r.semCodigo.some(x => x.linha.valor === 3000), 'abaixo da parcela mínima do site não aparece');
  ok(!r.semCodigo.some(x => noCulto(x.linha.quando)), 'em horário de culto não aparece');
  ok(!r.semCodigo.some(x => x.linha.quando.startsWith('2026-10-01')), 'antes da ficha não aparece');
  ok(!r.semCodigo.some(x => x.linha.quando === '2026-11-24T18:00'), 'a linha que já está em "olhar" não se repete');
}
ok(r.extrato.pix === LINHAS.filter(l => l[0] === 'Crédito' && l[1] === 'Pix').length && r.extrato.de === '2026-10-01T10:00' && r.extrato.ate === '2026-11-29T11:00',
  `o resumo do extrato: ${JSON.stringify(r.extrato)}`);
ok(conferir([], FICHAS, [A.confirma]).semPar[0]?.motivo === 'extrato vazio', 'extrato vazio: diz isso');

/* ------------------------------------------------------------------- 5. a tela --- */
{
  const TELA = readFileSync('components/followcamp/Painel.tsx', 'utf8');
  const i = TELA.indexOf('function ConferirComExtrato(');
  const corpo = TELA.slice(i, TELA.indexOf('\n}\n', i));
  ok(i > 0 && /<ConferirComExtrato recarregar=\{carregar\} \/>/.test(TELA), 'a aba A conferir tem a conferência pelo extrato');
  ok(/import\('@\/lib\/followcamp-extrato'\)/.test(corpo) && !/^import \{[^}]*\} from '@\/lib\/followcamp-extrato'/m.test(TELA), 'o leitor do extrato só carrega quando alguém escolhe o arquivo');
  ok(/const agora = await contar\(extrato\);[\s\S]*for \(const c of agora\.confirmar\)/.test(corpo), 'confirma a lista refeita com o banco de agora');
  ok(/ajustarPagamento\(c\.pagamento\.id, \{ conferido: true, observacao: c\.observacao \}\)/.test(corpo), 'confirma marcando conferido, com a linha do extrato na observação');
  ok(!/registrarPagamento|apagarPagamento|\.gerados\.map\([^)]*ajustar|semCodigo\.map\([^)]*ajustar/.test(corpo), 'nunca lança candidato sozinho');
  ok(/type="file"[\s\S]{0,200}accept="\.xlsx/.test(corpo), 'o campo aceita o .xlsx');
}

console.log(`followcamp-extrato: ${feitas - mal}/${feitas} ${mal ? 'FALHOU' : 'ok'}`);
process.exit(mal ? 1 : 0);
