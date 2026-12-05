import { test } from "node:test";
import assert from "node:assert/strict";
import { montarPagina } from "../../lib/links/destaques.ts";
import type { EstadoLive } from "../../lib/links/aovivo.ts";
import { ENCONTROS, ITENS_PADRAO } from "../../lib/links/padrao.ts";
import type { Item, Pregacao } from "../../lib/links/tipos.ts";

// Dados reais do canal em 05/12/2026
const AGENDADA: EstadoLive = {
  estado: "agendado",
  videoId: "HXaDWD6AkxU",
  titulo: "Ceia do Senhor na Guia Church | 10h #aovivo",
  inicio: "2026-12-06T13:00:00.000Z",
  atrasado: false,
  fonte: "pagina",
};
const BERIT: Pregacao = {
  videoId: "ZGdLIgosZuA",
  titulo: "BERIT: QUE A TUA MÃO NUNCA ESQUEÇA QUEM A FORTALECEU",
  publicadoEm: "2026-11-30T05:48:10+00:00",
  href: "/tv/ZGdLIgosZuA",
};
const CEIA_GRAVADA: Pregacao = { videoId: "HXaDWD6AkxU", titulo: "Ceia do Senhor na Guia Church", publicadoEm: "2026-12-04T23:14:59+00:00", href: "/tv/HXaDWD6AkxU" };

// Sem a campanha da Virada: o comportamento de sempre da página
const SEM_CAMPANHA: Item[] = ITENS_PADRAO.map((i) => ({ ...i, fixado: false, tema: undefined }));

const pagina = (agora: string, live: EstadoLive, pregacao: Pregacao | null = BERIT, itens: Item[] = SEM_CAMPANHA) =>
  montarPagina({ itens, encontros: ENCONTROS, live, pregacao, agora: new Date(agora) });

const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
const todosIds = (p: ReturnType<typeof pagina>) => [...ids(p.destaques), ...p.grupos.flatMap((g) => ids(g.itens))];

test("sábado 18h20 (agora): Follow no topo, transmissão de amanhã em destaque, nada repetido", () => {
  const p = pagina("2026-12-05T21:20:00Z", AGENDADA);
  assert.equal(p.momento, "pre-culto");
  assert.equal(p.topo.tipo, "proximo");
  if (p.topo.tipo !== "proximo") return;
  assert.equal(p.topo.encontroId, "follow");
  assert.equal(p.topo.quando, "hoje, 19h");
  assert.equal(p.topo.contagem, "em 40 min");
  assert.equal(p.topo.live, null);
  assert.deepEqual(ids(p.destaques), ["transmissao", "cultos", "virada-2027"]);
  assert.equal(p.destaques[0]?.apoio, "Ao vivo amanhã, 10h");
  assert.equal(p.destaques[0]?.href, "/tv/HXaDWD6AkxU");
  assert.equal(todosIds(p).includes("follow"), false, "o Follow já está no topo");
  assert.equal(p.pregacao?.videoId, "ZGdLIgosZuA", "a última de verdade é o BERIT, não a agendada");
  const todos = todosIds(p);
  assert.equal(new Set(todos).size, todos.length, "nenhum item duas vezes");
});

test("domingo 8h30: Celebração no topo com a transmissão agendada junto; Como chegar só no topo", () => {
  const p = pagina("2026-12-06T11:30:00Z", AGENDADA);
  assert.equal(p.topo.tipo, "proximo");
  if (p.topo.tipo !== "proximo") return;
  assert.equal(p.topo.encontroId, "celebracao");
  assert.equal(p.topo.contagem, "em 1 h 30 min");
  assert.deepEqual(p.topo.live, { titulo: "Ceia do Senhor na Guia Church | 10h #aovivo", href: "/tv/HXaDWD6AkxU" });
  assert.deepEqual(ids(p.destaques), ["virada-2027", "primeira-vez"]);
  assert.equal(todosIds(p).includes("cultos"), false, "o link de cultos é o próprio topo");
  assert.equal(todosIds(p).includes("como-chegar"), false, "o topo já tem o botão Como chegar");
});

