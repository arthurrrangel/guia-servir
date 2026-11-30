'use client';
/* O painel do Follow Camp fala com o banco pela MESMA porta das Demandas
   (04/10/2026, migração 110): o link pessoal guardado ou a sessão do e-mail.
   Quem decide se pode é o banco (`fc27_*` respondem SEM_ACESSO e SO_ADMIN),
   não esta tela. Os erros de infraestrutura têm o mesmo nome que lá
   (`rpcCom`): SEM_SISTEMA quando a 110 ainda não rodou. */
import { rpcCom, meuToken } from './demandas/api';
import { sb } from './supabase';
import type { FichaBanco, PagamentoBanco } from './followcamp-painel';
import { MARCA_DO_CARNE } from './followcamp-carne';

const rpc = <T>(nome: string, args: Record<string, unknown>) => rpcCom<T>(sb() as any, nome, args);
const t = () => meuToken();

export type DadosDoPainel = { eu: string; agora: string; fichas: FichaBanco[]; pagamentos: PagamentoBanco[] };

export const lerPainel = () => rpc<DadosDoPainel>('fc27_painel', { p_token: t() });
export const lancarFicha = (p: Record<string, unknown>) => rpc<{ id: string }>('fc27_ficha_lancar', { p_token: t(), p });
export const cancelarFicha = (id: string, cancelar: boolean, motivo?: string) =>
  rpc<Record<string, never>>('fc27_ficha_cancelar', { p_token: t(), p_id: id, p_cancelar: cancelar, p_motivo: motivo ?? null });
export const registrarPagamento = (p: Record<string, unknown>) => rpc<{ id: string }>('fc27_pagamento_registrar', { p_token: t(), p });
export const ajustarPagamento = (id: string, p: Record<string, unknown>) =>
  rpc<Record<string, never>>('fc27_pagamento_ajustar', { p_token: t(), p_id: id, p });
export const apagarPagamento = (id: string) => rpc<Record<string, never>>('fc27_pagamento_apagar', { p_token: t(), p_id: id });

/* 114 · o comprovante que a pessoa mandou pelo link, e o carnê */
export type ComprovanteDoBanco = { id: string; tipo: string; criado_em: string; dados: string };
export const verComprovantes = (pagamento: string) =>
  rpc<{ comprovantes: ComprovanteDoBanco[] }>('fc27_comprovante_ver', { p_token: t(), p_pagamento: pagamento });
/** 18/11/2026: o carnê não tem plano. O fc27_ficha_plano da 114 continua sendo
 *  a porta: `parcelas` preenchida só marca a ficha como carnê, e o banco grava
 *  pagamento = 'carne' junto (lib/followcamp-carne.ts, MARCA_DO_CARNE). */
export const passarParaOCarne = (ficha: string) =>
  rpc<Record<string, never>>('fc27_ficha_plano', { p_token: t(), p_ficha: ficha, p_parcelas: MARCA_DO_CARNE });

/* 120 · quem vê o balanço dos líderes (/followcamp/balanco): a lista é só da
   administração, e o banco recusa o resto (SO_ADMIN) */
export type LeitorDoBalanco = { email: string; nome: string | null; incluido_em: string; incluido_por: string | null };
export const lerLeitores = () => rpc<{ leitores: LeitorDoBalanco[] }>('fc27_leitores', { p_token: t() });
export const incluirLeitor = (email: string, nome: string | null) =>
  rpc<{ email: string }>('fc27_leitor_incluir', { p_token: t(), p_email: email, p_nome: nome });
export const tirarLeitor = (email: string) =>
  rpc<Record<string, never>>('fc27_leitor_tirar', { p_token: t(), p_email: email });

/* 121 · os Pix que a página pessoal gerou, para conferir com o extrato. Gerar
   não é pagar: só entra no balanço o que a administração achar no extrato */
export type PixGerado = {
  codigo: string; ficha_id: string; campista: string; valor: number | string; meio: 'pixdireto' | 'cartaoLink';
  criado_em: string; cancelado_em: string | null; pagamento_id: string | null;
};
export const lerPixGerados = () => rpc<{ gerados: PixGerado[] }>('fc27_pix_gerados', { p_token: t() });
