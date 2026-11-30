/* =============================================================================
   O EXTRATO DA STONE CONTRA OS AVISOS DO FOLLOW CAMP · 30/11/2026

   O Arthur: "vai marcando agendamento pra ir revendo os pagamentos e
   atualizando". O extrato que ele exporta da Stone (.xlsx, aba "Extrato") é
   lido aqui, no navegador do painel ou num teste em Node, e cruzado com os
   pagamentos. A regra é a da conferência feita à mão em 30/11:

     · só atualiza com 100% de certeza ("so atualize quando tiver 100% de
       certeza");
     · não confunde oferta com retiro: só entra o que tem o código FC27 do
       site, isto é, um aviso pela página pessoal (ou um comprovante, que é
       a administração quem lança);
     · Pix sem código em horário de culto fica de fora; aviso com código em
       horário de culto entra (o de 30/11 às 10h40 foi conferido assim);
     · nada da maquininha ("Transação") conta.

   O QUE SAI DAQUI (nada aqui escreve no banco)
     confirmar   aviso do site, Pix direto, ainda a conferir, com UMA linha do
                 extrato só dele: Pix recebido, mesmo valor, de alguém com o
                 nome da ficha (ou de quem a pessoa disse que pagou), entre 15
                 minutos antes e 10 depois do aviso, linha que nenhum outro
                 pagamento usa nem disputa. É o que o botão "Confirmar" lança.
     olhar       o que quase bate (nome diferente, duas linhas, linha
                 disputada, Pix longe da hora do aviso, link do cartão): vai
                 para o Arthur, nunca é lançado sozinho.
     semPar      aviso que o extrato não mostra (ou o extrato acaba antes).
     gerados     Pix gerado no link pessoal sem aviso (121) com uma linha de
                 mesmo valor depois da hora em que foi gerado, fora do culto:
                 candidato; só a administração lança.
     semCodigo   Pix sem código, fora do culto, de pelo menos a parcela mínima
                 do site, de alguém com o nome de uma ficha, a partir da véspera
                 da ficha: pode ser retiro ou oferta. Só entra com comprovante.

   O nome compara pedaços sem acento: dois pedaços em comum (primeiro nome e
   um sobrenome, ou dois sobrenomes) é "o mesmo nome"; só o primeiro nome
   não basta.
   ============================================================================= */
import { PARCELA_MIN } from './followcamp';

/* ================================================================ o .xlsx === */
export type Inflar = (dados: Uint8Array) => Promise<Uint8Array> | Uint8Array;

