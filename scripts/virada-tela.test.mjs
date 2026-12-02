/* A VIRADA 2027, NA TELA — 21/11/2026.

   A regra da reserva está em scripts/virada.test.mjs; esta bateria confere o
   que a pessoa vê em guiachurch.com/virada, no app de desenvolvimento, com a
   internet cortada (as respostas da rota /api/virada são inventadas aqui,
   uma por cena):
     · a primeira tela: a data, o lugar, a promessa e as duas chamadas, sem
       rolar, no computador e no celular; nada vaza para o lado;
     · a identidade da noite (02/12/2026, ApVirada.pdf): a abertura é a arte
       (o "2027", a pílula da data, os fogos em traço), a página fica no creme
       e no marrom, sem a serifa da casa, e as outras páginas não mudam;
     · a programação com as oito horas e a declaração de 2027; as perguntas;
     · o formulário: em branco aponta o nome; com tudo certo e o banco
       gravando, "Lugar reservado"; com o banco fora, "Falta um toque" e o
       WhatsApp com a reserva escrita; com as vagas esgotadas, a página já
       abre na lista de espera;
     · o QR: /v27 leva à página; e guiaservir.com/virada leva ao guiachurch;
     · o painel da administração (/demandas/admin/virada) com reservas de
       mentira: números, lista e a planilha.
   Roda com BASE=http://127.0.0.1:3500 node scripts/virada-tela.test.mjs */
import { chromium } from 'playwright';
import { chromeDoContainer } from './medida-celular.mjs';
import { mkdirSync } from 'node:fs';
import { request as pedirHttp } from 'node:http';
const BASE = process.env.BASE || 'http://127.0.0.1:3500';
const OUT = process.env.OUT || '/tmp/virada-tela';
mkdirSync(OUT, { recursive: true });
const esperar = ms => new Promise(r => setTimeout(r, ms));
let falhas = 0, feitas = 0;
const ok = (c, nome, extra = '') => { feitas++; if (!c) falhas++; console.log(`  ${c ? 'ok ' : 'FALHOU'} ${nome}${!c && extra ? '\n      ' + extra : ''}`); };
const nav = await chromium.launch({ executablePath: chromeDoContainer() });

/* cada cena responde a rota da reserva do seu jeito; o resto da internet é cortado */
async function ctx(w, h, toque, cena = {}) {
  const c = await nav.newContext({ viewport: { width: w, height: h }, isMobile: toque, hasTouch: toque, deviceScaleFactor: 1 });
  await c.route('**', async r => {
    const u = r.request().url();
    if (u.startsWith(BASE + '/api/virada')) {
      const corpo = r.request().method() === 'GET' ? (cena.get ?? { aberta: true, restantes: null }) : cena.post;
      if (!corpo) return r.continue();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) });
    }
    if (u.includes('/rest/v1/rpc/')) {
      const fn = u.split('/rpc/')[1].split('?')[0];
      const corpo = cena.rpc?.[fn];
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo ?? []) });
    }
    return u.startsWith(BASE) ? r.continue() : r.abort();
  });
  return c;
}
/* O CONTRASTE DA ABERTURA, MEDIDO NO FUNDO DE VERDADE (02/12/2026). O fundo ali é a arte em
   degradê, e conta de cor contra cor não vale: apaga-se a letra, fotografa-se a tela e mede-se
   cada linha de texto contra a cor da letra, no pior ponto. Texto grande (24 px, ou 18,66 em
   Bold) pede 3:1; o resto, 4,5:1. Devolve o que ficou abaixo */
