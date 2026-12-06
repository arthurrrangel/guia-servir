// Os links que o painel edita (migração 124), juntos com os do código (lib/links/padrao.ts).
// Sem rede e sem Next: o servidor (a página) e o navegador (o painel) usam o mesmo arquivo, e o
// teste roda em Node puro (scripts/links/itens.test.ts).
//
// COMO O BANCO E O CÓDIGO SE JUNTAM
//   · Link do código com linha no banco: a linha só guarda o que MUDOU (o painel manda a
//     diferença). O resto continua vindo do código: se o horário do culto mudar em lib/igreja.ts,
//     o link editado acompanha. `null` num campo opcional = apagar aquele campo.
//   · Linha com id novo: um link (ou evento) criado no painel. Só entra se estiver completo.
//   · `apagado`: o link do código some (ocultar); o criado no painel some também.
//   · `ordem`: a posição dentro do grupo, quando alguém reordenou no painel.
//
// O BANCO NÃO É CONFIÁVEL AQUI: cada campo é conferido de novo na leitura. Campo torto é
// ignorado (e, no painel, vira aviso); link incompleto não aparece. A página nunca quebra por
// causa de uma linha do banco.
import type { Grupo, Icone, Item, Janela, Tema } from './tipos';

export const GRUPOS: { id: Grupo; nome: string }[] = [
  { id: 'eventos', nome: 'Próximos eventos' },
  { id: 'comece', nome: 'Comece por aqui' },
  { id: 'acompanhe', nome: 'Acompanhe' },
  { id: 'participe', nome: 'Participe' },
  { id: 'contribua', nome: 'Contribua' },
];
export const ICONES: { id: Icone; nome: string }[] = [
  { id: 'link', nome: 'Link' },
  { id: 'evento', nome: 'Evento' },
  { id: 'culto', nome: 'Culto' },
  { id: 'mapa', nome: 'Mapa' },
  { id: 'porta', nome: 'Porta' },
  { id: 'igreja', nome: 'Igreja' },
  { id: 'tv', nome: 'TV' },
  { id: 'follow', nome: 'Follow' },
  { id: 'foto', nome: 'Fotos' },
  { id: 'casa', nome: 'Casa' },
  { id: 'maos', nome: 'Mãos' },
  { id: 'escala', nome: 'Escala' },
  { id: 'oracao', nome: 'Oração' },
  { id: 'oferta', nome: 'Oferta' },
  { id: 'whatsapp', nome: 'WhatsApp' },
];
export const TEMAS: { id: Tema; nome: string }[] = [
  { id: 'casa', nome: 'A da casa' },
  { id: 'virada-2027', nome: 'Virada 2027' },
];

export const ID_LINK = /^[a-z0-9-]{1,48}$/;
export const LIMITES = { titulo: 60, apoio: 80, endereco: 500, local: 120, rotulo: 40 } as const;

export type LinhaDoBanco = {
  id: string;
  dados: unknown;
  ordem: number | null;
  apagado: boolean;
  atualizado_em?: string | null;
  atualizado_por?: string | null;
};

type Evento = NonNullable<Item['evento']>;
/** o que uma linha pode mudar; `null` = apagar o campo (só nos opcionais) */
export type Campos = {
  titulo?: string;
  apoio?: string | null;
  href?: string;
  grupo?: Grupo;
  tipo?: Item['tipo'];
  icone?: Icone | null;
  imagem?: string | null;
  prioridade?: number;
  ativo?: boolean;
  publicarEm?: string | null;
  expirarEm?: string | null;
  fixado?: boolean;
  tema?: Tema | null;
  evento?: Partial<{ [K in keyof Evento]: Evento[K] | null }> | null;
  janela?: Janela | null;
  janelaDestaque?: Janela | null;
};

const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function texto(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.replace(/\s+/g, ' ').trim();
  return s.length >= 1 && s.length <= max ? s : undefined;
}

/** Endereço que um link pode ter: caminho da casa ("/virada") ou https. Nada de javascript:,
 *  data:, http:, nem "//outro-site" (que o navegador lê como https do outro site). */
export function enderecoValido(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  if (!s || s.length > LIMITES.endereco || /\s/.test(s)) return undefined;
  if (s.startsWith('/')) return s.startsWith('//') || s.startsWith('/\\') ? undefined : s;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function instanteValido(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 40) return undefined;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
}

const hora = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined);

export function janelaValida(v: unknown): Janela | undefined {
  if (!ehObjeto(v)) return undefined;
  const dias = Array.isArray(v.dias)
    ? [...new Set(v.dias.filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))].sort((a, b) => a - b)
    : [];
  const de = hora(v.de);
  const ate = hora(v.ate);
  if (!dias.length && !de && !ate) return undefined;
  return { ...(dias.length ? { dias } : {}), ...(de ? { de } : {}), ...(ate ? { ate } : {}) };
}