/** No navegador: o .xlsx da Stone vem compactado (deflate). */
export async function inflarNoNavegador(dados: Uint8Array): Promise<Uint8Array> {
  const fluxo = new Blob([dados as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

type Entrada = { metodo: number; tamanho: number; inicio: number };

/** As partes do zip pelo diretório central (o tamanho certo mesmo quando o
 *  cabeçalho local não traz). Lança NAO_E_XLSX se não for zip. */
function partesDoZip(b: Uint8Array): Map<string, Entrada> {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65_535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new Error('NAO_E_XLSX');
  const total = dv.getUint16(fim + 10, true);
  let o = dv.getUint32(fim + 16, true);
  const dec = new TextDecoder();
  const mapa = new Map<string, Entrada>();
  for (let k = 0; k < total; k++) {
    if (o + 46 > b.length || dv.getUint32(o, true) !== 0x02014b50) throw new Error('NAO_E_XLSX');
    const metodo = dv.getUint16(o + 10, true);
    const tamanho = dv.getUint32(o + 20, true);
    const nl = dv.getUint16(o + 28, true), el = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true);
    const local = dv.getUint32(o + 42, true);
    if (local + 30 > b.length || dv.getUint32(local, true) !== 0x04034b50) throw new Error('NAO_E_XLSX');
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    if (inicio + tamanho > b.length) throw new Error('NAO_E_XLSX');
    mapa.set(dec.decode(b.subarray(o + 46, o + 46 + nl)), { metodo, tamanho, inicio });
    o += 46 + nl + el + cl;
  }
  return mapa;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function desfazXml(s: string): string {
  return s.replace(/&(#[xX][0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
    if (e[0] !== '#') return ENTIDADES[e];
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}

function textosCompartilhados(xml: string): string[] {
  const out: string[] = [];
  for (const si of xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) {
    const corpo = (si[1] ?? '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
    let t = '';
    for (const m of corpo.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) t += desfazXml(m[1] ?? '');
    out.push(t);
  }
  return out;
}

const indiceDaColuna = (letras: string) => [...letras].reduce((n, ch) => n * 26 + (ch.charCodeAt(0) - 64), 0) - 1;

function linhasDaAba(xml: string, sst: readonly string[]): string[][] {
  const linhas: string[][] = [];
  for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const linha: string[] = [];
    let proxima = 0;
    for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const atr = c[1], dentro = c[2] ?? '';
      const col = /\br="([A-Z]+)\d+"/.exec(atr);
      const i = col ? indiceDaColuna(col[1]) : proxima;
      const tipo = /\bt="(\w+)"/.exec(atr)?.[1];
      let v = '';
      if (tipo === 'inlineStr') {
        for (const m of dentro.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) v += desfazXml(m[1] ?? '');
      } else {
        const bruto = desfazXml(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(dentro)?.[1] ?? '');
        v = tipo === 's' ? (sst[Number(bruto)] ?? '') : bruto;
      }
      while (linha.length < i) linha.push('');
      linha[i] = v;
      proxima = i + 1;
    }
    linhas.push(linha);
  }
  return linhas;
}

/** A primeira aba de um .xlsx, como texto: uma lista por linha. */
export async function lerXlsx(bytes: Uint8Array, inflar: Inflar): Promise<string[][]> {
  const z = partesDoZip(bytes);
  const parte = async (nome: string): Promise<string | null> => {
    const e = z.get(nome);
    if (!e) return null;
    const dados = bytes.subarray(e.inicio, e.inicio + e.tamanho);
    if (e.metodo === 0) return new TextDecoder().decode(dados);
    if (e.metodo === 8) return new TextDecoder().decode(await inflar(dados));
    throw new Error('NAO_E_XLSX');
  };
  let alvo = 'xl/worksheets/sheet1.xml';
  const [wb, rels] = await Promise.all([parte('xl/workbook.xml'), parte('xl/_rels/workbook.xml.rels')]);
  const id = wb ? /<sheet\b[^>]*?\br:id="([^"]+)"/.exec(wb)?.[1] : undefined;
  if (id && rels) {
    for (const m of rels.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
      if (/\bId="([^"]+)"/.exec(m[1])?.[1] !== id) continue;
      const t = /\bTarget="([^"]+)"/.exec(m[1])?.[1];
      if (t) alvo = t.startsWith('/') ? t.slice(1) : `xl/${t.replace(/^\.\//, '')}`;
      break;
    }
  }
  const aba = await parte(alvo);
  if (aba == null) throw new Error('NAO_E_XLSX');
  const sst = await parte('xl/sharedStrings.xml');
  return linhasDaAba(aba, sst ? textosCompartilhados(sst) : []);
}

/* ================================================== o extrato da Stone === */
export type LinhaDoExtrato = {
  /** 'AAAA-MM-DDTHH:MM', na hora de Brasília, como o extrato mostra */
  quando: string;
  /** o mesmo instante, em milissegundos UTC */
  t: number;
  credito: boolean;
  /** 'Pix', 'Transação' (maquininha), 'Transferência entre contas Stone'... */
  tipo: string;
  situacao: string;
  /** centavos, sempre positivo (o sinal está em `credito`) */
  valor: number;
  pagador: string;
  banco: string;
  /** "Saldo depois": tira a linha repetida quando dois extratos se cruzam */
  saldo: string;
};

const semAcento = (s: string) => (s || '').normalize('NFD').replace(/\p{M}/gu, '');
const chave = (s: string) => semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();
const dois = (n: number) => String(n).padStart(2, '0');

