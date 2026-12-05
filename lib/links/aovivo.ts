// Está ao vivo? Três fontes, da mais firme para a mais simples:
// 1. API do YouTube (só se houver chave): liveBroadcastContent dos últimos vídeos da lista de transmissões;
// 2. a página /live do canal, sem chave;
// 3. o horário da casa (a chamada que o site já usa hoje).
//
// Prova com dados reais (05/12/2026, 18h20): a /live do canal da GUIA devolvia a
// transmissão AGENDADA de domingo ("Ceia do Senhor na Guia Church | 10h #aovivo").
// A página tem link canônico de vídeo e até um "isLive":true solto no meio do HTML.
// Quem olha só para isso marca "ao vivo" 15 horas antes. O que decide é o
// ytInitialPlayerResponse: videoDetails.isUpcoming e playabilityStatus.

import type { Encontro } from "./agenda";
import { proximoEncontro } from "./agenda";
import { arrumar } from "@/lib/site/tv";

export type EstadoLive =
  | { estado: "ao-vivo"; videoId: string; titulo: string; desde: string | null; fonte: Fonte }
  | { estado: "agendado"; videoId: string; titulo: string; inicio: string; atrasado: boolean; fonte: Fonte }
  | { estado: "provavel"; encontroId: string; inicio: string; fonte: "horario" }
  | { estado: "fora"; fonte: Fonte }
  | { estado: "desconhecido"; motivo: string; fonte: Fonte };

export type Fonte = "api" | "pagina" | "horario";

/** Passou disso do horário marcado e não começou: a agenda está velha, some. */
const TOLERANCIA_ATRASO_MS = 2 * 3600_000;

/** Lê um objeto JSON que começa logo depois do marcador, respeitando strings. */
export function extrairJsonApos(html: string, marcadores: string[]): unknown | null {
  for (const marcador of marcadores) {
    const i = html.indexOf(marcador);
    if (i < 0) continue;
    const inicio = html.indexOf("{", i + marcador.length);
    if (inicio < 0 || inicio - (i + marcador.length) > 8) continue;
    let profundidade = 0;
    for (let k = inicio; k < html.length; k++) {
      const c = html[k];
      if (c === '"') {
        k++;
        while (k < html.length && html[k] !== '"') {
          if (html[k] === "\\") k++;
          k++;
        }
        continue;
      }
      if (c === "{") profundidade++;
      else if (c === "}") {
        profundidade--;
        if (profundidade === 0) {
          try {
            return JSON.parse(html.slice(inicio, k + 1));
          } catch {
            return null;
          }
        }
      }
    }
  }
  return null;
}

type PlayerResponse = {
  playabilityStatus?: {
    status?: string;
    liveStreamability?: {
      liveStreamabilityRenderer?: {
        offlineSlate?: { liveStreamOfflineSlateRenderer?: { scheduledStartTime?: string } };
      };
    };
  };
  videoDetails?: {
    videoId?: string;
    title?: string;
    channelId?: string;
    isLive?: boolean;
    isUpcoming?: boolean;
    isLiveContent?: boolean;
  };
  microformat?: {
    playerMicroformatRenderer?: {
      liveBroadcastDetails?: { isLiveNow?: boolean; startTimestamp?: string; endTimestamp?: string };
    };
  };
};

const MARCADORES = ["ytInitialPlayerResponse = ", 'window["ytInitialPlayerResponse"] = ', "ytInitialPlayerResponse="];

