/* =============================================================================
   A GUIA CHURCH TV NO SITE (lib/site/tv.ts) · 30/11/2026. Roda com `npm test`.

   O que este arquivo protege, em ordem de gravidade:

     1. O SITE NÃO VIRA VITRINE DE VÍDEO ALHEIO. guiachurch.com/tv/<id> só
        abre vídeo do canal da casa: o dono vem do oEmbed do YouTube, e aqui
        se tenta fazer passar outro canal, endereço parecido e resposta torta;
     2. a capa só é buscada para um id de verdade e num dos três tamanhos (o
        caminho /tv/capa/<arquivo> não pode virar um jeito de pedir qualquer
        coisa ao YouTube pelo servidor do site);
     3. o título do canal (caixa alta, no formato do YouTube) vira o nome da
        mensagem, o culto, quem pregou e o dia, nos 15 títulos reais do canal
        (lib/site/tv-acervo.ts) e nos formatos que ainda vão aparecer; a data
        só sai quando o título a traz, e um título fora do formato não quebra;
     4. o feed com Short, repetido, id torto ou data ilegível não derruba a
        página nem suja a lista;
     5. o player sai do domínio sem cookie, só toca sozinho quando pedido, e
        a sonda vai ao MESMO servidor do player;
     6. a chamada "ao vivo" aparece no domingo de manhã, pelo relógio de
        Brasília, em qualquer fuso do aparelho;
     7. a GUIA Church TV está do lado do SITE na fronteira (components/
        Fronteira.tsx): fora dela, cada cartão recarregava a página inteira
        e o "quero ver esta" (lib/site/tv-pedido.ts) se perdia.

   Uso: node --import ./scripts/_ts.mjs scripts/tv.test.mjs
   ============================================================================= */
import { spawnSync } from 'node:child_process';
import {
  CANAL, FEED, FEED_ENVIOS, SONDA, NO_YOUTUBE, arquivoDaCapa, arrumar, capa, capas, ehDoCanal, emCaixaAlta, frase, idValido,
  lerFeed, noYouTube, nomeDePessoa, oEmbed, pareceNome, player, quantasNaGrade, semEntidades,
} from '../lib/site/tv.ts';
import { ACERVO } from '../lib/site/tv-acervo.ts';
import { pedir, foiPedida } from '../lib/site/tv-pedido.ts';
import { cultoNaTv } from '../lib/site/relogio.ts';
import { ladoDe } from '../lib/site/fronteira.ts';
import { paginaPublica } from '../lib/site/medir.ts';

let mal = 0;
const ok = (cond, queixa) => { if (!cond) { mal++; console.error(`MAL  ${queixa}`); } };
const igual = (veio, esperado, nome) => ok(JSON.stringify(veio) === JSON.stringify(esperado), `${nome}: veio ${JSON.stringify(veio)}, esperado ${JSON.stringify(esperado)}`);
const ID = '8eudNk-fsSo';

/* ----------------------------------------- 1. só vídeo do canal da casa --- */
ok(ehDoCanal({ title: 'CULTO', author_url: 'https://www.youtube.com/@guiachurchtv' }), 'o canal da casa não foi reconhecido');
ok(ehDoCanal({ title: 'CULTO', author_url: 'https://www.youtube.com/@GuiaChurchTV/' }), 'o canal com outra caixa e barra no fim não foi reconhecido');
ok(ehDoCanal({ title: 'CULTO', author_url: `https://www.youtube.com/channel/${CANAL.id}` }), 'o canal pelo id não foi reconhecido');
for (const [nome, r] of [
  ['outro canal', { title: 'Vídeo', author_url: 'https://www.youtube.com/@outrocanal' }],
  ['canal de nome parecido', { title: 'Vídeo', author_url: 'https://www.youtube.com/@guiachurchtv2' }],
  ['endereço que só contém o do canal', { title: 'Vídeo', author_url: 'https://www.youtube.com/@outro?x=https://www.youtube.com/@guiachurchtv' }],
  ['outro domínio com o mesmo caminho', { title: 'Vídeo', author_url: 'https://www.youtube.com.exemplo.com/@guiachurchtv' }],
  ['sem título', { title: '  ', author_url: 'https://www.youtube.com/@guiachurchtv' }],
  ['sem dono', { title: 'Vídeo' }],
  ['dono que não é texto', { title: 'Vídeo', author_url: ['https://www.youtube.com/@guiachurchtv'] }],
  ['nada', null], ['texto', 'https://www.youtube.com/@guiachurchtv'], ['lista', []],
]) ok(!ehDoCanal(r), `passou como vídeo do canal: ${nome}`);
ok(oEmbed(ID) === 'https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D8eudNk-fsSo&format=json', 'o endereço do oEmbed mudou');

