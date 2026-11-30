/* =============================================================================
   O RELÓGIO DA CASA · 22/10/2026

   O culto é domingo às 10h e o Follow, sábado às 19h, no horário de Brasília,
   não no do aparelho. A contagem do Follow (components/follow/Contagem.tsx) e o
   "Próximo culto" (components/site/ProximoCulto.tsx) faziam a conta no fuso do
   aparelho: em Manaus (uma hora a menos), em Lisboa ou num aparelho com o fuso
   errado, a contagem e o "hoje" saíam fora do lugar. O resto do repositório já
   conta em America/Sao_Paulo (lib/engine.ts, lib/chegada.ts). O Brasil não tem
   horário de verão desde 2019: o fuso da casa é -03:00, fixo.

   A conta é feita no "relógio de parede" do Rio: um Date cujos campos UTC
   (getUTCDay, getUTCHours...) são a hora de Brasília; o instante de verdade
   volta pelo deslocamento inverso. Funções puras, testadas com o aparelho em
   quatro fusos (scripts/relogio-da-casa.test.mjs).
   ============================================================================= */
import { IGREJA } from '@/lib/igreja';

const FUSO_MIN = -3 * 60;
const parede = (instante: Date) => new Date(instante.getTime() + FUSO_MIN * 60000);
const doRelogio = (p: Date) => new Date(p.getTime() - FUSO_MIN * 60000);
/* a data por extenso do relógio de parede (os campos UTC já são os do Rio) */
const porExtenso = (p: Date) => p.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/* ------------------------------------------------------------- o Follow */
const HORA_FOLLOW = 19, DURACAO_FOLLOW_MIN = 90;

/** o próximo Follow (sábado, 19h no Rio) e se ele está acontecendo agora (19h às 20h30) */
export function proximoFollow(agora: Date): { quando: Date; agoraMesmo: boolean } {
  const p = parede(agora);
  const d = new Date(p);
  d.setUTCHours(HORA_FOLLOW, 0, 0, 0);
  const dia = d.getUTCDay();                           /* 6 = sábado */
  let falta = (6 - dia + 7) % 7;
  const fimDeHoje = new Date(d); fimDeHoje.setUTCMinutes(DURACAO_FOLLOW_MIN);
  if (dia === 6) {
    if (p >= d && p < fimDeHoje) return { quando: doRelogio(d), agoraMesmo: true };
    if (p >= fimDeHoje) falta = 7;
  }
  d.setUTCDate(d.getUTCDate() + falta);
  return { quando: doRelogio(d), agoraMesmo: false };
}

/** a linha da contagem: o número em negrito ("Faltam 2 dias e 17h.") e o dia ("Sábado, 24 de outubro.") */
export function textoDaContagem(agora: Date): { forte: string; resto: string } {
  const { quando, agoraMesmo } = proximoFollow(agora);
  const data = porExtenso(parede(quando));
  if (agoraMesmo) return { forte: 'Acontecendo agora.', resto: `Começou às ${IGREJA.followHora}, hoje, ${data}.` };
  const min = Math.max(0, Math.round((quando.getTime() - agora.getTime()) / 60000));
  const dias = Math.floor(min / 1440), horas = Math.floor((min % 1440) / 60), mins = min % 60;
  let forte: string;
  if (dias >= 1) forte = `${dias === 1 ? 'Falta 1 dia' : `Faltam ${dias} dias`} e ${horas}h.`;
  else if (horas >= 1) forte = `${horas === 1 ? 'Falta 1h' : `Faltam ${horas}h`} e ${String(mins).padStart(2, '0')} min.`;
  else forte = mins === 1 ? 'Falta 1 min.' : `Faltam ${mins} min.`;
  const hoje = dias === 0 && parede(quando).getUTCDate() === parede(agora).getUTCDate();
  /* a hora já está no título da seção ("Todo sábado às 19h"): aqui só o dia */
  return { forte, resto: `${hoje ? 'Hoje' : 'Sábado'}, ${data}.` };
}

/* --------------------------------------------------------- o culto de domingo */
/* depois do meio-dia de domingo (o culto é das 10h ao meio-dia), o próximo é o da outra semana */
const FIM_DO_CULTO_H = 12;

