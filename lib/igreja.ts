/* =============================================================================
   OS FATOS DA IGREJA, EM UM LUGAR SÓ

   Endereço, horário e canais estavam escritos à mão dentro de `app/page.tsx`.
   Enquanto a home era a única página pública, isso era inofensivo. Agora que
   existem seis páginas falando das mesmas coisas, cada cópia é uma chance de
   uma delas envelhecer sozinha — e endereço divergente entre páginas é
   exatamente o erro de SEO local que mais custa caro (o Google usa NAP
   idêntico para saber que é a mesma entidade).

   Regra: nenhuma página escreve endereço, horário, mapa ou @ na mão. Tudo
   sai daqui.
   ============================================================================= */

export const IGREJA = {
  nome: 'GUIA Church',
  /* o que o Google lê como nome da entidade. O domínio diz "guiaservir";
     tudo o que é LIDO diz GUIA Church, e é isso que forma a entidade. */
  nomeLegal: 'GUIA Church',
  frase: 'Cultivando uma nova cultura',

  rua: 'Rua Pedra de Itaúna, 534',
  bairro: 'Barra da Tijuca',
  cidade: 'Rio de Janeiro',
  uf: 'RJ',
  cep: '22793-390',
  /* [lat, lon] da porta da igreja, geocodificado pelo Nominatim a partir do
     endereço acima e conferido pelo display_name (07/09/2026). É o pino da
     igreja no mapa da cidade e o ponto das Pequenas Guias que acontecem nela. */
  coord: [-23.01036, -43.42369] as [number, number],

  /* domingo, 10h. Corrigido pelo Arthur em 03/09 — o material antigo dizia
     outra hora e chegou a circular. Uma fonte só evita a próxima divergência. */
  cultoDia: 'Domingo',
  cultoHora: '10h',
  /* O FOLLOW, culto de jovens: TODO sábado do mês, às 19h (Arthur,
     30/09/2026: "culto follow terá agora todos os sabados do mes, as 19h").
     Até aqui era todo sábado menos o primeiro, sem hora confirmada, e o site
     dizia "Sábado · Follow" sem hora. Escrever a hora aqui liga a hora em
     todas as telas; o motor tem a mesma em `MIN_FOLLOW_PALPITE`. */
  followHora: '19h' as string | null,

  instagram: 'https://instagram.com/guiachurch',
  instagramArroba: '@guiachurch',

  /* 14/09/2026. O canal estava escrito "Guia Church TV" no <title> e no JSON-LD
     da própria página do canal, e "GUIA Church TV" em todo o resto do site —
     as duas grafias da mesma marca saíam juntas na aba do navegador ("Guia
     Church TV · GUIA Church"). Uma fonte só, como o resto. */
  canalNome: 'GUIA Church TV',

  /* ------------------------------------------------------------------------
     OS DOIS CANAIS DE CONTATO

     WHATSAPP: 08/10/2026. A igreja passou a ter WhatsApp Business próprio
     (perfil "GUIA CHURCH"), num celular da igreja, e o Arthur autorizou
     trocar o Instagram por ele em todos os botões de conversa ("Pode
     trocar"). Antes disso o único número conhecido era o da secretaria, e
     publicar o telefone de uma pessoa numa página indexável não cabia a
     mim; por isso o campo ficou null e todo CTA caía no Instagram. Com o
     número da igreja aqui, todas as páginas abrem o WhatsApp de uma vez, com
     a mensagem já escrita, e quem chama recebe a saudação automática do
     aplicativo. Formato: só dígitos, com 55 na frente.

     YOUTUBE: 30/11/2026. O Arthur pediu a aba da GUIA Church TV no site e
     deu o canal: youtube.com/@guiachurchtv. Até aqui o campo era null (a
     decisão 02 da arquitetura estava aberta: em setembro o @guiachurchtv
     tinha um vídeo só). Hoje o canal tem o culto de todo domingo, ao vivo e
     gravado, e é ele que a página /tv mostra (lib/site/tv.ts). Com o campo
     preenchido, a faixa "ao vivo" de /cultos passa a falar do canal e a
     levar à /tv.
     ------------------------------------------------------------------------ */
  whatsapp: '5521972976946' as string | null,
  youtube: 'https://www.youtube.com/@guiachurchtv' as string | null,

  /* ------------------------------------------------------------------------
     A CHAVE PIX DA IGREJA

     Ela mora AQUI, ao lado do endereço e do @, e não numa variável de ambiente.
     Cheguei a pôr em `NEXT_PUBLIC_PIX_CHAVE` e estava errado, por uma razão
     que só aparece quando se olha para onde o valor termina: uma variável
     `NEXT_PUBLIC_` é copiada inteira para o JavaScript que a página entrega a
     quem abre o site. Ou seja, ela nunca foi segredo — e ainda obrigava um
     deploy inteiro para mudar de valor. Pagava-se o preço sem receber nada.

     E chave Pix não é credencial: ela só RECEBE. Ninguém tira dinheiro de
     conta nenhuma com ela. É a mesma natureza do endereço da igreja, e vai
     impressa no adesivo da cadeira e no slide do telão — publicá-la é o
     objetivo, não um acidente.

     O que continua sendo segredo de verdade, e por isso continua em variável
     de ambiente sem prefixo público: a chave do adquirente (`STONE_SECRET_KEY`),
     que autoriza COBRAR em nome da igreja. Aquela nunca entra em arquivo.

     Formato: só dígitos para CNPJ, CPF ou telefone (o telefone com o 55 na
     frente), ou o e-mail, ou a chave aleatória inteira.

     `pixNome` é o que aparece no app de quem paga antes de confirmar: no
     máximo 25 caracteres, sem acento (lib/pix.ts corta e limpa sozinho).

     03/10/2026: o CNPJ da igreja, a chave da Conta Stone, que o Arthur mandou
     ("49.173.580/0001-08 - chave pix"). Conferido: os dois dígitos
     verificadores batem, e é o mesmo CNPJ que a página do link de pagamento
     da Stone mostra em "Vendido por" (GUIA CHURCH COMUNIDADE EVANGELICA).
     scripts/followcamp-pagamento.test.mjs reprova chave com pontuação ou com
     dígito verificador errado.
     ------------------------------------------------------------------------ */
  pixChave: '49173580000108' as string | null,
  pixNome: 'GUIA CHURCH',
  pixCidade: 'Rio de Janeiro',
} as const;

