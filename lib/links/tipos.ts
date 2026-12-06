import type { Momento } from "./agenda";

export type Grupo = "eventos" | "comece" | "acompanhe" | "participe" | "contribua";

/** Identidade visual da página. "casa" é a do site; as outras vêm de uma campanha no ar. */
export type Tema = "casa" | "virada-2027";
export type MomentoChave = Momento["chave"];

/** Janela da semana em Brasília. Sem dias = todos; sem horas = o dia todo. "ate" pode passar da meia-noite. */
export type Janela = { dias?: number[]; de?: string; ate?: string };

export type Icone =
  | "culto"
  | "mapa"
  | "porta"
  | "igreja"
  | "tv"
  | "follow"
  | "foto"
  | "casa"
  | "maos"
  | "escala"
  | "oracao"
  | "oferta"
  | "evento"
  | "whatsapp"
  | "link";

export type Item = {
  /** Também é o endereço do clique: /links/ir/<id> */
  id: string;
  tipo: "link" | "evento";
  grupo: Grupo;
  titulo: string;
  /** Uma linha. Regra do site: uma linha sob cada título. */
  apoio?: string;
  href: string;
  icone?: Icone;
  imagem?: string;
  /** 0 a 100 */
  prioridade: number;
  ativo?: boolean;
  publicarEm?: string;
  expirarEm?: string;
  /** Só aparece dentro desta janela */
  janela?: Janela;
  /** Sobe dentro desta janela */
  janelaDestaque?: Janela;
  /**
   * Quanto sobe em cada momento da semana. Chave geral ("pre-culto") ou só para um encontro
   * ("pre-culto:celebracao"). As duas somam.
   */
  momentos?: Partial<Record<MomentoChave | `${MomentoChave}:${string}`, number>>;
  /** Campanha presa no topo enquanto estiver no ar */
  fixado?: boolean;
  /** A página veste a identidade desta campanha enquanto ela estiver no ar (só vale com fixado) */
  tema?: Tema;
  /** rotulo: como a data aparece quando não é "dia, hora" (evento de vários dias: "05 a 10 de fevereiro") */
  evento?: { inicio: string; fim?: string; local?: string; inscricao?: boolean; rotulo?: string };
  /** Posição dentro do grupo, quando alguém reordenou no painel (lib/links/itens.ts) */
  ordem?: number;
};

export type Pregacao = { videoId: string; titulo: string; publicadoEm: string; href: string; capa?: string };