/** "50,00", "-8.755,00", "R$ 1.234,56" (ou um número da célula) → centavos. */
export function centavosDaStone(s: string): number | null {
  const t = (s || '').replace(/R\$/g, '').replace(/[\s ]/g, '');
  if (/^-?\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(t) || /^-?\d+(,\d{1,2})?$/.test(t)) return Math.round(Number(t.replace(/\./g, '').replace(',', '.')) * 100);
  if (/^-?\d+\.\d+$/.test(t)) return Math.round(Number(t) * 100);
  return null;
}

/** "30/11/2026 14:22" (ou o número de data do Excel) → hora de Brasília.
 *  Brasília é UTC-3 o ano todo desde 2019. */
export function quandoDaStone(s: string): { quando: string; t: number } | null {
  const txt = (s || '').trim();
  let a: number, m: number, d: number, h: number, mi: number;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T]+(\d{1,2}):(\d{2})/.exec(txt);
  if (br) {
    [d, m, a, h, mi] = [br[1], br[2], br[3], br[4], br[5]].map(Number);
  } else if (/^\d{5}(\.\d+)?$/.test(txt)) {
    const ms = Math.round((Number(txt) - 25_569) * 86_400_000 / 60_000) * 60_000;
    const x = new Date(ms);
    [a, m, d, h, mi] = [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), x.getUTCHours(), x.getUTCMinutes()];
  } else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  return { quando: `${a}-${dois(m)}-${dois(d)}T${dois(h)}:${dois(mi)}`, t: Date.UTC(a, m - 1, d, h + 3, mi) };
}

/** As linhas do extrato, se a planilha for o extrato da Stone (o cabeçalho
 *  com Movimentação, Tipo, Valor, Data e Origem); senão, null. */
export function linhasDaStone(rows: readonly (readonly string[])[]): LinhaDoExtrato[] | null {
  for (let h = 0; h < Math.min(rows.length, 15); h++) {
    const cab = rows[h].map(c => chave(c || ''));
    const i = {
      mov: cab.indexOf('movimentacao'), tipo: cab.indexOf('tipo'), valor: cab.indexOf('valor'), data: cab.indexOf('data'),
      situacao: cab.indexOf('situacao'), pagador: cab.indexOf('origem'), banco: cab.indexOf('origem instituicao'), saldo: cab.indexOf('saldo depois'),
    };
    if (i.mov < 0 || i.tipo < 0 || i.valor < 0 || i.data < 0 || i.pagador < 0) continue;
    const pega = (r: readonly string[], k: number) => (k >= 0 ? String(r[k] ?? '').trim() : '');
    const out: LinhaDoExtrato[] = [];
    for (const r of rows.slice(h + 1)) {
      const q = quandoDaStone(pega(r, i.data));
      const v = centavosDaStone(pega(r, i.valor));
      if (!q || v == null) continue;
      out.push({
        quando: q.quando, t: q.t, credito: chave(pega(r, i.mov)) === 'credito', tipo: pega(r, i.tipo), situacao: pega(r, i.situacao),
        valor: Math.abs(v), pagador: pega(r, i.pagador), banco: pega(r, i.banco), saldo: pega(r, i.saldo),
      });
    }
    return out;
  }
  return null;
}

/** Vários extratos (de períodos que se cruzam) viram um, sem linha repetida. */
export function juntarExtratos(listas: readonly (readonly LinhaDoExtrato[])[]): LinhaDoExtrato[] {
  const vistas = new Set<string>();
  const out: LinhaDoExtrato[] = [];
  for (const l of listas.flat()) {
    const k = `${l.quando}|${l.credito}|${l.valor}|${chave(l.pagador)}|${l.saldo}|${l.tipo}`;
    if (vistas.has(k)) continue;
    vistas.add(k);
    out.push(l);
  }
  return out.sort((a, b) => a.t - b.t);
}

/* ====================================================== as regras === */
/** Pix recebido: crédito, tipo Pix, não a maquininha. */
export const ePixRecebido = (l: LinhaDoExtrato) => l.credito && chave(l.tipo) === 'pix' && (!l.situacao || chave(l.situacao) === 'recebido');

