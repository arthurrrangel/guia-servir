import { test } from "node:test";
import assert from "node:assert/strict";
import { contagem, momentoDaSemana, proximaOcorrencia, proximoEncontro } from "../../lib/links/agenda.ts";
import { dataSP, diasAte, partesSP, quandoCurto } from "../../lib/links/tempo.ts";
import { dentroDaJanela, motivoOculto, proximaVirada } from "../../lib/links/janelas.ts";
import { ENCONTROS } from "../../lib/links/padrao.ts";
import type { Item } from "../../lib/links/tipos.ts";

const enc = (id: string) => ENCONTROS.find((e) => e.id === id)!;

test("relógio de Brasília, não o do servidor", () => {
  const p = partesSP(new Date("2026-12-06T02:30:00Z")); // sábado 23h30 em Brasília
  assert.deepEqual(p, { ano: 2026, mes: 12, dia: 5, hora: 23, minuto: 30, diaSemana: 6 });
  assert.equal(dataSP(2026, 12, 6, 10, 0).toISOString(), "2026-12-06T13:00:00.000Z");
  assert.equal(dataSP(2026, 12, 32, 0, 0).toISOString(), "2027-01-01T03:00:00.000Z"); // dia 32 vira 1º de janeiro
  assert.equal(diasAte(new Date("2026-12-06T02:59:00Z"), new Date("2026-12-05T21:00:00Z")), 0); // ainda sábado
  assert.equal(diasAte(new Date("2026-12-06T03:00:00Z"), new Date("2026-12-05T21:00:00Z")), 1); // domingo
});

test("quandoCurto", () => {
  const sab = new Date("2026-12-05T21:20:00Z");
  assert.equal(quandoCurto(new Date("2026-12-05T22:00:00Z"), sab), "hoje, 19h");
  assert.equal(quandoCurto(new Date("2026-12-06T13:00:00Z"), sab), "amanhã, 10h");
  assert.equal(quandoCurto(new Date("2026-12-09T23:30:00Z"), sab), "quarta, 20h30");
  assert.equal(quandoCurto(new Date("2026-12-31T22:30:00Z"), sab), "31/12, 19h30");
});

test("próxima Celebração e o Follow de hoje", () => {
  const sab = new Date("2026-12-05T21:20:00Z"); // sábado 18h20
  const cel = proximaOcorrencia(enc("celebracao"), sab)!;
  assert.equal(cel.inicio.toISOString(), "2026-12-06T13:00:00.000Z");
  assert.equal(cel.acontecendo, false);
  const fol = proximaOcorrencia(enc("follow"), sab)!;
  assert.equal(fol.inicio.toISOString(), "2026-12-05T22:00:00.000Z");
  // Domingo 10h30: a Celebração está acontecendo
  const dom = proximaOcorrencia(enc("celebracao"), new Date("2026-12-06T13:30:00Z"))!;
  assert.equal(dom.acontecendo, true);
  // Domingo 11h31: acabou, a próxima é no outro domingo
  assert.equal(proximaOcorrencia(enc("celebracao"), new Date("2026-12-06T14:31:00Z"))!.inicio.toISOString(), "2026-12-13T13:00:00.000Z");
});

test("Pequenas Guias: encontro de dia inteiro, terça a quinta", () => {
  const seg = new Date("2026-12-07T15:00:00Z");
  const pg = proximaOcorrencia(enc("pequena-guia"), seg)!;
  assert.equal(partesSP(pg.inicio).diaSemana, 2);
  const ter = proximaOcorrencia(enc("pequena-guia"), new Date("2026-12-08T15:00:00Z"))!;
  assert.equal(ter.acontecendo, true);
});

test("proximoEncontro: acontecendo vence; senão o mais cedo", () => {
  const sab = new Date("2026-12-05T21:20:00Z");
  assert.equal(proximoEncontro(ENCONTROS, sab, (e) => Boolean(e.hora))!.encontro.id, "follow");
  assert.equal(proximoEncontro(ENCONTROS, new Date("2026-12-06T13:30:00Z"))!.encontro.id, "celebracao");
});

