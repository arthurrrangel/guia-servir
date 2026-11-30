/* =============================================================================
   O FOLLOW CAMP NO BANCO, PELO SERVIDOR — 04/10/2026 (migração 110)

   As três gravações que o site faz sozinho: a ficha, o aviso de pagamento
   ("Avisar no WhatsApp" depois do Pix direto ou do link) e, quando houver a
   chave da API da Stone, os pedidos pagos que ela devolver. As três funções
   do banco são SÓ da chave de serviço (`SUPABASE_SERVICE_ROLE`): a chave
   pública do navegador não alcança nem o esquema `followcamp`.

   Só o servidor usa este arquivo. Ele nunca escreve no log o que foi enviado:
   só o motivo da falha.

   CONFERÊNCIA ESTRITA: só conta como gravado um 200 com `ok: true` no corpo.
   Função que não existe (a 110 ainda não rodou) responde 404 PGRST202, e a
   rota da ficha cai no WhatsApp, como antes.
   ============================================================================= */
if (typeof window !== 'undefined') throw new Error('lib/followcamp-banco.ts é só do servidor');

export type Gravacao = { ok: true; id?: string; repetido?: boolean; novos?: number; token?: string; repetida?: boolean; comprovantes?: number } | { ok: false; motivo: string; erro?: string };

const URL_PADRAO = 'https://qjtcaijhgldypudzyafz.supabase.co';

/* lido a cada chamada (e não na carga do módulo): o teste troca o endereço */
function config() {
  return {
    url: (process.env.NEXT_PUBLIC_SUPABASE_URL || URL_PADRAO).replace(/\/+$/, ''),
    chave: process.env.SUPABASE_SERVICE_ROLE || '',
  };
}

export const bancoLigado = () => !!config().chave;

/** De qual migração vem cada função, para o motivo dizer o que falta rodar. */
const MIGRACAO_DE: Record<string, number> = { fc27_minha: 114, fc27_plano_escolher: 114, fc27_comprovante_gravar: 114, fc27_pix_gerado: 121, fc27_pix_cancelar: 121 };

async function rpcDeServico(nome: string, args: Record<string, unknown>, teto = 8000): Promise<Gravacao> {
  const { url, chave } = config();
  if (!chave) return { ok: false, motivo: 'sem SUPABASE_SERVICE_ROLE' };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), teto);
  try {
    const r = await fetch(`${url}/rest/v1/rpc/${nome}`, {
      method: 'POST',
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
      body: JSON.stringify(args),
      signal: ctl.signal,
      cache: 'no-store',
    });
    let j: unknown = null;
    try { j = await r.json(); } catch { /* corpo vazio ou HTML */ }
    const o = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
    if (r.status === 200 && o.ok === true) {
      return {
        ok: true,
        ...(typeof o.id === 'string' ? { id: o.id } : {}),
        ...(o.repetido === true ? { repetido: true } : {}),
        ...(typeof o.novos === 'number' ? { novos: o.novos } : {}),
        ...(typeof o.token === 'string' ? { token: o.token } : {}),
        ...(o.repetida === true ? { repetida: true } : {}),
        ...(typeof o.comprovantes === 'number' ? { comprovantes: o.comprovantes } : {}),
      };
    }
    if (r.status === 404 || o.code === 'PGRST202') return { ok: false, motivo: `a migração ${MIGRACAO_DE[nome] ?? 110} não rodou (a função ${nome} não existe)` };
    return {
      ok: false,
      motivo: `banco respondeu ${r.status}${typeof o.erro === 'string' ? ` ${o.erro}` : typeof o.code === 'string' ? ` ${o.code}` : ''}`,
      ...(typeof o.erro === 'string' ? { erro: o.erro } : {}),
    };
  } catch (e) {
    return { ok: false, motivo: e instanceof Error && e.name === 'AbortError' ? 'banco demorou' : 'banco fora do ar' };
  } finally {
    clearTimeout(t);
  }
}

/** A ficha do site (os campos de `fichaParaBanco`, lib/followcamp-ficha.ts). */
export const gravarFicha = (p: Record<string, unknown>, teto = 8000) => rpcDeServico('fc27_ficha_gravar', { p }, teto);

/** Pergunta se o banco está pronto sem gravar nada (`{teste: true}`). */
export async function bancoResponde(): Promise<boolean> {
  const r = await rpcDeServico('fc27_ficha_gravar', { p: { teste: true } }, 5000);
  return r.ok;
}

