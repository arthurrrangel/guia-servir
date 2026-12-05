/* =============================================================================
   A GUIA CHURCH TV NO SITE · 30/11/2026

   O Arthur pediu "a aba do Guia Church TV, aonde a pessoa consegue assistir
   as pregações pelo próprio site", e deu o canal: youtube.com/@guiachurchtv.

   Este arquivo é a parte sem navegador e sem rede (testada em
   scripts/tv.test.mjs): ler o feed do canal, arrumar o título de cada
   transmissão e montar os endereços. Quem busca o feed é lib/site/tv-fonte.ts.

   DE ONDE VÊM AS MENSAGENS. Do feed público do YouTube (Atom, sem chave): a
   lista "transmissões ao vivo" do canal, que são os cultos, as 15 mais novas.
   Os Shorts e os vídeos avulsos ficam de fora. Culto novo no canal entra na
   página sozinho, sem publicar o site de novo.

   O TÍTULO. O canal escreve em caixa alta, no formato do YouTube:
     "EMANUEL: DEUS NÃO TE ENVIA SOZINHO - CULTO DE CELEBRAÇÃO - ALTOMIR RANGEL"
   Na página isso vira o tema ("Emanuel: Deus não te envia sozinho"), o
   culto ("Celebração") e quem pregou ("Altomir Rangel"). Título fora do
   formato não quebra: sai inteiro, só com a caixa arrumada.

   A DATA. O feed só traz a hora em que o vídeo ficou público, que cai de
   madrugada, no dia seguinte ao culto. Mostrar essa data seria errar o dia do
   culto por um. Por isso a página só mostra a data quando o próprio título a
   traz ("29 DE NOVEMBRO DE 2026").
   ============================================================================= */

export const CANAL = {
  id: 'UCm1qdhlySyNhwim44o1c_Gw',
  arroba: '@guiachurchtv',
  url: 'https://www.youtube.com/@guiachurchtv',
  /** o YouTube leva daqui para a transmissão que estiver no ar; sem nenhuma, para o canal */
  aoVivo: 'https://www.youtube.com/@guiachurchtv/live',
  transmissoes: 'https://www.youtube.com/@guiachurchtv/streams',
  inscrever: 'https://www.youtube.com/@guiachurchtv?sub_confirmation=1',
} as const;

/** o feed das transmissões do canal: a lista "UULV" + o id do canal sem o "UC" */
export const FEED = `https://www.youtube.com/feeds/videos.xml?playlist_id=UULV${CANAL.id.slice(2)}`;
/** a reserva do feed: todos os envios do canal (os Shorts saem na leitura) */
export const FEED_ENVIOS = `https://www.youtube.com/feeds/videos.xml?channel_id=${CANAL.id}`;

/** o que o feed diz de um vídeo, como o YouTube escreve */
export type Bruto = { id: string; titulo: string; publicado: string; descricao?: string; visualizacoes?: number };
/** o que a página mostra */
export type Mensagem = {
  id: string;
  /** o nome que vai na tela: o tema da mensagem, ou o culto quando o título não traz tema */
  titulo: string;
  /** "Celebração", "Celebração e Ceia", "Follow"; nulo quando o título não diz */
  culto: string | null;
  pregador: string | null;
  /** "29 de novembro", só quando o título do canal traz a data */
  data: string | null;
  /** a linha pequena embaixo do nome: o que o título disse além do tema */
  linha: string;
  /** quando o vídeo ficou público (ISO), para o Google; nulo se o canal não disse */
  publicado: string | null;
  descricao: string | null;
  /** o título inteiro, como está no canal */
  original: string;
};

/** o id de um vídeo do YouTube: onze caracteres, letras, números, - e _ */
export const idValido = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{11}$/.test(s);

/* ------------------------------------------------------------- o feed --- */

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** o texto de um campo do XML: as entidades de volta, os espaços num só */
export function semEntidades(t: string): string {
  return t
    .replace(/&#(x?)([0-9a-fA-F]+);/g, (tudo, hexa, n) => {
      const c = parseInt(n, hexa ? 16 : 10);
      return Number.isFinite(c) && c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : tudo;
    })
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTIDADES[e])
    .replace(/[ \t\r]+/g, ' ')
    .trim();
}
const campo = (entrada: string, tag: string) => new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(entrada)?.[1];