test("domingo 10h30 ao vivo: o topo é a live; a mesma transmissão não aparece como última mensagem", () => {
  const live: EstadoLive = { estado: "ao-vivo", videoId: "HXaDWD6AkxU", titulo: "Ceia do Senhor", desde: "2026-12-06T13:02:11Z", fonte: "pagina" };
  const p = pagina("2026-12-06T13:30:00Z", live, CEIA_GRAVADA);
  assert.equal(p.topo.tipo, "ao-vivo");
  assert.equal(p.pregacao, null);
  assert.deepEqual(ids(p.destaques), ["virada-2027", "ofertar"]);
});

test("domingo 10h30 com o YouTube fora: culto acontecendo, transmissão provável", () => {
  const p = pagina("2026-12-06T13:30:00Z", { estado: "provavel", encontroId: "celebracao", inicio: "2026-12-06T13:00:00Z", fonte: "horario" });
  assert.equal(p.topo.tipo, "culto-agora");
  if (p.topo.tipo === "culto-agora") assert.equal(p.topo.transmissao, "provavel");
});

test("domingo 13h: a mensagem de hoje no topo; a TV não se repete", () => {
  const p = pagina("2026-12-06T16:00:00Z", { estado: "fora", fonte: "pagina" }, CEIA_GRAVADA);
  assert.equal(p.momento, "pos-culto");
  assert.equal(p.tema, "casa");
  assert.equal(p.topo.tipo, "pregacao");
  assert.equal(p.pregacao, null);
  assert.equal(todosIds(p).includes("tv"), false);
});

test("quarta 15h: próximo culto é a Celebração de domingo; Pequena Guia sobe", () => {
  const p = pagina("2026-12-09T18:00:00Z", { estado: "fora", fonte: "pagina" });
  assert.equal(p.momento, "semana");
  assert.equal(p.topo.tipo, "proximo");
  if (p.topo.tipo !== "proximo") return;
  assert.equal(p.topo.encontroId, "celebracao");
  assert.equal(p.topo.quando, "domingo, 10h");
  assert.equal(p.topo.contagem, "em 4 dias");
  assert.equal(p.destaques[0]?.id, "pequena-guia");
});

test("29/12: a Virada toma o topo com contagem", () => {
  const p = pagina("2026-12-29T15:00:00Z", { estado: "fora", fonte: "pagina" });
  assert.equal(p.topo.tipo, "evento");
  if (p.topo.tipo !== "evento") return;
  assert.equal(p.topo.item.id, "virada-2027");
  assert.equal(p.topo.item.quando, "quinta, 19h30");
  assert.equal(p.topo.contagem, "em 2 dias");
});

test("1º de janeiro, 2h: a Virada acabou e sumiu sozinha", () => {
  const p = pagina("2027-01-01T05:00:00Z", { estado: "fora", fonte: "pagina" });
  assert.equal(todosIds(p).includes("virada-2027"), false);
  assert.equal(p.topo.tipo !== "evento" || p.topo.item.id !== "virada-2027", true);
});

test("campanha fixada toma o topo enquanto estiver no ar; depois sai", () => {
  const campanha: Item = {
    id: "natal-2026",
    tipo: "link",
    grupo: "eventos",
    titulo: "Culto de Natal",
    href: "/natal",
    prioridade: 50,
    fixado: true,
    publicarEm: "2026-12-10T00:00:00-03:00",
    expirarEm: "2026-12-26T00:00:00-03:00",
  };
  const itens = [...SEM_CAMPANHA, campanha];
  const antes = pagina("2026-12-09T18:00:00Z", { estado: "fora", fonte: "pagina" }, BERIT, itens);
  assert.equal(antes.topo.tipo, "proximo");
  const durante = pagina("2026-12-15T18:00:00Z", { estado: "fora", fonte: "pagina" }, BERIT, itens);
  assert.equal(durante.topo.tipo === "campanha" && durante.topo.item.id, "natal-2026");
  const depois = pagina("2026-12-27T18:00:00Z", { estado: "fora", fonte: "pagina" }, BERIT, itens);
  assert.equal(todosIds(depois).includes("natal-2026"), false);
});

test("ao vivo vence até campanha fixada", () => {
  const campanha: Item = { id: "c", tipo: "link", grupo: "eventos", titulo: "C", href: "/c", prioridade: 50, fixado: true };
  const live: EstadoLive = { estado: "ao-vivo", videoId: "v", titulo: "Live", desde: null, fonte: "api" };
  const p = pagina("2026-12-09T18:00:00Z", live, BERIT, [...SEM_CAMPANHA, campanha]);
  assert.equal(p.topo.tipo, "ao-vivo");
  assert.equal(p.destaques[0]?.id, "c", "a campanha cai para o primeiro destaque");
});

