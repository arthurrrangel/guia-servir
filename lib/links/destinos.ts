// Para onde vai cada clique da página de links que não depende da hora. Sem rede e sem Next:
// testado em Node puro (scripts/links.test.mjs). Os que dependem da transmissão (ao vivo, a
// mensagem) moram em lib/links/servidor.ts, destinoDoId.
import { ITENS_PADRAO, REDES, avisarQueVou } from './padrao';

export const ID_VALIDO = /^[a-z0-9-]{1,48}$/;

/** os ids cujo destino é a transmissão do momento ou a última mensagem */
export const IDS_DA_TRANSMISSAO = ['ao-vivo', 'transmissao', 'pregacao'] as const;

/** O destino de um id da lista da casa; null = não existe ou depende da transmissão. */
export function destinoFixo(id: string): string | null {
  if (!ID_VALIDO.test(id)) return null;
  const fixo = ITENS_PADRAO.find((i) => i.id === id) ?? REDES.find((r) => r.id === id);
  if (fixo) return fixo.href;
  if (id === 'avisar') return avisarQueVou();
  return null;
}