/** as entradas do feed, na ordem em que vêm (a mais nova primeiro), sem Shorts,
 *  sem repetição e só as que têm id, título e data legíveis */
export function lerFeed(xml: string): Bruto[] {
  const vistos = new Set<string>();
  const saida: Bruto[] = [];
  for (const m of String(xml || '').matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = campo(e, 'yt:videoId')?.trim();
    const titulo = semEntidades(campo(e, 'title') || '');
    const publicado = campo(e, 'published')?.trim() || '';
    const link = /<link[^>]*\shref="([^"]+)"/.exec(e)?.[1] || '';
    if (!idValido(id) || !titulo || vistos.has(id)) continue;
    if (link.includes('/shorts/')) continue;
    if (!Number.isFinite(Date.parse(publicado))) continue;
    vistos.add(id);
    const descricao = semEntidades((campo(e, 'media:description') || '').replace(/\n+/g, ' '));
    const views = /<media:statistics[^>]*\sviews="(\d+)"/.exec(e)?.[1];
    saida.push({ id, titulo, publicado, ...(descricao ? { descricao } : {}), ...(views !== undefined ? { visualizacoes: Number(views) } : {}) });
  }
  return saida;
}

/* TRANSMISSÃO MARCADA NÃO É MENSAGEM · 05/12/2026

   O feed da lista de transmissões traz também a transmissão AGENDADA, assim
   que ela é criada no YouTube. Medido em 05/12, 18h20: em 1º lugar vinha
   "Ceia do Senhor na Guia Church | 10h #aovivo", criada em 04/12 às 20h14,
   para domingo 06/12 às 10h, com 0 visualizações; a página /tv a mostrava
   como "A mais recente", com o botão "Assistir", 15 horas antes de começar
   (o YouTube só responde "Este evento ao vivo começará em 15 horas").

   O sinal que o feed dá é esse: 0 visualizações num vídeo recente. Gravação
   de verdade tem visualização na primeira hora; transmissão no ar também
   conta. Vídeo antigo com 0 (raro, mas possível) não entra na regra: só os
   criados nos últimos 15 dias. O estado exato (agendada, ao vivo, terminou)
   quem lê é a página de links, pela /live do canal (lib/links/aovivo.ts). */
const QUINZE_DIAS_MS = 15 * 86400000;
export function pareceAgendada(b: Bruto, agora: Date = new Date()): boolean {
  if (b.visualizacoes !== 0) return false;
  const t = Date.parse(b.publicado);
  return Number.isFinite(t) && agora.getTime() - t < QUINZE_DIAS_MS;
}

/* ----------------------------------------------------------- o título --- */

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const RE_DATA = new RegExp(`\\b(\\d{1,2})(?:º)? DE (${MESES.join('|')})(?: DE (\\d{4}))?\\b`, 'i');
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

/* nomes que não podem ficar em minúscula no meio da frase. A lista é curta de
   propósito: o que a casa prega (os nomes de Deus, gente e lugares da Bíblia)
   e as marcas da casa. Palavra que também é comum ("pai", "marcos", "guia")
   fica de fora: errar para minúscula um nome raro é menor do que gritar
   "GUIA" no meio de "o Espírito que guia". */