/* ------------------------------------------- o culto na GUIA Church TV */
/* 30/11/2026: a página da GUIA Church TV (/tv) avisa, no domingo de manhã, que o
   culto é ao vivo. É a agenda da casa (domingo, 10h, cerca de uma hora e meia,
   como o site já diz), não uma leitura do canal: 'antes' vale a meia hora que
   antecede o culto e 'agora', a uma hora e meia dele. Fora disso, nada. */
const DURACAO_CULTO_MIN = 90, AVISO_ANTES_MIN = 30;

export function cultoNaTv(agora: Date): 'antes' | 'agora' | null {
  const hh = horaDoTexto(IGREJA.cultoHora);
  if (!hh) return null;
  const p = parede(agora);
  if (p.getUTCDay() !== 0) return null;
  const min = p.getUTCHours() * 60 + p.getUTCMinutes();
  const inicio = hh.h * 60 + hh.m;
  if (min >= inicio - AVISO_ANTES_MIN && min < inicio) return 'antes';
  if (min >= inicio && min < inicio + DURACAO_CULTO_MIN) return 'agora';
  return null;
}

/* --------------------------------------------- as próximas datas, para o Google */
/* 23/10/2026: o Google só aceita evento com data de início (startDate), e a
   agenda semanal (eventSchedule) do schema.org não tem data: os cultos saíam
   sem valer para a busca. Aqui saem as próximas ocorrências de um encontro
   semanal, no horário de Brasília, em ISO com o fuso ("2026-10-25T10:00:00-03:00").
   A que está acontecendo agora ainda conta; a que já acabou passa para a
   semana seguinte. */

/** "10h" → { h: 10, m: 0 }; "19h30" → { h: 19, m: 30 }; outro formato → null */
export function horaDoTexto(texto: string): { h: number; m: number } | null {
  const r = /^(\d{1,2})h(\d{2})?$/.exec(texto.trim());
  return r ? { h: Number(r[1]), m: r[2] ? Number(r[2]) : 0 } : null;
}
/* o relógio de parede em ISO: os campos UTC já são os do Rio, então o fuso é o da casa */
const isoDaCasa = (p: Date) => `${p.toISOString().slice(0, 19)}-03:00`;

/** as próximas `n` ocorrências de um encontro semanal (`dia`: 0 = domingo … 6 = sábado;
 *  `hora` no formato do site, "10h"), com início e fim em ISO no horário de Brasília */
export function proximasOcorrencias(agora: Date, dia: number, hora: string, duracaoMin: number, n: number): { startDate: string; endDate: string }[] {
  const hh = horaDoTexto(hora);
  if (!hh) return [];
  const p = parede(agora);
  const d = new Date(p);
  d.setUTCHours(hh.h, hh.m, 0, 0);
  let falta = (dia - d.getUTCDay() + 7) % 7;
  if (falta === 0 && p.getTime() >= d.getTime() + duracaoMin * 60000) falta = 7;
  d.setUTCDate(d.getUTCDate() + falta);
  return Array.from({ length: n }, (_, i) => {
    const ini = new Date(d);
    ini.setUTCDate(d.getUTCDate() + 7 * i);
    return { startDate: isoDaCasa(ini), endDate: isoDaCasa(new Date(ini.getTime() + duracaoMin * 60000)) };
  });
}

/** "Domingo, 25 de outubro · 10h" (ou "Hoje, 25 de outubro · 10h" no domingo de manhã) */
export function textoDoProximoCulto(agora: Date): string {
  const d = parede(agora);
  const dia = d.getUTCDay();
  let falta = (7 - dia) % 7;
  if (dia === 0 && d.getUTCHours() >= FIM_DO_CULTO_H) falta = 7;
  d.setUTCDate(d.getUTCDate() + falta);
  /* data e hora não se separam no "·" (o Chrome quebra depois do ponto) */
  const j = ' ·⁠ ';
  return falta === 0 ? `Hoje, ${porExtenso(d)}${j}${IGREJA.cultoHora}` : `${IGREJA.cultoDia}, ${porExtenso(d)}${j}${IGREJA.cultoHora}`;
}
