// A transmissão agendada não é mensagem (lib/site/tv.ts, pareceAgendada), com o feed REAL do
// canal capturado em 05/12/2026 às 18h20: a 1ª entrada era a Ceia de domingo, criada na véspera,
// com 0 visualizações. O /tv a mostrava como "A mais recente" 15 horas antes de começar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arrumar, lerFeed, pareceAgendada } from "../../lib/site/tv.ts";

const xml = readFileSync(new URL("./fixtures/feed-uulv-real-05-12.xml", import.meta.url), "utf8");
const SAB = new Date("2026-12-05T21:20:00Z");

test("o feed real: 4 entradas e as visualizações de cada uma", () => {
  const e = lerFeed(xml);
  assert.equal(e.length, 4);
  assert.equal(e[0]?.id, "HXaDWD6AkxU");
  assert.equal(e[0]?.visualizacoes, 0);
  assert.equal(e[1]?.visualizacoes, 395);
});

test("o erro do /tv de 05/12: a agendada sai da lista e a última vira a de verdade", () => {
  const e = lerFeed(xml);
  assert.equal(pareceAgendada(e[0]!, SAB), true);
  const lista = e.filter((b) => !pareceAgendada(b, SAB));
  assert.equal(lista[0]?.id, "ZGdLIgosZuA");
  assert.equal(lista.length, 3);
});

test("depois do culto a gravação tem visualizações e volta a ser a mais recente", () => {
  const depois = lerFeed(xml.replace('views="0"', 'views="412"'));
  assert.equal(depois.filter((b) => pareceAgendada(b, new Date("2026-12-06T16:00:00Z"))).length, 0);
  assert.equal(depois[0]?.id, "HXaDWD6AkxU");
});

test("vídeo antigo com 0 visualizações e feed sem o número não são confundidos", () => {
  assert.equal(pareceAgendada({ id: "x", titulo: "", publicado: "2026-01-01T00:00:00Z", visualizacoes: 0 }, SAB), false);
  assert.equal(pareceAgendada({ id: "x", titulo: "", publicado: "2026-12-04T00:00:00Z" }, SAB), false);
});

test("o título da agendada sai limpo (sem hora e sem hashtag)", () => {
  const m = arrumar(lerFeed(xml)[0]!);
  assert.doesNotMatch(m.titulo, /#|\|\s*10h/i);
});