/** Domingo das 9h às 13h45 e sábado das 18h30 às 22h30 (hora de Brasília):
 *  a regra do Arthur de 30/11 ("O que foi horario de culto deixa de fora"). */
export function noCulto(quando: string): boolean {
  const [a, m, d] = quando.slice(0, 10).split('-').map(Number);
  const h = Number(quando.slice(11, 13)) + Number(quando.slice(14, 16)) / 60;
  const dia = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return (dia === 0 && h >= 9 && h <= 13.75) || (dia === 6 && h >= 18.5 && h <= 22.5);
}

const PEQUENAS = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'filho', 'filha', 'junior', 'jr', 'neto', 'neta']);
export const pedacosDoNome = (nome: string | null | undefined) =>
  (semAcento(nome || '').toLowerCase().match(/[a-z]+/g) ?? []).filter(t => t.length > 1 && !PEQUENAS.has(t));

/** 3: primeiro nome e mais um em comum · 2: dois pedaços em comum ·
 *  1: só o primeiro nome · 0: nada. "O mesmo nome" é 2 ou mais. */
export function notaDoNome(pagador: string, nome: string | null | undefined): number {
  const a = pedacosDoNome(pagador), b = pedacosDoNome(nome);
  if (!a.length || !b.length) return 0;
  const comum = new Set(a.filter(x => b.includes(x)));
  if (a[0] === b[0] && comum.size >= 2) return 3;
  if (comum.size >= 2) return 2;
  return a[0] === b[0] ? 1 : 0;
}

/** O nome do banco como as pessoas falam. */
export function bancoCurto(banco: string): string {
  const b = chave(banco);
  const conhecidos: [RegExp, string][] = [
    [/nu pagamentos|nubank/, 'Nubank'], [/itau/, 'Itaú'], [/\binter\b/, 'Inter'], [/mercado ?pago|mercadopago/, 'Mercado Pago'],
    [/santander/, 'Santander'], [/bradesco/, 'Bradesco'], [/btg/, 'BTG Pactual'], [/caixa/, 'Caixa'], [/banco do brasil/, 'Banco do Brasil'],
    [/picpay/, 'PicPay'], [/\bc6\b/, 'C6'], [/pagseguro|pagbank/, 'PagBank'], [/sicoob/, 'Sicoob'], [/sicredi/, 'Sicredi'], [/neon/, 'Neon'],
    [/next/, 'Next'], [/original/, 'Original'], [/safra/, 'Safra'], [/stone/, 'Stone'], [/will/, 'Will Bank'],
  ];
  for (const [re, nome] of conhecidos) if (re.test(b)) return nome;
  return banco.trim().slice(0, 30);
}

const PEQUENAS_NO_NOME = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
const nomeBonito = (s: string) => s.trim().toLocaleLowerCase('pt-BR').split(/\s+/)
  .map((p, i) => (i > 0 && PEQUENAS_NO_NOME.has(p) ? p : p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1))).join(' ');
const reaisTexto = (c: number) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const diaHora = (quando: string) => `${quando.slice(8, 10)}/${quando.slice(5, 7)} ${quando.slice(11, 16)}`;

/** A linha do extrato como a observação do pagamento guarda (e como a
 *  próxima conferência reconhece que ela já foi usada). */
export const textoDaLinha = (l: LinhaDoExtrato) =>
  `Pix de R$ ${reaisTexto(l.valor)} em ${diaHora(l.quando)}, de ${nomeBonito(l.pagador) || 'quem pagou'} (${bancoCurto(l.banco) || 'banco não informado'})`;