/** "Domingo, 10h" — o dia e a hora do culto na forma que o site escreve.
 *  14/09/2026: estava escrito à mão em nove lugares (home, /cultos, o
 *  <ProximoCulto>, a descrição do site inteiro), contra a regra deste próprio
 *  arquivo. Trocar `cultoHora` consertava o rodapé e deixava o Google dizendo
 *  a hora velha. Agora todos leem daqui. */
export const CULTO_QUANDO = `${IGREJA.cultoDia}, ${IGREJA.cultoHora}`;

export const ENDERECO_LINHA =
  `${IGREJA.rua} · ${IGREJA.bairro}, ${IGREJA.cidade}, ${IGREJA.uf} · ${IGREJA.cep}`;

export const MAPA =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent(
    `${IGREJA.nome}, ${IGREJA.rua}, ${IGREJA.bairro}, ${IGREJA.cidade}, ${IGREJA.uf}, ${IGREJA.cep}`,
  );

/* O embed do Google Maps SEM chave de API: é a URL de "compartilhar → incorporar",
   que o Google serve para qualquer domínio. Uma chave (Maps Embed API) daria
   controle de estilo e cota, mas exigiria conta de faturamento — e o mapa
   tratado por CSS chega no mesmo lugar sem isso. Se um dia houver chave, a
   troca é só esta constante. */
export const MAPA_EMBED =
  'https://www.google.com/maps?q=' +
  encodeURIComponent(`${IGREJA.nome}, ${IGREJA.rua}, ${IGREJA.bairro}, ${IGREJA.cidade}`) +
  '&z=16&hl=pt-BR&output=embed';

export const ROTA_WAZE =
  'https://waze.com/ul?q=' + encodeURIComponent(`${IGREJA.rua}, ${IGREJA.bairro}, ${IGREJA.cidade}`);

export const SITE = 'https://guiaservir.com';