/** Lê o HTML de youtube.com/channel/<id>/live. */
export function lerPaginaLive(html: string, canalId: string, agora: Date = new Date()): EstadoLive {
  if (!html || html.length < 500) return { estado: "desconhecido", motivo: "resposta vazia", fonte: "pagina" };
  if (html.includes("consent.youtube.com") && !html.includes("ytInitialData")) {
    return { estado: "desconhecido", motivo: "página de consentimento", fonte: "pagina" };
  }
  const canonico = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/([^"]+)"/.exec(html)?.[1] ?? "";
  const player = extrairJsonApos(html, MARCADORES) as PlayerResponse | null;

  if (!player) {
    // Sem player: a /live caiu na página do canal, ou seja, nada ao vivo nem agendado.
    if (canonico.startsWith("channel/") || canonico.startsWith("@")) return { estado: "fora", fonte: "pagina" };
    return { estado: "desconhecido", motivo: "sem player e sem canônico de canal", fonte: "pagina" };
  }

  const v = player.videoDetails ?? {};
  if (!v.videoId) return { estado: "desconhecido", motivo: "player sem vídeo", fonte: "pagina" };
  if (v.channelId && v.channelId !== canalId) {
    return { estado: "desconhecido", motivo: "vídeo de outro canal", fonte: "pagina" };
  }
  const titulo = (v.title ?? "").trim();
  const status = player.playabilityStatus?.status ?? "";
  const detalhes = player.microformat?.playerMicroformatRenderer?.liveBroadcastDetails;

  if (v.isLive === true && status === "OK" && detalhes?.isLiveNow !== false) {
    return { estado: "ao-vivo", videoId: v.videoId, titulo, desde: detalhes?.startTimestamp ?? null, fonte: "pagina" };
  }

  if (v.isUpcoming === true || status === "LIVE_STREAM_OFFLINE") {
    const marcado =
      player.playabilityStatus?.liveStreamability?.liveStreamabilityRenderer?.offlineSlate?.liveStreamOfflineSlateRenderer
        ?.scheduledStartTime;
    const inicioMs = marcado ? Number(marcado) * 1000 : NaN;
    if (!Number.isFinite(inicioMs)) return { estado: "desconhecido", motivo: "agendado sem horário", fonte: "pagina" };
    if (agora.getTime() - inicioMs > TOLERANCIA_ATRASO_MS) return { estado: "fora", fonte: "pagina" };
    return {
      estado: "agendado",
      videoId: v.videoId,
      titulo,
      inicio: new Date(inicioMs).toISOString(),
      atrasado: agora.getTime() > inicioMs,
      fonte: "pagina",
    };
  }

  // Transmissão que já terminou e a /live ainda aponta para ela.
  return { estado: "fora", fonte: "pagina" };
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

type Opcoes = { fetchFn?: FetchFn; timeoutMs?: number; agora?: Date; init?: RequestInit };

async function buscar(url: string, { fetchFn = fetch, timeoutMs = 4000, init }: Opcoes): Promise<Response> {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...init, signal: controle.signal });
  } finally {
    clearTimeout(relogio);
  }
}

export async function consultarLivePagina(canalId: string, opcoes: Opcoes = {}): Promise<EstadoLive> {
  try {
    const r = await buscar(`https://www.youtube.com/channel/${canalId}/live`, {
      ...opcoes,
      init: {
        ...opcoes.init,
        headers: {
          "accept-language": "pt-BR,pt;q=0.9",
          "user-agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
          cookie: "CONSENT=YES+1",
        },
      },
    });
    if (!r.ok) return { estado: "desconhecido", motivo: `HTTP ${r.status}`, fonte: "pagina" };
    return lerPaginaLive(await r.text(), canalId, opcoes.agora);
  } catch (e) {
    return { estado: "desconhecido", motivo: e instanceof Error ? e.name : "erro", fonte: "pagina" };
  }
}

type ItemApi = {
  id?: string;
  snippet?: { title?: string; channelId?: string; liveBroadcastContent?: string };
  liveStreamingDetails?: { scheduledStartTime?: string; actualStartTime?: string; actualEndTime?: string };
};