async function contrasteDaAbertura(p) {
  const alvos = await p.evaluate(() => {
    const sai = [];
    for (const sel of ['#t-vr', '.vr-abertura .s-lead', '.vr-abertura .s-micro', '.vr-abertura .vr-selo', '.vr-abertura .vr-data', '.vr-abertura .s-pil.vr-ouro', '.vr-abertura .s-pil.contorno']) {
      const e = document.querySelector(sel);
      if (!e || getComputedStyle(e).display === 'none') continue;
      const caixas = [], tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        const pai = n.parentElement, cs = getComputedStyle(pai);
        if (!n.textContent.trim() || cs.display === 'none' || pai.closest('.so-leitor, .s-so-leitor')) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1) caixas.push({ x: q.left, y: q.top, w: q.width, h: q.height, cor: cs.color, px: parseFloat(cs.fontSize), peso: +cs.fontWeight });
      }
      sai.push({ sel, caixas });
    }
    const marca = document.querySelector('.vr-marca svg'), escala = marca.getBoundingClientRect().width / 909;
    sai.push({ sel: '.vr-marca svg text', caixas: [...marca.querySelectorAll('text')].map(t => { const q = t.getBoundingClientRect(), cs = getComputedStyle(t); return { x: q.left, y: q.top, w: q.width, h: q.height, cor: cs.fill, px: parseFloat(cs.fontSize) * escala, peso: +cs.fontWeight }; }) });
    const st = document.createElement('style'); st.id = 'sem-letra';
    st.textContent = '.vr-abertura, .vr-abertura *{ color:transparent !important; -webkit-text-fill-color:transparent !important } .vr-marca svg text{ fill:transparent !important } .vr-abertura .s-pil svg, .vr-selo i, .vr-data i{ visibility:hidden !important }';
    document.head.appendChild(st);
    return sai;
  });
  await esperar(200);
  const foto = (await p.screenshot({ type: 'png' })).toString('base64');
  return p.evaluate(async ({ foto, alvos }) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + foto; await im.decode();
    const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
    const ruins = [];
    let medidos = 0;
    for (const a of alvos) {
      let pior = 99, grande = true;
      for (const c of a.caixas) {
        const [r, gg, b] = c.cor.match(/[\d.]+/g).map(Number), Lt = L(r, gg, b);
        if (!(c.px >= 24 || (c.px >= 18.66 && c.peso >= 700))) grande = false;
        const x0 = Math.max(0, Math.floor(c.x)), y0 = Math.max(0, Math.floor(c.y)), w = Math.min(cv.width - x0, Math.ceil(c.w)), h = Math.min(cv.height - y0, Math.ceil(c.h));
        if (w <= 0 || h <= 0) continue;
        const d = g.getImageData(x0, y0, w, h).data;
        for (let i = 0; i < d.length; i += 4) { const Lf = L(d[i], d[i + 1], d[i + 2]); pior = Math.min(pior, (Math.max(Lt, Lf) + 0.05) / (Math.min(Lt, Lf) + 0.05)); }
        medidos++;
      }
      if (pior < (grande ? 3 : 4.5)) ruins.push(`${a.sel}: ${pior.toFixed(2)}:1 (pede ${grande ? '3' : '4,5'})`);
    }
    document.getElementById('sem-letra')?.remove();
    return { ruins, medidos };
  }, { foto, alvos });
}
const preencher = async (p) => {
  const f = p.locator('form.vr-form');
  await f.getByLabel('Nome completo').fill('Maria da Silva');
  await f.getByLabel('CPF').fill('52998224725');
  await f.getByLabel('Telefone para contato').fill('21999990000');
  await f.getByLabel('E-mail').fill('maria@exemplo.com');
  await f.getByText('Sou visitante').click();
  await f.getByLabel('Quantas pessoas, contando você').selectOption('3');
};