const PROPRIOS = [
  'Deus', 'Jesus', 'Cristo', 'Senhor', 'Jeová', 'Emanuel', 'Messias', 'Bíblia', 'Natal', 'Páscoa', 'Pentecostes',
  'Israel', 'Judá', 'Sião', 'Jerusalém', 'Belém', 'Nazaré', 'Galileia', 'Egito', 'Canaã', 'Jericó', 'Jordão', 'Babilônia', 'Betel', 'Peniel', 'Getsêmani', 'Calvário',
  'Abraão', 'Isaque', 'Jacó', 'José', 'Moisés', 'Josué', 'Calebe', 'Gideão', 'Sansão', 'Samuel', 'Saul', 'Davi', 'Golias', 'Salomão', 'Elias', 'Eliseu',
  'Isaías', 'Jeremias', 'Ezequiel', 'Daniel', 'Jonas', 'Jó', 'Noé', 'Ester', 'Rute', 'Maria', 'Marta', 'Lázaro', 'Pedro', 'Paulo', 'João', 'Tiago', 'Mateus', 'Lucas', 'Zaqueu', 'Bartimeu',
  'Adulão', 'Baca', 'Hefzibá', 'Shalom', 'Hineni', 'Tsur', 'Parats',
];
/* de mais de uma palavra: a marca da casa só é "GUIA" quando vem com o sobrenome */
const COMPOSTOS: Array<[RegExp, string]> = [
  [/espírito santo/gi, 'Espírito Santo'],
  [/guia church tv/gi, 'GUIA Church TV'],
  [/guia church/gi, 'GUIA Church'],
  [/guia (blush|kids|servir|follow)/gi, 'GUIA $1'],
  [/follow camp/gi, 'Follow Camp'],
  /* "virada" sozinha é palavra comum ("a virada da sua vida"); com o ano, é o evento da casa */
  [/virada (\d{4})/gi, 'Virada $1'],
  [/barra da tijuca/gi, 'Barra da Tijuca'],
  [/rio de janeiro/gi, 'Rio de Janeiro'],
];
const MAIUSCULA = (p: string) => p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1);
const DEPOIS_DA_MARCA = new Map([['blush', 'Blush'], ['kids', 'Kids'], ['servir', 'Servir'], ['follow', 'Follow']]);
const RE_PROPRIOS = new RegExp(`(?<![\\p{L}\\p{N}])(${PROPRIOS.map(p => p.toLocaleLowerCase('pt-BR')).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
const DE_VOLTA = new Map(PROPRIOS.map(p => [p.toLocaleLowerCase('pt-BR'), p]));

/** a frase em caixa de frase: só a primeira letra e os nomes próprios em maiúscula */
export function frase(t: string): string {
  let s = t.replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
  if (!s) return '';
  s = s.replace(RE_PROPRIOS, p => DE_VOLTA.get(p) || p);
  for (const [re, certo] of COMPOSTOS) {
    s = s.replace(re, (tudo, a?: string) => (typeof a === 'string' ? certo.replace('$1', DEPOIS_DA_MARCA.get(a.toLowerCase()) || MAIUSCULA(a)) : certo));
  }
  return MAIUSCULA(s);
}

/** o texto veio "gritando" (todas as letras em maiúscula, como o canal escreve)? */
export const emCaixaAlta = (t: string) => /\p{L}/u.test(t) && t === t.toLocaleUpperCase('pt-BR');
/* só o que veio em caixa alta é reescrito: um título que o canal já escreveu com
   maiúsculas e minúsculas sai como foi escrito (quem escreveu sabe os nomes próprios) */
const emFrase = (t: string) => (emCaixaAlta(t) ? frase(t) : t.replace(/\s+/g, ' ').trim());

/** o nome de uma pessoa: cada palavra com a inicial maiúscula, menos "de", "da", "dos"... */
export function nomeDePessoa(t: string): string {
  if (!emCaixaAlta(t)) return t.replace(/\s+/g, ' ').trim();
  return t.replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR').split(' ')
    .map((p, i) => (i > 0 && PARTICULAS.has(p) ? p : MAIUSCULA(p))).join(' ');
}

/* parece nome de gente: de uma a quatro palavras, só letras, e nenhuma delas é
   palavra de frase ("UM NOVO TEMPO" depois do culto é subtítulo, não pregador) */
const NAO_E_NOME = new Set(['um', 'uma', 'o', 'a', 'os', 'as', 'no', 'na', 'nos', 'nas', 'em', 'para', 'pra', 'por', 'com', 'sem', 'que', 'não', 'é', 'se', 'ao', 'à',
  'meu', 'minha', 'teu', 'tua', 'seu', 'sua', 'nosso', 'nossa', 'culto', 'vivo', 'guia', 'church', 'ceia', 'santa', 'batismo', 'batismos', 'louvor', 'adoração', 'oração',
  'jejum', 'jovens', 'mulheres', 'homens', 'casais', 'crianças', 'família', 'parte', 'especial']);
export const pareceNome = (t: string) => /^[\p{L}'.]+(?: [\p{L}'.]+){0,3}$/u.test(t)
  && !t.toLocaleLowerCase('pt-BR').split(' ').some(p => NAO_E_NOME.has(p.replace(/\.$/, '')));

/* a data escrita no título ("29 DE NOVEMBRO DE 2026") e o que sobra sem ela */
function dataDoTitulo(t: string): { data: string; resto: string } | null {
  const m = RE_DATA.exec(t);
  if (!m) return null;
  const dia = Number(m[1]);
  if (dia < 1 || dia > 31) return null;
  return { data: `${dia} de ${m[2].toLocaleLowerCase('pt-BR')}`, resto: (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() };
}

/** o título do canal vira o que a página mostra (ver o cabeçalho do arquivo) */
export function arrumar(b: Bruto): Mensagem {
  const original = b.titulo.replace(/\s+/g, ' ').trim();
  /* as marcas do YouTube saem: hashtags, a hora ("| 10H") e o "GUIA CHURCH" que só assina o fim */
  const limpo = original.replace(/#[\p{L}\p{N}_]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const partes = limpo.split(/\s+[-–—|]\s+/).map(p => p.trim()).filter(Boolean);

  let culto: string | null = null, pregador: string | null = null, data: string | null = null;
  /* o nome inteiro do culto, para quando o título não traz tema ("Culto da Virada 2027") */
  let cultoInteiro: string | null = null;
  const tema: string[] = [];
  let depoisDoCulto = false;

  for (const parte of partes) {
    if (/^\d{1,2}H(\d{2})?$/i.test(parte) || /^AO VIVO$/i.test(parte)) continue;
    /* a data só sai de onde ela é dado, não assunto: sozinha entre os traços,
       ou dentro do nome do culto ("CULTO FOLLOW COM FULANO 31 DE OUTUBRO DE 2026").
       Um tema que cite uma data ("7 de setembro: ...") fica inteiro. */
    const sozinha = dataDoTitulo(parte);
    if (sozinha && !sozinha.resto) { data = data ?? sozinha.data; continue; }

    if (/^CULTO\b/i.test(parte)) {
      depoisDoCulto = true;
      const d = dataDoTitulo(parte);
      if (d) data = data ?? d.data;
      let c = (d ? d.resto : parte).replace(/\bAO VIVO\b/gi, ' ').replace(/\bGUIA CHURCH\b\s*$/i, ' ').replace(/\s+/g, ' ').trim();
      const com = /^(.*?)\s+COM\s+(.+)$/i.exec(c);
      if (com && pareceNome(com[2])) { c = com[1]; pregador = pregador ?? nomeDePessoa(com[2]); }
      if (/^CULTO FOLLOW$/i.test(c)) { culto = 'Follow'; cultoInteiro = 'Culto Follow'; }
      else if (/^CULTO DE CELEBRAÇÃO E CEIA$/i.test(c)) { culto = 'Celebração e Ceia'; cultoInteiro = 'Culto de Celebração e Ceia'; }
      else if (/^CULTO DE CELEBRAÇÃO$/i.test(c)) { culto = 'Celebração'; cultoInteiro = 'Culto de Celebração'; }
      else {
        /* outro culto ("CULTO DA VIRADA 2027"): o nome sai como o canal escreveu, com o "da" dele */
        const resto = c.replace(/^CULTO\s+(?:(?:DE|DA|DO|DAS|DOS)\s+)?/i, '');
        cultoInteiro = emFrase(c) || null;
        culto = (resto ? emFrase(resto) : '') || null;
      }
      continue;
    }
    if (depoisDoCulto && !pregador && pareceNome(parte)) { pregador = nomeDePessoa(parte); continue; }
    tema.push(parte);
  }

  const temTema = tema.length > 0;
  const titulo = temTema ? tema.map(emFrase).join(' · ') : cultoInteiro || emFrase(limpo) || original;
  /* a linha de baixo não repete o que o nome já disse */
  const linha = [temTema ? culto : null, pregador, data].filter(Boolean).join(' · ');
  const publicado = Number.isFinite(Date.parse(b.publicado)) ? new Date(b.publicado).toISOString() : null;
  return { id: b.id, titulo, culto, pregador, data, linha, publicado, descricao: b.descricao?.trim() || null, original };
}

/* --------------------------------------------------------- endereços --- */

/** a capa de um vídeo, servida pelo próprio site (app/(igreja)/tv/capa): p = 320, m = 640, g = 1280 de largura */
export type Tamanho = 'p' | 'm' | 'g';
export const capa = (id: string, tam: Tamanho) => `/tv/capa/${id}-${tam}.jpg`;
/** as três larguras de uma vez, para o srcset */
export const capas = (id: string) => `${capa(id, 'p')} 320w, ${capa(id, 'm')} 640w, ${capa(id, 'g')} 1280w`;

/* de onde a capa vem no YouTube, da melhor para a que sempre existe. A "m"
   (sddefault) é 4:3 com tarja; a página corta em 16:9 e a tarja some. */
export const NO_YOUTUBE: Record<Tamanho, readonly string[]> = {
  g: ['hq720', 'maxresdefault', 'sddefault', 'hqdefault'],
  m: ['sddefault', 'hqdefault'],
  p: ['mqdefault', 'hqdefault'],
};
/** "8eudNk-fsSo-g.jpg" → { id, tam }; qualquer outra coisa → null */
export function arquivoDaCapa(arquivo: string): { id: string; tam: Tamanho } | null {
  const m = /^([A-Za-z0-9_-]{11})-(p|m|g)\.jpg$/.exec(arquivo);
  return m ? { id: m[1], tam: m[2] as Tamanho } : null;
}

/** o player do YouTube no modo sem cookie até o play; `tocar` pede o início imediato */
export function player(id: string, tocar = false): string {
  const q = new URLSearchParams({ rel: '0', playsinline: '1', color: 'white', hl: 'pt-BR', iv_load_policy: '3' });
  if (tocar) q.set('autoplay', '1');
  return `https://www.youtube-nocookie.com/embed/${id}?${q}`;
}
export const noYouTube = (id: string) => `https://www.youtube.com/watch?v=${id}`;
/** a sonda do player (components/tv/Player.tsx): um arquivo de 1 kB no MESMO servidor do
 *  player. Se ele não responde (YouTube barrado na rede, sem internet), o player também
 *  não vai chegar. É o ícone do site, que nenhum bloqueador de anúncio barra sozinho:
 *  o endereço de teste do YouTube (/generate_204) é barrado por vários, e a página
 *  acharia que o YouTube caiu justamente para quem ele funciona. */
