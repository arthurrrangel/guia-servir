/* =============================================================================
   /api/links/revalidar · O PAINEL AVISA QUE SALVOU · 05/12/2026 (124)

   Sem isto, a página de links mostraria a mudança do painel em até 2 minutos
   (a lista do banco é guardada por 1 minuto e a página por 60 s). Com isto,
   na hora: o painel chama esta rota depois de salvar, e ela joga fora a lista
   guardada e a página.

   Só a administração das Demandas: a rota pergunta ao banco quem é, pela
   MESMA porta do painel (o link pessoal no corpo, ou a sessão do e-mail no
   Authorization), com `links_painel`. Resposta diferente de ok = 403.
   ============================================================================= */
import { revalidatePath, revalidateTag } from 'next/cache';
import { projetoDoSupabase } from '@/lib/supabase-chaves';
import { ETIQUETA_ITENS } from '@/lib/links/servidor';
import { deQuem, passe } from '@/lib/teto-de-taxa';

export const dynamic = 'force-dynamic';

const SEM_CACHE = { 'Cache-Control': 'no-store' };

export async function POST(req: Request) {
  if (!passe('links-revalidar:' + deQuem(req), 30, 600).ok) return Response.json({ ok: false }, { status: 429, headers: SEM_CACHE });
  let token: string | null = null;
  try {
    const j: unknown = await req.json();
    const t = j && typeof j === 'object' ? (j as Record<string, unknown>).t : null;
    token = typeof t === 'string' && t.length <= 200 ? t : null;
  } catch {
    /* sem corpo: vale a sessão do e-mail, se houver */
  }
  const { url, key } = projetoDoSupabase();
  const sessao = req.headers.get('authorization');
  const autorizacao = sessao && /^Bearer [\w.-]{20,4000}$/.test(sessao) ? sessao : `Bearer ${key}`;
  let ok = false;
  try {
    const r = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/links_painel`, {
      method: 'POST',
      headers: { apikey: key, Authorization: autorizacao, 'content-type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    const j: unknown = r.ok ? await r.json() : null;
    ok = !!j && typeof j === 'object' && (j as Record<string, unknown>).ok === true;
  } catch {
    ok = false;
  }
  if (!ok) return Response.json({ ok: false }, { status: 403, headers: SEM_CACHE });
  revalidateTag(ETIQUETA_ITENS);
  revalidatePath('/links');
  return Response.json({ ok: true }, { headers: SEM_CACHE });
}
