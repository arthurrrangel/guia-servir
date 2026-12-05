import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  consultarLiveApi,
  consultarLivePagina,
  estadoDaLive,
  estadoPorHorario,
  extrairJsonApos,
  lerPaginaLive,
  lerRespostaApi,
} from "../../lib/links/aovivo.ts";
import { ENCONTROS } from "../../lib/links/padrao.ts";

const CANAL = "UCm1qdhlySyNhwim44o1c_Gw";
const fx = (nome: string) => readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), "utf8");
// 05/12/2026, 18h20 em Brasília: a hora da captura real
const SABADO_18H20 = new Date("2026-12-05T21:20:00Z");

test("captura real de 05/12: transmissão agendada não é ao vivo, mesmo com isLive:true solto no HTML", () => {
  const e = lerPaginaLive(fx("live-agendado-real-05-12.html"), CANAL, SABADO_18H20);
  assert.equal(e.estado, "agendado");
  if (e.estado !== "agendado") return;
  assert.equal(e.videoId, "HXaDWD6AkxU");
  assert.equal(e.titulo, "Ceia do Senhor na Guia Church | 10h #aovivo");
  assert.equal(e.inicio, "2026-12-06T13:00:00.000Z"); // domingo, 10h em Brasília
  assert.equal(e.atrasado, false);
});

test("captura real de 05/12: canal sem live nem agendamento cai na página do canal → fora", () => {
  assert.deepEqual(lerPaginaLive(fx("live-fora-real-05-12.html"), "UCxxxxxxxxxxxxxxxxxxxxxx", SABADO_18H20), {
    estado: "fora",
    fonte: "pagina",
  });
});

test("ao vivo (reconstruído; a trocar pela captura de domingo 10h)", () => {
  const e = lerPaginaLive(fx("live-aovivo-reconstruido.html"), CANAL, new Date("2026-12-06T13:30:00Z"));
  assert.equal(e.estado, "ao-vivo");
  if (e.estado === "ao-vivo") assert.equal(e.desde, "2026-12-06T13:02:11+00:00");
});

test("transmissão que terminou e a /live ainda aponta para ela → fora", () => {
  assert.equal(lerPaginaLive(fx("live-terminou-reconstruido.html"), CANAL, new Date("2026-12-06T15:10:00Z")).estado, "fora");
});

test("agendado com 30 min de atraso continua (começa em instantes); com 3 h some", () => {
  const html = fx("live-agendado-real-05-12.html");
  const atraso = lerPaginaLive(html, CANAL, new Date("2026-12-06T13:30:00Z"));
  assert.equal(atraso.estado, "agendado");
  if (atraso.estado === "agendado") assert.equal(atraso.atrasado, true);
  assert.equal(lerPaginaLive(html, CANAL, new Date("2026-12-06T16:01:00Z")).estado, "fora");
});

test("vídeo de outro canal não é aceito", () => {
  const e = lerPaginaLive(fx("live-agendado-real-05-12.html"), "UCoutrocanalxxxxxxxxxxxx", SABADO_18H20);
  assert.equal(e.estado, "desconhecido");
});

test("página de consentimento e resposta vazia viram desconhecido (e a reserva assume)", () => {
  assert.equal(lerPaginaLive(fx("live-consentimento.html"), CANAL).estado, "desconhecido");
  assert.equal(lerPaginaLive("", CANAL).estado, "desconhecido");
});

test("extrairJsonApos respeita chaves e aspas escapadas dentro de strings", () => {
  const html = 'x var ytInitialPlayerResponse = {"a":"{nao fecha}","b":"aspas \\" e barra \\\\","c":{"d":1}};var z={}';
  assert.deepEqual(extrairJsonApos(html, ["ytInitialPlayerResponse = "]), {
    a: "{nao fecha}",
    b: 'aspas " e barra \\',
    c: { d: 1 },
  });
  assert.equal(extrairJsonApos("nada aqui", ["ytInitialPlayerResponse = "]), null);
  assert.equal(extrairJsonApos('ytInitialPlayerResponse = {"quebrado": }', ["ytInitialPlayerResponse = "]), null);
});

