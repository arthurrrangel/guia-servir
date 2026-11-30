/* =============================================================================
   O EXCEL DO BALANÇO DO FOLLOW CAMP · 30/11/2026

   O Arthur: "Melhore a parte do balanço pra conseguir fazer excel com todas
   as informações". O botão "Baixar Excel" de /followcamp/balanco monta o
   arquivo no próprio navegador, com tudo o que o balanço mostra, em quatro
   abas:

     Resumo      os números da tela (as mesmas contas, lib/followcamp-balanco.ts),
                 a situação dos inscritos, o recebido por forma de pagamento e
                 o que está fora da conta das inscrições.
     Campistas   cada inscrição ativa: situação, total, recebido, a conferir,
                 falta, quanto já pagou, último pagamento e prazo do carnê.
                 Desistência com pagamento vem no fim, em cinza, fora do total.
     Pagamentos  o livro, um pagamento por linha, em ordem de data, com os
                 totais embaixo.
     Mês a mês   quanto entrou em cada mês e o acumulado.

   SÓ O QUE O BALANÇO JÁ TEM. A planilha nasce dos dados que o fc27_balanco
   manda (o contrato da 120): CPF, saúde, telefone, código do Pix, comprovante
   e observação nem chegam à página do líder, então não têm como ir para o
   arquivo. A planilha da administração, com contato e código, é a do painel
   ("Exportar pagamentos", lib/followcamp-planilha.ts), de onde vem o estilo.
   ============================================================================= */
import { planilha, ref, serialDe, type Aba, type Celula, type Estilo } from './xlsx';
import {
  TOM, MOEDA, DATA, INTEIRO, TITULO, SUBTITULO, NOTA, SECAO, CAB, PRETO, MUDO, FIO,
  linhaDe, comTom, larguraPara, alturaPara, emBrasilia, dois, reaisDe, plural, porcento, reaisFmt, dataDoExcel, type Tom,
} from './followcamp-planilha';
import {
  linhasDoBalanco, totaisDoBalanco, ROTULO_ESTADO, ROTULO_FORMA_NO_BALANCO,
  type DadosDoBalanco, type Estado, type LinhaDoBalanco, type PagamentoDoBalanco, type Totais,
} from './followcamp-balanco';
import { ROTULO_FORMA_DA_FICHA } from './followcamp-painel';
import { centavos, PRAZO_DO_CARNE, diaMes } from './followcamp-carne';

const RODAPE = 'Follow Camp 2027 · Balanço';
const PORCENTO = '0%';
const DATA_HORA = 'dd/mm/yyyy hh:mm';
const TOM_DO_ESTADO: Record<Estado, Tom> = { pago: 'ok', pagando: 'warn', nada: 'neutro', vencido: 'bad', sem_valor: 'neutro' };
const FORMA_DA_FICHA = ROTULO_FORMA_DA_FICHA as Record<string, string>;

const formaDoPagamento = (f: string) => ROTULO_FORMA_NO_BALANCO[f] || f;
const valorDe = (p: PagamentoDoBalanco) => centavos(Number(p.valor));

/** Um instante (com fuso) no número de data e hora do Excel, na hora de Brasília. */
function dataHoraDoExcel(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const b = emBrasilia(d);
  return serialDe(b.ano, b.mes, b.dia, b.hora, b.minuto);
}

/** 'AAAA-MM' → 'Novembro de 2026' */
function nomeDoMes(am: string): string {
  const [a, m] = am.split('-').map(Number);
  const s = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(a, m - 1, 15)));
  return s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
}

/** O nome do arquivo, com o dia de Brasília: follow-camp-balanco-2026-11-30.xlsx */
export function nomeDoExcelDoBalanco(quando: Date): string {
  const d = Number.isNaN(quando.getTime()) ? new Date() : quando;
  return `follow-camp-balanco-${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)}.xlsx`;
}

