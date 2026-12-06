// O painel da página de links (migração 124): o que o banco pode mudar, e como isso se junta
// com os links do código. O banco não é confiável aqui: campo torto não pode quebrar a página
// nem abrir um redirecionamento para fora.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicar, diferenca, enderecoValido, itensDoPainel, juntarItens, lerDados } from "../../lib/links/itens.ts";
import { ITENS_PADRAO, ENCONTROS } from "../../lib/links/padrao.ts";
import { montarPagina } from "../../lib/links/destaques.ts";
import type { Item } from "../../lib/links/tipos.ts";

const base = (id: string) => ITENS_PADRAO.find((i) => i.id === id)!;

test("endereço: só caminho da casa ou https", () => {
  for (const ok of ["/virada", "/", "/cultos#primeira-vez", "https://wa.me/5521972976946?text=Oi", "https://flic.kr/ps/487jLr"]) {
    assert.ok(enderecoValido(ok), `recusou ${ok}`);
  }
  for (const mal of ["javascript:alert(1)", "JavaScript:alert(1)", "http://guiachurch.com", "//evil.com", "/\\evil.com", "data:text/html,oi",
    "https://ana:senha@evil.com", " https://a.com/x y", "", "https://" + "a".repeat(600) + ".com", "https://localhost", "mailto:a@b.com"]) {
    assert.equal(enderecoValido(mal), undefined, `aceitou ${mal}`);
  }
});

test("lerDados: o que vale entra, o torto vira aviso, null apaga só o opcional", () => {
  const { campos, avisos } = lerDados({
    titulo: "  Culto   de Natal ",
    apoio: null,
    href: "javascript:alert(1)",
    prioridade: 101,
    ativo: false,
    grupo: "eventos",
    titulo2: "ignorado",
    evento: { inicio: "2026-12-24T19:00:00-03:00", rotulo: null, local: 42 },
    janelaDestaque: { dias: [6, 6, 0, 9], de: "08:00", ate: "25:00" },
    titulo_: 1,
  });
  assert.equal(campos.titulo, "Culto de Natal");
  assert.equal(campos.apoio, null);
  assert.equal(campos.href, undefined);
  assert.equal(campos.prioridade, undefined);
  assert.equal(campos.ativo, false);
  assert.deepEqual(campos.evento, { inicio: "2026-12-24T22:00:00.000Z", rotulo: null });
  assert.deepEqual(campos.janelaDestaque, { dias: [0, 6], de: "08:00" });
  assert.ok(avisos.includes("href inválido"));
  assert.ok(avisos.includes("prioridade inválido"));
  assert.ok(avisos.includes("evento.local inválido"));
  assert.deepEqual(lerDados({ titulo: null }).avisos, ["titulo não pode ficar vazio"]);
  assert.deepEqual(lerDados("x").avisos, ["dados que não são um objeto"]);
});

test("juntar: a linha muda só o que diz; o resto segue o código", () => {
  const itens = juntarItens(ITENS_PADRAO, [
    { id: "cultos", dados: { titulo: "Nossos cultos", apoio: null }, ordem: null, apagado: false },
    { id: "fotos", dados: {}, ordem: null, apagado: true },
    { id: "como-chegar", dados: { href: "javascript:alert(1)" }, ordem: 3, apagado: false },
  ]);
  const cultos = itens.find((i) => i.id === "cultos")!;
  assert.equal(cultos.titulo, "Nossos cultos");
  assert.equal(cultos.apoio, undefined);
  assert.equal(cultos.href, base("cultos").href);
  assert.equal(itens.some((i) => i.id === "fotos"), false, "o oculto apareceu");
  const mapa = itens.find((i) => i.id === "como-chegar")!;
  assert.equal(mapa.href, base("como-chegar").href, "o endereço torto passou");
  assert.equal(mapa.ordem, 3);
  assert.equal(itens.length, ITENS_PADRAO.length - 1);
});

