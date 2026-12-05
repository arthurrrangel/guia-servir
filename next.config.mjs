/** @type {import('next').NextConfig} */

/* AS DUAS OPÇÕES QUE ESTAVAM AQUI FORAM DESLIGADAS EM 27/08/2026.
   `typescript.ignoreBuildErrors` e `eslint.ignoreDuringBuilds` faziam o build
   ficar verde por definição: um erro de tipo passava direto e ia para o ar.
   A hora de desligar era exatamente agora, quando `tsc --noEmit` já dava zero
   erro e o custo era nenhum. Mantidas ligadas, o preço só apareceria no dia
   em que houvesse algo a esconder. */

/* CABEÇALHOS DE SEGURANÇA
   Em 29/08/2026 a produção mandava exatamente UM: o strict-transport-security
   que a Vercel põe sozinha. Todo o resto ficava no padrão do navegador — o que
   funciona hoje e é o navegador que decide amanhã.

   Importa mais aqui do que num site comum por um motivo: o link pessoal do
   voluntário É a credencial dele. /eu/<token> não pede senha; quem tem o
   endereço tem a conta. Um endereço que é senha não pode vazar por Referer nem
   ser aberto dentro do quadro de outra pessoa.

   frame-ancestors 'none' em vez de X-Frame-Options: o cabeçalho antigo não tem
   como dizer "nenhum" de forma padronizada (DENY é de fato, mas via CSP é a
   forma que os navegadores modernos leem). Só isso de CSP — uma política de
   script completa exigiria nonce em cada <script> do Next e quebraria calada
   no primeiro chunk novo. Meia CSP mal feita é pior que nenhuma. */
const CABECALHOS = [
  /* o endereço da página nunca sai daqui para outro site */
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  /* nada de adivinhar tipo: um .json não vira script porque alguém pediu */
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  /* ninguém coloca o painel do líder dentro de um quadro para roubar o clique */
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  /* o produto não usa câmera, microfone, pagamento nem USB: desligar é mais
     barato que confiar. GEOLOCALIZAÇÃO fica liberada para a própria origem
     (08/09/2026): o "achar o mais perto de mim" de /pequena-guia pede a
     posição do aparelho, só ao toque — com `geolocation=()` o navegador
     recusava antes de perguntar, e o botão morria em "sem a posição". */
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()' },
];

/* =============================================================================
   NÃO-INDEXAÇÃO POR ROTA — a tarefa que a decisão de um domínio criou

   Enquanto o site público da igreja morava em outro endereço, o índice era
   resolvido pelo DNS: guiaservir.com inteiro ficava fora da busca e pronto.
   Com tudo no mesmo domínio, essa separação some, e o índice passa a depender
   de regra por rota. Um `noindex` global agora esconderia a igreja inteira.

   POR QUE CABEÇALHO, E NÃO SÓ A META TAG. As telas do sistema são componentes
   de cliente: a meta `robots` só existe depois que o JavaScript roda. Robô
   que lê o HTML e vai embora não a vê. O cabeçalho HTTP chega antes do
   primeiro byte de HTML e vale para qualquer resposta — inclusive para as que
   nem chegam a renderizar.

   POR QUE AQUI, E NÃO NUM MIDDLEWARE. Middleware faria o mesmo trabalho
   custando uma invocação de edge em cada request. `headers()` é estático,
   entra na configuração da borda no build e não roda código nenhum em
   produção. Menos peça, mesmo resultado.

   E FICA REGISTRADO O QUE MIDDLEWARE **NÃO** RESOLVERIA AQUI: a arquitetura
   pedia "middleware que nega por padrão". Este app não guarda sessão em
   cookie — o login do gestor vive no localStorage do navegador, por desenho do
   supabase-js. O servidor não enxerga esse estado, então um middleware não
   teria como distinguir gestor de estranho: ele bloquearia todo mundo ou
   ninguém. Quem de fato nega por padrão aqui é o RLS do banco, que já está
   fechado por permissão de invocador — e é uma trava mais forte, porque vale
   também para quem chama a API do Supabase direto, sem passar pelo site.
   ============================================================================= */