type Contexto = {
  linhas: LinhaDoBalanco[];
  t: Totais;
  /** os pagamentos das inscrições ativas (os do Recebido e do A conferir) */
  vivos: PagamentoDoBalanco[];
  /** desistências com dinheiro no meio */
  desistencias: { campista: string; pagos: number; conferindo: number; ultimo: string | null; n: number; cancelada_em: string }[];
  posicao: string;
  eu: string;
};

/* =================================================================== Resumo */
function abaResumo(c: Contexto): Aba {
  const { t } = c;
  const L = [2, 38, 18, 58];
  const linhas: Celula[][] = [];
  const alturas: Record<number, number> = {};
  const mesclas: string[] = [];
  const add = (l: Celula[], alt?: number) => { if (alt) alturas[linhas.length] = alt; linhas.push(l); return linhas.length - 1; };
  const largo = (i: number) => mesclas.push(`B${i + 1}:D${i + 1}`);

  largo(add([null, { v: RODAPE, e: TITULO }], 32));
  largo(add([null, { v: `Posição de ${c.posicao} (horário de Brasília)${c.eu ? `, baixado por ${c.eu}` : ''}.`, e: SUBTITULO }], 18));
  const aviso = 'Recebido é só o que a administração conferiu no extrato da Stone. A conferir é o que a pessoa avisou que pagou e ainda não foi achado no extrato. Falta pagar é o que nem foi pago nem avisado. CPF, saúde, telefone e comprovante ficam só com a administração.';
  largo(add([null, { v: aviso, e: NOTA }], alturaPara(aviso, 110, 26)));

  const secao = (titulo: string) => { add([], 10); add([null, { v: titulo, e: SECAO }, { e: SECAO }, { e: SECAO }], 24); };
  const item = (rot: string, valor: Celula, nota = '', tom?: Tom, formato = MOEDA) => {
    const base: Estilo = { bordaBaixo: FIO };
    const ev: Estilo = { ...base, negrito: true, formato, alinhar: 'direita', ...(tom ? { cor: TOM[tom].cor, fundo: TOM[tom].fundo } : {}) };
    const cel = valor !== null && typeof valor === 'object' ? { ...valor, e: ev } : { v: valor as number, e: ev };
    add([null, { v: rot, e: { ...base, recuo: 1, alinhar: 'esquerda' } }, cel, { v: nota, e: { ...base, cor: MUDO, recuo: 1, alinhar: 'esquerda', quebrar: true } }],
      nota ? alturaPara(nota, L[3], 20) : 20);
  };

  secao('Visão geral');
  item('Inscritos', t.inscritos, `${plural(t.pagantes, 'pagante', 'pagantes')} · ${t.semPagamento} sem pagamento`, undefined, INTEIRO);
  item('Total das inscrições', reaisDe(t.total), [
    'a soma do valor de cada ficha, já com o desconto de irmãos',
    ...(t.semValor ? [`${plural(t.semValor, 'inscrição com valor a confirmar fica', 'inscrições com valor a confirmar ficam')} fora`] : []),
  ].join(' · '));
  item('Recebido (conferido)', reaisDe(t.recebido), t.total ? `${porcento(t.recebido / t.total)} do total` : '', 'ok');
  const avisos = c.vivos.filter(p => !p.conferido).length;
  item('A conferir', reaisDe(t.aConferir), avisos ? `${plural(avisos, 'aviso esperando', 'avisos esperando')} conferência no extrato` : 'nada esperando conferência', 'info');
  item('Falta pagar', reaisDe(t.falta), 'nem pago nem avisado', 'warn');

  secao('Situação dos inscritos');
  const conta = (e: Estado) => c.linhas.filter(l => l.estado === e).length;
  item(ROTULO_ESTADO.pago, conta('pago'), 'o recebido cobre o valor da inscrição', 'ok', INTEIRO);
  item(ROTULO_ESTADO.pagando, conta('pagando'), 'já pagou ou avisou uma parte', 'warn', INTEIRO);
  item(ROTULO_ESTADO.nada, conta('nada'), 'nenhum pagamento nem aviso', 'neutro', INTEIRO);
  if (conta('vencido')) item(ROTULO_ESTADO.vencido, conta('vencido'), `carnê que passou de ${diaMes(PRAZO_DO_CARNE)} com valor em aberto`, 'bad', INTEIRO);
  if (conta('sem_valor')) item(ROTULO_ESTADO.sem_valor, conta('sem_valor'), 'a administração ainda vai confirmar o valor', 'neutro', INTEIRO);
  item('No carnê', t.noCarne, `pagam quanto quiserem até ${diaMes(PRAZO_DO_CARNE)}`, undefined, INTEIRO);

  secao('Recebido por forma de pagamento');
  const porForma = new Map<string, number>();
  for (const p of c.vivos) if (p.conferido) porForma.set(p.forma, (porForma.get(p.forma) ?? 0) + valorDe(p));
  const formas = [...porForma.entries()].sort((a, b) => b[1] - a[1]);
  if (!formas.length) item('Nenhum pagamento conferido ainda', 0);
  const primeira = linhas.length;
  for (const [f, v] of formas) item(formaDoPagamento(f), reaisDe(v), f === 'link_stone' ? 'cartão, Pix ou boleto pela página da Stone' : '');
  const ultima = linhas.length - 1;
  if (formas.length) {
    const forte: Estilo = { negrito: true, bordaCima: PRETO, bordaCimaGrossa: true };
    add([null, { v: 'Total', e: { ...forte, recuo: 1, alinhar: 'esquerda' } },
      { v: reaisDe(t.recebido), f: `SUM(C${primeira + 1}:C${ultima + 1})`, e: { ...forte, formato: MOEDA, alinhar: 'direita' } },
      { e: forte }], 22);
  }

  if (t.fora.quantos) {
    secao('Fora da conta das inscrições');
    const nota = 'pagamento de quem desistiu ou sem ficha ligada: o dinheiro entrou, mas não conta no total das inscrições ativas';
    item(plural(t.fora.quantos, 'pagamento', 'pagamentos'), reaisDe(t.fora.recebido), `recebido · ${nota}`, undefined);
    if (t.fora.aConferir) item('A conferir, fora da conta', reaisDe(t.fora.aConferir), '', 'info');
  }

  add([], 14);
  const legenda = `Cores: verde, pago ou conferido · âmbar, pagando · azul, esperando conferência · vermelho, carnê vencido (passou de ${diaMes(PRAZO_DO_CARNE)}) · cinza, não pagou. Nas outras abas, o filtro do cabeçalho separa por situação.`;
  largo(add([null, { v: legenda, e: NOTA }], alturaPara(legenda, 110, 20)));

  return { nome: 'Resumo', larguras: L, linhas, alturas, mesclas, semGrade: true, corDaAba: PRETO, rodape: RODAPE };
}