export const SONDA = 'https://www.youtube-nocookie.com/favicon.ico';

/** quantas mensagens cabem na grade sem deixar linha incompleta em 2 nem em 3 colunas */
export function quantasNaGrade(total: number): number {
  return total >= 12 ? 12 : total >= 6 ? 6 : total;
}

/* --------------------------------------------- o dono de um vídeo (oEmbed) --- */

/** a resposta do oEmbed do YouTube é de um vídeo DESTE canal? (guiachurch.com/tv/<id>
 *  não pode virar vitrine de vídeo alheio só porque alguém escreveu o id no endereço) */
export function ehDoCanal(resposta: unknown): resposta is { title: string; author_url: string } {
  if (!resposta || typeof resposta !== 'object') return false;
  const { title, author_url } = resposta as { title?: unknown; author_url?: unknown };
  if (typeof title !== 'string' || !title.trim() || typeof author_url !== 'string') return false;
  const dono = author_url.trim().replace(/\/+$/, '').toLowerCase();
  return dono === CANAL.url.toLowerCase() || dono === `https://www.youtube.com/channel/${CANAL.id}`.toLowerCase();
}
export const oEmbed = (id: string) => `https://www.youtube.com/oembed?url=${encodeURIComponent(noYouTube(id))}&format=json`;
