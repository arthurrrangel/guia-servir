/* =============================================================================
   DE ONDE A GUIA CHURCH TV BUSCA AS MENSAGENS · 30/11/2026

   A parte com rede de lib/site/tv.ts. Roda só no servidor.

   A LISTA vem do feed público do canal (lib/site/tv.ts, FEED), guardada por
   15 minutos. Guarda-se a lista já lida e conferida, não a resposta crua: se
   o YouTube devolver uma página de erro com status 200, nada é guardado e a
   lista boa de antes continua valendo (o Next mantém o último valor quando a
   renovação falha).

   SEM REDE (o build local, uma queda do YouTube logo depois de um deploy): a
   página sai com a lista de reserva (lib/site/tv-acervo.ts). Ela nunca sai
   vazia e nunca derruba o build.

   UM VÍDEO QUE NÃO ESTÁ NA LISTA (um culto antigo, que já saiu das 15 mais
   novas): guiachurch.com/tv/<id> só abre se o YouTube confirmar que o vídeo é
   deste canal (oEmbed, sem chave). Id de outro canal dá 404.
   ============================================================================= */
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { ACERVO } from './tv-acervo';
import { FEED, FEED_ENVIOS, arrumar, ehDoCanal, idValido, lerFeed, oEmbed, pareceAgendada, type Bruto, type Mensagem } from './tv';

/** de quanto em quanto tempo a página confere o canal (segundos) */
export const RENOVA = 900;
const ESPERA_MS = 4000;

async function texto(url: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(ESPERA_MS), headers: { 'accept-language': 'pt-BR,pt;q=0.9' } });
  if (!r.ok) throw new Error(`${r.status} em ${new URL(url).pathname}`);
  return r.text();
}

/* a lista conferida: quem não trouxer nenhuma mensagem legível falha, e falha não é guardada */
const doCanal = unstable_cache(async (): Promise<Bruto[]> => {
  let brutos: Bruto[] = [];
  try { brutos = lerFeed(await texto(FEED)); } catch { /* tenta os envios, logo abaixo */ }
  if (!brutos.length) brutos = lerFeed(await texto(FEED_ENVIOS));
  if (!brutos.length) throw new Error('o feed do canal veio sem nenhuma transmissão');
  return brutos;
}, ['guia-church-tv', 'lista', 'v2'], { revalidate: RENOVA });

export type Fonte = 'youtube' | 'reserva';

/* depois de uma falha, um minuto sem tentar de novo: num build sem rede são
   dezenas de páginas pedindo a mesma lista, e cada tentativa espera o prazo */
const TREGUA_MS = 60000;
let semCanalAte = 0;
const reserva = () => ({ lista: ACERVO.map(arrumar), fonte: 'reserva' as Fonte });

/** as mensagens do canal, a mais nova primeiro; nunca falha e nunca vem vazia.
 *  Na mesma página (os metadados e o corpo) a lista é pedida uma vez só. */
/* `marcada`: a transmissão que o canal já agendou e ainda não começou (fica
   fora da lista; ver pareceAgendada em lib/site/tv.ts). A conta é feita a
   cada pedido, e não na lista guardada: ela depende da hora. */
export const mensagens = cache(async (): Promise<{ lista: Mensagem[]; fonte: Fonte; marcada?: Mensagem }> => {
  if (Date.now() < semCanalAte) return reserva();
  try {
    const agora = new Date();
    const brutos = await doCanal();
    const marcada = brutos.find(b => pareceAgendada(b, agora));
    const lista = brutos.filter(b => !pareceAgendada(b, agora)).map(arrumar);
    if (!lista.length) return reserva();
    return { lista, fonte: 'youtube', ...(marcada ? { marcada: arrumar(marcada) } : {}) };
  } catch (e) {
    semCanalAte = Date.now() + TREGUA_MS;
    console.warn('[tv] o canal não respondeu; a página sai com a lista de reserva.', e instanceof Error ? e.message : e);
    return reserva();
  }
});

/* o vídeo é do canal? Guarda o sim e o não por um dia; falha de rede não é resposta e não é guardada */
const conferido = unstable_cache(async (id: string): Promise<{ titulo: string } | null> => {
  const r = await fetch(oEmbed(id), { signal: AbortSignal.timeout(ESPERA_MS) });
  /* 400, 401, 403 e 404: o vídeo não existe, é privado ou não pode ser embutido */
  if (r.status >= 400 && r.status < 500) return null;
  if (!r.ok) throw new Error(`oEmbed ${r.status}`);
  const dados: unknown = await r.json();
  return ehDoCanal(dados) ? { titulo: dados.title } : null;
}, ['guia-church-tv', 'video', 'v1'], { revalidate: 86400 });

/** uma mensagem pelo id: da lista do canal, ou um vídeo mais antigo que o YouTube confirma ser do canal */
export async function umaMensagem(id: string): Promise<Mensagem | null> {
  if (!idValido(id)) return null;
  const { lista } = await mensagens();
  const daLista = lista.find(m => m.id === id);
  if (daLista) return daLista;
  try {
    const v = await conferido(id);
    return v ? arrumar({ id, titulo: v.titulo, publicado: '' }) : null;
  } catch (e) {
    /* sem resposta do YouTube: o que está na lista de reserva é sabidamente do canal e
       abre assim mesmo; o resto fica sem página até dar para conferir */
    const daReserva = ACERVO.find(b => b.id === id);
    if (daReserva) return arrumar(daReserva);
    console.warn('[tv] não deu para conferir o vídeo', id, e instanceof Error ? e.message : e);
    return null;
  }
}