/* ================================================================ Campistas */
function abaCampistas(c: Contexto): Aba {
  const ls = c.linhas;
  const money = (v: number | null, e: Estilo, extra: Estilo = {}): Celula =>
    v == null ? { v: 'a confirmar', e: { ...e, cor: MUDO, alinhar: 'direita' } } : { v: reaisDe(v), e: { ...e, formato: MOEDA, alinhar: 'direita', ...extra } };
  type Col = { t: string; w: number; a?: Estilo['alinhar']; v: (l: LinhaDoBalanco, e: Estilo) => Celula };
  const nomes = [...ls.map(l => l.ficha.campista), ...c.desistencias.map(d => d.campista)];
  const cols: Col[] = [
    { t: 'Campista', w: larguraPara(nomes, 24, 50, true), v: (l, e) => ({ v: l.ficha.campista, e: { ...e, negrito: true } }) },
    { t: 'Situação', w: 17, a: 'centro', v: (l, e) => ({ v: ROTULO_ESTADO[l.estado], e: comTom(e, TOM_DO_ESTADO[l.estado]) }) },
    /* "Como paga" é como o sistema conta hoje; "Na ficha" é o que a pessoa marcou */
    { t: 'Como paga', w: 12, v: (l, e) => ({ v: l.conta.carne ? 'Carnê' : 'À vista', e }) },
    { t: 'Na ficha', w: 15, v: (l, e) => ({ v: l.ficha.pagamento ? FORMA_DA_FICHA[l.ficha.pagamento] ?? l.ficha.pagamento : '', e }) },
    { t: 'Irmão', w: 9, a: 'centro', v: (l, e) => ({ v: l.ficha.irmao ? 'Sim' : '', e: { ...e, alinhar: 'centro' } }) },
    { t: 'Total', w: 13, a: 'direita', v: (l, e) => money(l.conta.total, e) },
    { t: 'Recebido', w: 13, a: 'direita', v: (l, e) => money(l.conta.pago, e, l.conta.pago ? { cor: TOM.ok.cor, negrito: true } : {}) },
    { t: 'A conferir', w: 13, a: 'direita', v: (l, e) => money(l.conta.conferindo, e, l.conta.conferindo ? { cor: TOM.info.cor, negrito: true } : {}) },
    { t: 'Falta', w: 13, a: 'direita', v: (l, e) => (l.conta.falta == null ? { e } : money(l.conta.falta, e, { negrito: true })) },
    { t: '% recebido', w: 12, a: 'direita', v: (l, e) => (l.conta.total ? { v: Math.min(l.conta.pago / l.conta.total, 9.99), e: { ...e, formato: PORCENTO, alinhar: 'direita' } } : { e }) },
    { t: 'Pagamentos', w: 13, a: 'centro', v: (l, e) => ({ v: l.pagamentos.length, e: { ...e, formato: INTEIRO, alinhar: 'centro' } }) },
    { t: 'Último pagamento', w: 17, a: 'centro', v: (l, e) => (l.ultimo ? { v: dataDoExcel(l.ultimo), e: { ...e, formato: DATA, alinhar: 'centro' } } : { e }) },
    { t: 'Pagar até', w: 12, a: 'centro', v: (l, e) => (!l.conta.carne || l.estado === 'pago' || l.conta.falta === 0
      ? { e }
      : { v: dataDoExcel(PRAZO_DO_CARNE), e: { ...e, formato: DATA, alinhar: 'centro', ...(l.estado === 'vencido' ? { cor: TOM.bad.cor, negrito: true } : {}) } }) },
    { t: 'Inscrição', w: 13, a: 'centro', v: (l, e) => ({ v: dataDoExcel(l.ficha.recebida_em), e: { ...e, formato: DATA, alinhar: 'centro' } }) },
  ];
  const n = cols.length;
  const fim = ref(n - 1, 0).replace(/\d+$/, '');
  const col = (titulo: string) => ref(cols.findIndex(x => x.t === titulo), 0).replace(/\d+$/, '');
  const sub = [
    plural(c.t.inscritos, 'inscrição ativa', 'inscrições ativas'),
    'em ordem de nome',
    ...(c.desistencias.length ? [`${plural(c.desistencias.length, 'desistência com pagamento no fim, fora do total', 'desistências com pagamento no fim, fora do total')}`] : []),
    `posição de ${c.posicao}`,
  ].join(' · ');
  const linhas: Celula[][] = [
    [{ v: 'Campistas', e: TITULO }],
    [{ v: sub, e: SUBTITULO }],
    [],
    cols.map(x => ({ v: x.t, e: { ...CAB, alinhar: x.a ?? 'esquerda', recuo: 1 } })),
  ];
  const alturas: Record<number, number> = { 0: 32, 1: 18, 2: 8, 3: 24 };
  const mesclas = [`A1:${fim}1`, `A2:${fim}2`];
  if (!ls.length && !c.desistencias.length) {
    linhas.push([{ v: 'Nenhuma inscrição ainda.', e: { italico: true, cor: MUDO } }]);
    mesclas.push(`A5:${fim}5`);
    alturas[4] = 24;
    return { nome: 'Campistas', larguras: cols.map(x => x.w), linhas, alturas, mesclas, semGrade: true, corDaAba: TOM.info.cor, paisagem: true, rodape: RODAPE };
  }
  ls.forEach((l, i) => {
    alturas[linhas.length] = 20;
    linhas.push(cols.map(x => x.v(l, linhaDe(i, x.a ? { alinhar: x.a } : {}))));
  });
  /* desistência: só o dinheiro que entrou (a devolução é conversa da administração) */
  c.desistencias.forEach((d, j) => {
    const e = linhaDe(ls.length + j, { cor: MUDO, italico: true });
    const dinheiro = (v: number): Celula => ({ v: reaisDe(v), e: { ...e, formato: MOEDA, alinhar: 'direita' } });
    alturas[linhas.length] = 20;
    linhas.push(cols.map(x => {
      switch (x.t) {
        case 'Campista': return { v: d.campista, e };
        case 'Situação': return { v: 'Desistiu', e: comTom(e, 'neutro') };
        case 'Recebido': return dinheiro(d.pagos);
        case 'A conferir': return dinheiro(d.conferindo);
        case 'Pagamentos': return { v: d.n, e: { ...e, formato: INTEIRO, alinhar: 'centro' } };
        case 'Último pagamento': return d.ultimo ? { v: dataDoExcel(d.ultimo), e: { ...e, formato: DATA, alinhar: 'centro' } } : { e };
        default: return { e };
      }
    }));
  });
  /* o total é só das ATIVAS: a desistência é informação, não conta */
  if (ls.length) {
    const a = 5, b = 4 + ls.length;
    const forte: Estilo = { negrito: true, bordaCima: PRETO, bordaCimaGrossa: true };
    const soma = (titulo: string, v: number): Celula => ({ v: reaisDe(v), f: `SUM(${col(titulo)}${a}:${col(titulo)}${b})`, e: { ...forte, formato: MOEDA, alinhar: 'direita' } });
    linhas.push([]);
    alturas[linhas.length - 1] = 8;
    alturas[linhas.length] = 22;
    linhas.push(cols.map(x => {
      switch (x.t) {
        case 'Campista': return { v: 'Total das inscrições ativas', e: forte };
        case 'Total': return soma('Total', c.t.total);
        case 'Recebido': return soma('Recebido', c.t.recebido);
        case 'A conferir': return soma('A conferir', c.t.aConferir);
        case 'Falta': return soma('Falta', c.t.falta);
        case '% recebido': return c.t.total ? { v: c.t.recebido / c.t.total, e: { ...forte, formato: PORCENTO, alinhar: 'direita' } } : { e: forte };
        default: return { e: forte };
      }
    }));
  }
  return {
    nome: 'Campistas', larguras: cols.map(x => x.w), linhas, alturas, mesclas, semGrade: true, corDaAba: TOM.info.cor, paisagem: true,
    congelar: { linhas: 4, colunas: 1 }, filtro: `A4:${fim}${4 + ls.length + c.desistencias.length}`, repetirNaImpressao: [4, 4], rodape: RODAPE,
  };
}

