/* =============================================================================
   O BALANÇO DO FOLLOW CAMP PARA OS LÍDERES · 30/11/2026 (migração 120)

   O Arthur: "separar o sistema financeiro do follow para saber todos os
   pagantes" e "dar acesso para os lideres desse balanço".

   A página /followcamp/balanco recebe do banco (fc27_balanco) SÓ o que o
   balanço precisa, e as contas saem daqui, com a mesma regra do painel e da
   página pessoal (lib/followcamp-carne.ts):
     · "recebido" é só o que a organização CONFERIU no extrato;
     · "a conferir" é o que a pessoa avisou que pagou e ninguém achou ainda;
     · "falta" é o que nem foi pago nem avisado.
   Recebido + a conferir + falta = o total das inscrições. A exceção é a
   inscrição com o valor a confirmar: o que ela pagou entra no recebido (é
   dinheiro que entrou), mas ela não tem total nem falta.

   Desistência e pagamento sem ficha ficam fora da conta das inscrições
   vivas (como no painel), mas aparecem na lista de pagamentos e numa linha
   à parte: dinheiro que entrou não some do balanço.
   ============================================================================= */
import { contaDaFicha, centavos, type Conta } from './followcamp-carne';
import { ROTULO_FORMA } from './followcamp-painel';

export type FichaDoBalanco = {
  id: string;
  campista: string;
  /** a ficha diz irmão inscrito (o desconto); o nome do irmão não vem */
  irmao: boolean;
  valor: number | string | null;
  pagamento: string | null;
  parcelas: number | null;
  recebida_em: string;
  cancelada_em: string | null;
};

export type PagamentoDoBalanco = {
  id: string;
  ficha_id: string | null;
  campista: string;
  valor: number | string;
  forma: string;
  conferido: boolean;
  /** 'AAAA-MM-DD' */
  pago_em: string;
  criado_em: string;
};

export type DadosDoBalanco = { eu: string; agora: string; fichas: FichaDoBalanco[]; pagamentos: PagamentoDoBalanco[] };

/** Tudo o que o banco manda, e nada mais: é o contrato da 120, conferido
 *  dos dois lados (a conferência da migração e o teste deste arquivo). */
export const CHAVES_DA_FICHA = ['id', 'campista', 'irmao', 'valor', 'pagamento', 'parcelas', 'recebida_em', 'cancelada_em'] as const;
export const CHAVES_DO_PAGAMENTO = ['id', 'ficha_id', 'campista', 'valor', 'forma', 'conferido', 'pago_em', 'criado_em'] as const;

export type Estado = 'pago' | 'pagando' | 'nada' | 'vencido' | 'sem_valor';
export const ROTULO_ESTADO: Record<Estado, string> = {
  pago: 'Pago', pagando: 'Pagando', nada: 'Não pagou', vencido: 'Carnê vencido', sem_valor: 'Valor a confirmar',
};

/* os mesmos nomes do painel: o líder e a administração falam das formas de
   pagamento com as mesmas palavras */
export const ROTULO_FORMA_NO_BALANCO: Record<string, string> = ROTULO_FORMA;

export type LinhaDoBalanco = {
  ficha: FichaDoBalanco;
  conta: Conta;
  estado: Estado;
  /** 'AAAA-MM-DD' do pagamento mais recente (conferido ou não), ou null */
  ultimo: string | null;
  pagamentos: PagamentoDoBalanco[];
};

export function estadoDe(c: Conta): Estado {
  if (c.total == null) return 'sem_valor';
  if (c.quitado) return 'pago';
  if (c.vencido) return 'vencido';
  if (c.pago + c.conferindo > 0) return 'pagando';
  return 'nada';
}

const porNome = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });

/** As inscrições vivas, em ordem de nome, cada uma com a conta dela. */
export function linhasDoBalanco(d: Pick<DadosDoBalanco, 'agora' | 'fichas' | 'pagamentos'>): LinhaDoBalanco[] {
  const agora = new Date(d.agora);
  return d.fichas
    .filter(f => !f.cancelada_em)
    .map(f => {
      const meus = d.pagamentos.filter(p => p.ficha_id === f.id);
      const conta = contaDaFicha({ valor: f.valor, pagamento: f.pagamento, parcelas: f.parcelas }, meus, agora);
      let ultimo: string | null = null;
      for (const p of meus) if (p.pago_em && (!ultimo || p.pago_em > ultimo)) ultimo = p.pago_em;
      return { ficha: f, conta, estado: estadoDe(conta), ultimo: ultimo ? ultimo.slice(0, 10) : null, pagamentos: meus };
    })
    .sort((a, b) => porNome(a.ficha.campista, b.ficha.campista));
}

export type Totais = {
  inscritos: number;
  /** inscrições com algum pagamento, conferido ou avisado */
  pagantes: number;
  pagos: number;
  semPagamento: number;
  vencidos: number;
  semValor: number;
  noCarne: number;
  /** centavos, só das inscrições vivas com valor */
  total: number;
  recebido: number;
  aConferir: number;
  falta: number;
  /** dinheiro que não é de inscrição viva: desistência ou pagamento sem ficha */
  fora: { quantos: number; recebido: number; aConferir: number };
};

export function totaisDoBalanco(linhas: readonly LinhaDoBalanco[], pagamentos: readonly PagamentoDoBalanco[]): Totais {
  const vivas = new Set(linhas.map(l => l.ficha.id));
  const t: Totais = {
    inscritos: linhas.length, pagantes: 0, pagos: 0, semPagamento: 0, vencidos: 0, semValor: 0, noCarne: 0,
    total: 0, recebido: 0, aConferir: 0, falta: 0, fora: { quantos: 0, recebido: 0, aConferir: 0 },
  };
  for (const l of linhas) {
    const c = l.conta;
    if (c.pago + c.conferindo > 0) t.pagantes++; else t.semPagamento++;
    if (l.estado === 'pago') t.pagos++;
    if (l.estado === 'vencido') t.vencidos++;
    if (l.estado === 'sem_valor') t.semValor++;
    if (c.carne) t.noCarne++;
    t.recebido += c.pago;
    t.aConferir += c.conferindo;
    if (c.total != null) { t.total += c.total; t.falta += c.falta ?? 0; }
  }
  for (const p of pagamentos) {
    if (p.ficha_id && vivas.has(p.ficha_id)) continue;
    t.fora.quantos++;
    if (p.conferido) t.fora.recebido += centavos(Number(p.valor)); else t.fora.aConferir += centavos(Number(p.valor));
  }
  return t;
}

/** Os filtros da lista: o que o líder procura. "Pagos", "Pagando" e "Não
 *  pagou" repartem a lista inteira (cada inscrição cai em um só); "Carnê
 *  vencido" é um recorte à parte. */
export type Filtro = 'todos' | 'pagando' | 'pagos' | 'nada' | 'vencidos';
export function noFiltro(l: LinhaDoBalanco, f: Filtro): boolean {
  const pagouAlgo = l.conta.pago + l.conta.conferindo > 0;
  if (f === 'todos') return true;
  if (f === 'pagos') return l.estado === 'pago';
  if (f === 'pagando') return l.estado !== 'pago' && pagouAlgo;
  if (f === 'vencidos') return l.estado === 'vencido';
  return !pagouAlgo;
}

/** Busca pelo nome, sem acento e sem diferença de maiúscula. */
export const chaveDeBusca = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();
