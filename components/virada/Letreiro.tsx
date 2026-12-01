/* =============================================================================
   O LETREIRO DA VIRADA · 22/11/2026 ("mais comercial ainda e mais chamativo",
   "pra mobile principalmente")

   A faixa que corre logo depois do herói, com o que a noite tem, em caixa
   alta. Só o que está na programação e na copy (nenhuma promessa nova). É
   ornamento: o leitor de tela já ouve tudo isso na página, então a faixa fica
   fora da árvore de acessibilidade. "Menos movimento": parada.
   ============================================================================= */
import { VIRADA } from '@/lib/virada';

/* o número vem da capacidade (lib/virada.ts): em 01/12/2026 passou de 150 para 200 */
const ITENS = ['Entrada franca', 'Jantar para a família', 'Fogos de artifício', 'Culto da virada', 'Oração', 'Cortejo de luzes', 'Atividades para as crianças', `Máximo de ${VIRADA.capacidade} inscritos`];

export default function Letreiro() {
  /* duas voltas iguais: a animação anda meia faixa e recomeça sem emenda */
  const fila = [...ITENS, ...ITENS];
  return (
    <div className="vr-letreiro" aria-hidden="true">
      <div className="vr-letreiro-trilho">
        {fila.map((t, i) => <span key={i}>{t}<i /></span>)}
      </div>
    </div>
  );
}