/* =============================================================== Pagamentos */
function abaPagamentos(c: Contexto, todos: readonly PagamentoDoBalanco[], ativas: ReadonlySet<string>, canceladas: ReadonlySet<string>): Aba {
  const ps = [...todos].sort((a, b) => a.pago_em.localeCompare(b.pago_em) || a.criado_em.localeCompare(b.criado_em));
  const contaDe = (p: PagamentoDoBalanco) => (p.ficha_id && ativas.has(p.ficha_id) ? 'Inscrição'
    : p.ficha_id && canceladas.has(p.ficha_id) ? 'Fora (desistência)' : 'Fora (sem ficha)');
  type Col = { t: string; w: number; a?: Estilo['alinhar']; v: (p: PagamentoDoBalanco, e: Estilo) => Celula };
  const cols: Col[] = [
    { t: 'Data', w: 12, a: 'centro', v: (p, e) => ({ v: dataDoExcel(p.pago_em), e: { ...e, formato: DATA } }) },
    { t: 'Campista', w: larguraPara(ps.map(p => p.campista), 24, 50, true), v: (p, e) => ({ v: p.campista, e: { ...e, negrito: true } }) },
    { t: 'Valor', w: 15, a: 'direita', v: (p, e) => ({ v: reaisDe(valorDe(p)), e: { ...e, formato: MOEDA, negrito: true } }) },
    { t: 'Forma', w: larguraPara(ps.map(p => formaDoPagamento(p.forma)), 16, 30), v: (p, e) => ({ v: formaDoPagamento(p.forma), e }) },
    { t: 'Situação', w: 14, a: 'centro', v: (p, e) => ({ v: p.conferido ? 'Conferido' : 'A conferir', e: comTom(e, p.conferido ? 'ok' : 'info') }) },
    { t: 'Conta', w: 20, v: (p, e) => { const k = contaDe(p); return { v: k, e: k === 'Inscrição' ? e : { ...e, cor: MUDO, italico: true } }; } },
    { t: 'Lançado em', w: 18, a: 'centro', v: (p, e) => ({ v: dataHoraDoExcel(p.criado_em), e: { ...e, formato: DATA_HORA, cor: MUDO } }) },
  ];
  const iValor = cols.findIndex(x => x.t === 'Valor');
  const iSituacao = cols.findIndex(x => x.t === 'Situação');
  const fim = ref(cols.length - 1, 0).replace(/\d+$/, '');
  const conferido = ps.filter(p => p.conferido).reduce((s, p) => s + valorDe(p), 0);
  const aConferir = ps.filter(p => !p.conferido).reduce((s, p) => s + valorDe(p), 0);
  const nFora = ps.filter(p => contaDe(p) !== 'Inscrição').length;
  const linhas: Celula[][] = [
    [{ v: 'Pagamentos', e: TITULO }],
    [{ v: [
      plural(ps.length, 'pagamento', 'pagamentos'),
      `${reaisFmt(conferido)} conferido`,
      `${reaisFmt(aConferir)} a conferir`,
      ...(nFora ? [`${nFora} fora da conta das inscrições`] : []),
      `posição de ${c.posicao}`,
    ].join(' · '), e: SUBTITULO }],
    [],
    cols.map(x => ({ v: x.t, e: { ...CAB, alinhar: x.a ?? 'esquerda', recuo: 1 } })),
  ];
  const alturas: Record<number, number> = { 0: 32, 1: 18, 2: 8, 3: 24 };
  const mesclas = [`A1:${fim}1`, `A2:${fim}2`];
  if (!ps.length) {
    linhas.push([{ v: 'Nenhum pagamento ainda.', e: { italico: true, cor: MUDO } }]);
    mesclas.push(`A5:${fim}5`);
    alturas[4] = 24;
    return { nome: 'Pagamentos', larguras: cols.map(x => x.w), linhas, alturas, mesclas, semGrade: true, corDaAba: TOM.ok.cor, paisagem: true, rodape: RODAPE };
  }
  ps.forEach((p, i) => {
    alturas[linhas.length] = 20;
    linhas.push(cols.map(x => x.v(p, linhaDe(i, x.a ? { alinhar: x.a } : {}))));
  });
  const a = 5, b = 4 + ps.length;
  const V = ref(iValor, 0).replace(/\d+$/, ''), S = ref(iSituacao, 0).replace(/\d+$/, '');
  const rotulo = (t: string, tom?: Tom, forte = false): Celula => ({ v: t, e: { negrito: true, alinhar: 'direita', ...(tom ? { cor: TOM[tom].cor } : {}), ...(forte ? { bordaCima: PRETO, bordaCimaGrossa: true } : {}) } });
  const total = (v: number, f: string, tom?: Tom, forte = false): Celula => ({ v: reaisDe(v), f, e: { negrito: true, formato: MOEDA, alinhar: 'direita', ...(tom ? { cor: TOM[tom].cor } : {}), ...(forte ? { bordaCima: PRETO, bordaCimaGrossa: true } : {}) } });
  const vazio = (forte: boolean): Celula => (forte ? { e: { bordaCima: PRETO, bordaCimaGrossa: true } } : null);
  linhas.push([]);
  alturas[linhas.length - 1] = 8;
  const totais: [string, number, string, Tom | undefined, boolean][] = [
    ['Conferido', conferido, `SUMIFS(${V}${a}:${V}${b},${S}${a}:${S}${b},"Conferido")`, 'ok', false],
    ['A conferir', aConferir, `SUMIFS(${V}${a}:${V}${b},${S}${a}:${S}${b},"A conferir")`, 'info', false],
    ['Total', conferido + aConferir, `SUM(${V}${a}:${V}${b})`, undefined, true],
  ];
  for (const [t, v, f, tom, forte] of totais) {
    alturas[linhas.length] = 20;
    linhas.push(cols.map((_, i) => (i === iValor - 1 ? rotulo(t, tom, forte) : i === iValor ? total(v, f, tom, forte) : vazio(forte))));
  }
  return {
    nome: 'Pagamentos', larguras: cols.map(x => x.w), linhas, alturas, mesclas, semGrade: true, corDaAba: TOM.ok.cor, paisagem: true,
    congelar: { linhas: 4 }, filtro: `A4:${fim}${b}`, repetirNaImpressao: [4, 4], rodape: RODAPE,
  };
}