test("momento da semana", () => {
  assert.equal(momentoDaSemana(ENCONTROS, new Date("2026-12-05T21:20:00Z")).chave, "pre-culto"); // 40 min do Follow
  assert.equal(momentoDaSemana(ENCONTROS, new Date("2026-12-05T23:00:00Z")).chave, "culto-agora"); // Follow 20h
  assert.equal(momentoDaSemana(ENCONTROS, new Date("2026-12-06T11:30:00Z")).chave, "pre-culto"); // domingo 8h30
  assert.equal(momentoDaSemana(ENCONTROS, new Date("2026-12-06T13:30:00Z")).chave, "culto-agora"); // domingo 10h30
  const pos = momentoDaSemana(ENCONTROS, new Date("2026-12-06T16:00:00Z")); // domingo 13h
  assert.equal(pos.chave, "pos-culto");
  assert.equal(pos.terminou?.encontro.id, "celebracao");
  assert.equal(momentoDaSemana(ENCONTROS, new Date("2026-12-09T18:00:00Z")).chave, "semana"); // quarta 15h
});

test("contagem", () => {
  const agora = new Date("2026-12-05T21:20:00Z");
  assert.equal(contagem(new Date("2026-12-05T22:00:00Z"), agora).texto, "em 40 min");
  assert.equal(contagem(new Date("2026-12-06T13:00:00Z"), agora).texto, "em 15 h 40 min");
  assert.equal(contagem(new Date("2026-12-31T22:30:00Z"), agora).texto, "em 26 dias");
  assert.equal(contagem(new Date("2026-12-05T21:00:00Z"), agora).texto, "agora");
});

test("janelas, inclusive passando da meia-noite", () => {
  const sab20h = new Date("2026-12-05T23:00:00Z");
  const dom1h = new Date("2026-12-06T04:00:00Z");
  const dom3h = new Date("2026-12-06T06:00:00Z");
  const noite = { dias: [6], de: "18:00", ate: "02:00" };
  assert.equal(dentroDaJanela(noite, sab20h), true);
  assert.equal(dentroDaJanela(noite, dom1h), true); // madrugada do sábado
  assert.equal(dentroDaJanela(noite, dom3h), false);
  assert.equal(dentroDaJanela({ dias: [0], de: "08:00", ate: "12:00" }, new Date("2026-12-06T11:30:00Z")), true);
  assert.equal(dentroDaJanela({ dias: [0], de: "08:00", ate: "12:00" }, sab20h), false);
  assert.equal(dentroDaJanela(undefined, sab20h), true);
});

const cha: Item = {
  id: "cha-de-mulheres",
  tipo: "evento",
  grupo: "eventos",
  titulo: "Chá de Mulheres 28.11 | Guia Blush",
  href: "https://forms.gle/ftXV6sczC1tKM5r38",
  prioridade: 80,
  evento: { inicio: "2026-11-28T16:00:00-03:00" },
};

test("o caso do Linktree: evento de 28/11 some sozinho; no dia, aparece", () => {
  assert.equal(motivoOculto(cha, new Date("2026-12-05T21:20:00Z")), "evento-encerrado");
  assert.equal(motivoOculto(cha, new Date("2026-11-28T17:00:00Z")), null);
  assert.equal(motivoOculto(cha, new Date("2026-11-28T22:00:00Z")), "evento-encerrado"); // 3 h depois do início
});

test("publicação, expiração, inativo, data quebrada", () => {
  const base: Item = { id: "x", tipo: "link", grupo: "comece", titulo: "x", href: "/", prioridade: 1 };
  const agora = new Date("2026-12-05T21:20:00Z");
  assert.equal(motivoOculto({ ...base, ativo: false }, agora), "inativo");
  assert.equal(motivoOculto({ ...base, publicarEm: "2026-12-06T00:00:00-03:00" }, agora), "antes-de-publicar");
  assert.equal(motivoOculto({ ...base, expirarEm: "2026-12-05T18:00:00-03:00" }, agora), "expirado");
  assert.equal(motivoOculto({ ...base, expirarEm: "amanhã" }, agora), "data-invalida");
  assert.equal(motivoOculto({ ...base, janela: { dias: [0] } }, agora), "fora-da-janela");
  assert.equal(motivoOculto(base, agora), null);
});

test("proximaVirada: o cache não pode segurar um item depois que ele vence", () => {
  const agora = new Date("2026-12-05T21:20:00Z");
  const v = proximaVirada([cha, { ...cha, id: "y", evento: { inicio: "2026-12-31T19:30:00-03:00", fim: "2027-01-01T01:00:00-03:00" } }], agora);
  assert.equal(v?.toISOString(), "2026-12-31T22:30:00.000Z");
});
