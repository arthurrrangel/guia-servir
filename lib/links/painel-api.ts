'use client';
/* O painel da página de links fala com o banco pela MESMA porta das Demandas
   (05/12/2026, migração 124), como o da Virada e o do Follow Camp: o link
   pessoal guardado ou a sessão do e-mail. Quem decide se pode é o banco
   (`links_*` respondem SEM_ACESSO e SO_ADMIN), não esta tela. SEM_SISTEMA: a
   124 ainda não rodou. */
import { rpcCom, meuToken } from '@/lib/demandas/api';
import { sb } from '@/lib/supabase';
import type { LinhaDoBanco } from './itens';

const rpc = <T>(nome: string, args: Record<string, unknown>) => rpcCom<T>(sb() as any, nome, args);

export type Historico = { id: number; item_id: string; acao: string; por: string | null; em: string };
export type DadosDoPainel = { eu: string; agora: string; itens: LinhaDoBanco[]; historico: Historico[] };
export type Metricas = {
  dias: number;
  visitas: number;
  cliques: number;
  conversoes: number;
  porLink: { id: string; cliques: number }[];
  porConversao: { id: string; n: number }[];
  porOrigem: { origem: string; visitas: number; cliques: number }[];
  porCampanha: { campanha: string; visitas: number; cliques: number; conversoes: number }[];
  porApp: { app: string; visitas: number }[];
  porDia: { dia: string; visitas: number; cliques: number }[];
  porTopo: { topo: string; cliques: number }[];
};

export const lerPainel = () => rpc<DadosDoPainel>('links_painel', { p_token: meuToken() });
export const salvarItem = (id: string, dados: Record<string, unknown>) =>
  rpc<Record<string, never>>('links_salvar', { p_token: meuToken(), p_id: id, p_dados: dados });
export const mudarVisibilidade = (id: string, modo: 'ocultar' | 'mostrar' | 'padrao') =>
  rpc<Record<string, never>>('links_apagar', { p_token: meuToken(), p_id: id, p_modo: modo });
export const ordenarGrupo = (ids: string[]) => rpc<Record<string, never>>('links_ordenar', { p_token: meuToken(), p_ids: ids });
export const lerMetricas = (dias: number) => rpc<Metricas>('links_metricas', { p_token: meuToken(), p_dias: dias });

/** Pede à página para buscar a lista nova agora (senão ela vem em até 2 minutos). Nunca falha alto. */
export async function avisarPagina(): Promise<boolean> {
  try {
    const sessao = await sb()?.auth.getSession();
    const jwt = sessao?.data?.session?.access_token;
    const r = await fetch('/api/links/revalidar', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) },
      body: JSON.stringify({ t: meuToken() }),
    });
    return r.ok;
  } catch {
    return false;
  }
}