test("API: live vence agendado; agendado mais próximo vence; terminado e velho somem", () => {
  const agora = new Date("2026-12-06T12:00:00Z");
  assert.equal(
    lerRespostaApi(
      [
        { id: "A", snippet: { liveBroadcastContent: "upcoming", channelId: CANAL }, liveStreamingDetails: { scheduledStartTime: "2026-12-06T13:00:00Z" } },
        { id: "B", snippet: { liveBroadcastContent: "live", channelId: CANAL, title: "Follow" }, liveStreamingDetails: { actualStartTime: "2026-12-06T11:55:00Z" } },
      ],
      CANAL,
      agora,
    ).estado,
    "ao-vivo",
  );
  const ag = lerRespostaApi(
    [
      { id: "LONGE", snippet: { liveBroadcastContent: "upcoming" }, liveStreamingDetails: { scheduledStartTime: "2026-12-13T13:00:00Z" } },
      { id: "PERTO", snippet: { liveBroadcastContent: "upcoming" }, liveStreamingDetails: { scheduledStartTime: "2026-12-06T13:00:00Z" } },
      { id: "VELHO", snippet: { liveBroadcastContent: "upcoming" }, liveStreamingDetails: { scheduledStartTime: "2026-11-29T13:00:00Z" } },
    ],
    CANAL,
    agora,
  );
  assert.equal(ag.estado === "agendado" && ag.videoId, "PERTO");
  assert.equal(lerRespostaApi([{ id: "X", snippet: { liveBroadcastContent: "none" } }], CANAL, agora).estado, "fora");
});

test("API: monta as duas chamadas certas e lê a resposta", async () => {
  const chamadas: string[] = [];
  const fetchFn = async (url: string) => {
    chamadas.push(url.replace(/key=[^&]+/, "key=***"));
    if (url.includes("playlistItems")) return Response.json({ items: [{ contentDetails: { videoId: "HXaDWD6AkxU" } }] });
    return Response.json({
      items: [
        {
          id: "HXaDWD6AkxU",
          snippet: { liveBroadcastContent: "upcoming", title: "Ceia", channelId: CANAL },
          liveStreamingDetails: { scheduledStartTime: "2026-12-06T13:00:00Z" },
        },
      ],
    });
  };
  const e = await consultarLiveApi(CANAL, "chave-teste", { fetchFn, agora: SABADO_18H20 });
  assert.equal(e.estado, "agendado");
  assert.match(chamadas[0] ?? "", /playlistId=UULVm1qdhlySyNhwim44o1c_Gw/);
  assert.match(chamadas[1] ?? "", /videos\?part=snippet,liveStreamingDetails&id=HXaDWD6AkxU/);
});

test("reserva: fora do ar, a página falha e o horário assume; sem culto, fora", async () => {
  const quebrado = async () => {
    throw new TypeError("fetch failed");
  };
  // Domingo 10h30: Celebração acontecendo
  const dom = await estadoDaLive({ canalId: CANAL, encontros: ENCONTROS, agora: new Date("2026-12-06T13:30:00Z"), fetchFn: quebrado });
  assert.equal(dom.estado, "provavel");
  assert.equal(dom.fonte, "horario");
  // Quarta 15h: nada
  const qua = await estadoDaLive({ canalId: CANAL, encontros: ENCONTROS, agora: new Date("2026-12-09T18:00:00Z"), fetchFn: quebrado });
  assert.equal(qua.estado, "fora");
});

test("API com erro cai para a página; a página responde", async () => {
  const fetchFn = async (url: string) => {
    if (url.includes("googleapis")) return new Response("quota", { status: 403 });
    return new Response(fx("live-agendado-real-05-12.html"), { status: 200 });
  };
  const e = await estadoDaLive({ canalId: CANAL, encontros: ENCONTROS, chaveApi: "x", agora: SABADO_18H20, fetchFn });
  assert.equal(e.estado, "agendado");
  assert.equal(e.fonte, "pagina");
});

test("página demorando mais que o limite: aborta e a reserva assume", async () => {
  const lento = (_url: string, init?: RequestInit) =>
    new Promise<Response>((_, rejeita) => {
      init?.signal?.addEventListener("abort", () => rejeita(Object.assign(new Error("abortado"), { name: "AbortError" })));
    });
  const e = await consultarLivePagina(CANAL, { fetchFn: lento, timeoutMs: 50 });
  assert.deepEqual(e, { estado: "desconhecido", motivo: "AbortError", fonte: "pagina" });
});

test("estadoPorHorario só considera encontros transmitidos", () => {
  // Terça 20h: Pequenas Guias (não transmitidas) → fora
  assert.equal(estadoPorHorario(ENCONTROS, new Date("2026-12-08T23:00:00Z")).estado, "fora");
});

test("o título da transmissão chega como o /tv escreve", async () => {
  const { tituloDaCasa } = await import("../../lib/links/aovivo.ts");
  const e = tituloDaCasa({ estado: "agendado", videoId: "HXaDWD6AkxU", titulo: "Ceia do Senhor na Guia Church | 10h #aovivo", inicio: "2026-12-06T13:00:00.000Z", atrasado: false, fonte: "pagina" });
  assert.equal(e.estado === "agendado" && e.titulo, "Ceia do Senhor na Guia Church");
  const fora = { estado: "fora" as const, fonte: "pagina" as const };
  assert.deepEqual(tituloDaCasa(fora), fora);
});