test("juntar: link criado no painel só entra completo", () => {
  const itens = juntarItens(ITENS_PADRAO, [
    { id: "natal", dados: { titulo: "Culto de Natal", href: "/eventos", grupo: "eventos", evento: { inicio: "2026-12-24T19:00:00-03:00" } }, ordem: null, apagado: false },
    { id: "sem-endereco", dados: { titulo: "Quebrado", grupo: "participe" }, ordem: null, apagado: false },
    { id: "SEM-REGRA", dados: { titulo: "Id torto", href: "/", grupo: "participe" }, ordem: null, apagado: false },
    { id: "apagado", dados: { titulo: "Some", href: "/", grupo: "participe" }, ordem: null, apagado: true },
  ]);
  const natal = itens.find((i) => i.id === "natal")!;
  assert.equal(natal.tipo, "evento");
  assert.equal(natal.icone, "evento");
  assert.equal(natal.prioridade, 50);
  for (const id of ["sem-endereco", "SEM-REGRA", "apagado"]) assert.equal(itens.some((i) => i.id === id), false, `${id} entrou`);
});

test("evento: mudar o rótulo não apaga o início; tirar o evento vira link", () => {
  const fc = aplicar(base("follow-camp-2027"), { evento: { rotulo: "5 a 10/02" } });
  assert.equal(fc.evento?.rotulo, "5 a 10/02");
  assert.equal(fc.evento?.inicio, base("follow-camp-2027").evento?.inicio);
  const semEvento = aplicar(base("follow-camp-2027"), { evento: null });
  assert.equal(semEvento.evento, undefined);
  assert.equal(semEvento.tipo, "link");
});

test("painel: marca o que é do código, o que mudou, o novo e o incompleto", () => {
  const p = itensDoPainel(ITENS_PADRAO, [
    { id: "cultos", dados: { titulo: "Nossos cultos" }, ordem: null, apagado: false },
    { id: "fotos", dados: {}, ordem: null, apagado: true },
    { id: "natal", dados: { titulo: "Culto de Natal", href: "/eventos", grupo: "eventos" }, ordem: 0, apagado: false },
    { id: "quebrado", dados: { titulo: "Quebrado" }, ordem: null, apagado: false },
  ]);
  const de = (id: string) => p.find((x) => x.item.id === id)!;
  assert.equal(de("cultos").origem, "editado");
  assert.equal(de("ofertar").origem, "padrao");
  assert.equal(de("fotos").oculto, true);
  assert.equal(de("fotos").origem, "padrao", "ocultar sem mudar nada não é edição");
  assert.equal(de("natal").origem, "novo");
  assert.equal(de("natal").item.ordem, 0);
  assert.equal(de("quebrado").incompleto, true);
});

test("diferença: o painel só grava o que mudou", () => {
  const cultos = base("cultos");
  assert.deepEqual(diferenca(cultos, { ...cultos }), {});
  assert.deepEqual(diferenca(cultos, { ...cultos, titulo: "Nossos cultos", ativo: false }), { titulo: "Nossos cultos", ativo: false });
  const semApoio: Item = { ...cultos };
  delete semApoio.apoio;
  assert.deepEqual(diferenca(cultos, semApoio), { apoio: null });
  const fc = base("follow-camp-2027");
  assert.deepEqual(diferenca(fc, { ...fc, evento: { ...fc.evento!, rotulo: "5 a 10/02" } }), { evento: { rotulo: "5 a 10/02" } });
  /* e o que a diferença grava, lido de volta, reconstrói o link editado */
  const editado = { ...fc, titulo: "FC 2027", evento: { ...fc.evento!, rotulo: "5 a 10/02" } };
  assert.deepEqual(aplicar(fc, lerDados(diferenca(fc, editado)).campos), editado);
});

test("a página respeita a ordem de quem reordenou, dentro do grupo", () => {
  const agora = new Date("2026-12-08T15:00:00Z"); // terça
  const itens = juntarItens(ITENS_PADRAO, [
    { id: "quem-somos", dados: {}, ordem: 0, apagado: false },
    { id: "primeira-vez", dados: {}, ordem: 1, apagado: false },
    { id: "como-chegar", dados: {}, ordem: 2, apagado: false },
    { id: "cultos", dados: {}, ordem: 3, apagado: false },
  ]);
  const p = montarPagina({ itens, encontros: ENCONTROS, live: { estado: "fora", fonte: "pagina" }, pregacao: null, agora });
  const comece = p.grupos.find((g) => g.grupo === "comece");
  assert.ok(comece);
  const ids = comece.itens.map((i) => i.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => ["quem-somos", "primeira-vez", "como-chegar", "cultos"].indexOf(a) - ["quem-somos", "primeira-vez", "como-chegar", "cultos"].indexOf(b)));
  assert.equal(ids[0], "quem-somos");
});