/* ------------------------------------------------ 2. o id e a capa --- */
for (const bom of [ID, '_DkjwtjbzkQ', 'ZXUTNZWA6WU', '-----------']) ok(idValido(bom), `id bom recusado: ${bom}`);
for (const ruim of ['', 'curto', '8eudNk-fsSoX', '8eudNk-fsS/', '8eudNk fsSo', '8eudNk-fsS%', '../../../etc', null, undefined, 12345678901, ['8eudNk-fsSo']]) {
  ok(!idValido(ruim), `id ruim aceito: ${JSON.stringify(ruim)}`);
}
igual(arquivoDaCapa(`${ID}-g.jpg`), { id: ID, tam: 'g' }, 'capa grande');
igual(arquivoDaCapa(`${ID}-m.jpg`), { id: ID, tam: 'm' }, 'capa média');
igual(arquivoDaCapa(`${ID}-p.jpg`), { id: ID, tam: 'p' }, 'capa pequena');
for (const ruim of [`${ID}.jpg`, `${ID}-x.jpg`, `${ID}-g.png`, `${ID}-g.jpg.exe`, `x${ID}-g.jpg`, `${ID}-g.jpg/`, `../${ID}-g.jpg`, 'curto-g.jpg', `${ID}-G.jpg`, '', `${ID}-g.jpg?x=1`]) {
  ok(arquivoDaCapa(ruim) === null, `arquivo de capa ruim aceito: ${ruim}`);
}
ok(capa(ID, 'g') === `/tv/capa/${ID}-g.jpg`, 'o endereço da capa mudou');
ok(capas(ID) === `/tv/capa/${ID}-p.jpg 320w, /tv/capa/${ID}-m.jpg 640w, /tv/capa/${ID}-g.jpg 1280w`, 'o srcset das capas mudou');
/* toda capa que a página pede é um arquivo que a rota aceita, e cada tamanho tem de onde vir */
for (const tam of ['p', 'm', 'g']) {
  ok(arquivoDaCapa(capa(ID, tam).split('/').pop())?.tam === tam, `a rota não aceitaria a capa ${tam}`);
  ok(NO_YOUTUBE[tam].length >= 2 && NO_YOUTUBE[tam].at(-1) === 'hqdefault', `a capa ${tam} não termina na que sempre existe (hqdefault)`);
  ok(NO_YOUTUBE[tam].every(v => /^[a-z0-9]+$/.test(v)), `versão de capa estranha em ${tam}`);
}

