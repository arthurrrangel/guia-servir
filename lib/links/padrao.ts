/* =============================================================================
   guiachurch.com/links · O CONTEÚDO PADRÃO · 05/12/2026

   O que a página mostra. Nada escrito à mão que o site já saiba: endereço,
   horários, WhatsApp, mapa e canal vêm de lib/igreja.ts, a Virada de
   lib/virada.ts, o Follow Camp de lib/followcamp.ts, o canal de lib/site/tv.ts.
   Trocar ali muda aqui.

   O Linktree que esta página substitui (conferido em 05/12/2026): o 1º botão
   era o "Chá de Mulheres 28.11", já passado; o "site oficial" levava ao
   guiaservir.com; "Mensagens" ia para o canal pessoal do pastor; não havia
   Virada, cultos, endereço, oferta nem WhatsApp. Daqui, evento com data some
   sozinho quando acaba (lib/links/janelas.ts).

   A VIRADA, FIXADA E COM A IDENTIDADE DA NOITE: pedido do Arthur em 05/12
   ("utilize a idv do ano novo", com o ApVirada.pdf). Enquanto ela estiver no
   ar, a página veste o tema dela; acabou a noite, a casa volta sozinha.
   ============================================================================= */
import type { Encontro } from './agenda';
import type { Item } from './tipos';
import { IGREJA, MAPA, SITE, SITE_FOLLOW, canalDeConversa } from '@/lib/igreja';
import { VIRADA } from '@/lib/virada';
import { FC27 } from '@/lib/followcamp';
import { CANAL } from '@/lib/site/tv';

export { CANAL };