/* 11/10/2026: O SITE DA IGREJA MORA EM guiachurch.com. O Arthur comprou o
   domínio em 09/10 e decidiu que guiaservir.com fica só como porta dos
   sistemas (escala, demandas, o link do voluntário). Os dois domínios servem
   o mesmo app; o que muda é o endereço CANÔNICO que o Google e os cartões de
   prévia leem para as páginas públicas: canonical, sitemap, robots, JSON-LD
   e Open Graph apontam para cá. `SITE` continua sendo o endereço dos links
   do sistema (cron, demandas, ICS), que seguem em guiaservir.com.

   19/10/2026: OS DOIS SITES. O Servir saiu do site da igreja e virou o Guia
   Servir: guiaservir.com mostra a LP na raiz, as áreas e o sistema;
   guiachurch.com, só a igreja. `SITE` passa a ser também o endereço canônico
   das páginas do Servir (app/(servir)/layout.tsx). Os links de um site para
   o outro: lib/site/sites.ts. Quem mostra o quê em cada domínio:
   next.config.mjs, "OS DOIS SITES". */
export const SITE_IGREJA = 'https://guiachurch.com';

/* 19/10/2026, à noite: O GUIA FOLLOW. O culto de jovens ganhou site próprio
   em guiafollow.com (app/(follow)/, a página de uma tela só com o hero de
   scroll). O domínio já estava ligado ao projeto desde a manhã, só
   redirecionando; agora responde com a página. É o endereço canônico dela
   e o que o cartão de prévia lê. O Follow Camp continua em guiachurch.com
   (o pagamento usa sessionStorage do domínio). */
export const SITE_FOLLOW = 'https://guiafollow.com';

/** O canal de conversa que existe hoje. Vira WhatsApp no dia em que o número
 *  entrar em IGREJA.whatsapp — nenhuma página precisa saber qual dos dois é. */
export function canalDeConversa(texto?: string): { href: string; rot: string } {
  if (IGREJA.whatsapp) {
    return {
      href: `https://wa.me/${IGREJA.whatsapp}` + (texto ? `?text=${encodeURIComponent(texto)}` : ''),
      rot: 'Falar no WhatsApp',
    };
  }
  return { href: IGREJA.instagram, rot: `Falar no Instagram` };
}

/* =============================================================================
   A SIGLA, EM UM LUGAR SÓ
   07/09/2026. Esta lista estava escrita à mão em DOIS arquivos: o `SIGLA` da
   home e os quatro azulejos da /sobre. Foi exatamente por isso que ela
   divergiu: a frase da igreja diz "Grupo Unido, Interagindo e Avançando" e os
   azulejos dos dois lugares diziam "Unidos" — plural, na mesma tela em que a
   itálica logo acima escrevia o singular. O Arthur pegou.

   Trocar a palavra nos dois conserta hoje. Tirar a duplicação conserta
   sempre: com uma fonte só, o próximo ajuste de texto não tem como pegar
   metade das telas.

   `l` é a letra ('>' vira o chevron da marca na hora de desenhar), `t` a
   palavra e `d` a linha que ela ganha onde há espaço para descrição.
============================================================================= */
/* 19/10/2026, a copy final: as definições antigas (institucionais, "Somos
   um povo. Não caminhamos isoladamente.") deram lugar às que falam com a
   pessoa. Valem para a home e para /sobre, que leem daqui. */
export const SIGLA = [
  { l: 'G', t: 'Grupo', d: 'Aqui, ninguém caminha sozinho.' },
  { l: 'U', t: 'Unido', d: 'Você tem um nome, um lugar e um papel nessa história.' },
  { l: 'I', t: 'Interagindo', d: 'Vida em comunidade acontece na conversa, na oração e na presença.' },
  { l: '>', t: 'Avançando', d: 'Juntos, vamos mais longe do que iríamos sozinhos.' },
];

/** A sigla escrita como frase.
 *
 *  ELA É LITERAL, E ISSO É DE PROPÓSITO. Minha primeira versão gerava a frase
 *  a partir da lista com um join, e saiu "Grupo, Unido, Interagindo e
 *  Avançando" — com vírgula onde não pode haver. A sigla não é uma enumeração
 *  de quatro palavras: "Grupo Unido" é um sintagma, o adjetivo qualifica o
 *  substantivo, e só depois dele a enumeração começa. Nenhuma regra genérica
 *  de lista sabe disso.
 *
 *  Escrita à mão, mas AQUI, ao lado da lista: quem mudar uma vê a outra na
 *  mesma tela. Era a distância entre os dois arquivos que deixava divergir. */
export const SIGLA_FRASE = 'Grupo Unido, Interagindo e Avançando';