/* ------------------------------------------------------ 3. o título --- */
/* os 15 títulos do canal no dia em que a página nasceu: [id, nome, culto, pregador, data] */
const ESPERADO = [
  ['ZGdLIgosZuA', 'Culto de Celebração', 'Celebração', 'Altomir Rangel', '29 de novembro'],
  ['MG04EecS9e8', 'Chá de mulheres GUIA Blush', null, null, null],
  ['8eudNk-fsSo', 'Emanuel: Deus não te envia sozinho', 'Celebração', 'Altomir Rangel', null],
  ['d9x1NlN3ypY', 'Parats: Deus vai acelerar o que tentaram parar', 'Celebração', 'Altomir Rangel', null],
  ['dQbVKVj46eo', 'Tsur: a tempestade não vai te derrubar', 'Celebração', 'Altomir Rangel', null],
  ['_DkjwtjbzkQ', 'Não te cales: a pressão quer calar a tua voz', 'Celebração e Ceia', 'Altomir Rangel', null],
  ['fNiru32ysWc', 'Culto Follow', 'Follow', 'Thiago Gonçalves', '31 de outubro'],
  ['mA2KFqyojSA', 'Culto de Celebração', 'Celebração', 'Paulo Roberto', null],
  ['m2GGDe63CqQ', 'Adulão: a caverna não vai prender o teu futuro', 'Celebração', 'Altomir Rangel', null],
  ['1U82IHcUZ4I', 'Baca: o vale vai virar fonte', 'Celebração', 'Altomir Rangel', null],
  ['6wJjLTCemCk', 'Culto Follow', 'Follow', 'Guilherme Zaniboni', '10 de outubro'],
  ['pp70YKvLKe4', 'Hefzibá: o nome da dor não será o nome do teu futuro', 'Celebração', 'Altomir Rangel', null],
  ['tCcY4d6009k', 'Culto Follow', 'Follow', 'João Vitor', '3 de outubro'],
  ['WZHVeuAa800', 'Shalom: quando a contenda sai a promessa volta a falar', 'Celebração', 'Altomir Rangel', null],
  ['ZXUTNZWA6WU', 'Hineni: o teu sim vai abrir um novo tempo', 'Celebração', 'Altomir Rangel', null],
];
ok(ACERVO.length === ESPERADO.length, `o acervo de reserva tem ${ACERVO.length} mensagens, o teste espera ${ESPERADO.length}`);
ACERVO.forEach((b, i) => {
  const m = arrumar(b);
  igual([m.id, m.titulo, m.culto, m.pregador, m.data], ESPERADO[i], `título ${i + 1} do canal`);
  ok(m.original === b.titulo, `o título original não foi guardado (${b.id})`);
  ok(m.publicado === new Date(b.publicado).toISOString(), `a publicação não saiu em ISO (${b.id})`);
});
/* o acervo de reserva é uma lista que a página pode mostrar sozinha */
ok(new Set(ACERVO.map(b => b.id)).size === ACERVO.length && ACERVO.every(b => idValido(b.id)), 'acervo com id repetido ou torto');
ok(ACERVO.every(b => b.titulo.trim() && Number.isFinite(Date.parse(b.publicado))), 'acervo com título vazio ou data ilegível');
ok(ACERVO.every((b, i) => i === 0 || Date.parse(ACERVO[i - 1].publicado) >= Date.parse(b.publicado)), 'acervo fora de ordem (a mais nova primeiro)');
ok(quantasNaGrade(ACERVO.length) >= 6, 'o acervo de reserva não enche a grade');

/* a linha de baixo não repete o que o nome já disse */
const linha = t => arrumar({ id: ID, titulo: t, publicado: '2026-12-01T00:00:00Z' }).linha;
ok(linha('EMANUEL: DEUS NÃO TE ENVIA SOZINHO - CULTO DE CELEBRAÇÃO - ALTOMIR RANGEL') === 'Celebração · Altomir Rangel', 'linha de uma mensagem com tema');
ok(linha('CULTO DE CELEBRAÇÃO AO VIVO - 29 DE NOVEMBRO DE 2026 - ALTOMIR RANGEL') === 'Altomir Rangel · 29 de novembro', 'linha de um culto sem tema (o culto já é o nome)');
ok(linha('CHÁ DE MULHERES GUIA BLUSH | 10H #aovivo') === '', 'linha de um título só com o nome');

