/* =============================================================================
   DE QUE LADO DA FRONTEIRA CADA ENDEREÇO CAI · 30/11/2026

   A lista que components/Fronteira.tsx usa (lá está o porquê da fronteira: o
   site e o sistema moram no mesmo app e não podem dividir a mesma página).
   Saiu de lá para um arquivo sem React para o teste poder importar
   (scripts/tv.test.mjs): a GUIA Church TV entrou no site sem entrar nesta
   lista, e cada toque num cartão da grade recarregava a página inteira.

   O que é do site é a lista abaixo; o resto do app é sistema. O /followcamp
   é um HTML estático (nem site nem sistema): sempre carregamento inteiro.
   ============================================================================= */

/* 20/10/2026: /follow é a página do Guia Follow (a raiz do guiafollow.com),
   na mesma folha do site */
/* 30/11/2026: a GUIA Church TV (/tv e /tv/<id>, o id de um vídeo do YouTube). Fora
   da lista, cada toque num cartão da grade recarregava a página inteira, e o
   "quero ver esta" (lib/site/tv-pedido.ts) se perdia no caminho */
const SITE = /^\/(?:|sobre|cultos|como-chegar|eventos|pequena-guia|ofertar|privacidade|acessar|servir|servir\/onde-me-encaixo|servir\/[^/]+|follow|tv|tv\/[A-Za-z0-9_-]{11})\/?$/;
const FORA = /^\/followcamp\/?$/;

export type Lado = 'site' | 'sistema';
export const ladoDe = (caminho: string): Lado | 'fora' =>
  FORA.test(caminho) ? 'fora' : SITE.test(caminho) ? 'site' : 'sistema';
