/* =============================================================================
   guiachurch.com/links · O QUE A PÁGINA PRECISA SABER AGORA · 05/12/2026

   A parte com rede da página de links. Roda só no servidor. Junta:

   · a TRANSMISSÃO (lib/links/aovivo.ts): API do YouTube se houver chave
     (YOUTUBE_API_KEY), senão a página /live do canal, senão o horário dos
     cultos. Perto de culto (3 h antes até 6 h depois) ou com transmissão
     marcada para as próximas 3 h, conferida a cada minuto; no resto da
     semana, a cada 10. Nunca lança erro.
   · a ÚLTIMA MENSAGEM (lib/site/tv-fonte.ts, a mesma lista do /tv, que já
     deixa de fora a transmissão agendada).
   · os LINKS (lib/links/padrao.ts), com a inscrição da Virada aberta só
     enquanto a reserva estiver aberta e houver vaga (lib/virada.ts e o banco).

   Tudo cai para a reserva quando a fonte falha: a página nunca sai vazia.
   ============================================================================= */
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { momentoDaSemana } from './agenda';
import { estadoDaLive, tituloDaCasa, type EstadoLive } from './aovivo';
import { montarPagina, type Pagina } from './destaques';
import { destinoFixo } from './destinos';
import { ENCONTROS, ITENS_PADRAO } from './padrao';
import type { Item, Pregacao } from './tipos';
import { CANAL } from '@/lib/site/tv';
import { mensagens } from '@/lib/site/tv-fonte';
import { reservaAberta } from '@/lib/virada';
import { vagasNoBanco } from '@/lib/virada-banco';

const ESPERA_MS = 3500;
const TRES_HORAS = 3 * 3600_000;

const consultar = () =>
  estadoDaLive({ canalId: CANAL.id, encontros: ENCONTROS, chaveApi: process.env.YOUTUBE_API_KEY || null, timeoutMs: ESPERA_MS });
const livePerto = unstable_cache(consultar, ['links', 'live', 'perto', 'v1'], { revalidate: 60 });
const liveLonge = unstable_cache(consultar, ['links', 'live', 'longe', 'v1'], { revalidate: 600 });

/** o estado da transmissão, com a frequência certa para a hora */
export async function live(agora: Date): Promise<EstadoLive> {
  if (momentoDaSemana(ENCONTROS, agora).chave !== 'semana') return tituloDaCasa(await livePerto());
  const longe = await liveLonge();
  if (longe.estado === 'ao-vivo' || longe.estado === 'provavel') return tituloDaCasa(await livePerto());
  if (longe.estado === 'agendado' && Math.abs(Date.parse(longe.inicio) - agora.getTime()) <= TRES_HORAS) return tituloDaCasa(await livePerto());
  return tituloDaCasa(longe);
}

/* as vagas da Virada: a cada 5 minutos basta (a página da Virada confere na hora) */
const vagas = unstable_cache(async () => vagasNoBanco().catch(() => null), ['links', 'virada-vagas', 'v1'], { revalidate: 300 });

async function itens(agora: Date): Promise<Item[]> {
  const noPrazo = reservaAberta(agora.getTime());
  const v = noPrazo ? await vagas() : null;
  const aberta = noPrazo && !(v && (v.restantes <= 0 || !v.aberta));
  return ITENS_PADRAO.map((i) => (i.id === 'virada-2027' && i.evento ? { ...i, evento: { ...i.evento, inscricao: aberta } } : i));
}

async function ultimaMensagem(): Promise<Pregacao | null> {
  const { lista } = await mensagens();
  const m = lista[0];
  return m ? { videoId: m.id, titulo: m.titulo, publicadoEm: m.publicado ?? '', href: `/tv/${m.id}` } : null;
}

export async function carregarPagina(agora: Date = new Date()): Promise<Pagina> {
  const [estado, pregacao, lista] = await Promise.all([live(agora), ultimaMensagem(), itens(agora)]);
  return montarPagina({ itens: lista, encontros: ENCONTROS, live: estado, pregacao, agora });
}

/** a mesma página para os metadados e o corpo de um mesmo pedido */
export const paginaDeAgora = cache(() => carregarPagina(new Date()));

/**
 * Para onde vai o clique em /links/ir/<id>. O endereço vem SEMPRE da lista da
 * casa (nunca do pedido): não existe redirecionamento aberto. null = id que
 * não existe.
 */
export async function destinoDoId(id: string, agora: Date = new Date()): Promise<string | null> {
  const fixo = destinoFixo(id);
  if (fixo) return fixo;
  if (id === 'ao-vivo' || id === 'transmissao') {
    const e = await live(agora);
    if (e.estado === 'ao-vivo' || e.estado === 'agendado') return `/tv/${e.videoId}`;
    return '/tv';
  }
  if (id === 'pregacao') return (await ultimaMensagem())?.href ?? '/tv';
  return null;
}