/* os formatos que ainda vão aparecer: [título do canal, nome, culto, pregador, data] */
const um = t => { const m = arrumar({ id: ID, titulo: t, publicado: '2026-12-01T00:00:00Z' }); return [m.titulo, m.culto, m.pregador, m.data]; };
for (const [t, ...esperado] of [
  /* barras, hora e hashtags do YouTube saem */
  ['O PODER DA ORAÇÃO | CULTO DE CELEBRAÇÃO | 10H #aovivo #guiachurch', 'O poder da oração', 'Celebração', null, null],
  /* travessão no lugar do hífen, e o "Pr." fica no nome */
  ['BATISMO NAS ÁGUAS – CULTO DE CELEBRAÇÃO – PR. ALTOMIR RANGEL', 'Batismo nas águas', 'Celebração', 'Pr. Altomir Rangel', null],
  /* a data que é assunto fica no tema; a data sozinha entre os traços é o dia do culto */
  ['7 DE SETEMBRO: LIBERDADE DE VERDADE - CULTO DE CELEBRAÇÃO - ALTOMIR RANGEL', '7 de setembro: liberdade de verdade', 'Celebração', 'Altomir Rangel', null],
  ['QUEM É JESUS? - CULTO FOLLOW - JOÃO VITOR - 5 DE DEZEMBRO DE 2026', 'Quem é Jesus?', 'Follow', 'João Vitor', '5 de dezembro'],
  /* depois do culto, o que não parece nome de gente é subtítulo, não pregador */
  ['CULTO DE CELEBRAÇÃO - UM NOVO TEMPO - ALTOMIR RANGEL', 'Um novo tempo', 'Celebração', 'Altomir Rangel', null],
  /* outro culto: o nome sai como o canal escreveu, com o "da" dele */
  ['CULTO DA VIRADA 2027 - 31 DE DEZEMBRO', 'Culto da Virada 2027', 'Virada 2027', null, '31 de dezembro'],
  ['CULTO DE CELEBRAÇÃO E CEIA - 6 DE DEZEMBRO DE 2026', 'Culto de Celebração e Ceia', 'Celebração e Ceia', null, '6 de dezembro'],
  /* "guia" só é a marca quando vem com o sobrenome */
  ['O ESPÍRITO SANTO QUE GUIA - CULTO DE CELEBRAÇÃO', 'O Espírito Santo que guia', 'Celebração', null, null],
  /* fora do formato: sai inteiro, com a caixa arrumada */
  ['RETIRO DE CASAIS 2026', 'Retiro de casais 2026', null, null, null],
  /* dia que não existe não é data */
  ['CULTO DE CELEBRAÇÃO - 32 DE JANEIRO', '32 de janeiro', 'Celebração', null, null],
  /* o que o canal já escreveu com maiúsculas e minúsculas sai como foi escrito */
  ['Encontro com Deus na Praça da Sé - Culto de Celebração - Pr. João da Silva', 'Encontro com Deus na Praça da Sé', 'Celebração', 'Pr. João da Silva', null],
]) igual(um(t), esperado, `título "${t}"`);
/* nunca sai sem nome, nem com o que veio do YouTube virando marcação */
for (const t of ['#aovivo', ' - ', '|', '10H', 'CULTO', '<b>CULTO</b> - <script>x</script>', '   ']) {
  const m = arrumar({ id: ID, titulo: t, publicado: 'ontem' });
  ok(typeof m.titulo === 'string', `título que não é texto para "${t}"`);
  ok(m.publicado === null, 'data ilegível virou publicação');
}
ok(arrumar({ id: ID, titulo: 'CULTO DE CELEBRAÇÃO', publicado: '' }).titulo === 'Culto de Celebração', 'o vídeo antigo (sem data, vindo do oEmbed) perdeu o nome');

/* a caixa */
ok(frase('DEUS NÃO TE ENVIA SOZINHO') === 'Deus não te envia sozinho', 'frase: nome de Deus');
ok(frase('A FÉ DE ABRAÃO E O ESPÍRITO SANTO') === 'A fé de Abraão e o Espírito Santo', 'frase: nomes da Bíblia');
ok(frase('CHÁ DE MULHERES GUIA BLUSH') === 'Chá de mulheres GUIA Blush', 'frase: a marca da casa');
ok(frase('GUIA CHURCH TV NA BARRA DA TIJUCA') === 'GUIA Church TV na Barra da Tijuca', 'frase: nomes de mais de uma palavra');
ok(frase('O ESPÍRITO QUE GUIA') === 'O Espírito que guia' || frase('O ESPÍRITO QUE GUIA') === 'O espírito que guia', 'frase: "guia" sozinho não é a marca');
ok(!/GUIA/.test(frase('O ESPÍRITO QUE GUIA')), 'frase: gritou GUIA no meio da frase');
ok(frase('  VÁRIOS    ESPAÇOS  ') === 'Vários espaços' && frase('') === '', 'frase: espaços');
ok(frase('A VIRADA DA SUA VIDA') === 'A virada da sua vida' && frase('CULTO DA VIRADA 2027') === 'Culto da Virada 2027', 'frase: a Virada só é nome com o ano');
ok(emCaixaAlta('CULTO 10H') && !emCaixaAlta('Culto 10h') && !emCaixaAlta('123') && !emCaixaAlta(''), 'emCaixaAlta');
ok(nomeDePessoa('ALTOMIR RANGEL') === 'Altomir Rangel' && nomeDePessoa('JOÃO DA SILVA') === 'João da Silva' && nomeDePessoa('Ana de Souza') === 'Ana de Souza', 'nomeDePessoa');
for (const n of ['ALTOMIR RANGEL', 'PR. ALTOMIR RANGEL', 'JOÃO VITOR', "D'ÁVILA", 'ANA']) ok(pareceNome(n), `não pareceu nome: ${n}`);
for (const n of ['UM NOVO TEMPO', 'CULTO FOLLOW', 'A FÉ QUE VENCE O MUNDO INTEIRO', '31 DE OUTUBRO DE 2026', 'SANTA CEIA', 'PARTE 2', '']) ok(!pareceNome(n), `pareceu nome de gente: ${n}`);