/** Lê a resposta de videos.list (part=snippet,liveStreamingDetails). */
export function lerRespostaApi(itens: ItemApi[], canalId: string, agora: Date = new Date()): EstadoLive {
  const doCanal = itens.filter((i) => !i.snippet?.channelId || i.snippet.channelId === canalId);
  const aoVivo = doCanal.find((i) => i.snippet?.liveBroadcastContent === "live" && !i.liveStreamingDetails?.actualEndTime);
  if (aoVivo?.id) {
    return {
      estado: "ao-vivo",
      videoId: aoVivo.id,
      titulo: aoVivo.snippet?.title ?? "",
      desde: aoVivo.liveStreamingDetails?.actualStartTime ?? null,
      fonte: "api",
    };
  }
  const agendados = doCanal
    .filter((i) => i.snippet?.liveBroadcastContent === "upcoming" && i.liveStreamingDetails?.scheduledStartTime)
    .map((i) => ({ i, inicio: Date.parse(i.liveStreamingDetails!.scheduledStartTime!) }))
    .filter(({ inicio }) => Number.isFinite(inicio) && agora.getTime() - inicio <= TOLERANCIA_ATRASO_MS)
    .sort((a, b) => a.inicio - b.inicio);
  const proximo = agendados[0];
  if (proximo?.i.id) {
    return {
      estado: "agendado",
      videoId: proximo.i.id,
      titulo: proximo.i.snippet?.title ?? "",
      inicio: new Date(proximo.inicio).toISOString(),
      atrasado: agora.getTime() > proximo.inicio,
      fonte: "api",
    };
  }
  return { estado: "fora", fonte: "api" };
}

/** 2 unidades de cota por consulta (playlistItems + videos). Com cache de 60 s: ~2.900 por dia, abaixo das 10.000. */
export async function consultarLiveApi(canalId: string, chave: string, opcoes: Opcoes = {}): Promise<EstadoLive> {
  try {
    const lista = `UULV${canalId.slice(2)}`;
    const r1 = await buscar(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=5&playlistId=${lista}&key=${encodeURIComponent(chave)}`,
      opcoes,
    );
    if (!r1.ok) return { estado: "desconhecido", motivo: `API HTTP ${r1.status}`, fonte: "api" };
    const j1 = (await r1.json()) as { items?: { contentDetails?: { videoId?: string } }[] };
    const ids = (j1.items ?? []).map((i) => i.contentDetails?.videoId).filter(Boolean) as string[];
    if (ids.length === 0) return { estado: "fora", fonte: "api" };
    const r2 = await buscar(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,liveStreamingDetails&id=${ids.join(",")}&key=${encodeURIComponent(chave)}`,
      opcoes,
    );
    if (!r2.ok) return { estado: "desconhecido", motivo: `API HTTP ${r2.status}`, fonte: "api" };
    const j2 = (await r2.json()) as { items?: ItemApi[] };
    return lerRespostaApi(j2.items ?? [], canalId, opcoes.agora);
  } catch (e) {
    return { estado: "desconhecido", motivo: e instanceof Error ? e.name : "erro", fonte: "api" };
  }
}

/** Reserva: pelo horário dos encontros transmitidos. */
export function estadoPorHorario(encontros: Encontro[], agora: Date): EstadoLive {
  const oc = proximoEncontro(encontros, agora, (e) => Boolean(e.transmitido && e.hora));
  if (oc?.acontecendo) return { estado: "provavel", encontroId: oc.encontro.id, inicio: oc.inicio.toISOString(), fonte: "horario" };
  return { estado: "fora", fonte: "horario" };
}

/** API (se houver chave) → página → horário. Nunca lança erro. */
export async function estadoDaLive(args: {
  canalId: string;
  encontros: Encontro[];
  chaveApi?: string | null;
  agora?: Date;
  fetchFn?: FetchFn;
  timeoutMs?: number;
}): Promise<EstadoLive> {
  const agora = args.agora ?? new Date();
  const opcoes = { fetchFn: args.fetchFn, timeoutMs: args.timeoutMs, agora };
  if (args.chaveApi) {
    const pelaApi = await consultarLiveApi(args.canalId, args.chaveApi, opcoes);
    if (pelaApi.estado !== "desconhecido") return pelaApi;
  }
  const pelaPagina = await consultarLivePagina(args.canalId, opcoes);
  if (pelaPagina.estado !== "desconhecido") return pelaPagina;
  return estadoPorHorario(args.encontros, agora);
}

/** O título como o /tv escreve (lib/site/tv.ts, arrumar): sem "| 10h", sem "#aovivo". */
export function tituloDaCasa(e: EstadoLive): EstadoLive {
  if ((e.estado === "ao-vivo" || e.estado === "agendado") && e.titulo) {
    return { ...e, titulo: arrumar({ id: e.videoId, titulo: e.titulo, publicado: "" }).titulo };
  }
  return e;
}
