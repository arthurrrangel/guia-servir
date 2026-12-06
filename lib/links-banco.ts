/* =============================================================================
   AS MÉTRICAS DA /links NO BANCO, PELO SERVIDOR · 05/12/2026 (migração 123)

   Uma linha por visita, clique ou inscrição que veio da página de links, em
   public.links_registros, pela chave de serviço (a tabela não tem política:
   a chave pública do navegador não lê nem grava nada ali).

   O que vai: o tipo, o id do link, a origem e a campanha já reduzidas a
   rótulo (lib/links/cliques.ts), o tipo de aparelho e o app. O que NÃO vai:
   IP, user-agent, identificador, cookie. Conta cliques e visitas, não pessoas.

   Nunca atrapalha: sem a chave, sem a 123 no banco ou com o banco fora, não
   grava e responde false. Quem chama não espera por isto (after()).
   ============================================================================= */
import type { Registro } from './links/cliques';
import type { LinhaDoBanco } from './links/itens';

if (typeof window !== 'undefined') throw new Error('lib/links-banco.ts é só do servidor');

const URL_PADRAO = 'https://qjtcaijhgldypudzyafz.supabase.co';

/* lido a cada chamada (e não na carga do módulo): o teste troca o endereço */
function config() {
  return {
    url: (process.env.NEXT_PUBLIC_SUPABASE_URL || URL_PADRAO).replace(/\/+$/, ''),
    chave: process.env.SUPABASE_SERVICE_ROLE || '',
  };
}

/** a linha como o banco espera (as colunas da 123) */
export function linhaDoRegistro(r: Registro) {
  return {
    tipo: r.tipo,
    item_id: r.itemId,
    origem: r.origem,
    campanha: r.campanha,
    dispositivo: r.dispositivo,
    app: r.app,
    topo: r.topo,
  };
}

let avisou = false;

export async function registrar(r: Registro, teto = 2500): Promise<boolean> {
  const { url, chave } = config();
  if (!chave) return false;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), teto);
  try {
    const res = await fetch(`${url}/rest/v1/links_registros`, {
      method: 'POST',
      headers: {
        apikey: chave,
        Authorization: `Bearer ${chave}`,
        'content-type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(linhaDoRegistro(r)),
      signal: ctl.signal,
      cache: 'no-store',
    });
    if (res.status !== 201 && !avisou) {
      avisou = true;
      /* só o motivo, uma vez por instância: 404 = falta a migração 123 */
      console.warn(`[links] o banco não gravou a métrica (${res.status})`);
    }
    return res.status === 201;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/** O que o painel mudou ou criou (migração 124). Lança erro quando o banco não responde: quem
 *  guarda (lib/links/servidor.ts) fica com a última lista boa, e sem nenhuma usa a do código. */
export async function lerItensDoBanco(teto = 3000): Promise<LinhaDoBanco[]> {
  const { url, chave } = config();
  if (!chave) return [];
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), teto);
  try {
    const res = await fetch(`${url}/rest/v1/links_itens?select=id,dados,ordem,apagado`, {
      headers: { apikey: chave, Authorization: `Bearer ${chave}` },
      signal: ctl.signal,
      cache: 'no-store',
    });
    /* 404: a 124 ainda não rodou; vale a lista do código */
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`links_itens respondeu ${res.status}`);
    const j: unknown = await res.json();
    return Array.isArray(j) ? (j as LinhaDoBanco[]) : [];
  } finally {
    clearTimeout(t);
  }
}
