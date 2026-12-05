/* =============================================================================
   guiachurch.com/links/ir/<id> · O CLIQUE · 05/12/2026

   Todo link da página de links passa por aqui: conta o clique e manda a
   pessoa para o destino. Funciona sem JavaScript.

   · O destino vem SEMPRE da lista da casa (lib/links/servidor.ts,
     destinoDoId), nunca do endereço: não existe redirecionamento aberto. Id
     que não existe volta para /links.
   · Destino da casa ganha ?de=links (lib/links/cliques.ts, destinoDoClique):
     a página de chegada sabe que a pessoa veio da bio.
   · A contagem não segura o redirecionamento: grava depois de responder
     (after), e falha de banco não aparece para ninguém.
   · Robô (prévia de link, buscador) é redirecionado e não é contado.
   ============================================================================= */
import { after } from 'next/server';
import { destinoDoClique, registro } from '@/lib/links/cliques';
import { destinoDoId } from '@/lib/links/servidor';
import { registrar } from '@/lib/links-banco';

export const dynamic = 'force-dynamic';

const CABECALHOS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const href = await destinoDoId(id);
  const destino = href ? destinoDoClique(href) : null;
  if (!destino) return new Response(null, { status: 307, headers: { Location: '/links', ...CABECALHOS } });

  const q = new URL(req.url).searchParams;
  const r = registro({ tipo: 'clique', itemId: id, params: q, referer: req.headers.get('referer'), ua: req.headers.get('user-agent'), topo: q.get('t') });
  if (r) after(() => registrar(r));
  return new Response(null, { status: 307, headers: { Location: destino, ...CABECALHOS } });
}