/** "Paguei": vira uma linha INFORMADA, sem confirmação. */
export const informarPagamento = (p: Record<string, unknown>) => rpcDeServico('fc27_pagamento_informar', { p });

/** Os pedidos pagos que a API da Stone devolveu, já no formato da 110. */
export const gravarPedidosDaStone = (lista: Record<string, unknown>[]) => rpcDeServico('fc27_stone_gravar', { p: lista }, 15000);

/* ----------------------------------------------------- 114 · o link pessoal ---
   A página pessoal (/followcamp/minha/<token>) lê e grava SÓ por aqui: as
   três funções do banco são da chave de serviço, como as da 110. */

export type MinhaFicha = {
  campista: string; idade: number | null; irmao: string | null; valor: number | string | null;
  pagamento: string | null; parcelas: number | null; plano_em: string | null; recebida_em: string;
};
export type MeuPagamento = {
  codigo: string | null; valor: number | string; referente: string; forma: string;
  conferido: boolean; pago_em: string; criado_em: string; comprovantes: number;
};
export type Minha =
  | { ok: true; agora: string; ficha: MinhaFicha; pagamentos: MeuPagamento[] }
  | { ok: false; erro: 'LINK_INVALIDO' | 'CANCELADA' | 'FORA_DO_AR' };

/** O que a página pessoal mostra. Nunca lança: banco fora vira FORA_DO_AR. */
export async function lerMinha(token: string, teto = 8000): Promise<Minha> {
  const { url, chave } = config();
  if (!chave) return { ok: false, erro: 'FORA_DO_AR' };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), teto);
  try {
    const r = await fetch(`${url}/rest/v1/rpc/fc27_minha`, {
      method: 'POST',
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
      signal: ctl.signal,
      cache: 'no-store',
    });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    if (r.status === 200 && j && j.ok === true && j.ficha && Array.isArray(j.pagamentos)) {
      return { ok: true, agora: String(j.agora), ficha: j.ficha as MinhaFicha, pagamentos: j.pagamentos as MeuPagamento[] };
    }
    if (r.status === 200 && j && (j.erro === 'LINK_INVALIDO' || j.erro === 'CANCELADA')) return { ok: false, erro: j.erro };
    return { ok: false, erro: 'FORA_DO_AR' };
  } catch {
    return { ok: false, erro: 'FORA_DO_AR' };
  } finally {
    clearTimeout(t);
  }
}

/** A ficha passa para o carnê (uma vez). A 114 chama de "plano"; desde
 *  18/11/2026 o número não vale nada e vai sempre MARCA_DO_CARNE
 *  (lib/followcamp-carne.ts): o banco grava pagamento = 'carne' junto. */
export const escolherPlano = (token: string, parcelas: number) =>
  rpcDeServico('fc27_plano_escolher', { p_token: token, p_parcelas: parcelas });

/** O comprovante (e o aviso, se ainda não existe) na ficha do link. */
export const gravarComprovante = (p: Record<string, unknown>) => rpcDeServico('fc27_comprovante_gravar', { p }, 20000);

/* ------------------------------------------- 121 · o Pix gerado no banco ---
   A página pessoal grava o Pix na hora em que ele aparece na tela, antes de
   qualquer "Paguei", e pergunta pelo último não avisado. Gerar não é pagar:
   nada disto entra no balanço. */
export const gravarPixGerado = (p: { token: string; codigo: string; valor: number; meio: string }) =>
  rpcDeServico('fc27_pix_gerado', { p }, 5000);
export const cancelarPixGerado = (p: { token: string; codigo: string }) =>
  rpcDeServico('fc27_pix_cancelar', { p }, 5000);
export type PixPendente = { codigo: string; valor: number | string; meio: 'pixdireto' | 'cartaoLink'; criado_em: string };
/** O último Pix gerado e não avisado (48 horas), ou null. Nunca lança: sem banco ou sem a 121, null. */
export async function lerPixPendente(token: string, teto = 4000): Promise<PixPendente | null> {
  const { url, chave } = config();
  if (!chave) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), teto);
  try {
    const r = await fetch(`${url}/rest/v1/rpc/fc27_pix_pendente`, {
      method: 'POST',
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
      signal: ctl.signal,
      cache: 'no-store',
    });
    const j = await r.json().catch(() => null) as { ok?: boolean; pix?: PixPendente | null } | null;
    const x = r.status === 200 && j?.ok ? j.pix : null;
    return x && typeof x.codigo === 'string' && /^FC27[A-HJ-NP-Z2-9]{8}$/.test(x.codigo) ? x : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