/** "10h" → "10:00", "19h30" → "19:30" */
export function horaDoSite(texto: string | null): string | undefined {
  const m = /^(\d{1,2})h(\d{2})?$/.exec((texto ?? '').trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2] ?? '00'}` : undefined;
}

/* Durações: as mesmas de lib/site/relogio.ts (o culto vai até 11h30, "lá pelas
   11h30 estamos no café"; o Follow, 90 minutos). */
export const ENCONTROS: Encontro[] = [
  {
    id: 'celebracao',
    nome: 'Celebração',
    dias: [0],
    hora: horaDoSite(IGREJA.cultoHora),
    duracaoMin: 90,
    href: '/cultos',
    transmitido: true,
    principal: true,
    onde: IGREJA.rua,
  },
  ...(IGREJA.followHora
    ? [
        {
          id: 'follow',
          nome: 'Follow',
          dias: [6],
          hora: horaDoSite(IGREJA.followHora),
          duracaoMin: 90,
          href: `${SITE_FOLLOW}/`,
          /* nem todo Follow vai para o canal: a reserva por horário não promete
             ao vivo para ele (a leitura da /live vale para qualquer transmissão) */
          transmitido: false,
          onde: IGREJA.rua,
        } satisfies Encontro,
      ]
    : []),
  { id: 'pequena-guia', nome: 'Pequenas Guias', dias: [2, 3, 4], duracaoMin: 0, href: '/pequena-guia' },
];

/* o mesmo texto do "Avisar que vou" do /cultos: a equipe do WhatsApp reconhece a conversa */
export const avisarQueVou = () => canalDeConversa('Oi! Vou pela primeira vez no culto da GUIA e queria uma orientação. ').href;
export const pedidoDeOracao = () => canalDeConversa('Oi! Tenho um pedido de oração. ').href;

/** o álbum de fotos dos cultos, o mesmo que o Linktree tinha */
export const FOTOS = 'https://flic.kr/ps/487jLr';

export const ITENS_PADRAO: Item[] = [
  // Comece por aqui
  { id: 'cultos', tipo: 'link', grupo: 'comece', titulo: 'Cultos', apoio: `${IGREJA.cultoDia}, ${IGREJA.cultoHora}. Venha nos visitar`, href: '/cultos', icone: 'culto', prioridade: 70, momentos: { 'pre-culto:celebracao': 15 } },
  { id: 'como-chegar', tipo: 'link', grupo: 'comece', titulo: 'Como chegar', apoio: IGREJA.rua, href: MAPA, icone: 'mapa', prioridade: 60, momentos: { 'pre-culto': 35, 'culto-agora': 10 } },
  { id: 'primeira-vez', tipo: 'link', grupo: 'comece', titulo: 'É a sua primeira vez?', apoio: 'Alguém te recebe na porta', href: '/cultos#primeira-vez', icone: 'porta', prioridade: 55, momentos: { 'pre-culto:celebracao': 10 } },
  { id: 'quem-somos', tipo: 'link', grupo: 'comece', titulo: 'Quem somos', apoio: 'O que acreditamos e por quê', href: '/sobre', icone: 'igreja', prioridade: 30 },

  // Acompanhe
  { id: 'tv', tipo: 'link', grupo: 'acompanhe', titulo: IGREJA.canalNome, apoio: 'A mensagem de domingo', href: '/tv', icone: 'tv', prioridade: 50, momentos: { 'pos-culto:celebracao': 40 } },
  ...(IGREJA.followHora
    ? [{ id: 'follow', tipo: 'link', grupo: 'acompanhe', titulo: 'Follow', apoio: `Culto de jovens, sábado, ${IGREJA.followHora}`, href: `${SITE_FOLLOW}/`, icone: 'follow', prioridade: 45, momentos: { 'pre-culto:follow': 30, 'culto-agora:follow': 30 }, janelaDestaque: { dias: [6], de: '00:00', ate: '21:00' } } satisfies Item]
    : []),
  { id: 'fotos', tipo: 'link', grupo: 'acompanhe', titulo: 'Ache suas fotos', apoio: 'Os álbuns dos cultos e eventos', href: FOTOS, icone: 'foto', prioridade: 25, momentos: { 'pos-culto': 20 } },

  // Participe
  { id: 'pequena-guia', tipo: 'link', grupo: 'participe', titulo: 'Pequena Guia', apoio: 'Perto de onde você mora', href: '/pequena-guia', icone: 'casa', prioridade: 50, janelaDestaque: { dias: [1, 2, 3, 4], de: '00:00', ate: '23:59' } },
  { id: 'servir', tipo: 'link', grupo: 'participe', titulo: 'Quero servir', apoio: 'Encontre o seu lugar pra servir', href: `${SITE}/`, icone: 'maos', prioridade: 40 },
  { id: 'ja-sirvo', tipo: 'link', grupo: 'participe', titulo: 'Já sirvo', apoio: 'Minha escala, meus dias, meu líder', href: `${SITE}/eu`, icone: 'escala', prioridade: 20, momentos: { 'pre-culto': 5 } },
  { id: 'oracao', tipo: 'link', grupo: 'participe', titulo: 'Pedido de oração', apoio: 'Fale com a gente no WhatsApp', href: pedidoDeOracao(), icone: 'oracao', prioridade: 35 },

  // Contribua
  { id: 'ofertar', tipo: 'link', grupo: 'contribua', titulo: 'Dízimos e ofertas', apoio: 'Generosidade é um dos nossos pilares', href: '/ofertar', icone: 'oferta', prioridade: 40, momentos: { 'culto-agora:celebracao': 25 } },

  // Eventos com data: entram e saem sozinhos
  {
    id: 'virada-2027',
    tipo: 'evento',
    grupo: 'eventos',
    titulo: 'Virada 2027 na GUIA',
    apoio: 'Entrada franca, com inscrição',
    href: '/virada',
    icone: 'evento',
    prioridade: 60,
    fixado: true,
    tema: 'virada-2027',
    evento: {
      inicio: `${VIRADA.data}T${horaDoSite(VIRADA.chegada) ?? '19:30'}:00-03:00`,
      /* a noite: louvor, Palavra, jantar e os fogos da meia-noite */
      fim: '2027-01-01T01:00:00-03:00',
      local: `${VIRADA.endereco} - ${VIRADA.bairro}`,
      inscricao: true,
    },
  },
  {
    id: 'follow-camp-2027',
    tipo: 'evento',
    grupo: 'eventos',
    titulo: FC27.nome,
    apoio: 'Cinco noites no Carnaval, de 13 a 30 anos',
    href: '/followcamp',
    icone: 'evento',
    prioridade: 50,
    evento: {
      inicio: `${FC27.inicio}T00:00:00-03:00`,
      /* o dia 10 inteiro */
      fim: new Date(Date.parse(`${FC27.fim}T00:00:00-03:00`) + 86400000).toISOString(),
      inscricao: true,
      rotulo: FC27.datas,
    },
  },
];

export const REDES = [
  { id: 'instagram', titulo: 'Instagram da GUIA Church', href: IGREJA.instagram },
  { id: 'youtube', titulo: 'GUIA Church TV no YouTube', href: CANAL.url },
  { id: 'whatsapp', titulo: 'WhatsApp da GUIA Church', href: canalDeConversa().href },
] as const;