try {
  for (const [w, h, toque, nome] of [[1440, 900, false, '1440'], [390, 844, true, '390'], [360, 740, true, '360']]) {
    /* 1 · a primeira tela e a página inteira */
    let c = await ctx(w, h, toque, { post: { ok: true, guardado: true, restantes: 147 } });
    let p = await c.newPage();
    const erros = []; p.on('pageerror', e => erros.push(String(e)));
    await p.goto(`${BASE}/virada`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#t-vr', { timeout: 30000 }); await esperar(2200);
    const h1 = (await p.locator('#t-vr').innerText()).replace(/\s+/g, ' ');
    ok(/Um novo ano para ser transformado pela presença de Deus/.test(h1), `${nome}: o título`, h1);
    const dentro = async (sel) => { const b = await p.locator(sel).first().boundingBox(); return !!b && b.y >= 0 && b.y + b.height <= h; };
    ok(await dentro('.vr-abertura .vr-marca') && await dentro('.vr-abertura .vr-data') && await dentro('#t-vr') && await dentro('.vr-abertura .s-acoes'),
      `${nome}: o "2027", a data, o título e as chamadas na primeira tela`);
    if (!toque || h >= 700) ok(await dentro('.vr-abertura .s-micro'), `${nome}: ${toque ? 'o lugar' : 'o lugar e as vagas'} na primeira tela`);
    /* 02/12/2026: a linha de baixo traz o endereço que a arte da identidade traz
       (Estrada Roberto Burle Marx, 1245). No celular é só o lugar; "entrada
       franca" já está no selo, logo acima */
    const micro = (await p.locator('.vr-abertura .s-micro').innerText()).replace(/\s+/g, ' ').trim();
    ok(toque ? /^Espaço Bethel( ·)? Estrada Roberto Burle Marx, 1245, Barra de Guaratiba$/.test(micro)
             : /^Espaço Bethel · Estrada Roberto Burle Marx, 1245, Barra de Guaratiba Entrada franca, máximo de 200 inscritos\.$/.test(micro),
      `${nome}: a linha de baixo da abertura, com o endereço`, micro);
    /* a pílula da data: na tela, como a arte ("31.DEZ | 19H30"); para o leitor de tela, por extenso */
    const data = await p.locator('.vr-abertura .vr-data').evaluate(e => ({
      visto: [...e.querySelectorAll('[aria-hidden="true"]')].map(x => x.textContent).join('|'),
      lido: e.querySelector('.so-leitor')?.textContent || '', fundo: getComputedStyle(e).backgroundImage }));
    ok(data.visto === '31.DEZ||19H30' && data.lido === '31 de dezembro, 19h30' && /gradient/.test(data.fundo), `${nome}: a pílula da data, como na arte`, JSON.stringify(data));
    /* o "2027" da arte: a imagem carregada, com o nome dela, e as duas palavras em letra por cima */
    await p.waitForFunction(() => { const i = document.querySelector('.vr-marca img'); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 }).catch(() => {});
    const marca = await p.locator('.vr-marca').evaluate(e => { const i = e.querySelector('img'); const q = e.getBoundingClientRect();
      return { ok: !!i && i.complete && i.naturalWidth > 0, alt: i?.alt, palavras: [...e.querySelectorAll('svg text')].map(t => t.textContent).join('|'), forma: +(q.width / q.height).toFixed(2), largura: Math.round(q.width) }; });
    ok(marca.ok && marca.alt === 'Virada 2027 na GUIA' && marca.palavras === 'NAGUIA|VIRADA' && Math.abs(marca.forma - 909 / 464) < 0.02 && marca.largura >= 220,
      `${nome}: o "2027" da arte, com "NA GUIA" e "VIRADA"`, JSON.stringify(marca));
    const largura = await p.evaluate(() => [document.scrollingElement.scrollWidth, innerWidth]);
    ok(largura[0] <= largura[1], `${nome}: nada vaza para o lado`, largura.join(' > '));
    ok(await p.locator('.vr-noite li').count() === 8, `${nome}: as oito horas da programação`);
    ok(/Soli Deo Gloria!/.test(await p.locator('.vr-declaracao').innerText()), `${nome}: a declaração de 2027`);
    ok(await p.locator('.vr-lista li').count() === 4, `${nome}: os quatro "para quem é"`);
    /* `liga()` cola a palavra curta na seguinte com espaço que não quebra */
    /* e `fim()` prende a última palavra com o juntador invisível (U+2060) */
    const faq = (await p.locator('#t-vr-faq').locator('xpath=..').innerText()).replace(/\u2060/g, '').replace(/\u00a0/g, ' ');
    ok(/A entrada é franca\?/.test(faq) && /Quantas pessoas posso reservar\?/.test(faq) && !/\[/.test(faq), `${nome}: as perguntas, sem colchete da copy`);
    /* pelo texto do HTML, e não pelo que está à vista: no celular a resposta mora dentro da pergunta fechada */
    const faqHtml = ((await p.locator('#t-vr-faq').locator('xpath=..').textContent()) || '').replace(/\u2060/g, '').replace(/\u00a0/g, ' ');
    ok(/Onde será o evento\?\s*Espaço Bethel: Estrada Roberto Burle Marx, 1245, Barra de Guaratiba\./.test(faqHtml), `${nome}: "onde será" responde com o endereço da arte`, faqHtml.slice(0, 300));
    const lugar = await p.evaluate(() => { for (const s of document.querySelectorAll('script[type="application/ld+json"]')) { try { const j = JSON.parse(s.textContent); if (j['@type'] === 'Event') return j.location?.address?.streetAddress || ''; } catch {} } return ''; });
    ok(lugar === 'Estrada Roberto Burle Marx, 1245', `${nome}: o endereço nos dados do evento (para o Google)`, lugar);
    ok(!/\[/.test(await p.locator('main').innerText()), `${nome}: nenhum colchete da copy na página`);
    /* 21/11/2026 (tarde), "mais comercial", "chamativo": o ingresso com o relógio,
       a chamada em laranja, as faíscas, a faixa de fotos. E "não terá ceia". */
    const rel = await p.locator('.vr-relogio-c b').allInnerTexts();
    const diasCertos = Math.floor((Date.parse('2026-12-31T19:30:00-03:00') - Date.now()) / 86400e3);
    ok(rel.length === 4 && rel.every(t => /^\d{2,3}$/.test(t)) && Math.abs(Number(rel[0]) - diasCertos) <= 1,
      `${nome}: o relógio do ingresso conta dias, horas, minutos e segundos`, rel.join(' '));
    const argumentos = (await p.locator('.vr-argumentos b').allInnerTexts()).map(t => t.replace(/\u00a0/g, ' ')).join(' | ');
    ok(argumentos === 'Entrada franca | Jantar para a família | Fogos de artifício | Só 200 lugares', `${nome}: a faixa laranja com os quatro argumentos`, argumentos);
    ok(await p.locator('.vr-inscritos').count() === 0, `${nome}: sem banco, nenhum número de inscritos inventado`);
    /* 22/11/2026, "mais chamativo", "pra mobile principalmente" */
    const selo = ((await p.locator('.vr-abertura .vr-selo').innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    ok(/^Faltam \d+ dias · entrada franca$/.test(selo), `${nome}: o selo da urgência na abertura`, selo);
    ok(await dentro('.vr-abertura .vr-selo'), `${nome}: o selo na primeira tela`);
    const fundo = await p.locator('#ingresso').evaluate(e => getComputedStyle(e).backgroundImage);
    ok(/gradient/.test(fundo) && /227, 169, 126/.test(fundo), `${nome}: o ingresso é a faixa do degradê da identidade (até o pêssego #e3a97e)`, fundo.slice(0, 160));
    ok(await p.locator('.vr-letreiro[aria-hidden="true"] span').count() === 16, `${nome}: o letreiro, com as oito coisas da noite duas vezes`);
    ok(await p.locator('.vr-chamada-meio a[href="#reserva"]').count() === 1, `${nome}: a chamada depois da programação`);
    const prog = await p.locator('.vr-abertura a[href="#programacao"]').isVisible();
    ok(toque ? !prog : prog, `${nome}: ${toque ? 'no celular, uma chamada só na abertura' : 'no computador, as duas chamadas na abertura'}`);
    ok(!/ceia/i.test(await p.locator('main').innerText()), `${nome}: sem ceia na programação`);
    const ouro = await p.locator('.vr-abertura .s-pil.vr-ouro').evaluate(e => [e.textContent, getComputedStyle(e).backgroundColor, getComputedStyle(e).color]).catch(() => null);
    ok(!!ouro && ouro[0].trim() === 'Garantir meu lugar' && ouro[1] === 'rgb(130, 63, 53)' && ouro[2] === 'rgb(255, 244, 230)', `${nome}: a chamada principal no marrom da identidade, letra creme`, JSON.stringify(ouro));
    /* os fogos da abertura são os da arte: traço fino, dezesseis raios cada, pela metade nas bordas */
    const raios = await p.locator('.vr-abertura .vr-arte svg.vr-raios').evaluateAll(es => es.map(e => ({ n: e.querySelectorAll('line').length, ve: getComputedStyle(e).display !== 'none', cor: getComputedStyle(e).stroke })));
    ok(raios.length === 3 && raios.every(r => r.n === 16) && raios.filter(r => r.ve).length >= 2 && raios.every(r => r.cor === 'rgb(164, 84, 63)'),
      `${nome}: os fogos em traço da arte na abertura`, JSON.stringify(raios));
    /* A IDENTIDADE DA NOITE (02/12/2026): o creme, o marrom, a letra sem serifa */
    const idv = await p.evaluate(() => {
      const cs = (sel, k) => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[k] : null; };
      const serifa = [...document.querySelectorAll('main *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && /Instrument Serif/.test(getComputedStyle(e).fontFamily.split(',')[0])).length;
      const italico = [...document.querySelectorAll('main .s-it, main .s-serifa, main .vr-hora, main .vr-declaracao p')].filter(e => getComputedStyle(e).fontStyle !== 'normal').length;
      return { abertura: cs('.vr-abertura', 'backgroundColor'), titulo: cs('#t-vr', 'color'), barra: cs('.s-topo', 'backgroundColor'), pe: cs('.s-pe', 'backgroundColor'),
        raiz: getComputedStyle(document.documentElement).backgroundColor, papel: cs('#reserva', 'backgroundColor'), noite: cs('.s-fim', 'backgroundColor'),
        tema: document.querySelector('meta[name="theme-color"]')?.content, serifa, italico,
        voz: cs('#t-vr-2027 .s-it', 'fontWeight'), og: document.querySelector('meta[property="og:image"]')?.content || '' };
    });
    ok(idv.abertura === 'rgb(245, 232, 214)' && idv.papel === 'rgb(245, 232, 214)' && idv.titulo === 'rgb(130, 63, 53)' && idv.noite === 'rgb(130, 63, 53)',
      `${nome}: o creme (#f5e8d6) e o marrom (#823f35) da identidade`, JSON.stringify(idv));
    ok(idv.barra === 'rgb(130, 63, 53)' && idv.pe === 'rgb(130, 63, 53)' && idv.raiz === 'rgb(130, 63, 53)' && idv.tema === '#823f35',
      `${nome}: a barra, o pé e a cor do navegador acompanham`, JSON.stringify(idv));
    ok(idv.serifa === 0 && idv.italico === 0 && idv.voz === '500', `${nome}: sem a serifa itálica da casa; a segunda voz é o Medium`, JSON.stringify(idv));
    ok(/\/og-virada\.jpg\?v=20261202$/.test(idv.og), `${nome}: o cartão de compartilhar é a arte nova (endereço próprio)`, idv.og);
    await p.screenshot({ path: `${OUT}/${nome}-primeira-tela.png` });
    const contraste = await contrasteDaAbertura(p);
    ok(contraste.medidos >= 8 && !contraste.ruins.length, `${nome}: todo texto da abertura se lê em cima da arte (medido no pior ponto do fundo)`, contraste.ruins.join(' | ') || `só ${contraste.medidos} linhas medidas`);
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); } scrollTo(0, 0); });
    await esperar(500);
    await p.screenshot({ path: `${OUT}/${nome}-pagina.png`, fullPage: true });
    /* as fotos dos cartões são preguiçosas: carregam quando chegam perto da tela */
    await p.locator('.vr-cartoes').scrollIntoViewIfNeeded();
    await p.waitForFunction(() => [...document.querySelectorAll('.vr-cartoes img')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 15000 }).catch(() => {});
    const fotos = await p.locator('.vr-cartoes img').evaluateAll(is => is.map(i => i.complete && i.naturalWidth > 0));
    ok(fotos.length === 3 && fotos.every(Boolean), `${nome}: os cartões com as três fotos, carregadas`, JSON.stringify(fotos));
    const cartoes = (await p.locator('.vr-cartao-t b').allInnerTexts()).map(t => t.replace(/\u00a0/g, ' ')).join(' | ');
    ok(cartoes === 'Jantar para a família | Atividades para as crianças | Culto da virada | Fogos de artifício', `${nome}: os quatro cartões do que a noite tem`, cartoes);
    ok(await p.locator('.vr-cartao.fogos canvas.vr-fogos').count() === 1, `${nome}: o cartão dos fogos desenhados`);
    /* a barra da reserva: só no celular, quando nenhuma chamada está à vista (a
       faixa de cookies tem a vez dela: a pessoa escolhe antes) */
    await p.getByRole('button', { name: 'Agora não' }).click({ timeout: 3000 }).catch(() => {});
    await p.evaluate(() => { const el = document.querySelector('[aria-labelledby="t-vr-2027"]'); scrollTo(0, el.getBoundingClientRect().top + scrollY); }); await esperar(700);
    const barraMeio = await p.locator('.vr-barra.ver').count();
    await p.evaluate(() => { const el = document.querySelector('#reserva'); scrollTo(0, el.getBoundingClientRect().top + scrollY); }); await esperar(700);
    const barraForm = await p.locator('.vr-barra.ver').count();
    const barraDisplay = await p.locator('.vr-barra').evaluate(e => getComputedStyle(e).display);
    ok(toque ? (barraMeio === 1 && barraForm === 0) : barraDisplay === 'none',
      `${nome}: ${toque ? 'a barra da reserva aparece no meio e some no formulário' : 'sem barra da reserva no computador'}`, `${barraMeio} ${barraForm} ${barraDisplay}`);
    await p.evaluate(() => scrollTo(0, 0)); await esperar(400);

    /* 2 · a chamada leva à reserva; em branco, aponta o nome */
    await p.getByRole('link', { name: 'Garantir meu lugar' }).first().click(); await esperar(900);
    ok(/#reserva$/.test(p.url()), `${nome}: a chamada leva à reserva`, p.url());
    await p.locator('form.vr-form button[type=submit]').click(); await esperar(300);
    ok(/Escreva seu nome completo/.test(await p.locator('form.vr-form [role=alert]').innerText()), `${nome}: em branco, o erro aponta o nome`);
    ok(await p.evaluate(() => document.activeElement?.getAttribute('name')) === 'nome', `${nome}: e o foco vai para o nome`);

    /* 3 · tudo certo, o banco grava */
    await preencher(p);
    await p.locator('#reserva').screenshot({ path: `${OUT}/${nome}-formulario.png` });
    await p.locator('form.vr-form button[type=submit]').click(); await esperar(800);
    ok(/Lugar reservado, Maria/.test(await p.locator('.vr-resposta').innerText()), `${nome}: "Lugar reservado"`);
    ok(/3 pessoas na Virada 2027/.test(await p.locator('.vr-resposta').innerText()), `${nome}: com quantas pessoas`);
    await p.locator('.vr-resposta').screenshot({ path: `${OUT}/${nome}-reservado.png` });
    ok(!erros.length, `${nome}: nenhum erro de página`, erros.join(' | '));
    await c.close();

    /* 4 · o banco fora: a reserva vai escrita pelo WhatsApp */
    c = await ctx(w, h, toque, { post: { ok: true, guardado: false } });
    p = await c.newPage();
    await p.goto(`${BASE}/virada#reserva`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('form.vr-form', { timeout: 30000 }); await esperar(1200);
    await preencher(p);
    await p.locator('form.vr-form button[type=submit]').click(); await esperar(800);
    const zap = await p.locator('.vr-resposta a').first().getAttribute('href');
    const texto = decodeURIComponent((zap || '').split('?text=')[1] || '');
    ok(/Falta um toque/.test(await p.locator('.vr-resposta').innerText()), `${nome}: banco fora, "Falta um toque"`);
    ok(/^https:\/\/wa\.me\/\d+\?text=/.test(zap || '') && texto.includes('529.982.247-25') && texto.includes('3 pessoas'), `${nome}: o WhatsApp leva a reserva escrita`, texto);
    await c.close();

    /* 5 · esgotado: a página já abre na lista de espera */
    c = await ctx(w, h, toque, { get: { aberta: false, restantes: 0 } });
    p = await c.newPage();
    await p.goto(`${BASE}/virada#reserva`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#reserva', { timeout: 30000 }); await esperar(1500);
    ok(/As vagas acabaram/.test(await p.locator('#reserva').innerText()) && await p.locator('form.vr-form').count() === 0, `${nome}: esgotado abre na lista de espera`);
    await c.close();

    /* 6 · os últimos lugares */
    c = await ctx(w, h, toque, { get: { aberta: true, restantes: 12 } });
    p = await c.newPage();
    await p.goto(`${BASE}/virada#reserva`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('form.vr-form', { timeout: 30000 }); await esperar(1500);
    ok(/Últimos 12 lugares/.test(await p.locator('form.vr-form .s-micro').innerText()), `${nome}: com até 30, diz quantos restam`);
    await c.close();
  }

  /* 7 · o endereço do QR e o domínio */
  const v27 = await fetch(`${BASE}/v27`, { redirect: 'manual' });
  ok(v27.status === 307 && /\/virada$/.test(v27.headers.get('location') || ''), 'o QR (/v27) leva à página, temporário', `${v27.status} ${v27.headers.get('location')}`);
  /* o fetch do Node não deixa trocar o Host: vai pelo http cru, com o domínio no cabeçalho */
  const comHost = (caminho, host) => new Promise((ok_, erro) => {
    const u = new URL(BASE + caminho);
    const q = pedirHttp({ host: u.hostname, port: u.port, path: u.pathname, headers: { host } }, r => { r.resume(); ok_({ status: r.statusCode, location: r.headers.location }); });
    q.on('error', erro); q.end();
  });
  const servir = await comHost('/virada', 'guiaservir.com');
  ok(servir.status === 307 && servir.location === 'https://guiachurch.com/virada', 'guiaservir.com/virada leva ao guiachurch.com', `${servir.status} ${servir.location}`);
  const follow = await comHost('/virada', 'guiafollow.com');
  ok(follow.status === 307 && follow.location === 'https://guiachurch.com/virada', 'guiafollow.com/virada leva ao guiachurch.com', `${follow.status} ${follow.location}`);
  const igreja = await comHost('/virada', 'guiachurch.com');
  ok(igreja.status === 200, 'guiachurch.com/virada abre a página', String(igreja.status));
  const painel = await fetch(`${BASE}/virada/reservas`, { redirect: 'manual' });
  ok(painel.status === 307 && /\/demandas\/admin\/virada$/.test(painel.headers.get('location') || ''), '/virada/reservas leva ao painel');

  /* 8 · o painel da administração, com reservas de mentira */
  for (const [w, h, toque, nome] of [[1440, 900, false, '1440'], [390, 844, true, '390']]) {
    const R = (id, nome, pessoas, vinculo, extra = {}) => ({ id, evento: 'virada-2027', criada_em: '2026-11-21T22:1' + id.length + ':00Z', origem: 'site', nome,
      cpf: '52998224725', email: `${id}@exemplo.com`, telefone: '21999990000', vinculo, pessoas, lancada_por: null, cancelada_em: null, cancelada_por: null, motivo: null, ...extra });
    const c = await ctx(w, h, toque, { rpc: {
      dem_quem_sou: { ok: true, id: 'adm', nome: 'Administração', primeiro_nome: 'Administração', papel: 'admin', setor_id: null, setor: null, setor_atende: false, tem_login: true },
      virada_painel: { ok: true, eu: 'Administração', agora: '2026-11-21T22:30:00Z',
        evento: { slug: 'virada-2027', nome: 'Virada 2027', capacidade: 200, max_por_reserva: 6, fecha_em: '2026-12-31T22:30:00Z' },
        reservas: [R('a', 'Maria da Silva', 3, 'visitante'), R('bb', 'João Pereira', 4, 'membro'), R('ccc', 'Ana Costa', 2, 'membro', { cancelada_em: '2026-11-21T23:00:00Z' }),
          R('dddd', 'Fulano da Porta', 1, null, { origem: 'manual', cpf: null, email: null, lancada_por: 'Arthur' })] },
    } });
    const p = await c.newPage();
    const erros = []; p.on('pageerror', e => erros.push(String(e)));
    await p.addInitScript(() => { try { localStorage.setItem('demandas.link', 'TOKEN-DE-MENTIRA'); } catch {} });
    await p.goto(`${BASE}/demandas/admin/virada`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('text=Quem reservou', { timeout: 30000 }).catch(() => {}); await esperar(1500);
    const t = await p.locator('main').innerText().catch(() => '');
    ok(/Virada 2027/.test(t) && /Quem reservou/.test(t), `${nome}: o painel abre`, t.slice(0, 300));
    const kpi = await p.locator('.dm-kpi-valor').allInnerTexts();
    ok(kpi.join('|') === '8|192|3|3', `${nome}: pessoas 8, restam 192, reservas 3, visitantes 3`, kpi.join('|'));
    const cancelada = await p.evaluate(() => {
      const itens = [...document.querySelectorAll('[data-reserva]')];
      const ultima = itens[itens.length - 1];
      const riscado = ultima ? getComputedStyle(ultima.querySelector('[class*="nome"]')).textDecorationLine : '';
      return { n: itens.length, canceladas: document.querySelectorAll('[data-reserva][data-cancelada]').length, ultimaCancelada: !!ultima && ultima.hasAttribute('data-cancelada'), riscado };
    });
    ok(cancelada.n === 4 && cancelada.canceladas === 1 && cancelada.ultimaCancelada && cancelada.riscado === 'line-through',
      `${nome}: a cancelada aparece riscada, no fim`, JSON.stringify(cancelada));
    /* 21/11/2026: no celular, cartões e não a tabela (o nome não se parte, nada sai da tela) */
    const forma = await p.evaluate(() => ({ tabela: !!document.querySelector('main table'), cartoes: document.querySelectorAll('main li[data-reserva]').length,
      sobra: document.documentElement.scrollWidth - innerWidth }));
    ok(toque ? (!forma.tabela && forma.cartoes === 4 && forma.sobra <= 0) : (forma.tabela && forma.cartoes === 0),
      `${nome}: ${toque ? 'cartões no celular, sem sair da tela' : 'tabela no computador'}`, JSON.stringify(forma));
    const [download] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.getByRole('button', { name: 'Baixar planilha' }).click()]);
    ok(!!download && /^virada-2027-reservas-\d{4}-\d{2}-\d{2}\.csv$/.test(download.suggestedFilename()), `${nome}: a planilha baixa`, download?.suggestedFilename());
    await p.screenshot({ path: `${OUT}/${nome}-painel.png`, fullPage: true });
    ok(!erros.length, `${nome}: painel sem erro de página`, erros.join(' | '));
    await c.close();
  }
  /* 10 · com o banco: o contador de inscritos e o selo com o número (22/11/2026,
     "ir totalizando a quantidade de inscritos") */
  {
    const c = await ctx(390, 844, true, { get: { aberta: true, restantes: 113 } });
    const p = await c.newPage();
    await p.goto(`${BASE}/virada`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.vr-inscritos', { timeout: 30000 }).catch(() => {}); await esperar(800);
    const t = ((await p.locator('.vr-inscritos-t').innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    ok(t === '87 inscritos · restam 113 lugares', 'com o banco: 87 inscritos, restam 113 (de 200)', t);
    const largura = await p.locator('.vr-inscritos-barra > span').evaluate(e => e.style.width);
    ok(Math.abs(parseFloat(largura) - 87 / 200 * 100) < 0.5, 'a barra enche na proporção dos inscritos', largura);
    const selo = ((await p.locator('.vr-selo').innerText()) || '').replace(/\s+/g, ' ').trim();
    ok(/^Faltam \d+ dias · 87 inscritos$/.test(selo), 'o selo do herói com os inscritos', selo);
    await c.close();
  }

  /* 9 · menos movimento: as faíscas não acendem, a página fica inteira */
  {
    const c = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const p = await c.newPage();
    await p.goto(`${BASE}/virada`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#t-vr', { timeout: 30000 }); await esperar(2200);
    ok(await p.locator('canvas.vr-faiscas.vivo').count() === 0 && await p.locator('canvas.vr-faiscas').count() === 1, 'menos movimento: as faíscas do fecho ficam apagadas');
    ok(await p.locator('canvas.vr-fogos').count() === 1, 'menos movimento: os fogos do cartão ficam parados (um estouro desenhado)');
    const parados = await p.locator('svg.vr-raios').evaluateAll(es => es.map(e => [getComputedStyle(e).animationName, getComputedStyle(e).opacity, getComputedStyle(e).transform]));
    ok(parados.length === 6 && parados.every(a => a[0] === 'none' && a[1] === '1' && a[2] === 'none'), 'menos movimento: os fogos em traço nascem abertos, sem animação', JSON.stringify(parados));
    await c.close();
  }

  /* 11 · a identidade é só da Virada: as outras páginas seguem na noite da casa, inclusive
     quando a pessoa sai da Virada pelo menu, sem recarregar */
  {
    const c = await ctx(1440, 900, false);
    const p = await c.newPage();
    const casca = () => p.evaluate(() => ({ barra: getComputedStyle(document.querySelector('.s-topo')).backgroundColor, raiz: getComputedStyle(document.documentElement).backgroundColor,
      acento: getComputedStyle(document.querySelector('.s')).getPropertyValue('--s-acento').trim(), abertura: !!document.querySelector('.vr-abertura') }));
    await p.goto(`${BASE}/cultos`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.s-topo', { timeout: 30000 }); await esperar(800);
    const fora = await casca();
    ok(fora.barra === 'rgb(17, 17, 19)' && fora.raiz === 'rgb(17, 17, 19)' && fora.acento === '#e9942f' && !fora.abertura, 'fora da Virada, a casa segue como é (noite e laranja)', JSON.stringify(fora));
    await p.goto(`${BASE}/virada`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#t-vr', { timeout: 30000 }); await esperar(800);
    const dentro = await casca();
    await p.locator('.s-topo a.s-logo').click();
    await p.waitForFunction(() => !document.querySelector('.vr-abertura'), null, { timeout: 20000 }).catch(() => {}); await esperar(800);
    const saiu = await casca();
    ok(dentro.barra === 'rgb(130, 63, 53)' && saiu.barra === 'rgb(17, 17, 19)' && saiu.raiz === 'rgb(17, 17, 19)' && saiu.acento === '#e9942f' && !saiu.abertura,
      'saindo da Virada pelo logo (sem recarregar), a barra volta à noite da casa', JSON.stringify({ dentro, saiu }));
    await c.close();
  }
} finally { await nav.close(); }
console.log(`virada-tela: ${feitas - falhas}/${feitas} ok`);
if (falhas) process.exit(1);