const umDe = <T extends string>(v: unknown, lista: { id: T }[]): T | undefined =>
  typeof v === 'string' && lista.some((x) => x.id === v) ? (v as T) : undefined;

/** Lê o que uma linha do banco diz. Campo que não passa vira aviso e fica de fora. */
export function lerDados(dados: unknown): { campos: Campos; avisos: string[] } {
  const campos: Campos = {};
  const avisos: string[] = [];
  if (!ehObjeto(dados)) return { campos, avisos: dados == null ? [] : ['dados que não são um objeto'] };
  const d = dados;
  const pega = <K extends keyof Campos>(k: K, ler: (v: unknown) => Campos[K] | undefined, opcional: boolean) => {
    if (!(k in d)) return;
    const v = d[k];
    if (v === null) {
      if (opcional) campos[k] = null as Campos[K];
      else avisos.push(`${k} não pode ficar vazio`);
      return;
    }
    const lido = ler(v);
    if (lido === undefined) avisos.push(`${k} inválido`);
    else campos[k] = lido;
  };
  pega('titulo', (v) => texto(v, LIMITES.titulo), false);
  pega('apoio', (v) => texto(v, LIMITES.apoio), true);
  pega('href', enderecoValido, false);
  pega('grupo', (v) => umDe(v, GRUPOS), false);
  pega('tipo', (v) => (v === 'link' || v === 'evento' ? v : undefined), false);
  pega('icone', (v) => umDe(v, ICONES), true);
  pega('imagem', enderecoValido, true);
  pega('prioridade', (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100 ? v : undefined), false);
  pega('ativo', (v) => (typeof v === 'boolean' ? v : undefined), false);
  pega('publicarEm', instanteValido, true);
  pega('expirarEm', instanteValido, true);
  pega('fixado', (v) => (typeof v === 'boolean' ? v : undefined), false);
  pega('tema', (v) => umDe(v, TEMAS), true);
  pega('janela', janelaValida, true);
  pega('janelaDestaque', janelaValida, true);
  if ('evento' in d) {
    const e = d.evento;
    if (e === null) campos.evento = null;
    else if (!ehObjeto(e)) avisos.push('evento inválido');
    else {
      const ev: NonNullable<Campos['evento']> = {};
      const campo = <K extends keyof Evento>(k: K, ler: (v: unknown) => Evento[K] | undefined, opcional: boolean) => {
        if (!(k in e)) return;
        if (e[k] === null) {
          if (opcional) ev[k] = null;
          else avisos.push(`evento.${k} não pode ficar vazio`);
          return;
        }
        const lido = ler(e[k]);
        if (lido === undefined) avisos.push(`evento.${k} inválido`);
        else ev[k] = lido;
      };
      campo('inicio', instanteValido, false);
      campo('fim', instanteValido, true);
      campo('local', (v) => texto(v, LIMITES.local), true);
      campo('inscricao', (v) => (typeof v === 'boolean' ? v : undefined), true);
      campo('rotulo', (v) => texto(v, LIMITES.rotulo), true);
      campos.evento = ev;
    }
  }
  return { campos, avisos };
}

/** Os campos de uma linha por cima de um link do código. */
export function aplicar(base: Item, campos: Campos): Item {
  const item: Item = { ...base };
  const alvo = item as Record<string, unknown>;
  for (const [k, v] of Object.entries(campos)) {
    if (k === 'evento') continue;
    if (v === null) delete alvo[k];
    else if (v !== undefined) alvo[k] = v;
  }
  if (campos.evento === null) delete item.evento;
  else if (campos.evento) {
    const ev: Record<string, unknown> = { ...(base.evento ?? {}) };
    for (const [k, v] of Object.entries(campos.evento)) {
      if (v === null) delete ev[k];
      else if (v !== undefined) ev[k] = v;
    }
    if (typeof ev.inicio === 'string') item.evento = ev as Evento;
    else delete item.evento;
  }
  if (item.evento && item.tipo !== 'evento') item.tipo = 'evento';
  if (!item.evento && item.tipo === 'evento') item.tipo = 'link';
  return item;
}

/** Um link criado no painel: só existe se estiver completo. */
export function completar(id: string, campos: Campos): Item | null {
  if (!ID_LINK.test(id) || !campos.titulo || !campos.href || !campos.grupo) return null;
  const base: Item = {
    id,
    tipo: 'link',
    grupo: campos.grupo,
    titulo: campos.titulo,
    href: campos.href,
    prioridade: 50,
    icone: campos.evento?.inicio ? 'evento' : 'link',
  };
  return aplicar(base, campos);
}

