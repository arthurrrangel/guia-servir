/* =============================================================================
   /api/links/visita · A VISITA DA PÁGINA DE LINKS · 05/12/2026

   O aviso que components/links/Relogio.tsx manda uma vez por abertura da
   /links (sendBeacon). Corpo: { o, c, t } = a origem e a campanha já
   reduzidas a rótulo e o que estava no topo. Tudo passa de novo pelo
   limparRotulo (lib/links/cliques.ts): texto livre não chega ao banco.

   A INSCRIÇÃO QUE VEIO DA BIO: { tipo: 'conversao', item } vem do medir()
   do site (lib/site/medir-cliente.ts) quando a reserva da Virada é gravada
   numa página aberta pelo clique da /links (?de=links). Só itens da lista
   CONVERSOES contam.

   Responde 204 sempre, e rápido: o registro vai depois (after). Pedido de
   outro site (Origin de fora) e robô não contam. 30 por aparelho a cada 10
   minutos (lib/teto-de-taxa.ts) segura quem tentar inflar o número.
   ============================================================================= */
import { after } from 'next/server';
import { registro } from '@/lib/links/cliques';
import { registrar } from '@/lib/links-banco';
import { deQuem, passe } from '@/lib/teto-de-taxa';

export const dynamic = 'force-dynamic';

const NADA = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
const DA_CASA = /^https:\/\/(www\.)?(guiachurch|guiaservir|guiafollow)\.com$/;
/** as inscrições que a página de links acompanha */
const CONVERSOES = new Set(['virada-2027']);

export async function POST(req: Request) {
  const origemDoPedido = req.headers.get('origin');
  if (origemDoPedido && !DA_CASA.test(origemDoPedido) && process.env.NODE_ENV === 'production') return NADA();
  if (!passe('links:' + deQuem(req), 30, 600).ok) return NADA();

  let corpo: Record<string, unknown> = {};
  try {
    const j: unknown = await req.json();
    if (j && typeof j === 'object') corpo = j as Record<string, unknown>;
  } catch {
    return NADA();
  }
  const texto = (v: unknown) => (typeof v === 'string' ? v : null);
  const params = new URLSearchParams();
  const o = texto(corpo.o);
  const c = texto(corpo.c);
  if (o) params.set('o', o);
  if (c) params.set('c', c);
  const item = texto(corpo.item);
  const conversao = corpo.tipo === 'conversao' && item !== null && CONVERSOES.has(item);
  if (corpo.tipo !== undefined && !conversao) return NADA();
  const r = conversao
    ? registro({ tipo: 'conversao', itemId: item, params, referer: null, ua: req.headers.get('user-agent') })
    : registro({ tipo: 'visita', params, referer: null, ua: req.headers.get('user-agent'), topo: texto(corpo.t) });
  if (r) after(() => registrar(r));
  return NADA();
}