test("sem nada no banco a página ainda funciona (só encontros)", () => {
  const p = pagina("2026-12-09T18:00:00Z", { estado: "desconhecido", motivo: "x", fonte: "pagina" }, null, []);
  assert.equal(p.topo.tipo, "proximo");
  assert.deepEqual(p.destaques, []);
  assert.deepEqual(p.grupos, []);
});

test("toda saída do padrão tem destino e título, e nenhum id se repete", () => {
  const vistos = new Set<string>();
  for (const i of ITENS_PADRAO) {
    assert.ok(i.titulo && i.href, i.id);
    assert.ok(/^[a-z0-9-]+$/.test(i.id), `id fora do padrão: ${i.id}`);
    assert.equal(vistos.has(i.id), false, `id repetido: ${i.id}`);
    vistos.add(i.id);
  }
});

// ---------------------------------------------------------------- com a Virada fixada e a identidade do Ano Novo
const comVirada = (agora: string, live: EstadoLive, pregacao: Pregacao | null = BERIT) => pagina(agora, live, pregacao, ITENS_PADRAO);

test("Ano Novo, sábado 18h20: o Follow daqui a 40 min ainda é o topo; a Virada é o 1º destaque e veste a página", () => {
  const p = comVirada("2026-12-05T21:20:00Z", AGENDADA);
  assert.equal(p.tema, "virada-2027");
  assert.equal(p.topo.tipo === "proximo" && p.topo.encontroId, "follow");
  assert.deepEqual(ids(p.destaques), ["virada-2027", "transmissao", "cultos"]);
});

test("Ano Novo, quarta 15h: a Virada fixada toma o topo, com contagem", () => {
  const p = comVirada("2026-12-09T18:00:00Z", { estado: "fora", fonte: "pagina" });
  assert.equal(p.topo.tipo, "evento");
  if (p.topo.tipo !== "evento") return;
  assert.equal(p.topo.item.id, "virada-2027");
  assert.equal(p.topo.fixado, true);
  assert.equal(p.topo.contagem, "em 22 dias");
  assert.equal(todosIds(p).includes("virada-2027"), false);
});

test("Ano Novo, domingo 8h30: o culto de daqui a pouco vence a campanha", () => {
  const p = comVirada("2026-12-06T11:30:00Z", AGENDADA);
  assert.equal(p.topo.tipo === "proximo" && p.topo.encontroId, "celebracao");
  assert.equal(p.destaques[0]?.id, "virada-2027");
});

test("Ano Novo, domingo 10h30 ao vivo: a live no topo, a Virada logo abaixo", () => {
  const live: EstadoLive = { estado: "ao-vivo", videoId: "HXaDWD6AkxU", titulo: "Ceia do Senhor", desde: null, fonte: "pagina" };
  const p = comVirada("2026-12-06T13:30:00Z", live, CEIA_GRAVADA);
  assert.equal(p.topo.tipo, "ao-vivo");
  assert.equal(p.destaques[0]?.id, "virada-2027");
  assert.equal(p.tema, "virada-2027");
});

test("Ano Novo, domingo 13h: a campanha vence a mensagem pra rever, que fica em Acompanhe", () => {
  const p = comVirada("2026-12-06T16:00:00Z", { estado: "fora", fonte: "pagina" }, CEIA_GRAVADA);
  assert.equal(p.topo.tipo === "evento" && p.topo.item.id, "virada-2027");
  assert.equal(p.pregacao?.videoId, "HXaDWD6AkxU");
});

test("Ano Novo, 1º de janeiro 2h: a noite acabou, a Virada sai e a casa volta sozinha", () => {
  const p = comVirada("2027-01-01T05:00:00Z", { estado: "fora", fonte: "pagina" });
  assert.equal(p.tema, "casa");
  assert.equal(todosIds(p).includes("virada-2027"), false);
  // 1º/01/2027 é sexta: sem encontro com hora hoje, o topo é o principal (Celebração de domingo)
  assert.equal(p.topo.tipo === "proximo" && p.topo.encontroId, "celebracao");
});
