// Monta a página: um topo, até 3 destaques e os grupos. Mesma entrada, mesma saída (testável).
// Topo: ao vivo > culto acontecendo > culto daqui a até 3 h > campanha fixada >
//       evento a até 3 dias > mensagem pra rever (depois do culto) > próximo encontro.
// A campanha fixada que não couber no topo vira o 1º destaque. O tema da página é o dela.

import { contagem, momentoDaSemana, proximaOcorrencia, proximoEncontro } from "./agenda";
import type { Encontro, Momento, Ocorrencia } from "./agenda";
import type { EstadoLive } from "./aovivo";
import { dentroDaJanela, fimDoEvento, visiveis } from "./janelas";
import { diasAte, partesSP, quandoCurto } from "./tempo";
import type { Grupo, Item, Pregacao, Tema } from "./tipos";

export type Pontuado = Item & { pontos: number; quando?: string; acontecendo?: boolean; sintetico?: boolean };

export type Topo =
  | { tipo: "ao-vivo"; titulo: string; videoId: string; href: string; desde: string | null }
  | { tipo: "culto-agora"; nome: string; href: string; fim: string; transmissao: "provavel" | "fora" }
  | { tipo: "campanha"; item: Pontuado }
  | { tipo: "evento"; item: Pontuado; alvo: string; contagem: string; fixado: boolean }
  | { tipo: "pregacao"; pregacao: Pregacao }
  | {
      tipo: "proximo";
      encontroId: string;
      nome: string;
      quando: string;
      alvo: string;
      contagem: string;
      href: string;
      live: { titulo: string; href: string } | null;
    }
  | { tipo: "nada" };

export type Pagina = {
  momento: Momento["chave"];
  tema: Tema;
  topo: Topo;
  destaques: Pontuado[];
  /** A última mensagem de verdade (nunca a transmissão agendada). null se estiver no topo. */
  pregacao: Pregacao | null;
  grupos: { grupo: Grupo; titulo: string; itens: Pontuado[] }[];
  geradoEm: string;
};

export const TITULOS_GRUPO: Record<Grupo, string> = {
  eventos: "Próximos eventos",
  comece: "Comece por aqui",
  acompanhe: "Acompanhe",
  participe: "Participe",
  contribua: "Contribua",
};

const ORDEM_GRUPOS: Grupo[] = ["eventos", "comece", "acompanhe", "participe", "contribua"];
const UM_DIA = 86_400_000;
const LIMIAR_DESTAQUE = 60;

/** Quanto um evento sobe conforme chega perto. */
export function bonusProximidade(dias: number, acontecendo: boolean): number {
  if (acontecendo) return 50;
  if (dias <= 0) return 45;
  if (dias === 1) return 40;
  if (dias <= 3) return 32;
  if (dias <= 7) return 24;
  if (dias <= 14) return 14;
  if (dias <= 30) return 6;
  return 0;
}

function encontroDoMomento(m: Momento): string | null {
  if (m.chave === "pos-culto") return m.terminou?.encontro.id ?? null;
  return m.ocorrencia?.encontro.id ?? null;
}

export function pontuar(itens: Item[], momento: Momento, agora: Date): Pontuado[] {
  const enc = encontroDoMomento(momento);
  return visiveis(itens, agora).map((item) => {
    let pontos = item.prioridade;
    if (momento.chave !== "semana") {
      pontos += item.momentos?.[momento.chave] ?? 0;
      if (enc) pontos += item.momentos?.[`${momento.chave}:${enc}`] ?? 0;
    }
    if (item.janelaDestaque && dentroDaJanela(item.janelaDestaque, agora)) pontos += 25;
    if (item.fixado) pontos += 200;
    let quando: string | undefined;
    let acontecendo = false;
    if (item.evento) {
      const inicio = new Date(item.evento.inicio);
      const fim = fimDoEvento(item);
      acontecendo = inicio.getTime() <= agora.getTime() && (!fim || agora.getTime() < fim.getTime());
      pontos += bonusProximidade(diasAte(inicio, agora), acontecendo);
      quando = acontecendo ? "acontecendo agora" : (item.evento.rotulo ?? quandoCurto(inicio, agora));
    }
    return { ...item, pontos, quando, acontecendo };
  });
}

function ordenar(a: Pontuado, b: Pontuado): number {
  if (b.pontos !== a.pontos) return b.pontos - a.pontos;
  if (a.evento && b.evento) return Date.parse(a.evento.inicio) - Date.parse(b.evento.inicio);
  return 0;
}

/** Hoje, um encontro com hora que ainda não acabou; senão, o próximo do encontro principal. */
function encontroDoTopo(encontros: Encontro[], agora: Date): Ocorrencia | null {
  const comHora = encontros.filter((e) => Boolean(e.hora));
  const hoje = partesSP(agora);
  const deHoje = comHora
    .map((e) => proximaOcorrencia(e, agora))
    .filter((o): o is Ocorrencia => {
      if (!o) return false;
      const p = partesSP(o.inicio);
      return p.ano === hoje.ano && p.mes === hoje.mes && p.dia === hoje.dia;
    })
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  if (deHoje[0]) return deHoje[0];
  return proximoEncontro(comHora, agora, (e) => Boolean(e.principal)) ?? proximoEncontro(comHora, agora);
}

