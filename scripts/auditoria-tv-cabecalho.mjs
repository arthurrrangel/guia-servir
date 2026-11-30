/* =============================================================================
   AUDITORIA · O CABEÇALHO DA GUIA CHURCH TV (30/11/2026)

   No computador, o cabeçalho da /tv tem o título à esquerda e a linha de apoio
   à direita. A coluna é da largura do player, e o player é do tamanho que cabe
   na primeira tela: numa janela baixa (a de um notebook de 1366 x 768 mostra
   uns 650 px) a coluna estreita e a linha de apoio não cabe mais ao lado do
   título. Aí ela SAI (app/(igreja)/tv/tv.css, as consultas @container tv-cab),
   em vez de descer para uma segunda linha e empurrar o player para fora da
   primeira tela. Ninguém corta texto: a caixa não esconde o que passa dela.

   As consultas medem com um número que depende do texto do título (quantos
   "em" ele ocupa). Se o título mudar e o número ficar para trás, a linha de
   apoio desce para baixo do título em algumas janelas. Esta auditoria pega:

   · em cada janela, a linha de apoio ou está AO LADO do título, em até duas
     linhas, ou não está; nunca embaixo dele;
   · o cabeçalho tem a altura da conta (não cresceu), não esconde o que passa
     dele, e nada vai além da largura da janela;
   · o player cabe inteiro na primeira tela (enquanto a coluna está acima do
     piso de 560 px; numa janela muito baixa ela para no piso e o player passa
     um pouco, de propósito, para não ficar minúsculo);
   · no fio da navalha: para cada largura, procura a altura em que a linha de
     apoio entra e confere as alturas vizinhas, de 1 em 1 px.
   Num dia comum e no domingo de manhã, com a chamada do ao vivo na tela.

   No fim imprime quanto o título mede, em "em" do corpo dele, que é o número
   para acertar nas consultas.

     PORTA=3700 node scripts/auditoria-tv-cabecalho.mjs
   ============================================================================= */
import { chromium } from 'playwright';
import { rotear } from './_rpc-mock.mjs';

const B = `http://localhost:${process.env.PORTA || 3000}`;
const LARGURAS = [1000, 1024, 1100, 1186, 1200, 1280, 1366, 1440, 1482, 1536, 1600, 1680, 1920, 2200, 2560];
const ALTURAS = [560, 600, 630, 657, 700, 720, 760, 800, 864, 900, 1000, 1080, 1200, 1440];
/* quarta à tarde; domingo às 10h15 de Brasília (o culto no ar) */
const DIAS = [['dia comum', '2026-12-02T18:00:00Z', false], ['domingo de manhã', '2026-12-06T13:15:00Z', true]];
const PISO = 560;

const nav = await chromium.launch();
const ruins = [];
let janelas = 0, comLinha = 0, semLinha = 0, noPiso = 0;
const medidas = new Set();

for (const [dia, relogio, comVivo] of DIAS) {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route('**', r => rotear(r, B));
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(relogio));
  await p.goto(B + '/tv', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(400);

  const medir = async (w, h) => {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(35);
    return p.evaluate(() => {
      const q = s => document.querySelector(s);
      const cabEl = q('.tv-cab'), le = q('.tv-cab .s-lead');
      const cab = cabEl.getBoundingClientRect(), t = q('.tv-titulo').getBoundingClientRect(), l = le.getBoundingClientRect(), pl = q('.tv-player').getBoundingClientRect();
      const visivel = getComputedStyle(le).display !== 'none';
      const lh = parseFloat(getComputedStyle(le).lineHeight) || 1;
      return {
        visivel, aoLado: visivel && l.top < t.bottom - 2 && l.left > t.right, linhas: visivel ? Math.round(l.height / lh) : 0, vao: visivel ? Math.round(l.left - t.right) : null,
        cab: cab.height, minimo: parseFloat(getComputedStyle(cabEl).minHeight), esconde: getComputedStyle(cabEl).overflow !== 'visible',
        col: cab.width, base: pl.bottom, alt: innerHeight, rolaH: document.documentElement.scrollWidth - innerWidth, vivo: !!q('.tv-vivo'),
        em: t.width / parseFloat(getComputedStyle(q('.tv-titulo')).fontSize),
      };
    });
  };
  const conferir = (w, h, m) => {
    janelas++; if (m.visivel) comLinha++; else semLinha++;
    medidas.add(m.em.toFixed(2));
    const e = [];
    if (comVivo && !m.vivo) e.push('a chamada do ao vivo não apareceu');
    if (m.visivel && !m.aoLado) e.push('a linha de apoio desceu para baixo do título');
    if (m.visivel && m.linhas > 2) e.push(`a linha de apoio em ${m.linhas} linhas`);
    if (m.visivel && m.aoLado && m.vao < 20) e.push(`só ${m.vao} px entre o título e a linha de apoio`);
    if (m.cab > m.minimo + 1) e.push(`o cabeçalho cresceu (${Math.round(m.cab)} px, a conta dá ${Math.round(m.minimo)})`);
    if (m.esconde) e.push('o cabeçalho esconde o que passa dele (corta texto com o espaçamento da WCAG 1.4.12)');
    if (m.rolaH > 0) e.push(`a página passa ${m.rolaH} px da largura`);
    if (m.col <= PISO + 0.5) noPiso++;
    else if (m.base > m.alt + 0.5) e.push(`o player passa ${Math.round(m.base - m.alt)} px da primeira tela`);
    if (e.length) ruins.push(`${dia} ${w}x${h}: ${e.join('; ')}`);
  };

  /* a grade de janelas */
  for (const w of LARGURAS) for (const h of ALTURAS) conferir(w, h, await medir(w, h));

  /* o fio da navalha: a altura em que a linha de apoio entra, e as vizinhas */
  const viradas = [];
  for (const w of LARGURAS) {
    let a = 520, b = 1500;
    if ((await medir(w, a)).visivel || !(await medir(w, b)).visivel) { viradas.push(`${w}: não vira`); continue; }
    while (b - a > 1) { const m = Math.floor((a + b) / 2); if ((await medir(w, m)).visivel) b = m; else a = m; }
    viradas.push(`${w}: ${b}`);
    for (let h = b - 4; h <= b + 4; h++) conferir(w, h, await medir(w, h));
  }
  console.log(`${dia}: a linha de apoio entra a partir da altura (por largura) ${viradas.join(' · ')}`);
  await ctx.close();
}
await nav.close();

console.log(`\n${janelas} janelas: ${comLinha} com a linha de apoio ao lado do título, ${semLinha} sem ela; ${noPiso} com a coluna no piso de ${PISO} px`);
console.log(`o título mede ${[...medidas].sort().join(' a ')} em do corpo dele (app/(igreja)/tv/tv.css: a consulta soma 1 em do vão e uma folga)`);
if (ruins.length) { console.log('\n' + ruins.join('\n') + `\n\n${ruins.length} janela(s) com problema`); process.exit(1); }
console.log('o cabeçalho da TV está certo em todas: a linha de apoio ao lado do título ou fora, nunca embaixo, e o player inteiro na primeira tela');