/* =========================================================== a conferência === */
export type FichaDaConferencia = {
  id: string; campista: string; responsavel_nome?: string | null; emergencia_nome?: string | null;
  cancelada_em?: string | null; recebida_em?: string | null;
};
export type PagamentoDaConferencia = {
  id: string; ficha_id: string | null; campista: string; quem_pagou?: string | null; valor: number | string; forma: string;
  codigo?: string | null; conferido: boolean; origem?: string | null; criado_em: string; pago_em: string; observacao?: string | null;
};
export type GeradoDaConferencia = {
  codigo: string; ficha_id: string; campista: string; valor: number | string; meio: string;
  criado_em: string; cancelado_em: string | null; pagamento_id: string | null;
};
/** Uma linha candidata: a nota do nome, a distância em minutos e o texto para a tela. */
export type Candidata = LinhaDoExtrato & { nota: number; minutos: number; texto: string };
export type Conferencia = {
  extrato: { de: string | null; ate: string | null; linhas: number; pix: number };
  confirmar: { pagamento: PagamentoDaConferencia; linha: LinhaDoExtrato; minutos: number; texto: string; observacao: string }[];
  olhar: { pagamento: PagamentoDaConferencia; motivo: string; linhas: Candidata[] }[];
  semPar: { pagamento: PagamentoDaConferencia; motivo: string }[];
  gerados: { gerado: GeradoDaConferencia; linhas: Candidata[] }[];
  semCodigo: { ficha: FichaDaConferencia; linha: LinhaDoExtrato; nota: number; texto: string }[];
};

/** A janela do aviso: a linha do extrato entre 15 min antes e 10 min depois
 *  do "Paguei" (em 30/11 os 14 avisos conferidos à mão ficaram a 0 a 3 min). */
export const JANELA_ANTES = 15;
export const JANELA_DEPOIS = 10;
const MINUTO = 60_000;
const centavosDe = (v: number | string) => Math.round(Number(v) * 100);
const instante = (iso: string) => new Date(iso).getTime();
const ehCodigo = (c: string | null | undefined) => !!c && /^FC27[A-HJ-NP-Z2-9]{8}$/.test(c);
const chaveDaLinha = (l: LinhaDoExtrato) => `${l.quando}|${l.valor}|${l.saldo}|${l.pagador}`;

/** As linhas que um pagamento já conferido usou: a que a observação cita
 *  ("R$ 50,00 em 30/11 14:22") e, sem citação, a que bate pela janela. */
function linhasUsadas(pix: readonly LinhaDoExtrato[], conferidos: readonly PagamentoDaConferencia[], nomesDe: (p: PagamentoDaConferencia) => string[]): Set<LinhaDoExtrato> {
  const usadas = new Set<LinhaDoExtrato>();
  for (const p of conferidos) {
    const v = centavosDe(p.valor);
    const cita = /R\$\s*([\d.]+,\d{2})\s+em\s+(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})/.exec(p.observacao || '');
    if (cita && centavosDaStone(cita[1]) === v) {
      const anos = [Number((p.pago_em || p.criado_em).slice(0, 4))];
      anos.push(anos[0] - 1, anos[0] + 1);
      const alvo = anos.map(a => `${a}-${cita[3]}-${cita[2]}T${cita[4]}:${cita[5]}`);
      const l = pix.find(x => !usadas.has(x) && x.valor === v && alvo.includes(x.quando));
      if (l) { usadas.add(l); continue; }
    }
    if (chave(p.forma) !== 'pix_direto') continue;
    const t = instante(p.criado_em);
    const nomes = nomesDe(p);
    const l = pix
      .filter(x => !usadas.has(x) && x.valor === v && (t - x.t) / MINUTO <= JANELA_ANTES && (x.t - t) / MINUTO <= JANELA_DEPOIS
        && Math.max(0, ...nomes.map(n => notaDoNome(x.pagador, n))) >= 2)
      .sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
    if (l) usadas.add(l);
  }
  return usadas;
}