/* ================================================================ Mês a mês */
function abaMesAMes(c: Contexto): Aba {
  type Mes = { am: string; n: number; recebido: number; conferindo: number };
  const meses = new Map<string, Mes>();
  for (const p of c.vivos) {
    const am = (p.pago_em || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(am)) continue;
    const m = meses.get(am) ?? { am, n: 0, recebido: 0, conferindo: 0 };
    m.n++;
    if (p.conferido) m.recebido += valorDe(p); else m.conferindo += valorDe(p);
    meses.set(am, m);
  }
  /* do primeiro ao último mês, sem buraco: mês sem pagamento aparece zerado */
  const chaves = [...meses.keys()].sort();
  const lista: Mes[] = [];
  if (chaves.length) {
    let [a, m] = chaves[0].split('-').map(Number);
    const [af, mf] = chaves[chaves.length - 1].split('-').map(Number);
    while (a < af || (a === af && m <= mf)) {
      const am = `${a}-${dois(m)}`;
      lista.push(meses.get(am) ?? { am, n: 0, recebido: 0, conferindo: 0 });
      m++; if (m > 12) { m = 1; a++; }
    }
  }
  const cols = [
    { t: 'Mês', w: 22, a: 'esquerda' as const },
    { t: 'Pagamentos', w: 13, a: 'centro' as const },
    { t: 'Recebido', w: 15, a: 'direita' as const },
    { t: 'A conferir', w: 15, a: 'direita' as const },
    { t: 'Recebido acumulado', w: 20, a: 'direita' as const },
  ];
  const linhas: Celula[][] = [
    [{ v: 'Mês a mês', e: TITULO }],
    [{ v: `Pagamentos das inscrições ativas, pela data do pagamento · posição de ${c.posicao}`, e: SUBTITULO }],
    [],
    cols.map(x => ({ v: x.t, e: { ...CAB, alinhar: x.a, recuo: 1 } })),
  ];
  const alturas: Record<number, number> = { 0: 32, 1: 18, 2: 8, 3: 24 };
  const mesclas = ['A1:E1', 'A2:E2'];
  if (!lista.length) {
    linhas.push([{ v: 'Nenhum pagamento ainda.', e: { italico: true, cor: MUDO } }]);
    mesclas.push('A5:E5');
    alturas[4] = 24;
    return { nome: 'Mês a mês', larguras: cols.map(x => x.w), linhas, alturas, mesclas, semGrade: true, corDaAba: TOM.warn.cor, rodape: RODAPE };
  }
  let acumulado = 0;
  lista.forEach((m, i) => {
    acumulado += m.recebido;
    const e = linhaDe(i);
    const r = 5 + i;
    alturas[linhas.length] = 20;
    linhas.push([
      { v: nomeDoMes(m.am), e: { ...e, negrito: true } },
      { v: m.n, e: { ...e, formato: INTEIRO, alinhar: 'centro' } },
      { v: reaisDe(m.recebido), e: { ...e, formato: MOEDA, alinhar: 'direita', ...(m.recebido ? { cor: TOM.ok.cor, negrito: true } : {}) } },
      { v: reaisDe(m.conferindo), e: { ...e, formato: MOEDA, alinhar: 'direita', ...(m.conferindo ? { cor: TOM.info.cor, negrito: true } : {}) } },
      { v: reaisDe(acumulado), f: i === 0 ? `C${r}` : `E${r - 1}+C${r}`, e: { ...e, formato: MOEDA, alinhar: 'direita' } },
    ]);
  });
  const a = 5, b = 4 + lista.length;
  const forte: Estilo = { negrito: true, bordaCima: PRETO, bordaCimaGrossa: true };
  linhas.push([]);
  alturas[linhas.length - 1] = 8;
  alturas[linhas.length] = 22;
  linhas.push([
    { v: 'Total', e: { ...forte, recuo: 1, alinhar: 'esquerda' } },
    { v: lista.reduce((s, m) => s + m.n, 0), f: `SUM(B${a}:B${b})`, e: { ...forte, formato: INTEIRO, alinhar: 'centro' } },
    { v: reaisDe(c.t.recebido), f: `SUM(C${a}:C${b})`, e: { ...forte, formato: MOEDA, alinhar: 'direita' } },
    { v: reaisDe(c.t.aConferir), f: `SUM(D${a}:D${b})`, e: { ...forte, formato: MOEDA, alinhar: 'direita' } },
    { e: forte },
  ]);
  return {
    nome: 'Mês a mês', larguras: cols.map(x => x.w), linhas, alturas, mesclas, semGrade: true, corDaAba: TOM.warn.cor,
    congelar: { linhas: 4 }, rodape: RODAPE,
  };
}