/* ------------------------------------------------------- 4. o feed --- */
const entrada = (id, titulo, publicado, link = `https://www.youtube.com/watch?v=${id}`, descricao = '') =>
  `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><title>${titulo}</title><link rel="alternate" href="${link}"/><published>${publicado}</published><media:group><media:description>${descricao}</media:description></media:group></entry>`;
const feed = `<?xml version="1.0"?><feed><title>Uploads</title>${[
  entrada('ZGdLIgosZuA', 'CULTO &amp; CEIA &#34;AO VIVO&#34; &#x2013; 29', '2026-11-30T05:48:10+00:00', undefined, 'Linha 1\nLinha 2'),
  entrada('aaaaaaaaaaa', 'Um corte', '2026-11-29T10:00:00+00:00', 'https://www.youtube.com/shorts/aaaaaaaaaaa'),
  entrada('ZGdLIgosZuA', 'A mesma de novo', '2026-11-28T10:00:00+00:00'),
  entrada('torto', 'Id torto', '2026-11-27T10:00:00+00:00'),
  entrada('bbbbbbbbbbb', 'Sem data', 'semana passada'),
  entrada('ccccccccccc', '   ', '2026-11-26T10:00:00+00:00'),
  entrada('8eudNk-fsSo', 'EMANUEL', '2026-11-23T06:21:22+00:00'),
].join('')}</feed>`;
const lidas = lerFeed(feed);
igual(lidas.map(b => b.id), ['ZGdLIgosZuA', '8eudNk-fsSo'], 'o feed: só as entradas boas, na ordem, sem Short nem repetida');
ok(lidas[0].titulo === 'CULTO & CEIA "AO VIVO" – 29', `as entidades do XML não voltaram: ${lidas[0].titulo}`);
ok(lidas[0].descricao === 'Linha 1 Linha 2' && !('descricao' in lidas[1]), 'a descrição do feed');
for (const lixo of ['', '<html><body>Erro 500</body></html>', '<feed></feed>', null, undefined, '<entry>', '{"erro":true}']) igual(lerFeed(lixo), [], `feed "${String(lixo).slice(0, 20)}" não saiu vazio`);
ok(semEntidades('a &amp; b &lt;c&gt; &#233; &#xE9; &#0; &#99999999; &nada;') === 'a & b <c> é é &#0; &#99999999; &nada;', `semEntidades: ${semEntidades('a &amp; b &lt;c&gt; &#233; &#xE9; &#0; &#99999999; &nada;')}`);
ok(FEED === 'https://www.youtube.com/feeds/videos.xml?playlist_id=UULVm1qdhlySyNhwim44o1c_Gw', 'o feed das transmissões não é o do canal');
ok(FEED_ENVIOS === `https://www.youtube.com/feeds/videos.xml?channel_id=${CANAL.id}`, 'o feed de reserva não é o do canal');
for (const u of Object.values(CANAL).filter(v => v.startsWith('http'))) ok(u.startsWith('https://www.youtube.com/@guiachurchtv'), `endereço do canal fora do canal: ${u}`);

/* ----------------------------------------------------- 5. o player --- */
const semTocar = new URL(player(ID)), tocando = new URL(player(ID, true));
ok(semTocar.origin === 'https://www.youtube-nocookie.com' && semTocar.pathname === `/embed/${ID}`, 'o player não é o do domínio sem cookie');
ok(!semTocar.searchParams.has('autoplay'), 'o player toca sozinho sem ninguém pedir');
ok(tocando.searchParams.get('autoplay') === '1', 'o player pedido já tocando não toca');
ok(semTocar.searchParams.get('playsinline') === '1' && semTocar.searchParams.get('rel') === '0', 'o player perdeu o "na página" ou o "só vídeos do canal"');
ok(!semTocar.searchParams.has('mute'), 'o player nasce mudo');
ok(new URL(SONDA).origin === semTocar.origin, 'a sonda não vai ao servidor do player');
ok(!/generate_204|gen_204|stats|log/.test(SONDA), 'a sonda usa um endereço que os bloqueadores de anúncio barram');
ok(noYouTube(ID) === `https://www.youtube.com/watch?v=${ID}`, 'o link para o YouTube mudou');
igual([0, 1, 5, 6, 11, 12, 15, 40].map(quantasNaGrade), [0, 1, 5, 6, 6, 12, 12, 12], 'a grade só fecha linha inteira em 2 e em 3 colunas');

