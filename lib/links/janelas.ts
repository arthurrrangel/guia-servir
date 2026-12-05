// Publicação, expiração, janelas da semana e fim de evento: o que decide se um item aparece agora.
// Exemplo real do problema: o "Chá de Mulheres 28.11" ainda era o 1º botão do Linktree em 05/12.

import { lerHora, minutosDoDia, partesSP } from "./tempo";
import type { Item, Janela } from "./tipos";

/** Evento sem fim declarado dura 3 horas. */
const DURACAO_PADRAO_MS = 3 * 3600_000;

export function dentroDaJanela(janela: Janela | undefined, agora: Date): boolean {
  if (!janela) return true;
  const p = partesSP(agora);
  const min = minutosDoDia(p);
  const de = janela.de ? minutosDoDia(lerHora(janela.de)) : 0;
  const ate = janela.ate ? minutosDoDia(lerHora(janela.ate)) : 24 * 60;
  const dias = janela.dias && janela.dias.length > 0 ? janela.dias : null;

  if (de <= ate) {
    if (dias && !dias.includes(p.diaSemana)) return false;
    return min >= de && min < ate;
  }
  // Atravessa a meia-noite (ex.: sábado 18:00 até 02:00): vale o dia de início ou a madrugada do dia seguinte.
  if (min >= de) return !dias || dias.includes(p.diaSemana);
  if (min < ate) return !dias || dias.includes((p.diaSemana + 6) % 7);
  return false;
}

export function fimDoEvento(item: Item): Date | null {
  if (!item.evento) return null;
  const inicio = Date.parse(item.evento.inicio);
  if (!Number.isFinite(inicio)) return null;
  const fim = item.evento.fim ? Date.parse(item.evento.fim) : NaN;
  return new Date(Number.isFinite(fim) ? fim : inicio + DURACAO_PADRAO_MS);
}

export type MotivoOculto = "inativo" | "antes-de-publicar" | "expirado" | "fora-da-janela" | "evento-encerrado" | "data-invalida";

/** null = aparece. Senão, por que não aparece (o painel mostra isso para a equipe). */
export function motivoOculto(item: Item, agora: Date): MotivoOculto | null {
  if (item.ativo === false) return "inativo";
  const t = agora.getTime();
  if (item.publicarEm) {
    const p = Date.parse(item.publicarEm);
    if (!Number.isFinite(p)) return "data-invalida";
    if (t < p) return "antes-de-publicar";
  }
  if (item.expirarEm) {
    const e = Date.parse(item.expirarEm);
    if (!Number.isFinite(e)) return "data-invalida";
    if (t >= e) return "expirado";
  }
  if (item.evento) {
    const fim = fimDoEvento(item);
    if (!fim) return "data-invalida";
    if (t >= fim.getTime()) return "evento-encerrado";
  }
  if (!dentroDaJanela(item.janela, agora)) return "fora-da-janela";
  return null;
}

export function visiveis(itens: Item[], agora: Date): Item[] {
  return itens.filter((i) => motivoOculto(i, agora) === null);
}

/** Próxima vez que o conjunto muda sozinho (para o cache da página não segurar um item vencido). */
export function proximaVirada(itens: Item[], agora: Date): Date | null {
  const t = agora.getTime();
  let menor = Infinity;
  for (const i of itens) {
    for (const s of [i.publicarEm, i.expirarEm, i.evento?.inicio]) {
      const v = s ? Date.parse(s) : NaN;
      if (Number.isFinite(v) && v > t && v < menor) menor = v;
    }
    const fim = fimDoEvento(i)?.getTime();
    if (fim && fim > t && fim < menor) menor = fim;
  }
  return Number.isFinite(menor) ? new Date(menor) : null;
}