/** Os links que a página mostra: os do código com o que o painel mudou, mais os criados no painel. */
export function juntarItens(padrao: Item[], linhas: LinhaDoBanco[]): Item[] {
  const porId = new Map<string, LinhaDoBanco>();
  for (const l of linhas) if (l && typeof l.id === 'string' && ID_LINK.test(l.id)) porId.set(l.id, l);
  const comOrdem = (item: Item, l: LinhaDoBanco): Item =>
    Number.isInteger(l.ordem) && (l.ordem as number) >= 0 && (l.ordem as number) <= 999 ? { ...item, ordem: l.ordem as number } : item;
  const saida: Item[] = [];
  for (const base of padrao) {
    const l = porId.get(base.id);
    if (!l) {
      saida.push(base);
      continue;
    }
    porId.delete(base.id);
    if (l.apagado === true) continue;
    saida.push(comOrdem(aplicar(base, lerDados(l.dados).campos), l));
  }
  for (const l of porId.values()) {
    if (l.apagado === true) continue;
    const novo = completar(l.id, lerDados(l.dados).campos);
    if (novo) saida.push(comOrdem(novo, l));
  }
  return saida;
}

export type NoPainel = {
  item: Item;
  /** padrao: do código, sem mudança; editado: do código, mudado no painel; novo: criado no painel */
  origem: 'padrao' | 'editado' | 'novo';
  oculto: boolean;
  /** link criado no painel que está incompleto ou estragado: não aparece na página */
  incompleto: boolean;
  avisos: string[];
  linha: LinhaDoBanco | null;
};

/** Tudo o que o painel lista, inclusive o que está oculto (para poder voltar). */
export function itensDoPainel(padrao: Item[], linhas: LinhaDoBanco[]): NoPainel[] {
  const porId = new Map<string, LinhaDoBanco>();
  for (const l of linhas) if (l && typeof l.id === 'string' && ID_LINK.test(l.id)) porId.set(l.id, l);
  const saida: NoPainel[] = [];
  for (const base of padrao) {
    const l = porId.get(base.id) ?? null;
    if (l) porId.delete(base.id);
    const lido = l ? lerDados(l.dados) : { campos: {}, avisos: [] };
    const mudou = !!l && Object.keys(lido.campos).length > 0;
    const item = l ? aplicar(base, lido.campos) : base;
    saida.push({
      item: l && Number.isInteger(l.ordem) ? { ...item, ordem: l.ordem as number } : item,
      origem: mudou ? 'editado' : 'padrao',
      oculto: l?.apagado === true,
      incompleto: false,
      avisos: lido.avisos,
      linha: l,
    });
  }
  for (const l of porId.values()) {
    const lido = lerDados(l.dados);
    const novo = completar(l.id, lido.campos);
    const titulo = lido.campos.titulo ?? l.id;
    saida.push({
      item: novo
        ? Number.isInteger(l.ordem) ? { ...novo, ordem: l.ordem as number } : novo
        : { id: l.id, tipo: 'link', grupo: lido.campos.grupo ?? 'participe', titulo, href: lido.campos.href ?? '/', prioridade: 0 },
      origem: 'novo',
      oculto: l.apagado === true,
      incompleto: !novo,
      avisos: novo ? lido.avisos : [...lido.avisos, 'falta título, endereço ou grupo'],
      linha: l,
    });
  }
  return saida;
}

/** A ordem do painel e da página dentro de um grupo: a de quem reordenou; sem ela, a importância. */
export function ordemDoGrupo(a: Item, b: Item): number {
  const oa = a.ordem ?? 1000;
  const ob = b.ordem ?? 1000;
  if (oa !== ob) return oa - ob;
  return b.prioridade - a.prioridade;
}

/** O que o painel manda para o banco ao salvar um link do código: só a diferença. */
export function diferenca(base: Item, novo: Item): Record<string, unknown> {
  const saida: Record<string, unknown> = {};
  const chaves: (keyof Campos)[] = ['titulo', 'apoio', 'href', 'grupo', 'icone', 'imagem', 'prioridade', 'ativo', 'publicarEm', 'expirarEm', 'fixado', 'tema', 'janela', 'janelaDestaque'];
  const igual = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
  const b = base as Record<string, unknown>;
  const n = novo as Record<string, unknown>;
  for (const k of chaves) {
    if (k === 'ativo') {
      if ((b.ativo ?? true) !== (n.ativo ?? true)) saida.ativo = n.ativo ?? true;
      continue;
    }
    if (k === 'fixado') {
      if ((b.fixado ?? false) !== (n.fixado ?? false)) saida.fixado = n.fixado ?? false;
      continue;
    }
    if (!igual(b[k], n[k])) saida[k] = n[k] ?? null;
  }
  const be = base.evento ?? null;
  const ne = novo.evento ?? null;
  if (!igual(be, ne)) {
    if (!ne) saida.evento = null;
    else {
      const ev: Record<string, unknown> = {};
      for (const k of ['inicio', 'fim', 'local', 'inscricao', 'rotulo'] as const) {
        if (!igual(be?.[k], ne[k])) ev[k] = ne[k] ?? null;
      }
      saida.evento = ev;
    }
  }
  return saida;
}
