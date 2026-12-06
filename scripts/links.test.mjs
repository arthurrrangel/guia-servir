/* A PÁGINA DE LINKS (guiachurch.com/links) · 05/12/2026

   Os testes de verdade moram em scripts/links/*.test.ts (node:test, com os
   tipos tirados pelo próprio Node). Aqui eles são chamados um por um, e mais
   três conferências que não cabem neles:

     1. toda var(--x) da folha da página tem definição na própria folha (ela
        não carrega o app/site.css; um token sem definição derruba a
        declaração inteira, ver scripts/css-tokens.test.mjs);
     2. todo id de link usado na página tem destino (lib/links/servidor.ts);
     3. a página não fala com o YouTube nem com outro site no navegador: as
        capas vêm do /tv/capa da casa.

   Uso: node --import ./scripts/_ts.mjs scripts/links.test.mjs */
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

await import('./links/agenda.test.ts');
await import('./links/aovivo.test.ts');
await import('./links/cliques.test.ts');
await import('./links/destaques.test.ts');
await import('./links/tv-agendada.test.ts');
await import('./links/itens.test.ts');

const folha = readFileSync('components/links/links.css', 'utf8');
const pagina = readFileSync('components/links/PaginaLinks.tsx', 'utf8');

test('toda var() da folha tem definição nela mesma', () => {
  const definidos = new Set([...folha.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const usados = [...folha.matchAll(/var\((--[a-z0-9-]+)\s*(,)?/g)].filter((m) => !m[2]).map((m) => m[1]);
  const faltam = [...new Set(usados.filter((t) => !definidos.has(t)))];
  assert.deepEqual(faltam, []);
});

test('todo id de link da página tem destino, e id estranho não vira redirecionamento', async () => {
  const { ITENS_PADRAO, REDES } = await import('../lib/links/padrao.ts');
  const { destinoFixo, IDS_DA_TRANSMISSAO } = await import('../lib/links/destinos.ts');
  const ids = new Set([...pagina.matchAll(/(?:ir\(|id=\{|id: )"([a-z0-9-]+)"/g)].map((m) => m[1]));
  const especiais = new Set(['avisar', ...IDS_DA_TRANSMISSAO]);
  const conhecidos = new Set([...ITENS_PADRAO.map((i) => i.id), ...REDES.map((r) => r.id), ...especiais]);
  for (const id of ids) assert.ok(conhecidos.has(id), `link sem destino: ${id}`);
  assert.ok(ids.size >= 9, `achei poucos ids na página (${ids.size}): a conferência parou de ler`);

  assert.equal(destinoFixo('virada-2027'), '/virada');
  assert.equal(destinoFixo('como-chegar'), (await import('../lib/igreja.ts')).MAPA);
  assert.match(destinoFixo('avisar'), /^https:\/\/wa\.me\/\d+\?text=Oi/);
  for (const estranho of ['nao-existe', '../eu', 'https:', 'VIRADA-2027', '', 'a'.repeat(49), 'ao-vivo']) {
    assert.equal(destinoFixo(estranho), null, `id estranho virou destino: ${estranho}`);
  }
});

test('a página não pede nada fora da casa no navegador', () => {
  assert.doesNotMatch(pagina, /i\.ytimg\.com|img\.youtube\.com|youtube\.com\/embed|fonts\.googleapis/);
  assert.doesNotMatch(folha, /url\(\s*["']?https?:/);
});