export function montarPagina(args: {
  itens: Item[];
  encontros: Encontro[];
  live: EstadoLive;
  pregacao: Pregacao | null;
  agora: Date;
  /** Para onde vai o "assistir": a página da TV do site, não o YouTube */
  hrefTv?: (videoId: string) => string;
}): Pagina {
  const { itens, encontros, live, agora } = args;
  const hrefTv = args.hrefTv ?? ((id: string) => `/tv/${id}`);
  const momento = momentoDaSemana(encontros, agora);
  const pontuados = pontuar(itens, momento, agora).sort(ordenar);
  const usados = new Set<string>();
  const hrefsUsados = new Set<string>();

  // A transmissão agendada (ou em curso) nunca é "a última pregação": o /tv errou isso em 05/12.
  let pregacao =
    args.pregacao && (live.estado === "ao-vivo" || live.estado === "agendado") && args.pregacao.videoId === live.videoId
      ? null
      : args.pregacao;

  let topo: Topo = { tipo: "nada" };
  let liveNoTopo = false;
  const atual = momento.chave === "culto-agora" ? momento.ocorrencia : null;

  if (live.estado === "ao-vivo") {
    topo = { tipo: "ao-vivo", titulo: live.titulo, videoId: live.videoId, href: hrefTv(live.videoId), desde: live.desde };
    liveNoTopo = true;
    if (atual) hrefsUsados.add(atual.encontro.href);
  } else if (atual) {
    topo = {
      tipo: "culto-agora",
      nome: atual.encontro.nome,
      href: atual.encontro.href,
      fim: atual.fim.toISOString(),
      transmissao: live.estado === "provavel" || (live.estado === "agendado" && live.atrasado) ? "provavel" : "fora",
    };
    hrefsUsados.add(atual.encontro.href);
    liveNoTopo = live.estado === "agendado" && live.atrasado;
  } else {
    const campanha = momento.chave === "pre-culto" ? undefined : pontuados.find((i) => i.fixado);
    const eventoPerto =
      momento.chave === "pre-culto"
        ? undefined
        : pontuados.find((i) => i.evento && (i.acontecendo || Date.parse(i.evento.inicio) - agora.getTime() <= 3 * UM_DIA));
    if (campanha?.evento) {
      const alvo = new Date(campanha.evento.inicio);
      topo = { tipo: "evento", item: campanha, alvo: alvo.toISOString(), contagem: contagem(alvo, agora).texto, fixado: true };
      usados.add(campanha.id);
    } else if (campanha) {
      topo = { tipo: "campanha", item: campanha };
      usados.add(campanha.id);
    } else if (eventoPerto?.evento) {
      const alvo = new Date(eventoPerto.evento.inicio);
      topo = { tipo: "evento", item: eventoPerto, alvo: alvo.toISOString(), contagem: contagem(alvo, agora).texto, fixado: false };
      usados.add(eventoPerto.id);
    } else if (momento.chave === "pos-culto" && pregacao) {
      topo = { tipo: "pregacao", pregacao };
      pregacao = null;
      hrefsUsados.add("/tv");
    } else {
      const proximo = encontroDoTopo(encontros, agora);
      if (proximo) {
        const casaComLive =
          live.estado === "agendado" && Math.abs(Date.parse(live.inicio) - proximo.inicio.getTime()) <= 45 * 60_000;
        topo = {
          tipo: "proximo",
          encontroId: proximo.encontro.id,
          nome: proximo.encontro.nome,
          quando: quandoCurto(proximo.inicio, agora),
          alvo: proximo.inicio.toISOString(),
          contagem: contagem(proximo.inicio, agora).texto,
          href: proximo.encontro.href,
          live: casaComLive && live.estado === "agendado" ? { titulo: live.titulo, href: hrefTv(live.videoId) } : null,
        };
        liveNoTopo = casaComLive;
        hrefsUsados.add(proximo.encontro.href);
      }
    }
  }

  // O topo de culto (próximo, agora ou ao vivo) já tem o botão "Como chegar": cada ação uma vez.
  if (topo.tipo === "proximo" || topo.tipo === "culto-agora" || topo.tipo === "ao-vivo") usados.add("como-chegar");

  const livres = pontuados.filter((i) => !usados.has(i.id) && !hrefsUsados.has(i.href));

  // Transmissão marcada que não é o próximo culto (um evento especial, por exemplo) vira um destaque.
  const extras: Pontuado[] = [];
  if (live.estado === "agendado" && !liveNoTopo && Date.parse(live.inicio) - agora.getTime() <= 7 * UM_DIA) {
    extras.push({
      id: "transmissao",
      tipo: "link",
      grupo: "acompanhe",
      titulo: live.titulo || "Transmissão ao vivo",
      apoio: `Ao vivo ${quandoCurto(new Date(live.inicio), agora)}`,
      href: hrefTv(live.videoId),
      icone: "tv",
      prioridade: 80,
      pontos: 80,
      sintetico: true,
    });
  }

  const destaques = [...extras, ...livres.filter((i) => i.pontos >= LIMIAR_DESTAQUE)].sort(ordenar).slice(0, 3);
  for (const d of destaques) usados.add(d.id);

  const grupos = ORDEM_GRUPOS.map((grupo) => ({
    grupo,
    titulo: TITULOS_GRUPO[grupo],
    /* a ordem de quem reordenou no painel vale; sem ela, a dos pontos (sort estável) */
    itens: livres.filter((i) => i.grupo === grupo && !usados.has(i.id)).sort((a, b) => (a.ordem ?? 1000) - (b.ordem ?? 1000)),
  })).filter((g) => g.itens.length > 0);

  const tema: Tema = pontuados.find((i) => i.fixado && i.tema)?.tema ?? "casa";
  return { momento: momento.chave, tema, topo, destaques, pregacao, grupos, geradoEm: agora.toISOString() };
}