/* o "quero ver esta" vale uma vez, e só para a mensagem escolhida */
ok(!foiPedida(ID), 'pedido sem ninguém pedir');
pedir(ID);
ok(!foiPedida('_DkjwtjbzkQ'), 'o pedido de uma mensagem valeu para outra');
ok(foiPedida(ID) && !foiPedida(ID), 'o pedido não valeu, ou valeu duas vezes');
pedir('_DkjwtjbzkQ'); pedir(ID);
ok(!foiPedida('_DkjwtjbzkQ') && foiPedida(ID), 'o segundo pedido não ficou no lugar do primeiro');

/* ------------------------------------------- 6. a chamada do ao vivo --- */
/* instantes fixos, em UTC; Brasília é UTC-3. 29/11/2026 é domingo */
for (const [iso, esperado, nome] of [
  ['2026-11-29T12:29:59Z', null, 'domingo 9h29'],
  ['2026-11-29T12:30:00Z', 'antes', 'domingo 9h30'],
  ['2026-11-29T12:59:59Z', 'antes', 'domingo 9h59'],
  ['2026-11-29T13:00:00Z', 'agora', 'domingo 10h'],
  ['2026-11-29T14:29:59Z', 'agora', 'domingo 11h29'],
  ['2026-11-29T14:30:00Z', null, 'domingo 11h30'],
  ['2026-11-28T13:00:00Z', null, 'sábado 10h'],
  ['2026-11-30T13:00:00Z', null, 'segunda 10h'],
  ['2026-11-30T01:30:00Z', null, 'domingo 22h30 (já é segunda em UTC)'],
  ['2026-11-29T02:30:00Z', null, 'sábado 23h30 (já é domingo em UTC)'],
]) ok(cultoNaTv(new Date(iso)) === esperado, `ao vivo, ${nome}: veio ${cultoNaTv(new Date(iso))}, esperado ${esperado}`);

/* ----------------------------------------- 7. o lado da fronteira --- */
for (const c of ['/tv', '/tv/', `/tv/${ID}`, '/tv/_DkjwtjbzkQ', `/tv/${ID}/`]) {
  ok(ladoDe(c) === 'site', `${c} caiu do lado do sistema: o cartão recarregaria a página e o play pedido se perderia`);
  ok(paginaPublica(c), `${c} ficou fora das páginas medidas`);
}
/* o que já era de cada lado continua onde estava */
for (const c of ['/', '/sobre', '/cultos', '/como-chegar', '/eventos', '/pequena-guia', '/ofertar', '/privacidade', '/acessar', '/servir', '/servir/midia', '/follow']) ok(ladoDe(c) === 'site', `${c} saiu do lado do site`);
for (const c of ['/eu', '/eu/abc123', '/painel', '/escala', '/demandas', '/entrar', '/servir/midia/cadastro', '/tv/curto', `/tv/${ID}/extra`, '/tvx']) ok(ladoDe(c) === 'sistema', `${c} passou para o lado do site`);
ok(ladoDe('/followcamp') === 'fora', '/followcamp deixou de ser carregamento inteiro');

/* o mesmo arquivo com o aparelho em outros fusos: o relógio é o de Brasília */
if (!process.env.TV_FILHO) {
  for (const TZ of ['America/Manaus', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
    const r = spawnSync(process.execPath, ['--import', './scripts/_ts.mjs', 'scripts/tv.test.mjs'], { env: { ...process.env, TZ, TV_FILHO: '1' }, encoding: 'utf8' });
    ok(r.status === 0, `com o aparelho em ${TZ}:\n${(r.stderr || r.stdout || '').trim().split('\n').slice(0, 6).join('\n')}`);
  }
}

if (mal) { console.error(`\ntv: ${mal} problema(s)`); process.exit(1); }
if (!process.env.TV_FILHO) console.log('tv: dono do vídeo, capas, títulos do canal, feed, player, ao vivo e fronteira conferidos (em quatro fusos)');