export function conferir(
  extrato: readonly LinhaDoExtrato[],
  fichas: readonly FichaDaConferencia[],
  pagamentos: readonly PagamentoDaConferencia[],
  gerados: readonly GeradoDaConferencia[] = [],
  hoje: Date = new Date(),
): Conferencia {
  const pix = extrato.filter(ePixRecebido).sort((a, b) => a.t - b.t);
  const porId = new Map(fichas.map(f => [f.id, f]));
  const nomesDaFicha = (id: string | null) => {
    const f = id ? porId.get(id) : undefined;
    return f ? [f.campista, f.responsavel_nome ?? '', f.emergencia_nome ?? ''].filter(Boolean) : [];
  };
  const nomesDe = (p: PagamentoDaConferencia) => [...nomesDaFicha(p.ficha_id), p.campista, p.quem_pagou ?? ''].filter(Boolean);
  const nota = (l: LinhaDoExtrato, nomes: readonly string[]) => Math.max(0, ...nomes.map(n => notaDoNome(l.pagador, n)));

  const usadas = linhasUsadas(pix, pagamentos.filter(p => p.conferido), nomesDe);
  const livres = pix.filter(l => !usadas.has(l));
  const de = extrato.length ? extrato.reduce((m, l) => (l.t < m.t ? l : m)).quando : null;
  const ate = extrato.length ? extrato.reduce((m, l) => (l.t > m.t ? l : m)).quando : null;
  const tAte = extrato.length ? Math.max(...extrato.map(l => l.t)) : 0;
  const tDe = extrato.length ? Math.min(...extrato.map(l => l.t)) : 0;
  const r: Conferencia = { extrato: { de, ate, linhas: extrato.length, pix: pix.length }, confirmar: [], olhar: [], semPar: [], gerados: [], semCodigo: [] };

  /* 1 · os avisos a conferir */
  const avisos = pagamentos.filter(p => !p.conferido).sort((a, b) => a.criado_em.localeCompare(b.criado_em));
  type Busca = { p: PagamentoDaConferencia; fortes: Candidata[]; perto: Candidata[]; longe: Candidata[] };
  const buscas: Busca[] = [];
  for (const p of avisos) {
    if (!ehCodigo(p.codigo) || chave(p.origem || '') !== 'site') { r.olhar.push({ pagamento: p, motivo: 'sem o código do site: confira à mão', linhas: [] }); continue; }
    if (chave(p.forma) !== 'pix_direto') { r.olhar.push({ pagamento: p, motivo: 'pagamento pelo link: confira nas vendas do link da Stone', linhas: [] }); continue; }
    const t = instante(p.criado_em), v = centavosDe(p.valor), nomes = nomesDe(p);
    const com = (l: LinhaDoExtrato): Candidata => ({ ...l, nota: nota(l, nomes), minutos: Math.round((t - l.t) / MINUTO), texto: textoDaLinha(l) });
    const mesmoValor = livres.filter(l => l.valor === v).map(com);
    const naJanela = (c: Candidata) => c.minutos <= JANELA_ANTES && -c.minutos <= JANELA_DEPOIS;
    buscas.push({
      p,
      fortes: mesmoValor.filter(c => naJanela(c) && c.nota >= 2),
      perto: mesmoValor.filter(c => naJanela(c) && c.nota < 2),
      longe: mesmoValor.filter(c => !naJanela(c) && c.nota >= 2 && Math.abs(c.minutos) <= 48 * 60),
    });
  }
  /* uma linha forte para dois avisos não confirma nenhum dos dois; e a linha
     forte de um aviso não aparece como "quase" de outro */
  const disputa = new Map<string, number>();
  for (const b of buscas) for (const c of b.fortes) disputa.set(chaveDaLinha(c), (disputa.get(chaveDaLinha(c)) ?? 0) + 1);
  for (const b of buscas) {
    const minhas = new Set(b.fortes.map(chaveDaLinha));
    const deOutro = (c: Candidata) => disputa.has(chaveDaLinha(c)) && !minhas.has(chaveDaLinha(c));
    b.perto = b.perto.filter(c => !deOutro(c));
    b.longe = b.longe.filter(c => !deOutro(c));
  }
  const hojeTxt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }).format(hoje);
  for (const b of buscas) {
    const { p } = b;
    if (b.fortes.length === 1 && disputa.get(chaveDaLinha(b.fortes[0])) === 1) {
      const l = b.fortes[0];
      const base = { quando: l.quando, t: l.t, credito: l.credito, tipo: l.tipo, situacao: l.situacao, valor: l.valor, pagador: l.pagador, banco: l.banco, saldo: l.saldo };
      const observacao = `Conferido no extrato da Stone: ${textoDaLinha(base)}. Conferência automática de ${hojeTxt}.`.slice(0, 300);
      r.confirmar.push({ pagamento: p, linha: base, minutos: l.minutos, texto: l.texto, observacao });
    } else if (b.fortes.length > 1) {
      r.olhar.push({ pagamento: p, motivo: `${b.fortes.length} Pix do mesmo valor e do mesmo nome perto do aviso`, linhas: b.fortes });
    } else if (b.fortes.length === 1) {
      r.olhar.push({ pagamento: p, motivo: 'a mesma linha do extrato serve para outro aviso', linhas: b.fortes });
    } else if (b.perto.length) {
      r.olhar.push({ pagamento: p, motivo: 'Pix do mesmo valor na hora do aviso, mas o nome de quem pagou não é o da ficha', linhas: b.perto });
    } else if (b.longe.length) {
      r.olhar.push({ pagamento: p, motivo: 'Pix do mesmo valor e do mesmo nome, mas longe da hora do aviso', linhas: b.longe });
    } else {
      const t = instante(p.criado_em);
      const motivo = !extrato.length ? 'extrato vazio'
        : t - JANELA_ANTES * MINUTO > tAte ? `o extrato vai só até ${diaHora(ate as string)}: exporte de novo`
          : t + JANELA_DEPOIS * MINUTO < tDe ? `o extrato começa em ${diaHora(de as string)}, depois do aviso`
            : 'nenhum Pix desse valor perto do aviso';
      r.semPar.push({ pagamento: p, motivo });
    }
  }

  /* 2 · o Pix gerado sem aviso (121): candidato, nunca confirmado aqui */
  const tomadas = new Set([...r.confirmar.map(c => chaveDaLinha(c.linha)), ...buscas.flatMap(b => b.fortes.map(chaveDaLinha))]);
  for (const g of gerados) {
    if (g.pagamento_id || g.cancelado_em || g.meio !== 'pixdireto') continue;
    const t = instante(g.criado_em), v = centavosDe(g.valor), nomes = nomesDaFicha(g.ficha_id).concat(g.campista);
    const linhas = livres
      .filter(l => l.valor === v && !tomadas.has(chaveDaLinha(l)) && !noCulto(l.quando) && l.t >= t - 2 * MINUTO && l.t <= t + 48 * 60 * MINUTO)
      .map(l => ({ ...l, nota: nota(l, nomes), minutos: Math.round((l.t - t) / MINUTO), texto: textoDaLinha(l) }))
      .sort((a, b) => b.nota - a.nota || a.minutos - b.minutos);
    if (linhas.length) r.gerados.push({ gerado: g, linhas });
  }

  /* 3 · Pix sem código de gente das fichas, fora do culto: só com comprovante */
  const ativas = fichas.filter(f => !f.cancelada_em);
  const jaListadas = new Set([...tomadas, ...r.olhar.flatMap(x => x.linhas.map(chaveDaLinha)), ...r.gerados.flatMap(x => x.linhas.map(chaveDaLinha))]);
  for (const l of livres) {
    if (l.valor < PARCELA_MIN * 100 || noCulto(l.quando) || jaListadas.has(chaveDaLinha(l))) continue;
    let melhor: { f: FichaDaConferencia; n: number } | null = null;
    for (const f of ativas) {
      if (f.recebida_em && l.t < instante(f.recebida_em) - 24 * 60 * MINUTO) continue;
      const n = nota(l, nomesDaFicha(f.id));
      if (n >= 2 && (!melhor || n > melhor.n)) melhor = { f, n };
    }
    if (melhor) r.semCodigo.push({ ficha: melhor.f, linha: l, nota: melhor.n, texto: textoDaLinha(l) });
  }
  return r;
}