/* ================================================================== a pasta */
/** O .xlsx do balanço, com os dados que a página tem. `d.agora` (a hora do
 *  banco) é a posição: as contas do carnê vencido usam ela, como a tela. */
export function planilhaDoBalanco(d: DadosDoBalanco, quando = new Date()): Uint8Array {
  const agora = Number.isNaN(new Date(d.agora).getTime()) ? quando : new Date(d.agora);
  const dados = { ...d, agora: agora.toISOString() };
  const linhas = linhasDoBalanco(dados);
  const t = totaisDoBalanco(linhas, d.pagamentos);
  const ativas = new Set(linhas.map(l => l.ficha.id));
  const canceladas = new Set(d.fichas.filter(f => f.cancelada_em).map(f => f.id));
  const vivos = d.pagamentos.filter(p => p.ficha_id && ativas.has(p.ficha_id));
  const desistencias = d.fichas
    .filter(f => f.cancelada_em)
    .map(f => {
      const meus = d.pagamentos.filter(p => p.ficha_id === f.id);
      let ultimo: string | null = null;
      for (const p of meus) if (p.pago_em && (!ultimo || p.pago_em > ultimo)) ultimo = p.pago_em.slice(0, 10);
      return {
        campista: f.campista, cancelada_em: f.cancelada_em as string, n: meus.length, ultimo,
        pagos: meus.filter(p => p.conferido).reduce((s, p) => s + valorDe(p), 0),
        conferindo: meus.filter(p => !p.conferido).reduce((s, p) => s + valorDe(p), 0),
      };
    })
    .filter(x => x.n > 0)
    .sort((a, b) => a.campista.localeCompare(b.campista, 'pt-BR', { sensitivity: 'base' }));
  const b = emBrasilia(agora);
  const posicao = `${dois(b.dia)}/${dois(b.mes)}/${b.ano} às ${dois(b.hora)}:${dois(b.minuto)}`;
  const c: Contexto = { linhas, t, vivos, desistencias, posicao, eu: (d.eu || '').trim() };
  return planilha([
    abaResumo(c),
    abaCampistas(c),
    abaPagamentos(c, d.pagamentos, ativas, canceladas),
    abaMesAMes(c),
  ], { titulo: RODAPE, autor: 'GUIA Servir', quando: agora });
}
