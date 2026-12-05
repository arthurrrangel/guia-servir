// Encontros fixos da semana (Celebração, Follow, Pequenas Guias) e a
// pergunta que a página responde o tempo todo: qual é o próximo, e já começou?

import { dataSP, diasAte, lerHora, partesSP } from "./tempo";

export type Encontro = {
  id: string;
  nome: string;
  /** 0 = domingo ... 6 = sábado */
  dias: number[];
  /** "10:00". Sem hora: encontro de dia inteiro (as Pequenas Guias, por exemplo). */
  hora?: string;
  duracaoMin: number;
  href: string;
  /** Transmitido no canal (a chamada do ao vivo só vale para esses). */
  transmitido?: boolean;
  /** O encontro que a casa chama de "próximo culto" (a Celebração). Os outros só tomam o topo no próprio dia. */
  principal?: boolean;
  onde?: string;
};

export type Ocorrencia = {
  encontro: Encontro;
  inicio: Date;
  fim: Date;
  /** true se agora está entre o início e o fim */
  acontecendo: boolean;
};

function ocorrenciaNoDia(enc: Encontro, ano: number, mes: number, dia: number): { inicio: Date; fim: Date } {
  const { hora, minuto } = enc.hora ? lerHora(enc.hora) : { hora: 0, minuto: 0 };
  const inicio = dataSP(ano, mes, dia, hora, minuto);
  const fim = new Date(inicio.getTime() + (enc.hora ? enc.duracaoMin : 24 * 60) * 60_000);
  return { inicio, fim };
}

/** A ocorrência em curso, ou a próxima a começar, nos próximos 8 dias. */
export function proximaOcorrencia(enc: Encontro, agora: Date): Ocorrencia | null {
  if (enc.dias.length === 0) return null;
  const hoje = partesSP(agora);
  // Começa um dia antes: um encontro que atravessa a meia-noite ainda pode estar acontecendo.
  for (let delta = -1; delta <= 8; delta++) {
    const base = dataSP(hoje.ano, hoje.mes, hoje.dia + delta, 12, 0);
    const p = partesSP(base);
    if (!enc.dias.includes(p.diaSemana)) continue;
    const { inicio, fim } = ocorrenciaNoDia(enc, p.ano, p.mes, p.dia);
    if (fim.getTime() <= agora.getTime()) continue;
    return { encontro: enc, inicio, fim, acontecendo: inicio.getTime() <= agora.getTime() };
  }
  return null;
}

/** O que está acontecendo agora; senão, o que começa primeiro. Empate: o da lista vem antes. */
export function proximoEncontro(encontros: Encontro[], agora: Date, filtro?: (e: Encontro) => boolean): Ocorrencia | null {
  let melhor: Ocorrencia | null = null;
  for (const enc of encontros) {
    if (filtro && !filtro(enc)) continue;
    const oc = proximaOcorrencia(enc, agora);
    if (!oc) continue;
    if (!melhor) {
      melhor = oc;
      continue;
    }
    if (oc.acontecendo && !melhor.acontecendo) {
      melhor = oc;
      continue;
    }
    if (oc.acontecendo === melhor.acontecendo && oc.inicio.getTime() < melhor.inicio.getTime()) melhor = oc;
  }
  return melhor;
}

/**
 * O "momento" da semana decide a ordem dos destaques.
 * - culto-agora: uma Celebração ou Follow está acontecendo
 * - pre-culto: falta pouco (até 3h) para um encontro transmitido ou com hora
 * - pos-culto: até 6h depois de uma Celebração ou Follow (hora de rever a mensagem)
 * - semana: o resto
 */
export type Momento = {
  chave: "culto-agora" | "pre-culto" | "pos-culto" | "semana";
  ocorrencia: Ocorrencia | null;
  /** Encontro com hora que terminou há pouco (para "assista de novo") */
  terminou?: { encontro: Encontro; fim: Date } | null;
};

const PRE_MIN = 3 * 60;
const POS_MIN = 6 * 60;

export function momentoDaSemana(encontros: Encontro[], agora: Date): Momento {
  const comHora = encontros.filter((e) => Boolean(e.hora));
  const atual = proximoEncontro(comHora, agora);
  if (atual?.acontecendo) return { chave: "culto-agora", ocorrencia: atual, terminou: null };

  const terminou = ultimoQueTerminou(comHora, agora);
  if (atual && atual.inicio.getTime() - agora.getTime() <= PRE_MIN * 60_000) {
    return { chave: "pre-culto", ocorrencia: atual, terminou };
  }
  if (terminou && agora.getTime() - terminou.fim.getTime() <= POS_MIN * 60_000) {
    return { chave: "pos-culto", ocorrencia: atual, terminou };
  }
  return { chave: "semana", ocorrencia: atual, terminou };
}

function ultimoQueTerminou(encontros: Encontro[], agora: Date): { encontro: Encontro; fim: Date } | null {
  let melhor: { encontro: Encontro; fim: Date } | null = null;
  const hoje = partesSP(agora);
  for (const enc of encontros) {
    for (let delta = 0; delta >= -7; delta--) {
      const base = dataSP(hoje.ano, hoje.mes, hoje.dia + delta, 12, 0);
      const p = partesSP(base);
      if (!enc.dias.includes(p.diaSemana)) continue;
      const { fim } = ocorrenciaNoDia(enc, p.ano, p.mes, p.dia);
      if (fim.getTime() > agora.getTime()) continue;
      if (!melhor || fim.getTime() > melhor.fim.getTime()) melhor = { encontro: enc, fim };
      break;
    }
  }
  return melhor;
}

/** Texto do contador: "começa em 2 h 15 min", "começa em 5 dias". */
export function contagem(alvo: Date, agora: Date): { texto: string; segundos: number } {
  const seg = Math.max(0, Math.round((alvo.getTime() - agora.getTime()) / 1000));
  const dias = diasAte(alvo, agora);
  if (seg >= 36 * 3600 && dias >= 2) return { texto: `em ${dias} dias`, segundos: seg };
  const h = Math.floor(seg / 3600);
  const m = Math.floor((seg % 3600) / 60);
  if (h === 0 && m === 0) return { texto: "agora", segundos: seg };
  if (h === 0) return { texto: `em ${m} min`, segundos: seg };
  return { texto: m === 0 ? `em ${h} h` : `em ${h} h ${m} min`, segundos: seg };
}
