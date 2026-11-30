/* =============================================================================
   "QUERO VER ESTA" · 30/11/2026

   Quem escolhe uma mensagem na grade da GUIA Church TV vai para a página dela
   (/tv/<id>) e espera que ela comece a tocar: o toque na grade já foi o
   "play". A grade anota aqui o id escolhido; o player da página seguinte
   pergunta se é ele e, se for, já nasce tocando.

   Vale só para a navegação dentro do site, na mesma aba: é uma variável do
   módulo, some ao recarregar. Quem chega pelo link (WhatsApp, Google) vê a
   capa e aperta o play, como em qualquer vídeo.
   ============================================================================= */
let pedido: string | null = null;

/** a grade avisa qual mensagem a pessoa escolheu */
export function pedir(id: string) { pedido = id; }

/** o player pergunta se a mensagem dele foi a escolhida; a resposta vale uma vez */
export function foiPedida(id: string): boolean {
  if (pedido !== id) return false;
  pedido = null;
  return true;
}