const NAO_INDEXAR = { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' };

/* O link pessoal do voluntário é o caso extremo: o token na URL é a
   credencial dela. Além de não indexar, `noimageindex` impede que qualquer
   imagem da página vire resultado, e `nosnippet` impede trecho em cache. */
const NAO_INDEXAR_NUNCA = { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet, noimageindex' };

const ROTAS_FECHADAS = [
  '/entrar', '/entrar/:caminho+',
  '/painel', '/painel/:caminho+',
  '/escala', '/escala/:caminho+',
  '/time', '/time/:caminho+',
  '/ajustes', '/ajustes/:caminho+',
  /* 109 · a aba Culto (o cronograma de cada culto) e a folha pelo link do
     grupo: a folha tem nome de quem serve e o tema antes do culto */
  '/cronogramas', '/cronogramas/:caminho+',
  '/cronograma/:caminho+',
  /* 116 · o dress code pelo link do grupo: um culto de um ministério, por um
     id que não se adivinha. Não é página do site */
  '/dress/:caminho+',
  /* lista de nomes por equipe, e convite de uso único */
  '/equipe/:caminho+',
  '/candidatura/:caminho+',
  /* 19/09/2026 — Demandas estava FORA desta lista e fora do robots.txt, e é
     justamente a única rota do sistema que recebe a credencial pela query
     string (`/demandas?t=<token>`). Ou seja: a página mais exposta era a
     única sem `noindex`. O `?t=` agora sai da barra assim que é guardado
     (ver `meuToken` em lib/demandas/api.ts), e a rota entra aqui junto. */
  '/demandas', '/demandas/:caminho+',
];


/* =============================================================================
   OS DOIS SITES · 19/10/2026

   O Arthur separou o site em dois: o Guia Church (guiachurch.com, a igreja)
   e o Guia Servir (guiaservir.com, a LP de voluntários na raiz, as áreas e o
   sistema inteiro). Os dois domínios servem ESTE MESMO app (projeto
   escala-midia na Vercel); quem decide o que cada endereço mostra são as
   regras abaixo, que só valem para o host delas. Em qualquer outro host
   (localhost, escala-midia-*.vercel.app) nada muda: o app inteiro responde,
   como sempre, e a LP do Servir fica em /servir.

   O QUE CADA REGRA FAZ:
   · guiaservir.com/  →  mostra a LP (reescrita: o endereço continua "/").
   · guiaservir.com/servir  →  volta para a raiz (a LP não tem dois endereços).
   · guiaservir.com/<página da igreja>  →  guiachurch.com/<a mesma página>.
   · guiachurch.com/servir  →  guiaservir.com/ (a LP).
   · guiachurch.com/<Servir ou sistema>  →  guiaservir.com/<o mesmo caminho>,
     com a query junto (o Next repassa sozinho; o # o navegador mantém).

   O QUE FICA NOS DOIS, DE PROPÓSITO:
   · /api/*: webhook, cron, formulários. Webhook que recebe redirecionamento
     não chega.
   · /followcamp e o que vem depois dele: a venda do 1º lote está no ar, e a
     volta do pagamento usa o sessionStorage, que é de cada domínio. Muda de
     casa junto com o Guia Follow (guiafollow.com), não antes. A exceção é o
     /followcamp/balanco (120, 30/11/2026), que é sistema: o login por link
     só volta para endereço da lista do Supabase (guiaservir.com/**, sem
     guiachurch.com), então ele mora só no Servir.
   · /fc, o QR impresso: guiaservir.com/fc continua levando ao Follow Camp.
   · arquivos (/_next, /fotos, /sw.js, ícones): a regra é por página.

   POR QUE 307 E NÃO 308. O navegador guarda o 308 para sempre. Com o Guia
   Follow chegando, alguma página ainda pode mudar de domínio; com o 307 a
   troca vale na hora. Para o Google, o canonical de cada página já diz qual
   é o endereço certo.

   www.guiachurch.com e www.guiaservir.com nem chegam aqui: a Vercel manda
   para o domínio sem www antes (308, configurado no projeto). O
   escalas.guiaservir.com, o endereço antigo do sistema, conta como Servir.

   O GUIA FOLLOW (guiafollow.com), 19/10/2026 à noite: o terceiro site. A
   página do Follow mora em app/(follow)/follow/page.tsx e é a raiz do
   domínio (reescrita, como a LP do Servir): guiafollow.com/ mostra a
   página, e /follow naquele domínio volta para a raiz. /followcamp e /fc
   continuam indo para a página do retiro em guiachurch.com (o pagamento
   usa sessionStorage do domínio; muda de casa de propósito, não por
   arrasto). Qualquer outro endereço no guiafollow.com cai na raiz: é um site
   de uma página. Nos outros dois domínios, /follow leva ao guiafollow.com.
   ============================================================================= */
const IGREJA = 'https://guiachurch.com';
const SERVIR = 'https://guiaservir.com';
const FOLLOW = 'https://guiafollow.com';
const NO_SERVIR = [{ type: 'host', value: '(?:escalas\\.)?guiaservir\\.com' }];
const NA_IGREJA = [{ type: 'host', value: 'guiachurch\\.com' }];
const NO_FOLLOW = [{ type: 'host', value: '(?:www\\.)?guiafollow\\.com' }];
/* as páginas da igreja (app/(igreja)/) */
const DA_IGREJA = 'sobre|cultos|como-chegar|eventos|pequena-guia|ofertar|privacidade|virada|tv|links';
/* o Servir (app/(servir)/) e o sistema (app/(sistema)/, menos o Follow Camp) */
const DO_SERVIR = 'servir|acessar|eu|entrar|painel|escala|time|ajustes|equipe|candidatura|confirmar|cheguei|disponibilidade|cronograma|cronogramas|demandas|ministerios|dress';

const REGRAS_DOS_SITES = [
  /* 120 · o balanço dos líderes mora só no Servir (ver acima). Fora dele, o
     link do e-mail voltaria para o endereço padrão do Supabase, e não para o
     balanço. Antes da regra geral do /followcamp, para não dar dois saltos. */
  { source: '/followcamp/balanco', has: NO_FOLLOW, destination: `${SERVIR}/followcamp/balanco`, permanent: false },
  { source: '/followcamp/balanco', has: NA_IGREJA, destination: `${SERVIR}/followcamp/balanco`, permanent: false },
  /* o Guia Follow (ver acima): o retiro fica na igreja, a página é a raiz,
     e o que não existe lá cai na raiz. A terceira regra não pega arquivos
     (/_next, /follow/, /tipos, ícones) nem o /api: eles têm ponto no nome ou
     estão listados, e um site de uma página não tem outro endereço válido. */
  { source: '/:p(followcamp|fc)', has: NO_FOLLOW, destination: `${IGREJA}/followcamp`, permanent: false },
  { source: '/followcamp/:resto+', has: NO_FOLLOW, destination: `${IGREJA}/followcamp/:resto+`, permanent: false },
  { source: '/follow', has: NO_FOLLOW, destination: '/', permanent: false },
  /* 21/11/2026: a Virada 2027 é da igreja; quem digitar no domínio do Follow vai para ela */
  { source: '/virada', has: NO_FOLLOW, destination: `${IGREJA}/virada`, permanent: false },
  /* 30/11/2026: a GUIA Church TV também é da igreja (a página e a de cada mensagem) */
  { source: '/tv', has: NO_FOLLOW, destination: `${IGREJA}/tv`, permanent: false },
  { source: '/tv/:resto+', has: NO_FOLLOW, destination: `${IGREJA}/tv/:resto+`, permanent: false },
  /* 05/12/2026: a página de links (a bio do Instagram) e o clique dela também */
  { source: '/links', has: NO_FOLLOW, destination: `${IGREJA}/links`, permanent: false },
  { source: '/links/:resto+', has: NO_FOLLOW, destination: `${IGREJA}/links/:resto+`, permanent: false },
  { source: '/:pagina((?!api|_next|follow|tipos|fotos|site|_vercel)[^./]+)', has: NO_FOLLOW, destination: '/', permanent: false },
  /* o Follow visto dos outros dois sites */
  { source: '/follow', has: NA_IGREJA, destination: `${FOLLOW}/`, permanent: false },
  { source: '/follow', has: NO_SERVIR, destination: `${FOLLOW}/`, permanent: false },
  { source: '/servir', has: NO_SERVIR, destination: '/', permanent: false },
  { source: `/:pagina(${DA_IGREJA})`, has: NO_SERVIR, destination: `${IGREJA}/:pagina`, permanent: false },
  /* a página de cada mensagem da GUIA Church TV (30/11/2026) */
  { source: '/tv/:resto+', has: NO_SERVIR, destination: `${IGREJA}/tv/:resto+`, permanent: false },
  /* o clique da página de links (05/12/2026); a própria /links já vai pelo DA_IGREJA */
  { source: '/links/:resto+', has: NO_SERVIR, destination: `${IGREJA}/links/:resto+`, permanent: false },
  { source: '/servir', has: NA_IGREJA, destination: `${SERVIR}/`, permanent: false },
  /* em duas regras, e não uma com `/:resto*`: na Vercel o resto vazio deixava
     a barra no fim (guiachurch.com/eu → guiaservir.com/eu/), e o Next ainda
     dava um segundo salto (308) para tirar a barra. Medido em produção. */
  { source: `/:pagina(${DO_SERVIR})`, has: NA_IGREJA, destination: `${SERVIR}/:pagina`, permanent: false },
  { source: `/:pagina(${DO_SERVIR})/:resto+`, has: NA_IGREJA, destination: `${SERVIR}/:pagina/:resto+`, permanent: false },
];

const nextConfig = {
  /* O harness de design roda `next dev` ao mesmo tempo em que eu rodo
     `next build` para conferir o deploy. Com o mesmo distDir, o build apaga os
     chunks que o dev está servindo e a tela quebra no meio da revisão.

     CUIDADO AO USAR ISTO: `NEXT_DIST_DIR` SUJA UM ARQUIVO RASTREADO.

     19/09/2026. O Next reescreve `next-env.d.ts` a cada execução, e a linha
     de referência segue o distDir:

         -/// <reference path="./.next/types/routes.d.ts" />
         +/// <reference path="./.next-dev/types/routes.d.ts" />

     O arquivo é gerado, mas está versionado, então a mudança aparece no
     `git status` como se fosse trabalho. Commitá-la quebra o `tsc` de quem
     não tem `.next-dev` na máquina — e ela é fácil de commitar sem querer,
     junto de um `git add -A`, justamente porque este arquivo diz em voz alta
     "NOTE: This file should not be edited" e ninguém olha o diff dele.

     Antes de commitar depois de usar o truque:  git checkout -- next-env.d.ts
     Ele volta sozinho no próximo `next build` sem a variável. */
  distDir: process.env.NEXT_DIST_DIR || '.next',

  /* O OTIMIZADOR DE IMAGEM ESTAVA NO AR SEM NINGUÉM USAR — 19/09/2026.

     Este app não importa `next/image` em lugar nenhum: são 23 `<img>` crus.
     Daí a conclusão natural, e errada, de que o otimizador não é assunto
     nosso. O Next monta `/_next/image` INCONDICIONALMENTE, importe-se ou não.
     Medido num build limpo:

         GET /_next/image?url=%2Ffotos%2Fabraco.webp&w=1080&q=75
         → 200, content-type: image/jpeg, JPEG 545x425

     Ou seja: uma requisição anônima fazia o `sharp` transcodificar as fotos
     da igreja. Sem `remotePatterns`, nenhuma URL de fora entra (dá 400), e
     largura fora de `deviceSizes` também dá 400 — então não é SSRF. O que
     sobra é re-encodar a mesma foto quantas vezes alguém pedir, e carregar um
     decodificador nativo que aparece em aviso de segurança atrás de outro.

     `unoptimized: true` desliga a rota inteira. Custo: nenhum, porque
     ninguém a usa. No dia em que `next/image` for útil aqui, tira-se esta
     linha de propósito, sabendo o que se está ligando. */
  images: { unoptimized: true },

  async headers() {
    return [
      { source: '/:caminho*', headers: CABECALHOS },
      /* mais específico depois: no Next, todos os blocos que casam são
         aplicados, e o último a definir a mesma chave vence. */
      ...ROTAS_FECHADAS.map(source => ({ source, headers: [NAO_INDEXAR] })),
      { source: '/eu', headers: [NAO_INDEXAR] },
      { source: '/eu/:caminho+', headers: [NAO_INDEXAR_NUNCA] },
      /* 114 · o link pessoal da inscrição no Follow Camp: o token na URL é a
         credencial da pessoa, como em /eu/<token> */
      { source: '/followcamp/minha/:caminho+', headers: [NAO_INDEXAR_NUNCA] },
      /* 120 · o balanço dos líderes: nome de campista e quanto cada um pagou */
      { source: '/followcamp/balanco', headers: [NAO_INDEXAR_NUNCA] },
      /* Follow Camp 2027 (30/09/2026): a página entrou na busca, mas as fotos
         do retiro de 2026 não. São campistas, muitos menores de idade, e foto
         solta no Google Imagens perde o contexto da página. O cabeçalho vai no
         próprio arquivo, e não só na página, porque a imagem pode ser achada
         por outro caminho que não a /followcamp. */
      { source: '/followcamp/a/:arquivo(fc26-.*)', headers: [NAO_INDEXAR] },
      /* 05/12/2026: a /links é um menu de atalhos (a home é quem deve aparecer na
         busca); o clique dela é só um redirecionamento contado */
      { source: '/links', headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }] },
      { source: '/links/:caminho+', headers: [NAO_INDEXAR] },
    ];
  },
  /* FOLLOW CAMP 2027 · 29/09/2026

     A landing page do retiro é um HTML estático em public/followcamp/, com as
     fotos, os adesivos e as fontes ao lado, em public/followcamp/a/. Ela não
     passa pelo app/layout.tsx de propósito: a identidade do acampamento (a
     espiral vermelha, o logo adesivo) é outra, e o cabeçalho do site em cima
     dela seria duas marcas brigando na mesma tela.

     O Next não resolve index.html sozinho dentro de public/, então
     /followcamp precisa desta reescrita para não dar 404. Os caminhos dentro
     da página são absolutos (/followcamp/a/...) porque, servida em
     /followcamp sem barra no fim, um caminho relativo apontaria para a raiz. */
  async rewrites() {
    return {
      /* antes dos arquivos: em "/" existe a home da igreja, e no
         guiaservir.com quem responde é a LP do Servir (OS DOIS SITES) */
      beforeFiles: [
        { source: '/', has: NO_SERVIR, destination: '/servir' },
        /* e no guiafollow.com, a página do Follow (O GUIA FOLLOW, acima) */
        { source: '/', has: NO_FOLLOW, destination: '/follow' },
        /* 20/10/2026: o Follow tem marca própria. O favicon e o manifesto são
           arquivos da raiz do app (app/favicon.ico, app/manifest.ts), os da
           GUIA, e o Next os liga em toda página; no guiafollow.com esses dois
           endereços passam a servir os do Follow (public/follow/). Os outros
           ícones (SVG, PNG, apple) o casco do Follow aponta direto. */
        { source: '/favicon.ico', has: NO_FOLLOW, destination: '/follow/favicon.ico' },
        { source: '/manifest.webmanifest', has: NO_FOLLOW, destination: '/follow/manifest.webmanifest' },
      ],
      afterFiles: [
        { source: '/followcamp', destination: '/followcamp/index.html' },
      ],
    };
  },
  async redirects() {
    return [
      /* primeiro as regras de cada domínio (OS DOIS SITES, acima): elas
         passam na frente dos atalhos, que valem nos dois */
      ...REGRAS_DOS_SITES,
      /* O endereço que a arquitetura previu para a porta do voluntário. A
         página que ele descreve já existe e é melhor: /eu não só explica o
         link pessoal como resolve — lista as áreas, leva à lista da equipe e
         entra com o PIN. Criar uma segunda página para explicar o que a
         primeira resolve seria pôr um degrau entre a pessoa e a escala dela.
         O endereço fica válido; quem digita cai onde o trabalho acontece. */
      { source: '/acessar/voluntario', destination: '/eu', permanent: true },
      /* atalhos que a arquitetura usou em rascunho e que alguém vai digitar */
      /* 30/11/2026: a GUIA Church TV voltou a ter página (/tv, com as mensagens
         do canal). De 11/10 até aqui, /tv e /guia-church-tv caíam na faixa "ao
         vivo" de /cultos; agora /tv é a página e o endereço comprido leva a
         ela. (O salto antigo de /tv saía com max-age=0: nenhum navegador o
         guardou.) */
      { source: '/guia-church-tv', destination: '/tv', permanent: true },
      { source: '/pequenos-grupos', destination: '/pequena-guia', permanent: true },
      { source: '/pg', destination: '/pequena-guia', permanent: true },
      { source: '/contato', destination: '/como-chegar', permanent: false },
      /* o jeito que alguém vai digitar o endereço do retiro */
      { source: '/follow-camp', destination: '/followcamp', permanent: false },
      /* O ENDEREÇO DO QR CODE DO FOLLOW CAMP (02/10/2026). Está IMPRESSO:
         nunca apagar nem renomear (scripts/qr-impresso.test.mjs reprova o
         build). O QR guarda só guiaservir.com/fc; para onde ele leva mora
         aqui. Domínio novo ou página nova: troque só o `destination` (pode
         ser um endereço completo, https://...), e todo QR já impresso passa
         a levar para lá. 307 de propósito: o navegador não guarda esse
         salto, então a troca vale na hora até para quem já escaneou. A única
         coisa que mata o QR é o guiaservir.com deixar de existir. */
      { source: '/fc', destination: '/followcamp', permanent: false },
      /* O ENDEREÇO DO QR CODE DA VIRADA 2027 (21/11/2026). Mesma regra do /fc:
         o QR impresso guarda só guiachurch.com/v27, e para onde ele leva mora
         aqui (temporário, 307). Hoje é a landing page da noite; depois do dia
         31, pode virar a página que vier no lugar. Nunca apagar nem renomear
         (scripts/qr-impresso.test.mjs). */
      { source: '/v27', destination: '/virada', permanent: false },
      /* o painel das reservas mora na Administração das Demandas */
      { source: '/virada/reservas', destination: '/demandas/admin/virada', permanent: false },
    ];
  },
};
export default nextConfig;
